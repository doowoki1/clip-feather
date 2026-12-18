/* ClipFeather — 브라우저 로컬 영상 엔진
   100% 클라이언트 처리: <video> 디코딩 + <canvas> 프레임 + MediaRecorder 인코딩 + Web Audio 믹싱.
   파일은 어디로도 전송되지 않습니다. */
(function () {
  'use strict';
  var CF = window.CF = window.CF || {};
  CF.lang = (document.documentElement.lang || 'ko').slice(0, 2);

  /* ── i18n ───────────────────────────────────────────── */
  CF.t = function (key) {
    var dict = window.CF_I18N || {};
    var cur = dict[CF.lang] || {};
    var s = cur[key];
    if (s == null) s = (dict.ko || {})[key];
    if (s == null) return key;
    if (arguments.length > 1) {
      var args = Array.prototype.slice.call(arguments, 1);
      s = s.replace(/\{(\d+)\}/g, function (m, i) { return args[i] != null ? args[i] : m; });
    }
    return s;
  };

  /* ── DOM 도우미 ─────────────────────────────────────── */
  CF.$ = function (sel, root) { return (root || document).querySelector(sel); };
  CF.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  CF.setStatus = function (el, msg, kind) {
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'status' + (kind ? ' is-' + kind : '');
  };

  /* ── 형식 도우미 ────────────────────────────────────── */
  CF.fmtTime = function (sec, withMs) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    if (withMs) {
      var tenths = Math.round(sec * 100);
      var mm = Math.floor(tenths / 6000);
      var ss = Math.floor((tenths % 6000) / 100);
      var d = tenths % 100;
      return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss + '.' + (d < 10 ? '0' : '') + d;
    }
    var t = Math.floor(sec);
    var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    var st = (s < 10 ? '0' : '') + s;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + st;
    return (m < 10 ? '0' : '') + m + ':' + st;
  };
  CF.fmtBytes = function (n) {
    if (!isFinite(n) || n < 0) return '-';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n >= 102400 ? 0 : 1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  };
  CF.baseName = function (name) { return String(name || '').replace(/^.*[\\\/]/, ''); };
  CF.stripExt = function (name) { return CF.baseName(name).replace(/\.[^.]+$/, '') || 'video'; };
  CF.setExt = function (name, ext) { return CF.stripExt(name) + '.' + ext; };
  CF.withSuffix = function (name, suffix, ext) { return CF.stripExt(name) + suffix + '.' + ext; };
  CF.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  CF.even = function (n) { return Math.max(2, Math.round(n / 2) * 2); };

  CF.download = function (blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  };

  CF.toast = function (msg, isErr) {
    var el = CF.$('#cf-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cf-toast'; el.className = 'cf-toast'; el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg || '';
    el.classList.toggle('is-error', !!isErr);
    el.classList.add('is-show');
    clearTimeout(CF._toastTimer);
    CF._toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 3200);
  };

  /* ── AudioContext · 비디오 오디오 라우팅 ────────────── */
  var _actx = null;
  CF.audioCtx = function () {
    if (!_actx) {
      var C = window.AudioContext || window.webkitAudioContext;
      _actx = new C();
    }
    return _actx;
  };
  CF.videoNode = function (el) {
    if (!el.__cfNode) {
      var actx = CF.audioCtx();
      el.__cfNode = actx.createMediaElementSource(el);
      el.__cfNode.connect(actx.destination);
    }
    return el.__cfNode;
  };
  CF.decodeAudio = function (file) {
    if (!file || !file.arrayBuffer) return Promise.resolve(null);
    return file.arrayBuffer().then(function (buf) {
      return new Promise(function (resolve) {
        var actx = CF.audioCtx();
        var settled = false;
        function ok(ab) { if (!settled) { settled = true; resolve(ab || null); } }
        function bad() { if (!settled) { settled = true; resolve(null); } }
        try {
          var p = actx.decodeAudioData(buf, ok, bad);
          if (p && p.then) p.then(ok, bad);
        } catch (e) { bad(); }
      });
    }).catch(function () { return null; });
  };

  /* ── MP4 / WebM 자동 선택 ───────────────────────────── */
  var _mimeCache = {};
  CF.pickMime = function (hasAudio) {
    var key = hasAudio ? 'a' : 'v';
    if (_mimeCache[key]) return _mimeCache[key];
    var cands = hasAudio ? [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1,mp4a.42',
      'video/mp4;codecs=avc1,opus',
      'video/mp4;codecs=avc1',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ] : [
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    var chosen = '';
    for (var i = 0; i < cands.length; i++) {
      try {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported(cands[i])) { chosen = cands[i]; break; }
      } catch (e) {}
    }
    if (!chosen) chosen = 'video/webm';
    var kind = chosen.indexOf('video/mp4') === 0 ? 'mp4' : 'webm';
    var info = { mime: chosen, kind: kind, ext: kind };
    _mimeCache[key] = info;
    return info;
  };
  CF.formatNote = function () {
    var el = CF.$('#format-note');
    if (!el) return;
    if (!window.MediaRecorder) { el.textContent = CF.t('err.unsupported'); return; }
    var info = CF.pickMime(true);
    el.textContent = info.kind === 'mp4' ? CF.t('status.mp4ok') : CF.t('status.webmfallback');
  };

  /* ── 영상 불러오기 · 탐색 ───────────────────────────── */
  CF.loadInto = function (el, file) {
    return new Promise(function (resolve, reject) {
      if (el._cfUrl) { try { URL.revokeObjectURL(el._cfUrl); } catch (e) {} }
      var url = URL.createObjectURL(file);
      el._cfUrl = url;
      el.preload = 'auto';
      el.playsInline = true;
      try { el.setAttribute('playsinline', ''); } catch (e) {}
      var settled = false;
      function cleanup() {
        el.removeEventListener('loadedmetadata', onMeta);
        el.removeEventListener('error', onErr);
      }
      function fail() { if (settled) return; settled = true; cleanup(); reject(new Error('video-error')); }
      function settle() {
        if (settled) return; settled = true; cleanup();
        if (!el.videoWidth || !el.videoHeight) { reject(new Error('video-error')); return; }
        CF.decodeAudio(file).then(function (ab) {
          var dur = el.duration;
          if (!isFinite(dur) || isNaN(dur) || dur <= 0) dur = ab ? ab.duration : 0;
          resolve({
            el: el, file: file, url: url, duration: dur,
            width: el.videoWidth, height: el.videoHeight,
            audioBuffer: ab, hasAudio: !!ab
          });
        });
      }
      function onErr() { fail(); }
      function onMeta() {
        if (settled) return;
        if (el.duration === Infinity || isNaN(el.duration)) {
          var onT = function () {
            el.removeEventListener('timeupdate', onT);
            try { el.currentTime = 0; } catch (e) {}
            settle();
          };
          el.addEventListener('timeupdate', onT);
          try { el.currentTime = 1e7; } catch (e) { settle(); }
          return;
        }
        settle();
      }
      el.addEventListener('loadedmetadata', onMeta);
      el.addEventListener('error', onErr);
      el.src = url;
      try { el.load(); } catch (e) {}
    });
  };

  CF.seek = function (el, t) {
    return new Promise(function (resolve) {
      var max = (isFinite(el.duration) && el.duration > 0) ? el.duration - 0.001 : t;
      t = Math.max(0, Math.min(t, max));
      if (el.readyState >= 1 && Math.abs(el.currentTime - t) < 0.004) { resolve(); return; }
      var done = false;
      function fin() {
        if (done) return; done = true;
        el.removeEventListener('seeked', fin);
        clearTimeout(tm);
        resolve();
      }
      var tm = setTimeout(fin, 3000);
      el.addEventListener('seeked', fin);
      try { el.currentTime = t; } catch (e) { fin(); }
    });
  };

  /* ── 그리기 도우미 ──────────────────────────────────── */
  CF.drawCover = function (ctx, video, W, H, focusX, focusY) {
    var vw = video.videoWidth || W, vh = video.videoHeight || H;
    if (!vw || !vh) return;
    focusX = focusX == null ? 0.5 : focusX;
    focusY = focusY == null ? 0.5 : focusY;
    var s = Math.max(W / vw, H / vh);
    var sw = W / s, sh = H / s;
    var sx = (vw - sw) * focusX, sy = (vh - sh) * focusY;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
  };

  CF.drawContain = function (ctx, video, W, H, bg) {
    var vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
    var s = Math.min(W / vw, H / vh);
    var dw = vw * s, dh = vh * s;
    ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
  };

  CF.drawBlurFill = function (ctx, video, W, H) {
    var vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;
    ctx.save();
    ctx.fillStyle = '#0a162b';
    ctx.fillRect(0, 0, W, H);
    try { ctx.filter = 'blur(' + Math.max(12, Math.round(W * 0.03)) + 'px) saturate(1.15) brightness(.82)'; } catch (e) {}
    var s = Math.max(W / vw, H / vh) * 1.18;
    var dw = vw * s, dh = vh * s;
    ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
    var s2 = Math.min(W / vw, H / vh);
    var dw2 = vw * s2, dh2 = vh * s2;
    ctx.drawImage(video, (W - dw2) / 2, (H - dh2) / 2, dw2, dh2);
  };

  /* ── 글자 그리기 ────────────────────────────────────── */
  CF.fontFamily = '"Pretendard", "Noto Sans KR", "Noto Sans JP", -apple-system, "Segoe UI", sans-serif';

  CF.wrapLines = function (ctx, text, maxWidth) {
    var out = [];
    String(text || '').split(/\n/).forEach(function (para) {
      para = para.replace(/\s+/g, ' ').trim();
      if (!para) return;
      var words = para.split(' ');
      var line = '';
      function flush() { if (line) { out.push(line); line = ''; } }
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width <= maxWidth) { line = test; return; }
        if (line) flush();
        if (ctx.measureText(w).width <= maxWidth) { line = w; return; }
        var cur = '';
        for (var i = 0; i < w.length; i++) {
          var ch = w.charAt(i);
          if (cur && ctx.measureText(cur + ch).width > maxWidth) { out.push(cur); cur = ''; }
          cur += ch;
        }
        line = cur;
      });
      flush();
    });
    return out;
  };

  CF.roundRect = function (ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  /* 자막 한 덩어리 그리기: o = {W,H,position:'bottom'|'middle'|'top',style:'box'|'outline'|'bar',size:'s'|'m'|'l',accent,barText} */
  CF.drawSubtitleBlock = function (ctx, text, o) {
    if (!text) return;
    var W = o.W, H = o.H;
    var scale = { s: 0.050, m: 0.060, l: 0.072 }[o.size || 'm'] || 0.060;
    var fs = Math.round(W * scale);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + fs + 'px ' + CF.fontFamily;
    var lines = CF.wrapLines(ctx, text, W * 0.84);
    if (lines.length > 4) lines = lines.slice(0, 4);
    if (!lines.length) { ctx.restore(); return; }
    var lh = fs * 1.32;
    var blockH = lines.length * lh;
    var top;
    if (o.position === 'top') top = H * 0.14;
    else if (o.position === 'middle') top = H * 0.5 - blockH / 2;
    else top = H * 0.80 - blockH;
    var maxW = 0;
    lines.forEach(function (l) { maxW = Math.max(maxW, ctx.measureText(l).width); });
    var padX = fs * 0.55, padY = fs * 0.34;
    if (o.style === 'box' || o.style === 'bar') {
      ctx.fillStyle = o.style === 'bar' ? (o.accent || '#ff6b4a') : 'rgba(8, 12, 24, .68)';
      CF.roundRect(ctx, W / 2 - maxW / 2 - padX, top - padY, maxW + padX * 2, blockH + padY * 2, o.style === 'bar' ? fs * 0.24 : fs * 0.32);
      ctx.fill();
    }
    lines.forEach(function (ln, i) {
      var yy = top + lh * i + lh / 2;
      if (o.style === 'outline') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(3, fs * 0.18);
        ctx.strokeStyle = 'rgba(0, 0, 0, .9)';
        ctx.strokeText(ln, W / 2, yy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ln, W / 2, yy);
      } else if (o.style === 'bar') {
        ctx.fillStyle = o.barText || '#ffffff';
        ctx.fillText(ln, W / 2, yy);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ln, W / 2, yy);
      }
    });
    ctx.restore();
  };

  /* 상단 후킹 타이틀 배너: o = {W,H,tone:'coral'|'amber'|'navy'} */
  CF.drawHookBanner = function (ctx, text, o) {
    text = String(text || '').trim();
    if (!text) return;
    var W = o.W, H = o.H;
    var fs = Math.round(W * 0.078);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + fs + 'px ' + CF.fontFamily;
    var lines = CF.wrapLines(ctx, text, W * 0.82);
    if (lines.length > 3) lines = lines.slice(0, 3);
    if (!lines.length) { ctx.restore(); return; }
    var lh = fs * 1.26;
    var blockH = lines.length * lh;
    var padX = fs * 0.5, padY = fs * 0.42;
    var top = H * 0.085;
    var maxW = 0;
    lines.forEach(function (l) { maxW = Math.max(maxW, ctx.measureText(l).width); });
    var bg = { coral: '#ff6b4a', amber: '#fbbf24', navy: '#13305c' }[o.tone || 'coral'] || '#ff6b4a';
    var fg = o.tone === 'amber' ? '#1f1300' : '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, .4)';
    ctx.shadowBlur = fs * 0.4;
    ctx.shadowOffsetY = fs * 0.08;
    ctx.fillStyle = bg;
    CF.roundRect(ctx, W / 2 - maxW / 2 - padX, top, maxW + padX * 2, blockH + padY * 2, fs * 0.36);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = fg;
    lines.forEach(function (ln, i) { ctx.fillText(ln, W / 2, top + padY + lh * i + lh / 2); });
    ctx.restore();
  };

  /* ── 자막 파싱 (SRT 또는 한 줄씩) ───────────────────── */
  CF.parseSubs = function (text, duration) {
    text = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!text) return [];
    if (text.indexOf('-->') >= 0) {
      var blocks = text.split(/\n{2,}/);
      var out = [];
      blocks.forEach(function (b) {
        var lines = b.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        var ti = -1;
        for (var i = 0; i < lines.length; i++) {
          if (lines[i].indexOf('-->') >= 0) { ti = i; break; }
        }
        if (ti < 0) return;
        var m = lines[ti].match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/);
        if (!m) return;
        var s = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
        var e = (+m[5]) * 3600 + (+m[6]) * 60 + (+m[7]) + (+m[8]) / 1000;
        var txt = lines.slice(ti + 1).join('\n').replace(/<[^>]+>/g, '').trim();
        if (txt) out.push({ start: s, end: e, text: txt });
      });
      out.sort(function (a, b) { return a.start - b.start; });
      return out;
    }
    var pl = text.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!pl.length) return [];
    if (pl.length === 1) return [{ start: 0, end: Math.max(duration || 0, 0.01), text: pl[0] }];
    var step = (duration || pl.length) / pl.length;
    return pl.map(function (ln, i) { return { start: step * i, end: step * (i + 1), text: ln }; });
  };
  CF.subAt = function (list, t) {
    for (var i = 0; i < list.length; i++) {
      if (t >= list[i].start && t < list[i].end) return list[i].text;
    }
    return '';
  };

  /* ── 타임라인 렌더링 파이프라인 ─────────────────────── */
  /* opts = { canvas, segments:[{el,start,end,wireAudio}], draw(ctx, el, seg, tGlobal, W, H),
              fps, videoBitsPerSecond, audioBitsPerSecond, hasAudio, onProgress,
              audioExtras(actx, dest) -> {nodes:[], stop:fn} } */
  CF.renderTimeline = async function (opts) {
    if (!window.MediaRecorder) throw new Error('no-recorder');
    var canvas = opts.canvas;
    var segments = opts.segments || [];
    var draw = opts.draw;
    var W = canvas.width, H = canvas.height;
    var ctx = canvas.getContext('2d');
    var fps = opts.fps || 30;
    var actx = CF.audioCtx();
    try { await actx.resume(); } catch (e) {}
    var hasAudio = !!opts.hasAudio;
    var mimeInfo = CF.pickMime(hasAudio);
    var stream = canvas.captureStream(fps);
    var dest = null, extras = null, nodes = [];
    if (hasAudio) {
      dest = actx.createMediaStreamDestination();
      var at = dest.stream.getAudioTracks()[0];
      if (at) stream.addTrack(at);
      segments.forEach(function (seg) {
        if (seg.wireAudio === false) return;
        var node = CF.videoNode(seg.el);
        try { node.disconnect(); } catch (e) {}
        node.connect(dest);
        nodes.push(node);
      });
      if (opts.audioExtras) extras = opts.audioExtras(actx, dest) || null;
    }
    var recOpts = { mimeType: mimeInfo.mime };
    if (opts.videoBitsPerSecond) recOpts.videoBitsPerSecond = Math.round(opts.videoBitsPerSecond);
    if (hasAudio && opts.audioBitsPerSecond) recOpts.audioBitsPerSecond = Math.round(opts.audioBitsPerSecond);
    var rec;
    try { rec = new MediaRecorder(stream, recOpts); }
    catch (e) {
      try { rec = new MediaRecorder(stream, { mimeType: mimeInfo.mime }); }
      catch (e2) { rec = new MediaRecorder(stream); }
    }
    var chunks = [];
    rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
    var stopped = new Promise(function (resolve) { rec.onstop = resolve; });
    var total = 0;
    segments.forEach(function (s) { total += Math.max(0, s.end - s.start); });
    if (total <= 0.02) throw new Error('too-short');
    // 첫 프레임을 먼저 그려 두고 녹화를 시작합니다.
    var first = segments[0];
    try { first.el.pause(); } catch (e) {}
    await CF.seek(first.el, first.start);
    draw(ctx, first.el, first, 0, W, H);
    rec.start(250);
    var elapsed = 0;
    try {
      for (var i = 0; i < segments.length; i++) {
        var sg = segments[i];
        if (i > 0) {
          try { sg.el.pause(); } catch (e) {}
          await CF.seek(sg.el, sg.start);
          draw(ctx, sg.el, sg, elapsed, W, H);
        }
        try { await sg.el.play(); } catch (e) {}
        await new Promise(function (resolve) {
          var done = false;
          function tick() {
            if (done) return;
            var t = sg.el.currentTime;
            if (t > sg.end) t = sg.end;
            draw(ctx, sg.el, sg, elapsed + Math.max(0, t - sg.start), W, H);
            if (opts.onProgress) {
              try { opts.onProgress(Math.min(0.99, (elapsed + Math.max(0, t - sg.start)) / total)); } catch (e) {}
            }
            if (t >= sg.end - 0.015 || sg.el.ended) {
              done = true;
              try { sg.el.pause(); } catch (e) {}
              resolve();
              return;
            }
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        });
        elapsed += Math.max(0, sg.end - sg.start);
      }
      await new Promise(function (r) { setTimeout(r, 200); });
      rec.stop();
      await stopped;
    } finally {
      if (extras && extras.stop) { try { extras.stop(); } catch (e) {} }
      if (extras && extras.nodes) { extras.nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} }); }
      nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} try { n.connect(actx.destination); } catch (e) {} });
      segments.forEach(function (s) { try { s.el.pause(); } catch (e) {} });
      try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
      if (dest) { try { dest.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
    }
    var type = String(rec.mimeType || mimeInfo.mime).split(';')[0];
    var blob = new Blob(chunks, { type: type });
    var ext = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
    return { blob: blob, mime: type, ext: ext, duration: elapsed, mimeInfo: mimeInfo };
  };

  CF.errMsg = function (err) {
    var code = (err && err.message) || '';
    if (code === 'video-error') return CF.t('err.read');
    if (code === 'no-recorder') return CF.t('err.unsupported');
    if (code === 'too-short') return CF.t('err.range');
    if (code === 'encode') return CF.t('err.encode');
    return CF.t('err.general');
  };

  /* ── 결과 패널 ──────────────────────────────────────── */
  CF.lastResult = null;
  CF.showResult = function (o) {
    var panel = CF.$('#result-panel');
    if (!panel) return;
    CF.lastResult = { blob: o.blob, name: o.name };
    var nameEl = CF.$('#result-name'), subEl = CF.$('#result-sub');
    if (nameEl) nameEl.textContent = o.name;
    if (subEl) subEl.textContent = CF.fmtBytes(o.blob.size) + (o.kind === 'gif' ? ' · GIF89a' : ' · ' + (o.mimeKind || 'video'));
    var stats = CF.$('#result-stats');
    if (stats) {
      while (stats.firstChild) stats.removeChild(stats.firstChild);
      (o.stats || []).forEach(function (s) {
        var sp = document.createElement('span');
        sp.appendChild(document.createTextNode(s[0] + ' '));
        var b = document.createElement('b');
        b.textContent = s[1];
        sp.appendChild(b);
        stats.appendChild(sp);
      });
    }
    var video = CF.$('#result-video'), img = CF.$('#result-img');
    if (o.kind === 'gif') {
      if (video) { video.hidden = true; video.removeAttribute('src'); }
      if (img) {
        if (img._cfUrl) { try { URL.revokeObjectURL(img._cfUrl); } catch (e) {} }
        img._cfUrl = URL.createObjectURL(o.blob);
        img.src = img._cfUrl;
        img.hidden = false;
      }
    } else {
      if (img) img.hidden = true;
      if (video) {
        if (video._cfUrl) { try { URL.revokeObjectURL(video._cfUrl); } catch (e) {} }
        video._cfUrl = URL.createObjectURL(o.blob);
        video.src = video._cfUrl;
        video.hidden = false;
        try { video.load(); } catch (e) {}
      }
    }
    panel.hidden = false;
    CF.handoffReady(o.blob, o.name);
    if (o.download !== false) CF.download(o.blob, o.name);
  };

  CF.initResult = function () {
    var dl = CF.$('#result-dl');
    if (dl) {
      dl.addEventListener('click', function () {
        if (CF.lastResult) CF.download(CF.lastResult.blob, CF.lastResult.name);
      });
    }
    CF.formatNote();
  };

  /* ── 드롭 영역 공통 초기화 ──────────────────────────── */
  CF.initDrop = function (opts) {
    var drop = CF.$('#drop'), input = CF.$('#file-input');
    if (!drop || !input) return;
    function handle(files) {
      var list = Array.prototype.slice.call(files || []);
      if (!list.length) return;
      if (!input.multiple) list = [list[0]];
      if (opts && opts.onFiles) opts.onFiles(list);
    }
    input.addEventListener('change', function () {
      handle(input.files);
      try { input.value = ''; } catch (e) {}
    });
    drop.addEventListener('click', function (e) {
      if (e.target === input) return;
      input.click();
    });
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    ['dragenter', 'dragover'].forEach(function (n) {
      drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('is-drag'); });
    });
    ['dragleave', 'drop'].forEach(function (n) {
      drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('is-drag'); });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) handle(e.dataTransfer.files);
    });
    if (opts && opts.accept) input.setAttribute('accept', opts.accept);
  };

  /* ── 도구 간 바로 보내기(핸드오프) — IndexedDB(cf_handoff) + sessionStorage 폴백 ── */
  var HD_DB = 'cf_handoff', HD_STORE = 'files', HD_TTL = 60 * 60 * 1000, HD_MAX_FALLBACK = 4500000;
  var hdSrc = null, hdBusy = false;

  function hdOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no-idb')); return; }
      var req;
      try { req = window.indexedDB.open(HD_DB, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(HD_STORE)) db.createObjectStore(HD_STORE, { keyPath: 'id' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('idb-open')); };
      req.onblocked = function () { reject(new Error('idb-blocked')); };
    });
  }
  function hdReq(mode, run) {
    return hdOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        try { tx = db.transaction(HD_STORE, mode); } catch (e) { db.close(); reject(e); return; }
        var store = tx.objectStore(HD_STORE);
        var out;
        try { out = run(store); } catch (e2) { db.close(); reject(e2); return; }
        tx.oncomplete = function () { db.close(); resolve(out && out.result); };
        tx.onerror = function () { db.close(); reject(tx.error || new Error('idb-tx')); };
        tx.onabort = function () { db.close(); reject(tx.error || new Error('idb-abort')); };
      });
    });
  }
  function hdPurge() {
    var limit = Date.now() - HD_TTL;
    hdReq('readwrite', function (store) {
      var req = store.openCursor();
      req.onsuccess = function () {
        var cur = req.result;
        if (!cur) return;
        if (!cur.value || (cur.value.at || 0) < limit) cur.delete();
        cur.continue();
      };
      return req;
    }).catch(function () {});
    try {
      for (var i = sessionStorage.length - 1; i >= 0; i--) {
        var k = sessionStorage.key(i);
        if (k && k.indexOf('cf_handoff:') === 0) {
          try {
            var rec = JSON.parse(sessionStorage.getItem(k) || 'null');
            if (!rec || (rec.at || 0) < limit) sessionStorage.removeItem(k);
          } catch (e) { sessionStorage.removeItem(k); }
        }
      }
    } catch (e2) {}
  }
  hdPurge();

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result || '')); };
      fr.onerror = function () { reject(fr.error || new Error('read')); };
      fr.readAsDataURL(blob);
    });
  }
  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl).split(',');
    var meta = parts[0] || '';
    var mime = (meta.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream';
    var bin = atob(parts[1] || '');
    var len = bin.length, arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  CF.handoffPut = function (blob, name) {
    var id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    var rec = { id: id, at: Date.now(), name: name || 'video', type: blob.type || 'application/octet-stream', size: blob.size, blob: blob };
    var p;
    try { p = hdReq('readwrite', function (store) { return store.put(rec); }); }
    catch (e) { p = Promise.reject(e); }
    return p.then(function () { hdPurge(); return id; }).catch(function () {
      return blobToDataUrl(blob).then(function (dataUrl) {
        if (dataUrl.length > HD_MAX_FALLBACK) throw new Error('handoff-too-large');
        try {
          sessionStorage.setItem('cf_handoff:' + id, JSON.stringify({ id: id, at: Date.now(), name: rec.name, type: rec.type, dataUrl: dataUrl }));
        } catch (e2) { throw new Error('handoff-storage'); }
        return id;
      });
    });
  };

  CF.handoffGet = function (id) {
    if (!id) return Promise.resolve(null);
    var raw = null;
    try { raw = sessionStorage.getItem('cf_handoff:' + id); } catch (e) {}
    if (raw) {
      try {
        var rec = JSON.parse(raw);
        sessionStorage.removeItem('cf_handoff:' + id);
        if (rec && rec.dataUrl) return Promise.resolve({ name: rec.name, type: rec.type, blob: dataUrlToBlob(rec.dataUrl) });
      } catch (e2) {}
    }
    return hdReq('readonly', function (store) { return store.get(id); }).then(function (rec2) {
      if (!rec2 || !rec2.blob) return null;
      hdReq('readwrite', function (store) { return store.delete(id); }).catch(function () {});
      return { name: rec2.name, type: rec2.type, blob: rec2.blob };
    }).catch(function () { return null; });
  };

  CF.handoffReady = function (blob, name) {
    hdSrc = (blob && blob.size) ? { blob: blob, name: name || 'video' } : null;
    var box = CF.$('#handoff');
    if (box) box.hidden = !hdSrc;
  };

  function hdInitChips() {
    CF.$$('.handoff-chip').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (!hdSrc) { e.preventDefault(); return; }
        e.preventDefault();
        if (hdBusy) return;
        hdBusy = true;
        var href = a.getAttribute('href') || '';
        CF.handoffPut(hdSrc.blob, hdSrc.name).then(function (id) {
          var sep = href.indexOf('?') >= 0 ? '&' : '?';
          window.location.href = href + sep + 'h=' + encodeURIComponent(id);
        }).catch(function (err) {
          hdBusy = false;
          console.warn('[ClipFeather] handoff failed', err);
          CF.toast(CF.t('handoff.fail'), true);
        });
      });
    });
  }
  hdInitChips();

  CF.consumeHandoff = function (onFile) {
    var id = '';
    try { id = new URLSearchParams(window.location.search).get('h') || ''; } catch (e) {}
    if (!id) return Promise.resolve(false);
    try {
      var url = new URL(window.location.href);
      url.searchParams.delete('h');
      window.history.replaceState(null, '', url.pathname + (url.search || '') + (url.hash || ''));
    } catch (e2) {}
    return CF.handoffGet(id).then(function (rec) {
      if (!rec || !rec.blob) { CF.toast(CF.t('handoff.notFound'), true); return false; }
      var file;
      try { file = new File([rec.blob], rec.name || 'video', { type: rec.type || rec.blob.type || 'video/mp4' }); }
      catch (e3) { file = rec.blob; try { file.name = rec.name || 'video'; } catch (e4) {} }
      onFile(file);
      CF.toast(CF.t('handoff.received'));
      return true;
    }).catch(function () {
      CF.toast(CF.t('handoff.notFound'), true);
      return false;
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { CF.initResult(); });
  } else {
    CF.initResult();
  }
})();
