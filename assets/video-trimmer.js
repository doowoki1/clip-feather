/* ClipFeather — 영상 자르기 (타임라인 구간 선택 + 미리보기 + 자르기) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, editorPanel, resultPanel, srcVideo;
  var startRange, endRange, startTime, endTime, selSummary, origDur, tlSel, tlPlay, previewBtn;
  var st = { file: null, dur: 0, start: 0, end: 0, w: 0, h: 0, hasAudio: false, previewing: false, busy: false };

  function clampRange() {
    if (!st.dur) return;
    st.start = Math.max(0, Math.min(st.start, st.dur - 0.05));
    st.end = Math.max(st.start + 0.05, Math.min(st.end, st.dur));
  }

  function syncUI() {
    clampRange();
    startRange.max = st.dur; endRange.max = st.dur;
    startRange.value = st.start; endRange.value = st.end;
    startTime.value = st.start.toFixed(2);
    endTime.value = st.end.toFixed(2);
    origDur.textContent = CF.fmtTime(st.dur);
    selSummary.textContent = CF.t('trim.summary', CF.fmtTime(st.start, true), CF.fmtTime(st.end, true), (st.end - st.start).toFixed(2));
    var left = st.dur ? (st.start / st.dur) * 100 : 0;
    var width = st.dur ? ((st.end - st.start) / st.dur) * 100 : 100;
    tlSel.style.left = left + '%';
    tlSel.style.width = width + '%';
  }

  function setStart(v) { st.start = v; if (st.start > st.end - 0.05) st.end = Math.min(st.dur, st.start + 0.05); syncUI(); }
  function setEnd(v) { st.end = v; if (st.end < st.start + 0.05) st.start = Math.max(0, st.end - 0.05); syncUI(); }

  function refreshTime() {
    if (!st.dur) return;
    var p = Math.max(0, Math.min(1, (srcVideo.currentTime || 0) / st.dur));
    tlPlay.style.left = (p * 100) + '%';
    tlPlay.hidden = false;
  }

  function loadFile(file) {
    st.previewing = false;
    CF.setStatus(statusEl, CF.t('msg.reading'), 'busy');
    CF.loadInto(srcVideo, file).then(function (info) {
      st.file = file; st.dur = info.duration; st.w = info.width; st.h = info.height; st.hasAudio = info.hasAudio;
      st.start = 0; st.end = info.duration;
      $('#file-name').textContent = CF.baseName(file.name);
      $('#file-meta').textContent = info.width + '×' + info.height + ' · ' + CF.fmtTime(info.duration) + ' · ' + CF.fmtBytes(file.size);
      $('#editor-meta').textContent = CF.fmtTime(info.duration);
      editorPanel.hidden = false; resultPanel.hidden = true;
      applyBtn.disabled = false; previewBtn.disabled = false;
      syncUI(); refreshTime();
      CF.setStatus(statusEl, CF.t('msg.ready'), 'ok');
    }).catch(function (err) {
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    });
  }

  function previewSelection() {
    if (!st.file) return;
    clampRange();
    st.previewing = true;
    try { srcVideo.currentTime = st.start; } catch (e) {}
    var p = srcVideo.play();
    if (p && p.catch) p.catch(function () {});
  }

  function apply() {
    if (st.busy || !st.file) return;
    clampRange();
    if (st.end - st.start < 0.04) { CF.setStatus(statusEl, CF.t('err.range'), 'error'); return; }
    st.previewing = false;
    try { srcVideo.pause(); } catch (e) {}
    var scale = Math.min(1, 1920 / Math.max(st.w, st.h));
    var W = CF.even(st.w * scale), H = CF.even(st.h * scale);
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var bitrate = Math.min(12000000, Math.max(2000000, Math.round(st.file.size * 8 / st.dur * 1.05)));
    st.busy = true; applyBtn.disabled = true; resultPanel.hidden = true;
    CF.setStatus(statusEl, CF.t('msg.processing', 0), 'busy');
    var selected = st.end - st.start;
    CF.renderTimeline({
      canvas: canvas,
      segments: [{ el: srcVideo, start: st.start, end: st.end }],
      draw: function (c, el, seg, t, w, h) { CF.drawCover(c, el, w, h); },
      fps: 30,
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 128000,
      hasAudio: st.hasAudio,
      onProgress: function (p) { CF.setStatus(statusEl, CF.t('msg.processing', Math.round(p * 100)), 'busy'); }
    }).then(function (res) {
      var name = CF.withSuffix(st.file.name, '-trim', res.ext);
      CF.showResult({
        blob: res.blob, name: name, mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          ['구간', CF.fmtTime(st.start, true) + ' – ' + CF.fmtTime(st.end, true) + ' (' + selected.toFixed(2) + ' s)'],
          ['해상도', W + '×' + H],
          ['형식', res.mimeInfo.kind.toUpperCase()],
          ['크기', CF.fmtBytes(res.blob.size)]
        ]
      });
      CF.setStatus(statusEl, CF.t('msg.done'), 'ok');
    }).catch(function (err) {
      console.error(err);
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    }).then(function () {
      st.busy = false; applyBtn.disabled = !st.file;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn'); editorPanel = $('#editor-panel'); resultPanel = $('#result-panel');
    srcVideo = $('#src-video'); startRange = $('#start-range'); endRange = $('#end-range');
    startTime = $('#start-time'); endTime = $('#end-time'); selSummary = $('#sel-summary'); origDur = $('#orig-dur');
    tlSel = $('#tl-sel'); tlPlay = $('#tl-play'); previewBtn = $('#preview-sel-btn');
    startRange.addEventListener('input', function () { setStart(parseFloat(startRange.value) || 0); });
    endRange.addEventListener('input', function () { setEnd(parseFloat(endRange.value) || 0); });
    startTime.addEventListener('input', function () { var v = parseFloat(startTime.value); if (!isNaN(v)) setStart(v); });
    endTime.addEventListener('input', function () { var v = parseFloat(endTime.value); if (!isNaN(v)) setEnd(v); });
    srcVideo.addEventListener('timeupdate', function () {
      refreshTime();
      if (st.previewing && srcVideo.currentTime >= st.end - 0.02) {
        st.previewing = false;
        try { srcVideo.pause(); } catch (e) {}
      }
    });
    srcVideo.addEventListener('loadedmetadata', refreshTime);
    previewBtn.addEventListener('click', previewSelection);
    applyBtn.addEventListener('click', apply);
    CF.initDrop({ onFiles: function (files) { loadFile(files[0]); } });
    CF.consumeHandoff(function (file) { loadFile(file); });
  });
})();
