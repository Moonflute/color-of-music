import { pitch, color, locate } from './music.js'

const tau = Math.PI * 2
const { sin, cos } = Math
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (t) => t * t * (3 - 2 * t)
const mod = (n) => ((n % 12) + 12) % 12
let seed = 731
function random() {
  seed = Math.imul(48271, seed) >>> 0
  return seed / 4294967296
}
const stars = Array.from({ length: 1700 }, () => [random(), random(), random(), random()])
// Fixed anchors let shared tones stay in place during a chord change.
const anchors = [
  [-0.91, 0.09],
  [-0.68, -0.61],
  [0.69, -0.81],
  [-0.38, 0.71],
  [-0.12, -0.85],
  [-0.69, 0.45],
  [0.51, 0.57],
  [0.84, -0.18],
  [-0.99, -0.32],
  [0.29, 0.83],
  [0.32, -0.61],
  [0.03, 0.9],
]

export function createScene(canvas) {
  const ctx = canvas.getContext('2d')
  let w, h, x0, y0, r, small, light, labels, phase, background
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2)
    w = canvas.clientWidth
    h = canvas.clientHeight
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    small = w < 700
    x0 = w / 2
    y0 = h * (small ? 0.58 : 0.52)
    r = Math.min(w * (small ? 0.39 : 0.25), h * (small ? 0.31 : 0.36))
    background = document.createElement('canvas')
    background.width = canvas.width
    background.height = canvas.height
    const bg = background.getContext('2d')
    bg.scale(ratio, ratio)
    const haze = bg.createRadialGradient(x0, y0, 0, x0, y0, 0.66 * w)
    haze.addColorStop(0, '#14162f')
    haze.addColorStop(0.55, '#0a0c1b')
    haze.addColorStop(1, '#070811')
    bg.fillStyle = haze
    bg.fillRect(0, 0, w, h)
    for (const [a, b, z, q] of stars) {
      bg.fillStyle = 'rgba(185,203,255,' + (0.1 + z ** 4 * 0.64) + ')'
      bg.beginPath()
      bg.arc(w * a, h * b, 0.23 + 0.87 * q ** 4, 0, tau)
      bg.fill()
    }
  }

  function disk(x, y, n, c) {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x, y, n, 0, tau)
    ctx.fill()
  }

  function glow(x, y, n, c, strength) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, n)
    g.addColorStop(0, c)
    g.addColorStop(0.3, c + '80')
    g.addColorStop(1, c + '00')
    ctx.save()
    ctx.globalAlpha *= strength * light
    disk(x, y, n, g)
    ctx.restore()
  }

  function ring(x, y, rx, ry, rotation, c, lineWidth = 1) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, rotation, 0, tau)
    ctx.strokeStyle = c
    ctx.lineWidth = lineWidth
    ctx.stroke()
  }

  function line(x, y, a, b, c, thickness = 1) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(a, b)
    ctx.strokeStyle = c
    ctx.lineWidth = thickness
    ctx.stroke()
  }

  function text(s, x, y, c, size = 14, weight = 600) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = weight + ' ' + size + 'px "Manrope Variable",sans-serif'
    ctx.fillStyle = c
    ctx.fillText(s, x, y)
  }

  function orb(x, y, n, scale = 1, inside = false) {
    const c = color(n)
    const radius = (small ? 8 : 11) * scale
    if (inside) {
      glow(x, y, 45, c, 0.5)
      disk(x, y, small ? 9 : 12, c)
      if (labels) text(pitch(n), x, y, '#0a0b19', small ? 10 : 13, 800)
      return
    }
    glow(x, y, radius * 9, c, 0.32)
    glow(x, y, radius * 3, c, 0.62)
    ring(x, y, radius * 1.72, radius * 1.72, 0, c + '77', 0.85)
    disk(x, y, radius, c)
    disk(x, y, radius * 0.72, '#ffffffbb')
    disk(x - radius * 0.14, y - radius * 0.16, radius * 0.44, '#fff')
    if (labels) {
      ctx.shadowColor = '#000'
      ctx.shadowBlur = 6
      text(pitch(n), x, y + (y > y0 ? 1 : -1) * (radius * 1.75 + 15), '#fff', small ? 14 : 17, 700)
      ctx.shadowBlur = 0
    }
  }

  function anchor(n) {
    const [a, b] = anchors[n]
    return [
      x0 + r * ((small ? 1.05 : 1.31) * a + 0.04 * sin(phase * 0.35 + n)),
      y0 + r * (b + 0.043 * cos(phase * 0.46 + n)),
    ]
  }

  // A bundle of filaments converges at the location of its pitch class.
  function filament(x, y, n) {
    const c = color(n)
    const s = sin(n * 7.38 + phase * 0.24)
    const tilt = n % 2 ? -1 : 1
    const waves = (u, k) => {
      const v = (u - x) / w
      const theta = v * 9 + phase * 0.27 + n * 2
      const envelope = Math.min(1, Math.abs(v * 3.25))
      return (
        y +
        (y0 - y) * envelope * 0.92 +
        r *
          ((sin(theta) + s * 0.32) * envelope * 0.59 +
            tilt * sin(v * 6) * 0.26 +
            k * (0.1 + envelope * 0.28) * sin(v * 10) * cos(theta * 0.45 + k * 1.4))
      )
    }
    const path = (k, width, opacity) => {
      ctx.globalAlpha = opacity
      ctx.beginPath()
      for (let i = 0; i <= 140; i++) {
        const u = (w * i) / 140
        ctx.lineTo(u, waves(u, k))
      }
      ctx.strokeStyle = c
      ctx.lineWidth = width
      ctx.stroke()
    }
    ctx.save()
    for (let j = -4; j <= 4; j++) path(j / 5, r * 0.17, 0.012 * light)
    for (let j = -22; j <= 22; j++)
      path(j / 22, j === 0 ? 1.55 : 0.6, j === 0 ? 0.76 : 0.13 + 0.12 * cos(j * 2))
    for (let i = 0; i < 410; i++) {
      const [a, b, z, q] = stars[i + n * 91]
      const u = w * ((a + phase * (0.007 + q * 0.01)) % 1)
      const v = waves(u, 2 * b - 1) + (z - 0.5) * r * (0.09 + q ** 5 * 0.68)
      ctx.globalAlpha = 0.26 + q * 0.6
      disk(u, v, 0.3 + q ** 7 * 1.35, b > 0.78 ? '#fff' : c)
    }
    ctx.restore()
  }

  function constellation(ch, prev, progress) {
    const nodes = ch.tones
      .map((n) => {
        let [x, y] = anchor(n)
        if (prev && !prev.tones.includes(n) && progress < 1) {
          const lost = prev.tones.filter((p) => !ch.tones.includes(p))
          if (lost.length) {
            const dist = (p) => Math.min(mod(n - p), mod(p - n))
            const [px, py] = anchor(lost.sort((a, b) => dist(a) - dist(b))[0])
            x = lerp(px, x, progress)
            y = lerp(py, y, progress)
          }
        }
        return { x, y, n, angle: Math.atan2(y - y0, x - x0) }
      })
      .sort((a, b) => a.angle - b.angle)
    ctx.globalCompositeOperation = 'lighter'
    for (const { x, y, n } of nodes) {
      glow(x, y, r * 1.18, color(n), 0.15)
      filament(x, y, n)
    }
    ctx.globalCompositeOperation = 'source-over'
    ring(x0, y0, 1.24 * r, 1.24 * r, 0, '#d4d8ff1c')
    ctx.setLineDash([1, 6])
    ring(x0, y0, 1.31 * r, 1.31 * r, 0, '#d4d8ff60')
    ctx.setLineDash([])
    for (let i = 0; i < 3; i++) {
      const a = -0.3 + i * 0.62 + phase * 0.015
      const rx = r * (1.75 - i * 0.17),
        ry = r * (0.47 + i * 0.16)
      ring(x0, y0, rx, ry, a, '#caddff36', 0.8)
      for (let j = 0; j < 4; j++) {
        const t = phase * 0.18 * (1 + i * 0.3) + j * 1.8 + i
        const x = x0 + rx * cos(t) * cos(a) - ry * sin(t) * sin(a)
        const y = y0 + rx * cos(t) * sin(a) + ry * sin(t) * cos(a)
        disk(x, y, 1.7, '#e8ecffbd')
        glow(x, y, 8, '#cbd7ff', 0.5)
      }
    }
    if (nodes.length > 2) {
      ctx.beginPath()
      for (const p of nodes) ctx.lineTo(p.x, p.y)
      ctx.fillStyle = '#acc4ff0b'
      ctx.fill()
    }
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i]
      for (let j = i + 1; j < nodes.length; j++) {
        const q = nodes[j]
        const edge = j === i + 1 || j - i === nodes.length - 1
        const g = ctx.createLinearGradient(p.x, p.y, q.x, q.y)
        g.addColorStop(0, color(p.n))
        g.addColorStop(1, color(q.n))
        ctx.save()
        ctx.globalAlpha = edge ? 0.9 : 0.44
        if (!edge) ctx.setLineDash([3, 5])
        line(p.x, p.y, q.x, q.y, g, edge ? 1.45 : 1)
        ctx.restore()
      }
      orb(p.x, p.y, p.n)
    }
  }

  function mesh(ch, prev, progress) {
    const step = Math.min(r * 0.55, w / 7.2)
    const rowHeight = step * Math.sqrt(0.75)
    const rows = Math.ceil(h / rowHeight / 2) + 2
    const cols = Math.ceil(w / step / 2) + 1
    const points = []
    for (let j = -rows; j <= rows; j++) {
      for (let i = -cols; i <= cols; i++) {
        const x = x0 + step * (i + (j % 2) / 2 - 0.18)
        const y = y0 + rowHeight * (j + 0.44)
        const n = mod(7 * (i - Math.trunc(j / 2)) + 3 * j)
        const t = ch.tones.includes(n) ? 1 : prev?.tones.includes(n) ? 0.22 * (1 - progress) : 0
        points.push({ x, y, n, t })
      }
    }
    for (const p of points) {
      for (const [dx, dy, dn] of [
        [step, 0, 7],
        [step / 2, rowHeight, 3],
        [-step / 2, rowHeight, -4],
      ]) {
        const x = p.x + dx,
          y = p.y + dy,
          m = mod(p.n + dn)
        if (p.t && ch.tones.includes(m)) {
          const g = ctx.createLinearGradient(p.x, p.y, x, y)
          g.addColorStop(0, color(p.n))
          g.addColorStop(1, color(m))
          ctx.globalAlpha = p.t
          line(p.x, p.y, x, y, g, 2)
          ctx.globalAlpha = 1
        } else line(p.x, p.y, x, y, '#aabafc26')
      }
    }
    for (const { x, y, n, t } of points) {
      disk(x, y, small ? 12 : 17, '#121528')
      ring(x, y, small ? 12 : 17, small ? 12 : 17, 0, '#30364b')
      if (t) {
        ctx.globalAlpha = t
        glow(x, y, step * 0.76, color(n), 0.28)
        disk(x, y, small ? 13 : 18, color(n))
        ctx.globalAlpha = 1
      }
      if (labels) text(pitch(n), x, y, t ? '#0a0b19' : '#888da7', small ? 11 : 14, 700)
    }
    const fade = ctx.createRadialGradient(x0, y0, r * 0.54, x0, y0, w * 0.65)
    fade.addColorStop(0, '#07081100')
    fade.addColorStop(1, '#070811fa')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, w, h)
  }

  // Match held notes first. With equal voice counts, keep bass and treble in order.
  function pairs(a, b) {
    if (a.length === b.length) return new Map(a.map((n, i) => [n, b[i]]))
    const pool = [...b]
    const map = new Map()
    for (const n of a) {
      const m = pool.find((t) => t === n)
      if (m != null) {
        map.set(n, m)
        pool.splice(pool.indexOf(m), 1)
      }
    }
    for (const n of a) {
      if (map.has(n) || !pool.length) continue
      pool.sort((x, y) => Math.abs(n - x) - Math.abs(n - y))
      map.set(n, pool.shift())
    }
    return map
  }

  function flow(song, time, index) {
    const seq = song.chords
    const ch = seq[index]
    const px = w / (small ? 8 : 14),
      head = w * 0.42
    const pos = (t) => head + (t - time) * px
    const y = (n) => y0 + r * 0.94 * Math.tanh((song.middle - n) / song.spread)
    const start = locate(seq, time - head / px)
    const stop = Math.min(seq.length - 1, locate(seq, time + (w - head) / px), start + 180)
    for (let i = start; i <= stop; i++) {
      const { notes, start: a, end: b, label } = seq[i]
      const left = pos(a),
        right = pos(b)
      const next = seq[i + 1]?.notes || []
      const links = pairs(notes, next)
      line(left, y0 - r * 1.15, left, y0 + r * 1.15, '#ffffff20')
      if (right - left > 50)
        text(
          label,
          (left + right) / 2,
          y0 + r * 1.085,
          i === index ? '#f3f4ff' : '#9798ae',
          small ? 12 : 15,
        )
      for (const n of notes) {
        const m = links.get(n) ?? n
        const g = ctx.createLinearGradient(left, 0, right, 0)
        g.addColorStop(0, color(n))
        g.addColorStop(0.7, color(n))
        g.addColorStop(1, color(m))
        const bend = Math.min((right - left) * 0.34, 100)
        for (let j = -10; j <= 10; j++) {
          const v = j * r * 0.005
          ctx.beginPath()
          ctx.moveTo(left, y(n) + v)
          ctx.bezierCurveTo(
            left + bend * 0.7,
            y(n) + v * 3,
            right - bend * 1.4,
            y(n) - v * 2,
            right - bend,
            y(n) + v * 0.5,
          )
          ctx.bezierCurveTo(right - bend * 0.46, y(n) + v, right - bend * 0.5, y(m) + v, right, y(m) + v)
          ctx.lineWidth = j === 0 ? 2 : 1
          ctx.strokeStyle = g
          ctx.globalAlpha = j === 0 ? 0.95 : 0.35
          ctx.stroke()
        }
        ctx.globalAlpha = 1
      }
    }
    line(head, y0 - 1.17 * r, head, y0 + 0.98 * r, '#ffffff77')
    const links = pairs(ch.notes, seq[index + 1]?.notes || [])
    const t = ease(clamp(1 - ((ch.end - time) * px) / Math.min((ch.end - ch.start) * px * 0.34, 100)))
    for (const n of ch.notes) orb(head, lerp(y(n), y(links.get(n) ?? n), t), n, 0.76, true)
  }

  return function draw(view, song, time, index, options) {
    if (w !== canvas.clientWidth || h !== canvas.clientHeight) resize()
    ctx.drawImage(background, 0, 0, w, h)
    phase = time
    light = options.glow
    labels = options.labels
    const ch = song.chords[index]
    const prev = song.chords[index - 1]
    const progress = !options.playing
      ? 1
      : ease(clamp((time - ch.start) / Math.min(0.53, (ch.end - ch.start) * 0.52)))
    if (view === 'flow') flow(song, time, index)
    else if (view === 'mesh') mesh(ch, prev, progress)
    else constellation(ch, prev, progress)
  }
}
