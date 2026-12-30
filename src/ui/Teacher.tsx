import { useState } from 'preact/hooks';
import { encodeCode, normalizeCode, decodeCode, MAX_SEED, type CodeParams } from '../classroom/code';
import type { VerifyResult } from '../classroom/result';
import { validateMod, modHash, MAX_MOD_BYTES, type ModFile } from '../mods/schema';
import { kr } from './format';

const STATUS_CLASS: Record<VerifyResult['status'], string> = { verifierad: 'upp', avviker: 'ned', 'fel kod': 'ned', ogiltig: 'ned' };
const pp = (v: number) => (v * 100).toFixed(1).replace('.', ',');
/** Text som börjar med =, +, -, @, tabb eller vagnretur skulle tolkas som formel i Excel: en apostrof gör den till text. */
const csvCell = (s0: string) => {
  const s = /^[=+\-@\t\r]/.test(s0) ? `'${s0}` : s0;
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const sortRows = (rows: VerifyResult[]) => [...rows].sort((a, b) => (a.status === 'verifierad' ? 0 : 1) - (b.status === 'verifierad' ? 0 : 1) || b.wealthSEK - a.wealthSEK);

/** Topplistan som CSV (semikolon, decimalkomma, UTF-8 med BOM så att Excel läser å, ä och ö). */
export type CsvRow = Omit<VerifyResult, 'status' | 'reason'> & { status: string };
export function toCsv(rows: CsvRow[]): string {
  const head = 'Plats;Namn;Förmögenhet (kr);Mot index (procentenheter);Karma;Tillsyn;Affärer;Processbetyg;Status';
  const body = rows.map((r, i) => [String(i + 1), csvCell(r.player), String(Math.round(r.wealthSEK)), pp(r.vsIndex), String(r.karma), String(r.heatStage), String(r.trades), r.grade === null ? '' : String(r.grade), r.status].join(';'));
  return `\ufeff${[head, ...body].join('\r\n')}\r\n`;
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lärarvyn: skapa startkoder, läs in elevernas resultatfiler och se topplistan. */
export function Teacher({ verify, onBack }: { verify: (file: unknown, code: string, modHash?: string) => Promise<VerifyResult>; onBack: () => void }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * MAX_SEED));
  const [capital, setCapital] = useState<CodeParams['capital']>(1e8);
  const [ai, setAi] = useState<CodeParams['ai']>(2);
  const [aiDiff, setAiDiff] = useState<CodeParams['aiDifficulty']>('normal');
  const [level, setLevel] = useState<CodeParams['playerDifficulty']>('normal');
  const [years, setYears] = useState(1);
  const [events, setEvents] = useState<CodeParams['events']>(1);
  const [mod, setMod] = useState<ModFile | null>(null);
  const [modOnly, setModOnly] = useState(false);
  const [modError, setModError] = useState('');
  const [code, setCode] = useState('');
  const [expected, setExpected] = useState('');
  const [expectedMod, setExpectedMod] = useState('');
  const expectedParams = expected.trim() ? decodeCode(expected) : null;
  const codeOk = !!expectedParams && !('error' in expectedParams);
  const needsMod = codeOk && !!(expectedParams as CodeParams).modHash;
  const [rows, setRows] = useState<VerifyResult[]>([]);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');

  const readMod = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    setMod(null); setModError('');
    if (!f) return;
    if (f.size > MAX_MOD_BYTES) { setModError('Filen är för stor (högst 1 MB).'); return; }
    try {
      const v = validateMod(JSON.parse(await f.text()));
      if ('errors' in v) setModError(v.errors[0]); else setMod(v.mod);
    } catch { setModError('Filen kunde inte läsas som JSON.'); }
  };
  const create = () => {
    try {
      const c = encodeCode({ seed, capital, ai, aiDifficulty: aiDiff, playerDifficulty: level, years, events, ...(mod ? { modHash: modHash(mod), modOnly } : {}) });
      setCode(c); setExpected(c); setExpectedMod(mod ? modHash(mod) : ''); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const readResults = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    if (!files.length) return;
    setBusy({ done: 0, total: files.length });
    const out: VerifyResult[] = [...rows];
    for (let i = 0; i < files.length; i++) {
      let data: unknown;
      try { data = JSON.parse(await files[i].text()); } catch { data = null; }
      const bad = (reason: string): VerifyResult => ({ status: 'ogiltig', player: files[i].name, wealthSEK: 0, vsIndex: 0, karma: 0, heatStage: 0, trades: 0, grade: null, reason });
      let r: VerifyResult;
      if (data === null) r = bad('Filen är inte JSON.');
      else {
        try { r = await verify(data, normalizeCode(expected), expectedMod.trim() || undefined); } catch (e) {
          r = bad(`Filen kunde inte kontrolleras: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      out.push(r);
      setRows([...out]);
      setBusy({ done: i + 1, total: files.length });
    }
    setBusy(null);
  };
  const sorted = sortRows(rows);

  return (
    <section class="teacher">
      <header class="teacher-head">
        <h1>Lärarvy</h1>
        <button type="button" onClick={onBack}>Tillbaka</button>
      </header>
      <div class="teacher-grid">
        <article class="teacher-card">
          <h2>Ny startkod</h2>
          <p class="hint">Alla elever som anger samma kod får exakt samma marknad. Spelet slutar efter den valda längden.</p>
          <div class="field-row">
            <label class="field"><span>Startfrö</span><input type="number" min={0} max={MAX_SEED} value={seed} onInput={(e) => setSeed(Math.max(0, Math.min(MAX_SEED, Math.floor(Number((e.target as HTMLInputElement).value) || 0))))} /></label>
            <label class="field"><span>Längd</span><select aria-label="Längd" value={years} onChange={(e) => setYears(Number((e.target as HTMLSelectElement).value))}>{Array.from({ length: 10 }, (_, i) => i + 1).map((y) => <option value={y}>{y} år</option>)}</select></label>
            <label class="field"><span>Startkapital</span><select aria-label="Startkapital" value={capital} onChange={(e) => setCapital(Number((e.target as HTMLSelectElement).value) as CodeParams['capital'])}><option value={1e7}>10 miljoner kr</option><option value={1e8}>100 miljoner kr</option><option value={1e9}>1 miljard kr</option></select></label>
          </div>
          <div class="field-row">
            <label class="field"><span>Motspelare</span><select aria-label="Motspelare" value={ai} onChange={(e) => setAi(Number((e.target as HTMLSelectElement).value) as CodeParams['ai'])}>{[0, 1, 2, 3, 4].map((n) => <option value={n}>{n}</option>)}</select></label>
            <label class="field"><span>Motspelarnas svårighet</span><select aria-label="Motspelarnas svårighet" value={aiDiff} onChange={(e) => setAiDiff((e.target as HTMLSelectElement).value as CodeParams['aiDifficulty'])}><option value="lätt">Lätt</option><option value="normal">Normal</option><option value="svår">Svår</option></select></label>
            <label class="field"><span>Elevernas nivå</span><select aria-label="Elevernas nivå" value={level} onChange={(e) => setLevel((e.target as HTMLSelectElement).value as CodeParams['playerDifficulty'])}><option value="lätt">Nybörjare</option><option value="normal">Normal</option><option value="svår">Expert</option></select></label>
            <label class="field"><span>Händelser</span><select aria-label="Händelser" value={events} onChange={(e) => setEvents(Number((e.target as HTMLSelectElement).value) as CodeParams['events'])}><option value={0.5}>Lugnt</option><option value={1}>Normalt</option><option value={2}>Dramatiskt</option></select></label>
          </div>
          <label class="field"><span>Modd med egna bolag (valfritt)</span><input type="file" accept=".json,application/json" aria-label="Modd för klassen" onChange={(e) => void readMod(e.target as HTMLInputElement)} /></label>
          {modError && <p class="error" role="alert">{modError}</p>}
          {mod && <label class="check"><input type="checkbox" checked={modOnly} onChange={() => setModOnly(!modOnly)} /> Bara moddens bolag ({mod.name}, {mod.companies.length} bolag)</label>}
          {error && <p class="error" role="alert">{error}</p>}
          <div class="actions"><button type="button" class="primary" onClick={create}>Skapa startkod</button></div>
          {code && (
            <div class="code-box">
              <p class="code" data-testid="startkod">{code}</p>
              <button type="button" onClick={() => void navigator.clipboard?.writeText(code)}>Kopiera</button>
              {mod && <p class="hint">Dela också moddfilen med eleverna. De importerar den innan de anger koden. Spara moddens kontrollsumma <strong data-testid="moddsumma">{modHash(mod)}</strong>: den behövs när du kontrollerar resultaten.</p>}
            </div>
          )}
        </article>

        <article class="teacher-card">
          <h2>Elevernas resultat</h2>
          <label class="field"><span>Startkod att jämföra med</span><input aria-label="Startkod att jämföra med" value={expected} placeholder="MS1-XXXX-XXXX-XXXX" onInput={(e) => setExpected((e.target as HTMLInputElement).value)} /></label>
          {expected.trim() !== '' && !codeOk && <p role="alert">{(expectedParams as { error: string }).error}</p>}
          {needsMod && <label class="field"><span>Moddens kontrollsumma (8 tecken, visas när du skapar koden)</span><input aria-label="Moddens kontrollsumma" value={expectedMod} placeholder="XXXXXXXX" onInput={(e) => setExpectedMod((e.target as HTMLInputElement).value)} /></label>}
          <label class="field"><span>Läs in resultatfiler</span><input type="file" multiple accept=".json,application/json" aria-label="Läs in resultatfiler" disabled={!codeOk || !!busy} onChange={(e) => void readResults(e.target as HTMLInputElement)} /></label>
          {!codeOk && <p class="hint">Skriv in en giltig startkod först, så att filerna jämförs med rätt spel.</p>}
          <p class="hint">Varje fil kontrolleras genom att elevens beslut spelas om. Det tar några sekunder per elev.</p>
          {busy && <p role="status">Kontrollerar {busy.done} av {busy.total} …</p>}
          {sorted.length > 0 && (
            <>
              <table class="grid">
                <thead><tr><th class="num">Plats</th><th class="txt">Namn</th><th class="num">Förmögenhet</th><th class="num">Mot index</th><th class="num">Karma</th><th class="num">Tillsyn</th><th class="num">Affärer</th><th class="num">Processbetyg</th><th class="txt">Status</th></tr></thead>
                <tbody>
                  {sorted.map((r, i) => (
                    <tr>
                      <td class="num">{i + 1}</td><td class="txt">{r.player}</td><td class="num">{kr(r.wealthSEK)}</td><td class="num">{pp(r.vsIndex)} pe</td>
                      <td class="num">{r.karma}</td><td class="num">{r.heatStage}</td><td class="num">{r.trades}</td><td class="num">{(r.status === 'verifierad' || r.status === 'avviker') && r.grade !== null ? r.grade : '–'}</td>
                      <td class={`txt ${STATUS_CLASS[r.status]}`} title={r.reason}>{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div class="actions">
                <button type="button" onClick={() => download('topplista.csv', toCsv(sorted), 'text/csv;charset=utf-8')}>Exportera CSV</button>
                <button type="button" onClick={() => setRows([])}>Rensa listan</button>
              </div>
            </>
          )}
        </article>
      </div>
    </section>
  );
}
