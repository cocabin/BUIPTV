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
  // Desktop only: mouse wheel = volume, with a styled on-screen bar drawn here (mpv sets the level).
  var vol = 100, box, fill, pct, icon, hideT;
  function ui() {
    if (box) return;
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:50%;bottom:9%;transform:translateX(-50%);z-index:2147483647;' +
      'display:flex;align-items:center;gap:14px;padding:13px 20px;border-radius:18px;pointer-events:none;' +
      'background:linear-gradient(180deg,rgba(18,28,48,.82),rgba(12,20,36,.82));border:1px solid rgba(120,180,255,.22);' +
      'box-shadow:0 10px 34px rgba(0,0,0,.5);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);' +
      "font:600 20px/1 'Segoe UI',system-ui,sans-serif;color:#eaf3ff;opacity:0;transition:opacity .18s ease";
    icon = document.createElement('span'); icon.style.cssText = 'font-size:20px;filter:drop-shadow(0 0 6px rgba(90,170,255,.6))';
    var track = document.createElement('div');
    track.style.cssText = 'width:260px;height:8px;border-radius:99px;background:rgba(150,185,235,.18);overflow:hidden';
    fill = document.createElement('div');
    fill.style.cssText = 'height:100%;border-radius:99px;transition:width .12s ease;' +
      'background:linear-gradient(90deg,#3f8dff,#5ec6ff);box-shadow:0 0 12px rgba(74,150,255,.75)';
    track.appendChild(fill);
    pct = document.createElement('span'); pct.style.cssText = 'min-width:46px;text-align:right;color:#cfe4ff';
    box.appendChild(icon); box.appendChild(track); box.appendChild(pct);
    (document.body || document.documentElement).appendChild(box);
  }
  function show() {
    ui();
    icon.textContent = vol === 0 ? '🔇' : '🔊';
    fill.style.width = vol + '%';
    pct.textContent = '%' + vol;
    box.style.opacity = '1';
    clearTimeout(hideT);
    hideT = setTimeout(function () { box.style.opacity = '0'; }, 1100);
  }
  window.addEventListener('wheel', function (e) {
    e.preventDefault();
    // The wheel's target is always <body>, so decide by app state, not the hovered element:
    // volume only while watching the fullscreen video with no channel list or menu open (app.js owns the wheel there).
    var chlist = document.getElementById('chlist'), menu = document.getElementById('menu');
    if (!document.documentElement.classList.contains('playing')
        || (chlist && chlist.classList.contains('active'))
        || (menu && getComputedStyle(menu).display !== 'none')) return;
    var d = e.deltaY < 0 ? 5 : -5;
    vol = Math.max(0, Math.min(100, vol + d));
    post('volume', [d]);
    show();
  }, { passive: false });
}());
