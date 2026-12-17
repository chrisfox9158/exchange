// The board, drawn in SVG from the engine's own layout.
// Open lots are white tiles on their district's color; company land fills solid; a privately
// owned lot carries its owner's piece in the corner. Tokens hop along their path square by square.

import { EXCHANGE_ID, type LotSquare, type Square } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { hqController } from '../../engine/expansion';
import { lotPrice } from '../../engine/market';
import type { GameState } from '../../engine/state';
import { TIMING, type Show } from '../host';
import { PieceSvg, pieceFor } from '../pieces';
import { COLOR } from '../theme';

const SIZE = 1000;
const MARGIN = 70;
const UNIT = (SIZE - MARGIN * 2) / 2; // grid unit → px
const STEP = UNIT / 8; // one square
const TILE = STEP - 7;
const px = (v: number) => MARGIN + v * UNIT;

export interface BoardProps {
  state: GameState;
  show: Show;
  now: number;
  /** Squares to light up and label, e.g. where the current player can move. */
  highlight?: string[];
  /** A square to label because something is happening there. */
  focus?: string | null;
}

/** Where a player's token should be drawn right now, mid-hop if it's moving. */
export function tokenSquare(state: GameState, show: Show, now: number, playerId: string): { square: string; moving: boolean } {
  const p = state.players[playerId]!;
  const m = show.motion;
  if (m && m.player === playerId) {
    if (now < m.at) return { square: m.from, moving: false };
    const i = Math.floor((now - m.at) / TIMING.stepMs);
    if (i < m.path.length) return { square: m.path[i]!, moving: true };
  }
  return { square: p.position, moving: false };
}

export function Board({ state, show, now, highlight = [], focus = null }: BoardProps) {
  const squares = [...BOARD.squares.values()];
  const lots = squares.filter((s): s is LotSquare => s.kind === 'lot');
  const current = state.turnOrder[state.current];

  // Half-blocks: the three lots of one district on one street share a colored backing.
  const groups = new Map<string, LotSquare[]>();
  for (const l of lots) {
    const k = `${l.block}|${l.district}`;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  const zones = squares.filter((s) => s.kind === 'zone');

  // Tokens, fanned out when several share a square.
  const live = state.turnOrder.filter((id) => !state.players[id]!.out);
  const at = live.map((id) => ({ id, ...tokenSquare(state, show, now, id) }));
  const count = new Map<string, number>();
  for (const t of at) count.set(t.square, (count.get(t.square) ?? 0) + 1);
  const seen = new Map<string, number>();
  const tokens = at.map(({ id, square, moving }) => {
    const sq = BOARD.squares.get(square)!;
    const total = count.get(square)!;
    const n = seen.get(square) ?? 0;
    seen.set(square, n + 1);
    // Alone: centered and full size. Sharing: smaller, spread evenly around the square.
    if (square === EXCHANGE_ID) {
      // On the Exchange, line up under the wordmark instead of covering it.
      const size = total <= 4 ? 17 : 13;
      return { id, moving, size, x: px(sq.x) + (n - (total - 1) / 2) * (size * 2 + 4), y: px(sq.y) + 48 };
    }
    const spread = total === 1 ? 0 : total === 2 ? 15 : 20;
    const angle = (n * Math.PI * 2) / total - Math.PI / 2 + (total === 2 ? Math.PI / 4 : 0);
    return { id, moving, size: total === 1 ? 21 : total <= 3 ? 16 : 14, x: px(sq.x) + Math.cos(angle) * spread, y: px(sq.y) + Math.sin(angle) * spread };
  });
  // The current player's token draws last, on top.
  tokens.sort((a, b) => (a.id === current ? 1 : 0) - (b.id === current ? 1 : 0));

  const labels = [...new Set([...highlight, ...(focus ? [focus] : [])])];

  return (
    <svg className="board" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="Game board">
      <rect x={6} y={6} width={SIZE - 12} height={SIZE - 12} rx={30} className="board-surface" />
      <g className="streets">
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <line x1={px(0)} y1={px(i)} x2={px(2)} y2={px(i)} />
            <line x1={px(i)} y1={px(0)} x2={px(i)} y2={px(2)} />
          </g>
        ))}
      </g>

      {/* District backings */}
      {[...groups.values()].map((g) => (
        <Backing key={g[0]!.id} squares={g} fill={COLOR[g[0]!.district]} />
      ))}
      <Backing squares={zones.filter((z) => z.x === 1 && z.y < 1)} fill="#C9A646" />
      <Backing squares={zones.filter((z) => z.x === 1 && z.y > 1)} fill="#C9A646" />
      <Backing squares={zones.filter((z) => z.y === 1 && z.x < 1)} fill="#C9A646" />
      <Backing squares={zones.filter((z) => z.y === 1 && z.x > 1)} fill="#C9A646" />

      {squares.map((s) => (
        <Tile key={s.id} s={s} state={state} lit={highlight.includes(s.id)} />
      ))}

      {squares
        .filter((s) => s.kind === 'hq')
        .map((s) => (s.kind === 'hq' ? <Hq key={s.id} s={s} state={state} lit={highlight.includes(s.id)} /> : null))}

      <ExchangeMark lit={highlight.includes(EXCHANGE_ID)} />

      {labels.map((id) => (
        <Label key={id} id={id} strong={highlight.includes(id)} />
      ))}

      {tokens.map(({ id, x, y, moving, size }) => (
        <g key={id} className={`token${id === current ? ' token-current' : ''}${moving ? ' token-moving' : ''}`} style={{ transform: `translate(${x}px, ${y}px)` }}>
          <ellipse cx={0} cy={size + 3} rx={size * 0.8} ry={size * 0.24} className="token-shadow" />
          <g className="token-body">
            <PieceSvg piece={pieceFor(state, id)} x={0} y={0} r={size} ringWidth={size > 18 ? 3 : 2.5} />
          </g>
        </g>
      ))}
    </svg>
  );
}

