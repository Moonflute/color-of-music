import './learning.css'
import { createDiagram } from './diagram.js'
import {
  buildChord,
  buildOctaves,
  buildInterval,
  buildResolution,
  exercise,
  qualities,
  roots,
  question,
} from './lessons.js'

const el = (id) => document.getElementById(id)
const chapters = ['octaves', 'intervals', 'chords', 'resolution']

export function createLearning(player, error, unmute) {
  let topic,
    data,
    root = 0,
    type = 0,
    active,
    animation
  let quiz,
    round = 0
  const diagram = createDiagram(el('diagram'), hearNote)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const actions = ['hear', 'compare', 'up', 'down']
  const links = [...el('chapters').children]

  function stop() {
    cancelAnimationFrame(animation)
    player.stopPreview()
    active = null
    diagram.highlight([])
    for (const id of actions) el(id).classList.remove('playing')
  }

  async function sound(frames, action, blind = false) {
    stop()
    if (action) {
      active = action
      el(action).classList.add('playing')
    }
    try {
      const playing = await player.previewSequence(
        frames.map(({ indices, duration }) => ({
          notes: indices.map((i) => data.notes[i].midi),
          duration,
        })),
      )
      if (!playing) return
      function tick() {
        if (playing.id !== player.previewId) return
        let t = player.ctx.currentTime - playing.start
        for (const { indices, duration } of frames) {
          if (t < duration) {
            const travel =
              reducedMotion.matches || frames.length === 1 ? 0 : Math.max(0, t / duration - 0.16) / 0.84
            if (!blind) diagram.highlight(indices, travel)
            animation = requestAnimationFrame(tick)
            return
          }
          t -= duration
        }
        stop()
      }
      tick()
    } catch {
      stop()
      error('브라우저의 오디오 재생 설정을 확인해 주세요.')
    }
  }

  function hearNote(i) {
    const n = data.notes[i]
    if (quiz && !quiz.solved && topic !== 'intervals') {
      if (i === quiz.answer) {
        quiz.solved = true
        if (topic === 'chords') {
          type = quiz.target
          draw()
          play()
          return
        }
        el('lessonText').textContent = quiz.success
        if (topic === 'resolution') return play(i === 1 ? 'up' : 'down')
      } else el('lessonText').textContent = quiz.prompt + '\n' + quiz.hint
    } else if (!quiz) el('lessonText').textContent = n.detail ? n.label + ' · ' + n.detail : data.text
    sound([{ indices: [i], duration: 1.15 }])
  }

  function play(action = 'hear') {
    if (action === active) return stop()
    if (quiz && topic === 'octaves')
      return sound([{ indices: [quiz.answer], duration: 1.3 }], action, !quiz.solved)
    if (!quiz) el('lessonText').textContent = data.text
    sound(exercise(topic, data.notes.length, action), action)
  }

  function nextQuestion() {
    quiz = question(topic, root, type, Number(el('distance').value), round++)
    draw()
    play()
  }
  el('quiz').onclick = () => {
    round = 0
    if (!quiz) return nextQuestion()
    quiz = null
    draw()
  }
  el('nextQuiz').onclick = nextQuestion

  function draw() {
    stop()
    const distance = Number(el('distance').value)
    data = {
      octaves: () => buildOctaves(root),
      intervals: () => buildInterval(root, distance),
      chords: () => buildChord(root, type),
      resolution: () => buildResolution(root),
    }[topic]()
    const cadence = topic === 'resolution'
    const octaves = topic === 'octaves'
    el('learn').dataset.topic = topic
    el('lessonTitle').textContent = data.title
    el('lessonName').textContent = data.name
    el('lessonText').textContent = quiz ? (quiz.solved ? quiz.success : quiz.prompt) : data.text
    el('unmuteLesson').hidden = player.volume > 0
    el('quiz').setAttribute('aria-pressed', !!quiz)
    el('quiz').textContent = quiz ? '닫기' : '퀴즈'
    el('quiz').setAttribute('aria-label', quiz ? '퀴즈 닫기' : '퀴즈')
    el('nextQuiz').hidden = !quiz
    el('compare').hidden = !!quiz
    el('hear').querySelector('span').textContent = quiz
      ? '다시 듣기'
      : cadence
        ? '진행 듣기'
        : octaves
          ? '차례로 듣기'
          : '함께 듣기'
    el('compare').querySelector('span').textContent = cadence
      ? '반음 이동만'
      : octaves
        ? '함께 듣기'
        : '한 음씩 듣기'
    el('qualities').hidden = topic !== 'chords' || !!quiz
    el('intervalStep').hidden = topic !== 'intervals'
    el('strands').hidden = !cadence || !!quiz
    if (cadence) {
      el('up').textContent = data.strands[0] + '  ↗'
      el('down').textContent = data.strands[1] + '  ↘'
    }
    if (topic === 'intervals') {
      el('distance').style.setProperty('--pos', ((distance - 1) / 11) * 100 + '%')
      el('distance').setAttribute('aria-valuetext', data.title + ' · ' + data.name)
      el('lower').disabled = distance === 1
      el('raise').disabled = distance === 12
    }
    if (topic === 'chords') {
      for (const [i, button] of [...el('qualities').children].entries()) {
        const symbol = data.notes[0].pitch + qualities[i].symbol
        button.textContent = symbol
        button.setAttribute('aria-label', symbol + ' ' + qualities[i].name)
        button.setAttribute('aria-pressed', i === type)
      }
    }
    diagram.update(data, topic)
  }

  function enter(name) {
    quiz = null
    topic = chapters.includes(name) ? name : 'chords'
    for (const [i, link] of links.entries())
      link.setAttribute('aria-current', chapters[i] === topic ? 'page' : 'false')
    const cadence = topic === 'resolution'
    for (const [i, option] of [...el('root').options].entries())
      option.text = cadence ? roots[i].slice(-1) + ' 장조' : roots[i]
    el('root').setAttribute(
      'aria-label',
      cadence ? '장조 선택' : topic === 'chords' ? '근음 선택' : '기준음 선택',
    )
    el('learn').scrollTop = 0
    draw()
  }

  for (const [i, name] of roots.entries()) el('root').append(new Option(name, String(i)))
  el('root').onchange = () => {
    root = Number(el('root').value)
    if (quiz) return nextQuestion()
    draw()
    play()
  }
  for (const [i] of qualities.entries()) {
    const button = document.createElement('button')
    button.onclick = () => {
      type = i
      draw()
      play()
    }
    el('qualities').append(button)
  }
  el('distance').oninput = () => {
    if (quiz) quiz.solved = Number(el('distance').value) === quiz.answer
    draw()
    hearNote(1)
  }
  for (const [id, delta] of [
    ['lower', -1],
    ['raise', 1],
  ]) {
    el(id).onclick = () => {
      el('distance').value = Number(el('distance').value) + delta
      el('distance').oninput()
    }
  }
  for (const id of ['up', 'down']) {
    const button = document.createElement('button')
    button.id = id
    el('strands').append(button)
  }
  for (const action of actions) el(action).onclick = () => play(action)
  el('unmuteLesson').onclick = () => {
    unmute()
    el('unmuteLesson').hidden = true
    stop()
    play()
  }
  function escape() {
    if (quiz) el('quiz').click()
    else stop()
  }
  return { enter, stop, play, escape }
}
