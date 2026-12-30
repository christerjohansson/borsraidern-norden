/** Årsstämman: ordförandeval, aktivistförslag om extra utdelning och kontroll genom ordförandeposten. */
import type { CompanyState, World } from './types';
import { TRADING_DAYS_PER_YEAR } from './types';
import { hashStr } from './rng';
import { voteShare, holdingsFromAccounts } from './ownership';
import { controllersOf, ultimateOwner } from './group';
import { totalShares } from './company';
import { payPerShare } from './corporate';
import { toSEK } from './money';

/** Andel av de fria aktieägarna (under 1 % var) som deltar i stämman. De röstar på sittande ordförande. */
export const ATTENDANCE = 0.3;
/** Minsta röstandel för att kandidera som ordförande (samma som för att behålla posten). */
export const NOMINATE_MIN = 0.2;
/** En motspelare kandiderar själv med minst så här stor andel. */
export const AI_NOMINATE_MIN = 0.2;
/** En vald ordförande behåller kontrollen så länge innehavet är minst 20 % av rösterna. */
export const CHAIR_MIN = 0.2;
/** En aktivist med minst 10 % kan lägga förslag i ett bolag som en människa styr. */
export const ACTIVIST_MIN = 0.1;
/** Förslag läggs tio börsdagar före stämman. */
export const MOTION_NOTICE = 10;
/** Storleken på aktivistens förslag: extra utdelning på fem procent av kursen. */
export const ACTIVIST_YIELD = 0.05;

export type AgmState = NonNullable<World['agm']>;
const emptyAgm = (): AgmState => ({ nominations: [], votes: [], motions: [] });

/** Stämmodagen i året (dag 60–79), före utdelningen dag 84. */
export const agmDay = (c: CompanyState): number => 60 + (hashStr(c.id) % 20);
const dayOfYear = (day: number) => ((day % TRADING_DAYS_PER_YEAR) + TRADING_DAYS_PER_YEAR) % TRADING_DAYS_PER_YEAR;
const name = (w: World, id: string) => w.players.find((p) => p.id === id)?.name ?? id;
/** Svensk genitiv: inget extra s efter s, x eller z. */
export const genitive = (n: string) => (/[sxz]$/i.test(n) ? n : `${n}s`);
const isHumanId = (w: World, id: string) => w.players.some((p) => p.id === id && p.isHuman);

/** Röstandel per spelare (direkt och via bolag de styr). */
export function partyVoteShares(w: World, c: CompanyState): Map<string, number> {
  const h = holdingsFromAccounts(w.accounts);
  const ctrl = controllersOf(w);
  const out = new Map<string, number>();
  for (const p of w.players) {
    const v = voteShare(h, p.id, c, ctrl);
    if (v > 1e-9) out.set(p.id, v);
  }
  return out;
}

const incumbentOf = (w: World, c: CompanyState) => (c.chairId ? ultimateOwner(w, c.chairId) : c.controllerId ? ultimateOwner(w, c.controllerId) : 'oberoende');

