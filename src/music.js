import midiPackage from '@tonejs/midi'
import { detect } from '@tonaljs/chord-detect'

const { Midi } = midiPackage
const names = 'C C# D D# E F F# G G# A A# B'.split(' ')
export const pitch = (n) => names[n % 12].replace('#', '♯')
export const color = (n) =>
  [
    '#ff759b',
    '#fb856c',
    '#ffc261',
    '#f2e878',
    '#66efd1',
    '#50d5f9',
    '#619aff',
    '#8e88ff',
    '#c58bff',
    '#ea82ee',
    '#ffa477',
    '#ffcb78',
  ][n % 12]

function chord(notes, start, end) {
  const tones = [...new Set(notes.map((n) => n % 12))]
  const label = detect(tones.map((n) => names[n]))[0]
  return {
    start,
    end,
    tones,
    notes,
    label: label?.replaceAll('#', '♯') || (tones.length < 3 ? tones.map(pitch).join(' · ') || '—' : '…'),
  }
}

// A sequence of isolated seventh chords for comparing the three views.
export function study() {
  const voicings = [
    [48, 59, 64, 67],
    [45, 60, 64, 67],
    [41, 57, 60, 64],
    [43, 59, 62, 65],
    [40, 55, 59, 62],
    [45, 55, 60, 64],
    [38, 53, 57, 60],
    [43, 53, 59, 62],
  ]
  const chords = voicings.map((notes, i) => chord(notes, i * 3, i * 3 + 3))
  const notes = chords.flatMap((c) =>
    c.notes.map((midi) => ({
      midi,
      time: c.start,
      duration: 3,
      velocity: 0.73,
    })),
  )
  return { name: 'Chord Study No. 1', bpm: 80, duration: 24, notes, chords }
}

export function parseMidi(bytes, fileName) {
  if (bytes.byteLength > 5e6) throw Error('5MB 이하의 MIDI 파일을 골라줘.')
  const { tracks, header } = new Midi(bytes)
  const notes = tracks
    .filter((t) => !t.instrument.percussion)
    .flatMap((t) => t.notes)
    .filter((n) => n.duration > 0)
    .sort((a, b) => a.ticks - b.ticks)
  if (!notes.length) throw Error('타악기 외에 음높이가 있는 트랙이 필요해.')
  const duration = notes.reduce((end, n) => Math.max(end, n.time + n.duration), 0)
  const lastTick = notes.reduce((end, n) => Math.max(end, n.ticks + n.durationTicks), 0)
  const step = header.ppq
  if (
    !step ||
    !Number.isFinite(duration) ||
    duration > 3600 ||
    lastTick / step > 30000 ||
    notes.length > 100000
  )
    throw Error('재생하기에 너무 긴 MIDI 파일이야.')
  // Score pitch classes by sounding time per quarter note, so passing tones
  // have less influence than sustained notes. Keep the bass for inversions.
  const chords = []
  let active = [],
    cursor = 0
  for (let tick = 0; tick < lastTick; tick += step) {
    const stop = Math.min(tick + step, lastTick)
    active = active.filter((n) => n.ticks + n.durationTicks > tick)
    while (cursor < notes.length && notes[cursor].ticks < stop) active.push(notes[cursor++])
    if (active.length > 2000) throw Error('동시에 연주되는 음이 너무 많아.')
    const scores = new Map()
    for (const n of active) {
      const length = Math.min(stop, n.ticks + n.durationTicks) - Math.max(tick, n.ticks)
      const pc = n.midi % 12
      const current = scores.get(pc) || { midi: n.midi, weight: 0 }
      current.weight += length * (0.5 + n.velocity)
      current.midi = Math.min(n.midi, current.midi)
      scores.set(pc, current)
    }
    const ranked = [...scores.values()].sort((a, b) => b.weight - a.weight)
    const pitches = ranked
      .filter((p) => p.weight >= ranked[0].weight * 0.27)
      .slice(0, 6)
      .map((p) => p.midi)
      .sort((a, b) => a - b)
    const prev = chords.at(-1)
    const end = header.ticksToSeconds(stop)
    if (prev && prev.notes.join() === pitches.join()) prev.end = end
    else chords.push(chord(pitches, header.ticksToSeconds(tick), end))
  }
  const bpm = Math.round(header.tempos[0]?.bpm || 120)
  return { name: fileName.replace(/\.midi?$/i, ''), duration, notes, chords, bpm }
}

export function locate(chords, seconds) {
  let lo = 0,
    hi = chords.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (seconds >= chords[mid].end) lo = mid + 1
    else hi = mid
  }
  return lo
}
