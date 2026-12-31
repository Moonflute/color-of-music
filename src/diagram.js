import { color, noteInk } from './music.js'

function svg(parent, tag, attrs, text) {
  const item = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value)
  if (text != null) item.textContent = text
  parent.append(item)
  return item
}

// SVG carries the geometry. Native buttons on top keep every note touchable
// and keyboard-accessible even while its position changes.
export function createDiagram(container, onNote) {
  const drawing = container.querySelector('svg')
  const discs = container.querySelector('#discs')
  let topic,
    notes,
    height,
    paths = []
  const paint = (i) => color(notes[i].midi)
  const path = (d, stroke, width, attrs = {}) =>
    svg(drawing, 'path', { d, stroke, 'stroke-width': width, fill: 'none', ...attrs })
  const text = (x, y, title, size = 14, fill = 'var(--ink)') =>
    svg(drawing, 'text', { x, y, 'font-size': size, 'text-anchor': 'middle', fill }, title)

  function gradient(i, j, x1, x2) {
    const id = 'edge-' + i + '-' + j
    // Horizontal lines have a zero-height bounding box. Use diagram coordinates.
    const g = svg(drawing, 'linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1, x2 })
    svg(g, 'stop', { offset: 0, 'stop-color': paint(i) })
    svg(g, 'stop', { offset: 1, 'stop-color': paint(j) })
    return 'url(#' + id + ')'
  }

  function badge(x, y, title, detail) {
    const h = detail ? 39 : 27
    svg(drawing, 'rect', {
      x: x - 33,
      y: y - h / 2,
      width: 66,
      height: h,
      rx: 10,
      fill: 'var(--floating)',
      stroke: 'var(--border)',
    })
    text(x, y + (detail ? -2 : 4.5), title, 13)
    if (detail) text(x, y + 12.5, detail, 11.5, 'var(--muted)')
  }

  function chord({ spans }) {
    const third = notes[1].midi - notes[0].midi
    const fifth = notes[2].midi - notes[0].midi
    const points =
      notes.length === 3
        ? [
            [53, 209],
            [180 + (2 * third - fifth) * 19, 61],
            [307, 209],
          ]
        : [
            [50, 209],
            [72, 61],
            [288, 61],
            [310, 209],
          ]
    const last = points.length - 1
    svg(drawing, 'polygon', {
      points: points.join(' '),
      fill: gradient(0, last, points[0][0], points[last][0]),
      opacity: 0.1,
    })
    for (let i = 0; i <= last; i++) {
      const a = i === last ? 0 : i
      const b = i === last ? last : i + 1
      const [x, y] = points[a],
        [u, v] = points[b]
      const stroke = i === last ? 'url(#edge-0-' + last + ')' : gradient(a, b, x, u)
      const d = 'M' + x + ',' + y + ' L' + u + ',' + v
      path(d, stroke, 12, { opacity: 0.15 })
      path(d, stroke, 2.6)
      badge((x + u) / 2, (y + v) / 2, spans[i], notes[b].midi - notes[a].midi + '반음')
    }
    return points
  }

  function octaves() {
    return notes.map((n, i) => {
      const y = 226 - i * 90
      const x = 48
      path('M92 ' + y + 'h172', 'var(--border)', 1)
      // Equal windows in time: each successive wave completes twice as many cycles.
      const samples = Array.from({ length: 241 }, (_, k) => {
        const t = k / 240
        return [92 + 172 * t, y - Math.sin(t * 4 * Math.PI * 2 ** i) * 19]
      })
      const d = 'M' + samples.join('L')
      path(d, paint(i), 10, { opacity: 0.12 })
      path(d, paint(i), 3)
      text(311, y + 1, n.hz.toFixed(1), 17)
      text(311, y + 17, 'Hz', 12, 'var(--muted)')
      return [x, y]
    })
  }

  function interval() {
    const distance = notes[1].midi - notes[0].midi
    const y = 197 - 11.25 * distance
    for (let i = 0; i <= 12; i++) {
      const active = i === distance || !i
      const d = 'M28 ' + (197 - i * 11.25) + 'h304'
      path(d, active ? paint(i ? 1 : 0) : 'var(--border)', active ? 1.7 : 1, {
        'stroke-dasharray': active ? '4 4' : '1 6',
        opacity: active ? 0.72 : 0.6,
      })
    }
    const d = 'M56 197L304 ' + y
    const stroke = gradient(0, 1, 56, 304)
    path(d, stroke, 12, { opacity: 0.16 })
    path(d, stroke, 3)
    badge(180, (197 + y) / 2, distance + '반음')
    return [
      [56, 197],
      [304, y],
    ]
  }

  function resolution() {
    const points = []
    for (let i = 0; i < 4; i++) {
      const delta = notes[i + 4].midi - notes[i].midi
      const step = Math.abs(delta) === 1
      const center = [42, 114, 199, 283][i]
      const offset = step ? delta * 6 : delta * 1.6
      const y = center + offset,
        end = center - offset
      points[i] = [45, y]
      points[i + 4] = [315, end]
      const stroke = gradient(i, i + 4, 45, 315)
      const d = 'M45 ' + y + ' C156 ' + y + ' 204 ' + end + ' 315 ' + end
      path(d, stroke, step ? 14 : 9, { opacity: step ? 0.19 : 0.07 })
      const curve = path(d, stroke, step ? 3 : 1.6, { opacity: step ? 1 : 0.6 })
      const marker = svg(drawing, 'circle', {
        r: 5,
        fill: 'var(--ink)',
        stroke: 'var(--paper)',
        'stroke-width': 1.6,
        opacity: 0,
      })
      paths.push({ curve, marker, length: curve.getTotalLength() })
      const label = (delta > 0 ? '↑ ' : '↓ ') + Math.abs(delta) + '반음'
      if (step) badge(180, center, label)
      else text(180, center - 9, label, 12, 'var(--muted)')
    }
    return points
  }

  function update(data, nextTopic) {
    if (topic !== nextTopic) discs.replaceChildren()
    topic = nextTopic
    notes = data.notes
    height = topic === 'resolution' ? 322 : 272
    paths = []
    drawing.replaceChildren()
    container.style.setProperty('--ratio', 360 / height)
    drawing.setAttribute('viewBox', '0 0 360 ' + height)
    const points = { chords: chord, octaves, intervals: interval, resolution }[topic](data)
    while (discs.children.length > notes.length) discs.lastChild.remove()
    notes.forEach((n, i) => {
      let disc = discs.children[i]
      if (!disc) {
        disc = document.createElement('button')
        disc.innerHTML = '<b></b><span></span><small></small>'
        disc.onclick = () => onNote(i)
        discs.append(disc)
      }
      const [x, y] = points[i]
      disc.style.left = (x / 360) * 100 + '%'
      disc.style.top = (y / height) * 100 + '%'
      disc.style.setProperty('--tone', paint(i))
      disc.style.setProperty('--tone-ink', noteInk(n.midi))
      disc.classList.toggle('top', y < 90 && topic === 'chords')
      disc.classList.toggle('outer', topic === 'resolution' && (i % 4 === 0 || i % 4 === 3))
      disc.dataset.pitch = n.midi
      const role = n.role || ''
      disc.setAttribute('aria-label', [n.name, n.label, role, '듣기'].join(' '))
      disc.children[0].textContent = n.name
      disc.children[1].textContent = n.label
      disc.children[2].textContent = topic === 'octaves' ? '' : role
    })
  }

  function highlight(indices, progress = 0) {
    for (const [i, button] of [...discs.children].entries()) {
      button.classList.toggle('sounding', indices.includes(i))
      button.classList.toggle('quiet', indices.length > 0 && !indices.includes(i))
    }
    paths.forEach(({ curve, marker, length }, i) => {
      const moving = indices.includes(i) && progress > 0
      marker.setAttribute('opacity', moving ? 1 : 0)
      if (moving) {
        const p = curve.getPointAtLength(length * progress)
        marker.setAttribute('cx', p.x)
        marker.setAttribute('cy', p.y)
      }
    })
  }
  return { update, highlight }
}