/** Håller stämman i ett bolag: ordförandeval och förslag. Rensar bolagets nomineringar, röster och förslag efteråt. */
export function holdAgm(w0: World, companyId: string): World {
  const c = w0.companies.find((x) => x.id === companyId);
  if (!c || c.status !== 'listed') return w0;
  let w = w0;
  const agm = w.agm ?? emptyAgm();
  const shares = partyVoteShares(w, c);
  const big = [...shares.entries()].filter(([, v]) => v >= 0.01);
  const freeVotes = Math.max(0, 1 - big.reduce((s, [, v]) => s + v, 0));
  const incumbent = incumbentOf(w, c);

  // Kandidater: sittande ordförande och nominerade med minst 10 %. Motspelare med minst 15 % kandiderar själva.
  const nominees = new Set<string>();
  for (const n of agm.nominations) if (n.companyId === c.id && (shares.get(n.owner) ?? 0) >= NOMINATE_MIN) nominees.add(n.owner);
  for (const [id, v] of shares) if (v >= AI_NOMINATE_MIN && !isHumanId(w, id) && id !== incumbent) nominees.add(id);
  nominees.delete(incumbent);
  const tally = new Map<string, number>([[incumbent, freeVotes * ATTENDANCE]]);
  // Kandidaterna röstar på sig själva och sittande ordförande på sig själv; övriga stora ägare lägger ned rösten.
  for (const [id, v] of big) {
    if (!nominees.has(id) && id !== incumbent) continue;
    tally.set(id, (tally.get(id) ?? 0) + v);
  }
  const majority = [...shares.entries()].find(([, v]) => v > 0.5)?.[0];
  // En ägare med över hälften av rösterna vinner alltid, även utan att kandidera.
  if (majority) tally.set(majority, Math.max(tally.get(majority) ?? 0, shares.get(majority)!));
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  const winner = majority ?? ranked[0][0];
  const winVotes = tally.get(winner) ?? 0;
  const cast = ranked.reduce((s, [, v]) => s + v, 0);
  const contested = nominees.size > 0;
  w = {
    ...w,
    companies: w.companies.map((x) => {
      if (x.id !== c.id) return x;
      if (winner === 'oberoende') return { ...x, chairId: null, controllerId: majority ?? (x.chairId ? null : x.controllerId) };
      return { ...x, chairId: winner, controllerId: winner };
    }),
  };
  if (contested || winner !== incumbent) {
    const share = Math.round((winVotes / Math.max(cast, 1e-9)) * 100);
    if (winner === 'oberoende') {
      w = news(w, c.id, `Stämman i ${c.name} väljer en oberoende ordförande`, `Den oberoende kandidaten fick ${share} % av de avgivna rösterna.`);
    } else {
      const who = name(w, winner);
      w = news(w, c.id, `Stämman i ${c.name} väljer ${who} till ordförande`,
        `${who} fick ${share} % av de avgivna rösterna.${(shares.get(winner) ?? 0) <= 0.5 ? ` Med ordförandeposten styr ${who} bolaget utan att äga hälften av rösterna.` : ''}`);
    }
  }

  // Förslag om extra utdelning: förslagsställaren och de som röstar ja mot styrelsens linje.
  for (const m of agm.motions.filter((x) => x.companyId === c.id)) {
    const cur = w.companies.find((x) => x.id === c.id)!;
    const board = incumbentOf(w, cur);
    let yes = freeVotes * ATTENDANCE * 0.5, no = freeVotes * ATTENDANCE * 0.5;
    for (const [id, v] of big) {
      const vote = agm.votes.find((x) => x.companyId === c.id && x.owner === id);
      if (id === m.by) yes += v;
      else if (vote) { if (vote.yes) yes += v; else no += v; }
      else if (id === board) no += v;
    }
    if (yes > no && cur.cash > 0) {
      const perShare = Math.min(m.perShare, cur.cash / totalShares(cur));
      w = { ...w, accounts: payPerShare(w, cur, perShare), companies: w.companies.map((x) => (x.id === c.id ? { ...x, cash: x.cash - perShare * totalShares(x), equity: x.equity - perShare * totalShares(x) } : x)) };
      w = news(w, c.id, `Stämman i ${c.name} beslutar om extra utdelning`, `${genitive(name(w, m.by))} förslag gick igenom med ${Math.round((yes / (yes + no)) * 100)} % av rösterna. Aktieägarna får ${perShare.toFixed(2).replace('.', ',')} ${c.currency} per aktie.`);
    } else {
      w = news(w, c.id, `Stämman i ${c.name} röstar ned aktivistens förslag`, `${genitive(name(w, m.by))} förslag om extra utdelning fick ${Math.round((yes / Math.max(yes + no, 1e-9)) * 100)} % av rösterna.`);
    }
  }
  const rest = (xs: { companyId: string }[]) => xs.filter((x) => x.companyId !== c.id);
  return { ...w, agm: { nominations: rest(agm.nominations) as AgmState['nominations'], votes: rest(agm.votes) as AgmState['votes'], motions: rest(agm.motions) as AgmState['motions'] } };
}

const news = (w: World, companyId: string, title: string, body: string): World =>
  ({ ...w, news: [...w.news, { day: w.day, title, body, companyId, tone: 'regel' as const }].slice(-500) });

/** Dagligt steg: aktivister lägger förslag tio dagar före stämman, och stämmorna hålls på stämmodagen. */
export function stepAgms(w0: World): World {
  let w = w0;
  const doy = dayOfYear(w.day);
  if (doy < 50 || doy >= 80) return w;
  for (const c of w0.companies) {
    if (c.status !== 'listed') continue;
    const d = agmDay(c);
    if (doy === d - MOTION_NOTICE) w = addActivistMotions(w, c.id);
    if (doy === d) w = holdAgm(w, c.id);
  }
  return w;
}

