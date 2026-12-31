/** Webbappen: service worker, installation och beständig lagring. */
interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let prompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();

/** Bara den fristående sidan blir en webbapp: inte Windows-programmet (127.0.0.1) och inte ett spelrum i skolans nät. */
export function canRegister(l: { protocol: string; hostname: string; pathname: string }): boolean {
  return (l.protocol === 'https:' || (l.protocol === 'http:' && l.hostname === 'localhost')) && !/\/(anslut|larare)\/?$/.test(l.pathname);
}

export function startWebbapp(): void {
  try {
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e as InstallPrompt; listeners.forEach((f) => f()); });
    addEventListener('appinstalled', () => { prompt = null; listeners.forEach((f) => f()); });
    if (import.meta.env.PROD && 'serviceWorker' in navigator && canRegister(location)) void navigator.serviceWorker.register('./sw.js').catch(() => { /* spelet fungerar ändå */ });
  } catch { /* äldre webbläsare */ }
}

export const installable = (): boolean => !!prompt;
export function onInstallable(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
export async function install(): Promise<void> { const p = prompt; if (!p) return; await p.prompt(); await p.userChoice; prompt = null; listeners.forEach((f) => f()); }
/** iPhone och iPad installerar via delningsmenyn och har ingen egen fråga. */
export function needsShareMenu(): boolean {
  try { return (/iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !matchMedia('(display-mode: standalone)').matches && canRegister(location); } catch { return false; }
}
/** Ber webbläsaren att inte rensa sparade spel när lagringen är full. */
export function keepStorage(): void { try { void navigator.storage?.persist?.().catch(() => false); } catch { /* saknas i äldre webbläsare */ } }
