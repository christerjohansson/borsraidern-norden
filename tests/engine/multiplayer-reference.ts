/** Referensscenario för enspelarläget: samma kontrollsumma före och efter omskrivningen till flera människor. */
import { initialState, handleMessage, buildView, type EngineState } from '../../src/worker/protocol';
import { canonicalJson, hash40 } from '../../src/mods/schema';
import { worldHash } from '../../src/classroom/replay';
import type { GameConfig, World } from '../../src/engine/types';

export const REF_CFG: GameConfig = {
  mode: 'sandlåda', seed: 7, startCapitalSEK: 1e8, aiCount: 2, aiDifficulty: 'normal', eventFrequency: 2, antitrust: true, playerName: 'Ref', playerDifficulty: 'normal',
};

const send = (s: EngineState, msg: Parameters<typeof handleMessage>[1]) => handleMessage(s, msg).state;

/** Spelar 100 börsdagar med köp, bevakning, larm, utmaning, dilemman och reflektioner. */
export function referenceWorld(): World {
  let s = send(initialState(), { t: 'new', cfg: REF_CFG });
  const w0 = s.world!;
  const big = [...w0.companies].filter((c) => c.status === 'listed').sort((a, b) => b.marketCap - a.marketCap)[3];
  const cls = big.shareClasses.find((x) => x.listed)!.cls;
  s = send(s, { t: 'action', a: { type: 'order', accountId: 'p-af', companyId: big.id, cls, qty: 2000 } });
  s = send(s, { t: 'action', a: { type: 'watch', companyId: big.id, on: true } });
  s = send(s, { t: 'action', a: { type: 'alert', companyId: big.id, kind: 'över', price: big.price * 1.02 } });
  s = send(s, { t: 'action', a: { type: 'startChallenge', id: 'first-north' } });
  const other = [...w0.companies].filter((c) => c.status === 'listed').sort((a, b) => b.marketCap - a.marketCap)[8];
  s = send(s, { t: 'action', a: { type: 'dirty', kind: 'rykte', companyId: other.id, dir: -1 } });
  s = send(s, { t: 'action', a: { type: 'dirty', kind: 'stamning', companyId: other.id } });
  let tipped = false;
  for (let i = 0; i < 10; i++) {
    s = send(s, { t: 'tick', days: 10 });
    const w = s.world!;
    for (const d of w.dilemmas) s = send(s, { t: 'action', a: { type: 'dilemma', id: d.id, choice: d.options[d.options.length - 1].id } });
    // Spelarens listor läses via vyn, som ser likadan ut före och efter världsversion 7.
    const v = buildView(w, 0);
    for (const r of v.learning.reflections.filter((x) => x.answers === undefined)) s = send(s, { t: 'action', a: { type: 'reflect', id: r.id, answers: ['Jag lärde mig något.'] } });
    const tip = v.contacts.tips.find((t) => !t.resolved);
    if (tip && !tipped) {
      const c = w.companies.find((x) => x.id === tip.companyId)!;
      s = send(s, { t: 'action', a: { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 100 } });
      tipped = true;
    }
  }
  return s.world!;
}

/** Kontrollsumma över världen och allt spelaren ser i vyn. */
export function referenceDigest(w: World): string {
  const v = buildView(w, 0);
  return hash40(canonicalJson({
    world: worldHash(w),
    companies: v.companies.map((c) => [c.id, c.myQty, c.watched, c.myVotes]),
    players: v.players.map((p) => [p.id, Math.round(p.netWorthSEK)]),
    myAccounts: v.myAccounts.map((a) => [a.id, Math.round(a.valueSEK)]),
    supervision: v.supervision, contacts: v.contacts, learning: v.learning, watch: v.watch, capital: v.capital.dilemmas ?? null,
    news: v.news.map((n) => n.title),
  }));
}
