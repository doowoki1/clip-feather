/* ClipFeather — 9:16 쇼츠 변환 (비율·크롭/블러·화질 프리셋) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, editorPanel, resultPanel, previewCanvas, srcVideo, toggleBtn, stageTime;
  var st = { file: null, dur: 0, w: 0, h: 0, hasAudio: false, preset: '9x16', fill: 'crop', quality: '720', playing: false, busy: false };

  function targetDims() {
    if (st.preset === 'orig') {
      var maxEdge = { '1080': 1920, '720': 1280, '480': 854 }[st.quality] || 1280;
      var s = Math.min(1, maxEdge / Math.max(st.w, st.h));
      return { W: CF.even(st.w * s), H: CF.even(st.h * s) };
    }
    var base = { '9x16': [720, 1280], '1x1': [720, 720], '4x5': [720, 900], '16x9': [1280, 720] }[st.preset] || [720, 1280];
    var q = st.quality === '1080' ? 1.5 : (st.quality === '480' ? 2 / 3 : 1);
    return { W: CF.even(base[0] * q), H: CF.even(base[1] * q) };
  }

  function presetLabel() {
    var el = $('#preset-chips .chip[aria-pressed="true"]');
    return el ? el.textContent : '';
  }

  function drawFrame(ctx, el, W, H) {
    if (st.fill === 'blur') CF.drawBlurFill(ctx, el, W, H);
    else CF.drawCover(ctx, el, W, H);
  }

  function redraw() {
    if (!st.file) return;
    var ctx = previewCanvas.getContext('2d');
    drawFrame(ctx, srcVideo, previewCanvas.width, previewCanvas.height);
    if (stageTime) stageTime.textContent = CF.fmtTime(srcVideo.currentTime || 0) + ' / ' + CF.fmtTime(st.dur);
  }

  function setupCanvas() {
    var d = targetDims();
    previewCanvas.width = d.W;
    previewCanvas.height = d.H;
    var portrait = d.H > d.W;
    previewCanvas.classList.toggle('is-portrait', portrait);
    $('#editor-meta').textContent = CF.t('res.meta', presetLabel(), d.W, d.H);
    redraw();
  }

  function stopPreview() {
    st.playing = false;
    try { srcVideo.pause(); } catch (e) {}
    if (toggleBtn) toggleBtn.textContent = CF.t('common.play');
  }

  function previewLoop() {
    if (!st.playing) return;
    redraw();
    if (srcVideo.ended) { stopPreview(); redraw(); return; }
    requestAnimationFrame(previewLoop);
  }

  function togglePreview() {
    if (!st.file) return;
    if (st.playing) { stopPreview(); return; }
    if (srcVideo.currentTime >= st.dur - 0.05) { try { srcVideo.currentTime = 0; } catch (e) {} }
    st.playing = true;
    toggleBtn.textContent = CF.t('common.pause');
    var p = srcVideo.play();
    if (p && p.catch) p.catch(function () { stopPreview(); });
    requestAnimationFrame(previewLoop);
  }

  function loadFile(file) {
    stopPreview();
    CF.setStatus(statusEl, CF.t('msg.reading'), 'busy');
    CF.loadInto(srcVideo, file).then(function (info) {
      st.file = file; st.dur = info.duration; st.w = info.width; st.h = info.height; st.hasAudio = info.hasAudio;
      $('#file-name').textContent = CF.baseName(file.name);
      $('#file-meta').textContent = info.width + '×' + info.height + ' · ' + CF.fmtTime(info.duration) + ' · ' + CF.fmtBytes(file.size);
      editorPanel.hidden = false; resultPanel.hidden = true;
      applyBtn.disabled = false;
      setupCanvas();
      CF.setStatus(statusEl, CF.t('msg.ready'), 'ok');
    }).catch(function (err) {
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    });
  }

  function apply() {
    if (st.busy || !st.file) return;
    var d = targetDims(), W = d.W, H = d.H;
    previewCanvas.width = W; previewCanvas.height = H;
    stopPreview();
    try { srcVideo.currentTime = 0; } catch (e) {}
    var bitrate = Math.min(8000000, Math.max(1500000, Math.round(W * H * 30 * 0.12)));
    st.busy = true; applyBtn.disabled = true; resultPanel.hidden = true;
    CF.setStatus(statusEl, CF.t('msg.processing', 0), 'busy');
    CF.renderTimeline({
      canvas: previewCanvas,
      segments: [{ el: srcVideo, start: 0, end: st.dur }],
      draw: function (c, el, seg, t) { drawFrame(c, el, W, H); },
      fps: 30,
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 128000,
      hasAudio: st.hasAudio,
      onProgress: function (p) { CF.setStatus(statusEl, CF.t('msg.processing', Math.round(p * 100)), 'busy'); }
    }).then(function (res) {
      var name = CF.withSuffix(st.file.name, '-resized', res.ext);
      CF.showResult({
        blob: res.blob, name: name, mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          ['해상도', W + '×' + H],
          ['길이', Math.round(st.dur * 100) / 100 + ' s'],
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
      redraw();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn'); editorPanel = $('#editor-panel'); resultPanel = $('#result-panel');
    previewCanvas = $('#preview-canvas'); srcVideo = $('#src-video'); toggleBtn = $('#preview-toggle'); stageTime = $('#stage-time');
    $$('#preset-chips .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#preset-chips .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        st.preset = b.getAttribute('data-preset');
        if (st.file) setupCanvas();
      });
    });
    $$('#fill-chips .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#fill-chips .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        st.fill = b.getAttribute('data-fill');
        if (st.file) redraw();
      });
    });
    $('#quality-select').addEventListener('change', function () {
      st.quality = $('#quality-select').value;
      if (st.file) setupCanvas();
    });
    toggleBtn.addEventListener('click', togglePreview);
    previewCanvas.addEventListener('click', togglePreview);
    srcVideo.addEventListener('timeupdate', function () { if (!st.playing) redraw(); });
    srcVideo.addEventListener('ended', function () { stopPreview(); redraw(); });
    applyBtn.addEventListener('click', apply);
    CF.initDrop({ onFiles: function (files) { loadFile(files[0]); } });
    CF.consumeHandoff(function (file) { loadFile(file); });
  });
})();
