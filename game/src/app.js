import {runDuel, explainOrder} from './duel-engine.js'
import {bots, TAKTIK_V1, TAKTIK_V2, Sprint, Marge, Echo} from './reference-bots.js'
import {roundRobinLeaderboard, compareBotVersions} from './league-and-compare.js'
import {exportDuelLogJson, importDuelLogJson} from './log-export-import.js'

const $ = selector => document.querySelector(selector)
const query = new URLSearchParams(location.search)
const roster = [...bots, TAKTIK_V1]
const find = id => roster.find(bot => bot.id === id)
const botName = id => find(id)?.name ?? id
const screens = [...document.querySelectorAll('section')]
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const pad = n => String(n).padStart(2, '0')
const signed = n => n > 0 ? '+' + n : n
const seeds = (first, count) => Array.from({length: count}, (_, i) => first + i)
const league = roundRobinLeaderboard(bots, seeds(1000, 20))
const comparison = compareBotVersions(TAKTIK_V1, TAKTIK_V2, [Sprint, Marge, Echo], seeds(2000, 12))
let screen = screens.find(s => s.id === query.get('screen'))?.id || 'arena'
let players = [find(query.get('a')) || bots[0], find(query.get('b')) || bots[1]]
let log = runDuel(...players, query.get('seed') ?? '424242')
let cursor = Math.min(59, Math.max(0, parseInt(query.get('step') ?? '40', 10) || 0))
let timer

function table(headers, rows) {
  return '<table><thead><tr>' + headers.map(h => '<th>' + h + '</th>').join('') +
    '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'
}

function row(cells, attrs = '') {
  return '<tr ' + attrs + '>' + cells.map(c => '<td>' + c + '</td>').join('') + '</tr>'
}

function title(name, note) {
  return '<div class="title"><h1>' + name + '</h1><strong>' + note + '</strong></div>'
}

function portrait(side) {
  const shell = side
    ? '<path d="M18 71V43Q18 13 48 13T78 43V71Z"/><path d="M21 30H75M48 13V4M40 4H56"/>'
    : '<path d="M22 24L13 6M74 24L83 6"/><circle cx="13" cy="6" r="4"/><circle cx="83" cy="6" r="4"/><rect x="12" y="21" width="72" height="49" rx="9"/>'
  const eyes = side
    ? '<path fill="currentColor" stroke="none" d="M28 39L45 43V49H28ZM68 39L51 43V49H68Z"/>'
    : '<g fill="currentColor"><circle cx="34" cy="44" r="9"/><circle cx="62" cy="44" r="9"/></g>'
  return '<svg aria-hidden="true" viewBox="0 0 96 96"><g fill="#fff5db" stroke="#23231f" stroke-width="4">' +
    '<path d="M8 96V86L31 76H65L88 86V96M38 76V62H58V76"/><rect x="6" y="37" width="84" height="21" rx="4"/>' +
    shell + '<rect fill="#23231f" x="23" y="34" width="50" height="20" rx="7"/>' + eyes +
    '<path d="M36 62H60M31 82L38 96M65 82L58 96"/></g></svg>'
}

function controls() {
  const selects = players.map((p, i) =>
    '<label>Bot ' + 'AB'[i] + ' <select id="p' + i + '">' +
    roster.map(b => '<option value="' + b.id + '"' + (p === b ? ' selected' : '') +
      '>' + esc(b.name) + '</option>').join('') + '</select></label>')
  return '<div class="controls">' + selects.join(' vs ') +
    '<label>Seed <input id="seed" value="' + esc(log.seed) + '"></label>' +
    '<button data-action="restart">↺ Restart</button>' +
    '<button data-action="prev" aria-label="Previous order" ' + (!cursor ? 'disabled' : '') + '>◀</button>' +
    '<button class="play" data-action="play">' + (timer ? 'Ⅱ Pause' : '▶ Play') + '</button>' +
    '<button data-action="next" aria-label="Next order" ' + (cursor === 59 ? 'disabled' : '') + '>▶</button>' +
    '<b>' + pad(cursor + 1) + ' / 60</b></div>'
}

function sideOf(event) {
  return event.winnerSeat === null ? -1 : event.winnerSeat === event.leg ? 0 : 1
}

