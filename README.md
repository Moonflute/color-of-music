# Chroma

[웹앱 열기](https://moonflute.github.io/color-of-music/) · [별자리](https://moonflute.github.io/color-of-music/#stars) · [흐름](https://moonflute.github.io/color-of-music/#flow) · [톤네츠](https://moonflute.github.io/color-of-music/#mesh)

iPhone은 Safari의 **공유 → 홈 화면에 추가**, Android는 Chrome 메뉴의 **홈 화면에 추가 → 설치**를 사용하세요. 처음 온라인으로 앱 파일을 내려받으면 인터넷 연결 없이도 기본 예제와 기기에 있는 MIDI 파일을 재생할 수 있습니다.

같은 MIDI 구간을 세 가지 시각화로 비교하는 브라우저용 화성 뷰어입니다. 재생 중에도 화면을 바꿀 수 있습니다. 파일은 브라우저 안에서만 처리합니다.

## 첫 비교

기본 예제에서 재생 버튼을 누르고 첫 두 코드 Cmaj7 → Am7을 들어 보세요.

- **별자리**에서 C, E, G는 자리를 유지하고 B가 A로 바뀝니다. 같은 이름의 음은 옥타브에 상관없이 같은 위치와 색으로 표시합니다. 곡선은 각 음을 강조하는 효과입니다.
- **흐름**에서 세로선은 현재 시각입니다. 같은 구간에서도 실제 베이스는 C에서 A로 내려가고 B는 C로 올라갑니다. 높이는 음역을 나타냅니다. 선은 음높이를 기준으로 추정한 연결입니다.
- **톤네츠**에서 오른쪽은 완전5도, 오른쪽 위는 장3도, 오른쪽 아래는 단3도입니다. 격자에 같은 음이 반복되어 화음 사이의 공통 변을 볼 수 있습니다.

아래 코드 버튼을 누르면 해당 구간으로 이동합니다. 설정에서 음 이름과 빛의 세기를 조절하거나 기본 예제로 돌아갈 수 있습니다.

## 실행

Node.js 22.12 이상과 npm이 필요합니다.

```sh
npm ci
npm run dev
```

터미널에 표시되는 주소를 브라우저에서 엽니다. 테스트는 `npm test`, 정적 빌드는 `npm run build`로 실행합니다. 결과물은 `dist/`에 생성됩니다.

## 입력과 한계

**MIDI 열기** 또는 드래그 앤 드롭으로 .mid, .midi 파일을 선택합니다. 최대 5MB, 1시간, 10만 음까지 지원합니다. 악보 이미지, MusicXML, MP3, WAV는 아직 지원하지 않습니다.

- `src/music.js`에서 4분음표 구간마다 음의 지속 시간과 세기를 바탕으로 최대 6개 음을 고르고 Tonal로 코드를 추정합니다. 경과음, 전위, 빠른 변화, 아르페지오가 많은 곡에서는 오차가 날 수 있습니다. 쉼은 —, 분석되지 않은 화음은 …로 표시합니다.
- `src/audio.js`에서 Web Audio로 음을 합성합니다. MIDI의 템포 변화를 반영하며 화면의 BPM은 시작 템포입니다. 타악기 트랙과 페달, 악기별 음색, 피치 벤드는 재현하지 않습니다.
- `src/scene.js`에서 세 시안을 Canvas 2D로 렌더링합니다. 별자리의 깊이감은 평면 위에서 빛과 궤도로 표현했습니다.

## GitHub Pages 배포

`main`에 푸시하면 [GitHub Actions](https://github.com/Moonflute/color-of-music/actions/workflows/pages.yml)가 의존성 설치, 테스트, 빌드 순으로 실행합니다. 모든 단계가 성공하면 `dist/`를 GitHub Pages에 배포합니다. Actions 화면에서 **Run workflow**로 다시 배포할 수도 있습니다. 빌드 단계에서 오프라인 캐시 버전과 파일 목록을 자동으로 갱신합니다.
