import { useEffect, useRef, useState } from 'preact/hooks';
import type { Action, GameConfig, World } from '../engine/types';
import type { ModFile } from '../mods/schema';
import type { CompanyDetail, Speed, WorldView } from '../worker/protocol';
import { EngineClient, type RoomInfo } from '../worker/client';
import type { ToWorker } from '../worker/protocol';
import { Join, type Joined } from './Join';
import { TeacherLive } from './TeacherLive';
import { APP_NAME } from './brand';
import { readTheme, saveTheme, type Theme } from './theme';
export type { Theme } from './theme';
import { teacherKey, saveSeat, savedSeat, clearSeat } from './roomSession';
import { NewGame, DISCLAIMER } from './NewGame';
import { Market } from './Market';
import { ReportCalendar } from './ReportCalendar';
import { Teacher } from './Teacher';
import { ClassroomBar, ClassroomEnd } from './ClassroomEnd';
import { CompanyView } from './CompanyView';
import { Portfolio } from './Portfolio';
import { Takeover } from './Takeover';
import { WebbSlut } from './WebbSlut';
import { Stamma } from './Stamma';
import { Agarkarta } from './Agarkarta';
import { Motspelare } from './Motspelare';
import { WEBB, WEBB_DAGAR } from '../edition';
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
import { Tillsyn } from './Tillsyn';
import { Larande } from './Larande';
import { ReflectionDialog } from './ReflectionDialog';
import { ConceptCard } from './ConceptCard';
import { Newspaper } from './Newspaper';
import { NordicMap, marketAfter } from './NordicMap';
import type { Country } from '../engine/types';
import { Shell, type NavItem } from './modern/Shell';
import { Overview } from './modern/Overview';
import { kr, smallShare, meOf } from './format';

type Tab = 'marknad' | 'bolag' | 'portfolj' | 'derivat' | 'rantor' | 'fonder' | 'kapital' | 'styrelse' | 'uppkop' | 'agarkarta' | 'motspelare' | 'tillsyn' | 'larande' | 'nyheter' | 'ordlista';
const TABS: { id: Tab; label: string }[] = [
  { id: 'marknad', label: 'Marknad' }, { id: 'bolag', label: 'Bolag' }, { id: 'portfolj', label: 'Portfölj' },
  { id: 'derivat', label: 'Derivat' }, { id: 'rantor', label: 'Räntor' }, { id: 'fonder', label: 'Fonder' }, { id: 'kapital', label: 'Kapitalmarknad' }, { id: 'styrelse', label: 'Styrelserum' },
  { id: 'uppkop', label: 'Uppköp' }, { id: 'agarkarta', label: 'Ägarkarta' }, { id: 'motspelare', label: 'Motspelare' }, { id: 'tillsyn', label: 'Tillsyn' }, { id: 'larande', label: 'Lärande' }, { id: 'nyheter', label: 'Nyheter' }, { id: 'ordlista', label: 'Ordlista' },
];
/** Flikar som visas: Styrelserum bara när spelaren kontrollerar minst ett bolag. */
export const TABS_FOR = (v: WorldView) => TABS.filter((t) => t.id !== 'styrelse' || v.boardroom.length > 0);


