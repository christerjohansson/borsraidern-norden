import type { WorldView } from '../worker/protocol';

const STAGE = ['Inget intresse', 'Brev från Finansinspektionen', 'Utredning pågår', 'Handelsförbud'];

/** Tillsynsmätaren och dina kontakter med deras tips. */
export function Tillsyn({ view, onSelect }: { view: WorldView; onSelect: (id: string) => void }) {
  const s = view.supervision;
  const level = s.heat >= 80 ? 'kritisk' : s.heat >= 55 ? 'hog' : s.heat >= 30 ? 'medel' : 'lag';
  return (
    <section class="tillsyn">
      <h2>Tillsyn och kontakter</h2>
      <div class="heat-card">
        <div class="heat-head">
          <h3>Finansinspektionens intresse</h3>
          <span class={`heat-stage heat-${level}`}>{STAGE[s.stage]}</span>
        </div>
        <div class="heat-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.heat} aria-label="Tillsynsmätare">
          <span class={`heat-fill heat-${level}`} style={{ width: `${Math.min(100, s.heat)}%` }} />
          <i style={{ left: '30%' }} /><i style={{ left: '55%' }} /><i style={{ left: '80%' }} />
        </div>
        <p class="heat-value"><strong>{s.heat.toFixed(0)}</strong> av 100</p>
        {s.investigationUntil !== undefined && <p class="notice">Utredningen avslutas dag {s.investigationUntil}. Håll dig till reglerna så sjunker mätaren under tiden.</p>}
        {s.tradingBanUntil !== undefined && <p class="error">Du har handelsförbud till och med dag {s.tradingBanUntil}.</p>}
        <p class="hint">Mätaren stiger om du handlar på insiderinformation, handlar i ditt eget bolag under stängd period eller väntar med att offentliggöra känsliga uppgifter. Den sjunker långsamt varje dag. Vid 30 kommer ett brev, vid 55 en utredning och vid 80 ett handelsförbud.</p>
      </div>

      <h3>Tips från kontakter</h3>
      {view.contacts.tips.length === 0 ? <p class="empty">Inga tips än. Kontakterna hör av sig ungefär en gång i månaden.</p> : (
        <ul class="tips">
          {view.contacts.tips.map((t) => (
            <li class={`tip ${t.resolved ? 'tip-done' : ''}`}>
              <p class="tip-who">{t.contactName}{t.insider === true && <span class="tag tag-warn">Insiderinformation</span>}{t.acted && <span class="tag tag-warn">Du handlade</span>}</p>
              <p class="tip-text">”{t.text}”</p>
              <p class="tip-meta">
                <button type="button" class="link" onClick={() => onSelect(t.companyId)}>{t.companyName}</button>
                {' · '}{t.resolved ? `Tipset ${t.outcome}` : `Gäller i ${t.daysLeft} börsdagar till`}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p class="hint">Ett tips om något som inte är offentligt – ett kommande bud eller en vinstvarning – är insiderinformation. Att handla på det är brottsligt.</p>

      <h3>Dina kontakter</h3>
      <table class="contacts">
        <thead><tr><th>Namn</th><th>Roll</th><th>Tillförlitlighet</th></tr></thead>
        <tbody>{view.contacts.contacts.map((c) => <tr><td>{c.name}</td><td>{c.role}</td><td>{c.reliability}</td></tr>)}</tbody>
      </table>
    </section>
  );
}
