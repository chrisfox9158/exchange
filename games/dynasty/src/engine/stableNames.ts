// Names for stables: the kind painted on a barn, with a rare one somebody's spouse objected to.
export const LONGEST_STABLE = 20;

const LAND = ['Copper', 'Willow', 'Stone', 'Cedar', 'Juniper', 'Bramble', 'Hickory', 'Thistle', 'Foxglove', 'Lantern', 'Dogwood', 'Marlow', 'Quarry', 'Saddler', 'Tamarack', 'Sycamore', 'Buckeye', 'Larkspur', 'Bellamy', 'Flint', 'Rook', 'Sparrow', 'Ember', 'Granite'];
const FORM = ['Hollow', 'Bend', 'Gate', 'Run', 'Crossing', 'Knoll', 'Landing', 'Ford', 'Rise', 'Mill', 'Row', 'Acre'];
const KIND = ['Farm', 'Stables', 'Stud', 'Racing'];
const WHOLE = ['The Back Forty', 'Long Shadow Farm', 'Second Mortgage', 'Tin Roof Stables', 'Nine Mile Stud', 'Old Post Road', 'High Water Farm', 'Two Penny Racing', 'Broken Gate Stables', 'Quiet Money Stud', 'Late Supper Farm', 'Good Fences', 'Sold the Boat Racing', 'Loose Change Stud', 'Red Barn on the Left', 'Crooked Mile Farm'].filter((n) => n.length <= LONGEST_STABLE);

/** A name nobody at the table has, from a source of numbers between 0 and 1. */
export function newStableName(chance: () => number, taken: readonly string[] = []): string {
  const of = (from: readonly string[]) => from[Math.floor(chance() * from.length)]!, had = new Set(taken.map((n) => n.toLowerCase()));
  for (;;) {
    const name = chance() < 0.3 ? of(WHOLE) : `${of(LAND)} ${of(FORM)}${chance() < 0.6 ? ` ${of(KIND)}` : ''}`;
    if (name.length <= LONGEST_STABLE && !had.has(name.toLowerCase())) return name;
  }
}
