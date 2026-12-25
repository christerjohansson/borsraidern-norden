import type { SectorId } from '../engine/types';

/** En kontakt som ibland ringer med tips. Tillförlitlighet = sannolikheten att tipset stämmer. */
export interface Contact { id: string; name: string; role: string; reliability: number; insiderShare: number; sectors?: SectorId[] }

export const CONTACTS: Contact[] = [
  { id: 'portier', name: 'Portiern Gösta', role: 'Portier på ett hotell vid Strandvägen', reliability: 0.55, insiderShare: 0.3 },
  { id: 'sekreterare', name: 'Sekreteraren Birgitta', role: 'Direktionssekreterare på en storbank', reliability: 0.7, insiderShare: 0.8, sectors: ['bank', 'forsakring', 'investmentbolag', 'fastighet'] },
  { id: 'geolog', name: 'Geologen Arvid', role: 'Prospekterar efter malm i fjällen', reliability: 0.6, insiderShare: 0.5, sectors: ['ravaror', 'energi', 'olja'] },
  { id: 'skribent', name: 'Skvallerskribenten Ulla', role: 'Skriver i kvällspressens nöjesbilaga', reliability: 0.35, insiderShare: 0.1 },
  { id: 'analytiker', name: 'Analytikern Johan', role: 'Aktieanalytiker på en fondkommission', reliability: 0.65, insiderShare: 0 },
  { id: 'ingenjor', name: 'Ingenjören Mirja', role: 'Utvecklingschef i verkstadsindustrin', reliability: 0.6, insiderShare: 0.6, sectors: ['verkstad', 'fordon', 'forsvar', 'it', 'telekom'] },
  { id: 'herr-x', name: 'Herr X', role: 'Okänd uppringare från en telefonkiosk', reliability: 0.5, insiderShare: 0.5 },
];
export const CONTACT_BY_ID = new Map(CONTACTS.map((c) => [c.id, c]));
