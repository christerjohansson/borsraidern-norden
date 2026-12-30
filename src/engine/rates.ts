/** Räntekostnad för bolag: rörlig ränta, räntebindning via swap, fastighetsbolagens bundna andel och påslag för hög skuld. */
import type { CompanyState, MacroState, World } from './types';

/** Standardmarginal över styrräntan för bolagslån. */
export const LOAN_MARGIN = 0.02;

/** Bolagets genomsnittliga låneränta per år. */
export function interestRate(c: CompanyState, m: MacroState): number {
  const r = m.perCountry[c.country].policyRate;
  const b = c.property;
  if (b) return b.fixedShare * b.fixedRate + (1 - b.fixedShare) * (r + b.margin);
  const f = c.rateFix;
  const lev = leverageMargin(c);
  if (f && m.day < f.untilDay) return f.share * f.rate + (1 - f.share) * (r + LOAN_MARGIN + lev);
  return r + LOAN_MARGIN + lev;
}

/** Påslag på bolagslånen när nettoskulden är över tre gånger rörelseresultatet: en procentenhet per gång, högst sex. */
export function leverageMargin(c: CompanyState): number {
  if (c.property || c.bank) return 0;
  const net = c.debt - c.cash;
  if (net <= 0) return 0;
  if (c.ttmEbit <= 0) return 0.04;
  return Math.min(0.06, Math.max(0, (net / c.ttmEbit - 3) * 0.01));
}

/** Påslag då Börsposten skriver att skulderna tynger bolaget. */
export const LEVERAGE_NEWS = 0.03;

/** Börsposten skriver en gång när påslaget för ett bolag som en spelare styr passerar tre procentenheter, och igen först när det har sjunkit. */
export function checkLeverageNews(w: World): World {
  const news: World['news'] = [];
  const companies = w.companies.map((c) => {
    if (c.status !== 'listed') return c;
    const high = leverageMargin(c) >= LEVERAGE_NEWS;
    if (high && !c.leverageWarned) {
      // Bara bolag som en spelare styr (till exempel efter ett LBO) får en artikel; övriga flaggas i tysthet.
      if (!c.controllerId) return { ...c, leverageWarned: true };
      news.push({ day: w.day, title: `Skulderna tynger ${c.name}`, body: `${c.ttmEbit > 0 ? 'Nettoskulden är mer än sex gånger rörelseresultatet' : 'Bolaget går med förlust och har skulder'}. Bankerna tar ut ${Math.round(leverageMargin(c) * 100)} procentenheter extra i ränta, och räntekostnaden äter av vinsten. Stiger räntan ytterligare kan bolaget hamna i konkurs.`, companyId: c.id, tone: 'negativ' });
      return { ...c, leverageWarned: true };
    }
    if (!high && c.leverageWarned && leverageMargin(c) < 0.01) return { ...c, leverageWarned: false };
    return c;
  });
  return news.length ? { ...w, companies, news: [...w.news, ...news].slice(-500) } : { ...w, companies };
}
