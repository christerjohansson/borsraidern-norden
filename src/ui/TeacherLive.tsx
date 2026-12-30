import { pickPersonas } from '../data/personas';
import { useState } from 'preact/hooks';
import type { RoomInfo } from '../worker/client';
import type { LeaderRow, ToWorker } from '../worker/protocol';
import type { GameConfig } from '../engine/types';
import { toCsv } from './Teacher';
import { kr } from './format';

const STAGE = ['–', 'Brev', 'Utredning', 'Handelsförbud'];
const pp = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1).replace('.', ',')}`;
const SPEEDS: { v: 0 | 1 | 5 | 20; label: string }[] = [{ v: 0, label: 'Paus' }, { v: 1, label: '1×' }, { v: 5, label: '5×' }, { v: 20, label: '20×' }];

/** Topplistan som CSV, i samma format som lärarvyn för resultatfiler. */
export function liveCsv(rows: LeaderRow[]): string {
  return toCsv(rows.map((r) => ({ status: r.online ? 'ansluten' : 'frånkopplad', player: r.name, wealthSEK: r.wealthSEK, vsIndex: r.vsIndex, karma: r.karma, heatStage: r.heatStage, trades: r.trades, grade: r.grade })));
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lärarens livevy för ett spelrum: rumskod, start, tid, topplista, ta bort spelare och CSV. */
export function TeacherLive({ info, send, error }: { info: RoomInfo | null; send: (m: ToWorker) => void; error?: string }) {
  const [capital, setCapital] = useState(1e8);
  const [ai, setAi] = useState<GameConfig['aiCount']>(2);
  const [events, setEvents] = useState(1);
  const [seed] = useState(() => Math.floor(Math.random() * 1e6));
  if (!info) return <div class="teacher live"><p role="status">Ansluter till spelrummet …</p></div>;
  const rows = info.leaderboard ?? [];
  const online = info.players.filter((p) => p.online).length;
  const start = () => send({ t: 'new', cfg: { mode: 'sandlåda', seed, startCapitalSEK: capital, aiCount: ai, personas: pickPersonas(seed, ai), aiDifficulty: 'normal', eventFrequency: events, antitrust: true, playerName: 'Spelrum' } });
  const kick = (r: { id: string; name: string }) => { if (confirm(`Ta bort ${r.name} från spelrummet? Eleven kopplas från och kan inte längre handla.`)) send({ t: 'kick', playerId: r.id }); };

  return (
    <div class="teacher live">
      <header class="teacher-head">
        <h1>Lärarens livevy</h1>
        <p class="lede">Följ klassen i realtid. Bara du styr tiden.</p>
      </header>
      <div class="live-grid">
        <section class="teacher-card live-code" aria-labelledby="live-code-h">
          <h2 id="live-code-h">Rumskod</h2>
          <p class="code" data-testid="rumskod">{info.code}</p>
          <p class="hint">{info.players.length === 0 ? 'Ingen har anslutit än.' : `${info.players.length} ${info.players.length === 1 ? 'elev' : 'elever'} i rummet, ${online} anslutna.`} Eleverna öppnar länken som visas i terminalen och skriver in koden.</p>
          <button type="button" aria-pressed={!!info.locked} onClick={() => send({ t: 'lock', locked: !info.locked })}>{info.locked ? 'Lås upp rummet' : 'Lås rummet'}</button>
          {info.locked && <p class="hint">Rummet är låst. Nya elever kan inte ansluta.</p>}
        </section>

        {!info.started ? (
          <section class="teacher-card" aria-labelledby="live-start-h">
            <h2 id="live-start-h">Starta spelet</h2>
            <p class="hint">Alla som har anslutit får varsitt konto med samma startkapital. Elever som ansluter senare kommer in med samma belopp.</p>
            <div class="field-row">
              <label class="field"><span>Startkapital</span>
                <select aria-label="Startkapital" value={capital} onChange={(e) => setCapital(Number((e.target as HTMLSelectElement).value))}>
                  <option value={1e7}>10 miljoner kr</option><option value={1e8}>100 miljoner kr</option><option value={1e9}>1 miljard kr</option>
                </select></label>
              <label class="field"><span>Motspelare (datorn)</span>
                <select aria-label="Motspelare" value={ai} onChange={(e) => setAi(Number((e.target as HTMLSelectElement).value) as GameConfig['aiCount'])}>
                  {[0, 1, 2, 3, 4, 5, 6].map((n) => <option value={n}>{n}</option>)}
                </select></label>
              <label class="field"><span>Händelser</span>
                <select aria-label="Händelser" value={events} onChange={(e) => setEvents(Number((e.target as HTMLSelectElement).value))}>
                  <option value={0.5}>Lugnt</option><option value={1}>Normalt</option><option value={2}>Dramatiskt</option>
                </select></label>
            </div>
            <div class="actions"><button type="button" class="primary" onClick={start}>Starta spelet</button></div>
          </section>
        ) : (
          <section class="teacher-card" aria-labelledby="live-time-h">
            <h2 id="live-time-h">Tid</h2>
            <p class="live-date">{info.dateLabel}</p>
            <div class="live-speed" role="group" aria-label="Hastighet">
              {SPEEDS.map((s) => <button type="button" aria-pressed={info.speed === s.v} onClick={() => send({ t: 'speed', daysPerMinute: s.v })}>{s.label}</button>)}
              <button type="button" onClick={() => send({ t: 'skipQuarter' })}>Nästa kvartal</button>
            </div>
            <p class="hint">Börsdagar per minut. Pausa när du vill prata med klassen; eleverna ser att värden styr tiden.</p>
          </section>
        )}
      </div>

      {(error || info.error) && <p class="error" role="alert">{info.error ?? error}</p>}

      <section class="teacher-card" aria-labelledby="live-board-h">
        <div class="live-board-head">
          <h2 id="live-board-h">Topplista</h2>
          <button type="button" disabled={!rows.length} onClick={() => download(`topplista ${info.code}.csv`, liveCsv(rows))}>Exportera CSV</button>
        </div>
        {rows.length === 0 ? <p class="empty">Topplistan visas när spelet har startat.</p> : (
          <table class="live-board">
            <thead><tr><th>Plats</th><th class="txt">Namn</th><th>Förmögenhet</th><th>Mot index (procentenheter)</th><th>Karma</th><th class="txt">Tillsyn</th><th>Affärer</th><th>Processbetyg</th><th class="txt">Status</th><th><span class="sr-only">Åtgärd</span></th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr class={r.heatStage >= 2 ? 'live-alert' : ''}>
                  <td>{i + 1}</td>
                  <td class="txt">{r.name}</td>
                  <td>{kr(r.wealthSEK)}</td>
                  <td class={r.vsIndex >= 0 ? 'upp' : 'ned'}>{pp(r.vsIndex)}</td>
                  <td class={r.karma < 0 ? 'ned' : ''}>{String(r.karma)}</td>
                  <td class="txt">{STAGE[r.heatStage] ?? '–'}</td>
                  <td>{r.trades}</td>
                  <td>{r.grade ?? '–'}</td>
                  <td class="txt"><span class={r.online ? 'mx-online' : 'mx-offline'}>{r.online ? 'ansluten' : 'frånkopplad'}</span></td>
                  <td><button type="button" class="link" aria-label={`Ta bort ${r.name}`} onClick={() => kick(r)}>Ta bort</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
