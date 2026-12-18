// The board, drawn in SVG from the engine's own layout.
// Open lots are white tiles on their district's color, with their price. Owned land shows a red
// toll instead: company land in a pale tint of the company's color, private land with its owner's
// piece in the corner. Tokens float over their square and hop along their path.

import { EXCHANGE_ID, lotsInDistrict, type LotSquare, type Square } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { hqController } from '../../engine/expansion';
import { freeMoneyLeft, ipoTriggerFor, lotPrice } from '../../engine/market';
import type { GameState } from '../../engine/state';
import { TIMING, type Show } from '../host';
import { PieceSvg, pieceFor } from '../pieces';
import { COLOR, money, ON_LIGHT, TINT } from '../theme';
import { squareToll } from '../tolls';
import { Interiors } from './Interiors';

export const SIZE = 1000;
const MARGIN = 70;
export const UNIT = (SIZE - MARGIN * 2) / 2; // one block, intersection to intersection
// Squares sit a little farther from each intersection than from each other, so the HQ circles
// have room to breathe without covering the lots beside them.
const EDGE = 1.32 / 8; // intersection to first square, as a fraction of a block
const GAP = (1 - 2 * EDGE) / 6; // square to square
const TILE = GAP * UNIT - 6;
const HQ_R = EDGE * UNIT - TILE / 2 - 8;
// The Exchange medallion reaches the squares around it the same way an HQ does.
const EX_R = (1 - (EDGE + 5 * GAP)) * UNIT - TILE / 2 - 8;

