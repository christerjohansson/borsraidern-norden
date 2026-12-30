import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { decide } from '../../src/engine/ai';
import { fairValuePerShare } from '../../src/engine/pricing';
import { mergeVote, mergePremium } from '../../src/engine/capital/merger';
import { totalShares } from '../../src/engine/company';
import { toSEK } from '../../src/engine/money';
import type { Action, AiPlayer, CompanyState, GameConfig, World } from '../../src/engine/types';
import type { Rng } from '../../src/engine/rng';

const cfg: GameConfig = { mode: 'sandlåda', seed: 5, startCapitalSEK: 1e10, aiCount: 1, aiDifficulty: 'svår', eventFrequency: 0, antitrust: false, playerName: 'Test' };
/** Slumpström som går runt i jämna steg, så att urvalet täcker alla noterade bolag och motspelaren alltid handlar. */
const sweep = (): Rng => { let i = 0; return { next: () => ((i++ * 0.618034) % 1) * 0.2, state: () => 0 } as unknown as Rng; };
const orders = (acts: Action[]) => acts.filter((a): a is Extract<Action, { type: 'order' }> => a.type === 'order');

/** En värld med fem noterade svenska bolag; övriga avnoteras så att urvalet blir litet. */
function world(style: AiPlayer['style'], tweak: (c: CompanyState, i: number, w: World) => CompanyState, extra: Partial<AiPlayer> = {}) {
  const w0 = createWorld(cfg);
  const keep = w0.companies.filter((c) => c.status === 'listed' && c.currency === 'SEK' && !c.fictional).slice(0, 5).map((c) => c.id);
  let w: World = { ...w0, companies: w0.companies.map((c) => (keep.includes(c.id) ? c : { ...c, status: 'delisted' as const })) };
  w = { ...w, companies: w.companies.map((c) => (keep.includes(c.id) ? tweak(c, keep.indexOf(c.id), w) : c)) };
  const p = w.players.find((x) => x.ai)!;
  const ai: AiPlayer = { ...p.ai!, style, aggression: 1, risk: 0.5, ethics: 0, sectors: [], home: 'SE', grudge: {}, ...extra };
  w = { ...w, players: w.players.map((x) => (x.id === p.id ? { ...x, ai } : x)) };
  return { w, ai, keep };
}
const flatHist = (px: number, n = 80) => Array.from({ length: n }, () => px);
const fairAt = (c: CompanyState, w: World, k: number): CompanyState => ({ ...c, price: fairValuePerShare(c, w.macro) * k, history: flatHist(fairValuePerShare(c, w.macro) * k) });

