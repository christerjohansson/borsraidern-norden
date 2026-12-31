/** Delade typer för hela simuleringen. */
export type Country = 'SE' | 'FI' | 'DK' | 'NO' | 'IS';
export type Currency = 'SEK' | 'EUR' | 'DKK' | 'NOK' | 'ISK';
export type ListName = 'Large' | 'Mid' | 'Small' | 'FirstNorth' | 'Growth';
export type DataQuality = 'känd' | 'uppskattad' | 'fiktiv';
export type SectorId =
  | 'bank' | 'forsakring' | 'investmentbolag' | 'fastighet' | 'verkstad' | 'fordon'
  | 'telekom' | 'it' | 'spel' | 'halsovard' | 'lakemedel' | 'medtech' | 'ravaror'
  | 'energi' | 'olja' | 'sjofart' | 'detaljhandel' | 'konsument' | 'livsmedel' | 'bygg'
  | 'skog' | 'forsvar' | 'transport' | 'media';

export interface ShareClass {
  cls: string;
  shares: number;
  votesPerShare: number;
  listed: boolean;
}

export interface CompanySeed {
  id: string;
  name: string;
  ticker: string;
  country: Country;
  list: ListName;
  sector: SectorId;
  currency: Currency;
  shareClasses: ShareClass[];
  /** Börsvärde i lokal valuta. */
  marketCap: number;
  revenue: number;
  ebit: number;
  netDebt: number;
  dividendPerShare: number;
  dataQuality: DataQuality;
  /** Helt påhittat bolag (används av historiska händelsekedjor). */
  fictional?: boolean;
}

export interface CountryMacro {
  gdpGrowth: number;
  inflation: number;
  policyRate: number;
  cyclePhase: number;
}

export interface MacroState {
  day: number;
  perCountry: Record<Country, CountryMacro>;
  /** SEK per enhet av valutan. */
  fx: Record<Currency, number>;
  commodities: { oil: number; gold: number; copper: number; electricity: number; salmon: number };
  /** SEK per USD (olja, metaller, USD-terminer). */
  usdSEK: number;
  /** Kryptopriser i USD. */
  crypto: { btc: number; eth: number };
  /** Marknadssentiment -1..1. */
  sentiment: number;
  /** Efterfrågechock per bransch (multiplikativ, ~1). */
  sectorDemand: Record<SectorId, number>;
  /** Bostadsprisindex per land (v6). */
  housing?: Record<Country, HousingState>;
}

/** Bostadsprisindex (start 100) och högsta nivå hittills. */
export interface HousingState { index: number; peak: number }

/** En centralbanks läge: styrräntan ligger i macro, här finns skuggränta, nästa beslut och räntebana. */
export interface CentralBankState {
  country: Country;
  name: string;
  /** Räntan som Taylorregeln pekar mot; styrräntan rör sig mot den på beslutsdagar. */
  shadowRate: number;
  nextDecisionDay: number;
  /** Prognos för de fyra kommande besluten. */
  path: number[];
  lastDecision?: { day: number; rate: number; expected: number; surprise: number };
}

/** Fastighetsbolagets fastighetsbok, belopp i bolagets valuta. */
export interface PropertyBook {
  valueLocal: number;
  /** Driftnetto per år. */
  noi: number;
  /** Avkastningskrav (direktavkastning) som värderingen bygger på. */
  yieldReq: number;
  /** Bolagets påslag på avkastningskravet (läge och kvalitet), fast från start. */
  yieldPremium: number;
  /** Substansvärde vid start, för värdering mot substans. */
  nav0: number;
  /** Genomsnittlig kreditmarginal över styrräntan på den rörliga skulden. */
  margin: number;
  /** Bolagets rabatt mot marknadens bundna ränta (indexerade eller äldre lån), fast från start. */
  rateDiscount?: number;
  /** Genomsnittlig bindningstid i år (styr hur snabbt den bundna räntan rullas om); 3 om den saknas. */
  fixedYears?: number;
  /** Andel av skulden med bunden ränta och den bundna räntan. */
  fixedShare: number;
  fixedRate: number;
  /** Förfallostege: skuld som förfaller per dag. */
  ladder: { day: number; amount: number }[];
  /** Kvartal i rad med kovenantbrott. */
  breachQuarters: number;
}

/** Räntebindning via ränteswap för ett vanligt bolag. */
export interface RateFix { share: number; rate: number; untilDay: number }

