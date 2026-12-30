/** Processbetyg: hur spelaren fattar beslut, bredvid vad besluten ger. */
import type { World } from './types';
import { learningOf } from './humans';
import { behaviour } from './learning';
import { toSEK } from './money';
import { navPerUnitSEK } from './instruments/funds';
import type { FundKind } from './instruments/types';

/** Ungefärligt antal lika stora innehav som en fond motsvarar när den saknar egna innehav. */
const FUND_SPREAD: Record<FundKind, number> = { index: 25, ranta: 25, bull3: 25, bear3: 25, sektor: 8, egen: 1 };

export interface ProcessGrade {
  /** Spridning 0–100: hur jämnt förmögenheten är fördelad över olika innehav, null utan innehav. */
  diversification: number | null;
  /** Risk 0–100: låg belåning och små fall ger högt betyg. */
  risk: number;
  /** Regelefterlevnad 0–100: tillsyn och rykte. */
  rules: number;
  /** Reflektion 0–100: andelen besvarade reflektioner, null om inga har getts. */
  reflection: number | null;
  /** Totalbetyg 0–100, null när spelaren inte har några innehav att bedöma. */
  total: number | null;
  /** Beteendemönster att fundera på. */
  patterns: string[];
}

const clamp = (x: number) => Math.round(Math.max(0, Math.min(100, x)));

export function processGrade(w: World, who: string): ProcessGrade {
  const accounts = w.accounts.filter((a) => a.ownerId === who);
  // Spridning: Herfindahlindex över innehaven (aktier per bolag och fonder); kassa räknas inte.
  const byKey = new Map<string, number>();
  const spreadOf = new Map<string, number>();
  for (const a of accounts) {
    for (const p of a.positions) {
      const c = w.companies.find((x) => x.id === p.companyId);
      if (!c || c.status === 'bankrupt' || p.qty <= 0) continue;
      byKey.set(c.id, (byKey.get(c.id) ?? 0) + toSEK(p.qty * c.price, c.currency, w.macro));
    }
    for (const d of a.derivs ?? []) {
      if (d.kind !== 'fund' || d.qty <= 0) continue;
      const f = w.funds.find((x) => `FND:${x.id}` === d.key);
      if (!f) continue;
      byKey.set(d.key, (byKey.get(d.key) ?? 0) + d.qty * navPerUnitSEK(w, f));
      spreadOf.set(d.key, f.holdings.length || FUND_SPREAD[f.kind]);
    }
  }
  const total = [...byKey.values()].reduce((s, v) => s + v, 0);
  // En fond fördelas på sina underliggande innehav (eller ett ungefärligt antal för indexfonder).
  const hhi = total > 0 ? [...byKey].reduce((s, [k, v]) => s + (v / total) ** 2 / (spreadOf.get(k) ?? 1), 0) : 0;
  const diversification = total > 0 ? clamp(((1 - hhi) / 0.9) * 100) : null;
  // Risk: belåningsgrad och största fall i förmögenheten.
  const loan = accounts.reduce((s, a) => s + a.loanSEK, 0);
  const assets = accounts.reduce((s, a) => s + Math.max(0, a.cashSEK), 0) + total;
  const ltv = assets > 0 ? loan / assets : 0;
  const hist = learningOf(w, who).history;
  let peak = 0, maxDd = 0;
  for (const v of hist) { peak = Math.max(peak, v); if (peak > 0) maxDd = Math.max(maxDd, 1 - v / peak); }
  const risk = clamp(100 - ltv * 150 - maxDd * 100);
  // Regler: tillsynsmätare, tillsynssteg och rykte.
  const p = w.players.find((x) => x.id === who);
  const rules = clamp(100 - (p?.heat ?? 0) - 20 * (p?.heatStage ?? 0) + Math.min(0, p?.karma ?? 0) / 2);
  const refl = learningOf(w, who).reflections;
  const reflection = refl.length ? clamp((refl.filter((r) => r.answers?.length).length / refl.length) * 100) : null;
  const parts = [risk, rules, ...(reflection === null ? [] : [reflection])];
  const b = behaviour(w, who);
  const trades = learningOf(w, who).trades;
  const rg = trades.filter((t) => t.qty < 0 && t.price > t.avgCost).length, rl = trades.filter((t) => t.qty < 0 && t.price < t.avgCost).length;
  const patterns: string[] = [];
  if (b.sells >= 5 && (b.pgr > b.plr + 0.1 || (rg + rl > 0 && rg / (rg + rl) >= 0.7))) patterns.push('dispositionseffekt');
  if (b.buys >= 5 && b.chase > 0.4) patterns.push('jagar uppgångar');
  if (b.trades >= 10 && b.tradesPerYear > 50) patterns.push('handlar ofta');
  return { diversification, risk, rules, reflection, total: diversification === null ? null : Math.round((diversification + parts.reduce((s, x) => s + x, 0)) / (parts.length + 1)), patterns };
}
