# Tabletop
*Personal, non-portfolio project vibe-coded with Claude*

Party board games for one room. The board runs on a TV, and every player plays from their phone. No accounts, no app, no server: it's a free static site, and the TV's browser hosts each game.

**Play:** [chrisfox9158.github.io/tabletop](https://chrisfox9158.github.io/tabletop/)

## Games

| Game | Players | What it is |
| --- | --- | --- |
| [Exchange](games/exchange/README.md) | 3 to 8, CPUs fill seats | A stock-market board game: buy land, take companies public, fight for control. |
| [Dynasty](games/dynasty/README.md) | 2 to 8 (early build: 1 to 8) | A Thoroughbred stable game, being built. Ride single races, or run a stable through an early version of the season. |

## Starting a game

1. On the laptop or iPad hooked up to the TV, open the site, pick a game and choose **Host on this screen**.
2. Everyone scans the QR code on the TV with their phone camera and joins.
3. The host starts the game once everyone has a seat.

## Layout

| Path | What it holds |
| --- | --- |
| `launcher/` | The landing page at the site's root: one box lid per game. |
| `games/<name>/` | One folder per game: its rules engine, screens, CPUs, tests, page and README. |
| `shared/` | Code any game can use (sound, phone connections, seeded randomness). |
| `.github/workflows/pages.yml` | Tests, builds and publishes the whole site on every push to `main`. |

How the pieces fit, how to add a game, and the rules every game follows are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Develop

```sh
npm install
npm run dev               # the landing page
npm run dev:exchange      # Exchange
npm run dev:dynasty       # Dynasty
npm test                  # every game's tests
npm run typecheck         # the whole repo
npm run build             # the full site into dist/
```
