import { useState } from 'preact/hooks';
import type { GameConfig } from '../engine/types';
import { Explain } from './Explain';
import { validateMod, MAX_MOD_BYTES, type ModFile } from '../mods/schema';

export const DISCLAIMER = 'Simulering i utbildningssyfte. Allt som händer efter start är påhittat och är inte investeringsråd.';

export function NewGame({ onStart, onOpenSaves }: { onStart: (cfg: GameConfig, mod?: ModFile) => void; onOpenSaves?: () => void }) {
  const [mod, setMod] = useState<ModFile | null>(null);
  const [modErrors, setModErrors] = useState<string[]>([]);
  const [modWarnings, setModWarnings] = useState<string[]>([]);
  const [modOnly, setModOnly] = useState(false);
  const readMod = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    setMod(null); setModErrors([]); setModWarnings([]);
    if (!f) return;
    if (f.size > MAX_MOD_BYTES) { setModErrors(['Filen är för stor. En modd får vara högst 1 MB.']); return; }
    let data: unknown;
    try { data = JSON.parse(await f.text()); } catch { setModErrors(['Filen kunde inte läsas som JSON. Kontrollera kommatecken och citattecken.']); return; }
    const v = validateMod(data);
    if ('errors' in v) { setModErrors(v.errors); return; }
    setMod(v.mod); setModWarnings(v.warnings);
  };
  const [name, setName] = useState('');
  const [mode, setMode] = useState<GameConfig['mode']>('spel');
  const [goal, setGoal] = useState<NonNullable<GameConfig['goal']>>('rikast10ar');
  const [capital, setCapital] = useState(100_000_000);
  const [ai, setAi] = useState<GameConfig['aiCount']>(2);
  const [diff, setDiff] = useState<GameConfig['aiDifficulty']>('normal');
  const [level, setLevel] = useState<NonNullable<GameConfig['playerDifficulty']>>('normal');
  const [freq, setFreq] = useState(1);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));

  const start = (e: Event) => {
    e.preventDefault();
    const cfg: GameConfig = { mode, goal: mode === 'spel' ? goal : undefined, seed, startCapitalSEK: capital, aiCount: ai, aiDifficulty: diff, eventFrequency: freq, antitrust: true, playerName: name.trim() || 'Du', playerDifficulty: level };
    if (mod) onStart({ ...cfg, mod: { name: mod.name, hash: '', only: modOnly } }, mod);
    else onStart(cfg);
  };

  return (
    <div class="newgame">
      <header class="newgame-head">
        <h1>Börsraidern <span>Norden</span></h1>
        <p class="lede">Köp, sälj och ta över riktiga nordiska börsbolag – med svenska, finska, danska, norska och isländska regler för flaggning, budplikt och tvångsinlösen.</p>
      </header>
      <form class="newgame-form" onSubmit={start}>
        <label class="field">
          <span>Ditt namn</span>
          <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="Du" maxLength={30} />
        </label>
        <fieldset class="field">
          <legend>Läge</legend>
          <label class="radio"><input type="radio" name="mode" checked={mode === 'spel'} onChange={() => setMode('spel')} aria-label="Spelläge" /> Spelläge – ett mål att nå</label>
          <label class="radio"><input type="radio" name="mode" checked={mode === 'sandlåda'} onChange={() => setMode('sandlåda')} aria-label="Sandlåda" /> Sandlåda – fortsätter för evigt</label>
        </fieldset>
        {mode === 'spel' && (
          <label class="field">
            <span>Mål</span>
            <select aria-label="Mål" value={goal} onChange={(e) => setGoal((e.target as HTMLSelectElement).value as typeof goal)}>
              <option value="rikast10ar">Bli rikast efter tio år</option>
              <option value="kontroll50">Kontrollera halva nordiska börsvärdet</option>
            </select>
          </label>
        )}
        <label class="field">
          <span>Startkapital</span>
          <select aria-label="Startkapital" value={capital} onChange={(e) => setCapital(Number((e.target as HTMLSelectElement).value))}>
            <option value={10_000_000}>10 miljoner kr – svårt</option>
            <option value={100_000_000}>100 miljoner kr – normalt</option>
            <option value={1_000_000_000}>1 miljard kr – raider från start</option>
          </select>
        </label>
        <label class="field">
          <span>Din nivå</span>
          <select aria-label="Din nivå" value={level} onChange={(e) => setLevel((e.target as HTMLSelectElement).value as NonNullable<GameConfig['playerDifficulty']>)}>
            <option value="lätt">Nybörjare – tydliga tips och mild tillsyn</option>
            <option value="normal">Normal</option>
            <option value="svår">Expert – okänd tillförlitlighet och sträng tillsyn</option>
          </select>
        </label>
        <div class="field-row">
          <label class="field">
            <span>Motspelare</span>
            <select aria-label="Motspelare" value={ai} onChange={(e) => setAi(Number((e.target as HTMLSelectElement).value) as GameConfig['aiCount'])}>
              {[0, 1, 2, 3, 4].map((n) => <option value={n}>{n}</option>)}
            </select>
          </label>
          <label class="field">
            <span>Svårighet</span>
            <select aria-label="Svårighet" value={diff} onChange={(e) => setDiff((e.target as HTMLSelectElement).value as GameConfig['aiDifficulty'])}>
              <option value="lätt">Lätt</option><option value="normal">Normal</option><option value="svår">Svår</option>
            </select>
          </label>
          <label class="field">
            <span>Händelser</span>
            <select aria-label="Händelser" value={freq} onChange={(e) => setFreq(Number((e.target as HTMLSelectElement).value))}>
              <option value={0.5}>Lugnt</option><option value={1}>Normalt</option><option value={2}>Dramatiskt</option>
            </select>
          </label>
        </div>
        <label class="field">
          <span>Startfrö (samma frö ger samma marknad)</span>
          <input type="number" value={seed} onInput={(e) => setSeed(Number((e.target as HTMLInputElement).value) || 0)} />
        </label>
        <fieldset class="field mod-import">
          <legend>Egna bolag (modd)</legend>
          <label class="field"><span>Importera modd</span>
            <input type="file" accept=".json,application/json" aria-label="Importera modd" onChange={(e) => void readMod(e.target as HTMLInputElement)} />
          </label>
          {modErrors.length > 0 && (
            <div class="error" role="alert">
              <p>Modden kan inte användas:</p>
              <ul>{modErrors.slice(0, 8).map((m) => <li>{m}</li>)}</ul>
              {modErrors.length > 8 && <p>… och {modErrors.length - 8} fel till.</p>}
            </div>
          )}
          {mod && (
            <div class="mod-preview">
              <p><strong>{mod.name}</strong> – {mod.companies.length} bolag{mod.author ? `, av ${mod.author}` : ''}.</p>
              <p class="hint">{mod.companies.slice(0, 6).map((c) => c.name).join(', ')}{mod.companies.length > 6 ? ' …' : ''}</p>
              {modWarnings.length > 0 && <ul class="hint">{modWarnings.slice(0, 5).map((m) => <li>{m}</li>)}</ul>}
              <label class="check"><input type="checkbox" checked={modOnly} aria-label="Bara moddens bolag" onChange={() => setModOnly(!modOnly)} /> Spela bara med moddens bolag</label>
            </div>
          )}
          <p class="hint">En modd är en JSON-fil med egna bolag. Se <code>docs/MODDAR.md</code> för formatet.</p>
        </fieldset>
        <div class="actions">
          <button type="submit" class="primary">Starta spelet</button>
          {onOpenSaves && <button type="button" onClick={onOpenSaves}>Ladda sparat spel</button>}
        </div>
        <p class="hint">Nytt på börsen? Börja med <Explain term="aktie" />, <Explain term="budplikt" /> och <Explain term="isk" />.</p>
      </form>
      <p class="disclaimer">{DISCLAIMER}</p>
    </div>
  );
}
