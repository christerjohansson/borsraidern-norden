import type { WorldView } from '../worker/protocol';
import { meOf } from './format';

/** Människorna i ett spelrum (tom lista i enspelarläget). */
export const roomPlayersOf = (view: WorldView) =>
  view.config.room || view.players.filter((p) => p.isHuman).length > 1 ? view.players.filter((p) => p.isHuman) : [];

/** Spelarlistan i ett spelrum, med vem som är ansluten. Används i båda temana. */
export function RoomRoster({ view, class: cls = 'mx-roster' }: { view: WorldView; class?: string }) {
  const players = roomPlayersOf(view);
  if (!players.length) return null;
  const me = meOf(view);
  return (
    <ul class={cls} aria-label={view.hotseat ? 'Spelare vid datorn' : 'Spelare i rummet'}>
      {players.map((p) => (
        <li data-online={p.online === undefined ? undefined : String(p.online)}>
          <span class="swatch" style={{ background: p.color }} aria-hidden="true" />
          <span class="mx-roster-name">{p.name}{p.id === me ? ' (du)' : ''}</span>
          {p.online !== undefined && <em class={p.online ? 'mx-online' : 'mx-offline'}>{p.online ? 'ansluten' : 'frånkopplad'}</em>}
        </li>
      ))}
    </ul>
  );
}
