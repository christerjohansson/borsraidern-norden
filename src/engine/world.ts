import { APP_NAME } from '../brand';
import type { LegacyWorld, Account, Action, CompanyState, AiPlayer, AiStyle, CompanySeed, GameConfig, MacroState, NewsItem, Offer, PlayerInfo, World } from './types';
import { initCentralBanks, stepCentralBanks } from './centralBank';
import { deferReport, publishReports, reportForDividend } from './reports';
import { checkReverseSplits, checkSplits } from './split';
import { checkLeverageNews } from './rates';
import { stepAgms, nominate, castVote, keepsChair } from './agm';
import { stepAiMergers } from './capital/merger';
import { stepRivals, recordGrudges } from './rivals';
import { stepPress, logRivalAction } from './press';
import { robotAction, stepRobots } from './robot';
import { stepCampaign } from './campaign';
import { stepScenario } from './scenario';
import { stepElections } from './elections';
import { saverBlock, saverSettings, stepSaver } from './saver';
import { formCompany, stepLicenses, licensed, listOwnCompany } from './ownCompanies';
import { hireCeo, setBoard, stepOwnCompanies } from './ownBoard';
import { corpInstrumentTax, isCorporate, FUND_SCHABLON, fundValueSEK } from './holdingInvest';
import { stepAiDistributions } from './capital/restructure';
import { stepHousing } from './housing';
import { initPropertyBook, stepProperty, propertyQuarter } from './property';
import { DAYS_PER_QUARTER, TRADING_DAYS_PER_YEAR } from './types';
import { createRng, restoreRng, hashStr } from './rng';
import { initialMacro, stepMacro } from './macro';
import { initCompany, stepFundamentals, applyQuarter, totalShares, marketCapLocal } from './company';
import { fairValuePerShare, stepPrice } from './pricing';
import { newAccount, placeOrder, portfolioValueSEK, yearEndTax, schablonBase } from './accounts';
import { holdingsFromAccounts, voteShare, capitalShare, checkThresholds } from './ownership';
import { validateOffer, registerOffer, resolveOffer, squeezeOut, settleBankruptcy, seekWhiteKnight } from './takeover';
import { rollEvents } from './events';
import { stepChains } from './chains';
import { stepTips, onHumanTrade } from './contacts';
import { logTrade, seeConcept, ackConcept, reflect, startChallenge, stepChallenges, checkAchievements } from './learning';
import { toggleWatch, addAlert, removeAlert } from './watch';
import { parseOptionKey } from './instruments/options';
import { addHeat, inClosedPeriod, isInsiderOf, stepSupervision, tradingBanned } from './supervision';
import { decide } from './ai';
import { applyCorp, autopilotDecisions, controls } from './corporate';
import { holdingActions, addTaxable } from './holding';
import { controllersOf, ultimateOwner } from './group';
import { toSEK, fromSEK } from './money';
import { ALL_COMPANIES } from '../data/companies';
import { initBonds, initFunds, initBank } from './instruments/init';
import { initStartups, countriesIn } from './capital/init';
import { stepStartups, invest, startupValueSEK } from './capital/startups';
import { settleIpos, subscribe } from './capital/ipo';
import { rightsIssueWorld } from './capital/emission';
import { lboLoanFor, settleLboLoans } from './capital/lbo';
import { openCaseIfNeeded, stepAntitrust } from './capital/antitrust';
import { payCeos } from './capital/ceo';
import { applyChoice, rollDilemmas, discoverReserves, karmaOf, expireDilemmas, aiGreenmail } from './capital/ethics';
import { HUMAN_ID, actorOf, emptyLearning, humans, isHuman, isMultiplayer, learningOf, withLearning } from './humans';
import { PHYSICAL, physicalSEK } from './instruments/crypto';
import { settleBonds, creditSpread, convertBond, autoCallBonds, initCompanyBonds } from './instruments/bonds';
import { markToMarket } from './instruments/futures';
import { settleSwaps } from './instruments/swaps';
import { strategyLegs } from './instruments/strategies';
import { dirtyTrick, rumourTradeCheck, stepDirty } from './dirty';
import { stepFunds, startFund, fundTrade } from './instruments/funds';
import { applyBankQuarter, paysDividend, defaultLender, stepSolvency } from './instruments/banks';
import { tradeDeriv, settleExpiries, accountMargin, forceLiquidateAll, derivMarketValueSEK, OPTION_CONTRACT } from './instruments/trading';
import { RULES, SE_PERSONAL_TAX } from '../data/rules';
import { PERSONAS, personaById, type Persona } from '../data/personas';

export { HUMAN_ID } from './humans';
const MAX_HISTORY = 2520;
const MAX_NEWS = 500;
const MANDATORY_DEADLINE = 20; // fyra veckor
const DIFFICULTY = { lätt: { cap: 0.5, aggr: 0.3 }, normal: { cap: 1, aggr: 0.6 }, svår: { cap: 3, aggr: 1 } };

const pushCap = <T>(arr: T[], items: T[], cap: number) => { const out = arr.concat(items); return out.length > cap ? out.slice(out.length - cap) : out; };

/** Tomma fält som tillkom i världsversion 5. */
export function emptyV5(): Pick<LegacyWorld, 'chains' | 'tips' | 'humanTrades' | 'humanHistory' | 'reflections' | 'concepts' | 'achievements' | 'challenges' | 'watchlist' | 'alerts'> {
  return { chains: [], tips: [], humanTrades: [], humanHistory: [], reflections: [], concepts: { seen: [], pending: [] }, achievements: [], challenges: [], watchlist: [], alerts: [] };
}

export function emptyV6(m: MacroState, day: number): Pick<LegacyWorld, 'centralBanks' | 'rumours' | 'lawsuits' | 'shortReports'> {
  return { centralBanks: initCentralBanks(m, day), rumours: [], lawsuits: [], shortReports: [] };
}

/** En mänsklig spelare i en ny värld. */
export interface HumanSeat { id: string; name: string; color: string }

export function createWorld(cfg: GameConfig, seeds: CompanySeed[] = ALL_COMPANIES, seats?: HumanSeat[], personaPool?: Persona[]): World {
  const rng = createRng(cfg.seed);
  const hs = seats?.length ? seats : cfg.hotseat ? cfg.hotseat.seats : [{ id: HUMAN_ID, name: cfg.playerName || 'Du', color: '#f6ad55' }];
  const players: PlayerInfo[] = hs.map((h) => ({ id: h.id, name: h.name, isHuman: true, color: h.color, karma: 0, heat: 0, heatStage: 0, learning: emptyLearning() }));
  const accounts: Account[] = hs.flatMap((h) => [newAccount(`${h.id}-af`, h.id, 'AF', cfg.saver ? 0 : cfg.startCapitalSEK), newAccount(`${h.id}-isk`, h.id, 'ISK', cfg.saver ? cfg.startCapitalSEK : 0), newAccount(`${h.id}-kf`, h.id, 'KF', 0)]);
  const d = DIFFICULTY[cfg.aiDifficulty];
  const pool = [...(personaPool ?? []), ...PERSONAS];
  const chosen = (cfg.personas?.length ? cfg.personas : pool.map((p) => p.id)).map((id) => personaById(id, pool)).filter((p): p is Persona => !!p);
  for (let i = 0; i < Math.min(cfg.aiCount, chosen.length); i++) {
    const r = chosen[i];
    const id = `ai${i + 1}`;
    const ai: AiPlayer = { id, name: r.name, style: r.style, accountId: `${id}-af`, aggression: d.aggr, personaId: r.id, risk: r.risk, ethics: r.ethics, sectors: r.sectors, home: r.country, grudge: {} };
    players.push({ id, name: r.name, isHuman: false, color: r.color, ai, karma: 0 });
    accounts.push(newAccount(ai.accountId, id, 'AF', cfg.startCapitalSEK * d.cap * (0.8 + 0.4 * rng.next())));
  }
  const macro = initialMacro();
  const companies = seeds.map(initCompany).map((c) => { const bank = initBank(c); return bank ? { ...c, bank } : c; })
    .map((c) => { const property = initPropertyBook(c, macro, 0); return property ? { ...c, property } : c; });
  const lender = defaultLender({ companies });
  for (let i = 0; i < accounts.length; i++) if (accounts[i].type === 'AF' && lender) accounts[i] = { ...accounts[i], lenderId: lender };
  const w: World = {
    version: 7, day: 0, config: cfg, rngState: rng.state(), macro, companies, holdings: [], accounts, players,
    offers: [], news: [{ day: 0, title: `Välkommen till ${APP_NAME}`, body: 'Simulering i utbildningssyfte. Allt som händer efter start är påhittat och är inte investeringsråd.', tone: 'neutral' }],
    status: 'pågår', continuedAfterGoal: false, pendingMandatory: [], filledToday: {}, flowToday: {}, indexHistory: [], nextId: 1,
    bonds: [...initBonds(macro), ...initCompanyBonds(companies, macro)], funds: initFunds(companies, macro),
    startups: initStartups(cfg.seed, countriesIn(companies)), ipos: [], antitrustCases: [], dilemmas: [],
    chains: [], centralBanks: initCentralBanks(macro, 0),
    ...(cfg.hotseat ? { hotseat: { active: hs[0].id, round: 0 } } : {}),
    ...(cfg.saver ? { saverState: { depositedSEK: cfg.startCapitalSEK } } : {}),
  };
  const iv = indexValue(w);
  return { ...w, indexHistory: [iv], indexBase: iv };
}

