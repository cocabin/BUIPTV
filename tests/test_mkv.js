// node tests/test_mkv.js  - MKV subtitle track list and the VTT cue parser
var assert = require('assert');
var parseMkvTracks = require('../app/mkv-tracks.js').parseMkvTracks;
var S = require('../app/subs.js');

// EBML element: id bytes + 1- or 2-byte size + payload
function el(id, payload) {
  var p = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  var size = p.length < 127 ? Buffer.from([0x80 | p.length]) : Buffer.from([0x40 | (p.length >> 8), p.length & 0xff]);
  return Buffer.concat([Buffer.from(id), size, p]);
}
function uint(n) { return Buffer.from([n]); }
function track(num, type, codec, lang, name, forced) {
  var parts = [el([0xD7], uint(num)), el([0x83], uint(type)), el([0x86], codec), el([0x22, 0xB5, 0x9C], lang)];
  if (name) parts.push(el([0x53, 0x6E], name));
  if (forced) parts.push(el([0x55, 0xAA], uint(1)));
  return el([0xAE], Buffer.concat(parts));
}
var ebml = el([0x1A, 0x45, 0xDF, 0xA3], el([0x42, 0x82], 'matroska'));
var tracks = el([0x16, 0x54, 0xAE, 0x6B], Buffer.concat([
  track(1, 1, 'V_MPEG4/ISO/AVC', 'und'),
  track(2, 2, 'A_AAC', 'tur'),
  track(4, 17, 'S_TEXT/UTF8', 'eng', 'English Forced', true),
  track(3, 17, 'S_TEXT/UTF8', 'tur', 'Türkçe')
]));
var info = el([0x15, 0x49, 0xA9, 0x66], el([0x2A, 0xD7, 0xB1], uint(1)));
// Segment with "unknown size" (all ones), as streamed MKV files often have
var segment = Buffer.concat([Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]), info, tracks]);
var file = Buffer.concat([ebml, segment, Buffer.alloc(64)]);
var ab = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);

var subs = parseMkvTracks(ab);
assert.strictEqual(subs.length, 2, 'only subtitle tracks');
assert.deepStrictEqual(subs.map(function (t) { return [t.index, t.number, t.language, t.name, t.forced]; }),
  [[0, 3, 'tur', 'Türkçe', false], [1, 4, 'eng', 'English Forced', true]]); // ordered by track number
var noSubs = el([0x16, 0x54, 0xAE, 0x6B], Buffer.concat([track(1, 1, 'V_MPEG4/ISO/AVC', 'und'), track(2, 2, 'A_AAC', 'tur')]));
var f2 = Buffer.concat([ebml, Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]), info, noSubs, Buffer.alloc(64)]);
assert.deepStrictEqual(parseMkvTracks(f2.buffer.slice(f2.byteOffset, f2.byteOffset + f2.length)), [], 'mkv without subtitles -> empty list, not null');
assert.strictEqual(parseMkvTracks(new ArrayBuffer(8)), null);
assert.strictEqual(parseMkvTracks(Buffer.from('not an mkv file at all, just text').buffer), null);

// MP4: ftyp + big mdat-free moov with an English audio and a Turkish subtitle track
var parseTracks = require('../app/mkv-tracks.js').parseTracks;
function bx(type, payload) { var h = Buffer.alloc(8); h.writeUInt32BE(8 + payload.length, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, payload]); }
function lang(s) { return ((s.charCodeAt(0) - 96) << 10) | ((s.charCodeAt(1) - 96) << 5) | (s.charCodeAt(2) - 96); }
function mtrak(id, handler, lg) {
  var tkhd = Buffer.alloc(84); tkhd.writeUInt32BE(id, 12);
  var mdhd = Buffer.alloc(24); mdhd.writeUInt16BE(lang(lg), 20);
  var hdlr = Buffer.concat([Buffer.alloc(8), Buffer.from(handler, 'latin1'), Buffer.alloc(13)]);
  var minf = bx('minf', Buffer.alloc(200000)); // stands in for the large sample tables
  return bx('trak', Buffer.concat([bx('tkhd', tkhd), bx('mdia', Buffer.concat([bx('mdhd', mdhd), bx('hdlr', hdlr), minf]))]));
}
var mp4 = Buffer.concat([bx('ftyp', Buffer.from('isom0000')), bx('moov', Buffer.concat([mtrak(1, 'vide', 'und'), mtrak(2, 'soun', 'eng'), mtrak(3, 'sbtl', 'tur')])), bx('mdat', Buffer.alloc(16))]);
function toAB(b) { return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
var full = parseTracks(toAB(mp4));
assert.deepStrictEqual([full.audio.map(function (t) { return t.language; }), full.subs.map(function (t) { return [t.language, t.index]; })], [['eng'], [['tur', 0]]]);
// only the first 64 KB, then 4 KB wherever the parser asks (as the app does with Range requests)
var head = mp4.slice(0, 65536), extra = [], r, asks = 0;
while ((r = parseTracks(toAB(head), extra)) && r.need != null) { asks++; extra.push({ off: r.need, bytes: new Uint8Array(mp4.slice(r.need, r.need + 4096)) }); }
assert.deepStrictEqual(r, full, 'chunked read gives the same tracks');
assert.ok(asks > 0 && asks < 6, 'a few small reads, not the whole moov: ' + asks);
assert.deepStrictEqual(parseTracks(toAB(Buffer.concat([bx('ftyp', Buffer.from('isom0000')), bx('moov', mtrak(1, 'vide', 'und'))]))).subs, []);

var cues = S.parseVtt('WEBVTT\n\n00:00:05.000 --> 00:00:06.500\nİkinci\n\n1\n00:00:01,000 --> 00:00:02,000\n<i>Bir</i>\nsatır\n\n00:10.000 --> 00:09.000\nters\n');
assert.deepStrictEqual(cues, [
  { start: 1, end: 2, text: '<i>Bir</i>\nsatır' },
  { start: 5, end: 6.5, text: 'İkinci' }
]); // sorted, comma times accepted, reversed cue dropped
assert.strictEqual(S.parseVtt('').length, 0);
console.log('mkv + vtt ok');
