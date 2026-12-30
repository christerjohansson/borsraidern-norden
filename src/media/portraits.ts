/** Porträtt av motspelarna i src/assets/portratt (se docs/bildprompter.md, avsnitt I). Saknas en fil visas spelarens färg. */
const files = import.meta.glob('../assets/portratt/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const URLS = new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.(jpe?g|png|webp)$/, ''), url]));

/** Porträtt-id för varje namn en motspelare kan ha, både namnet i spelet och personens namn i bildprompterna. */
const BY_NAME: Record<string, string> = {
  'Baronessan von Börs': 'person-baronessan',
  'Värdekapital Norrsken': 'person-norrsken', 'Ingrid Norrsken': 'person-norrsken',
  'Sixten Spekulant': 'person-sixten',
  'Industrigruppen Fjällhöjd': 'person-fjallhojd', 'Gunnar Fjällhöjd': 'person-fjallhojd',
  'Saga Lindqvist': 'person-lindqvist',
  'Olav Brekke': 'person-brekke',
  'Mette Kjær': 'person-kjaer',
  'Aino Virtanen': 'person-virtanen',
  'Einar Thorsson': 'person-thorsson',
  'Familjen Stjernsköld': 'person-stjernskold',
  'Kim Åberg': 'person-aberg',
  'Ragnhild Dahl': 'person-dahl',
};

export const PORTRAIT_IDS: string[] = [...new Set(Object.values(BY_NAME))];
export const portraitId = (name: string): string | undefined => BY_NAME[name];
export const portraitUrl = (name: string): string | undefined => { const id = BY_NAME[name]; return id ? URLS.get(id) : undefined; };
