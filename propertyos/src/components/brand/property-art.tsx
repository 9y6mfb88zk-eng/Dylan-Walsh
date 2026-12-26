import clsx from "clsx";
import type { PropertyType } from "@/lib/types";

/**
 * Placeholder imagery: front elevations drawn in SVG, one per property type.
 * Colours vary by property so cards stay recognisable. Replace with photographs later.
 */

interface Skin {
  sky: string;
  wall: string;
  wallDark: string;
  roof: string;
  door: string;
}

const SKINS: Skin[] = [
  { sky: "#dfe7f1", wall: "#b4735a", wallDark: "#9d6049", roof: "#43506a", door: "#1f3a63" },
  { sky: "#e6ebee", wall: "#d9cdb8", wallDark: "#c3b59c", roof: "#5a4a48", door: "#2f5d50" },
  { sky: "#dde8ec", wall: "#a8624f", wallDark: "#8f5040", roof: "#3a475c", door: "#c9a227" },
  { sky: "#e4e8f0", wall: "#e4e0d8", wallDark: "#cbc6bb", roof: "#4b5870", door: "#8c2f2b" },
  { sky: "#dce5ee", wall: "#c29a7a", wallDark: "#a98264", roof: "#394a5e", door: "#24405f" },
];

const GLASS = "#c3d4e6";
const FRAME = "#fbfaf7";

function Window({ x, y, w, h, cols = 2 }: { x: number; y: number; w: number; h: number; cols?: number }) {
  return (
    <g>
      <rect x={x - 2} y={y + h} width={w + 4} height={2.6} fill={FRAME} />
      <rect x={x} y={y} width={w} height={h} fill={FRAME} />
      {Array.from({ length: cols }, (_, i) => {
        const cw = (w - 1.8 * (cols + 1)) / cols;
        const cx = x + 1.8 + i * (cw + 1.8);
        return (
          <g key={i}>
            <rect x={cx} y={y + 1.8} width={cw} height={h * 0.34} fill={GLASS} />
            <rect x={cx} y={y + 3.6 + h * 0.34} width={cw} height={h * 0.66 - 5.4} fill={GLASS} />
          </g>
        );
      })}
    </g>
  );
}

function Door({ x, y, color, h = 38 }: { x: number; y: number; color: string; h?: number }) {
  return (
    <g>
      <rect x={x - 2.5} y={y - 9} width={21} height={h + 9} fill={FRAME} />
      <rect x={x} y={y - 6.5} width={16} height={5} fill={GLASS} />
      <rect x={x} y={y} width={16} height={h} fill={color} />
      <rect x={x + 3} y={y + 4} width={10} height={h * 0.34} fill="#fff" opacity="0.16" />
      <rect x={x + 3} y={y + h * 0.54} width={10} height={h * 0.34} fill="#fff" opacity="0.1" />
      <circle cx={x + 13} cy={y + h * 0.5} r="1" fill="#e9dcb4" />
      <rect x={x - 4} y={y + h} width={24} height={3} fill="#c9ccd1" />
    </g>
  );
}