/** En människa som ansluter till ett pågående spel får egna konton med samma startkapital. */
export function addHuman(w: World, seat: HumanSeat): World {
  if (w.players.some((p) => p.id === seat.id)) return w;
  const lender = defaultLender({ companies: w.companies });
  const af = newAccount(`${seat.id}-af`, seat.id, 'AF', w.config.startCapitalSEK);
  return {
    ...w,
    // En pågående kris mäts från det kapital den nya spelaren börjar med.
    chains: (w.chains ?? []).map((c) => (c.done ? c : { ...c, worthStartBy: { ...(c.worthStartBy ?? {}), [seat.id]: w.config.startCapitalSEK } })),
    players: [...w.players, { id: seat.id, name: seat.name, isHuman: true, color: seat.color, karma: 0, heat: 0, heatStage: 0, learning: emptyLearning() }],
    accounts: [...w.accounts, lender ? { ...af, lenderId: lender } : af, newAccount(`${seat.id}-isk`, seat.id, 'ISK', 0), newAccount(`${seat.id}-kf`, seat.id, 'KF', 0)],
  };
}

/**
 * Kedjat index: dagens förändring mäts på bolag som var noterade både igår och idag, med dagens antal aktier.
 * Nya noteringar, emissioner och återköp flyttar därför inte indexet.
 */
export function nextIndexValue(w: World, prev: number): number {
  let num = 0, den = 0;
  for (const c of w.companies) {
    if (c.status !== 'listed' || c.history.length < 2) continue;
    const sh = totalShares(c), fx = toSEK(1, c.currency, w.macro);
    num += sh * c.history[c.history.length - 1] * fx;
    den += sh * c.history[c.history.length - 2] * fx;
  }
  return den > 0 ? prev * (num / den) : prev;
}

function indexValue(w: World): number {
  return w.companies.filter((c) => c.status === 'listed').reduce((s, c) => s + toSEK(marketCapLocal(c), c.currency, w.macro), 0);
}

export function netWorthSEK(w: World, owner: string): number {
  return w.accounts.filter((a) => a.ownerId === owner).reduce((s, a) => s + portfolioValueSEK(a, w.companies, w.macro) + derivMarketValueSEK(w, a), 0) + startupValueSEK(w, owner);
}

/** Andel av total börsvärde (noterade + uppköpta, ej konkursade) som ägaren kontrollerar. */
export function controlledMarketCapShare(w: World, owner: string): number {
  const ctrl = controllersOf(w);
  let mine = 0, total = 0;
  for (const c of w.companies) {
    if (c.status === 'bankrupt') continue;
    const v = toSEK(marketCapLocal(c), c.currency, w.macro);
    total += v;
    if (ctrl[c.id] === owner) mine += v;
  }
  return total > 0 ? mine / total : 0;
}

const news = (w: World, item: Omit<NewsItem, 'day'>): World => ({ ...w, news: pushCap(w.news, [{ day: w.day, ...item }], MAX_NEWS) });

/** Röstandel för den part (spelare/AI) som slutligen står bakom `owner`, inklusive koncernbolag. */
export function partyVotes(w: World, owner: string, c: CompanyState): number {
  return voteShare(holdingsFromAccounts(w.accounts), ultimateOwner(w, owner), c, controllersOf(w));
}

/** Uppdatera kontrollägare och regelhändelser efter att `trader` ändrat innehav i bolaget. Regler gäller parten bakom (koncern). */
function afterTrade(w: World, trader: string, companyId: string, votesBefore: number, viaOffer = false): World {
  const c = w.companies.find((x) => x.id === companyId)!;
  const h = holdingsFromAccounts(w.accounts);
  const ctrlMap = controllersOf(w);
  const owner = ultimateOwner(w, trader);
  const after = voteShare(h, owner, c, ctrlMap);
  const cap = capitalShare(h, owner, c, ctrlMap);
  const name = w.players.find((p) => p.id === owner)?.name ?? owner;
  let ww = w;
  if (isHuman(w, owner) && after >= 0.25 && after > votesBefore) ww = seeConcept(ww, 'budplikt', owner);
  for (const ev of checkThresholds(votesBefore, after, cap, c.country, owner, companyId)) {
    if (isHuman(w, owner) && ev.kind === 'flagga') ww = seeConcept(ww, 'flaggning', owner);
    if (ev.kind === 'flagga') ww = news(ww, { title: `Flaggning: ${name} i ${c.name}`, body: `${name} har ${after > votesBefore ? 'passerat' : 'gått under'} ${(ev.threshold * 100).toFixed(ev.threshold % 0.05 === 0 ? 0 : 1)} % och äger nu ${(after * 100).toFixed(1)} % av rösterna.`, companyId, tone: 'regel' });
    // Passeras gränsen genom ett offentligt bud på alla aktier uppstår ingen ny budplikt.
    if (ev.kind === 'budplikt' && !viaOffer && !ww.offers.some((o) => ultimateOwner(ww, o.bidder) === owner && o.companyId === companyId && o.status === 'öppen')) {
      ww = { ...ww, pendingMandatory: [...ww.pendingMandatory.filter((p) => !(p.owner === owner && p.companyId === companyId)), { owner, companyId, deadline: ww.day + MANDATORY_DEADLINE + (ww.config.hotseat?.turnDays ?? 0) }] };
      ww = news(ww, { title: `Budplikt uppstår för ${name} i ${c.name}`, body: `Röstandelen ${(after * 100).toFixed(1)} % passerar ${(ev.threshold * 100).toFixed(1)} %. Enligt reglerna i ${RULES[c.country].tillsyn.split(' ')[0] === 'Finansinspektionen' ? 'Sverige' : c.country} måste ett bud på resterande aktier läggas inom fyra veckor, eller innehavet säljas ned under gränsen.`, companyId, tone: 'regel' });
    }
    if (ev.kind === 'tvangsinlosen_ratt') ww = news(ww, { title: `${name} kan påkalla tvångsinlösen i ${c.name}`, body: 'Över 90 % av aktierna och rösterna – resterande aktier kan lösas in.', companyId, tone: 'regel' });
  }
  // Budplikten upphör om innehavet säljs ned under gränsen.
  const firstT = RULES[c.country].mandatoryBidThresholds[0];
  if (after < firstT) ww = { ...ww, pendingMandatory: ww.pendingMandatory.filter((p) => !(p.owner === owner && p.companyId === companyId)) };
  const direct = trader !== owner ? voteShare(h, trader, c, {}) : after;
  // En ordförande vald på stämman behåller kontrollen så länge innehavet är minst 20 % av rösterna.
  const chairKeeps = keepsChair(ww, c, owner, after);
  const ctrl = direct > 0.5 ? trader : after > 0.5 ? owner : chairKeeps ? c.controllerId : c.controllerId && ultimateOwner(ww, c.controllerId) === owner ? null : c.controllerId;
  const chairGone = !!c.chairId && ultimateOwner(ww, c.chairId) === owner && !chairKeeps && after <= 0.5;
  const otherTook = !!c.chairId && !!ctrl && ultimateOwner(ww, ctrl) !== ultimateOwner(ww, c.chairId);
  if (ctrl !== c.controllerId || chairGone || otherTook) ww = { ...ww, companies: ww.companies.map((x) => (x.id === companyId ? { ...x, controllerId: ctrl, ...(chairGone || otherTook ? { chairId: null } : {}) } : x)) };
  return ww;
}

