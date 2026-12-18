/* ClipFeather — 영상 무음 제거 (오디오 RMS 분석 → 무음 구간 컷 → 활성 구간 이어 붙이기) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, editorPanel, resultPanel, srcVideo, energyCanvas;
  var thrRange, thrVal, minRange, minVal, padMs, summaryEl;
  var st = { file: null, dur: 0, w: 0, h: 0, hasAudio: false, audioBuffer: null, analysis: null, busy: false };
  var MIN_DB = -60, MAX_DB = 0, MAX_COLS = 180;

  function analyze(buf, thrDb, minSil, padSec) {
    var sr = buf.sampleRate;
    var dur = buf.duration;
    var ch0 = buf.getChannelData(0);
    var ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    var hop = Math.max(1, Math.round(sr * 0.02));
    var hopSec = hop / sr;
    var n = Math.floor(ch0.length / hop);
    var dbs = new Float32Array(n);
    var sil = new Uint8Array(n);
    var i, j;
    for (i = 0; i < n; i++) {
      var sum = 0;
      var base = i * hop;
      for (j = 0; j < hop; j++) {
        var v = ch1 ? (ch0[base + j] + ch1[base + j]) * 0.5 : ch0[base + j];
        sum += v * v;
      }
      var rms = Math.sqrt(sum / hop);
      var db = 20 * Math.log10(rms + 1e-9);
      dbs[i] = db;
      sil[i] = db < thrDb ? 1 : 0;
    }
    var runs = [];
    var k = 0;
    while (k < n) {
      if (!sil[k]) { k++; continue; }
      var s = k;
      while (k < n && sil[k]) k++;
      runs.push([s * hopSec, k * hopSec]);
    }
    var cuts = [];
    runs.forEach(function (r) {
      if (r[1] - r[0] >= minSil) {
        var a = r[0] + padSec, b = r[1] - padSec;
        if (b - a > 0.05) cuts.push([Math.max(0, a), Math.min(dur, b)]);
      }
    });
    cuts = cuts.filter(function (c) { return c[1] - c[0] > 0.05; });
    cuts.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    cuts.forEach(function (c) {
      if (merged.length && c[0] <= merged[merged.length - 1][1] + 0.001) {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], c[1]);
      } else merged.push([c[0], c[1]]);
    });
    var segs = [];
    var pos = 0;
    merged.forEach(function (c) {
      if (c[0] - pos > 0.05) segs.push([pos, c[0]]);
      pos = Math.max(pos, c[1]);
    });
    if (dur - pos > 0.05) segs.push([pos, dur]);
    var removed = 0;
    merged.forEach(function (c) { removed += c[1] - c[0]; });
    return { dbs: dbs, hopSec: hopSec, cuts: merged, segments: segs, removed: removed, dur: dur };
  }

  function inCuts(cuts, t) {
    for (var i = 0; i < cuts.length; i++) {
      if (t >= cuts[i][0] && t < cuts[i][1]) return true;
    }
    return false;
  }

  function drawEnergy() {
    if (!energyCanvas) return;
    var W = 900, H = 140;
    if (energyCanvas.width !== W) energyCanvas.width = W;
    if (energyCanvas.height !== H) energyCanvas.height = H;
    var ctx = energyCanvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    var a = st.analysis;
    if (!a || !a.dbs.length) return;
    var n = a.dbs.length;
    var cols = Math.min(MAX_COLS, n);
    var gap = 2;
    var bw = W / cols;
    var thr = parseFloat(thrRange.value);
    function dbToH(db) {
      var r = Math.max(0, Math.min(1, (db - MIN_DB) / (MAX_DB - MIN_DB)));
      return r * (H - 16);
    }
    for (var c = 0; c < cols; c++) {
      var i0 = Math.floor(c * n / cols), i1 = Math.max(i0 + 1, Math.floor((c + 1) * n / cols));
      var mx = MIN_DB, sum = 0, cnt = 0;
      for (var i = i0; i < i1; i++) { if (a.dbs[i] > mx) mx = a.dbs[i]; sum += a.dbs[i]; cnt++; }
      var db = (sum / cnt) * 0.6 + mx * 0.4;
      var h = Math.max(2, dbToH(db));
      var tMid = ((i0 + i1) / 2) * a.hopSec;
      ctx.fillStyle = inCuts(a.cuts, tMid) ? 'rgba(255, 107, 74, .82)' : '#3b82f6';
      var x = c * bw + gap / 2;
      var w = Math.max(1, bw - gap);
      ctx.fillRect(x, H - 6 - h, w, h);
    }
    ctx.strokeStyle = 'rgba(10, 26, 51, .55)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    var ty = H - 6 - dbToH(thr);
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(W, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function recompute() {
    if (!st.file) return;
    thrVal.textContent = thrRange.value + ' dB';
    minVal.textContent = (parseFloat(minRange.value)).toFixed(1) + ' s';
    if (!st.hasAudio || !st.audioBuffer) {
      summaryEl.textContent = CF.t('silence.noaudio');
      st.analysis = null;
      drawEnergy();
      applyBtn.disabled = true;
      return;
    }
    var thr = parseFloat(thrRange.value);
    var minSil = parseFloat(minRange.value);
    var pad = Math.max(0, Math.min(0.5, (parseFloat(padMs.value) || 0) / 1000));
    var a = analyze(st.audioBuffer, thr, minSil, pad);
    st.analysis = a;
    if (!a.cuts.length) {
      summaryEl.textContent = CF.t('silence.none');
    } else if (!a.segments.length) {
      summaryEl.textContent = CF.t('silence.all');
    } else {
      var outDur = a.dur - a.removed;
      var pct = Math.round((a.removed / a.dur) * 100);
      summaryEl.textContent = CF.t('silence.summary', a.cuts.length, CF.fmtTime(a.dur), CF.fmtTime(outDur), pct);
    }
    applyBtn.disabled = !a.segments.length;
    drawEnergy();
  }

  function loadFile(file) {
    CF.setStatus(statusEl, CF.t('msg.reading'), 'busy');
    CF.loadInto(srcVideo, file).then(function (info) {
      st.file = file; st.dur = info.duration; st.w = info.width; st.h = info.height;
      st.hasAudio = info.hasAudio; st.audioBuffer = info.audioBuffer;
      $('#file-name').textContent = CF.baseName(file.name);
      $('#file-meta').textContent = info.width + '×' + info.height + ' · ' + CF.fmtTime(info.duration) + ' · ' + CF.fmtBytes(file.size);
      $('#editor-meta').textContent = CF.fmtTime(info.duration);
      editorPanel.hidden = false; resultPanel.hidden = true;
      recompute();
      CF.setStatus(statusEl, st.hasAudio ? CF.t('msg.ready') : CF.t('silence.noaudio'), st.hasAudio ? 'ok' : 'error');
    }).catch(function (err) {
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    });
  }

  function apply() {
    if (st.busy || !st.file || !st.analysis || !st.analysis.segments.length) return;
    var segs = st.analysis.segments;
    var scale = Math.min(1, 1920 / Math.max(st.w, st.h));
    var W = CF.even(st.w * scale), H = CF.even(st.h * scale);
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var outDur = st.dur - st.analysis.removed;
    var bitrate = Math.min(12000000, Math.max(2000000, Math.round(st.file.size * 8 / Math.max(0.5, outDur) * 1.05)));
    st.busy = true; applyBtn.disabled = true; resultPanel.hidden = true;
    CF.setStatus(statusEl, CF.t('msg.processing', 0), 'busy');
    var segments = segs.map(function (s) { return { el: srcVideo, start: s[0], end: s[1] }; });
    CF.renderTimeline({
      canvas: canvas,
      segments: segments,
      draw: function (c, el, seg, t, w, h) { CF.drawCover(c, el, w, h); },
      fps: 30,
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 128000,
      hasAudio: st.hasAudio,
      onProgress: function (p) { CF.setStatus(statusEl, CF.t('msg.processing', Math.round(p * 100)), 'busy'); }
    }).then(function (res) {
      var name = CF.withSuffix(st.file.name, '-silence-cut', res.ext);
      CF.showResult({
        blob: res.blob, name: name, mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          ['원본', CF.fmtTime(st.dur)],
          ['결과', CF.fmtTime(outDur)],
          ['제거', st.analysis.cuts.length + '곳'],
          ['해상도', W + '×' + H],
          ['크기', CF.fmtBytes(res.blob.size)]
        ]
      });
      CF.setStatus(statusEl, CF.t('msg.done'), 'ok');
    }).catch(function (err) {
      console.error(err);
      CF.setStatus(statusEl, CF.errMsg(err), 'error');
    }).then(function () {
      st.busy = false;
      applyBtn.disabled = !(st.analysis && st.analysis.segments.length);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn'); editorPanel = $('#editor-panel'); resultPanel = $('#result-panel');
    srcVideo = $('#src-video'); energyCanvas = $('#energy-canvas');
    thrRange = $('#thr-range'); thrVal = $('#thr-val'); minRange = $('#min-sil-range'); minVal = $('#min-sil-val');
    padMs = $('#pad-ms'); summaryEl = $('#silence-summary');
    [thrRange, minRange].forEach(function (el) { el.addEventListener('input', recompute); });
    padMs.addEventListener('input', recompute);
    energyCanvas.addEventListener('click', function (e) {
      if (!st.file || !st.dur) return;
      var r = energyCanvas.getBoundingClientRect();
      var ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      try { srcVideo.currentTime = ratio * st.dur; } catch (err) {}
    });
    applyBtn.addEventListener('click', apply);
    CF.initDrop({ onFiles: function (files) { loadFile(files[0]); } });
    CF.consumeHandoff(function (file) { loadFile(file); });
  });
})();
