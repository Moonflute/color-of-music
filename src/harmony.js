import { pitch } from './music.js'
export const pc = (n) => ((n % 12) + 12) % 12
export const note = (n) => pitch(n) + (Math.floor(n / 12) - 1)
export const directions = { P: '같은으뜸음', L: '이끈음 교환', R: '나란한조' }
export const roles = {
  T: { label: '토닉', color: '#83baff', light: '#205fba' },
  S: { label: '서브도미넌트', color: '#58e4c2', light: '#00755c' },
  D: { label: '도미넌트', color: '#ff8a82', light: '#bb4232' },
  X: { label: '미분류', color: '#b8afcd', light: '#635c79' },
}
export const roleColor = (role, light) => (light ? roles[role].light : roles[role].color)

export function triad(ch) {
  if (!['major', 'minor'].includes(ch?.quality)) return null
  const { root, quality } = ch
  const minor = quality === 'minor'
  return {
    root,
    quality,
    label: pitch(root) + (minor ? 'm' : ''),
    tones: [root, pc(root + (minor ? 3 : 4)), pc(root + 7)],
  }
}

// P, L and R are involutions. Each reflects a triangle over a shared edge.
export function transform(from, op) {
  const minor = from.quality === 'minor'
  const delta = { P: 0, L: 4, R: -3 }[op]
  const to = triad({
    root: pc(from.root + delta * (minor ? -1 : 1)),
    quality: minor ? 'major' : 'minor',
  })
  const shared = from.tones.filter((n) => to.tones.includes(n))
  const out = from.tones.find((n) => !shared.includes(n))
  const into = to.tones.find((n) => !shared.includes(n))
  return { op, to, shared, out, into, delta: pc(into - out + 6) - 6 }
}

export function route(from, to) {
  if (!from || !to) return null
  const queue = [{ current: from, path: [] }]
  const seen = new Set([from.label])
  for (const { current, path } of queue) {
    if (current.label === to.label) return path
    for (const op of Object.keys(directions)) {
      const edge = transform(current, op)
      if (seen.has(edge.to.label)) continue
      seen.add(edge.to.label)
      queue.push({ current: edge.to, path: [...path, edge] })
    }
  }
  return null
}

// Index 0–11 denotes a major tonic, 12–23 a minor tonic.
// @tonejs/midi exposes the major key associated with a key signature even in minor.
export function keyAt(song, time) {
  const mark = song.signatures?.findLast((s) => s.time <= time)
  if (mark) {
    const fifths = 'Cb Gb Db Ab Eb Bb F C G D A E B F# C#'.split(' ').indexOf(mark.key) - 7
    if (fifths >= -7) return mark.scale === 'minor' ? 12 + pc(fifths * 7 + 9) : pc(fifths * 7)
  }
  return song.key
}

