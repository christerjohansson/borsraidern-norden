import { PERSONAS, pickPersonas, personaById, lowerFirst } from '../data/personas';
import { CHAPTERS } from '../engine/campaign';
import { passedChapters, chapterConfig } from './campaignProgress';
import { PlayerMark } from './PlayerMark';
import { APP_NAME, SLOGAN } from './brand';
import { useState } from 'preact/hooks';
import type { GameConfig } from '../engine/types';
import { Explain } from './Explain';
import { validateMod, modHash, MAX_MOD_BYTES, type ModFile } from '../mods/schema';
import { HOTSEAT_COLORS, HOTSEAT_IDS, hotseatError } from '../engine/hotseat';
import { decodeCode, codeToConfig } from '../classroom/code';
import { InstallApp } from './InstallApp';
import { FULLVERSION_URL } from './WebbSlut';

export const DISCLAIMER = 'Simulering i utbildningssyfte. Allt som händer efter start är påhittat och är inte investeringsråd.';

/** webb: den lättare webbversionen utan sparning, startkoder, lärarvy och moddar. */
export function NewGame({ onStart, onOpenSaves, onTeacher, onJoinRoom, webb }: { onStart: (cfg: GameConfig, mod?: ModFile) => void; onOpenSaves?: () => void; onTeacher?: () => void; onJoinRoom?: () => void; webb?: boolean }) {
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const join = () => {
    const p = decodeCode(code);
    if ('error' in p) { setCodeError(p.error); return; }
    if (p.modHash && !(mod && modHash(mod).startsWith(p.modHash))) { setCodeError(`Koden kräver lärarens modd (kontrollsumma som börjar på ${p.modHash}). Importera moddfilen nedan först.`); return; }
    setCodeError('');
    const cfg = codeToConfig(p, code, name);
    onStart(p.modHash ? { ...cfg, mod: { name: mod!.name, hash: '', only: !!p.modOnly } } : cfg, p.modHash ? mod! : undefined);
  };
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
  const [mode, setMode] = useState<GameConfig['mode'] | 'sparläge' | 'samma'>(webb ? 'sandlåda' : 'spel');
  const [seatNames, setSeatNames] = useState<string[]>(['', '']);
  const [years, setYears] = useState(1);
  const [turnDays, setTurnDays] = useState(21);
  const [seatError, setSeatError] = useState('');
  const [goal, setGoal] = useState<NonNullable<GameConfig['goal']>>('rikast10ar');
  const [capital, setCapital] = useState(100_000_000);
  const [ai, setAi] = useState<GameConfig['aiCount']>(2);
  const [diff, setDiff] = useState<GameConfig['aiDifficulty']>('normal');
  const [level, setLevel] = useState<NonNullable<GameConfig['playerDifficulty']>>('normal');
  const [freq, setFreq] = useState(1);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [draw, setDraw] = useState(0);
  const [passed] = useState(passedChapters);
  // Moddens motspelare kommer först, resten dras ur spelets tolv personer.
  const pool = [...(mod?.personas ?? []), ...PERSONAS];
  const personas = [...new Set([...(mod?.personas ?? []).map((p) => p.id), ...pickPersonas(seed + draw * 7919, ai)])].slice(0, ai);

  /** Scenariot bestämmer startkapital, motspelare och händelser; resten är standard. */
  const playScenario = () => onStart({ mode: 'sandlåda', seed, startCapitalSEK: mod!.scenario!.startCapitalSEK, aiCount: mod!.scenario!.aiCount, personas: pickPersonas(seed, mod!.scenario!.aiCount), aiDifficulty: diff, eventFrequency: mod!.scenario!.eventFrequency, antitrust: true, playerName: name.trim() || 'Du', playerDifficulty: level, scenario: true, mod: { name: mod!.name, hash: '', only: modOnly } }, mod!);

  const start = (e: Event) => {
    e.preventDefault();
    if (mode === 'sparläge') {
      onStart({ mode: 'sandlåda', seed, startCapitalSEK: 10_000, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0.5, antitrust: false, playerName: name.trim() || 'Du', saver: { monthlySEK: 1000, fund: 'FND:fnd-norden' } });
      return;
    }
    const hotseat = mode === 'samma' ? { seats: seatNames.map((x, i) => ({ id: HOTSEAT_IDS[i], name: x.trim() || `Spelare ${i + 1}`, color: HOTSEAT_COLORS[i] })), years, turnDays } : undefined;
    const err = hotseatError(hotseat);
    setSeatError(err ?? '');
    if (err) return;
    const cfg: GameConfig = { mode: mode === 'samma' ? 'sandlåda' : mode, ...(hotseat ? { hotseat } : {}), goal: mode === 'spel' ? goal : undefined, seed, startCapitalSEK: capital, aiCount: ai, personas, aiDifficulty: diff, eventFrequency: freq, antitrust: true, playerName: hotseat ? hotseat.seats[0].name : name.trim() || 'Du', playerDifficulty: level };
    if (mod) onStart({ ...cfg, mod: { name: mod.name, hash: '', only: modOnly } }, mod);
    else onStart(cfg);
  };

  return (
    <div class="newgame">
      <header class="newgame-head">
        <h1>{APP_NAME}</h1>
        <p class="slogan">{SLOGAN}</p>
        {webb
          ? <p class="lede">Köp, sälj och ta över riktiga bolag på Stockholmsbörsen – med svenska regler för flaggning, budplikt och tvångsinlösen.</p>
          : <p class="lede">Köp, sälj och ta över riktiga nordiska börsbolag – med svenska, finska, danska, norska och isländska regler för flaggning, budplikt och tvångsinlösen.</p>}
        <InstallApp />
      </header>
      {webb && (
        <div class="notice webb-notice">
          <p><strong>Webbversionen</strong> har bara Stockholmsbörsen, varar ett spelår och sparar inte. Fullversionen har alla fem nordiska börser, sparade spel, klassrumsläge och egna bolag.</p>
          <a class="button" href={FULLVERSION_URL}>Ladda ner fullversionen</a>
        </div>
      )}
      <form class="newgame-form" onSubmit={start}>
        {mode !== 'samma' && <label class="field">
          <span>Ditt namn</span>
          <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="Du" maxLength={30} />
        </label>}
        {!webb && <fieldset class="field classroom-join">
          <legend>Klassrumsspel</legend>
          <p class="hint">Har du fått en startkod av din lärare? Skriv in den så får du samma marknad som resten av klassen.</p>
          <div class="field-row">
            <label class="field"><span>Startkod</span><input aria-label="Startkod" value={code} placeholder="MS1-XXXX-XXXX-XXXX" onInput={(e) => setCode((e.target as HTMLInputElement).value)} autocomplete="off" spellcheck={false} /></label>
            <button type="button" class="primary" onClick={join}>Gå med</button>
          </div>
          {codeError && <p class="error" role="alert">{codeError}</p>}
        </fieldset>}
        {!webb && <fieldset class="field">
          <legend>Läge</legend>
          <label class="radio"><input type="radio" name="mode" checked={mode === 'spel'} onChange={() => setMode('spel')} aria-label="Spelläge" /> Spelläge – ett mål att nå</label>
          <label class="radio"><input type="radio" name="mode" checked={mode === 'sandlåda'} onChange={() => setMode('sandlåda')} aria-label="Sandlåda" /> Sandlåda – fortsätter för evigt</label>
          <label class="radio"><input type="radio" name="mode" checked={mode === 'sparläge'} onChange={() => setMode('sparläge')} aria-label="Sparläge" /> Sparläge – månadssparande i fonder, för nybörjare</label>
          <label class="radio"><input type="radio" name="mode" checked={mode === 'samma'} onChange={() => setMode('samma')} aria-label="Flera vid samma dator" /> Flera vid samma dator – 2–4 spelare turas om</label>
        </fieldset>}
        {mode === 'samma' && (
          <fieldset class="field">
            <legend>Spelare</legend>
            <p class="hint">Alla spelar på samma marknad. När alla har gjort sina affärer går tiden till nästa runda.</p>
            {seatNames.map((x, i) => (
              <label class="field"><span>Spelare {i + 1}</span>
                <input aria-label={`Namn på spelare ${i + 1}`} value={x} placeholder={`Spelare ${i + 1}`} maxLength={30} onInput={(e) => setSeatNames(seatNames.map((y, j) => (j === i ? (e.target as HTMLInputElement).value : y)))} />
              </label>
            ))}
            <div class="actions">
              {seatNames.length < 4 && <button type="button" onClick={() => setSeatNames([...seatNames, ''])}>Lägg till spelare</button>}
              {seatNames.length > 2 && <button type="button" onClick={() => setSeatNames(seatNames.slice(0, -1))}>Ta bort spelare {seatNames.length}</button>}
            </div>
            <div class="field-row">
              <label class="field"><span>En runda är</span>
                <select aria-label="En runda är" value={turnDays} onChange={(e) => setTurnDays(Number((e.target as HTMLSelectElement).value))}>
                  <option value={5}>en vecka</option><option value={21}>en månad</option><option value={63}>ett kvartal</option>
                </select>
              </label>
              <label class="field"><span>Spelet varar</span>
                <select aria-label="Spelet varar" value={years} onChange={(e) => setYears(Number((e.target as HTMLSelectElement).value))}>
                  <option value={1}>1 år</option><option value={2}>2 år</option><option value={3}>3 år</option><option value={5}>5 år</option>
                </select>
              </label>
            </div>
            {seatError && <p class="error" role="alert">{seatError}</p>}
          </fieldset>
        )}
        {mode === 'spel' && !webb && (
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
              {[0, 1, 2, 3, 4, 5, 6].map((n) => <option value={n}>{n}</option>)}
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
        {ai > 0 && (
          <div class="ng-rivals" aria-label="Dina motspelare">
            <ul>{personas.map((id) => { const p = personaById(id, pool)!; return <li><PlayerMark name={p.name} color={p.color} rival /> {p.person}<small> {lowerFirst(p.trait)}</small></li>; })}</ul>
            <button type="button" class="link" onClick={() => setDraw(draw + 1)}>Dra nya motspelare</button>
          </div>
        )}
        <label class="field">
          <span>Startfrö (samma frö ger samma marknad)</span>
          <input type="number" value={seed} onInput={(e) => setSeed(Number((e.target as HTMLInputElement).value) || 0)} />
        </label>
        {!webb && <fieldset class="field mod-import">
          <legend>Egna bolag och scenarier (modd)</legend>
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
              <p><strong>{mod.name}</strong> – {mod.companies.length} bolag{mod.personas?.length ? `, ${mod.personas.length} motspelare` : ''}{mod.events?.length ? `, ${mod.events.length} händelser` : ''}{mod.author ? `, av ${mod.author}` : ''}.</p>
              {mod.scenario && <div class="mod-scenario">
                <h3>{mod.scenario.title}</h3>
                <p>{mod.scenario.intro}</p>
                <button type="button" class="primary" onClick={playScenario}>Spela scenariot</button>
              </div>}
              <p class="hint">{mod.companies.slice(0, 6).map((c) => c.name).join(', ')}{mod.companies.length > 6 ? ' …' : ''}</p>
              {modWarnings.length > 0 && <ul class="hint">{modWarnings.slice(0, 5).map((m) => <li>{m}</li>)}</ul>}
              {mod.companies.length > 0 && <label class="check"><input type="checkbox" checked={modOnly} aria-label="Bara moddens bolag" onChange={() => setModOnly(!modOnly)} /> Spela bara med moddens bolag</label>}
            </div>
          )}
          <p class="hint">En modd är en JSON-fil med egna bolag, motspelare, händelser eller ett scenario. Se <code>docs/MODDAR.md</code> för formatet.</p>
        </fieldset>}
        <div class="actions">
          <button type="submit" class="primary">Starta spelet</button>
          {onOpenSaves && !webb && <button type="button" onClick={onOpenSaves}>Ladda sparat spel</button>}
          {onJoinRoom && <button type="button" onClick={onJoinRoom}>Anslut till spelrum</button>}
          {onTeacher && !webb && <button type="button" onClick={onTeacher}>Lärarvy</button>}
        </div>
        <p class="hint">Nytt på börsen? Börja med <Explain term="aktie" />, <Explain term="budplikt" /> och <Explain term="isk" />.</p>
      </form>
      {!webb && (
        <section class="ng-campaign">
          <h2>Kampanj</h2>
          <p class="hint">Sju kapitel ur nordisk börshistoria. Slå NORDENINDEX utan att få handelsförbud för att öppna nästa kapitel.</p>
          <ol aria-label="Kampanjens kapitel">
            {CHAPTERS.map((c, i) => {
              const open = i === 0 || passed.includes(CHAPTERS[i - 1].id);
              return <li><button type="button" disabled={!open} onClick={() => onStart(chapterConfig(c.id, name.trim()))}>{passed.includes(c.id) ? '✓ ' : ''}{c.title} <small>{c.era}</small></button></li>;
            })}
          </ol>
        </section>
      )}
      <p class="disclaimer">{DISCLAIMER}</p>
    </div>
  );
}
