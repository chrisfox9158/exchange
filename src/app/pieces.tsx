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
    draw: () => <path d="M2.5 5c1.7 0 2.8 1.6 4.3 3h10.4c1.5-1.4 2.6-3 4.3-3 0 3.1-1.6 5.2-3.8 5.7L16.6 16c-.4 2.4-2.3 4.2-4.6 4.2s-4.2-1.8-4.6-4.2L6.3 10.7C4.1 10.2 2.5 8.1 2.5 5Z M10 16.5a.9.9 0 1 0 0 .01Z M14 16.5a.9.9 0 1 0 0 .01Z" fillRule="evenodd" />,
  },
  {
    id: 'bear',
    name: 'Bear',
    color: '#2A2A2A',
    ink: '#F4EFE2',
    draw: () => (
      <path
        d="M6.5 3a3 3 0 0 1 2.9 2.2A7.6 7.6 0 0 1 12 4.8c.9 0 1.8.1 2.6.4A3 3 0 1 1 18.8 9 7.4 7.4 0 0 1 19.5 12.5 7.5 7.5 0 0 1 4.5 12.5c0-1.2.3-2.4.7-3.5A3 3 0 0 1 6.5 3Z M12 13.6c-1.6 0-2.9 1-2.9 2.3S10.4 18.2 12 18.2s2.9-1 2.9-2.3-1.3-2.3-2.9-2.3Z"
        fillRule="evenodd"
      />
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

export function pieceFor(state: GameState, playerId: string): Piece {
  const seat = Math.max(0, state.turnOrder.indexOf(playerId));
  return PIECES[seat % PIECES.length]!;
}

/** A piece as SVG, drawn inside an existing <svg>: a disc with the icon, centered on (x, y). */
export function PieceSvg({ piece, x, y, r, ring = '#14201A', ringWidth = 2.5 }: { piece: Piece; x: number; y: number; r: number; ring?: string; ringWidth?: number }) {
  const s = (r * 1.25) / 24;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={piece.color} stroke={ring} strokeWidth={ringWidth} />
      <g transform={`translate(${x - 12 * s} ${y - 12 * s}) scale(${s})`} fill={piece.ink}>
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
