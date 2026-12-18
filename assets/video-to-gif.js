/* ClipFeather — 동영상 → GIF (구간·FPS·폭 설정 + 순수 JS GIF89a 인코더) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, editorPanel, resultPanel, srcVideo;
  var startRange, endRange, startTime, endTime, tlSel, tlPlay, fpsSel, widthSel, summaryEl;
  var st = { file: null, dur: 0, start: 0, end: 0, w: 0, h: 0, hasAudio: false, busy: false };
  var MAX_RANGE = 15;

  function clampRange() {
    if (!st.dur) return;
    st.start = Math.max(0, Math.min(st.start, st.dur - 0.05));
    st.end = Math.max(st.start + 0.05, Math.min(st.end, st.dur));
  }

  function targetDims() {
    var W = parseInt(widthSel.value, 10) || 320;
    var H = Math.max(2, Math.round(W * st.h / st.w / 2) * 2);
    return { W: W, H: H };
  }

  function updateSummary() {
    clampRange();
    var fps = parseInt(fpsSel.value, 10) || 12;
    var d = targetDims();
    var frames = Math.max(1, Math.round((st.end - st.start) * fps));
    summaryEl.textContent = CF.t('gif.summary', frames, d.W, d.H, (st.end - st.start).toFixed(1));
  }

  function syncUI() {
    if (!st.dur) return;
    clampRange();
    startRange.max = st.dur; endRange.max = st.dur;
    startRange.value = st.start; endRange.value = st.end;
    startTime.value = st.start.toFixed(2);
    endTime.value = st.end.toFixed(2);
    tlSel.style.left = (st.start / st.dur * 100) + '%';
    tlSel.style.width = ((st.end - st.start) / st.dur * 100) + '%';
    updateSummary();
  }

  function setStart(v) { st.start = v; if (st.start > st.end - 0.05) st.end = Math.min(st.dur, st.start + 0.05); syncUI(); }
  function setEnd(v) { st.end = v; if (st.end < st.start + 0.05) st.start = Math.max(0, st.end - 0.05); syncUI(); }

  function refreshTime() {
    if (!st.dur) return;
    tlPlay.style.left = (Math.max(0, Math.min(1, (srcVideo.currentTime || 0) / st.dur)) * 100) + '%';
  }

  function loadFile(file) {
    CF.setStatus(statusEl, CF.t('msg.reading'), 'busy');
    CF.loadInto(srcVideo, file).then(function (info) {
      st.file = file; st.dur = info.duration; st.w = info.width; st.h = info.height; st.hasAudio = info.hasAudio;
      st.start = 0; st.end = Math.min(info.duration, 3);
      $('#file-name').textContent = CF.baseName(file.name);
      $('#file-meta').textContent = info.width + '×' + info.height + ' · ' + CF.fmtTime(info.duration) + ' · ' + CF.fmtBytes(file.size);
      $('#editor-meta').textContent = CF.fmtTime(info.duration);
      editorPanel.hidden = false; resultPanel.hidden = true;
      applyBtn.disabled = false;
      syncUI(); refreshTime();
      CF.setStatus(statusEl, CF.t('msg.ready'), 'ok');
    }).catch(function (err) {
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    });
  }

  function apply() {
    if (st.busy || !st.file) return;
    clampRange();
    var span = st.end - st.start;
    if (span > MAX_RANGE) { CF.setStatus(statusEl, CF.t('gif.long'), 'error'); return; }
    if (span < 0.1) { CF.setStatus(statusEl, CF.t('gif.short'), 'error'); return; }
    var fps = parseInt(fpsSel.value, 10) || 12;
    var d = targetDims(), W = d.W, H = d.H;
    var total = Math.max(1, Math.round(span * fps));
    var work = document.createElement('canvas');
    work.width = W; work.height = H;
    var ctx = work.getContext('2d');
    var frames = [];
    st.busy = true; applyBtn.disabled = true; resultPanel.hidden = true;
    try { srcVideo.pause(); } catch (e) {}
    CF.setStatus(statusEl, CF.t('gif.capturing', 0, total), 'busy');

    (async function () {
      for (var i = 0; i < total; i++) {
        var t = st.start + i / fps;
        if (t > st.end) t = st.end - 0.001;
        if (t > st.dur - 0.001) t = st.dur - 0.001;
        await CF.seek(srcVideo, Math.max(0, t));
        CF.drawCover(ctx, srcVideo, W, H);
        frames.push(ctx.getImageData(0, 0, W, H));
        if (i % 2 === 0) {
          CF.setStatus(statusEl, CF.t('gif.capturing', i + 1, total), 'busy');
          await new Promise(function (r) { setTimeout(r, 0); });
        }
      }
      CF.setStatus(statusEl, CF.t('gif.encoding', 0), 'busy');
      var delayCs = Math.max(2, Math.round(100 / fps));
      return CF.GIF.encode(frames, W, H, delayCs, function (p) {
        CF.setStatus(statusEl, CF.t('gif.encoding', Math.round(p * 100)), 'busy');
      });
    })().then(function (blob) {
      var name = CF.withSuffix(st.file.name, '-anim', 'gif');
      CF.showResult({
        kind: 'gif', blob: blob, name: name,
        stats: [
          [CF.t('gif.stat.frames'), String(total)],
          ['FPS', String(fps)],
          [CF.t('common.res'), W + '×' + H],
          [CF.t('common.size'), CF.fmtBytes(blob.size)]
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
    startTime = $('#start-time'); endTime = $('#end-time'); tlSel = $('#tl-sel'); tlPlay = $('#tl-play');
    fpsSel = $('#fps-select'); widthSel = $('#width-select'); summaryEl = $('#gif-summary');
    startRange.addEventListener('input', function () { setStart(parseFloat(startRange.value) || 0); });
    endRange.addEventListener('input', function () { setEnd(parseFloat(endRange.value) || 0); });
    startTime.addEventListener('input', function () { var v = parseFloat(startTime.value); if (!isNaN(v)) setStart(v); });
    endTime.addEventListener('input', function () { var v = parseFloat(endTime.value); if (!isNaN(v)) setEnd(v); });
    fpsSel.addEventListener('change', updateSummary);
    widthSel.addEventListener('change', updateSummary);
    srcVideo.addEventListener('timeupdate', refreshTime);
    srcVideo.addEventListener('loadedmetadata', refreshTime);
    applyBtn.addEventListener('click', apply);
    CF.initDrop({ onFiles: function (files) { loadFile(files[0]); } });
    CF.consumeHandoff(function (file) { loadFile(file); });
  });
})();
