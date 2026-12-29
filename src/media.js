import { maxTime } from './rate.js'
import { BlobSource, BufferTarget, Input, MP4, Output, Mp4OutputFormat, Conversion } from 'mediabunny'

// Remux only the main audio track. Avoid decoding video frames or copying the full video on mobile.
export async function audioTrack(file, signal, progress) {
  const input = new Input({ formats: [MP4], source: new BlobSource(file) })
  let conversion
  const stop = () => conversion?.cancel()
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) throw Error('오디오 트랙이 없는 MP4예요.')
    const duration = await track.getDurationFromMetadata()
    if (duration != null && duration > maxTime) throw Error('15분 이하의 영상을 선택해 주세요.')
    signal.throwIfAborted()
    const target = new BufferTarget()
    conversion = await Conversion.init({
      input,
      output: new Output({ format: new Mp4OutputFormat(), target }),
      tracks: 'primary',
      video: { discard: true },
      copy: { mode: 'forced', shiftTolerance: Infinity },
      tags: {},
      showWarnings: false,
    })
    signal.throwIfAborted()
    if (!conversion.isValid)
      throw Error('이 영상의 소리 형식을 지원하지 않아요. AAC 오디오가 있는 MP4를 선택해 주세요.')
    signal.addEventListener('abort', stop, { once: true })
    conversion.onProgress = progress
    await conversion.execute()
    return new Blob([target.buffer], { type: 'audio/mp4' })
  } finally {
    signal.removeEventListener('abort', stop)
    input.dispose()
  }
}
