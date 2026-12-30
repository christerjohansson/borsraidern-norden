import { useState } from 'preact/hooks';
import type { Action, SectorId } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { OWN_KINDS, type OwnKind } from '../engine/ownCompanies';
import { SECTORS } from '../data/sectors';
import { kr } from './format';
import { Explain } from './Explain';

const mkr = (v: number) => `${Math.round(v / 1e6).toLocaleString('sv-SE')} Mkr`;
const starCount = (skill: number) => Math.max(1, Math.min(5, Math.round((skill + 1) * 2.5)));
const stars = (skill: number) => '★'.repeat(starCount(skill)).padEnd(5, '☆');
const OPERATIVE = SECTORS.filter((s) => !['bank', 'forsakring', 'investmentbolag'].includes(s.id));

/** Mitt bolag: holdingbolagets egna bolag, med vd, styrelse, notering och tillstånd. */
export function MittBolag({ view, onAction, onGo }: { view: WorldView; onAction: (a: Action) => void; onGo: (page: string) => void }) {
  const own = view.own;
  const [kind, setKind] = useState<OwnKind>('invest');
  const [name, setName] = useState('');
  const [sector, setSector] = useState<SectorId>('verkstad');
  const [capital, setCapital] = useState(10);
  const [size, setSize] = useState<Record<string, number>>({});
  const [chair, setChair] = useState<Record<string, 'du' | 'ledamot'>>({});
  const [listShare, setListShare] = useState<Record<string, number>>({});
  if (!own) return <section class="panel"><p class="hint">Starta ett holdingbolag under Portfölj för att kunna bilda egna bolag.</p></section>;
  const canForm = own.holdingValueSEK >= own.minHoldingSEK;
  const minCap = own.minCapitalSEK[kind];
  return (
    <section class="panel mitt-bolag" aria-label="Mitt bolag">
      <h3><Explain term="holdingbolag">Holdingbolaget</Explain></h3>
      <p>Värde {kr(own.holdingValueSEK)}. {canForm ? 'Du kan bilda egna bolag och tillsätta vd och styrelse.' : `Holdingbolaget måste vara värt minst ${mkr(own.minHoldingSEK)} för att bilda egna bolag; det fattas ${kr(own.minHoldingSEK - own.holdingValueSEK)}.`}</p>
      <progress max={own.minHoldingSEK} value={Math.min(own.holdingValueSEK, own.minHoldingSEK)} aria-label="Holdingbolagets värde mot gränsen" />

      <h3>Bilda ett bolag</h3>
      <div class="field-row">
        <label class="field"><span>Bolagstyp</span>
          <select aria-label="Bolagstyp" value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value as OwnKind)}>
            {(Object.keys(OWN_KINDS) as OwnKind[]).map((k) => <option value={k}>{OWN_KINDS[k]}</option>)}
          </select></label>
        <label class="field"><span>Bolagets namn</span><input aria-label="Bolagets namn" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
        {kind === 'operativ' && <label class="field"><span>Bransch</span>
          <select aria-label="Bransch" value={sector} onChange={(e) => setSector((e.target as HTMLSelectElement).value as SectorId)}>
            {OPERATIVE.map((s) => <option value={s.id}>{s.namn}</option>)}
          </select></label>}
        <label class="field"><span>Kapital (Mkr)</span><input aria-label="Kapital (Mkr)" type="number" min={1} step={1} value={capital} onInput={(e) => setCapital(Number((e.target as HTMLInputElement).value))} /></label>
      </div>
      <p class="hint">{kind === 'bank' ? `En bank behöver tillstånd från Finansinspektionen och ett startkapital på minst ${mkr(minCap)} (5 miljoner euro).` : kind === 'forsakring' ? `Ett försäkringsbolag behöver tillstånd och minst ${mkr(minCap)} i kapital, och solvenskvoten måste vara över 100 %.` : kind === 'invest' ? 'Ett investmentbolag får pengarna på ett investeringskonto och köper aktier som andra bolag.' : 'Ett operativt bolag driver en verksamhet i den bransch du väljer.'} Holdingbolaget äger alla aktier.</p>
      <button type="button" class="primary" disabled={!canForm} onClick={() => onAction({ type: 'formCompany', kind, name: name.trim(), ...(kind === 'operativ' ? { sector } : {}), capitalSEK: capital * 1e6 })}>Bilda bolaget</button>

      {own.companies.map((c) => (
        <article class="own-company" aria-label={c.name}>
          <h3>{c.name} <small>{OWN_KINDS[c.kind]}{c.listed ? ', noterat' : ''}</small></h3>
          <p>Eget kapital {kr(c.equitySEK)}. Holdingbolagets aktier är värda {kr(c.valueSEK)}.</p>
          {c.licenseDay !== undefined && <p class="hint" role="status">Finansinspektionen prövar tillståndet, som är klart dag {c.licenseDay}.</p>}
          <h4>Vd</h4>
          {c.kind === 'invest' ? <p>Investmentbolaget förvaltas av holdingbolaget och behöver ingen vd.</p> : <>
          <p>{c.ceo.salarySEK ? `${c.ceo.name}, ${stars(c.ceo.skill)}, lön ${mkr(c.ceo.salarySEK)} per år.` : 'Ingen vd är anställd. Utan vd styrs bolaget sämre än med en genomsnittlig vd.'}</p>
          <p class="hint">Lönen följer bolagets storlek: 0,1–0,3 % av det egna kapitalet per år.</p>
          <table class="grid">
            <thead><tr><th class="txt">Kandidat</th><th class="txt">Skicklighet</th><th class="num">Lön per år</th><th></th></tr></thead>
            <tbody>{c.candidates.map((k, i) => <tr><td class="txt">{k.name}</td><td class="txt" aria-label={`Skicklighet ${starCount(k.skill)} av 5`}>{stars(k.skill)}</td><td class="num">{kr(k.salarySEK)}</td><td><button type="button" disabled={!canForm} onClick={() => onAction({ type: 'hireCeo', companyId: c.id, index: i })}>Anställ</button></td></tr>)}</tbody>
          </table></>}
          <h4>Styrelse</h4>
          {c.board ? <p>{c.board.members.length} ledamöter. Ordförande: {c.board.chair === 'du' ? 'du' : c.board.chair}.</p> : <p>Ingen styrelse är utsedd.</p>}
          <div class="field-row">
            <label class="field"><span>Antal ledamöter</span><select aria-label="Antal ledamöter" value={size[c.id] ?? 3} onChange={(e) => setSize({ ...size, [c.id]: Number((e.target as HTMLSelectElement).value) })}>{[3, 4, 5, 6, 7].map((n) => <option value={n}>{n}</option>)}</select></label>
            <label class="field"><span>Ordförande</span><select aria-label="Ordförande" value={chair[c.id] ?? 'du'} onChange={(e) => setChair({ ...chair, [c.id]: (e.target as HTMLSelectElement).value as 'du' | 'ledamot' })}><option value="du">Du själv</option><option value="ledamot">En oberoende ledamot</option></select></label>
            <button type="button" disabled={!canForm} onClick={() => onAction({ type: 'setBoard', companyId: c.id, size: size[c.id] ?? 3, chair: chair[c.id] ?? 'du' })}>Utse styrelsen</button>
          </div>
          <p class="hint">En oberoende ordförande avsätter en anställd vd efter fyra förlustkvartal i rad.</p>
          {!c.listed && (
            <>
              <h4>Börsnotering</h4>
              <p class="hint">{c.ipoOpen ? 'Teckningstiden pågår.' : c.equitySEK >= own.listMinEquitySEK ? 'Bolaget kan noteras. Holdingbolaget säljer en del av aktierna.' : `Bolaget kan noteras när det egna kapitalet är minst ${mkr(own.listMinEquitySEK)}.`}</p>
              <div class="field-row">
                <label class="field"><span>Andel som säljs</span><select aria-label="Andel som säljs vid noteringen" value={listShare[c.id] ?? 0.25} onChange={(e) => setListShare({ ...listShare, [c.id]: Number((e.target as HTMLSelectElement).value) })}>{[0.1, 0.2, 0.25, 0.3, 0.4, 0.5].map((x) => <option value={x}>{Math.round(x * 100)} %</option>)}</select></label>
                <button type="button" disabled={c.ipoOpen || c.equitySEK < own.listMinEquitySEK || c.licenseDay !== undefined} onClick={() => onAction({ type: 'listOwnCompany', companyId: c.id, share: listShare[c.id] ?? 0.25 })}>Notera bolaget</button>
              </div>
            </>
          )}
          <button type="button" class="link" onClick={() => onGo('styrelse')}>Öppna i styrelserummet</button>
        </article>
      ))}
    </section>
  );
}
