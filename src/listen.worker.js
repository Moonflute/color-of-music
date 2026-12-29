import { listen } from './listen.js'

self.onmessage = ({ data }) => {
  try {
    const result = listen(data.samples, data.duration, (progress) => self.postMessage({ progress }))
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
