/** Sparläge för nybörjare: månadssparande i fonder på ISK, utan uppköp och belåning. */
import type { Action, World } from './types';
import { tradeDeriv } from './instruments/trading';
import { navPerUnitSEK } from './instruments/funds';

/** Insättning var 21:a börsdag, ungefär en gång i månaden. */
export const SAVER_MONTH = 21;
export const SAVER_MAX_MONTHLY = 50_000;
export type SaverSettings = { type: 'saverSettings'; monthlySEK: number; fund?: string | null };

const ALLOWED = new Set<Action['type']>(['order', 'deriv', 'transfer', 'repayLoan', 'dilemma', 'reflect', 'ackConcept', 'watch', 'alert', 'removeAlert', 'startChallenge', 'saverSettings']);

/** Felmeddelande om åtgärden inte finns i sparläget. */
export function saverBlock(w: World, a: Action): string | undefined {
  if (!w.config.saver) return a.type === 'saverSettings' ? 'Månadssparandet finns bara i sparläget.' : undefined;
  if (!ALLOWED.has(a.type)) return 'Sparläget har inte den funktionen. Starta ett vanligt spel för uppköp, bolag och belåning.';
  if (a.type === 'deriv' && !a.key.startsWith('FND:')) return 'I sparläget kan du bara handla aktier och fonder.';
  if (a.type === 'order' && a.qty < 0) {
    const held = w.accounts.find((x) => x.id === a.accountId)?.positions.filter((p) => p.companyId === a.companyId && p.cls === a.cls).reduce((s, p) => s + p.qty, 0) ?? 0;
    if (held + a.qty < 0) return 'I sparläget kan du bara sälja aktier du äger. Blankning är inte tillåten.';
  }
  return undefined;
}

export function saverSettings(w: World, a: SaverSettings): { world: World; error?: string } {
  if (!w.config.saver) return { world: w, error: 'Månadssparandet finns bara i sparläget.' };
  if (!(a.monthlySEK >= 0 && a.monthlySEK <= SAVER_MAX_MONTHLY)) return { world: w, error: 'Månadssparandet ska vara mellan 0 och 50 000 kr.' };
  if (a.fund && !w.funds.some((f) => `FND:${f.id}` === a.fund && !f.managerId)) return { world: w, error: 'Välj en av fonderna i listan.' };
  return { world: { ...w, config: { ...w.config, saver: { monthlySEK: Math.round(a.monthlySEK), ...(a.fund ? { fund: a.fund } : {}) } } } };
}

/** Var 21:a börsdag: insättning på ISK och köp av den valda fonden. */
export function stepSaver(w0: World): World {
  const s = w0.config.saver;
  if (!s || w0.day === 0 || w0.day % SAVER_MONTH !== 0) return w0;
  const isk = w0.accounts.find((a) => a.ownerId === 'p' && a.type === 'ISK');
  if (!isk) return w0;
  let w: World = { ...w0, accounts: w0.accounts.map((a) => (a.id === isk.id ? { ...a, cashSEK: a.cashSEK + s.monthlySEK } : a)), saverState: { ...w0.saverState, depositedSEK: (w0.saverState?.depositedSEK ?? 0) + s.monthlySEK } };
  const f = s.fund ? w.funds.find((x) => `FND:${x.id}` === s.fund) : undefined;
  if (f) {
    // Första månaden investeras startkapitalet; sedan köps bara för månadsbeloppet så att annan kassa får vara.
    const cash = w.accounts.find((a) => a.id === isk.id)!.cashSEK;
    const budget = w0.saverState?.invested ? Math.min(cash, s.monthlySEK) : cash;
    const units = Math.floor(budget / (navPerUnitSEK(w, f) * 1.002));
    if (units > 0) { const r = tradeDeriv(w, isk.id, s.fund!, units); if (!r.error) w = { ...r.world, saverState: { ...r.world.saverState!, invested: true } }; }
  }
  return w;
}
