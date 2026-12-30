// Rättelser efter granskningen av 0.14: varje test motsvarar ett fynd.
import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay, netWorthSEK } from '../../src/engine/world';
import { ownCompaniesOf } from '../../src/engine/ownCompanies';
import { ceoCandidates, stepOwnCompanies } from '../../src/engine/ownBoard';
import { bankQuarter, stepSolvency } from '../../src/engine/instruments/banks';
import { stepCampaign, chapterEndDay, CAMPAIGN_START_DAY } from '../../src/engine/campaign';
import { SAVER_MONTH } from '../../src/engine/saver';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 47, startCapitalSEK: 3e9, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
function holding(cash = 1e8): World {
  const w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
  return applyAction(w, { type: 'holdingContribution', amountSEK: cash }).world;
}
function form(w: World, kind: 'operativ' | 'invest' | 'bank' | 'forsakring', capitalSEK: number, name = 'Eget AB'): { w: World; id: string } {
  const r = applyAction(w, { type: 'formCompany', kind, name, sector: 'verkstad', capitalSEK });
  expect(r.error).toBeUndefined();
  return { w: r.world, id: ownCompaniesOf(r.world, 'p').find((c) => c.name === name)!.id };
}
const co = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const corp = (w: World, companyId: string, op: object) => applyAction(w, { type: 'corp', actor: 'p', companyId, op } as never);