/** Sidor i det moderna gränssnittet. */
export function navFor(v: WorldView): NavItem[] {
  const items: NavItem[] = [
    { id: 'oversikt', label: 'Översikt', icon: 'oversikt' }, { id: 'marknad', label: 'Marknad', icon: 'marknad' }, { id: 'bolag', label: 'Bolag', icon: 'bolag' },
    { id: 'portfolj', label: 'Portfölj', icon: 'portfolj' }, { id: 'derivat', label: 'Derivat', icon: 'derivat' }, { id: 'rantor', label: 'Räntor', icon: 'rantor' },
    { id: 'fonder', label: 'Fonder', icon: 'fonder' }, { id: 'kapital', label: 'Kapitalmarknad', icon: 'kapital' },
  ];
  if (v.boardroom.length) items.push({ id: 'styrelse', label: 'Styrelserum', icon: 'styrelse' });
  items.push(
    { id: 'uppkop', label: 'Uppköp', icon: 'uppkop', ...(v.pendingMandatory.length || v.agms.some((g) => g.motion && g.motion.myVote === undefined) ? { badge: '!' } : {}) },
    { id: 'agarkarta', label: 'Ägarkarta', icon: 'agarkarta' },
    ...(v.players.some((p) => !p.isHuman) ? [{ id: 'motspelare', label: 'Motspelare', icon: 'person' }] : []),
    { id: 'tillsyn', label: 'Tillsyn', icon: 'tillsyn', ...(v.supervision.stage > 0 ? { badge: String(Math.round(v.supervision.heat)) } : {}) },
    { id: 'larande', label: 'Lärande', icon: 'larande' }, { id: 'borsposten', label: 'Börsposten', icon: 'borsposten' },
  );
  // Nordenkartan behövs bara när bolagen finns i flera länder (webbversionen har bara Sverige).
  if (new Set(v.companies.map((c) => c.country)).size > 1) items.push({ id: 'karta', label: 'Nordenkarta', icon: 'karta' });
  return items;
}

/** Sidan som servern levererade: /anslut (spelrum) eller vanligt spel. */
const route = () => { try { return location.pathname; } catch { return '/'; } };
const query = (k: string) => { try { return new URLSearchParams(location.search).get(k) ?? ''; } catch { return ''; } };
const origin = () => { try { return location.origin; } catch { return ''; } };

