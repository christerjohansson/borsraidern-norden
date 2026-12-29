export type Theme = 'modern' | 'klassisk';
const KEY = 'maktspelet-tema';
/** Temat hette tidigare borsraidern-tema; det läses om det nya saknas. */
const OLD_KEY = 'borsraidern-tema';

export const readTheme = (): Theme => {
  try { return (localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)) === 'klassisk' ? 'klassisk' : 'modern'; } catch { return 'modern'; }
};
export const saveTheme = (t: Theme) => { try { localStorage.setItem(KEY, t); } catch { /* lagring kan saknas */ } };
