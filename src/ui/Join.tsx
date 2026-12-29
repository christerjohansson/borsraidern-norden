import { APP_NAME } from './brand';
import { useState } from 'preact/hooks';
import { DISCLAIMER } from './NewGame';

export interface Joined { server: string; key: string; playerId: string }
/** Rumskoden skrivs av från tavlan: versaler, utan mellanslag och bindestreck. */
export const normalizeRoomCode = (s: string) => s.toUpperCase().replace(/[\s-]/g, '');

/**
 * Anslut till ett spelrum i skolans nät. Nyckeln som servern ger hålls bara i minnet.
 * Servern tar bara emot sidor som den själv levererat, så en annan adress öppnas i stället för att anropas härifrån.
 */
export function Join({ server, onJoined, onBack, initialCode = '', initialName = '', notice }: { server: string; onJoined: (j: Joined) => void; onBack: () => void; initialCode?: string; initialName?: string; notice?: string }) {
  const [address, setAddress] = useState(server);
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    const base = address.trim().replace(/\/+$/, '');
    const c = normalizeRoomCode(code);
    const n = name.trim();
    if (!/^https?:\/\/[^\s/]+$/i.test(base)) { setError('Skriv adressen som läraren visar, till exempel http://192.168.1.20:8788.'); return; }
    if (c.length !== 6) { setError('Rumskoden har sex tecken.'); return; }
    if (!n) { setError('Skriv ditt namn.'); return; }
    let origin = '';
    try { origin = location.origin; } catch { /* utan location */ }
    if (base !== origin) {
      // En annan server: kontrollera först att den svarar, så att ingen hamnar på en felsida utan väg tillbaka
      // (i Windows-programmet finns ingen bakåtknapp). Sedan öppnas serverns egen sida med koden och namnet ifyllda.
      setBusy(true); setError('');
      // En https-sida får inte hämta från http (blandat innehåll), men den får byta sida dit; då hoppas kontrollen över.
      let insecureFromSecure = false;
      try { insecureFromSecure = location.protocol === 'https:' && base.startsWith('http:'); } catch { /* utan location */ }
      if (!insecureFromSecure) try { await fetch(`${base}/anslut`, { mode: 'no-cors', cache: 'no-store' }); } catch {
        setBusy(false);
        setError(`Kunde inte nå ${base}. Kontrollera adressen och att läraren har startat spelrummet.`);
        return;
      }
      location.href = `${base}/anslut?kod=${encodeURIComponent(c)}&namn=${encodeURIComponent(n)}`;
      return;
    }
    setBusy(true); setError('');
    try {
      const r = await fetch(`${base}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: c, name: n }) });
      if (!r.ok) { setError((await r.text()) || `Servern svarade ${r.status}.`); return; }
      const j = await r.json() as { key: string; playerId: string };
      onJoined({ server: base, key: j.key, playerId: j.playerId });
    } catch {
      setError('Kunde inte nå servern. Kontrollera adressen och att du är ansluten till skolans nät.');
    } finally { setBusy(false); }
  };

  return (
    <div class="newgame join">
      <header class="newgame-head">
        <h1>{APP_NAME}</h1>
        <p class="lede">Anslut till klassens spelrum. Alla handlar i samma marknad samtidigt, och läraren styr tiden.</p>
      </header>
      <form class="newgame-form" onSubmit={(e) => void submit(e)}>
        {notice && <p class="hint" role="status">{notice}</p>}
        <label class="field"><span>Adress</span><input aria-label="Adress" value={address} inputMode="url" autocomplete="off" spellcheck={false} placeholder="http://192.168.1.20:8788" onInput={(e) => setAddress((e.target as HTMLInputElement).value)} /></label>
        <label class="field"><span>Rumskod</span><input aria-label="Rumskod" class="code-input" value={code} autocomplete="off" spellcheck={false} maxLength={9} placeholder="ABC123" onInput={(e) => setCode((e.target as HTMLInputElement).value)} /></label>
        <label class="field"><span>Namn</span><input aria-label="Namn" value={name} maxLength={30} placeholder="Förnamn" onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
        {error && <p class="error" role="alert">{error}</p>}
        <div class="actions">
          <button type="submit" class="primary" disabled={busy}>{busy ? 'Ansluter …' : 'Anslut'}</button>
          <button type="button" onClick={onBack}>Tillbaka</button>
        </div>
        <p class="hint">Rumskoden och adressen visas på lärarens skärm. Ditt namn syns för läraren och de andra i rummet.</p>
      </form>
      <p class="disclaimer">{DISCLAIMER}</p>
    </div>
  );
}