/** Board coordinate (0..2, in blocks) to pixels, spreading squares as above. */
export function px(v: number): number {
  const i = Math.min(1, Math.floor(v));
  const f = v - i;
  const k = Math.round(f * 8);
  const g = k === 0 ? 0 : k === 8 ? 1 : EDGE + (k - 1) * GAP;
  return MARGIN + (i + g) * UNIT;
}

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
  // A player sent to the holding square walks there first; they move into the circle once the move has played out.
  const settled = now >= show.paceUntil;
  const held = state.turnOrder.filter((id) => state.players[id]!.inHolding && !state.players[id]!.out && (settled || show.motion?.player !== id));
  const live = state.turnOrder.filter((id) => !state.players[id]!.out && !held.includes(id));
  const at = live.map((id) => ({ id, ...tokenSquare(state, show, now, id) }));
  const count = new Map<string, number>();
  for (const t of at) count.set(t.square, (count.get(t.square) ?? 0) + 1);
  const seen = new Map<string, number>();
  const tokens = at.map(({ id, square, moving }) => {
    const sq = BOARD.squares.get(square)!;
    const total = count.get(square)!;
    const n = seen.get(square) ?? 0;
    seen.set(square, n + 1);
    if (square === EXCHANGE_ID) {
      // On the Exchange, line up under the wordmark instead of covering it.
      const size = total <= 4 ? 14 : 11;
      return { id, moving, size, compact: true, x: px(sq.x) + (n - (total - 1) / 2) * (size * 2 + 5), y: px(sq.y) + EX_R * 0.62 };
    }
    if (sq.kind === 'hq') {
      // On an HQ, sit along the bottom rim so the company's name and price stay readable.
      const size = total <= 3 ? 11 : 9;
      return { id, moving, size, compact: true, x: px(sq.x) + (n - (total - 1) / 2) * (size * 2 + 3), y: px(sq.y) + HQ_R - 6 };
    }
    const spread = total === 1 ? 0 : total === 2 ? 12 : 16;
    const angle = (n * Math.PI * 2) / total - Math.PI / 2 + (total === 2 ? Math.PI / 4 : 0);
    return { id, moving, size: total === 1 ? 17 : total <= 3 ? 13 : 11, compact: false, x: px(sq.x) + Math.cos(angle) * spread, y: px(sq.y) + Math.sin(angle) * spread };
  });
  // The current player's token draws last, on top.
  tokens.sort((a, b) => (a.id === current ? 1 : 0) - (b.id === current ? 1 : 0));

  const labels = placeLabels([...new Set([...highlight, ...(focus ? [focus] : [])])], highlight);

  return (
    <svg className="board" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="Game board">
      <rect x={6} y={6} width={SIZE - 12} height={SIZE - 12} rx={30} className="board-surface" />
      <Interiors state={state} held={held} />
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

      <StreetLines />

      {lots.map((l) =>
        state.lots[l.id]?.buildings && state.lots[l.id]!.company ? (
          <Buildings key={`b-${l.id}`} lot={l} level={state.lots[l.id]!.buildings!} color={COLOR[state.lots[l.id]!.company!]} />
        ) : null,
      )}

      {labels.map((l) => (
        <Label key={l.id} {...l} />
      ))}

      {tokens.map(({ id, x, y, moving, size, compact }, i) => {
        const lift = compact ? 0 : size * 0.18;
        return (
          <g
            key={id}
            className={`token${compact ? ' token-compact' : ''}${moving ? ' token-moving' : ''}`}
            style={{ transform: `translate(${x}px, ${y}px)`, ['--bob-delay' as string]: `${-i * 0.37}s` }}
          >
            {/* The shadow sits on the square; the piece floats above it. */}
            <ellipse cx={0} cy={size * (compact ? 0.9 : 0.74)} rx={size * 0.95} ry={size * 0.32} className="token-shadow" />
            <g className="token-body">
              <g transform={`translate(0 ${-lift})`}>
                <PieceSvg piece={pieceFor(state, id)} x={0} y={0} r={size} ringWidth={size > 15 ? 2.5 : 2} />
                {/* Whose turn it is: an arrow over their piece. */}
                {id === current && <path d={`M-8 ${-size - 15}h16l-8 10z`} className="token-arrow" />}
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Which side of the street a lot's buildings stand on. Outer lots build out toward the edge of
 * the map. The four inner streets turn like a pinwheel, each building on its clockwise-right side,
 * so no two streets' buildings meet: top street on the right, right street below, bottom street on
 * the left, left street above.
 */
export function buildSide(s: LotSquare): [number, number] {
  if (s.y === 0) return [0, -1];
  if (s.y === 2) return [0, 1];
  if (s.x === 0) return [-1, 0];
  if (s.x === 2) return [1, 0];
  if (s.x === 1) return s.y < 1 ? [1, 0] : [-1, 0];
  return s.x > 1 ? [0, 1] : [0, -1];
}

const OFFICE_W = 8;
const OFFICE_GAP = 2.5;
const OFFICE_H = [13, 16, 12, 15];
const TOWER_W = 16;
const TOWER_H = 30;

/**
 * One building's body: filled down into the lot's backing and outlined on three sides only, so it
 * looks like it grows straight out of its lot.
 */
function Block({ x, top, w, ground, color }: { x: number; top: number; w: number; ground: number; color: string }) {
  return (
    <>
      <rect x={x} y={top} width={w} height={ground - top + 1.5} fill={color} />
      <path d={`M${x} ${ground + 1.5} V${top} H${x + w} V${ground + 1.5}`} className="building" fill="none" />
    </>
  );
}

/**
 * Each street (its three lots, built up together) gets a line on the side away from its
 * buildings, the length of the street, in its district's color.
 */
function StreetLines() {
  const streets = new Map<string, LotSquare[]>();
  for (const sq of BOARD.squares.values()) {
    if (sq.kind !== 'lot') continue;
    const key = `${sq.block}|${sq.district}`;
    streets.set(key, [...(streets.get(key) ?? []), sq]);
  }
  return (
    <g className="street-lines">
      {[...streets.values()].map((lots) => {
        const [dx, dy] = buildSide(lots[0]!);
        const off = TILE / 2 + 9;
        const xs = lots.map((l) => px(l.x));
        const ys = lots.map((l) => px(l.y));
        const pad = TILE / 2 - 2;
        const x1 = dx === 0 ? Math.min(...xs) - pad : xs[0]! - dx * off;
        const x2 = dx === 0 ? Math.max(...xs) + pad : xs[0]! - dx * off;
        const y1 = dy === 0 ? Math.min(...ys) - pad : ys[0]! - dy * off;
        const y2 = dy === 0 ? Math.max(...ys) + pad : ys[0]! - dy * off;
        // A price tag on the line: $ for a cheap street up to $$$$ for the prize one.
        const v = lots[0]!.streetValue;
        const tag = v >= 1.5 ? '$$$$' : v >= 1.15 ? '$$$' : v >= 1 ? '$$' : '$';
        const w = 10 + tag.length * 5.2;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        // The tag runs along its line: turned on side streets, reading outward like a Monopoly board.
        const turn = dy === 0 ? (mx < px(1) ? -90 : 90) : 0;
        const color = COLOR[lots[0]!.district];
        return (
          <g key={lots[0]!.id}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} className="street-line" />
            <g transform={turn ? `rotate(${turn} ${mx} ${my})` : undefined}>
              <rect x={mx - w / 2} y={my - 7} width={w} height={14} rx={7} stroke={color} className="street-tag" />
              <text x={mx} y={my} dy="0.36em" fill={color} className="street-tag-text">
                {tag}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

/**
 * A lot's build-ups beside the road: one to four offices, or a Tower, in the company's color.
 * Every building stands with its base touching its lot and rises away from the road. Drawn as if
 * for a top street (upright on screen), then turned to face the others.
 */
function Buildings({ lot, level, color }: { lot: LotSquare; level: number; color: string }) {
  const cx = px(lot.x);
  const cy = px(lot.y);
  const [dx, dy] = buildSide(lot);
  const angle = dy === -1 ? 0 : dx === 1 ? 90 : dy === 1 ? 180 : -90;
  const tower = level >= 5;
  // The ground line is the edge of the lot's colored backing.
  const ground = cy - (TILE / 2 + 5);
  const n = Math.min(4, level);
  const content = tower ? (
    <>
      <line x1={cx} y1={ground - TOWER_H - 4} x2={cx} y2={ground - TOWER_H} className="tower-mast" />
      <Block x={cx - TOWER_W / 2} top={ground - TOWER_H} w={TOWER_W} ground={ground} color={color} />
      {[6, 12, 18, 24].map((h) => (
        <line key={h} x1={cx - TOWER_W / 2 + 3.5} y1={ground - TOWER_H + h} x2={cx + TOWER_W / 2 - 3.5} y2={ground - TOWER_H + h} className="building-windows" />
      ))}
    </>
  ) : (
    Array.from({ length: n }, (_, i) => {
      const h = OFFICE_H[i]!;
      const x = cx - (n * OFFICE_W + (n - 1) * OFFICE_GAP) / 2 + i * (OFFICE_W + OFFICE_GAP);
      return (
        <g key={i}>
          <Block x={x} top={ground - h} w={OFFICE_W} ground={ground} color={color} />
          <line x1={x + 2.5} y1={ground - h + 4} x2={x + OFFICE_W - 2.5} y2={ground - h + 4} className="building-windows" />
        </g>
      );
    })
  );
  return (
    <g className="buildings" transform={angle ? `rotate(${angle} ${cx} ${cy})` : undefined}>
      {content}
    </g>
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
    const side = (TILE + 8) / Math.SQRT2;
    return (
      <g className={cls}>
        <rect x={cx - side / 2} y={cy - side / 2} width={side} height={side} rx={8} transform={`rotate(45 ${cx} ${cy})`} className={news ? 'special-news' : 'special-daily'} />
        <g transform={`translate(${cx} ${cy - 4}) scale(0.72) translate(${-cx} ${-cy})`}>{news ? <Flash cx={cx} cy={cy} /> : <Paper cx={cx} cy={cy} />}</g>
        <g className={news ? 'special-tag special-tag-news' : 'special-tag'}>
          <circle cx={cx} cy={cy + 17} r={8.5} />
          <text x={cx} y={cy + 17} dy="0.36em">
            {s.tag}
          </text>
        </g>
      </g>
    );
  }

  if (s.kind === 'zone') {
    // What the trading desk pays right now: it fades with the free money, and the tag goes when it's gone.
    const desk = Math.round((state.config.landing?.tradingDesk ?? 0) * freeMoneyLeft(state));
    return (
      <g className={cls}>
        <rect x={x} y={y} width={TILE} height={TILE} rx={6} className="zone" />
        {desk > 0 && (
          <text x={cx} y={cy + 5.5} className="zone-pay">
            +{money(desk)}
          </text>
        )}
      </g>
    );
  }

  if (s.kind !== 'lot') return null;
  const lot = state.lots[s.id]!;
  const toll = squareToll(state, s.id);
  if (lot.company) {
    return (
      <g className={cls}>
        <rect x={x} y={y} width={TILE} height={TILE} rx={6} fill={TINT[lot.company]} className="tile-company" />
        {toll && (
          <text x={cx} y={cy + 6} className={money(toll.amount).length > 5 ? 'tile-toll long' : 'tile-toll'}>
            {money(toll.amount)}
          </text>
        )}
      </g>
    );
  }
  const badge = 5.5;
  return (
    <g className={cls}>
      <rect x={x} y={y} width={TILE} height={TILE} rx={6} className="tile-open" />
      {lot.owner ? (
        <>
          {toll && (
            <text x={cx} y={cy + 6} className={money(toll.amount).length > 5 ? 'tile-toll long' : 'tile-toll'}>
              {money(toll.amount)}
            </text>
          )}
          <PieceSvg piece={pieceFor(state, lot.owner)} x={x + TILE - badge} y={y + badge} r={badge} ringWidth={1.1} />
        </>
      ) : (
        <text x={cx} y={cy + 6} className="tile-price">
          {money(lotPrice(state, s.id))}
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
  const shown = owner ?? s.company;
  const toll = squareToll(state, s.id);
  let sub: string | null = null;
  if (dormant) {
    const owned = lotsInDistrict(BOARD, s.company).filter((l) => state.lots[l.id]!.owner || state.lots[l.id]!.company).length;
    sub = `IPO ${owned}/${ipoTriggerFor(state, s.company)}`;
  } else if (owner && owner !== s.company) sub = `now ${owner}`;
  return (
    <g className={lit ? 'lit' : undefined}>
      <circle cx={cx} cy={cy} r={HQ_R} fill={dormant ? '#F7FAF5' : TINT[shown]} stroke={COLOR[shown]} strokeWidth={dormant ? 4 : 5} className="hq" />
      <text x={cx} y={cy + (sub || toll ? 1 : 7)} className="hq-label" fill={ON_LIGHT[s.company]}>
        {s.company}
      </text>
      {sub && (
        <text x={cx} y={cy + 17} className="hq-sub">
          {sub}
        </text>
      )}
      {!sub && toll && (
        <text x={cx} y={cy + 18} className="hq-toll">
          {money(toll.amount)}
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
      <circle cx={cx} cy={cy} r={EX_R} className="exchange-ring" />
      <circle cx={cx} cy={cy} r={EX_R - 9} className="exchange-core" />
      <text x={cx} y={cy} dy="0.35em" className="exchange-mark">
        EXCHANGE
      </text>
      <line x1={cx - 28} y1={cy + 23} x2={cx + 28} y2={cy + 23} className="exchange-rule" />
    </g>
  );
}

// --- Labels ------------------------------------------------------------------------------------

interface PlacedLabel {
  id: string;
  name: string;
  strong: boolean;
  /** Pill center and size. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where the dotted leader starts, when the pill had to move away from its square. */
  leader: { x: number; y: number } | null;
}

const LABEL_H = 30;

/**
 * Puts each name pill in the open space beside its square, and moves it along the street (or
 * further out) when that spot is taken, so no two names ever overlap. A moved pill gets a
 * dotted line back to its square.
 */
function placeLabels(ids: string[], strong: string[]): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const hit = (a: PlacedLabel, b: PlacedLabel) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 6 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 6;
  // Keep pills off the Exchange medallion too.
  const onExchange = (l: PlacedLabel) => Math.hypot(Math.max(0, Math.abs(l.x - px(1)) - l.w / 2), Math.max(0, Math.abs(l.y - px(1)) - l.h / 2)) < EX_R + 6;
  for (const id of ids) {
    const s = BOARD.squares.get(id)!;
    if (s.kind === 'exchange') continue;
    const name = s.name;
    const w = name.length * 9.4 + 26;
    const h = LABEL_H;
    const sx = px(s.x);
    const sy = px(s.y);
    const horizontal = Number.isInteger(s.y) && !Number.isInteger(s.x);
    const vertical = Number.isInteger(s.x) && !Number.isInteger(s.y);
    // Which way is open space: into the board, away from its edge.
    const outY = s.y === 0 ? 1 : s.y === 2 ? -1 : s.y < 1 ? 1 : -1;
    const outX = s.x === 0 ? 1 : s.x === 2 ? -1 : s.x < 1 ? 1 : -1;
    const candidates: { x: number; y: number }[] = [];
    for (let ring = 0; ring < 5; ring++) {
      const shifts = ring === 0 ? [0] : [ring, -ring];
      for (const k of shifts) {
        if (horizontal || (!vertical && s.kind === 'hq')) {
          candidates.push({ x: sx + k * (w * 0.55 + 10), y: sy + outY * (TILE / 2 + 24) });
          candidates.push({ x: sx, y: sy + outY * (TILE / 2 + 24 + Math.abs(k) * (h + 8)) });
        } else {
          candidates.push({ x: sx + outX * (TILE / 2 + 16 + w / 2), y: sy + k * (h + 8) });
          candidates.push({ x: sx + outX * (TILE / 2 + 16 + w / 2 + Math.abs(k) * 30), y: sy });
        }
      }
    }
    let best: PlacedLabel | null = null;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i]!;
      const x = Math.min(SIZE - 14 - w / 2, Math.max(14 + w / 2, c.x));
      const y = Math.min(SIZE - 24, Math.max(24, c.y));
      const l: PlacedLabel = { id, name, strong: strong.includes(id), x, y, w, h, leader: null };
      if (placed.some((p) => hit(p, l)) || onExchange(l)) continue;
      if (i > 0) l.leader = { x: sx, y: sy };
      best = l;
      break;
    }
    if (!best) best = { id, name, strong: strong.includes(id), x: sx, y: sy + outY * (TILE / 2 + 24), w, h, leader: null };
    placed.push(best);
  }
  return placed;
}

function Label({ name, strong, x, y, w, h, leader }: PlacedLabel) {
  // The leader runs from the square's edge to the nearest point on the pill.
  let line = null;
  if (leader) {
    const nx = Math.max(x - w / 2, Math.min(x + w / 2, leader.x));
    const ny = Math.max(y - h / 2, Math.min(y + h / 2, leader.y));
    const d = Math.hypot(nx - leader.x, ny - leader.y) || 1;
    const sx = leader.x + ((nx - leader.x) / d) * (TILE / 2 + 2);
    const sy = leader.y + ((ny - leader.y) / d) * (TILE / 2 + 2);
    line = <line x1={sx} y1={sy} x2={nx} y2={ny} className="label-leader" />;
  }
  return (
    <g className={strong ? 'label label-strong' : 'label'}>
      {line}
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={h / 2} />
      <text x={x} y={y + 5.5}>
        {name}
      </text>
    </g>
  );
}

function Paper({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g className="glyph-paper">
      <rect x={cx - 10} y={cy - 11} width={20} height={22} rx={2} />
      <line x1={cx - 6.5} y1={cy - 6} x2={cx + 6.5} y2={cy - 6} className="thick" />
      <line x1={cx - 6.5} y1={cy - 1} x2={cx + 6.5} y2={cy - 1} />
      <line x1={cx - 6.5} y1={cy + 3.5} x2={cx + 6.5} y2={cy + 3.5} />
      <line x1={cx - 6.5} y1={cy + 8} x2={cx + 2} y2={cy + 8} />
    </g>
  );
}

function Flash({ cx, cy }: { cx: number; cy: number }) {
  return <path className="glyph-flash" d={`M${cx + 2.5} ${cy - 14}L${cx - 8} ${cy + 2.5}h7l-2.5 11.5 11.5-16.5h-7z`} />;
}
