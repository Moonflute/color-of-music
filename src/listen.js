import FFT from 'fft.js'
import { chord, pitch } from './music.js'

import { RATE } from './rate.js'

// Analyse a low-rate copy. The original recording is used only by the media player.
const size = 4096
const hop = Math.round(RATE / 8)
const hann = Float32Array.from(
  { length: size },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size),
)
const shapes = [
  ['', [0, 4, 7], 'major'],
  ['m', [0, 3, 7], 'minor'],
  ['dim', [0, 3, 6], 'dim'],
  ['7', [0, 4, 7, 10], 'major'],
  ['maj7', [0, 4, 7, 11], 'major'],
  ['m7', [0, 3, 7, 10], 'minor'],
  ['m7♭5', [0, 3, 6, 10], 'dim'],
  ['sus4', [0, 5, 7], null],
  ['sus2', [0, 2, 7], null],
]
const templates = shapes.flatMap(([suffix, intervals, quality]) =>
  Array.from({ length: 12 }, (_, root) => ({
    root,
    quality,
    label: pitch(root) + suffix,
    tones: intervals.map((i) => (root + i) % 12),
    penalty: intervals.length === 4 ? 0.046 : !quality ? 0.029 : quality === 'dim' ? 0.022 : 0,
  })),
)
// Separate note and silence states avoid forcing a full chord on monophonic passages.
const single = templates.length,
  quiet = single + 12

function extractor() {
  const fft = new FFT(size)
  const spectrum = fft.createComplexArray()
  const frame = new Float32Array(size)
  const power = new Float32Array(size / 2)
  return (pcm, center) => {
    for (let i = 0; i < size; i++) frame[i] = (pcm[center + i - size / 2] || 0) * hann[i]
    fft.realTransform(spectrum, frame)
    let peak = 0
    const last = Math.ceil((2200 * size) / RATE)
    for (let i = 1; i <= last + 1; i++) {
      const p = spectrum[i * 2] ** 2 + spectrum[i * 2 + 1] ** 2
      power[i] = p
      if (i >= 16 && p > peak) peak = p
    }
    const notes = new Float32Array(96)
    const chroma = new Float32Array(12)
    const bass = new Float32Array(12)
    // Interpolate local maxima between FFT bins before folding by octave.
    for (let i = 16; i <= last; i++) {
      const a = power[i - 1],
        b = power[i],
        c = power[i + 1]
      if (!b || b < peak * 0.001 || b <= a || b < c) continue
      const offset = (0.5 * (a - c)) / (a - 2 * b + c)
      const midi = 69 + 12 * Math.log2(((i + offset) * RATE) / (440 * size))
      const n = Math.round(midi)
      if (n < 28 || n >= notes.length) continue
      const weight = Math.sqrt(b) * (1 - 1.4 * (midi - n) ** 2)
      notes[n] = Math.max(notes[n], weight)
    }
    // Discount likely overtones, especially the fifth above the octave.
    for (let n = notes.length - 1; n >= 28; n--) {
      if (!notes[n]) continue
      const harmonic =
        0.55 * (notes[n - 12] || 0) +
        0.45 * (notes[n - 19] || 0) +
        0.25 * (notes[n - 24] || 0) +
        0.18 * (notes[n - 28] || 0)
      const strength = Math.max(notes[n] * 0.1, notes[n] - harmonic) ** 0.72
      notes[n] = strength
      chroma[n % 12] += strength * (n > 78 ? 0.5 : 1)
      if (n < 60) bass[n % 12] += (strength * (60 - n)) / 28
    }
    return { chroma, bass, notes, peak }
  }
}

function emissions(frames, i, floor) {
  const scores = new Float32Array(quiet + 1)
  if (frames[i].peak < floor) {
    scores[quiet] = 1
    return scores
  }
  const v = new Float32Array(12),
    low = new Float32Array(12)
  for (let j = Math.max(0, i - 1); j <= Math.min(frames.length - 1, i + 1); j++) {
    const weight = i === j ? 2 : 1
    for (let k = 0; k < 12; k++) {
      v[k] += frames[j].chroma[k] * weight
      low[k] += frames[j].bass[k] * weight
    }
  }
  const norm = Math.hypot(...v) || 1
  const maxBass = Math.max(...low) || 1
  for (let k = 0; k < 12; k++) {
    v[k] /= norm
    scores[single + k] = v[k] - 0.04
  }
  for (let k = 0; k < templates.length; k++) {
    const { root, tones, penalty } = templates[k]
    let similarity = 0,
      weakest = 1
    for (const n of tones) {
      similarity += v[n]
      weakest = Math.min(weakest, v[n])
    }
    scores[k] =
      similarity / Math.sqrt(tones.length) +
      (0.064 * low[root]) / maxBass +
      0.048 * v[root] -
      penalty -
      Math.max(0, 0.19 - weakest) * 0.65
  }
  // Noise without a pitch centre should not be labelled as a chord.
  scores[quiet] = 0.67
  return scores
}

// Viterbi with one change cost: compare staying put to the best preceding state.
function decode(frames, floor) {
  const back = []
  let best = 0
  let previous = new Float32Array(quiet + 1)
  for (let i = 0; i < frames.length; i++) {
    const values = emissions(frames, i, floor)
    const change = previous[best] - 0.29
    const parent = new Uint8Array(quiet + 1)
    let winner = 0
    for (let k = 0; k < values.length; k++) {
      parent[k] = previous[k] >= change ? k : best
      values[k] += Math.max(previous[k], change)
      if (values[k] > values[winner]) winner = k
    }
    back.push(parent)
    previous = values
    best = winner
  }
  const states = new Uint8Array(frames.length)
  for (let i = states.length - 1; i >= 0; i--) {
    states[i] = best
    best = back[i][best]
  }
  return states
}

export function listen(pcm, duration, progress = () => {}) {
  const extract = extractor()
  const frames = []
  let max = 0
  for (let offset = 0; offset < pcm.length; offset += hop) {
    const frame = extract(pcm, Math.min(offset + Math.floor(hop / 2), pcm.length - 1))
    frames.push(frame)
    max = Math.max(max, frame.peak)
    if (frames.length % 32 === 0) progress((offset / pcm.length) * 0.9)
  }
  const states = decode(frames, Math.max(0.0001, max * 0.00012))
  const chords = [],
    notes = []
  for (let i = 0; i < states.length; ) {
    const state = states[i]
    let j = i + 1
    while (j < states.length && states[j] === state) j++
    const start = duration * ((i * hop) / pcm.length)
    const end = duration * Math.min(1, (j * hop) / pcm.length)
    const strength = new Float32Array(96)
    for (let f = i; f < j; f++) for (let n = 28; n < 96; n++) strength[n] += frames[f].notes[n]
    const model = templates[state]
    const tones = model?.tones ?? (state === quiet ? [] : [state - single])
    const pitches = tones
      .map((t) => {
        let midi = t + 48
        for (let n = t; n < 96; n += 12) if (strength[n] > strength[midi]) midi = n
        return midi
      })
      .sort((a, b) => a - b)
    // Use measured registers for voice estimates and the template root for the chord.
    chords.push(model ? { ...model, start, end, notes: pitches } : chord(pitches, start, end))
    for (const midi of pitches) notes.push({ midi, time: start, duration: end - start, velocity: 1 })
    i = j
  }
  if (!notes.length) throw Error('음높이를 찾지 못했어요. 음악이 들리는 파일을 선택해 주세요.')
  progress(1)
  return { chords, notes }
}
