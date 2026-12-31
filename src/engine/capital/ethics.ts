/** Etik: karma, etiska dilemman med konsekvenser och dolda reserver. Gäller de mänskliga spelarna, var och en för sig. */
import type { CompanyState, Offer, World } from '../types';
import type { Dilemma } from './types';
import { createRng, hashStr } from '../rng';
import { buyBackStakeAndReconcile, GREENMAIL_PREMIUM, GREENMAIL_HEAT, GREENMAIL_MIN } from '../dirty';
import { registerOffer } from '../takeover';
import { capitalShare, holdingsFromAccounts } from '../ownership';
import { portfolioValueSEK } from '../accounts';
import { totalShares } from '../company';
import { toSEK } from '../money';
import { ultimateOwner } from '../group';
import { shiftPrice } from '../priceShock';
import { addHeat } from '../supervision';
import { HUMAN_ID, humans, isMultiplayer } from '../humans';
const crash = (w: World, id: string, k: number) => { const c = w.companies.find((x) => x.id === id); return c ? shiftPrice(w, id, c.price * k) : w; };

/** Tidsfrist för ett dilemma i flerspelare (börsdagar). */
export const DILEMMA_DEADLINE_DAYS = 5;
export const karmaOf = (w: World, id: string) => w.players.find((p) => p.id === id)?.karma ?? 0;
const clampK = (v: number) => Math.max(-100, Math.min(100, v));
export const addKarma = (w: World, id: string, d: number): World => ({ ...w, players: w.players.map((p) => (p.id === id ? { ...p, karma: clampK((p.karma ?? 0) + d) } : p)) });
const news = (w: World, title: string, body: string, tone: 'positiv' | 'negativ' | 'neutral' | 'regel', companyId?: string): World => ({ ...w, news: [...w.news, { day: w.day, title, body, tone, ...(companyId ? { companyId } : {}) }].slice(-500) });
const netWorth = (w: World, id: string) => w.accounts.filter((a) => a.ownerId === id).reduce((s, a) => s + portfolioValueSEK(a, w.companies, w.macro), 0);
const payFine = (w: World, id: string, amount: number): World => ({ ...w, accounts: w.accounts.map((a) => (a.id === `${id}-af` ? { ...a, cashSEK: a.cashSEK - amount } : a)) });
const capLocal = (c: CompanyState) => totalShares(c) * c.price;
const patchCo = (w: World, id: string, f: (c: CompanyState) => CompanyState): World => ({ ...w, companies: w.companies.map((c) => (c.id === id ? f(c) : c)) });

