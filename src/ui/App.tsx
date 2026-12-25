import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Action, GameConfig, World } from '../engine/types';
import type { CompanyDetail, Speed, WorldView } from '../worker/protocol';
import { EngineClient } from '../worker/client';
import { NewGame, DISCLAIMER } from './NewGame';
import { Market } from './Market';
import { CompanyView } from './CompanyView';
import { Portfolio } from './Portfolio';
import { Takeover } from './Takeover';
import { News } from './News';
import { TimeControls } from './TimeControls';
import { Glossary } from './Glossary';
import { Saves } from './Saves';
import { LeftPane } from './LeftPane';
import { LowerThird } from './LowerThird';
import { Boardroom } from './Boardroom';
import { Derivat } from './Derivat';
import { Rantor } from './Rantor';
import { Fonder } from './Fonder';
import { Kapitalmarknad } from './Kapitalmarknad';
import { DilemmaDialog } from './DilemmaDialog';
import { kr, smallShare } from './format';

type Tab = 'marknad' | 'bolag' | 'portfolj' | 'derivat' | 'rantor' | 'fonder' | 'kapital' | 'styrelse' | 'uppkop' | 'nyheter' | 'ordlista';
const TABS: { id: Tab; label: string }[] = [
  { id: 'marknad', label: 'Marknad' }, { id: 'bolag', label: 'Bolag' }, { id: 'portfolj', label: 'Portfölj' },
  { id: 'derivat', label: 'Derivat' }, { id: 'rantor', label: 'Räntor' }, { id: 'fonder', label: 'Fonder' }, { id: 'kapital', label: 'Kapitalmarknad' }, { id: 'styrelse', label: 'Styrelserum' },
  { id: 'uppkop', label: 'Uppköp' }, { id: 'nyheter', label: 'Nyheter' }, { id: 'ordlista', label: 'Ordlista' },
];
/** Flikar som visas: Styrelserum bara när spelaren kontrollerar minst ett bolag. */
export const TABS_FOR = (v: WorldView) => TABS.filter((t) => t.id !== 'styrelse' || v.boardroom.length > 0);