/** Kvartalsbokslut som ännu inte har publicerats. */
export interface PendingReport { report: QuarterlyReport; consensus: number; publishDay: number }

export interface Rumour { day: number; companyId: string; dir: 1 | -1; /** Handel kopplad till ryktet har redan flaggats. */ flagged?: boolean }
export interface Lawsuit { id: string; companyId: string; startDay: number; rulingDay: number }
export interface ShortReport { day: number; companyId: string; truthful: boolean }

export type CompanyStatus = 'listed' | 'delisted' | 'bankrupt';

/** Styrelsens beslut för ett bolag. */
export interface CompanyPolicy {
  /** Andel av vinsten som delas ut (0–1). */
  payoutRatio: number;
  /** FoU-budget som andel av omsättningen. */
  rdPct: number;
  /** Marknadsföringsbudget som andel av omsättningen. */
  marketingPct: number;
  autopilot: boolean;
  /** Dolda reserver som andel av omsättningen per år (0–0,05). */
  hiddenPct?: number;
  /** Andel av råvaru- och valutaexponeringen som säkras med terminer (0–1). */
  hedge?: number;
}
export interface Ceo { name: string; skill: number }

export interface CompanyState extends CompanySeed {
  /** Kurs per aktie i lokal valuta. */
  price: number;
  /** Dagskurser, max 2520. */
  history: number[];
  cash: number;
  debt: number;
  equity: number;
  ttmRevenue: number;
  ttmEbit: number;
  ttmNetIncome: number;
  status: CompanyStatus;
  controllerId: string | null;
  /** Andel av aktierna som kan handlas per dag. */
  dailyLiquidity: number;
  /** Kvartal i rad med negativt eget kapital och kassa. */
  distressQuarters: number;
  /** Senaste kvartalsrapport. */
  lastReport?: QuarterlyReport;
  /** Kortsiktig kursdrift från nyheter (avklingar). */
  newsDrift: number;
  /** Högsta betalda pris per ägare senaste 6 mån (för budpliktspris). */
  highestPaid: Record<string, { price: number; day: number }>;
  policy: CompanyPolicy;
  ceo: Ceo;
  /** Ackumulerat FoU-kapital (lokal valuta). */
  rdStock: number;
  /** Ackumulerat varumärkeskapital från marknadsföring (lokal valuta). */
  brandStock: number;
  restructuring: { marginGain: number; startsDay: number } | null;
  /** Bolagets investeringskonto (koncern), om det finns. */
  investAccountId: string | null;
  /** Värdet av investeringskontot i bolagets valuta. */
  investValueLocal: number;
  /** Senaste dag ett kostnadsprogram startades (autopilot max ett per år). */
  lastCostProgramDay: number;
  /** Senaste avyttring (karenstid ett år). */
  lastDivestDay?: number;
  /** Spelaren (id) som är VD i bolaget. */
  ceoIsPlayer?: string;
  /** VD-ersättning när spelaren är VD. */
  ceoPay?: import('./capital/ceo').CeoPay;
  /** Dolda reserver (lokal valuta). */
  hiddenReserves?: number;
  /** Bolaget har likviderats (status bankrupt men ägarna fick betalt). */
  liquidated?: boolean;
  /** Balansräkning för banker och försäkringsbolag. */
  bank?: import('./instruments/types').BankBook;
  /** Fastighetsbok (bara fastighetsbolag, v6). */
  property?: PropertyBook;
  /** Räntebindning via swap (v6). */
  rateFix?: RateFix;
  /** Bokslut som väntar på rapportdagen (v6). */
  pendingReport?: PendingReport;
  /** Marknadens förväntan på kvartalets nettoresultat (v6). */
  consensus?: number;
  /** Börsdagar i rad med kurs under 1 kr (v6). */
  belowOneDays?: number;
  /** Börsdagar i rad med kurs över gränsen för split (v0.12). */
  aboveLimitDays?: number;
  /** Utgångskurs för split: kursen måste fördubblas härifrån och ligga över gränsen (v0.12). */
  splitBase?: number;
  /** Börsposten har skrivit att skulderna tynger bolaget (v0.12). */
  leverageWarned?: boolean;
  /** Ordförande vald på årsstämman (v0.12). */
  chairId?: string | null;
  /** Bolaget har fusionerats in i ett annat bolag (status bankrupt men ägarna fick aktier) (v0.12). */
  mergedInto?: string;
  /** v0.14: spelaren vars holdingbolag bildade bolaget (Mitt bolag). */
  founder?: string;
  ownKind?: import('./ownCompanies').OwnKind;
  /** v0.14: dagen då bankens eller försäkringsbolagets tillstånd blir klart. */
  licenseDay?: number;
  /** v0.14: lön per år för en anställd vd i ett eget bolag, och vad som betalats hittills. */
  ceoSalarySEK?: number;
  ceoSalaryPaidSEK?: number;
  board?: import('./ownBoard').Board;
  /** v0.14: förlustkvartal i rad. */
  lossQuarters?: number;
  /** v0.14: kvartal i rad med solvenskvot under 50 %. */
  solvencyLowQuarters?: number;
  /** Senaste dag då en ägare krävde greenmail (v0.12). */
  greenmailDay?: number;
}

