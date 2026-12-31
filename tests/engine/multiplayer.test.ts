import { describe, it, expect } from 'vitest';
import { createWorld, stepDay, applyAction } from '../../src/engine/world';
import { humans, isHuman, learningOf } from '../../src/engine/humans';
import { makeDilemma } from '../../src/engine/capital/ethics';
import { migrateWorld } from '../../src/save/migrate';
import { ALL_COMPANIES } from '../../src/data/companies';
import { initialState, handleMessage, authorize } from '../../src/worker/protocol';
import type { World } from '../../src/engine/types';
import { decide } from '../../src/engine/ai';
import { createRng } from '../../src/engine/rng';
import { REF_CFG, referenceWorld, referenceDigest } from './multiplayer-reference';

const H = [{ id: 'p', name: 'Anna', color: '#f6ad55' }, { id: 'h2', name: 'Bo', color: '#63b3ed' }];
const two = () => createWorld({ ...REF_CFG, aiCount: 1 }, ALL_COMPANIES, H);
const heat = (w: World, id: string) => w.players.find((p) => p.id === id)!.heat ?? 0;
const karma = (w: World, id: string) => w.players.find((p) => p.id === id)!.karma ?? 0;
const listed = (w: World, i: number) => [...w.companies].filter((c) => c.status === 'listed').sort((a, b) => b.marketCap - a.marketCap)[i];

