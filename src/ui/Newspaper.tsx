import type { WorldView } from '../worker/protocol';
import { buildFrontPage, type Article } from '../media/frontpage';
import { ArtImage } from './art/Art';
import { pct, trend } from './format';
import { PlayerMark } from './PlayerMark';
import { personaById } from '../data/personas';

/** Porträtt och namn på motspelaren som en artikel handlar om. */
function Person({ a, view }: { a: Article; view: WorldView }) {
  const p = a.person ? view.players.find((x) => x.id === a.person) : undefined;
  if (!p) return null;
  const ps = p.personaId ? personaById(p.personaId) : undefined;
  return <p class="np-person"><PlayerMark name={p.name} color={p.color} /> {ps?.person ?? p.name}</p>;
}

function Head({ a, onSelect, size = 'col' }: { a: Article; onSelect: (id: string) => void; size?: 'lead' | 'col' }) {
  return a.companyId
    ? <h3 class={`np-h np-h-${size}`}><button type="button" class="np-link" onClick={() => onSelect(a.companyId!)}>{a.headline}</button></h3>
    : <h3 class={`np-h np-h-${size}`}>{a.headline}</h3>;
}

/** Börspostens förstasida, byggd av spelets nyheter. */
export function Newspaper({ view, onSelect }: { view: WorldView; onSelect: (id: string) => void }) {
  const fp = buildFrontPage(view);
  return (
    <article class={fp.special ? 'np np-special' : 'np'} aria-label="Börsposten, förstasidan">
      {fp.special && <p class="np-extra">Extra upplaga · {fp.special.title} · {fp.special.era}</p>}
      <header class="np-top">
        <h2 class="np-masthead">{fp.masthead}</h2>
        <div class="np-weather"><strong>VÄDER:</strong><br />{fp.weather.toUpperCase()}</div>
      </header>
      <div class="np-dateline"><span>{fp.city}</span><span>{fp.date}</span><span>{fp.price}</span></div>
      <section class="np-lead">
        <Head a={fp.lead} onSelect={onSelect} size="lead" />
        <Person a={fp.lead} view={view} />
        {fp.lead.subhead && <p class="np-sub">{fp.lead.subhead}</p>}
        <div class="np-lead-body">
          <div class="np-text">{fp.lead.body.map((p) => <p>{p}</p>)}</div>
          <figure class="np-fig"><ArtImage ill={fp.lead.image} uid="lead" /><figcaption>{fp.lead.image.caption}</figcaption></figure>
        </div>
      </section>
      <section class="np-cols">
        {fp.columns.map((a, i) => (
          <div class="np-col">
            <Head a={a} onSelect={onSelect} />
            <Person a={a} view={view} />
            <figure class="np-fig small"><ArtImage ill={a.image} uid={`c${i}`} /></figure>
            {a.body.slice(0, 2).map((p) => <p>{p}</p>)}
          </div>
        ))}
      </section>
      <section class="np-bottom">
        <blockquote class="np-quote">{fp.quote}</blockquote>
        <table class="np-market">
          <caption>Dagens marknad</caption>
          <tbody>{fp.market.map((m) => <tr><th>{m.label}</th><td>{m.value}</td><td class={m.change !== undefined ? trend(m.change) : ''}>{m.change !== undefined ? pct(m.change) : ''}</td></tr>)}</tbody>
        </table>
      </section>
    </article>
  );
}