/** Motspelare med minst 10 % i ett bolag som en människa styr kräver extra utdelning om kassan räcker. */
function addActivistMotions(w0: World, companyId: string): World {
  let w = w0;
  const c = w.companies.find((x) => x.id === companyId)!;
  const board = incumbentOf(w, c);
  if (!isHumanId(w, board)) return w;
  // Högst fem procent av kursen och högst halva kassan; ett bolag utan pengar att dela ut får inga förslag.
  const perShare = Math.min(c.price * ACTIVIST_YIELD, (c.cash * 0.5) / totalShares(c));
  if (perShare < c.price * 0.005) return w;
  for (const [id, v] of partyVoteShares(w, c)) {
    if (v < ACTIVIST_MIN || isHumanId(w, id) || id === board) continue;
    const agm = w.agm ?? emptyAgm();
    if (agm.motions.some((m) => m.companyId === c.id && m.by === id)) continue;
    w = { ...w, agm: { ...agm, motions: [...agm.motions, { companyId: c.id, by: id, perShare }] } };
    w = news(w, c.id, `Aktivist kräver extra utdelning i ${c.name}`,
      `${name(w, id)} äger ${Math.round(v * 100)} % av rösterna och föreslår att stämman delar ut ${perShare.toFixed(2).replace('.', ',')} ${c.currency} per aktie, sammanlagt ${Math.round(toSEK(perShare * totalShares(c), c.currency, w.macro) / 1e6).toLocaleString('sv-SE')} miljoner kronor. Stämman röstar om förslaget om ${MOTION_NOTICE} börsdagar.`);
  }
  return w;
}

/** Spelarens nominering inför stämman. */
export function nominate(w: World, owner: string, companyId: string, on: boolean): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || c.status !== 'listed') return { world: w, error: 'Bolaget är inte noterat.' };
  const agm = w.agm ?? emptyAgm();
  const nominations = agm.nominations.filter((n) => !(n.companyId === companyId && n.owner === owner));
  if (on) {
    if ((partyVoteShares(w, c).get(owner) ?? 0) < NOMINATE_MIN) return { world: w, error: `Du behöver minst ${Math.round(NOMINATE_MIN * 100)} % av rösterna i ${c.name} för att kandidera som ordförande.` };
    nominations.push({ companyId, owner });
  }
  return { world: { ...w, agm: { ...agm, nominations } } };
}

/** Spelarens röst om ett förslag på stämman. */
export function castVote(w: World, owner: string, companyId: string, yes: boolean): { world: World; error?: string } {
  const agm = w.agm ?? emptyAgm();
  if (!agm.motions.some((m) => m.companyId === companyId)) return { world: w, error: 'Det finns inget förslag att rösta om.' };
  const votes = [...agm.votes.filter((v) => !(v.companyId === companyId && v.owner === owner)), { companyId, owner, motion: 'extraUtdelning' as const, yes }];
  return { world: { ...w, agm: { ...agm, votes } } };
}

/** Behåller en vald ordförande kontrollen efter en affär? */
export const keepsChair = (w: World, c: CompanyState, owner: string, votesAfter: number): boolean =>
  !!c.chairId && ultimateOwner(w, c.chairId) === owner && votesAfter >= CHAIR_MIN;

/**
 * Räknar om kontrollen i ett bolag efter en affär som ändrat ägandet (bud, fusion, återköp, utdelning):
 * en part med över hälften av rösterna styr; annars behåller en vald ordförande med minst 20 % kontrollen.
 */
export function reconcileControl(w: World, companyId: string): World {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || c.status === 'bankrupt') return w;
  const shares = partyVoteShares(w, c);
  const major = [...shares.entries()].find(([, v]) => v > 0.5)?.[0];
  let controllerId: string | null, chairId: string | null;
  if (major) {
    controllerId = c.controllerId && ultimateOwner(w, c.controllerId) === major ? c.controllerId : major;
    // Majoritetsägaren väljer ordförande själv, så den blir ordförande direkt.
    chairId = c.chairId && ultimateOwner(w, c.chairId) === major ? c.chairId : major;
  } else if (c.chairId && (shares.get(ultimateOwner(w, c.chairId)) ?? 0) >= CHAIR_MIN - 1e-9) {
    chairId = c.chairId;
    controllerId = c.chairId;
  } else {
    chairId = null;
    controllerId = null;
  }
  if (controllerId === c.controllerId && chairId === (c.chairId ?? null)) return w;
  return { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId, chairId } : x)) };
}
