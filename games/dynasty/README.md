# Dynasty

A Thoroughbred stable game for 2 to 8 players over ten racing seasons: buy, breed, train, and ride the big races from your phone. The look and pace come from 32-bit racing games.

**This folder holds the race test**, not the whole game. It exists to answer one question first: is riding a real-time race on a phone fun? There are no stables, money, seasons or breeding here yet.

## Play the race test

1. On the TV or laptop, open [chrisfox9158.github.io/tabletop/dynasty](https://chrisfox9158.github.io/tabletop/dynasty/) and choose **Host on this screen**.
2. Scan the code with your phone. Pick a horse and colors.
3. Pick a race on the TV and press **To the gate**. Computer riders take every other horse, so one phone is enough; up to eight can play.

No phone handy? **Ride with this keyboard** uses the arrow keys, A for the whip and B for the reins. Whip timing prompts appear only on phones.

## Riding

- **The start** has no countdown, just an air horn. Tap Whip as soon as you hear it: up to half a second counts as perfect, which leaves room for a slow phone or network, and the gain fades to nothing by a second and a half. Keep tapping for a little more speed; about four taps a second is all that counts. A tap before the horn costs about two lengths.
- **Rail / Outside** move you across the track. The rail is the short way round, but you can get boxed in.
- **Reins** hold the horse back and save stamina. Sitting behind another horse saves more.
- **Six whips** a race. Each one does less than the last. The button lights up just over a quarter mile out, or the ring appears if whip timing is on; using them sooner drains the horse. The button is gray until the horn, then green for four seconds: those taps are free. A line around it runs down to show how long is left. Then it goes gray. For the first quarter second taps do nothing, so nobody wastes a whip by tapping a moment too long. After that gray means whips count but it's too soon to use them well. It turns red at the first prompt, or just over a quarter mile out if whip timing is off.
- **Whip timing** is a switch for the whole table, set before each race. When it's on, a marker runs round your whip button near the finish. Tap as it crosses the gold. *Excellent* (the gold center) makes that whip 50% stronger, *Great* (the green) 20% stronger, *Good* (just outside) leaves it as normal, and a *Miss* makes it 30% weaker. Six Excellents beat six Misses by a little over half a length. Letting a prompt go by costs nothing, and they stop while you're boxed in. Difficulty changes a little from race to race and is close to the same for every player.
- Your jockey steers whenever you leave the pad alone. After you let go, they keep your path for two seconds, then go back to finding the best one.
- Leave the buttons alone and the jockey rides a steady race. A sharp ride is worth a little under a length; it won't turn a slow horse into a fast one.

The TV calls *Final stretch* about three seconds before the first rider's whip button can light up.

Every rider's horse carries an arrow in their stable's main color. Names stay on the running order.

### Prediction and luck

Three steps, kept apart on purpose:

1. **Prediction** (`predict.ts`) uses the numbers alone: abilities, style, jockey, gate and distance. It has no luck in it, and it sets the odds on the track board.
2. **The race** (`race.ts`) starts from the same numbers and adds luck: how each horse feels that day, how it breaks and what traffic it meets. This is the race on the TV.
3. **Riding** replaces the computer rider with you. It is tuned to change the result as little as possible.

The luck is set to match real betting favorites, who win about 38% of races. Over 1,500 simulated races:

| Predicted | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Wins | 39% | 22% | 14% | 9% | 7% | 4% | 3% | 2% |

Each style wins 20 to 29% of races, where 25% would be even.

### What is a ride worth?

The horses you can pick are a cut above the field and usually start as the first or second favorite. Over 200 races, simulated riders finish like this:

| Ride | Average finish | Wins | Top three | Against a computer rider |
| --- | --- | --- | --- | --- |
| Computer rider | 2.7 | 36% | 71% | |
| Buttons left alone | 3.5 | 24% | 54% | 1.5 lengths worse |
| Casual: slow to the horn, loose timing | 2.7 | 34% | 71% | about even |
| Decent: fair start, mostly Great or better | 2.6 | 36% | 72% | about even |
| Sharp: quick start and steady taps, mostly Excellent | 2.4 | 43% | 79% | 0.8 lengths better |

## Weather and sound

Set the **Weather** on the TV before a race: clear, overcast, fog, light rain or heavy rain. It is for looks and sound only for now.

All sound comes from the TV and is made in code. The **Sound** switch turns it off for every game on the site.

- **Each horse makes its own sound.** Every hoof and every whip is heard from the camera: louder and sharper up close, softer and duller far off, and to the left or right as it is in the picture. A tight zoom brings a horse closer to the ear as well.
- **Hooves follow the gallop**, one sound per footfall. Legs and hoofbeats share one rhythm (`stride.ts`): slow, heavy bounds out of the gate, building to about two and a half strides a second flat out. Only the rhythm changes, never the pitch. Dirt, turf and mud differ. Light rain leaves dirt sounding like dirt; heavy rain turns it to mud.
- **The whip** cracks at the top of the swing and lands as it meets the horse, not when the button is pressed.
- **The horn, gate, rain and thunder** come from no one place.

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

Injuries, jockey abilities and minor races. Weather changes how a race looks and sounds, but not yet who wins it.

## Layout

| Path | What it holds |
| --- | --- |
| `src/engine/` | The race: pure TypeScript. `track.ts` (shapes, turns, chutes), `race.ts` (`apply(state, action)`, 30 steps a second), `predict.ts` (who should win, from the numbers alone), `circuit.ts` (the six meetings), `names.ts` (test horses). |
| `src/bots/` | `rider.ts`, a bare-bones computer rider that sees only what a phone sees; `simulate.ts`, which runs races in bulk. |
| `src/tv/` | The three.js scene: horses, tracks, backdrops and cameras, drawn at 640 by 360, with `weather.ts` for skies and rain. `synth.ts` makes every sound, `hearing.ts` works out how a horse sounds from the camera, and `raceSound.ts` plays the race. |
| `src/app/` | The host, the TV and the phone. Phones never download three.js. |
| `test/` | Track measurements, race rules and the prediction (Vitest). |

## Develop

From the repo root:

```sh
npm run dev:dynasty                    # Dynasty in a local browser
npm test                               # every game's tests
npm run simulate:dynasty -- 200 field  # 200 races a track: times, margins, styles
npm run simulate:dynasty -- 200 rides  # what a good, idle or greedy ride is worth
```
