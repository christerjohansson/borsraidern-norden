/** Bevakningslista och kurslarm för den mänskliga spelaren. */
import type { PriceAlert, World } from './types';

const MAX_ALERTS = 20;

export function toggleWatch(w: World, companyId: string, on: boolean): { world: World; error?: string } {
  if (!w.companies.some((c) => c.id === companyId)) return { world: w, error: 'Okänt bolag.' };
  const list = (w.watchlist ?? []).filter((id) => id !== companyId);
  return { world: { ...w, watchlist: on ? [...list, companyId] : list } };
}

export function addAlert(w: World, companyId: string, kind: 'över' | 'under', price: number): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c) return { world: w, error: 'Okänt bolag.' };
  if (!(price > 0) || !Number.isFinite(price)) return { world: w, error: 'Ange ett pris över noll.' };
  if ((w.alerts ?? []).length >= MAX_ALERTS) return { world: w, error: `Du kan ha högst ${MAX_ALERTS} kurslarm.` };
  const a: PriceAlert = { id: `al-${w.nextId}`, companyId, kind, price };
  return { world: { ...w, nextId: w.nextId + 1, alerts: [...(w.alerts ?? []), a] } };
}

export const removeAlert = (w: World, id: string): { world: World } => ({ world: { ...w, alerts: (w.alerts ?? []).filter((a) => a.id !== id) } });

/** Utlöser larm vars nivå har passerats; varje larm utlöses en gång och tas bort. */
export function checkAlerts(w: World): World {
  const alerts = w.alerts ?? [];
  if (!alerts.length) return w;
  const hit: PriceAlert[] = [];
  const gone: PriceAlert[] = [];
  for (const a of alerts) {
    const c = w.companies.find((x) => x.id === a.companyId);
    if (!c || c.status !== 'listed') { gone.push(a); continue; }
    if ((a.kind === 'över' && c.price >= a.price) || (a.kind === 'under' && c.price <= a.price)) hit.push(a);
  }
  if (!hit.length && !gone.length) return w;
  const news = [
    ...hit.map((a) => {
      const c = w.companies.find((x) => x.id === a.companyId)!;
      return { day: w.day, title: `Kurslarm: ${c.name} ${a.kind} ${a.price.toFixed(2).replace('.', ',')} ${c.currency}`, body: `Kursen är nu ${c.price.toFixed(2).replace('.', ',')} ${c.currency}.`, tone: 'neutral' as const, companyId: c.id };
    }),
    ...gone.map((a) => {
      const c = w.companies.find((x) => x.id === a.companyId);
      return { day: w.day, title: `Kurslarmet för ${c?.name ?? a.companyId} har tagits bort`, body: 'Bolaget handlas inte längre på börsen.', tone: 'neutral' as const, companyId: a.companyId };
    }),
  ];
  const ids = new Set([...hit, ...gone].map((a) => a.id));
  return { ...w, alerts: alerts.filter((a) => !ids.has(a.id)), news: [...w.news, ...news].slice(-500) };
}
