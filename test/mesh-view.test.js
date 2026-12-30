import test from 'node:test'
import assert from 'node:assert/strict'
import { attachMeshGestures, home, meshFrame, moveView } from '../src/mesh-view.js'

const frame = meshFrame(390, 640)
function project(view, point, layout = frame) {
  const scale = view.zoom * layout.step
  return { x: layout.cx + (point.x + view.x) * scale, y: layout.cy + (point.y + view.y) * scale }
}
function near(a, b) {
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-6, JSON.stringify([a, b]))
}

test('an off-centre pinch moves its anchor with the midpoint even at the zoom limits', () => {
  const anchor = { x: -0.5, y: 0.42 }
  const to = { x: 115, y: 308 }
  for (const [factor, zoom] of [
    [2, 2],
    [0.1, 0.5],
    [12, 3],
  ]) {
    const start = { x: 0.2, y: 0.34, zoom: 1 }
    const result = moveView(start, frame, project(start, anchor), to, factor)
    assert.equal(result.zoom, zoom)
    near(project(result, anchor), to)
  }
})

test('panning after zoom is one-to-one and resize retains the centre of the lattice', () => {
  const start = { x: 2.2, y: -1.4, zoom: 2.5 }
  const result = moveView(start, frame, { x: 120, y: 180 }, { x: 199, y: 144 })
  near(project(result, { x: -start.x, y: -start.y }), { x: frame.cx + 79, y: frame.cy - 36 })
  const wide = meshFrame(844, 255)
  near(project(result, { x: -result.x, y: -result.y }, wide), { x: wide.cx, y: wide.cy })
})

test('pinch to drag transition, cancellation, tap tolerance and reset', () => {
  const surface = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 50, width: 390, height: 640 }),
    classList: { add() {}, remove() {} },
    setPointerCapture() {},
  })
  const reset = { querySelector: () => ({}) }
  let view = home
  attachMeshGestures(surface, reset, (next) => {
    view = next
  })
  function send(type, pointerId, clientX, clientY, detail = 1) {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerId,
      clientX,
      clientY,
      button: 0,
      pointerType: 'touch',
      detail,
    })
    return surface.dispatchEvent(event)
  }
  send('pointerdown', 1, 100, 250)
  send('pointermove', 1, 102, 253)
  assert.equal(view, home)
  send('pointerdown', 2, 200, 250)
  send('pointermove', 2, 300, 250)
  assert.equal(view.zoom, 2)
  send('pointerup', 1, 100, 250)
  const centre = { x: -view.x, y: -view.y }
  send('pointermove', 2, 280, 260)
  near(project(view, centre), { x: frame.cx - 20, y: frame.cy + 10 })
  send('pointercancel', 2, 280, 260)
  assert.equal(send('click', 2), false)
  assert.equal(send('click', 0, 0, 0, 0), true)
  send('pointerdown', 3, 100, 250)
  send('pointerup', 3, 100, 250)
  assert.equal(send('click', 3), true)
  reset.onclick()
  assert.equal(view, home)
  assert.equal(reset.hidden, true)
})
