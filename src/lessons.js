import { cadence } from './music.js'
import { intervals, scale } from './practice.js'

// Spell by scale degree, not just pitch class. F's minor third is A♭ and
// E's major third is G♯ even though those notes share a key on the piano.
const letters = 'CDEFGAB'
const syllables = '도레미파솔라시'
export const roots = [...syllables].map((syllable, i) => syllable + ' ' + letters[i])

function tone(root, semitones, degrees) {
  const midi = scale[root] + semitones
  const octave = Math.floor((root + degrees) / 7)
  const index = root + degrees - 7 * octave
  const shift = midi - scale[index] - 12 * octave
  const mark = (shift < 0 ? '♭' : '♯').repeat(Math.abs(shift))
  return {
    midi,
    pitch: letters[index] + mark,
    label: letters[index] + mark + (4 + octave),
    name: syllables[index] + mark,
  }
}

export const qualities = [
  { symbol: '', name: '장3화음', steps: [4, 3] },
  { symbol: 'm', name: '단3화음', steps: [3, 4] },
  { symbol: 'dim', name: '감3화음', steps: [3, 3] },
  { symbol: 'aug', name: '증3화음', steps: [4, 4] },
  { symbol: 'maj7', name: '장7화음', steps: [4, 3, 4] },
  { symbol: '7', name: '도미넌트 7화음', steps: [4, 3, 3] },
  { symbol: 'm7', name: '단7화음', steps: [3, 4, 3] },
]

export function buildChord(root, type) {
  const { symbol, name, steps } = qualities[type]
  const base = letters[root]
  const offsets = [0]
  for (const step of steps) offsets.push(offsets.at(-1) + step)
  const notes = offsets.map((offset, i) => tone(root, offset, i * 2))
  const [one, three, five, seven] = notes.map((n) => n.name)
  const third = tone(root, 4, 2).name
  const minor = tone(root, 3, 2).name
  const explanations = [
    one +
      '에서 장3도 위로 ' +
      three +
      ', 다시 단3도 위로 ' +
      five +
      '.\n' +
      base +
      'm을 눌러 3음이 어떻게 바뀌는지 들어보세요.',
    '근음과 5음은 그대로 두고 3음만 반음 내렸어요. ' + third + '에서 ' + minor + '까지의 차이를 들어보세요.',
    '단3도를 두 번 쌓은 화음이에요. ' + base + 'm에서 5음을 반음 내리면 ' + base + 'dim이 돼요.',
    '장3도를 두 번 쌓은 화음이에요. ' + base + '에서 5음을 반음 올리면 ' + base + 'aug가 돼요.',
    '7음은 ' + seven + '. 근음에서 11반음 위라 한 옥타브까지 반음이 남아요.',
    base + ' 장3화음에 단7도를 더해요. ' + base + 'maj7과 비교하면 7음만 반음 낮아요.',
    base + 'm에 단7도를 더해요. ' + base + '7과 비교하면 3음만 반음 낮고 7음은 같아요.',
  ]
  const spans = steps.map((step) => intervals[step])
  spans.push({ 6: '감5도', 7: '완전5도', 8: '증5도', 10: '단7도', 11: '장7도' }[offsets.at(-1)])
  return {
    title: base + symbol,
    name,
    text: explanations[type],
    spans,
    notes: notes.map((n, i) => ({
      ...n,
      role: ['근음', '3음', '5음', '7음'][i],
      detail: [
        '코드 이름의 기준이 되는 근음이에요. 같은 근음 위에 어떤 음을 쌓느냐에 따라 화음의 종류가 바뀌어요.',
        '근음에서 ' + offsets[1] + '반음 위의 ' + spans[0] + '예요. 장3화음과 단3화음을 가르는 음이에요.',
        '근음에서 ' + offsets[2] + '반음 위의 5음이에요. 3음과는 ' + steps[1] + '반음 떨어져 있어요.',
        '근음에서 ' + offsets[3] + '반음 위의 7음이에요. 3화음에 이 음을 더하면 7화음이 돼요.',
      ][i],
    })),
  }
}

