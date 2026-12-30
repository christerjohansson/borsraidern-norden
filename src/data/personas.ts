import type { AiStyle, Country, SectorId } from '../engine/types';
import { createRng } from '../engine/rng';

/** En påhittad motspelare. `id` är också porträttets filnamn i src/assets/portratt. */
export interface Persona {
  id: string;
  /** Namnet i spelet (kan vara personens bolag). */
  name: string;
  /** Personens eget namn, som Börsposten använder. */
  person: string;
  country: Country;
  style: AiStyle;
  color: string;
  /** Riskvilja 0–1. */
  risk: number;
  /** Etik −1…1: låg etik använder smutsiga knep, hög etik straffar den som gör det. */
  ethics: number;
  sectors: SectorId[];
  /** Kännetecken som visas på motspelarsidan. */
  trait: string;
  quote: string;
}

export const AI_STYLES: AiStyle[] = ['raider', 'värdeinvesterare', 'spekulant', 'industriell', 'tillväxt', 'aktivist', 'pensionsförvaltare', 'bankir', 'ägarsfär', 'algoritmhandlare', 'blankare'];

export const PERSONAS: Persona[] = [
  { id: 'person-baronessan', name: 'Baronessan von Börs', person: 'Baronessan von Börs', country: 'SE', style: 'raider', color: '#e53e3e', risk: 0.8, ethics: -0.4, sectors: ['verkstad', 'detaljhandel'], trait: 'Fientliga bud med hög premie', quote: 'Ett bolag som inte vill bli köpt borde ha skött sig bättre.' },
  { id: 'person-norrsken', name: 'Värdekapital Norrsken', person: 'Ingrid Norrsken', country: 'SE', style: 'värdeinvesterare', color: '#38a169', risk: 0.3, ethics: 0.6, sectors: ['skog', 'livsmedel', 'bygg'], trait: 'Köper billiga bolag och väntar', quote: 'Tålamod är den enda fördel som inte går att köpa.' },
  { id: 'person-sixten', name: 'Sixten Spekulant', person: 'Sixten Spekulant', country: 'SE', style: 'spekulant', color: '#d69e2e', risk: 0.9, ethics: -0.5, sectors: ['it', 'spel'], trait: 'Optioner, rykten och kortsiktiga lyft', quote: 'Jag köper på ryktet och säljer innan någon hunnit kolla.' },
  { id: 'person-fjallhojd', name: 'Industrigruppen Fjällhöjd', person: 'Gunnar Fjällhöjd', country: 'SE', style: 'industriell', color: '#805ad5', risk: 0.5, ethics: 0.2, sectors: ['verkstad', 'fordon', 'ravaror'], trait: 'Köper konkurrenter i sin bransch', quote: 'Två fabriker under samma tak är billigare än en konkurrent.' },
  { id: 'person-lindqvist', name: 'Saga Lindqvist', person: 'Saga Lindqvist', country: 'SE', style: 'tillväxt', color: '#dd6b20', risk: 0.8, ethics: 0.3, sectors: ['it', 'medtech', 'spel'], trait: 'Startups och nya noteringar', quote: 'Det som växer i dag är det som styr i morgon.' },
  { id: 'person-brekke', name: 'Olav Brekke', person: 'Olav Brekke', country: 'NO', style: 'industriell', color: '#2b6cb0', risk: 0.6, ethics: 0.1, sectors: ['olja', 'sjofart', 'livsmedel'], trait: 'Olja, rederier och fiske', quote: 'Havet ger till den som äger båtarna.' },
  { id: 'person-kjaer', name: 'Mette Kjær', person: 'Mette Kjær', country: 'DK', style: 'aktivist', color: '#c53030', risk: 0.6, ethics: 0.4, sectors: ['konsument', 'lakemedel', 'transport'], trait: 'Köper in sig och kräver ny styrelse', quote: 'En styrelse som inte lyssnar på ägarna får nya ägare att lyssna på.' },
  { id: 'person-virtanen', name: 'Aino Virtanen', person: 'Aino Virtanen', country: 'FI', style: 'pensionsförvaltare', color: '#319795', risk: 0.2, ethics: 0.7, sectors: ['skog', 'telekom', 'energi'], trait: 'Långsiktig, röstar mot dyra uppköp', quote: 'Våra sparare har trettio år kvar. Det har inte en budgivare.' },
  { id: 'person-thorsson', name: 'Einar Thorsson', person: 'Einar Thorsson', country: 'IS', style: 'bankir', color: '#4a5568', risk: 0.9, ethics: -0.6, sectors: ['bank', 'forsakring', 'fastighet'], trait: 'Banker och hög belåning', quote: 'Lånade pengar är också pengar.' },
  { id: 'person-stjernskold', name: 'Familjen Stjernsköld', person: 'Familjen Stjernsköld', country: 'SE', style: 'ägarsfär', color: '#975a16', risk: 0.2, ethics: 0.5, sectors: ['investmentbolag', 'verkstad', 'bank'], trait: 'A-aktier och investmentbolag i generationer', quote: 'Vi säljer inte. Vi ärver.' },
  { id: 'person-aberg', name: 'Kim Åberg', person: 'Kim Åberg', country: 'SE', style: 'algoritmhandlare', color: '#38b2ac', risk: 0.7, ethics: 0, sectors: ['it', 'telekom'], trait: 'Snabba affärer på kursrörelser', quote: 'Jag har ingen åsikt om bolagen. Bara om kurserna.' },
  { id: 'person-dahl', name: 'Ragnhild Dahl', person: 'Ragnhild Dahl', country: 'NO', style: 'blankare', color: '#2d3748', risk: 0.7, ethics: 0.2, sectors: ['fastighet', 'it', 'medtech'], trait: 'Blankar övervärderade bolag och publicerar granskningar', quote: 'Någon måste säga att kejsaren är naken. Jag tjänar pengar på det.' },
];

export const personaById = (id: string, pool: Persona[] = PERSONAS) => pool.find((p) => p.id === id);

/** Dra n olika personer ur poolen, deterministiskt från fröet. */
export function pickPersonas(seed: number, n: number, pool: Persona[] = PERSONAS): string[] {
  const rng = createRng((seed * 2654435761 + 97) >>> 0);
  const ids = pool.map((p) => p.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.slice(0, Math.min(n, ids.length));
}

/** Liten första bokstav, utom i förkortningar som A-aktier. */
export const lowerFirst = (s: string) => (/^[A-ZÅÄÖ]-/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
