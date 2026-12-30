/** Typer för kapitalmarknad och etik: startups, börsintroduktioner, konkurrensprövning och dilemman. */
import type { Country, SectorId } from '../types';

export type StartupStage = 'seed' | 'A' | 'B' | 'C' | 'redo';
export interface Startup {
  id: string;
  name: string;
  sector: SectorId;
  country: Country;
  stage: StartupStage;
  /** Värdering i SEK efter senaste rundan. */
  valuationSEK: number;
  sharesOutstanding: number;
  /** Aktier per ägare (spelare eller AI). */
  investors: Record<string, number>;
  /** Anskaffningsvärde per ägare (SEK). */
  costSEK: Record<string, number>;
  foundedDay: number;
  status: 'aktiv' | 'noterad' | 'konkurs';
  /** Pågående runda: pris per aktie och belopp som tas in. */
  round?: { stage: StartupStage; pricePerShare: number; amountSEK: number; raisedSEK: number; closeDay: number };
  /** Noterat bolag efter börsintroduktion. */
  companyId?: string;
  /** Kvalitet 0–1 (dold): styr sannolikheten att lyckas. */
  quality: number;
}

export interface IpoOffer {
  id: string;
  companyId: string;
  /** Teckningskurs i bolagets valuta. */
  priceLocal: number;
  sharesOffered: number;
  /** Vem som säljer: 'nyemission' eller ett konto-id. */
  seller: string;
  openDay: number;
  closeDay: number;
  /** Tecknat antal per konto. */
  subscriptions: Record<string, number>;
  /** Betalt (reserverat) belopp i SEK per konto. */
  paidSEK?: Record<string, number>;
  status: 'öppen' | 'klar' | 'avbruten';
}

export interface AntitrustCase {
  id: string;
  companyId: string;
  bidder: string;
  startDay: number;
  decisionDay: number;
  /** Sammanlagd omsättningsandel i branschen efter affären. */
  share: number;
  status: 'utreds' | 'godkänt' | 'villkor' | 'förbud';
  /** Vid förbud: sista dag att sälja ned. */
  divestDeadline?: number;
}

export interface DilemmaOption { id: string; label: string; legal: boolean }
export interface Dilemma {
  id: string;
  kind: string;
  title: string;
  text: string;
  companyId?: string;
  options: DilemmaOption[];
  createdDay: number;
  /** v7: spelaren som ska välja. */
  owner?: string;
  /** Motspelaren som ställer kravet (greenmail, v0.12). */
  by?: string;
  /** v7: i flerspelare väljs det lagliga alternativet automatiskt denna dag. */
  deadline?: number;
}