function scorecard(event, side) {
  const bot = players[side]
  const seat = event.leg === 1 ? side : 1 - side
  const s = event.seats[seat]
  const total = s.score + (event.leg === 2 ? log.legs[0][29].seats[side].score : 0)
  const crates = Array.from({length: 24}, (_, i) =>
    '<i class="' + (i < s.capacity ? 'full' : '') + '"></i>').join('')
  return '<article class="side' + side + '">' +
    '<div class="team">' + portrait(side) + '<div><small>SEAT 0' + (seat + 1) +
    '</small><h2>' + esc(bot.name) + '</h2>' + esc(bot.tagline) + '</div></div>' +
    '<div class="stats"><div><small>Total pts</small><em>' + total + '</em></div>' +
    '<div><small>Bid / ' + event.ceiling + '</small><em>' + (s.bid ?? 'Pass') + '</em></div></div>' +
    '<div class="bar"><i style="width:' + (100 * s.bid / event.ceiling) + '%"></i></div>' +
    '<div class="line"><small>Capacity left</small><b>' + s.capacity + ' / 24</b></div>' +
    '<div class="crates">' + crates + '</div></article>'
}

function manifest(event) {
  const side = sideOf(event)
  return '<article class="manifest"><small>Delivery order &nbsp; / &nbsp; Leg ' + event.leg +
    ' of 2</small><h2>№ ' + pad(event.index) + '<span> / 30</span></h2>' +
    '<div class="figures">' + ['Size', 'Cost', 'Ceiling'].map((key, i) =>
      '<div><small>' + key + '</small><b>' + [event.size, event.cost, event.ceiling][i] + '</b></div>').join('') +
    '</div><div class="stamp side' + side + '">' +
    (side < 0 ? 'PASS' : 'AWARDED +' + event.profit) + '</div><br><b>' +
    (side < 0 ? 'No valid bids' : esc(players[side].name) + ' · ' +
      (event.seats[0].bid === event.seats[1].bid ? 'Tie priority' : 'Lowest valid bid')) +
    '</b></article>'
}

function timeline(events) {
  return '<div class="line"><small>Leg 01</small><small>⇄ Seats swap · capacity resets</small><small>Leg 02</small></div>' +
    '<div class="ticks">' + events.map((event, i) =>
      '<button title="Leg ' + event.leg + ', order ' + event.index + ': ' + (event.winnerBot || 'unawarded') +
      '" data-step="' + i + '" class="side' + sideOf(event) +
      (i > cursor ? ' future' : i === cursor ? ' current' : '') + '"></button>').join('') + '</div>'
}

function ledger(events, full) {
  const rows = events.map((e, i) => {
    const bid = s => esc(find(s.bot).name) + ' · ' + (s.bid ?? 'Pass')
    const side = sideOf(e)
    return row([e.leg + ' / ' + pad(e.index), e.size, e.cost, e.ceiling,
      ...e.seats.map(bid),
      side < 0 ? '—' : '<strong class="side' + side + '">' + esc(players[side].name) + '</strong>',
      signed(e.profit)], 'data-step="' + i + '"' + (i === cursor ? ' class="active"' : ''))
  })
  return table(['Leg / Order', 'Size', 'Cost', 'Cap price', 'Seat 1', 'Seat 2', 'Award', 'Profit'],
    full ? rows : rows.slice(Math.max(0, cursor - 3), cursor + 1).reverse())
}

function arena(events, event) {
  const final = cursor === 59 ? log.winner ? esc(find(log.winner).name) + ' wins' : 'Draw' : ''
  return title('The Dispatch Floor', (final ? '<mark>Final · ' + final + '</mark> &nbsp; ' : '') +
    'Sealed bids &nbsp; / &nbsp; Seat 1 wins ties') + controls() +
    '<div class="floor">' + scorecard(event, 0) + manifest(event) + scorecard(event, 1) + '</div>' +
    timeline(events) + '<div class="line ledger"><small>Recent orders</small><b>Seed ' +
    esc(log.seed) + ' &nbsp; • &nbsp; Log ' + log.hash + '</b></div>' + ledger(events, false)
}