describe('världsversion 7 med flera människor', () => {
  it('två människor har egna konton och egen tillsynsmätare', () => {
    const w = two();
    expect(w.version).toBe(7);
    expect(humans(w).map((p) => p.id)).toEqual(['p', 'h2']);
    expect(isHuman(w, 'h2')).toBe(true);
    expect(isHuman(w, w.players.find((p) => !p.isHuman)!.id)).toBe(false);
    for (const id of ['p', 'h2']) for (const t of ['af', 'isk', 'kf']) expect(w.accounts.some((a) => a.id === `${id}-${t}` && a.ownerId === id)).toBe(true);
    expect(w.accounts.find((a) => a.id === 'h2-af')!.cashSEK).toBe(REF_CFG.startCapitalSEK);
    // Bo kan inte handla på Annas konto.
    const c = listed(w, 3);
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    expect('error' in authorize(w, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 10, actor: 'h2' })).toBe(true);
    const r = applyAction(w, { type: 'order', accountId: 'h2-af', companyId: c.id, cls, qty: 10, actor: 'h2' });
    expect(r.error).toBeUndefined();
    // Bos rykte höjer bara Bos mätare och hamnar bara i Bos lista.
    const r2 = applyAction(r.world, { type: 'dirty', kind: 'rykte', companyId: listed(w, 8).id, dir: -1, actor: 'h2' });
    expect(r2.error).toBeUndefined();
    expect(heat(r2.world, 'h2')).toBeGreaterThan(0);
    expect(heat(r2.world, 'p')).toBe(0);
    expect(learningOf(r2.world, 'h2').rumours).toHaveLength(1);
    expect(learningOf(r2.world, 'p').rumours).toHaveLength(0);
    expect(learningOf(r2.world, 'h2').trades).toHaveLength(1);
    expect(learningOf(r2.world, 'p').trades).toHaveLength(0);
  });

  it('ett tips eller ett rykte för A påverkar inte B', () => {
    let w = two();
    const c = listed(w, 5);
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    const tip = { id: 't1', contactId: 'k1', companyId: c.id, dir: 1 as const, createdDay: w.day, horizon: 20, insider: true, truth: true, resolved: false };
    w = { ...w, players: w.players.map((p) => (p.id === 'p' ? { ...p, learning: { ...learningOf(w, 'p'), tips: [tip] } } : p)) };
    // Bo köper samma bolag: inget händer med Annas tips eller med Bos mätare.
    const b = applyAction(w, { type: 'order', accountId: 'h2-af', companyId: c.id, cls, qty: 100, actor: 'h2' }).world;
    expect(heat(b, 'h2')).toBe(0);
    expect(learningOf(b, 'p').tips[0].acted).toBeUndefined();
    // Anna handlar på sitt insidertips: bara hennes mätare och karma påverkas.
    const a = applyAction(b, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 100 }).world;
    expect(heat(a, 'p')).toBeGreaterThan(0);
    expect(learningOf(a, 'p').tips[0].acted).toBe(true);
    expect(heat(a, 'h2')).toBe(0);
    expect(karma(a, 'h2')).toBe(karma(b, 'h2'));
    // Över tid får var och en sina egna tips från kontakterna.
    let x = two();
    for (let i = 0; i < 300; i++) x = stepDay(x);
    const tipsP = learningOf(x, 'p').tips, tipsB = learningOf(x, 'h2').tips;
    expect(tipsP.length + tipsB.length).toBeGreaterThan(0);
    expect(new Set([...tipsP, ...tipsB].map((t) => t.id)).size).toBe(tipsP.length + tipsB.length);
  });

  it('dilemma för A pausar inte och väljs automatiskt efter fem dagar', () => {
    let w = makeDilemma(two(), 'insider', 0.1, 'p');
    const d = w.dilemmas[0];
    expect(d.owner).toBe('p');
    expect(d.deadline).toBe(w.day + 5);
    // Spelet rullar vidare för de andra.
    let s = handleMessage(initialState(), { t: 'new', cfg: REF_CFG }).state;
    s = { ...s, world: w, speed: 5 };
    s = handleMessage(s, { t: 'subtick', dt: 2000 }).state;
    expect(s.speed).toBe(5);
    // Bo kan inte välja i Annas dilemma.
    expect(applyAction(w, { type: 'dilemma', id: d.id, choice: d.options[0].id, actor: 'h2' }).error).toBeTruthy();
    const kB = karma(w, 'h2');
    for (let i = 0; i < 5; i++) w = stepDay(w);
    expect(w.dilemmas).toHaveLength(0);
    // Det lagliga alternativet väljs: ingen tillsyn för Anna och ingen påverkan på Bo.
    expect(heat(w, 'p')).toBe(0);
    expect(karma(w, 'h2')).toBe(kB);
    expect(w.news.some((n) => /valdes automatiskt|tiden gick ut/i.test(n.title + n.body))).toBe(true);
    // Med en enda människa väntar dilemmat på spelaren som förut.
    let one = makeDilemma(createWorld(REF_CFG), 'insider', 0.1);
    for (let i = 0; i < 6; i++) one = stepDay(one);
    expect(one.dilemmas).toHaveLength(1);
  });

  it('en v6-sparfil migreras till v7 och enspelarspelet är oförändrat', () => {
    // 5VWTYMD3 före namnbytet, RVDMCYSS före 0.12; i 0.12 har några stora bolag obligationer från start och hög skuld ger högre ränta (E1PVWZ7Y); i 0.13 påverkar motspelarnas riskvilja och favoritbranscher besluten (TEVTPBQM), och Börsposten skriver om motspelarna (8TRNEV2T); i 0.14 har lärandevyn ett processbetyg (E4CMZ4MC), och i 0.15 finns val och kartans händelser i vyn.
    expect(referenceDigest(referenceWorld())).toBe('D8HGRFEV');
    // En v6-värld har spelarens listor på världen; toV7 flyttar dem till spelare p.
    const w7 = referenceWorld();
    const L = learningOf(w7, 'p');
    const v6 = {
      ...w7, version: 6, players: w7.players.map(({ learning: _l, ...p }) => p),
      tips: L.tips, humanTrades: L.trades, humanHistory: L.history, reflections: L.reflections, concepts: L.concepts, achievements: L.achievements,
      challenges: L.challenges, watchlist: L.watchlist, alerts: L.alerts, rumours: L.rumours, lawsuits: L.lawsuits, shortReports: L.shortReports,
      dilemmas: w7.dilemmas.map(({ owner: _o, deadline: _d, ...d }) => d),
    } as unknown as World;
    const m = migrateWorld(JSON.parse(JSON.stringify(v6)));
    expect(m.version).toBe(7);
    expect(JSON.parse(JSON.stringify(m))).toEqual(JSON.parse(JSON.stringify(w7)));
    expect(referenceDigest(m)).toBe('D8HGRFEV');
  });
});

describe('motspelarna i spelrummet', () => {
  it('raider bjuder över på bud från den andra eleven', () => {
    const w0 = two();
    const ai = w0.players.find((p) => p.ai)!.ai!;
    const raider = { ...ai, style: 'raider' as const, aggression: 1 };
    const c = listed(w0, 5);
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    const n = c.shareClasses.reduce((s, x) => s + x.shares, 0);
    const w: World = {
      ...w0,
      players: w0.players.map((p) => (p.ai ? { ...p, ai: raider } : p)),
      accounts: w0.accounts.map((a) => (a.id === raider.accountId ? { ...a, cashSEK: 1e13, positions: [{ companyId: c.id, cls, qty: Math.ceil(n * 0.12), avgCost: c.price }] } : a)),
      offers: [{ id: 'o1', bidder: 'h2', accountId: 'h2-af', companyId: c.id, pricePerShare: c.price * 1.2, consideration: 'kontant', minAcceptance: 0.5, openDay: w0.day, closeDay: w0.day + 20, mandatory: false, status: 'öppen' }],
    };
    const acts = decide(raider, w, createRng(7));
    const bid = acts.find((a) => a.type === 'offer');
    expect(bid).toBeDefined();
    expect(bid!.type === 'offer' && bid!.offer.pricePerShare).toBeGreaterThan(c.price * 1.2);
  });
});
