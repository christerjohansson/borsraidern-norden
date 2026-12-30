import type { WorldView } from '../worker/protocol';
import { kr, meOf } from './format';

export const FULLVERSION_URL = 'https://github.com/christerjohansson/maktspelet/releases/latest';

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1).replace('.', ',')} %`;

/** Slutrutan när spelåret i webbversionen är slut. */
export function WebbSlut({ view, slutDag }: { view: WorldView; slutDag: number }) {
  if (view.day < slutDag) return null;
  const me = view.players.find((p) => p.id === meOf(view));
  const wealth = me?.netWorthSEK ?? 0;
  const start = view.config.startCapitalSEK;
  const mine = start > 0 ? wealth / start - 1 : 0;
  const index = view.indexLevel / 1000 - 1;
  return (
    <div class="dialog-backdrop">
      <div class="dialog webb-slut" role="dialog" aria-modal="true" aria-label="Ditt år på börsen är slut">
        <h2>Ditt år på börsen är slut</h2>
        <p>Efter ett år på Stockholmsbörsen är din förmögenhet {kr(wealth)}. Det är {pct(mine)} mot index {pct(index)}.</p>
        <p class="hint">Webbversionen varar ett år. I fullversionen spelar du vidare så länge du vill, på alla fem nordiska börser, och kan spara spelet.</p>
        <div class="actions">
          <a class="button primary" href={FULLVERSION_URL}>Ladda ner fullversionen</a>
          <button type="button" onClick={() => location.reload()}>Börja om</button>
          <a class="button" href="../">Till webbsidan</a>
        </div>
      </div>
    </div>
  );
}