function bounds(squares: Square[]) {
  const xs = squares.map((s) => px(s.x));
  const ys = squares.map((s) => px(s.y));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function Backing({ squares, fill }: { squares: Square[]; fill: string }) {
  if (squares.length === 0) return null;
  const b = bounds(squares);
  const pad = TILE / 2 + 5;
  return <rect x={b.x0 - pad} y={b.y0 - pad} width={b.x1 - b.x0 + pad * 2} height={b.y1 - b.y0 + pad * 2} rx={9} fill={fill} className="backing" />;
}

function Tile({ s, state, lit }: { s: Square; state: GameState; lit: boolean }) {
  const cx = px(s.x);
  const cy = px(s.y);
  const x = cx - TILE / 2;
  const y = cy - TILE / 2;
  const cls = lit ? 'tile lit' : 'tile';

  if (s.kind === 'special') {
    const news = s.deck === 'newsflash';
    const r = TILE / 2 + 6;
    return (
      <g className={cls}>
        <path d={`M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`} className={news ? 'special-news' : 'special-daily'} />
        {news ? <Flash cx={cx} cy={cy} /> : <Paper cx={cx} cy={cy} />}
      </g>
    );
  }

  if (s.kind === 'zone') {
    return (
      <g className={cls}>
        <rect x={x} y={y} width={TILE} height={TILE} rx={6} className="zone" />
        <Candles cx={cx} cy={cy} />
      </g>
    );
  }

  if (s.kind !== 'lot') return null;
  const lot = state.lots[s.id]!;
  if (lot.company) {
    return (
      <g className={cls}>
        <rect x={x} y={y} width={TILE} height={TILE} rx={6} fill={COLOR[lot.company]} className="tile-company" />
      </g>
    );
  }
  return (
    <g className={cls}>
      <rect x={x} y={y} width={TILE} height={TILE} rx={6} className="tile-open" />
      {lot.owner ? (
        <PieceSvg piece={pieceFor(state, lot.owner)} x={x + TILE - 13} y={y + 13} r={12} ringWidth={2} />
      ) : (
        <text x={cx} y={cy + 6} className="tile-price">
          ${lotPrice(state, s.id)}
        </text>
      )}
    </g>
  );
}

function Hq({ s, state, lit }: { s: Extract<Square, { kind: 'hq' }>; state: GameState; lit: boolean }) {
  const owner = hqController(state, s.company);
  const dormant = state.companies[s.company].status === 'dormant';
  const cx = px(s.x);
  const cy = px(s.y);
  return (
    <g className={lit ? 'lit' : undefined}>
      <circle cx={cx} cy={cy} r={35} fill={dormant ? '#F7FAF5' : COLOR[owner ?? s.company]} stroke={COLOR[s.company]} strokeWidth={dormant ? 5 : 0} className="hq" />
      <text x={cx} y={cy + (owner && owner !== s.company ? 1 : 7)} className="hq-label" fill={dormant ? COLOR[s.company] : '#fff'}>
        {s.company}
      </text>
      {owner && owner !== s.company && (
        <text x={cx} y={cy + 17} className="hq-sub">
          now {owner}
        </text>
      )}
    </g>
  );
}

function ExchangeMark({ lit }: { lit: boolean }) {
  const cx = px(1);
  const cy = px(1);
  return (
    <g className={lit ? 'lit' : undefined}>
      <circle cx={cx} cy={cy} r={80} className="exchange-ring" />
      <circle cx={cx} cy={cy} r={71} className="exchange-core" />
      {/* Three candlesticks, rising */}
      {[-18, 0, 18].map((dx, i) => (
        <g key={dx} className="exchange-candle">
          <line x1={cx + dx} y1={cy - 46 - i * 4} x2={cx + dx} y2={cy - 14 - i * 3} />
          <rect x={cx + dx - 5} y={cy - 40 - i * 5} width={10} height={18} rx={1.5} />
        </g>
      ))}
      <text x={cx} y={cy + 16} className="exchange-mark">
        EXCHANGE
      </text>
    </g>
  );
}

/** A name pill beside a square, pushed into the open space beside its street. */
function Label({ id, strong }: { id: string; strong: boolean }) {
  const s = BOARD.squares.get(id)!;
  if (s.kind === 'exchange') return null;
  const name = s.kind === 'special' ? (s.deck === 'newsflash' ? 'Newsflash!' : 'The Daily Report') : s.name;
  const onHorizontal = Number.isInteger(s.y) && !Number.isInteger(s.x);
  const onVertical = Number.isInteger(s.x) && !Number.isInteger(s.y);
  let dx = 0;
  let dy = 0;
  if (onHorizontal) dy = s.y === 0 ? 1 : -1;
  else if (onVertical) dx = s.x === 2 ? -1 : 1;
  else dy = s.y === 0 ? 1 : -1; // an HQ
  const w = name.length * 10 + 26;
  const h = 32;
  let cx = px(s.x) + dx * (TILE / 2 + 14 + w / 2);
  let cy = px(s.y) + dy * (TILE / 2 + 26);
  cx = Math.min(SIZE - 16 - w / 2, Math.max(16 + w / 2, cx));
  cy = Math.min(SIZE - 30, Math.max(30, cy));
  return (
    <g className={strong ? 'label label-strong' : 'label'}>
      <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={h / 2} />
      <text x={cx} y={cy + 6}>
        {name}
      </text>
    </g>
  );
}

function Paper({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g className="glyph-paper">
      <rect x={cx - 12} y={cy - 13} width={24} height={26} rx={2} />
      <line x1={cx - 8} y1={cy - 7} x2={cx + 8} y2={cy - 7} className="thick" />
      <line x1={cx - 8} y1={cy - 1} x2={cx + 8} y2={cy - 1} />
      <line x1={cx - 8} y1={cy + 4} x2={cx + 8} y2={cy + 4} />
      <line x1={cx - 8} y1={cy + 9} x2={cx + 3} y2={cy + 9} />
    </g>
  );
}

function Flash({ cx, cy }: { cx: number; cy: number }) {
  return <path className="glyph-flash" d={`M${cx + 3} ${cy - 16}L${cx - 9} ${cy + 3}h8l-3 13 13-19h-8z`} />;
}

function Candles({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g className="glyph-candles">
      <rect x={cx - 11} y={cy - 3} width={6} height={10} rx={1} />
      <rect x={cx - 3} y={cy - 8} width={6} height={12} rx={1} />
      <rect x={cx + 5} y={cy - 12} width={6} height={13} rx={1} />
    </g>
  );
}
