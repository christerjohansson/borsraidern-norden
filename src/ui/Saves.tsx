import { useEffect, useState } from 'preact/hooks';
import { listSaves, saveWorld, loadWorld, deleteSave, exportWorld, importWorld, type SaveInfo } from '../save/saves';
import type { World } from '../engine/types';
import { dateLabel } from '../worker/protocol';

/** Filnamn för ett exporterat spel. */
export const saveFileName = (day: number) => `maktspelet-dag-${day}.json`;

export function Saves({ getWorld, onLoad, onClose }: { getWorld?: () => Promise<World>; onLoad: (w: World) => void; onClose: () => void }) {
  const [saves, setSaves] = useState<SaveInfo[]>([]);
  const [msg, setMsg] = useState<string>('');
  const refresh = () => listSaves().then(setSaves).catch((e) => setMsg(String(e.message ?? e)));
  useEffect(() => { refresh(); }, []);
  const save = async (slot: string) => { if (!getWorld) return; await saveWorld(slot, await getWorld()); setMsg(`Sparat på ${slot}.`); refresh(); };
  const load = async (slot: string) => { try { onLoad(await loadWorld(slot)); onClose(); } catch (e) { setMsg((e as Error).message); } };
  const exp = async () => { if (!getWorld) return; const w = await getWorld(); const a = document.createElement('a'); a.href = URL.createObjectURL(exportWorld(w)); a.download = saveFileName(w.day); a.click(); };
  const imp = async (f: File) => { try { onLoad(await importWorld(f)); onClose(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div class="dialog-backdrop" onClick={onClose}>
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Sparade spel" onClick={(e) => e.stopPropagation()}>
        <h2>Sparade spel</h2>
        {getWorld && <div class="actions">{['Plats 1', 'Plats 2', 'Plats 3'].map((s) => <button type="button" onClick={() => save(s)}>Spara på {s}</button>)}</div>}
        {saves.length === 0 ? <p class="empty">Inga sparade spel än.</p> : (
          <ul class="save-list">{saves.map((s) => (
            <li><span><strong>{s.slot}</strong> – {s.playerName}, {s.mode}, {dateLabel(s.day)}</span>
              <span><button type="button" onClick={() => load(s.slot)}>Ladda</button> <button type="button" onClick={async () => { await deleteSave(s.slot); refresh(); }}>Ta bort</button></span></li>
          ))}</ul>
        )}
        <div class="actions">
          {getWorld && <button type="button" onClick={exp}>Exportera sparfil</button>}
          <label class="button">Importera sparfil<input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) imp(f); }} /></label>
          <button type="button" onClick={onClose}>Stäng</button>
        </div>
        {msg && <p class="hint" role="status">{msg}</p>}
      </div>
    </div>
  );
}
