import { PERSONAS } from '../data/personas';
/** Porträtt av motspelarna i src/assets/portratt (se docs/bildprompter.md, avsnitt I). Saknas en fil visas spelarens färg. */
const files = import.meta.glob('../assets/portratt/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const URLS = new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.(jpe?g|png|webp)$/, ''), url]));

/** Porträtt-id för varje namn en motspelare kan ha, både namnet i spelet och personens eget namn. */
const BY_NAME: Record<string, string> = Object.fromEntries(PERSONAS.flatMap((p) => [[p.name, p.id], [p.person, p.id]]));

export const PORTRAIT_IDS: string[] = [...new Set(Object.values(BY_NAME))];
export const portraitId = (name: string): string | undefined => BY_NAME[name];
export const portraitUrl = (name: string): string | undefined => { const id = BY_NAME[name]; return id ? URLS.get(id) : undefined; };
