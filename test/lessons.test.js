import test from 'node:test'
import assert from 'node:assert/strict'
import { color, noteInk, registers, study } from '../src/music.js'
import {
  buildOctaves,
  buildChord,
  buildInterval,
  buildResolution,
  exercise,
  roots,
  question,
  qualities,
} from '../src/lessons.js'

const rgb = (hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((channel) => parseInt(channel, 16) / 255)
function luminance(hex) {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const midis = (lesson) => lesson.notes.map((n) => n.midi)
const labels = (lesson) => lesson.notes.map((n) => n.label)

test('every MIDI register has a distinct tint, monotonically increasing lightness and readable text', () => {
  for (let m = 0; m < 128; m++) {
    const a = luminance(color(m)),
      b = luminance(noteInk(m))
    assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, 'contrast at ' + m)
    if (m >= 12) assert.ok(a > luminance(color(m - 12)), 'brightness at ' + m)
  }
  for (let pc = 0; pc < 12; pc++) {
    let saturation = 1
    for (const m of [36, 48, 60, 72, 84, 96]) {
      const channels = rgb(color(m + pc))
      const next = 1 - Math.min(...channels) / Math.max(...channels)
      assert.ok(next < saturation, 'saturation at ' + (m + pc))
      saturation = next
    }
  }
  assert.deepEqual(registers([72, 60, 48, 60, 64])[0], [48, 60, 72])
  assert.deepEqual(registers([72, 60, 48, 60, 64])[4], [64])
  for (const midi of [48, 60, 72]) {
    const [r, g, b] = rgb(color(midi))
    assert.ok(r > g && r > b)
  }
})

test('octaves and semitones have the same sounding pitches as the diagram', () => {
  for (const root of roots.keys()) {
    const octave = buildOctaves(root)
    const [low, middle, high] = octave.notes
    assert.equal(middle.midi - low.midi, 12)
    assert.equal(high.midi - middle.midi, 12)
    assert.ok(Math.abs(high.hz - low.hz * 4) < 1e-6)
    for (let n = 1; n <= 12; n++) {
      const [first, second] = midis(buildInterval(root, n))
      assert.equal(second - first, n)
    }
  }
  assert.deepEqual(labels(buildInterval(0, 3)), ['C4', 'E♭4'])
  assert.deepEqual(labels(buildInterval(3, 5)), ['F4', 'B♭4'])
  assert.equal(buildInterval(0, 6).title, '증4도')
})

test('triad and seventh lesson voicings stay spelled in thirds across the seven roots', () => {
  const shapes = [
    [0, 4, 7],
    [0, 3, 7],
    [0, 3, 6],
    [0, 4, 8],
    [0, 4, 7, 11],
    [0, 4, 7, 10],
    [0, 3, 7, 10],
  ]
  for (const root of roots.keys()) {
    for (const [type, intervals] of shapes.entries()) {
      const chord = buildChord(root, type)
      assert.deepEqual(
        midis(chord).map((n) => n - chord.notes[0].midi),
        intervals,
      )
      assert.equal(chord.spans.length, chord.notes.length)
      for (const n of chord.notes) assert.doesNotMatch(n.detail, /undefined/)
    }
  }
  assert.deepEqual(labels(buildChord(3, 1)), ['F4', 'A♭4', 'C5'])
  assert.deepEqual(labels(buildChord(2, 0)), ['E4', 'G♯4', 'B4'])
  assert.deepEqual(labels(buildChord(6, 2)), ['B4', 'D5', 'F5'])
  assert.deepEqual(labels(buildChord(0, 5)), ['C4', 'E4', 'G4', 'B♭4'])
})

test('the resolution lesson preserves the demo voicings, both tonic octaves and both semitone motions', () => {
  const sample = study().chords.slice(-2)
  assert.deepEqual(
    midis(buildResolution(0)),
    sample.flatMap((chord) => [...chord.notes].reverse()),
  )
  const titles = ['G7 → C', 'A7 → D', 'B7 → E', 'C7 → F', 'D7 → G', 'E7 → A', 'F♯7 → B']
  for (const root of roots.keys()) {
    const lesson = buildResolution(root)
    assert.equal(lesson.title, titles[root])
    const pitches = midis(lesson)
    assert.deepEqual(
      pitches.slice(4).map((m, i) => m - pitches[i]),
      [5, 1, -1, 5],
    )
    assert.equal(pitches[5] - pitches[7], 12)
  }
  const audible = (action) =>
    exercise('resolution', 8, action).map((frame) => frame.indices.map((i) => midis(buildResolution(0))[i]))
  assert.deepEqual(audible('up'), [[59], [60]])
  assert.deepEqual(audible('down'), [[53], [52]])
  assert.deepEqual(audible('compare'), [
    [59, 53],
    [60, 52],
  ])
  assert.equal(exercise('chords', 3, 'hear').length, 1)
  assert.equal(exercise('chords', 3, 'compare').length, 3)
  assert.equal(exercise('octaves', 3, 'hear').length, 3)
})

test('each chord quiz changes exactly one note by one semitone and the other quizzes have reachable answers', () => {
  for (const root of roots.keys()) {
    for (const type of qualities.keys()) {
      for (const round of [0, 1]) {
        const q = question('chords', root, type, 4, round)
        const before = midis(buildChord(root, type))
        const after = midis(buildChord(root, q.target))
        assert.equal(before.length, after.length)
        assert.equal(Math.abs(before[q.answer] - after[q.answer]), 1)
        assert.equal(after.filter((n, i) => n !== before[i]).length, 1)
      }
    }
    for (let i = 0; i < 12; i++) {
      const answer = question('intervals', root, 0, i + 1, i).answer
      assert.ok(answer >= 1 && answer <= 12 && answer !== i + 1)
      assert.ok([1, 2].includes(question('resolution', root, 0, 4, i).answer))
      assert.ok([0, 1, 2].includes(question('octaves', root, 0, 4, i).answer))
    }
  }
})
