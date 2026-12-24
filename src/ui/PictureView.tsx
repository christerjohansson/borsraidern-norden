import type { WorldView } from '../worker/protocol';
import { galleryItems } from '../media/frontpage';
import { ArtImage } from './art/Art';

/** Helsidesbild med bildtext, kopplad till dagens viktigaste nyheter. Växlar mellan förstasidans bilder. */
export function PictureView({ view, index, onSelect }: { view: WorldView; index: number; onSelect: (id: string) => void }) {
  const items = galleryItems(view);
  const a = items[index % items.length];
  return (
    <figure class="picture">
      <div class="picture-img"><ArtImage ill={a.image} uid={`p${index}`} /></div>
      <figcaption>
        <span class="picture-kicker">Börsposten · bild</span>
        <strong>{a.companyId ? <button type="button" class="np-link" onClick={() => onSelect(a.companyId!)}>{a.headline}</button> : a.headline}</strong>
        <em>{a.image.caption}</em>
      </figcaption>
    </figure>
  );
}
