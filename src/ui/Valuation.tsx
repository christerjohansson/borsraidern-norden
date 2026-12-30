import { useState } from 'preact/hooks';
import { dcfValue, TERMINAL_GROWTH, type Assumptions } from '../engine/valuation';
import { big } from './format';
import { Explain } from './Explain';

const num = (v: number, d = 2) => v.toFixed(d).replace('.', ',');

/** Kassaflödesvärdering: spelaren ändrar tillväxt, marginal och avkastningskrav och ser värdet per aktie. */
export function Valuation({ base, price, currency }: { base: Assumptions; price: number; currency: string }) {
  const start = { growth: Math.round(base.growth * 100), margin: Math.round(base.margin * 1000) / 10, required: Math.round(base.requiredReturn * 1000) / 10 };
  const [g, setG] = useState(start.growth);
  const [m, setM] = useState(start.margin);
  const [r, setR] = useState(start.required);
  const v = dcfValue({ ...base, growth: g / 100, margin: m / 100, requiredReturn: r / 100 });
  const diff = price > 0 ? v.perShare / price - 1 : 0;
  const field = (label: string, value: number, set: (x: number) => void, min: number, max: number, step: number) => (
    <label class="field"><span>{label}: {num(value, 1)} %</span><input type="range" min={min} max={max} step={step} value={value} aria-label={`${label} (%)`} onInput={(e) => set(Number((e.target as HTMLInputElement).value))} /></label>
  );
  return (
    <section class="valuation" aria-label="Värdera bolaget">
      <h3><Explain term="kassaflodesvardering">Värdera bolaget</Explain></h3>
      <div class="sliders">
        {field('Tillväxt per år', g, setG, -10, 25, 1)}
        {field('Rörelsemarginal', m, setM, -10, 50, 0.5)}
        {field('Avkastningskrav', r, setR, 4, 20, 0.5)}
      </div>
      <table class="grid">
        <thead><tr><th class="txt">År</th><th class="num">Omsättning</th><th class="num">Rörelseresultat</th><th class="num">Fritt kassaflöde</th></tr></thead>
        <tbody>{v.years.map((y) => <tr><td class="txt">{y.year}</td><td class="num">{big(y.revenue)}</td><td class="num">{big(y.ebit)}</td><td class="num">{big(y.fcf)}</td></tr>)}</tbody>
      </table>
      <p>Värde per aktie: <strong>{num(v.perShare)} {currency}</strong>, {Math.abs(diff) < 0.005 ? 'samma som kursen' : `${num(Math.abs(diff) * 100, 0)} % ${diff > 0 ? 'över kursen' : 'under kursen'}`} ({num(price)} {currency}).</p>
      <p class="hint">Efter år 5 antas kassaflödet växa med {num(TERMINAL_GROWTH * 100, 0)} % per år. 30 % av vinsten efter skatt går till investeringar. Värdet är bara så bra som dina antaganden.</p>
      <button type="button" class="link" onClick={() => { setG(start.growth); setM(start.margin); setR(start.required); }}>Återställ</button>
    </section>
  );
}
