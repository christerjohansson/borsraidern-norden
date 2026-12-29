import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { makeDilemma } from '../../src/engine/capital/ethics';
import { withLearning, learningOf } from '../../src/engine/humans';
import { buildView } from '../../src/worker/protocol';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { World } from '../../src/engine/types';
import { REF_CFG } from '../engine/multiplayer-reference';

const H = [{ id: 'p', name: 'Anna', color: '#f6ad55' }, { id: 'h2', name: 'Bo', color: '#63b3ed' }];
const listed = (w: World, i: number) => [...w.companies].filter((c) => c.status === 'listed').sort((a, b) => b.marketCap - a.marketCap)[i];

describe('ögonblicksbilder per spelare', () => {
  it('vyn för A visar A:s konton, tips och dilemman men inte B:s', () => {
    let w = createWorld({ ...REF_CFG, aiCount: 1 }, ALL_COMPANIES, H);
    const c = listed(w, 3), d = listed(w, 6);
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    // Bo köper, bevakar och sätter ett larm; Anna får ett tips och ett dilemma.
    w = applyAction(w, { type: 'order', accountId: 'h2-af', companyId: c.id, cls, qty: 100, actor: 'h2' }).world;
    w = applyAction(w, { type: 'watch', companyId: d.id, on: true, actor: 'h2' }).world;
    w = applyAction(w, { type: 'alert', companyId: d.id, kind: 'över', price: 1e9, actor: 'h2' }).world;
    w = withLearning(w, 'p', (l) => ({ tips: [...l.tips, { id: 't1', contactId: 'portier', companyId: d.id, dir: 1, createdDay: w.day, horizon: 10, insider: false, truth: true, resolved: false }] }));
    w = makeDilemma(w, 'insider', 0.2, 'p');
    w = { ...w, news: [...w.news, { day: w.day, title: 'Bara för Bo', body: '', tone: 'regel', to: 'h2' }, { day: w.day, title: 'För alla', body: '', tone: 'neutral' }] };

    const a = buildView(w, 0, null, 'p', { isHost: true, online: { p: true, h2: false } });
    const b = buildView(w, 0, null, 'h2', { isHost: false, online: { p: true, h2: true } });

    expect(a.me).toBe('p');
    expect(b.me).toBe('h2');
    expect(a.isHost).toBe(true);
    expect(b.isHost).toBe(false);
    expect(a.players.find((p) => p.id === 'h2')!.online).toBe(false);
    expect(b.players.find((p) => p.id === 'h2')!.online).toBe(true);

    expect(a.myAccounts.map((x) => x.id).sort()).toEqual(['p-af', 'p-isk', 'p-kf']);
    expect(b.myAccounts.map((x) => x.id).sort()).toEqual(['h2-af', 'h2-isk', 'h2-kf']);
    expect(a.companies.find((x) => x.id === c.id)!.myQty).toBe(0);
    expect(b.companies.find((x) => x.id === c.id)!.myQty).toBe(100);

    expect(a.watch.watchlist).toEqual([]);
    expect(b.watch.watchlist).toEqual([d.id]);
    expect(b.watch.alerts).toHaveLength(1);
    expect(a.companies.find((x) => x.id === d.id)!.watched).toBe(false);
    expect(b.companies.find((x) => x.id === d.id)!.watched).toBe(true);

    expect(a.contacts.tips.map((t) => t.id)).toEqual(['t1']);
    expect(b.contacts.tips).toHaveLength(0);
    expect(a.capital.dilemmas).toHaveLength(1);
    expect(b.capital.dilemmas).toHaveLength(0);
    expect(a.learning.recentTrades).toHaveLength(0);
    expect(b.learning.recentTrades).toHaveLength(1);

    expect(a.news.map((n) => n.title)).toContain('För alla');
    expect(a.news.map((n) => n.title)).not.toContain('Bara för Bo');
    expect(b.news.map((n) => n.title)).toContain('Bara för Bo');
    expect(learningOf(w, 'h2').alerts).toHaveLength(1);
  });

  it('enspelarvyn är som förut: spelaren är p och värd', () => {
    const w = createWorld(REF_CFG);
    const v = buildView(w, 0);
    expect(v.me).toBe('p');
    expect(v.isHost).toBe(true);
    expect(v.myAccounts.map((x) => x.id).sort()).toEqual(['p-af', 'p-isk', 'p-kf']);
  });
});
