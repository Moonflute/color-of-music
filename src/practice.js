import { chord, color, noteInk, pitch } from './music.js'
import { note } from './harmony.js'

export const scale = [60, 62, 64, 65, 67, 69, 71, 72]
const syllables = '도 도♯ 레 미♭ 미 파 파♯ 솔 라♭ 라 시♭ 시'.split(' ')
const solfege = (n) => (n === 72 ? '높은 도' : syllables[n % 12])
export const intervals = [
  '완전1도',
  '단2도',
  '장2도',
  '단3도',
  '장3도',
  '완전4도',
  '증4도 / 감5도',
  '완전5도',
  '단6도',
  '장6도',
  '단7도',
  '장7도',
  '옥타브',
]
const qualities = {
  '': '장3화음',
  m: '단3화음',
  dim: '감3화음',
  aug: '증3화음',
  maj7: '장7화음',
  m7: '단7화음',
  7: '도미넌트 7',
  dim7: '감7화음',
  m7b5: '반감7화음',
}

export function pick(notes, midi, stack) {
  if (!stack) return [midi]
  if (notes.includes(midi)) return notes.filter((n) => n !== midi)
  return [...notes, midi].sort((a, b) => a - b)
}

export function selection(notes) {
  if (!notes.length) return null
  const first = notes[0]
  const tones = [...new Set(notes.map((n) => n % 12))]
  if (notes.length === 1) {
    const i = scale.indexOf(first)
    const to = i < 0 ? undefined : scale[i + 1]
    const detail = to
      ? '다음 음  →  ' + solfege(to) + '  ·  ' + (to - first === 1 ? '반음' : '온음')
      : first === 72
        ? '첫 도보다 한 옥타브 높아요'
        : '반음계 음'
    return { tones, to, answer: solfege(first), meaning: note(first), detail }
  }
  const detail = notes.map(solfege).join(' · ')
  if (tones.length <= 2) {
    const span = notes[1] - first
    const meaning =
      tones.length === 2 && notes.length === 3
        ? '옥타브 중복'
        : span + '반음' + (span === 7 ? ' · ' + pitch(first) + '5' : '')
    return { tones, answer: intervals[span], meaning, detail }
  }
  // pick() keeps the bass first, so inversions use sounding pitch even for out-of-order taps.
  const { label, root } = chord(notes)
  if (root < 0) return { tones, answer: '코드 미확정', meaning: tones.length + '음', detail }
  const [symbol, bass] = label.split(/\/(?=[A-G])/)
  const quality = qualities[symbol.slice(pitch(root).length)]
  return {
    tones,
    answer: symbol,
    meaning: quality || '선택한 코드',
    detail: detail + (bass ? '　' + label : ''),
  }
}

export function createPractice(player, change, message) {
  const el = (id) => document.getElementById(id)
  const keys = el('meshKeys')
  const rail = el('scale')
  let notes = []
  let stack = true
  let timer
  let layout
  let cells = new Map()

  for (const midi of scale) {
    const button = document.createElement('button')
    button.dataset.midi = midi
    button.style.setProperty('--tone', color(midi))
    button.style.setProperty('--tone-ink', noteInk(midi))
    button.setAttribute('aria-label', solfege(midi) + ' ' + note(midi))
    const label = document.createElement('small')
    label.textContent = note(midi)
    button.append(midi === 72 ? '도↑' : solfege(midi), label)
    button.onclick = () => tap(midi)
    rail.append(button)
  }

  function show(next, origin) {
    notes = next
    const result = selection(notes)
    const auto = timer != null
    document.body.classList.toggle('practicing', !!result)
    el('result').hidden = !result
    if (result) {
      el('answer').textContent = result.answer
      el('meaning').textContent = result.meaning
      el('selection').textContent = result.detail
      result.origin = origin
      result.notes = notes
    }
    for (const button of rail.children) {
      const midi = Number(button.dataset.midi)
      button.setAttribute('aria-pressed', notes.includes(midi))
      button.classList.toggle('upcoming', result?.to === midi)
    }
    el('stack').setAttribute('aria-pressed', stack)
    el('single').setAttribute('aria-pressed', !stack)
    el('clear').disabled = !result
    el('listen').querySelector('span').textContent = auto
      ? '멈추기'
      : notes.length > 1
        ? '함께 듣기'
        : '음계 듣기'
    el('listen')
      .querySelector('path')
      .setAttribute('d', auto ? 'M5 5h14v14H5Z' : 'M6 4v16l13-8Z')
    for (const button of keys.children) {
      button.setAttribute('aria-pressed', !!result?.tones.includes(Number(button.dataset.pc)))
    }
    change(result)
  }

  function clear() {
    clearTimeout(timer)
    timer = null
    player.stopPreview()
    show([])
  }
  function play(pitches, duration) {
    player.preview(pitches, duration).catch(() => {
      clear()
      message('브라우저의 오디오 재생 설정을 확인해 줘.')
    })
  }
  function tap(midi, origin) {
    if (timer != null) clear()
    show(pick(notes, midi, stack), origin)
    play([midi])
  }
  function walk(i) {
    if (i === scale.length) return clear()
    timer = setTimeout(() => walk(i + 1), i === scale.length - 1 ? 1100 : 680)
    show([scale[i]])
    play(notes, 0.52)
  }
  el('listen').onclick = () => {
    if (timer != null) clear()
    else if (notes.length > 1) play(notes, 1.6)
    else walk(0)
  }
  el('clear').onclick = clear
  for (const mode of ['single', 'stack']) {
    el(mode).onclick = () => {
      if (stack === (mode === 'stack')) return
      stack = mode === 'stack'
      clear()
    }
  }

  // Reuse the actual canvas coordinates, including on resize and key changes.
  // Only one instance of each repeated pitch is in the keyboard tab order.
  function position(points, size, id, tones) {
    if (layout === id) return
    layout = id
    const seen = new Set()
    const cx = keys.clientWidth / 2,
      cy = keys.clientHeight / 2
    const dist = ([x, y]) => Math.hypot(x - cx, y - cy)
    points.sort((a, b) => a[2] - b[2] || dist(a) - dist(b))
    // Reuse buttons during a drag. Lattice coordinates stay fixed as pixels move.
    const next = new Map()
    keys.style.setProperty('--hit-size', size + 'px')
    for (const [x, y, n, i, j] of points) {
      const cell = [i, j, n].join()
      let button = cells.get(cell)
      if (!button) {
        button = document.createElement('button')
        button.dataset.pc = n
        button.setAttribute('aria-label', solfege(n) + ' ' + pitch(n))
        button.setAttribute('aria-pressed', !!tones?.includes(n))
        button.onclick = () =>
          tap(n === 0 && stack && notes.includes(72) && !notes.includes(60) ? 72 : 60 + n, [i, j])
        keys.append(button)
      }
      button.style.left = x + 'px'
      button.style.top = y + 'px'
      button.tabIndex = seen.has(n) ? -1 : 0
      seen.add(n)
      next.set(cell, button)
    }
    for (const [cell, button] of cells) if (!next.has(cell)) button.remove()
    cells = next
  }
  return { position, clear }
}
