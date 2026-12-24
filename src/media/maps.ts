import type { Country } from '../engine/types';

/** Lekfulla, förenklade stadskartor (1000 × 700 enheter). Polygoner som [x, y]-par. */
export type Poly = number[];
export type DistrictKind = 'finans' | 'centrum' | 'teknik' | 'industri' | 'blandat';
export interface District { id: string; name: string; box: [number, number, number, number]; kind: DistrictKind; streets: string[] }
export interface CityMap {
  country: Country; city: string;
  water: Poly[]; parks: { name?: string; poly: Poly }[]; islands: Poly[];
  streets: { name: string; line: Poly }[]; waterLabels: { name: string; x: number; y: number }[];
  districts: District[];
}
export const MAP_W = 1000, MAP_H = 700;

const STOCKHOLM: CityMap = {
  country: 'SE', city: 'Stockholm',
  water: [
    [0, 380, 150, 372, 300, 388, 430, 384, 560, 370, 640, 372, 720, 366, 800, 384, 900, 368, 1000, 358, 1000, 432, 880, 440, 760, 446, 700, 426, 640, 418, 560, 422, 430, 428, 300, 434, 150, 442, 0, 452],
    [0, 452, 150, 442, 125, 500, 95, 560, 55, 615, 0, 660],
    [430, 384, 446, 384, 458, 262, 442, 262],
    [378, 62, 410, 74, 428, 120, 420, 170, 398, 182, 378, 160, 366, 110],
    [905, 0, 1000, 0, 1000, 358, 960, 338, 930, 300, 910, 250, 898, 180, 918, 90],
    [760, 302, 820, 292, 870, 290, 912, 270, 914, 288, 870, 308, 820, 312, 762, 320],
    [690, 600, 1000, 590, 1000, 700, 690, 700],
  ],
  islands: [[565, 380, 600, 374, 632, 384, 632, 410, 598, 416, 566, 408]],
  parks: [
    { name: 'Djurgården', poly: [770, 324, 840, 318, 905, 300, 900, 356, 830, 364, 772, 362] },
    { name: 'Humlegården', poly: [640, 230, 690, 230, 690, 262, 640, 262] },
    { name: 'Vasaparken', poly: [470, 165, 520, 165, 520, 195, 470, 195] },
    { name: 'Tantolunden', poly: [370, 446, 430, 444, 432, 470, 372, 472] },
  ],
  streets: [
    { name: 'Sveavägen', line: [520, 372, 515, 250, 505, 130] },
    { name: 'Kungsgatan', line: [448, 332, 560, 328, 680, 326] },
    { name: 'Strandvägen', line: [680, 352, 770, 346] },
    { name: 'Götgatan', line: [600, 424, 610, 520, 620, 620] },
    { name: 'Hornsgatan', line: [300, 476, 450, 470, 590, 462] },
    { name: 'Fleminggatan', line: [240, 322, 340, 318, 430, 316] },
    { name: 'Valhallavägen', line: [520, 222, 640, 212, 770, 206] },
    { name: 'E4', line: [430, 262, 360, 180, 300, 100, 260, 20] },
    { name: 'Värmdövägen', line: [690, 520, 850, 540, 1000, 560] },
  ],
  waterLabels: [{ name: 'Mälaren', x: 50, y: 520 }, { name: 'Riddarfjärden', x: 300, y: 412 }, { name: 'Saltsjön', x: 935, y: 200 }, { name: 'Brunnsviken', x: 395, y: 125 }, { name: 'Strömmen', x: 700, y: 400 }],
  districts: [
    { id: 'norrmalm', name: 'Norrmalm', box: [460, 250, 150, 100], kind: 'finans', streets: ['Kungsträdgårdsgatan', 'Hamngatan', 'Regeringsgatan', 'Mäster Samuelsgatan', 'Biblioteksgatan', 'Jakobsgatan'] },
    { id: 'ostermalm', name: 'Östermalm', box: [625, 215, 135, 95], kind: 'finans', streets: ['Birger Jarlsgatan', 'Stureplan', 'Karlavägen', 'Grev Turegatan', 'Linnégatan', 'Riddargatan'] },
    { id: 'vasastan', name: 'Vasastan', box: [440, 140, 170, 90], kind: 'centrum', streets: ['Odengatan', 'Upplandsgatan', 'Dalagatan', 'Sankt Eriksgatan', 'Rörstrandsgatan'] },
    { id: 'kungsholmen', name: 'Kungsholmen', box: [240, 280, 180, 80], kind: 'centrum', streets: ['Hantverkargatan', 'Lindhagensplan', 'Fleminggatan', 'Sankt Göransgatan', 'Kungsholmsgatan'] },
    { id: 'gamlastan', name: 'Gamla stan', box: [578, 386, 44, 22], kind: 'finans', streets: ['Skeppsbron', 'Västerlånggatan', 'Stortorget'] },
    { id: 'sodermalm', name: 'Södermalm', box: [300, 480, 360, 100], kind: 'blandat', streets: ['Götgatan', 'Hornsgatan', 'Folkungagatan', 'Ringvägen', 'Swedenborgsgatan', 'Högbergsgatan'] },
    { id: 'kista', name: 'Kista', box: [180, 25, 150, 85], kind: 'teknik', streets: ['Torshamnsgatan', 'Kistagången', 'Isafjordsgatan', 'Färögatan'] },
    { id: 'solna', name: 'Solna & Sundbyberg', box: [120, 140, 200, 110], kind: 'teknik', streets: ['Stjärntorget', 'Landsvägen', 'Frösundaviks allé', 'Arenavägen', 'Råsundavägen'] },
    { id: 'nacka', name: 'Sickla & Nacka', box: [700, 470, 260, 110], kind: 'industri', streets: ['Sickla Industriväg', 'Värmdövägen', 'Marcusplatsen', 'Smedjegatan'] },
    { id: 'liljeholmen', name: 'Liljeholmen & Årsta', box: [170, 490, 120, 130], kind: 'industri', streets: ['Warfvinges väg', 'Lövholmsvägen', 'Årstaängsvägen', 'Liljeholmstorget'] },
  ],
};

