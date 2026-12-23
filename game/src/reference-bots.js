import {mulberry32} from './duel-engine.js'

// Strategies quote an integer or null. All share the same feasibility guard.
function strategy(id, name, tagline, color, quote) {
  return {
    id, name, tagline, color,
    bid(state) {
      const {cost, size, ceiling} = state.order
      if (size > state.capacityLeft || ceiling <= cost) return null
      const price = quote(state)
      return Number.isInteger(price) && price > cost && price <= ceiling ? price : null
    }
  }
}

export const Sprint = strategy('sprint', 'Sprint', 'Volume · cost + 1', '#174eb6',
  ({order}) => order.cost + 1)

export const Marge = strategy('marge', 'Marge', 'Margin · ceiling − 1', '#956415',
  ({order}) => Math.max(order.cost + 1, order.ceiling - 1))

export const TAKTIK_V1 = strategy('taktik-v1', 'Taktik v1', 'Fixed · cost + 4', '#555555',
  ({order}) => Math.min(order.ceiling, order.cost + 4))

export const TAKTIK_V2 = strategy('taktik', 'Taktik', 'Adaptive · yield pacing', '#c63820',
  ({capacityLeft, ordersLeft, order: {cost, size, ceiling}}) => {
    const yieldRate = (ceiling - cost) / size
    const scarcity = (ordersLeft + 1) / capacityLeft
    if (yieldRate < scarcity * 1.4 && ordersLeft > 3) return null
    const fraction = Math.min(.88, .32 + scarcity * .35)
    return cost + Math.max(1, Math.floor(size * yieldRate * fraction))
  })

export const Zufall = strategy('zufall-fix', 'Zufall-fix', 'Seeded · wildcard', '#6448a1',
  ({seed, leg, seat, order}) => {
    const random = mulberry32([seed, leg, order.index, seat].join('/'))
    if (random() < .2) return null
    return order.cost + 1 + Math.floor(random() * (order.ceiling - order.cost))
  })

export const Echo = strategy('echo', 'Echo', 'Reactive · undercut', '#007361',
  ({history, seat, order}) => {
    const target = history.at(-1)?.seats[2 - seat].bid - 1
    if (target > order.cost && target <= order.ceiling) return target
    return Math.ceil((order.cost + order.ceiling) / 2)
  })

export const Sniper = strategy('sniper', 'Sniper', 'Selective · 5+ per unit', '#843060',
  ({order: {ceiling, cost, size}}) => (ceiling - cost) / size >= 5 ? ceiling : null)

export const bots = [TAKTIK_V2, Sprint, Marge, Zufall, Echo, Sniper]
