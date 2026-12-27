/** Rapportdagar: bokslutet görs vid kvartalsskiftet men publiceras under rapportsäsongen, mot marknadens förväntan. */
import type { CompanyState, MacroState, NewsItem, QuarterlyReport, World } from './types';
import { createRng, hashStr } from './rng';
import { quarterlyReport } from './company';

/** Rapportdag inom kvartalet (1–15 börsdagar efter kvartalsskiftet). */
export const reportOffset = (companyId: string) => 1 + (hashStr(`rapport:${companyId}`) % 15);

/** Kursgap vid öppning per enhet överraskning. */
export const GAP_PER_SURPRISE = 0.08;

/** Marknadens förväntan på nästa kvartals nettoresultat: dagens takt med brus på högst ±10 %. */
export function consensusFor(c: CompanyState, m: MacroState, day: number): number {
  const base = quarterlyReport(c, m, day).netIncome;
  const noise = Math.max(-0.1, Math.min(0.1, 0.05 * createRng((day * 7919 + hashStr(c.id)) >>> 0).normal()));
  return base * (1 + noise);
}

/** Utdelningen följer senaste bokslutet, även om rapporten inte har publicerats än. */
export function reportForDividend(c: CompanyState): number {
  const r = c.pendingReport?.report ?? c.lastReport;
  return r ? r.dividendPerShare : c.dividendPerShare;
}

/**
 * Kvartalsskiftet i v6: rapporten från applyQuarter läggs som väntande, förra rapporten och kursdriften behålls.
 * `before` är bolaget före applyQuarter.
 */
export function deferReport(before: CompanyState, after: CompanyState, report: QuarterlyReport, m: MacroState, day: number): CompanyState {
  if (after.status === 'bankrupt') return after;
  // Saknas förväntan (första kvartalet, migrerat spel) uppskattas den från bolaget före bokslutet.
  const consensus = before.consensus ?? consensusFor(before, m, day - 1);
  return {
    ...after,
    lastReport: before.lastReport,
    newsDrift: after.newsDrift - report.surprise * 0.05,
    pendingReport: { report, consensus, publishDay: day + reportOffset(after.id) },
    consensus: consensusFor(after, m, day),
  };
}

const surpriseOf = (actual: number, consensus: number) =>
  consensus !== 0 ? Math.max(-1, Math.min(1, (actual - consensus) / Math.abs(consensus))) : 0;

/** Publicerar dagens rapporter: överraskning mot konsensus, nyhet och kursgap. */
export function publishReports(w: World): World {
  const today: { companyId: string; gap: number }[] = [];
  const news: NewsItem[] = [];
  const companies = w.companies.map((c) => {
    const p = c.pendingReport;
    if (!p || p.publishDay > w.day) return c;
    const { pendingReport: _p, ...rest } = c;
    if (c.status === 'bankrupt') return rest;
    const surprise = surpriseOf(p.report.netIncome, p.consensus);
    const report = { ...p.report, surprise };
    const damp = (c.policy.hiddenPct ?? 0) > 0 ? 0.4 : 1;
    let next: CompanyState = { ...rest, lastReport: report, newsDrift: c.newsDrift + surprise * 0.05 * damp };
    if (c.status === 'listed' && surprise !== 0) {
      const gap = surprise * GAP_PER_SURPRISE * damp;
      const price = Math.max(0.01, c.price * (1 + gap));
      next = { ...next, price, history: [...c.history.slice(0, -1), price] };
      today.push({ companyId: c.id, gap });
    }
    if (Math.abs(surprise) > 0.25 && c.status === 'listed' && c.list !== 'FirstNorth' && c.list !== 'Growth') {
      news.push({
        day: w.day, title: `${c.name}: rapport ${surprise > 0 ? 'över' : 'under'} förväntan`,
        body: `Nettoresultatet blev ${(p.report.netIncome / 1e6).toFixed(0)} M${c.currency} mot väntat ${(p.consensus / 1e6).toFixed(0)} M${c.currency}.`,
        companyId: c.id, tone: surprise > 0 ? 'positiv' : 'negativ', image: 'rapportdag',
      });
    }
    return next;
  });
  return { ...w, companies, reportsToday: today, news: [...w.news, ...news.slice(0, 5)].slice(-500) };
}