/** Bolagskonton: innehav blir näringsbetingade när parten har minst 10 % av rösterna (kvarstår tills posten stängs). */
function markNaring(w: World, accountId: string, c: CompanyState): World {
  const acc = w.accounts.find((x) => x.id === accountId)!;
  if (acc.type !== 'HOLDING' && acc.type !== 'BOLAG') return w;
  if (partyVotes(w, acc.ownerId, c) < 0.1) return w;
  return { ...w, accounts: w.accounts.map((x) => (x.id === accountId ? { ...x, positions: x.positions.map((p) => (p.companyId === c.id && p.qty > 0 ? { ...p, naring: true } : p)) } : x)) };
}

export function applyAction(w: World, a: Action): { world: World; error?: string } {
  const blocked = saverBlock(w, a);
  if (blocked) return { world: w, error: blocked };
  const r = applyActionCore(w, a);
  // Sparläget lånar aldrig: en affär som skulle kräva lån stoppas.
  if (w.config.saver && !r.error && r.world.accounts.some((x) => x.loanSEK > (w.accounts.find((y) => y.id === x.id)?.loanSEK ?? 0))) return { world: w, error: 'I sparläget kan du inte låna. Kassan räcker inte till affären.' };
  return r;
}

function applyActionCore(w: World, a: Action): { world: World; error?: string } {
  switch (a.type) {
    case 'order': {
      const acc = w.accounts.find((x) => x.id === a.accountId);
      const c = w.companies.find((x) => x.id === a.companyId);
      if (!acc || !c) return { world: w, error: 'Okänt konto eller bolag.' };
      if (acc.type === 'BOLAG') {
        if (a.qty < 0 && (acc.positions.find((p) => p.companyId === c.id && p.cls === a.cls)?.qty ?? 0) + a.qty < 0)
          return { world: w, error: 'Ett bolags investeringskonto får inte blanka.' };
        // Ett bolag får inte förvärva aktier i sig självt eller i ett moderbolag (jfr ABL 19 kap.).
        let cur: string | null = acc.ownerId;
        for (let i = 0; cur && cur.startsWith('company:') && i < 10; i++) {
          if (cur === `company:${c.id}`) return { world: w, error: 'Ett bolag får inte köpa egna aktier via investeringskontot eller aktier i sitt moderbolag. Använd återköp i styrelserummet.' };
          const parent: string | null = w.companies.find((x) => `company:${x.id}` === cur)?.controllerId ?? null;
          cur = parent;
        }
      }
      if (tradingBanned(w, ultimateOwner(w, acc.ownerId))) return { world: w, error: 'Du har handelsförbud från Finansinspektionen och kan inte lägga nya order just nu.' };
      const before = partyVotes(w, acc.ownerId, c);
      const { acc: acc2, result, flow } = placeOrder(acc, c, a.cls, a.qty, w.macro, w.filledToday[c.id] ?? 0);
      if (!result.ok) return { world: w, error: result.error };
      const prevQty = acc.positions.find((p) => p.companyId === c.id && p.cls === a.cls)?.qty ?? 0;
      const newQty = acc2.positions.find((p) => p.companyId === c.id && p.cls === a.cls)?.qty ?? 0;
      if (newQty < 0 && newQty < prevQty && accountMargin(w, acc2).call)
        return { world: w, error: 'Otillräcklig säkerhet för blankningen. Minska antalet eller sätt in mer pengar.' };
      const oldPos = acc.positions.find((p) => p.companyId === c.id && p.cls === a.cls);
      const acc3 = addTaxable(acc2, c.id, acc2.realizedGainsYTD - acc.realizedGainsYTD, oldPos?.naring);
      let ww: World = {
        ...w,
        accounts: w.accounts.map((x) => (x.id === acc.id ? acc3 : x)),
        filledToday: { ...w.filledToday, [c.id]: (w.filledToday[c.id] ?? 0) + Math.abs(flow) },
        flowToday: { ...w.flowToday, [c.id]: (w.flowToday[c.id] ?? 0) + flow },
      };
      if (result.filledQty > 0) {
        const hp = c.highestPaid[acc.ownerId];
        const fresh = !hp || w.day - hp.day > 126 || result.avgPrice > hp.price;
        if (fresh) ww = { ...ww, companies: ww.companies.map((x) => (x.id === c.id ? { ...x, highestPaid: { ...x.highestPaid, [acc.ownerId]: { price: Math.max(result.avgPrice, hp && w.day - hp.day <= 126 ? hp.price : 0), day: w.day } } } : x)) };
      }
      // Blankningsrapportering
      const pos = acc2.positions.find((p) => p.companyId === c.id && p.cls === a.cls);
      const shortShare = pos && pos.qty < 0 ? -pos.qty / totalShares(c) : 0;
      if (shortShare >= RULES[c.country].shortReportThreshold && (!acc.positions.find((p) => p.companyId === c.id && p.cls === a.cls && -p.qty / totalShares(c) >= RULES[c.country].shortReportThreshold))) {
        const name = w.players.find((p) => p.id === acc.ownerId)?.name ?? acc.ownerId;
        ww = news(ww, { title: `Blankningsrapport: ${name} i ${c.name}`, body: `Nettoblankning ${(shortShare * 100).toFixed(2)} % av aktiekapitalet rapporteras till tillsynsmyndigheten.`, companyId: c.id, tone: 'regel' });
      }
      ww = markNaring(ww, acc.id, c);
      // Anskaffningsvärdet lagras i SEK; affärsloggen jämför i bolagets valuta.
      const party = ultimateOwner(ww, acc.ownerId);
      if (isHuman(ww, party) && result.filledQty !== 0) ww = onHumanOrder(ww, party, c.id, Math.sign(a.qty) * Math.abs(result.filledQty), result.avgPrice, oldPos ? fromSEK(oldPos.avgCost, c.currency, w.macro) : result.avgPrice, newQty);
      return { world: afterTrade(ww, acc.ownerId, c.id, before) };
    }
    case 'offer': {
      const party = ultimateOwner(w, a.offer.bidder);
      const pending = w.pendingMandatory.some((p) => p.owner === party && p.companyId === a.offer.companyId);
      const mandatory = a.offer.mandatory ?? pending;
      const dur = Math.min(50, Math.max(15, a.offer.durationDays ?? 20));
      const o: Offer = {
        id: `bud${w.nextId}`, bidder: a.offer.bidder, accountId: a.offer.accountId, companyId: a.offer.companyId, pricePerShare: a.offer.pricePerShare,
        consideration: a.offer.consideration, minAcceptance: mandatory ? 0 : a.offer.minAcceptance, openDay: w.day, closeDay: w.day + dur, mandatory, status: 'öppen',
        ...(a.offer.financing === 'lbo' ? { financing: 'lbo' as const } : {}),
      };
      let wf = w;
      if (o.financing === 'lbo') {
        if (!w.companies.some((x) => x.id === o.companyId && x.status === 'listed') || !w.accounts.some((x) => x.id === o.accountId && x.ownerId === o.bidder)) return { world: w, error: validateOffer(o, w) ?? 'Ogiltigt bud.' };
        const l = lboLoanFor(w, o.accountId, o.companyId, o.pricePerShare);
        if (l.error) return { world: w, error: l.error };
        o.lboLoanSEK = l.loanSEK;
        wf = { ...w, accounts: w.accounts.map((x) => (x.id === o.accountId ? { ...x, acquisitionLoanSEK: (x.acquisitionLoanSEK ?? 0) + l.loanSEK, cashSEK: x.cashSEK + l.loanSEK } : x)) };
      }
      const err = validateOffer(o, wf);
      if (err) return { world: w, error: err };
      return { world: { ...registerOffer({ ...wf, nextId: w.nextId + 1 }, o), pendingMandatory: w.pendingMandatory.filter((p) => !(p.owner === party && p.companyId === o.companyId)) } };
    }
    case 'agmNominate': return nominate(w, actorOf(a), a.companyId, a.on);
    case 'agmVote': return castVote(w, actorOf(a), a.companyId, a.yes);
    case 'withdraw': {
      const o = w.offers.find((x) => x.id === a.offerId);
      if (!o || o.status !== 'öppen') return { world: w, error: 'Budet är inte öppet.' };
      if (o.mandatory) return { world: w, error: 'Ett budpliktsbud kan inte återkallas.' };
      return { world: { ...w, offers: w.offers.map((x) => (x.id === o.id ? { ...x, status: 'återkallad' as const } : x)) } };
    }
    case 'borrow': {
      const acc = w.accounts.find((x) => x.id === a.accountId);
      if (!acc) return { world: w, error: 'Okänt konto.' };
      if (acc.type === 'ISK' || acc.type === 'KF') return { world: w, error: 'Belåning sker på AF-kontot i den här versionen.' };
      if (acc.loanRefused) return { world: w, error: 'Banken vägrar låna ut till dig.' };
      if (karmaOf(w, ultimateOwner(w, acc.ownerId)) < -50) return { world: w, error: 'Banken vill inte låna ut till dig efter skandalerna.' };
      if (!(a.amountSEK > 0)) return { world: w, error: 'Ange ett positivt belopp.' };
      const ms = accountMargin(w, acc);
      const room = ms.allowed - ms.netDebt;
      if (a.amountSEK > room) return { world: w, error: `Belåningsutrymmet räcker inte. Du kan låna högst ${Math.max(0, Math.floor(room)).toLocaleString('sv-SE')} kr.` };
      return { world: { ...w, accounts: w.accounts.map((x) => (x.id === acc.id ? { ...x, loanSEK: x.loanSEK + a.amountSEK, cashSEK: x.cashSEK + a.amountSEK } : x)) } };
    }
    case 'repayLoan': {
      const acc = w.accounts.find((x) => x.id === a.accountId);
      if (!acc) return { world: w, error: 'Okänt konto.' };
      const amt = Math.min(a.amountSEK, acc.loanSEK, acc.cashSEK);
      if (!(amt > 0)) return { world: w, error: 'Inget att återbetala eller ingen kassa.' };
      return { world: { ...w, accounts: w.accounts.map((x) => (x.id === acc.id ? { ...x, loanSEK: x.loanSEK - amt, cashSEK: x.cashSEK - amt } : x)) } };
    }
    case 'transfer': {
      const from = w.accounts.find((x) => x.id === a.fromAccountId), to = w.accounts.find((x) => x.id === a.toAccountId);
      if (!from || !to || from.ownerId !== to.ownerId) return { world: w, error: 'Överföring kan bara ske mellan egna konton.' };
      if ([from.type, to.type].some((t) => t === 'HOLDING' || t === 'BOLAG')) return { world: w, error: 'Pengar till och från bolag flyttas med tillskott, utdelning eller investeringskontot – inte med överföring.' };
      if (!(a.amountSEK > 0) || a.amountSEK > from.cashSEK) return { world: w, error: 'Otillräcklig kassa för överföringen.' };
      const moved = { ...w, accounts: w.accounts.map((x) => (x.id === from.id ? { ...x, cashSEK: x.cashSEK - a.amountSEK } : x.id === to.id ? { ...x, cashSEK: x.cashSEK + a.amountSEK } : x)) };
      return { world: isHuman(w, to.ownerId) && (to.type === 'ISK' || to.type === 'KF') ? seeConcept(moved, 'isk-kf', to.ownerId) : moved };
    }
    case 'corp': {
      if (a.op.kind !== 'buyback') return applyCorp(w, a.actor, a.companyId, a.op);
      // Återköp minskar antalet aktier: alla ägares andelar räknas om (flaggning, budplikt, kontroll).
      const c = w.companies.find((x) => x.id === a.companyId);
      const owners = c ? [...new Set(w.accounts.filter((x) => x.positions.some((p) => p.companyId === c.id && p.qty > 0)).map((x) => ultimateOwner(w, x.ownerId)))] : [];
      const before = new Map(owners.map((o) => [o, partyVotes(w, o, c!)]));
      const r = applyCorp(w, a.actor, a.companyId, a.op);
      if (r.error || !c) return r;
      let ww = r.world;
      for (const o of owners) ww = afterTrade(ww, o, c.id, before.get(o)!);
      return { world: ww };
    }
    case 'deriv': {
      const acc = w.accounts.find((x) => x.id === a.accountId);
      const owner = acc ? ultimateOwner(w, acc.ownerId) : '';
      if (acc && tradingBanned(w, owner)) return { world: w, error: 'Du har handelsförbud från Finansinspektionen och kan inte handla just nu.' };
      const r = tradeDeriv(w, a.accountId, a.key, a.qty);
      const opt = parseOptionKey(a.key);
      // Optioner på ett bolag i ett insidertips riktning räknas som insiderhandel.
      if (!r.error && isHuman(w, owner) && opt) return { world: humanTipCheck(r.world, owner, opt.underlying, (opt.call ? 1 : -1) * Math.sign(a.qty)) };
      return r;
    }
    case 'strategy': {
      const legs = strategyLegs(w, a.underlying, a.kind, a.expiryDay, a.qty);
      if ('error' in legs) return { world: w, error: legs.error };
      const acc = w.accounts.find((x) => x.id === a.accountId);
      if (!acc) return { world: w, error: 'Okänt konto.' };
      if (a.kind === 'tackt-kop') {
        const own = acc.positions.filter((p) => p.companyId === a.underlying && p.qty > 0).reduce((s, p) => s + p.qty, 0);
        if (own < OPTION_CONTRACT * a.qty) return { world: w, error: `En täckt köpoption kräver 100 aktier per kontrakt (${OPTION_CONTRACT * a.qty} st) på samma konto.` };
      }
      // Alla ben eller inga: vid fel returneras den ursprungliga världen.
      let ww = w;
      for (let i = 0; i < legs.length; i++) {
        const r = applyAction(ww, { type: 'deriv', accountId: a.accountId, key: legs[i].key, qty: legs[i].qty, ...(a.actor ? { actor: a.actor } : {}) });
        if (r.error) return { world: w, error: `Ben ${i + 1}: ${r.error}` };
        ww = r.world;
      }
      return { world: ww };
    }
    case 'startFund':
      return startFund(w, a.owner ?? actorOf(a), a.name, a.seedSEK);
    case 'dilemma': {
      const d = w.dilemmas.find((x) => x.id === a.id);
      if (!d) return { world: w, error: 'Dilemmat finns inte längre.' };
      if ((d.owner ?? HUMAN_ID) !== actorOf(a)) return { world: w, error: 'Dilemmat gäller en annan spelare.' };
      if (!d.options.some((o) => o.id === a.choice)) return { world: w, error: 'Okänt val.' };
      return { world: applyChoice(w, a.id, a.choice) };
    }
    case 'subscribe': {
      const acc = w.accounts.find((x) => x.id === a.accountId);
      if (acc && tradingBanned(w, ultimateOwner(w, acc.ownerId))) return { world: w, error: 'Du har handelsförbud från Finansinspektionen och kan inte teckna aktier just nu.' };
      return subscribe(w, a.ipoId, a.accountId, a.qty);
    }
    case 'invest':
      return invest(w, a.owner ?? actorOf(a), a.startupId, a.amountSEK);
    case 'fundTrade': {
      const owner = a.owner ?? actorOf(a);
      if (tradingBanned(w, owner)) return { world: w, error: 'Du har handelsförbud från Finansinspektionen och kan inte handla i fonden just nu.' };
      const r = fundTrade(w, owner, a.fundId, a.companyId, a.cls, a.qty);
      return !r.error && isHuman(w, owner) ? { world: humanTipCheck(r.world, owner, a.companyId, Math.sign(a.qty)) } : r;
    }
    case 'robot': return robotAction(w, a);
    case 'formCompany': return formCompany(w, a);
    case 'saverSettings': return saverSettings(w, a);
    case 'listOwnCompany': return listOwnCompany(w, a);
    case 'hireCeo': return hireCeo(w, a);
    case 'setBoard': return setBoard(w, a);
    case 'foundHolding':
    case 'holdingContribution':
    case 'holdingDividend':
      return holdingActions(w, a, actorOf(a));
    case 'squeezeOut': {
      const c = w.companies.find((x) => x.id === a.companyId);
      if (!c || c.status !== 'listed') return { world: w, error: 'Bolaget är inte noterat.' };
      const h = holdingsFromAccounts(w.accounts);
      const ctrl = controllersOf(w);
      const sq = RULES[c.country].squeezeOutThreshold;
      if (!(voteShare(h, a.owner, c, ctrl) > sq && capitalShare(h, a.owner, c, ctrl) > sq)) return { world: w, error: 'Tvångsinlösen kräver mer än 90 % av både aktier och röster.' };
      const acc = w.accounts.find((x) => x.ownerId === a.owner && x.positions.some((p) => p.companyId === c.id));
      // Koncernens konton (bolag som ägaren kontrollerar) behåller sina aktier.
      const group = w.accounts.filter((x) => x.id !== acc?.id && x.ownerId !== a.owner && ultimateOwner(w, x.ownerId) === a.owner).map((x) => x.id);
      return { world: squeezeOut(w, a.owner, c.id, c.price, acc?.id, group) };
    }
    default:
      return v5Action(w, a);
  }
}

