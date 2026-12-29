/** Kontakter och tips. Insidertips som spelaren handlar på syns för tillsynen. */
import type { Tip, World } from './types';
import { CONTACTS, CONTACT_BY_ID } from '../data/contacts';
import { createRng } from './rng';
import { shiftPrice } from './priceShock';
import { ultimateOwner } from './group';
import { addHeat } from './supervision';
import { HUMAN_ID, humans, learningOf, withLearning } from './humans';
/** Sannolikhet per börsdag för ett nytt tips (≈ 12 per år). */
export const TIP_P = 1 / 21;
const MAX_OPEN = 3;

/** Text för ett tips, som spelaren ser det. */
export function tipText(t: Tip, companyName: string): string {
  if (t.insider) return t.dir > 0 ? `Jag har hört att någon förbereder ett bud på ${companyName}. Det är inte offentligt än.` : `Säg inget till någon, men ${companyName} kommer att vinstvarna.`;
  return t.dir > 0 ? `Jag tror att ${companyName} kommer att stiga de närmaste veckorna.` : `Jag skulle inte äga ${companyName} just nu – det ser svagt ut.`;
}

function resolve(w0: World, who: string, t: Tip): World {
  let w = w0;
  const c = w.companies.find((x) => x.id === t.companyId);
  if (t.truth && c && c.status === 'listed') {
    const k = 1 + t.dir * (t.insider ? 0.12 : 0.07);
    w = shiftPrice(w, c.id, c.price * k);
    const title = t.insider ? (t.dir > 0 ? `Uppköpsintresse för ${c.name}` : `Vinstvarning från ${c.name}`) : (t.dir > 0 ? `Köptryck i ${c.name}` : `Säljtryck i ${c.name}`);
    const body = t.insider ? (t.dir > 0 ? 'Uppgifter om ett kommande bud får aktien att stiga kraftigt.' : 'Bolaget sänker sina utsikter och aktien faller.') : 'Allt fler investerare delar samma syn på bolaget.';
    w = { ...w, news: [...w.news, { day: w.day, title, body, tone: t.dir > 0 ? 'positiv' as const : 'negativ' as const, companyId: c.id, image: t.insider ? (t.dir > 0 ? 'bud' : 'rapport-minus') : 'borsgolv' }].slice(-500) };
  }
  return withLearning(w, who, (l) => ({ tips: l.tips.map((x) => (x.id === t.id ? { ...x, resolved: true } : x)) }));
}

/** Dagligt steg för varje människa: förfallna tips slår igenom (om de var sanna) och nya tips kan komma. Egen slumpström. */
export function stepTips(w0: World): World {
  let w = w0;
  humans(w0).forEach((h, i) => { w = stepTipsFor(w, h.id, i); });
  return w;
}

function stepTipsFor(w0: World, who: string, idx: number): World {
  let w = w0;
  for (const t of learningOf(w0, who).tips) if (!t.resolved && w.day >= t.createdDay + t.horizon) w = resolve(w, who, t);
  w = withLearning(w, who, (l) => ({ tips: l.tips.filter((t) => !t.resolved || w.day - t.createdDay < 252) }));
  if (learningOf(w, who).tips.filter((t) => !t.resolved).length >= MAX_OPEN) return w;
  // Den första människan behåller enspelarlägets slumpström; övriga får varsin egen.
  const rng = createRng((w.day * 69069 + w.config.seed * 31 + 5 + idx * 7919) >>> 0);
  if (rng.next() >= TIP_P) return w;
  const contact = CONTACTS[Math.floor(rng.next() * CONTACTS.length)];
  const pool = w.companies.filter((c) => c.status === 'listed' && (!contact.sectors || contact.sectors.includes(c.sector)) && !(c.controllerId && ultimateOwner(w, c.controllerId) === who));
  if (!pool.length) return w;
  const c = pool[Math.floor(rng.next() * pool.length)];
  const tip: Tip = {
    id: `tip-${w.nextId}`, contactId: contact.id, companyId: c.id, dir: rng.next() < 0.5 ? 1 : -1, createdDay: w.day,
    horizon: 10 + Math.floor(rng.next() * 21), insider: rng.next() < contact.insiderShare, truth: rng.next() < contact.reliability, resolved: false,
  };
  return withLearning({ ...w, nextId: w.nextId + 1 }, who, (l) => ({ tips: [...l.tips, tip] }));
}

/** Spelaren handlar: köp eller sälj i insidertipsets riktning medan tipset gäller räknas som insiderhandel. */
export function onHumanTrade(w0: World, companyId: string, qty: number, who = HUMAN_ID): World {
  let w = w0;
  for (const t of learningOf(w0, who).tips) {
    if (t.resolved || t.acted || !t.insider || t.companyId !== companyId || Math.sign(qty) !== t.dir) continue;
    const name = CONTACT_BY_ID.get(t.contactId)?.name ?? 'en kontakt';
    w = withLearning(w, who, (l) => ({ tips: l.tips.map((x) => (x.id === t.id ? { ...x, acted: true } : x)) }));
    w = { ...w, players: w.players.map((p) => (p.id === who ? { ...p, karma: Math.max(-100, (p.karma ?? 0) - 10) } : p)) };
    w = addHeat(w, who, 30, `handel på insiderinformation från ${name}`);
  }
  return w;
}
