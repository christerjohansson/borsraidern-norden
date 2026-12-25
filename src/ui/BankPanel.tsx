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
  const sum = CATS.reduce((s, c) => s + (alloc[c.id] ?? 0), 0);
  const low = bank.ct1 < bank.ct1Min;
  return (
    <section class="bankpanel">
      <h3>{bank.isInsurer ? 'Försäkringsbolagets placeringar' : 'Bankens balansräkning'}</h3>
      <dl class="keyfigs">
        <div><dt>{bank.isInsurer ? 'Försäkringsåtaganden' : 'Inlåning'}</dt><dd>{big(bank.book.deposits)} {currency}</dd></div>
        <div><dt>Kassa</dt><dd>{big(bank.book.cash)} {currency}</dd></div>
        {CATS.map((c) => <div><dt>{c.namn}</dt><dd>{big(bank.book[c.id])} {currency}</dd></div>)}
        <div><dt><Explain term="riskvagda_tillgangar">Riskvägda tillgångar</Explain></dt><dd>{big(bank.rwa)} {currency}</dd></div>
        <div><dt><Explain term="karnprimarkapital">Kärnprimärkapital</Explain></dt><dd class={low ? 'ned' : 'upp'}>{share(bank.ct1)} (krav {share(bank.ct1Min, 0)})</dd></div>
      </dl>
      {low && <p class="error" role="alert">Kapitalet är under kravet. Finansinspektionen stoppar utdelningen tills kapitalet är återställt.</p>}
      <h4>Allokering</h4>
      <div class="sliders">
        {CATS.map((c) => (
          <label class="field"><span>{c.namn}: {alloc[c.id] ?? 0} %</span>
            <input type="range" min={0} max={100} value={alloc[c.id] ?? 0} aria-label={`${c.namn} (% av placeringarna)`} onInput={(e) => setAlloc({ ...alloc, [c.id]: Number((e.target as HTMLInputElement).value) })} /></label>
        ))}
        {!bank.isInsurer && <label class="field"><span><Explain term="utlaningsmarginal">Utlåningsmarginal</Explain>: {margin.toFixed(2).replace('.', ',')} %</span><input type="range" min={0.5} max={6} step={0.25} value={margin} aria-label="Utlåningsmarginal (%)" onInput={(e) => setMargin(Number((e.target as HTMLInputElement).value))} /></label>}
      </div>
      {sum !== 100 && <p class="error" role="alert">Allokeringen måste summera till 100 % (nu {sum} %).</p>}
      <button type="button" class="primary" disabled={sum !== 100} onClick={() => op({ kind: 'bankPolicy', allocation: Object.fromEntries(CATS.map((c) => [c.id, (alloc[c.id] ?? 0) / 100])) as unknown as BankAllocation, lendingMargin: bank.isInsurer ? Math.max(0.005, bank.lendingMargin) : margin / 100 })}>Spara allokering</button>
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
