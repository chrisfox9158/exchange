// What fills the four open city blocks inside the streets. A prototype to judge on screen:
// the two card decks, the holding square with a retro debt readout, and quiet city motifs.

import type { GameState } from '../../engine/state';
import { PieceSvg, pieceFor } from '../pieces';

// Block interiors in board pixels (the streets run along 70, 500 and 930).
const TL = { x: 285, y: 285 };
const TR = { x: 715, y: 285 };
const BL = { x: 285, y: 715 };
const BR = { x: 715, y: 715 };

export function Interiors({ state }: { state: GameState }) {
  return (
    <g className="interiors" aria-hidden="true">
      <Decks cx={TL.x} cy={TL.y} />
      <Skyline cx={TR.x} cy={TR.y} />
      <Park cx={BL.x} cy={BL.y} />
      <Holding cx={BR.x} cy={BR.y} state={state} />
    </g>
  );
}

// --- The two decks ---------------------------------------------------------------------------

function Decks({ cx, cy }: { cx: number; cy: number }) {
  const w = 118;
  const h = 160;
  const stack = (x: number, y: number, angle: number, face: React.ReactNode, back: string) => (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      {[3, 2, 1].map((i) => (
        <rect key={i} x={-w / 2 + i * 2.5} y={-h / 2 + i * 2.5} width={w} height={h} rx={10} fill={back} className="deck-edge" />
      ))}
      {face}
    </g>
  );
  const daily = (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} fill="#fbf8ef" stroke="#14201a" strokeWidth={2} />
      <text x={0} y={-h / 2 + 30} className="deck-paper-title">
        The Daily
      </text>
      <text x={0} y={-h / 2 + 52} className="deck-paper-title">
        Report
      </text>
      <line x1={-w / 2 + 12} y1={-h / 2 + 62} x2={w / 2 - 12} y2={-h / 2 + 62} stroke="#14201a" strokeWidth={3} />
      <line x1={-w / 2 + 12} y1={-h / 2 + 67} x2={w / 2 - 12} y2={-h / 2 + 67} stroke="#14201a" strokeWidth={1} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <line key={i} x1={-w / 2 + 14} y1={-h / 2 + 84 + i * 11} x2={i % 3 === 2 ? 10 : w / 2 - 14} y2={-h / 2 + 84 + i * 11} stroke="#9aa39d" strokeWidth={4} strokeLinecap="round" />
      ))}
    </g>
  );
  const news = (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} fill="#1d3fbb" stroke="#d7263d" strokeWidth={6} />
      <g transform="rotate(-6)">
        <rect x={-w / 2 + 8} y={-24} width={w - 16} height={34} rx={3} fill="#d7263d" />
        <text x={0} y={1} className="deck-news-title">
          NEWSFLASH!
        </text>
      </g>
      <path d="M6 -66 -12 -36h11l-5 22 20-30h-11z" fill="#ffe14d" />
      <path d="M-30 40h60M-30 54h44" stroke="#9fb0ee" strokeWidth={5} strokeLinecap="round" />
    </g>
  );
  return (
    <g className="decks">
      {stack(cx - 58, cy + 6, -11, daily, '#e7e1cf')}
      {stack(cx + 62, cy - 4, 9, news, '#15307f')}
    </g>
  );
}

// --- City motifs --------------------------------------------------------------------------

function Skyline({ cx, cy }: { cx: number; cy: number }) {
  const ground = cy + 110;
  const buildings = [
    { x: -150, w: 46, h: 120 },
    { x: -100, w: 38, h: 170 },
    { x: -58, w: 56, h: 230 },
    { x: 4, w: 40, h: 150 },
    { x: 50, w: 50, h: 200 },
    { x: 106, w: 42, h: 120 },
  ];
  return (
    <g className="motif">
      {buildings.map((b, i) => (
        <g key={i}>
          <rect x={cx + b.x} y={ground - b.h} width={b.w} height={b.h} rx={3} className="bldg" />
          {Array.from({ length: Math.floor((b.h - 20) / 22) }, (_, r) =>
            Array.from({ length: Math.floor((b.w - 8) / 14) }, (_, c) => <rect key={`${r}-${c}`} x={cx + b.x + 8 + c * 14} y={ground - b.h + 12 + r * 22} width={7} height={10} rx={1} className="window" />),
          )}
        </g>
      ))}
      <rect x={cx - 160} y={ground} width={320} height={6} rx={3} className="bldg" />
      {/* A ticker board on the tallest tower */}
      <rect x={cx - 52} y={ground - 222} width={44} height={10} rx={2} className="ticker-strip" />
    </g>
  );
}

