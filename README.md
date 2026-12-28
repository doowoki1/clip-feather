# ClipFeather 🎬

**가입·워터마크·서버 업로드 없는 100% 브라우저 영상·쇼츠 스튜디오 — 무료 영상 도구 14종.**
`<video>` 디코딩 + `<canvas>` 프레임 그리기 + `VideoEncoder`(WebCodecs)·`MediaRecorder` 인코딩 + `Web Audio` 믹싱을 조합해, 파일을 서버로 보내지 않고 기기 안에서 자르기·변환·합성·인코딩합니다.
자매 사이트 [ImgFeather (imgfeather.com)](https://imgfeather.com/) · [MP3Feather (doowoki1.github.io/audio-feather)](https://doowoki1.github.io/audio-feather/)와 같은 방식(정적 HTML, 서버 0)입니다.

- 라이브: https://doowoki1.github.io/clip-feather/
- 문의 · 광고 · 제휴: k.doowon@gmail.com (사이트 내에서는 푸터의 작은 문의 링크와 `contact.html`에서만 안내)
- 브랜드: 딥 슬레이트·네이비 + 비비드 코랄/앰버, 첫 화면 왼쪽 글자(프라이버시 배지·헤드라인·CTA) + 오른쪽 9:16 쇼츠 프리뷰 모형 카드

## 도구 14종

| # | 도구 | 경로 | 핵심 기능 |
|---|------|------|-----------|
| ① | 쇼츠 스튜디오 | `shorts-studio.html` | 9:16 세로 **가운데 크롭 / 블러 배경** · 상단 **후킹 타이틀** · 하단 세이프존 자막(**스타일 6종**) · **내장 Web Audio BGM 8종** · 720×1280 / 1080×1920 · 실시간 캔버스 미리보기 |
| ② | 영상 자르기 | `video-trimmer.html` | 타임라인 구간 선택(슬라이더 + 0.01초 입력) · 선택 구간 미리보기 · 자르기(영상+소리) · 재생 위치 표시 |
| ③ | 9:16 쇼츠 변환 | `video-resizer.html` | 16:9 → **9:16 세로** 크롭 또는 블러 여백 · 1:1 · 4:5 · 16:9 · 원본 비율 · 1080p/720p/480p 화질 |
| ④ | 영상 무음 제거 | `remove-silence.html` | 오디오 RMS 분석으로 무음 구간 자동 검출 · 기준 dB(-45~-20) · 최소 무음 길이(0.2~2.0s) · 앞뒤 여유(ms) · 음량 그래프 · 활성 구간만 이어 붙이기 |
| ⑤ | 영상 용량 압축 | `compress-video.html` | 해상도(원본·1080p·720p·480p·360p) · 비트레이트(200~6000 kbps) · **목표 용량 프리셋(디스코드 10MB · 디스코드/카톡 20MB · 왓츠앱 16MB · 이메일 25MB, 길이 기반 비트레이트 자동 계산)** · 예상 용량·절감률 |
| ⑥ | 동영상 → GIF | `video-to-gif.html` | 구간(최대 15초) · FPS(8~20) · 가로 폭(240~480px) · **순수 JS GIF89a/LZW 인코더**(median-cut 256색, 무한 반복)로 실제 `.gif` 저장 |
| ⑦ | 자막 입히기 | `add-subtitles.html` | SRT 붙여넣기 또는 한 줄씩 텍스트 · 9:16 세이프존 하단/가운데/상단 · **스타일 6종(어두운 박스·외곽선·강조 바·반투명 박스·네온 글로우·키워드 강조/카라오케)** · 글자 크기 · 9:16/1:1/원본 비율 + 크롭/블러 |
| ⑧ | 영상 합치기 | `video-merger.html` | 여러 클립 순서 변경(↑↓)·제거 · 총 길이 표시 · 첫 영상 기준 해상도 · 포함(레터박스)/꽉 채우기(크롭) |
| ⑨ | 동영상에 음악 넣기 | `add-music.html` | **내장 BGM 8종** 또는 **MP3·WAV·M4A·AAC·OGG 업로드** · 원본 음량(0~150%) / 음악 음량(0~100%) 밸런스 슬라이더 · 재생 미리보기 |
| ⑩ | 동영상 소리 제거 | `mute-video.html` | 원클릭 오디오 트랙 제거 내보내기(해상도·화면 유지) |
| ⑪ | 동영상 속도 조절 | `video-speed.html` | 슬로우모션 `0.25×` ~ 배속 `4×`(슬라이더 + 빠른 배속) · 오디오 유지/음소거 선택 · 실제 속도 미리보기 |
| ⑫ | 쇼츠 커버·썸네일 | `video-thumbnail.html` | 원하는 프레임(슬라이더/초 입력) 캡처 · 선택적 제목 텍스트(위치·색상) · 원본/9:16(1080×1920)/16:9(1280×720) · PNG/JPG 저장 |
| ⑬ | 동영상 좌우반전 | `flip-video.html` | 좌우반전·상하반전(+90°/180° 회전 모드) · 실시간 미리보기 · 좌우반전 시 스테레오 채널 교환 · 소리 유지 |
| ⑭ | 동영상 회전 | `rotate-video.html` | 90° 시계/반시계·180° 회전(+좌우/상하반전 모드) · 실시간 미리보기 · 소리 유지 |

### 렌더링 파이프라인
- 모든 영상 도구는 **HTML5 `<video>` + `<canvas>` + `Web Audio API`** 로 프레임을 만들고, 두 가지 인코더 중 가능한 것을 자동으로 고릅니다.
- **WebCodecs 고속 H.264 MP4(기본)**: 브라우저가 `VideoEncoder`(`avc1.*`)와 `AudioEncoder`(`mp4a.40.2` 또는 `opus`)를 지원하면, 프레임을 seek으로 하나씩 캡처해 `VideoEncoder`로 H.264 인코딩하고 저장소에 동봉된 로컬 `vendor/mp4-muxer.js`(mp4-muxer v5.2.2, MIT)로 MP4 컨테이너에 씁니다. 실시간 재생을 기다리지 않고 프레임을 하나씩 직접 인코딩합니다(하드웨어 인코더 환경에서 특히 빠르며, 헤드리스 Chromium의 소프트웨어 인코더 측정값은 아래 검증 기록 참고). 오디오는 `OfflineAudioContext`로 원본·BGM을 오프라인 믹스한 뒤 `AudioEncoder`로 인코딩합니다.
- **MediaRecorder 폴백**: WebCodecs 미지원 브라우저이거나 인코딩 예외가 나면 기존 방식(실시간 캔버스 캡처 + `MediaRecorder`, MP4 또는 WebM 자동 선택)으로 안전하게 전환합니다. 어느 방식인지는 도구 설정 아래(`#format-note`)에 항상 표시됩니다.
- GIF는 캔버스 프레임을 seek 방식으로 캡처해 자체 GIF89a 인코더(`assets/gif.js`)로 씁니다. 썸네일 도구는 PNG/JPG로 바로 저장합니다(video-thumbnail.js).
- BGM(`assets/bgm.js`)은 Web Audio로 즉시 합성하는 무료 음원 **8종**(잔잔한 피아노·로파이·신나는 비트·웅장한 시네마틱·고요한 앰비언트·발랄한 마림바·힙합 붐뱁·레트로 게임)이라 외부 파일을 내려받지 않습니다.

### 도구 간 바로 보내기
- 결과 패널 아래 **"다음 작업으로 바로 보내기"** 칩(현재 도구 제외 13개)이 표시됩니다.
- 결과 영상을 브라우저 로컬 **IndexedDB(`cf_handoff`)** 에 임시 보관(최대 1시간, 사용 즉시 삭제)하고 다음 도구 페이지로 `?h=<id>`로 넘겨 자동으로 엽니다. IndexedDB를 쓸 수 없으면 `sessionStorage`로 대체합니다. 파일은 어떤 서버로도 전송되지 않습니다.

## SEO · 다국어 · 가이드
- `/`(ko), `/en/`(en), `/ja/`(ja) 각 **27페이지**(홈 + 도구 14 + `privacy`·`terms`·`contact` + 키워드 랜딩 5 + `guides.html` 허브 + 가이드 3편) = **81페이지** + `404.html`, `sitemap.xml`(81 URL, `<lastmod>2026-12-19</lastmod>`), `robots.txt`, `manifest.webmanifest`.
- **키워드 랜딩 5종**(엔진 연결): `mov-to-mp4.html`, `webm-to-mp4.html`(변환기 내장), `video-compressor-discord.html`(압축기 + `data-preset="discord10"`), `shorts-cover-maker.html`(썸네일 도구 내장), `auto-captions-guide.html`(Article 가이드).
- **가이드 허브 `guides.html` + 가이드 3편**: `guide-shorts-editing.html`, `guide-video-compression.html`, `guide-subtitles.html` (`Article` + `FAQPage` + `BreadcrumbList` JSON-LD).
- 도구 페이지마다 고유 `FAQPage`(ko/en 5문항, ja 7문항) + `SoftwareApplication` + `BreadcrumbList` JSON-LD, 홈은 `FAQPage` + `WebSite` + `BreadcrumbList`.
- **일본어(`/ja/`) 보강**: 모든 페이지에 일본어 전용 FAQ·상세 해설을 추가해, 27페이지 전부 일본어 본문 글자 수가 한국어 본문 글자 수 이상(1.09~1.33배)입니다.
- 모든 페이지 머리에 CSP 메타: `default-src 'none'; script-src 'self' 'sha256-…'(JSON-LD 해시); …` — `'unsafe-eval'` 없음, 인라인 스크립트는 JSON-LD 해시만, 외부 요청 0건.
- 자체 제작 JS 19종은 허용 도메인 가드 + 난독화·압축 번들로 배포합니다(원본은 저장소 밖 `work/js-originals/clip-feather/`). `vendor/mp4-muxer.js`는 MIT 라이선스 원문 그대로 동봉합니다(`vendor/mp4-muxer.LICENSE.txt`).

## 구조
```
index.html · en/ · ja/         정적 페이지 81장 + 404.html
assets/style.css               공통 스타일 (딥 네이비 + 코랄/앰버)
assets/engine.js               영상 엔진(i18n, 로딩, 그리기, 자막 6종 스타일, renderTimeline, WebCodecs 고속 MP4, handoff)
assets/bgm.js                  내장 BGM 합성기 8종
assets/gif.js                  GIF89a 인코더 (median-cut + LZW)
assets/shorts-studio.js …      도구별 스크립트 13종(뒤집기·회전 공용 flip-rotate.js 포함) + convert-mp4.js(랜딩 변환기)
assets/site.js                 헤더 메뉴 · 이메일 복사
vendor/mp4-muxer.js            로컬 MP4 먹서(번들, 외부 CDN 0)
assets/og.png (1200×630) · favicon.svg · icon-192/512.png · apple-touch-icon.png
sitemap.xml · robots.txt · manifest.webmanifest
```

## 로컬에서 보기
```
python3 -m http.server 8140 --directory clip-feather
# http://127.0.0.1:8140/
```
빌드 산출물은 정적 파일이므로 별도 빌드가 필요 없습니다. 페이지를 다시 생성하려면 저장소 밖의 `work/clip-feather-build/build.py`(ko/en/ja 데이터는 `data_site.py`·`data_tools.py`·`data_seo.py`)를 실행합니다. `build.py`는 `assets/i18n.js`를 평문으로 다시 쓰므로, 빌드 후에는 `work/js-originals/` 백업을 갱신하고 `work/js-tools/reapply_clip_feather.py`로 난독화·도메인 가드를 다시 적용하세요.

## 소유확인 (Search Console / 네이버)

홈 3개 언어 `<head>`에 주석 처리된 `google-site-verification` / `naver-site-verification` 메타태그 자리가 있습니다. 코드 발급 후 content 값을 넣고 주석을 푼 뒤 사이트맵을 제출하세요.
