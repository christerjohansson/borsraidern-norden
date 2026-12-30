import { INSURANCE_LIMITS } from './instruments/banks';
import type { Account, CompanyState, MacroState, World } from './types';
import { newCompanyBond, callBond } from './instruments/bonds';
import { merge } from './capital/merger';
import { scheduleIpo } from './capital/ipo';
import { rightsIssueWorld, directedIssueWorld } from './capital/emission';
import { spinOff, liquidate, distributeShares } from './capital/restructure';
import { appointSelf } from './capital/ceo';
import { ultimateOwner } from './group';
import { restoreRng } from './rng';
import { totalShares } from './company';
import { toSEK, fromSEK } from './money';
import { newAccount } from './accounts';
import { holdingsFromAccounts, voteShare } from './ownership';
import { controllersOf } from './group';
import { SECTOR_BY_ID } from '../data/sectors';
import { RULES } from '../data/rules';
import { fairValuePerShare } from './pricing';
import { sellProperties, buyProperties, fixedAllIn } from './property';

export type CorpOp =
  | { kind: 'dividendPolicy'; payoutRatio: number }
  | { kind: 'extraDividend'; perShare: number }
  | { kind: 'buyback'; amountLocal: number }
  | { kind: 'rdBudget'; pct: number }
  | { kind: 'marketingBudget'; pct: number }
  | { kind: 'costProgram'; size: 'liten' | 'stor' }
  | { kind: 'replaceCeo'; style: 'intern' | 'stjärna' }
  | { kind: 'divest'; share: number }
  | { kind: 'borrow'; amountLocal: number }
  | { kind: 'repay'; amountLocal: number }
  | { kind: 'autopilot'; on: boolean }
  | { kind: 'fundInvest'; amountLocal: number }
  | { kind: 'withdrawInvest'; amountLocal: number }
  | { kind: 'issueBond'; amountLocal: number; years: 3 | 5 | 7; convertible: boolean }
  | { kind: 'hedge'; share: number }
  | { kind: 'relist'; share: number }
  | { kind: 'spinOff'; share: number; name: string }
  | { kind: 'liquidate' }
  | { kind: 'appointSelf'; salarySEK: number; bonusPct: number; optionsPct: number }
  | { kind: 'hiddenReserves'; pct: number }
  | { kind: 'rightsIssue'; amountLocal: number; discount: number }
  | { kind: 'directedIssue'; amountLocal: number; toAccountId: string }
  | { kind: 'bankPolicy'; allocation: import('./instruments/types').BankAllocation; lendingMargin: number }
  | { kind: 'bankLoanPolicy'; ownerId: string; action: 'vägra' | 'säg_upp' }
  | { kind: 'insurancePolicy'; settings: import('./instruments/types').InsuranceSettings }
  | { kind: 'depositRate'; spread: number }
  | { kind: 'sellProperty'; share: number }
  | { kind: 'buyProperty'; amountLocal: number }
  | { kind: 'rateHedge'; share: number; years: 2 | 5 | 10 }
  | { kind: 'callBond'; bondId: string }
  | { kind: 'merge'; targetId: string; ratio: number }
  | { kind: 'distributeShares'; subsidiaryId: string };

export const MAX_BUDGET = 0.3;
/** Kovenant: räntebärande skuld högst 4 × rörelseresultatet. */
export const COVENANT_DEBT_EBIT = 4;
const COST_PROGRAM = { liten: { cost: 0.02, gain: 0.015, strike: 0 }, stor: { cost: 0.05, gain: 0.04, strike: 0.15 } };
const CEO = { intern: { pct: 0.002, min: 5e6, mu: 0 }, stjärna: { pct: 0.006, min: 15e6, mu: 0.3 } };
export const FIRST = ['Anna', 'Erik', 'Maria', 'Lars', 'Karin', 'Johan', 'Eva', 'Mikael', 'Sara', 'Anders', 'Linnea', 'Fredrik', 'Ingrid', 'Henrik', 'Sofia', 'Magnus'];
export const LAST = ['Lindqvist', 'Holmberg', 'Sandström', 'Ekdahl', 'Bergkvist', 'Nyström', 'Åkerlund', 'Hägg', 'Falk', 'Strand', 'Wikström', 'Lund'];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fmt = (v: number) => Math.round(v).toLocaleString('sv-SE');

