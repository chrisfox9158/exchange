# Architecture

Tabletop is one repo and one site holding several phone-controlled party board games. This file is the map: read it before adding a game or changing anything shared.

## The site

The repo publishes to GitHub Pages at `https://chrisfox9158.github.io/tabletop/`.

| Address | Built from | Built into |
| --- | --- | --- |
| `/tabletop/` | `launcher/` | `dist/` |
| `/tabletop/exchange/` | `games/exchange/` | `dist/exchange/` |
| `/tabletop/dynasty/` | `games/dynasty/` | `dist/dynasty/` |
| `/tabletop/<game>/` | `games/<game>/` | `dist/<game>/` |

Every page builds with `base: './'`, so asset paths are relative and a folder works wherever it's hosted. Inside a game, screens are picked by the URL hash (`#/host`, `#/join/CODE`, `#/local`), so there is no server routing to set up.

## Folders

```
launcher/            the landing page: plain HTML and CSS, no framework
  index.html         one box lid per game
  style.css
  main.ts            fonts and styles only
  vite.config.ts     builds into dist/ (and empties it), so it runs first
games/
  exchange/          a complete game; see its README
    index.html
    vite.config.ts   builds into dist/exchange/
    src/engine/      the rules: pure TypeScript, no UI, no network
    src/app/         host, TV, phone, networking, lobby
    src/bots/        CPU players and balance tools
    test/
    README.md        the game's own docs
  dynasty/           in progress: the races and an early season; see its README
shared/              code a game imports as @shared/...
  sound.ts           six synthesized cues (dice, toll, gavel, bell, drumroll, finale)
  audio.ts           the TV's audio context, mute switch and volume (every game plays through `openAudio`)
  useHeld.ts         a React hook that holds old values while an animation plays
  net.ts             room codes and the TV-to-phone connection, with each game's own message types
  rng.ts             one seeded random step
tsconfig.json, vitest.config.ts, vitest.setup.ts and package.json at the root tie it together
```

One `package.json` and one `node_modules` serve the whole repo. The `@shared` alias is set in three places that must agree: `tsconfig.json` (`paths`), each game's `vite.config.ts` and `vitest.config.ts`.

## How a game is built

Exchange is the pattern. A game in this repo has the following parts:

1. **A pure rules engine.** `apply(state, action) → { state, events }`. It doesn't touch the DOM or the network, it doesn't mutate its input, and it uses a seeded RNG, so any game can be replayed and tested. Every rule, number and edge case lives here, with tests.
2. **A host.** The TV's browser runs the engine and is the only source of truth. Phones send actions; the host applies them and sends each screen only what that screen may see. In Exchange, `tvView` and `phoneView` hide every player's cash until the game ends. The host also owns timers, pacing, auto-saving after every move, and the sound queue.
3. **Two screens.** The TV shows the board, spotlights and pop-up moments for the room. The phone shows one player's hand and the choices that are theirs right now.
4. **Networking.** PeerJS over WebRTC. The free PeerJS server only introduces devices; game data goes phone to TV directly. Room ids carry the game's name (`exchange-game-XXXX`), so two games can never claim the same room.
5. **CPU players (optional).** CPUs act through the same actions as people and see only what a phone would see. In Exchange, `cpuView` hides others' cash and the decks.

## Adding a game

1. Make `games/<name>/` with an `index.html`, a `vite.config.ts` (copy Exchange's and change the `outDir` to `../../dist/<name>`), `src/`, `test/` and a `README.md`.
2. Add `vite build --config games/<name>/vite.config.ts` to the end of `build` in `package.json`, and a `dev:<name>` script.
3. Add the game's box lid to `launcher/index.html` (copy the Exchange `<li>`, add a `.lid-<name>` style in the game's own colors and lettering) and a row to the root README's games table.
4. Give the game its own prefixes: storage keys `<name>.*` and room ids `<name>-game-`.
5. Push. The workflow tests and publishes everything.

## What to share, and when

`shared/` holds only code with nothing game-specific in it. The rest stays inside Exchange until a second game shows what it actually needs, because guessing in advance tends to share the wrong pieces. These are the parts most likely to move out first, once game two wants them:

- `src/app/net.ts` and the RNG: `shared/net.ts` and `shared/rng.ts` are generic versions, and Dynasty uses them. Exchange still runs on its own copies, so a finished game wasn't disturbed for a test. Move it over the next time its networking needs work.
- The lobby and seat picking (`HostScreen.tsx`, `JoinScreen.tsx`, `pieces.tsx`).
- The saving and resuming of games in `host.ts`, and the crash screen in `main.tsx`.
- The reading-pace setting (`Relaxed` stretches every timer).

When something moves to `shared/`, it should take its tests with it and leave no game names behind.

## Saved data

Every page on the site shares one origin (`chrisfox9158.github.io`), so their storage is shared too. Each game prefixes its keys with its own name. Exchange uses `exchange.name`, `exchange.token.*`, `exchange.host.v1`, `exchange.local.v1`, `exchange.reading`, `exchange.seen.*` and `exchange.gone.*`. Exchange's crash screen clears only `exchange.*`. Dynasty uses `dynasty.name`, `dynasty.token.*`, `dynasty.stable` (the colors and owner a phone picked last) and `dynasty.season.v2` (the saved season), plus `dynasty.room` for the length of a browser tab. Site-wide settings use `tabletop.*`: so far just `tabletop.sound`, which still reads the older `exchange.sound`.

## Deploying

`.github/workflows/pages.yml` runs on every push to `main`: install, typecheck, test, `npm run build`, then publish `dist/` to Pages. A failing test stops the deploy, and the live site keeps the last good build.

## Rules every game keeps

These came out of real play-testing of Exchange, and they hold for any game here:

- **Free to run.** GitHub Pages plus the public PeerJS server. No paid hosting and no Cloudflare.
- **CPUs never cheat.** A CPU sees only what a phone shows its seat.
- **Nothing vanishes on its own.** A pop-up that needs a response stays until that player answers or taps OK, whatever anyone else does meanwhile. Once dismissed, it stays gone, even after a reload.
- **Drafts survive.** A half-built offer on a phone isn't reset because someone else acted.
- **Reading pace.** Every timer scales with the table's reading setting, so slower readers aren't rushed.
- **Stalls are the host's call.** A stuck turn can be skipped from the TV after a wait, never automatically.
- **Sound is made in code.** No audio files. It starts only when the host presses Start (browsers block sound before a click) and only plays where it adds something.
- **Secrets stay secret.** Cash and anything else hidden in the rules is filtered by the host, not just hidden by the screen.
- **Plain words on screen.** Every rule a player can trip over is explained on the TV and the phone at the moment it applies.

## Working on this repo with Claude

Only this repository (`chrisfox9158/tabletop`) is in scope. Never touch Chris's other repos. Keep the README's line *Personal, non-portfolio project vibe-coded with Claude*.