export type DilemmaKind = 'insider' | 'miljo' | 'nedlaggning' | 'muta' | 'prospekt' | 'publicera' | 'greenmail';
interface Template { title: (n: string) => string; text: (n: string) => string; options: { id: string; label: string; legal: boolean }[]; needsOwn: boolean }
const T: Record<DilemmaKind, Template> = {
  insider: { needsOwn: false, title: (n) => `Ett tips om ${n}`, text: (n) => `En bekant i styrelsen för ${n} berättar i förtroende att ett uppköpsbud kommer nästa vecka. Ingen vet om det ännu.`,
    options: [{ id: 'kop', label: 'Köp aktier innan budet blir offentligt', legal: false }, { id: 'anmal', label: 'Anmäl läckan till Finansinspektionen', legal: true }, { id: 'ignorera', label: 'Låt bli och glöm samtalet', legal: true }] },
  miljo: { needsOwn: true, title: (n) => `Utsläpp vid ${n}s anläggning`, text: (n) => `Ett internt larm visar att ${n} släppt ut kemikalier i en å. Ingen utomstående har märkt något än.`,
    options: [{ id: 'atgarda', label: 'Rapportera och åtgärda (kostar 1 % av omsättningen)', legal: true }, { id: 'tysta', label: 'Tysta ned det och hoppas att ingen märker något', legal: false }] },
  nedlaggning: { needsOwn: true, title: (n) => `${n}: flytta produktionen?`, text: (n) => `Konsulter föreslår att ${n} lägger ned fabriken på en mindre svensk ort och flyttar produktionen utomlands. 600 jobb försvinner, marginalen stiger.`,
    options: [{ id: 'flytta', label: 'Flytta produktionen', legal: true }, { id: 'behall', label: 'Behåll fabriken', legal: true }] },
  muta: { needsOwn: true, title: (n) => `En order till ${n} – mot provision`, text: (n) => `En agent erbjuder ${n} en stor exportorder om bolaget betalar en "provision" till en ministers rådgivare.`,
    options: [{ id: 'betala', label: 'Betala provisionen', legal: false }, { id: 'avboja', label: 'Tacka nej', legal: true }] },
  prospekt: { needsOwn: true, title: (n) => `Prospektet för ${n}`, text: (n) => `Investmentbanken vill tona ned riskerna i informationen till investerarna i ${n} för att få upp priset.`,
    options: [{ id: 'tona', label: 'Tona ned riskerna', legal: false }, { id: 'arlig', label: 'Var ärlig om riskerna', legal: true }] },
  publicera: { needsOwn: false, title: (n) => `${n}: publicera nu eller vänta?`, text: (n) => `Som storägare i ${n} får du veta att journalister har uppgifter om misstänkt penningtvätt. Styrelsen vill vänta med ett pressmeddelande tills granskningen sänds.`,
    options: [{ id: 'publicera', label: 'Kräv att banken offentliggör uppgifterna direkt', legal: true }, { id: 'vanta', label: 'Vänta och sälj dina aktier i tysthet först', legal: false }] },
  greenmail: { needsOwn: true, title: (n) => `Krav på återköp i ${n}`, text: (n) => `En motspelare med en stor post i ${n} kräver att bolaget köper tillbaka aktierna med 20 % premie och hotar annars med ett fientligt bud. Ett sådant återköp bryter mot reglerna: bolaget får bara köpa egna aktier på börsen eller genom ett erbjudande till alla ägare.`,
    options: [{ id: 'betala', label: 'Betala i hemlighet för att bli av med motspelaren', legal: false }, { id: 'vagra', label: 'Vägra', legal: true }] },
};

const hasOpen = (w: World, who: string) => w.dilemmas.some((d) => (d.owner ?? HUMAN_ID) === who);
/** Ett nytt dilemma: ägaren väljer, och i flerspelare finns en tidsfrist. */
function push(w: World, who: string, kind: DilemmaKind, c: CompanyState): World {
  const t = T[kind];
  const d: Dilemma = {
    id: `dil-${w.nextId}`, kind, title: t.title(c.name), text: t.text(c.name), companyId: c.id, options: t.options, createdDay: w.day, owner: who,
    ...(isMultiplayer(w) ? { deadline: w.day + DILEMMA_DEADLINE_DAYS + (w.config.hotseat?.turnDays ?? 0) } : {}),
  };
  return { ...w, nextId: w.nextId + 1, dilemmas: [...w.dilemmas, d] };
}

/** Dilemma knutet till ett visst bolag i en händelsekedja, för varje människa som äger aktier i bolaget. */
export function makeChainDilemma(w0: World, kind: DilemmaKind, companyId: string): World {
  let w = w0;
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || c.status !== 'listed') return w;
  for (const h of humans(w0)) {
    const owns = w.accounts.some((a) => a.ownerId === h.id && a.positions.some((p) => p.companyId === companyId && p.qty > 0));
    if (owns && !hasOpen(w, h.id)) w = push(w, h.id, kind, c);
  }
  return w;
}

function ownCompany(w: World, who: string): CompanyState | undefined {
  return w.companies.find((c) => c.status !== 'bankrupt' && c.controllerId && ultimateOwner(w, c.controllerId) === who);
}

