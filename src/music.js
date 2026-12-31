import midiPackage from '@tonejs/midi'
import { detect } from '@tonaljs/chord-detect'

const { Midi } = midiPackage
const names = 'C C# D D# E F F# G G# A A# B'.split(' ')
const displayNames = 'C C♯ D E♭ E F F♯ G A♭ A B♭ B'.split(' ')
export const pitch = (n) => displayNames[n % 12]
const displayChord = (label) =>
  label
    ?.replace(/M(?=\/|$)/, '')
    .replace(/(^|\/)([A-G]#?)/g, (_, slash, root) => slash + pitch(names.indexOf(root)))
    .replaceAll('#', '♯')

// Fixed-do hues at C4–B4. Accidentals bridge adjacent colours.
const palette = [
  '#ff555b', // C · 도
  '#ff7d4b',
  '#ffa13f', // D · 레
  '#ffc34c',
  '#ffda44', // E · 미
  '#39d57a', // F · 파
  '#42d4ce',
  '#37a2ff', // G · 솔
  '#6c88fa',
  '#535cc7', // A · 라
  '#9879f2',
  '#c576ff', // B · 시
]

// Keep hue fixed, deepen the bass and tint successive octaves towards white.
// Cache hex strings because the canvas appends alpha and repaints during playback.
function swatch(midi) {
  const rgb = palette[midi % 12]
    .slice(1)
    .match(/../g)
    .map((hex) => parseInt(hex, 16))
  const steps = Math.floor(midi / 12) - 5
  const max = Math.max(...rgb)
  const removeGray = Math.min(...rgb) * (1 - 0.32 ** Math.max(0, -steps))
  const channels = rgb.map((c) => {
    if (steps >= 0) return Math.round(255 - (255 - c) * 0.53 ** steps)
    const saturated = (c - removeGray) / (max - removeGray)
    return Math.round(saturated * max * 0.87 ** -steps)
  })
  const linear = channels.map((c) => (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4))
  const luma = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  return {
    fill: '#' + channels.map((c) => c.toString(16).padStart(2, '0')).join(''),
    ink: luma > 0.18 ? '#080912' : '#ffffff',
  }
}
const swatches = Array.from({ length: 128 }, (_, midi) => swatch(midi))
export const color = (midi) => swatches[midi].fill
export const noteInk = (midi) => swatches[midi].ink

// The lattice has one vertex per pitch class. Keep its actual registers for drawing.
export function registers(notes) {
  const byPitch = Array.from({ length: 12 }, () => [])
  for (const midi of new Set(notes)) byPitch[midi % 12].push(midi)
  return byPitch.map((group) => group.sort((a, b) => a - b))
}

export function chord(notes, start = 0, end = 1) {
  const tones = [...new Set(notes.map((n) => n % 12))]
  const label = detect(tones.map((n) => names[n]))[0]
  const root = names.indexOf(label?.match(/^[A-G]#?/)?.[0])
  const contains = (interval) => tones.includes((root + interval) % 12)
  const quality =
    root < 0
      ? null
      : contains(7) && contains(4)
        ? 'major'
        : contains(7) && contains(3)
          ? 'minor'
          : contains(6) && contains(3)
            ? 'dim'
            : null
  return {
    root,
    quality,
    start,
    end,
    tones,
    notes,
    label: displayChord(label) || (tones.length < 3 ? tones.map(pitch).join(' · ') || '—' : '…'),
  }
}

// The resolution lesson uses exactly the final two voicings of this exercise.
export const cadence = [
  [43, 53, 59, 62],
  [48, 52, 60, 67],
]

export function study() {
  const voicings = [
    [48, 59, 64, 67],
    [45, 60, 64, 67],
    [41, 57, 60, 64],
    [43, 59, 62, 65],
    [40, 55, 59, 62],
    [38, 53, 57, 60],
    ...cadence,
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
  return { key: 0, name: 'Chord Study No. 1', bpm: 80, duration: 24, notes, chords }
}

export function parseMidi(bytes, fileName, signatures) {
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
    // Retain octave doublings for the voice view without duplicating pitch classes in analysis.
    const doubled = [
      ...new Set(
        active
          .filter(
            (n) =>
              Math.min(stop, n.ticks + n.durationTicks) - Math.max(tick, n.ticks) >= (stop - tick) * 0.5 &&
              pitches.some((p) => p % 12 === n.midi % 12) &&
              !pitches.includes(n.midi),
          )
          .map((n) => n.midi),
      ),
    ]
    pitches.push(...doubled.slice(0, 8 - pitches.length))
    pitches.sort((a, b) => a - b)
    const prev = chords.at(-1)
    const end = header.ticksToSeconds(stop)
    if (prev && prev.notes.join() === pitches.join()) prev.end = end
    else chords.push(chord(pitches, header.ticksToSeconds(tick), end))
  }
  const bpm = Math.round(header.tempos[0]?.bpm || 120)
  return {
    signatures: (signatures ?? header.keySignatures).map((s) => ({
      ...s,
      time: header.ticksToSeconds(s.ticks),
    })),
    name: fileName.replace(/\.midi?$/i, ''),
    duration,
    notes,
    chords,
    bpm,
  }
}

export function locate(chords, seconds) {
  let lo = 0,
    hi = chords.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    // HTMLMediaElement may truncate a seek position to whole microseconds.
    if (seconds + 1e-6 >= chords[mid].end) lo = mid + 1
    else hi = mid
  }
  return lo
}