function Terrace({ x, s, faded }: { x: number; s: Skin; faded?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`} opacity={faded ? 0.5 : 1}>
      <rect x="0" y="62" width="104" height="98" fill={s.wall} />
      <path d="M0 62 6 34h92l6 28z" fill={s.roof} />
      <rect x="0" y="62" width="104" height="4" fill={FRAME} opacity="0.85" />
      <rect x="80" y="18" width="15" height="24" fill={s.wallDark} />
      <rect x="78" y="16" width="19" height="4" fill={s.roof} />
      <Window x={14} y={74} w={22} h={28} />
      <Window x={67} y={74} w={22} h={28} />
      <path d="M8 116h42v44H8z" fill={s.wallDark} />
      <path d="M5 116 11 109h36l6 7z" fill={s.roof} />
      <Window x={13} y={121} w={32} h={26} cols={3} />
      <Door x={69} y={119} color={s.door} />
    </g>
  );
}

function Semi({ s }: { s: Skin }) {
  const half = (flip: boolean) => (
    <g transform={flip ? "translate(320 0) scale(-1 1)" : undefined} opacity={flip ? 0.55 : 1}>
      <rect x="62" y="66" width="98" height="94" fill={s.wall} />
      <rect x="62" y="66" width="98" height="40" fill={FRAME} opacity="0.55" />
      <path d="M52 66 92 26h68v40z" fill={s.roof} />
      <path d="M70 106V60l27-20 27 20v46z" fill={s.wallDark} />
      <path d="M64 63 97 37l33 26-4 4-29-22-29 22z" fill={FRAME} />
      <Window x={80} y={70} w={34} h={26} cols={3} />
      <Window x={133} y={74} w={18} h={22} />
      <Window x={74} y={117} w={46} h={28} cols={4} />
      <Door x={133} y={119} color={s.door} />
    </g>
  );
  return (
    <>
      {half(true)}
      {half(false)}
      <rect x="151" y="14" width="18" height="24" fill={s.wallDark} />
      <rect x="149" y="12" width="22" height="4" fill={s.roof} />
    </>
  );
}

function Detached({ s }: { s: Skin }) {
  return (
    <>
      <rect x="222" y="104" width="62" height="56" fill={s.wallDark} />
      <path d="M216 104 226 88h52l12 16z" fill={s.roof} />
      <rect x="231" y="117" width="44" height="43" fill={FRAME} />
      {[125, 133, 141, 149].map((y) => (
        <rect key={y} x="231" y={y} width="44" height="1.2" fill="#cfd3d8" />
      ))}
      <rect x="58" y="62" width="166" height="98" fill={s.wall} />
      <path d="M48 62 72 24h138l24 38z" fill={s.roof} />
      <path d="M72 62 106 32l34 30v98H72z" fill={s.wallDark} />
      <path d="M66 63 106 27l40 36-4 4-36-32-36 32z" fill={FRAME} />
      <rect x="188" y="14" width="16" height="24" fill={s.wallDark} />
      <rect x="186" y="12" width="20" height="4" fill={s.roof} />
      <Window x={88} y={72} w={36} h={26} cols={3} />
      <Window x={86} y={118} w={40} h={28} cols={3} />
      <Window x={154} y={74} w={20} h={26} />
      <Window x={194} y={74} w={20} h={26} />
      <Door x={156} y={119} color={s.door} />
      <Window x={190} y={118} w={26} h={26} />
    </>
  );
}

function Flats({ s }: { s: Skin }) {
  return (
    <>
      <rect x="74" y="22" width="172" height="138" fill={s.wall} />
      <rect x="68" y="16" width="184" height="7" fill={s.roof} />
      <rect x="140" y="22" width="40" height="138" fill={s.wallDark} />
      {[32, 64, 96].map((y) => (
        <g key={y}>
          <Window x={86} y={y} w={40} h={20} cols={3} />
          <Window x={194} y={y} w={40} h={20} cols={3} />
          <rect x="84" y={y + 21} width="44" height="4" fill={s.roof} opacity="0.75" />
          <rect x="192" y={y + 21} width="44" height="4" fill={s.roof} opacity="0.75" />
          <Window x={150} y={y} w={20} h={20} />
        </g>
      ))}
      <Window x={86} y={130} w={40} h={20} cols={3} />
      <Window x={194} y={130} w={40} h={20} cols={3} />
      <rect x="134" y="122" width="52" height="5" fill={FRAME} />
      <rect x="145" y="130" width="30" height="30" fill={FRAME} />
      <rect x="147" y="132" width="12" height="28" fill={s.door} />
      <rect x="161" y="132" width="12" height="28" fill={s.door} />
    </>
  );
}

function Bungalow({ s }: { s: Skin }) {
  return (
    <>
      <rect x="58" y="96" width="204" height="64" fill={s.wall} />
      <path d="M46 98 88 52h144l42 46z" fill={s.roof} />
      <path d="M74 98 110 66l36 32v62H74z" fill={s.wallDark} />
      <path d="M68 99 110 61l42 38-4 4-38-34-38 34z" fill={FRAME} />
      <rect x="206" y="40" width="16" height="24" fill={s.wallDark} />
      <rect x="204" y="38" width="20" height="4" fill={s.roof} />
      <Window x={88} y={112} w={44} h={30} cols={3} />
      <Door x={168} y={119} color={s.door} />
      <Window x={204} y={112} w={42} h={28} cols={3} />
    </>
  );
}

const shrub = (x: number, r: number) => <path key={x} d={`M${x - r} 160a${r} ${r * 0.95} 0 0 1 ${r * 2} 0z`} fill="#7d9a86" />;

export function PropertyArt({ type, seed, className }: { type: PropertyType; seed: string; className?: string }) {
  const n = [...seed].reduce((t, ch) => t + ch.charCodeAt(0), 0);
  const s = SKINS[n % SKINS.length];
  const next = SKINS[(n + 1) % SKINS.length];
  return (
    <svg viewBox="0 0 320 172" preserveAspectRatio="xMidYMax meet" className={clsx("block bg-sunken", className)} role="img" aria-label={`Illustration of a ${type.toLowerCase()}`}>
      {/* Sky, hills and pavement run past the viewBox so any container shape is filled. */}
      <rect x="-800" y="-800" width="1920" height="1000" fill={s.sky} />
      <path d="M-800 128c120-16 260 8 420-4s260 6 380-2 170-10 300-2 240 12 380 0 260-6 440 4v60H-800z" fill="#c9d4dc" opacity="0.7" />
      {type === "Terraced house" ? (
        <>
          {[-308, -204, -100, 4, 212, 316, 420, 524].map((x) => (
            <Terrace key={x} x={x} s={next} faded />
          ))}
          <Terrace x={108} s={s} />
        </>
      ) : type === "Semi-detached house" ? (
        <Semi s={s} />
      ) : type === "Detached house" ? (
        <Detached s={s} />
      ) : type === "Flat" ? (
        <Flats s={s} />
      ) : (
        <Bungalow s={s} />
      )}
      {type !== "Terraced house" ? [shrub(34, 13), shrub(300, 11)] : null}
      <rect x="-800" y="160" width="1920" height="20" fill="#b9c0c9" />
      <rect x="-800" y="160" width="1920" height="2.5" fill="#d8dce1" />
    </svg>
  );
}

/** A terraced street at dusk, used on the dark marketing sections. Lit windows are homes with an open case. */
export function StreetScene({ className }: { className?: string }) {
  const homes = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const lit = new Set(["1-0", "3-2", "6-1", "7-2", "10-0"]);
  return (
    <svg viewBox="0 0 1440 170" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      {homes.map((i) => {
        const x = i * 120;
        const lift = [0, 8, 0, 14, 4, 0, 10, 0, 6, 16, 2, 8][i];
        const wall = i % 2 ? "#17263e" : "#1b2c47";
        const pane = (key: string) => (lit.has(key) ? "#f0c674" : "#2b3f60");
        return (
          <g key={i} transform={`translate(${x} ${-lift})`}>
            <rect y="72" width="120.5" height="120" fill={wall} />
            <path d="M0 72 8 42h104l8.5 30z" fill="#223556" />
            <rect x="92" y="22" width="16" height="28" fill={wall} />
            <rect x="90" y="20" width="20" height="4" fill="#2b3f60" />
            {[
              ["0", 18, 84, 24, 28],
              ["1", 76, 84, 24, 28],
              ["2", 14, 128, 38, 28],
            ].map(([k, wx, wy, w, h]) => (
              <g key={k as string}>
                <rect x={wx as number} y={wy as number} width={w as number} height={h as number} fill={pane(`${i}-${k}`)} />
                <rect x={(wx as number) + (w as number) / 2 - 0.75} y={wy as number} width="1.5" height={h as number} fill={wall} />
                <rect x={wx as number} y={(wy as number) + 10} width={w as number} height="1.5" fill={wall} />
              </g>
            ))}
            <rect x="80" y="126" width="18" height="70" fill="#2b3f60" />
            <rect x="80" y="126" width="18" height="6" fill="#35496b" />
          </g>
        );
      })}
    </svg>
  );
}
