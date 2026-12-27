/** Begrepp som förklaras första gången spelaren stöter på dem. */
export interface Concept { id: string; title: string; text: string }

export const CONCEPTS: Concept[] = [
  { id: 'budplikt', title: 'Budplikt närmar sig', text: 'Den som når 30 % av rösterna i ett noterat bolag måste erbjuda sig att köpa resten av aktierna (budplikt). Det skyddar minoriteten från att bli kvar med en ny storägare utan att få sälja till samma pris. Du kan också sälja ned under gränsen inom fyra veckor.' },
  { id: 'flaggning', title: 'Flaggning', text: 'När ditt innehav passerar 5, 10, 15, 20, 25, 30, 50, 66⅔ eller 90 % av rösterna eller kapitalet måste det offentliggöras. Marknaden ser då vem som köper, och det kan driva upp priset.' },
  { id: 'marginalkrav', title: 'Marginalkrav', text: 'Lånar du pengar mot dina aktier som säkerhet sätter banken en högsta belåningsgrad. Faller kurserna så att du passerar gränsen säljer banken dina aktier, ofta på botten. Hög belåning förstärker både vinster och förluster.' },
  { id: 'blankning', title: 'Blankning', text: 'Att blanka är att låna aktier och sälja dem i hopp om att köpa tillbaka billigare. Förlusten är i teorin obegränsad om kursen stiger, och du betalar en avgift för lånet. Större blankningar rapporteras till tillsynsmyndigheten.' },
  { id: 'stangd-period', title: 'Stängd period', text: 'Personer i ledande ställning får inte handla i bolagets aktier under 30 kalenderdagar före en rapport. I spelet gäller 21 börsdagar före kvartalsskiftet för bolag du kontrollerar eller är VD i. Handel då väcker Finansinspektionens intresse.' },
  { id: 'insider', title: 'Insiderinformation', text: 'Information som inte är offentlig och som kan påverka kursen är insiderinformation. Att handla på den, eller tipsa någon annan, är brottsligt enligt marknadsmissbruksförordningen (MAR). Ett tips från en kontakt kan vara just det.' },
  { id: 'marknadsmanipulation', title: 'Marknadsmanipulation', text: 'Att sprida falska eller vilseledande uppgifter för att påverka en kurs, och handla på det, är marknadsmanipulation enligt MAR. Finansinspektionen kan döma ut sanktionsavgift, och grova fall är brott. En blankningsrapport är laglig om den är sann, men inte om den är vilseledande.' },
  { id: 'isk-kf', title: 'ISK och kapitalförsäkring', text: 'På ISK och i kapitalförsäkring betalar du en schablonskatt på kapitalet i stället för skatt på vinster. År 2026 är de första 300 000 kronorna skattefria, sammanlagt för båda. Aktier i en kapitalförsäkring ägs formellt av försäkringsbolaget, så du får inga röster.' },
];
export const CONCEPT_BY_ID = new Map(CONCEPTS.map((c) => [c.id, c]));
