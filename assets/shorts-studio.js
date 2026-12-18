/* ClipFeather — 쇼츠 스튜디오 (9:16 크롭/블러 + 후킹 타이틀 + 세이프존 자막 + 내장 BGM) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, editorPanel, resultPanel, previewCanvas, srcVideo, toggleBtn, stageTime;
  var st = {
    file: null, dur: 0, w: 0, h: 0, hasAudio: false,
    fill: 'crop', tone: 'coral', bgm: 'none', bgmVol: 25, size: 720,
    hook: '', subs: [], playing: false, busy: false
  };

  function dims() {
    var W = st.size === 1080 ? 1080 : 720;
    return { W: W, H: Math.round(W * 16 / 9) };
  }

  function settings() {
    st.hook = ($('#hook-text').value || '').trim();
    st.tone = $('#hook-tone').value;
    st.bgm = $('#bgm-select').value;
    st.bgmVol = parseInt($('#bgm-vol').value, 10) || 0;
    st.size = parseInt($('#out-size').value, 10) || 720;
    st.subs = CF.parseSubs($('#subs-input').value || '', st.dur);
  }

  function drawFrame(ctx, el, t, W, H) {
    if (st.fill === 'blur') CF.drawBlurFill(ctx, el, W, H);
    else CF.drawCover(ctx, el, W, H);
    CF.drawHookBanner(ctx, st.hook, { W: W, H: H, tone: st.tone });
    var sub = CF.subAt(st.subs, t);
    if (sub) CF.drawSubtitleBlock(ctx, sub, { W: W, H: H, position: 'bottom', style: 'box', size: 'm' });
  }

  function redraw() {
    if (!st.file) return;
    var ctx = previewCanvas.getContext('2d');
    drawFrame(ctx, srcVideo, srcVideo.currentTime || 0, previewCanvas.width, previewCanvas.height);
    if (stageTime) stageTime.textContent = CF.fmtTime(srcVideo.currentTime || 0) + ' / ' + CF.fmtTime(st.dur);
  }

  function setupCanvas() {
    var d = dims();
    previewCanvas.width = d.W;
    previewCanvas.height = d.H;
    previewCanvas.classList.add('is-portrait');
    $('#editor-meta').textContent = CF.t('shorts.meta', d.W, d.H);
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
      editorPanel.hidden = false;
      resultPanel.hidden = true;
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
    var d = dims(), W = d.W, H = d.H;
    previewCanvas.width = W;
    previewCanvas.height = H;
    stopPreview();
    try { srcVideo.currentTime = 0; } catch (e) {}
    var useBgm = st.bgm !== 'none' && CF.BGM && CF.BGM.make;
    var useAudio = st.hasAudio || !!useBgm;
    var vbit = W >= 1080 ? 6000000 : 3500000;
    st.busy = true;
    applyBtn.disabled = true;
    resultPanel.hidden = true;
    CF.setStatus(statusEl, CF.t('msg.processing', 0), 'busy');
    CF.renderTimeline({
      canvas: previewCanvas,
      segments: [{ el: srcVideo, start: 0, end: st.dur }],
      draw: function (c, el, seg, t) { drawFrame(c, el, t, W, H); },
      fps: 30,
      videoBitsPerSecond: vbit,
      audioBitsPerSecond: 128000,
      hasAudio: useAudio,
      onProgress: function (p) { CF.setStatus(statusEl, CF.t('msg.processing', Math.round(p * 100)), 'busy'); },
      audioExtras: function (actx, dest) {
        var nodes = [], srcs = [];
        if (useBgm) {
          try {
            var buf = CF.BGM.make(actx, st.bgm);
            if (buf) {
              var g = actx.createGain();
              g.gain.value = Math.max(0, Math.min(1, st.bgmVol / 100)) * 0.6;
              g.connect(dest);
              var src = actx.createBufferSource();
              src.buffer = buf;
              src.loop = true;
              src.connect(g);
              src.start();
              srcs.push(src);
              nodes.push(g);
            }
          } catch (e) {}
        }
        return { nodes: nodes, stop: function () { srcs.forEach(function (s) { try { s.stop(); } catch (e) {} }); } };
      }
    }).then(function (res) {
      var name = CF.withSuffix(st.file.name, '-short', res.ext);
      CF.showResult({
        blob: res.blob, name: name, mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          ['길이', Math.round(st.dur * 100) / 100 + ' s'],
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
      st.busy = false;
      applyBtn.disabled = !st.file;
      redraw();
    });
  }

  function bindChips() {
    $$('#fill-chips .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#fill-chips .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        st.fill = b.getAttribute('data-fill');
        settings(); redraw();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn'); editorPanel = $('#editor-panel'); resultPanel = $('#result-panel');
    previewCanvas = $('#preview-canvas'); srcVideo = $('#src-video'); toggleBtn = $('#preview-toggle'); stageTime = $('#stage-time');
    bindChips();
    ['#hook-text', '#hook-tone', '#subs-input', '#bgm-select', '#bgm-vol', '#out-size'].forEach(function (s) {
      var el = $(s);
      if (!el) return;
      el.addEventListener('input', function () {
        settings();
        $('#bgm-vol-val').textContent = st.bgmVol + '%';
        if (s === '#out-size') setupCanvas(); else redraw();
      });
      el.addEventListener('change', function () {
        settings();
        if (s === '#out-size') setupCanvas(); else redraw();
      });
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
