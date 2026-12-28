import test from 'node:test'
import assert from 'node:assert/strict'
import midiPackage from '@tonejs/midi'
import { study, locate, parseMidi } from '../src/music.js'

test('locate chords on boundaries, including the end of the timeline', () => {
  const { chords, duration } = study()
  assert.equal(locate(chords, 0), 0)
  assert.equal(locate(chords, 2.99), 0)
  assert.equal(locate(chords, 3), 1)
  assert.equal(locate(chords, duration), chords.length - 1)
  assert.equal(chords[0].label, 'Cmaj7')
  assert.equal(chords[1].label, 'Am7')
})

test('combine repeated beats, honor tempo changes, and keep silence', () => {
  const midi = new midiPackage.Midi()
  const ppq = midi.header.ppq
  midi.header.tempos = [
    { ticks: 0, bpm: 120 },
    { ticks: 2 * ppq, bpm: 60 },
  ]
  midi.header.update()
  const track = midi.addTrack()
  for (const n of [60, 64, 67]) {
    track.addNote({ midi: n, ticks: 0, durationTicks: 2 * ppq })
    track.addNote({ midi: n, ticks: 3 * ppq, durationTicks: ppq })
  }
  const drum = midi.addTrack()
  drum.channel = 9
  drum.addNote({ midi: 38, ticks: 0, durationTicks: 4 * ppq })
  const song = parseMidi(midi.toArray(), 'test.MID')
  assert.equal(song.name, 'test')
  assert.equal(song.duration, 3)
  assert.deepEqual(
    song.chords.map((c) => c.start),
    [0, 1, 2],
  )
  assert.deepEqual(song.chords[0].tones, [0, 4, 7])
  assert.deepEqual(song.chords[1].tones, [])
  assert.equal(song.notes.length, 6)
})

test('reject a file with no playable notes', () => {
  assert.throws(() => parseMidi(new midiPackage.Midi().toArray(), 'empty.mid'), /트랙/)
})
