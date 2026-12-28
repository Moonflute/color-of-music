import '@fontsource-variable/manrope'
import './style.css'
import { study, parseMidi, pitch, color, locate } from './music.js'
import { Player } from './audio.js'
import { createScene } from './scene.js'

const $ = (id) => document.getElementById(id)
document.querySelectorAll('svg').forEach((el) => el.setAttribute('viewBox', '0 0 24 24'))
const draw = createScene(document.querySelector('canvas'))
const player = new Player()
const options = { labels: true, glow: 1 }
const stamp = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const fill = (el) => el.style.setProperty('--pos', (100 * el.value) / el.max + '%')
const describe = (id, label) => {
  $(id).title = label
  $(id).setAttribute('aria-label', label)
}
let view = 'stars',
  current = -1,
  dirty = true,
  wasPlaying = false
let timeout
function message(s) {
  $('message').textContent = s
  $('message').hidden = false
  clearTimeout(timeout)
  timeout = setTimeout(() => ($('message').hidden = true), 3500)
}
function load(song) {
  player.pause()
  const low = song.notes.reduce((a, b) => Math.min(a, b.midi), 127)
  const high = song.notes.reduce((a, b) => Math.max(a, b.midi), 0)
  song.middle = (low + high) / 2
  song.spread = Math.max(8, (high - low) * 0.45)
  player.song = song
  player.seek(0)
  $('name').textContent = song.name
  $('meta').textContent = 'MIDI  ·  ' + song.bpm + ' BPM'
  $('duration').textContent = stamp(song.duration)
  $('position').max = song.duration
  current = -1
  dirty = true
}
async function open(file) {
  if (!file) return
  if (!/\.midi?$/i.test(file.name)) return message('.mid 또는 .midi 파일을 선택해 줘.')
  try {
    if (file.size > 5e6) throw Error('5MB 이하의 MIDI 파일을 골라줘.')
    load(parseMidi(await file.arrayBuffer(), file.name))
  } catch (error) {
    message(
      /[가-힣]/.test(error?.message)
        ? error.message
        : 'MIDI 파일을 읽을 수 없어. 파일 형식을 확인해 줘.',
    )
  }
}
$('open').onclick = () => $('file').click()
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
$('full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
document.onfullscreenchange = () =>
  describe('full', document.fullscreenElement ? '전체 화면 종료' : '전체 화면')
const views = [...document.querySelectorAll('nav button[data-view]')]
function selectView() {
  const target = views.find(button => button.dataset.view === location.hash.slice(1)) || views[0]
  view = target.dataset.view
  for (const button of views) button.setAttribute('aria-pressed', button === target)
  dirty = true
}
for (const button of views) button.onclick = () => { location.hash = button.dataset.view }
window.addEventListener('hashchange', selectView)
selectView()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('오프라인 저장 실패', error))
}

function go(time) {
  player.seek(time)
  dirty = true
}
async function toggle() {
  if (player.playing) return player.pause()
  try {
    await player.unlock()
    player.play()
  } catch {
    message('브라우저의 오디오 재생 설정을 확인해 줘.')
  }
}
$('play').onclick = toggle
$('loop').onclick = () => {
  player.loop = !player.loop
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
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('input,button:focus-visible')) return
  if (e.code === 'Space') {
    e.preventDefault()
    toggle()
  }
  if (e.code === 'ArrowLeft') skip(-1)
  if (e.code === 'ArrowRight') skip(1)
}

function updateChord(index) {
  const { chords } = player.song
  const { tones, label } = chords[index]
  $('chord').textContent = label
  const order = [...tones].sort((a, b) => ((a - tones[0] + 12) % 12) - ((b - tones[0] + 12) % 12))
  $('tones').replaceChildren(
    ...order.map((n) => {
      const el = document.createElement('span')
      el.style.setProperty('--color', color(n))
      el.textContent = pitch(n)
      return el
    }),
  )
  const count = innerWidth < 520 ? 5 : innerWidth < 700 ? 6 : 8
  const first = Math.max(0, Math.min(index - Math.floor(count / 2), chords.length - count))
  $('timeline').replaceChildren(
    ...chords.slice(first, first + count).map((ch, i) => {
      const button = document.createElement('button')
      button.textContent = ch.label
      button.title = stamp(ch.start) + ' · ' + ch.label
      button.setAttribute('aria-current', first + i === index)
      button.onclick = () => go(ch.start)
      return button
    }),
  )
}
function frame() {
  if (dirty || wasPlaying || player.playing) {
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
    fill($('position'))
    options.playing = player.playing
    draw(view, song, time, index, options)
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
frame()
