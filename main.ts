import {cpSync, mkdirSync, writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildDossier} from './vendor/makefun-game.ts'

const root = fileURLToPath(new URL('.', import.meta.url))
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output')
const caps = {
  text_max_bytes: 163840,
  screenshots: {max: 4, max_bytes: 262144},
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000
}

mkdirSync(output, {recursive: true})
for (const folder of ['game', 'screenshots']) {
  cpSync(resolve(root, folder), resolve(output, folder), {recursive: true})
}
const dossier = buildDossier(output, caps)
writeFileSync(resolve(output, 'dossier.json'), dossier)
console.log('BotArena packaged in', output, '· dossier bytes', dossier.byteLength)
