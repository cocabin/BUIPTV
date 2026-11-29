// node tests/test_m3u.js
var assert = require('assert');
var parseM3U = require('../app/m3u.js').parseM3U;

var g = parseM3U([
  '#EXTM3U',
  '#EXTINF:-1 tvg-id="a" tvg-logo="http://x/a.png" group-title="Ulusal, HD",Kanal 1, HD',
  'http://s/1.ts',
  '#EXTINF:-1 group-title="Spor",Spor 1',
  '#EXTVLCOPT:http-user-agent=x',
  'http://s/2.m3u8',
  '#EXTINF:-1,Grupsuz',
  '#EXTGRP:Haber',
  'http://s/3.ts',
  '#EXTINF:-1 group-title="Ulusal, HD",Show',
  'http://s/4.ts',
  '#EXTINF:-1 tvg-name="Adsız",',
  'http://s/5.ts'
].join('\r\n'));

assert.deepStrictEqual(g.map(function (x) { return x.name; }), ['Ulusal, HD', 'Spor', 'Haber', 'Diğer']);
assert.strictEqual(g[0].items.length, 2);
assert.deepStrictEqual(g[0].items[0], { name: 'Kanal 1, HD', logo: 'http://x/a.png', url: 'http://s/1.ts' });
assert.strictEqual(g[1].items[0].url, 'http://s/2.m3u8');
assert.strictEqual(g[2].items[0].name, 'Grupsuz');
assert.strictEqual(g[3].items[0].name, 'Adsız');
assert.deepStrictEqual(parseM3U('#EXTM3U\n'), []);

var m3u = require('../app/m3u.js');
assert.strictEqual(m3u.m3uKind('http://h:80/u/p/123'), 'live');
assert.strictEqual(m3u.m3uKind('http://h:80/live/u/p/123.ts'), 'live');
assert.strictEqual(m3u.m3uKind('http://h:80/movie/u/p/9.mkv'), 'movie');
assert.strictEqual(m3u.m3uKind('http://h/film.MP4?token=1'), 'movie');
assert.strictEqual(m3u.m3uKind('http://h:80/series/u/p/77.mp4'), 'series');
assert.deepStrictEqual(m3u.xtreamFromM3U('http://h.tv:8080/get.php?username=a%40b&password=x+y&type=m3u_plus&output=ts'),
  { type: 'xtream', server: 'http://h.tv:8080', user: 'a@b', pass: 'x y' });
assert.strictEqual(m3u.xtreamFromM3U('https://h.tv/panel/get.php?username=u&password=p').server, 'https://h.tv/panel');
assert.strictEqual(m3u.xtreamFromM3U('http://h.tv/list.m3u'), null);
assert.strictEqual(m3u.xtreamFromM3U('http://h.tv/get.php?type=m3u'), null);
console.log('m3u ok');