/** Efter en mänsklig order: stängd period, tips, affärslogg och begrepp. */
function onHumanOrder(w0: World, who: string, companyId: string, qty: number, price: number, avgCost: number, newQty: number): World {
  let w = w0;
  const c = w.companies.find((x) => x.id === companyId)!;
  if (inClosedPeriod(w.day) && isInsiderOf(w, who, c)) w = seeConcept(addHeat(w, who, 8, `handel i ${c.name} under stängd period före rapporten`), 'stangd-period', who);
  w = humanTipCheck(w, who, companyId, qty);
  w = rumourTradeCheck(w, companyId, who);
  if (newQty < 0) w = seeConcept(w, 'blankning', who);
  return logTrade(w, companyId, qty, price, avgCost, who);
}

/** Insidertips: handel i tipsets riktning höjer tillsynsmätaren och visar begreppet. */
function humanTipCheck(w0: World, who: string, companyId: string, dir: number): World {
  const heatBefore = w0.players.find((p) => p.id === who)?.heat ?? 0;
  const w = onHumanTrade(w0, companyId, dir, who);
  return (w.players.find((p) => p.id === who)?.heat ?? 0) > heatBefore ? seeConcept(w, 'insider', who) : w;
}

/** Åtgärder från etapp 6 (lärande, bevakning, utmaningar). */
function v5Action(w: World, a: Action): { world: World; error?: string } {
  const who = actorOf(a);
  switch (a.type) {
    case 'reflect': return reflect(w, a.id, a.answers, who);
    case 'ackConcept': return { world: ackConcept(w, a.id, who) };
    case 'startChallenge': return startChallenge(w, a.id, who);
    case 'watch': return toggleWatch(w, a.companyId, a.on, who);
    case 'alert': return addAlert(w, a.companyId, a.kind, a.price, who);
    case 'removeAlert': return removeAlert(w, a.id, who);
    case 'convert': {
      const acc = w.accounts.find((x) => x.id === a.accountId);
      if (acc && tradingBanned(w, ultimateOwner(w, acc.ownerId))) return { world: w, error: 'Du har handelsförbud från Finansinspektionen och kan inte konvertera just nu.' };
      return convertBond(w, a.accountId, a.bondId, a.qty);
    }
    case 'dirty': return dirtyTrick(w, a, who);
    default: return { world: w, error: `Åtgärden ${a.type} stöds inte.` };
  }
}