function replay(events, event) {
  return title('Replay desk', '60 reveals &nbsp; / &nbsp; Seat 1 wins ties') + controls() +
    '<div class="identity"><div><small>Seed</small>' + esc(log.seed) +
    '</div><div><small>Log fingerprint</small>' + log.hash + '</div></div>' +
    '<input type="range" id="slider" aria-label="Replay event" min="0" max="59" value="' + cursor + '">' +
    '<p id="why">' + esc(explainOrder(event, botName)) + '</p><div class="scroll">' + ledger(events, true) + '</div>'
}

function leaderboard() {
  const leader = league[0]
  return title('League standings', 'Seeds 1000–1019 · 300 duels · both seat orders') +
    '<div class="banner"><small>01 / League leader</small>' + leader.name +
    '<b>' + leader.points + ' pts</b></div>' +
    '<p>100 duels per bot · Win 3 / Draw 1 / Loss 0 · Tiebreak by mean duel score</p>' +
    '<div class="split"><div><h2>Round robin</h2>' +
    table(['#', 'Bot', 'W', 'D', 'L', 'Pts', 'Avg'], league.map((r, i) =>
      row([pad(i + 1), r.name, r.wins, r.draws, r.losses, '<b>' + r.points + '</b>', r.average.toFixed(1)]))) +
    '</div><div><h2>Head to head</h2>' +
    table(['Bot', ...league.map((_, i) => pad(i + 1))], league.map(r =>
      row([r.name, ...league.map(other => {
        const pts = r.matrix[other.id]
        if (other === r) return '—'
        return '<span class="' + (pts > 30 ? 'high' : 'low') + '">' + pts + '</span>'
      })]))) + '</div></div><p>Matrix shows league points earned by each row against each rank. Blue marks over 30 of 60.</p>'
}

function compare() {
  const {rows, delta, changedOrders, count, outcomeCount} = comparison
  const max = Math.max(1, ...rows.map(r => Math.abs(r.delta)))
  const transition = (r, field) => (r.from[field] ?? 'Pass') + ' → ' + (r.to[field] ?? 'Pass')
  return title('Taktik v1 vs v2', 'Seeds 2000–2011 · 36 paired duels') +
    '<div class="banner"><small>Fixed → Adaptive</small>Net score<b>' + signed(delta) + ' pts</b></div>' +
    table(['Opponent', 'v1 total', 'v2 total', 'Delta', 'Absolute change'], rows.map(r =>
      row([r.opponent, r.x, r.y, signed(r.delta), '<div class="delta side' + Number(r.delta >= 0) +
        '" style="width:' + Math.abs(r.delta) / max * 100 + '%"></div>']))) +
    '<div class="title"><h2>Winner or profit changed in ' + outcomeCount + ' of ' + count +
    ' changed orders</h2><small>Up to 100 per rival · v1 → v2</small></div>' +
    '<div class="scroll">' + table(['Seed', 'Rival', 'Leg / Order', 'Own bid', 'Rival bid', 'Winner', 'Profit'],
      changedOrders.map(r => row([r.seed, r.opponent, r.leg + ' / ' + pad(r.index),
        ...['bid', 'rivalBid', 'winner', 'profit'].map(k => transition(r, k))]))) +
    '</div><footer>DEV &nbsp; / &nbsp; bid(state) → integer or null &nbsp; • &nbsp; Developer tab for JSON export, import &amp; rerun</footer>'
}

function developer() {
  return title('Developer desk', 'Local strategies / JSON v1') +
    '<pre>export const Sample = { id: "sample", name: "Sample", tagline: "Cost + 2", color: "#174eb6",\n' +
    '  bid({seed, leg, seat, order, capacityLeft, ordersLeft, score, history}) {\n' +
    '    const {index, size, ceiling, cost} = order\n' +
    '    return size &lt;= capacityLeft &amp;&amp; cost + 2 &lt;= ceiling ? cost + 2 : null\n  }\n}</pre>' +
    '<p>Add a unique ID in src/reference-bots.js and append the object to bots. Reload to play. Use only the supplied state. History contains earlier reveals this leg. Orders left excludes this order.</p>' +
    '<div class="split"><div><h2>Export log</h2><textarea readonly aria-label="Export log">' +
    esc(exportDuelLogJson(log)) + '</textarea><button data-action="download">Download JSON ↓</button></div>' +
    '<div><h2>Import log</h2><textarea aria-label="Import log" id="paste" placeholder="Paste duel JSON here"></textarea>' +
    '<button data-action="verify">Verify &amp; load</button> <output></output></div></div>'
}

