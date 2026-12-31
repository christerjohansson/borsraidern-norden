import { APP_NAME } from '../brand';
import { RoomRoster, roomPlayersOf } from '../RoomRoster';
import { useState } from 'preact/hooks';
import { meOf } from '../format';
import type { ComponentChildren } from 'preact';
import type { Speed, WorldView } from '../../worker/protocol';
import { Icon } from './icons';
import { endTurnLabel } from '../Hotseat';

export interface NavItem { id: string; label: string; icon: string; badge?: string }
export const PAGE_TEXT: Record<string, { title: string; sub: string }> = {
  oversikt: { title: 'Översikt', sub: 'Din förmögenhet, marknaden och tillsynen på ett ställe.' },
  marknad: { title: 'Marknad', sub: 'Alla noterade bolag i Norden. Filtrera, sortera och bevaka.' },
  bolag: { title: 'Bolag', sub: 'Kurs, nyckeltal, ägare och handel i det valda bolaget.' },
  portfolj: { title: 'Portfölj', sub: 'Dina konton, innehav, lån och skatt.' },
  derivat: { title: 'Derivat', sub: 'Optioner, terminer, råvaror och krypto.' },
  rantor: { title: 'Räntor', sub: 'Stats-, bostads- och företagsobligationer.' },
  fonder: { title: 'Fonder', sub: 'Investera i fonder eller starta en egen.' },
  kapital: { title: 'Kapitalmarknad', sub: 'Startups, börsintroduktioner, emissioner och etik.' },
  styrelse: { title: 'Styrelserum', sub: 'Styr bolagen du kontrollerar.' },
  uppkop: { title: 'Uppköp', sub: 'Bud, budplikt, tvångsinlösen och årsstämmor.' },
  agarkarta: { title: 'Ägarkarta', sub: 'Vem styr vad: ägarsfärer, kontrollkedjor och substansrabatt.' },
  mittbolag: { title: 'Mitt bolag', sub: 'Holdingbolagets egna bolag: bilda, anställ vd, utse styrelse och notera.' },
  motspelare: { title: 'Motspelarna', sub: 'Vilka du slåss mot, hur de gör affärer och vad de tycker om dig.' },
  tillsyn: { title: 'Tillsyn och kontakter', sub: 'Finansinspektionens intresse och tipsen från dina kontakter.' },
  larande: { title: 'Lärande', sub: 'Ditt beteende, prestationer, utmaningar och reflektioner.' },
  borsposten: { title: 'Börsposten', sub: 'Dagens tidning och alla nyheter.' },
  karta: { title: 'Nordenkarta', sub: 'Färgen visar dagens rörelse i varje land. Klicka på en huvudstad för att öppna landets börs.' },
  ordlista: { title: 'Ordlista', sub: 'Begrepp från börsen förklarade.' },
};
const SPEEDS: { v: Speed; label: string; title: string; icon?: string }[] = [
  { v: 0, label: 'Paus', title: 'Pausa tiden', icon: 'paus' }, { v: 1, label: '1×', title: '1 börsdag per minut' },
  { v: 5, label: '5×', title: '5 börsdagar per minut' }, { v: 20, label: '20×', title: '20 börsdagar per minut' },
];

