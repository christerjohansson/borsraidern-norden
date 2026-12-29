import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, applyAction, HUMAN_ID } from '../../src/engine/world';
import { checkAchievements, stepChallenges } from '../../src/engine/learning';
import { addHeat } from '../../src/engine/supervision';
import { checkAlerts } from '../../src/engine/watch';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 41, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const trades = (n: number) => Array.from({ length: n }, (_, i) => ({ day: i, companyId: 'x', qty: 1, price: 1, avgCost: 1 }));

describe('v0.6.1 – mindre rättningar', () => {
  it('Slog index kräver ett helt års historik', () => {
    const w = createWorld(cfg);
    const short: World = setL({ ...w, day: 1000, indexHistory: [...w.indexHistory, w.indexHistory[0]] }, { history: [1e8, 1.1e8] });
    expect(L(checkAchievements(short)).achievements).not.toContain('slog-index');
    const full: World = setL({ ...w, day: 1000, indexHistory: Array.from({ length: 300 }, () => w.indexHistory[0]) }, { history: Array.from({ length: 300 }, (_, i) => 1e8 * (1 + i / 300)) });
    expect(L(checkAchievements(full)).achievements).toContain('slog-index');
  });

  it('Rent spel kräver två år sedan mätaren senast steg', () => {
    let w: World = setL(createWorld(cfg), { trades: trades(12) });
    w = addHeat({ ...w, day: 100 }, HUMAN_ID, 20, 'test');
    w = { ...w, day: 520, players: w.players.map((p) => (p.id === HUMAN_ID ? { ...p, heat: 0 } : p)) };
    expect(L(checkAchievements(w)).achievements).not.toContain('rent-spel');
    expect(L(checkAchievements({ ...w, day: 610 })).achievements).toContain('rent-spel');
  });

  it('Kontroll för under 100 Mkr räknar bara kontroll som uppstår efter start', () => {
    let w = createWorld(cfg);
    const c = w.companies.find((x) => x.list === 'Small' && !x.fictional && x.currency === 'SEK')!;
    w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)), accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [{ companyId: c.id, cls: c.shareClasses[0].cls, qty: 1000, avgCost: 10 }] } : a)) };
    w = applyAction(w, { type: 'startChallenge', id: 'kontroll-a' }).world;
    expect(L(stepChallenges({ ...w, day: w.day + 1 })).challenges[0].status).toBe('pågår');
  });

  it('kurslarm på bolag som inte längre handlas tas bort med en nyhet', () => {
    let w = createWorld(cfg);
    w = applyAction(w, { type: 'alert', companyId: 'fx-pol', kind: 'över', price: 1e6 }).world;
    w = { ...w, companies: w.companies.map((c) => (c.id === 'fx-pol' ? { ...c, status: 'delisted' as const } : c)) };
    w = checkAlerts(w);
    expect(L(w).alerts).toHaveLength(0);
    expect(w.news.at(-1)?.title).toMatch(/Kurslarmet för Polstjärnan Gruv har tagits bort/);
  });
});

import { squeezeOut, settleBankruptcy } from '../../src/engine/takeover';
import { yearEndTax } from '../../src/engine/accounts';

describe('v0.6.1 – kapitalförsäkring vid inlösen och konkurs', () => {
  const setup = () => {
    const w = createWorld({ ...cfg, aiCount: 1 });
    const c = w.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional)!;
    const kf = w.accounts.find((a) => a.id === 'p-kf')!;
    const ai = w.accounts.find((a) => a.ownerId !== HUMAN_ID && a.type === 'AF')!;
    const ww: World = { ...w, accounts: w.accounts.map((a) => (a.id === kf.id ? { ...a, positions: [{ companyId: c.id, cls: c.shareClasses[0].cls, qty: 100, avgCost: c.price }] } : a)) };
    return { w: ww, c, kfId: kf.id, ai };
  };
  it('tvångsinlösen betalar ut likviden till KF-kontot', () => {
    const { w, c, kfId, ai } = setup();
    const before = w.accounts.find((a) => a.id === kfId)!.cashSEK;
    const after = squeezeOut(w, ai.ownerId, c.id, c.price * 1.2, ai.id).accounts.find((a) => a.id === kfId)!;
    expect(after.positions.filter((p) => p.companyId === c.id)).toHaveLength(0);
    expect(after.cashSEK).toBeCloseTo(before + 100 * c.price * 1.2, 0);
  });
  it('konkurs nollställer KF-innehavet utan att påverka schablonskatten', () => {
    const { w, c, kfId } = setup();
    const kf = settleBankruptcy(w, c.id).accounts.find((a) => a.id === kfId)!;
    expect(kf.positions).toHaveLength(0);
    const t = yearEndTax({ ...kf, realizedGainsYTD: -1e6 }, 0.03, 0.206);
    const t0 = yearEndTax({ ...kf, realizedGainsYTD: 0 }, 0.03, 0.206);
    expect(t).toEqual(t0);
  });
});
