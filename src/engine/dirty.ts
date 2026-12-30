/** Smutsiga knep: rykten, trakasserande stämningar och blankningsrapporter, med risk att åka fast. */
import type { CompanyState, MacroState, World } from './types';
import { createRng, hashStr } from './rng';
import { addHeat, tradingBanned } from './supervision';
import { addKarma } from './capital/ethics';
import { creditSpread } from './instruments/bonds';
import { shiftPrice } from './priceShock';
import { ultimateOwner } from './group';
import { seeConcept } from './learning';
import { fromSEK, toSEK } from './money';
import { totalShares } from './company';
import { capitalShare, holdingsFromAccounts } from './ownership';
import { reconcileControl } from './agm';
import { HUMAN_ID, humans, learningOf, withLearning } from './humans';

export const RUMOUR_DRIFT = 0.06;
export const RUMOUR_HEAT = 15;
export const MANIPULATION_HEAT = 30;
export const RUMOUR_COOLDOWN = 21;
export const RUMOUR_TRADE_WINDOW = 10;
export const LAWSUIT_COST = 2e6;
export const LAWSUIT_DAYS = 126;
export const LAWSUIT_DISMISSED_P = 0.75;
export const LAWSUIT_PENALTY = 5e6;
export const LAWSUIT_SETTLEMENT = 3e6;
export const REPORT_TRUE_DROP = 0.2;
export const REPORT_FALSE_DROP = 0.08;
export const REPORT_REBUTTAL_DAYS = 21;
export const REPORT_FALSE_HEAT = 35;
export const REPORT_COOLDOWN = 63;

/** Minsta kapitalandel för greenmail. */
export const GREENMAIL_MIN = 0.05;
/** Premien när styrelsen köper tillbaka posten. */
export const GREENMAIL_PREMIUM = 0.2;
/** Tillsynsmätaren stiger så här mycket när affären görs. */
export const GREENMAIL_HEAT = 40;
export const GREENMAIL_REFUSED_HEAT = 10;
export const GREENMAIL_COOLDOWN = 126;

/** Betalar styrelsen? Större post ger större chans; kassan måste räcka. */
export function greenmailPays(w: World, c: CompanyState, capital: number, roll: number): boolean {
  const qty = Math.floor(capital * totalShares(c));
  if (c.cash < qty * c.price * (1 + GREENMAIL_PREMIUM)) return false;
  return roll < Math.min(0.8, 0.2 + 2 * capital);
}

/** Bolaget köper tillbaka en ägares hela post med premie; aktierna makuleras. */
export function buyBackStake(w: World, companyId: string, owner: string, premium: number): World {
  const c = w.companies.find((x) => x.id === companyId)!;
  const px = c.price * (1 + premium);
  const pxSEK = toSEK(px, c.currency, w.macro);
  const sold = new Map<string, number>();
  const accounts = w.accounts.map((a) => {
    if (a.ownerId !== owner) return a;
    const mine = a.positions.filter((p) => p.companyId === c.id && p.qty > 0);
    if (!mine.length) return a;
    for (const p of mine) sold.set(p.cls, (sold.get(p.cls) ?? 0) + p.qty);
    const cash = mine.reduce((s, p) => s + p.qty * pxSEK, 0);
    const gain = mine.reduce((s, p) => s + p.qty * (pxSEK - p.avgCost), 0);
    return { ...a, cashSEK: a.cashSEK + cash, realizedGainsYTD: a.realizedGainsYTD + gain, positions: a.positions.filter((p) => !mine.includes(p)) };
  });
  const total = [...sold.values()].reduce((s, q) => s + q, 0);
  return {
    ...w, accounts,
    companies: w.companies.map((x) => (x.id === c.id ? { ...x, cash: x.cash - total * px, equity: x.equity - total * px, shareClasses: x.shareClasses.map((s) => ({ ...s, shares: s.shares - (sold.get(s.cls) ?? 0) })) } : x)),
  };
}
/** Återköp med kontrollen omräknad, eftersom de makulerade aktierna ändrar alla andras andelar. */
export const buyBackStakeAndReconcile = (w: World, companyId: string, owner: string, premium: number): World => reconcileControl(buyBackStake(w, companyId, owner, premium), companyId);