export function App() {
  const client = useMemo(() => new EngineClient(), []);
  const [view, setView] = useState<WorldView | null>(null);
  const [detail, setDetail] = useState<CompanyDetail | null>(null);
  const [selected, setSelected] = useState<string | undefined>();
  const [tab, setTab] = useState<Tab>('marknad');
  const [error, setError] = useState<string | undefined>();
  const [toast, setToast] = useState<string | undefined>();
  const [showSaves, setShowSaves] = useState(false);
  const selRef = useRef(selected);
  selRef.current = selected;

  useEffect(() => {
    client.onSnapshot((v) => { setView(v); if (selRef.current) client.send({ t: 'company', id: selRef.current }); });
    client.onDetail(setDetail);
    client.onError((m) => setError(m));
  }, []);

  const act = (a: Action) => { setError(undefined); client.send({ t: 'action', a }); if (a.type === 'order') setToast(a.qty > 0 ? 'Köporder skickad' : 'Säljorder skickad'); if (a.type === 'offer') setToast('Bud skickat'); if (a.type === 'deriv') setToast(a.qty > 0 ? 'Köp skickat' : 'Sälj skickat'); };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(undefined), 2200); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!error) return; const t = setTimeout(() => setError(undefined), 8000); return () => clearTimeout(t); }, [error]);
  const select = (id: string) => { setSelected(id); setTab('bolag'); setError(undefined); client.send({ t: 'company', id }); };
  const start = (cfg: GameConfig) => client.send({ t: 'new', cfg });
  const load = (w: World) => client.send({ t: 'load', world: w });

  if (!view) {
    return (
      <main class="start">
        <NewGame onStart={start} onOpenSaves={() => setShowSaves(true)} />
        {showSaves && <Saves onLoad={load} onClose={() => setShowSaves(false)} />}
      </main>
    );
  }

  const me = view.players.find((p) => p.isHuman)!;
  const row = selected ? view.companies.find((c) => c.id === selected) : undefined;
  const over = view.status !== 'pågår';

  return (
    <div class="app">
      <header class="masthead">
        <div class="brand"><h1>Börsraidern <span>Norden</span></h1><p>{view.dateLabel} · <span class="clock" aria-label="Klockan på börsen">kl. {view.clock}</span></p></div>
        <TimeControls speed={view.speed} disabled={over} onSpeed={(s: Speed) => client.send({ t: 'speed', daysPerMinute: s })} onSkip={() => client.send({ t: 'skipQuarter' })} />
        <div class="wealth">
          <p class="wealth-label">{me.name}</p>
          <p class="wealth-value">{kr(me.netWorthSEK)}</p>
          <p class="wealth-sub">{(() => { const n = view.companies.filter((c) => c.controllerId === me.id).length; return n ? `kontrollerar ${n} bolag (${smallShare(me.controlShare)} av börsvärdet)` : 'kontrollerar inga bolag än'; })()}{view.config.mode === 'spel' ? ` · mål: ${view.config.goal === 'kontroll50' ? '50 % av börsvärdet' : 'rikast efter 10 år'}` : ' · sandlåda'}</p>
        </div>
        <div class="menu">
          <button type="button" onClick={() => { client.send({ t: 'speed', daysPerMinute: 0 }); setShowSaves(true); }}>Spara / ladda</button>
          <button type="button" onClick={() => { if (confirm('Avsluta och starta ett nytt spel? Osparade framsteg försvinner.')) location.reload(); }}>Nytt spel</button>
        </div>
      </header>

      {over && (
        <div class="banner" role="status">
          <h2>{view.status === 'mål_uppnått' ? 'Målet är nått!' : 'Spelet är slut'}</h2>
          <p>{view.news[0]?.body}</p>
          <button type="button" class="primary" onClick={() => client.send({ t: 'continue' })}>Fortsätt spela</button>
        </div>
      )}

      <main class="board">
        <LeftPane view={view} selectedId={selected} onSelect={select} />
        <section class="panel">
          <nav class="tabs" role="tablist">
            {TABS_FOR(view).map((t) => <button type="button" role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setError(undefined); }}>{t.label}{t.id === 'uppkop' && view.pendingMandatory.length ? ' !' : ''}</button>)}
          </nav>
          <div class="panel-body">
            {tab === 'marknad' && <Market companies={view.companies} onSelect={select} selectedId={selected} />}
            {tab === 'bolag' && (row ? <CompanyView key={row.id} row={row} detail={detail && detail.company.id === row.id ? detail : null} view={view} onAction={act} error={error} /> : <p class="empty">Välj ett bolag i Marknad eller klicka på ett huvudkontor på kartan.</p>)}
            {tab === 'portfolj' && <Portfolio view={view} onAction={act} onSelect={select} error={error} />}
            {tab === 'derivat' && <Derivat view={view} onAction={act} onChain={(u) => client.send({ t: 'chain', underlying: u })} error={error} />}
            {tab === 'rantor' && <Rantor view={view} onAction={act} error={error} />}
            {tab === 'fonder' && <Fonder view={view} onAction={act} error={error} />}
            {tab === 'kapital' && <Kapitalmarknad view={view} onAction={act} error={error} />}
            {tab === 'styrelse' && <Boardroom view={view} onAction={act} error={error} />}
            {tab === 'uppkop' && <Takeover view={view} onAction={act} onSelect={select} />}
            {tab === 'nyheter' && <News news={view.news} onSelect={select} />}
            {tab === 'ordlista' && <Glossary />}
          </div>
        </section>
      </main>

      <LowerThird view={view} />
      <footer class="foot">{DISCLAIMER}</footer>
      {view.capital.dilemmas[0] && <DilemmaDialog dilemma={view.capital.dilemmas[0]} onAction={act} />}
      {toast && <div class="toast" role="status">{toast}</div>}
      {error && !['bolag', 'portfolj', 'styrelse', 'derivat', 'rantor', 'fonder', 'kapital'].includes(tab) && <div class="toast toast-error" role="alert">{error}</div>}
      {showSaves && <Saves getWorld={() => client.getWorld()} onLoad={load} onClose={() => setShowSaves(false)} />}
    </div>
  );
}
