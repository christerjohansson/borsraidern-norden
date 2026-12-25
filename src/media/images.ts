/** Bildfiler som finns i src/assets/img (genererade med NanoBanana). Saknas en fil används illustrationens reserv. */
const files = import.meta.glob('../assets/img/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const IMAGE_URLS: Map<string, string> = new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.(jpe?g|png|webp)$/, ''), url]));
export const hasImage = (id: string) => IMAGE_URLS.has(id);
