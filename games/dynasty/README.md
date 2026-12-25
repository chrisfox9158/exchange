# Dynasty

A Thoroughbred stable game for 2 to 8 players over ten racing seasons: buy, breed, train, and ride the big races from your phone. The look and pace come from 32-bit racing games.

**This is an early build.** You can ride single races, or run a stable through the ten-year calendar. Auctions, breeding, jockeys, staff and buildings are still to come.

## Play the race test

1. On the TV or laptop, open [chrisfox9158.github.io/tabletop/dynasty](https://chrisfox9158.github.io/tabletop/dynasty/) and choose **Host on this screen**.
2. Scan the code with your phone. Pick a horse and colors.
3. Pick a race on the TV and press **To the gate**. Computer riders take every other horse, so one phone is enough; up to eight can play.

No phone handy? **Ride with this keyboard** uses the arrow keys, A for the whip and B for the reins. Whip timing prompts appear only on phones.

## The season (early build)

Join with at least one phone, then press **Start a season** on the TV. Up to three computer stables join, as long as there are gates for them.

Each year is an auction, six weeks, then a year-end ceremony. Every week has four steps:

1. **Ranch:** give each horse a training job, or take your stable's one bye of the year. You have five minutes, with a warning at one. The TV can pause the clock. A horse keeps its job until you change it.
2. **Prep:** see the chance of rain, enter one horse in each race, and vote on riding the main race. A horse runs once a week at most.
3. **Race:** the main race on the TV. If most of its owners vote not to ride, computer riders take over and it opens at the last half mile. Chance settles a tie. The minor race is decided by the numbers.
4. **Results:** prize money and Legend. Legend wins the game.

A step ends when everyone is ready or the TV moves on. The TV saves by itself: **Resume the saved one** in the lobby brings a season back, and players get their stables back by joining with the same names.

| Week | Main race | Runs | Purse | Minor race | Runs | Purse |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Seed Money Stakes | 3 and up | $100,000 | Furrow Stakes | 3-year-olds | $50,000 |
| 2 | Magnolia Derby | 3-year-olds | $500,000 | Old Ferry Handicap | 4 and up | $60,000 |
| 3 | The Tidewater | 3-year-olds | $400,000 | Dockside Claiming | 3 and up | $25,000 |
| 4 | The Empire | 3-year-olds | $500,000 | First Avenue Stakes | 2-year-olds | $50,000 |
| 5 | Boathouse Mile | 3 and up | $150,000 | Lantern Claiming | 3 and up | $25,000 |
| 6 | The Championship | 3 and up | $750,000 | Juvenile Championship | 2-year-olds | $150,000 |

- Everyone starts with $200,000, four racing stalls, two breeding stalls, and two horses of equal quality.
- A filled stall costs $2,500 a week. Entering costs 2% of the purse. The first five share it 60, 20, 11, 6 and 3%, and the jockey and trainer keep a fifth of that.
- Legend: 4 for a minor win; 8 for a main win; 16, 6 and 2 for the first three in the classics and the Championship; and 40 more for all three classics with one horse.
- A bye rests the whole stable, though one horse may still run. An unused bye falls in week 6.
- Below zero, cash is money owed. You can't buy until it's paid off, but nobody is knocked out.
- You see your own horses' numbers. Rivals' horses show a tier, S to F, against others their age.

These are placeholders until the market is built: the sale barn sells plain horses at $20,000, every horse gets the same jockey, and horses in claiming races can't be claimed. All money is a first guess. With so little to spend it on, cash piles up.

## Riding

- **The start** has no countdown, just an air horn. Tap Whip as soon as you hear it: up to half a second counts as perfect, which leaves room for a slow phone or network, and the gain fades to nothing by a second and a half. Keep tapping for a little more speed; about four taps a second is all that counts. A tap before the horn costs about two lengths.
- **Rail / Outside** move you across the track. The rail is the short way round, but you can get boxed in.
- **Reins** hold the horse back and save stamina. Sitting behind another horse saves more.
- **Six whips** a race. How much each one does depends on the horse's temperament. The button lights up just over a quarter mile out, or the ring appears if whip timing is on; using them sooner drains the horse. The button is gray until the horn, then green for four seconds: those taps are free. A line around it runs down to show how long is left. Then it goes gray. For the first quarter second taps do nothing, so nobody wastes a whip by tapping a moment too long. After that gray means whips count but it's too soon to use them well. It turns red at the first prompt, or just over a quarter mile out if whip timing is off.
- **Whip timing** is a switch for the whole table, set before each race. When it's on, a marker runs round your whip button near the finish. Tap as it crosses the gold. *Excellent* (the gold center) makes that whip 50% stronger, *Great* (the green) 20% stronger, *Good* (just outside) leaves it as normal, and a *Miss* makes it 30% weaker. Six Excellents beat six Misses by a little over half a length. Letting a prompt go by costs nothing, and they stop while you're boxed in. Difficulty changes a little from race to race and is close to the same for every player.
- Your jockey steers whenever you leave the pad alone. After you let go, they keep your path for two seconds, then go back to finding the best one.
- Leave the buttons alone and the jockey rides a steady race. A sharp ride is worth a little over a length; it won't turn a slow horse into a fast one.

The TV calls *Final stretch* about three seconds before the first rider's whip button can light up.

Every rider's horse carries an arrow in their stable's main color. Names stay on the running order.

## The horse

Five abilities, 0 to 100, where 75 is an average racehorse. This is how often a midpack horse beats seven average horses when one ability is ten points higher (180 races each):

| Ten more points of | What it does | 6 furlongs | 1 1/4 miles | 1 1/2 miles |
| --- | --- | --- | --- | --- |
| Nothing | | 8% | 13% | 13% |
| Speed | Top pace | 47% | 31% | 26% |
| Acceleration | Leaving the gate and sprinting | 37% | 22% | 21% |
| Stamina | How long the pace holds | 19% | 31% | 40% |
| Strength | Traffic, and coping with deep mud | 21% | 20% | 19% |
| Heart | Coping with traffic and slick mud, and a late rally when stamina runs low | 21% | 17% | 18% |

**Conditions limit abilities; they never add to them** (`conditions.ts`). Light rain makes light mud: slick, so it mostly takes Acceleration, and Heart helps a horse cope. Heavy rain makes heavy mud: deep, so it also takes Speed, Stamina and Heart, and Strength helps most. A horse that loves mud is limited least, one that hates it most, and experience takes off up to half of the hate. Turf suffers less. Horses running behind others get mud in the face, which costs stamina for as long as they stay there.

| Track | Front-runner wins | Stalker | Midpack | Closer | Loves mud | Fine | Hates mud |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dry | 11% | 14% | 12% | 11% | 11% | 12% | 13% |
| Light mud | 13% | 15% | 11% | 10% | 17% | 12% | 8% |
| Heavy mud | 15% | 14% | 10% | 9% | 22% | 11% | 6% |

An even share is 12.5%. Each row is 2,160 simulated races.

**Temperament** sets how a horse takes the whip and the crowd. *Calm* answers every whip the same, *Fiery* answers the early ones best and *Stubborn* the late ones. *Timid* is worst in traffic and *Bold* is best. Six whips add up to the same for all five.

**A life** (`life.ts`) covers genes, age, training, experience and condition. The season uses all of it except breeding. Horses in single races arrive ready made.

### Prediction and luck

Three steps, kept apart on purpose:

1. **Prediction** (`predict.ts`) uses the numbers alone: abilities, style, quirks, jockey, gate, distance and ground. It has no luck in it, and it sets the odds on the track board.
2. **The race** (`race.ts`) starts from the same numbers and adds luck: how each horse feels that day, how it breaks and what traffic it meets. This is the race on the TV.
3. **Riding** replaces the computer rider with you. It is tuned to change the result as little as possible.

The luck is set to match real betting favorites, who win about 38% of races. Over 1,600 simulated races on every kind of ground:

| Predicted | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Wins | 39% | 22% | 13% | 10% | 6% | 5% | 3% | 1% |

### What is a ride worth?

The horses you can pick are a cut above the field and usually start as the first or second favorite. Over 200 races, simulated riders finish like this:

| Ride | Average finish | Wins | Top three | Against a computer rider |
| --- | --- | --- | --- | --- |
| Computer rider | 2.6 | 36% | 72% | |
| Buttons left alone | 3.6 | 24% | 54% | 2 lengths worse |
| Casual: slow to the horn, loose timing | 2.7 | 36% | 70% | about even |
| Decent: fair start, mostly Great or better | 2.4 | 40% | 76% | 0.5 lengths better |
| Sharp: quick start and steady taps, mostly Excellent | 2.1 | 45% | 84% | 1.2 lengths better |

## Weather and sound

Set the **Weather** on the TV before a race: clear, overcast, fog, light rain or heavy rain. Rain makes mud, which changes who wins (see *The horse*). Hooves throw more of it on a wet track, and it builds up on the horses that run behind. Overcast and fog are for looks only.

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

## Not built yet

Auctions, claiming, breeding (its rules exist, without a screen), jockeys, trainers, buildings, medicine and injuries.

## Layout

| Path | What it holds |
| --- | --- |
| `src/engine/` | The rules: pure TypeScript. `calendar.ts` (the year and its races), `season.ts` (stables, cash, entries and results: `apply(state, action)`), `founders.ts` (stand-in horse maker). `track.ts` (shapes, turns, chutes), `race.ts` (`apply(state, action)`, 30 steps a second), `predict.ts` (who should win, from the numbers alone), `horse.ts` (abilities, temperaments, quirks), `conditions.ts` (mud and traffic), `life.ts` (genes, age, condition, training), `circuit.ts` (the six meetings), `names.ts` (test horses). |
| `src/bots/` | `rider.ts`, a bare-bones computer rider that sees only what a phone sees; `run.ts` runs a race without a screen, and `simulate.ts` runs them in bulk; `stable.ts`, a plain computer stable, `season.ts`, which turns entries into races, and `seasons.ts`, which plays whole games. |
| `src/tv/` | The three.js scene: horses, tracks, backdrops and cameras, drawn at 640 by 360, with `weather.ts` for skies and rain. `synth.ts` makes every sound, `hearing.ts` works out how a horse sounds from the camera, and `raceSound.ts` plays the race. |
| `src/app/` | The host, the TV and the phone. `seasonView.ts` decides what a phone may see of the season. Phones never download three.js. |
| `test/` | Track measurements, race rules, horses, the prediction and the season (Vitest). |

## Develop

From the repo root:

```sh
npm run dev:dynasty                    # Dynasty in a local browser
npm test                               # every game's tests
npm run seasons:dynasty -- 4            # four ten-year games with computer stables
npm run simulate:dynasty -- 200 field  # 200 races a track: times, margins, styles
npm run simulate:dynasty -- 200 rides  # what a good, idle or greedy ride is worth
```