describe('granskningen av 0.14', () => {
  it('C1: att bilda och genast likvidera ett eget bolag ger aldrig mer än kapitalet', () => {
    for (const kind of ['invest', 'operativ'] as const) {
      const w0 = holding(1e8);
      const before = netWorthSEK(w0, 'p');
      const { w, id } = form(w0, kind, 2e7);
      const r = corp(w, id, { kind: 'liquidate' });
      expect(r.error).toBeUndefined();
      expect(netWorthSEK(r.world, 'p')).toBeLessThanOrEqual(before + 1);
    }
  });

  it('I1: ett handelsförbud under kapitlet fäller kapitlet även om det hunnit gå ut', () => {
    let w = createWorld({ ...cfg, startCapitalSEK: 1e7, campaign: { chapter: 'noteringsboomen' } });
    w = { ...w, day: CAMPAIGN_START_DAY - 1 };
    w = stepCampaign({ ...w, day: CAMPAIGN_START_DAY });
    w = { ...w, players: w.players.map((p) => (p.id === 'p' ? { ...p, tradingBanUntil: w.day + 63 } : p)) };
    w = stepCampaign({ ...w, day: CAMPAIGN_START_DAY + 1 });
    // Förbudet går ut, och spelaren har slagit index.
    w = { ...w, players: w.players.map((p) => (p.id === 'p' ? { ...p, tradingBanUntil: undefined } : p)), accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: a.cashSEK * 3 } : a)) };
    w = stepCampaign({ ...w, day: chapterEndDay('noteringsboomen') });
    expect(w.campaignResult?.banned).toBe(true);
    expect(w.campaignResult?.passed).toBe(false);
  });

  it('I2: sparläget kan inte blanka', () => {
    let w = createWorld({ ...cfg, startCapitalSEK: 10_000, aiCount: 0, saver: { monthlySEK: 1000 } });
    const c = w.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && x.price < 500)!;
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    const t = applyAction(w, { type: 'transfer', fromAccountId: 'p-isk', toAccountId: 'p-af', amountSEK: 5000 });
    expect(t.error).toBeUndefined();
    w = t.world;
    for (const acc of ['p-isk', 'p-af']) expect(applyAction(w, { type: 'order', accountId: acc, companyId: c.id, cls, qty: -5 }).error).toMatch(/lank|äger/i);
    const bought = applyAction(w, { type: 'order', accountId: 'p-isk', companyId: c.id, cls, qty: 2 }).world;
    expect(applyAction(bought, { type: 'order', accountId: 'p-isk', companyId: c.id, cls, qty: -2 }).error).toBeUndefined();
  });

  it('I4: lägre inlåningsränta får inlåningen att flytta och pengarna ur banken; ingen gratis vinst', () => {
    const w = createWorld(cfg);
    const bank = w.companies.find((c) => c.sector === 'bank' && c.bank && c.status === 'listed')!;
    const base = bankQuarter(bank, w.macro, 0);
    const low = bankQuarter({ ...bank, bank: { ...bank.bank!, depositSpread: -0.01 } }, w.macro, 0);
    const depDrop = base.book.deposits - low.book.deposits;
    expect(depDrop).toBeGreaterThan(0);
    expect(base.book.cash - low.book.cash).toBeCloseTo(depDrop, 0);
    // Kunderna flyttar, och efter några år lönar sig inte en sänkt inlåningsränta: över tio år blir resultatet sämre.
    let a = bank; let b: typeof bank = { ...bank, bank: { ...bank.bank!, depositSpread: -0.01 } };
    let sa = 0, sb = 0;
    for (let q = 0; q < 40; q++) {
      const ra = bankQuarter(a, w.macro, 0), rb = bankQuarter(b, w.macro, 0);
      sa += ra.result; sb += rb.result;
      a = { ...a, bank: ra.book }; b = { ...b, bank: rb.book };
    }
    expect(sb).toBeLessThan(sa);
  });

  it('I5: ett investmentbolag förvaltas av holdingbolaget och anställer ingen vd', () => {
    const { w, id } = form(holding(), 'invest', 2e7);
    expect(applyAction(w, { type: 'hireCeo', companyId: id, index: 0 }).error).toMatch(/investmentbolag/i);
  });

  it('I6: ett eget bolag kan inte noteras i styrelserummet förbi kraven', () => {
    const { w, id } = form(holding(), 'operativ', 2e7);
    expect(corp(w, id, { kind: 'relist', share: 0.2 }).error).toMatch(/Mitt bolag/);
  });

  it('I7: byter du vd i styrelserummet eller blir vd själv slutar den anställda vd:ns lön', () => {
    let { w, id } = form(holding(), 'operativ', 8e7);
    w = applyAction(w, { type: 'hireCeo', companyId: id, index: 0 }).world;
    expect(co(w, id).ceoSalarySEK).toBeGreaterThan(0);
    const replaced = corp(w, id, { kind: 'replaceCeo', style: 'intern' });
    expect(replaced.error).toBeUndefined();
    expect(co(replaced.world, id).ceoSalarySEK).toBeUndefined();
    const self = corp(w, id, { kind: 'appointSelf', salarySEK: 1e6, bonusPct: 0, optionsPct: 0 });
    expect(self.error).toBeUndefined();
    expect(co(self.world, id).ceoSalarySEK).toBeUndefined();
  });

  it('I7: när styrelsen avsätter vd:n slutar också din egen vd-lön', () => {
    let { w, id } = form(holding(), 'operativ', 8e7);
    w = applyAction(w, { type: 'hireCeo', companyId: id, index: 0 }).world;
    w = applyAction(w, { type: 'setBoard', companyId: id, size: 5, chair: 'ledamot' }).world;
    w = { ...w, day: 63 * 10, companies: w.companies.map((c) => (c.id === id ? { ...c, ttmNetIncome: -1e6, lossQuarters: 3, ceoIsPlayer: 'p', ceoPay: { salarySEK: 1e6, bonusPct: 0, optionsPct: 0 } as never } : c)) };
    const after = co(stepOwnCompanies(w), id);
    expect(after.ceoIsPlayer).toBeUndefined();
    expect(after.ceoPay).toBeUndefined();
  });

  it('I8: den som tappat kontrollen över sitt bolag styr inte längre vd och styrelse', () => {
    let { w, id } = form(holding(), 'operativ', 5e7);
    w = { ...w, accounts: w.accounts.map((a) => (a.type === 'HOLDING' ? { ...a, positions: a.positions.map((p) => (p.companyId === id ? { ...p, qty: 100_000 } : p)) } : a.id === 'ai-1-af' || a.ownerId === w.players.find((p) => !p.isHuman)!.id ? { ...a, positions: [...a.positions, { companyId: id, cls: 'A', qty: 900_000, avgCost: 1 }] } : a)) };
    expect(ownCompaniesOf(w, 'p').some((c) => c.id === id)).toBe(false);
    expect(applyAction(w, { type: 'setBoard', companyId: id, size: 3, chair: 'du' }).error).toBeDefined();
  });

  it('I9: utan vd blir marginalen sämre, och en skicklig vd lönar sig i ett normalstort bolag', () => {
    let { w, id } = form(holding(5e8), 'operativ', 4e8);
    expect(co(w, id).ceo.skill).toBeLessThan(0);
    const k = ceoCandidates(w, co(w, id));
    const best = k.reduce((a, b) => (b.skill > a.skill ? b : a));
    const gain = 0.01 * (best.skill - co(w, id).ceo.skill) * co(w, id).revenue;
    expect(gain).toBeGreaterThan(best.salarySEK);
    // Lönen följer bolagets storlek.
    const small = form(holding(1e8), 'operativ', 5e6, 'Litet AB');
    expect(Math.max(...ceoCandidates(small.w, co(small.w, small.id)).map((x) => x.salarySEK))).toBeLessThan(best.salarySEK);
  });

  it('M1: en ogiltig kandidat avvisas', () => {
    const { w, id } = form(holding(), 'operativ', 5e7);
    for (const index of ['length', 'constructor', 3, -1, 1.5]) expect(applyAction(w, { type: 'hireCeo', companyId: id, index } as never).error).toMatch(/kandidat/);
  });

  it('M2: okänd bolagstyp eller bransch avvisas med ett tydligt fel', () => {
    const w = holding();
    expect(applyAction(w, { type: 'formCompany', kind: 'toString', name: 'X AB', capitalSEK: 2e7 } as never).error).toMatch(/bolagstyp/);
    expect(applyAction(w, { type: 'formCompany', kind: 'operativ', name: 'X AB', sector: 'hittepå', capitalSEK: 2e7 } as never).error).toMatch(/bransch/);
  });

  it('M3: försäkringsinställningarna sparar bara de kända fälten', () => {
    let w = holding(2e8);
    const r = form(w, 'forsakring', 1e8, 'Försäkra AB');
    w = { ...r.w, day: 100 };
    const res = corp(w, r.id, { kind: 'insurancePolicy', settings: { pace: 0, premium: 1, reinsurance: 0, equities: 0, prudence: 1, hack: 5 } });
    expect(res.error).toBeUndefined();
    expect(Object.keys(co(res.world, r.id).bank!.insurance!).sort()).toEqual(['equities', 'pace', 'premium', 'prudence', 'reinsurance']);
  });

  it('M4: Finansinspektionen meddelar avveckling bara när den blir av', () => {
    const w0 = createWorld(cfg);
    const ins = w0.companies.find((c) => c.sector === 'forsakring' && c.bank)!;
    const weak = { ...ins, equity: 1, solvencyLowQuarters: 1 };
    const w = { ...w0, day: 63, companies: w0.companies.map((c) => (c.id === ins.id ? weak : c)), ipos: [{ companyId: ins.id, status: 'öppen' } as never] };
    const after = stepSolvency(w);
    expect(after.news.some((n) => n.title.startsWith('Finansinspektionen avvecklar'))).toBe(false);
  });

  it('M5: månadssparandet köper bara för månadsbeloppet och låter annan kassa vara', () => {
    let w = createWorld({ ...cfg, startCapitalSEK: 10_000, aiCount: 0, saver: { monthlySEK: 1000, fund: 'FND:fnd-norden' } });
    for (let d = 0; d < SAVER_MONTH; d++) w = stepDay(w);
    // Spelaren sätter undan 5 000 kr i kassan.
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: a.cashSEK + 5000 } : a)) };
    for (let d = 0; d < SAVER_MONTH; d++) w = stepDay(w);
    expect(w.accounts.find((a) => a.id === 'p-isk')!.cashSEK).toBeGreaterThan(4900);
  });

  it('M6: styrelsen blir densamma om du utser den igen samma kvartal', () => {
    const { w, id } = form(holding(), 'operativ', 5e7);
    const a = applyAction(w, { type: 'setBoard', companyId: id, size: 5, chair: 'ledamot' }).world;
    const b = applyAction({ ...a, day: a.day + 1 }, { type: 'setBoard', companyId: id, size: 5, chair: 'ledamot' }).world;
    expect(co(b, id).board).toEqual(co(a, id).board);
  });
});