function Park({ cx, cy }: { cx: number; cy: number }) {
  const trees = [
    [-110, -90, 30],
    [-60, -120, 22],
    [90, -100, 34],
    [120, -40, 24],
    [-120, 60, 26],
    [-80, 110, 32],
    [70, 100, 28],
    [120, 70, 20],
    [20, -130, 18],
  ];
  return (
    <g className="motif">
      <path d={`M${cx - 170} ${cy + 30} C ${cx - 60} ${cy - 10}, ${cx + 40} ${cy + 70}, ${cx + 170} ${cy + 10}`} className="park-path" />
      <path d={`M${cx - 30} ${cy - 170} C ${cx - 10} ${cy - 60}, ${cx + 30} ${cy + 40}, ${cx + 10} ${cy + 170}`} className="park-path" />
      <ellipse cx={cx + 5} cy={cy + 2} rx={52} ry={34} className="pond" />
      {trees.map(([x, y, r], i) => (
        <g key={i}>
          <circle cx={cx + x!} cy={cy + y!} r={r} className="tree" />
          <circle cx={cx + x! - r! * 0.3} cy={cy + y! - r! * 0.3} r={r! * 0.45} className="tree-light" />
        </g>
      ))}
    </g>
  );
}

// --- The holding square ------------------------------------------------------------------

/** Seven-segment digits for the debt readout. */
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  ' ': '',
};

function Digit({ x, y, ch, w = 22, h = 40 }: { x: number; y: number; ch: string; w?: number; h?: number }) {
  const t = 4.5;
  const on = SEGMENTS[ch] ?? '';
  const seg = (k: string, d: string) => <path key={k} d={d} className={on.includes(k) ? 'seg on' : 'seg'} />;
  const m = h / 2;
  const hz = (yy: number) => `M${x + t} ${yy}l${t / 2} ${-t / 2}h${w - 3 * t}l${t / 2} ${t / 2}l${-t / 2} ${t / 2}h${-(w - 3 * t)}z`;
  const vt = (xx: number, yy: number) => `M${xx} ${yy + t}l${t / 2} ${-t / 2}l${t / 2} ${t / 2}v${m - 2.5 * t}l${-t / 2} ${t / 2}l${-t / 2} ${-t / 2}z`;
  return (
    <g>
      {seg('a', hz(y))}
      {seg('g', hz(y + m))}
      {seg('d', hz(y + h))}
      {seg('f', vt(x, y))}
      {seg('b', vt(x + w - t, y))}
      {seg('e', vt(x, y + m))}
      {seg('c', vt(x + w - t, y + m))}
    </g>
  );
}

function Holding({ cx, cy, state }: { cx: number; cy: number; state: GameState }) {
  const held = state.turnOrder.filter((id) => state.players[id]!.inHolding && !state.players[id]!.out);
  const owed = Math.round(held.reduce((sum, id) => sum + state.players[id]!.debts.reduce((a, d) => a + d.amount, 0), 0));
  const digits = String(Math.min(99999, owed)).padStart(5, ' ');
  const r = 128;
  return (
    <g className="holding">
      <circle cx={cx} cy={cy} r={r} className="holding-ring" />
      <circle cx={cx} cy={cy} r={r - 12} className="holding-core" />
      {/* Bars */}
      {[-3, -2, -1, 0, 1, 2, 3].map((i) => {
        const x = cx + i * 30;
        const half = Math.sqrt(Math.max(0, (r - 12) ** 2 - (i * 30) ** 2));
        return <line key={i} x1={x} y1={cy - half} x2={x} y2={cy + half} className="holding-bar" />;
      })}
      <text x={cx} y={cy - 64} className="holding-title">
        HOLDING
      </text>
      <rect x={cx - 92} y={cy - 40} width={184} height={70} rx={8} className="readout" />
      <text x={cx - 80} y={cy - 2} className="readout-unit">
        $
      </text>
      {digits.split('').map((ch, i) => (
        <Digit key={i} x={cx - 62 + i * 27} y={cy - 28} ch={ch === ' ' ? (owed === 0 && i === 4 ? '0' : ' ') : ch} />
      ))}
      <text x={cx + 80} y={cy + 24} className="readout-unit small">
        k
      </text>
      <text x={cx} y={cy + 50} className="holding-sub">
        {held.length === 0 ? 'Nobody owes the bank' : 'owed by players in holding'}
      </text>
      {held.map((id, i) => (
        <PieceSvg key={id} piece={pieceFor(state, id)} x={cx + (i - (held.length - 1) / 2) * 34} y={cy + 82} r={14} ringWidth={2} />
      ))}
    </g>
  );
}
