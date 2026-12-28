/* ClipFeather — flip / rotate video (browser only, no upload) */
(function () {
  'use strict';
  var host = String((window.location && window.location.hostname) || '').toLowerCase();
  if (host.endsWith('.')) host = host.slice(0, -1);
  var allowed = ['imgfeather.com', 'www.imgfeather.com', 'mp3feather.com', 'www.mp3feather.com',
    'clipfeather.com', 'www.clipfeather.com', 'doowoki1.github.io', 'localhost', '127.0.0.1'];
  if (allowed.indexOf(host) < 0 && !(host.length > 10 && host.slice(-10) === '.pages.dev')) return;
  if (!window.CF) return;
  var CF = window.CF, $ = CF.$, $$ = CF.$$;

  var MODES = ['hflip', 'vflip', 'rot90', 'rot270', 'rot180'];
  var LABELS = {
    ko: { hflip: '좌우반전', vflip: '상하반전', rot90: '90° 시계방향 회전', rot270: '90° 반시계방향 회전', rot180: '180° 회전',
      mode: '변환', nofile: '영상을 올리면 변환 결과 해상도가 표시됩니다.',
      summary: '{0} → {1} · 소리는 그대로 유지됩니다.', audioKeep: '유지', audioNone: '없음' },
    en: { hflip: 'Flip horizontal', vflip: 'Flip vertical', rot90: 'Rotate 90° clockwise', rot270: 'Rotate 90° counter-clockwise', rot180: 'Rotate 180°',
      mode: 'Transform', nofile: 'Add a video to see the output resolution.',
      summary: '{0} → {1} · audio is kept as is.', audioKeep: 'Kept', audioNone: 'None' },
    ja: { hflip: '左右反転', vflip: '上下反転', rot90: '90°時計回り回転', rot270: '90°反時計回り回転', rot180: '180°回転',
      mode: '変換', nofile: '動画を追加すると出力解像度が表示されます。',
      summary: '{0} → {1} · 音声はそのまま保持されます。', audioKeep: '保持', audioNone: 'なし' }
  };
  var L = LABELS[CF.lang] || LABELS.ko;

  function outputSize(w, h, mode) {
    var scale = Math.min(1, 1920 / Math.max(w, h));
    var ow = CF.even(w * scale), oh = CF.even(h * scale);
    if (mode === 'rot90' || mode === 'rot270') return { W: oh, H: ow };
    return { W: ow, H: oh };
  }

  /* Draw `video` into ctx (canvas W x H) applying mode. Source is cover-fit
     to the un-rotated frame first, so no letterbox bars appear. */
  function drawTransform(ctx, video, W, H, mode) {
    var swapped = (mode === 'rot90' || mode === 'rot270');
    var fw = swapped ? H : W, fh = swapped ? W : H;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    if (mode === 'hflip') ctx.scale(-1, 1);
    else if (mode === 'vflip') ctx.scale(1, -1);
    else if (mode === 'rot90') ctx.rotate(Math.PI / 2);
    else if (mode === 'rot270') ctx.rotate(-Math.PI / 2);
    else if (mode === 'rot180') ctx.rotate(Math.PI);
    var vw = video.videoWidth || fw, vh = video.videoHeight || fh;
    var s = Math.max(fw / vw, fh / vh);
    var dw = vw * s, dh = vh * s;
    ctx.drawImage(video, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  /* Horizontal flip should also swap stereo channels so left/right match
     the mirrored picture. Returns a new buffer, or the original if mono. */
  function swappedChannels(buffer) {
    try {
      if (!buffer || buffer.numberOfChannels < 2) return buffer;
      var ctx = CF.audioCtx();
      var out = ctx.createBuffer(2, buffer.length, buffer.sampleRate);
      out.copyToChannel(buffer.getChannelData(1), 0);
      out.copyToChannel(buffer.getChannelData(0), 1);
      return out;
    } catch (e) { return buffer; }
  }

  window.CF_FLIP = { outputSize: outputSize, drawTransform: drawTransform, MODES: MODES };

  var state = { file: null, dur: 0, w: 0, h: 0, hasAudio: false, audioBuffer: null,
    busy: false, playing: false,
    mode: /rotate-video/.test(window.location.pathname) ? 'rot90' : 'hflip' };
  var statusEl, applyBtn, editorPanel, resultPanel, video, canvas, summaryEl, toggleBtn, timeEl, audioEl;

  function summary() {
    if (!summaryEl) return;
    if (!state.file) { summaryEl.textContent = L.nofile; return; }
    var o = outputSize(state.w, state.h, state.mode);
    summaryEl.textContent = L.summary
      .replace('{0}', state.w + '×' + state.h)
      .replace('{1}', o.W + '×' + o.H);
    var meta = $('#editor-meta');
    if (meta) meta.textContent = L[state.mode] + ' · ' + o.W + '×' + o.H;
  }

  function drawPreview() {
    if (!state.file || !canvas) return;
    var o = outputSize(state.w, state.h, state.mode);
    if (canvas.width !== o.W || canvas.height !== o.H) { canvas.width = o.W; canvas.height = o.H; }
    canvas.classList.toggle('is-portrait', o.H > o.W);
    drawTransform(canvas.getContext('2d'), video, o.W, o.H, state.mode);
    if (timeEl) timeEl.textContent = CF.fmtTime(video.currentTime || 0) + ' / ' + CF.fmtTime(state.dur);
  }

  function stopPreview() {
    state.playing = false;
    try { video.pause(); } catch (e) {}
    if (toggleBtn) toggleBtn.textContent = CF.t('common.play');
  }
  function previewLoop() {
    if (!state.playing) return;
    drawPreview();
    if (video.ended) { stopPreview(); drawPreview(); return; }
    requestAnimationFrame(previewLoop);
  }

  function setMode(mode) {
    if (MODES.indexOf(mode) < 0) return;
    state.mode = mode;
    $$('#mode-chips .chip').forEach(function (chip) {
      chip.setAttribute('aria-pressed', chip.getAttribute('data-mode') === mode ? 'true' : 'false');
    });
    summary();
    drawPreview();
  }

  function loadFile(file) {
    stopPreview();
    CF.setStatus(statusEl, CF.t('msg.reading'), 'busy');
    CF.loadInto(video, file).then(function (info) {
      state.file = file; state.dur = info.duration; state.w = info.width; state.h = info.height;
      state.hasAudio = info.hasAudio; state.audioBuffer = info.audioBuffer || null;
      $('#file-name').textContent = CF.baseName(file.name);
      $('#file-meta').textContent = info.width + '×' + info.height + ' · ' +
        CF.fmtTime(info.duration) + ' · ' + CF.fmtBytes(file.size);
      var d = $('#info-dur'); if (d) d.textContent = CF.fmtTime(info.duration);
      var r = $('#info-res'); if (r) r.textContent = info.width + '×' + info.height;
      if (audioEl) audioEl.textContent = info.hasAudio ? CF.t('common.on') : CF.t('common.none');
      editorPanel.hidden = false; resultPanel.hidden = true; applyBtn.disabled = false;
      summary(); drawPreview();
      CF.setStatus(statusEl, CF.t('msg.ready'), 'ok');
    }).catch(function (err) {
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    });
  }

  function apply() {
    if (state.busy || !state.file) return;
    stopPreview();
    var o = outputSize(state.w, state.h, state.mode);
    var out = document.createElement('canvas');
    out.width = o.W; out.height = o.H;
    try { video.currentTime = 0; video.muted = !state.hasAudio; } catch (e) {}
    var bitrate = Math.min(12000000, Math.max(1500000,
      Math.round(state.file.size * 8 / Math.max(0.5, state.dur) * 1.05)));
    var buffer = state.audioBuffer;
    if (state.mode === 'hflip' && buffer) buffer = swappedChannels(buffer);
    state.busy = true; applyBtn.disabled = true; resultPanel.hidden = true;
    CF.setStatus(statusEl, CF.t('msg.processing', 0), 'busy');
    CF.renderTimeline({
      canvas: out,
      segments: [{ el: video, start: 0, end: state.dur, wireAudio: state.hasAudio }],
      draw: function (ctx, el, seg, t, W, H) { drawTransform(ctx, el, W, H, state.mode); },
      fps: 30,
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 128000,
      hasAudio: state.hasAudio,
      /* null (not []) when we have no decoded buffer: forces the
         MediaRecorder path, which wires the element's audio directly. */
      audioMix: (state.hasAudio && buffer)
        ? [{ buffer: buffer, when: 0, offset: 0, duration: state.dur, rate: 1, gain: 1 }]
        : null,
      onProgress: function (p) {
        CF.setStatus(statusEl, CF.t('msg.processing', Math.round(p * 100)), 'busy');
      }
    }).then(function (res) {
      var suffix = { hflip: '-flipped', vflip: '-vflipped', rot90: '-rotated90',
        rot270: '-rotated270', rot180: '-rotated180' }[state.mode];
      CF.showResult({
        blob: res.blob,
        name: CF.withSuffix(state.file.name, suffix, res.ext),
        mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          [L.mode, L[state.mode]],
          [CF.t('common.res'), o.W + '×' + o.H],
          [CF.t('common.dur'), CF.fmtTime(state.dur)],
          [CF.t('common.audio'), state.hasAudio ? L.audioKeep : L.audioNone],
          [CF.t('common.format'), res.mimeInfo.kind.toUpperCase() + (res.mode === 'webcodecs' ? ' · WebCodecs' : '')],
          [CF.t('common.size'), CF.fmtBytes(res.blob.size)]
        ]
      });
      CF.setStatus(statusEl, CF.t('msg.done'), 'ok');
    }).catch(function (err) {
      console.error(err);
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    }).then(function () {
      state.busy = false; applyBtn.disabled = !state.file;
      try { video.muted = false; } catch (e) {}
      drawPreview();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn');
    editorPanel = $('#editor-panel'); resultPanel = $('#result-panel');
    video = $('#src-video'); canvas = $('#preview-canvas');
    summaryEl = $('#flip-summary'); toggleBtn = $('#preview-toggle');
    timeEl = $('#stage-time'); audioEl = $('#info-audio');
    if (!applyBtn || !video) return;
    applyBtn.addEventListener('click', apply);
    $$('#mode-chips .chip').forEach(function (chip) {
      chip.addEventListener('click', function () { setMode(chip.getAttribute('data-mode')); });
    });
    if (toggleBtn) toggleBtn.addEventListener('click', function () {
      if (!state.file) return;
      if (state.playing) { stopPreview(); drawPreview(); return; }
      if (video.currentTime >= state.dur - 0.05) { try { video.currentTime = 0; } catch (e) {} }
      state.playing = true;
      toggleBtn.textContent = CF.t('common.pause');
      var p = video.play(); if (p && p.catch) p.catch(function () { stopPreview(); });
      requestAnimationFrame(previewLoop);
    });
    video.addEventListener('seeked', drawPreview);
    CF.initDrop({ onFiles: function (files) { loadFile(files[0]); } });
    CF.consumeHandoff(function (file) { loadFile(file); });
    setMode(state.mode);
    summary();
  });
})();