describe('nya spelstilar', () => {
  it('tillväxt köper bolaget med starkast trend', () => {
    const { w, ai, keep } = world('tillväxt', (c, i, ww) => {
      const base = fairAt(c, ww, 1);
      if (i !== 2) return base;
      const h = Array.from({ length: 80 }, (_, k) => base.price * (1 + 0.004 * k));
      return { ...base, history: h, price: h[h.length - 1] };
    });
    const o = orders(decide(ai, w, sweep()));
    expect(o.some((x) => x.companyId === keep[2] && x.qty > 0)).toBe(true);
    expect(o.every((x) => x.companyId === keep[2])).toBe(true);
  });

  it('aktivisten köper undervärderade bolag upp mot 12 % men inte mer', () => {
    const { w, ai, keep } = world('aktivist', (c, i, ww) => fairAt(c, ww, i === 1 ? 0.6 : 1.1));
    const o = orders(decide(ai, w, sweep()));
    expect(o.some((x) => x.companyId === keep[1] && x.qty > 0)).toBe(true);
    const c = w.companies.find((x) => x.id === keep[1])!;
    const full: World = { ...w, accounts: w.accounts.map((a) => (a.id === ai.accountId ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.floor(s.shares * 0.13), avgCost: 1 })) } : a)) };
    expect(orders(decide(ai, full, sweep())).some((x) => x.companyId === keep[1] && x.qty > 0)).toBe(false);
  });

  it('pensionsförvaltaren köper bara de största bolagen', () => {
    const { w, ai } = world('pensionsförvaltare', (c, _i, ww) => fairAt(c, ww, 1));
    const listed = w.companies.filter((c) => c.status === 'listed');
    const cap = (c: CompanyState) => toSEK(c.price * totalShares(c), c.currency, w.macro);
    const top = new Set([...listed].sort((a, b) => cap(b) - cap(a)).slice(0, 2).map((c) => c.id));
    const o = orders(decide(ai, w, sweep()));
    expect(o.length).toBeGreaterThan(0);
    expect(o.every((x) => top.has(x.companyId) && x.qty > 0)).toBe(true);
  });

  it('bankiren köper bara banker och försäkringsbolag', () => {
    const w0 = createWorld(cfg);
    const p = w0.players.find((x) => x.ai)!;
    const ai: AiPlayer = { ...p.ai!, style: 'bankir', aggression: 1, risk: 0.9, ethics: 0, sectors: ['bank', 'forsakring'], home: 'IS', grudge: {} };
    const o = orders(decide(ai, w0, sweep()));
    expect(o.length).toBeGreaterThan(0);
    for (const x of o) expect(['bank', 'forsakring']).toContain(w0.companies.find((c) => c.id === x.companyId)!.sector);
  });

  it('ägarsfären köper röststarka aktier och säljer aldrig', () => {
    const { w, ai, keep } = world('ägarsfär', (c, _i, ww) => fairAt(c, ww, 0.9));
    const o = orders(decide(ai, w, sweep()));
    expect(o.length).toBeGreaterThan(0);
    for (const x of o) {
      const c = w.companies.find((cc) => cc.id === x.companyId)!;
      const best = Math.max(...c.shareClasses.filter((s) => s.listed).map((s) => s.votesPerShare));
      expect(c.shareClasses.find((s) => s.cls === x.cls)!.votesPerShare).toBe(best);
    }
    const c = w.companies.find((x) => x.id === keep[0])!;
    const rich: World = { ...w, companies: w.companies.map((x) => (keep.includes(x.id) ? fairAt(x, w, 3) : x)), accounts: w.accounts.map((a) => (a.id === ai.accountId ? { ...a, positions: [{ companyId: c.id, cls: c.shareClasses[0].cls, qty: 1000, avgCost: 1 }] } : a)) };
    expect(orders(decide(ai, rich, sweep())).some((x) => x.qty < 0)).toBe(false);
  });

  it('algoritmhandlaren köper efter ett fall och säljer efter en uppgång', () => {
    const { w, ai, keep } = world('algoritmhandlare', (c, i, ww) => {
      const base = fairAt(c, ww, 1);
      if (i === 0) { const h = [...base.history.slice(0, -5), ...[1, 0.98, 0.96, 0.95, 0.93].map((k) => base.price * k)]; return { ...base, history: h, price: h[h.length - 1] }; }
      if (i === 1) { const h = [...base.history.slice(0, -5), ...[1, 1.02, 1.04, 1.05, 1.07].map((k) => base.price * k)]; return { ...base, history: h, price: h[h.length - 1] }; }
      return base;
    });
    const c1 = w.companies.find((x) => x.id === keep[1])!;
    const ww: World = { ...w, accounts: w.accounts.map((a) => (a.id === ai.accountId ? { ...a, positions: [{ companyId: c1.id, cls: c1.shareClasses.find((s) => s.listed)!.cls, qty: 5000, avgCost: 1 }] } : a)) };
    const o = orders(decide(ai, ww, sweep()));
    expect(o.some((x) => x.companyId === keep[0] && x.qty > 0)).toBe(true);
    expect(o.some((x) => x.companyId === keep[1] && x.qty < 0)).toBe(true);
  });

  it('blankaren blankar övervärderade bolag och täcker när kursen kommit ned', () => {
    const { w, ai, keep } = world('blankare', (c, i, ww) => fairAt(c, ww, i === 3 ? 1.6 : i === 4 ? 1.0 : 1.2));
    const c4 = w.companies.find((x) => x.id === keep[4])!;
    const ww: World = { ...w, accounts: w.accounts.map((a) => (a.id === ai.accountId ? { ...a, positions: [{ companyId: c4.id, cls: c4.shareClasses.find((s) => s.listed)!.cls, qty: -5000, avgCost: c4.price * 1.4 }] } : a)) };
    const o = orders(decide(ai, ww, sweep()));
    expect(o.some((x) => x.companyId === keep[3] && x.qty < 0)).toBe(true);
    expect(o.some((x) => x.companyId === keep[4] && x.qty > 0)).toBe(true);
  });

  it('pensionsförvaltaren röstar nej till en fusion med över 50 % premie', () => {
    const w0 = createWorld({ ...cfg, personas: ['person-virtanen'] });
    const listed = w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional);
    const a = listed[0], t = listed[1];
    const aiAcc = w0.players.find((p) => p.ai)!.ai!.accountId;
    const w: World = { ...w0, accounts: w0.accounts.map((x) => (x.id === aiAcc ? { ...x, positions: t.shareClasses.map((s) => ({ companyId: t.id, cls: s.cls, qty: Math.floor(s.shares * 0.5), avgCost: 1 })) } : x)) };
    const ratio = (1.6 * toSEK(t.price, t.currency, w.macro)) / toSEK(a.price, a.currency, w.macro);
    expect(mergePremium(w, a, t, ratio)).toBeGreaterThan(0.5);
    expect(mergeVote(w, HUMAN_ID, a.id, t.id, ratio).passed).toBe(false);
  });
});

