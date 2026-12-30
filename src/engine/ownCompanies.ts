/**
 * Mitt bolag: holdingbolaget bildar egna bolag – investmentbolag, operativa bolag, banker och försäkringsbolag.
 * Bolagen är onoterade (status delisted) och ägs helt av holdingbolaget tills de noteras.
 */
import type { CompanySeed, CompanyState, SectorId, World } from './types';
import { initCompany } from './company';
import { newAccount, portfolioValueSEK } from './accounts';
import { derivMarketValueSEK } from './instruments/trading';
import { fromSEK, toSEK } from './money';
import { scheduleIpo } from './capital/ipo';
import { controls } from './corporate';
import { SECTOR_BY_ID } from '../data/sectors';

export type OwnKind = 'invest' | 'operativ' | 'bank' | 'forsakring';
export const OWN_KINDS: Record<OwnKind, string> = { invest: 'Investmentbolag', operativ: 'Operativt bolag', bank: 'Bank', forsakring: 'Försäkringsbolag' };
/** Holdingbolaget måste vara värt minst så här mycket för att bilda egna bolag och tillsätta vd och styrelse. */
export const OWN_MIN_HOLDING_SEK = 25e6;
/** Minsta kapital i ett nytt bolag. */
export const OWN_MIN_CAPITAL_SEK = 1e6;
/** Tillståndet för bank och försäkring tar så här många börsdagar i spelet. */
export const LICENSE_DAYS = 60;
/** Startkapital i euro: bank enligt lagen om bank- och finansieringsrörelse, försäkring som spelregel. */
const MIN_CAPITAL_EUR: Partial<Record<OwnKind, number>> = { bank: 5e6, forsakring: 4e6 };
export const SHARES = 1_000_000;
/** Ett eget bolag utan anställd vd styrs sämre än med en genomsnittlig vd. */
export const NO_CEO_SKILL = -0.5;
/** Ett eget bolag kan noteras när det egna kapitalet är minst så här stort. */
export const LIST_MIN_EQUITY_SEK = 250e6;
export type ListOwnCompany = { type: 'listOwnCompany'; companyId: string; share: number; actor?: string };

export type FormCompany = { type: 'formCompany'; kind: OwnKind; name: string; sector?: SectorId; capitalSEK: number; actor?: string };

export const minCapitalSEK = (w: World, kind: OwnKind): number => (MIN_CAPITAL_EUR[kind] ?? 0) * w.macro.fx.EUR;
/** Egna bolag som ägaren fortfarande kontrollerar. */
export const ownCompaniesOf = (w: World, owner: string): CompanyState[] => w.companies.filter((c) => c.founder === owner && c.status !== 'bankrupt' && controls(w, owner, c));
export const licensed = (w: World, c: CompanyState): boolean => c.licenseDay === undefined || w.day >= c.licenseDay;

/** Holdingbolagets värde: kassa, aktier och instrument, minus lån. */
export function holdingValueSEK(w: World, owner: string): number {
  const h = w.accounts.find((a) => a.ownerId === owner && a.type === 'HOLDING');
  return h ? portfolioValueSEK(h, w.companies, w.macro) + derivMarketValueSEK(w, h) : 0;
}

const SECTOR: Record<Exclude<OwnKind, 'operativ'>, SectorId> = { invest: 'investmentbolag', bank: 'bank', forsakring: 'forsakring' };

