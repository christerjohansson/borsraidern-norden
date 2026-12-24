import { useState } from 'preact/hooks';
import { GLOSSARY } from '../data/glossary';

export function Glossary() {
  const [q, setQ] = useState('');
  const entries = Object.values(GLOSSARY).filter((g) => !q || (g.term + g.kort + g.lang).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.term.localeCompare(b.term, 'sv'));
  return (
    <section class="glossary">
      <h2>Ordlista</h2>
      <input type="search" placeholder="Sök begrepp" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Sök i ordlistan" />
      <dl>{entries.map((g) => <div><dt>{g.term}</dt><dd><strong>{g.kort}</strong> {g.lang}</dd></div>)}</dl>
    </section>
  );
}
