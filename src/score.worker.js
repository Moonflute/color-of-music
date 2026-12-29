import { scoreMidi } from './score.js'

self.onmessage = ({ data }) => {
  try {
    const result = scoreMidi(new Uint8Array(data))
    self.postMessage({ result }, [result.bytes.buffer])
  } catch (error) {
    self.postMessage({
      error: /[가-힣]/.test(error.message)
        ? error.message
        : '악보를 읽을 수 없어요. 음표가 있는 MusicXML 또는 Guitar Pro 파일을 확인해 주세요.',
    })
  }
}
