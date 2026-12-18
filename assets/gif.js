/* ClipFeather — 순수 JS GIF89a 인코더 (외부 라이브러리 없음)
   - 프레임별 median-cut 256색 양자화 + LZW 압축 + NETSCAPE 무한 반복
   - CF.GIF.encode(frames[ImageData], width, height, delayCs, onProgress) -> Promise<Blob> */
(function () {
  'use strict';
  var CF = window.CF = window.CF || {};

  function ByteWriter(init) {
    this.buf = new Uint8Array(init || 65536);
    this.len = 0;
  }
  ByteWriter.prototype.ensure = function (n) {
    if (this.len + n > this.buf.length) {
      var nb = new Uint8Array(Math.max(this.buf.length * 2, this.len + n));
      nb.set(this.buf.subarray(0, this.len));
      this.buf = nb;
    }
  };
  ByteWriter.prototype.u8 = function (v) {
    this.ensure(1);
    this.buf[this.len++] = v & 255;
  };
  ByteWriter.prototype.u16 = function (v) {
    this.ensure(2);
    this.buf[this.len++] = v & 255;
    this.buf[this.len++] = (v >> 8) & 255;
  };
  ByteWriter.prototype.data = function (arr) {
    this.ensure(arr.length);
    this.buf.set(arr, this.len);
    this.len += arr.length;
  };
  ByteWriter.prototype.blob = function (type) {
    return new Blob([new Uint8Array(this.buf.buffer, 0, this.len)], { type: type });
  };

  /* ── 히스토그램 (5비트/채널 = 32768 빈) ─────────────── */
  var _cnt = new Int32Array(32768);
  var _sr = new Uint32Array(32768);
  var _sg = new Uint32Array(32768);
  var _sb = new Uint32Array(32768);
  var _used = new Int32Array(32768);
  var _lut = new Int16Array(32768);

  function buildEntries(data) {
    var i;
    for (i = 0; i < 32768; i++) {
      if (_cnt[i]) { _cnt[i] = 0; _sr[i] = 0; _sg[i] = 0; _sb[i] = 0; }
    }
    var usedN = 0;
    for (i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      if (_cnt[key] === 0) _used[usedN++] = key;
      _cnt[key]++;
      _sr[key] += r; _sg[key] += g; _sb[key] += b;
    }
    var entries = new Array(usedN);
    for (i = 0; i < usedN; i++) {
      var k = _used[i], c = _cnt[k];
      entries[i] = { key: k, r: _sr[k] / c, g: _sg[k] / c, b: _sb[k] / c, n: c };
    }
    return entries;
  }

  function boxOf(list) {
    var n = 0, sr = 0, sg = 0, sb = 0;
    var r0 = 255, r1 = 0, g0 = 255, g1 = 0, b0 = 255, b1 = 0;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      n += e.n; sr += e.r * e.n; sg += e.g * e.n; sb += e.b * e.n;
      if (e.r < r0) r0 = e.r; if (e.r > r1) r1 = e.r;
      if (e.g < g0) g0 = e.g; if (e.g > g1) g1 = e.g;
      if (e.b < b0) b0 = e.b; if (e.b > b1) b1 = e.b;
    }
    return {
      list: list, n: n, r: sr / n, g: sg / n, b: sb / n,
      r0: r0, r1: r1, g0: g0, g1: g1, b0: b0, b1: b1,
      range: Math.max(r1 - r0, g1 - g0, b1 - b0)
    };
  }

  function medianCut(entries, maxColors) {
    var boxes = [boxOf(entries)];
    while (boxes.length < maxColors) {
      var bi = -1, best = 0;
      for (var i = 0; i < boxes.length; i++) {
        var bx = boxes[i];
        if (bx.list.length > 1 && bx.range > best) { best = bx.range; bi = i; }
      }
      if (bi < 0 || best <= 0) break;
      var box = boxes[bi];
      var rr = box.r1 - box.r0, gr = box.g1 - box.g0, br = box.b1 - box.b0;
      var ch = (rr >= gr && rr >= br) ? 'r' : (gr >= br ? 'g' : 'b');
      box.list.sort(function (a, b) { return a[ch] - b[ch]; });
      var half = box.n / 2, acc = 0, cut = 1;
      for (var j = 0; j < box.list.length - 1; j++) {
        acc += box.list[j].n;
        if (acc >= half) { cut = j + 1; break; }
      }
      var left = box.list.slice(0, cut), right = box.list.slice(cut);
      if (!left.length || !right.length) break;
      boxes.splice(bi, 1, boxOf(left), boxOf(right));
    }
    var palette = [];
    for (var b = 0; b < boxes.length; b++) {
      var bx2 = boxes[b];
      palette.push([Math.round(bx2.r), Math.round(bx2.g), Math.round(bx2.b)]);
    }
    return palette;
  }

  function quantizeFrame(imgData) {
    var data = imgData.data;
    var entries = buildEntries(data);
    var palette = medianCut(entries, 256);
    if (!palette.length) palette = [[0, 0, 0]];
    var np = palette.length;
    var i, p;
    // 사용된 빈에 대해서만 최근접 팔레트 색을 찾아 LUT 구성
    for (i = 0; i < entries.length; i++) {
      var key = entries[i].key;
      var r = ((key >> 10) & 31) * 8 + 4;
      var g = ((key >> 5) & 31) * 8 + 4;
      var b = (key & 31) * 8 + 4;
      var best = 0, bd = 1e12;
      for (p = 0; p < np; p++) {
        var dr = r - palette[p][0], dg = g - palette[p][1], db = b - palette[p][2];
        var d = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11;
        if (d < bd) { bd = d; best = p; }
      }
      _lut[key] = best;
    }
    var n = data.length >> 2;
    var idx = new Uint8Array(n);
    for (i = 0, p = 0; i < data.length; i += 4) {
      var k2 = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      idx[p++] = _lut[k2] & 255;
    }
    return { palette: palette, indices: idx };
  }

  /* ── LZW (GIF 변형, minCodeSize = 8) ───────────────── */
  function lzwEncode(indices, minCodeSize) {
    var out = new ByteWriter(4096);
    var clearCode = 1 << minCodeSize;
    var eoiCode = clearCode + 1;
    var codeSize = minCodeSize + 1;
    var nextCode = eoiCode + 1;
    var dict = new Map();
    var cur = 0, curBits = 0;
    function emit(code) {
      cur |= code << curBits;
      curBits += codeSize;
      while (curBits >= 8) {
        out.u8(cur & 255);
        cur >>>= 8;
        curBits -= 8;
      }
    }
    emit(clearCode);
    var prefix = indices[0] & 255;
    for (var i = 1; i < indices.length; i++) {
      var k = indices[i] & 255;
      var key = (prefix << 8) | k;
      var found = dict.get(key);
      if (found !== undefined) { prefix = found; continue; }
      emit(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode);
        dict.clear();
        nextCode = eoiCode + 1;
        codeSize = minCodeSize + 1;
      }
      prefix = k;
    }
    emit(prefix);
    emit(eoiCode);
    if (curBits > 0) out.u8(cur & 255);
    return out;
  }

  CF.GIF = {};
  CF.GIF.encode = async function (frames, width, height, delayCs, onProgress) {
    var w = new ByteWriter(1 << 18);
    var first = quantizeFrame(frames[0]);
    var ascii = function (s) { for (var i = 0; i < s.length; i++) w.u8(s.charCodeAt(i)); };
    // Header + Logical Screen Descriptor (GCT 256색)
    ascii('GIF89a');
    w.u16(width); w.u16(height);
    w.u8(0xF7); w.u8(0); w.u8(0);
    for (var c = 0; c < 256; c++) {
      var col = first.palette[c] || [0, 0, 0];
      w.u8(col[0]); w.u8(col[1]); w.u8(col[2]);
    }
    // NETSCAPE2.0 무한 반복
    w.u8(0x21); w.u8(0xFF); w.u8(0x0B); ascii('NETSCAPE2.0');
    w.u8(0x03); w.u8(0x01); w.u16(0); w.u8(0);

    for (var f = 0; f < frames.length; f++) {
      var q = f === 0 ? first : quantizeFrame(frames[f]);
      // Graphic Control Extension
      w.u8(0x21); w.u8(0xF9); w.u8(0x04); w.u8(0x04);
      w.u16(delayCs); w.u8(0); w.u8(0);
      // Image Descriptor + Local Color Table
      w.u8(0x2C); w.u16(0); w.u16(0); w.u16(width); w.u16(height);
      w.u8(0x87);
      for (var c2 = 0; c2 < 256; c2++) {
        var col2 = q.palette[c2] || [0, 0, 0];
        w.u8(col2[0]); w.u8(col2[1]); w.u8(col2[2]);
      }
      w.u8(8);
      var lzw = lzwEncode(q.indices, 8);
      var bytes = lzw.buf.subarray(0, lzw.len);
      var pos = 0;
      while (pos < bytes.length) {
        var n = Math.min(255, bytes.length - pos);
        w.u8(n);
        w.data(bytes.subarray(pos, pos + n));
        pos += n;
      }
      w.u8(0);
      if (onProgress) onProgress((f + 1) / frames.length);
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    w.u8(0x3B);
    return w.blob('image/gif');
  };
})();
