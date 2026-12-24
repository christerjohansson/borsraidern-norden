import type { World } from '../engine/types';
import { SECTOR_BY_ID } from '../data/sectors';
import { RD_DECAY, BRAND_DECAY } from '../engine/group';

/** Uppgraderar äldre sparfiler till aktuell version. */
export function migrateWorld(w: World): World {
  if (w.version === 2) return w;
  return {
    ...w,
    version: 2,
    companies: w.companies.map((c) => {
      const s = SECTOR_BY_ID[c.sector];
      return {
        ...c,
        policy: c.policy ?? { payoutRatio: 0.45, rdPct: s.baseRd, marketingPct: s.baseMarketing, autopilot: false },
        ceo: c.ceo ?? { name: 'Nuvarande VD', skill: 0 },
        rdStock: c.rdStock ?? (s.baseRd * c.ttmRevenue) / RD_DECAY,
        brandStock: c.brandStock ?? (s.baseMarketing * c.ttmRevenue) / BRAND_DECAY,
        restructuring: c.restructuring ?? null,
        investAccountId: c.investAccountId ?? null,
        investValueLocal: c.investValueLocal ?? 0,
        lastCostProgramDay: c.lastCostProgramDay ?? -1e9,
      };
    }),
    accounts: w.accounts.map((a) => ({ ...a, taxableYTD: a.taxableYTD ?? 0 })),
  };
}
