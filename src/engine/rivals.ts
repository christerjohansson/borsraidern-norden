/** Motspelarnas minne och reaktioner: agg, etiska avhopp och rykten. */
import type { NewsItem, Offer, PlayerInfo, World } from './types';
import { applyAction } from './world';
import { logRivalAction } from './press';
import { ultimateOwner } from './group';
import { createRng } from './rng';
import { personaById } from '../data/personas';

export const MAX_GRUDGE = 3;
export const ETHICAL_MIN = 0.5;
export const UNETHICAL_MAX = -0.3;
export const BAD_KARMA = -20;
const RUMOUR_DROP = 0.03;
const RUMOUR_HEAT = 10;

const pushNews = (w: World, item: Omit<NewsItem, 'day'>): World => ({ ...w, news: [...w.news, { day: w.day, ...item }].slice(-500) });
const personName = (p: PlayerInfo) => (p.ai?.personaId ? personaById(p.ai.personaId)?.person : undefined) ?? p.name;
const humanControlled = (w: World, human: string) => w.companies.filter((c) => c.status === 'listed' && c.controllerId && ultimateOwner(w, c.controllerId) === human);

/** När en människa tar kontrollen över ett bolag blir motspelare som hade en post eller ett eget bud arga. */
export function recordGrudges(before: World, after: World, o: Pick<Offer, 'companyId' | 'bidder'>): World {
  const human = ultimateOwner(after, o.bidder);
  if (!after.players.find((p) => p.id === human)?.isHuman) return after;
  const cAfter = after.companies.find((c) => c.id === o.companyId);
  const cBefore = before.companies.find((c) => c.id === o.companyId);
  if (!cAfter || !cAfter.controllerId || ultimateOwner(after, cAfter.controllerId) !== human) return after;
  if (cBefore?.controllerId && ultimateOwner(before, cBefore.controllerId) === human) return after;
  let w = after;
  for (const p of after.players.filter((x) => x.ai)) {
    const hadStake = before.accounts.some((a) => a.ownerId === p.id && a.positions.some((q) => q.companyId === o.companyId && q.qty > 0));
    const hadBid = before.offers.some((x) => x.companyId === o.companyId && x.bidder === p.id && x.status === 'öppen');
    if (!hadStake && !hadBid) continue;
    const g = Math.min(MAX_GRUDGE, (p.ai!.grudge?.[human] ?? 0) + 1);
    w = { ...w, players: w.players.map((x) => (x.id === p.id ? { ...x, ai: { ...x.ai!, grudge: { ...(x.ai!.grudge ?? {}), [human]: g } } } : x)) };
    w = pushNews(w, { title: `${personName(p)} glömmer inte ${cAfter.name}`, body: `${personName(p)} förlorade striden om ${cAfter.name} och lovar att slå tillbaka nästa gång.`, companyId: cAfter.id, tone: 'neutral', person: p.id });
  }
  return w;
}

/** Kvartalsvis: etiska motspelare säljer hälften av posten i bolag som styrs av en människa med dåligt rykte. */
export function ethicalExits(w0: World): World {
  if (w0.day % 63 !== 0) return w0;
  let w = w0;
  for (const h of w0.players.filter((p) => p.isHuman && ((p.karma ?? 0) <= BAD_KARMA || (p.heatStage ?? 0) >= 1))) {
    for (const p of w0.players.filter((x) => x.ai && (x.ai.ethics ?? 0) >= ETHICAL_MIN)) {
      for (const c of humanControlled(w, h.id)) {
        const acc = w.accounts.find((a) => a.id === p.ai!.accountId);
        const held = acc?.positions.filter((q) => q.companyId === c.id && q.qty > 0) ?? [];
        if (!acc || !held.length) continue;
        let sold = false;
        for (const q of held) {
          const act = { type: 'order' as const, accountId: acc.id, companyId: c.id, cls: q.cls, qty: -Math.max(1, Math.floor(q.qty / 2)) };
          const r = applyAction(w, act);
          if (r.error) continue;
          const left = r.world.accounts.find((a) => a.id === acc.id)?.positions.find((x) => x.companyId === c.id && x.cls === q.cls)?.qty ?? 0;
          if (left < q.qty) { sold = true; w = logRivalAction(r.world, p.id, act, w); } else w = r.world;
        }
        if (!sold) continue;
        w = pushNews(w, { title: `${personName(p)} säljer i ${c.name}`, body: `${personName(p)} vill inte äga bolag som styrs av ${h.name} och säljer hälften av sina aktier.`, companyId: c.id, tone: 'negativ', person: p.id });
      }
    }
  }
  return w;
}

/** Kvartalsvis (dag 30 i kvartalet): oetiska motspelare sprider ibland rykten mot ett bolag som en människa styr. */
export function aiRumours(w0: World): World {
  if (w0.day % 63 !== 30) return w0;
  let w = w0;
  const targets = w0.players.filter((p) => p.isHuman).flatMap((h) => humanControlled(w0, h.id));
  if (!targets.length) return w0;
  for (const p of w0.players.filter((x) => x.ai && (x.ai.ethics ?? 0) <= UNETHICAL_MAX)) {
    const rng = createRng((w0.config.seed * 2654435761 + w0.day * 92821 + p.id.charCodeAt(p.id.length - 1) * 6007 + 13) >>> 0);
    if (rng.next() > 0.5) continue;
    const c = targets[Math.floor(rng.next() * targets.length)];
    w = {
      ...w,
      companies: w.companies.map((x) => (x.id === c.id ? { ...x, price: x.price * (1 - RUMOUR_DROP) } : x)),
      players: w.players.map((x) => (x.id === p.id ? { ...x, heat: Math.min(100, (x.heat ?? 0) + RUMOUR_HEAT) } : x)),
    };
    w = pushNews(w, { title: `Rykten om problem i ${c.name}`, body: `Uppgifter om problem i ${c.name} sprids på marknaden. Spåren leder till ${personName(p)}, som inte vill kommentera.`, companyId: c.id, tone: 'negativ', person: p.id });
  }
  return w;
}

/** Alla motspelarreaktioner för dagen. */
export const stepRivals = (w: World): World => aiRumours(ethicalExits(w));
