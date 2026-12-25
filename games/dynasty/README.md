# Dynasty

A Thoroughbred stable game for 2 to 8 players over ten racing seasons: buy, breed, train, and ride the big races from your phone. The look and pace come from 32-bit racing games.

**This folder holds the race test**, not the whole game. It exists to answer one question first: is riding a real-time race on a phone fun? There are no stables, money, seasons or breeding here yet.

## Play the race test

1. On the TV or laptop, open [chrisfox9158.github.io/tabletop/dynasty](https://chrisfox9158.github.io/tabletop/dynasty/) and choose **Host on this screen**.
2. Scan the code with your phone. Pick a horse and colors.
3. Pick a race on the TV and press **To the gate**. Computer riders take every other horse, so one phone is enough; up to eight can play.

No phone handy? **Ride with this keyboard** uses the arrow keys, A for the whip and B for the reins. Whip timing prompts appear only on phones.

## Riding

- **Whip** as the gate opens for a clean break. Too early, or never, costs a stride or two.
- **Rail / Outside** move you across the track. The rail is the short way round, but you can get boxed in.
- **Reins** hold the horse back and save stamina. Sitting behind another horse saves more.
- **Six whips** a race. Each one does less than the last. The button lights up just over a quarter mile out, or the gold appears if whip timing is on; using them sooner drains the horse. The button is green at the gate and for the first four seconds: taps are free, so tapping for a good break is safe. A line around it runs down to show how long is left. Then it goes gray, which means whips count but it's too soon to use them well. It turns red at the first prompt, or just over a quarter mile out if whip timing is off.
- **Whip timing** is a switch for the whole table, set before each race. When it's on, a marker runs round your whip button near the finish. Tap as it crosses the gold. *Excellent* (the green center) makes that whip 50% stronger, *Great* (the gold) 20% stronger, *Good* (just outside) leaves it as normal, and a *Miss* makes it 30% weaker. Six Excellents beat six Misses by about a length. Letting a prompt go by costs nothing, and they stop while you're boxed in. Difficulty changes a little from race to race and is close to the same for every player.
- Your jockey steers whenever you leave the pad alone. After you let go, they keep your path for two seconds, then go back to finding the best one.
- Leave the buttons alone and the jockey rides a steady race. A good ride is worth a few lengths; it won't turn a slow horse into a fast one.

The TV calls *Final stretch* about three seconds before the first rider's whip button can light up.

Every rider's horse carries an arrow in their stable's main color. Names stay on the running order.

### How hard is it?

Computer riders use one to three of their six whips and get a clean break one time in five. Against them, with an even horse, simulated riders finish like this:

| Ride | Average finish | Wins | Top three |
| --- | --- | --- | --- |
| Buttons left alone | 4th to 5th | 7% | 39% |
| Casual: some clean breaks, loose timing | 3rd | 29% | 64% |
| Decent: half clean breaks, mostly Great or better | 2nd to 3rd | 39% | 74% |
| Sharp: always a clean break, mostly Excellent | 2nd or better | 60% | 94% |

## Tracks

Races run in real time at real speeds. The shapes follow published measurements of American tracks, so the turns come where they should: the straights are given, and the turn radius is whatever closes the lap. A race whose start would fall on a turn begins on a chute.

| Track | Race | Distance | Shape it follows | Winning time |
| --- | --- | --- | --- | --- |
| Grange Park | Seed Money Stakes | 6 furlongs | Standard mile | about 1:10 |
| Magnolia Downs | Magnolia Derby | 1 1/4 miles | Mile, long stretch | about 2:02 |
| Tidewater Course | The Tidewater | 1 3/16 miles | Mile, narrow | about 1:55 |
| Empire Park | The Empire | 1 1/2 miles | Mile and a half | about 2:28 |
| Pine Lake | Boathouse Mile | 1 mile, turf | Standard mile | about 1:36 |
| Sierra Rosa | The Championship | 1 1/4 miles | Mile, short stretch | about 2:02 |

Pine Lake borrows the standard dirt shape. Real turf courses usually sit inside the dirt and are smaller.

## Not in the test

Weather, sound, injuries, jockey abilities, minor races, and rating or handicapping of any kind. The odds on the tote board are decoration.

## Layout

| Path | What it holds |
| --- | --- |
| `src/engine/` | The race: pure TypeScript. `track.ts` (shapes, turns, chutes), `race.ts` (`apply(state, action)`, 30 steps a second), `circuit.ts` (the six meetings), `names.ts` (test horses). |
| `src/bots/` | `rider.ts`, a bare-bones computer rider that sees only what a phone sees; `simulate.ts`, which runs races in bulk. |
| `src/tv/` | The three.js scene: horses, tracks, backdrops and cameras, drawn at 640 by 360. |
| `src/app/` | The host, the TV and the phone. Phones never download three.js. |
| `test/` | Track measurements and race rules (Vitest). |

## Develop

From the repo root:

```sh
npm run dev:dynasty                    # Dynasty in a local browser
npm test                               # every game's tests
npm run simulate:dynasty -- 200 field  # 200 races a track: times, margins, styles
npm run simulate:dynasty -- 200 rides  # what a good, idle or greedy ride is worth
```
