export const home = Object.freeze({ x: 0, y: 0, zoom: 1 })

// Use the same origin for drawing, note hit targets and the pinch midpoint.
export function meshFrame(w, h) {
  const landscape = h < 300 && w >= 530
  const top = landscape ? 10 : 66
  const area = Math.max(128, h - top - (h < 300 ? 46 : 64))
  // Four staggered rows of 4, 3, 4, 3 notes cover all twelve pitch classes.
  const step = Math.min(w / 3.78, area / 3.2, 208)
  return { cx: w / 2, cy: top + area / 2, area, step, landscape }
}

// Pan is in lattice spacings, so resizing the player keeps the same view centre.
// The point under "from" must land under "to", even at a zoom limit.
export function moveView(view, frame, from, to, factor = 1) {
  const zoom = Math.max(0.5, Math.min(3, view.zoom * factor))
  const before = frame.step * view.zoom
  const after = frame.step * zoom
  return {
    x: view.x + (to.x - frame.cx) / after - (from.x - frame.cx) / before,
    y: view.y + (to.y - frame.cy) / after - (from.y - frame.cy) / before,
    zoom,
  }
}

function gesture(pointers) {
  const [a, b] = pointers.values()
  if (!b) return { ...a, span: 1 }
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    span: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)),
  }
}

export function attachMeshGestures(surface, reset, onChange) {
  let view = home
  let bounds
  let dragged = false
  const pointers = new Map()
  const readout = reset.querySelector('span')
  const local = (event) => ({ x: event.clientX - bounds.left, y: event.clientY - bounds.top })

  function update(next) {
    view = next
    const nearHome = Math.abs(view.zoom - 1) < 0.001 && Math.hypot(view.x, view.y) < 0.001
    reset.hidden = nearHome
    const percent = Math.round(view.zoom * 100) + '%'
    if (readout.textContent !== percent) readout.textContent = percent
    onChange(view)
  }
  reset.onclick = () => update(home)

  function startDrag() {
    dragged = true
    surface.classList.add('dragging')
    // The surface survives when individual buttons leave the visible lattice.
    for (const id of pointers.keys()) surface.setPointerCapture(id)
  }
  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    if (!pointers.size) {
      dragged = false
      bounds = surface.getBoundingClientRect()
    }
    pointers.set(event.pointerId, local(event))
    if (pointers.size > 1) startDrag()
    else event.target.setPointerCapture(event.pointerId)
  })

  function move(event) {
    const prev = pointers.get(event.pointerId)
    if (!prev) return
    const point = local(event)
    if (!dragged) {
      const threshold = event.pointerType === 'mouse' ? 4 : 8
      if (Math.hypot(point.x - prev.x, point.y - prev.y) < threshold) return
      startDrag()
    }
    const from = gesture(pointers)
    pointers.set(event.pointerId, point)
    const to = gesture(pointers)
    update(moveView(view, meshFrame(bounds.width, bounds.height), from, to, to.span / from.span))
  }
  surface.addEventListener('pointermove', move)
  // A fast swipe can otherwise start browser momentum handling, which consumes
  // the next tap even when the page itself didn't scroll.
  surface.addEventListener(
    'touchmove',
    (event) => {
      if (dragged && event.cancelable) event.preventDefault()
    },
    { passive: false },
  )

  function finish(event) {
    if (!pointers.delete(event.pointerId)) return
    if (!pointers.size) surface.classList.remove('dragging')
  }
  surface.addEventListener('pointerup', finish)
  surface.addEventListener('pointercancel', finish)
  surface.addEventListener('lostpointercapture', (event) => {
    // Also fires on the button when capture transfers to the surface.
    if (event.target === surface) finish(event)
  })
  surface.addEventListener(
    'click',
    (event) => {
      // A completed drag can still synthesize a click. Keep keyboard activation.
      if (dragged && event.detail > 0) {
        event.preventDefault()
        event.stopPropagation()
      }
    },
    true,
  )

  surface.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      if (pointers.size) return
      bounds = surface.getBoundingClientRect()
      const at = local(event)
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1
      const factor = Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.002))
      update(moveView(view, meshFrame(bounds.width, bounds.height), at, at, factor))
    },
    { passive: false },
  )
}
