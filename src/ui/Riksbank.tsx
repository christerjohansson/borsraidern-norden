import type { WorldView } from '../worker/protocol';
import { COUNTRY_NAMES } from './format';
import { Explain } from './Explain';
import { gameDate } from '../media/calendar';

const p2 = (v: number) => `${(v * 100).toFixed(2).replace('.', ',')} %`;
const pp = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(2).replace('.', ',')} procentenheter`;
const short = (day: number) => gameDate(day).split(' ').slice(1, 3).join(' ');

/** Riksbankens räntebesked, räntebana och övriga centralbanker. */
export function Riksbank({ view }: { view: WorldView }) {
  const r = view.rates;
  const se = r.banks.find((b) => b.country === 'SE');
  if (!se) return null;
  const ld = se.lastDecision;
  return (
    <section class="riksbank" aria-label="Riksbanken">
      <div class="rb-main">
        <h3>Riksbanken</h3>
        <p class="rb-rate"><span class="big-price">{p2(se.rate)}</span> <Explain term="styrranta">styrränta</Explain></p>
        <p class="hint">Nästa räntebesked {short(se.nextDecisionDay)}, om {se.daysToDecision} börsdagar.</p>
        <p><Explain term="rantebana">Räntebana</Explain>: {se.path.map(p2).join(' → ')}</p>
        {ld && (
          <p class="hint">Senaste beslut {short(ld.day)}: {p2(ld.rate)}. Marknaden väntade sig {p2(ld.expected)}{ld.surprise !== 0 ? `, en överraskning på ${pp(ld.surprise)}` : ''}.</p>
        )}
      </div>
      <table class="grid rb-others">
        <thead><tr><th class="txt">Centralbank</th><th class="num">Styrränta</th><th class="txt">Nästa beslut</th><th class="num"><Explain term="bostadspriser">Bostadspriser</Explain></th></tr></thead>
        <tbody>
          {r.banks.map((b) => {
            const h = r.housing[b.country];
            return (
              <tr>
                <td class="txt">{b.name} <small>({COUNTRY_NAMES[b.country]})</small></td>
                <td class="num">{p2(b.rate)}</td>
                <td class="txt">{short(b.nextDecisionDay)}</td>
                <td class="num">{h.index.toFixed(0)}{h.drawdown > 0.005 && <small class="ned"> ({(h.drawdown * 100).toFixed(0)} % från toppen)</small>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p class="hint">Styrräntan ändras bara på beslutsdagarna. Marknaden prisar in räntebanan; det är överraskningen som flyttar kurserna. Bostadsindex startar på 100.</p>
    </section>
  );
}
