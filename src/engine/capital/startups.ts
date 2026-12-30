/** Startups och riskkapital: rundor, utfall varje kvartal och notering. */
import type { CompanySeed, Currency, World } from '../types';
import { DAYS_PER_QUARTER, TRADING_DAYS_PER_YEAR } from '../types';
import type { Startup, StartupStage } from './types';
import { createRng } from '../rng';
import { newStartup, countriesIn } from './init';
import { initCompany } from '../company';
import { fromSEK } from '../money';
import { scheduleIpo } from './ipo';

export const MIN_INVEST = 100_000;
const NEXT: Record<StartupStage, StartupStage> = { seed: 'A', A: 'B', B: 'C', C: 'redo', redo: 'redo' };
const CUR: Record<Startup['country'], Currency> = { SE: 'SEK', FI: 'EUR', DK: 'DKK', NO: 'NOK', IS: 'ISK' };
const ROUND_DAYS = 21;

/** Värdet av ägarens andelar i aktiva startups (SEK). */
export function startupValueSEK(w: World, owner: string): number {
  let v = 0;
  for (const s of w.startups ?? []) if (s.status === 'aktiv' && s.investors[owner]) v += (s.investors[owner] / s.sharesOutstanding) * s.valuationSEK;
  return v;
}

const upd = (w: World, id: string, f: (s: Startup) => Startup): World => ({ ...w, startups: w.startups.map((s) => (s.id === id ? f(s) : s)) });
const news = (w: World, title: string, body: string, tone: 'positiv' | 'negativ' | 'neutral' = 'neutral'): World => ({ ...w, news: [...w.news, { day: w.day, title, body, tone }].slice(-500) });

/** Öppna nästa runda: 25 % av värderingen tas in till dagens pris per aktie. */
export function openRound(w: World, id: string): World {
  return upd(w, id, (s) => (s.status !== 'aktiv' || s.round ? s : {
    ...s, round: { stage: NEXT[s.stage], pricePerShare: s.valuationSEK / s.sharesOutstanding, amountSEK: s.valuationSEK * 0.25, raisedSEK: 0, closeDay: w.day + ROUND_DAYS },
  }));
}

/** Investera i en pågående runda från AF-kontot. */
export function invest(w: World, owner: string, startupId: string, amountSEK: number): { world: World; error?: string } {
  const fail = (error: string) => ({ world: w, error });
  const s = w.startups.find((x) => x.id === startupId);
  if (!s || s.status !== 'aktiv') return fail('Bolaget finns inte längre.');
  if (!s.round || s.round.closeDay < w.day) return fail('Bolaget tar inte in pengar just nu.');
  if (!(amountSEK >= MIN_INVEST)) return fail('Minsta investering är 100 000 kr.');
  const room = s.round.amountSEK - s.round.raisedSEK;
  if (amountSEK > room + 1e-6) return fail(`Rundan har bara ${Math.floor(room).toLocaleString('sv-SE')} kr kvar.`);
  const acc = w.accounts.find((a) => a.id === `${owner}-af`);
  if (!acc || acc.cashSEK < amountSEK) return fail('Otillräcklig kassa på AF-kontot.');
  const shares = amountSEK / s.round.pricePerShare;
  return {
    world: {
      ...upd(w, startupId, (x) => ({
        ...x, sharesOutstanding: x.sharesOutstanding + shares, valuationSEK: x.valuationSEK + amountSEK,
        investors: { ...x.investors, [owner]: (x.investors[owner] ?? 0) + shares }, costSEK: { ...x.costSEK, [owner]: (x.costSEK[owner] ?? 0) + amountSEK },
        round: { ...x.round!, raisedSEK: x.round!.raisedSEK + amountSEK },
      })),
      accounts: w.accounts.map((a) => (a.id === acc.id ? { ...a, cashSEK: a.cashSEK - amountSEK } : a)),
    },
  };
}

/** Stäng en runda: riskkapitalbolag fyller resten, fasen flyttas fram. */
function closeRound(w: World, s: Startup): World {
  const r = s.round!;
  const rest = Math.max(0, r.amountSEK - r.raisedSEK);
  const shares = rest / r.pricePerShare;
  return upd(w, s.id, (x) => ({ ...x, stage: r.stage, round: undefined, sharesOutstanding: x.sharesOutstanding + shares, valuationSEK: x.valuationSEK + rest, investors: { ...x.investors, vc: (x.investors.vc ?? 0) + shares } }));
}

