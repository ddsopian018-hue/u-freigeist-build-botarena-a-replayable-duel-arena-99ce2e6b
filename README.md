# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ddsopian018-hue/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ddsopian018-hue/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Built for make.fun: https://make.fun/r/15w4cn26

Two autonomous delivery-bot strategies duel in sealed-bid auctions over a seeded
sequence of delivery orders. Each bot starts each of the two playings with **24
capacity units**; seats swap for playing 2. A bid above the order's ceiling, below
its delivery cost, or larger than the bot's remaining capacity is invalid — an order
with no valid bid goes to nobody. The lowest valid bid wins; exact ties go to Seat A,
the fixed tie-priority seat shown in the arena. Profit = bid − cost.

**Replay & determinism:** order sequences come from a seed (same seed = same log).
Every match exports a `botarena-match-log/v1` JSON with an FNV-1a hash; importing a
log re-simulates it from seed + bot names and hash-verifies the replay. Step through
the replay round by round (buttons, slider, ←/→ keys, or ▶ play).

**Leaderboard:** a round-robin league of five built-in bot versions (GreedyMargin
v1.0/v2.1, CapacityHoarder, SniperCeiling, RandomSeeded) with standings and per-fixture
log hashes. **Version comparison:** pick two versions, run identical seeds in both
seats, compare profit/wins side by side before shipping a retune. **Write a Bot** tab
documents the `decideBid(order, view)` interface in one screen.

Run locally: `node serve.ts` then open http://localhost:8080 — plain static files,
no build step, fully offline. `node main.ts` hands in `game/` + `screenshots/` +
`dossier.json` (set `MAKEFUN_OUTPUT_DIR` outside the grader).

Engine: `game/duel-engine.js` · Bots: `game/bot-strategies.js` ·
League/compare: `game/league-and-compare.js` · UI: `game/arena-ui.js`
