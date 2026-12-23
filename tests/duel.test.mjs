import test from 'node:test'
import assert from 'node:assert/strict'
import {
  runDuel,
  generateOrders,
  hashDuelLog,
  explainOrder,
  START_CAPACITY,
  ORDER_COUNT,
  COST_PER_UNIT
} from '../game/src/duel-engine.js'
import {
  bots,
  Sprint,
  Marge,
  Echo,
  Zufall,
  Sniper,
  TAKTIK_V1,
  TAKTIK_V2
} from '../game/src/reference-bots.js'
import {
  compareBotVersions,
  roundRobinLeaderboard
} from '../game/src/league-and-compare.js'
import {
  exportDuelLogJson,
  importDuelLogJson,
  verifyDuelLog
} from '../game/src/log-export-import.js'

const sample = runDuel(TAKTIK_V2, Sprint, 424242)
const pass = {id: 'pass', bid: () => null}
const cheap = {id: 'cheap', bid: ({order}) => order.cost + 1}
const seeds = Array.from({length: 20}, (_, i) => 1000 + i)
const sum = values => values.reduce((a, b) => a + b, 0)

test('repeated random strategies produce identical logs and fingerprints', () => {
  const a = runDuel(Zufall, Echo, 123)
  const b = runDuel(Zufall, Echo, '123')
  assert.deepEqual(a, b)
  assert.match(a.hash, /^[0-9a-f]{12,}$/)
  assert.equal(a.hash, hashDuelLog(b))
  assert.notDeepEqual(a.orders, generateOrders(124))
})

test('30 integer orders per seed including uneconomic deliveries', () => {
  assert.equal(ORDER_COUNT, 30)
  assert.equal(COST_PER_UNIT, 3)
  let impossible = 0
  for (const seed of seeds) {
    const orders = generateOrders(seed)
    assert.equal(orders.length, 30)
    orders.forEach(({index, size, cost, ceiling}, i) => {
      assert.equal(index, i + 1)
      assert.ok(Number.isInteger(size) && size >= 1 && size <= 5)
      assert.ok(Number.isInteger(ceiling) && ceiling >= 8 && ceiling <= 28)
      assert.equal(cost, size * 3)
      if (cost >= ceiling) impossible++
    })
  }
  assert.ok(impossible > 0)
})

test('leg two reuses the complete manifest and swaps both seats', () => {
  assert.equal(sample.legs.length, 2)
  for (const [leg, events] of sample.legs.entries()) {
    assert.equal(events.length, 30)
    events.forEach((event, i) => {
      assert.equal(event.leg, leg + 1)
      for (const [key, value] of Object.entries(sample.orders[i]))
        assert.equal(event[key], value)
      assert.deepEqual(event.seats.map(s => s.bot),
        leg ? ['sprint', 'taktik'] : ['taktik', 'sprint'])
    })
  }
})

test('capacity and score restart each leg and change only for the winner', () => {
  assert.equal(START_CAPACITY, 24)
  for (const seed of seeds) {
    for (const leg of runDuel(Sprint, Echo, seed).legs) {
      const capacity = [24, 24]
      const scores = [0, 0]
      for (const event of leg) {
        event.seats.forEach((seat, i) => {
          if (event.winnerSeat === i + 1) {
            capacity[i] -= event.size
            scores[i] += seat.bid - event.cost
            assert.equal(event.profit, seat.bid - event.cost)
          }
          assert.equal(seat.capacity, capacity[i])
          assert.ok(seat.capacity >= 0)
          assert.equal(seat.score, scores[i])
        })
      }
    }
  }
})

test('total score is combined winning profit across seat changes', () => {
  const profit = id => sum(sample.legs.flat()
    .filter(e => e.winnerBot === id)
    .map(e => e.profit))
  assert.equal(sample.totals.a, profit('taktik'))
  assert.equal(sample.totals.b, profit('sprint'))
  assert.equal(sample.winner, sample.totals.a > sample.totals.b ? 'taktik' : 'sprint')
})

