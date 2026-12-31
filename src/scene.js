import { pitch, color, noteInk, registers } from './music.js'
import { pc, directions, transform, roles, degrees, note, keyName, roleColor } from './harmony.js'
import { home, meshFrame } from './mesh-view.js'

const turn = Math.PI * 2
const height = Math.sqrt(0.75)
const mix = (a, b, t) => a + (b - a) * t
const clamp = (n) => Math.max(0, Math.min(1, n))
const operations = Object.keys(directions)
const dark = {
  ink: '#edf0ff',
  muted: '#969dbd',
  paper: '#080912',
  node: '#111528',
  stroke: '#404963',
  net: '#96a6ea2f',
  future: '#c4c5f092',
  badge: '#181c34',
}
const white = {
  ink: '#191b36',
  muted: '#5d6381',
  paper: '#ffffff',
  node: '#fafbff',
  stroke: '#c5cce0',
  net: '#6c78b339',
  future: '#6269a5bb',
  badge: '#ffffff',
}

export function createScene(canvas, positionKeys) {
  const ctx = canvas.getContext('2d')
  let w, h, cx, cy, area, small, scale, options, phase
  let theme, ink, muted
  function size() {
    const ratio = Math.min(devicePixelRatio, 2)
    if (w === canvas.clientWidth && h === canvas.clientHeight && ratio === scale) return
    w = canvas.clientWidth
    h = canvas.clientHeight
    scale = ratio
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    small = w < 770
    cx = w / 2
  }

  function path(points, fill, stroke, width = 1, closed = true) {
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    if (closed) ctx.closePath()
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke()
    }
  }
  function line(a, b, c, width = 1) {
    path([a, b], null, c, width, false)
  }
  function dot([x, y], r, c, stroke, width = 1) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, turn)
    if (c) {
      ctx.fillStyle = c
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke()
    }
  }
  function glow([x, y], r, c, intensity = 0.25) {
    if (!options.glow) return
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, c)
    g.addColorStop(1, c + '00')
    ctx.save()
    ctx.globalAlpha *= intensity * options.glow
    dot([x, y], r, g)
    ctx.restore()
  }
  function text(s, [x, y], c = ink, px = 14, weight = 650) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = weight + ' ' + px + 'px "Manrope Variable","Noto Sans CJK KR",sans-serif'
    ctx.fillStyle = c
    ctx.fillText(s, x, y)
  }
  function blend([x, y], [u, v], a, b) {
    const g = ctx.createLinearGradient(x, y, u, v)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    return g
  }
  function center(points) {
    return [0, 1].map((i) => points.reduce((sum, p) => sum + p[i], 0) / points.length)
  }
  function vertex(p, n, r, active, shared = false, natural = false, notes = []) {
    const midi = notes[0] ?? 60 + n
    const c = color(midi)
    if (active) {
      glow(p, r * 3.6, c, 0.35)
      if (shared) dot(p, r + 4, null, c + 'ba', 1.2)
      // Inside out, low to high. Keep the separate common-tone outline outside the disc.
      for (let i = notes.length - 1; i > 0; i--) {
        dot(p, r * (0.72 + (0.28 * i) / (notes.length - 1)), color(notes[i]), ink + '28')
      }
      dot(p, notes.length > 1 ? r * 0.72 : r, c, ink + '28')
    } else if (natural) {
      dot(p, r * 0.95, theme.node, c + 'c9', 1.3)
      dot(p, r * 0.93, c + '17')
    } else dot(p, r * 0.87, theme.node, theme.stroke)
    if (options.labels)
      text(
        pitch(n),
        p,
        active ? noteInk(midi) : natural ? ink : muted,
        Math.max(8, Math.min(38, r * 0.75)),
        active ? 820 : 520,
      )
  }

  function scaleArrow(points, selected, step, r, point) {
    const [ox, oy] = selected.origin ? point(...selected.origin) : [cx, cy]
    const distance = ([x, y], u, v) => Math.hypot(x - u, (y - v) * 1.5)
    const from = points.filter((p) => p[2] === selected.tones[0])
    const to = points.filter((p) => p[2] === selected.to % 12)
    let a,
      b,
      best = Infinity
    // Prefer the central copy of each note. For a tapped point start at that
    // exact copy, taking the shortest available route to a visible neighbour.
    for (const p of from) {
      for (const q of to) {
        const d = Math.hypot(p[0] - q[0], p[1] - q[1])
        const cost = distance(p, ox, oy) * 3 + distance(q, cx, cy) + Math.max(0, d - step * 2) * 5
        if (cost < best) {
          a = p
          b = q
          best = cost
        }
      }
    }
    if (!a) return
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const d = Math.hypot(dx, dy)
    // Whole tones can skip over a vertex (C → G → D). Bow around it.
    const bend = (d > step * 1.9 ? 0.82 : 0.19) * step * (a[1] < cy ? -1 : 1)
    const control = [(a[0] + b[0]) / 2 - (dy / d) * bend, (a[1] + b[1]) / 2 + (dx / d) * bend]
    const inset = (p, size) => {
      const t = size / Math.hypot(p[0] - control[0], p[1] - control[1])
      return [mix(p[0], control[0], t), mix(p[1], control[1], t)]
    }
    const start = inset(a, r + 5),
      tip = inset(b, r + 6)
    const angle = Math.atan2(tip[1] - control[1], tip[0] - control[0])
    const wing = (k) => [tip[0] - 9 * Math.cos(angle + k), tip[1] - 9 * Math.sin(angle + k)]
    ctx.save()
    ctx.shadowColor = theme.paper
    ctx.shadowBlur = 5
    dot(a, r + 4, null, ink, 1.5)
    dot(b, r + 2, null, color(selected.to), 1.7)
    if (options.labels) text(pitch(b[2]), b, ink, Math.max(8, Math.min(38, r * 0.75)))
    ctx.beginPath()
    ctx.moveTo(...start)
    ctx.quadraticCurveTo(...control, ...tip)
    ctx.strokeStyle = ink
    ctx.lineWidth = 2
    ctx.stroke()
    path([wing(-0.5), tip, wing(0.5)], null, ink, 2, false)
    ctx.restore()
  }

  function mesh({ ch, next, shared, key, previous }, frame) {
    const selected = frame && options.selection
    const camera = frame ? options.camera : home
    if (selected) {
      ch = selected
      next = null
      shared = []
    }
    const pitches = registers(ch.notes)
    const tint = (n) => color(pitches[n][0] ?? 60 + n)
    const other = (chord, n) => color(chord.notes.find((midi) => midi % 12 === n) ?? 60 + n)
    const fade = options.playing && !selected ? clamp((phase * (ch.end - ch.start)) / 0.6) : 1
    const step = frame
      ? frame.step * camera.zoom
      : small
        ? Math.min(w / 5.15, Math.max(56, area * 0.31))
        : Math.min(w / 7.3, Math.max(85, area * 0.315))
    const dy = step * height
    const rx = Math.ceil(w / step / 2) + 1,
      ry = Math.ceil(h / dy / 2) + 2
    const pts = []
    const radius = frame
      ? Math.max(7, Math.min(step * 0.226, 34 * camera.zoom, 80))
      : Math.min(step * 0.202, 23)
    const side = frame?.landscape ? Math.min(w * 0.26, 205) : 0
    const edge = ([x, y]) => Math.min(x - side, w - side - x, area / 2 - Math.abs(y - cy))
    const visible = (p) => !frame || edge(p) > 0
    const has = (chord, ps) => ps.every((p) => chord?.tones.includes(p[2]) && visible(p))
    const point = (i, j) => [
      cx + (i + j * 0.5 - 0.5 + camera.x) * step,
      cy + (j + 0.49) * dy + camera.y * step,
      pc(key + 7 * i + 3 * j),
      i,
      j,
    ]
    // Regenerate only the rows and columns around the viewport, even after long pans.
    const row = Math.round(-camera.y / height)
    const column = Math.round(-camera.x)
    for (let j = row - ry; j <= row + ry; j++) {
      for (let col = column - rx; col <= column + rx; col++) {
        const i = col - Math.floor(j / 2)
        const a = point(i, j),
          b = point(i + 1, j),
          up = point(i + 1, j - 1),
          down = point(i, j + 1)
        pts.push(a)
        for (const tip of [up, down]) {
          const face = [a, b, tip]
          if (has(ch, face)) {
            path(face, blend(a, b, tint(a[2]) + '60', tint(b[2]) + '57'))
            path(face, blend(tip, a, tint(tip[2]) + '64', tint(tip[2]) + '00'))
            const mid = center(face)
            ctx.save()
            ctx.shadowColor = theme.paper
            ctx.shadowBlur = 6
            text(pitch(a[2]) + (tip === down ? 'm' : ''), mid, ink, Math.min(32, step * 0.15), 740)
            ctx.restore()
          } else if (fade < 1 && has(previous, face)) {
            ctx.save()
            ctx.globalAlpha = 1 - fade
            path(face, blend(a, b, other(previous, a[2]) + '52', other(previous, b[2]) + '43'))
            ctx.restore()
          } else if (has(next, face)) path(face, '#a6aff815')
        }
      }
    }
    for (const a of pts) {
      const [x, y, n] = a
      for (const b of [
        [x + step, y, pc(n + 7)],
        [x + step / 2, y + dy, pc(n + 3)],
        [x - step / 2, y + dy, pc(n - 4)],
      ]) {
        const active = has(ch, [a, b]),
          future = has(next, [a, b])
        if (active) {
          line(a, b, blend(a, b, tint(n), tint(b[2])), small ? 2 : 2.6)
          if (future) line(a, b, ink + '99', 0.9)
        } else if (future) {
          ctx.lineDashOffset = options.playing ? -phase * 18 : 0
          ctx.setLineDash([4, 5])
          line(a, b, theme.future, 1.6)
          ctx.setLineDash([])
        } else line(a, b, theme.net)
      }
    }
    const targets = pts.filter(visible)
    for (const p of targets) {
      const n = p[2]
      const active = ch.tones.includes(n)
      const natural =
        frame && Math.abs(p[0] - cx) < step * 2 && Math.abs(p[1] - cy) < step * 1.5 && pitch(n).length === 1
      if (frame) ctx.globalAlpha = clamp(edge(p) / radius)
      vertex(p, n, radius, active, shared.includes(n), natural, pitches[n])
      if (active && fade < 1 && !previous?.tones.includes(n)) {
        ctx.save()
        ctx.globalAlpha = 1 - fade
        dot(p, radius * (1.1 + fade * 0.9), null, tint(n), 1.6)
        ctx.restore()
      }
      if (!active && next?.tones.includes(n)) {
        ctx.setLineDash([3, 4])
        dot(p, radius + 2, null, other(next, n) + 'ce')
        ctx.setLineDash([])
      }
    }
    ctx.globalAlpha = 1
    // The outer repetitions are dimmer so the central triangles are easy to follow.
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(
      Math.max(w / 2, step * 2.75),
      Math.max(100, Math.min(area * 0.82, (frame?.step ?? step) * 3.15)),
    )
    const shade = ctx.createRadialGradient(0, 0, 0.28, 0, 0, 1.13)
    shade.addColorStop(0, theme.paper + '00')
    shade.addColorStop(0.62, theme.paper + '3e')
    shade.addColorStop(1, theme.paper + 'ed')
    ctx.fillStyle = shade
    ctx.fillRect(-2, -5, 4, 10)
    ctx.restore()
    if (frame) {
      // Extend the hit area beyond the visible disc, leaving a gap between neighbours.
      const hitSize = Math.min(step, Math.max(44, Math.min(step * 0.75, 106 * camera.zoom)))
      positionKeys(targets, hitSize, [w, h, key, camera.x, camera.y, camera.zoom].join(), selected?.tones)
      if (selected?.to) scaleArrow(targets, selected, step, radius, point)
    }
  }

  function plr(data) {
    const { from, path: steps } = data
    if (!from) return mesh(data)
    const pitches = registers(data.ch.notes)
    const tint = (n) => color(pitches[n][0] ?? 60 + n)
    const active = options.op || steps?.[0]?.op
    const minor = from.quality === 'minor'
    const side = Math.min(w * (small ? 0.389 : 0.27), area * 0.475, 286, small ? Infinity : cx - 185)
    const dir = minor ? -1 : 1
    const at = (x, y) => [cx + side * x, cy + dir * y * side * height]
    const points = [at(-0.5, 0), at(0, -1), at(0.5, 0)]
    const radius = Math.min(24, side * 0.113)
    const hub = center(points)
    const sz = Math.max(11, Math.min(21, side * 0.125))
    const outer = []
    glow(hub, side * 1.4, '#7468ee', 0.1)
    path(points, blend(points[0], points[2], tint(from.tones[0]) + '65', tint(from.tones[2]) + '62'))
    path(points, blend(points[1], points[0], tint(from.tones[1]) + '65', '#ffffff00'))
    for (const op of operations) {
      const { out, into, to, delta } = transform(from, op)
      const opposite = points[from.tones.indexOf(out)]
      const edge = points.filter((p) => p !== opposite)
      const hinge = center(edge)
      const end = [2 * hinge[0] - opposite[0], 2 * hinge[1] - opposite[1]]
      const focus = op === active
      const midi = pitches[out][0] + delta
      const notes = [midi >= 0 && midi < 128 ? midi : 60 + into]
      const c = color(notes[0])
      const face = [...edge, end]
      outer.push({ end, into, focus, notes })
      path(
        face,
        blend(end, hinge, c + (focus ? '70' : '28'), focus ? '#9eb4ff33' : '#7783ff0c'),
        focus ? c : '#68719896',
        focus ? 2.1 : 1.2,
      )
      const [x, y] = center(face)
      text(to.label, [x, y + sz * 0.34], focus ? ink : muted, sz, 720)
      text(op, [x, y - sz * 0.83], focus ? ink : muted, sz * 0.72, 820)
      if (focus) {
        // The two common tones stay fixed as the third vertex folds across their edge.
        line(edge[0], edge[1], ink + '3a', 9)
        if (options.playing) {
          const t = (1 - Math.cos(Math.PI * clamp((phase - 0.4) / 0.55))) / 2
          const cursor = opposite.map((v, i) => mix(v, end[i], t))
          path([...edge, cursor], c + '25', c + '85', 1.6)
          glow(cursor, 14, c, 0.5)
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3
      line(points[i], points[j], blend(points[i], points[j], tint(from.tones[i]), tint(from.tones[j])), 2.5)
    }
    text(from.label, hub, ink, sz * 1.22, 800)
    for (const { end, into, focus, notes } of outer) {
      vertex(end, into, radius, focus, false, false, notes)
      if (!focus) dot(end, radius, null, color(notes[0]) + '80')
    }
    from.tones.forEach((n, i) =>
      vertex(
        points[i],
        n,
        radius,
        true,
        active && transform(from, active).shared.includes(n),
        false,
        pitches[n],
      ),
    )
  }

  function functional({ ch, key, currentRole: current, nextRole: next, next: to }) {
    const r = Math.min(area * 0.345, small ? (cx - 58) / 1.25 : w * 0.235, 200)
    const size = Math.min(25, r * 0.187)
    const major = key < 12
    const slots = degrees(key)
    const order = [0, 2, 5, 3, 1, 6, 4]
    const theta = (i) => -Math.PI / 2 + (i * turn) / 7
    const at = (i, dist = r) => [cx + dist * Math.cos(theta(i)), cy + dist * Math.sin(theta(i))]
    const centerPoint = [cx, cy]
    const roleInk = (role) => roleColor(role, options.light)
    glow(centerPoint, r * 1.64, roleInk(current.role), 0.14)
    for (const [role, start, stop] of [
      ['T', -0.5, major ? 2.5 : 1.5],
      ['S', major ? 2.5 : 1.5, 4.5],
      ['D', 4.5, 6.5],
    ]) {
      const c = roleInk(role)
      ctx.beginPath()
      ctx.arc(cx, cy, r, theta(start) + 0.04, theta(stop) - 0.04)
      ctx.strokeStyle = c + (current.role === role ? '36' : '16')
      ctx.lineWidth = size * 2.7
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, r + size * 1.35, theta(start) + 0.04, theta(stop) - 0.04)
      ctx.strokeStyle = c + 'a8'
      ctx.lineWidth = 1.6
      ctx.stroke()
      const angle = (start + stop) / 2
      const outside = at(angle, r + size * 1.35 + (role === 'D' ? 28 : role === 'T' ? 20 : 13))
      text(roles[role].label, outside, c, Math.max(10, size * 0.59), 670)
    }
    dot(centerPoint, r * 0.617, theme.node, roleInk(current.role) + '61')
    text(keyName(key), [cx, cy - r * 0.28], muted, Math.max(11, size * 0.65))
    text(
      current.roman,
      [cx, cy],
      roleInk(current.role),
      Math.min(r * 0.326, (r * 1.57) / (current.roman.length || 1)),
      760,
    )
    text(
      current.i < 0 ? current.reason : roles[current.role].label,
      [cx, cy + r * 0.28],
      ink,
      Math.max(10, size * 0.64),
    )
    if (current.i !== -1 && next.i !== -1 && current.i !== next.i) {
      const i = order.indexOf(current.i),
        j = order.indexOf(next.i)
      const d = ((j - i + 10) % 7) - 3
      const arc = (t) => at(i + d * t, r * 0.7)
      const c = roleInk(next.role)
      path(
        Array.from({ length: 56 }, (_, k) => arc(k / 55)),
        null,
        c + 'b8',
        2,
        false,
      )
      const end = arc(1)
      const a = theta(j) + (Math.sign(d) * Math.PI) / 2
      const corner = (sign) => [
        end[0] - 9 * Math.cos(a + sign * 0.52),
        end[1] - 9 * Math.sin(a + sign * 0.52),
      ]
      path([end, corner(-1), corner(1)], c)
      const p = arc(options.playing ? phase : 0.5)
      glow(p, 12, c, 0.65)
      dot(p, 3, ink)
    }
    order.forEach((id, i) => {
      const degree = slots[id]
      const p = at(i),
        active = current.i === id,
        future = next.i === id
      const c = roleInk(degree.role)
      if (active) glow(p, size * 2.5, c, 0.45)
      if (future) {
        ctx.setLineDash([3, 3])
        dot(p, size * 1.2, null, c, 1.5)
        ctx.setLineDash([])
      }
      dot(p, size, active ? c : theme.node, c, active ? 2 : 1)
      const name = active ? ch.label : future ? to.label : degree.label
      text(name, p, active ? theme.paper : ink, Math.min(size * 0.72, (size * 2.7) / name.length), 770)
    })
  }

  function voice({ ch, next, rows }) {
    const half = Math.min(small ? w * 0.35 : cx - 212, area * 0.74, 415)
    const top = cy - area * 0.45
    const low = cy + area * 0.395
    const n = rows.length
    const gap = (low - top) / (Math.max(3, n) + 0.25)
    const radius = Math.min(small ? 19 : 24, gap * 0.34)
    const x1 = cx - half,
      x2 = cx + half
    for (const [x, title] of [
      [x1, ch.label],
      [x2, next?.label || '끝'],
    ])
      text(title, [x, top], ink, small ? 16 : 21, 730)
    text('→', [cx, top], muted, 20)
    const notes = rows.flatMap(({ a, b }) => [a, b]).filter((v) => v != null)
    const high = Math.max(...notes),
      range = Math.max(1, high - Math.min(...notes))
    const y = (m, i) => {
      const normalized = (high - m) / range
      const baseline = top + (low - top) * 0.55
      return baseline + (i - (n - 1) / 2) * gap * 0.63 + (normalized - 0.5) * gap * Math.max(1, n - 1) * 0.37
    }
    rows.forEach(({ a, b, delta }, i) => {
      const from = [x1, y(a ?? b, i)],
        to = [x2, y(b ?? a, i)]
      const c = color(a ?? b),
        d = color(b ?? a)
      const curve = (t) => [mix(x1, x2, t), mix(from[1], to[1], t * t * (3 - 2 * t))]
      const points = Array.from({ length: 61 }, (_, k) => curve(k / 60))
      const stroke = blend(from, to, c, d)
      if (delta === null) ctx.setLineDash([4, 6])
      path(points, null, stroke, delta === 0 ? 1.4 : 2.2, false)
      ctx.setLineDash([])
      if (delta !== null) {
        ctx.save()
        ctx.globalAlpha = 0.09
        path(points, null, stroke, 9, false)
        ctx.restore()
        const t = options.playing ? phase : 0.76
        const pos = curve(t)
        glow(pos, 16, d, 0.7)
        dot(pos, 3, ink)
      }
      for (const [p, m] of [
        [from, a],
        [to, b],
      ]) {
        if (m == null) continue
        glow(p, radius * 2.4, color(m), 0.25)
        dot(p, radius, color(m), ink + '26')
        if (options.labels)
          text(note(m), p, noteInk(m), Math.min(radius * 0.72, (radius * 2.78) / note(m).length), 800)
      }
      const badge =
        delta == null
          ? a == null
            ? '진입'
            : '이탈'
          : delta === 0
            ? '유지'
            : (delta > 0 ? '↑ ' : '↓ ') + Math.abs(delta) + ' 반음'
      const mid = curve(0.5)
      const width = small ? 70 : 88
      const bh = Math.min(28, gap * 0.66)
      ctx.beginPath()
      ctx.roundRect(cx - width / 2, mid[1] - bh / 2, width, bh, 10)
      ctx.fillStyle = theme.badge
      ctx.fill()
      ctx.strokeStyle = delta === 0 ? theme.stroke : d + '99'
      ctx.lineWidth = 1
      ctx.stroke()
      text(badge, mid, delta === 0 ? muted : ink, Math.min(small ? 12 : 14, bh * 0.55))
    })
  }

  const render = { plr, function: functional, voices: voice }
  return function draw(view, data, time, settings) {
    options = settings
    theme = options.light ? white : dark
    ink = theme.ink
    muted = theme.muted
    size()

    ctx.clearRect(0, 0, w, h)
    const { start, end } = data.ch
    phase = clamp((time - start) / (end - start))
    if (view === 'mesh') {
      const frame = meshFrame(w, h)
      area = frame.area
      cy = frame.cy
      return mesh(data, frame)
    }
    const reserve = view === 'plr' && data.from ? 30 : 0
    const top = small ? 104 : 12
    const bottom = small ? 68 : 85
    area = Math.max(128, h - top - bottom - reserve)
    cy = top + area / 2
    render[view](data)
  }
}
