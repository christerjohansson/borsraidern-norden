import { portraitId, portraitUrl } from '../media/portraits';
import { Icon } from './modern/icons';

/**
 * Motspelarens porträtt som rund miniatyr med spelarens färg som ram.
 * Saknas porträttfilen visas en platshållare med en personikon för motspelare (`rival` eller en känd person); andra spelare får en färgprick.
 */
export function PlayerMark({ name, color, rival = false }: { name: string; color: string; rival?: boolean }) {
  const src = portraitUrl(name);
  if (src) return <img class="portrait" src={src} alt="" width={22} height={22} loading="lazy" style={{ borderColor: color }} />;
  if (rival || portraitId(name)) return <span class="portrait portrait-saknas" style={{ borderColor: color, color }} aria-hidden="true"><Icon name="person" size={14} /></span>;
  return <span class="swatch" style={{ background: color }} aria-hidden="true" />;
}