export function Shell(props: {
  view: WorldView; page: string; nav: NavItem[]; onPage: (p: string) => void; onBack: () => void; onForward: () => void; canBack: boolean; canForward: boolean;
  onSpeed: (s: Speed) => void; onSkip: () => void; onSkipYear?: () => void; onEndTurn?: () => void; onSave?: () => void; onNew: () => void; onSelect: (id: string) => void;
  unreadNews: number; openTips: number; children: ComponentChildren; footer?: ComponentChildren;
}) {
  const { view, page } = props;
  const [q, setQ] = useState('');
  // På små skärmar är menyn hopfälld och stängs när en sida har valts.
  const [menu, setMenu] = useState(false);
  const goPage = (p: string) => { setMenu(false); props.onPage(p); };
  const me = view.players.find((p) => p.id === meOf(view)) ?? view.players.find((p) => p.isHuman)!;
  const over = view.status !== 'pågår';
  // I ett spelrum styr värden (läraren) tiden.
  const locked = over || view.isHost === false;
  const roomPlayers = roomPlayersOf(view);
  const needle = q.trim().toLowerCase();
  const hits = needle ? view.companies.filter((c) => c.status !== 'bankrupt' && (c.name.toLowerCase().includes(needle) || c.ticker.toLowerCase().includes(needle))).slice(0, 6) : [];
  const text = PAGE_TEXT[page] ?? { title: page, sub: '' };
  const pick = (id: string) => { setQ(''); setMenu(false); props.onSelect(id); };
  return (
    <div class="mx-app">
      <aside class="mx-side" aria-label="Huvudmeny" data-open={String(menu)}>
        <div class="mx-logo"><span class="mx-logo-mark">M</span><span>{APP_NAME}</span>
          <button type="button" class="mx-menu-btn" aria-expanded={menu} aria-controls="mx-menu" onClick={() => setMenu(!menu)}><Icon name={menu ? 'stang' : 'meny'} size={18} />{menu ? 'Stäng' : 'Meny'}</button>
        </div>
        <div class="mx-search">
          <Icon name="sok" />
          <input type="search" placeholder="Sök bolag" aria-label="Sök bolag" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) pick(hits[0].id); if (e.key === 'Escape') setQ(''); }} />
          {hits.length > 0 && <ul class="mx-search-hits">{hits.map((c) => <li><button type="button" onClick={() => pick(c.id)}><strong>{c.name}</strong><small>{c.ticker}</small></button></li>)}</ul>}
        </div>
        <div class="mx-side-body" id="mx-menu">
        <p class="mx-side-label">Huvudmeny</p>
        <nav class="mx-nav">
          {props.nav.map((n) => (
            <button type="button" class={page === n.id ? 'mx-nav-item active' : 'mx-nav-item'} aria-current={page === n.id ? 'page' : undefined} onClick={() => goPage(n.id)}>
              <Icon name={n.icon} /><span>{n.label}</span>{n.badge && <em class="mx-badge">{n.badge}</em>}
            </button>
          ))}
        </nav>
        {roomPlayers.length > 0 && <>
          <p class="mx-side-label">{view.hotseat ? 'Spelare' : 'Spelrum'}</p>
          <RoomRoster view={view} />
        </>}
        <p class="mx-side-label">Inställningar</p>
        <nav class="mx-nav">
          <button type="button" class={page === 'ordlista' ? 'mx-nav-item active' : 'mx-nav-item'} onClick={() => goPage('ordlista')}><Icon name="ordlista" /><span>Ordlista</span></button>
          <button type="button" class="mx-nav-item" onClick={props.onNew}><Icon name="nytt" /><span>Nytt spel</span></button>
        </nav>
        </div>
      </aside>

      <div class="mx-main">
        <header class="mx-top">
          <div class="mx-crumbs">
            <button type="button" class="mx-iconbtn" aria-label="Tillbaka" disabled={!props.canBack} onClick={props.onBack}><Icon name="bak" /></button>
            <button type="button" class="mx-iconbtn" aria-label="Framåt" disabled={!props.canForward} onClick={props.onForward}><Icon name="fram" /></button>
            <span class="mx-crumb">{APP_NAME}</span><Icon name="fram" size={14} /><span class="mx-crumb-now" title={text.title}>{text.title}</span>
          </div>
          <div class="mx-time" role="group" aria-label="Tid">
            <span class="mx-clock"><Icon name="klocka" size={16} />{view.dateLabel} · kl. {view.clock}</span>
            {props.onEndTurn && view.hotseat ? <button type="button" class="mx-endturn" disabled={over} onClick={props.onEndTurn}>{endTurnLabel(view)}</button> : <>
            {SPEEDS.map((s) => <button type="button" title={view.isHost === false ? 'Värden styr tiden' : s.title} aria-pressed={view.speed === s.v} disabled={locked} onClick={() => props.onSpeed(s.v)}>{s.icon ? <Icon name={s.icon} size={16} /> : s.label}</button>)}
            <button type="button" title={view.isHost === false ? 'Värden styr tiden' : 'Hoppa till nästa kvartal'} disabled={locked} onClick={props.onSkip}><Icon name="hoppa" size={16} /><span class="sr-only">Nästa kvartal</span></button>
            {props.onSkipYear && <button type="button" disabled={locked} onClick={props.onSkipYear}>Hoppa ett år</button>}
            </>}
            {view.isHost === false && <span class="mx-host-note">Värden styr tiden</span>}
          </div>
          <div class="mx-actions">
            <button type="button" class="mx-iconbtn" aria-label="Ordlista" onClick={() => props.onPage('ordlista')}><Icon name="hjalp" /></button>
            <button type="button" class="mx-iconbtn" aria-label={`Kontakter, ${props.openTips} aktiva tips`} onClick={() => props.onPage('tillsyn')}><Icon name="post" />{props.openTips > 0 && <em class="mx-dot" />}</button>
            <button type="button" class="mx-iconbtn" aria-label={`Nyheter, ${props.unreadNews} olästa`} onClick={() => props.onPage('borsposten')}><Icon name="klocka2" />{props.unreadNews > 0 && <em class="mx-dot" />}</button>
            <span class="mx-avatar" title={me.name}>{me.name.slice(0, 1).toUpperCase()}</span>
            {view.isHost !== false && props.onSave && <button type="button" class="mx-primary" onClick={props.onSave}><Icon name="spara" size={18} /><span>Spara</span></button>}
          </div>
        </header>
        <div class="mx-content">
          <div class="mx-pagehead"><p class="mx-datum">{view.dateLabel} · kl. {view.clock}</p><h1>{text.title}</h1><p>{text.sub}</p></div>
          {props.children}
        </div>
        {props.footer && <div class="mx-ticker">{props.footer}</div>}
      </div>
    </div>
  );
}