describe('personlighet i besluten', () => {
  it('värdeinvesteraren letar oftare i sina favoritbranscher', () => {
    const w0 = createWorld(cfg);
    const p = w0.players.find((x) => x.ai)!;
    const cheap: World = { ...w0, companies: w0.companies.map((c) => (c.status === 'listed' ? fairAt(c, w0, 0.5) : c)) };
    const ai: AiPlayer = { ...p.ai!, style: 'värdeinvesterare', aggression: 1, risk: 0.5, sectors: ['skog'], home: 'IS', grudge: {} };
    let fav = 0, all = 0;
    for (let s = 0; s < 20; s++) {
      let k = s * 7; const rng = { next: () => ((k++ * 0.618034) % 1) * 0.999 * (k === s * 7 + 1 ? 0.2 : 1), state: () => 0 } as unknown as Rng;
      for (const o of orders(decide(ai, cheap, rng))) { all++; const c = cheap.companies.find((x) => x.id === o.companyId)!; if (c.sector === 'skog' || c.country === 'IS') fav++; }
    }
    const share = cheap.companies.filter((c) => c.status === 'listed' && (c.sector === 'skog' || c.country === 'IS')).length / cheap.companies.filter((c) => c.status === 'listed').length;
    expect(all).toBeGreaterThan(0);
    expect(fav / all).toBeGreaterThan(share * 2);
  });
  it('högre riskvilja ger större poster', () => {
    const { w, ai, keep } = world('värdeinvesterare', (c, i, ww) => fairAt(c, ww, 0.5));
    const small: World = { ...w, accounts: w.accounts.map((a) => (a.id === ai.accountId ? { ...a, cashSEK: 1e8 } : a)) };
    const qty = (risk: number) => orders(decide({ ...ai, risk }, small, sweep())).filter((x) => x.companyId === keep[0]).reduce((s, x) => s + x.qty, 0);
    expect(qty(0.9)).toBeGreaterThan(qty(0.1));
  });
});