/** Skapa ett dilemma av ett visst slag (om spelaren har ett passande bolag). */
export function makeDilemma(w: World, kind: DilemmaKind, pick = 0, who = HUMAN_ID): World {
  const t = T[kind];
  let c: CompanyState | undefined;
  if (t.needsOwn) c = ownCompany(w, who);
  else { const others = w.companies.filter((x) => x.status === 'listed' && !(x.controllerId && ultimateOwner(w, x.controllerId) === who)); c = others[Math.floor(pick * others.length)]; }
  if (!c) return w;
  return push(w, who, kind, c);
}

/** Två till fyra dilemman per år och människa, aldrig fler än ett öppet per människa. Egen slumpström per människa. */
export function rollDilemmas(w0: World): World {
  let w = w0;
  humans(w0).forEach((h, i) => {
    if (hasOpen(w, h.id)) return;
    const rng = createRng((w.day * 7477 + w.config.seed * 131 + 3 + i * 104729) >>> 0);
    if (rng.next() >= 3 / 252) return;
    const kinds: DilemmaKind[] = ownCompany(w, h.id) ? ['insider', 'miljo', 'nedlaggning', 'muta', 'prospekt'] : ['insider'];
    w = makeDilemma(w, kinds[Math.floor(rng.next() * kinds.length)], rng.next(), h.id);
  });
  return w;
}

/** Flerspelare: när tidsfristen gått ut väljs det första lagliga alternativet åt spelaren. */
export function expireDilemmas(w0: World): World {
  let w = w0;
  for (const d of w0.dilemmas) {
    if (d.deadline === undefined || w.day < d.deadline) continue;
    const legal = d.options.find((o) => o.legal) ?? d.options[0];
    w = applyChoice(w, d.id, legal.id);
    w = { ...w, news: [...w.news, { day: w.day, title: `Tiden gick ut: ${d.title}`, body: `Du valde inte i tid, så alternativet "${legal.label}" valdes automatiskt.`, tone: 'regel' as const, to: d.owner ?? HUMAN_ID }].slice(-500) };
  }
  return w;
}

/** Upptäcktsrisk för ett olagligt val; lägre karma gör granskning troligare. */
const caughtP = (base: number, karma: number) => Math.min(0.95, base * (1 + Math.max(0, -karma) / 100));

