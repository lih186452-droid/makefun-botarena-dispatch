import {runDuel} from './duel-engine.js'

export function roundRobinLeaderboard(bots, seeds) {
  const rows = bots.map(({id, name}) => ({
    id, name, wins: 0, draws: 0, losses: 0, points: 0, score: 0,
    matrix: Object.fromEntries(bots.map(bot => [bot.id, 0]))
  }))
  function record(row, opponent, own, other) {
    const points = own > other ? 3 : own === other ? 1 : 0
    row[points === 3 ? 'wins' : points ? 'draws' : 'losses']++
    row.matrix[opponent.id] += points
    row.points += points
    row.score += own
  }
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const {a, b} = runDuel(bots[i], bots[j], seed).totals
        record(rows[i], bots[j], a, b)
        record(rows[j], bots[i], b, a)
      }
    }
  }
  for (const row of rows)
    row.average = row.score / (row.wins + row.draws + row.losses || 1)
  return rows.sort((a, b) => b.points - a.points || b.average - a.average)
}

function snapshot(event) {
  const seat = event.leg - 1
  return {
    bid: event.seats[seat].bid,
    rivalBid: event.seats[1 - seat].bid,
    winner: !event.winnerSeat ? 'None' : event.winnerSeat === event.leg ? 'Self' : 'Rival',
    profit: event.profit
  }
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const outcomes = []
  const bids = []
  let outcomeCount = 0
  let count = 0
  const rows = opponents.map(opponent => {
    let x = 0
    let y = 0
    const rivalOutcomes = []
    const rivalBids = []
    for (const seed of seeds) {
      const before = runDuel(versionX, opponent, seed)
      const after = runDuel(versionY, opponent, seed)
      x += before.totals.a
      y += after.totals.a
      const previous = before.legs.flat()
      after.legs.flat().forEach((event, i) => {
        const from = snapshot(previous[i])
        const to = snapshot(event)
        const changes = Object.keys(from).filter(k => from[k] !== to[k])
        if (!changes.length) return
        count++
        const outcome = changes.includes('winner') || changes.includes('profit')
        if (outcome) outcomeCount++
        const samples = outcome ? rivalOutcomes : rivalBids
        if (samples.length < 100) samples.push({
          opponent: opponent.name, seed, leg: event.leg, index: event.index,
          changes, from, to
        })
      })
    }
    outcomes.push(...rivalOutcomes)
    bids.push(...rivalBids.slice(0, 100 - rivalOutcomes.length))
    return {opponent: opponent.name, x, y, delta: y - x}
  })
  return {rows, changedOrders: outcomes.concat(bids), count, outcomeCount,
    delta: rows.reduce((sum, row) => sum + row.delta, 0)}
}
