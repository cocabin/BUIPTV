/*!
 * mkv-tracks.js
 * Matroska (.mkv) basligindan altyazi track'lerini (dil, ad, forced) okur.
 * Sadece ilk birkac MB gerekir; XHR Range ile cekilir.
 * Global: parseMkvTracks(ArrayBuffer) -> [{number,type,codec,language,name,forced,default,index}]
 */
(function (root) {
  'use strict';

  var ID_SEGMENT = 0x18538067;
  var ID_TRACKS = 0x1654AE6B;
  var ID_TRACK_ENTRY = 0xAE;
  var ID_TRACK_NUMBER = 0xD7;
  var ID_TRACK_TYPE = 0x83;
  var ID_CODEC_ID = 0x86;
  var ID_LANGUAGE = 0x22B59C;
  var ID_LANGUAGE_IETF = 0x22B59D;
  var ID_NAME = 0x536E;
  var ID_FLAG_DEFAULT = 0x88;
  var ID_FLAG_FORCED = 0x55AA;

  var decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

  function readVint(buf, pos, keepMarker) {
    if (pos < 0 || pos >= buf.length) return null;
    var first = buf[pos];
    if (first === 0) return null;
    var len = 1, mask = 0x80;
    while (len <= 8 && (first & mask) === 0) { mask >>= 1; len += 1; }
    if (len > 8 || pos + len > buf.length) return null;
    var value = keepMarker ? first : (first & (mask - 1));
    for (var i = 1; i < len; i += 1) value = value * 256 + buf[pos + i];
    return { len: len, value: value };
  }

  function readElement(buf, pos, end) {
    var id = readVint(buf, pos, true);
    if (!id || id.len > 4) return null;
    var size = readVint(buf, pos + id.len, false);
    if (!size) return null;
    var start = pos + id.len + size.len;
    var unknown = size.value === Math.pow(2, 7 * size.len) - 1;
    var len = unknown ? end - start : size.value;
    if (len < 0 || start + len > end) len = end - start;
    return { id: id.value, start: start, end: start + len, next: start + len, unknown: unknown };
  }

  function readUint(buf, start, end) {
    var v = 0;
    for (var i = start; i < end; i += 1) v = v * 256 + buf[i];
    return v;
  }

  function readString(buf, start, end) {
    if (end <= start) return '';
    var bytes = buf.subarray(start, end);
    if (!decoder) return '';
    return decoder.decode(bytes).replace(/\0+$/, '').trim();
  }

  function parseEntry(buf, start, end) {
    var t = { number: 0, type: 0, codec: '', language: '', name: '', forced: false, def: false };
    var pos = start;
    while (pos < end) {
      var el = readElement(buf, pos, end);
      if (!el || el.unknown) break;
      switch (el.id) {
        case ID_TRACK_NUMBER: t.number = readUint(buf, el.start, el.end); break;
        case ID_TRACK_TYPE: t.type = readUint(buf, el.start, el.end); break;
        case ID_CODEC_ID: t.codec = readString(buf, el.start, el.end); break;
        case ID_LANGUAGE: t.language = readString(buf, el.start, el.end); break;
        case ID_LANGUAGE_IETF: t.languageIETF = readString(buf, el.start, el.end); break;
        case ID_NAME: t.name = readString(buf, el.start, el.end); break;
        case ID_FLAG_FORCED: t.forced = readUint(buf, el.start, el.end) !== 0; break;
        case ID_FLAG_DEFAULT: t.def = readUint(buf, el.start, el.end) !== 0; break;
      }
      pos = el.next;
      if (pos <= el.start) break;
    }
    if (t.languageIETF) t.language = t.languageIETF;
    return t;
  }

  function mkvEntries(buf) {
    var end = buf.length;
    var segment = null, pos = 0;

    // EBML basligini atlayip Segment'i bul.
    while (pos < end) {
      var top = readElement(buf, pos, end);
      if (!top) return null;
      if (top.id === ID_SEGMENT) { segment = top; break; }
      if (top.unknown) return null;
      pos = top.next;
      if (pos <= top.start) return null;
    }
    if (!segment) return null;

    var tracks = null;
    pos = segment.start;
    while (pos < segment.end) {
      var child = readElement(buf, pos, segment.end);
      if (!child) return null;
      if (child.id === ID_TRACKS) { tracks = child; break; }
      if (child.unknown) return null;
      pos = child.next;
      if (pos <= child.start) return null;
    }
    if (!tracks) return null;

    var out = [];
    pos = tracks.start;
    while (pos < tracks.end) {
      var el = readElement(buf, pos, tracks.end);
      if (!el) break;
      if (el.id === ID_TRACK_ENTRY) {
        var entry = parseEntry(buf, el.start, el.end);
        if (entry) out.push(entry);
      }
      if (el.unknown) break;
      pos = el.next;
      if (pos <= el.start) break;
    }
    return out;
  }

  // ---- MP4 / MOV: moov > trak > (tkhd, mdia > (mdhd, hdlr, elng)). Long films have a moov of
  // several MB, so the parser hops box to box and only reads headers. A byte outside the chunks
  // we have throws {need: offset}; the caller fetches a small range there and parses again.
  var MP4_SUB = { sbtl: 1, text: 1, subt: 1, clcp: 1 };
  function mp4Entries(chunks) {
    function b(p) {
      for (var i = 0; i < chunks.length; i += 1) {
        var c = chunks[i];
        if (p >= c.off && p < c.off + c.bytes.length) return c.bytes[p - c.off];
      }
      throw { need: p };
    }
    function u32(p) { return ((b(p) << 24) >>> 0) + (b(p + 1) << 16) + (b(p + 2) << 8) + b(p + 3); }
    function str4(p) { return String.fromCharCode(b(p), b(p + 1), b(p + 2), b(p + 3)); }
    function box(pos, end) {
      if (pos + 8 > end) return null;
      var size = u32(pos), hdr = 8;
      if (size === 1) { size = u32(pos + 8) * 4294967296 + u32(pos + 12); hdr = 16; }
      else if (size === 0) { if (end === Infinity) return null; size = end - pos; }
      if (size < hdr || pos + size > end) return null;
      return { type: str4(pos + 4), start: pos + hdr, end: pos + size };
    }
    function kids(bx, fn) { var pos = bx.start, c; while ((c = box(pos, bx.end))) { fn(c); pos = c.end; } }
    var pos = 0, top, moov = null, n = 0;
    while (!moov && n++ < 64 && (top = box(pos, Infinity))) { if (top.type === 'moov') moov = top; pos = top.end; }
    if (!moov) return null;
    var out = [];
    kids(moov, function (trak) {
      if (trak.type !== 'trak') return;
      var t = { number: 0, type: 0, codec: '', language: '', name: '', forced: false, def: false };
      kids(trak, function (c) {
        if (c.type === 'tkhd') t.number = u32(c.start + (b(c.start) === 1 ? 20 : 12));
        if (c.type !== 'mdia') return;
        kids(c, function (m) {
          if (m.type === 'hdlr') {
            var h = str4(m.start + 8);
            t.type = h === 'soun' ? 2 : MP4_SUB[h] ? 17 : 0;
            t.codec = h;
          } else if (m.type === 'mdhd') {
            var o = m.start + (b(m.start) === 1 ? 32 : 20), l = (b(o) << 8) + b(o + 1);
            if (!t.language && l) t.language = String.fromCharCode(((l >> 10) & 31) + 96, ((l >> 5) & 31) + 96, (l & 31) + 96);
          } else if (m.type === 'elng') {
            var a = [];
            for (var p = m.start + 4; p < m.end && a.length < 32; p += 1) a.push(b(p));
            t.language = readString(new Uint8Array(a), 0, a.length) || t.language;
          }
        });
      });
      if (t.type) out.push(t);
    });
    return out;
  }

  // -> { subs: [...], audio: [...] } in track order (subtitle index = LG selectTrack index),
  // { need: offset } when an MP4 needs more bytes (pass them back as extra [{off, bytes}]), or null.
  function parseTracks(buffer, extra) {
    if (!buffer || !buffer.byteLength || buffer.byteLength < 16) return null;
    var buf = new Uint8Array(buffer), entries;
    if (buf[0] === 0x1A && buf[1] === 0x45 && buf[2] === 0xDF && buf[3] === 0xA3) entries = mkvEntries(buf);
    else if (/^(ftyp|moov|free|wide|mdat|skip)$/.test(String.fromCharCode(buf[4], buf[5], buf[6], buf[7]))) {
      try { entries = mp4Entries([{ off: 0, bytes: buf }].concat(extra || [])); } catch (e) {
        if (e && typeof e.need === 'number') return { need: e.need };
        throw e;
      }
    }
    if (!entries) return null;
    function pick(type) {
      var l = entries.filter(function (t) { return t.type === type; }).sort(function (x, y) { return x.number - y.number; });
      for (var i = 0; i < l.length; i += 1) l[i].index = i;
      return l;
    }
    return { subs: pick(17), audio: pick(2) }; // [] = read, none of that kind
  }
  function parseMkvTracks(buffer) { var r = parseTracks(buffer); return r && r.subs ? r.subs : null; }

  if (typeof module !== 'undefined' && module.exports) module.exports = { parseMkvTracks: parseMkvTracks, parseTracks: parseTracks };
  root.parseMkvTracks = parseMkvTracks;
  root.parseTracks = parseTracks;
}(typeof window !== 'undefined' ? window : this));