export type DirtyKind = 'rykte' | 'stamning' | 'blankningsrapport' | 'greenmail';
export interface DirtyAction { kind: DirtyKind; companyId: string; dir?: 1 | -1 }

/** Ett bolag med verkliga svagheter: hög kreditspread, förlust, brutna lånevillkor eller dolda reserver. */
export function isWeak(c: CompanyState, _m: MacroState): boolean {
  return creditSpread(c) > 0.04 || c.ttmNetIncome < 0 || (c.property?.breachQuarters ?? 0) > 0 || ((c.hiddenReserves ?? 0) > 0 && (c.policy.hiddenPct ?? 0) > 0);
}

const news = (w: World, title: string, body: string, tone: 'positiv' | 'negativ' | 'neutral' | 'regel', companyId: string, image?: string, to?: string): World =>
  ({ ...w, news: [...w.news, { day: w.day, title, body, tone, companyId, ...(image ? { image } : {}), ...(to ? { to } : {}) }].slice(-500) });
const humanAf = (w: World, who: string) => w.accounts.find((a) => a.ownerId === who && a.type === 'AF');
const payHuman = (w: World, who: string, sek: number): World => {
  const a = humanAf(w, who);
  return a ? { ...w, accounts: w.accounts.map((x) => (x.id === a.id ? { ...x, cashSEK: x.cashSEK + sek } : x)) } : w;
};
const payCompany = (w: World, id: string, sek: number): World =>
  ({ ...w, companies: w.companies.map((c) => (c.id === id ? { ...c, cash: c.cash + fromSEK(sek, c.currency, w.macro) } : c)) });

