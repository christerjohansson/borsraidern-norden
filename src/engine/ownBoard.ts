/** Vd och styrelse i egna bolag (Mitt bolag). */
import type { CompanyState, World } from './types';
import { createRng, hashStr } from './rng';
import { FIRST, LAST, controls } from './corporate';
import { holdingValueSEK, OWN_MIN_HOLDING_SEK, NO_CEO_SKILL } from './ownCompanies';
export { NO_CEO_SKILL };
import { fromSEK, toSEK } from './money';

export interface CeoCandidate { name: string; skill: number; salarySEK: number }
export interface BoardMember { name: string; skill: number }
export interface Board { members: BoardMember[]; chair: string }

/** En oberoende styrelse avsätter en anställd vd efter så här många förlustkvartal i rad. */
export const FIRE_AFTER = 4;
const QUARTER = 63;

export type HireCeo = { type: 'hireCeo'; companyId: string; index: number; actor?: string };
export type SetBoard = { type: 'setBoard'; companyId: string; size: number; chair: 'du' | 'ledamot'; actor?: string };

const person = (rng: ReturnType<typeof createRng>) => `${FIRST[Math.floor(rng.next() * FIRST.length)]} ${LAST[Math.floor(rng.next() * LAST.length)]}`;

/** Årslön: 0,1–0,3 % av det egna kapitalet beroende på skicklighet, minst 100 000 kr och högst 20 Mkr. */
export function ceoSalarySEK(equitySEK: number, skill: number): number {
  const pct = 0.001 + 0.002 * (skill - NO_CEO_SKILL) / (1 - NO_CEO_SKILL);
  return Math.round(Math.max(1e5, Math.min(2e7, Math.max(0, equitySEK) * pct)) / 1e4) * 1e4;
}

/** Tre kandidater, desamma under hela kvartalet. Skickligare vd:ar kostar mer, och lönen följer bolagets storlek. */
export function ceoCandidates(w: World, c: CompanyState): CeoCandidate[] {
  const rng = createRng((hashStr(c.id) ^ (Math.floor(w.day / QUARTER) * 2654435761)) >>> 0);
  const equitySEK = toSEK(c.equity, c.currency, w.macro);
  return [0, 1, 2].map(() => {
    const skill = Math.round(Math.max(NO_CEO_SKILL, Math.min(1, rng.next() * 1.6 - 0.5)) * 100) / 100;
    return { name: person(rng), skill, salarySEK: ceoSalarySEK(equitySEK, skill) };
  });
}

/** Styrelsens genomsnittliga kompetens (−1…1), 0 utan styrelse. */
export const boardSkill = (c: CompanyState): number => (c.board?.members.length ? c.board.members.reduce((s, m) => s + m.skill, 0) / c.board.members.length : 0);

function own(w: World, actor: string, companyId: string): { c?: CompanyState; error?: string } {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || c.founder !== actor || c.status === 'bankrupt') return { error: 'Det här går bara i ditt eget bolag under Mitt bolag.' };
  if (!controls(w, actor, c)) return { error: `Du kontrollerar inte längre ${c.name}. Vd och styrelse utses av den som styr bolaget.` };
  if (holdingValueSEK(w, actor) < OWN_MIN_HOLDING_SEK) return { error: 'Holdingbolaget måste vara värt minst 25 Mkr för att tillsätta vd och styrelse.' };
  return { c };
}
const setCompany = (w: World, c: CompanyState, title: string, body: string): World => ({
  ...w, companies: w.companies.map((x) => (x.id === c.id ? c : x)),
  news: [...w.news, { day: w.day, title, body, companyId: c.id, tone: 'neutral' as const }].slice(-500),
});

export function hireCeo(w: World, a: HireCeo): { world: World; error?: string } {
  const r = own(w, a.actor ?? 'p', a.companyId);
  if (!r.c) return { world: w, error: r.error };
  if (r.c.ownKind === 'invest') return { world: w, error: 'Ett investmentbolag förvaltas av holdingbolaget och behöver ingen vd.' };
  if (!Number.isInteger(a.index) || a.index < 0 || a.index > 2) return { world: w, error: 'Välj en av de tre kandidaterna.' };
  const k = ceoCandidates(w, r.c)[a.index];
  const c: CompanyState = { ...r.c, ceo: { name: k.name, skill: k.skill }, ceoSalarySEK: k.salarySEK, ceoIsPlayer: undefined, ceoPay: undefined, lossQuarters: 0 };
  return { world: setCompany(w, c, `${k.name} blir vd för ${c.name}`, `Lönen är ${(k.salarySEK / 1e6).toFixed(1).replace('.', ',')} Mkr per år.`) };
}

export function setBoard(w: World, a: SetBoard): { world: World; error?: string } {
  const r = own(w, a.actor ?? 'p', a.companyId);
  if (!r.c) return { world: w, error: r.error };
  if (!Number.isInteger(a.size) || a.size < 3 || a.size > 7) return { world: w, error: 'Styrelsen ska ha 3–7 ledamöter.' };
  // Samma kandidater till styrelsen under hela kvartalet, så att den inte kan lottas om varje dag.
  const rng = createRng((hashStr(r.c.id + ':styrelse') ^ (Math.floor(w.day / QUARTER) * 40503)) >>> 0);
  const members = Array.from({ length: a.size }, () => ({ name: person(rng), skill: Math.round((rng.next() * 1.4 - 0.4) * 100) / 100 }));
  const board: Board = { members, chair: a.chair === 'du' ? 'du' : members[0].name };
  const c: CompanyState = { ...r.c, board };
  return { world: setCompany(w, c, `Ny styrelse i ${c.name}`, `${a.size} ledamöter. Ordförande: ${board.chair === 'du' ? 'du själv' : board.chair}.`) };
}

/** Kvartalsvis: vd-lönen betalas och en oberoende styrelse avsätter en vd som inte levererar. */
export function stepOwnCompanies(w0: World): World {
  if (w0.day % QUARTER !== 0) return w0;
  let w = w0;
  for (const c0 of w0.companies.filter((x) => x.founder && x.status !== 'bankrupt')) {
    let c = c0;
    if (c.ceoSalarySEK) {
      const q = fromSEK(c.ceoSalarySEK / 4, c.currency, w.macro);
      c = { ...c, cash: c.cash - q, equity: c.equity - q, ceoSalaryPaidSEK: (c.ceoSalaryPaidSEK ?? 0) + c.ceoSalarySEK / 4 };
    }
    const losses = c.ttmNetIncome < 0 ? (c.lossQuarters ?? 0) + 1 : 0;
    c = { ...c, lossQuarters: losses };
    let fired: string | undefined;
    if (c.ceoSalarySEK && c.board && c.board.chair !== 'du' && losses >= FIRE_AFTER) {
      fired = c.ceo.name;
      const k = ceoCandidates(w, c)[0];
      c = { ...c, ceo: { name: k.name, skill: k.skill }, ceoSalarySEK: k.salarySEK, ceoIsPlayer: undefined, ceoPay: undefined, lossQuarters: 0 };
    }
    w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? c : x)) };
    if (fired) w = { ...w, news: [...w.news, { day: w.day, title: `Styrelsen i ${c.name} avsätter ${fired}`, body: `Efter ${FIRE_AFTER} förlustkvartal i rad tar ${c.ceo.name} över som vd.`, companyId: c.id, tone: 'negativ' as const }].slice(-500) };
  }
  return w;
}
