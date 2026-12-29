import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { price, meOf } from './format';
import { Explain } from './Explain';

const STATUS: Record<string, string> = { öppen: 'Öppet', fullföljd: 'Fullföljt', återkallad: 'Återkallat', överbjuden: 'Överbjudet', misslyckad: 'Misslyckat' };
export function Takeover({ view, onAction, onSelect }: { view: WorldView; onAction: (a: Action) => void; onSelect: (id: string) => void }) {
  return (
    <section class="takeovers">
      <h2>Uppköp och regler</h2>
      {view.pendingMandatory.length > 0 && (
        <div class="notice">
          <h3>Du har <Explain term="budplikt">budplikt</Explain></h3>
          <ul>{view.pendingMandatory.map((p) => <li><button type="button" class="link" onClick={() => onSelect(p.companyId)}>{p.companyName}</button> – lägg bud eller sälj under gränsen senast dag {p.deadline} ({p.deadline - view.day} börsdagar kvar).</li>)}</ul>
        </div>
      )}
      <h3>Bud på marknaden</h3>
      {view.offers.length === 0 ? <p class="empty">Inga bud just nu. Bygg en post i ett bolag och lägg ett bud från bolagssidan.</p> : (
        <table class="grid">
          <thead><tr><th class="txt">Bolag</th><th class="txt">Budgivare</th><th class="num">Pris</th><th class="txt">Villkor</th><th class="txt">Status</th><th /></tr></thead>
          <tbody>
            {[...view.offers].reverse().map((o) => (
              <tr>
                <td class="txt"><button type="button" class="link" onClick={() => onSelect(o.companyId)}>{o.companyName}</button></td>
                <td class="txt">{o.bidderName}</td>
                <td class="num">{price(o.pricePerShare)}</td>
                <td class="txt">{o.mandatory ? 'Budplikt, villkorslöst' : `Över ${Math.round(o.minAcceptance * 100)} %`} · till dag {o.closeDay}</td>
                <td class="txt">{STATUS[o.status]}</td>
                <td>{o.status === 'öppen' && o.bidder === meOf(view) && !o.mandatory && <button type="button" onClick={() => onAction({ type: 'withdraw', offerId: o.id })}>Återkalla</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h3>Så fungerar ett uppköp</h3>
      <ol class="steps">
        <li>Köp aktier på börsen. Vid 5, 10, 15 … procent <Explain term="flaggning">flaggas</Explain> du offentligt.</li>
        <li>Passerar du <Explain term="budplikt">budpliktsgränsen</Explain> måste du lägga bud på alla aktier inom fyra veckor.</li>
        <li>Lägg ett <Explain term="uppkopserbjudande">uppköpserbjudande</Explain> med en <Explain term="budpremie">premie</Explain>. Ju högre premie, desto fler säljer.</li>
        <li>Motspelare kan lägga ett högre bud – en <Explain term="budstrid">budstrid</Explain>.</li>
        <li>Över 90 % av aktier och röster ger rätt till <Explain term="tvangsinlosen">tvångsinlösen</Explain>, och bolaget avnoteras.</li>
      </ol>
    </section>
  );
}
