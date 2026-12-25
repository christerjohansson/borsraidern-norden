import type { World } from '../engine/types';
import { SECTOR_BY_ID } from '../data/sectors';
import { RD_DECAY, BRAND_DECAY } from '../engine/group';
import { initBonds, initFunds, initBank } from '../engine/instruments/init';
import { defaultLender } from '../engine/instruments/banks';

/** Uppgraderar äldre sparfiler till aktuell version. */
export function migrateWorld(w0: World): World {
  const w = w0.indexBase === undefined && w0.indexHistory?.length ? { ...w0, indexBase: w0.indexHistory[0] } : w0;
  if (w.version === 3) return w;
  return toV3(w.version === 2 ? w : toV2(w));
}

/** v2 → v3: instrument, fonder och bankböcker. */
function toV3(w: World): World {
  const companies = w.companies.map((c) => (c.bank || !initBank(c) ? c : { ...c, bank: initBank(c) }));
  return {
    ...w, version: 3, companies,
    macro: { ...w.macro, usdSEK: w.macro.usdSEK ?? 10.5, commodities: { ...w.macro.commodities, salmon: w.macro.commodities.salmon ?? 85 } },
    accounts: w.accounts.map((a) => ({ ...a, derivs: a.derivs ?? [], ...(a.type === 'AF' && !a.lenderId ? { lenderId: defaultLender({ companies }) } : {}) })),
    bonds: w.bonds ?? initBonds(w.macro, w.day),
    funds: w.funds ?? initFunds(companies, w.macro),
  };
}

function toV2(w: World): World {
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