function settleMandatory(w: World): World {
  let ww = w;
  for (const p of w.pendingMandatory.filter((x) => x.deadline <= w.day)) {
    const c = ww.companies.find((x) => x.id === p.companyId)!;
    ww = { ...ww, pendingMandatory: ww.pendingMandatory.filter((x) => x !== p) };
    if (c.status !== 'listed') continue;
    // Alla konton parten styr: egna konton och koncernbolagens investeringskonton.
    const partyAccounts = ww.accounts.filter((a) => ultimateOwner(ww, a.ownerId) === p.owner && a.type !== 'ISK' && a.type !== 'KF');
    const hp = c.highestPaid[p.owner];
    const price = Math.max(c.price, ...partyAccounts.map((a) => { const h = c.highestPaid[a.ownerId]; return h && ww.day - h.day <= 126 ? h.price : 0; }), hp && ww.day - hp.day <= 126 ? hp.price : 0);
    let done = false;
    for (const acc of [...partyAccounts].sort((x, y) => y.cashSEK - x.cashSEK)) {
      const r = applyAction(ww, { type: 'offer', offer: { bidder: acc.ownerId, accountId: acc.id, companyId: c.id, pricePerShare: price, consideration: 'kontant', minAcceptance: 0, mandatory: true, durationDays: 20 } });
      if (!r.error) { ww = news(r.world, { title: `Tillsynen tvingar fram budpliktsbud i ${c.name}`, body: 'Fristen gick ut. Ett budpliktsbud har lagts automatiskt till lägsta tillåtna pris.', companyId: c.id, tone: 'regel' }); done = true; break; }
    }
    if (done) continue;
    // Saknas finansiering: tvångsförsäljning under gränsen i alla partens konton + vite.
    const t = RULES[c.country].mandatoryBidThresholds[0] - 0.005;
    const v = partyVotes(ww, p.owner, c);
    const keep = v > 0 ? Math.max(0, t / v) : 1;
    const pxSEK = toSEK(c.price * 0.95, c.currency, ww.macro);
    ww = { ...ww, accounts: ww.accounts.map((a) => {
      if (!partyAccounts.some((x) => x.id === a.id)) return a;
      let a2 = a;
      for (const pos of a.positions.filter((x) => x.companyId === c.id && x.qty > 0)) {
        const sell = Math.min(pos.qty, Math.ceil(pos.qty * (1 - keep)));
        a2 = { ...a2, cashSEK: a2.cashSEK + sell * pxSEK, realizedGainsYTD: a2.realizedGainsYTD + sell * (pxSEK - pos.avgCost), positions: a2.positions.map((x) => (x.companyId === pos.companyId && x.cls === pos.cls ? { ...x, qty: x.qty - sell } : x)).filter((x) => x.qty !== 0) };
      }
      return a2;
    }) };
    const payer = ww.accounts.find((a) => a.ownerId === p.owner && a.type === 'AF') ?? ww.accounts.find((a) => partyAccounts.some((x) => x.id === a.id));
    if (payer) ww = { ...ww, accounts: ww.accounts.map((a) => (a.id === payer.id ? { ...a, cashSEK: a.cashSEK - 1_000_000 } : a)) };
    ww = news(ww, { title: `Vite för brott mot budplikt i ${c.name}`, body: `${RULES[c.country].tillsyn} dömer ut vite på 1 000 000 kr och aktier har tvångssålts under gränsen.`, companyId: c.id, tone: 'regel' });
    ww = addHeat(ww, p.owner, 15, `brott mot budplikten i ${c.name}`);
  }
  return ww;
}

