import { useState, useEffect } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { CompanyRow, WorldView } from '../worker/protocol';
import { kr, price as fmtPrice } from './format';
import { Explain } from './Explain';

type Side = 'köp' | 'sälj' | 'blanka';
export function OrderForm({ company, accounts, onOrder, error }: { company: CompanyRow; accounts: WorldView['myAccounts']; onOrder: (a: Action) => void; error?: string }) {
  const [accountId, setAccountId] = useState(accounts.find((a) => a.type === 'AF')?.id ?? accounts[0]?.id);
  const [cls, setCls] = useState(company.listedClasses[company.listedClasses.length - 1]?.cls);
  const [qty, setQty] = useState(100);
  const [side, setSide] = useState<Side>('köp');
  const acc = accounts.find((a) => a.id === accountId);
  const isk = acc?.type === 'ISK';
  useEffect(() => { if (isk && side === 'blanka') setSide('sälj'); }, [isk]);
  useEffect(() => { setCls(company.listedClasses[company.listedClasses.length - 1]?.cls); }, [company.id]);
  const held = acc?.positions.filter((p) => p.companyId === company.id && p.cls === cls).reduce((s, p) => s + p.qty, 0) ?? 0;
  const [localError, setLocalError] = useState<string | undefined>();
  useEffect(() => setLocalError(undefined), [company.id, accountId, cls, side]);
  const send = (s: Side) => {
    const n = Math.max(1, Math.floor(qty));
    setLocalError(undefined);
    if (s === 'sälj') {
      // Sälj stänger bara innehav. Att sälja mer än man äger kräver valet Blanka.
      if (held <= 0) { setLocalError('Du äger inga aktier av det här slaget på kontot. Välj Blanka för att sälja lånade aktier.'); return; }
      onOrder({ type: 'order', accountId: accountId!, companyId: company.id, cls: cls!, qty: -Math.min(n, held) });
      return;
    }
    onOrder({ type: 'order', accountId: accountId!, companyId: company.id, cls: cls!, qty: s === 'köp' ? n : -n });
  };
  const listed = company.status === 'listed';
  return (
    <form class="order" onSubmit={(e) => { e.preventDefault(); send(side); }}>
      <div class="field-row">
        <label class="field"><span>Konto</span>
          <select aria-label="Konto" value={accountId} onChange={(e) => setAccountId((e.target as HTMLSelectElement).value)}>
            {accounts.map((a) => <option value={a.id}>{a.type === 'ISK' ? 'ISK' : 'AF-konto'} – {kr(a.cashSEK)} likvida</option>)}
          </select>
        </label>
        <label class="field"><span>Aktieslag</span>
          <select aria-label="Aktieslag" value={cls} onChange={(e) => setCls((e.target as HTMLSelectElement).value)}>
            {company.listedClasses.map((c) => <option value={c.cls}>{c.cls} ({c.votes} {c.votes === 1 ? 'röst' : 'röster'})</option>)}
          </select>
        </label>
      </div>
      <label class="field"><span>Antal aktier</span>
        <input aria-label="Antal aktier" type="number" min={1} step={1} value={qty} onInput={(e) => setQty(Number((e.target as HTMLInputElement).value))} />
      </label>
      <p class="order-est">Ungefär {kr(qty * company.price * company.fxToSEK)} ({fmtPrice(company.price)} {company.currency} per aktie). Du äger {held.toLocaleString('sv-SE')} st.</p>
      <div class="sides" role="group" aria-label="Ordertyp">
        <label class="radio"><input type="radio" name="side" checked={side === 'köp'} onChange={() => setSide('köp')} aria-label="Köpa" /> Köpa</label>
        <label class="radio"><input type="radio" name="side" checked={side === 'sälj'} onChange={() => setSide('sälj')} aria-label="Sälja" /> Sälja</label>
        <label class="radio"><input type="radio" name="side" disabled={isk} checked={side === 'blanka'} onChange={() => setSide('blanka')} aria-label="Blanka" /> <Explain term="blankning">Blanka</Explain></label>
      </div>
      {(localError ?? error) && <p class="error" role="alert">{localError ?? error}</p>}
      <div class="actions">
        <button type="button" class="buy" disabled={!listed} onClick={() => send('köp')}>Köp</button>
        <button type="button" class="sell" disabled={!listed} onClick={() => send(side === 'blanka' ? 'blanka' : 'sälj')}>{side === 'blanka' ? 'Blanka' : 'Sälj'}</button>
      </div>
      {isk && <p class="hint">På ISK går det inte att blanka eller belåna.</p>}
    </form>
  );
}
