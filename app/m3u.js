// M3U parser: groups channels by group-title (or #EXTGRP), keeping only name, logo and url.
// ES2015 only: webOS 4.x runs Chromium 53 (no async/await, no object spread).
function parseM3U(text) {
  var groups = {}, order = [];
  var name = null, logo = '', group = '';
  var lines = text.split(/\r?\n/);
  function attr(line, key) {
    var m = line.match(new RegExp(key + '="([^"]*)"'));
    return m ? m[1].trim() : '';
  }
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i].trim();
    if (!l) continue;
    if (l.indexOf('#EXTINF') === 0) {
      var bare = l.replace(/[\w-]+="[^"]*"/g, ''); // drop attributes so commas inside them don't matter
      var c = bare.indexOf(',');
      name = c < 0 ? '' : bare.slice(c + 1).trim();
      logo = attr(l, 'tvg-logo');
      group = attr(l, 'group-title');
      if (!name) name = attr(l, 'tvg-name') || 'Kanal';
    } else if (l.indexOf('#EXTGRP:') === 0) {
      if (!group) group = l.slice(8).trim();
    } else if (l.charAt(0) !== '#' && name !== null) {
      var g = group || 'Diğer';
      if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push({ name: name, logo: logo, url: l });
      name = null; logo = ''; group = '';
    }
  }
  return order.map(function (g) { return { id: g, name: g, items: groups[g] }; });
}

// Which section an M3U entry belongs to: Xtream panels serve films under /movie/ and episodes under /series/.
function m3uKind(url) {
  var p = String(url).split(/[?#]/)[0];
  if (/\/series\//i.test(p)) return 'series';
  if (/\/movie\//i.test(p) || /\.(mkv|mp4|avi|mov|m4v|wmv)$/i.test(p)) return 'movie';
  return 'live';
}

// An Xtream panel's M3U link (".../get.php?username=u&password=p&type=m3u_plus") -> the same account
// through the Xtream API, which has films and series with covers, seasons and subtitles. null otherwise.
function xtreamFromM3U(url) {
  var m = /^(https?:\/\/[^?#]*?)\/get\.php\?([^#]*)/i.exec(String(url).trim());
  if (!m) return null;
  var q = {};
  m[2].split('&').forEach(function (kv) {
    var i = kv.indexOf('=');
    if (i > 0) try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); } catch (e) { /* bad escape */ }
  });
  return q.username && q.password ? { type: 'xtream', server: m[1], user: q.username, pass: q.password } : null;
}

if (typeof module !== 'undefined') module.exports = { parseM3U: parseM3U, m3uKind: m3uKind, xtreamFromM3U: xtreamFromM3U };
