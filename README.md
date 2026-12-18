# ClipFeather 🎬

**가입·워터마크·서버 업로드 없는 100% 브라우저 영상·쇼츠 스튜디오 — 무료 영상 도구 8종.**
`<video>` 디코딩 + `<canvas>` 프레임 그리기 + `MediaRecorder` 인코딩 + `Web Audio` 믹싱을 조합해, 파일을 서버로 보내지 않고 기기 안에서 자르기·변환·합성·인코딩합니다.
자매 사이트 [ImgFeather (imgfeather.com)](https://imgfeather.com/) · [MP3Feather (doowoki1.github.io/audio-feather)](https://doowoki1.github.io/audio-feather/)와 같은 방식(정적 HTML, 서버 0)입니다.

- 라이브: https://doowoki1.github.io/clip-feather/
- 문의 · 광고 · 제휴: k.doowon@gmail.com (사이트 내에서는 푸터의 작은 문의 링크와 `contact.html`에서만 안내)
- 브랜드: 딥 슬레이트·네이비 + 비비드 코랄/앰버, 첫 화면 왼쪽 글자(프라이버시 배지·헤드라인·CTA) + 오른쪽 9:16 쇼츠 프리뷰 모형 카드

## 도구 8종

| # | 도구 | 경로 | 핵심 기능 |
|---|------|------|-----------|
| ① | 쇼츠 스튜디오 | `shorts-studio.html` | 9:16 세로 **가운데 크롭 / 블러 배경** · 상단 **후킹 타이틀**(코랄·앰버·네이비) · 하단 세이프존 자막(SRT 또는 한 줄씩) · **내장 Web Audio BGM 3종**(잔잔한 피아노·로파이·신나는 비트, 볼륨 조절) · 720×1280 / 1080×1920 · 실시간 캔버스 미리보기 |
| ② | 영상 자르기 | `video-trimmer.html` | 타임라인 구간 선택(슬라이더 + 0.01초 입력) · 선택 구간 미리보기 · 자르기(영상+소리) · 재생 위치 표시 |
| ③ | 9:16 쇼츠 변환 | `video-resizer.html` | 16:9 → **9:16 세로** 크롭 또는 블러 여백 · 1:1 · 4:5 · 16:9 · 원본 비율 · 1080p/720p/480p 화질 |
| ④ | 영상 무음 제거 | `remove-silence.html` | 오디오 RMS 분석으로 무음 구간 자동 검출 · 기준 dB(-45~-20) · 최소 무음 길이(0.2~2.0s) · 앞뒤 여유(ms) · 음량 그래프(클릭으로 위치 미리보기) · 활성 구간만 이어 붙이기 |
| ⑤ | 영상 용량 압축 | `compress-video.html` | 해상도(원본·1080p·720p·480p·360p) · 동영상 비트레이트(200~6000 kbps) · 오디오 비트레이트 · 빠른 프리셋 · 예상 용량 · 원본 대비 절감률 |
| ⑥ | 동영상 → GIF | `video-to-gif.html` | 구간(최대 15초) · FPS(8~20) · 가로 폭(240~480px) · **순수 JS GIF89a/LZW 인코더**(median-cut 256색, 무한 반복)로 실제 `.gif` 저장 |
| ⑦ | 자막 입히기 | `add-subtitles.html` | SRT 붙여넣기 또는 한 줄씩 텍스트 · 9:16 세이프존 하단/가운데/상단 · 반투명 박스·외곽선·강조 바 · 글자 크기 · 9:16/1:1/원본 비율 + 크롭/블러 |
| ⑧ | 영상 합치기 | `video-merger.html` | 여러 클립 순서 변경(↑↓)·제거 · 총 길이 표시 · 첫 영상 기준 해상도 · 포함(레터박스)/꽉 채우기(크롭) |

### 렌더링 파이프라인
- 모든 도구는 **HTML5 `<video>` + `<canvas>` + `MediaRecorder` + `Web Audio API`** 로 실시간 렌더링합니다(외부 WASM·CDN 없음, 30MB 다운로드 없음). 렌더링 시간은 대체로 영상 길이만큼 걸립니다.
- **MP4/WebM 자동 선택**: `MediaRecorder.isTypeSupported`로 MP4(`avc1` 계열)를 먼저 확인하고, 지원하면 `.mp4`, 아니면 `.webm`으로 저장합니다. 현재 브라우저의 저장 형식은 모든 도구의 설정 패널 아래에 항상 표시됩니다.
- GIF는 캔버스 프레임을 seek 방식으로 캡처해 자체 GIF89a 인코더(`assets/gif.js`)로 씁니다.
- BGM(`assets/bgm.js`)은 Web Audio로 즉시 합성하는 무료 음원이라 외부 파일을 내려받지 않습니다.

### 도구 간 바로 보내기
- 결과 패널 아래 **"다음 작업으로 바로 보내기"** 칩(현재 도구 제외 7개)이 표시됩니다.
- 결과 영상을 브라우저 로컬 **IndexedDB(`cf_handoff`)** 에 임시 보관(최대 1시간, 사용 즉시 삭제)하고 다음 도구 페이지로 `?h=<id>`로 넘겨 자동으로 엽니다. IndexedDB를 쓸 수 없으면 `sessionStorage`로 대체합니다. 파일은 어떤 서버로도 전송되지 않습니다.

## 다국어 · SEO · 보안
- `/`(ko), `/en/`(en), `/ja/`(ja) 각 12페이지(홈 + 도구 8 + `privacy`·`terms`·`contact`) = **36페이지** + `404.html`, `sitemap.xml`(36 URL), `robots.txt`, `manifest.webmanifest`.
- 도구 페이지마다 고유 `FAQPage`(5문항) + `SoftwareApplication` + `BreadcrumbList` JSON-LD, 홈은 `FAQPage` + `WebSite` + `BreadcrumbList`.
- 모든 페이지 머리에 CSP 메타: `default-src 'none'; script-src 'self' 'sha256-…'(JSON-LD 해시); …` — `'unsafe-eval'` 없음, 인라인 스크립트는 JSON-LD 해시만, `innerHTML` 미사용, 외부 요청 0건.
- `assets/i18n.js`는 `tools`(저장소 밖 빌드 스크립트)에서 생성한 ko/en/ja UI 사전입니다.

## 구조
```
index.html · en/ · ja/         정적 페이지 36장 + 404.html
assets/style.css               공통 스타일 (딥 네이비 + 코랄/앰버)
assets/engine.js               영상 엔진(i18n, 로딩, 그리기, 자막/타이틀, renderTimeline, handoff)
assets/bgm.js                  내장 BGM 합성기
assets/gif.js                  GIF89a 인코더 (median-cut + LZW)
assets/shorts-studio.js …      도구별 스크립트 8종
assets/site.js                 헤더 메뉴 · 이메일 복사
assets/og.png (1200×630) · favicon.svg · icon-192/512.png · apple-touch-icon.png
sitemap.xml · robots.txt · manifest.webmanifest
```

## 로컬에서 보기
```
python3 -m http.server 8140 --directory clip-feather
# http://127.0.0.1:8140/
```
빌드 산출물은 정적 파일이므로 별도 빌드가 필요 없습니다. 페이지를 다시 생성하려면 저장소 밖의 `work/clip-feather-build/build.py`(ko/en/ja 데이터는 `data_site.py`·`data_tools.py`)를 실행합니다.
