import { useEffect, useState } from 'preact/hooks';
import type { CorpOp } from '../engine/corporate';
import type { BankAllocation } from '../engine/instruments/types';
import type { BankView } from '../worker/instrumentsView';
import { big, kr, share } from './format';
import { Explain } from './Explain';

const CATS: { id: keyof BankAllocation; namn: string }[] = [
  { id: 'govBonds', namn: 'Statsobligationer' }, { id: 'mortgages', namn: 'Bolån' }, { id: 'consumer', namn: 'Konsumentlån' },
  { id: 'corporate', namn: 'Företagslån' }, { id: 'highYield', namn: 'Högriskpapper' },
];

/** Bankens eller försäkringsbolagets balansräkning och styrning. */
export function BankPanel({ bank, currency, op }: { bank: BankView; currency: string; op: (o: CorpOp) => void }) {
  const [alloc, setAlloc] = useState<Record<string, number>>({});
  const [margin, setMargin] = useState(2);
  useEffect(() => { setAlloc(Object.fromEntries(CATS.map((c) => [c.id, Math.round(bank.allocation[c.id] * 100)]))); setMargin(+(bank.lendingMargin * 100).toFixed(2)); }, [bank.allocation, bank.lendingMargin]);
  const [ins, setIns] = useState(bank.insurance);
  const [spread, setSpread] = useState(+(bank.depositSpread * 100).toFixed(2));
  useEffect(() => { setIns(bank.insurance); setSpread(+(bank.depositSpread * 100).toFixed(2)); }, [bank.insurance, bank.depositSpread]);
  const sum = CATS.reduce((s, c) => s + (alloc[c.id] ?? 0), 0);
  const low = bank.isInsurer ? bank.solvency < 1 : bank.ct1 < bank.ct1Min;
  const pctSlider = (label: string, key: keyof typeof ins, min: number, max: number, step: number, term?: string) => (
    <label class="field"><span>{term ? <Explain term={term}>{label}</Explain> : label}: {Math.round(ins[key] * 100)} %</span>
      <input type="range" min={min} max={max} step={step} value={Math.round(ins[key] * 100)} aria-label={`${label} (${key === 'pace' ? '% per år' : '%'})`} onInput={(e) => setIns({ ...ins, [key]: Number((e.target as HTMLInputElement).value) / 100 })} /></label>
  );
  return (
    <section class="bankpanel">
      <h3>{bank.isInsurer ? 'Försäkringsbolagets placeringar' : 'Bankens balansräkning'}</h3>
      <dl class="keyfigs">
        <div><dt>{bank.isInsurer ? 'Försäkringsåtaganden' : 'Inlåning'}</dt><dd>{big(bank.book.deposits)} {currency}</dd></div>
        <div><dt>Kassa</dt><dd>{big(bank.book.cash)} {currency}</dd></div>
        {CATS.map((c) => <div><dt>{c.namn}</dt><dd>{big(bank.book[c.id])} {currency}</dd></div>)}
        <div><dt><Explain term="riskvagda_tillgangar">Riskvägda tillgångar</Explain></dt><dd>{big(bank.rwa)} {currency}</dd></div>
        {bank.isInsurer
          ? <div><dt><Explain term="solvenskvot">Solvenskvot</Explain></dt><dd class={low ? 'ned' : 'upp'}>{Math.round(bank.solvency * 100)} % (krav 100 %)</dd></div>
          : <div><dt><Explain term="karnprimarkapital">Kärnprimärkapital</Explain></dt><dd class={low ? 'ned' : 'upp'}>{share(bank.ct1)} (krav {share(bank.ct1Min, 0)})</dd></div>}
      </dl>
      {bank.licenseDay !== undefined && <p class="hint" role="status">Finansinspektionen prövar tillståndet. {bank.isInsurer ? 'Försäkringsbolaget' : 'Banken'} börjar arbeta dag {bank.licenseDay}.</p>}
      {low && <p class="error" role="alert">Kapitalet är under kravet. Finansinspektionen stoppar utdelningen tills kapitalet är återställt.</p>}
      {bank.isInsurer && (
        <>
          <h4>Försäkringsrörelsen</h4>
          <div class="sliders">
            {pctSlider('Underwriting-takt', 'pace', 0, 30, 1, 'underwriting')}
            {pctSlider('Premienivå', 'premium', 80, 120, 1)}
            {pctSlider('Återförsäkring', 'reinsurance', 0, 60, 5, 'aterforsakring')}
            {pctSlider('Aktieandel', 'equities', 0, 40, 5)}
            {pctSlider('Reservernas försiktighet', 'prudence', 90, 120, 1)}
          </div>
          <p class="hint">Snabb tillväxt och låga premier ger fler kunder men sämre lönsamhet. Återförsäkring kostar i vanliga år men skyddar vid katastrofer. Aktier ger högre avkastning men höjer kapitalkravet. Försiktiga reserver sänker resultatet nu och släpps senare.</p>
          <button type="button" class="primary" onClick={() => op({ kind: 'insurancePolicy', settings: { ...ins } })}>Spara försäkringsinställningarna</button>
        </>
      )}
      {!bank.isInsurer && (
        <div class="field-row">
          <label class="field"><span>Inlåningsränta mot den vanliga: {spread >= 0 ? '+' : '−'}{Math.abs(spread).toFixed(2).replace('.', ',')} procentenheter</span>
            <input type="range" min={-1} max={1} step={0.25} value={spread} aria-label="Inlåningsränta mot den vanliga (procentenheter)" onInput={(e) => setSpread(Number((e.target as HTMLInputElement).value))} /></label>
          <button type="button" onClick={() => op({ kind: 'depositRate', spread: Math.round(spread * 100) / 10000 })}>Spara inlåningsräntan</button>
        </div>
      )}
      <h4>Allokering</h4>
      <div class="sliders">
        {CATS.map((c) => (
          <label class="field"><span>{c.namn}: {alloc[c.id] ?? 0} %</span>
            <input type="range" min={0} max={100} value={alloc[c.id] ?? 0} aria-label={`${c.namn} (% av placeringarna)`} onInput={(e) => setAlloc({ ...alloc, [c.id]: Number((e.target as HTMLInputElement).value) })} /></label>
        ))}
        {!bank.isInsurer && <label class="field"><span><Explain term="utlaningsmarginal">Utlåningsmarginal</Explain>: {margin.toFixed(2).replace('.', ',')} %</span><input type="range" min={0.5} max={6} step={0.25} value={margin} aria-label="Utlåningsmarginal (%)" onInput={(e) => setMargin(Number((e.target as HTMLInputElement).value))} /></label>}
      </div>
      {sum !== 100 && <p class="error" role="alert">Allokeringen måste summera till 100 % (nu {sum} %).</p>}
      <button type="button" class="primary" disabled={sum !== 100} onClick={() => op({ kind: 'bankPolicy', allocation: Object.fromEntries(CATS.map((c) => [c.id, (alloc[c.id] ?? 0) / 100])) as unknown as BankAllocation, lendingMargin: bank.isInsurer ? bank.lendingMargin : margin / 100 })}>Spara allokering</button>
      {!bank.isInsurer && bank.borrowers.length > 0 && (
        <>
          <h4>Låntagare</h4>
          <table class="grid">
            <thead><tr><th class="txt">Ägare</th><th class="num">Lån</th><th class="txt">Status</th><th></th></tr></thead>
            <tbody>{bank.borrowers.map((b) => (
              <tr><td class="txt">{b.name}</td><td class="num">{kr(b.loanSEK)}</td><td class="txt">{b.deadline !== undefined ? `Uppsagt, lösen dag ${b.deadline}` : b.refused ? 'Ingen ny kredit' : 'Normal'}</td>
                <td class="nowrap"><button type="button" disabled={b.refused} onClick={() => op({ kind: 'bankLoanPolicy', ownerId: b.ownerId, action: 'vägra' })}>Vägra kredit</button> <button type="button" disabled={b.deadline !== undefined} onClick={() => op({ kind: 'bankLoanPolicy', ownerId: b.ownerId, action: 'säg_upp' })}>Säg upp lånen</button></td></tr>
            ))}</tbody>
          </table>
        </>
      )}
    </section>
  );
}
