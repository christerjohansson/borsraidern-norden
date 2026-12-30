import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { share } from './format';
import { Explain } from './Explain';

/** Kommande årsstämmor: kandidera som ordförande och rösta om aktivisters förslag. */
export function Stamma({ view, onAction }: { view: WorldView; onAction: (a: Action) => void }) {
  return (
    <section class="stammor">
      <h3><Explain term="arsstamma">Årsstämmor</Explain></h3>
      {view.agms.length === 0 ? (
        <p class="empty">Inga stämmor de närmaste 30 börsdagarna i bolag där du har minst 1 % av rösterna. Stämmorna hålls på våren, före utdelningen.</p>
      ) : (
        <ul class="agm-list">
          {view.agms.map((g) => (
            <li class="agm">
              <h4>{g.name}</h4>
              <p class="hint">
                {g.daysLeft === 0 ? 'Stämman hålls i dag' : `Stämman hålls om ${g.daysLeft} ${g.daysLeft === 1 ? 'börsdag' : 'börsdagar'} (dag ${g.day})`}. Du har {share(g.myVotes)} av rösterna.
                {g.chair ? ` Ordförande: ${g.chair}.` : ''}
              </p>
              <div class="actions wrap">
                {g.nominated
                  ? <button type="button" onClick={() => onAction({ type: 'agmNominate', companyId: g.companyId, on: false })}>Dra tillbaka din kandidatur</button>
                  : <button type="button" class="primary" disabled={!g.canNominate} onClick={() => onAction({ type: 'agmNominate', companyId: g.companyId, on: true })}>Kandidera som <Explain term="styrelseordforande">ordförande</Explain></button>}
                {!g.canNominate && <span class="hint">Du behöver minst 20 % av rösterna för att kandidera.</span>}
              </div>
              {g.motion && (
                <div class="notice">
                  <p>{g.motion.by} föreslår en extra utdelning på {g.motion.perShare.toFixed(2).replace('.', ',')} {g.motion.currency} per aktie.
                    {g.motion.myVote === undefined ? ' Du har inte röstat.' : g.motion.myVote ? ' Du röstar ja.' : ' Du röstar nej.'}</p>
                  <div class="actions">
                    <button type="button" aria-pressed={g.motion.myVote === true} onClick={() => onAction({ type: 'agmVote', companyId: g.companyId, motion: 'extraUtdelning', yes: true })}>Rösta ja</button>
                    <button type="button" aria-pressed={g.motion.myVote === false} onClick={() => onAction({ type: 'agmVote', companyId: g.companyId, motion: 'extraUtdelning', yes: false })}>Rösta nej</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
