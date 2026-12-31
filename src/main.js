import '@fontsource-variable/manrope'
import './style.css'
import { readFile, release } from './files.js'
import { study, pitch, color, noteInk, locate } from './music.js'
import { estimateKey, keyAt, keyName, inspect, analyze, roleColor, transform, note } from './harmony.js'
import { guides, reading } from './reading.js'
import { Player } from './audio.js'
import { createScene } from './scene.js'
import { createPractice, scale } from './practice.js'
import { attachMeshGestures, home } from './mesh-view.js'
import { createLearning } from './learning.js'

const $ = (id) => document.getElementById(id)
document.querySelectorAll('svg').forEach((el) => el.setAttribute('viewBox', '0 0 24 24'))
for (const [i, n] of scale.slice(0, -1).entries()) {
  const item = document.createElement('span')
  const key = document.createElement('b')
  key.style.background = color(n)
  key.style.color = noteInk(n)
  key.textContent = pitch(n)
  item.append(key, '도레미파솔라시'[i])
  $('palette').append(item)
}
for (const midi of [48, 60, 72]) {
  const label = document.createElement('b')
  label.textContent = note(midi)
  label.style.background = color(midi)
  label.style.color = noteInk(midi)
  $('octaveLegend').append(label)
}
const player = new Player()
const footer = document.querySelector('footer')
const options = { labels: true, glow: 1, camera: home }
const stamp = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const fill = (el, target = el) => target.style.setProperty('--pos', (100 * el.value) / el.max + '%')
const describe = (id, label) => {
  $(id).title = label
  $(id).setAttribute('aria-label', label)
}
let data,
  view = 'mesh',
  current = -1,
  dirty = true,
  wasPlaying = false
let timeout
function applyTheme(light) {
  options.light = light
  document.documentElement.dataset.theme = light ? 'light' : 'dark'
  document.querySelector('meta[name=theme-color]').content = light ? '#ffffff' : '#080912'
  describe('theme', light ? '다크 테마로 전환' : '화이트 테마로 전환')
  current = -1
  dirty = true
}
applyTheme(document.documentElement.dataset.theme === 'light')
$('theme').onclick = () => {
  applyTheme(!options.light)
  try {
    localStorage.setItem('chroma-theme', document.documentElement.dataset.theme)
  } catch {}
}
const practice = createPractice(
  player,
  (result) => {
    options.selection = result
    if (data && view !== 'learn') setCanvasLabel()
    dirty = true
  },
  message,
)
const draw = createScene(document.querySelector('canvas'), practice.position)
attachMeshGestures($('meshKeys'), $('meshHome'), (camera) => {
  options.camera = camera
  dirty = true
})
function message(s) {
  $('message').textContent = s
  $('message').hidden = false
  clearTimeout(timeout)
  timeout = setTimeout(() => ($('message').hidden = true), 3500)
}
function load(song) {
  practice.clear()
  player.pause()
  const automatic = song.key == null
  song.key ??= estimateKey(song.notes)
  $('key').replaceChildren(new Option(automatic ? '자동' : '기본', 'auto'))
  for (const minor of [false, true]) {
    const group = document.createElement('optgroup')
    group.label = minor ? '단조' : '장조'
    for (let i = 0; i < 12; i++) {
      const k = minor ? 12 + i : i
      group.append(new Option(keyName(k), String(k)))
    }
    $('key').append(group)
  }
  options.op = ''
  const previous = player.song
  player.replace(song)
  release(previous?.media)

  $('name').textContent = song.name
  $('meta').textContent = (song.format || 'MIDI') + '  ·  ' + (song.media ? '원음 재생' : song.bpm + ' BPM')
  $('duration').textContent = stamp(song.duration)
  $('position').max = song.duration
  current = -1
  dirty = true
}
const dialog = $('importer')
let pending
function status(stage, value) {
  $('stage').textContent = stage + (value != null ? '  ' + Math.round(value * 100) + '%' : '')
  if (value == null) $('progress').removeAttribute('value')
  else $('progress').value = value
}
function showFiles(error) {
  if (view === 'learn') learning.stop()
  practice.clear()
  $('processing').hidden = true
  $('fileOptions').hidden = false
  $('importError').hidden = !error
  $('importError').textContent = error || ''
  if (!dialog.open) dialog.showModal()
}
function closeImport() {
  pending?.abort()
  pending = null
  dialog.close()
}
async function open(file) {
  if (!file) return
  practice.clear()
  if (view === 'learn') learning.stop()
  pending?.abort()
  player.pause()
  const controller = (pending = new AbortController())
  const { signal } = controller
  $('fileOptions').hidden = true
  $('processing').hidden = false
  $('filename').textContent = file.name
  status('파일 확인 중')
  if (!dialog.open) dialog.showModal()
  try {
    const song = await readFile(file, signal, (...args) => {
      if (!signal.aborted) status(...args)
    })
    if (signal.aborted) {
      release(song.media)
      return
    }
    load(song)
    dialog.close()
    if (view === 'learn') location.hash = 'mesh'
  } catch (error) {
    if (!signal.aborted)
      showFiles(
        /[가-힣]/.test(error?.message)
          ? error.message
          : '파일을 읽을 수 없어요. 형식이나 오디오 코덱을 확인해 주세요.',
      )
  } finally {
    if (controller === pending) pending = null
  }
}
$('open').onclick = () => showFiles()
$('cancel').onclick = $('dismiss').onclick = closeImport
dialog.oncancel = closeImport
for (const button of dialog.querySelectorAll('[data-accept]'))
  button.onclick = () => {
    $('file').accept = button.dataset.accept
    $('file').click()
  }
