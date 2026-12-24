import { useState } from 'preact/hooks';
import { GLOSSARY } from '../data/glossary';

/** Begreppsförklaring: kort text vid hovring/fokus, lång text vid klick. */
export function Explain({ term, children }: { term: string; children?: preact.ComponentChildren }) {
  const g = GLOSSARY[term];
  const [open, setOpen] = useState(false);
  if (!g) return <>{children}</>;
  return (
    <span class="explain">
      <button type="button" class="explain-term" title={g.kort} aria-expanded={open} onClick={() => setOpen(!open)}>
        {children ?? g.term}
      </button>
      {open && (
        <span class="explain-pop" role="note">
          <strong>{g.term}</strong> {g.lang}
          <button type="button" class="explain-close" onClick={() => setOpen(false)} aria-label="Stäng förklaring">×</button>
        </span>
      )}
    </span>
  );
}
