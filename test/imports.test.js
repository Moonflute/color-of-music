import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { importer, exporter } from '@coderline/alphatab/core'
import { parseMidi, locate } from '../src/music.js'
import { scoreMidi } from '../src/score.js'
import { parseTab } from '../src/tab.js'
import { listen } from '../src/listen.js'
import { RATE } from '../src/rate.js'

// Isolated stationary tones, including upper partials.
function tones(notes, seconds = 1) {
  return Float32Array.from({ length: seconds * RATE }, (_, i) =>
    notes.reduce((sum, n) => {
      const phase = (i / RATE) * 2 * Math.PI * 440 * 2 ** ((n - 69) / 12)
      return sum + 0.05 * (Math.sin(phase) + 0.45 * Math.sin(phase * 2) + 0.25 * Math.sin(phase * 3))
    }, 0),
  )
}

test('recording analysis recognises triads and sevenths without mistaking overtones for notes', () => {
  for (const [pitches, label] of [
    [[60, 64, 67], 'C'],
    [[45, 52, 57, 60, 64], 'Am'],
    [[43, 47, 50, 53], 'G7'],
    [[48, 59, 64, 67], 'Cmaj7'],
  ]) {
    const { chords } = listen(tones(pitches), 1)
    assert.deepEqual(
      chords.map((c) => c.label),
      [label],
    )
  }
  assert.deepEqual(listen(tones([60]), 1).chords[0].tones, [0])
  assert.throws(() => listen(tones([]), 1), /음높이/)
})

test('decoded audio and estimated chords share a continuous seek timeline', () => {
  const pcm = new Float32Array(RATE * 4)
  pcm.set(tones([60, 64, 67], 2))
  pcm.set(tones([53, 57, 60], 2), 2 * RATE)
  const { chords } = listen(pcm, 4)
  assert.deepEqual(
    chords.map((c) => c.label),
    ['C', 'F'],
  )
  assert.equal(chords[0].start, 0)
  assert.equal(chords[0].end, chords[1].start)
  assert.equal(chords[1].end, 4)
  assert.ok(Math.abs(chords[1].start - 2) < 0.13)
  assert.equal(locate(chords, Math.floor(chords[1].start * 1e6) / 1e6), 1)
})

test('ASCII tab preserves simultaneous frets, string numbers, multi-digit frets and blocks', () => {
  const tab = [
    'e|--0---12--|',
    'B|--1-------|',
    'G|--0-------|',
    'D|--2-------|',
    'A|--3-------|',
    'E|----------|',
  ].join('\n')
  const song = parseTab(tab + '\n\n' + tab)
  assert.equal(song.chords[0].label, 'C')
  assert.deepEqual(song.chords[0].notes, [48, 52, 55, 60, 64])
  assert.deepEqual(song.chords[1].notes, [76])
  assert.equal(song.chords.length, 4)
  assert.throws(() => parseTab('not a tab'), /6줄/)
  assert.throws(() => parseTab(tab.replace('E|', 'D|')), /튜닝/)
})

test('MusicXML and Guitar Pro playback preserve polyphony, tempo, and key signature', () => {
  const xml = readFileSync(new URL('./example.musicxml', import.meta.url))
  const gp = new exporter.Gp7Exporter().export(importer.ScoreLoader.loadScoreFromBytes(xml))
  for (const input of [xml, gp]) {
    const { bytes, signatures } = scoreMidi(input)
    const song = parseMidi(bytes, 'score', signatures)
    assert.equal(song.bpm, 90)
    assert.equal(song.signatures[0].key, 'C')
    assert.deepEqual(
      song.chords.map((c) => c.label),
      ['C', 'F'],
    )
    assert.deepEqual(song.chords[0].notes, [60, 64, 67])
    assert.ok(Math.abs(song.duration - 8 / 3) < 0.01)
  }
})