/** En börsdag. */
export function stepDay(w0: World): World {
  if (w0.status !== 'pågår') return w0;
  const rng = restoreRng(w0.rngState);
  const m1 = stepMacro(w0.macro, rng, !!w0.centralBanks);
  let w: World = { ...w0, day: w0.day + 1, macro: w0.version >= 6 ? stepHousing(m1, w0.day + 1) : m1 };
  w = stepCentralBanks(w);
  {
    const ld = w.centralBanks?.find((b) => b.country === 'SE')?.lastDecision;
    if (ld && ld.day === w.day && ld.surprise !== 0) for (const h of humans(w)) if (learningOf(w, h.id).trades.length > 0) w = seeConcept(w, 'rantebesked', h.id);
  }
  const ev = rollEvents(w, rng);
  w = { ...ev.world, news: pushCap(ev.world.news, ev.news, MAX_NEWS) };

  // AI-beslut fattas på gårdagens kurser och påverkar dagens orderflöde.
  for (const p of w.players) {
    if (!p.ai) continue;
    for (const act of decide(p.ai, w, rng)) {
      const r = applyAction(w, act);
      if (!r.error) w = logRivalAction(r.world, p.id, act, w);
    }
  }

  const quarter = w.day % DAYS_PER_QUARTER === 0;
  const v6 = w.version >= 6;
  // Räddningsemission: bolag i kris utan mänsklig kontrollägare tar in pengar innan konkurs.
  if (quarter) {
    for (const c of w.companies) {
      if (c.status !== 'listed' || c.distressQuarters < 1 || c.equity >= 0 || c.cash >= 0) continue;
      if (c.controllerId && isHuman(w, ultimateOwner(w, c.controllerId))) continue;
      // Investerare ställer bara upp om emissionen är högst hälften av börsvärdet; annars går bolaget i konkurs.
      const need = -Math.min(c.equity, c.cash) + 0.1 * c.ttmRevenue;
      if (need > 0.5 * totalShares(c) * c.price) continue;
      const r = rightsIssueWorld(w, c.id, need, 0.4, 'Räddningsemission');
      if (!r.error) w = r.world;
    }
  }
  // Skadehändelser för försäkringsbolag (egen slumpström, ändrar inte huvudströmmen).
  const catRoll = quarter ? createRng((w.day * 2246822519) >>> 0).next() : 1;
  const catastrophe = catRoll < 0.12 ? 0.6 + catRoll * 3 : 0;
  const dividendDay = w.day % TRADING_DAYS_PER_YEAR === 84;
  const reports: NewsItem[] = [];
  const bankrupt: string[] = [];
  const companies = w.companies.map((c0) => {
    if (c0.status === 'bankrupt') return c0;
    const spread0 = quarter ? creditSpread(c0) : 0;
    let c = stepFundamentals(c0, w.macro, rng);
    if (c.property) c = stepProperty(c, w.macro);
    if (c.status === 'delisted') {
      // Avnoterade (helägda) bolag värderas löpande mot verkligt värde, utan marknadsbrus.
      const fair = fairValuePerShare(c, w.macro);
      c = { ...c, price: Math.max(0.01, c.price + (fair - c.price) * 0.05) };
    }
    if (c.status === 'listed') {
      const fair = fairValuePerShare(c, w.macro);
      const price = stepPrice(c, fair, w.macro, rng, w.flowToday[c.id] ?? 0);
      const history = c.history.length >= MAX_HISTORY ? c.history.slice(c.history.length - MAX_HISTORY + 1) : c.history.slice();
      history.push(price);
      c = { ...c, price, history };
    }
    if (quarter) {
      if (c.bank && licensed(w, c)) c = applyBankQuarter(c, w.macro, catastrophe);
      const pre = c;
      const q = applyQuarter(c, w.macro, w.day);
      // v6: bokslutet publiceras först på rapportdagen.
      c = v6 ? deferReport(pre, q.company, q.report, w.macro, w.day) : q.company;
      const hp = c.policy.hiddenPct ?? 0;
      if (hp > 0 && c.status !== 'bankrupt') {
        // Dolda reserver: goda kvartal byggs reserven upp, dåliga släpps den; kursreaktionen dämpas.
        const slice = (hp * c.ttmRevenue) / 4;
        const reserve = Math.max(0, (c.hiddenReserves ?? 0) + (q.report.surprise > 0 ? slice : -slice));
        c = { ...c, hiddenReserves: reserve, newsDrift: v6 ? c.newsDrift : c.newsDrift - q.report.surprise * 0.05 * 0.6 };
      }
      if (c.status !== 'bankrupt' && spread0 <= 0.04 && creditSpread(c) > 0.04 && (c.list === 'Large' || c.list === 'Mid'))
        reports.push({ day: w.day, title: `Kreditbetyget sänks för ${c.name}`, body: 'Skuldsättningen har ökat och bolagets obligationer räknas nu som högavkastande.', companyId: c.id, tone: 'negativ' });
      if (c.status === 'bankrupt') bankrupt.push(c.id);
      else if (!v6 && Math.abs(q.report.surprise) > 0.25 && c.list !== 'FirstNorth' && c.list !== 'Growth')
        reports.push({ day: w.day, title: `${c.name}: rapport ${q.report.surprise > 0 ? 'över' : 'under'} förväntan`, body: `Rörelseresultatet blev ${(q.report.ebit / 1e6).toFixed(0)} M${c.currency}, ${Math.abs(q.report.surprise * 100).toFixed(0)} % ${q.report.surprise > 0 ? 'bättre' : 'sämre'} än förra kvartalet.`, companyId: c.id, tone: q.report.surprise > 0 ? 'positiv' : 'negativ' });
    }
    return c;
  });
  w = { ...w, companies, news: pushCap(w.news, reports.slice(0, 5), MAX_NEWS), filledToday: {}, flowToday: {} };
  for (const id of bankrupt) w = settleBankruptcy(w, id);
  if (v6) w = checkSplits(checkReverseSplits(publishReports(w)));
  if (quarter) w = checkLeverageNews(w);
  if (quarter && v6) {
    const pnews: NewsItem[] = [];
    for (const c of w.companies) {
      if (!c.property || c.status === 'bankrupt') continue;
      const r = propertyQuarter(w, c);
      w = r.world;
      pnews.push(...r.news);
    }
    if (pnews.length) w = { ...w, news: pushCap(w.news, pnews.slice(0, 6), MAX_NEWS) };
    for (const h of humans(w)) {
      const mine = (id?: string) => { const c = id ? w.companies.find((x) => x.id === id) : undefined; return !!c && controls(w, h.id, c); };
      if (pnews.some((n) => /bryter mot lånevillkoren/.test(n.title) && mine(n.companyId))) w = seeConcept(w, 'kovenant', h.id);
    }
  }
  if (quarter) {
    // Revisorn kan upptäcka dolda reserver (egen slumpström); låg karma ökar risken.
    for (const c of w.companies) {
      if (!(c.hiddenReserves && c.hiddenReserves > 0)) continue;
      const owner = c.controllerId ? ultimateOwner(w, c.controllerId) : '';
      const p = 0.03 + 0.5 * (c.policy.hiddenPct ?? 0) + Math.max(0, -karmaOf(w, owner)) / 1000;
      if (createRng((w.day * 613 + hashStr(c.id)) >>> 0).next() < p) w = discoverReserves(w, c.id);
    }
  }
  w = aiGreenmail(rollDilemmas(expireDilemmas(w)));
  w = stepElections(stepChains(w));
  w = stepSupervision(w);
  w = stepTips(w);
  w = stepDirty(w);
  w = stepAgms(w);
  w = stepAiMergers(w);
  w = stepPress(stepRivals(w));
  w = stepSaver(stepScenario(stepCampaign(stepRobots(stepSolvency(stepOwnCompanies(stepLicenses(w)))))));
  w = stepAiDistributions(w);

  { const b = w; w = corpInstrumentTax(b, autoCallBonds(settleBonds(w).world)); }
  w = stepStartups(w);
  w = settleIpos(w);
  {
    const y0 = w.lastRateNews ?? w0.macro.perCountry.SE.policyRate + 0.01, y1 = w.macro.perCountry.SE.policyRate + 0.01;
    if (w.lastRateNews === undefined) w = { ...w, lastRateNews: y0 };
    else if (Math.abs(y1 - y0) >= 0.0025) w = { ...news(w, { title: `Räntan på tioåringen ${y1 > y0 ? 'stiger' : 'faller'} till ${(y1 * 100).toFixed(2).replace('.', ',')} %`, body: 'Den svenska tioåriga statsobligationen följer förväntningarna på Riksbankens styrränta.', tone: y1 > y0 ? 'negativ' : 'positiv' }), lastRateNews: y1 };
  }
  { const b = w; w = corpInstrumentTax(b, settleSwaps(markToMarket(w))); }

  // Optioner som förfaller avräknas; fysisk leverans kan ändra ägarandelar.
  if (w.accounts.some((a) => a.derivs?.length)) {
    const before = w;
    const s = settleExpiries(w);
    w = corpInstrumentTax(before, s.world);
    for (const t of s.touched) { const c = before.companies.find((x) => x.id === t.companyId)!; w = afterTrade(w, t.owner, t.companyId, partyVotes(before, t.owner, c)); }
  }

  // Autopilot: bolag med AI-ägare eller där ägaren slagit på autopilot sköts av regler varje kvartal.
  if (quarter) {
    for (const c of w.companies) {
      if (!c.controllerId || c.status === 'bankrupt') continue;
      const owner = ultimateOwner(w, c.controllerId);
      const isAi = w.players.some((p) => p.id === owner && !p.isHuman);
      if (!isAi && !c.policy.autopilot) continue;
      for (const op of autopilotDecisions(w.companies.find((x) => x.id === c.id)!, w.macro, w.day)) {
        const r = applyCorp(w, owner, c.id, op);
        if (!r.error) w = r.world;
      }
    }
  }

  // Utdelningar (årlig, på våren).
  if (dividendDay) {
    const byId = new Map(w.companies.map((c) => [c.id, c]));
    const divCash = new Map<string, number>();
    w = {
      ...w,
      accounts: w.accounts.map((a) => {
        let cash = 0, taxable = 0;
        for (const p of a.positions) {
          const c = byId.get(p.companyId);
          if (!c || c.status === 'bankrupt') continue;
          if (!paysDividend(c)) continue;
          const dps = reportForDividend(c);
          const amt = toSEK(p.qty * dps, c.currency, w.macro);
          cash += amt;
          if (!p.naring) taxable += amt;
        }
        const isCorp = a.type === 'HOLDING' || a.type === 'BOLAG';
        return cash === 0 ? a : { ...a, cashSEK: a.cashSEK + cash, dividendsYTD: a.dividendsYTD + Math.max(0, cash), taxableYTD: isCorp ? a.taxableYTD + taxable : a.taxableYTD };
      }),
      companies: w.companies.map((c) => {
        const dps = paysDividend(c) ? reportForDividend(c) : 0;
        const paid = dps * totalShares(c);
        divCash.set(c.id, paid);
        return c.status === 'bankrupt' || paid <= 0 ? c : { ...c, cash: c.cash - paid, equity: c.equity - paid, price: Math.max(0.01, c.price - dps) };
      }),
    };
  }

  // Erbjudanden som löper ut.
  for (const o of w.offers.filter((x) => x.status === 'öppen' && x.closeDay <= w.day)) {
    const before = w;
    const target = w.companies.find((x) => x.id === o.companyId);
    const votesBefore = target ? partyVotes(w, o.bidder, target) : 0;
    w = resolveOffer(w, o, (prem, comp) => {
      const base = 1 / (1 + Math.exp(-(prem - 0.2) * 12)) + (prem > 0.3 ? 0.15 : 0) - (comp ? 0.25 : 0);
      // Budgivarens rykte (karma) påverkar aktieägarnas vilja att sälja.
      return Math.min(0.98, Math.max(0, (base + 0.1 * rng.normal()) * (1 + karmaOf(w, ultimateOwner(w, o.bidder)) / 400)));
    });
    if (w !== before) {
      // Vinster för bolagskonton som säljer in eller löses in: skattepliktiga om innehavet inte var näringsbetingat.
      w = { ...w, accounts: w.accounts.map((acc) => {
        const prev = before.accounts.find((x) => x.id === acc.id);
        const pos = prev?.positions.find((p) => p.companyId === o.companyId);
        return prev && pos ? addTaxable(acc, o.companyId, acc.realizedGainsYTD - prev.realizedGainsYTD, pos.naring) : acc;
      }) };
      w = afterTrade(w, o.bidder, o.companyId, votesBefore, true);
      if (w.offers.find((x) => x.id === o.id)?.status === 'fullföljd') w = openCaseIfNeeded(w, ultimateOwner(w, o.bidder), o.companyId);
      w = recordGrudges(before, w, o);
    }
  }
  w = seekWhiteKnight(w);
  w = stepAntitrust(w);
  w = settleMandatory(w);
  // LBO: förvärvslån flyttas ned i helägda målbolag, annars blir de vanliga lån.
  w = settleLboLoans(w);
  // Begränsa historiken över avslutade bud (öppna bud behålls alltid).
  const closed = w.offers.filter((o) => o.status !== 'öppen');
  if (closed.length > 200) { const keep = new Set(closed.slice(-200)); w = { ...w, offers: w.offers.filter((o) => o.status === 'öppen' || keep.has(o)) }; }

  // Räntor, blankningsavgifter, marginalkrav.
  const loanRate = w.macro.perCountry.SE.policyRate + 0.03;
  w = {
    ...w,
    accounts: w.accounts.map((a) => {
      const shortValue = a.positions.filter((p) => p.qty < 0).reduce((s, p) => { const c = w.companies.find((x) => x.id === p.companyId); return c ? s + toSEK(-p.qty * c.price, c.currency, w.macro) : s; }, 0);
      const storage = (a.derivs ?? []).reduce((s, p) => (p.kind === 'physical' ? s + p.qty * physicalSEK(w.macro, p.key.slice(4)) * (PHYSICAL[p.key.slice(4) as keyof typeof PHYSICAL]?.storage ?? 0) : s), 0);
      const cost = ((a.loanSEK + (a.acquisitionLoanSEK ?? 0)) * loanRate + shortValue * 0.02 + storage) / TRADING_DAYS_PER_YEAR;
      const interest = (Math.max(0, a.cashSEK) * Math.max(0, w.macro.perCountry.SE.policyRate - 0.01)) / TRADING_DAYS_PER_YEAR;
      return cost > 0 || interest > 0 ? { ...a, cashSEK: a.cashSEK - cost + interest } : a;
    }),
  };
  // Uppsagda lån betalas ur kassan när fristen gått ut; resten tvångsförsäljs via marginalkravet.
  w = { ...w, accounts: w.accounts.map((a) => (a.loanCallDeadline !== undefined && w.day >= a.loanCallDeadline && a.loanSEK > 0 && a.cashSEK > 0 ? { ...a, loanSEK: a.loanSEK - Math.min(a.loanSEK, a.cashSEK), cashSEK: a.cashSEK - Math.min(a.loanSEK, a.cashSEK) } : a)) };
  // Negativ kassa (avgifter, skatt, uppköp) blir ett räntebärande lån.
  w = { ...w, accounts: w.accounts.map((a) => (a.cashSEK < 0 ? { ...a, loanSEK: a.loanSEK - a.cashSEK, cashSEK: 0 } : a)) };
  for (const a of w.accounts) {
    if (accountMargin(w, a).call) {
      const sharesBefore = new Map(a.positions.map((p) => [p.companyId, partyVotes(w, a.ownerId, w.companies.find((c) => c.id === p.companyId)!)]));
      const fixed = forceLiquidateAll(w, a);
      w = { ...w, accounts: w.accounts.map((x) => (x.id === a.id ? fixed : x)) };
      for (const [cid, before] of sharesBefore) if (w.companies.find((c) => c.id === cid)?.status === 'listed') w = afterTrade(w, a.ownerId, cid, before);
      if (isHuman(w, a.ownerId)) w = seeConcept(news(w, { title: 'Marginalkrav: tvångsförsäljning', body: 'Belåningen översteg tillåten nivå. Banken har sålt innehav och amorterat lånet.', tone: 'negativ', to: a.ownerId }), 'marginalkrav', a.ownerId);
    }
  }

  // ISK-underlag per kvartal och årsskatt.
  if (quarter) w = { ...w, accounts: w.accounts.map((a) => (a.type === 'ISK' || a.type === 'KF' ? { ...a, iskCapitalSamples: [...a.iskCapitalSamples, Math.max(0, portfolioValueSEK(a, w.companies, w.macro) + derivMarketValueSEK(w, a))] } : a)) };
  w = payCeos(w);
  if (w.day % TRADING_DAYS_PER_YEAR === 0) {
    const slr = Math.max(0, w.macro.perCountry.SE.policyRate + 0.005);
    const humanTax = new Map<string, number>();
    // Den skattefria nivån delas mellan ägarens ISK och KF i proportion till underlaget.
    const schablonSum = new Map<string, number>();
    for (const a of w.accounts) if (a.type === 'ISK' || a.type === 'KF') schablonSum.set(a.ownerId, (schablonSum.get(a.ownerId) ?? 0) + schablonBase(a));
    w = {
      ...w,
      accounts: w.accounts.map((a) => {
        const company = a.type === 'BOLAG' ? w.companies.find((c) => `company:${c.id}` === a.ownerId) : undefined;
        const sum = schablonSum.get(a.ownerId) ?? 0;
        const free = a.type === 'ISK' || a.type === 'KF' ? (sum > 0 ? (SE_PERSONAL_TAX.iskFreeLevel * schablonBase(a)) / sum : SE_PERSONAL_TAX.iskFreeLevel) : undefined;
        // Fondandelar i bolag: schablonintäkt på värdet vid årets början.
        const a2 = isCorporate(a) && a.fundBaseSEK ? { ...a, taxableYTD: a.taxableYTD + a.fundBaseSEK * FUND_SCHABLON } : a;
        const tax = yearEndTax(a2, slr, company ? RULES[company.country].corporateTax : RULES.SE.corporateTax, free);
        if (isHuman(w, a.ownerId)) humanTax.set(a.ownerId, (humanTax.get(a.ownerId) ?? 0) + tax);
        return { ...a, cashSEK: a.cashSEK - tax, realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0, ownerDividendYTD: 0, ...(isCorporate(a) ? { fundBaseSEK: fundValueSEK(w, a) } : {}) };
      }),
    };
    for (const h of humans(w)) w = news(w, { title: `Årsskifte år ${w.day / TRADING_DAYS_PER_YEAR}`, body: `Skatt för året: ${Math.round(humanTax.get(h.id) ?? 0).toLocaleString('sv-SE')} kr har dragits från dina konton.`, tone: 'neutral', to: h.id });
  }

  // Koncernbolagens investeringskonton värderas in i bolagen.
  w = { ...w, companies: w.companies.map((c) => {
    if (!c.investAccountId) return c;
    const acc = w.accounts.find((a) => a.id === c.investAccountId);
    return acc ? { ...c, investValueLocal: fromSEK(portfolioValueSEK(acc, w.companies, w.macro) + derivMarketValueSEK(w, acc), c.currency, w.macro) } : c;
  }) };
  w = { ...w, rngState: rng.state(), indexHistory: pushCap(w.indexHistory, [nextIndexValue(w, w.indexHistory[w.indexHistory.length - 1] ?? indexValue(w))], MAX_HISTORY) };
  w = stepFunds(w, w0.macro);
  for (const h of humans(w)) { const worth = netWorthSEK(w, h.id); w = withLearning(w, h.id, (l) => ({ history: pushCap(l.history, [worth], MAX_HISTORY) })); }
  w = checkAchievements(stepChallenges(w));
  return checkGoal(w);
}

