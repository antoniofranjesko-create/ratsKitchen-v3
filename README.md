# Near Enough

Online playtest build. 3 to 6 players, phones or laptops, with computer players to fill seats.

## Run it

```bash
npm install
npm start        # http://localhost:3000
npm test         # rules and 150 bot games
```

## Put it on Render

This lives on its own branch, `near-enough`, so it never touches Rat's Kitchen.

1. New + > Web Service > pick the `ratsKitchen-v3` repo.
2. Name `near-enough`, branch `near-enough`, runtime Node.
3. Build command `npm install`, start command `npm start`, free plan.

`/version` shows which build is live.

## Where things are

| File | What it does |
|---|---|
| `game/config.js` | Every number and mystery card. Change playtest settings here |
| `game/core.js` | Checking answers, ranking them, and the solver |
| `game/engine.js` | The round: betting, deals, payouts |
| `game/bots.js` | Computer players |
| `server.js` | Tables, timers, private hands, reconnecting |
| `public/index.html` | The game screen |

Tables and logs live in memory. A restart clears them, so download the game log before leaving.

Fonts: Barlow and Barlow Condensed, SIL Open Font License (`public/fonts/OFL.txt`).
