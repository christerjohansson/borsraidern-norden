import type { Action } from '../engine/types';

/** Förklarar ett begrepp första gången spelaren stöter på det. */
export function ConceptCard({ concept, onAction }: { concept: { id: string; title: string; text: string }; onAction: (a: Action) => void }) {
  return (
    <div class="concept-card" role="status" aria-labelledby={`concept-${concept.id}`}>
      <p class="concept-kicker">Bra att veta</p>
      <h3 id={`concept-${concept.id}`}>{concept.title}</h3>
      <p>{concept.text}</p>
      <button type="button" class="primary" onClick={() => onAction({ type: 'ackConcept', id: concept.id })}>Jag förstår</button>
    </div>
  );
}
