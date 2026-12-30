import type { WorldView } from '../worker/protocol';
import { personaById } from '../data/personas';
import { portraitUrl } from '../media/portraits';
import { Icon } from './modern/icons';
import { COUNTRY_NAMES, big, share } from './format';

const STYLE: Record<string, string> = {
  raider: 'Raider', värdeinvesterare: 'Värdeinvesterare', spekulant: 'Spekulant', industriell: 'Industriell ägare', tillväxt: 'Tillväxtinvesterare',
  aktivist: 'Aktivist', pensionsförvaltare: 'Pensionsförvaltare', bankir: 'Bankir', ägarsfär: 'Ägarsfär', algoritmhandlare: 'Algoritmhandlare', blankare: 'Blankare',
};
const level = (x: number | undefined, words: [string, string, string]) => (x === undefined ? '–' : x < 0.34 ? words[0] : x < 0.67 ? words[1] : words[2]);
const ethicsWord = (e: number | undefined) => (e === undefined ? '–' : e <= -0.3 ? 'Tar genvägar' : e >= 0.5 ? 'Mycket noga' : 'Som de flesta');
const GRUDGE = ['', 'Arg på dig', 'Mycket arg på dig', 'Vill ta revansch på dig'];

/** Motspelarna: vem de är, hur de gör affärer och vad de tycker om dig. */
export function Motspelare({ view }: { view: WorldView }) {
  const rivals = view.players.filter((p) => !p.isHuman);
  if (!rivals.length) return <section class="panel"><p class="hint">Det här spelet har inga motspelare.</p></section>;
  return (
    <section class="panel rivals" aria-label="Motspelarna">
      {rivals.map((p) => {
        const ps = p.personaId ? personaById(p.personaId) : undefined;
        const src = portraitUrl(p.name);
        return (
          <article class="rival" style={{ borderColor: p.color }}>
            {src ? <img class="rival-photo" src={src} alt={`Porträtt av ${ps?.person ?? p.name}`} width={96} height={96} loading="lazy" />
              : <span class="rival-photo rival-missing" style={{ color: p.color }} aria-hidden="true"><Icon name="person" size={48} /></span>}
            <div class="rival-text">
              <h3>{ps?.person ?? p.name}</h3>
              {ps && ps.name !== ps.person && <p class="rival-firm">{ps.name}</p>}
              <p class="meta">{p.home ? COUNTRY_NAMES[p.home as keyof typeof COUNTRY_NAMES] : ''}{p.style ? ` · ${STYLE[p.style] ?? p.style}` : ''}</p>
              {ps && <p>{ps.trait}</p>}
              {ps && <blockquote>”{ps.quote}”</blockquote>}
              <dl class="rival-facts">
                <dt>Förmögenhet</dt><dd>{big(p.netWorthSEK)} kr</dd>
                <dt>Kontrollerar</dt><dd>{p.controlled ? `${p.controlled} bolag (${share(p.controlShare)} av börsvärdet)` : 'Inga bolag'}</dd>
                <dt>Riskvilja</dt><dd>{level(p.risk, ['Låg', 'Måttlig', 'Hög'])}</dd>
                <dt>Etik</dt><dd>{ethicsWord(p.ethics)}</dd>
              </dl>
              {(p.grudge ?? 0) > 0 && <p class="rival-grudge">{GRUDGE[Math.min(3, p.grudge!)]}</p>}
            </div>
          </article>
        );
      })}
    </section>
  );
}
