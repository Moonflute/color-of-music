import { RATE, maxTime } from './rate.js'
import { parseMidi } from './music.js'
import { parseTab } from './tab.js'

const MiB = 1024 * 1024

function work(worker, data, transfer, signal, progress) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => finish(reject, Error('처리 시간이 너무 길어요. 짧은 구간으로 다시 시도해 주세요.')),
      90000,
    )
    function finish(done, value) {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
      worker.terminate()
      done(value)
    }
    const stop = () => finish(reject, signal.reason)
    signal.addEventListener('abort', stop, { once: true })
    worker.onerror = () =>
      finish(reject, Error('분석기를 실행하지 못했어요. 새로고침 후 다시 시도해 주세요.'))
    worker.onmessage = ({ data }) => {
      if (data.error) finish(reject, Error(data.error))
      else if (data.result) finish(resolve, data.result)
      else progress(data.progress)
    }
    worker.postMessage(data, transfer)
  })
}

function metadata(media, signal) {
  return new Promise((resolve, reject) => {
    const fail = () =>
      done(
        reject,
        Error('이 브라우저에서 재생할 수 없는 소리 형식이에요. MP3나 AAC 오디오인지 확인해 주세요.'),
      )
    const timer = setTimeout(fail, 20000)
    function done(callback, value) {
      clearTimeout(timer)
      media.onloadedmetadata = media.onerror = null
      signal.removeEventListener('abort', fail)
      callback(value)
    }
    signal.addEventListener('abort', fail, { once: true })
    media.onerror = fail
    media.onloadedmetadata = () => done(resolve, media.duration)
    media.load()
  })
}

export function release(media) {
  if (!media) return
  media.pause()
  URL.revokeObjectURL(media.src)
  media.removeAttribute('src')
  media.load()
}

async function recording(file, ext, signal, status) {
  let blob = file
  if (ext === 'mp4' || ext === 'm4a') {
    if (file.size > 512 * MiB) throw Error('MP4와 M4A는 512MB 이하로 선택해 주세요.')
    status('오디오 트랙 분리 중')
    const { audioTrack } = await import('./media.js')
    signal.throwIfAborted()
    blob = await audioTrack(file, signal, (v) => status('오디오 트랙 분리 중', v * 0.15))
  }
  signal.throwIfAborted()
  if (blob.size > 100 * MiB) throw Error('오디오 트랙은 100MB까지 분석할 수 있어요.')
  const media = new Audio()
  media.preload = 'metadata'
  media.src = URL.createObjectURL(blob)
  try {
    status('소리 읽는 중')
    const metadataTime = await metadata(media, signal)
    if (!Number.isFinite(metadataTime) || metadataTime <= 0 || metadataTime > maxTime)
      throw Error('15분 이하의 음원이나 영상을 선택해 주세요.')
    const bytes = await blob.arrayBuffer()
    signal.throwIfAborted()
    const context = new OfflineAudioContext(1, 1, RATE)
    const buffer = await context.decodeAudioData(bytes)
    signal.throwIfAborted()
    const duration = buffer.duration
    if (duration > maxTime) throw Error('15분 이하의 오디오만 분석할 수 있어요.')
    const samples = new Float32Array(buffer.length)
    const channels = buffer.numberOfChannels
    for (let i = 0; i < channels; i++) {
      const channel = buffer.getChannelData(i)
      for (let n = 0; n < samples.length; n++) samples[n] += channel[n] / channels
    }
    status('코드와 조성 분석 중', 0.18)
    const result = await work(
      new Worker(new URL('./listen.worker.js', import.meta.url), { type: 'module' }),
      { samples, duration },
      [samples.buffer],
      signal,
      (v) => status('코드와 조성 분석 중', 0.18 + v * 0.82),
    )
    signal.throwIfAborted()
    return { ...result, media, duration, format: ext.toUpperCase(), signatures: [] }
  } catch (error) {
    release(media)
    throw error
  }
}

export async function readFile(file, signal, status) {
  const ext = file.name.split('.').pop().toLowerCase()
  const name = file.name.replace(/\.[^.]+$/, '')
  if (!file.size) throw Error('빈 파일이에요.')
  if (['mp3', 'mp4', 'm4a', 'wav'].includes(ext))
    return { ...(await recording(file, ext, signal, status)), name }
  if (['png', 'jpeg', 'jpg', 'pdf', 'heic'].includes(ext))
    throw Error(
      '사진과 PDF는 아직 인식하지 못해요. 음표 정보가 있는 MusicXML이나 Guitar Pro 파일을 선택해 주세요.',
    )
  if (!/^(midi?|musicxml|xml|mxl|gp[345x]?|txt|tab)$/.test(ext))
    throw Error('MP3, MP4, MIDI, MusicXML, Guitar Pro 또는 6줄 탭 파일을 선택해 주세요.')
  if (file.size > 10 * MiB) throw Error('10MB 이하의 악보 파일을 선택해 주세요.')
  status('악보 읽는 중')
  if ((ext === 'txt' || ext === 'tab') && file.size > MiB)
    throw Error('텍스트 탭은 1MB 이하로 선택해 주세요.')
  if (ext === 'txt' || ext === 'tab') return { ...parseTab(await file.text()), name }
  let bytes = await file.arrayBuffer()
  signal.throwIfAborted()
  const midi = ext === 'mid' || ext === 'midi'
  let signatures
  if (!midi) {
    const score = await work(
      new Worker(new URL('./score.worker.js', import.meta.url), { type: 'module' }),
      bytes,
      [bytes],
      signal,
    )
    bytes = score.bytes
    signatures = score.signatures
  }
  status('화음 분석 중')
  return {
    ...parseMidi(bytes, file.name, signatures),
    name,
    format: midi ? 'MIDI' : ext.startsWith('gp') ? 'Guitar Pro' : 'MusicXML',
  }
}
