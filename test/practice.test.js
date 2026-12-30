import test from 'node:test'
import assert from 'node:assert/strict'
import { pick, scale, selection } from '../src/practice.js'

test('the fixed-do guide distinguishes the two Cs and marks only E–F and B–C as half steps', () => {
  assert.deepEqual(scale, [60, 62, 64, 65, 67, 69, 71, 72])
  const steps = scale.map((midi) => selection([midi]))
  assert.deepEqual(
    steps.map(({ to }) => to),
    [...scale.slice(1), undefined],
  )
  assert.deepEqual(
    steps.filter((s) => s.detail.includes('반음')).map((s) => s.answer),
    ['미', '시'],
  )
  assert.deepEqual(steps[0].tones, steps[7].tones)
  assert.equal(steps[0].meaning, 'C4')
  assert.equal(steps[7].meaning, 'C5')
  assert.equal(selection([61]).to, undefined)
})

test('single mode retriggers and stack mode toggles individual pitches, keeping octave doublings', () => {
  assert.deepEqual(pick([60], 60, false), [60])
  assert.deepEqual(pick([60], 64, false), [64])
  let notes = []
  for (const midi of [67, 60, 64, 72]) notes = pick(notes, midi, true)
  assert.deepEqual(notes, [60, 64, 67, 72])
  assert.equal(selection(notes).answer, 'C')
  assert.deepEqual(selection(notes).tones, [0, 4, 7])
  notes = pick(notes, 60, true)
  assert.match(selection(notes).detail, /C\/E/)
  assert.equal(selection(pick([60], 60, true)), null)
})

test('intervals, chord symbols and bass notes describe the actual voicing', () => {
  assert.equal(selection([60, 64]).answer, '장3도')
  assert.equal(selection([60, 67]).answer, '완전5도')
  assert.equal(selection([60, 72]).answer, '옥타브')
  assert.equal(selection([60, 64, 67]).meaning, '장3화음')
  assert.equal(selection([60, 63, 67]).answer, 'Cm')
  assert.equal(selection([60, 64, 67, 71]).answer, 'Cmaj7')
  assert.equal(selection([62, 65, 67, 71]).answer, 'G7')
  const minor = selection([60, 64, 69])
  assert.equal(minor.answer, 'Am')
  assert.match(minor.detail, /Am\/C/)
  assert.equal(selection([60, 62, 64]).answer, '코드 미확정')
})
