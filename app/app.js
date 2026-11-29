// Bu IPTV for LG webOS 4.x. ES2015 only (Chromium 53): no async/await, no object spread, no padStart.
// Credentials stay in this TV's localStorage; never log URLs (Xtream URLs contain them).
(function () {
  'use strict';
  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, ESC: 27, BS: 8, CHUP: 33, CHDN: 34,
    RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412,
    OPT: 1000 }; // OPT: Android only, holding OK (many Android TV remotes have no colour keys)
  var ROW_H = 60; // .row height in style.css
  var SECTIONS = {
    live: { icon: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="13" rx="2"/><path d="M8 22h8M8 2l4 4 4-4"/></svg>' },
    movie: { icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4M3 12h18"/></svg>' },
    series: { icon: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M7 3l5 4 5-4M10 11v6l5-3z"/></svg>' },
    refresh: { icon: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5"/></svg>' }
  };
  // Settings tiles: key -> icon
  var SET_ICON = {
    refresh: SECTIONS.refresh.icon,
    news: '<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.3L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.4-.7z"/></svg>',
    profiles: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.4 3.6 5.2"/></svg>',
    content: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h10M4 17h7M17 14l2.5 6M22 20l-2.5-6M17.8 18h3.4"/></svg>',
    ui: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/></svg>',
    subs: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M6 13h5M13 13h5M6 16h8"/></svg>',
    adult: '<svg viewBox="0 0 24 24"><path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    clear: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
    about: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>'
  };
  // Adult categories / items. Category names are matched broadly, item names only on unambiguous words.
  var ADULT_CAT = /(^|[^a-z0-9])(xxx|adults?|porno?|erotik|erotic|yeti[sş]kin|for adults|18\s*\+|\+\s*18)([^a-z0-9]|$)/i;
  var ADULT_ITEM = /(^|[^a-z])(xxx|porn|porno)([^a-z]|$)/i;
  function hideAdult() { return load('hideAdult') !== false; }
  var $ = function (id) { return document.getElementById(id); };
  var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
  var video = $('video');
  var A = window.AndroidPlayer; // Android TV build: ExoPlayer plays under this transparent page
  if (A) { video = nativeVideo(A); document.documentElement.className += ' android'; }
  var subOverlay = new SubtitleOverlay(video, $('subs'));

  // The parts of <video> the app uses, backed by ExoPlayer. Native code sends state with window.__nv(type, data).
  function nativeVideo(P) {
    var on = {}, st = { t: 0, d: NaN, paused: true, src: '' }, audio = [];
    var v = {
      mediaId: '', textTracks: [], className: '',
      get currentTime() { return st.t; },
      set currentTime(x) { st.t = x; st.seekTo = x; st.seekAt = Date.now(); P.seek(Math.round(x * 1000)); },
      get duration() { return st.d; },
      get paused() { return st.paused; },
      get audioTracks() { return audio; },
      get src() { return st.src; },
      set src(u) { st.src = u; st.t = 0; st.d = NaN; st.paused = false; v.mediaId = ''; v.nativeText = null; audio = []; P.load(u); },
      getAttribute: function (n) { return n === 'src' ? st.src || null : null; },
      removeAttribute: function (n) { if (n === 'src') { st.src = ''; v.mediaId = ''; P.stop(); } },
      load: function () {}, querySelectorAll: function () { return []; }, removeChild: function () {},
      play: function () { st.paused = false; P.play(); return Promise.resolve(); },
      pause: function () { st.paused = true; P.pause(); },
      addEventListener: function (n, f) { (on[n] = on[n] || []).push(f); }
    };
    window.__nv = function (type, d) {
      if (d) {
        if ('t' in d) { // until ExoPlayer has done a seek, it still reports the old spot: keep the target
          if (st.seekTo != null && Math.abs(d.t - st.seekTo) > 3 && Date.now() - st.seekAt < 8000) d.t = st.t; else st.seekTo = null;
          st.t = d.t;
        }
        if ('d' in d) st.d = d.d == null ? NaN : d.d;
        if ('paused' in d) st.paused = d.paused;
        if (d.mediaId) v.mediaId = d.mediaId;
        if (d.text) v.nativeText = d.text.map(function (x, i) { return { language: x.language, name: x.label, forced: x.forced, index: i, selected: !!x.selected }; });
        if (d.audio) audio = d.audio.map(function (a, i) {
          return { language: a.language, label: a.label, get enabled() { return a.enabled; },
            set enabled(x) { if (x && !a.enabled) P.selectAudio(i); a.enabled = x; } };
        });
      }
      if (type === 'playing') st.paused = false;
      (on[type] || []).forEach(function (f) { try { f({ type: type }); } catch (e) { /* keep other listeners */ } });
    };
    return v;
  }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad(n) { return ('0' + n).slice(-2); }
  function isUrl(u) { return /^https?:\/\//i.test(u || ''); }
  function withScheme(u) { u = u.trim(); return isUrl(u) ? u : 'http://' + u; }
  function initials(s) {
    return String(s || '').replace(/[^0-9A-Za-zÇĞİÖŞÜçğıöşü ]/g, ' ').trim().split(/\s+/).slice(0, 2)
      .map(function (w) { return w.charAt(0); }).join('').toUpperCase() || '?';
  }

  var toastT;
  function toast(t, ms, html) { // html only for our own fixed markup, never provider text
    var el = $('toast'); if (html) el.innerHTML = t; else el.textContent = t; el.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(function () { el.style.display = 'none'; }, ms || 2500);
  }
  function busy(on) { $('busy').style.display = on ? 'block' : 'none'; }
  function clock() { var d = new Date(), t = pad(d.getHours()) + ':' + pad(d.getMinutes()); each('.clock', function (el) { el.textContent = t; }); }

  var slots = {}; // get(url, json, 'cat'): a newer request in the same slot cancels the older one (never settles)
  function get(url, asJson, slot) {
    return new Promise(function (ok, fail) {
      var x = new XMLHttpRequest();
      if (slot) { if (slots[slot]) slots[slot].abort(); slots[slot] = x; }
      x.open('GET', url);
      x.timeout = 30000;
      x.onload = function () {
        if (x.status < 200 || x.status >= 300) return fail(new Error(T('srvError', x.status)));
        if (!asJson) return ok(x.responseText);
        try { ok(JSON.parse(x.responseText)); } catch (e) { fail(new Error(T('srvBad'))); }
      };
      x.onerror = function () { fail(new Error(T('srvDown'))); };
      x.ontimeout = function () { fail(new Error(T('srvSlow'))); };
      x.send();
    });
  }

  // A source has sections, open(), categories(sec), items(sec, cat) and, for Xtream, series(item).
  // Items: { name, img, rating?, urls? (stream candidates), seriesId? }.
  function xtreamSource(cfg) {
    var base = withScheme(cfg.server).replace(/\/+$/, '');
    var auth = 'username=' + encodeURIComponent(cfg.user) + '&password=' + encodeURIComponent(cfg.pass);
    var exts = ['m3u8', 'ts'];
    function path(kind) { return base + '/' + kind + '/' + encodeURIComponent(cfg.user) + '/' + encodeURIComponent(cfg.pass) + '/'; }
    function api(q, slot) { return get(base + '/player_api.php?' + auth + q, true, slot); }
    var CAT = { live: 'get_live_categories', movie: 'get_vod_categories', series: 'get_series_categories' };
    var LIST = { live: 'get_live_streams', movie: 'get_vod_streams', series: 'get_series' };
    var adultCats = {}, catList = {};
    function list(sec, q, slot) {
      return api('&action=' + LIST[sec] + q, slot).then(function (l) {
        return (l || []).map(function (s) {
          var it;
          if (sec === 'live') it = { name: s.name, img: s.stream_icon, urls: exts.map(function (e) { return path('live') + s.stream_id + '.' + e; }) };
          else if (sec === 'movie') it = { name: s.name, img: s.stream_icon, rating: s.rating, vodId: s.stream_id, urls: [path('movie') + s.stream_id + '.' + (s.container_extension || 'mp4')] };
          else it = { name: s.name, img: s.cover, rating: s.rating, seriesId: s.series_id };
          it.cat = String(s.category_id); it.adult = Number(s.is_adult) === 1;
          it.added = Number(s.added || s.last_modified) || 0;
          if (s.year) it.year = Number(s.year) || 0;
          return it;
        }).filter(function (it) { return !hideAdult() || !(it.adult || adultCats[sec + ':' + it.cat] || ADULT_ITEM.test(it.name)); });
      });
    }
    function categories(sec) {
      return api('&action=' + CAT[sec]).then(function (l) {
        return (catList[sec] = (l || []).filter(function (c) {
          var bad = ADULT_CAT.test(c.category_name || '');
          if (bad) adultCats[sec + ':' + c.category_id] = 1;
          return !bad || !hideAdult();
        }).map(function (c) { return { id: String(c.category_id), name: c.category_name }; }));
      });
    }
    return {
      sections: ['live', 'movie', 'series'],
      open: function () {
        return api('').then(function (r) {
          var u = r && r.user_info;
          if (!u || Number(u.auth) !== 1) throw new Error(T('badLogin'));
          if (u.status && u.status !== 'Active') throw new Error(T('accState', u.status));
          var f = u.allowed_output_formats;
          if (f && f.length) exts = ['m3u8', 'ts'].filter(function (e) { return f.indexOf(e) >= 0; });
          if (!exts.length) exts = ['ts'];
        });
      },
      newest: true, // items carry an "added" date
      categories: categories,
      catNames: function (sec) { // id -> name of the categories already loaded for a section
        if (!catList[sec]) return null;
        var m = {}; catList[sec].forEach(function (c) { m[c.id] = c.name; }); return m;
      },
      // Browsing fetches only the opened category, so huge providers never load all at once.
      items: function (sec, cat) { return list(sec, '&category_id=' + encodeURIComponent(cat.id), 'cat'); },
      // Search needs the whole section; it is fetched once per session, keeping only the fields we use.
      all: function (sec) { // categories first, so adult categories are known before filtering
        return (catList[sec] ? Promise.resolve() : categories(sec)).then(function () { return list(sec, ''); });
      },
      // Subtitle files the panel offers for a movie (fetched on demand) or an episode (came with the series).
      subtitles: function (item) {
        if (item.subs) return Promise.resolve(item.subs);
        if (item.vodId == null) return Promise.resolve([]);
        return api('&action=get_vod_info&vod_id=' + encodeURIComponent(item.vodId)).then(function (r) {
          return (item.subs = panelSubs([r, r && r.info, r && r.movie_data], base));
        });
      },
      series: function (item) {
        return api('&action=get_series_info&series_id=' + encodeURIComponent(item.seriesId)).then(function (r) {
          var info = (r && r.info) || {}, eps = (r && r.episodes) || {};
          if (Array.isArray(eps)) { var o = {}; eps.forEach(function (s, i) { o[i + 1] = s; }); eps = o; } // some panels send an array
          var seasons = Object.keys(eps).sort(function (a, b) { return a - b; }).map(function (k) {
            return {
              name: T('seasonN', k),
              items: (eps[k] || []).map(function (e) {
                return { name: (e.episode_num ? e.episode_num + '. ' : '') + (e.title || T('episode')), img: (e.info && e.info.movie_image) || '',
                  subs: panelSubs([e, e.info], base), urls: [path('series') + e.id + '.' + (e.container_extension || 'mp4')] };
              })
            };
          }).filter(function (s) { return s.items.length; });
          return { name: info.name || item.name, img: info.cover || item.img, plot: info.plot || '', seasons: seasons };
        });
      }
    };
  }

  // shortcut: the whole M3U file is downloaded and parsed in memory; prefer Xtream for very large lists.
  // Films and series are split off by their URL (m3uKind); series episodes are listed as plain items.
  function m3uSource(cfg) {
    var bySec = {}, sections = [];
    function shown(sec) { var g = bySec[sec] || []; return hideAdult() ? g.filter(function (x) { return !ADULT_CAT.test(x.name); }) : g; }
    return {
      sections: sections,
      open: function () {
        return get(withScheme(cfg.url), false).then(function (t) {
          if (t.indexOf('#EXTINF') < 0) throw new Error(T('notM3u'));
          bySec = {}; sections.length = 0;
          parseM3U(t).forEach(function (g) {
            var parts = {};
            g.items.forEach(function (c) { var k = m3uKind(c.url); (parts[k] = parts[k] || []).push(c); });
            Object.keys(parts).forEach(function (k) { (bySec[k] = bySec[k] || []).push({ id: g.id, name: g.name, items: parts[k] }); });
          });
          ['live', 'movie', 'series'].forEach(function (k) { if (bySec[k]) sections.push(k); });
          if (!sections.length) throw new Error(T('noChannels'));
        });
      },
      categories: function (sec) {
        return Promise.resolve(shown(sec).map(function (g) { return { id: g.id, name: g.name + ' (' + g.items.length + ')' }; }));
      },
      items: function (sec, cat) {
        var g = (bySec[sec] || []).filter(function (x) { return x.id === cat.id; })[0];
        return Promise.resolve(g ? g.items.map(function (c) { return { name: c.name, img: c.logo, urls: [c.url] }; }) : []);
      },
      all: function (sec) {
        var out = [];
        shown(sec).forEach(function (g) { g.items.forEach(function (c) { if (!hideAdult() || !ADULT_ITEM.test(c.name)) out.push({ name: c.name, img: c.logo, urls: [c.url] }); }); });
        return Promise.resolve(out);
      }
    };
  }

  // Virtual list: only the visible rows exist in the DOM.
  function List(el) { this.el = el; this.items = []; this.idx = 0; }
  List.prototype.rows = function () { return Math.max(1, Math.floor(this.el.clientHeight / ROW_H)); };
  List.prototype.set = function (items, idx) { this.items = items; this.idx = clamp(idx || 0, 0, Math.max(0, items.length - 1)); this.render(); };
  List.prototype.move = function (d) { if (this.items.length) { this.idx = clamp(this.idx + d, 0, this.items.length - 1); this.render(); } };
  List.prototype.page = function (d) { this.move(d * Math.max(1, this.rows() - 1)); };
  List.prototype.cur = function () { return this.items[this.idx]; };
  List.prototype.render = function () {
    var n = this.items.length;
    if (!n) { this.el.innerHTML = '<div class="empty">' + T('empty') + '</div>'; return; }
    var rows = this.rows();
    var start = clamp(this.idx - Math.floor(rows / 2), 0, Math.max(0, n - rows));
    var h = '';
    for (var i = start; i < Math.min(n, start + rows); i++) {
      var it = this.items[i];
      h += '<div class="row' + (i === this.idx ? ' cur' : '') + '" data-i="' + i + '">' +
        (isUrl(it.img) ? '<img src="' + esc(it.img) + '" onerror="this.style.visibility=\'hidden\'">' : it.pad ? '<i class="noimg"></i>' : '') +
        '<span class="t">' + esc(it.name) + '</span>' +
        (it.del ? '<b class="del' + (i === this.idx && this.delOn ? ' on' : '') + '">' + esc(T('del')) + '</b>' : '') + '</div>';
    }
    this.el.innerHTML = h + '<div class="count">' + (this.idx + 1) + ' / ' + n + '</div>';
  };

  // Virtual tile grid: logos for channels, posters for movies and series; only visible rows are in the DOM.
  function Grid(el) { this.el = el; this.items = []; this.idx = 0; this.kind = 'logo'; }
  Grid.prototype.cols = function () { return this.kind === 'poster' ? 6 : 5; };
  Grid.prototype.visRows = function () { return Math.floor(this.el.clientHeight / (this.kind === 'poster' ? 380 : 220)) + 1; };
  Grid.prototype.set = function (items, idx) { this.items = items; this.idx = clamp(idx || 0, 0, Math.max(0, items.length - 1)); this.render(); };
  Grid.prototype.cur = function () { return this.items[this.idx]; };
  // false when Left is pressed on the first column, so the caller can move focus to the categories
  Grid.prototype.move = function (dx, dy) {
    var n = this.items.length, c = this.cols(), col = this.idx % c;
    if (dx < 0 && col === 0) return false;
    if (!n || (dx > 0 && (col === c - 1 || this.idx === n - 1))) return true;
    var i = this.idx + dx + dy * c;
    if (dy > 0 && i >= n) i = Math.floor((n - 1) / c) > Math.floor(this.idx / c) ? n - 1 : this.idx;
    if (i >= 0) { this.idx = i; this.render(); }
    return true;
  };
  Grid.prototype.page = function (d) {
    var c = this.cols(), i = clamp(this.idx + d * c * Math.max(1, this.visRows() - 1), 0, this.items.length - 1);
    if (this.items.length) { this.idx = i; this.render(); }
  };
  Grid.prototype.render = function () {
    var n = this.items.length, c = this.cols(), logo = this.kind === 'logo';
    this.el.className = this.kind + (active === 'grid' ? ' active' : '');
    if (!n) { this.el.innerHTML = '<div class="empty">' + (this.empty || T('emptyCat')) + '</div>'; $('count').textContent = ''; return; }
    var start = Math.max(0, Math.floor(this.idx / c) - 1) * c;
    var end = Math.min(n, start + this.visRows() * c);
    var h = '';
    for (var i = start; i < end; i++) {
      var it = this.items[i], r = parseFloat(it.rating);
      h += '<div class="tile' + (i === this.idx ? ' cur' : '') + '" data-i="' + i + '"><div class="art"><span class="ph">' + esc(initials(it.name)) + '</span>' +
        (isUrl(it.img) ? '<img src="' + esc(it.img) + '" onerror="this.parentNode.removeChild(this)">' : '') +
        (logo ? '<span class="no">' + (i + 1) + '</span>' : '') +
        (r > 0 ? '<span class="rt">★ ' + r.toFixed(1) + '</span>' : '') +
        '</div><div class="name">' + esc(it.name) + '</div></div>';
    }
    this.el.innerHTML = h;
    $('count').textContent = (this.idx + 1) + ' / ' + n;
  };

  var src = null, view = '', section = 'live', active = 'cats', loginType = 'xtream';
  var navIdx = 0, homeIdx = 0, backAt = 0, catReq = 0, loadedCat = null, previewT;
  var cats = new List($('cats')), grid = new Grid($('grid')), eps = new List($('s-eps'));
  var ser = null, season = 0;
  var SEARCH = { id: '__search' }, RECENT = { id: '__recent' }, NEWEST = { id: '__new' }, allCache = {}, searchT;
  // ---- profiles: [{id, name, cfg}]; recent, resume points and the last "what's new" check are per profile
  function profiles() { return load('profiles') || []; }
  function activeProfile() {
    var id = load('activeProfile'), l = profiles();
    return l.filter(function (x) { return x.id === id; })[0] || l[0] || null;
  }
  function pk(k) { var a = activeProfile(); return (a ? a.id + ':' : '') + k; }
  (function migrate() { // single login from earlier versions -> first profile
    var cfg = load('cfg');
    if (!cfg || load('profiles')) return;
    save('profiles', [{ id: 'p1', name: T('profileN', 1), cfg: cfg }]); save('activeProfile', 'p1');
    ['recent', 'pos'].forEach(function (k) { var v = load(k); if (v) save('p1:' + k, v); });
    try { ['cfg', 'recent', 'pos'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* storage blocked */ }
  }());
  function recent(sec) { return (load(pk('recent')) || {})[sec] || []; }
  function addRecent(sec, it) {
    var r = load(pk('recent')) || {}, key = it.seriesId != null ? 's' + it.seriesId : it.urls[0];
    var keep = { name: it.name, img: it.img, rating: it.rating, urls: it.urls, seriesId: it.seriesId, vodId: it.vodId };
    r[sec] = [keep].concat(recent(sec).filter(function (x) { return (x.seriesId != null ? 's' + x.seriesId : x.urls[0]) !== key; })).slice(0, 30);
    save(pk('recent'), r);
  }
  // Accent-insensitive matching: "şehir", "SEHIR" and "Şehir" all match, also when a provider
  // stores "ü" as "u" + combining dots (NFD); ı has no base letter, so it is mapped by hand.
  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ı/g, 'i');
  }

  function show(v) {
    view = v;
    ['login', 'profiles', 'home', 'settings', 'browse', 'series'].forEach(function (id) { $(id).className = 'view' + (id === v ? ' on' : ''); });
    video.className = v === 'player' ? 'on' : '';
    document.documentElement.classList.toggle('playing', v === 'player'); // Android: page turns see-through over the video
    if (v !== 'player') $('osd').style.display = 'none';
    clock();
  }

  function exitApp() {
    var now = Date.now();
    if (now - backAt < 2500) {
      if (src) showHome(); // webOS keeps the app alive in the background; reopen on the home cards
      if (A) A.exit();
      else if (window.PalmSystem && window.PalmSystem.platformBack) window.PalmSystem.platformBack(); else window.close();
    } else { backAt = now; toast(T('exitAgain')); }
  }

  // ---- login
  function setType(t) {
    loginType = t;
    each('.tabs button', function (b) { b.classList.toggle('active', b.dataset.type === t); });
    each('.form', function (f) { f.classList.toggle('on', f.dataset.for === t); });
  }
  function navEls() { return Array.prototype.filter.call(document.querySelectorAll('#login .nav'), function (e) { return e.offsetParent !== null; }); }
  function markNav() {
    var els = navEls();
    navIdx = clamp(navIdx, 0, els.length - 1);
    els.forEach(function (e, i) { e.classList.toggle('sel', i === navIdx); });
  }
  var editing = null, delAt = 0; // profile being edited; null = new profile
  function showLogin(msg, prof) {
    editing = prof || null;
    var c = (prof && prof.cfg) || {};
    $('pname').value = prof ? prof.name : T('profileN', profiles().length + 1);
    $('server').value = c.server || ''; $('user').value = c.user || ''; $('pass').value = c.pass || ''; $('m3u').value = c.url || '';
    $('login-title').textContent = T(prof ? 'editProfile' : 'addProfile');
    $('del').style.display = prof ? '' : 'none';
    setType(c.type || 'xtream');
    $('msg').textContent = msg || '';
    show('login'); navIdx = 0; markNav();
  }
  function submit() {
    var cfg = loginType === 'xtream'
      ? { type: 'xtream', server: $('server').value.trim(), user: $('user').value.trim(), pass: $('pass').value }
      : { type: 'm3u', url: $('m3u').value.trim() };
    if (cfg.type === 'xtream' ? !(cfg.server && cfg.user && cfg.pass) : !cfg.url) { $('msg').textContent = T('fillAll'); return; }
    $('msg').textContent = '';
    var prof = { id: editing ? editing.id : 'p' + Date.now(), name: $('pname').value.trim() || T('profileN', profiles().length + 1), cfg: cfg };
    connect(cfg).then(function () { // saved only once the provider accepted it
      var l = profiles(), i = -1;
      l.forEach(function (x, j) { if (x.id === prof.id) i = j; });
      if (i >= 0) l[i] = prof; else l.push(prof);
      save('profiles', l); save('activeProfile', prof.id); showHome();
    }, function (e) { $('msg').textContent = e.message; });
  }
  function deleteProfile() { if (editing) removeProfile(editing); }
  function removeProfile(p) { // asks for a second press within 3 s
    if (Date.now() - delAt > 3000) { delAt = Date.now(); return toast(T('delAgain')); }
    delAt = 0;
    var wasActive = activeProfile() && activeProfile().id === p.id;
    try { ['recent', 'pos', 'lastCheck'].forEach(function (k) { localStorage.removeItem(p.id + ':' + k); }); } catch (e) { /* storage blocked */ }
    var l = profiles().filter(function (x) { return x.id !== p.id; });
    save('profiles', l); toast(T('deleted'));
    if (!l.length) { src = null; try { localStorage.removeItem('activeProfile'); } catch (e) { /* storage blocked */ } return showLogin(); }
    if (wasActive) switchProfile(l[0]); else showProfiles();
  }
  function connect(cfg) {
    // An Xtream panel's M3U link is used through its API: that one has films and series, not only channels.
    var x = cfg.type === 'm3u' && xtreamFromM3U(withScheme(cfg.url));
    var s = x ? xtreamSource(x) : cfg.type === 'm3u' ? m3uSource(cfg) : xtreamSource(cfg);
    busy(true);
    var opened = x ? s.open().catch(function () { s = m3uSource(cfg); return s.open(); }) : s.open(); // API closed: the list itself
    return opened.then(function () {
      busy(false); src = s; allCache = {}; trackCache = {}; subMetaCache = {}; homeIdx = 0; homeOn = 'cards'; showHome();
    }, function (e) { busy(false); throw e; });
  }
  function switchProfile(p) {
    save('activeProfile', p.id);
    connect(p.cfg).then(function () { toast(T('switched', p.name)); }, function (e) { showLogin(e.message, p); });
  }
  // ---- profile list (red key / settings)
  var plist = new List($('p-list'));
  function showProfiles() {
    var a = activeProfile(), items = profiles().map(function (x) {
      return { name: x.name + (a && x.id === a.id ? '   ✓ ' + T('active') : ''), prof: x, del: true };
    });
    items.push({ name: T('newProfile'), add: true });
    plist.delOn = false; show('profiles'); plist.set(items, 0);
  }
  // ▶ moves to the row's delete button, ◀ back; OK there deletes (pressed twice)
  function profilesKey(k) {
    if (k === K.UP || k === K.DOWN) { plist.delOn = false; plist.move(k === K.DOWN ? 1 : -1); }
    else if ((k === K.RIGHT || k === K.LEFT) && plist.cur().del) { plist.delOn = k === K.RIGHT; plist.render(); }
    else if (k === K.OK && plist.delOn) removeProfile(plist.cur().prof);
    else if (k === K.OK) {
      var it = plist.cur(), a = activeProfile();
      if (it.add) showLogin();
      else if (a && it.prof.id === a.id) showLogin('', it.prof); // the active one opens the editor
      else switchProfile(it.prof);
    } else if (k === K.BACK) { if (src) showHome(); else exitApp(); }
  }
  function loginKey(k, e, typing) {
    var els = navEls(), el = els[navIdx];
    if (k === K.UP || k === K.DOWN) {
      if (typing) document.activeElement.blur();
      // the two tabs sit side by side: Up/Down skip the inactive one
      var d = k === K.DOWN ? 1 : -1, i = navIdx + d;
      while (els[i] && els[i].dataset.type && els[i].dataset.type !== loginType) i += d;
      if (els[i]) navIdx = i;
      markNav(); e.preventDefault(); return;
    }
    if (typing) {
      if (k === K.BACK || k === K.ESC) document.activeElement.blur();
      else if (k === K.OK) { e.preventDefault(); document.activeElement.blur(); navIdx++; markNav(); }
      return;
    }
    if ((k === K.LEFT || k === K.RIGHT) && el && el.dataset.type) {
      var tab = els.filter(function (x) { return x.dataset.type === (k === K.LEFT ? 'xtream' : 'm3u'); })[0];
      setType(tab.dataset.type); navIdx = els.indexOf(tab); markNav(); return;
    }
    if ((k === K.LEFT || k === K.RIGHT) && el && (el.id === 'go' || el.id === 'del') && $('del').style.display !== 'none') {
      navIdx = els.indexOf($(k === K.LEFT ? 'go' : 'del')); markNav(); return;
    }
    if (k === K.OK && el) {
      e.preventDefault();
      if (el.tagName === 'INPUT') el.focus();
      else if (el.dataset.type) { setType(el.dataset.type); markNav(); }
      else if (el.id === 'del') deleteProfile();
      else submit();
      return;
    }
    if (k === K.BACK) { if (src) showProfiles(); else exitApp(); }
  }

  // ---- home
  var homeOn = 'cards', TOP = ['refresh', 'gear']; // homeOn: 'cards' or one of the small top-right buttons
  function homeCards() { return src.sections; }
  function showHome() {
    show('home');
    var cards = homeCards();
    homeIdx = clamp(homeIdx, 0, cards.length - 1);
    $('cards').innerHTML = cards.map(function (s, i) {
      return '<div class="card c-' + s + (homeOn === 'cards' && i === homeIdx ? ' cur' : '') + '" data-i="' + i + '">' + SECTIONS[s].icon + '<b>' + T(s) + '</b></div>';
    }).join('');
    TOP.forEach(function (id) { $(id).className = 'ticon' + (homeOn === id ? ' cur' : ''); });
    var a = activeProfile(); $('pname-top').textContent = a ? a.name : '';
  }
  function homeKey(k) {
    if (homeOn !== 'cards') {
      var t = TOP.indexOf(homeOn);
      if (k === K.OK) { if (homeOn === 'gear') showSettings(); else refreshAll(); }
      else if (k === K.LEFT || k === K.RIGHT) { homeOn = TOP[clamp(t + (k === K.RIGHT ? 1 : -1), 0, TOP.length - 1)]; showHome(); }
      else if (k === K.DOWN || k === K.BACK) { homeOn = 'cards'; showHome(); }
      return;
    }
    if (k === K.LEFT || k === K.RIGHT) { homeIdx += k === K.RIGHT ? 1 : -1; showHome(); }
    else if (k === K.UP) { homeOn = 'gear'; showHome(); }
    else if (k === K.OK) openSection(homeCards()[homeIdx]);
    else if (k === K.RED || k === K.OPT) showProfiles();
    else if (k === K.BACK) exitApp();
  }
  function refreshAll() {
    var a = activeProfile(); if (!a) return;
    var from = view === 'home' ? homeOn : null;
    connect(a.cfg).then(function () { if (from) { homeOn = from; showHome(); } toast(T('refreshed')); }, function (e) { toast(e.message, 4000); });
  }
  // the whole section, fetched once per session (search, newest, other copies)
  function allOf(sec) {
    return allCache[sec] ? Promise.resolve(allCache[sec]) : src.all(sec).then(function (l) {
      l.forEach(function (it) { it.f = fold(it.name); }); return (allCache[sec] = l);
    });
  }
  var WEEK = 7 * 86400;
  // Year of a film/series: the panel's field, else the last year in its name, as in "Örnek Film (2026)".
  function yearOf(it) {
    if (it.year) return it.year;
    var m = String(it.name || '').match(/\b(19|20)\d\d\b/g);
    return m ? Number(m[m.length - 1]) : 0;
  }
  // "Recently added": films and series made this year (2026 now, 2027 next year), in the preferred language,
  // one copy per title, newest first, at most 50. Live channels have no year: what was added in the last 7 days.
  function isNew(it, sec, since) {
    return sec === 'live' ? it.added > since : yearOf(it) === new Date().getFullYear() && (!since || it.added > since);
  }
  // The provider marks each category's language: "TR ☀️ Film | …", "DE ☀️ Serie | …", "ENG ☀️ Movies",
  // "Multi ☀️ FR Kategori". TR holds Turkish dubs or Turkish subtitles, except categories "without subtitles".
  var CAT_CODES = { tur: ['tr'], eng: ['eng', 'en', 'uk', 'us'], ger: ['de'], fre: ['fr'], spa: ['es'], ara: ['ar'], rus: ['ru'] };
  function catLangOk(name, L) {
    var n = String(name || ''), codes = CAT_CODES[L.c] || [L.two];
    if (/altyaz[ıi]s[ıi]z|no sub|without sub/i.test(n)) return false;
    var pre = (n.match(/^\s*([a-z]{2,5})\b/i) || ['', ''])[1].toLowerCase();
    if (pre === 'multi') pre = (n.match(/^\s*multi\W+([a-z]{2,3})\b/i) || ['', ''])[1].toLowerCase();
    return codes.indexOf(pre) >= 0;
  }
  function newestOf(l, sec, since, cap) {
    if (sec === 'live') since = since || Date.now() / 1000 - WEEK;
    var langOk = function () { return true; }, names = sec !== 'live' && src.catNames ? src.catNames(sec) : null;
    if (names) {
      var ok = {}, any = false, L = contentLang();
      Object.keys(names).forEach(function (id) { if (catLangOk(names[id], L)) { ok[id] = 1; any = true; } });
      if (any) langOk = function (it) { return !!ok[it.cat]; }; // no language marks at this provider: no filter
    }
    var list = l.filter(function (it) { return isNew(it, sec, since) && langOk(it); }).sort(function (x, y) { return y.added - x.added; });
    if (sec !== 'live') { // the same film under several names/qualities: one tile, preferring one with a cover
      var seen = {}, out = [];
      list.forEach(function (it) {
        var k = titleKey(it.name), key = k.t + '|' + k.y, j = seen[key];
        if (j == null) { seen[key] = out.length; out.push(it); } else if (!isUrl(out[j].img) && isUrl(it.img)) out[j] = it;
      });
      list = out;
    }
    return cap ? list.slice(0, cap) : list;
  }

  // ---- settings
  var setIdx = 0, clearAt = 0, VERSION = '';
  var CONTENT_LANGS = [
    { c: 'tur', two: 'tr', n: ['Türkçe', 'Turkish'], re: /türk|turk/i },
    { c: 'eng', two: 'en', n: ['İngilizce', 'English'], re: /english|ingilizce/i },
    { c: 'ger', two: 'de', alt: 'deu', n: ['Almanca', 'German'], re: /german|deutsch|almanca/i },
    { c: 'fre', two: 'fr', alt: 'fra', n: ['Fransızca', 'French'], re: /french|fran[cç]/i },
    { c: 'spa', two: 'es', n: ['İspanyolca', 'Spanish'], re: /spanish|espa[nñ]ol|ispanyol/i },
    { c: 'ara', two: 'ar', n: ['Arapça', 'Arabic'], re: /arab/i },
    { c: 'rus', two: 'ru', n: ['Rusça', 'Russian'], re: /russian|rus[cç]a/i }
  ];
  function uiLang() { return load('uiLang') || tvLang(); }
  function contentLang() { var c = load('contentLang') || 'tur'; return CONTENT_LANGS.filter(function (l) { return l.c === c; })[0] || CONTENT_LANGS[0]; }
  function langLabel(l) { return l.n[uiLang() === 'tr' ? 0 : 1]; }
  function settingTiles() {
    var a = activeProfile();
    return [
      { k: 'refresh', t: T('sRefresh'), d: T('sRefreshD') },
      { k: 'news', t: T('sNew'), d: T('sNewD') },
      { k: 'profiles', t: T('sProfiles'), d: a ? a.name : '' },
      { k: 'content', t: T('sContent'), d: langLabel(contentLang()) },
      { k: 'ui', t: T('sUi'), d: uiLang() === 'tr' ? 'Türkçe' : 'English' },
      { k: 'subs', t: T('sSubs'), d: '' },
      { k: 'adult', t: T('sAdult'), d: hideAdult() ? T('sAdultOn') : T('sAdultOff') },
      { k: 'clear', t: T('sClear'), d: T('sClearD') },
      { k: 'about', t: T('sAbout'), d: VERSION ? 'v' + VERSION : '' }
    ];
  }
  function showSettings() {
    show('settings');
    var tiles = settingTiles();
    setIdx = clamp(setIdx, 0, tiles.length - 1);
    $('set-tiles').innerHTML = tiles.map(function (x, i) {
      return '<div class="stile' + (i === setIdx ? ' cur' : '') + '" data-i="' + i + '">' + SET_ICON[x.k] + '<b>' + esc(x.t) + '</b><small>' + esc(x.d) + '</small></div>';
    }).join('');
  }
  // About: version, then the legal notice, privacy and licence (also in README.md)
  function showAbout() {
    $('about-title').textContent = 'Bu IPTV ' + (VERSION ? 'v' + VERSION : '');
    $('about-text').innerHTML = ['legal1', 'legal2', 'legal3', 'legal4', 'legal5'].map(function (k) { return '<p>' + esc(T(k)) + '</p>'; }).join('');
    $('about').style.display = 'flex';
  }
  function settingsKey(k) {
    if ($('about').style.display === 'flex') { $('about').style.display = 'none'; return; } // any key closes it
    if (menuType) return menuKey(k);
    var tiles = settingTiles(), n = tiles.length, cur = tiles[setIdx].k; // OK changes a value, arrows only move
    if (k === K.LEFT) setIdx = Math.max(0, setIdx - 1);
    else if (k === K.RIGHT) setIdx = Math.min(n - 1, setIdx + 1);
    else if (k === K.UP) setIdx = setIdx >= 5 ? setIdx - 5 : setIdx;
    else if (k === K.DOWN) setIdx = Math.min(n - 1, setIdx + 5);
    else if (k === K.OK) return changeSetting(cur, 1);
    else if (k === K.BACK) { homeOn = 'gear'; return showHome(); }
    showSettings();
  }
  function changeSetting(key, d) {
    if (key === 'refresh') return refreshAll();
    if (key === 'news') return scanNew();
    if (key === 'profiles') return showProfiles();
    if (key === 'subs') return openStyleMenu();
    if (key === 'about') return showAbout();
    if (key === 'content') {
      var i = CONTENT_LANGS.indexOf(contentLang());
      save('contentLang', CONTENT_LANGS[(i + d + CONTENT_LANGS.length) % CONTENT_LANGS.length].c);
    } else if (key === 'ui') {
      save('uiLang', uiLang() === 'tr' ? 'en' : 'tr'); setLang(uiLang()); applyI18n();
    } else if (key === 'adult') {
      save('hideAdult', !hideAdult());
      var p = activeProfile();
      if (p) connect(p.cfg).then(function () { showSettings(); toast(T(hideAdult() ? 'adultHidden' : 'adultShown')); }, function (e) { toast(e.message, 4000); });
      return;
    } else if (key === 'clear') {
      if (Date.now() - clearAt > 3000) { clearAt = Date.now(); return toast(T('clearAgain')); }
      try { ['recent', 'pos'].forEach(function (x) { localStorage.removeItem(pk(x)); }); } catch (e) { /* storage blocked */ }
      toast(T('cleared'));
    }
    showSettings();
  }
  // What's new: items added since the last check (first time: last 7 days), per section.
  function scanNew() {
    if (!src.newest) return toast(T('noM3uNew'), 3000);
    var last = load(pk('lastCheck')), since = last || Date.now() / 1000 - WEEK, counts = [], secs = src.sections.slice();
    busy(true); toast(T('scanning'), 60000);
    (function next() {
      if (!secs.length) {
        busy(false); $('toast').style.display = 'none';
        save(pk('lastCheck'), Math.floor(Date.now() / 1000));
        var any = counts.filter(function (c) { return c.n > 0; });
        if (!any.length) return toast(T('nothingNew'), 4000);
        var items = any.map(function (c) { return { name: T('newCount', T(c.sec), c.n), type: 'newsec', sec: c.sec }; });
        menuType = 'text'; $('menu').style.display = 'flex'; menu.set(items, 0);
        $('menu-title').textContent = last ? T('newSince') : T('firstScan');
        return;
      }
      var sec = secs.shift();
      allOf(sec).then(function (l) {
        counts.push({ sec: sec, n: newestOf(l, sec, since).length }); next();
      }, function (e) { busy(false); toast(e.message, 4000); });
    }());
  }
  function applyI18n() {
    setLang(uiLang());
    document.documentElement.lang = uiLang();
    each('[data-t]', function (el) { el.textContent = T(el.dataset.t); });
    each('[data-th]', function (el) { // Android hints name "hold OK" instead of colour keys
      el.innerHTML = T(el.dataset.th); // T picks the Android/Windows wording itself
    });
    each('[data-ph]', function (el) { el.placeholder = T(el.dataset.ph); });
  }

  // ---- browse: categories on the left, tiles on the right
  function setActive(a) {
    active = a;
    $('cats').classList.toggle('active', a === 'cats');
    $('grid').classList.toggle('active', a === 'grid');
    if (a === 'sort') sortIdx = Math.max(0, sortsHere().indexOf(sortNow()));
    renderSort();
    focusName();
  }
  // ---- sort bar over film/series tiles (▲ from the top row); the choice is kept per section.
  // Dates and ratings come only from Xtream; plain M3U lists get year and A–Z.
  var SORTS = [
    { k: 'def', t: 'sortDef' },
    { k: 'added', t: 'sortAdded', xtream: true, by: function (x) { return x.added || 0; } },
    { k: 'rating', t: 'sortRating', xtream: true, by: function (x) { return parseFloat(x.rating) || 0; } },
    { k: 'year', t: 'sortYear', by: yearOf },
    { k: 'az', t: 'sortAz' }
  ];
  var gridRaw = [], sortIdx = 0;
  function sortsHere() { return !src || section === 'live' ? [] : SORTS.filter(function (s) { return !s.xtream || src.newest; }); }
  function sortNow() { var l = sortsHere(), k = load('sort:' + section); return l.filter(function (s) { return s.k === k; })[0] || l[0]; }
  function sorted(l) {
    var s = sortNow();
    if (!s || s.k === 'def') return l;
    if (s.k === 'az') return l.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), uiLang()); });
    return l.slice().sort(function (a, b) { return s.by(b) - s.by(a); });
  }
  function showGrid(l, idx) { gridRaw = l; grid.set(sorted(l), idx); }
  function renderSort() {
    var l = sortsHere(), cur = sortNow(), el = $('sortbar');
    el.style.display = l.length ? 'block' : 'none';
    el.className = active === 'sort' ? 'active' : '';
    el.innerHTML = l.map(function (s, i) {
      return '<span class="pill' + (s === cur ? ' on' : '') + (i === sortIdx ? ' cur' : '') + '" data-i="' + i + '">' + esc(T(s.t)) + '</span>';
    }).join('');
  }
  function applySort(i) {
    var s = sortsHere()[i]; if (!s) return;
    sortIdx = i; save('sort:' + section, s.k);
    grid.set(sorted(gridRaw), 0); renderSort();
  }
  function sortKey(k) {
    if (k === K.LEFT) { if (sortIdx > 0) { sortIdx--; renderSort(); } else setActive('cats'); }
    else if (k === K.RIGHT) { sortIdx = Math.min(sortsHere().length - 1, sortIdx + 1); renderSort(); }
    else if (k === K.OK) applySort(sortIdx);
    else if (k === K.DOWN || k === K.BACK) setActive('grid');
  }
  function focusName() { var it = grid.cur(); $('focus-name').textContent = active === 'grid' && it ? it.name : ''; }
  function openSection(sec, startCat) {
    busy(true);
    src.categories(sec).then(function (list) {
      busy(false);
      section = sec; grid.kind = sec === 'live' ? 'logo' : 'poster';
      $('sec-title').textContent = T(sec);
      show('browse');
      SEARCH.name = T('search'); RECENT.name = T('recent'); NEWEST.name = T('newest');
      list = (src.newest ? [SEARCH, RECENT, NEWEST] : [SEARCH, RECENT]).concat(list);
      // Start on "Recently watched", or on "Search" when nothing was watched yet; no last spot is kept.
      var ci = startCat ? list.indexOf(startCat) : recent(sec).length ? 1 : 0;
      active = 'cats'; loadedCat = null;
      cats.set(list, ci); grid.set([]); setActive('cats');
      pickCat(0, false);
    }, function (e) { busy(false); toast(e.message, 4000); });
  }
  function searchBox(on) { $('q').style.display = on ? 'block' : 'none'; $('focus-name').style.display = on ? 'none' : ''; }
  function runSearch(focusGrid) {
    var q = fold($('q').value.trim());
    if (q.length < 2) { ++catReq; busy(false); grid.empty = T('searchHint'); grid.set([]); return; }
    var my = ++catReq; busy(true);
    var got = allOf(section), sec = section;
    got.then(function (l) {
      if (my !== catReq || sec !== section) return;
      busy(false);
      var words = q.split(/\s+/);
      grid.empty = T('noResult');
      showGrid(l.filter(function (it) { return words.every(function (w) { return it.f.indexOf(w) >= 0; }); }));
      if (focusGrid && grid.items.length) setActive('grid'); else focusName();
    }, function (e) { if (my === catReq) { busy(false); toast(e.message, 4000); } });
  }
  function startTyping() { setActive('cats'); $('q').focus(); }
  function searchTypingKey(k, e) {
    if (k === K.OK || k === K.DOWN) { e.preventDefault(); $('q').blur(); clearTimeout(searchT); runSearch(true); }
    else if (k === K.BACK || k === K.ESC || k === K.UP) { e.preventDefault(); $('q').blur(); }
  }
  function pickCat(idx, focusGrid) {
    var cat = cats.cur(); if (!cat) return;
    if (cat.id === SEARCH.id) { loadedCat = SEARCH.id; searchBox(true); return runSearch(false); }
    searchBox(false);
    if (cat.id === RECENT.id) {
      ++catReq; busy(false); loadedCat = RECENT.id;
      grid.empty = T('noRecent'); showGrid(recent(section), idx);
      if (focusGrid && grid.items.length) setActive('grid'); else focusName();
      return;
    }
    if (cat.id === NEWEST.id) {
      var myN = ++catReq, secN = section; busy(true);
      allOf(section).then(function (l) {
        if (myN !== catReq || secN !== section) return;
        busy(false); loadedCat = NEWEST.id; grid.empty = T(section === 'live' ? 'noNew' : 'noNewYear', new Date().getFullYear()); showGrid(newestOf(l, section, 0, section === 'live' ? 300 : 50), idx);
        if (focusGrid && grid.items.length) setActive('grid'); else focusName();
      }, function (e) { if (myN === catReq) { busy(false); toast(e.message, 4000); } });
      return;
    }
    var my = ++catReq; busy(true);
    src.items(section, cat).then(function (l) {
      if (my !== catReq) return;
      busy(false); loadedCat = cat.id;
      grid.empty = '';
      showGrid(l, idx);
      if (focusGrid && l.length) setActive('grid'); else focusName();
    }, function (e) { if (my === catReq) { busy(false); toast(e.message, 4000); } });
  }
  function browseKey(k) {
    if (k === K.RED || k === K.OPT) return showProfiles();
    if (active === 'sort') return sortKey(k);
    if (active === 'cats') {
      if (k === K.UP || k === K.DOWN || k === K.CHUP || k === K.CHDN) {
        var d = k === K.DOWN || k === K.CHDN ? 1 : -1;
        if (k === K.UP || k === K.DOWN) cats.move(d); else cats.page(d);
        clearTimeout(previewT); previewT = setTimeout(function () { pickCat(0, false); }, 350); // preview while browsing
      } else if (k === K.RIGHT || k === K.OK) {
        clearTimeout(previewT);
        if (cats.cur().id === SEARCH.id) {
          if (loadedCat !== SEARCH.id) { loadedCat = SEARCH.id; searchBox(true); }
          if (k === K.OK || !grid.items.length) startTyping(); else setActive('grid');
        } else if (loadedCat === cats.cur().id && grid.items.length) setActive('grid'); else pickCat(0, true);
      } else if (k === K.BACK) showHome();
      return;
    }
    if (k === K.LEFT) { if (!grid.move(-1, 0)) setActive('cats'); }
    else if (k === K.RIGHT) grid.move(1, 0);
    else if (k === K.UP) { if (grid.idx < grid.cols() && sortsHere().length) return setActive('sort'); grid.move(0, -1); }
    else if (k === K.DOWN) grid.move(0, 1);
    else if (k === K.CHUP || k === K.CHDN) grid.page(k === K.CHDN ? 1 : -1);
    else if (k === K.OK) openItem();
    else if (k === K.BACK) setActive('cats');
    focusName();
  }
  function openItem() {
    var it = grid.cur(); if (!it) return;
    addRecent(section, it);
    if (it.seriesId != null) openSeries(it);
    else play(grid.items, grid.idx, section === 'live', cats.cur().id === SEARCH.id ? T('searchLabel', $('q').value.trim()) : cats.cur().name, 'browse');
  }

  // ---- series: poster, plot, seasons and episodes
  function openSeries(it) {
    busy(true);
    src.series(it).then(function (d) {
      busy(false);
      if (!d.seasons.length) return toast(T('noEpisodes'), 3000);
      ser = d; season = 0;
      $('s-name').textContent = d.name; $('s-plot').textContent = d.plot;
      var img = $('s-img');
      if (isUrl(d.img)) { img.src = d.img; img.style.visibility = ''; } else { img.removeAttribute('src'); img.style.visibility = 'hidden'; }
      show('series'); renderSeason(0);
    }, function (e) { busy(false); toast(e.message, 4000); });
  }
  function renderSeason(idx) {
    $('s-seasons').innerHTML = ser.seasons.map(function (s, i) { return '<span class="pill' + (i === season ? ' on' : '') + '" data-i="' + i + '">' + esc(s.name) + '</span>'; }).join('');
    eps.set(ser.seasons[season].items, idx);
    $('s-eps').classList.add('active');
  }
  function seriesKey(k) {
    if (k === K.UP || k === K.DOWN) eps.move(k === K.DOWN ? 1 : -1);
    else if (k === K.CHUP || k === K.CHDN) eps.page(k === K.CHDN ? 1 : -1);
    else if (k === K.LEFT || k === K.RIGHT) {
      var s = clamp(season + (k === K.RIGHT ? 1 : -1), 0, ser.seasons.length - 1);
      if (s !== season) { season = s; renderSeason(0); }
    } else if (k === K.OK) play(eps.items, eps.idx, false, ser.name + ' · ' + ser.seasons[season].name, 'series');
    else if (k === K.BACK) { show('browse'); cats.render(); grid.render(); focusName(); }
  }

  // ---- player
  var P = { list: [], idx: 0, live: true, sub: '', back: 'browse', urlTry: 0, started: false };
  var osdT, zapT, resumeAt = 0, posSavedAt = 0;
  // Keys earlier builds wrote and nothing reads any more.
  try { localStorage.removeItem('__dbg'); localStorage.removeItem('last'); } catch (e) { /* storage blocked */ }

  // Resume points for series episodes only, newest first, keyed by stream url.
  function getPos(key) { var l = load(pk('pos')) || []; for (var i = 0; i < l.length; i++) if (l[i][0] === key) return l[i][1]; return 0; }
  function setPos(key, sec) {
    var l = (load(pk('pos')) || []).filter(function (x) { return x[0] !== key; });
    if (sec > 0) l.unshift([key, Math.floor(sec)]);
    save(pk('pos'), l.slice(0, 200));
  }
  function savePos() {
    var d = video.duration, t = video.currentTime;
    if (P.back !== 'series' || !P.started || !(d > 0 && isFinite(d))) return;
    if (resumeAt > 0) return; // the jump to the saved spot has not happened yet: a "0 s" now would erase it
    posSavedAt = Date.now();
    // under 30 s or in the last 90 s (credits) counts as not started / finished
    setPos(P.list[P.idx].urls[0], t < 30 || t > d - 90 ? 0 : t);
  }
  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60);
  }
  // P.hls: the .m3u8 variant being tried for subtitles; MKV subtitle streams never reach the page on webOS.
  var subUrls = [], hlsFrom = 0;
  // webOS <video> gomulu altyazilari textTracks'e koymuyor; ama com.webos.media
  // mediaId ile setSubtitleEnable/selectTrack calisiyor (2019 TV'de test edildi).
  function lunaCall(method, params, cb) {
    if (A) { A.media(method, JSON.stringify(params || {})); return cb({ returnValue: true }); }
    try {
      var b = new PalmServiceBridge();
      b.onservicecallback = function (msg) {
        var r;
        try { r = JSON.parse(msg); } catch (e) { r = { raw: String(msg).slice(0, 200) }; }
        cb(r);
      };
      b.call('luna://com.webos.media/' + method, JSON.stringify(params || {}));
    } catch (e) { cb({ errorText: String(e && e.message) }); }
  }
  function mediaCall(method, params, cb) {
    var id = video.mediaId;
    if (!id) { toast(T('noSubService'), 3000); if (cb) cb({ errorText: 'mediaId yok' }); return; }
    var p = params || {};
    p.mediaId = id;
    lunaCall(method, p, function (r) {
      if (r && r.returnValue === false && r.errorText && r.errorText !== 'No Error') toast(T('subErr', r.errorText), 3000);
      else if (cb) cb(r);
    });
  }
  var lastPickAt = 0;
  // Subtitle tracks: on Android/Windows the player's own list, since selectTrack counts in it (the file head can
  // list tracks the player skips); on webOS the list read from the file head.
  function subMeta() { return (A && video.nativeText) || subMetaCache[P.hls || P.list[P.idx].urls[P.urlTry]] || null; }
  function pickSub(i) {
    if (Date.now() - lastPickAt < 700) return; // ust uste secim pipeline'i kilitlemesin
    lastPickAt = Date.now();
    var meta = subMeta();
    if (meta && i >= meta.length) { toast(T('noSuchSub'), 2000); return; }
    lastSubIndex = i;
    subsWanted = true; subFileUrl = '';
    mediaCall('setSubtitleEnable', { enable: true });
    setTimeout(function () { mediaCall('selectTrack', { type: 'text', index: i }); }, 400);
    setTimeout(applySubStyle, 900);
  }
  var autoSubsDone = false, autoTries = 0, subsWanted = false, lastSubIndex = -1;
  // The viewer's last subtitle choice: off stays off; a language is picked again when the file has it.
  // ---- subtitle look. Values follow LG's own Photo & Video player (com.webos.app.photovideo):
  // colour list White, Gray, Yellow, Green, Blue, Red maps to service values [2,5,0,3,4,1];
  // size 0-4 and position 0-6 are sent as is (2 = LG default); sync is in milliseconds.
  // Nothing is sent until the viewer changes a setting, so the default path stays exactly as before.
  var STYLE_ROWS = [
    { key: 'size', label: 'stSize', names: 'sizes', def: 2 },
    { key: 'color', label: 'stColor', names: 'colors', def: 0 },
    { key: 'pos', label: 'stPos', names: 'positions', def: 2 },
    { key: 'bg', label: 'stBg', names: 'bgs', def: 0 },
    { key: 'sync', label: 'stSync', def: 0 },
    { key: 'auto', label: 'stAuto', names: 'offOn' }
  ];
  var LG_COLOR = [2, 5, 0, 3, 4, 1], CSS_COLOR = ['#fff', '#c8c8c8', '#ffe04a', '#5fd35f', '#5aa9ff', '#ff5a5a'];
  var subSync = 0; // seconds, for the current video only
  function subStyle() { return load('subStyle'); } // null until the viewer changes something
  function styleVal(s, row) { return s && s[row.key] != null ? s[row.key] : row.def; }
  function quietMedia(method, params) { // style calls: no toast, no effect when there is no pipeline
    if (!video.mediaId) return;
    params.mediaId = video.mediaId;
    lunaCall(method, params, function () {});
  }
  function sendStyle(key, s) {
    if (key === 'size') quietMedia('setSubtitleFontSize', { fontSize: styleVal(s, STYLE_ROWS[0]) });
    else if (key === 'color') quietMedia('setSubtitleColor', { color: LG_COLOR[styleVal(s, STYLE_ROWS[1])] });
    else if (key === 'pos') quietMedia('setSubtitlePosition', { position: styleVal(s, STYLE_ROWS[2]) });
    else if (key === 'bg') {
      quietMedia('setSubtitleBackgroundColor', { bgColor: 'black' });
      quietMedia('setSubtitleBackgroundOpacity', { bgOpacity: [0, 128, 255][styleVal(s, STYLE_ROWS[3])] });
    } else if (key === 'sync') quietMedia('setSubtitleSync', { sync: Math.round(subSync * 1000) });
  }
  function overlayStyle(s) { // the same look for subtitles we draw ourselves (downloaded files)
    var el = $('subs-style') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'subs-style' }));
    el.textContent = '#subs{bottom:' + (7 + (styleVal(s, STYLE_ROWS[2]) - 2) * 5) + '%}' +
      '#subs span{font-size:' + [30, 36, 44, 54, 66][styleVal(s, STYLE_ROWS[0])] + 'px;color:' + CSS_COLOR[styleVal(s, STYLE_ROWS[1])] +
      ';background:rgba(0,0,0,' + [0.62, 0.45, 1][styleVal(s, STYLE_ROWS[3])] + ')}';
    subOverlay.setOffset(-subSync);
  }
  function applySubStyle() { // after the subtitle is switched on: re-send only what the viewer customised
    var s = subStyle();
    if (s) ['size', 'color', 'pos', 'bg'].forEach(function (k, i) { if (s[k] != null) setTimeout(function () { sendStyle(k, s); }, i * 150); });
    if (subSync) setTimeout(function () { sendStyle('sync', s); }, 700);
  }
  function styleText(row) {
    var s = subStyle(), v;
    if (row.key === 'auto') v = T(row.names)[subPref().auto ? 1 : 0];
    else if (row.key === 'sync') v = (subSync > 0 ? '+' : '') + String(subSync).replace('.', uiLang() === 'tr' ? ',' : '.') + ' ' + T('sec');
    else v = T(row.names)[styleVal(s, row)];
    return T(row.label) + ':   ◀  ' + v + '  ▶';
  }
  function openStyleMenu(idx) {
    menuType = 'style';
    $('menu-title').textContent = T('sSubs');
    $('menu').style.display = 'flex';
    menu.set(STYLE_ROWS.map(function (r) { return { name: styleText(r), key: r.key }; }), idx || 0);
  }
  function styleKey(k) {
    if (k === K.UP || k === K.DOWN) return menu.move(k === K.DOWN ? 1 : -1);
    if (k !== K.LEFT && k !== K.RIGHT) return closeMenu(); // OK, Back or a colour key closes
    var d = k === K.RIGHT ? 1 : -1, row = STYLE_ROWS[menu.idx];
    if (row.key === 'auto') setSubPref(!subPref().auto, subPref().lang);
    else if (row.key === 'sync') { subSync = clamp(subSync + d * 0.5, -60, 60); sendStyle('sync', subStyle()); }
    else {
      var s = subStyle() || {};
      s[row.key] = clamp(styleVal(s, row) + d, 0, T(row.names).length - 1);
      save('subStyle', s);
      sendStyle(row.key, s);
    }
    overlayStyle(subStyle());
    openStyleMenu(menu.idx);
  }
  function subPref() { return load('subPref') || { auto: true, lang: '' }; }
  function setSubPref(auto, lang) { var p = subPref(); p.auto = auto; p.lang = lang || ''; save('subPref', p); }
  // Audio, once per movie/episode: the preferred language's dub, else English. Returns true when it switched.
  var autoAudioDone = false, dubbed = false;
  function autoAudio() {
    dubbed = false;
    var a = video.audioTracks, i, pick = -1;
    if (!a || !a.length) return false;
    var meta = (trackCache[P.hls || P.list[P.idx].urls[P.urlTry]] || {}).audio || [], same = meta.length === a.length;
    function lang(j) { return a[j].language || (same ? meta[j].language : ''); }
    function label(j) { return a[j].label || (same ? meta[j].name : ''); }
    for (i = 0; i < a.length && pick < 0; i++) if (isPref(lang(i), label(i))) { pick = i; dubbed = true; }
    for (i = 0; i < a.length && pick < 0; i++) if (isLang(CONTENT_LANGS[1], lang(i), label(i))) pick = i; // English
    if (pick < 0 || a[pick].enabled) return false;
    for (i = 0; i < a.length; i++) a[i].enabled = i === pick;
    return true;
  }
  // Subtitles, once per movie/episode: the preferred language. With a preferred-language dub only its
  // forced track (foreign-language scenes). "Off" chosen in the menu keeps them off everywhere.
  function autoSubs() {
    if (P.live || autoSubsDone) return;
    var pref = subPref();
    if (!pref.auto) { autoSubsDone = true; return; }
    if (!video.mediaId) { if (++autoTries < 8) setTimeout(autoSubs, 700); return; }
    autoSubsDone = true;
    var meta = subMeta();
    if (meta && !meta.length) return; // header read: file has no subtitles
    function find(test) { var w = -1; meta.some(function (t, j) { if (test(t)) { w = j; return true; } return false; }); return w; }
    if (meta) {
      var want = dubbed ? find(function (t) { return t.forced && prefTrack(t); }) : find(function (t) { return !t.forced && prefTrack(t); });
      if (want < 0 && !dubbed && pref.lang) want = find(function (t) { return !t.forced && t.language === pref.lang; }); // last manual pick
      if (want >= 0) pickSub(want);
      else subsOff(); // nothing in a wanted language (or dubbed without forced): off, also if Android preselected one
      return;
    }
    if (dubbed) return;
    subsWanted = true;
    mediaCall('setSubtitleEnable', { enable: true });
    setTimeout(applySubStyle, 900);
  }
  var subFileUrl = ''; // provider subtitle file shown by our overlay, for the menu's ✓
  function subsOff() {
    subsWanted = false; lastSubIndex = -1; subFileUrl = '';
    mediaCall('setSubtitleEnable', { enable: false });
  }
  function clearSubs() {
    Array.prototype.slice.call(video.querySelectorAll('track')).forEach(function (t) { video.removeChild(t); });
    subUrls.forEach(function (u) { URL.revokeObjectURL(u); }); subUrls = [];
    subOverlay.clear();
    subsWanted = false; lastSubIndex = -1; subFileUrl = '';
    subSync = 0; subOverlay.setOffset(0); // timing is per video
    if (video.mediaId) mediaCall('setSubtitleEnable', { enable: false });
  }
  var startToken = 0;
  function start() {
    busy(true); P.started = false;
    autoSubsDone = false; autoTries = 0; autoAudioDone = false;
    if (!P.hls) clearSubs();
    var url = P.hls || P.list[P.idx].urls[P.urlTry];
    // MKV basligini oynatma baslamadan once cek: ayni anda ikinci baglanti
    // acmak bazi saglayicilarda yayini dusuruyor.
    if (!P.live && !P.hls && MEDIA_FILE.test(url) &&
        !Object.prototype.hasOwnProperty.call(trackCache, url)) {
      var token = ++startToken;
      trackMeta(url).then(function () {
        if (token !== startToken || view !== 'player') return;
        begin(url);
      });
      return;
    }
    begin(url);
  }
  function begin(url) {
    // Android: tell ExoPlayer the language and subtitle choice before it loads (see MainActivity.start)
    if (A) A.prefs(contentLang().two, !P.live && subPref().auto);
    resumeAt = P.back === 'series' && P.urlTry === 0 && !P.hls ? getPos(P.list[P.idx].urls[0]) : 0;
    video.src = url;
    var p = video.play(); if (p && p.catch) p.catch(function () { /* reported via the error event */ });
  }
  function stop() { clearTimeout(zapT); video.pause(); video.removeAttribute('src'); video.load(); clearSubs(); busy(false); }
  function bar() {
    if (dragTo >= 0) return; // the mouse is dragging the bar
    var d = video.duration, ok = d > 0 && isFinite(d);
    $('osd-fill').style.width = (ok ? video.currentTime / d * 100 : 0) + '%';
    $('osd-time').textContent = fmt(video.currentTime) + ' / ' + (ok ? fmt(d) : '--:--');
  }
  function osd(ms) {
    var it = P.list[P.idx];
    $('osd-title').textContent = (P.live ? (P.idx + 1) + '   ' : '') + it.name;
    $('osd-sub').textContent = P.sub;
    $('osd-bar').style.display = $('osd-keys').style.display = P.live ? 'none' : '';
    if (!P.live) bar();
    renderCtrl();
    $('osd').style.display = 'block';
    clearTimeout(osdT);
    osdT = setTimeout(hideCtrl, ctrl.on ? (P.live ? 8000 : 5000) : ms || 4000);
  }
  // ---- control bar: OK opens it, ◀ ▶ move, OK presses, Back or 5 s idle closes it
  // Live TV: a channel list on the left as well; ▲ ▼ browse it while the stream keeps playing, OK switches.
  var ctrl = { on: false, idx: 0, list: false }, chList = new List($('chlist'));
  function openCtrl() {
    ctrl.on = true; ctrl.idx = 0; ctrl.list = P.live;
    $('chlist').style.display = P.live ? 'block' : 'none';
    if (P.live) chList.set(P.list.map(function (it, i) { return { name: (i === P.idx ? '▶ ' : '') + (i + 1) + '   ' + it.name, img: it.img, pad: true }; }), P.idx);
    osd();
  }
  function ctrlButtons() {
    var it = P.list[P.idx], b = [{ k: 'pp', t: T(video.paused ? 'play' : 'pause') }];
    if (!P.live) b.push({ k: 'audio', t: T('audio') }, { k: 'sub', t: T('subtitle') }, { k: 'restart', t: T('fromStart') }); // live: no audio/subtitle choice
    b.push({ k: 'aspect', t: T('aspectN', T(ASPECTS[aspectIdx()].t)) });
    if (it && it.vodId != null && !P.hls) b.push({ k: 'lang', t: T('findLangShort', langLabel(contentLang())) });
    return b;
  }
  function renderCtrl() {
    var el = $('osd-btns'), b = ctrlButtons();
    ctrl.idx = clamp(ctrl.idx, 0, b.length - 1);
    el.style.display = ctrl.on ? '' : 'none';
    el.innerHTML = ctrl.on ? b.map(function (x, i) { return '<span class="cbtn' + (i === ctrl.idx && !ctrl.list ? ' cur' : '') + '" data-i="' + i + '">' + esc(x.t) + '</span>'; }).join('') : '';
    $('chlist').classList.toggle('active', ctrl.on && ctrl.list);
  }
  function hideCtrl() { ctrl.on = false; clearTimeout(osdT); $('osd').style.display = 'none'; $('chlist').style.display = 'none'; }
  function chListKey(k) {
    if (k === K.UP || k === K.DOWN) { chList.move(k === K.DOWN ? 1 : -1); return osd(); }
    if (k === K.CHUP || k === K.CHDN) { chList.page(k === K.CHDN ? 1 : -1); return osd(); }
    if (k === K.RIGHT) { ctrl.list = false; return osd(); }
    if (k === K.BACK) return hideCtrl();
    if (k === K.OK) {
      var i = chList.idx;
      hideCtrl();
      if (i !== P.idx) { P.idx = i; P.urlTry = 0; P.hls = null; grid.idx = i; clearTimeout(zapT); start(); }
      return osd();
    }
    if (k === K.LEFT) return osd();
    hideCtrl(); return playerKey(k);
  }
  function ctrlKey(k) {
    if (ctrl.list) return chListKey(k);
    var b = ctrlButtons();
    if (k === K.LEFT && ctrl.idx === 0 && P.live) { ctrl.list = true; return osd(); } // back to the channel list
    if (k === K.LEFT || k === K.RIGHT) { ctrl.idx = clamp(ctrl.idx + (k === K.RIGHT ? 1 : -1), 0, b.length - 1); return osd(); }
    if (k === K.BACK) return hideCtrl();
    if (k !== K.OK) { hideCtrl(); return playerKey(k); } // any other key works as usual
    var c = b[ctrl.idx].k;
    if (c === 'pp') { if (video.paused) video.play(); else video.pause(); return osd(); }
    if (c === 'aspect') { save('aspect', ASPECTS[(aspectIdx() + 1) % ASPECTS.length].k); applyAspect(); return osd(); }
    hideCtrl();
    if (c === 'audio') openMenu('audio');
    else if (c === 'sub') openSubMenu();
    else if (c === 'restart') { video.currentTime = 0; osd(); }
    else if (c === 'lang') findPreferred();
  }
  // Picture shape, remembered for everything: auto (the file's own), 16:9, 4:3, fill (zoom, crops the edges)
  var ASPECTS = [{ k: 'auto', t: 'aspAuto' }, { k: '169', t: 'asp169' }, { k: '43', t: 'asp43' }, { k: 'fill', t: 'aspFill' }];
  function aspectIdx() { var a = load('aspect') || 'auto', i = 0; ASPECTS.forEach(function (x, j) { if (x.k === a) i = j; }); return i; }
  function applyAspect() {
    var a = ASPECTS[aspectIdx()].k;
    if (A) A.aspect(a); else $('video').setAttribute('data-ar', a);
  }
  function play(list, idx, live, sub, back) {
    P.list = list; P.idx = idx; P.live = live; P.sub = sub; P.back = back; P.urlTry = 0; P.hls = null;
    autoSubsDone = false;
    show('player'); start(); osd();
  }
  function zap(d) {
    var n = P.list.length;
    P.idx = (P.idx + d + n) % n; P.urlTry = 0; P.hls = null; grid.idx = P.idx; osd();
    clearTimeout(zapT); zapT = setTimeout(start, 400); // debounce fast presses
  }
  function seek(s) {
    if (!(video.duration > 0 && isFinite(video.duration))) return;
    video.currentTime = clamp(video.currentTime + s, 0, video.duration - 1); osd();
  }
  // Progress bar with the mouse: press anywhere above the track and drag; the jump happens on release.
  var dragTo = -1; // 0..1 while dragging
  function barPos(e) {
    var r = $('osd-bar').querySelector('.track').getBoundingClientRect();
    return e.clientX < r.left - 20 || e.clientX > r.right + 20 ? -1 : clamp((e.clientX - r.left) / r.width, 0, 1);
  }
  function showDrag() {
    var d = video.duration;
    osd();
    $('osd-fill').style.width = dragTo * 100 + '%';
    $('osd-time').textContent = fmt(dragTo * d) + ' / ' + fmt(d);
  }
  $('osd-bar').addEventListener('mousedown', function (e) {
    var d = video.duration, f = barPos(e);
    if (P.live || f < 0 || !(d > 0 && isFinite(d))) return;
    e.preventDefault(); dragTo = f; showDrag();
  });
  document.addEventListener('mousemove', function (e) { if (dragTo >= 0) { dragTo = clamp(barPos(e) < 0 ? dragTo : barPos(e), 0, 1); showDrag(); } });
  document.addEventListener('mouseup', function () {
    if (dragTo < 0) return;
    var f = dragTo; dragTo = -1;
    video.currentTime = clamp(f * video.duration, 0, video.duration - 1); osd();
  });
  // ---- audio / subtitle menu (standard HTML5 track lists)
  var menuType = '', menu = new List($('menu-list'));
  function trackName(t, i) { return [t.label, t.language].filter(Boolean).join(' · ') || T('trackN', i + 1); }
  function trackInfo() { // shown when nothing is selectable, to see what this TV exposes
    var a = video.audioTracks, t = video.textTracks;
    return ' (a: ' + (a ? a.length : '-') + ', t: ' + (t ? t.length : '-') + ', m: ' + (video.mediaId ? '+' : '-') + ')';
  }
  function openMenu(type) {
    var items = [], cur = 0, i, t;
    t = video.audioTracks || [];
    for (i = 0; i < t.length; i++) items.push({ name: trackName(t[i], i), i: i });
    if (items.length < 2) return toast(T('noOtherAudio') + trackInfo(), 4000);
    items = prefFirst(items, function (x) { return isPref(t[x.i].language, t[x.i].label); });
    items.forEach(function (x, j) { if (t[x.i].enabled) cur = j; });
    showMenu(type, items, cur);
  }
  // MKV basligindan altyazi dillerini oku (ilk ~1.5 MB, Range). Olmazsa numarali liste.
  var subMetaCache = {};
  var LANG_EN = {
    tur: 'Turkish', eng: 'English', ger: 'German', deu: 'German', fre: 'French', fra: 'French', spa: 'Spanish',
    ita: 'Italian', rus: 'Russian', ara: 'Arabic', dut: 'Dutch', nld: 'Dutch', pol: 'Polish', por: 'Portuguese',
    swe: 'Swedish', nor: 'Norwegian', dan: 'Danish', fin: 'Finnish', gre: 'Greek', ell: 'Greek', heb: 'Hebrew',
    hin: 'Hindi', jpn: 'Japanese', kor: 'Korean', chi: 'Chinese', zho: 'Chinese', ukr: 'Ukrainian', bul: 'Bulgarian',
    rum: 'Romanian', ron: 'Romanian', hun: 'Hungarian', cze: 'Czech', ces: 'Czech', slo: 'Slovak', slk: 'Slovak',
    hrv: 'Croatian', srp: 'Serbian', bos: 'Bosnian', alb: 'Albanian', sqi: 'Albanian', per: 'Persian', fas: 'Persian',
    aze: 'Azerbaijani', kaz: 'Kazakh', und: 'Unknown'
  };
  var LANG_TR = {
    tur: 'Türkçe', eng: 'İngilizce', ger: 'Almanca', deu: 'Almanca', fre: 'Fransızca', fra: 'Fransızca',
    spa: 'İspanyolca', ita: 'İtalyanca', rus: 'Rusça', ara: 'Arapça', dut: 'Felemenkçe', nld: 'Felemenkçe',
    pol: 'Lehçe', por: 'Portekizce', swe: 'İsveççe', nor: 'Norveççe', dan: 'Danca', fin: 'Fince',
    gre: 'Yunanca', ell: 'Yunanca', heb: 'İbranice', hin: 'Hintçe', jpn: 'Japonca', kor: 'Korece',
    chi: 'Çince', zho: 'Çince', ukr: 'Ukraynaca', bul: 'Bulgarca', rum: 'Rumence', ron: 'Rumence',
    hun: 'Macarca', cze: 'Çekçe', ces: 'Çekçe', slo: 'Slovakça', slk: 'Slovakça', hrv: 'Hırvatça',
    srp: 'Sırpça', bos: 'Boşnakça', alb: 'Arnavutça', sqi: 'Arnavutça', per: 'Farsça', fas: 'Farsça',
    aze: 'Azerice', kaz: 'Kazakça', und: 'Bilinmiyor'
  };
  var LANG2 = { tr: 'tur', en: 'eng', de: 'ger', fr: 'fre', es: 'spa', it: 'ita', ru: 'rus', ar: 'ara', nl: 'dut', pt: 'por' };
  function langName(code) {
    var N = uiLang() === 'tr' ? LANG_TR : LANG_EN;
    code = String(code || '').toLowerCase();
    var base = code.split(/[-_]/)[0];
    return N[code] || N[base] || N[LANG2[base]] || (code ? code.toUpperCase() : T('unknownLang'));
  }
  // the content language from Settings (Turkish by default) is listed first and picked automatically
  function isLang(L, lang, name) {
    var code = String(lang || '').toLowerCase().split(/[-_]/)[0];
    return code === L.c || code === L.two || (!!L.alt && code === L.alt) || (!!name && L.re.test(name));
  }
  function isPref(lang, name) { return isLang(contentLang(), lang, name); }
  function prefFirst(list, test) { return list.filter(test).concat(list.filter(function (x) { return !test(x); })); }
  function prefTrack(t) { return isPref(t.language, t.name); }
  function subLabel(t, i) {
    var name = t.name || langName(t.language);
    if (t.forced && !/forced/i.test(name)) name += ' (' + T('forced') + ')';
    return name + '  ·  ' + (i + 1);
  }
  var MEDIA_FILE = /\.(mkv|mp4|m4v|mov)(\?|$)/i, trackCache = {};
  function rangeGet(url, from, to, cb) { // cb(ArrayBuffer|null, status)
    var x = new XMLHttpRequest(), done = false;
    function end(v) { if (!done) { done = true; cb(v, x.status); } }
    try {
      x.open('GET', url); x.responseType = 'arraybuffer'; x.timeout = 6000;
      x.setRequestHeader('Range', 'bytes=' + from + '-' + to);
    } catch (e) { return end(null); }
    x.onprogress = function (e) { // server ignored Range and streams the whole file
      if (x.status === 200 && e.loaded > 4194304) { try { x.abort(); } catch (e2) { /* yoksay */ } end(null); }
    };
    x.onload = function () { end(x.status === 206 || (x.status === 200 && from === 0) ? x.response : null); };
    x.onerror = x.ontimeout = x.onabort = function () { end(null); };
    x.send();
  }
  // Reads the track list from the file head ({subs, audio}, or null). MP4 may ask for a few small ranges more.
  function trackMeta(url) {
    if (Object.prototype.hasOwnProperty.call(trackCache, url)) return Promise.resolve(trackCache[url]);
    return new Promise(function (resolve) {
      function finish(v) { trackCache[url] = v; subMetaCache[url] = v ? v.subs : null; resolve(v); }
      if (!url || !window.parseTracks || !MEDIA_FILE.test(url)) return finish(null);
      rangeGet(url, 0, 1572863, function (head) {
        if (!head) return finish(null);
        var extra = [];
        (function step() {
          var r = null;
          try { r = parseTracks(head, extra); } catch (e) { r = null; }
          if (!r || r.need == null) return finish(r);
          if (extra.length >= 12) return finish(null);
          rangeGet(url, r.need, r.need + 65535, function (b, st) {
            if (!b || st !== 206) return finish(null);
            extra.push({ off: r.need, bytes: new Uint8Array(b) });
            step();
          });
        }());
      });
    });
  }
  // Altyazı menüsü: gömülü izler (varsayılan + numaralı), panel dosyaları, HLS yedeği.
  function openSubMenu() {
    var it = P.list[P.idx];
    var url = P.hls || it.urls[P.urlTry];
    busy(true);
    var filesP = (!P.live && src.subtitles ? src.subtitles(it) : Promise.resolve([])).then(null, function () { return []; });
    var metaP = Object.prototype.hasOwnProperty.call(subMetaCache, url) ? Promise.resolve(subMetaCache[url]) : Promise.resolve(null);
    Promise.all([filesP, metaP]).then(function (res) {
      var files = res[0], meta = res[1];
      busy(false);
      if (view !== 'player' || P.list[P.idx] !== it) return;
      if (A && video.nativeText) meta = video.nativeText; // the player's own list: its indexes are what selectTrack opens
      var items = [{ name: T('subOff'), type: 'off' }];
      var cur = 0, t = video.textTracks || [], have = {}, i;
      if (it.vodId != null && !P.hls) items.push({ name: T('findLang', langLabel(contentLang())), type: 'langsearch' });
      if (!meta || meta.length) items.push({ name: T('subDefault'), type: 'sub_on' });
      if (meta) { // header read: exact list (empty = file has no subtitles), content language first
        prefFirst(meta, prefTrack).forEach(function (m) { items.push({ name: subLabel(m, m.index), type: 'sub_track', index: m.index }); });
      } else {
        for (i = 0; i < 32; i++) items.push({ name: T('subN', i + 1), type: 'sub_track', index: i });
      }
      for (i = 0; i < t.length; i++) {
        if (t[i].kind !== 'subtitles' && t[i].kind !== 'captions') continue;
        have[t[i].label] = 1;
        items.push({ name: trackName(t[i], i), type: 'track', i: i });
        if (t[i].mode === 'showing') cur = items.length - 1;
      }
      prefFirst(files, function (f) { return isPref('', f.name); }).forEach(function (f) { if (!have[f.name]) items.push({ name: T('fromProvider', f.name), type: 'file', file: f }); });
      if (!A && !P.live && !P.hls && !/\.m3u8$/i.test(it.urls[P.urlTry])) items.push({ name: T('tryHls'), type: 'hls' }); // ExoPlayer reads MKV subtitles itself
      items.push({ name: T('subSettings'), type: 'style' });
      // ✓ on what shows now: the player's own track (Android/Windows) or a provider file we draw
      var on = A && video.nativeText ? video.nativeText.filter(function (x) { return x.selected; })[0] : null;
      items.forEach(function (x, j) {
        if (x.type === 'sub_track' && on && x.index === on.index || x.type === 'file' && subFileUrl && x.file.url === subFileUrl) cur = j;
      });
      showMenu('text', items, cur);
      $('menu-title').textContent = T('subtitle') + '  · ' + (meta ? T('tracksN', meta.length) : 'm:' + (video.mediaId ? '+' : '-'));
    });
  }
  function showTrack(track) {
    var t = video.textTracks || [];
    for (var i = 0; i < t.length; i++) t[i].mode = t[i] === track ? 'showing' : 'disabled';
    if (track) subOverlay.hide();
  }
  function loadSubFile(f) {
    busy(true);
    return new Promise(function (ok, fail) {
      var x = new XMLHttpRequest();
      x.open('GET', f.url); x.responseType = 'arraybuffer'; x.timeout = 20000;
      x.onload = function () { if (x.status >= 200 && x.status < 300) ok(x.response); else fail(new Error(T('subDlFailN', x.status))); };
      x.onerror = x.ontimeout = function () { fail(new Error(T('subDlFail'))); };
      x.send();
    }).then(function (buf) {
      var vtt = toVtt(decodeSub(buf));
      if (!vtt) throw new Error(T('subFormat'));
      var cues = parseVtt(vtt);
      if (!cues.length) throw new Error(T('subNoTimes'));
      subsOff();
      showTrack(null);
      subOverlay.set(cues);
      subOverlay.show(true);
      subFileUrl = f.url;
      busy(false);
      osd();
    }).catch(function (e) { busy(false); toast(e.message, 4000); });
  }
  function tryHls() {
    hlsFrom = video.currentTime; savePos();
    P.hls = P.list[P.idx].urls[P.urlTry].replace(/\.[a-z0-9]+$/i, '.m3u8');
    start(); resumeAt = hlsFrom;
    toast(T('hlsOpening'), 6000);
    $('toast').insertAdjacentHTML('beforeend', '<i class="key k-yellow"></i>');
  }
  // ---- other copies of the same film (e.g. "The Örnek Film (2026) 4K" and "TR: Örnek Film (2026)")
  function titleKey(n) {
    var raw = String(n || ''), year = (raw.match(/\b(19|20)\d\d\b/) || [''])[0];
    var t = fold(raw.replace(/^[A-Z0-9]{2,4}\s*[:|]\s+/, '')).replace(/[\[(][^\])]*[\])]/g, ' ')
      .replace(/\b(19|20)\d\d\b/g, ' ')
      .replace(/\b(4k|uhd|fhd|hd|sd|1080p|720p|2160p|hdr|tr|dublaj|altyazili|turkce|multi|dual)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');
    return { t: t, y: year };
  }
  function sameFilm(a, b) { return !!a.t && a.t === b.t && (!a.y || !b.y || a.y === b.y); }
  function hasPref(m) { return !!m && (m.audio.some(prefTrack) || m.subs.some(prefTrack)); }
  function verText(m) {
    if (!m) return T('unreadable');
    var a = m.audio.some(prefTrack), s = m.subs.some(prefTrack), L = langLabel(contentLang());
    return T(a && s ? 'dubSub' : a ? 'dub' : s ? 'sub' : 'none', L);
  }
  function findPreferred() {
    var it = P.list[P.idx], cur = it.urls[P.urlTry], key = titleKey(it.name);
    busy(true);
    allOf('movie').then(function (l) {
      var same = l.filter(function (x) { return x.urls[0] !== cur && sameFilm(key, titleKey(x.name)); }).slice(0, 8);
      if (!same.length) { busy(false); return toast(T('noCopies'), 3000); }
      var wasPaused = video.paused, res = [];
      video.pause(); // one connection at a time: some providers drop the stream otherwise
      (function next(i) {
        if (i < same.length) return trackMeta(same[i].urls[0]).then(function (m) { res.push({ item: same[i], meta: m }); next(i + 1); });
        busy(false);
        if (view !== 'player' || P.list[P.idx] !== it) return;
        if (!wasPaused) video.play();
        var items = prefFirst(res, function (r) { return hasPref(r.meta); }).map(function (r) {
          var ext = (r.item.urls[0].match(/\.([a-z0-9]+)(\?|$)/i) || ['', ''])[1].toUpperCase();
          return { name: r.item.name + '  ·  ' + ext + '  ·  ' + verText(r.meta), type: 'version', item: r.item };
        });
        menuType = 'text'; $('menu').style.display = 'flex'; menu.set(items, 0); // no ✓: none is playing
        $('menu-title').textContent = T('copies', res.filter(function (r) { return hasPref(r.meta); }).length, langLabel(contentLang()));
      }(0));
    }, function (e) { busy(false); toast(e.message, 4000); });
  }
  function switchVersion(item) { // same spot in the other copy
    var at = video.currentTime || 0;
    addRecent('movie', item);
    P.list = [item]; P.idx = 0; P.urlTry = 0; P.hls = null; autoSubsDone = false;
    P.quiet = at > 0; start(); resumeAt = at; osd();
  }
  function showMenu(type, items, cur) {
    items.forEach(function (it, j) { it.name = (j === cur ? '✓  ' : '     ') + it.name; });
    menuType = type;
    $('menu-title').textContent = T(type === 'audio' ? 'audio' : 'subtitle');
    $('menu').style.display = 'flex';
    menu.set(items, cur);
  }
  function closeMenu() { menuType = ''; $('menu').style.display = 'none'; }
  function menuKey(k) {
    if (menuType === 'style') return styleKey(k);
    if (k === K.UP || k === K.DOWN) return menu.move(k === K.DOWN ? 1 : -1);
    if (k === K.CHUP || k === K.CHDN) return menu.page(k === K.CHDN ? 1 : -1);
    if (k === K.LEFT) return menu.move(-5);
    if (k === K.RIGHT) return menu.move(5);
    var sel = menu.cur(), type = menuType, i, t;
    if (k === K.BACK || k === K.GREEN || k === K.YELLOW || k === K.OPT) return closeMenu();
    if (k !== K.OK) return; // only OK applies; other keys leave the menu open
    closeMenu();
    if (type === 'audio') {
      t = video.audioTracks; for (i = 0; i < t.length; i++) t[i].enabled = i === sel.i;
      // Ses izi degisimi pipeline'da altyaziyi kapatiyor; kullanici istediyse geri ac.
      setTimeout(function () {
        if (!subsWanted) return;
        if (lastSubIndex >= 0) pickSub(lastSubIndex);
        else mediaCall('setSubtitleEnable', { enable: true });
      }, 600);
    }
    else if (sel.type === 'file') loadSubFile(sel.file);
    else if (sel.type === 'hls') tryHls();
    else if (sel.type === 'sub_on') {
      subOverlay.hide(); subsWanted = true; lastSubIndex = -1; setSubPref(true, '');
      mediaCall('setSubtitleEnable', { enable: true }); setTimeout(applySubStyle, 900);
    } else if (sel.type === 'sub_track') {
      var meta = subMeta();
      setSubPref(true, meta && meta[sel.index] ? meta[sel.index].language : '');
      subOverlay.hide(); pickSub(sel.index); toast(T('subN', sel.index + 1), 2000);
    } else if (sel.type === 'style') openStyleMenu();
    else if (sel.type === 'langsearch') findPreferred();
    else if (sel.type === 'opt_audio') openMenu('audio');
    else if (sel.type === 'opt_sub') openSubMenu();
    else if (sel.type === 'opt_restart') { video.currentTime = 0; osd(); }
    else if (sel.type === 'newsec') openSection(sel.sec, NEWEST);
    else if (sel.type === 'version') switchVersion(sel.item);
    else {
      if (sel.type === 'off') setSubPref(false, '');
      subsOff();
      subOverlay.hide();
      showTrack(sel.type === 'track' ? video.textTracks[sel.i] : null);
    }
  }

  function leavePlayer() {
    savePos(); stop(); closeMenu(); hideCtrl(); $('toast').style.display = 'none';
    show(P.back);
    if (P.back === 'series') renderSeason(P.idx);
    else { cats.render(); grid.render(); setActive('grid'); }
  }
  function playerKey(k) {
    if (menuType) return menuKey(k);
    if (ctrl.on) return ctrlKey(k);
    if (k === K.OK) return openCtrl();
    if (k === K.BACK || k === K.STOP) return leavePlayer();
    if (k === K.GREEN && !P.live) return openMenu('audio');
    if (k === K.YELLOW && !P.live) return openSubMenu();
    if (k === K.OPT && !P.live) { // Android: one menu instead of the colour keys
      var opts = [{ name: T('audio'), type: 'opt_audio' }, { name: T('subtitle'), type: 'opt_sub' }, { name: T('fromStart'), type: 'opt_restart' }];
      menuType = 'text'; $('menu-title').textContent = T('options'); $('menu').style.display = 'flex'; menu.set(opts, 0);
      return;
    }
    if (P.live) {
      if (k === K.UP || k === K.CHUP) zap(1);
      else if (k === K.DOWN || k === K.CHDN) zap(-1);
      return;
    }
    if (k === K.BLUE) { video.currentTime = 0; osd(); return; }
    if (k === K.PLAY || k === K.PAUSE) { if (video.paused) video.play(); else video.pause(); osd(video.paused ? 3600000 : 3000); }
    else if (k === K.LEFT || k === K.RW) seek(-10);
    else if (k === K.RIGHT || k === K.FF) seek(10);
    else if (k === K.UP) seek(60);
    else if (k === K.DOWN) seek(-60);
  }
  video.addEventListener('playing', function () {
    busy(false); P.started = true;
    if (!P.live && !autoAudioDone) {
      autoAudioDone = true;
      if (autoAudio()) return setTimeout(autoSubs, 800); // an audio switch turns subtitles off in the pipeline
    }
    autoSubs();
  });
  video.addEventListener('loadedmetadata', function () {
    if (view !== 'player' || P.live || !(resumeAt > 0)) return;
    video.currentTime = resumeAt;
    if (P.hls || P.quiet) { P.quiet = false; resumeAt = 0; return; } // switching variants: same spot, no resume message
    toast(T('resumeFrom', fmt(resumeAt)), 5000, true);
    resumeAt = 0;
  });
  video.addEventListener('waiting', function () { if (view === 'player') busy(true); });
  video.addEventListener('timeupdate', function () {
    if (P.live) return;
    if ($('osd').style.display === 'block') bar();
    if (Date.now() - posSavedAt > 10000) savePos(); // survives a power-off, not just Back
  });
  video.addEventListener('ended', function () {
    if (view !== 'player') return;
    if (!P.live) setPos(P.list[P.idx].urls[0], 0);
    if (P.back === 'series' && P.idx + 1 < P.list.length) { P.idx++; P.urlTry = 0; P.hls = null; start(); osd(); } // next episode
    else leavePlayer();
  });
  video.addEventListener('error', function () {
    if (view !== 'player' || !video.getAttribute('src')) return;
    if (P.hls) { // provider has no HLS variant: go back to the original file at the same spot
      P.hls = null; P.quiet = true; start(); resumeAt = hlsFrom;
      return toast(T('noHls'), 5000);
    }
    if (P.urlTry + 1 < P.list[P.idx].urls.length) { P.urlTry++; start(); return; }
    busy(false); toast(T('cantPlay'), 4000);
  });
  // Opening the app again from the launcher starts on the home cards, not where it was left.
  document.addEventListener('webOSRelaunch', function () {
    if (src && view !== 'login') { if (view === 'player') leavePlayer(); closeMenu(); showHome(); }
    if (window.PalmSystem && window.PalmSystem.activate) window.PalmSystem.activate();
  });
  // Free the decoder and the stream when the app goes to the background.
  document.addEventListener('visibilitychange', function () { if (document.hidden && view === 'player') leavePlayer(); });

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    var typing = !!document.activeElement && document.activeElement.tagName === 'INPUT';
    if (!typing && (k === K.ESC || k === K.BS)) k = K.BACK;
    if (view === 'login') return loginKey(k, e, typing);
    if (typing) return searchTypingKey(k, e); // let other keys reach the search box
    e.preventDefault();
    if (view === 'home') homeKey(k);
    else if (view === 'profiles') profilesKey(k);
    else if (view === 'settings') settingsKey(k);
    else if (view === 'browse') browseKey(k);
    else if (view === 'series') seriesKey(k);
    else if (view === 'player') playerKey(k);
  });

  // A key press from code: Android's keys, and the mouse below.
  function press(code) {
    var e = document.createEvent('Event'); e.initEvent('keydown', true, true);
    Object.defineProperty(e, 'keyCode', { get: function () { return code; } });
    document.dispatchEvent(e);
  }
  // ---- mouse (Windows, LG Magic Remote): a click moves the focus to what is under the pointer and presses OK,
  // right click is Back, the wheel moves through lists. It only drives the key handlers above.
  document.addEventListener('click', function (e) {
    if (view === 'login') return; // real fields and buttons there
    var el = e.target.closest('[data-i], .ticon'), i = el && el.dataset.i != null ? Number(el.dataset.i) : -1;
    var box = el && el.parentNode.id;
    if (view === 'settings' && $('about').style.display === 'flex') return press(K.OK); // closes it
    if (box === 'menu-list') {
      menu.idx = i; menu.render();
      if (menuType !== 'style') return press(K.OK);
      var r = el.getBoundingClientRect(); // style rows: left half lowers the value, right half raises it
      return press(e.clientX < r.left + r.width / 2 ? K.LEFT : K.RIGHT);
    }
    if (menuType) { if (!e.target.closest('#menu')) press(K.BACK); return; } // outside an open menu: close it
    if (view === 'home') {
      if (el && el.classList.contains('ticon')) homeOn = el.id; else if (box === 'cards') { homeOn = 'cards'; homeIdx = i; } else return;
      showHome(); return press(K.OK);
    }
    if (view === 'settings' && box === 'set-tiles') { setIdx = i; showSettings(); return press(K.OK); }
    if (view === 'profiles' && box === 'p-list') { plist.idx = i; plist.delOn = !!e.target.closest('.del'); plist.render(); return press(K.OK); }
    if (view === 'browse') {
      if (box === 'cats') { clearTimeout(previewT); cats.idx = i; cats.render(); setActive('cats'); return press(K.OK); }
      if (box === 'grid') { grid.idx = i; setActive('grid'); grid.render(); return press(K.OK); }
      if (box === 'sortbar') return applySort(i);
      if (e.target.id === 'q') startTyping();
      return;
    }
    if (view === 'series') {
      if (box === 's-seasons') { season = i; return renderSeason(0); }
      if (box === 's-eps') { eps.idx = i; eps.render(); return press(K.OK); }
      return;
    }
    if (view === 'player') {
      if (box === 'osd-btns') { ctrl.list = false; ctrl.idx = i; return press(K.OK); }
      if (box === 'chlist') { ctrl.list = true; chList.idx = i; return press(K.OK); }
      if (e.target.closest('#osd')) return osd(); // keep the bar up
      press(ctrl.on ? K.BACK : K.OK); // on the picture: open or close the menu
    }
  });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); press(K.BACK); });
  // Wheel: a notch (100) moves 3 rows in lists, 2 rows of tiles; small touchpad steps add up.
  // On the categories only the list moves; the category opens once the wheel rests for 1.5 s.
  var wheelSum = 0;
  document.addEventListener('wheel', function (e) {
    var box = e.target.closest('#cats, #grid, #p-list, #s-eps, #menu-list, #chlist');
    if (!box || menuType && box.id !== 'menu-list') return;
    wheelSum += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; // deltaMode 1: lines
    var n = wheelSum > 0 ? Math.floor(wheelSum / 100) : Math.ceil(wheelSum / 100);
    if (!n) return;
    wheelSum -= n * 100;
    if (box.id === 'grid') {
      setActive('grid');
      for (var i = 0; i < Math.abs(n) * 2; i++) grid.move(0, n > 0 ? 1 : -1);
      return focusName();
    }
    var list = { cats: cats, 'p-list': plist, 's-eps': eps, 'menu-list': menu, chlist: chList }[box.id];
    list.move(n * 3);
    if (box.id === 'cats') { setActive('cats'); clearTimeout(previewT); previewT = setTimeout(function () { pickCat(0, false); }, 1500); }
    if (box.id === 'chlist') { ctrl.list = true; osd(); }
  }, { passive: true });

  each('.tabs button', function (b) { b.addEventListener('click', function () { setType(b.dataset.type); markNav(); }); });
  $('go').addEventListener('click', submit);
  $('del').addEventListener('click', deleteProfile);
  $('q').addEventListener('input', function () { clearTimeout(searchT); searchT = setTimeout(function () { runSearch(false); }, 500); });
  setInterval(clock, 20000);
  overlayStyle(subStyle());

  if (A) { // keys and lifecycle from MainActivity
    window.__key = press;
    window.__appHidden = function () { if (view === 'player') leavePlayer(); };
    // Text entry: Gboard for TV does not work reliably inside a WebView (it looped at 100% CPU or stayed open
    // without taking the remote), so a field opens Android's own text dialog and gets the result back.
    // The Windows build has no editText: a real keyboard types in the page.
    if (A.editText) document.addEventListener('focusin', function (e) {
      var t = e.target;
      if (t.tagName !== 'INPUT') return;
      t.blur();
      A.editText(t.id, t.value, t.type === 'password', t.placeholder || '');
    });
    window.__edited = function (id, value) {
      var el = $(id);
      if (value != null) { el.value = value; if (id === 'q') { clearTimeout(searchT); return runSearch(true); } }
      if (view === 'login') { navIdx++; markNav(); } // like OK in the field on webOS: on to the next one
    };
  }
  applyI18n();
  applyAspect();
  if (A) window.__lt = { video: video, P: P }; // for chrome://inspect on debug builds
  (function () { // version for Settings > About
    var x = new XMLHttpRequest();
    try { x.open('GET', 'appinfo.json'); x.onload = function () { try { VERSION = JSON.parse(x.responseText).version; } catch (e) { /* keep empty */ } }; x.send(); } catch (e) { /* keep empty */ }
  }());
  var first = activeProfile();
  if (first) connect(first.cfg).catch(function (e) { showLogin(e.message, first); });
  else showLogin();
})();