export function estimateKey(notes) {
  const counts = Array(12).fill(0)
  for (const n of notes) counts[n.midi % 12] += n.duration * n.velocity
  // Krumhansl–Kessler pitch-class profiles, correlated against sounding time.
  const profiles = [
    [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
  ]
  let best = -Infinity,
    key = 0
  profiles.forEach((profile, mode) => {
    const avg = profile.reduce((a, b) => a + b) / 12
    const weights = profile.map((x) => x - avg)
    const norm = Math.hypot(...weights)
    for (let tonic = 0; tonic < 12; tonic++) {
      const score = weights.reduce((sum, w, i) => sum + w * counts[(tonic + i) % 12], 0) / norm
      if (score > best) {
        best = score
        key = mode * 12 + tonic
      }
    }
  })
  return key
}

const tonics = 'C D♭ D E♭ E F F♯ G A♭ A B♭ B C C♯ D E♭ E F F♯ G G♯ A B♭ B'.split(' ')
export const keyName = (k) => tonics[k] + (k >= 12 ? ' 단조' : ' 장조')
const scales = [
  [
    [0, 'major', 'I', 'T'],
    [2, 'minor', 'ii', 'S'],
    [4, 'minor', 'iii', 'T'],
    [5, 'major', 'IV', 'S'],
    [7, 'major', 'V', 'D'],
    [9, 'minor', 'vi', 'T'],
    [11, 'dim', 'vii°', 'D'],
  ],
  [
    [0, 'minor', 'i', 'T'],
    [2, 'dim', 'ii°', 'S'],
    [3, 'major', 'III', 'T'],
    [5, 'minor', 'iv', 'S'],
    [7, 'major', 'V', 'D'],
    [8, 'major', 'VI', 'S'],
    [11, 'dim', 'vii°', 'D'],
  ],
]
function scaleName(key, index, n) {
  const naturals = [0, 2, 4, 5, 7, 9, 11]
  const letters = 'CDEFGAB'
  const k = (letters.indexOf(tonics[key][0]) + index) % 7
  const change = pc(n - naturals[k] + 6) - 6
  return letters[k] + (change > 0 ? '♯' : '♭').repeat(Math.abs(change))
}
export function degrees(key) {
  return scales[Number(key >= 12)].map(([offset, quality, roman, role], i) => {
    const root = pc(key + offset)
    return {
      root,
      quality,
      roman,
      role,
      i,
      label: scaleName(key, i, root) + { major: '', minor: 'm', dim: '°' }[quality],
    }
  })
}

export function analyze(ch, key, next) {
  const other = { i: -1, roman: '—', role: 'X', label: ch?.label, reason: '화음 미확정' }
  if (!ch?.quality) return other
  const scale = degrees(key)
  const has = (interval) => ch.tones.includes(pc(ch.root + interval))
  const seventh = has(11) ? 'maj7' : has(10) ? '7' : ch.quality === 'dim' && has(9) ? '°7' : ''
  const compatible = scale.find((d) => d.root === ch.root && d.quality === ch.quality)
  const target = scale.find((d) => d.root === next?.root && d.quality === next.quality && d.i !== 6)
  if (target && ch.quality === 'major' && has(10) && target.i !== 0 && pc(ch.root - target.root) === 7)
    return { ...other, role: 'D', roman: 'V7/' + target.roman, reason: '부속7화음' }
  if (!compatible) return { ...other, reason: '기본 분류 밖' }
  const allowed = key < 12 ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10, 11]
  if (!ch.tones.every((n) => allowed.includes(pc(n - key)))) return { ...other, reason: '기본 음계 밖' }
  let roman = compatible.roman + seventh
  if (ch.quality === 'dim' && seventh)
    roman = compatible.roman.replace('°', seventh === '7' ? 'ø7' : '°7')
  return { ...compatible, roman }
}

// Ordered alignment minimises total semitone travel while allowing entries and exits.
export function voices(left, right) {
  const memo = new Map()
  function match(i, j) {
    if (i === left.length && j === right.length) return { cost: 0, rows: [] }
    const key = i + ',' + j
    if (memo.has(key)) return memo.get(key)
    const choices = []
    const add = (a, b, cost) => {
      const tail = match(i + Number(a != null), j + Number(b != null))
      choices.push({
        cost: cost + tail.cost,
        rows: [{ a, b, delta: a == null || b == null ? null : b - a }, ...tail.rows],
      })
    }
    if (i < left.length && j < right.length) add(left[i], right[j], Math.abs(right[j] - left[i]))
    if (left.length - i > right.length - j) add(left[i], null, 0)
    if (left.length - i < right.length - j) add(null, right[j], 0)
    const best = choices.sort((a, b) => a.cost - b.cost)[0]
    memo.set(key, best)
    return best
  }
  return match(0, 0).rows.reverse()
}

export function inspect(song, index, key, loop) {
  const ch = song.chords[index]
  const next = song.chords[index + 1] ?? (loop && song.chords.length > 1 ? song.chords[0] : null)
  const from = triad(ch),
    to = triad(next)
  return {
    ch,
    next,
    key,
    from,
    to,
    previous: song.chords[index - 1],
    path: route(from, to),
    shared: ch.tones.filter((n) => next?.tones.includes(n)),
    rows: voices(ch.notes, next?.notes || []),
    currentRole: analyze(ch, key, next),
    nextRole: analyze(next, key, song.chords[index + 2]),
  }
}