export function checkGoal(w: World): World {
  // Klassrumsspel slutar efter kodens längd, och går inte att fortsätta.
  const cr = w.config.classroom;
  if (cr && w.status === 'pågår' && w.day >= cr.years * TRADING_DAYS_PER_YEAR)
    return news({ ...w, status: 'slut' }, { title: 'Klassrumsspelet är slut', body: `Efter ${cr.years} år är det dags att lämna in resultatet. Din förmögenhet: ${Math.round(netWorthSEK(w, HUMAN_ID)).toLocaleString('sv-SE')} kr.`, tone: 'regel' });
  // I flerspelare spelar alla vidare: ingen enskild spelare kan vinna eller förlora världen.
  if (w.config.mode !== 'spel' || w.continuedAfterGoal || w.status !== 'pågår' || isMultiplayer(w)) return w;
  const nw = netWorthSEK(w, HUMAN_ID);
  if (nw <= 0) return news({ ...w, status: 'förlorat' }, { title: 'Spelet är slut', body: 'Din nettoförmögenhet är förbrukad.', tone: 'negativ' });
  if (w.config.goal === 'kontroll50' && controlledMarketCapShare(w, HUMAN_ID) >= 0.5)
    return news({ ...w, status: 'mål_uppnått' }, { title: 'Du kontrollerar halva Norden!', body: 'Bolag du kontrollerar utgör mer än 50 % av börsvärdet.', tone: 'positiv' });
  if (w.config.goal === 'rikast10ar' && w.day >= 10 * TRADING_DAYS_PER_YEAR) {
    const best = Math.max(...w.players.filter((p) => !p.isHuman).map((p) => netWorthSEK(w, p.id)), -Infinity);
    const won = nw >= best;
    return news({ ...w, status: won ? 'mål_uppnått' : 'förlorat' }, { title: won ? 'Du är rikast efter tio år!' : 'Tio år har gått – du blev inte rikast', body: `Din förmögenhet: ${Math.round(nw).toLocaleString('sv-SE')} kr.`, tone: won ? 'positiv' : 'negativ' });
  }
  return w;
}

export function continueGame(w: World): World {
  return { ...w, status: 'pågår', continuedAfterGoal: true };
}