export interface QuarterlyReport {
  day: number;
  revenue: number;
  ebit: number;
  netIncome: number;
  eps: number;
  dividendPerShare: number;
  surprise: number;
}

/** ISK och AF är privata konton, HOLDING spelarens holdingbolag, BOLAG ett börsbolags investeringskonto. */
export type AccountType = 'ISK' | 'AF' | 'HOLDING' | 'BOLAG' | 'KF';
/** ISK och KF beskattas med schablonskatt och får varken blankas eller belånas. */
export const isSchablon = (a: { type: AccountType }) => a.type === 'ISK' || a.type === 'KF';

export interface Position {
  companyId: string;
  cls: string;
  /** Negativt = blankning. */
  qty: number;
  avgCost: number;
  /** Näringsbetingad andel (bolagskonton): skattefri vinst och utdelning. */
  naring?: boolean;
}

export interface Account {
  id: string;
  /** Visningsnamn, t.ex. holdingbolagets firma. */
  name?: string;
  ownerId: string;
  type: AccountType;
  cashSEK: number;
  loanSEK: number;
  positions: Position[];
  /** Förvärvslån (LBO) som är undantaget från marginalkravet medan budet pågår. */
  acquisitionLoanSEK?: number;
  /** Banken som lånar ut till kontot. */
  lenderId?: string;
  /** Sista dag att lösa ett uppsagt lån. */
  loanCallDeadline?: number;
  /** Banken vägrar nya lån. */
  loanRefused?: boolean;
  /** Positioner i optioner, terminer, obligationer och fonder. */
  derivs: import('./instruments/types').DerivPosition[];
  realizedGainsYTD: number;
  dividendsYTD: number;
  iskCapitalSamples: number[];
  /** Skattepliktiga vinster och utdelningar i år (bolagskonton). */
  taxableYTD: number;
  /** v0.13: bolagskontots fondandelar värderade vid årets början (underlag för schablonintäkt). */
  fundBaseSEK?: number;
  /** Utdelning från holdingbolaget till ägaren i år (för 3:12). */
  ownerDividendYTD?: number;
}

export interface OrderResult {
  ok: boolean;
  filledQty: number;
  avgPrice: number;
  fee: number;
  error?: string;
}

export interface Holding {
  owner: string;
  companyId: string;
  cls: string;
  qty: number;
}

export type RuleEventKind = 'flagga' | 'budplikt' | 'tvangsinlosen_ratt' | 'blankningsrapport';
export interface RuleEvent {
  kind: RuleEventKind;
  owner: string;
  companyId: string;
  threshold: number;
}

export type OfferStatus = 'öppen' | 'fullföljd' | 'återkallad' | 'överbjuden' | 'misslyckad';
export interface Offer {
  id: string;
  bidder: string;
  accountId: string;
  companyId: string;
  /** Pris per aktie i bolagets valuta. */
  pricePerShare: number;
  consideration: 'kontant' | 'aktier' | 'blandat';
  minAcceptance: number;
  openDay: number;
  closeDay: number;
  mandatory: boolean;
  status: OfferStatus;
  /** Finansiering: egen kassa eller förvärvslån (LBO). */
  financing?: 'kassa' | 'lbo';
  /** Förvärvslån i SEK som togs när budet lades. */
  lboLoanSEK?: number;
  /** Målbolagets styrelse rekommenderar budet (v0.12). */
  boardRecommends?: boolean;
  /** Budet kom från en vit riddare som styrelsen sökte upp (v0.12). */
  whiteKnight?: boolean;
  /** Styrelsen har letat efter en vit riddare för det här budet (v0.12). */
  knightSought?: boolean;
  /** Lånet har flyttats ned i målbolaget. */
  lboPushed?: boolean;
}

