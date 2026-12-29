/** Tillsyn: Finansinspektionens intresse för spelaren (0–100) med brev, utredning, sanktionsavgift och handelsförbud. */
import type { CompanyState, World } from './types';
import { DAYS_PER_QUARTER } from './types';
import { ultimateOwner } from './group';
import { portfolioValueSEK } from './accounts';

export const HEAT_LETTER = 30;
export const HEAT_INVESTIGATION = 55;
export const HEAT_BAN = 80;
export const DECAY_PER_DAY = 0.2;
export const INVESTIGATION_DAYS = 42;
export const BAN_DAYS = 63;
/** Stängd period före kvartalsrapporten (börsdagar). */
export const CLOSED_PERIOD = 21;

const FACTOR = { lätt: 0.6, normal: 1, svår: 1.4 } as const;
const factor = (w: World) => FACTOR[w.config.playerDifficulty ?? 'normal'];
const clamp = (v: number) => Math.max(0, Math.min(100, v));
/** Tillsynens nyheter är personliga: bara spelaren det gäller ser dem. */
const news = (w: World, to: string, title: string, body: string): World => ({ ...w, news: [...w.news, { day: w.day, title, body, tone: 'regel' as const, image: 'tillsyn', to }].slice(-500) });

function escalate(w0: World, owner: string, reason: string): World {
  let w = w0;
  const p = w.players.find((x) => x.id === owner)!;
  const heat = p.heat ?? 0;
  const stage = p.heatStage ?? 0;
  const set = (patch: Partial<typeof p>) => { w = { ...w, players: w.players.map((x) => (x.id === owner ? { ...x, ...patch } : x)) }; };
  if (heat >= HEAT_BAN && stage < 3) {
    set({ heatStage: 3, tradingBanUntil: w.day + BAN_DAYS, investigationUntil: p.investigationUntil ?? w.day + INVESTIGATION_DAYS });
    w = news(w, owner, 'Finansinspektionen förbjuder dig att handla', `Du får inte lägga nya order på ${BAN_DAYS} börsdagar. Pågående bud och budplikter fullföljs. Anledning: ${reason}.`);
  } else if (heat >= HEAT_INVESTIGATION && stage < 2) {
    set({ heatStage: 2, investigationUntil: w.day + INVESTIGATION_DAYS });
    w = news(w, owner, 'Finansinspektionen inleder en utredning om dig', `Utredningen pågår i ${INVESTIGATION_DAYS} börsdagar och kan sluta med sanktionsavgift. Anledning: ${reason}.`);
  } else if (heat >= HEAT_LETTER && stage < 1) {
    set({ heatStage: 1 });
    w = news(w, owner, 'Brev från Finansinspektionen', `Myndigheten ber dig förklara dina affärer. Anledning: ${reason}.`);
  }
  return w;
}

/** Höjer mätaren för en mänsklig spelare (skalas med svårighetsgraden) och utlöser eventuellt nästa steg. */
export function addHeat(w: World, owner: string, amount: number, reason: string): World {
  const p = w.players.find((x) => x.id === owner);
  if (!p || !p.isHuman || amount <= 0) return w;
  const ww = { ...w, players: w.players.map((x) => (x.id === owner ? { ...x, heat: clamp((x.heat ?? 0) + amount * factor(w)), lastHeatDay: w.day } : x)) };
  return escalate(ww, owner, reason);
}

export const tradingBanned = (w: World, owner: string) => (w.players.find((p) => p.id === owner)?.tradingBanUntil ?? -1) >= w.day;

/** Dagar kvar till kvartalsskiftet ligger inom den stängda perioden. */
export const inClosedPeriod = (day: number) => { const left = DAYS_PER_QUARTER - (day % DAYS_PER_QUARTER); return left > 0 && left <= CLOSED_PERIOD; };
/** Spelaren räknas som insider i bolag den kontrollerar eller är VD i. */
export const isInsiderOf = (w: World, owner: string, c: CompanyState) => c.ceoIsPlayer === owner || (!!c.controllerId && ultimateOwner(w, c.controllerId) === owner);

/** Dagligt steg: mätaren sjunker, utredningar avslutas och förbud löper ut. */
export function stepSupervision(w0: World): World {
  let w = w0;
  for (const p0 of w0.players) {
    if (!p0.isHuman) continue;
    const heat = clamp((p0.heat ?? 0) - DECAY_PER_DAY / factor(w));
    let p = { ...p0, heat };
    if (p.investigationUntil !== undefined && w.day >= p.investigationUntil) {
      const worth = w.accounts.filter((a) => a.ownerId === p.id).reduce((s, a) => s + portfolioValueSEK(a, w.companies, w.macro), 0);
      if (heat >= 40) {
        const share = Math.min(0.1, Math.max(0.02, 0.02 + ((heat - 40) / 60) * 0.08));
        const fine = Math.max(0, worth) * share;
        w = { ...w, accounts: w.accounts.map((a) => (a.id === `${p.id}-af` ? { ...a, cashSEK: a.cashSEK - fine } : a)) };
        w = news(w, p.id, `Finansinspektionen: sanktionsavgift på ${Math.round(fine / 1e6).toLocaleString('sv-SE')} miljoner kronor`, 'Utredningen visar att du har brutit mot reglerna om marknadsmissbruk.');
      } else w = news(w, p.id, 'Finansinspektionen lägger ned utredningen', 'Myndigheten går inte vidare med ärendet.');
      p = { ...p, investigationUntil: undefined };
    }
    if (p.tradingBanUntil !== undefined && w.day > p.tradingBanUntil) p = { ...p, tradingBanUntil: undefined };
    const active = p.investigationUntil !== undefined || p.tradingBanUntil !== undefined;
    if (!active) p = { ...p, heatStage: heat >= HEAT_LETTER ? 1 : 0 };
    w = { ...w, players: w.players.map((x) => (x.id === p.id ? p : x)) };
  }
  return w;
}