/** Får aktören styra bolaget? Kräver över 50 % av rösterna, direkt eller via koncern, eller ordförandeposten och minst 20 %. */
export function controls(w: World, actor: string, c: CompanyState): boolean {
  const ctrl = controllersOf(w);
  const h = holdingsFromAccounts(w.accounts);
  const v = voteShare(h, actor, c, ctrl);
  if (v > 0.5) return true;
  // En ordförande vald på årsstämman styr med minst 20 % av rösterna, om ingen annan har över hälften.
  if (!c.chairId || ultimateOwner(w, c.chairId) !== ultimateOwner(w, actor) || v < 0.2 - 1e-9) return false;
  return !w.players.some((p) => p.id !== ultimateOwner(w, actor) && voteShare(h, p.id, c, ctrl) > 0.5);
}

/** Gemensam rutin: betala ett belopp per aktie till alla innehavare (långa får, blankare betalar). */
export function payPerShare(w: World, c: CompanyState, perShare: number): Account[] {
  return w.accounts.map((a) => {
    const mine = a.positions.filter((p) => p.companyId === c.id);
    const q = mine.reduce((s, p) => s + p.qty, 0);
    if (q === 0) return a;
    const amt = toSEK(q * perShare, c.currency, w.macro);
    const isCorp = a.type === 'HOLDING' || a.type === 'BOLAG';
    const taxable = isCorp && !mine.some((p) => p.naring) ? amt : 0;
    return { ...a, cashSEK: a.cashSEK + amt, dividendsYTD: a.dividendsYTD + Math.max(0, amt), taxableYTD: a.taxableYTD + taxable };
  });
}

