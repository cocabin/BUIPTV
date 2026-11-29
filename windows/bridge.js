// Windows build: the page talks to Program.cs the way the Android build talks to MainActivity.
// app.js sees window.AndroidPlayer and plays through it; mpv draws the video under this transparent page.
(function () {
  'use strict';
  function post(m, a) { window.chrome.webview.postMessage(JSON.stringify({ m: m, a: a })); }
  var P = {};
  ['load', 'prefs', 'play', 'pause', 'seek', 'stop', 'selectAudio', 'media', 'exit', 'aspect'].forEach(function (m) {
    P[m] = function () { post(m, Array.prototype.slice.call(arguments)); };
  });
  P.desktop = true; // keyboard/mouse wording in i18n.js
  window.AndroidPlayer = P; // no editText: a real keyboard types in the page

  // F1-F4 = colour keys, media keys, Space = play/pause; holding Enter = OPT (like holding OK on Android)
  var KEYS = { 112: 403, 113: 404, 114: 405, 115: 406, 179: 415, 178: 413, 176: 417, 177: 412 };
  var okTimer = null, okLong = false;
  function typing() { var a = document.activeElement; return !!a && a.tagName === 'INPUT'; }
  function send(code) { if (window.__key) window.__key(code); }
  function stop(e) { e.preventDefault(); e.stopImmediatePropagation(); }
  window.addEventListener('keydown', function (e) {
    if (!e.isTrusted) return; // our own __key events
    var k = e.keyCode;
    // Shift, Ctrl, Alt, Caps/Num/Scroll Lock, Windows keys: a TV remote has none, and the app closes menus on unknown keys
    if ([16, 17, 18, 20, 91, 92, 93, 144, 145].indexOf(k) >= 0) { e.stopImmediatePropagation(); return; }
    if (k === 122) { stop(e); if (!e.repeat) post('fullscreen', []); return; } // F11
    if (KEYS[k]) { stop(e); send(KEYS[k]); return; }
    if (typing()) return;
    if (k === 32) { stop(e); send(415); return; }
    if (k === 13) {
      stop(e);
      if (okTimer || okLong) return; // auto-repeat
      okTimer = setTimeout(function () { okTimer = null; okLong = true; send(1000); }, 600);
    }
  }, true);
  window.addEventListener('keyup', function (e) {
    if (!e.isTrusted || e.keyCode !== 13 || (!okTimer && !okLong)) return;
    stop(e);
    if (okTimer) { clearTimeout(okTimer); okTimer = null; send(13); }
    okLong = false;
  }, true);
}());