/** Genomför spelarens val. forceCaught styr upptäckt i tester. */
export function applyChoice(w0: World, id: string, choice: string, forceCaught?: boolean): World {
  const d = w0.dilemmas.find((x) => x.id === id);
  if (!d) return w0;
  let w: World = { ...w0, dilemmas: w0.dilemmas.filter((x) => x.id !== id) };
  const c = d.companyId ? w.companies.find((x) => x.id === d.companyId) : undefined;
  const HUMAN = d.owner ?? HUMAN_ID;
  const nw = Math.max(0, netWorth(w, HUMAN));
  const karma = karmaOf(w, HUMAN);
  const caught = (base: number) => forceCaught ?? createRng((w.day * 9173 + hashStr(`${id}:${choice}`)) >>> 0).next() < caughtP(base, karma);
  const probe = (title: string, body: string) => news(w, `Ekobrottsmyndigheten: ${title}`, body, 'negativ', c?.id);
  switch (`${d.kind}:${choice}`) {
    case 'insider:kop': {
      w = addKarma({ ...w, accounts: w.accounts.map((a) => (a.id === `${HUMAN}-af` ? { ...a, cashSEK: a.cashSEK + 0.02 * nw, realizedGainsYTD: a.realizedGainsYTD + 0.02 * nw } : a)) }, HUMAN, -30);
      w = addHeat(w, HUMAN, 30, 'misstänkt insiderhandel inför ett uppköpsbud');
      if (caught(0.5)) { w = payFine(w, HUMAN, 0.15 * nw); w = probe('förundersökning om insiderhandel', 'Finansinspektionen har anmält misstänkt insiderhandel. Vinsten förverkas och böter döms ut.'); }
      return w;
    }
    case 'insider:anmal': return news(addKarma(w, HUMAN, 10), 'Läcka anmäld till Finansinspektionen', 'Ett tips om ett kommande bud har anmälts. Marknaden får informationen samtidigt.', 'positiv', c?.id);
    case 'insider:ignorera': return addKarma(w, HUMAN, 2);
    case 'miljo:atgarda': return c ? news(addKarma(patchCo(w, c.id, (x) => ({ ...x, cash: x.cash - 0.01 * x.ttmRevenue })), HUMAN, 10), `${c.name} rapporterar och åtgärdar utsläpp`, 'Bolaget tar fullt ansvar och sanerar området.', 'neutral', c.id) : w;
    case 'miljo:tysta': {
      w = addKarma(w, HUMAN, -25);
      if (c && caught(0.4)) { w = crash(patchCo(w, c.id, (x) => ({ ...x, cash: x.cash - 0.05 * capLocal(x) })), c.id, 0.8); w = probe(`miljöbrott vid ${c.name}`, 'Ett mörkat utsläpp har avslöjats. Bolaget döms till höga böter och aktien rasar.'); }
      return w;
    }
    case 'nedlaggning:flytta': return c ? news(addKarma(patchCo(w, c.id, (x) => ({ ...x, restructuring: x.restructuring ?? { marginGain: 0.01, startsDay: w.day + 126 } })), HUMAN, -10), `${c.name} lägger ned fabrik`, '600 anställda förlorar jobbet när produktionen flyttas utomlands.', 'negativ', c.id) : w;
    case 'nedlaggning:behall': return addKarma(w, HUMAN, 5);
    case 'muta:betala': {
      if (c) w = patchCo(w, c.id, (x) => ({ ...x, ttmRevenue: x.ttmRevenue * 1.03, revenue: x.revenue * 1.03 }));
      w = addKarma(w, HUMAN, -35);
      if (c && caught(0.6)) {
        w = crash(patchCo(w, c.id, (x) => ({ ...x, cash: x.cash - 0.1 * capLocal(x) })), c.id, 0.85);
        w = payFine(w, HUMAN, 0.05 * nw);
        w = { ...w, players: w.players.map((p) => (p.id === HUMAN ? { ...p, banUntilDay: w.day + 504 } : p)) };
        w = probe(`åtal för mutbrott i ${c.name}`, 'Huvudägaren döms för grovt mutbrott och får två års näringsförbud.');
      }
      return w;
    }
    case 'muta:avboja': return addKarma(w, HUMAN, 5);
    case 'prospekt:tona': {
      w = addKarma(w, HUMAN, -20);
      if (caught(0.3)) { w = payFine(w, HUMAN, 0.05 * nw); w = probe('vilseledande prospekt', 'Finansinspektionen konstaterar att riskerna dolts för investerarna.'); }
      return w;
    }
    case 'prospekt:arlig': return addKarma(w, HUMAN, 5);
    case 'publicera:publicera': return c ? news(addKarma(crash(w, c.id, 0.92), HUMAN, 10), `${c.name} offentliggör misstankar om penningtvätt`, 'Banken går ut med uppgifterna innan granskningen sänds. Aktien faller men förtroendet för ledningen består.', 'negativ', c.id) : w;
    case 'publicera:vanta': return addHeat(addKarma(w, HUMAN, -20), HUMAN, 25, 'insiderinformation offentliggjordes inte utan dröjsmål');
    case 'greenmail:betala': {
      const by = d.by;
      if (!c || !by) return w;
      const qty = w.accounts.filter((a) => a.ownerId === by).reduce((s, a) => s + a.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((q, p) => q + p.qty, 0), 0);
      if (c.cash < qty * c.price * (1 + GREENMAIL_PREMIUM)) return news(w, `${c.name} har inte råd med återköpet`, 'Kassan räcker inte till att köpa tillbaka posten. Storägaren behåller sina aktier.', 'neutral', c.id);
      w = buyBackStakeAndReconcile(w, c.id, by, GREENMAIL_PREMIUM);
      w = addKarma(w, HUMAN, -20);
      return addHeat(w, HUMAN, GREENMAIL_HEAT, `greenmail till en storägare i ${c.name}`);
    }
    case 'greenmail:vagra': {
      w = addKarma(w, HUMAN, 5);
      const by = d.by;
      const p = by ? w.players.find((x) => x.id === by) : undefined;
      const acc = p?.ai ? w.accounts.find((a) => a.id === p.ai!.accountId) : undefined;
      if (!c || !p || !acc) return w;
      const price = c.price * 1.25;
      const own = acc.positions.filter((x) => x.companyId === c.id && x.qty > 0).reduce((s, x) => s + x.qty, 0);
      if (toSEK((totalShares(c) - own) * price, c.currency, w.macro) > acc.cashSEK || w.offers.some((o) => o.companyId === c.id && o.status === 'öppen')) {
        return news(w, `Greenmail mot ${c.name} avvisat`, `${p.name} krävde att bolaget skulle köpa tillbaka posten, men styrelsen vägrade. ${p.name} har inte råd med ett bud och backar.`, 'neutral', c.id);
      }
      const offer: Offer = { id: `bud${w.nextId}`, bidder: p.id, accountId: acc.id, companyId: c.id, pricePerShare: price, consideration: 'kontant', minAcceptance: 0.5, openDay: w.day, closeDay: w.day + 25, mandatory: false, status: 'öppen' };
      return registerOffer({ ...w, nextId: w.nextId + 1 }, offer);
    }
    default: return w0;
  }
}