/** Förbered notering av en färdig startup: bolaget skapas (ännu inte handlat), investerarnas aktier blir positioner och en börsintroduktion med 20 % nya aktier öppnas. */
export function listStartup(w: World, id: string): World {
  const s = w.startups.find((x) => x.id === id)!;
  const currency = CUR[s.country];
  const shares = Math.round(s.sharesOutstanding);
  const capLocal = fromSEK(s.valuationSEK, currency, w.macro);
  const revenue = capLocal / 6;
  const seed: CompanySeed = {
    id: `ny-${s.id}`, name: s.name, ticker: s.name.split(' ').map((p) => p.slice(0, 3)).join('').toUpperCase().slice(0, 6), country: s.country, list: 'FirstNorth', sector: s.sector, currency,
    shareClasses: [{ cls: 'B', shares, votesPerShare: 1, listed: true }], marketCap: capLocal, revenue, ebit: revenue * (0.02 + 0.1 * s.quality), netDebt: -revenue * 0.2, dividendPerShare: 0, dataQuality: 'fiktiv',
  };
  const company = { ...initCompany(seed), status: 'delisted' as const };
  const accounts = w.accounts.map((a) => {
    const owner = a.type === 'AF' ? a.ownerId : null;
    const qty = owner ? Math.round(s.investors[owner] ?? 0) : 0;
    if (!qty) return a;
    return { ...a, positions: [...a.positions, { companyId: company.id, cls: 'B', qty, avgCost: (s.costSEK[owner!] ?? 0) / qty }] };
  });
  const ww = { ...upd({ ...w, accounts }, id, (x) => ({ ...x, status: 'noterad' as const, stage: 'redo' as const, companyId: company.id, round: undefined })), companies: [...w.companies, company] };
  return scheduleIpo(ww, company.id, shares * 0.2, 'nyemission');
}

/** Utfall för en startup (används varje kvartal och i tester). */
export function applyOutcome(w: World, id: string, outcome: 'framgång' | 'stilla' | 'konkurs', factor = 2.2): World {
  const s = w.startups.find((x) => x.id === id);
  if (!s || s.status !== 'aktiv') return w;
  if (outcome === 'konkurs') {
    let ww = upd(w, id, (x) => ({ ...x, status: 'konkurs' as const, valuationSEK: 0, round: undefined }));
    ww = { ...ww, accounts: ww.accounts.map((a) => (a.type === 'AF' && s.costSEK[a.ownerId] ? { ...a, realizedGainsYTD: a.realizedGainsYTD - s.costSEK[a.ownerId] } : a)) };
    return s.costSEK.p ? news(ww, `${s.name} går i konkurs`, 'Riskkapitalet är förlorat. Så går det för de flesta startups.', 'negativ') : ww;
  }
  if (outcome === 'stilla') return upd(w, id, (x) => ({ ...x, valuationSEK: x.valuationSEK * 0.92 }));
  const grown = upd(w, id, (x) => ({ ...x, valuationSEK: x.valuationSEK * factor }));
  if (s.stage === 'C' || s.stage === 'redo') return listStartup(grown, id);
  return openRound(grown, id);
}

/** Dagligt steg: stäng rundor; varje kvartal utfall; varje år nya startups. Egen slumpström. */
export function stepStartups(w0: World): World {
  let w = w0;
  for (const s of w.startups) if (s.status === 'aktiv' && s.round && s.round.closeDay <= w.day) w = closeRound(w, s);
  if (w.day > 0 && w.day % DAYS_PER_QUARTER === 0) {
    const rng = createRng((w.day * 97 + w.config.seed * 31 + 7) >>> 0);
    for (const s of w.startups) {
      if (s.status !== 'aktiv' || s.round) continue;
      const r = rng.next();
      const pFail = 0.01 + 0.05 * (1 - s.quality), pWin = 0.12 + 0.22 * s.quality;
      w = r < pFail ? applyOutcome(w, s.id, 'konkurs') : r < pFail + pWin ? applyOutcome(w, s.id, 'framgång', 1.6 + rng.next() * 1.6) : applyOutcome(w, s.id, 'stilla');
      // Stillastående bolag tar ibland in pengar till oförändrad värdering (brygglån).
      if (r >= pFail + pWin && rng.next() < 0.3) w = openRound(w, s.id);
    }
    if (w.day % TRADING_DAYS_PER_YEAR === 0) {
      // Avslutade startups äldre än två år rensas (om inte spelaren investerat); högst 40 aktiva.
      w = { ...w, startups: w.startups.filter((s) => s.status === 'aktiv' || s.investors.p || w.day - s.foundedDay < 2 * TRADING_DAYS_PER_YEAR) };
      if (w.startups.filter((s) => s.status === 'aktiv').length < 40) {
        const taken = new Set(w.startups.map((s) => s.name));
        const fresh = [0, 1, 2].map((i) => newStartup(rng, `st-${w.day}-${i}`, w.day, taken, 'seed', countriesIn(w.companies)));
        w = { ...w, startups: [...w.startups, ...fresh] };
      }
    }
  }
  return w;
}
