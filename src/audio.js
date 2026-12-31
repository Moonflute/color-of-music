// Schedule against the same clock used by the canvas. A new gain bus on
// each seek silences the previous notes, including any scheduled ahead.
export class Player {
  playing = false
  offset = 0
  speed = 1
  volume = 0.62
  loop = true
  previewId = 0

  replace(song) {
    this.pause()
    if (this.song?.media) {
      this.source?.disconnect()
      this.source = null
      this.song.media.onended = null
      this.song.media.onpause = null
    }
    this.song = song
    this.offset = 0
    if (song.media) {
      const media = song.media
      media.loop = this.loop
      media.onended = () => {
        this.playing = false
      }
      media.onpause = () => {
        if (media.paused) this.playing = false
      }
    }
  }

  get time() {
    if (this.song?.media) return this.song.media.currentTime
    return this.playing ? this.offset + (this.ctx.currentTime - this.base) * this.speed : this.offset
  }

  async unlock() {
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      this.master = ctx.createGain()
      this.master.gain.value = this.volume
      this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
      this.wave = ctx.createPeriodicWave(
        new Float32Array(9),
        Float32Array.of(0, 1, 0.39, 0.18, 0.11, 0.04, 0.025, 0.012, 0.005),
      )
    }
    await this.ctx.resume()
  }

  setVolume(value) {
    this.volume = value
    if (this.master) this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.01)
  }

  // Auditions share the instrument and volume, but have their own clock and bus.
  // In particular, transport speed and the current media file never affect tuning.
  stopPreview() {
    this.previewId++
    const bus = this.previewBus
    if (!bus) return
    this.previewBus = null
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.009)
    setTimeout(() => bus.disconnect(), 80)
  }

  preview(notes, duration = 1) {
    return this.previewSequence([{ notes, duration }])
  }

  // Schedule the entire short exercise on one clock, including any changes of chord.
  async previewSequence(frames) {
    this.stopPreview()
    const id = this.previewId
    await this.unlock()
    if (id !== this.previewId) return
    const bus = (this.previewBus = this.ctx.createGain())
    bus.connect(this.master)
    const start = this.ctx.currentTime
    let offset = 0
    for (const { notes, duration } of frames) {
      const velocity = 1.05 / Math.sqrt(notes.length)
      for (const midi of notes) this.tone(midi, velocity, start + offset, duration, bus)
      offset += duration
    }
    return { id, start }
  }

  pause() {
    if (!this.playing) return
    if (this.song.media) {
      this.song.media.pause()
      this.playing = false
      return
    }
    this.offset = this.time
    this.playing = false
    clearInterval(this.timer)
    const bus = this.bus
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.009)
    for (const osc of this.active) osc.stop(this.ctx.currentTime + 0.06)
    setTimeout(() => bus.disconnect(), 100)
  }

  seek(seconds, speed = this.speed) {
    if (this.song.media) {
      this.speed = speed
      this.song.media.playbackRate = speed
      this.song.media.currentTime = seconds
      return
    }
    const resume = this.playing
    this.pause()
    this.offset = seconds
    this.speed = speed
    if (resume) this.play()
  }

  play() {
    if (this.playing) return
    const { media } = this.song
    if (media) {
      if (!this.source) {
        this.source = this.ctx.createMediaElementSource(media)
        this.source.connect(this.master)
      }
      if (media.ended || media.currentTime >= this.song.duration) media.currentTime = 0
      media.playbackRate = this.speed
      media.preservesPitch = true
      this.playing = true
      return media.play().catch((error) => {
        if (this.song.media !== media || error.name === 'AbortError') return
        this.playing = false
        throw error
      })
    }
    if (this.offset >= this.song.duration) this.offset = 0
    this.base = this.ctx.currentTime
    this.bus = this.ctx.createGain()
    this.bus.connect(this.master)
    this.active = new Set()
    this.playing = true
    const { notes, duration } = this.song
    let i = 0
    const tick = () => {
      if (this.time >= duration) {
        this.pause()
        this.offset = this.loop ? 0 : duration
        if (this.loop) this.play()
        return
      }
      const now = this.time
      while (i < notes.length && notes[i].time <= now + 0.18 * this.speed) {
        const n = notes[i++]
        if (n.time + n.duration > now && this.active.size < 80) this.sound(n, now)
      }
    }
    this.timer = setInterval(tick, 45)
    tick()
  }

  sound(note, now) {
    const start = this.base + (Math.max(note.time, now) - this.offset) / this.speed
    const length = Math.min(20, (note.duration + note.time - Math.max(note.time, now)) / this.speed)
    const osc = this.tone(note.midi, note.velocity, start, length, this.bus)
    const active = this.active
    active.add(osc)
    osc.onended = () => active.delete(osc)
  }

  tone(midi, velocity, start, length, bus) {
    const ctx = this.ctx
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(this.wave)
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12)
    const gain = ctx.createGain()
    const peak = 0.16 * velocity
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(peak, start + Math.min(length * 0.35, 0.009))
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, peak * 0.48 * Math.exp(-length * 0.65)),
      start + length,
    )
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length + 0.24)
    osc.connect(gain).connect(bus)
    osc.start(start)
    osc.stop(start + length + 0.25)
    return osc
  }
}
