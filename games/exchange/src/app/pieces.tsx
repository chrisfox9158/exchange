// The player pieces. Each player gets one at the start of the game by seat order: it's their
// token on the board, the badge on lots they own, and their avatar everywhere else.
// All drawn here on a 24×24 grid, in one ink, so they read at any size.

import type { GameState } from '../engine/state';

export interface Piece {
  id: string;
  name: string;
  /** Disc color behind the icon. */
  color: string;
  /** Icon color on the disc. */
  ink: string;
  draw: () => React.ReactNode;
}

export const PIECES: Piece[] = [
  {
    id: 'bull',
    name: 'Bull',
    color: '#F4EFE2',
    ink: '#14201A',
    // Built as a left half plus its mirror image, so both sides match exactly.
    draw: () => (
      <>
        {/* Nudged up so the whole head sits centered on the disc. */}
        <g transform="translate(0 -0.9)">
          <path d={mirrored('M12 8.6H7.6C6 8.6 4.4 7.6 3.3 5.2C2.6 8.6 4.4 11 7 11.3L7.4 15.2C7.8 18.4 9.7 20.6 12 20.6')} />
          <path d={pair('M7.2 11.8L4.4 13.1L7.5 14.4Z')} />
        </g>
      </>
    ),
  },
  {
    id: 'bear',
    name: 'Bear',
    color: '#2A2A2A',
    ink: '#F4EFE2',
    draw: () => (
      <>
        {/* Ears and head together sit centered on the disc. */}
        <circle cx={6.4} cy={7} r={3.1} />
        <circle cx={17.6} cy={7} r={3.1} />
        <ellipse cx={12} cy={13.6} rx={7.6} ry={7.2} />
        <ellipse cx={12} cy={16.6} rx={3.1} ry={2.4} fill="currentColor" className="cut" />
      </>
    ),
  },
  {
    id: 'briefcase',
    name: 'Briefcase',
    color: '#B8C0C8',
    ink: '#14201A',
    draw: () => <path d="M9 4h6a1.5 1.5 0 0 1 1.5 1.5V7H20a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 7h3.5V5.5A1.5 1.5 0 0 1 9 4Zm.5 3h5V6h-5ZM2.5 12.5h8v1.5h3v-1.5h8v1h-8V15h-3v-1.5h-8Z" fillRule="evenodd" />,
  },
  {
    id: 'bell',
    name: 'Bell',
    color: '#F2C14E',
    ink: '#14201A',
    draw: () => <path d="M12 2.5a1.3 1.3 0 0 1 1.3 1.3v.9A6.3 6.3 0 0 1 18.3 11v4.2l2.2 2.3v1.2h-17v-1.2l2.2-2.3V11a6.3 6.3 0 0 1 5-6.3v-.9A1.3 1.3 0 0 1 12 2.5ZM9.6 19.8h4.8a2.4 2.4 0 0 1-4.8 0Z" />,
  },
  {
    id: 'rocket',
    name: 'Rocket',
    color: '#5CCFC2',
    ink: '#14201A',
    draw: () => (
      <path
        d="M12 1.8c3.3 2.3 5.1 6.4 5 10.6l2.8 3.4-.9 3.4-3.4-1.6H8.5l-3.4 1.6-.9-3.4L7 12.4C6.9 8.2 8.7 4.1 12 1.8Zm0 6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM10.2 18.6h3.6L12 22.4Z"
        fillRule="evenodd"
      />
    ),
  },
  {
    id: 'diamond',
    name: 'Diamond',
    color: '#FF86AE',
    ink: '#14201A',
    draw: () => <path d="M6.3 3.5h11.4l4 5.6L12 21 2.3 9.1Zm1 1.6L5 8.4h3.3Zm9.4 0-1 3.3H19Zm-7.3 3.3h5.2L12 4.9ZM5.1 10l5.6 6.9L8.4 10Zm5.1 0L12 16l1.8-6Zm5.4 0-2.3 6.9 5.6-6.9Z" fillRule="evenodd" />,
  },
  {
    id: 'crown',
    name: 'Crown',
    color: '#A7E06C',
    ink: '#14201A',
    draw: () => <path d="M2.5 7.5 7.4 11.6 12 4.3l4.6 7.3 4.9-4.1-1.9 11H4.4Zm2.3 13h14.4v1.6H4.8Z" />,
  },
  {
    id: 'key',
    name: 'Key',
    color: '#8E9CFF',
    ink: '#14201A',
    draw: () => (
      <path
        d="M7.5 6.2a5.3 5.3 0 0 1 5.1 3.9h8.9v3.3h-1.9v2.8h-3v-2.8h-4a5.3 5.3 0 1 1-5.1-7.2Zm0 3.2a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2Z"
        fillRule="evenodd"
      />
    ),
  },
];

