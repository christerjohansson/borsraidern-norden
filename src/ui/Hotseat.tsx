import { useEffect, useRef } from 'preact/hooks';
import { joinNames } from '../engine/hotseat';
import type { WorldView } from '../worker/protocol';
import { APP_NAME } from './brand';
import { kr, pct } from './format';

const nameOf = (v: WorldView, id: string) => v.players.find((p) => p.id === id)?.name ?? id;
const PERIOD: Record<number, string> = { 5: 'en vecka', 21: 'en månad', 63: 'ett kvartal' };

/** Nyckel för vem som ska sitta vid skärmen. Tom när bara en person spelar. */
export const seatKey = (v: WorldView): string => (v.hotseat ? v.hotseat.active : '');

/** Texten på knappen som avslutar turen. */
export function endTurnLabel(v: WorldView): string {
  const h = v.hotseat!;
  return h.last ? `Klar – tiden går ${PERIOD[h.turnDays] ?? `${h.turnDays} dagar`}` : `Klar – nästa är ${nameOf(v, h.next)}`;
}

/** Genitiv: Björns, Lars och Alex utan extra s, och Spelare 3:s. */
export const genitive = (name: string) => (/[sxz]$/i.test(name) ? name : /\d$/.test(name) ? `${name}:s` : `${name}s`);
/** Flyttar fokus till knappen när skärmen visas, så att tangentbord och skärmläsare följer med. */
export function useFocus<T extends HTMLElement>(show: boolean) { const r = useRef<T>(null); useEffect(() => { if (show) r.current?.focus(); }, [show]); return r; }

/** Skärmen mellan två spelare. Den visar inget om någons affärer. */
export function Handover({ view, onReady, first }: { view: WorldView; onReady: () => void; first?: boolean }) {
  const btn = useFocus<HTMLButtonElement>(true);
  const name = nameOf(view, view.hotseat!.active);
  return (
    <div class="newgame join-wait handover">
      <p class="kicker">{APP_NAME} · runda {view.hotseat!.round + 1}</p>
      <h1>{genitive(name)} tur</h1>
      <p class="lede">{first ? `${name} börjar. De andra tittar bort.` : `Lämna över till ${name}. Dina affärer syns inte för nästa spelare.`}</p>
      <div class="actions"><button type="button" class="primary" ref={btn} onClick={onReady}>Jag är {name}, börja</button></div>
    </div>
  );
}

/** Slutet: vinnare i fyra kategorier och allas förmögenhet. */
export function HotseatEnd({ view, onContinue, onNew }: { view: WorldView; onContinue: () => void; onNew: () => void }) {
  const awards = view.hotseat?.awards;
  const btn = useFocus<HTMLButtonElement>(!!awards && view.status !== 'pågår');
  if (!awards || view.status === 'pågår') return null;
  const value = (id: string, v: number | null) => (v === null ? '' : id === 'makt' ? `${pct(v).replace('+', '')} av börsvärdet` : id === 'process' ? `${v} av 100` : kr(v));
  const people = view.players.filter((p) => p.isHuman).sort((a, b) => b.netWorthSEK - a.netWorthSEK);
  return (
    <div class="dialog-backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Spelet är slut">
        <h2>{joinNames(awards[0].winners.map((id) => nameOf(view, id)))} vann</h2>
        <dl class="hs-awards">
          {awards.map((a) => <div><dt>{a.title}</dt><dd><strong>{a.winners.length ? joinNames(a.winners.map((id) => nameOf(view, id))) : 'Ingen vinnare'}</strong> {value(a.id, a.value)}</dd></div>)}
        </dl>
        <ol class="hs-rank" aria-label="Förmögenhet">{people.map((p) => <li>{p.name}: {kr(p.netWorthSEK)}</li>)}</ol>
        <div class="actions">
          <button type="button" class="primary" ref={btn} onClick={onNew}>Nytt spel</button>
          <button type="button" onClick={onContinue}>Fortsätt spela</button>
        </div>
      </div>
    </div>
  );
}