/** `pays` kan injiceras i tester; annars avgör styrelsen med en deterministisk slump. */
export function dirtyTrick(w: World, a: DirtyAction, HUMAN = HUMAN_ID, pays?: boolean): { world: World; error?: string } {
  const L = learningOf(w, HUMAN);
  const fail = (error: string) => ({ world: w, error });
  const c = w.companies.find((x) => x.id === a.companyId);
  if (!c || c.status !== 'listed') return fail('Bolaget är inte noterat.');
  if (tradingBanned(w, HUMAN)) return fail('Du har handelsförbud från Finansinspektionen och kan inte agera på marknaden just nu.');
  if (c.controllerId && ultimateOwner(w, c.controllerId) === HUMAN) return fail('Du kan inte använda knep mot ett bolag du själv kontrollerar.');
  switch (a.kind) {
    case 'rykte': {
      if (a.dir !== 1 && a.dir !== -1) return fail('Välj om ryktet ska vara positivt eller negativt.');
      const last = L.rumours.filter((r) => r.companyId === c.id).at(-1);
      if (last && w.day - last.day < RUMOUR_COOLDOWN) return fail(`Du spred ett rykte om ${c.name} nyligen. Vänta ${RUMOUR_COOLDOWN - (w.day - last.day)} börsdagar.`);
      let ww: World = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, newsDrift: x.newsDrift + a.dir! * RUMOUR_DRIFT } : x)) };
      ww = news(ww, `Rykten om ${c.name} sprids på börsen`, a.dir > 0 ? 'Det viskas om en stor order och ett möjligt bud. Ingen vill bekräfta.' : 'Det viskas om problem i bolaget och en kommande vinstvarning. Ingen vill bekräfta.', 'neutral', c.id);
      ww = addHeat(ww, HUMAN, RUMOUR_HEAT, `rykten om ${c.name}`);
      // Handel i aktien strax före ryktet räknas också som manipulation.
      const tradedBefore = L.trades.some((t) => t.companyId === c.id && w.day - t.day <= RUMOUR_TRADE_WINDOW);
      if (tradedBefore) ww = seeConcept(addHeat(ww, HUMAN, MANIPULATION_HEAT, `marknadsmanipulation i ${c.name}`), 'marknadsmanipulation', HUMAN);
      const dir = a.dir;
      return { world: withLearning(ww, HUMAN, (l) => ({ rumours: [...l.rumours, { day: w.day, companyId: c.id, dir, ...(tradedBefore ? { flagged: true } : {}) }].slice(-50) })) };
    }
    case 'stamning': {
      if (L.lawsuits.some((l) => l.companyId === c.id)) return fail(`Du har redan en stämning mot ${c.name}.`);
      const acc = humanAf(w, HUMAN);
      if (!acc || acc.cashSEK < LAWSUIT_COST) return fail('Rättegångskostnaden på 2 miljoner kronor ryms inte i kassan.');
      let ww = payHuman(w, HUMAN, -LAWSUIT_COST);
      ww = shiftPrice(ww, c.id, c.price * 0.97);
      ww = news(ww, `${c.name} stäms av en aktieägare`, 'Stämningen gäller ledningens beslut och kan ta ett halvår att avgöra. Bolaget kallar den grundlös.', 'negativ', c.id, 'stamning');
      const id = `ls-${w.nextId}`;
      return { world: withLearning({ ...ww, nextId: w.nextId + 1 }, HUMAN, (l) => ({ lawsuits: [...l.lawsuits, { id, companyId: c.id, startDay: w.day, rulingDay: w.day + LAWSUIT_DAYS }] })) };
    }
    case 'greenmail': {
      const h = holdingsFromAccounts(w.accounts);
      const cap = capitalShare(h, HUMAN, c);
      if (cap < GREENMAIL_MIN) return fail(`Greenmail kräver att du äger minst ${Math.round(GREENMAIL_MIN * 100)} % av kapitalet i ${c.name}.`);
      if (c.greenmailDay !== undefined && w.day - c.greenmailDay < GREENMAIL_COOLDOWN) return fail(`${c.name} fick ett krav nyligen. Vänta ${GREENMAIL_COOLDOWN - (w.day - c.greenmailDay)} börsdagar.`);
      let ww: World = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, greenmailDay: w.day } : x)) };
      const roll = createRng((w.day * 7919 + hashStr(`greenmail:${c.id}`)) >>> 0).next();
      if (!(pays ?? greenmailPays(w, c, cap, roll))) {
        ww = news(ww, `Styrelsen i ${c.name} säger nej till krav på återköp`, 'En storägare har krävt att bolaget köper tillbaka posten till överpris. Styrelsen svarar att ett återköp bara får ske på börsen eller genom ett erbjudande till alla ägare.', 'negativ', c.id);
        return { world: addHeat(ww, HUMAN, GREENMAIL_REFUSED_HEAT, `krav på återköp av egen post i ${c.name}`) };
      }
      ww = buyBackStakeAndReconcile(ww, c.id, HUMAN, GREENMAIL_PREMIUM);
      ww = news(ww, `Hemlig uppgörelse med ${c.name}`, `Styrelsen köpte tillbaka din post med ${Math.round(GREENMAIL_PREMIUM * 100)} % premie. Affären bryter mot reglerna om återköp och kan granskas av Finansinspektionen.`, 'neutral', c.id, undefined, HUMAN);
      ww = addKarma(ww, HUMAN, -20);
      return { world: seeConcept(addHeat(ww, HUMAN, GREENMAIL_HEAT, `greenmail i ${c.name}`), 'greenmail', HUMAN) };
    }
    case 'blankningsrapport': {
      const net = w.accounts.filter((x) => x.ownerId === HUMAN).flatMap((x) => x.positions).filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0);
      if (net >= 0) return fail('En blankningsrapport kräver att du blankar aktien.');
      const last = L.shortReports.filter((r) => r.companyId === c.id).at(-1);
      if (last && w.day - last.day < REPORT_COOLDOWN) return fail(`Du publicerade en rapport om ${c.name} nyligen.`);
      const truthful = isWeak(c, w.macro);
      let ww = shiftPrice(w, c.id, c.price * (1 - (truthful ? REPORT_TRUE_DROP : REPORT_FALSE_DROP)));
      ww = news(ww, `Blankningsrapport sänker ${c.name}`, truthful ? 'Rapporten pekar på svagheter som marknaden förbisett: skuldsättning, förluster eller dolda reserver.' : 'Rapporten anklagar bolaget för att dölja problem. Bolaget säger att den är vilseledande.', 'negativ', c.id, 'blankningsrapport');
      return { world: withLearning(ww, HUMAN, (l) => ({ shortReports: [...l.shortReports, { day: w.day, companyId: c.id, truthful }].slice(-50) })) };
    }
  }
}