export type AiStyle = 'värdeinvesterare' | 'raider' | 'spekulant' | 'industriell' | 'tillväxt' | 'aktivist' | 'pensionsförvaltare' | 'bankir' | 'ägarsfär' | 'algoritmhandlare' | 'blankare';
export interface AiPlayer {
  id: string;
  name: string;
  style: AiStyle;
  accountId: string;
  aggression: number;
  /** v0.13: personen bakom motspelaren och dess personlighet. */
  personaId?: string;
  risk?: number;
  ethics?: number;
  sectors?: SectorId[];
  home?: Country;
  /** Agg mot andra spelare (spelar-id → 0–3), ökar när någon tar ett bolag från motspelaren. */
  grudge?: Record<string, number>;
}

/** Åtgärd från en människa. `actor` sätts av servern i flerspelare; standard är 'p'. Klienten väljer aldrig själv. */
export type Action = ActionBody & { actor?: string };
export type ActionBody =
  | { type: 'order'; accountId: string; companyId: string; cls: string; qty: number }
  | { type: 'offer'; offer: Omit<Offer, 'id' | 'status' | 'openDay' | 'closeDay' | 'mandatory'> & { mandatory?: boolean; durationDays?: number } }
  | { type: 'withdraw'; offerId: string }
  | { type: 'repayLoan'; accountId: string; amountSEK: number }
  | { type: 'borrow'; accountId: string; amountSEK: number }
  | { type: 'transfer'; fromAccountId: string; toAccountId: string; amountSEK: number }
  | { type: 'squeezeOut'; owner: string; companyId: string }
  | { type: 'corp'; actor: string; companyId: string; op: import('./corporate').CorpOp }
  | { type: 'foundHolding'; name: string }
  | import('./robot').RobotAction
  | import('./ownCompanies').FormCompany
  | import('./ownCompanies').ListOwnCompany
  | import('./ownBoard').HireCeo
  | import('./ownBoard').SetBoard
  | import('./saver').SaverSettings
  | { type: 'holdingContribution'; amountSEK: number }
  | { type: 'holdingDividend'; amountSEK: number }
  | { type: 'deriv'; accountId: string; key: string; qty: number }
  | { type: 'startFund'; name: string; seedSEK: number; owner?: string }
  | { type: 'dilemma'; id: string; choice: string }
  | { type: 'subscribe'; ipoId: string; accountId: string; qty: number }
  | { type: 'invest'; startupId: string; amountSEK: number; owner?: string }
  | { type: 'fundTrade'; fundId: string; companyId: string; cls: string; qty: number; owner?: string }
  | { type: 'reflect'; id: string; answers: string[] }
  | { type: 'ackConcept'; id: string }
  | { type: 'watch'; companyId: string; on: boolean }
  | { type: 'alert'; companyId: string; kind: 'över' | 'under'; price: number }
  | { type: 'removeAlert'; id: string }
  | { type: 'startChallenge'; id: string }
  | { type: 'convert'; accountId: string; bondId: string; qty: number }
  | { type: 'dirty'; kind: 'rykte' | 'stamning' | 'blankningsrapport' | 'greenmail'; companyId: string; dir?: 1 | -1 }
  | { type: 'agmNominate'; companyId: string; on: boolean }
  | { type: 'agmVote'; companyId: string; motion: 'extraUtdelning'; yes: boolean }
  | { type: 'strategy'; accountId: string; underlying: string; kind: import('./instruments/strategies').StrategyKind; expiryDay: number; qty: number };

export interface NewsItem {
  day: number;
  title: string;
  body: string;
  companyId?: string;
  sector?: SectorId;
  tone: 'neutral' | 'positiv' | 'negativ' | 'regel';
  /** Bild-id i illustrationstabellen. */
  image?: string;
  /** v0.15: händelsen bakom nyheten, för markeringen på Nordenkartan. */
  event?: string;
  /** Händelsekedjan som nyheten hör till. */
  chainId?: string;
  /** v0.13: motspelaren som nyheten handlar om (spelar-id); tidningen visar porträttet. */
  person?: string;
  /** v7: personlig nyhet till en viss spelare (tips, larm, tillsyn). Saknas: alla ser den. */
  to?: string;
}