const HELSINKI: CityMap = {
  country: 'FI', city: 'Helsingfors',
  water: [
    [0, 560, 180, 540, 300, 560, 420, 520, 520, 540, 640, 520, 760, 540, 1000, 500, 1000, 700, 0, 700],
    [190, 120, 230, 120, 240, 520, 200, 540],
    [450, 250, 500, 250, 510, 300, 460, 310],
    [760, 100, 820, 140, 860, 300, 900, 420, 1000, 450, 1000, 0, 760, 0],
    [560, 470, 600, 440, 640, 470, 620, 520, 580, 520],
  ],
  islands: [[420, 600, 470, 590, 500, 620, 470, 650, 420, 640]],
  parks: [{ name: 'Esplanaden', poly: [440, 440, 560, 436, 560, 448, 440, 452] }, { name: 'Centralparken', poly: [380, 20, 470, 20, 470, 110, 380, 110] }],
  streets: [
    { name: 'Mannerheimintie', line: [470, 460, 440, 300, 420, 120, 400, 20] },
    { name: 'Aleksanterinkatu', line: [420, 420, 650, 410] },
    { name: 'Hämeentie', line: [620, 400, 660, 250, 700, 100] },
    { name: 'Länsiväylä', line: [200, 470, 100, 430, 0, 400] },
  ],
  waterLabels: [{ name: 'Finska viken', x: 700, y: 620 }, { name: 'Tölöviken', x: 470, y: 285 }, { name: 'Gammelstadsfjärden', x: 900, y: 150 }],
  districts: [
    { id: 'kluuvi', name: 'Gloet & Centrum', box: [440, 330, 160, 90], kind: 'finans', streets: ['Aleksanterinkatu', 'Fabianinkatu', 'Unioninkatu', 'Kluuvikatu', 'Mikonkatu'] },
    { id: 'katajanokka', name: 'Skatudden', box: [620, 330, 110, 80], kind: 'finans', streets: ['Kanavaranta', 'Satamakatu', 'Luotsikatu'] },
    { id: 'kamppi', name: 'Kampen', box: [260, 330, 150, 90], kind: 'centrum', streets: ['Urho Kekkosen katu', 'Runeberginkatu', 'Annankatu', 'Malminkatu'] },
    { id: 'ruoholahti', name: 'Gräsviken', box: [250, 440, 150, 60], kind: 'teknik', streets: ['Ruoholahdenkatu', 'Itämerenkatu', 'Porkkalankatu'] },
    { id: 'pasila', name: 'Böle', box: [480, 130, 160, 100], kind: 'teknik', streets: ['Ratavartijankatu', 'Ratapihantie', 'Opastinsilta'] },
    { id: 'kalasatama', name: 'Fiskehamnen', box: [640, 170, 110, 120], kind: 'industri', streets: ['Hermannin rantatie', 'Sörnäistenkatu', 'Kalasatamankatu'] },
    { id: 'espoo', name: 'Esbo & Kägeludden', box: [20, 160, 160, 300], kind: 'teknik', streets: ['Karakaari', 'Keilalahdentie', 'Kartanontie', 'Keilaranta'] },
    { id: 'toolo', name: 'Tölö', box: [270, 160, 160, 120], kind: 'blandat', streets: ['Töölönkatu', 'Runeberginkatu', 'Mechelininkatu'] },
  ],
};

