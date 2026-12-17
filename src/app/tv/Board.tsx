// The board, drawn in SVG from the engine's own layout. Company territory fills solid with the
// company's color, so you can watch the empires spread.

import { EXCHANGE_ID, type Square } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { hqController } from '../../engine/expansion';
import type { GameState } from '../../engine/state';
import { COLOR, TOKEN_COLORS, TOKEN_INK } from '../theme';

const SIZE = 1000;
const MARGIN = 70;
const UNIT = (SIZE - MARGIN * 2) / 2; // grid unit → px
const STEP = UNIT / 8; // one square
const TILE = STEP - 6;

const px = (v: number) => MARGIN + v * UNIT;

export interface BoardProps {
  state: GameState;
  /** Squares to highlight, e.g. where the current player can move. */
  highlight?: string[];
}

export function Board({ state, highlight = [] }: BoardProps) {
  const squares = [...BOARD.squares.values()];
  const lots = squares.filter((s) => s.kind === 'lot' || s.kind === 'zone' || s.kind === 'special');
  const nodes = squares.filter((s) => s.kind === 'hq');
  const players = state.turnOrder.map((id, i) => ({ p: state.players[id]!, i })).filter(({ p }) => !p.out);
  const current = state.turnOrder[state.current];

  // Tokens on the same square fan out around it.
  const stacks = new Map<string, number>();
  const tokenPos = players.map(({ p, i }) => {
    const sq = BOARD.squares.get(p.position)!;
    const n = stacks.get(sq.id) ?? 0;
    stacks.set(sq.id, n + 1);
    const angle = (n * Math.PI * 2) / 5 - Math.PI / 2;
    const r = n === 0 ? 0 : 20;
    return { p, i, x: px(sq.x) + Math.cos(angle) * r, y: px(sq.y) + Math.sin(angle) * r };
  });

  return (
    <svg className="board" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="Game board">
      <rect x={8} y={8} width={SIZE - 16} height={SIZE - 16} rx={28} className="board-surface" />
      {/* Streets */}
      <g className="streets">
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <line x1={px(0)} y1={px(i)} x2={px(2)} y2={px(i)} />
            <line x1={px(i)} y1={px(0)} x2={px(i)} y2={px(2)} />
          </g>
        ))}
      </g>

      {lots.map((s) => (
        <Tile key={s.id} s={s} state={state} lit={highlight.includes(s.id)} />
      ))}

      {nodes.map((s) => {
        if (s.kind !== 'hq') return null;
        const owner = hqController(state, s.company);
        const status = state.companies[s.company].status;
        const fill = owner ? COLOR[owner] : '#EEF4EC';
        const lit = highlight.includes(s.id);
        return (
          <g key={s.id}>
            <circle cx={px(s.x)} cy={px(s.y)} r={44} fill={fill} stroke={COLOR[s.company]} strokeWidth={status === 'dormant' ? 6 : 3} className={lit ? 'lit' : undefined} />
            <text x={px(s.x)} y={px(s.y) + 7} className="hq-label" fill={owner ? '#fff' : COLOR[s.company]}>
              {s.company}
            </text>
            {owner && owner !== s.company && (
              <text x={px(s.x)} y={px(s.y) + 26} className="hq-sub" fill="#fff">
                {owner}
              </text>
            )}
          </g>
        );
      })}

      {/* The Exchange */}
      <g className={highlight.includes(EXCHANGE_ID) ? 'lit' : undefined}>
        <circle cx={px(1)} cy={px(1)} r={78} className="exchange-ring" />
        <circle cx={px(1)} cy={px(1)} r={68} className="exchange-core" />
        <text x={px(1)} y={px(1) + 10} className="exchange-mark">
          EXCHANGE
        </text>
      </g>

      {tokenPos.map(({ p, i, x, y }) => (
        <g key={p.id} className={p.id === current ? 'token token-current' : 'token'}>
          <circle cx={x} cy={y} r={17} fill={TOKEN_COLORS[i]} stroke="#151515" strokeWidth={2.5} />
          <text x={x} y={y + 6} fill={TOKEN_INK[i]} className="token-initial">
            {p.name.slice(0, 1).toUpperCase()}
          </text>
        </g>
      ))}
    </svg>
  );
}

function Tile({ s, state, lit }: { s: Square; state: GameState; lit: boolean }) {
  const x = px(s.x) - TILE / 2;
  const y = px(s.y) - TILE / 2;
  const cls = lit ? 'tile lit' : 'tile';

  if (s.kind === 'special') {
    const news = s.deck === 'newsflash';
    const cx = px(s.x);
    const cy = px(s.y);
    const r = TILE / 2 + 4;
    return (
      <g className={cls}>
        <path d={`M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`} className={news ? 'special-news' : 'special-daily'} />
        <text x={cx} y={cy + 8} className={news ? 'special-glyph news' : 'special-glyph'}>
          {news ? '!' : 'D'}
        </text>
      </g>
    );
  }

  if (s.kind === 'zone') {
    return (
      <g className={cls}>
        <rect x={x} y={y} width={TILE} height={TILE} rx={6} className="zone" />
      </g>
    );
  }

  if (s.kind !== 'lot') return null;
  const lot = state.lots[s.id]!;
  const band = COLOR[s.district];
  const ownerIndex = lot.owner ? state.turnOrder.indexOf(lot.owner) : -1;
  return (
    <g className={cls}>
      <rect x={x} y={y} width={TILE} height={TILE} rx={5} fill={lot.company ? COLOR[lot.company] : '#F7FAF5'} stroke={band} strokeWidth={lot.company ? 0 : 2} />
      {!lot.company && <rect x={x} y={y} width={TILE} height={8} rx={2} fill={band} />}
      {/* Price tier pips: 1 by the HQ, 3 at the front line */}
      {!lot.company && (
        <g className="pips">
          {Array.from({ length: s.priceTier }, (_, k) => (
            <circle key={k} cx={x + TILE / 2 + (k - (s.priceTier - 1) / 2) * 8} cy={y + TILE - 8} r={2.4} />
          ))}
        </g>
      )}
      {ownerIndex >= 0 && (
        <g>
          <circle cx={x + TILE / 2} cy={y + TILE / 2 + 2} r={11} fill={TOKEN_COLORS[ownerIndex]} stroke="#151515" strokeWidth={2} />
          <text x={x + TILE / 2} y={y + TILE / 2 + 7} className="owner-initial" fill={TOKEN_INK[ownerIndex]}>
            {state.players[lot.owner!]!.name.slice(0, 1).toUpperCase()}
          </text>
        </g>
      )}
      {lot.company && s.district !== lot.company && <circle cx={x + TILE - 8} cy={y + 8} r={4} fill={band} stroke="#fff" strokeWidth={1.5} />}
    </g>
  );
}
