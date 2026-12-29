import { importer, midi } from '@coderline/alphatab/core'

// Use the notation playback engine for repeats, tuning, ties and tempo changes.
// We only exchange MIDI events with the app; no score assets or SoundFont are needed.
export function scoreMidi(bytes) {
  const score = importer.ScoreLoader.loadScoreFromBytes(bytes)
  if (!score.tracks.length || !score.masterBars.length) throw Error('빈 악보예요.')
  if (score.masterBars.length > 6000 || score.tracks.length > 96)
    throw Error('악보가 너무 커요. 한 곡이나 일부 파트만 선택해 주세요.')
  const file = new midi.MidiFile()
  const handler = new midi.AlphaSynthMidiFileHandler(file, true)
  const generator = new midi.MidiFileGenerator(score, null, handler)
  generator.applyTranspositionPitches = true
  generator.generate()
  // alphaTab's SMF export omits key signatures. Use the playback order (including repeats).
  const keys = 'Cb Gb Db Ab Eb Bb F C G D A E B F# C#'.split(' ')
  const signatures = []
  for (const bar of generator.tickLookup.masterBars) {
    const key = keys[bar.masterBar.keySignature + 7]
    const scale = bar.masterBar.keySignatureType === 1 ? 'minor' : 'major'
    const last = signatures.at(-1)
    if (key && (key !== last?.key || scale !== last.scale))
      signatures.push({ key, scale, ticks: bar.start })
  }
  return { bytes: file.toBinary(), signatures }
}