export function applyCorp(w: World, actor: string, companyId: string, op: CorpOp): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c) return { world: w, error: 'Okänt bolag.' };
  if (c.status === 'bankrupt') return { world: w, error: `${c.name} är i konkurs.` };
  if (!controls(w, actor, c)) return { world: w, error: `Du kontrollerar inte ${c.name}. Styrelseåtgärder kräver mer än 50 % av rösterna, eller att du är vald ordförande och har minst 20 %.` };
  const fail = (error: string) => ({ world: w, error });
  const ban = w.players.find((p) => p.id === ultimateOwner(w, actor))?.banUntilDay;
  if (ban !== undefined && w.day <= ban) return fail(`Du har näringsförbud och får inte styra bolag förrän efter dag ${ban}.`);
  if (w.antitrustCases?.some((x) => x.companyId === c.id && x.status === 'utreds')) return fail('Konkurrensverket utreder affären. Du kan inte styra bolaget förrän beslutet kommit.');
  const set = (patch: Partial<CompanyState>, extra: Partial<World> = {}, news?: { title: string; body: string }) => ({
    world: {
      ...w, ...extra,
      companies: (extra.companies ?? w.companies).map((x) => (x.id === c.id ? { ...x, ...patch } : x)),
      news: news ? [...w.news, { day: w.day, title: news.title, body: news.body, companyId: c.id, tone: 'neutral' as const }].slice(-500) : w.news,
    },
  });
  const shares = totalShares(c);

  switch (op.kind) {
    case 'dividendPolicy':
      if (!(op.payoutRatio >= 0 && op.payoutRatio <= 1)) return fail('Utdelningsandelen måste vara mellan 0 och 100 %.');
      return set({ policy: { ...c.policy, payoutRatio: op.payoutRatio } });
    case 'rdBudget':
    case 'marketingBudget': {
      if (!(op.pct >= 0 && op.pct <= MAX_BUDGET)) return fail(`Budgeten måste vara mellan 0 och ${MAX_BUDGET * 100} % av omsättningen.`);
      return set({ policy: { ...c.policy, [op.kind === 'rdBudget' ? 'rdPct' : 'marketingPct']: op.pct } });
    }
    case 'autopilot':
      return set({ policy: { ...c.policy, autopilot: op.on } });
    case 'extraDividend': {
      if (!(op.perShare > 0)) return fail('Ange ett positivt belopp per aktie.');
      const total = op.perShare * shares;
      if (total > c.cash) return fail(`Bolagets kassa räcker inte: extrautdelningen kostar ${fmt(total)} ${c.currency} men kassan är ${fmt(c.cash)} ${c.currency}.`);
      const accounts = payPerShare(w, c, op.perShare);
      return set({ cash: c.cash - total, equity: c.equity - total, price: Math.max(0.01, c.price - op.perShare) }, { accounts },
        { title: `${c.name} beslutar om extrautdelning`, body: `${op.perShare.toFixed(2)} ${c.currency} per aktie betalas ut till alla aktieägare.` });
    }
    case 'buyback': {
      if (!(Number.isFinite(op.amountLocal) && op.amountLocal > 0)) return fail('Ange ett positivt belopp för återköpet.');
      if (c.status !== 'listed') return fail('Återköp kräver att bolaget är noterat.');
      const sc = [...c.shareClasses].filter((s) => s.listed).sort((a, b) => b.shares - a.shares)[0];
      const held = w.accounts.reduce((s, a) => s + a.positions.filter((p) => p.companyId === c.id && p.cls === sc.cls && p.qty > 0).reduce((x, p) => x + p.qty, 0), 0);
      const free = sc.shares - held;
      const cap = Math.max(0, Math.floor(c.dailyLiquidity * shares - (w.filledToday[c.id] ?? 0) * shares));
      const qty = Math.min(Math.floor(op.amountLocal / c.price), cap, Math.max(0, free - 1));
      if (qty <= 0) return fail('Inga aktier kan återköpas idag (likviditet eller fria aktier saknas).');
      const avg = c.price * (1 + (qty / shares / c.dailyLiquidity) * 0.005);
      const cost = qty * avg;
      if (cost > c.cash) return fail(`Bolagets kassa räcker inte för återköpet (${fmt(cost)} ${c.currency}).`);
      const flow = qty / shares;
      return set({ cash: c.cash - cost, equity: c.equity - cost, shareClasses: c.shareClasses.map((s) => (s.cls === sc.cls ? { ...s, shares: s.shares - qty } : s)) },
        { filledToday: { ...w.filledToday, [c.id]: (w.filledToday[c.id] ?? 0) + flow }, flowToday: { ...w.flowToday, [c.id]: (w.flowToday[c.id] ?? 0) + flow } },
        { title: `${c.name} återköper aktier`, body: `${qty.toLocaleString('sv-SE')} aktier köps tillbaka och makuleras.` });
    }
    case 'costProgram': {
      const p = COST_PROGRAM[op.size];
      const cost = p.cost * c.ttmRevenue;
      if (w.day - c.lastCostProgramDay < 252) return fail('Ett nytt kostnadsprogram kan starta tidigast ett år efter det förra.');
      if (cost > c.cash) return fail(`Bolagets kassa räcker inte för kostnadsprogrammet (${fmt(cost / 1e6)} M${c.currency}). Låna först eller sälj tillgångar.`);
      const rng = restoreRng(w.rngState);
      const strike = rng.next() < p.strike;
      const gain = Math.max(c.restructuring?.marginGain ?? 0, p.gain); // ersätter, staplas inte
      const res = set({
        cash: c.cash - cost, equity: c.equity - cost, lastCostProgramDay: w.day,
        restructuring: { marginGain: gain, startsDay: w.day + 126 },
        ttmRevenue: strike ? c.ttmRevenue * 0.98 : c.ttmRevenue,
        newsDrift: c.newsDrift + (strike ? -0.04 : 0.02),
      }, { rngState: rng.state() }, {
        title: `${c.name} inleder ${op.size === 'stor' ? 'stort' : 'litet'} kostnadsprogram`,
        body: `Engångskostnad ${fmt(cost / 1e6)} M${c.currency} för varsel och avveckling enligt LAS. Marginalen väntas förbättras om ett halvår.${strike ? ' Facket svarar med strejk – försäljningen påverkas.' : ''}`,
      });
      return res;
    }
    case 'replaceCeo': {
      const p = CEO[op.style];
      const cost = Math.max(p.min, p.pct * c.ttmRevenue);
      if (cost > c.cash) return fail('Bolagets kassa räcker inte till avgångsvederlaget.');
      const rng = restoreRng(w.rngState);
      let name = c.ceo.name;
      while (name === c.ceo.name) name = `${FIRST[rng.int(0, FIRST.length - 1)]} ${LAST[rng.int(0, LAST.length - 1)]}`;
      const skill = clamp(p.mu + 0.3 * rng.normal(), -1, 1);
      return set({ ceoIsPlayer: undefined, ceoPay: undefined, ceoSalarySEK: undefined, cash: c.cash - cost, equity: c.equity - cost, ceo: { name, skill } }, { rngState: rng.state() },
        { title: `Ny VD i ${c.name}`, body: `${c.ceo.name} lämnar. ${name} tillträder ${op.style === 'stjärna' ? 'efter en extern rekrytering' : 'efter internrekrytering'}. Avgångsvederlag ${fmt(cost / 1e6)} M${c.currency}.` });
    }
    case 'divest': {
      if (!(op.share >= 0.1 && op.share <= 0.5)) return fail('Avyttra mellan 10 och 50 % av verksamheten.');
      if (w.day - (c.lastDivestDay ?? -1e9) < 252) return fail('Nästa avyttring kan göras tidigast ett år efter den förra.');
      const k = 1 - op.share;
      // Köparen betalar 90 % av verksamhetens egen värdering (företagsvärde enligt marknadens värderingsmodell).
      const ev = Math.max(0, fairValuePerShare(c, w.macro) * shares - (c.investValueLocal ?? 0) + c.debt - c.cash);
      const proceeds = op.share * ev * 0.9;
      return set({
        cash: c.cash + proceeds, ttmRevenue: c.ttmRevenue * k, ttmEbit: c.ttmEbit * k, ttmNetIncome: c.ttmNetIncome * k,
        revenue: c.revenue * k, ebit: c.ebit * k, marketCap: c.marketCap * k, netDebt: c.netDebt * k, rdStock: c.rdStock * k, brandStock: c.brandStock * k, lastDivestDay: w.day,
      }, {}, { title: `${c.name} säljer affärsområde`, body: `${Math.round(op.share * 100)} % av verksamheten avyttras för ${fmt(proceeds / 1e6)} M${c.currency}.` });
    }
    case 'borrow': {
      if (!(op.amountLocal > 0)) return fail('Ange ett positivt belopp.');
      if (c.debt + op.amountLocal > COVENANT_DEBT_EBIT * Math.max(0, c.ttmEbit))
        return fail(`Banken säger nej: kovenanten tillåter högst ${COVENANT_DEBT_EBIT} × rörelseresultatet i skuld (${fmt(Math.max(0, COVENANT_DEBT_EBIT * c.ttmEbit - c.debt) / 1e6)} M${c.currency} kvar).`);
      return set({ debt: c.debt + op.amountLocal, cash: c.cash + op.amountLocal });
    }
    case 'bankPolicy': {
      if (!c.bank) return fail(`${c.name} är varken bank eller försäkringsbolag.`);
      const vals = Object.values(op.allocation);
      if (vals.some((v) => !(v >= 0)) || Math.abs(vals.reduce((s, v) => s + v, 0) - 1) > 1e-6) return fail('Allokeringen måste summera till 100 %.');
      if (c.sector === 'bank' ? !(op.lendingMargin >= 0.005 && op.lendingMargin <= 0.06) : !(op.lendingMargin >= 0 && op.lendingMargin <= 0.06)) return fail('Utlåningsmarginalen ska vara mellan 0,5 och 6 %.');
      return set({ bank: { ...c.bank, allocation: { ...op.allocation }, lendingMargin: op.lendingMargin } });
    }
    case 'insurancePolicy': {
      if (!c.bank || c.sector !== 'forsakring') return fail(`${c.name} är inget försäkringsbolag.`);
      for (const [k, [lo, hi, label]] of Object.entries(INSURANCE_LIMITS) as [keyof typeof INSURANCE_LIMITS, [number, number, string]][]) {
        const v = op.settings[k];
        if (!(v >= lo && v <= hi)) return fail(`${label} ska vara mellan ${String(lo).replace('.', ',')} och ${String(hi).replace('.', ',')}.`);
      }
      const s = op.settings;
      return set({ bank: { ...c.bank, insurance: { pace: s.pace, premium: s.premium, reinsurance: s.reinsurance, equities: s.equities, prudence: s.prudence } } });
    }
    case 'depositRate': {
      if (!c.bank || c.sector !== 'bank') return fail(`${c.name} är ingen bank.`);
      if (!(op.spread >= -0.01 && op.spread <= 0.01)) return fail('Inlåningsräntan kan ligga högst 1 procentenhet under eller över den vanliga inlåningsräntan.');
      return set({ bank: { ...c.bank, depositSpread: op.spread } });
    }
    case 'bankLoanPolicy': {
      if (c.sector !== 'bank') return fail(`${c.name} är ingen bank.`);
      const targets = w.accounts.filter((a) => a.ownerId === op.ownerId && a.lenderId === c.id);
      if (!targets.length) return fail('Den ägaren har inga lån i banken.');
      const name = w.players.find((p) => p.id === op.ownerId)?.name ?? op.ownerId;
      return set({}, { accounts: w.accounts.map((a) => (targets.includes(a) ? (op.action === 'vägra' ? { ...a, loanRefused: true } : { ...a, loanRefused: true, loanCallDeadline: w.day + 63 }) : a)) },
        { title: `${c.name} ${op.action === 'vägra' ? 'stoppar krediten till' : 'säger upp lånen för'} ${name}`, body: op.action === 'vägra' ? 'Inga nya lån beviljas.' : 'Lånen ska lösas inom tre månader.' });
    }
    case 'hiddenReserves':
      if (!(op.pct >= 0 && op.pct <= 0.05)) return fail('Andelen ska vara mellan 0 och 5 % av omsättningen.');
      return set({ policy: { ...c.policy, hiddenPct: op.pct } });
    case 'appointSelf':
      return appointSelf(w, ultimateOwner(w, actor), c.id, op.salarySEK, op.bonusPct, op.optionsPct);
    case 'spinOff':
      return spinOff(w, c.id, op.share, op.name);
    case 'liquidate':
      return liquidate(w, c.id);
    case 'rightsIssue':
      return rightsIssueWorld(w, c.id, op.amountLocal, op.discount);
    case 'directedIssue': {
      if (voteShare(holdingsFromAccounts(w.accounts), actor, c, controllersOf(w)) < 2 / 3) return fail('En riktad emission kräver att stämman beslutar med minst två tredjedelar av rösterna.');
      if (c.status !== 'listed') return fail('Bara noterade bolag kan göra riktad emission i spelet.');
      const buyer = w.accounts.find((a) => a.id === op.toAccountId);
      if (!buyer || ultimateOwner(w, buyer.ownerId) !== ultimateOwner(w, actor)) return fail('En riktad emission kan bara gå till dina egna konton.');
      return directedIssueWorld(w, c.id, op.amountLocal, op.toAccountId);
    }
    case 'relist': {
      if (c.founder) return fail('Ditt eget bolag noteras under Mitt bolag, när kraven på eget kapital och tillstånd är uppfyllda.');
      if (c.status !== 'delisted') return fail('Bara avnoterade bolag kan återintroduceras på börsen.');
      if (!(op.share >= 0.1 && op.share <= 0.5)) return fail('Sälj mellan 10 och 50 % av aktierna vid noteringen.');
      if (w.ipos.some((x) => x.companyId === c.id && x.status === 'öppen')) return fail('En börsintroduktion pågår redan.');
      const holder = w.accounts.filter((a) => a.positions.some((p) => p.companyId === c.id && p.qty > 0))
        .sort((x, y) => y.positions.filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0) - x.positions.filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0))[0];
      if (!holder) return fail('Inga aktier att sälja.');
      const held = holder.positions.filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0);
      return { world: scheduleIpo(w, c.id, Math.min(held, Math.round(shares * op.share)), holder.id) };
    }
    case 'hedge': {
      if (!(op.share >= 0 && op.share <= 1)) return fail('Säkringsandelen ska vara mellan 0 och 100 %.');
      return set({ policy: { ...c.policy, hedge: op.share } });
    }
    case 'issueBond': {
      if (!(op.amountLocal > 0)) return fail('Ange ett positivt belopp.');
      if (c.debt + op.amountLocal > COVENANT_DEBT_EBIT * Math.max(0, c.ttmEbit))
        return fail(`Emissionen bryter kovenanten: högst ${COVENANT_DEBT_EBIT} × rörelseresultatet i skuld (${fmt(Math.max(0, COVENANT_DEBT_EBIT * c.ttmEbit - c.debt) / 1e6)} M${c.currency} kvar).`);
      const issue = newCompanyBond(w, c, op.amountLocal, op.years, op.convertible);
      return set({ debt: c.debt + op.amountLocal, cash: c.cash + op.amountLocal }, { bonds: [...w.bonds, issue], nextId: w.nextId + 1 },
        { title: `${c.name} ger ut ${op.convertible ? 'konvertibler' : 'obligationer'}`, body: `${fmt(op.amountLocal / 1e6)} M${c.currency} på ${op.years} år med ${(issue.coupon * 100).toFixed(2).replace('.', ',')} % kupong.` });
    }
    case 'merge': return merge(w, actor, c.id, op.targetId, op.ratio);
    case 'distributeShares': return distributeShares(w, c.id, op.subsidiaryId);
    case 'callBond': {
      const b = w.bonds.find((x) => x.id === op.bondId);
      if (!b || b.issuer !== c.id) return fail(`Obligationen är inte utgiven av ${c.name}.`);
      return callBond(w, op.bondId, true);
    }
    case 'sellProperty': {
      if (!c.property) return fail(`${c.name} äger inga förvaltningsfastigheter.`);
      if (!(op.share > 0 && op.share <= 0.5)) return fail('Du kan sälja mellan 1 och 50 % av fastigheterna åt gången.');
      const n = sellProperties(c, op.share, 0.05);
      return set(n, {}, { title: `${c.name} säljer fastigheter`, body: `${Math.round(op.share * 100)} % av beståndet säljs för ${fmt((c.property.valueLocal * op.share * 0.95) / 1e6)} M${c.currency}. Skulden amorteras.` });
    }
    case 'buyProperty': {
      if (!c.property) return fail(`${c.name} äger inga förvaltningsfastigheter.`);
      if (!(op.amountLocal > 0)) return fail('Ange ett positivt belopp.');
      if (c.cash < op.amountLocal * 1.03 * 0.5) return fail(`Kassan räcker inte: hälften av köpeskillingen måste betalas kontant (${fmt((op.amountLocal * 1.03 * 0.5) / 1e6)} M${c.currency}).`);
      const n = buyProperties(c, op.amountLocal, w.day);
      return set(n, {}, { title: `${c.name} köper fastigheter`, body: `Fastigheter för ${fmt(op.amountLocal / 1e6)} M${c.currency} köps, hälften med lån.` });
    }
    case 'rateHedge': {
      if (!(op.share >= 0 && op.share <= 1)) return fail('Andelen bunden ränta måste vara mellan 0 och 100 %.');
      if (![2, 5, 10].includes(op.years)) return fail('Löptiden måste vara 2, 5 eller 10 år.');
      if (c.property) {
        // Bara den nya delen binds till dagens ränta; den befintliga bindningen ligger kvar.
        const pb = c.property, market = Math.max(0.005, fixedAllIn(w, c, op.years, pb.margin) - (pb.rateDiscount ?? 0));
        const more = op.share > pb.fixedShare;
        const rate = more ? (pb.fixedShare * pb.fixedRate + (op.share - pb.fixedShare) * market) / op.share : pb.fixedRate;
        const fixedYears = more ? Math.max(pb.fixedYears ?? 3, op.years) : (pb.fixedYears ?? 3);
        return set({ property: { ...pb, fixedShare: op.share, fixedRate: rate, fixedYears } }, {}, { title: `${c.name} ${more ? 'binder mer av räntan' : 'ändrar räntebindningen'}`, body: `${Math.round(op.share * 100)} % av skulden har nu bunden ränta, i snitt ${(rate * 100).toFixed(2).replace('.', ',')} %.` });
      }
      const rate = fixedAllIn(w, c, op.years);
      return set({ rateFix: { share: op.share, rate, untilDay: w.day + op.years * 252 } }, {}, { title: `${c.name} binder räntan`, body: `${Math.round(op.share * 100)} % av skulden binds med ränteswap på ${op.years} år till ${(rate * 100).toFixed(2).replace('.', ',')} %.` });
    }
    case 'repay': {
      const amt = Math.min(op.amountLocal, c.debt, c.cash);
      if (!(amt > 0)) return fail('Ingen skuld att amortera eller ingen kassa.');
      return set({ debt: c.debt - amt, cash: c.cash - amt });
    }
    case 'fundInvest': {
      if (!(op.amountLocal > 0) || op.amountLocal > c.cash) return fail('Beloppet måste vara positivt och rymmas i bolagets kassa.');
      const id = c.investAccountId ?? `${c.id}-invest`;
      const exists = w.accounts.some((a) => a.id === id);
      const sek = toSEK(op.amountLocal, c.currency, w.macro);
      const accounts = exists
        ? w.accounts.map((a) => (a.id === id ? { ...a, cashSEK: a.cashSEK + sek } : a))
        : [...w.accounts, newAccount(id, `company:${c.id}`, 'BOLAG', sek)];
      return set({ cash: c.cash - op.amountLocal, investAccountId: id, investValueLocal: c.investValueLocal + op.amountLocal }, { accounts });
    }
    case 'withdrawInvest': {
      const acc = w.accounts.find((a) => a.id === c.investAccountId);
      const sek = toSEK(op.amountLocal, c.currency, w.macro);
      const netValue = acc ? acc.cashSEK - acc.loanSEK + acc.positions.reduce((s2, p) => { const x = w.companies.find((y) => y.id === p.companyId); return x ? s2 + toSEK(p.qty * x.price, x.currency, w.macro) : s2; }, 0) : 0;
      if (!acc || !(op.amountLocal > 0) || sek > acc.cashSEK + 1e-6 || sek > netValue + 1e-6) return fail('Investeringskontot har inte så mycket fria likvida medel.');
      return set({ cash: c.cash + op.amountLocal, investValueLocal: Math.max(0, c.investValueLocal - op.amountLocal) },
        { accounts: w.accounts.map((a) => (a.id === acc.id ? { ...a, cashSEK: a.cashSEK - sek } : a)) });
    }
  }
}