$('file').onchange = (e) => {
  open(e.target.files[0])
  e.target.value = ''
}
window.ondragover = (e) => e.preventDefault()
window.ondrop = (e) => {
  e.preventDefault()
  open(e.dataTransfer.files[0])
}
$('reset').onclick = () => {
  load(study())
  $('options').hidePopover()
}
$('labels').onchange = (e) => {
  options.labels = e.target.checked
  dirty = true
}
$('glow').oninput = (e) => {
  options.glow = Number(e.target.value)
  fill(e.target)
  dirty = true
}
fill($('glow'))
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = () => {
  $('options').hidePopover()
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
}
document.onfullscreenchange = () => {
  $('full').textContent = document.fullscreenElement ? '전체 화면 종료' : '전체 화면'
}
$('guide').onclick = () => $('options').hidePopover()

function focusMesh(on) {
  document.body.classList.toggle('focused', on)
  $('focus').setAttribute('aria-pressed', on)
  describe('focus', on ? '연주 화면 줄이기' : '연주 화면 넓히기')
}
$('focus').onclick = () => focusMesh(!document.body.classList.contains('focused'))
function expandPlayer(on) {
  $('playback').hidden = !on
  $('expandPlayer').setAttribute('aria-expanded', on)
  describe('expandPlayer', '코드 진행과 재생 설정 ' + (on ? '접기' : '펼치기'))
}
$('expandPlayer').onclick = () => expandPlayer($('playback').hidden)
const relationButtons = [...document.querySelectorAll('[data-op]')]
for (const button of relationButtons)
  button.onclick = () => {
    options.op = button.dataset.op
    updateReading()
    dirty = true
  }
$('key').onchange = () => {
  current = -1
  dirty = true
}
const views = [...document.querySelectorAll('nav button[data-view]')]
const learning = createLearning(player, message, () => setVolume(volume))
function selectView() {
  const [page, topic] = location.hash.slice(1).split('/')
  const target = views.find((button) => button.dataset.view === page) || views[0]
  if (view !== target.dataset.view) {
    focusMesh(false)
    if (view === 'learn') learning.stop()
    practice.clear()
  }
  view = target.dataset.view
  options.op = ''
  current = -1
  document.body.dataset.view = view
  $('learn').hidden = view !== 'learn'
  for (const button of views) button.setAttribute('aria-pressed', button === target)
  dirty = true
  if (view === 'learn') {
    player.pause()
    learning.enter(topic)
    return
  }
  if (location.hash && location.hash.slice(1) !== view) history.replaceState(null, '', '#' + view)
  $('helpTitle').textContent = guides[view][0]
  $('explain').textContent = guides[view][1]
}
for (const button of views)
  button.onclick = () => {
    if (view !== button.dataset.view) location.hash = button.dataset.view
  }
window.addEventListener('hashchange', selectView)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('오프라인 저장 실패', error))
}

function go(time) {
  player.seek(time)
  dirty = true
}
async function toggle() {
  if (player.playing) return player.pause()
  try {
    await player.unlock()
    if (view === 'learn') return
    await player.play()
  } catch {
    message('브라우저의 오디오 재생 설정을 확인해 줘.')
  }
}
$('play').onclick = toggle
$('loop').onclick = () => {
  player.loop = !player.loop
  if (player.song.media) player.song.media.loop = player.loop
  current = -1
  dirty = true
  $('loop').setAttribute('aria-pressed', player.loop)
}
function skip(delta) {
  const { chords } = player.song
  const index = locate(chords, player.time)
  const i = (index + delta + chords.length) % chords.length
  go(chords[i].start)
}
$('prev').onclick = () => skip(-1)
$('next').onclick = () => skip(1)
$('position').oninput = (e) => go(Number(e.target.value))
$('speed').onclick = () => {
  const values = [0.5, 0.75, 1, 1.25, 1.5, 2]
  const speed = values[(values.indexOf(player.speed) + 1) % values.length]
  player.seek(player.time, speed)
  $('speed').textContent = speed + '×'
}
let volume = player.volume
function setVolume(value) {
  if (value) volume = value
  player.setVolume(value)
  $('volume').value = value
  fill($('volume'))
  $('sound').setAttribute('d', value ? 'M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14' : 'M16 9l6 6m0-6-6 6')
  describe('mute', value ? '음소거' : '음소거 해제')
}
setVolume(volume)
$('volume').oninput = (e) => setVolume(Number(e.target.value))
$('mute').onclick = () => setVolume(player.volume ? 0 : volume)
window.onkeydown = (e) => {
  if (view === 'learn') {
    if (!dialog.open && e.key === 'Escape') learning.escape()
    if (!dialog.open && e.code === 'Space' && !e.target.matches('select,input,button,a')) {
      e.preventDefault()
      learning.play()
    }
    return
  }
  if (e.key === 'Escape' && !dialog.open && !document.querySelector(':popover-open')) {
    if (document.body.classList.contains('focused')) focusMesh(false)
    else if (!$('playback').hidden) {
      expandPlayer(false)
      $('expandPlayer').focus()
    } else if (options.selection) practice.clear()
  }
  if (
    dialog.open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches('select,input,button:focus-visible')
  )
    return
  if (e.code === 'Space') {
    e.preventDefault()
    toggle()
  }
  if (e.code === 'ArrowLeft') skip(-1)
  if (e.code === 'ArrowRight') skip(1)
}