for (const [reason, bid] of [
  ['At or below cost', ({order}) => order.cost],
  ['Above ceiling', ({order}) => order.ceiling + 20],
  ['Expected integer', () => 4.5],
  ['Expected integer', () => '8'],
  ['Bot error', () => { throw Error('broken') }]
]) {
  test('rejects ' + String(bid) + ' with reason ' + reason, () => {
    const log = runDuel({id: 'invalid', bid}, pass, 2)
    for (const event of log.legs.flat()) {
      const seat = event.seats[event.leg - 1]
      assert.equal(seat.valid, false)
      assert.equal(seat.reason, reason)
      assert.equal(event.winnerSeat, null)
      assert.equal(event.profit, 0)
    }
  })
}

test('an exhausted bot cannot win by continuing to quote', () => {
  const events = runDuel(cheap, pass, 424242).legs[0]
  const rejected = events.filter(e => e.seats[0].reason === 'Insufficient capacity')
  assert.ok(rejected.length)
  for (const event of rejected) assert.equal(event.winnerBot, null)
})

test('equal valid bids award Seat 1 even after the swap', () => {
  const log = runDuel(Sprint, {...Sprint, id: 'clone'}, 100)
  assert.equal(log.tiePriority, 'seat1')
  for (const events of log.legs) {
    const ties = events.filter(e => e.seats.every(s => s.valid))
    assert.ok(ties.length)
    for (const e of ties) {
      assert.equal(e.winnerSeat, 1)
      assert.equal(e.winnerBot, e.seats[0].bot)
      assert.match(explainOrder(e), /Seat 1 wins ties/)
    }
  }
  assert.equal(log.winner, null)
})

test('lowest valid price wins, including bids exactly at the ceiling', () => {
  const ceilingBot = {id: 'ceiling', bid: ({order}) => order.ceiling}
  const events = runDuel(ceilingBot, Sprint, 424242).legs.flat()
  let contested = 0
  for (const e of events) {
    if (!e.seats.every(s => s.valid)) continue
    contested++
    assert.equal(e.seats[e.winnerSeat - 1].bid, Math.min(...e.seats.map(s => s.bid)))
  }
  assert.ok(contested)
})

test('all passes yield a scoreless draw and no awarded orders', () => {
  const log = runDuel(pass, {...pass, id: 'idle'}, 42)
  assert.equal(log.winner, null)
  assert.deepEqual(log.totals, {a: 0, b: 0})
  for (const e of log.legs.flat()) {
    assert.equal(e.winnerSeat, null)
    assert.equal(e.winnerBot, null)
    assert.match(explainOrder(e), /No valid bid/)
  }
})

test('state reveals only prior events of this leg and is immutable', () => {
  const observations = []
  const observer = {
    id: 'observer',
    bid(state) {
      observations.push(state)
      return null
    }
  }
  runDuel(observer, Sprint, 12)
  assert.equal(observations.length, 60)
  for (const state of observations) {
    assert.equal(state.history.length, state.order.index - 1)
    assert.equal(state.ordersLeft, 30 - state.order.index)
    assert.equal(state.seat, state.leg)
    assert.ok(Object.isFrozen(state.history))
    assert.ok(Object.isFrozen(state.order))
    for (const e of state.history) {
      assert.equal(e.leg, state.leg)
      assert.ok(e.index < state.order.index)
      assert.ok(Object.isFrozen(e.seats[0]))
    }
  }
})

test('reference bots always return legal bids or pass', () => {
  for (const bot of [...bots, TAKTIK_V1]) {
    for (const seed of seeds.slice(0, 5)) {
      const events = runDuel(bot, Marge, seed).legs.flat()
      for (const e of events) {
        for (const s of e.seats)
          assert.ok(s.valid || s.reason === 'Pass')
      }
    }
  }
})

test('Sniper skips low yields and Echo follows a valid undercut', () => {
  const state = {
    order: {cost: 6, size: 2, ceiling: 15},
    capacityLeft: 24,
    seat: 1,
    history: [{seats: [{bid: 8}, {bid: 13}]}]
  }
  assert.equal(Sniper.bid(state), null)
  assert.equal(Echo.bid(state), 12)
  state.order.ceiling++
  assert.equal(Sniper.bid(state), 16)
})

