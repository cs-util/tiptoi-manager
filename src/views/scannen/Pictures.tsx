import React from 'react';

const GLYPHS = {
  scan: 'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7.5 8v8M11 8v8M13.5 8v8M16.5 8v8',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.3 15.3 21 21',
  pen: 'M12 22c-1.200 0-1.700-1.500-2.300-3.200C8.300 15 7 12.500 7 8.500 7 4.500 9 2 12 2s5 2.500 5 6.500c0 4-1.300 6.500-2.700 10.300C13.700 20.500 13.200 22 12 22ZM10.500 9h3',
  download: 'M12 3v12M6.500 10l5.500 5.500 5.500-5.500M4 20.500h16',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2.500 3H19a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
  copy: 'M4 10v4h3.500L12 18V6l-4.500 4H4ZM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  check: 'M4.500 12.500l5 5 10-11',
  back: 'M20 12H5M11 5.500 4.500 12l6.500 6.500',
  close: 'M5.500 5.500l13 13M18.500 5.500l-13 13',
  book: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v18',
  trash: 'M4 6.500h16M9 6V3.500h6V6M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6',
  eject: 'M12 5l7.500 8.500h-15L12 5ZM4.500 18.500h15',
};
export type GlyphName = keyof typeof GLYPHS;

export const Glyph: React.FC<{ name: GlyphName }> = ({ name }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.200"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={GLYPHS[name]} />
  </svg>
);

const INK = 'var(--s-pic-ink)';
const PAPER = 'var(--s-pic-paper)';
const SHADE = 'var(--s-pic-shade)';
const PEN = 'var(--s-pic-pen)';
const ACCENT = 'var(--s-pic-accent)';