/** Pågående eller avslutad historisk händelsekedja. */
export interface ChainState { id: string; startDay: number; step: number; done: boolean; indexStart: number; worthStart: number; /** v7: förmögenhet vid start per människa (worthStart gäller den första). */ worthStartBy?: Record<string, number> }
/** Tips från en kontakt. */
export interface Tip { id: string; contactId: string; companyId: string; dir: 1 | -1; createdDay: number; horizon: number; insider: boolean; truth: boolean; resolved: boolean; acted?: boolean }
/** Spelarens affär (för beteendemått). */
export interface TradeLog { day: number; companyId: string; qty: number; price: number; avgCost: number; /** Kursutveckling 20 dagar före affären. */ chg20?: number; /** v0.15: vinsten i kronor vid en försäljning, med dagens växelkurs. */ gainSEK?: number }
/** Reflektion efter en avslutad kedja. */
export interface Reflection { id: string; chainId: string; title: string; startDay: number; endDay: number; me: number; index: number; trades: number; questions: string[]; lesson: string; answers?: string[] }
export interface ChallengeState { id: string; startDay: number; deadline: number; status: 'pågår' | 'klar' | 'misslyckad'; ref?: number; /** Bolag spelaren redan kontrollerade vid start. */ pre?: string[] }
export interface PriceAlert { id: string; companyId: string; kind: 'över' | 'under'; price: number }

export interface GameConfig {
  mode: 'spel' | 'sandlåda';
  goal?: 'kontroll50' | 'rikast10ar';
  seed: number;
  startCapitalSEK: number;
  aiCount: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** v0.13: vilka personer som är motspelare (id ur personas). Saknas: de första i poolen. */
  personas?: string[];
  aiDifficulty: 'lätt' | 'normal' | 'svår';
  eventFrequency: number;
  antitrust: boolean;
  playerName: string;
  /** Spelarens svårighetsgrad: startkapital, tillsyn och hur tydliga tipsen är. */
  playerDifficulty?: 'lätt' | 'normal' | 'svår';
  /** Modd med egna bolag (namn, kontrollsumma och om bara moddens bolag används). */
  mod?: { name: string; hash: string; only: boolean };
  /** Klassrumsspel: startkod och längd i år. Alla beslut loggas. */
  classroom?: { code: string; years: number };
  /** v0.14: kapitel i den historiska kampanjen. */
  campaign?: { chapter: string };
  /** v0.14: sparläge för nybörjare: månadssparande och eventuell fond. */
  saver?: { monthlySEK: number; fund?: string };
  /** v0.15: spela moddens scenario. */
  scenario?: boolean;
  /** v0.15: 2–4 spelare turas om vid samma dator. turnDays är börsdagar per runda. */
  hotseat?: { seats: { id: string; name: string; color: string }[]; years: number; turnDays: number };
  /** v7: spelrum på servern (flerspelare även med en enda elev). */
  room?: boolean;
}

/** Ett beslut i ett klassrumsspel: börsdag, klockslag (0–1, 1 = efter stängning) och åtgärd. */
export interface LogEntry { day: number; f: number; a: Action | { type: 'continue' } }

export interface PlayerInfo {
  id: string;
  name: string;
  isHuman: boolean;
  color: string;
  ai?: AiPlayer;
  /** Karma −100…100 (etiska val). */
  karma?: number;
  /** Näringsförbud till och med denna dag. */
  banUntilDay?: number;
  /** Spelarens VD-skicklighet (−0,5…1). */
  ceoSkill?: number;
  /** Tillsynsmätare 0–100 (Finansinspektionens intresse). */
  heat?: number;
  /** 0 ingen, 1 brev, 2 utredning, 3 handelsförbud. */
  heatStage?: 0 | 1 | 2 | 3;
  /** Senaste dag då tillsynsmätaren steg. */
  lastHeatDay?: number;
  investigationUntil?: number;
  tradingBanUntil?: number;
  /** v7: det som hör till en mänsklig spelare (tips, affärer, lärande, bevakning och knep). */
  learning?: PlayerLearning;
}

/** v7: en människas egna listor. I v6 låg de direkt på världen. */
export interface PlayerLearning {
  trades: TradeLog[];
  /** Förmögenhet per dag (SEK), max 2520. */
  history: number[];
  reflections: Reflection[];
  concepts: { seen: string[]; pending: string[] };
  achievements: string[];
  challenges: ChallengeState[];
  watchlist: string[];
  alerts: PriceAlert[];
  tips: Tip[];
  rumours: Rumour[];
  lawsuits: Lawsuit[];
  shortReports: ShortReport[];
}

