import { processGrade, type ProcessGrade } from '../engine/grade';
/** Vyer för tillsyn, kontakter, lärande och bevakning. */
import type { PriceAlert, Reflection, World } from '../engine/types';
import { behaviour, returnsVsIndex, ACHIEVEMENTS, CHALLENGES, type Behaviour } from '../engine/learning';
import { CONCEPT_BY_ID } from '../data/concepts';
import { CONTACTS, CONTACT_BY_ID } from '../data/contacts';
import { tipText } from '../engine/contacts';
import { CHAIN_BY_ID } from '../engine/chains';
import { HUMAN_ID, learningOf } from '../engine/humans';

const downsample = (xs: number[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor((i * (xs.length - 1)) / (n - 1))]));

export interface SupervisionView { heat: number; stage: 0 | 1 | 2 | 3; investigationUntil?: number; tradingBanUntil?: number; difficulty: 'lätt' | 'normal' | 'svår' }
export interface ContactsView {
  contacts: { id: string; name: string; role: string; reliability: string }[];
  tips: { id: string; contactName: string; companyId: string; companyName: string; text: string; daysLeft: number; insider: boolean | null; resolved: boolean; outcome?: 'stämde' | 'stämde inte'; acted: boolean }[];
}
export interface LearningView {
  pendingReflection?: Reflection;
  reflections: Reflection[];
  concept?: { id: string; title: string; text: string };
  behaviour: Behaviour;
  grade: ProcessGrade;
  sinceStart: { me: number; index: number };
  lastYear: { me: number; index: number };
  history: { me: number[]; index: number[] };
  /** Antal dagar som historiken täcker. */
  historyDays: number;
  achievements: { id: string; title: string; text: string; unlocked: boolean }[];
  challenges: { id: string; title: string; text: string; status?: 'pågår' | 'klar' | 'misslyckad'; daysLeft?: number }[];
  activeChain?: { id: string; title: string; era: string };
  recentTrades: { day: number; companyId: string; companyName: string; qty: number; price: number; currency: string }[];
}
export interface WatchView { watchlist: string[]; alerts: (PriceAlert & { companyName: string })[] }

export function supervisionView(w: World, viewer = HUMAN_ID): SupervisionView {
  const p = w.players.find((x) => x.id === viewer);
  return {
    heat: Math.round((p?.heat ?? 0) * 10) / 10, stage: p?.heatStage ?? 0,
    ...(p?.investigationUntil !== undefined ? { investigationUntil: p.investigationUntil } : {}),
    ...(p?.tradingBanUntil !== undefined && p.tradingBanUntil >= w.day ? { tradingBanUntil: p.tradingBanUntil } : {}),
    difficulty: w.config.playerDifficulty ?? 'normal',
  };
}

const relWord = (r: number) => (r >= 0.65 ? 'Pålitlig' : r >= 0.5 ? 'Ibland rätt' : 'Opålitlig');

export function contactsView(w: World, viewer = HUMAN_ID): ContactsView {
  const diff = w.config.playerDifficulty ?? 'normal';
  const name = (id: string) => w.companies.find((c) => c.id === id)?.name ?? id;
  return {
    contacts: CONTACTS.map((c) => ({ id: c.id, name: c.name, role: c.role, reliability: diff === 'svår' ? 'Okänd' : diff === 'lätt' ? `${Math.round(c.reliability * 100)} %` : relWord(c.reliability) })),
    tips: [...learningOf(w, viewer).tips].reverse().slice(0, 12).map((t) => ({
      id: t.id, contactName: CONTACT_BY_ID.get(t.contactId)?.name ?? 'Okänd', companyId: t.companyId, companyName: name(t.companyId), text: tipText(t, name(t.companyId)),
      daysLeft: Math.max(0, t.createdDay + t.horizon - w.day), insider: diff === 'lätt' ? t.insider : null, resolved: t.resolved, acted: !!t.acted,
      ...(t.resolved ? { outcome: t.truth ? 'stämde' as const : 'stämde inte' as const } : {}),
    })),
  };
}

export function learningView(w: World, viewer = HUMAN_ID): LearningView {
  const L = learningOf(w, viewer);
  const refl = L.reflections;
  const conceptId = L.concepts.pending[0];
  const c = conceptId ? CONCEPT_BY_ID.get(conceptId) : undefined;
  const have = new Set(L.achievements);
  const active = (w.chains ?? []).find((x) => !x.done);
  const def = active ? CHAIN_BY_ID.get(active.id) : undefined;
  // Under börsdagen finns dagens stängning redan i historiken; den visas först när dagen är slut.
  const hh = w.intraday ? L.history.slice(0, -1) : L.history;
  const ih = (w.intraday ? w.indexHistory.slice(0, -1) : w.indexHistory).slice(-hh.length);
  const byId = new Map(w.companies.map((x) => [x.id, x]));
  return {
    ...(refl.find((r) => r.answers === undefined) ? { pendingReflection: refl.find((r) => r.answers === undefined) } : {}),
    reflections: [...refl].reverse(),
    ...(c ? { concept: { id: c.id, title: c.title, text: c.text } } : {}),
    behaviour: behaviour(w, viewer),
    grade: processGrade(w, viewer),
    sinceStart: returnsVsIndex(w, undefined, viewer), lastYear: returnsVsIndex(w, 252, viewer),
    history: { me: downsample(hh, 200), index: downsample(ih, 200) }, historyDays: hh.length,
    achievements: ACHIEVEMENTS.map((a) => ({ ...a, unlocked: have.has(a.id) })),
    challenges: CHALLENGES.map((d) => {
      const st = L.challenges.find((x) => x.id === d.id);
      return { id: d.id, title: d.title, text: d.text, ...(st ? { status: st.status, daysLeft: Math.max(0, st.deadline - w.day) } : {}) };
    }),
    ...(def ? { activeChain: { id: def.id, title: def.title, era: def.era } } : {}),
    recentTrades: L.trades.slice(-10).reverse().map((t) => ({ day: t.day, companyId: t.companyId, companyName: byId.get(t.companyId)?.name ?? t.companyId, qty: t.qty, price: t.price, currency: byId.get(t.companyId)?.currency ?? 'SEK' })),
  };
}

export function watchView(w: World, viewer = HUMAN_ID): WatchView {
  const L = learningOf(w, viewer);
  return { watchlist: L.watchlist, alerts: L.alerts.map((a) => ({ ...a, companyName: w.companies.find((c) => c.id === a.companyId)?.name ?? a.companyId })) };
}