function setCanvasLabel() {
  const result = options.selection
  const context = result
    ? [result.answer, result.meaning, result.detail]
    : [$('summary').textContent, $('detail').textContent]
  document.querySelector('canvas').setAttribute('aria-label', [guides[view][0], ...context].join(' · '))
}
function updateReading() {
  const [title, detail] = reading(view, data, options.op)
  $('summary').textContent = title
  $('detail').textContent = detail
  setCanvasLabel()
  $('relations').hidden = view !== 'plr' || !data.from
  if (!$('relations').hidden)
    for (const btn of relationButtons) {
      const op = btn.dataset.op
      btn.setAttribute('aria-pressed', op === options.op)
      if (op) btn.textContent = op + ' · ' + transform(data.from, op).to.label
    }
}
function updateChord(index) {
  const { chords } = player.song
  const { notes, tones, label, start } = chords[index]
  const auto = keyAt(player.song, start)
  if (current >= 0 && current !== index) options.op = ''
  const key = $('key').value === 'auto' ? auto : Number($('key').value)
  const source = player.song.signatures?.some((s) => s.time <= start)
    ? '조표'
    : player.song.signatures
      ? '추정'
      : '기본'
  $('key').options[0].textContent = keyName(auto) + ' · ' + source
  data = inspect(player.song, index, key, player.loop)
  updateReading()
  $('chordTitle').textContent = player.song.media
    ? tones.length === 1
      ? '추정 음'
      : '추정 코드'
    : '현재 코드'
  $('chord').textContent = label
  $('chord').classList.toggle('long', label.length >= 7)
  const order = [...new Set(notes)].sort((a, b) => ((a - tones[0] + 12) % 12) - ((b - tones[0] + 12) % 12))
  $('tones').replaceChildren(
    ...order.map((n) => {
      const el = document.createElement('span')
      el.style.setProperty('--color', color(n))
      el.textContent = note(n)
      return el
    }),
  )
  const count = innerWidth < 520 ? 5 : innerWidth < 700 ? 6 : 8
  const first = Math.max(0, Math.min(index - Math.floor(count / 2), chords.length - count))
  $('timeline').replaceChildren(
    ...chords.slice(first, first + count).map((ch, i) => {
      const button = document.createElement('button')
      button.textContent = ch.label
      if (view === 'function') {
        const role = analyze(
          ch,
          $('key').value === 'auto' ? keyAt(player.song, ch.start) : key,
          chords[first + i + 1],
        )
        const roman = document.createElement('span')
        roman.textContent = role.roman
        button.style.setProperty('--role', roleColor(role.role, options.light))
        button.append(roman)
      }
      button.title = stamp(ch.start) + ' · ' + ch.label
      button.setAttribute('aria-current', first + i === index)
      button.onclick = () => go(ch.start)
      return button
    }),
  )
}
function frame() {
  if (view !== 'learn' && (dirty || wasPlaying || player.playing)) {
    const { song } = player
    const time = Math.min(song.duration, player.time)
    const index = locate(song.chords, time)
    if (current !== index) {
      updateChord(index)
      current = index
    }
    if (player.playing !== wasPlaying) {
      $('symbol').setAttribute('d', player.playing ? 'M6 5h4v14H6zm8 0h4v14h-4Z' : 'M7 4v16l13-8Z')
      describe('play', player.playing ? '일시 정지' : '재생')
      wasPlaying = player.playing
    }
    $('position').value = time
    $('elapsed').textContent = stamp(time)
    fill($('position'), footer)
    options.playing = player.playing
    draw(view, data, time, options)
    dirty = false
  }
  requestAnimationFrame(frame)
}
new ResizeObserver(() => {
  dirty = true
  current = -1
}).observe(document.querySelector('main'))
document.fonts.ready.then(() => (dirty = true))
load(study())
selectView()
frame()
