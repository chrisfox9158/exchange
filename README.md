# Exchange
*Personal, non-portfolio project vibe-coded with Claude*

A live, same-room stock-market board game for a group of friends. The board runs on a TV, and every player plays from their phone.

Players buy land, take companies public, fight for control of them on the board and in shareholder votes, and make deals at the Exchange in the middle of the board. Dice decide where you can act; tactics and deals decide who wins.

## Play

1. On the laptop (or iPad) hooked up to the TV, open the game's page and choose **Host on this screen**.
2. Everyone scans the QR code with their phone camera, types a name, and joins.
3. Once 3 to 8 players are in, press **Start** on the TV.

Test mode (**Test mode** on the home screen) runs every seat in one browser, for trying things out alone.

## How it runs

- **No server.** The game is a static site on GitHub Pages. The device driving the TV hosts the game in its browser.
- **Joining:** the TV shows a room code and a QR code. Phones scan it, enter a name, and connect straight to the host over WebRTC (PeerJS handles the handshake).
- **Rejoining:** phones that lock or reload reconnect to their seat automatically, and the host saves the game after every move.

## Layout

| Path | What it holds |
| --- | --- |
| `src/engine/` | The rules engine: pure TypeScript, no UI, no network. `apply(state, action)` returns the next state and what happened. |
| `src/app/` | The screens: the host (runs the game, timers, saving), the TV, the phone, peer-to-peer networking. |
| `src/bots/` | A simple bot and balance tools: whole games played bot against bot to tune the numbers in `config.ts`. |
| `test/` | Tests for the engine (Vitest). |

## Develop

```sh
npm install
npm test          # run the engine tests
npm run typecheck # type-check everything
npm run simulate -- 50 5   # 50 bot games with 5 players: how long they run, IPOs, takeovers
npm run dev       # the game in a local browser
```

Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/pages.yml`.
