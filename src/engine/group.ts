import type { World } from './types';

/** Årlig avskrivning av FoU-kapital respektive varumärkeskapital. */
export const RD_DECAY = 0.15;
export const BRAND_DECAY = 0.5;

/** Slutlig ägare: följer kedjan "company:<id>" → bolagets kontrollägare tills en person/AI nås. */
export function ultimateOwner(w: World, owner: string, depth = 0): string {
  if (!owner.startsWith('company:') || depth > 10) return owner;
  const c = w.companies.find((x) => x.id === owner.slice(8));
  if (!c || !c.controllerId) return owner;
  return ultimateOwner(w, c.controllerId, depth + 1);
}

/** Bolag-id → slutlig kontrollägare, för alla bolag som har en kontrollägare. */
export function controllersOf(w: World): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of w.companies) if (c.controllerId) out[c.id] = ultimateOwner(w, c.controllerId);
  return out;
}
