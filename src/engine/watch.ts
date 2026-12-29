/** Bevakningslista och kurslarm, per mänsklig spelare. */
import type { PriceAlert, World } from './types';
import { HUMAN_ID, humans, learningOf, withLearning } from './humans';

const MAX_ALERTS = 20;

export function toggleWatch(w: World, companyId: string, on: boolean, who = HUMAN_ID): { world: World; error?: string } {
  if (!w.companies.some((c) => c.id === companyId)) return { world: w, error: 'Okänt bolag.' };
  return { world: withLearning(w, who, (l) => { const list = l.watchlist.filter((id) => id !== companyId); return { watchlist: on ? [...list, companyId] : list }; }) };
}

export function addAlert(w: World, companyId: string, kind: 'över' | 'under', price: number, who = HUMAN_ID): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c) return { world: w, error: 'Okänt bolag.' };
  if (!(price > 0) || !Number.isFinite(price)) return { world: w, error: 'Ange ett pris över noll.' };
  if (learningOf(w, who).alerts.length >= MAX_ALERTS) return { world: w, error: `Du kan ha högst ${MAX_ALERTS} kurslarm.` };
  const a: PriceAlert = { id: `al-${w.nextId}`, companyId, kind, price };
  return { world: withLearning({ ...w, nextId: w.nextId + 1 }, who, (l) => ({ alerts: [...l.alerts, a] })) };
}

export const removeAlert = (w: World, id: string, who = HUMAN_ID): { world: World } => ({ world: withLearning(w, who, (l) => ({ alerts: l.alerts.filter((a) => a.id !== id) })) });

/** Utlöser larm vars nivå har passerats; varje larm utlöses en gång och tas bort. Nyheten går bara till larmets ägare. */
export function checkAlerts(w0: World): World {
  let w = w0;
  for (const h of humans(w0)) {
    const alerts = learningOf(w, h.id).alerts;
    if (!alerts.length) continue;
    const hit: PriceAlert[] = [];
    const gone: PriceAlert[] = [];
    for (const a of alerts) {
      const c = w.companies.find((x) => x.id === a.companyId);
      if (!c || c.status !== 'listed') { gone.push(a); continue; }
      if ((a.kind === 'över' && c.price >= a.price) || (a.kind === 'under' && c.price <= a.price)) hit.push(a);
    }
    if (!hit.length && !gone.length) continue;
    const news = [
      ...hit.map((a) => {
        const c = w.companies.find((x) => x.id === a.companyId)!;
        return { day: w.day, title: `Kurslarm: ${c.name} ${a.kind} ${a.price.toFixed(2).replace('.', ',')} ${c.currency}`, body: `Kursen är nu ${c.price.toFixed(2).replace('.', ',')} ${c.currency}.`, tone: 'neutral' as const, companyId: c.id, to: h.id };
      }),
      ...gone.map((a) => {
        const c = w.companies.find((x) => x.id === a.companyId);
        return { day: w.day, title: `Kurslarmet för ${c?.name ?? a.companyId} har tagits bort`, body: 'Bolaget handlas inte längre på börsen.', tone: 'neutral' as const, companyId: a.companyId, to: h.id };
      }),
    ];
    const ids = new Set([...hit, ...gone].map((a) => a.id));
    w = withLearning({ ...w, news: [...w.news, ...news].slice(-500) }, h.id, (l) => ({ alerts: l.alerts.filter((a) => !ids.has(a.id)) }));
  }
  return w;
}
