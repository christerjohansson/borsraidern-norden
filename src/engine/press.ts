/** Börsposten om motspelarna: veckans affär, porträttintervjuer, maktlistan och rivaliteter. */
import type { Action, NewsItem, PlayerInfo, World } from './types';
import { toSEK } from './money';
import { netWorthSEK } from './world';
import { ultimateOwner } from './group';
import { PERSONAS, personaById, lowerFirst } from '../data/personas';

export const RIVAL_LOG_MIN_SEK = 10_000_000;
export const WEEK = 5;
export const QUARTER = 63;
export const INTERVIEW_DAY = 15;
export const POWER_LIST_DAY = 40;

export interface RivalLogEntry { day: number; player: string; text: string; valueSEK: number; companyId?: string }

const pushNews = (w: World, item: Omit<NewsItem, 'day'>): World => ({ ...w, news: [...w.news, { day: w.day, ...item }].slice(-500) });
/** Personen bakom motspelaren, ur moddens personer eller spelets egna. */
const persona = (w: World, p: PlayerInfo) => (p.ai?.personaId ? personaById(p.ai.personaId, [...(w.modFile?.personas ?? []), ...PERSONAS]) : undefined);
const personNameIn = (w: World) => (p: PlayerInfo) => persona(w, p)?.person ?? p.name;
const mkr = (sek: number) => `${Math.round(sek / 1e6).toLocaleString('sv-SE')} Mkr`;

/** Lägg en stor affär eller ett bud från en motspelare i loggen som tidningen skriver ur. */
/** `before` är världen före affären; den avgör om en försäljning är en blankning. */
export function logRivalAction(w: World, player: string, act: Action, before: World = w): World {
  let e: RivalLogEntry | undefined;
  if (act.type === 'order') {
    const c = w.companies.find((x) => x.id === act.companyId);
    if (!c) return w;
    const qtyIn = (x: World) => x.accounts.find((a) => a.id === act.accountId)?.positions.filter((p) => p.companyId === c.id && p.cls === act.cls).reduce((s, p) => s + p.qty, 0) ?? 0;
    const held = qtyIn(before);
    // Affärens värde räknas på det som faktiskt gick igenom, inte på ordern.
    const done = qtyIn(w) - held;
    const v = Math.abs(toSEK(done * c.price, c.currency, w.macro));
    if (done === 0 || v < RIVAL_LOG_MIN_SEK) return w;
    const verb = done > 0 ? (held < 0 ? 'täcker sin blankning i' : 'köper aktier i') : held + done < 0 ? 'blankar' : 'säljer aktier i';
    e = { day: w.day, player, text: `${verb} ${c.name} för ${mkr(v)}`, valueSEK: v, companyId: c.id };
  } else if (act.type === 'offer') {
    const c = w.companies.find((x) => x.id === act.offer.companyId);
    if (!c) return w;
    const v = toSEK(act.offer.pricePerShare * c.shareClasses.reduce((s, k) => s + k.shares, 0), c.currency, w.macro);
    e = { day: w.day, player, text: `lägger bud på hela ${c.name}, värt ${mkr(v)}`, valueSEK: v, companyId: c.id };
  }
  return e ? { ...w, rivalLog: [...(w.rivalLog ?? []), e].slice(-100) } : w;
}

/** Var femte börsdag: den största affären som en motspelare gjort sedan förra veckan. */
export function weeklyDeal(w: World): World {
  if (w.day === 0 || w.day % WEEK !== 0) return w;
  const week = (w.rivalLog ?? []).filter((e) => e.day > w.day - WEEK && e.day <= w.day);
  if (!week.length) return w;
  const e = week.reduce((a, b) => (b.valueSEK > a.valueSEK ? b : a));
  const p = w.players.find((x) => x.id === e.player);
  if (!p) return w;
  const q = persona(w, p)?.quote;
  return pushNews(w, { title: `Veckans affär: ${personNameIn(w)(p)} ${e.text}`, body: `${personNameIn(w)(p)} ${e.text}.${q ? ` ”${q}”` : ''}`, companyId: e.companyId, tone: 'neutral', person: p.id });
}

/** En gång per kvartal: en intervju med en av motspelarna, i tur och ordning. */
export function interview(w: World): World {
  if (w.day % QUARTER !== INTERVIEW_DAY) return w;
  const ais = w.players.filter((p) => p.ai);
  if (!ais.length) return w;
  const p = ais[Math.floor(w.day / QUARTER) % ais.length];
  const ps = persona(w, p);
  const body = ps ? `${ps.person} (${lowerFirst(ps.trait)}) förvaltar i dag ${mkr(netWorthSEK(w, p.id))}. ”${ps.quote}”` : `${p.name} förvaltar i dag ${mkr(netWorthSEK(w, p.id))}.`;
  return pushNews(w, { title: `Möt ${personNameIn(w)(p)}`, body, tone: 'neutral', person: p.id });
}

/** En gång per kvartal: de fem rikaste, med antal bolag de kontrollerar. Människorna räknas in. */
export function powerList(w: World): World {
  if (w.day % QUARTER !== POWER_LIST_DAY) return w;
  const rows = w.players.map((p) => ({ p, worth: netWorthSEK(w, p.id), ctrl: w.companies.filter((c) => c.status === 'listed' && c.controllerId && ultimateOwner(w, c.controllerId) === p.id).length }))
    .sort((a, b) => b.worth - a.worth).slice(0, 5);
  const body = ['De rikaste på börsen just nu:', ...rows.map((r, i) => `${i + 1}. ${personNameIn(w)(r.p)}: ${mkr(r.worth)}${r.ctrl ? `, kontrollerar ${r.ctrl} ${'bolag'}` : ''}`)].join('\n');
  return pushNews(w, { title: 'Börspostens maktlista', body, tone: 'neutral' });
}

/** När två olika parter har öppna bud på samma bolag skriver tidningen om striden, en gång per par. */
export function rivalries(w0: World): World {
  let w = w0;
  const seen = new Set(w0.rivalries ?? []);
  const byCompany = new Map<string, string[]>();
  for (const o of w0.offers.filter((x) => x.status === 'öppen')) {
    const party = ultimateOwner(w0, o.bidder);
    const list = byCompany.get(o.companyId) ?? [];
    if (!list.includes(party)) list.push(party);
    byCompany.set(o.companyId, list);
  }
  for (const [cid, parties] of byCompany) {
    if (parties.length < 2) continue;
    const key = `${cid}:${[...parties].sort().join('+')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const c = w0.companies.find((x) => x.id === cid);
    const ps = parties.map((id) => w0.players.find((p) => p.id === id)).filter((p): p is PlayerInfo => !!p);
    if (!c || ps.length < 2) continue;
    const ai = ps.find((p) => p.ai);
    w = pushNews(w, { title: `Striden om ${c.name}: ${ps.map(personNameIn(w0)).join(' mot ')}`, body: `${ps.map(personNameIn(w0)).join(' och ')} har lagt bud på ${c.name}. Aktieägarna kan vänta sig att budet höjs.`, companyId: c.id, tone: 'neutral', ...(ai ? { person: ai.id } : {}) });
  }
  return seen.size === (w0.rivalries ?? []).length ? w : { ...w, rivalries: [...seen].slice(-200) };
}

export const stepPress = (w: World): World => rivalries(powerList(interview(weeklyDeal(w))));
