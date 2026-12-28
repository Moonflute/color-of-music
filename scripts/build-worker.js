import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => './' + relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort()
const worker = readFileSync('src/sw.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const file of files) hash.update(file).update(readFileSync('dist/' + file))
writeFileSync('dist/sw.js', [
  'const VERSION = "' + hash.digest('hex').slice(0, 16) + '"',
  'const FILES = ' + JSON.stringify(files),
  worker
].join('\n'))