export function buildInterval(root, distance) {
  const degree = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7][distance]
  const a = tone(root, 0, 0)
  const b = tone(root, distance, degree)
  const name = distance === 6 ? '증4도' : intervals[distance]
  const tips = [
    '',
    '바로 옆 건반까지의 거리예요. 두 음을 이어서 들어보세요.',
    '반음 두 개를 합치면 온음이 돼요.',
    '단3화음의 근음과 3음 사이예요. 반음 올리면 장3도가 돼요.',
    '장3화음의 근음과 3음 사이예요. 반음 내리면 단3도가 돼요.',
    '완전5도와 합치면 한 옥타브가 돼요.',
    '온음 세 개만큼 떨어진 트라이톤이에요. 한 옥타브를 정확히 반으로 나눠요.',
    '장3화음과 단3화음 모두 근음과 5음 사이가 완전5도예요.',
    '낮은 음을 한 옥타브 올리면 두 음 사이가 장3도로 뒤집혀요.',
    '낮은 음을 한 옥타브 올리면 두 음 사이가 단3도로 뒤집혀요.',
    '도미넌트 7화음에서 근음과 7음 사이의 거리예요.',
    '한 옥타브보다 반음 모자라요. 반음 더 올려보세요.',
    '한 옥타브예요. 두 음의 이름이 같고 높은 음의 주파수가 두 배예요.',
  ]
  return {
    title: name,
    name: distance + '반음',
    text: a.name + '에서 ' + b.name + '까지 ' + distance + '반음. ' + tips[distance],
    notes: [
      { ...a, role: '기준음' },
      { ...b, role: '+' + distance + '반음' },
    ],
  }
}

export function buildOctaves(root) {
  const notes = [-1, 0, 1].map((i) => {
    const n = tone(root, i * 12, i * 7)
    const hz = 440 * 2 ** ((n.midi - 69) / 12)
    return { ...n, hz, role: hz.toFixed(1) + ' Hz' }
  })
  return {
    title: notes[0].label + ' – ' + notes[2].label,
    name: '옥타브',
    text:
      '세 음 모두 ‘' +
      notes[1].name +
      '’예요. 한 옥타브 오를 때마다 주파수가 두 배가 되고 같은 색이 한층 연해져요.',
    notes,
  }
}

// Match the four voices from high to low. Keep the doubled tonic at both heights.
export function buildResolution(root) {
  const degrees = [
    [-10, -4, -1, 1],
    [-7, -5, 0, 4],
  ]
  const notes = cadence.flatMap((chord, side) =>
    chord.map((n, i) => tone(root, n - 60, degrees[side][i])).reverse(),
  )
  const dominant = notes[3].pitch + '7'
  const tonic = notes[5].pitch
  const strands = [1, 2].map((i) => notes[i].name + ' → ' + notes[i + 4].name)
  const moves = [
    '두 화음에서 모두 5음을 맡아요. 이 성부는 완전4도만큼 올라가요.',
    dominant + '의 3음은 이 조의 이끈음이에요. 반음 위의 으뜸음으로 향해요.',
    dominant + '의 7음이에요. 반음 내려가서 으뜸화음의 3음이 돼요.',
    '베이스가 도미넌트의 근음에서 으뜸화음의 근음까지 완전4도 올라가요.',
  ]
  const details = [
    '으뜸화음의 5음이에요. 왼쪽 화음의 베이스와 이름은 같지만 두 옥타브 높아요.',
    '이끈음이 반음 올라와 닿는 으뜸음이에요. 맨 아래 음과 한 옥타브 차이가 나요.',
    '으뜸화음의 3음이에요. 왼쪽 화음의 7음이 반음 내려와 이 음에 닿아요.',
    '가장 낮은 성부가 으뜸음으로 돌아왔어요. 같은 색 계열인 한 옥타브 위의 음도 찾아보세요.',
  ]
  return {
    title: dominant + ' → ' + tonic,
    name: 'V7 → I',
    text:
      '반음 오르는 ' +
      strands[0] +
      ', 반음 내리는 ' +
      strands[1] +
      '.\n' +
      dominant +
      '의 긴장이 으뜸화음 ' +
      tonic +
      '에서 풀려요.',
    notes: notes.map((n, i) => ({ ...n, detail: i < 4 ? moves[i] : details[i - 4] })),
    strands,
  }
}

