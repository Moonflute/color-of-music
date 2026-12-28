import test from 'node:test'
import assert from 'node:assert/strict'
import { chord, parseMidi, study } from '../src/music.js'
import {
  triad,
  transform,
  inspect,
  keyAt,
  estimateKey,
  analyze,
  degrees,
  voices,
  route,
} from '../src/harmony.js'
import { reading } from '../src/reading.js'
import midiPackage from '@tonejs/midi'

const major = chord([60, 64, 67])
const sample = study()
test('Tonnetz keeps octave-independent common tones and distinguishes the PLR reduction', () => {
  const data = inspect(sample, 0, 0, true)
  assert.deepEqual(data.shared, [0, 4, 7])
  assert.equal(data.path[0].op, 'R')
  assert.deepEqual(data.path[0].shared, [0, 4])
  assert.equal(data.from.label, 'C')
  assert.equal(data.to.label, 'Am')
  assert.equal(triad(chord([64, 67, 72])).label, 'C')
  assert.equal(triad(chord([60, 65, 67])), null)
})
test('Every P/L/R reflection preserves two pitches and is its own inverse', () => {
  const C = triad(major)
  assert.deepEqual(
    ['P', 'L', 'R'].map((op) => transform(C, op).to.label),
    ['Cm', 'Em', 'Am'],
  )
  for (let root = 0; root < 12; root++)
    for (const quality of ['minor', 'major']) {
      const a = triad({ root, quality })
      for (const op of ['P', 'L', 'R']) {
        const edge = transform(a, op)
        assert.equal(edge.shared.length, 2)
        assert.equal(Math.abs(edge.delta), op === 'R' ? 2 : 1)
        assert.deepEqual(transform(edge.to, op).to, a)
        assert.equal(route(a, edge.to).length, 1)
      }
      const path = route(C, a)
      assert.equal(path.at(-1)?.to.label ?? 'C', a.label)
    }
})
test('Functions respond to the selected key and distinguish secondary dominants', () => {
  assert.equal(analyze(major, 0).roman, 'I')
  assert.equal(analyze(major, 7).roman, 'IV')
  assert.equal(analyze(major, 5).role, 'D')
  assert.equal(analyze(chord([62, 66, 69, 72]), 0, chord([55, 59, 62])).roman, 'V7/V')
  assert.equal(analyze(chord([59, 62, 65, 69]), 0).roman, 'viiø7')
  assert.equal(analyze(chord([52, 56, 59, 62]), 21).roman, 'V7')
  assert.equal(analyze(chord([60, 63, 67]), 0).role, 'X')
  assert.equal(analyze(chord([62, 65]), 0).role, 'X')
  assert.deepEqual(
    degrees(5).map((d) => d.label),
    ['F', 'Gm', 'Am', 'B♭', 'C', 'Dm', 'E°'],
  )
})
test('MIDI signature changes, minor key mapping, and key estimation', () => {
  const song = {
    key: 0,
    signatures: [
      { time: 1, key: 'C', scale: 'minor' },
      { time: 4, key: 'G', scale: 'major' },
    ],
  }
  assert.equal(keyAt(song, 0), 0)
  assert.equal(keyAt(song, 1), 21)
  assert.equal(keyAt(song, 4), 7)
  assert.equal(estimateKey([60, 64, 67].map((midi) => ({ midi, duration: 1, velocity: 1 }))), 0)
})
test('MIDI retains octave doublings and separates voice entry from movement', () => {
  const midi = new midiPackage.Midi()
  const track = midi.addTrack()
  for (const midi of [48, 60, 64, 67]) track.addNote({ midi, time: 0, duration: 1 })
  const [group] = parseMidi(midi.toArray(), 'triad.mid').chords
  assert.deepEqual(group.notes, [48, 60, 64, 67])
  assert.deepEqual(group.tones, [0, 4, 7])
  const added = voices([48, 64, 67], group.notes)
  assert.deepEqual(
    added.map((r) => r.delta),
    [0, 0, null, 0],
  )
  assert.equal(added[2].b, 60)
  assert.deepEqual(voices([], []), [])
})
test('G7 resolves B3 to C4 and F3 to E3, and the last chord observes loop mode', () => {
  const cadence = inspect(sample, 6, 0, true)
  assert.equal(cadence.currentRole.roman, 'V7')
  assert.equal(cadence.nextRole.roman, 'I')
  assert.match(reading('function', cadence)[1], /해결/)
  assert.deepEqual(
    cadence.rows.filter((r) => Math.abs(r.delta) === 1),
    [
      { a: 59, b: 60, delta: 1 },
      { a: 53, b: 52, delta: -1 },
    ],
  )
  assert.equal(inspect(sample, 7, 0, false).next, null)
  assert.equal(inspect(sample, 7, 0, true).next, sample.chords[0])
})
