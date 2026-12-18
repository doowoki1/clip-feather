/* ClipFeather — 영상 합치기 (여러 클립 순서대로 이어 붙이기) */
(function () {
  'use strict';
  var CF = window.CF;
  var $ = CF.$, $$ = CF.$$;
  var statusEl, applyBtn, listPanel, listRows, totalDur, fileCount, resultPanel, fitChips;
  var st = { clips: [], fit: 'contain', busy: false };

  function renderList() {
    while (listRows.firstChild) listRows.removeChild(listRows.firstChild);
    var total = 0;
    st.clips.forEach(function (c, i) {
      total += c.duration;
      var row = document.createElement('div');
      row.className = 'row-item';
      var idx = document.createElement('span');
      idx.className = 'row-idx';
      idx.textContent = String(i + 1);
      var main = document.createElement('div');
      main.className = 'row-main';
      var nm = document.createElement('div');
      nm.className = 'row-name';
      nm.textContent = CF.baseName(c.file.name);
      var sb = document.createElement('div');
      sb.className = 'row-sub';
      sb.textContent = CF.t('merger.row.sub', CF.fmtTime(c.duration), c.width, c.height);
      main.appendChild(nm);
      main.appendChild(sb);
      var acts = document.createElement('div');
      acts.className = 'row-actions';
      function mkIcon(label, title, disabled, fn) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'icon-btn';
        b.textContent = label;
        b.title = title;
        b.setAttribute('aria-label', title);
        if (disabled) b.disabled = true;
        b.addEventListener('click', fn);
        return b;
      }
      acts.appendChild(mkIcon('↑', CF.t('common.up'), i === 0, function () { move(i, -1); }));
      acts.appendChild(mkIcon('↓', CF.t('common.down'), i === st.clips.length - 1, function () { move(i, 1); }));
      acts.appendChild(mkIcon('✕', CF.t('common.remove'), false, function () { removeClip(i); }));
      row.appendChild(idx);
      row.appendChild(main);
      row.appendChild(acts);
      listRows.appendChild(row);
    });
    fileCount.textContent = String(st.clips.length);
    totalDur.textContent = CF.fmtTime(total);
    listPanel.hidden = !st.clips.length;
    applyBtn.disabled = st.busy || st.clips.length < 2;
  }

  function move(i, dir) {
    var j = i + dir;
    if (j < 0 || j >= st.clips.length) return;
    var tmp = st.clips[i];
    st.clips[i] = st.clips[j];
    st.clips[j] = tmp;
    renderList();
  }

  function removeClip(i) {
    var c = st.clips.splice(i, 1)[0];
    if (c) {
      try { c.el.pause(); } catch (e) {}
      if (c.url) { try { URL.revokeObjectURL(c.url); } catch (e) {} }
    }
    renderList();
  }

  async function addFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    CF.setStatus(statusEl, CF.t('msg.reading'), 'busy');
    for (var i = 0; i < list.length; i++) {
      var file = list[i];
      if (!/^video\//.test(file.type) && !/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) continue;
      try {
        var el = document.createElement('video');
        el.playsInline = true;
        var info = await CF.loadInto(el, file);
        st.clips.push({ file: file, el: el, url: info.url, duration: info.duration, width: info.width, height: info.height, hasAudio: info.hasAudio });
      } catch (err) {
        CF.setStatus(statusEl, CF.errMsg(err) + ' (' + CF.baseName(file.name) + ')', 'error');
      }
    }
    renderList();
    if (st.clips.length) {
      resultPanel.hidden = true;
      CF.setStatus(statusEl, st.clips.length < 2 ? CF.t('merger.one') : CF.t('msg.ready'), st.clips.length < 2 ? 'busy' : 'ok');
    }
  }

  function apply() {
    if (st.busy) return;
    if (st.clips.length < 2) { CF.setStatus(statusEl, CF.t('merger.one'), 'error'); return; }
    var first = st.clips[0];
    var scale = Math.min(1, 1920 / Math.max(first.width, first.height));
    var W = CF.even(first.width * scale), H = CF.even(first.height * scale);
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var totalBytes = 0, totalDurSum = 0, anyAudio = false;
    st.clips.forEach(function (c) { totalBytes += c.file.size; totalDurSum += c.duration; if (c.hasAudio) anyAudio = true; });
    var bitrate = Math.min(10000000, Math.max(2000000, Math.round(totalBytes * 8 / Math.max(0.5, totalDurSum) * 1.05)));
    st.busy = true; applyBtn.disabled = true; resultPanel.hidden = true;
    CF.setStatus(statusEl, CF.t('merger.progress', 0, 1, st.clips.length), 'busy');
    var segments = st.clips.map(function (c) { return { el: c.el, start: 0, end: c.duration, wireAudio: c.hasAudio }; });
    CF.renderTimeline({
      canvas: canvas,
      segments: segments,
      draw: function (c, el, seg, t, w, h) {
        if (st.fit === 'crop') CF.drawCover(c, el, w, h);
        else CF.drawContain(c, el, w, h, '#0a162b');
      },
      fps: 30,
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 128000,
      hasAudio: anyAudio,
      onProgress: function (p) {
        CF.setStatus(statusEl, CF.t('merger.progress', Math.round(p * 100), Math.min(st.clips.length, Math.floor(p * st.clips.length) + 1), st.clips.length), 'busy');
      }
    }).then(function (res) {
      var name = CF.withSuffix(first.file.name, '-merged', res.ext);
      CF.showResult({
        blob: res.blob, name: name, mimeKind: res.mimeInfo.kind.toUpperCase(),
        stats: [
          ['클립', String(st.clips.length) + '개'],
          ['길이', CF.fmtTime(totalDurSum)],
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
      applyBtn.disabled = st.clips.length < 2;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    statusEl = $('#status'); applyBtn = $('#apply-btn'); listPanel = $('#list-panel'); listRows = $('#list-rows');
    totalDur = $('#total-dur'); fileCount = $('#file-count'); resultPanel = $('#result-panel'); fitChips = $('#fit-chips');
    $$('#fit-chips .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#fit-chips .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        st.fit = b.getAttribute('data-fit');
      });
    });
    applyBtn.addEventListener('click', apply);
    CF.initDrop({ onFiles: addFiles });
    CF.consumeHandoff(function (file) { addFiles([file]); });
  });
})();
