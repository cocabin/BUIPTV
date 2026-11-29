// Subtitle helpers. ES2015 only (Chromium 53). Pure functions, tested in tests/test_subs.js.

// Downloadable subtitle files from an Xtream panel reply. The `subtitles` field has no standard
// shape: a URL list, objects with a url-like key, a language -> url map, a JSON/base64 string,
// or ffprobe stream descriptors (embedded tracks, nothing to download - skipped here).
function panelSubs(objs, base) {
  var out = [], seen = {};
  function add(url, name) {
    url = String(url).trim();
    if (base && url.charAt(0) === '/') url = base + url;
    if (!/^https?:\/\//i.test(url) || seen[url]) return;
    seen[url] = 1;
    out.push({ url: url, name: name ? String(name) : 'Altyazı ' + (out.length + 1) });
  }
  function walk(v, name, depth) {
    if (v == null || depth > 4) return;
    if (typeof v === 'string') {
      var s = v.trim();
      if (/^(https?:\/\/|\/)\S+$/i.test(s)) return add(s, name);
      if (/^[\[{]/.test(s)) { try { return walk(JSON.parse(s), name, depth + 1); } catch (e) { return; } }
      if (/^[A-Za-z0-9+/=\s]{16,}$/.test(s) && typeof atob === 'function') {
        try { var d = atob(s.replace(/\s/g, '')); if (/^[\[{]|^https?:/.test(d)) walk(d, name, depth + 1); } catch (e) { /* not base64 */ }
      }
      return;
    }
    if (Array.isArray(v)) { v.forEach(function (x) { walk(x, name, depth + 1); }); return; }
    if (typeof v === 'object') {
      var url = v.url || v.file || v.src || v.link || v.subtitle_file || v.path;
      var label = v.label || v.language || v.lang || v.name || v.title || (v.tags && (v.tags.title || v.tags.language)) || name;
      if (url) return walk(url, label, depth + 1);
      Object.keys(v).forEach(function (k) { if (typeof v[k] === 'string') walk(v[k], k, depth + 1); }); // { tur: "http://..." }
    }
  }
  objs.forEach(function (o) {
    if (o && typeof o === 'object') ['subtitles', 'subtitle', 'subs', 'sub'].forEach(function (k) { walk(o[k], '', 0); });
  });
  return out;
}

// Bytes -> text: UTF-8 when valid, else Windows-1254 (old Turkish .srt files).
function decodeSub(buf) {
  var t;
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (e) { t = new TextDecoder('windows-1254').decode(buf); }
  return fixTurkish(t);
}

// Turkish text once read as Western (Windows-1252) and saved again shows ý þ ð Ý Þ Ð where
// ı ş ğ İ Ş Ğ belong (ç ö ü â survive). Those six letters are not Turkish, so the swap is safe
// when the text otherwise looks Turkish.
var MOJI_TR = { 'ý': 'ı', 'þ': 'ş', 'ð': 'ğ', 'Ý': 'İ', 'Þ': 'Ş', 'Ð': 'Ğ' };
function fixTurkish(t) {
  if (!/[ýþðÝÞÐ]/.test(t) || !/[çöüÇÖÜ]|\b(bir|ve|bu|ne|için|değil)\b/i.test(t)) return t;
  return t.replace(/[ýþðÝÞÐ]/g, function (c) { return MOJI_TR[c]; });
}

// SRT or VTT text -> WebVTT, or '' if the format is not supported.
// shortcut: ASS/SSA files are not converted; add a converter if a panel serves them.
function toVtt(t) {
  t = String(t || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (/^WEBVTT/.test(t)) return t;
  if (!/\d{1,2}:\d\d:\d\d[,.]\d{1,3}\s*-->/.test(t)) return '';
  return 'WEBVTT\n\n' + t
    .replace(/\{\\[^}]*\}/g, '') // {\an8} style codes
    .replace(/(\d{1,2}:\d\d:\d\d)[,.](\d{1,3})/g, function (m, hms, ms) {
      return (hms.length === 7 ? '0' : '') + hms + '.' + (ms + '00').slice(0, 3);
    });
}

// ---- Kendi altyazi katmanimiz -------------------------------------------------
// webOS 4.5 (2019) native <track>/TextTrack'i cizmiyor: activeCues dolu olsa bile
// ekranda yazi cikmiyor. Bu yuzden VTT'yi kendimiz cozup <video> uzerine ciziyoruz.

function vttTime(s) {
  s = String(s).replace(',', '.');
  var p = s.split(':'), h = 0, m = 0, sec = 0;
  if (p.length === 3) { h = +p[0]; m = +p[1]; sec = +p[2]; }
  else if (p.length === 2) { m = +p[0]; sec = +p[1]; }
  else { sec = +p[0]; }
  return h * 3600 + m * 60 + sec;
}

function parseVtt(text) {
  var lines = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  var re = /^\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{1,3})/;
  var cues = [], i = 0;
  while (i < lines.length) {
    var m = re.exec(lines[i]);
    if (!m) { i += 1; continue; }
    var start = vttTime(m[1]), end = vttTime(m[2]);
    i += 1;
    var buf = [];
    while (i < lines.length && lines[i].trim() !== '' && !re.test(lines[i])) { buf.push(lines[i]); i += 1; }
    if (buf.length && end > start) cues.push({ start: start, end: end, text: buf.join('\n') });
  }
  cues.sort(function (a, b) { return a.start - b.start; });
  return cues;
}

function subEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function subHtml(t) {
  return subEsc(t).replace(/\n/g, '<br>').replace(/&lt;(\/?)(i|b|u)&gt;/gi, '<$1$2>');
}

function SubtitleOverlay(video, box) {
  this.video = video;
  this.box = box;
  this.cues = [];
  this.on = false;
  this.offset = 0;
  this._cue = null;
  this._html = '';
  var self = this;
  var draw = function () { self._render(); };
  video.addEventListener('timeupdate', draw);
  video.addEventListener('seeked', draw);
  video.addEventListener('play', draw);
  video.addEventListener('pause', draw);
}

SubtitleOverlay.prototype.set = function (cues) {
  this.cues = cues || [];
  this._cue = null;
  this._render(true);
};

SubtitleOverlay.prototype.show = function (on) {
  this.on = on !== false;
  this._render(true);
};

SubtitleOverlay.prototype.hide = function () { this.show(false); };

SubtitleOverlay.prototype.clear = function () {
  this.cues = [];
  this._cue = null;
  this._html = '';
  this.box.style.display = 'none';
  this.box.innerHTML = '';
};

SubtitleOverlay.prototype.setOffset = function (sec) {
  this.offset = +sec || 0;
  this._render(true);
};

SubtitleOverlay.prototype._find = function (t) {
  var lo = 0, hi = this.cues.length - 1, best = null;
  while (lo <= hi) {
    var mid = (lo + hi) >> 1, c = this.cues[mid];
    if (c.start <= t) { best = c; lo = mid + 1; } else { hi = mid - 1; }
  }
  return best && t < best.end ? best : null;
};

SubtitleOverlay.prototype._render = function (force) {
  if (!this.on || !this.cues.length) {
    if (this.box.style.display !== 'none') { this.box.style.display = 'none'; this.box.innerHTML = ''; }
    return;
  }
  var cue = this._find(this.video.currentTime + this.offset);
  if (!force && cue === this._cue) return;
  this._cue = cue;
  if (!cue) {
    if (this.box.style.display !== 'none') { this.box.style.display = 'none'; this.box.innerHTML = ''; }
    return;
  }
  var html = subHtml(cue.text);
  if (html !== this._html) { this.box.innerHTML = '<span>' + html + '</span>'; this._html = html; }
  this.box.style.display = 'block';
};

if (typeof module !== 'undefined') {
  module.exports = {
    panelSubs: panelSubs, decodeSub: decodeSub, fixTurkish: fixTurkish, toVtt: toVtt,
    parseVtt: parseVtt, SubtitleOverlay: SubtitleOverlay
  };
}
