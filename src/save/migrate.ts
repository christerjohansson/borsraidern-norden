import type { LegacyWorld, World } from '../engine/types';
import { SECTOR_BY_ID } from '../data/sectors';
import { RD_DECAY, BRAND_DECAY } from '../engine/group';
import { initBonds, initFunds, initBank } from '../engine/instruments/init';
import { defaultLender } from '../engine/instruments/banks';
import { initStartups } from '../engine/capital/init';
import { emptyV5, emptyV6 } from '../engine/world';
import { initialHousing } from '../engine/macro';
import { initPropertyBook } from '../engine/property';
import { newAccount } from '../engine/accounts';
import { initCompany } from '../engine/company';
import { ALL_COMPANIES } from '../data/companies';

/** Uppgraderar äldre sparfiler till aktuell version. */
export function migrateWorld(w0: LegacyWorld): World {
  const w = w0.indexBase === undefined && w0.indexHistory?.length ? { ...w0, indexBase: w0.indexHistory[0] } : w0;
  if (w.version === 7) return w;
  if (w.version === 6) return toV7(w);
  if (w.version === 5) return toV7(toV6(w));
  return toV7(toV6(toV5(w.version === 4 ? w : toV4(w.version === 3 ? w : toV3(w.version === 2 ? w : toV2(w))))));
}

/** v6 → v7: spelarens listor flyttas från världen till den mänskliga spelaren, och dilemman får en ägare. */
export function toV7(w: LegacyWorld): World {
  const { tips, humanTrades, humanHistory, reflections, concepts, achievements, challenges, watchlist, alerts, rumours, lawsuits, shortReports, ...rest } = w;
  const human = w.players.find((p) => p.isHuman);
  const learning = {
    trades: humanTrades ?? [], history: humanHistory ?? [], reflections: reflections ?? [], concepts: concepts ?? { seen: [], pending: [] },
    achievements: achievements ?? [], challenges: challenges ?? [], watchlist: watchlist ?? [], alerts: alerts ?? [], tips: tips ?? [],
    rumours: rumours ?? [], lawsuits: lawsuits ?? [], shortReports: shortReports ?? [],
  };
  return {
    ...rest, version: 7,
    players: w.players.map((p) => (p.isHuman && p.id === human?.id ? { ...p, learning: p.learning ?? learning } : p)),
    dilemmas: (w.dilemmas ?? []).map((d) => ({ ...d, owner: d.owner ?? human?.id ?? 'p' })),
  };
}

/** v5 → v6: centralbanker, bostadspriser och smutsiga knep. Fastighetsböcker läggs till i Task 5. */
export function toV6(w: LegacyWorld): LegacyWorld {
  const e = emptyV6(w.macro, w.day);
  return {
    ...w, version: 6,
    macro: { ...w.macro, housing: w.macro.housing ?? initialHousing() },
    companies: w.companies.map((c) => {
      if (c.property || c.status === 'bankrupt') return c;
      const property = initPropertyBook(c, w.macro, w.day);
      return property ? { ...c, property } : c;
    }),
    centralBanks: w.centralBanks ?? e.centralBanks, rumours: w.rumours ?? e.rumours, lawsuits: w.lawsuits ?? e.lawsuits, shortReports: w.shortReports ?? e.shortReports,
  };
}

/** v4 → v5: historia och tillsyn (kedjor, tips, lärande, bevakning) och kapitalförsäkring. */
function toV5(w: LegacyWorld): LegacyWorld {
  const e = emptyV5();
  const human = w.players.find((p) => p.isHuman);
  const needKf = human && !w.accounts.some((a) => a.ownerId === human.id && a.type === 'KF');
  return {
    ...w, version: 5,
    chains: w.chains ?? e.chains, tips: w.tips ?? e.tips, humanTrades: w.humanTrades ?? e.humanTrades, humanHistory: w.humanHistory ?? e.humanHistory,
    reflections: w.reflections ?? e.reflections, concepts: w.concepts ?? e.concepts, achievements: w.achievements ?? e.achievements,
    challenges: w.challenges ?? e.challenges, watchlist: w.watchlist ?? e.watchlist, alerts: w.alerts ?? e.alerts,
    players: w.players.map((p) => ({ ...p, heat: p.heat ?? 0, heatStage: p.heatStage ?? 0 })),
    accounts: needKf ? [...w.accounts, newAccount(`${human!.id}-kf`, human!.id, 'KF', 0)] : w.accounts,
    // De påhittade bolagen som kriserna kretsar kring noteras även i äldre spel.
    companies: [...w.companies, ...ALL_COMPANIES.filter((s) => s.fictional && !w.companies.some((c) => c.id === s.id)).map((s) => { const c = initCompany(s); const bank = initBank(c); return bank ? { ...c, bank } : c; })],
  };
}

/** v3 → v4: startups, börsintroduktioner, konkurrensprövning, dilemman, karma och krypto. */
function toV4(w: World): World {
  return {
    ...w, version: 4,
    startups: w.startups ?? initStartups(w.config.seed),
    ipos: w.ipos ?? [], antitrustCases: w.antitrustCases ?? [], dilemmas: w.dilemmas ?? [],
    players: w.players.map((p) => ({ ...p, karma: p.karma ?? 0 })),
    macro: { ...w.macro, crypto: w.macro.crypto ?? { btc: 95_000, eth: 3_500 } },
  };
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
