import { chord } from './music.js'

const tuning = [64, 59, 55, 50, 45, 40]
const labels = 'EBGDAE'
// Standard six-string ASCII tab. Columns supply approximate timing only.
export function parseTab(text) {
  const stacks = []
  let rows = []
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Ga-g]?[#b]?)\s*\|?([-0-9|xXhHpPbBrR~/\\.()^ <>]+?)\s*$/)
    if (!match || !match[2].includes('-')) {
      rows = []
      continue
    }
    rows.push({ label: match[1].toUpperCase(), frets: match[2] })
    if (rows.length !== 6) continue
    if (rows.some((row, i) => row.label && row.label !== labels[i]))
      throw Error('표준 튜닝의 6줄 탭을 선택해 주세요. 맨 위부터 E B G D A E 순서예요.')
    const events = new Map()
    for (const [string, row] of rows.entries()) {
      for (const m of row.frets.matchAll(/\d+/g)) {
        const fret = Number(m[0])
        if (fret > 30) throw Error('프렛 번호를 확인해 주세요. 0~30을 지원해요.')
        if (!events.has(m.index)) events.set(m.index, [])
        events.get(m.index).push(tuning[string] + fret)
      }
    }
    const columns = [...events.keys()].sort((a, b) => a - b)
    for (const [i, x] of columns.entries())
      stacks.push({
        pitches: events.get(x).sort((a, b) => a - b),
        length: Math.min(16, (columns[i + 1] ?? x + 4) - x),
      })
    rows = []
  }
  if (!stacks.length)
    throw Error(
      '6줄 탭을 찾지 못했어요. 줄마다 하이픈과 프렛 번호가 있는 TXT 또는 TAB 파일을 선택해 주세요.',
    )
  if (stacks.length > 10000) throw Error('탭이 너무 길어요. 구간을 나눠 주세요.')
  const notes = [],
    chords = []
  let time = 0
  for (const { pitches, length } of stacks) {
    const duration = length * 0.15
    chords.push(chord(pitches, time, time + duration))
    for (const midi of pitches) notes.push({ midi, time, duration, velocity: 0.75 })
    time += duration
  }
  return { notes, chords, duration: time, format: 'TAB · 리듬 추정', bpm: 100, signatures: [] }
}
