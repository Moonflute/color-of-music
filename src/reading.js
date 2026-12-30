import { pitch } from './music.js'
import { transform, directions, roles, keyName, note } from './harmony.js'

export const guides = {
  mesh: [
    '톤네츠 · 음정의 격자',
    '한 손가락으로 끌어 이동하고, 두 손가락을 벌리거나 모아 배율을 바꿉니다. 마우스 휠도 사용할 수 있습니다. 오른쪽 위 과녁 버튼을 누르면 원래 위치와 크기로 돌아갑니다. 오른쪽은 완전5도, 오른쪽 위는 장3도, 오른쪽 아래는 단3도입니다. 위로 솟은 삼각형은 장3화음, 아래로 향한 삼각형은 단3화음입니다. 실선은 현재 화음, 점선은 다음 연결, 이중 원은 공통음입니다. 격자나 아래 음을 누르면 소리가 납니다. 한 음씩 누르면 화살표가 다장조의 다음 음을 가리킵니다. 코드 쌓기에서 여러 음을 고르면 함께 들을 수 있습니다. 같은 음을 다시 누르면 선택이 풀리고, 비우기를 누르면 곡의 화음으로 돌아갑니다.',
  ],
  plr: [
    '신리만 · 3화음 변환',
    '7화음 등은 근음·3음·5음으로 줄입니다. P는 같은으뜸음, L은 이끈음 교환, R은 나란한조 변환입니다. 두 음을 축으로 삼각형을 뒤집어 나머지 한 음을 바꿉니다. 진행에서는 다음 코드까지 가능한 최단 경로 하나의 첫 변환을 강조합니다. P·L·R을 누르면 다른 이웃도 볼 수 있습니다.',
  ],
  function: [
    '기능화성 · 조성 안에서의 역할',
    '파랑은 토닉(T), 초록은 서브도미넌트(S), 주황은 도미넌트(D)입니다. 채운 원은 현재 코드, 점선 원은 다음 코드입니다. 장조와 단조에서 자주 쓰는 기능을 간략화했습니다. 단조에서는 장화음 V와 이끈음 감화음을 기준으로 삼습니다. 전위 숫자는 생략합니다.',
  ],
  voices: [
    '성부 진행 · 음의 이동',
    '왼쪽은 현재, 오른쪽은 다음 코드입니다. 위로 갈수록 높은 음입니다. 숫자는 옥타브, 화살표는 반음 단위의 이동량입니다. 성부가 교차하지 않도록 음높이 순서와 이동 거리를 기준으로 연결을 추정합니다. 재생 중 빛은 다음 코드로 이동할 방향을 보여줍니다.',
  ],
}
const list = (tones) => tones.map(pitch).join(' · ')
export function reading(view, data, op) {
  const { ch, next, key, shared, from, to, path, currentRole: a, nextRole: b, rows } = data
  const pair = ch.label + (next ? '  →  ' + next.label : '')
  const common = shared.length ? '공통음 ' + list(shared) : '공통음 없음'
  if (!ch.tones.length) return ['쉼', next ? '다음 코드  ' + next.label : '마지막 구간']
  if (view === 'mesh')
    return [next ? pair + '　' + common : ch.label + ' · 마지막 코드', '↗ 장3도　 → 완전5도　 ↘ 단3도']
  if (view === 'plr') {
    if (!from) return ['장·단3화음을 찾지 못했어요', '현재 음을 톤네츠에 표시했어요.']
    if (!op && !path?.length)
      return [
        !next
          ? '마지막 코드'
          : to
            ? '기본 3화음 유지 · ' + from.label
            : '다음 코드에 적용할 수 없는 변환',
        'P · L · R을 눌러 이웃 화음을 비교해 보세요.',
      ]
    const edge = op ? transform(from, op) : path[0]
    const { out, into, shared, delta } = edge
    const title =
      !op && path.length > 1
        ? from.label + ' → ' + to.label + '　최단 경로 ' + path.map((e) => e.op).join('·')
        : from.label + ' → ' + edge.to.label + '　' + edge.op + ' · ' + directions[edge.op]
    const prefix = !op && path.length > 1 ? '첫 변환 · ' : ''
    return [
      title,
      prefix +
        '공통음 ' +
        list(shared) +
        '　' +
        pitch(out) +
        ' → ' +
        pitch(into) +
        '  ' +
        (delta > 0 ? '↑' : '↓') +
        (Math.abs(delta) === 1 ? '반음' : '온음'),
    ]
  }
  if (view === 'function') {
    const now = a.reason || roles[a.role].label
    const after = b.reason || roles[b.role].label
    const relation =
      a.role === 'D' && b.role === 'T' && b.i === 0
        ? '도미넌트 → 토닉 · 해결'
        : a.role === b.role && a.i !== -1 && b.i !== -1
          ? now + ' 유지'
          : now + ' → ' + after
    return [
      next ? pair + '　' + a.roman + ' → ' + b.roman : ch.label + ' · ' + a.roman,
      keyName(key) + '　' + (next ? relation : now),
    ]
  }
  if (!next) return ['마지막 코드', '반복 재생을 켜면 첫 코드로 이어져요.']
  const held = rows.filter((r) => r.delta === 0)
  const steps = rows.filter((r) => Math.abs(r.delta) === 1)
  const count = (n) => rows.filter((r) => r.delta * n > 0).length
  const info = steps.length
    ? '반음 이동　' +
      steps
        .slice(0, 3)
        .map((r) => note(r.a) + ' → ' + note(r.b))
        .join('  ·  ')
    : '상행 ' + count(1) + '　하행 ' + count(-1) + '　유지 ' + held.length
  return [pair + '　성부 연결 추정', info]
}
