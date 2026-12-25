import type { Country } from '../engine/types';

/** Förenklade men verklighetstrogna regler per land. Uppdatera värden + asOf vid regeländringar. */
export interface CountryRules {
  /** Flaggningsgränser (andel av röster eller kapital). */
  flagThresholds: number[];
  /** Röstandelar som utlöser budplikt. */
  mandatoryBidThresholds: number[];
  /** Tvångsinlösen när andelen strikt överstiger detta. */
  squeezeOutThreshold: number;
  corporateTax: number;
  /** Nettoblankning som ska rapporteras (andel av aktiekapitalet). */
  shortReportThreshold: number;
  tillsyn: string;
  konkurrens: string;
  centralbank: string;
  source: string;
  asOf: string;
}

const FLAG_STD = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.5, 2 / 3, 0.9];
const FLAG_THIRD = [0.05, 0.1, 0.15, 0.2, 0.25, 1 / 3, 0.5, 2 / 3, 0.9];

export const RULES: Record<Country, CountryRules> = {
  SE: {
    flagThresholds: FLAG_STD, mandatoryBidThresholds: [0.3], squeezeOutThreshold: 0.9, corporateTax: 0.206, shortReportThreshold: 0.005,
    tillsyn: 'Finansinspektionen', konkurrens: 'Konkurrensverket', centralbank: 'Riksbanken',
    source: 'Lag (2006:451) om offentliga uppköpserbjudanden; Takeover-regler Nasdaq Stockholm; 22 kap. ABL', asOf: '2026-12',
  },
  FI: {
    flagThresholds: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.5, 2 / 3, 0.9], mandatoryBidThresholds: [0.3, 0.5], squeezeOutThreshold: 0.9, corporateTax: 0.2, shortReportThreshold: 0.005,
    tillsyn: 'Finanssivalvonta', konkurrens: 'Konkurrens- och konsumentverket (KKV)', centralbank: 'ECB / Finlands Bank',
    source: 'Värdepappersmarknadslagen (FI), kap. 11', asOf: '2026-12',
  },
  DK: {
    flagThresholds: FLAG_THIRD, mandatoryBidThresholds: [1 / 3], squeezeOutThreshold: 0.9, corporateTax: 0.22, shortReportThreshold: 0.005,
    tillsyn: 'Finanstilsynet (DK)', konkurrens: 'Konkurrence- og Forbrugerstyrelsen', centralbank: 'Danmarks Nationalbank',
    source: 'Kapitalmarkedsloven, overtagelsesbekendtgørelsen', asOf: '2026-12',
  },
  NO: {
    flagThresholds: FLAG_THIRD, mandatoryBidThresholds: [1 / 3, 0.4, 0.5], squeezeOutThreshold: 0.9, corporateTax: 0.22, shortReportThreshold: 0.005,
    tillsyn: 'Finanstilsynet (NO)', konkurrens: 'Konkurransetilsynet', centralbank: 'Norges Bank',
    source: 'Verdipapirhandelloven kap. 6; allmennaksjeloven § 4-25', asOf: '2026-12',
  },
  IS: {
    flagThresholds: FLAG_STD, mandatoryBidThresholds: [0.3], squeezeOutThreshold: 0.9, corporateTax: 0.2, shortReportThreshold: 0.005,
    tillsyn: 'Seðlabanki Íslands (finanstillsyn)', konkurrens: 'Samkeppniseftirlitið', centralbank: 'Seðlabanki Íslands',
    source: 'Isländsk takeoverlag (förenklad, verifiera)', asOf: '2026-12',
  },
};

/** Svensk privatbeskattning (inkomstår 2026). */
export const SE_PERSONAL_TAX = {
  capitalGains: 0.3,
  iskFreeLevel: 300_000,
  iskRateMarkup: 0.01,
  iskMinRate: 0.0125,
  statslaneranta2025nov: 0.0255,
  source: 'Skatteverket, belopp och procent inkomstår 2026',
};

/** Årlig ISK-skatt i SEK givet genomsnittligt kapitalunderlag och statslåneräntan 30 nov året innan. */
export function iskTax(avgCapital: number, statslaneranta: number, freeLevel: number = SE_PERSONAL_TAX.iskFreeLevel): number {
  const base = Math.max(0, avgCapital - freeLevel);
  const rate = Math.max(statslaneranta + SE_PERSONAL_TAX.iskRateMarkup, SE_PERSONAL_TAX.iskMinRate);
  return base * rate * SE_PERSONAL_TAX.capitalGains;
}
