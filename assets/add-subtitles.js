/* ClipFeather — 자막 입히기 (SRT·텍스트 + 9:16 세이프존 위치·스타일·크기) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, editorPanel, resultPanel, previewCanvas, srcVideo, toggleBtn, stageTime;
  var subsInput, sizeSel, aspectSel, summaryEl;
  var st = { file: null, dur: 0, w: 0, h: 0, hasAudio: false, pos: 'bottom', style: 'box', size: 'm', aspect: '9x16', fill: 'crop', subs: [], playing: false, busy: false };

  function targetDims() {
    if (st.aspect === '1x1') return { W: 720, H: 720 };
    if (st.aspect === 'orig') {
      var s = Math.min(1, 1920 / Math.max(st.w, st.h));
      return { W: CF.even(st.w * s), H: CF.even(st.h * s) };
    }
    return { W: 720, H: 1280 };
  }

  function drawFrame(ctx, el, t, W, H) {
    if (st.fill === 'blur') CF.drawBlurFill(ctx, el, W, H);
    else CF.drawCover(ctx, el, W, H);
    var sub = CF.subAt(st.subs, t);
    if (sub) {
      CF.drawSubtitleBlock(ctx, sub, {
        W: W, H: H, position: st.pos, style: st.style, size: st.size,
        accent: '#ff6b4a', barText: '#ffffff'
      });
    }
  }

  function redraw() {
    if (!st.file) return;
    var ctx = previewCanvas.getContext('2d');
    drawFrame(ctx, srcVideo, srcVideo.currentTime || 0, previewCanvas.width, previewCanvas.height);
    if (stageTime) stageTime.textContent = CF.fmtTime(srcVideo.currentTime || 0) + ' / ' + CF.fmtTime(st.dur);
  }

  function settings() {
    st.subs = CF.parseSubs(subsInput.value || '', st.dur);
  }

  function updateSummary() {
    var d = targetDims();
    if (!st.subs.length) summaryEl.textContent = CF.t('subs.none');
    else if (st.subs.length === 1) summaryEl.textContent = CF.t('subs.one');
    else summaryEl.textContent = CF.t('subs.summary', st.subs.length, d.W + '×' + d.H);
  }

  function setupCanvas() {
    var d = targetDims();
    previewCanvas.width = d.W;
    previewCanvas.height = d.H;
    previewCanvas.classList.toggle('is-portrait', d.H > d.W);
    $('#editor-meta').textContent = d.W + '×' + d.H;
    updateSummary();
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
      settings();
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
    settings();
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
      draw: function (c, el, seg, t) { drawFrame(c, el, t, W, H); },
      fps: 30,
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 128000,
      hasAudio: st.hasAudio,
      onProgress: function (p) { CF.setStatus(statusEl, CF.t('msg.processing', Math.round(p * 100)), 'busy'); }
    }).then(function (res) {
      var name = CF.withSuffix(st.file.name, '-subs', res.ext);
      CF.showResult({
        blob: res.blob, name: name, mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          ['자막', st.subs.length + '개'],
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
      redraw();
    });
  }

  function bindChipGroup(sel, attr, onPick) {
    $$(sel + ' .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        $$(sel + ' .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        onPick(b.getAttribute(attr));
        if (st.file) { updateSummary(); redraw(); }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn'); editorPanel = $('#editor-panel'); resultPanel = $('#result-panel');
    previewCanvas = $('#preview-canvas'); srcVideo = $('#src-video'); toggleBtn = $('#preview-toggle'); stageTime = $('#stage-time');
    subsInput = $('#subs-input'); sizeSel = $('#font-size'); aspectSel = $('#sub-aspect'); summaryEl = $('#subs-summary');
    bindChipGroup('#pos-chips', 'data-pos', function (v) { st.pos = v; });
    bindChipGroup('#style-chips', 'data-style', function (v) { st.style = v; });
    bindChipGroup('#fill-chips', 'data-fill', function (v) { st.fill = v; });
    subsInput.addEventListener('input', function () { settings(); updateSummary(); redraw(); });
    sizeSel.addEventListener('change', function () { st.size = sizeSel.value; redraw(); });
    aspectSel.addEventListener('change', function () {
      st.aspect = aspectSel.value;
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
