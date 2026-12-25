import { resolveIllustration, type Illustration } from '../../media/illustrations';

const INK = '#3a2a1c';
/** Gemensamma mönster: papper, skraffering och korsskraffering i kopparstickstil. */
function Defs({ id }: { id: string }) {
  return (
    <defs>
      <filter id={`paper-${id}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" /><feColorMatrix values="0 0 0 0 0.93  0 0 0 0 0.87  0 0 0 0 0.75  0 0 0 0.25 0" /><feComposite in2="SourceGraphic" operator="in" /></filter>
      <pattern id={`h-${id}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke={INK} stroke-width="1" /></pattern>
      <pattern id={`hl-${id}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><line x1="0" y1="0" x2="0" y2="7" stroke={INK} stroke-width="0.6" /></pattern>
      <pattern id={`x-${id}`} width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0L5 5M5 0L0 5" stroke={INK} stroke-width="0.7" /></pattern>
      <pattern id={`sky-${id}`} width="600" height="6" patternUnits="userSpaceOnUse"><line x1="0" y1="3" x2="600" y2="3" stroke={INK} stroke-width="0.35" /></pattern>
    </defs>
  );
}
const Frame = ({ id, children, label }: { id: string; children: preact.ComponentChildren; label: string }) => (
  <svg viewBox="0 0 600 400" role="img" aria-label={label} class="art">
    <Defs id={id} />
    <rect width="600" height="400" fill="#efe3c9" />
    <rect width="600" height="400" fill={`url(#sky-${id})`} opacity="0.6" />
    <g stroke={INK} stroke-width="1.6" fill="none" stroke-linejoin="round" stroke-linecap="round">{children}</g>
    <rect width="600" height="400" filter={`url(#paper-${id})`} opacity="0.5" />
  </svg>
);

function Borsgolv({ id }: { id: string }) {
  const rows = ['VOLV  285,40  ▲', 'ERIC   82,15  ▼', 'NDA    13,02  ▲', 'EQNR  250,10  ▲', 'NOVO  320,55  ▼', 'SEB   180,20  ▲'];
  return (
    <Frame id={id} label="Kurstavla på börsgolvet">
      <rect x="60" y="40" width="480" height="210" fill="#2e241a" />
      {rows.map((r, i) => <text x="90" y={80 + i * 30} fill="#efe3c9" stroke="none" font-family="Old Standard TT, Georgia, serif" font-size="22" letter-spacing="3">{r}</text>)}
      <circle cx="520" cy="25" r="16" fill="#efe3c9" /><path d="M520 25V15M520 25l7 5" />
      {[80, 150, 220, 300, 380, 450, 520].map((x, i) => (
        <g transform={`translate(${x} ${300 + (i % 2) * 12})`}><circle cx="0" cy="0" r="16" fill={`url(#h-${id})`} /><path d="M-30 70C-28 30 28 30 30 70Z" fill={`url(#x-${id})`} /></g>
      ))}
      <path d="M0 395H600" />
    </Frame>
  );
}
function Fabrik({ id }: { id: string }) {
  return (
    <Frame id={id} label="Fabrik med rykande skorstenar">
      {[[110, 60], [150, 40], [190, 70], [470, 55], [510, 35]].map(([x, y]) => <circle cx={x} cy={y} r="28" fill="#efe3c9" />)}
      <rect x="140" y="90" width="26" height="160" fill={`url(#h-${id})`} /><rect x="480" y="80" width="26" height="170" fill={`url(#h-${id})`} />
      <path d="M40 330V230L110 180V230L180 180V230L250 180V230L320 180V230L390 180V230L460 180V230L560 180V330Z" fill="#efe3c9" />
      <path d="M40 330V230L110 180V230L180 180V230L250 180V230L320 180V230L390 180V230L460 180V230L560 180V330Z" fill={`url(#hl-${id})`} />
      {[70, 140, 210, 280, 350, 420, 490].map((x) => <rect x={x} y="260" width="40" height="40" fill="#efe3c9" />)}
      <path d="M0 330H600M0 350H600" /><path d="M300 330V395" />
    </Frame>
  );
}
function Hamn({ id }: { id: string }) {
  return (
    <Frame id={id} label="Lastfartyg och kranar i hamnen">
      <path d="M380 260V60H460M380 60L330 110M440 60V120" /><path d="M500 260V80H580M500 80L460 120M560 80V140" />
      <path d="M60 250H520L480 310H100Z" fill={`url(#x-${id})`} />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect x={110 + i * 52} y={210} width="48" height="40" fill={i % 2 ? `url(#h-${id})` : '#efe3c9'} />)}
      {[0, 1, 2].map((i) => <rect x={136 + i * 104} y={170} width="48" height="40" fill={`url(#hl-${id})`} />)}
      <rect x="440" y="180" width="50" height="70" fill="#efe3c9" /><path d="M450 195h30M450 210h30" />
      {[330, 350, 370, 390].map((y, i) => <path d={`M${i * 15} ${y}c30-8 60 8 90 0s60-8 90 0 60 8 90 0 60-8 90 0 60 8 90 0 60-8 90 0`} stroke-width="1" />)}
    </Frame>
  );
}
function Plattform({ id }: { id: string }) {
  return (
    <Frame id={id} label="Oljeplattform till havs">
      <path d="M180 330L210 200M420 330L390 200M260 330L270 200M340 330L330 200" />
      <path d="M190 280H410M200 240H400M185 300L415 300" stroke-width="1" />
      <rect x="160" y="170" width="280" height="35" fill={`url(#x-${id})`} />
      <path d="M300 170L280 40H320L300 170M285 80H315M290 120H310M280 40L320 80M320 40L280 80" />
      <path d="M440 175L520 120" /><path d="M520 120c10-20 0-30 5-45 10 15 15 30-5 45" fill="#efe3c9" />
      <rect x="180" y="135" width="70" height="35" fill={`url(#hl-${id})`} />
      {[330, 350, 370, 390].map((y, i) => <path d={`M${i * 20 - 40} ${y}c30-8 60 8 90 0s60-8 90 0 60 8 90 0 60-8 90 0 60 8 90 0 60-8 90 0 60 8 90 0`} stroke-width="1" />)}
    </Frame>
  );
}
function Labb({ id }: { id: string }) {
  return (
    <Frame id={id} label="Laboratorium med kolvar och mikroskop">
      <path d="M40 120H560M40 200H560" /><path d="M40 300H560V320H40Z" fill={`url(#h-${id})`} />
      {[70, 130, 190, 400, 460, 520].map((x, i) => <rect x={x} y={90 - (i % 3) * 10} width="26" height={30 + (i % 3) * 10} fill={i % 2 ? `url(#hl-${id})` : '#efe3c9'} />)}
      <path d="M120 300L150 220V170H170V220L200 300Z" fill="#efe3c9" /><path d="M128 280H192" /><path d="M130 285L190 285L200 300L120 300Z" fill={`url(#x-${id})`} />
      <path d="M240 300c0-30 15-45 40-45s40 15 40 45Z" fill={`url(#hl-${id})`} /><path d="M270 255V190H290V255" />
      <path d="M400 300H480M440 300V270M420 270H470L455 190L475 170L430 150" stroke-width="2.2" /><circle cx="445" cy="232" r="14" fill="#efe3c9" />
    </Frame>
  );
}
function Stad({ id }: { id: string }) {
  return (
    <Frame id={id} label="Stadssiluett med kyrktorn och kontorshus">
      <path d="M0 330H600" />
      {[[20, 210, 70], [100, 170, 60], [170, 230, 50], [330, 150, 70], [410, 200, 60], [480, 120, 80]].map(([x, y, w]) => (
        <g><rect x={x} y={y} width={w} height={330 - y} fill="#efe3c9" /><rect x={x} y={y} width={w} height={330 - y} fill={`url(#hl-${id})`} opacity="0.7" />
          {Array.from({ length: Math.floor((330 - y - 20) / 22) }, (_, r) => <path d={`M${x + 10} ${y + 15 + r * 22}h${w - 20}`} stroke-dasharray="8 6" stroke-width="1" />)}</g>
      ))}
      <path d="M240 330V170L265 120L290 170V330Z" fill="#efe3c9" /><path d="M265 120V40M255 60H275" /><path d="M240 170H290" /><rect x="255" y="200" width="20" height="30" fill={`url(#x-${id})`} />
      <path d="M0 360c40-10 80 10 120 0s80-10 120 0 80 10 120 0 80-10 120 0 80 10 120 0" stroke-width="1" />
    </Frame>
  );
}
const SVGS: Record<string, (p: { id: string }) => preact.JSX.Element> = { borsgolv: Borsgolv, fabrik: Fabrik, hamn: Hamn, plattform: Plattform, labb: Labb, stad: Stad };

/** Visar en illustration: foto eller kodritad SVG. */
export function ArtImage({ ill: wanted, uid = 'a' }: { ill: Illustration; uid?: string }) {
  // Bildfilen om den finns, annars den kodritade bilden eller illustrationens reserv.
  const ill = resolveIllustration(wanted);
  if (ill.src) return <img class="art" src={ill.src} alt={ill.alt} loading="lazy" />;
  const C = SVGS[ill.id] ?? Borsgolv;
  return <C id={`${ill.id}-${uid}`} />;
}