// Indices refer to the diagram's buttons. The same groups drive sound and highlighting.
export function exercise(topic, count, action) {
  if (topic === 'resolution') {
    const voices = { hear: [0, 1, 2, 3], compare: [1, 2], up: [1], down: [2] }[action]
    return [0, 4].map((offset) => ({ indices: voices.map((i) => i + offset), duration: 1.45 }))
  }
  const indices = Array.from({ length: count }, (_, i) => i)
  const together = (topic === 'octaves') === (action === 'compare')
  if (together) return [{ indices, duration: 1.55 }]
  return indices.map((i) => ({ indices: [i], duration: 0.8 }))
}

// Each question uses the current diagram, including its selected root.
export function question(topic, root, type, distance, round) {
  if (topic === 'octaves') {
    const notes = buildOctaves(root).notes
    const [from, answer] = [
      [1, 2],
      [2, 1],
      [1, 0],
      [0, 1],
    ][round % 4]
    const ratio = answer > from ? '두 배' : '절반'
    return {
      answer,
      prompt: notes[from].label + '의 주파수와 비교해 ' + ratio + '인 음을 눌러보세요.',
      success:
        '맞아요. ' +
        notes[answer].label +
        ' (' +
        notes[answer].role +
        '). ' +
        notes[from].label +
        ' 주파수의 ' +
        ratio +
        '예요.',
      hint:
        answer > from
          ? '더 높은 음은 같은 시간에 더 많이 진동해요.'
          : '더 낮은 음은 같은 시간에 더 적게 진동해요.',
    }
  }
  if (topic === 'intervals') {
    const targets = [3, 7, 12, 4, 5, 10, 2, 6, 8, 11, 1, 9]
    let answer = targets[round % targets.length]
    if (distance === answer) answer = targets[(round + 1) % targets.length]
    const { title, notes } = buildInterval(root, answer)
    return {
      answer,
      prompt: '−와 +로 두 음의 간격을 ' + title + '로 만들어 보세요.',
      success:
        '맞아요. ' +
        notes[0].label +
        '에서 ' +
        notes[1].label +
        '까지 ' +
        answer +
        '반음이 ' +
        title +
        '예요.',
    }
  }
  if (topic === 'chords') {
    // Only allow pairs in which exactly one chord tone moves one semitone.
    const changes = [[1, 3], [0, 2], [1], [0], [5], [6, 4], [5]][type]
    const target = changes[round % changes.length]
    const from = buildChord(root, type)
    const to = buildChord(root, target)
    const answer = from.notes.findIndex((n, i) => to.notes[i].midi !== n.midi)
    const a = from.notes[answer],
      b = to.notes[answer]
    const move = a.midi > b.midi ? '내리면' : '올리면'
    return {
      answer,
      target,
      prompt: from.title + ' → ' + to.title + '. 어느 음을 반음 ' + move + ' 될까요? 원을 눌러보세요.',
      success:
        '맞아요. ' +
        a.name +
        ' → ' +
        b.name +
        '. ' +
        a.role +
        '만 반음 ' +
        move +
        ' 이렇게 바뀌어요. ' +
        from.title +
        ' → ' +
        to.title +
        '.',
      hint: '근음에서 ' + (a.midi - from.notes[0].midi) + '반음 위의 음을 찾아보세요.',
    }
  }
  const data = buildResolution(root)
  const answer = 1 + (round % 2)
  const into = data.notes[answer + 4]
  const direction = answer === 1 ? '올라가는' : '내려가는'
  return {
    answer,
    prompt: into.label + '까지 반음 ' + direction + ' 음을 왼쪽 화음에서 찾아보세요.',
    success: '맞아요. ' + data.strands[answer - 1] + '. 반음 ' + direction + ' 소리를 들어보세요.',
    hint: '오른쪽 ' + into.label + '에서 왼쪽으로 선을 따라가 보세요.',
  }
}