const COPENHAGEN: CityMap = {
  country: 'DK', city: 'Köpenhamn',
  water: [
    [860, 0, 1000, 0, 1000, 700, 880, 700, 900, 500, 870, 300],
    [700, 0, 760, 0, 700, 200, 640, 330, 600, 480, 580, 700, 540, 700, 560, 470, 600, 320, 660, 190],
    [330, 130, 350, 130, 340, 370, 320, 370],
    [540, 520, 470, 600, 440, 700, 400, 700, 430, 590, 510, 500],
  ],
  islands: [],
  parks: [{ name: 'Kongens Have', poly: [470, 260, 520, 260, 520, 300, 470, 300] }, { name: 'Fælledparken', poly: [400, 70, 470, 70, 470, 130, 400, 130] }, { name: 'Tivoli', poly: [380, 380, 420, 380, 420, 410, 380, 410] }],
  streets: [
    { name: 'Strøget', line: [390, 370, 520, 320, 580, 300] },
    { name: 'H.C. Andersens Boulevard', line: [360, 300, 400, 420, 470, 470] },
    { name: 'Vesterbrogade', line: [380, 395, 200, 440, 40, 470] },
    { name: 'Nørrebrogade', line: [340, 250, 250, 160, 160, 60] },
  ],
  waterLabels: [{ name: 'Öresund', x: 930, y: 350 }, { name: 'Inderhavnen', x: 610, y: 420 }, { name: 'Søerne', x: 335, y: 250 }],
  districts: [
    { id: 'indreby', name: 'Indre By', box: [380, 230, 190, 120], kind: 'finans', streets: ['Holmens Kanal', 'Bredgade', 'Amaliegade', 'Kongens Nytorv', 'Gothersgade'] },
    { id: 'christianshavn', name: 'Christianshavn', box: [660, 300, 160, 110], kind: 'finans', streets: ['Strandgade', 'Torvegade', 'Overgaden'] },
    { id: 'vesterbro', name: 'Vesterbro & Kalvebod', box: [170, 400, 200, 110], kind: 'centrum', streets: ['Bernstorffsgade', 'Kalvebod Brygge', 'Havneholmen', 'Halmtorvet'] },
    { id: 'norrebro', name: 'Nørrebro', box: [140, 140, 170, 120], kind: 'blandat', streets: ['Nørrebrogade', 'Jagtvej', 'Blågårdsgade'] },
    { id: 'osterbro', name: 'Østerbro', box: [400, 140, 230, 80], kind: 'centrum', streets: ['Esplanaden', 'Østerbrogade', 'Strandboulevarden'] },
    { id: 'nordhavn', name: 'Nordhavn', box: [772, 40, 82, 190], kind: 'industri', streets: ['Orientkaj', 'Sundkrogsgade', 'Kalkbrænderiløbskaj'] },
    { id: 'valby', name: 'Valby & Carlsberg Byen', box: [20, 500, 200, 120], kind: 'industri', streets: ['J.C. Jacobsens Gade', 'Ny Carlsberg Vej', 'Valby Langgade'] },
    { id: 'orestad', name: 'Ørestad', box: [620, 520, 230, 140], kind: 'teknik', streets: ['Ørestads Boulevard', 'Arne Jacobsens Allé', 'Kay Fiskers Plads'] },
    { id: 'soborg', name: 'Søborg & Bagsværd', box: [20, 20, 170, 110], kind: 'teknik', streets: ['Buddingevej', 'Novo Allé', 'Gladsaxevej'] },
  ],
};