/**
 * Closes a left-half outline (drawn from the top center down to the bottom center) with its
 * mirror image across x = 12. Only absolute M, L, H, V and C commands are used in halves.
 */
function mirrored(half: string): string {
  const tokens = half.match(/[MLHVCZ]|-?\d*\.?\d+/g)!;
  const cmds: { c: string; n: number[] }[] = [];
  for (const t of tokens) {
    if (/[A-Z]/.test(t)) cmds.push({ c: t, n: [] });
    else cmds.at(-1)!.n.push(Number(t));
  }
  if (cmds.at(-1)!.c === 'Z') return half; // a closed shape on one side: mirror it as a copy
  // Collect points to reverse: walk the half and record each segment's end point.
  const flip = (x: number) => 24 - x;
  let out = half;
  // Walk back from the bottom center up the right side by replaying segments in reverse.
  const pts: { c: string; n: number[]; from: [number, number] }[] = [];
  let cur: [number, number] = [0, 0];
  for (const { c, n } of cmds) {
    const from = cur;
    if (c === 'M' || c === 'L') cur = [n[0]!, n[1]!];
    else if (c === 'H') cur = [n[0]!, cur[1]];
    else if (c === 'V') cur = [cur[0], n[0]!];
    else if (c === 'C') cur = [n[4]!, n[5]!];
    if (c !== 'M') pts.push({ c, n, from });
  }
  for (const { c, n, from } of pts.reverse()) {
    if (c === 'C') out += `C${flip(n[2]!)} ${n[3]} ${flip(n[0]!)} ${n[1]} ${flip(from[0])} ${from[1]}`;
    else out += `L${flip(from[0])} ${from[1]}`;
  }
  return out + 'Z';
}

/** A closed shape on the left side plus its mirror on the right. */
export function pair(shape: string): string {
  return shape + ' ' + shape.replace(/([MLC])([^MLCZ]*)/g, (_, c: string, args: string) => {
    const n = args.trim().split(/[\s,]+/).map(Number);
    for (let i = 0; i < n.length; i += 2) n[i] = 24 - n[i]!;
    return c + n.join(' ');
  });
}

export function pieceFor(state: GameState, playerId: string): Piece {
  const picked = state.players[playerId]?.piece;
  const chosen = picked ? PIECES.find((p) => p.id === picked) : undefined;
  if (chosen) return chosen;
  const seat = Math.max(0, state.turnOrder.indexOf(playerId));
  return PIECES[seat % PIECES.length]!;
}

export const pieceById = (id: string | undefined): Piece => PIECES.find((p) => p.id === id) ?? PIECES[0]!;

/** The first piece nobody has taken yet. */
export function firstFreePiece(taken: (string | undefined)[]): string {
  return (PIECES.find((p) => !taken.includes(p.id)) ?? PIECES[0]!).id;
}

/** A piece as SVG, drawn inside an existing <svg>: a disc with the icon, centered on (x, y). */
export function PieceSvg({ piece, x, y, r, ring = '#14201A', ringWidth = 2.5 }: { piece: Piece; x: number; y: number; r: number; ring?: string; ringWidth?: number }) {
  const s = (r * 1.25) / 24;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={piece.color} stroke={ring} strokeWidth={ringWidth} />
      <g transform={`translate(${x - 12 * s} ${y - 12 * s}) scale(${s})`} fill={piece.ink} color={piece.color}>
        {piece.draw()}
      </g>
    </g>
  );
}

/** A piece as a standalone element, for lists and the phone. */
export function PieceBadge({ piece, size = 32, title }: { piece: Piece; size?: number; title?: string }) {
  return (
    <svg className="piece-badge" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={title ?? piece.name}>
      <PieceSvg piece={piece} x={20} y={20} r={18} />
    </svg>
  );
}
