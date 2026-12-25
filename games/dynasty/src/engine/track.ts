// Track shapes. Every oval is two equal straights and two half-circle turns, sized from the real
// figures tracks publish: the lap, the run from the last turn to the wire, and the run from the
// wire to the first turn. The turn radius follows from those three, so a lap always measures right.
//
// Distance is measured one pace (3 ft) off the rail, as real tracks are. A horse in a wider path
// covers more ground on the turns, and the geometry alone decides how much more.
//
// Ground coordinates: the wire is at the origin, the homestretch runs along +x, and the infield is
// at -z. Racing is left-handed (counter-clockwise from above), as it is everywhere in America.

export const FURLONG = 201.168;
export const MILE = FURLONG * 8;
const FT = 0.3048;

export interface TrackShape {
  /** Once around, in metres. */
  lap: number;
  /** Last turn to the wire. */
  home: number;
  /** Wire to the first turn. */
  past: number;
  width: number;
}

export const SHAPES = {
  /** A standard one-mile oval, from Lone Star Park's published specification. */
  standard: { lap: MILE, home: 930 * FT, past: 370 * FT, width: 90 * FT },
  /** Churchill Downs' figures: a mile with a long 1,234.5 ft stretch. */
  longStretch: { lap: MILE, home: 1234.5 * FT, past: 129 * FT, width: 80 * FT },
  /** Pimlico's figures: a mile, narrower, 1,152 ft stretch. */
  narrow: { lap: MILE, home: 1152 * FT, past: 162 * FT, width: 70 * FT },
  /** Belmont Park's figures: a mile and a half with sweeping turns. */
  grand: { lap: MILE * 1.5, home: 1097 * FT, past: 843 * FT, width: 90 * FT },
  /** Santa Anita's figures: a mile, short stretch, long run past the wire. */
  shortStretch: { lap: MILE, home: 990 * FT, past: 330 * FT, width: 80 * FT },
} satisfies Record<string, TrackShape>;

export interface Layout {
  shape: TrackShape;
  distance: number;
  /** Length of each straight, and the radius and length of each turn. */
  straight: number;
  radius: number;
  turn: number;
  /**
   * Where the chute joins the oval, in metres before the wire, or null when the race starts on a
   * straight already. A start that would fall on a turn is moved onto a chute: a straight run-up
   * that extends the next straight backwards.
   */
  chuteJoins: number | null;
  chuteLength: number;
  turns: number;
}

export function layoutFor(shape: TrackShape, distance: number): Layout {
  const straight = shape.home + shape.past;
  const radius = (shape.lap - 2 * straight) / (2 * Math.PI);
  const turn = Math.PI * radius;
  // Walk back from the wire through home straight, turn, backstretch, turn, and so on.
  let back = shape.home;
  let turns = 0;
  let chuteJoins: number | null = null;
  for (let onTurn = true, straightLen = straight; back < distance - 0.5; onTurn = !onTurn) {
    const len = onTurn ? turn : straightLen;
    if (onTurn && back + len > distance) {
      chuteJoins = back;
      break;
    }
    if (onTurn) turns++;
    back += len;
  }
  return { shape, distance, straight, radius, turn, chuteJoins, chuteLength: chuteJoins === null ? 0 : distance - chuteJoins, turns };
}

export interface Ground {
  x: number;
  z: number;
  /** Direction of travel: (cos heading, -sin heading) in x and z. It grows through a left turn. */
  heading: number;
  /** 1/radius at the measured path, or 0 on a straight. */
  curve: number;
}

/** Where a point is on the ground: u metres past the wire (negative before it), `lane` metres off the rail. */
export function ground(l: Layout, u: number, lane: number): Ground {
  const { shape, straight, radius, turn, chuteJoins } = l;
  const over = chuteJoins !== null && u < -chuteJoins ? u + chuteJoins : 0; // metres up the chute
  let p = (((over ? -chuteJoins! : u) + shape.home) % shape.lap + shape.lap) % shape.lap; // from the head of the homestretch
  if (over && shape.lap - p < 1e-6) p = 0;
  const off = lane - OFF_RAIL;
  const r = radius + off;
  // Centres of the two turns.
  const right = shape.past;
  const left = -shape.home;
  if (p < straight - 1e-9) return { x: left + p + over, z: off, heading: 0, curve: 0 };
  if (p < straight + turn - 1e-6) {
    const a = (p - straight) / radius;
    return { x: right + Math.sin(a) * r, z: -radius + Math.cos(a) * r, heading: a, curve: 1 / radius };
  }
  if (p < 2 * straight + turn - 1e-9) return { x: right - (p - straight - turn) - over, z: -2 * radius - off, heading: Math.PI, curve: 0 };
  const a = Math.PI + (p - 2 * straight - turn) / radius;
  return { x: left + Math.sin(a) * r, z: -radius + Math.cos(a) * r, heading: a, curve: 1 / radius };
}

/** The measured path is this far off the rail. */
export const OFF_RAIL = 3 * FT;

/** How much faster a horse must run to keep level when it is `lane` metres out. 1 on a straight. */
export function wide(curve: number, lane: number): number {
  return 1 + curve * (lane - OFF_RAIL);
}

/** How many half-circles a race runs round, start to wire. */
export function turnsOf(l: Layout): number {
  let bend = 0;
  for (let u = 2.5; u < l.distance; u += 5) bend += ground(l, -u, OFF_RAIL).curve * 5;
  return bend / Math.PI;
}

/** "3/8 mile", "1 1/4 miles": American style, to the nearest sixteenth. */
export function miles(metres: number): string {
  const n = Math.round((metres / MILE) * 16);
  const whole = Math.floor(n / 16);
  let top = n % 16;
  let bottom = 16;
  while (top && top % 2 === 0) {
    top /= 2;
    bottom /= 2;
  }
  const f = top ? `${top}/${bottom}` : '';
  return `${[whole || '', f].filter(Boolean).join(' ') || '0'} ${n > 16 ? 'miles' : 'mile'}`;
}

export function distanceName(metres: number): string {
  const f = metres / FURLONG;
  return f < 7.9 ? `${Math.round(f * 2) / 2} furlongs` : miles(metres);
}