const OSLO: CityMap = {
  country: 'NO', city: 'Oslo',
  water: [
    [0, 470, 120, 450, 200, 500, 260, 480, 300, 440, 420, 440, 450, 480, 520, 470, 560, 430, 640, 440, 760, 470, 1000, 460, 1000, 700, 0, 700],
    [0, 300, 180, 300, 190, 330, 180, 440, 0, 450],
  ],
  islands: [[80, 520, 200, 510, 220, 600, 120, 640, 60, 600]],
  parks: [{ name: 'Frognerparken', poly: [200, 200, 280, 200, 280, 260, 200, 260] }, { name: 'Slottsparken', poly: [380, 290, 430, 290, 430, 330, 380, 330] }, { name: 'Bygdøy', poly: [90, 530, 190, 522, 205, 590, 120, 625] }],
  streets: [
    { name: 'Karl Johans gate', line: [400, 320, 560, 340] },
    { name: 'Drammensveien', line: [400, 340, 300, 330, 200, 300, 0, 280] },
    { name: 'Dronning Eufemias gate', line: [560, 420, 700, 420] },
    { name: 'Ring 3', line: [100, 120, 400, 80, 800, 120] },
  ],
  waterLabels: [{ name: 'Oslofjorden', x: 600, y: 600 }, { name: 'Pipervika', x: 360, y: 455 }, { name: 'Bjørvika', x: 600, y: 450 }, { name: 'Lysakerfjorden', x: 60, y: 380 }],
  districts: [
    { id: 'sentrum', name: 'Sentrum', box: [430, 300, 160, 100], kind: 'finans', streets: ['Akersgata', 'Karl Johans gate', 'Stortingsgata', 'Rådhusgata'] },
    { id: 'akerbrygge', name: 'Aker Brygge & Tjuvholmen', box: [280, 360, 130, 70], kind: 'finans', streets: ['Bryggegata', 'Stranden', 'Tjuvholmen allé'] },
    { id: 'bjorvika', name: 'Bjørvika', box: [610, 360, 150, 60], kind: 'finans', streets: ['Dronning Eufemias gate', 'Operagata', 'Bispegata'] },
    { id: 'frogner', name: 'Frogner & Skøyen', box: [190, 270, 180, 80], kind: 'centrum', streets: ['Drammensveien', 'Bygdøy allé', 'Frognerveien', 'Hoffsveien'] },
    { id: 'lokka', name: 'Grünerløkka', box: [560, 160, 170, 110], kind: 'blandat', streets: ['Thorvald Meyers gate', 'Markveien', 'Trondheimsveien'] },
    { id: 'nydalen', name: 'Nydalen', box: [400, 110, 140, 90], kind: 'teknik', streets: ['Nydalsveien', 'Gullhaugveien', 'Sandakerveien'] },
    { id: 'fornebu', name: 'Lysaker & Fornebu', box: [10, 160, 160, 120], kind: 'teknik', streets: ['Snarøyveien', 'Oksenøyveien', 'Lysaker torg', 'Fornebuveien'] },
    { id: 'alnabru', name: 'Alnabru & Økern', box: [780, 180, 190, 160], kind: 'industri', streets: ['Økernveien', 'Alnabruveien', 'Strømsveien'] },
  ],
};

