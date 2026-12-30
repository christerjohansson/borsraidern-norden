/** Typer för instrument: optioner, terminer, obligationer, fonder och bankböcker. */
import type { Country, Currency, SectorId } from '../types';

export type InstrumentKind = 'option' | 'future' | 'bond' | 'fund' | 'crypto' | 'physical' | 'swap';

/**
 * Position i ett instrument. Negativ qty = utfärdad/kort.
 * Nycklar: OPT:<underlying>:<C|P>:<strike>:<expiryDay>, FUT:<underlying>:<expiryDay>, BND:<bondId>, FND:<fundId>.
 * avgCost är SEK per enhet (option: per aktie, termin: per kontraktsenhet, obligation/fond: per andel).
 */
export interface DerivPosition { key: string; kind: InstrumentKind; qty: number; avgCost: number; /** Personaloptioner: kan inte säljas, löses vid förfall. */ locked?: boolean }

export interface BondIssue {
  id: string;
  /** 'GOV-SE' …, 'BOST-SE' eller ett companyId. */
  issuer: string;
  currency: Currency;
  coupon: number;
  issueDay: number;
  maturityDay: number;
  /** Nominellt belopp per enhet i SEK (1000). */
  faceSEK: number;
  /** Antal utestående enheter. */
  outstanding: number;
  /** Konvertibel: konverteringskurs i bolagets valuta. */
  convertPrice?: number;
  /** Bolaget får lösa in obligationen i förtid från den här dagen (inte konvertibler). */
  callableFromDay?: number;
}

export type FundKind = 'index' | 'sektor' | 'ranta' | 'bull3' | 'bear3' | 'egen';
export interface Fund {
  id: string;
  name: string;
  kind: FundKind;
  country?: Country;
  sector?: SectorId;
  /** Årsavgift. */
  fee: number;
  /** NAV per andel i SEK. */
  navSEK: number;
  units: number;
  managerId?: string;
  holdings: { companyId: string; cls: string; qty: number }[];
  cashSEK: number;
  perfFee?: number;
  /** NAV vid start (golv för hävstångsfonder) och vid årets början (prestationsarvode). */
  startNavSEK: number;
  yearStartNavSEK: number;
  /** NORDENINDEX vid årets början (jämförelse för prestationsarvode). */
  yearStartIndex?: number;
  closed?: boolean;
}

export interface BankAllocation { govBonds: number; mortgages: number; consumer: number; corporate: number; highYield: number }
/** Bankens eller försäkringsbolagets balansräkning, belopp i bolagets valuta. */
export interface BankBook extends BankAllocation {
  cash: number;
  /** Inlåning (bank) eller försäkringstekniska avsättningar (försäkring). */
  deposits: number;
  /** Utlåningsmarginal över styrräntan. */
  lendingMargin: number;
  allocation: BankAllocation;
}