export type WorldStatus = 'pågår' | 'mål_uppnått' | 'förlorat' | 'slut';

export interface World {
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  day: number;
  config: GameConfig;
  rngState: number;
  macro: MacroState;
  companies: CompanyState[];
  holdings: Holding[];
  accounts: Account[];
  players: PlayerInfo[];
  offers: Offer[];
  news: NewsItem[];
  status: WorldStatus;
  continuedAfterGoal: boolean;
  /** Spelarens pending budplikter: companyId -> sista dag. */
  pendingMandatory: { owner: string; companyId: string; deadline: number }[];
  /** Ordervolym fylld idag per bolag (andel av aktier). */
  filledToday: Record<string, number>;
  /** Nettoorderflöde idag per bolag (andel av aktier). */
  flowToday: Record<string, number>;
  /** Index (SEK-viktat börsvärde) historia, max 2520. */
  indexHistory: number[];
  nextId: number;
  /** Obligationslån (stat, bostad och bolag). */
  bonds: import('./instruments/types').BondIssue[];
  /** Årsstämmor: nomineringar, röster och förslag inför stämman (v0.12). */
  agm?: { nominations: { companyId: string; owner: string }[]; votes: { companyId: string; owner: string; motion: 'extraUtdelning'; yes: boolean }[]; motions: { companyId: string; by: string; perShare: number }[] };
  funds: import('./instruments/types').Fund[];
  startups: import('./capital/types').Startup[];
  ipos: import('./capital/types').IpoOffer[];
  antitrustCases: import('./capital/types').AntitrustCase[];
  /** Öppna etiska dilemman som väntar på spelarens val. */
  dilemmas: import('./capital/types').Dilemma[];
  /** Pågående börsdag (intradag), saknas mellan dagarna. */
  intraday?: import('./intraday').IntradayState;
  /** NORDENINDEX bas (indexvärdet dag 0); historiken kapas men basen ligger fast. */
  indexBase?: number;
  /** Tioårsräntan vid senaste räntenyheten (hysteres så att nyheten inte upprepas). */
  lastRateNews?: number;
  // v5: historia och tillsyn
  chains?: ChainState[];
  // v6: fastigheter och räntor
  centralBanks?: CentralBankState[];
  /** Rapporter som publicerats idag och kursgapet vid öppning. */
  reportsToday?: { companyId: string; gap: number }[];
  /** Modden spelet startades med (behövs för resultatfiler och omspelning). */
  modFile?: import('../mods/schema').ModFile;
  /** v0.13: motspelarnas stora affärer och bud, som Börsposten skriver ur. */
  rivalLog?: import('./press').RivalLogEntry[];
  /** v0.15: scenariots utgångsläge och resultat. */
  scenarioState?: { worthStart: number; indexStart: number; banned?: boolean; result?: import('./scenario').ScenarioResult };
  /** v0.15: vems tur det är vid samma dator. */
  hotseat?: { active: string; round: number };
  /** v0.14: sparlägets insättningar hittills. */
  saverState?: { depositedSEK: number; /** Startkapitalet har investerats i fonden. */ invested?: boolean };
  /** v0.14: spelaren har fått handelsförbud under kampanjkapitlet. */
  campaignBanned?: boolean;
  /** v0.14: kampanjkapitlets resultat. */
  campaignResult?: import('./campaign').CampaignResult;
  /** v0.13: holdingbolagens handelsrobotar. */
  robots?: import('./robot').Robot[];
  /** v0.13: budstrider som tidningen redan skrivit om. */
  rivalries?: string[];
  /** Logg över beslut i klassrumsspel. */
  log?: LogEntry[];
}

/** v5–v6: spelarens listor låg direkt på världen. Sedan v7 ligger de i players[].learning; toV7 flyttar dem. */
export interface LegacyHumanFields {
  tips?: Tip[];
  humanTrades?: TradeLog[];
  humanHistory?: number[];
  reflections?: Reflection[];
  concepts?: { seen: string[]; pending: string[] };
  achievements?: string[];
  challenges?: ChallengeState[];
  watchlist?: string[];
  alerts?: PriceAlert[];
  rumours?: Rumour[];
  lawsuits?: Lawsuit[];
  shortReports?: ShortReport[];
}
/** En sparfil i äldre format (före v7). */
export type LegacyWorld = World & LegacyHumanFields;

export const TRADING_DAYS_PER_YEAR = 252;
export const DAYS_PER_QUARTER = 63;