/** Bilda ett eget bolag med pengar från holdingbolaget. */
export function formCompany(w: World, a: FormCompany): { world: World; error?: string } {
  const owner = a.actor ?? 'p';
  const fail = (error: string) => ({ world: w, error });
  const h = w.accounts.find((x) => x.ownerId === owner && x.type === 'HOLDING');
  if (!h) return fail('Egna bolag bildas av ditt holdingbolag. Starta ett holdingbolag först.');
  if (typeof a.kind !== 'string' || !Object.hasOwn(OWN_KINDS, a.kind)) return fail('Okänd bolagstyp.');
  if (a.kind === 'operativ' && a.sector !== undefined && !Object.hasOwn(SECTOR_BY_ID, a.sector)) return fail('Okänd bransch.');
  const name = (a.name ?? '').trim();
  if (name.length < 2 || name.length > 40) return fail('Bolagets namn måste vara 2–40 tecken.');
  if (w.companies.some((c) => c.name.toLowerCase() === name.toLowerCase())) return fail(`Det finns redan ett bolag som heter ${name}.`);
  if (holdingValueSEK(w, owner) < OWN_MIN_HOLDING_SEK) return fail('Holdingbolaget måste vara värt minst 25 Mkr för att bilda egna bolag.');
  if (!(a.capitalSEK >= OWN_MIN_CAPITAL_SEK)) return fail('Kapitalet måste vara minst 1 Mkr.');
  if (a.capitalSEK > h.cashSEK) return fail(`Holdingbolagets kassa räcker inte: det finns ${Math.round(h.cashSEK).toLocaleString('sv-SE')} kr.`);
  const minCap = minCapitalSEK(w, a.kind);
  if (a.capitalSEK < minCap) return fail(`En ${OWN_KINDS[a.kind].toLowerCase()} behöver ett startkapital på minst ${Math.round(minCap / 1e6).toLocaleString('sv-SE')} Mkr (motsvarande ${((MIN_CAPITAL_EUR[a.kind] ?? 0) / 1e6).toLocaleString('sv-SE')} miljoner euro).`);
  const sector: SectorId = a.kind === 'operativ' ? (a.sector ?? 'verkstad') : SECTOR[a.kind];
  if (a.kind === 'operativ' && (['bank', 'forsakring', 'investmentbolag'] as SectorId[]).includes(sector)) return fail('Välj bolagstypen bank, försäkring eller investmentbolag för de branscherna.');

  const id = `eget-${w.nextId}`;
  const cap = a.capitalSEK;
  // Rörelsekapital i kassan; resten bär verksamheten, så att värdet vid start motsvarar kapitalet.
  const cashShare = a.kind === 'invest' ? 0 : a.kind === 'operativ' ? 0.3 : 0.05;
  const revenue = a.kind === 'operativ' ? cap * 0.7 : a.kind === 'invest' ? 1 : cap * 0.02;
  const seed: CompanySeed = {
    id, name, ticker: name.replace(/[^A-Za-zÅÄÖåäö]/g, '').slice(0, 5).toUpperCase() || 'EGET', country: 'SE', list: 'Small', sector, currency: 'SEK',
    shareClasses: [{ cls: 'A', shares: SHARES, votesPerShare: 1, listed: true }],
    marketCap: a.kind === 'invest' ? 1 : cap * (1 - cashShare), revenue, ebit: a.kind === 'operativ' ? revenue * 0.06 : 0, netDebt: 0, dividendPerShare: 0, dataQuality: 'fiktiv', fictional: true,
  };
  const base = initCompany(seed);
  const investId = `${id}-invest`;
  let c: CompanyState = {
    ...base, price: cap / SHARES, history: [cap / SHARES], status: 'delisted', controllerId: owner, founder: owner, ownKind: a.kind,
    cash: cap * cashShare, debt: 0, equity: cap, ttmNetIncome: 0, ceo: { name: 'Ingen vd anställd', skill: NO_CEO_SKILL },
    ...(a.kind === 'invest' ? { investAccountId: investId, investValueLocal: fromSEK(cap, 'SEK', w.macro) } : {}),
    ...(a.kind === 'bank' || a.kind === 'forsakring' ? { licenseDay: w.day + LICENSE_DAYS } : {}),
  };
  if (a.kind === 'bank' || a.kind === 'forsakring') {
    // En ny bank eller ett nytt försäkringsbolag börjar litet: inlåningen eller försäkringsåtagandena är lika stora som kapitalet.
    const assets = cap * 2;
    const alloc = a.kind === 'bank' ? { govBonds: 0.4, mortgages: 0.4, consumer: 0.1, corporate: 0.1, highYield: 0 } : { govBonds: 0.6, mortgages: 0.1, consumer: 0, corporate: 0.3, highYield: 0 };
    c = { ...c, bank: { cash: assets, govBonds: 0, mortgages: 0, consumer: 0, corporate: 0, highYield: 0, deposits: assets - cap, lendingMargin: a.kind === 'bank' ? 0.02 : 0, allocation: alloc } };
  }
  const accounts = w.accounts.map((x) => (x.id === h.id ? { ...x, cashSEK: x.cashSEK - cap, positions: [...x.positions, { companyId: id, cls: 'A', qty: SHARES, avgCost: cap / SHARES, naring: true }] } : x));
  if (a.kind === 'invest') accounts.push(newAccount(investId, `company:${id}`, 'BOLAG', cap));
  const license = c.licenseDay !== undefined ? ` Finansinspektionen prövar tillståndet, som väntas vara klart om ${LICENSE_DAYS} börsdagar.` : '';
  return {
    world: {
      ...w, nextId: w.nextId + 1, accounts, companies: [...w.companies, c],
      news: [...w.news, { day: w.day, title: `${h.name ?? 'Holdingbolaget'} bildar ${name}`, body: `${OWN_KINDS[a.kind]} med ${Math.round(cap / 1e6).toLocaleString('sv-SE')} Mkr i kapital.${license}`, companyId: id, tone: 'neutral' as const }].slice(-500),
    },
  };
}

/** Nyhet den dag tillståndet blir klart. */
export function stepLicenses(w: World): World {
  const done = w.companies.filter((c) => c.licenseDay === w.day && c.founder);
  if (!done.length) return w;
  return { ...w, news: [...w.news, ...done.map((c) => ({ day: w.day, title: `${c.name} får tillstånd av Finansinspektionen`, body: `${c.name} får nu driva ${c.sector === 'bank' ? 'bankrörelse' : 'försäkringsrörelse'}.`, companyId: c.id, tone: 'positiv' as const, to: c.founder }))].slice(-500) };
}

/** Notera ett eget bolag: holdingbolaget säljer 10–50 % av aktierna i en börsintroduktion. */
export function listOwnCompany(w: World, a: ListOwnCompany): { world: World; error?: string } {
  const owner = a.actor ?? 'p';
  const fail = (error: string) => ({ world: w, error });
  const c = w.companies.find((x) => x.id === a.companyId);
  if (!c || c.founder !== owner) return fail('Det här går bara i ditt eget bolag under Mitt bolag.');
  if (c.status !== 'delisted') return fail(`${c.name} är redan noterat.`);
  if (w.ipos.some((i) => i.companyId === c.id && i.status === 'öppen')) return fail(`${c.name} har redan en börsintroduktion på gång.`);
  if (!licensed(w, c)) return fail(`${c.name} kan inte noteras innan tillståndet är klart.`);
  if (toSEK(c.equity, c.currency, w.macro) < LIST_MIN_EQUITY_SEK) return fail('Bolaget måste ha ett eget kapital på minst 250 Mkr för att noteras.');
  if (!(a.share >= 0.1 && a.share <= 0.5)) return fail('Sälj mellan 10 och 50 % av aktierna vid noteringen.');
  const h = w.accounts.find((x) => x.ownerId === owner && x.type === 'HOLDING');
  const held = h?.positions.filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0) ?? 0;
  if (!h || held <= 0) return fail('Holdingbolaget äger inga aktier i bolaget.');
  return { world: scheduleIpo(w, c.id, Math.round(Math.min(held, SHARES) * a.share), h.id) };
}