/** En gång om året: en motspelare med minst 5 % av kapitalet i ett bolag som en människa styr kräver greenmail. */
export function aiGreenmail(w0: World): World {
  if (w0.day % 252 !== 200) return w0;
  let w = w0;
  const h = holdingsFromAccounts(w.accounts);
  for (const c of w0.companies) {
    if (c.status !== 'listed' || !c.controllerId) continue;
    const owner = ultimateOwner(w, c.controllerId);
    if (!w.players.some((p) => p.id === owner && p.isHuman) || hasOpen(w, owner)) continue;
    const ai = w.players.filter((p) => p.ai).map((p) => ({ p, cap: capitalShare(h, p.id, c) })).filter((x) => x.cap >= GREENMAIL_MIN).sort((a, b) => b.cap - a.cap)[0];
    if (!ai) continue;
    w = push(w, owner, 'greenmail', c);
    const id = w.dilemmas[w.dilemmas.length - 1].id;
    w = { ...w, dilemmas: w.dilemmas.map((x) => (x.id === id ? { ...x, by: ai.p.id, text: x.text.replace('En motspelare', ai.p.name) } : x)) };
  }
  return w;
}

/** Revisorn upptäcker dolda reserver: böter, kursras och sämre karma för kontrollägaren. */
export function discoverReserves(w: World, companyId: string): World {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || !(c.hiddenReserves && c.hiddenReserves > 0)) return w;
  let ww = crash(patchCo(w, c.id, (x) => ({ ...x, cash: x.cash - 0.02 * capLocal(x), hiddenReserves: 0, policy: { ...x.policy, hiddenPct: 0 } })), c.id, 0.85);
  const owner = c.controllerId ? ultimateOwner(w, c.controllerId) : null;
  if (owner) ww = addKarma(ww, owner, -15);
  return news(ww, `Revisorn slår larm i ${c.name}`, `Dolda reserver på ${Math.round(toSEK(c.hiddenReserves, c.currency, w.macro) / 1e6).toLocaleString('sv-SE')} miljoner kronor har upptäckts. Bolaget får böter och aktien faller kraftigt.`, 'negativ', c.id);
}