const Scene: React.FC<{ label?: string; children: React.ReactNode }> = ({ label, children }) => (
  <svg
    viewBox="0 0 320 230"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    fill="none"
    stroke={INK}
    strokeWidth="5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

type Mood = 'happy' | 'asleep' | 'full';

/** The pen has a face: its mood tells how things are without reading. */
const PenFigure: React.FC<{ x: number; y: number; mood: Mood; turn?: number }> = ({ x, y, mood, turn = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <path
      d="M0 92C-9 92-13 82-17 68-26 40-36 18-36-24-36-62-20-84 0-84S36-62 36-24C36 18 26 40 17 68 13 82 9 92 0 92Z"
      fill={PEN}
    />
    <path d="M-17 68C-13 82-9 92 0 92S13 82 17 68Z" fill={PAPER} />
    <circle cx="0" cy="26" r="9" fill={PAPER} />
    {mood === 'asleep' ? (
      <path d="M-19-34q6 6 12 0M7-34q6 6 12 0M-5-14h10" />
    ) : (
      <React.Fragment>
        <circle cx="-13" cy="-36" r="4" fill={INK} strokeWidth="2" />
        <circle cx="13" cy="-36" r="4" fill={INK} strokeWidth="2" />
        {mood === 'happy' ? <path d="M-13-20q13 14 26 0" /> : <ellipse cx="0" cy="-14" rx="6" ry="7" fill={INK} />}
      </React.Fragment>
    )}
  </g>
);

const BARS = [0, 6, 10, 18, 23, 31, 35, 43, 50, 54, 62, 67];

/** The back of a book; the barcode is the only thing that stands out. */
export const BarcodePicture: React.FC<{ label: string }> = ({ label }) => (
  <Scene label={label}>
    <path d="M44 24a8 8 0 0 1 8-8h166a8 8 0 0 1 8 8v182a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8Z" fill={ACCENT} />
    <path d="M212 16v198" />
    <path d="M66 46h100M66 66h122M66 86h76" stroke="#fff" strokeWidth="7" opacity="0.45" />
    <circle cx="86" cy="160" r="22" fill={PEN} />
    <path d="M78 160h16M86 152v16" stroke="#fff" />
    <rect x="156" y="106" width="136" height="94" rx="12" fill="#fff" />
    <g strokeWidth="0" fill={INK}>
      {BARS.map((x, i) => (
        <rect key={x} x={182 + x * 1.2} y="126" width={i % 3 === 0 ? 5 : 3} height="42" />
      ))}
    </g>
    <path d="M184 182h78" strokeWidth="4" strokeDasharray="1 9" />
    <path
      d="M142 118V100a10 10 0 0 1 10-10h18M278 90h18a10 10 0 0 1 10 10v18M306 188v18a10 10 0 0 1-10 10h-18M170 216h-18a10 10 0 0 1-10-10v-18"
      stroke="#d3261b"
      strokeWidth="8"
    />
  </Scene>
);

const Phone: React.FC = () => (
  <g>
    <rect x="34" y="34" width="92" height="160" rx="14" fill={INK} />
    <rect x="43" y="46" width="74" height="136" rx="5" fill={PAPER} />
    <path d="M58 74h44M58 92h30" stroke={SHADE} strokeWidth="7" />
    <rect x="56" y="140" width="48" height="24" rx="8" fill={ACCENT} strokeWidth="0" />
  </g>
);

/** Phone and pen, joined by the cable or not. */
export const CablePicture: React.FC<{ joined: boolean }> = ({ joined }) => (
  <Scene>
    {joined ? (
      <path stroke="var(--s-ink)" d="M80 196c0 40 90 32 90-30S172 14 232 14" strokeWidth="6" />
    ) : (
      <React.Fragment>
        <path stroke="var(--s-ink)" d="M80 196c0 34 68 30 74-14" strokeWidth="6" />
        <path d="M145 182l4-24 18 3-4 24Z" fill={PAPER} />
        <path stroke="var(--s-ink)" d="M232 14c-40 0-52 26-54 62" strokeWidth="6" />
        <path d="M168 76h20v22h-20Z" fill={PAPER} />
        <path d="M196 116l14 8M182 128l4 16M196 98l16-6" stroke="#d3261b" />
      </React.Fragment>
    )}
    <Phone />
    <PenFigure x={236} y={110} mood={joined ? 'happy' : 'asleep'} />
  </Scene>
);

/** The download folder with the file sticking out. */
export const FolderPicture: React.FC<{ wrong?: boolean }> = ({ wrong }) => (
  <Scene>
    <path d="M66 62a10 10 0 0 1 10-10h52l18 22h98a10 10 0 0 1 10 10v104H66Z" fill={SHADE} />
    <g transform="rotate(-5 160 90)">
      <rect x="106" y="22" width="108" height="130" rx="8" fill={PAPER} />
      <path d="M132 70v18h12l18 16V54l-18 16ZM176 66q12 13 0 26" stroke={ACCENT} />
    </g>
    <path d="M52 112a8 8 0 0 1 8-9h200a8 8 0 0 1 8 9l-10 88a10 10 0 0 1-10 9H72a10 10 0 0 1-10-9Z" fill={ACCENT} />
    <path
      d={wrong ? 'M144 140l32 32M176 140l-32 32' : 'M160 134v40M142 158l18 18 18-18'}
      stroke="#fff"
      strokeWidth="9"
    />
  </Scene>
);

export const FullPicture: React.FC = () => (
  <Scene>
    <g fill={PAPER}>
      <rect x="28" y="172" width="86" height="26" rx="5" />
      <rect x="38" y="146" width="70" height="26" rx="5" fill={ACCENT} />
      <rect x="24" y="120" width="82" height="26" rx="5" />
      <rect x="216" y="172" width="80" height="26" rx="5" fill={ACCENT} />
      <rect x="222" y="146" width="72" height="26" rx="5" />
    </g>
    <PenFigure x={162} y={112} mood="full" />
    <path stroke="var(--s-ink)" d="M14 206h292" />
  </Scene>
);

export const HappyPicture: React.FC = () => (
  <Scene>
    <path
      d="M62 60l14 12M50 108h18M258 60l-14 12M270 108h-18M84 24l8 16M236 24l-8 16"
      stroke="var(--s-ink)"
      strokeWidth="7"
    />
    <PenFigure x={160} y={114} mood="happy" turn={8} />
    <circle cx="222" cy="176" r="30" fill={ACCENT} />
    <path d="M208 177l10 11 19-22" stroke="#fff" strokeWidth="7" />
  </Scene>
);

export const CameraPicture: React.FC = () => (
  <Scene>
    <path
      d="M56 80a12 12 0 0 1 12-12h38l14-24h80l14 24h38a12 12 0 0 1 12 12v104a12 12 0 0 1-12 12H68a12 12 0 0 1-12-12Z"
      fill={PAPER}
    />
    <circle cx="160" cy="128" r="40" fill={SHADE} />
    <circle cx="160" cy="128" r="18" fill={INK} />
    <path d="M58 212 262 28" stroke="#d3261b" strokeWidth="11" />
  </Scene>
);

export const LostBookPicture: React.FC = () => (
  <Scene>
    <rect x="88" y="26" width="136" height="180" rx="8" fill={ACCENT} />
    <path d="M108 26v180" />
    <path d="M144 92q2-26 26-26t25 24q0 16-25 26v14M170 156v1" stroke="#fff" strokeWidth="11" />
  </Scene>
);

export const CloudPicture: React.FC = () => (
  <Scene>
    <path d="M92 174a40 40 0 0 1-2-80 62 62 0 0 1 118-10 46 46 0 0 1 20 90Z" fill={PAPER} />
    <path d="M160 100v46M140 128l20 20 20-20" stroke={ACCENT} strokeWidth="9" />
  </Scene>
);

/** Ring that fills up around the percentage. */
export const Ring: React.FC<{ percent: number }> = ({ percent }) => (
  <svg viewBox="0 0 230 230" aria-hidden="true" data-ring>
    <circle cx="115" cy="115" r="96" fill="none" stroke={PAPER} strokeWidth="24" />
    <circle
      cx="115"
      cy="115"
      r="96"
      fill="none"
      stroke={PEN}
      strokeWidth="24"
      strokeLinecap="round"
      pathLength="100"
      strokeDasharray={`${percent} 101`}
      opacity={percent ? 1 : 0}
      transform="rotate(-90 115 115)"
      style={{ transition: 'stroke-dasharray 300ms linear' }}
    />
    <text x="115" y="134" textAnchor="middle" fontSize="56" fontWeight="900" fill="var(--s-ink)">
      {percent} %
    </text>
  </svg>
);
