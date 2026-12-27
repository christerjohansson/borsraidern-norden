import type { ReportRow } from '../worker/ratesView';
import { big } from './format';
import { Explain } from './Explain';

/** Rapporter de närmaste 15 börsdagarna med marknadens förväntan. */
export function ReportCalendar({ rows, day, onSelect }: { rows: ReportRow[]; day: number; onSelect?: (id: string) => void }) {
  return (
    <section class="report-cal">
      <h3>Rapportkalender</h3>
      {!rows.length ? <p class="empty">Inga rapporter de närmaste 15 dagarna.</p> : (
        <table class="grid">
          <thead><tr><th class="txt">Dag</th><th class="txt">Bolag</th><th class="num"><Explain term="konsensus">Förväntat resultat</Explain></th></tr></thead>
          <tbody>
            {rows.slice(0, 12).map((r) => (
              <tr class={r.mine ? 'mine' : ''}>
                <td class="txt">{r.day - day === 1 ? 'I morgon' : `Om ${r.day - day} dagar`}</td>
                <td class="txt">{onSelect ? <button type="button" class="link" onClick={() => onSelect(r.companyId)}>{r.name}</button> : r.name}</td>
                <td class="num">{big(r.consensus)} {r.currency}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > 12 && <p class="hint">Och {rows.length - 12} bolag till de närmaste 15 dagarna. Dina innehav visas i fetstil.</p>}
    </section>
  );
}
