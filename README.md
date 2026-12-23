![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)
![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lih186452-droid/makefun-botarena-dispatch/rank.svg)
![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lih186452-droid/makefun-botarena-dispatch/reward.svg)

# BotArena — The Dispatch Floor

[Build BotArena: a replayable duel arena for autonomous bots](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Sprint races to fill its truck. Taktik saves room for richer orders.
Watch the sealed bids open, follow the crate bays and rewind a close call.
The desk opens on reveal 41 of seed 424242.

## Rules

Each leg starts both bots with 24 units of capacity. The bots see the same
30 orders in both legs, with seats reversed for the second leg.
Each delivery uses 1–5 units and has an 8–28 point ceiling.
Both bots privately quote one integer or pass. A quote must exceed
3 × size, fit under or equal the ceiling and fit the remaining capacity.
The lowest valid bid wins. **Seat 1 wins ties.** Without a valid bid the
order expires. Only the winner spends capacity and earns bid minus cost.
Highest combined profit wins. Equal totals draw.

## Open locally

Run `python3 -m http.server 8080 --directory game` from this directory.
Open [the desk](http://localhost:8080/). Any static server with JavaScript
module support works. No bundler, external assets or accounts are needed.

## Screens

- **Arena** — Space toggles play, arrows step, R restarts. Click any tick
  to jump. Red follows A and blue follows B through the seat swap.
- **Replay** — Drag the slider or select a row to inspect bids and capacity.
  Try `?screen=replay&seed=424242&a=taktik&b=sprint&step=41`.
  URL steps are zero-based (0–59). Order numbers start at one.
- **Leaderboard** — Each unordered pair plays 20 two-leg duels on seeds
  1000–1019. Matrix cells show row points against the numbered rival.
  Wins pay 3 league points, draws 1 and losses 0.
- **Compare** — Taktik versions face Sprint, Marge and Echo on identical
  seeds 2000–2011. Delta is v2 minus v1. Profit is the winning quote less
  cost, including when the rival wins. Self means the tested version.
- **Developer** — Download the full log or paste JSON to verify and load.

## Add a bot

In `game/src/reference-bots.js`, declare a bot before the roster and
append it to the exported bots array. Use a unique lowercase slug for
the ID. Reload and choose it in either selector.

```js
const Courier = {
  id: 'courier',
  name: 'Courier',
  tagline: 'Two points per crate',
  color: '#006655',
  bid({seed, leg, seat, order, capacityLeft, ordersLeft, score, history}) {
    const {index, size, cost, ceiling} = order
    const quote = cost + 2 * size
    return size <= capacityLeft && quote <= ceiling ? quote : null
  }
}
```

Return an integer or null synchronously. Score and history cover only
the current leg. History holds frozen past reveals in seat order.
Orders left excludes the current order. Use pure strategies without
clocks, mutable global state or unseeded randomness. Local bot modules
are trusted code. Imported JSON supplies data only.

## Reproducibility

The engine hashes the seed string into Mulberry32. Zufall-fix uses a
separate stream keyed by seed, leg, index and seat. The log fingerprint
uses two 32-bit FNV-style passes over sorted-key JSON excluding the
top-level hash. This checksum detects changes and provides no proof of
authorship. Verification repeats the duel with installed bot versions.
Keep old IDs available when strategies change.

## Tests and handoff

Run `node --test tests/` on recent Node 22 or later.
After the four external captures listed in shots.json are present in
screenshots/, run `node --experimental-strip-types main.ts` on Node 22. 
Set MAKEFUN_OUTPUT_DIR to override /output. The kit validates the
copied files and writes dossier.json.
