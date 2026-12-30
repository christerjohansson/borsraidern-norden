import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { CompanyRow } from '../worker/protocol';
import { Explain } from './Explain';

/** Smutsiga knep mot ett bolag, med varning. */
export function DirtyTricks({ row, onAction }: { row: CompanyRow; onAction: (a: Action) => void }) {
  const [dir, setDir] = useState<1 | -1>(-1);
  return (
    <section class="dirty">
      <h3>Smutsiga knep</h3>
      <p class="notice warn">Knepen är olagliga eller oetiska. Finansinspektionen och domstolen kan fälla dig.</p>
      <div class="field-row">
        <label class="field"><span>Rykte</span>
          <select value={dir} aria-label="Ryktets riktning" onChange={(e) => setDir(Number((e.target as HTMLSelectElement).value) as 1 | -1)}>
            <option value={-1}>Negativt</option><option value={1}>Positivt</option>
          </select>
        </label>
        <button type="button" onClick={() => onAction({ type: 'dirty', kind: 'rykte', companyId: row.id, dir })}>Sprid ryktet</button>
      </div>
      <div class="actions wrap">
        <button type="button" onClick={() => onAction({ type: 'dirty', kind: 'stamning', companyId: row.id })}>Stäm bolaget</button>
        <button type="button" onClick={() => onAction({ type: 'dirty', kind: 'blankningsrapport', companyId: row.id })}>Publicera rapporten</button>
        <button type="button" onClick={() => onAction({ type: 'dirty', kind: 'greenmail', companyId: row.id })}>Kräv att bolaget köper tillbaka din post</button>
      </div>
      <p class="hint">Ett rykte flyttar kursen en tid men höjer tillsynsmätaren, och handel i aktien runt ryktet räknas som <Explain term="marknadsmanipulation">marknadsmanipulation</Explain>. En <Explain term="trakasserande-stamning">trakasserande stämning</Explain> kostar 2 miljoner kronor och avgörs efter ett halvår. En <Explain term="blankningsrapport">blankningsrapport</Explain> kräver att du blankar aktien – den är laglig om den är sann. <Explain term="greenmail">Greenmail</Explain> kräver minst 5 % av kapitalet: betalar styrelsen får du 20 % premie, men affären är otillåten och tillsynsmätaren stiger kraftigt.</p>
    </section>
  );
}