export { fromSEK, RULES };
export type { MacroState };

/** Regelstyrda beslut för bolag på autopilot eller med AI-ägare. Körs varje kvartal. */
export function autopilotDecisions(c: CompanyState, _m: MacroState, day: number): CorpOp[] {
  const ops: CorpOp[] = [];
  const s = SECTOR_BY_ID[c.sector];
  const leverage = c.ttmEbit > 0 ? (c.debt - c.cash) / c.ttmEbit : Infinity;
  if (leverage > COVENANT_DEBT_EBIT && c.policy.payoutRatio > 0) ops.push({ kind: 'dividendPolicy', payoutRatio: Math.max(0, c.policy.payoutRatio - 0.2) });
  const normalMargin = c.revenue > 0 ? c.ebit / c.revenue : s.typiskMarginal;
  const margin = c.ttmRevenue > 0 ? c.ttmEbit / c.ttmRevenue : 0;
  if (margin < normalMargin - 0.03 && day - c.lastCostProgramDay >= 252) ops.push({ kind: 'costProgram', size: 'liten' });
  const toward = (cur: number, base: number) => cur + (base - cur) * 0.25;
  if (Math.abs(c.policy.rdPct - s.baseRd) > 0.002) ops.push({ kind: 'rdBudget', pct: toward(c.policy.rdPct, s.baseRd) });
  if (Math.abs(c.policy.marketingPct - s.baseMarketing) > 0.002) ops.push({ kind: 'marketingBudget', pct: toward(c.policy.marketingPct, s.baseMarketing) });
  return ops;
}