test('all six league rows account for 100 duels and 3/1/0 points', () => {
  const rows = roundRobinLeaderboard(bots, seeds)
  assert.equal(rows.length, 6)
  for (const [i, r] of rows.entries()) {
    assert.equal(r.wins + r.draws + r.losses, 100)
    assert.equal(r.points, r.wins * 3 + r.draws)
    assert.equal(r.average, r.score / 100)
    assert.equal(sum(Object.values(r.matrix)), r.points)
    assert.equal(r.matrix[r.id], 0)
    if (i) assert.ok(rows[i - 1].points >= r.points)
  }
  assert.equal(sum(rows.map(r => r.wins)), sum(rows.map(r => r.losses)))
})

test('a drawn pairing credits each bot one point per seed', () => {
  const rows = roundRobinLeaderboard([pass, {...pass, id: 'idle'}], seeds)
  for (const r of rows) {
    assert.equal(r.draws, 20)
    assert.equal(r.points, 20)
  }
})

test('replay explanations use roster names in both legs', () => {
  for (const leg of sample.legs) {
    const text = explainOrder(leg[0], id => bots.find(bot => bot.id === id).name)
    assert.match(text, /Sprint /)
    assert.match(text, /Taktik /)
  }
})

test('comparison counts all outcomes before sampling and lists them first', () => {
  const rivals = [Sprint, Marge, Echo]
  const batch = seeds.slice(0, 12)
  const result = compareBotVersions(TAKTIK_V1, TAKTIK_V2, rivals, batch)
  const all = batch.flatMap(seed =>
    compareBotVersions(TAKTIK_V1, TAKTIK_V2, rivals, [seed]).changedOrders)
  const outcome = ({from, to}) => from.winner !== to.winner || from.profit !== to.profit
  assert.equal(result.count, all.length)
  assert.equal(result.outcomeCount, all.filter(outcome).length)
  assert.ok(result.outcomeCount > result.changedOrders.length)
  assert.ok(result.changedOrders.every(outcome))
  const single = compareBotVersions(TAKTIK_V1, TAKTIK_V2, rivals, [batch[0]])
  assert.ok(single.changedOrders.slice(0, single.outcomeCount).every(outcome))
  assert.ok(!single.changedOrders.slice(single.outcomeCount).some(outcome))
})

test('matched version totals and changes trace to individual reveals', () => {
  const result = compareBotVersions(TAKTIK_V1, TAKTIK_V2, [Echo], [2000])
  const x = runDuel(TAKTIK_V1, Echo, 2000)
  const y = runDuel(TAKTIK_V2, Echo, 2000)
  assert.equal(result.delta, y.totals.a - x.totals.a)
  assert.equal(result.rows[0].x, x.totals.a)
  assert.equal(result.rows[0].y, y.totals.a)
  assert.ok(result.count > 0)
  assert.equal(result.count, result.changedOrders.length)
  for (const change of result.changedOrders) {
    const {leg, index, from, to, changes} = change
    const before = x.legs[leg - 1][index - 1]
    const after = y.legs[leg - 1][index - 1]
    assert.equal(from.bid, before.seats[leg - 1].bid)
    assert.equal(to.bid, after.seats[leg - 1].bid)
    assert.equal(from.profit, before.profit)
    assert.equal(to.profit, after.profit)
    assert.ok(changes.length)
    assert.deepEqual(changes, Object.keys(from).filter(k => from[k] !== to[k]))
  }
})

test('identical strategies with different IDs produce no version changes', () => {
  const same = compareBotVersions(Sprint, {...Sprint, id: 'copy'}, [Echo], [2000])
  assert.equal(same.delta, 0)
  assert.equal(same.count, 0)
})

test('JSON round trip verifies replay and ignores key order', () => {
  const text = exportDuelLogJson(sample)
  const restored = importDuelLogJson(text)
  assert.deepEqual(restored, sample)
  assert.equal(verifyDuelLog(restored), true)
  const reordered = Object.fromEntries(Object.entries(sample).reverse())
  assert.equal(hashDuelLog(reordered), sample.hash)
})

test('rejects corrupt text and detects tampering even after rehash', () => {
  assert.throws(() => importDuelLogJson('{'), /Invalid JSON/)
  const altered = structuredClone(sample)
  altered.legs[1][5].profit++
  assert.throws(() => verifyDuelLog(altered), /Hash mismatch/)
  altered.hash = hashDuelLog(altered)
  assert.throws(() => importDuelLogJson(JSON.stringify(altered)), /Rerun mismatch/)
})
