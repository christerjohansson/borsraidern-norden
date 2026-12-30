// Regelreglaget på webbsidan. Gränserna är desamma som i spelet (src/data/rules.ts); ett test håller dem i takt.
const FLAGGA_SE = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.5, 2 / 3, 0.9];
const FLAGGA_NO = [0.05, 0.1, 0.15, 0.2, 0.25, 1 / 3, 0.5, 2 / 3, 0.9];

export const GRANSER = {
  SE: { namn: 'Sverige', flagga: FLAGGA_SE, budplikt: [0.3], inlosen: 0.9 },
  NO: { namn: 'Norge', flagga: FLAGGA_NO, budplikt: [1 / 3, 0.4, 0.5], inlosen: 0.9 },
};

/** Vad som gäller för en ägare med en viss andel av rösterna i ett land. */
export function utfall(land, andel) {
  const g = GRANSER[land];
  const passerade = g.flagga.filter((t) => andel >= t - 1e-9);
  return {
    flaggat: passerade.length ? passerade[passerade.length - 1] : null,
    budplikt: g.budplikt.some((t) => andel >= t - 1e-9),
    inlosen: andel > g.inlosen + 1e-9,
  };
}

const pct = (x) => (Math.abs(x - 1 / 3) < 1e-6 ? 'en tredjedel' : Math.abs(x - 2 / 3) < 1e-6 ? 'två tredjedelar' : `${Math.round(x * 100)} %`);

/** Texten som visas under reglaget. */
export function beskrivning(land, andel) {
  const g = GRANSER[land];
  const u = utfall(land, andel);
  if (u.inlosen) return `Du äger mer än 90 %. Nu kan du tvångsinlösa resten av aktierna, och bolaget blir ditt.`;
  if (u.budplikt) {
    const nasta = g.budplikt.find((t) => t > andel + 1e-9);
    const extra = nasta ? ` I ${g.namn} uppstår budplikt igen vid ${pct(nasta)}.` : '';
    return `Budplikt! Inom fyra veckor måste du lägga ett bud på alla aktier, eller sälja dig under gränsen.${extra}`;
  }
  if (u.flaggat !== null) return `Du har passerat ${pct(u.flaggat)} och måste flagga. Hela marknaden ser nu att du köper. Budplikt uppstår vid ${pct(g.budplikt[0])}.`;
  return `Ingen märker dig ännu. Vid 5 % måste du flagga och berätta för marknaden hur mycket du äger.`;
}

function starta() {
  const rot = document.querySelector('[data-regler]');
  if (!rot) return;
  const reglage = rot.querySelector('input[type=range]');
  const ut = rot.querySelector('[data-andel]');
  const text = rot.querySelector('[data-text]');
  const stapel = rot.querySelector('[data-stapel]');
  const markeringar = rot.querySelector('[data-markeringar]');
  const skala = rot.querySelector('[data-skala]');
  const visa = () => {
    const land = rot.querySelector('input[name=land]:checked').value;
    const andel = Number(reglage.value) / 1000;
    const u = utfall(land, andel);
    ut.textContent = `${(andel * 100).toFixed(1).replace('.', ',')} %`;
    text.textContent = beskrivning(land, andel);
    stapel.style.inlineSize = `${andel * 100}%`;
    rot.dataset.lage = u.inlosen ? 'inlosen' : u.budplikt ? 'budplikt' : u.flaggat !== null ? 'flagga' : 'tyst';
    markeringar.replaceChildren(...GRANSER[land].flagga.map((t) => {
      const m = document.createElement('span');
      m.className = GRANSER[land].budplikt.includes(t) ? 'mark mark-bud' : t === GRANSER[land].inlosen ? 'mark mark-inlosen' : 'mark';
      m.style.insetInlineStart = `${t * 100}%`;
      m.title = pct(t);
      return m;
    }));
    const viktiga = [GRANSER[land].flagga[0], ...GRANSER[land].budplikt, GRANSER[land].inlosen];
    skala.replaceChildren(...viktiga.map((t) => {
      const e = document.createElement('span');
      e.textContent = Math.abs(t - 1 / 3) < 1e-6 ? '⅓' : `${Math.round(t * 100)} %`;
      e.style.insetInlineStart = `${t * 100}%`;
      return e;
    }));
  };
  reglage.addEventListener('input', visa);
  rot.querySelectorAll('input[name=land]').forEach((r) => r.addEventListener('change', visa));
  visa();
}

if (typeof document !== 'undefined') starta();
