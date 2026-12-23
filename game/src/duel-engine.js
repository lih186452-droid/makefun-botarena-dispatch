export const ORDER_COUNT = 30
export const START_CAPACITY = 24
export const COST_PER_UNIT = 3

function fnv(text, h = 2166136261) {
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

export function mulberry32(seed) {
  let state = fnv(String(seed))
  return () => {
    let t = state += 0x6D2B79F5
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

export function generateOrders(seed) {
  const random = mulberry32(seed)
  return Array.from({length: ORDER_COUNT}, (_, i) => {
    const size = 1 + Math.floor(random() * 5)
    const ceiling = 8 + Math.floor(random() * 21)
    return Object.freeze({index: i + 1, size, ceiling, cost: size * COST_PER_UNIT})
  })
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]))
}

export function hashDuelLog({hash, ...body}) {
  const json = JSON.stringify(canonical(body))
  return [2166136261, 0x94d049bb].map(start =>
    fnv(json, start).toString(16).padStart(8, '0')).join('')
}

function collectSealedBid(bot, state) {
  let bid = null
  let reason = null
  const {cost, size, ceiling} = state.order
  try {
    bid = bot.bid(Object.freeze(state))
    if (bid === null) reason = 'Pass'
    else if (!Number.isInteger(bid)) reason = 'Expected integer'
    else if (state.capacityLeft < size) reason = 'Insufficient capacity'
    else if (bid <= cost) reason = 'At or below cost'
    else if (bid > ceiling) reason = 'Above ceiling'
  } catch {
    reason = 'Bot error'
  }
  return {
    bot: bot.id,
    bid: Number.isFinite(bid) ? bid : null,
    valid: reason === null,
    reason,
    capacity: state.capacityLeft,
    score: state.score
  }
}

function playLeg(players, seed, leg) {
  const history = []
  const capacity = [START_CAPACITY, START_CAPACITY]
  const scores = [0, 0]
  return orders => orders.map(order => {
    const past = Object.freeze(history.slice())
    const seats = players.map((bot, i) => collectSealedBid(bot, {
      seed, leg, seat: i + 1, order,
      capacityLeft: capacity[i],
      ordersLeft: ORDER_COUNT - order.index,
      score: scores[i],
      history: past
    }))
    const [first, second] = seats
    const winnerSeat = first.valid && (!second.valid || first.bid <= second.bid)
      ? 1 : second.valid ? 2 : null
    const winner = seats[winnerSeat - 1]
    const profit = winner ? winner.bid - order.cost : 0
    if (winner) {
      winner.capacity = capacity[winnerSeat - 1] -= order.size
      winner.score = scores[winnerSeat - 1] += profit
    }
    const event = Object.freeze({
      leg, ...order,
      seats: Object.freeze(seats.map(Object.freeze)),
      winnerSeat,
      winnerBot: winner?.bot ?? null,
      profit
    })
    history.push(event)
    return event
  })
}

export function runDuel(botA, botB, seed) {
  seed = String(seed)
  const orders = generateOrders(seed)
  const legs = [
    playLeg([botA, botB], seed, 1)(orders),
    playLeg([botB, botA], seed, 2)(orders)
  ]
  const [one, two] = legs.map(events => events.at(-1).seats)
  const a = one[0].score + two[1].score
  const b = one[1].score + two[0].score
  const log = {
    version: 1, seed,
    bots: [botA.id, botB.id],
    tiePriority: 'seat1',
    orders, legs, totals: {a, b},
    winner: a === b ? null : a > b ? botA.id : botB.id
  }
  return {...log, hash: hashDuelLog(log)}
}

export function explainOrder(event, nameFor = id => id) {
  const {seats, winnerSeat, profit, size, cost, ceiling} = event
  const details = seats.map(({bot, bid, valid, reason, capacity}, i) => {
    const before = capacity + (winnerSeat === i + 1 ? size : 0)
    const why = valid ? 'valid' : before < size ? reason + ' · short capacity'
      : ceiling <= cost ? reason + ' · no margin' : reason
    return nameFor(bot) + ' ' + (bid ?? '—') + ' (' + why + '), capacity ' + before + ' → ' + capacity
  })
  const outcome = !winnerSeat ? 'No valid bid. Unawarded.'
    : (seats.every(s => s.valid)
      ? seats[0].bid === seats[1].bid ? 'Tie. Seat 1 wins ties' : 'Lowest valid bid'
      : 'Only valid bid') + ' · Seat ' + winnerSeat + ' earns ' + profit + ' after cost ' + cost + '.'
  return outcome + ' ' + details.join(' / ')
}
