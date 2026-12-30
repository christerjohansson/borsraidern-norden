/** Spelaren som VD: lön, bonus och personaloptioner. */
import type { CompanyState, MacroState, World } from '../types';
import { TRADING_DAYS_PER_YEAR } from '../types';
import { toSEK, fromSEK } from '../money';
import { totalShares } from '../company';
import { optionKey, thirdFriday } from '../instruments/options';
import { OPTION_CONTRACT } from '../instruments/trading';
import { gameDateObj } from '../../media/calendar';

/** Brytpunkt för statlig inkomstskatt 2026 (förenklat): 32 % under, 52 % över. */
export const BRYTPUNKT = 643_100;
export const serviceTax = (gross: number) => Math.max(0, Math.min(gross, BRYTPUNKT)) * 0.32 + Math.max(0, gross - BRYTPUNKT) * 0.52;

export interface CeoPay { salarySEK: number; bonusPct: number; startEbit: number }

/** Bonus: andel av förbättringen i rörelseresultat (SEK), högst tre årslöner. */
export function ceoBonusSEK(c: CompanyState, pay: CeoPay, m: MacroState): number {
  const gain = toSEK(c.ttmEbit - pay.startEbit, c.currency, m);
  return gain > 0 ? Math.min(3 * pay.salarySEK, pay.bonusPct * gain) : 0;
}

/** Utse spelaren till VD med lön, bonus och personaloptioner (köpoptioner på tre år, lösen = dagens kurs). */
export function appointSelf(w: World, actor: string, companyId: string, salarySEK: number, bonusPct: number, optionsPct: number): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId)!;
  if (c.ceoIsPlayer) return { world: w, error: 'Du är redan VD i bolaget.' };
  if (!(salarySEK >= 0 && salarySEK <= 50e6)) return { world: w, error: 'Lönen ska vara mellan 0 och 50 miljoner kronor.' };
  if (!(bonusPct >= 0 && bonusPct <= 0.05)) return { world: w, error: 'Bonusen ska vara högst 5 % av resultatförbättringen.' };
  if (!(optionsPct >= 0 && optionsPct <= 0.03)) return { world: w, error: 'Personaloptionerna får gälla högst 3 % av aktierna.' };
  const player = w.players.find((p) => p.id === actor);
  const d = gameDateObj(w.day);
  const expiry = thirdFriday(d.getUTCFullYear() + 3, d.getUTCMonth());
  const contracts = Math.floor((optionsPct * totalShares(c)) / OPTION_CONTRACT);
  const strike = +c.price.toFixed(2);
  const key = optionKey(c.id, true, strike, expiry);
  const accId = `${actor}-af`;
  const pay: CeoPay = { salarySEK, bonusPct, startEbit: c.ttmEbit };
  return {
    world: {
      ...w,
      companies: w.companies.map((x) => (x.id === c.id ? { ...x, ceoIsPlayer: actor, ceoPay: pay, ceoSalarySEK: undefined, ceo: { name: player?.name ?? 'Du', skill: player?.ceoSkill ?? 0.2 } } : x)),
      accounts: contracts > 0 ? w.accounts.map((a) => (a.id === accId ? { ...a, derivs: [...(a.derivs ?? []), { key, kind: 'option' as const, qty: contracts, avgCost: 0, locked: true }] } : a)) : w.accounts,
      news: [...w.news, { day: w.day, title: `${player?.name ?? 'Huvudägaren'} blir VD i ${c.name}`, body: `Lön ${Math.round(salarySEK / 1000).toLocaleString('sv-SE')} tkr per år, bonus ${(bonusPct * 100).toFixed(1).replace('.', ',')} % av resultatförbättringen och personaloptioner på ${(optionsPct * 100).toFixed(1).replace('.', ',')} % av aktierna.`, companyId: c.id, tone: 'neutral' as const }].slice(-500),
    },
  };
}

/** Årsskifte: betala lön och bonus efter skatt, uppdatera VD-skicklighet efter resultatet. */
export function payCeos(w0: World): World {
  if (w0.day % TRADING_DAYS_PER_YEAR !== 0) return w0;
  let w = w0;
  for (const c of w0.companies) {
    const pay = c.ceoPay;
    if (!c.ceoIsPlayer || !pay || c.status === 'bankrupt') continue;
    const bonus = ceoBonusSEK(c, pay, w.macro);
    const gross = pay.salarySEK + bonus;
    const net = gross - serviceTax(gross);
    const better = c.ttmEbit > pay.startEbit;
    const player = w.players.find((p) => p.id === c.ceoIsPlayer);
    const skill = Math.max(-0.5, Math.min(1, (player?.ceoSkill ?? 0.2) + (better ? 0.1 : -0.1)));
    w = {
      ...w,
      players: w.players.map((p) => (p.id === c.ceoIsPlayer ? { ...p, ceoSkill: skill } : p)),
      companies: w.companies.map((x) => (x.id === c.id ? { ...x, cash: x.cash - fromSEK(gross, c.currency, w.macro), ceo: { ...x.ceo, skill }, ceoPay: { ...pay, startEbit: c.ttmEbit } } : x)),
      accounts: w.accounts.map((a) => (a.id === `${c.ceoIsPlayer}-af` ? { ...a, cashSEK: a.cashSEK + net } : a)),
      news: [...w.news, { day: w.day, title: `VD-lön i ${c.name}: ${Math.round(net / 1000).toLocaleString('sv-SE')} tkr efter skatt`, body: `Lön och bonus ${Math.round(gross / 1000).toLocaleString('sv-SE')} tkr före skatt. ${better ? 'Resultatet förbättrades – VD-skickligheten ökar.' : 'Resultatet försämrades – VD-skickligheten minskar.'}`, companyId: c.id, tone: 'neutral' as const }].slice(-500),
    };
  }
  return w;
}
