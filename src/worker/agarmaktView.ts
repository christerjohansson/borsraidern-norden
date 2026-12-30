/** Vyer för ägarmakt: kommande årsstämmor och ägarkartan. */
import type { CompanyState, Currency, World } from '../engine/types';
import { TRADING_DAYS_PER_YEAR } from '../engine/types';
import { agmDay, partyVoteShares, NOMINATE_MIN } from '../engine/agm';
import { voteShare, capitalShare, holdingsFromAccounts } from '../engine/ownership';
import { controllersOf, ultimateOwner } from '../engine/group';
import { portfolioValueSEK } from '../engine/accounts';
import { totalShares } from '../engine/company';
import { toSEK } from '../engine/money';

export interface AgmRow {
  companyId: string; name: string; day: number; daysLeft: number; myVotes: number; nominated: boolean; canNominate: boolean;
  chair: string | null;
  motion?: { by: string; perShare: number; currency: Currency; myVote?: boolean };
}
export interface OwnerRow { owner: string; name: string; votes: number; capital: number }
export interface OwnershipRow {
  companyId: string; name: string; controller: string | null; chair: string | null;
  /** Kontrollkedjan uppåt: bolag och ägare från närmast till slutlig ägare. */
  chain: string[];
  owners: OwnerRow[];
  holdings: { companyId: string; name: string; votes: number; capital: number }[];
  substansSEK?: number; marketCapSEK: number; discount?: number;
}
export interface Sphere { owner: string; name: string; companies: { companyId: string; name: string; depth: number }[] }

const nameOf = (w: World, id: string): string => {
  if (id.startsWith('company:')) return w.companies.find((c) => c.id === id.slice(8))?.name ?? id;
  return w.players.find((p) => p.id === id)?.name ?? (id === 'oberoende' ? 'Oberoende ordförande' : id);
};
const daysUntil = (from: number, doy: number) => (doy - (from % TRADING_DAYS_PER_YEAR) + TRADING_DAYS_PER_YEAR) % TRADING_DAYS_PER_YEAR;

/** Stämmor de närmaste 30 börsdagarna i bolag där spelaren har minst 1 % av rösterna. */
export function agmView(w: World, viewer: string): AgmRow[] {
  const out: AgmRow[] = [];
  const agm = w.agm ?? { nominations: [], votes: [], motions: [] };
  for (const c of w.companies) {
    if (c.status !== 'listed') continue;
    const left = daysUntil(w.day, agmDay(c));
    if (left > 30) continue;
    const mine = partyVoteShares(w, c).get(viewer) ?? 0;
    if (mine < 0.01) continue;
    const m = agm.motions.find((x) => x.companyId === c.id);
    const v = agm.votes.find((x) => x.companyId === c.id && x.owner === viewer);
    out.push({
      companyId: c.id, name: c.name, day: w.day + left, daysLeft: left, myVotes: mine,
      nominated: agm.nominations.some((n) => n.companyId === c.id && n.owner === viewer), canNominate: mine >= NOMINATE_MIN,
      chair: c.chairId ? nameOf(w, ultimateOwner(w, c.chairId)) : null,
      ...(m ? { motion: { by: nameOf(w, m.by), perShare: m.perShare, currency: c.currency, ...(v ? { myVote: v.yes } : {}) } } : {}),
    });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Kedjan av kontrollägare uppåt från ett bolag. */
function chainOf(w: World, c: CompanyState): string[] {
  const out: string[] = [];
  let cur: string | null = c.controllerId;
  for (let i = 0; cur && i < 10; i++) {
    out.push(nameOf(w, cur));
    if (!cur.startsWith('company:')) break;
    cur = w.companies.find((x) => x.id === cur!.slice(8))?.controllerId ?? null;
  }
  return out;
}

/** Ägarkartan: bolag där någon spelare äger minst 5 % eller som själva äger aktier, och ägarsfärerna per spelare. */
export function ownershipView(w: World): { rows: OwnershipRow[]; spheres: Sphere[] } {
  const all = holdingsFromAccounts(w.accounts);
  const ctrl = controllersOf(w);
  // Innehaven grupperade per bolag, så att varje bolag bara räknar på sina egna ägare.
  const byCompany = new Map<string, typeof all>();
  for (const x of all) { const l = byCompany.get(x.companyId); if (l) l.push(x); else byCompany.set(x.companyId, [x]); }
  const rows: OwnershipRow[] = [];
  for (const c of w.companies) {
    if (c.status === 'bankrupt') continue;
    const h = byCompany.get(c.id) ?? [];
    const owners: OwnerRow[] = [];
    for (const p of w.players) {
      const votes = voteShare(h, p.id, c, ctrl), capital = capitalShare(h, p.id, c);
      if (votes >= 0.05 || capital >= 0.05) owners.push({ owner: p.id, name: p.name, votes, capital });
    }
    const inv = c.investAccountId ? w.accounts.find((a) => a.id === c.investAccountId) : undefined;
    const holdings = inv ? [...new Set(inv.positions.filter((p) => p.qty > 0).map((p) => p.companyId))].map((id) => {
      const t = w.companies.find((x) => x.id === id)!;
      const ht = byCompany.get(id) ?? [];
      return { companyId: id, name: t.name, votes: voteShare(ht, `company:${c.id}`, t, {}), capital: capitalShare(ht, `company:${c.id}`, t) };
    }) : [];
    if (!owners.length && !holdings.length && !c.controllerId) continue;
    const marketCapSEK = toSEK(c.price * totalShares(c), c.currency, w.macro);
    // Substansvärde är meningsfullt för investmentbolag och bolag där innehaven är minst halva börsvärdet, inte för rörelsebolag.
    const holdingsSEK = holdings.length && inv ? portfolioValueSEK(inv, w.companies, w.macro) : 0;
    const substansSEK = holdingsSEK > 0 && (c.sector === 'investmentbolag' || holdingsSEK >= 0.5 * marketCapSEK) ? holdingsSEK + toSEK(c.cash - c.debt, c.currency, w.macro) : undefined;
    rows.push({
      companyId: c.id, name: c.name,
      controller: c.controllerId ? nameOf(w, ultimateOwner(w, c.controllerId)) : null,
      chair: c.chairId ? nameOf(w, ultimateOwner(w, c.chairId)) : null,
      chain: chainOf(w, c), owners: owners.sort((a, b) => b.votes - a.votes), holdings, marketCapSEK,
      ...(substansSEK !== undefined && substansSEK > 0 ? { substansSEK, discount: 1 - marketCapSEK / substansSEK } : {}),
    });
  }
  const spheres: Sphere[] = w.players.map((p) => ({
    owner: p.id, name: p.name,
    companies: w.companies.filter((c) => c.status !== 'bankrupt' && c.controllerId && ultimateOwner(w, c.controllerId) === p.id)
      .map((c) => ({ companyId: c.id, name: c.name, depth: chainOf(w, c).length })).sort((a, b) => a.depth - b.depth || a.name.localeCompare(b.name, 'sv')),
  })).filter((s) => s.companies.length > 0);
  return { rows: rows.sort((a, b) => b.marketCapSEK - a.marketCapSEK), spheres };
}
