import {hashDuelLog, runDuel} from './duel-engine.js'
import {bots, TAKTIK_V1} from './reference-bots.js'

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2)
}

export function verifyDuelLog(log) {
  if (log?.version !== 1 || log.bots?.length !== 2 || !Array.isArray(log.bots)
    || typeof log.seed !== 'string') throw Error('Expected a version 1 duel with two bots and a seed.')
  if (hashDuelLog(log) !== log.hash) throw Error('Hash mismatch. Check the pasted log.')
  const players = log.bots.map(id => [...bots, TAKTIK_V1].find(b => b.id === id))
  if (players.includes(undefined)) throw Error('Unknown bot. Register both strategies first.')
  const replay = runDuel(...players, log.seed)
  if (replay.hash !== log.hash) throw Error('Rerun mismatch. Check strategy versions and results.')
  return true
}

export function importDuelLogJson(text) {
  let log
  try {
    log = JSON.parse(text)
  } catch {
    throw Error('Invalid JSON. Paste the complete duel log.')
  }
  verifyDuelLog(log)
  return log
}
