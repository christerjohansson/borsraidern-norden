/** Historisk kampanj: sju kapitel ur nordisk börshistoria, ett per kriskedja. */
import type { World } from './types';
import { startChain, type ChainDef } from './chains';
// Rådata direkt, så att kapitellistan finns även när modulerna laddas i en annan ordning.
import raw from '../data/chains.json';
const CHAINS = raw as ChainDef[];
import { netWorthSEK } from './world';
import { HUMAN_ID } from './humans';

export const CAMPAIGN_START_DAY = 20;
/** Kapitlet slutar så här många börsdagar efter krisens sista steg. */
export const CHAPTER_TAIL = 60;
export interface Chapter { id: string; title: string; era: string; lesson: string }
export interface CampaignResult { chapter: string; passed: boolean; me: number; index: number; banned: boolean }

export const CHAPTERS: Chapter[] = CHAINS.map((c) => ({ id: c.id, title: c.title, era: c.era, lesson: c.lesson }));
export const chapterEndDay = (id: string): number => {
  const def = CHAINS.find((c) => c.id === id);
  return CAMPAIGN_START_DAY + (def ? def.steps[def.steps.length - 1].offset : 0) + CHAPTER_TAIL;
};

/** Dag 20 startar kapitlets kris; när kapitlet är slut jämförs din avkastning med NORDENINDEX. */
export function stepCampaign(w: World): World {
  const ch = w.config.campaign?.chapter;
  if (!ch || w.campaignResult) return w;
  // Ett handelsförbud fäller kapitlet även om det hinner gå ut innan kapitlet är slut.
  const bannedNow = (w.players.find((p) => p.id === HUMAN_ID)?.tradingBanUntil ?? -1) >= 0;
  if (bannedNow && !w.campaignBanned) w = { ...w, campaignBanned: true };
  if (w.day === CAMPAIGN_START_DAY && !(w.chains ?? []).some((c) => c.id === ch)) return startChain(w, ch);
  if (w.day < chapterEndDay(ch)) return w;
  const st = (w.chains ?? []).find((c) => c.id === ch);
  const idxNow = w.indexHistory[w.indexHistory.length - 1] ?? 1;
  const me = st && st.worthStart > 0 ? netWorthSEK(w, HUMAN_ID) / st.worthStart - 1 : 0;
  const index = st && st.indexStart > 0 ? idxNow / st.indexStart - 1 : 0;
  const banned = !!w.campaignBanned;
  const passed = me > index && !banned;
  const title = CHAPTERS.find((c) => c.id === ch)?.title ?? ch;
  const pc = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1).replace('.', ',')} %`;
  return {
    ...w, campaignResult: { chapter: ch, passed, me, index, banned }, status: passed ? 'mål_uppnått' : 'förlorat',
    news: [...w.news, { day: w.day, title: passed ? `Kapitlet ${title} är klarat` : `Kapitlet ${title} är inte klarat`, body: `Du fick ${pc(me)} mot ${pc(index)} för NORDENINDEX.${banned ? ' Du fick handelsförbud under kapitlet.' : ''}`, tone: passed ? 'positiv' as const : 'negativ' as const }].slice(-500),
  };
}
