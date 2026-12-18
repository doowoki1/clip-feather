/* ClipFeather — 내장 BGM 합성기 (Web Audio 전용, 외부 파일 없음)
   chill · lofi · upbeat 세 가지 루프를 JS로 직접 합성해 AudioBuffer로 돌려줍니다. */
(function () {
  'use strict';
  var CF = window.CF = window.CF || {};

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function addTone(L, R, sr, start, dur, freq, amp, kind, pan) {
    var i0 = Math.floor(start * sr);
    var n = Math.floor(dur * sr);
    var w = 2 * Math.PI * freq / sr;
    var gl = Math.cos((pan + 1) * Math.PI / 4) * 0.9;
    var gr = Math.sin((pan + 1) * Math.PI / 4) * 0.9;
    var len = L.length;
    for (var i = 0; i < n; i++) {
      var idx = i0 + i;
      if (idx < 0 || idx >= len) continue;
      var t = i / sr;
      var env;
      var s;
      if (kind === 'pad') {
        var a = Math.min(1, t / 0.4);
        var r = Math.min(1, (dur - t) / 0.7);
        env = Math.min(a, r);
        s = Math.sin(w * i) * 0.7 + Math.sin(w * 2 * i + 0.3 * Math.sin(t * 1.1)) * 0.12 + Math.sin(w * i + 0.006 * Math.sin(t * 3.1)) * 0.22;
      } else if (kind === 'pluck') {
        env = Math.exp(-t * 6.5) * Math.min(1, t / 0.006);
        var ph = freq * t;
        var tri = 4 * Math.abs(ph - Math.floor(ph + 0.5)) - 1;
        s = tri * 0.55 + Math.sin(w * i) * 0.5;
      } else if (kind === 'ep') {
        env = Math.exp(-t * 2.6) * Math.min(1, t / 0.01);
        s = Math.sin(w * i) * 0.8 + Math.sin(w * 2 * i) * 0.16 * Math.exp(-t * 5) + Math.sin(w * 3 * i) * 0.05 * Math.exp(-t * 9);
      } else if (kind === 'bass') {
        env = Math.min(1, t / 0.012) * Math.exp(-t * 1.5);
        s = Math.sin(w * i) * 0.85 + Math.sin(w * 2 * i) * 0.18;
      } else if (kind === 'kick') {
        var f = 44 + 96 * Math.exp(-t * 32);
        env = Math.exp(-t * 20);
        s = Math.sin(2 * Math.PI * f * t);
      } else {
        env = Math.min(1, t / 0.01) * Math.min(1, (dur - t) / 0.06);
        s = Math.sin(w * i);
      }
      if (env <= 0.0001) continue;
      var v = s * amp * env;
      L[idx] += v * gl;
      R[idx] += v * gr;
    }
  }

  function addNoise(L, R, sr, start, dur, amp, pan, decay) {
    var i0 = Math.floor(start * sr);
    var n = Math.floor(dur * sr);
    var gl = Math.cos((pan + 1) * Math.PI / 4) * 0.9;
    var gr = Math.sin((pan + 1) * Math.PI / 4) * 0.9;
    var len = L.length;
    var seed = 1234567;
    for (var i = 0; i < n; i++) {
      var idx = i0 + i;
      if (idx < 0 || idx >= len) continue;
      var t = i / sr;
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      var nz = (seed / 0x7fffffff) * 2 - 1;
      var env = Math.exp(-t * (decay || 55)) * Math.min(1, t / 0.002);
      var v = nz * amp * env;
      L[idx] += v * gl;
      R[idx] += v * gr;
    }
  }

  var CONF = {
    chill: {
      bpm: 76,
      prog: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]],
      bass: [45, 41, 36, 43],
      style: 'chill'
    },
    lofi: {
      bpm: 82,
      prog: [[50, 53, 57, 60], [43, 47, 50, 53], [48, 52, 55, 59], [45, 48, 52, 55]],
      bass: [38, 43, 36, 33],
      style: 'lofi'
    },
    upbeat: {
      bpm: 124,
      prog: [[48, 52, 55, 60], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]],
      bass: [36, 43, 45, 41],
      style: 'upbeat'
    }
  };

  CF.BGM = { names: ['chill', 'lofi', 'upbeat'] };

  CF.BGM.make = function (actx, name) {
    var conf = CONF[name];
    if (!conf) return null;
    var sr = actx.sampleRate || 48000;
    var beat = 60 / conf.bpm;
    var bars = 4;
    var loopBeats = bars * 4;
    var total = loopBeats * beat;
    var len = Math.ceil(total * sr);
    var L = new Float32Array(len), R = new Float32Array(len);
    var style = conf.style;

    for (var b = 0; b < bars; b++) {
      var chord = conf.prog[b];
      var root = conf.bass[b];
      var barStart = b * 4 * beat;
      var i, bt;
      if (style === 'chill') {
        for (i = 0; i < 4; i++) addTone(L, R, sr, barStart, 4 * beat, mtof(chord[i]), 0.15, 'pad', -0.4 + i * 0.27);
        var seq = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[1] + 12, chord[3] + 12, chord[2] + 12, chord[1] + 12, chord[2] + 12];
        for (i = 0; i < 8; i++) addTone(L, R, sr, barStart + i * 0.5 * beat, 0.6 * beat, mtof(seq[i]), 0.11, 'pluck', (i % 2 ? 0.28 : -0.28));
        addTone(L, R, sr, barStart, 1.8 * beat, mtof(root), 0.20, 'bass', 0);
        addTone(L, R, sr, barStart + 2 * beat, 1.8 * beat, mtof(root), 0.17, 'bass', 0);
      } else if (style === 'lofi') {
        for (i = 0; i < 4; i++) addTone(L, R, sr, barStart, 1.5 * beat, mtof(chord[i]), 0.14, 'ep', -0.3 + i * 0.2);
        for (i = 0; i < 4; i++) addTone(L, R, sr, barStart + 2.5 * beat, 1.3 * beat, mtof(chord[i]), 0.10, 'ep', 0.3 - i * 0.2);
        addTone(L, R, sr, barStart, 1.7 * beat, mtof(root), 0.22, 'bass', 0);
        addTone(L, R, sr, barStart + 2 * beat, 1.5 * beat, mtof(root), 0.20, 'bass', 0);
        addTone(L, R, sr, barStart, 0.35, mtof(48), 0.5, 'kick', 0);
        addTone(L, R, sr, barStart + 2 * beat, 0.35, mtof(48), 0.45, 'kick', 0);
        addTone(L, R, sr, barStart + 3.5 * beat, 0.3, mtof(48), 0.25, 'kick', 0);
        for (i = 0; i < 4; i++) addNoise(L, R, sr, barStart + (i + 0.5) * beat, 0.07, 0.05, i % 2 ? 0.3 : -0.3, 70);
        addTone(L, R, sr, barStart + 1 * beat, 0.45 * beat, mtof(chord[2] + 12), 0.07, 'pluck', 0.2);
        addTone(L, R, sr, barStart + 3 * beat, 0.45 * beat, mtof(chord[3] + 12), 0.07, 'pluck', -0.2);
      } else {
        // upbeat
        for (i = 0; i < 8; i++) addTone(L, R, sr, barStart + i * 0.5 * beat, 0.42 * beat, mtof(i % 2 ? root + 12 : root), 0.20, 'bass', 0);
        var arp = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[3] + 12, chord[2] + 12, chord[1] + 12, chord[2] + 12, chord[3] + 12];
        for (i = 0; i < 16; i++) addTone(L, R, sr, barStart + i * 0.25 * beat, 0.28 * beat, mtof(arp[i % 8]), 0.085, 'pluck', i % 2 ? 0.35 : -0.35);
        for (i = 0; i < 4; i++) addTone(L, R, sr, barStart + i * beat, 0.3, mtof(48), 0.5, 'kick', 0);
        for (i = 0; i < 8; i++) addNoise(L, R, sr, barStart + (i + 0.5) * beat, 0.05, 0.055, i % 2 ? 0.3 : -0.3, 80);
        addNoise(L, R, sr, barStart + 1 * beat, 0.12, 0.13, 0, 34);
        addNoise(L, R, sr, barStart + 3 * beat, 0.12, 0.13, 0, 34);
      }
    }
    // peak 정규화 + 루프 끝 페이드
    var peak = 0;
    for (var k = 0; k < len; k++) {
      var mx = Math.max(Math.abs(L[k]), Math.abs(R[k]));
      if (mx > peak) peak = mx;
    }
    var gain = peak > 0.9 ? 0.9 / peak : 1;
    var fade = Math.floor(sr * 0.03);
    for (k = 0; k < len; k++) {
      var g = gain;
      if (k < fade) g *= k / fade;
      if (k > len - fade) g *= (len - k) / fade;
      L[k] *= g; R[k] *= g;
    }
    var buf;
    try { buf = actx.createBuffer(2, len, sr); } catch (e) { return null; }
    buf.getChannelData(0).set(L);
    buf.getChannelData(1).set(R);
    return buf;
  };
})();