const REYKJAVIK: CityMap = {
  country: 'IS', city: 'Reykjavik',
  water: [
    [0, 0, 1000, 0, 1000, 150, 800, 160, 600, 140, 420, 160, 300, 140, 120, 200, 0, 230],
    [0, 230, 120, 200, 100, 400, 140, 560, 0, 600],
    [470, 420, 510, 420, 515, 470, 470, 470],
    [0, 600, 140, 560, 400, 640, 520, 700, 0, 700],
  ],
  islands: [[700, 40, 760, 30, 790, 70, 730, 90]],
  parks: [{ name: 'Hljómskálagarður', poly: [460, 480, 530, 480, 530, 520, 460, 520] }, { name: 'Laugardalur', poly: [720, 330, 820, 330, 820, 400, 720, 400] }],
  streets: [
    { name: 'Laugavegur', line: [480, 380, 650, 360, 800, 340] },
    { name: 'Borgartún', line: [620, 300, 800, 280] },
    { name: 'Hringbraut', line: [200, 460, 450, 450, 650, 470] },
    { name: 'Miklabraut', line: [520, 520, 750, 500, 1000, 480] },
  ],
  waterLabels: [{ name: 'Faxaflói', x: 500, y: 60 }, { name: 'Tjörnin', x: 492, y: 445 }, { name: 'Skerjafjörður', x: 200, y: 660 }],
  districts: [
    { id: 'midborg', name: 'Miðborg', box: [400, 300, 180, 100], kind: 'finans', streets: ['Austurstræti', 'Lækjargata', 'Hafnarstræti', 'Pósthússtræti'] },
    { id: 'borgartun', name: 'Borgartún', box: [610, 220, 180, 80], kind: 'finans', streets: ['Borgartún', 'Katrínartún', 'Höfðatorg'] },
    { id: 'hofn', name: 'Gamla höfnin', box: [300, 175, 230, 90], kind: 'industri', streets: ['Grandagarður', 'Mýrargata', 'Geirsgata'] },
    { id: 'sundahofn', name: 'Sundahöfn', box: [820, 180, 160, 120], kind: 'industri', streets: ['Sundabakki', 'Korngarðar', 'Kleppsvegur'] },
    { id: 'vesturbaer', name: 'Vesturbær', box: [160, 280, 210, 150], kind: 'blandat', streets: ['Hofsvallagata', 'Hagamelur', 'Ægisíða'] },
    { id: 'kopavogur', name: 'Kópavogur', box: [600, 540, 250, 120], kind: 'teknik', streets: ['Hagasmári', 'Smáratorg', 'Hlíðasmári'] },
  ],
};

export const CITY_MAPS: Record<Country, CityMap> = { SE: STOCKHOLM, FI: HELSINKI, DK: COPENHAGEN, NO: OSLO, IS: REYKJAVIK };

/** Punkt i polygon (jämn-udda-regeln). */
export function inPoly(x: number, y: number, poly: Poly): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Ligger punkten i vatten (och inte på en ö)? */
export function isWater(map: CityMap, x: number, y: number): boolean {
  return map.water.some((w) => inPoly(x, y, w)) && !map.islands.some((i) => inPoly(x, y, i));
}
