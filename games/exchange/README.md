# Exchange

A live, same-room stock-market board game for a group of friends. The board runs on a TV, and every player plays from their phone.

Players buy land, take companies public, fight for control of them on the board and in shareholder votes, and make deals at the Exchange in the middle of the board. Dice decide where you can act; tactics and deals decide who wins.

## Play

1. On the laptop (or iPad) hooked up to the TV, open [chrisfox9158.github.io/tabletop/exchange](https://chrisfox9158.github.io/tabletop/exchange/) and choose **Host on this screen**.
2. Everyone scans the QR code with their phone camera, types a name, and joins.
3. Short on people? Add CPU players in the lobby: a Tycoon, a Shark, a Banker or a Wildcard. One or two people plus CPUs is a full game.
4. Pick how the game ends and the reading pace (**Relaxed** gives every pop-up, card and vote more time, for tables with slower readers; it can be changed on the TV mid-game).
5. Once 3 to 8 seats are filled, press **Start** on the TV.

Test mode (**Test mode** on the home screen) runs every seat in one browser, for trying things out alone. Any seat can be set to a CPU there too.

## The game in brief

- **Turns:** roll two dice and move, choosing your way at each crossing; doubles roll again. Buy open lots, pay tolls on everyone else's.
- **Companies:** eight companies go public as the land around their HQs fills up. Owners can trade land for founder shares; the rest are auctioned. Shareholders split the company's tolls and its earnings (every 3 rounds); the biggest holder is CEO. A tie at the same moment (as when an IPO ends) goes to a dice roll-off; someone who catches up later has to challenge, and a dead-even challenge goes to the dice. Up to three challenges per turn. Reaching a rival's HQ forces a merger, which the TV and the buyer's phone preview before anyone commits.
- **Shares:** bought and sold on the Exchange in the middle of the board, where you can also bet against a company you don't own and make deals. A share's price follows what the company owns plus what it's expected to earn.
- **Building:** each street of three lots is tagged $ to $$$$ (Treasury Row is the prize). A company that owns a whole street can build offices, then a Tower; the CEO pays, gets new shares, and must stand on the company's HQ or land. Tolls go up to 40 times.
- **Late game:** 3 rounds make a quarter and 4 quarters a year. Through year one the Exchange's start-up bonus winds down to its normal payment; from year two (round 13) tolls and earnings inflate each round and the Exchange's free money fades, gone by round 24. Insiders get a break on their own company's land, never a free ride: 75% off for a 20% holder, 50% for the CEO, 90% for both, shrinking to 40%, 20% and 50% once three players are left. Every one of these shifts is announced on the TV and every phone as it happens.
- **Endings:** the table picks a cash goal (adjustable, $20m by default) or last one standing. The closing bell ends any game after round 60: richest player still in wins.
- **Sound:** the TV plays six short cues made in code (dice, big tolls, auction gavel, earnings bell, CEO roll-off drumroll, finale), timed to the animations, with a switch and volume on the TV; sound starts when the host presses Start.
- **Deals:** any mix of cash, shares and lots; answer with accept, decline or a counter-offer. Up to three offers per player per turn.

The full rules, with every number, are in the rules doc.

## How it runs

- **Pace:** with 5 players, bot games run about 50 rounds to last one standing (never past the closing bell at 60) and about 31 rounds to the default $20m goal.
- **No server.** The game is part of a static site on GitHub Pages. The device driving the TV hosts the game in its browser.
- **Joining:** the TV shows a room code and a QR code. Phones scan it, enter a name, and connect straight to the host over WebRTC (PeerJS handles the handshake).
- **Rejoining:** phones that lock or reload reconnect to their seat automatically, and the host saves the game after every move.

## Layout

Paths are relative to `games/exchange/`. The sound cues, the TV's audio switch and one small React hook live in `shared/` at the repo root, since any game can use them.

| Path | What it holds |
| --- | --- |
| `src/engine/` | The rules engine: pure TypeScript, no UI, no network. `apply(state, action)` returns the next state and what happened. |
| `src/app/` | The screens: the host (runs the game, timers, saving), the TV, the phone, peer-to-peer networking. |
| `src/bots/` | `cpu.ts`, the CPU players and their four attitudes; a simple bot and balance tools that play whole games bot against bot to tune the numbers in `config.ts`. |
| `test/` | Tests for the engine, CPUs and host timing (Vitest). |
| `index.html`, `vite.config.ts` | Exchange's page and its build settings. |

## Develop

Run these from the repo root (one `npm install` covers every game):

```sh
npm run dev:exchange             # Exchange in a local browser
npm test                         # every game's tests, Exchange's included
npm run typecheck                # type-check the whole repo
npm run simulate:exchange -- 50 5  # 50 bot games with 5 players: how long they run, IPOs, takeovers
```

Exchange builds into `dist/exchange/`, which the site serves at `/tabletop/exchange/`. How the repo fits together, and what Exchange shares with other games, is in [ARCHITECTURE.md](../../ARCHITECTURE.md).
