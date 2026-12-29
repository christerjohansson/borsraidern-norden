/** Data för kapitalmarknad och etik till gränssnittet. */
import type { World } from '../engine/types';
import type { Dilemma } from '../engine/capital/types';
import { HUMAN_ID } from '../engine/humans';
import { toSEK } from '../engine/money';
import { CRYPTO, PHYSICAL, cryptoSEK, physicalSEK } from '../engine/instruments/crypto';
import { gameDate } from '../media/calendar';

const STAGE: Record<string, string> = { seed: 'Såddfas', A: 'Serie A', B: 'Serie B', C: 'Serie C', redo: 'Redo för börsen' };
export interface StartupRow { id: string; name: string; sector: string; country: string; stage: string; status: string; valuationSEK: number; myShare: number; myValueSEK: number; round?: { stage: string; pricePerShare: number; remainingSEK: number; closeDay: number } }
export interface IpoRow { id: string; companyId: string; companyName: string; priceLocal: number; currency: string; priceSEK: number; sharesOffered: number; closeDay: number; closeLabel: string; mySubscribed: number; status: string }
export interface CaseRow { id: string; companyName: string; bidderName: string; status: string; decisionDay: number; share: number; mine: boolean }
export interface CapitalView {
  startups: StartupRow[]; ipos: IpoRow[]; cases: CaseRow[]; dilemmas: Dilemma[];
  karma: number; banUntilDay?: number; ceoSkill: number;
  crypto: { key: string; name: string; unit: number; priceSEK: number }[];
  physical: { key: string; name: string; enhet: string; priceSEK: number; storage: number }[];
}

export function buildCapitalView(w: World, viewer = HUMAN_ID): CapitalView {
  const me = w.players.find((p) => p.id === viewer);
  const name = (id: string) => w.players.find((p) => p.id === id)?.name ?? id;
  return {
    startups: (w.startups ?? []).filter((s) => s.status === 'aktiv' || s.investors[viewer]).map((s) => ({
      id: s.id, name: s.name, sector: s.sector, country: s.country, stage: STAGE[s.stage] ?? s.stage, status: s.status, valuationSEK: s.valuationSEK,
      myShare: (s.investors[viewer] ?? 0) / s.sharesOutstanding, myValueSEK: s.status === 'aktiv' ? ((s.investors[viewer] ?? 0) / s.sharesOutstanding) * s.valuationSEK : 0,
      ...(s.round && s.status === 'aktiv' && s.round.closeDay >= w.day ? { round: { stage: STAGE[s.round.stage] ?? s.round.stage, pricePerShare: s.round.pricePerShare, remainingSEK: Math.max(0, s.round.amountSEK - s.round.raisedSEK), closeDay: s.round.closeDay } } : {}),
    })),
    ipos: (w.ipos ?? []).filter((i) => i.status === 'öppen' || w.day - i.closeDay < 63).map((i) => {
      const c = w.companies.find((x) => x.id === i.companyId);
      const mine = Object.entries(i.subscriptions).filter(([id]) => w.accounts.find((a) => a.id === id)?.ownerId === viewer).reduce((s, [, q]) => s + q, 0);
      return { id: i.id, companyId: i.companyId, companyName: c?.name ?? i.companyId, priceLocal: i.priceLocal, currency: c?.currency ?? 'SEK', priceSEK: c ? toSEK(i.priceLocal, c.currency, w.macro) : i.priceLocal, sharesOffered: i.sharesOffered, closeDay: i.closeDay, closeLabel: gameDate(i.closeDay).split(' ').slice(1, 3).join(' '), mySubscribed: mine, status: i.status };
    }),
    cases: (w.antitrustCases ?? []).slice(-20).map((c) => ({ id: c.id, companyName: w.companies.find((x) => x.id === c.companyId)?.name ?? c.companyId, bidderName: name(c.bidder), status: c.status, decisionDay: c.decisionDay, share: c.share, mine: c.bidder === viewer })),
    dilemmas: (w.dilemmas ?? []).filter((d) => (d.owner ?? HUMAN_ID) === viewer),
    karma: me?.karma ?? 0, banUntilDay: me?.banUntilDay !== undefined && me.banUntilDay >= w.day ? me.banUntilDay : undefined, ceoSkill: me?.ceoSkill ?? 0.2,
    crypto: (Object.keys(CRYPTO) as (keyof typeof CRYPTO)[]).map((id) => ({ key: `CRY:${id}`, name: CRYPTO[id].namn, unit: CRYPTO[id].unit, priceSEK: cryptoSEK(w.macro, id) })),
    physical: (Object.keys(PHYSICAL) as (keyof typeof PHYSICAL)[]).map((id) => ({ key: `PHY:${id}`, name: PHYSICAL[id].namn, enhet: PHYSICAL[id].enhet, priceSEK: physicalSEK(w.macro, id), storage: PHYSICAL[id].storage })),
  };
}