function highlight() {
  const scroller = $('#replay .scroll')
  const active = $('#replay .active')
  scroller.scrollTop = active.offsetTop - scroller.clientHeight / 2
}

function render() {
  const events = log.legs.flat()
  for (const link of document.links) {
    link.classList.toggle('selected', link.search === '?screen=' + screen)
  }
  for (const section of screens) section.innerHTML = ''
  $('#' + screen).innerHTML = ({arena, replay, leaderboard, compare, developer})[screen](events, events[cursor])
  if (screen === 'replay') highlight()
  query.set('screen', screen)
  query.set('seed', log.seed)
  query.set('a', players[0].id)
  query.set('b', players[1].id)
  query.set('step', cursor)
  history.replaceState(null, '', '?' + query)
}

function pause() {
  clearInterval(timer)
  timer = null
}

function seek(index) {
  cursor = Math.min(59, Math.max(0, index))
  if (cursor === 59) pause()
  render()
}

function action(name) {
  const playing = !!timer
  pause()
  if (name === 'play') {
    if (!playing) {
      if (cursor === 59) cursor = 0
      timer = setInterval(() => seek(cursor + 1), 1100)
    }
    render()
  }
  if (name === 'prev') seek(cursor - 1)
  if (name === 'next') seek(cursor + 1)
  if (name === 'restart') seek(0)
  if (name === 'download') {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([exportDuelLogJson(log)], {type: 'application/json'}))
    link.download = log.hash + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  if (name === 'verify') {
    try {
      log = importDuelLogJson($('#paste').value)
      players = log.bots.map(find)
      seek(0)
      $('output').textContent = 'Hash + rerun verified. Open Replay.'
    } catch (error) {
      $('output').textContent = error.message
    }
  }
}

document.addEventListener('click', e => {
  const target = e.target.closest('a,[data-step],[data-action]')
  if (!target) return
  if (target.matches('nav a')) {
    e.preventDefault()
    pause()
    screen = target.search.split('=')[1]
    render()
  } else if (target.dataset.step !== undefined) {
    pause()
    seek(Number(target.dataset.step))
  } else action(target.dataset.action)
})

function holdPlayback() {
  pause()
  $('.play').textContent = '▶ Play'
}

// Keep the live slider mounted so dragging never loses pointer capture.
document.addEventListener('pointerdown', e => {
  if (e.target.matches('#slider,#seed,select')) holdPlayback()
})

document.addEventListener('focusin', e => {
  if (e.target.matches('#slider,#seed,select')) holdPlayback()
})

document.addEventListener('input', e => {
  if (e.target.id !== 'slider') return
  holdPlayback()
  cursor = Number(e.target.value)
  const event = log.legs[Math.floor(cursor / 30)][cursor % 30]
  $('#why').textContent = explainOrder(event, botName)
  $('#replay .active').classList.remove('active')
  $('#replay tr[data-step="' + cursor + '"]').classList.add('active')
  $('#replay .controls b').textContent = pad(cursor + 1) + ' / 60'
  $('[data-action="prev"]').disabled = cursor === 0
  $('[data-action="next"]').disabled = cursor === 59
  highlight()
})

document.addEventListener('change', e => {
  if (e.target.matches('#seed,select')) {
    pause()
    players = [find($('#p0').value), find($('#p1').value)]
    log = runDuel(...players, $('#seed').value)
    seek(0)
  }
  if (e.target.id === 'slider') {
    query.set('step', cursor)
    history.replaceState(null, '', '?' + query)
  }
})

document.addEventListener('keydown', e => {
  if (!$('#seed') || e.target.matches('input,select,button') || e.ctrlKey || e.metaKey) return
  const command = {ArrowLeft: 'prev', ArrowRight: 'next', ' ': 'play', r: 'restart'}[e.key]
  if (command) {
    e.preventDefault()
    action(command)
  }
})

render()
