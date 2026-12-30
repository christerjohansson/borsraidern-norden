/** Enkla linjeikoner (20 × 20) för det moderna gränssnittet. */
const P: Record<string, string> = {
  oversikt: 'M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z',
  marknad: 'M3 16h14M4 13l3.5-4 3 2.5L16 5M12.5 5H16v3.5',
  bolag: 'M4 17V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v12M12 9h3a1 1 0 0 1 1 1v7M3 17h14M7 7h2M7 10h2M7 13h2',
  portfolj: 'M3 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM13 10.5h4M7 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1',
  derivat: 'M10 3 3 6.5 10 10l7-3.5zM3 10l7 3.5 7-3.5M3 13.5 10 17l7-3.5',
  rantor: 'M5 15 15 5M6.5 8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM13.5 15a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  fonder: 'M10 3v7h7A7 7 0 1 1 10 3zM12.5 2.6A7 7 0 0 1 17.4 7.5H12.5z',
  kapital: 'M10 2.5c3 2 4.5 5 4.5 8.5L12 13.5H8L5.5 11c0-3.5 1.5-6.5 4.5-8.5zM8 13.5 7 17l3-1.5 3 1.5-1-3.5M10 8.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  styrelse: 'M7 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM2.5 16c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5M13.5 9a2 2 0 1 0 0-4M14 11.5c2 .3 3.5 2.1 3.5 4.5',
  uppkop: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 10.5a.5.5 0 1 0 0-1',
  tillsyn: 'M10 2.5 4 5v4.5c0 3.8 2.6 6.6 6 8 3.4-1.4 6-4.2 6-8V5zM7.5 10l2 2 3.5-4',
  larande: 'M2.5 7.5 10 4l7.5 3.5L10 11zM5.5 9v4c1.2 1.3 2.8 2 4.5 2s3.3-.7 4.5-2V9M17.5 7.5V12',
  borsposten: 'M4 4h10v12H5a1 1 0 0 1-1-1zM14 7h2v8a1 1 0 0 1-2 0M6.5 7h5M6.5 10h5M6.5 13h3',
  agarkarta: 'M10 3.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5zM4.5 13a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5zM15.5 13a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5zM10 7v3M10 10 4.5 13M10 10l5.5 3',
  karta: 'M3 5.5 7.5 4l5 2 4.5-1.5V15l-4.5 1.5-5-2L3 16zM7.5 4v10.5M12.5 6v10.5',
  ordlista: 'M5 3.5h9a1 1 0 0 1 1 1v12H6a1 1 0 0 1-1-1zM5 14.5a1 1 0 0 1 1-1h9M8 7h4',
  tema: 'M10 17a7 7 0 1 1 7-7c0 1.7-1.3 2.5-2.7 2.5H13a1.5 1.5 0 0 0-1 2.6c.6.6.2 1.9-2 1.9zM6.5 10a1 1 0 1 0 0-2M9 6.5a1 1 0 1 0 0-2M13 7a1 1 0 1 0 0-2',
  spara: 'M4 4a1 1 0 0 1 1-1h8l3 3v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM7 3v4h5V3M7 17v-5h6v5',
  nytt: 'M10 4v12M4 10h12',
  sok: 'M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM17 17l-3.6-3.6',
  klocka: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6.5V10l2.5 1.5',
  hjalp: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8 8a2 2 0 1 1 3 1.7c-.6.4-1 .8-1 1.5v.3M10 13.5v.01',
  post: 'M3.5 5.5h13v9h-13zM3.5 6l6.5 5 6.5-5',
  klocka2: 'M10 3a5 5 0 0 0-5 5v3l-1.5 2.5h13L15 11V8a5 5 0 0 0-5-5zM8 15.5a2 2 0 0 0 4 0',
  bak: 'M12 5 7 10l5 5',
  fram: 'M8 5l5 5-5 5',
  paus: 'M7 5v10M13 5v10',
  spela: 'M6.5 4.5v11l9-5.5z',
  hoppa: 'M4.5 4.5v11l7-5.5zM12 4.5v11l6-5.5z',
  meny: 'M5 10h.01M10 10h.01M15 10h.01',
  mittbolag: 'M4 17V3h8v14M12 8h4v9M3 17h14M6.5 6h3M6.5 9h3M6.5 12h3M14 11h0.5M14 14h0.5',
  person: 'M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 17c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5',
  stjarna: 'M10 3l2.1 4.4 4.9.7-3.5 3.4.8 4.8L10 14l-4.3 2.3.8-4.8L3 8.1l4.9-.7z',
};

export function Icon({ name, size = 20, filled = false }: { name: keyof typeof P | string; size?: number; filled?: boolean }) {
  return (
    <svg class="mx-icon" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d={P[name] ?? P.meny} />
    </svg>
  );
}