/** Handel i en aktie inom tio dagar efter ett eget rykte är marknadsmanipulation (en gång per rykte). */
export function rumourTradeCheck(w: World, companyId: string, HUMAN = HUMAN_ID): World {
  const r = learningOf(w, HUMAN).rumours.find((x) => x.companyId === companyId && !x.flagged && w.day - x.day <= RUMOUR_TRADE_WINDOW);
  if (!r) return w;
  const name = w.companies.find((c) => c.id === companyId)?.name ?? companyId;
  const ww = seeConcept(addHeat(w, HUMAN, MANIPULATION_HEAT, `marknadsmanipulation i ${name}`), 'marknadsmanipulation', HUMAN);
  return withLearning(ww, HUMAN, (l) => ({ rumours: l.rumours.map((x) => (x.day === r.day && x.companyId === r.companyId && !x.flagged ? { ...x, flagged: true } : x)) }));
}

/** Dagligt steg för varje människa: domar i stämningar och bolag som tillbakavisar vilseledande rapporter. */
export function stepDirty(w0: World): World {
  let w = w0;
  for (const h of humans(w0)) w = stepDirtyFor(w, h.id);
  return w;
}

function stepDirtyFor(w0: World, HUMAN: string): World {
  let w = w0;
  const L0 = learningOf(w0, HUMAN);
  for (const l of L0.lawsuits) {
    if (l.rulingDay > w.day) continue;
    const name = w.companies.find((c) => c.id === l.companyId)?.name ?? l.companyId;
    w = withLearning(w, HUMAN, (x) => ({ lawsuits: x.lawsuits.filter((y) => y.id !== l.id) }));
    if (createRng((w.day * 4421 + hashStr(l.id)) >>> 0).next() < LAWSUIT_DISMISSED_P) {
      w = payCompany(payHuman(w, HUMAN, -LAWSUIT_PENALTY), l.companyId, LAWSUIT_PENALTY);
      w = addKarma(w, HUMAN, -15);
      w = news(w, `Domstolen ogillar stämningen mot ${name}`, 'Domstolen bedömer stämningen som trakasserande. Du får betala bolagets rättegångskostnader på 5 miljoner kronor.', 'regel', l.companyId, 'stamning', HUMAN);
    } else {
      w = payCompany(payHuman(w, HUMAN, LAWSUIT_SETTLEMENT), l.companyId, -LAWSUIT_SETTLEMENT);
      w = news(w, `Förlikning med ${name}`, 'Bolaget vill slippa en lång process och betalar 3 miljoner kronor för att stämningen dras tillbaka.', 'neutral', l.companyId, 'stamning', HUMAN);
    }
  }
  for (const r of L0.shortReports) {
    if (r.truthful || w.day - r.day !== REPORT_REBUTTAL_DAYS) continue;
    const c = w.companies.find((x) => x.id === r.companyId);
    if (!c || c.status !== 'listed') continue;
    w = shiftPrice(w, c.id, c.price / (1 - REPORT_FALSE_DROP));
    w = news(w, `${c.name} tillbakavisar blankningsrapporten`, 'Bolaget visar att anklagelserna saknar grund och aktien återhämtar sig. Finansinspektionen granskar vem som låg bakom rapporten.', 'positiv', c.id, 'blankningsrapport');
    w = addKarma(addHeat(w, HUMAN, REPORT_FALSE_HEAT, `vilseledande blankningsrapport om ${c.name}`), HUMAN, -10);
    w = seeConcept(w, 'marknadsmanipulation', HUMAN);
  }
  const keep = (d: number, days: number) => w.day - d <= days;
  return withLearning(w, HUMAN, (l) => ({ rumours: l.rumours.filter((r) => keep(r.day, RUMOUR_COOLDOWN)), shortReports: l.shortReports.filter((r) => keep(r.day, REPORT_COOLDOWN)) }));
}
