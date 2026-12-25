import type { Account, CompanyState, Country, Holding, RuleEvent } from './types';
import { RULES } from '../data/rules';
import { totalShares } from './company';

export const totalVotes = (c: CompanyState) => c.shareClasses.reduce((a, s) => a + s.shares * s.votesPerShare, 0);

/** Innehav från kontonas långa positioner. Bolagsägda innehav har ägar-id "company:<id>". */
export function holdingsFromAccounts(accounts: Account[]): Holding[] {
  const out: Holding[] = [];
  // Aktier i en kapitalförsäkring ägs formellt av försäkringsbolaget – rösterna är inte spelarens.
  for (const a of accounts) for (const p of a.positions) if (p.qty > 0) out.push({ owner: a.type === 'KF' ? 'kf-forsakring' : a.ownerId, companyId: p.companyId, cls: p.cls, qty: p.qty });
  return out;
}

/** Ägare som räknas som samma part: ägaren själv + bolag den kontrollerar. */
function related(owner: string, controllers: Record<string, string>): Set<string> {
  const s = new Set([owner]);
  for (const [companyId, ctrl] of Object.entries(controllers)) if (ctrl === owner) s.add(`company:${companyId}`);
  return s;
}

export function capitalShare(h: Holding[], owner: string, c: CompanyState, controllers: Record<string, string> = {}): number {
  const own = related(owner, controllers);
  const q = h.filter((x) => x.companyId === c.id && own.has(x.owner)).reduce((a, x) => a + x.qty, 0);
  return q / totalShares(c);
}

export function voteShare(h: Holding[], owner: string, c: CompanyState, controllers: Record<string, string>): number {
  const own = related(owner, controllers);
  const votes = new Map(c.shareClasses.map((s) => [s.cls, s.votesPerShare]));
  const v = h.filter((x) => x.companyId === c.id && own.has(x.owner)).reduce((a, x) => a + x.qty * (votes.get(x.cls) ?? 0), 0);
  return v / totalVotes(c);
}

const crossed = (t: number, a: number, b: number) => (a < t && b >= t) || (a >= t && b < t);
const up = (t: number, a: number, b: number) => a < t && b >= t;

/** Regelhändelser när röstandelen går från `before` till `after` (kapitalandel efter = capitalAfter). */
export function checkThresholds(before: number, after: number, capitalAfter: number, country: Country, owner: string, companyId: string): RuleEvent[] {
  const r = RULES[country];
  const ev: RuleEvent[] = [];
  for (const t of r.flagThresholds) if (crossed(t, before, after)) ev.push({ kind: 'flagga', owner, companyId, threshold: t });
  for (const t of r.mandatoryBidThresholds) if (up(t, before, after)) ev.push({ kind: 'budplikt', owner, companyId, threshold: t });
  if (after > r.squeezeOutThreshold && capitalAfter > r.squeezeOutThreshold && before <= r.squeezeOutThreshold + 1e-12)
    ev.push({ kind: 'tvangsinlosen_ratt', owner, companyId, threshold: r.squeezeOutThreshold });
  return ev;
}
