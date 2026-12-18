/* ClipFeather — 영상 용량 압축 (해상도·비트레이트 조절) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, editorPanel, resultPanel, srcVideo;
  var resSel, vbrRange, vbrVal, abrSel, summaryEl;
  var st = { file: null, dur: 0, w: 0, h: 0, hasAudio: false, busy: false };

  function targetDims() {
    var r = resSel.value;
    if (r === 'orig') return { W: CF.even(st.w), H: CF.even(st.h) };
    var t = parseInt(r, 10) || 720;
    var minEdge = Math.min(st.w, st.h);
    var s = Math.min(1, t / minEdge);
    return { W: CF.even(st.w * s), H: CF.even(st.h * s) };
  }

  function updateUI() {
    var vbr = parseInt(vbrRange.value, 10) || 1200;
    var abr = parseInt(abrSel.value, 10) || 96;
    vbrVal.textContent = vbr + ' kbps';
    if (!st.file) { summaryEl.textContent = CF.t('comp.noest'); return; }
    var d = targetDims();
    var est = Math.round((vbr + (st.hasAudio ? abr : 0)) * 1000 / 8 * st.dur);
    var pct = st.file.size ? Math.max(0, Math.round((1 - est / st.file.size) * 100)) : 0;
    summaryEl.textContent = CF.t('comp.summary', CF.fmtBytes(st.file.size), CF.fmtBytes(est), pct + '%');
    $('#editor-meta').textContent = d.W + '×' + d.H + ' · ' + vbr + ' kbps';
  }

  function loadFile(file) {
    CF.setStatus(statusEl, CF.t('msg.reading'), 'busy');
    CF.loadInto(srcVideo, file).then(function (info) {
      st.file = file; st.dur = info.duration; st.w = info.width; st.h = info.height; st.hasAudio = info.hasAudio;
      $('#file-name').textContent = CF.baseName(file.name);
      $('#file-meta').textContent = info.width + '×' + info.height + ' · ' + CF.fmtTime(info.duration);
      $('#info-dur').textContent = CF.fmtTime(info.duration);
      $('#info-size').textContent = CF.fmtBytes(file.size);
      $('#info-res').textContent = info.width + '×' + info.height;
      $('#info-audio').textContent = info.hasAudio ? CF.t('common.on') : CF.t('common.none');
      editorPanel.hidden = false; resultPanel.hidden = true;
      applyBtn.disabled = false;
      updateUI();
      CF.setStatus(statusEl, CF.t('msg.ready'), 'ok');
    }).catch(function (err) {
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    });
  }

  function apply() {
    if (st.busy || !st.file) return;
    var d = targetDims(), W = d.W, H = d.H;
    var vbr = parseInt(vbrRange.value, 10) || 1200;
    var abr = parseInt(abrSel.value, 10) || 96;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    // 첫 프레임을 미리 그려 둡니다.
    try { srcVideo.currentTime = 0; } catch (e) {}
    st.busy = true; applyBtn.disabled = true; resultPanel.hidden = true;
    CF.setStatus(statusEl, CF.t('msg.processing', 0), 'busy');
    CF.renderTimeline({
      canvas: canvas,
      segments: [{ el: srcVideo, start: 0, end: st.dur }],
      draw: function (c, el, seg, t, w, h) { CF.drawCover(c, el, w, h); },
      fps: 30,
      videoBitsPerSecond: vbr * 1000,
      audioBitsPerSecond: abr * 1000,
      hasAudio: st.hasAudio,
      onProgress: function (p) { CF.setStatus(statusEl, CF.t('msg.processing', Math.round(p * 100)), 'busy'); }
    }).then(function (res) {
      var name = CF.withSuffix(st.file.name, '-compressed', res.ext);
      var saved = st.file.size ? Math.round((1 - res.blob.size / st.file.size) * 100) : 0;
      CF.showResult({
        blob: res.blob, name: name, mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          [CF.t('comp.stat.orig'), CF.fmtBytes(st.file.size)],
          [CF.t('comp.stat.new'), CF.fmtBytes(res.blob.size)],
          [CF.t('comp.stat.saved'), saved + '%'],
          [CF.t('common.res'), W + '×' + H],
          [CF.t('common.format'), res.mimeInfo.kind.toUpperCase()]
        ]
      });
      if (res.blob.size >= st.file.size) CF.setStatus(statusEl, CF.t('comp.bigger'), 'error');
      else CF.setStatus(statusEl, CF.t('msg.done'), 'ok');
    }).catch(function (err) {
      console.error(err);
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    }).then(function () {
      st.busy = false; applyBtn.disabled = !st.file;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn'); editorPanel = $('#editor-panel'); resultPanel = $('#result-panel');
    srcVideo = $('#src-video'); resSel = $('#res-select'); vbrRange = $('#vbr-range'); vbrVal = $('#vbr-val');
    abrSel = $('#abr-select'); summaryEl = $('#comp-summary');
    resSel.addEventListener('change', updateUI);
    abrSel.addEventListener('change', updateUI);
    vbrRange.addEventListener('input', updateUI);
    $$('#comp-presets .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        resSel.value = b.getAttribute('data-res');
        vbrRange.value = b.getAttribute('data-vbr');
        updateUI();
      });
    });
    applyBtn.addEventListener('click', apply);
    CF.initDrop({ onFiles: function (files) { loadFile(files[0]); } });
    CF.consumeHandoff(function (file) { loadFile(file); });
  });
})();
