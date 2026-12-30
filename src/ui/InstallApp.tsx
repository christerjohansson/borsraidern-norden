import { useEffect, useState } from 'preact/hooks';
import { install, installable, needsShareMenu, onInstallable } from './webbapp';

/** Installera spelet på datorn, surfplattan eller mobilen. Visas bara när det går. */
export function InstallApp() {
  const [can, setCan] = useState(installable);
  const [share] = useState(needsShareMenu);
  useEffect(() => onInstallable(() => setCan(installable())), []);
  if (can) return <p class="install"><button type="button" onClick={() => void install()}>Installera spelet</button> <span class="hint">Sedan fungerar det utan internet.</span></p>;
  if (share) return <p class="install hint">Installera spelet: tryck på <em>Dela</em> och välj <em>Lägg till på hemskärmen</em>. Sedan fungerar det utan internet.</p>;
  return null;
}