export function App() {
  // I ett spelrum skapas klienten först när eleven har anslutit och fått sin nyckel.
  // Lärarens livevy ansluter med lärarnyckeln (flyttas ur adressfältet till fliken).
  // En elev som redan anslutit i den här fliken återansluter till samma plats; annars visas anslutningsskärmen.
  const [tKey] = useState(() => (route() === '/larare' ? teacherKey() : ''));
  const [seat0] = useState(() => (route() === '/anslut' ? savedSeat(origin()) : null));
  const [client, setClient] = useState<EngineClient | null>(() => (tKey ? new EngineClient(origin(), tKey) : seat0 ? new EngineClient(seat0.server, seat0.key) : route() === '/anslut' ? null : new EngineClient()));
  const [joining, setJoining] = useState(route() === '/anslut' && !seat0);
  const [joined, setJoined] = useState<Joined | null>(seat0);
  const [notice, setNotice] = useState('');
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [kicked, setKicked] = useState(false);
  const send = (m: ToWorker) => client?.send(m);
  const [view, setView] = useState<WorldView | null>(null);
  const [detail, setDetail] = useState<CompanyDetail | null>(null);
  const [selected, setSelected] = useState<string | undefined>();
  const [tab, setTab] = useState<Tab>('marknad');
  const [page, setPage] = useState('oversikt');
  const [back, setBack] = useState<string[]>([]);
  const [fwd, setFwd] = useState<string[]>([]);
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [seenNewsDay, setSeenNewsDay] = useState(0);
  const [error, setError] = useState<string | undefined>();
  const [toast, setToast] = useState<string | undefined>();
  const [showSaves, setShowSaves] = useState(false);
  const [teacher, setTeacher] = useState(false);
  const selRef = useRef(selected);
  selRef.current = selected;

  useEffect(() => {
    if (!client) return;
    client.onSnapshot((v) => { setView(v); if (selRef.current) client.send({ t: 'company', id: selRef.current }); });
    client.onDetail(setDetail);
    client.onError((m) => {
      // En elev vars plats inte längre gäller (servern omstartad) får ansluta på nytt.
      if (joinedRef.current && /Anslutningen till spelrummet bröts/.test(m)) { clearSeat(); client.close(); setClient(null); setJoined(null); setView(null); setNotice(m); setJoining(true); return; }
      setError(m);
    });
    client.onRoom(setRoom);
    client.onKicked(() => { clearSeat(); setKicked(true); });
  }, [client]);
  const joinedRef = useRef(joined);
  joinedRef.current = joined;
  const onJoined = (j: Joined) => { client?.close(); saveSeat(j); setNotice(''); setJoined(j); setJoining(false); setView(null); setClient(new EngineClient(j.server, j.key)); };
  useEffect(() => { document.documentElement.classList.toggle('theme-modern', theme === 'modern'); saveTheme(theme); }, [theme]);

  const act = (a: Action) => { setError(undefined); send({ t: 'action', a }); if (a.type === 'order') setToast(a.qty > 0 ? 'Köporder skickad' : 'Säljorder skickad'); if (a.type === 'offer') setToast('Bud skickat'); if (a.type === 'deriv') setToast(a.qty > 0 ? 'Köp skickat' : 'Sälj skickat'); };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(undefined), 2200); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!error) return; const t = setTimeout(() => setError(undefined), 8000); return () => clearTimeout(t); }, [error]);
  const go = (p: string) => { if (p === 'marknad') setMarket((m) => marketAfter(m)); if (p === page) return; setBack([...back.slice(-30), page]); setFwd([]); setPage(p); setError(undefined); };
  // Klick på en huvudstad: Marknad med landets bolag (nyckeln gör att filtret sätts även om sidan redan är öppen).
  const [market, setMarket] = useState<{ country: string; n: number }>({ country: 'alla', n: 0 });
  const openCountry = (c: Country) => { setTab('marknad'); go('marknad'); setMarket((m) => marketAfter(m, c)); setError(undefined); };
  const select = (id: string) => { setSelected(id); setTab('bolag'); go('bolag'); setError(undefined); send({ t: 'company', id }); };
  const start = (cfg: GameConfig, mod?: ModFile) => send(mod ? { t: 'new', cfg, mod } : { t: 'new', cfg });
  const load = (w: World) => send({ t: 'load', world: w });
  const newGame = () => { if (confirm('Avsluta och starta ett nytt spel? Osparade framsteg försvinner.')) location.reload(); };
  const openSaves = () => { send({ t: 'speed', daysPerMinute: 0 }); setShowSaves(true); };
  useEffect(() => { if (view && page === 'borsposten') setSeenNewsDay(view.day); }, [page, view?.day]);

  const downloadResult = async () => {
    if (!client) return;
    const f = await client.result();
    const safe = f.player.replace(/[^A-Za-zÅÄÖåäö0-9 _-]/g, '').trim() || 'elev';
    const url = URL.createObjectURL(new Blob([JSON.stringify(f)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `resultat ${safe}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (kicked) {
    return (
      <main class="start">
        <div class="newgame join-wait" role="alert">
          <h1>{APP_NAME}</h1>
          <p class="lede">Läraren har tagit bort dig från spelrummet. Prata med din lärare om du vill ansluta igen.</p>
          <div class="actions"><button type="button" class="primary" onClick={() => { location.href = '/anslut'; }}>Till anslutningen</button></div>
        </div>
      </main>
    );
  }
  if (tKey) return <main class="start"><TeacherLive info={room} send={send} error={error} /></main>;
  if (joining) return <main class="start"><Join server={route() === '/anslut' ? origin() : ''} notice={notice} initialCode={query('kod')} initialName={query('namn')} onJoined={onJoined} onBack={() => { if (client) setJoining(false); else location.href = '/'; }} /></main>;
  if (!view && joined) {
    return (
      <main class="start">
        <div class="newgame join-wait" role="status">
          <h1>{APP_NAME}</h1>
          <p class="lede">Du är ansluten till rum {room?.code ?? ''}. Väntar på att läraren startar spelet …</p>
          {room && room.players.length > 0 && <ul class="mx-roster" aria-label="Spelare i rummet">{room.players.map((p) => <li data-online={String(p.online)}><span class="swatch" style={{ background: p.color }} aria-hidden="true" /> {p.name}{p.id === joined.playerId ? ' (du)' : ''}</li>)}</ul>}
        </div>
      </main>
    );
  }
  if (!view && teacher && client) return <main class="start"><Teacher verify={(file, code, mh) => client.verify(file, code, mh)} onBack={() => setTeacher(false)} /></main>;
  if (!view) {
    return (
      <main class="start">
        <NewGame onStart={start} onOpenSaves={() => setShowSaves(true)} onTeacher={() => setTeacher(true)} onJoinRoom={() => setJoining(true)} webb={WEBB} />
        {showSaves && <Saves onLoad={load} onClose={() => setShowSaves(false)} />}
      </main>
    );
  }

  const me = view.players.find((p) => p.id === meOf(view)) ?? view.players.find((p) => p.isHuman)!;
  const row = selected ? view.companies.find((c) => c.id === selected) : undefined;
  const over = view.status !== 'pågår';
  const panel = (id: string) => {
    switch (id) {
      case 'oversikt': return <Overview view={view} onSelect={select} onGo={go} />;
      case 'marknad': return <><Market key={market.n} initialCountry={market.country} companies={view.companies} onSelect={select} selectedId={selected} onWatch={(id, on) => act({ type: 'watch', companyId: id, on })} /><ReportCalendar rows={view.reportCalendar} day={view.day} onSelect={select} /></>;
      case 'bolag': return row ? <CompanyView key={row.id} row={row} detail={detail && detail.company.id === row.id ? detail : null} view={view} onAction={act} error={error} /> : <p class="empty">Välj ett bolag i Marknad eller sök i menyn. På Nordenkartan öppnar du ett lands börs.</p>;
      case 'portfolj': return <Portfolio view={view} onAction={act} onSelect={select} error={error} />;
      case 'derivat': return <Derivat view={view} onAction={act} onChain={(u) => send({ t: 'chain', underlying: u })} error={error} />;
      case 'rantor': return <Rantor view={view} onAction={act} error={error} />;
      case 'fonder': return <Fonder view={view} onAction={act} error={error} />;
      case 'kapital': return <Kapitalmarknad view={view} onAction={act} error={error} />;
      case 'styrelse': return <Boardroom view={view} onAction={act} error={error} />;
      case 'uppkop': return <><Takeover view={view} onAction={act} onSelect={select} /><Stamma view={view} onAction={act} /></>;
      case 'agarkarta': return <Agarkarta view={view} onSelect={select} />;
      case 'motspelare': return <Motspelare view={view} />;
      case 'tillsyn': return <Tillsyn view={view} onSelect={select} />;
      case 'larande': return <Larande view={view} onAction={act} />;
      case 'nyheter': return <News news={view.news} onSelect={select} />;
      case 'borsposten': return <div class="mx-paper"><div class="mx-card mx-paper-main"><Newspaper view={view} onSelect={select} /></div><div class="mx-card"><News news={view.news} onSelect={select} /></div></div>;
      case 'karta': return <div class="mx-card mx-map"><NordicMap companies={view.companies} onOpenCountry={openCountry} /></div>;
      case 'ordlista': return <Glossary />;
      default: return null;
    }
  };
  const overlays = (
    <>
      <ClassroomEnd view={view} onDownload={() => void downloadResult()} />
      {WEBB && view.isHost !== false && !view.config.room && <WebbSlut view={view} slutDag={WEBB_DAGAR} />}
      {over && view.status !== 'slut' && (
        <div class="banner" role="status">
          <h2>{view.status === 'mål_uppnått' ? 'Målet är nått!' : 'Spelet är slut'}</h2>
          <p>{view.news[0]?.body}</p>
          <button type="button" class="primary" onClick={() => send({ t: 'continue' })}>Fortsätt spela</button>
        </div>
      )}
      {view.capital.dilemmas[0] ? <DilemmaDialog dilemma={view.capital.dilemmas[0]} day={view.day} onAction={act} />
        : view.learning.pendingReflection ? <ReflectionDialog key={view.learning.pendingReflection.id} reflection={view.learning.pendingReflection} onAction={act} /> : null}
      {view.learning.concept && <ConceptCard concept={view.learning.concept} onAction={act} />}
      {toast && <div class="toast" role="status">{toast}</div>}
      {showSaves && client && <Saves getWorld={() => client.getWorld()} onLoad={load} onClose={() => setShowSaves(false)} />}
    </>
  );

  if (theme === 'modern') {
    const inPanel = ['bolag', 'portfolj', 'styrelse', 'derivat', 'rantor', 'fonder', 'kapital'];
    return (
      <>
        <Shell view={view} page={page} nav={navFor(view)} onPage={go} onSelect={select}
          canBack={back.length > 0} canForward={fwd.length > 0}
          onBack={() => { const p = back[back.length - 1]; if (!p) return; setBack(back.slice(0, -1)); setFwd([page, ...fwd]); setPage(p); }}
          onForward={() => { const p = fwd[0]; if (!p) return; setFwd(fwd.slice(1)); setBack([...back, page]); setPage(p); }}
          onSpeed={(s: Speed) => send({ t: 'speed', daysPerMinute: s })} onSkip={() => send({ t: 'skipQuarter' })}
          onSave={WEBB ? undefined : openSaves} onNew={newGame} onTheme={() => setTheme('klassisk')}
          unreadNews={view.news.filter((n) => n.day > seenNewsDay).length} openTips={view.contacts.tips.filter((t) => !t.resolved).length}
          footer={<LowerThird view={view} />}>
          <ClassroomBar view={view} onDownload={() => void downloadResult()} />
          <div class={`mx-page mx-page-${page}`}>{page === 'oversikt' || page === 'borsposten' || page === 'karta' ? panel(page) : <div class="mx-card mx-panel">{panel(page)}</div>}</div>
        </Shell>
        {overlays}
        {error && !inPanel.includes(page) && <div class="toast toast-error" role="alert">{error}</div>}
      </>
    );
  }

  return (
    <div class="app">
      <header class="masthead">
        <div class="brand"><h1>{APP_NAME}</h1><p>{view.dateLabel} · <span class="clock" aria-label="Klockan på börsen">kl. {view.clock}</span></p></div>
        <TimeControls speed={view.speed} disabled={over || view.isHost === false} onSpeed={(s: Speed) => send({ t: 'speed', daysPerMinute: s })} onSkip={() => send({ t: 'skipQuarter' })} />
        <div class="wealth">
          <p class="wealth-label">{me.name}</p>
          <p class="wealth-value">{kr(me.netWorthSEK)}</p>
          <p class="wealth-sub">{(() => { const n = view.companies.filter((c) => c.controllerId === me.id).length; return n ? `kontrollerar ${n} bolag (${smallShare(me.controlShare)} av börsvärdet)` : 'kontrollerar inga bolag än'; })()}{view.config.mode === 'spel' ? ` · mål: ${view.config.goal === 'kontroll50' ? '50 % av börsvärdet' : 'rikast efter 10 år'}` : ' · sandlåda'}</p>
        </div>
        <div class="menu">
          {view.config.classroom && <button type="button" onClick={() => void downloadResult()}>Ladda ner resultat</button>}
          {view.isHost !== false && !WEBB && <button type="button" onClick={openSaves}>Spara / ladda</button>}
          <button type="button" onClick={() => setTheme('modern')}>Modernt tema</button>
          <button type="button" onClick={newGame}>Nytt spel</button>
        </div>
      </header>

      <main class="board">
        <LeftPane view={view} onSelect={select} onOpenCountry={openCountry} />
        <section class="panel">
          <nav class="tabs" role="tablist">
            {TABS_FOR(view).map((t) => <button type="button" role="tab" aria-selected={tab === t.id} onClick={() => { if (t.id === 'marknad') setMarket((m) => marketAfter(m)); setTab(t.id); setError(undefined); }}>{t.label}{t.id === 'uppkop' && view.pendingMandatory.length ? ' !' : ''}{t.id === 'tillsyn' && view.supervision.stage > 0 ? ' !' : ''}</button>)}
          </nav>
          <div class="panel-body">{panel(tab)}</div>
        </section>
      </main>

      <LowerThird view={view} />
      <footer class="foot">{DISCLAIMER}</footer>
      {overlays}
      {error && !['bolag', 'portfolj', 'styrelse', 'derivat', 'rantor', 'fonder', 'kapital'].includes(tab) && <div class="toast toast-error" role="alert">{error}</div>}
    </div>
  );
}
