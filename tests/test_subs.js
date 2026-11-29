// node tests/test_subs.js
var assert = require('assert');
var S = require('../app/subs.js');
global.atob = global.atob || function (s) { return Buffer.from(s, 'base64').toString('binary'); };

var B = 'http://p.tv:80';
function urls(l) { return l.map(function (x) { return x.name + '=' + x.url; }); }

assert.deepStrictEqual(urls(S.panelSubs([{ subtitles: ['http://p.tv/s/en.srt'] }], B)), ['Altyazı 1=http://p.tv/s/en.srt']);
assert.deepStrictEqual(urls(S.panelSubs([{ subtitles: [{ file: '/subs/tr.srt', language: 'Türkçe' }] }], B)), ['Türkçe=http://p.tv:80/subs/tr.srt']);
assert.deepStrictEqual(urls(S.panelSubs([{ subs: { tur: 'http://x/tr.vtt', eng: 'http://x/en.vtt' } }], B)), ['tur=http://x/tr.vtt', 'eng=http://x/en.vtt']);
assert.deepStrictEqual(urls(S.panelSubs([{ subtitles: JSON.stringify(['http://x/a.srt']) }], B)), ['Altyazı 1=http://x/a.srt']);
var b64 = Buffer.from(JSON.stringify([{ url: 'http://x/b.srt', label: 'TR' }])).toString('base64');
assert.deepStrictEqual(urls(S.panelSubs([{ subtitles: b64 }], B)), ['TR=http://x/b.srt']);
// ffprobe descriptors describe embedded streams: nothing to download
assert.deepStrictEqual(S.panelSubs([{ subtitles: [{ index: 2, codec_type: 'subtitle', tags: { language: 'tur' } }] }], B), []);
// empty array in one place must not hide a list in another, and duplicates collapse
assert.deepStrictEqual(urls(S.panelSubs([{ subtitles: [] }, { subtitles: ['http://x/a.srt', 'http://x/a.srt'] }, null], B)), ['Altyazı 1=http://x/a.srt']);

var srt = '﻿1\r\n00:00:01,500 --> 00:00:03,000\r\n{\\an8}Merhaba\r\n\r\n2\r\n0:01:02,5 --> 0:01:04,25\r\nİkinci satır\r\n';
var vtt = S.toVtt(srt);
assert.ok(vtt.indexOf('WEBVTT\n\n') === 0);
assert.ok(vtt.indexOf('00:00:01.500 --> 00:00:03.000\nMerhaba') > 0, vtt);
assert.ok(vtt.indexOf('00:01:02.500 --> 00:01:04.250') > 0, vtt);
assert.strictEqual(S.toVtt('WEBVTT\n\n00:00.000 --> 00:01.000\nx'), 'WEBVTT\n\n00:00.000 --> 00:01.000\nx');
assert.strictEqual(S.toVtt('[Script Info]\nTitle: x'), '');

// Windows-1254: 0xFE = ş, 0xF0 = ğ, 0xFD = ı
assert.strictEqual(S.decodeSub(Buffer.from([0x6b, 0x61, 0xfe, 0x61, 0xf0, 0xfd])), 'kaşağı');
assert.strictEqual(S.decodeSub(Buffer.from('kaşağı', 'utf8')), 'kaşağı');
// Turkish saved through Windows-1252 (a made-up line, bytes as such files have them): ý þ ð -> ı ş ğ, others untouched
var moji = Buffer.from('Benim ad\xc3\xbdm Ali. \xc3\x87\xc3\xbcnk\xc3\xbc her \xc3\xbeeyden \xc3\xb6nemlisi, ba\xc3\xb0\xc3\xbdr\xc3\xbdyor. \xc3\x9ei\xc3\xbeli', 'latin1');
assert.strictEqual(S.decodeSub(moji), 'Benim adım Ali. Çünkü her şeyden önemlisi, bağırıyor. Şişli');
assert.strictEqual(S.fixTurkish('Þórður og Ýmir'), 'Þórður og Ýmir'); // Icelandic stays
assert.strictEqual(S.fixTurkish('Doğru metin, ışık'), 'Doğru metin, ışık');
console.log('subs ok');
