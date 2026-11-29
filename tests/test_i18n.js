// node tests/test_i18n.js  - both languages have the same keys, and every key the app uses exists
var assert = require('assert'), fs = require('fs'), path = require('path');
var I = require('../app/i18n.js');
var tr = Object.keys(I.STR.tr).sort(), en = Object.keys(I.STR.en).sort();
assert.deepStrictEqual(en, tr, 'tr and en keys differ');
tr.forEach(function (k) {
  var a = I.STR.tr[k], b = I.STR.en[k];
  if (Array.isArray(a)) return assert.strictEqual(a.length, b.length, k + ': list lengths differ');
  assert.strictEqual((a.match(/\{\d\}/g) || []).sort().join(), (b.match(/\{\d\}/g) || []).sort().join(), k + ': placeholders differ');
});
var app = path.join(__dirname, '..', 'app');
var used = {};
(fs.readFileSync(path.join(app, 'app.js'), 'utf8').match(/T\('[a-zA-Z0-9]+'/g) || []).forEach(function (m) { used[m.slice(3, -1)] = 1; });
(fs.readFileSync(path.join(app, 'index.html'), 'utf8').match(/data-(t|th|ph)="[a-zA-Z0-9]+"/g) || []).forEach(function (m) { used[m.split('"')[1]] = 1; });
Object.keys(used).forEach(function (k) { assert.ok(k in I.STR.tr, 'missing text: ' + k); });
I.setLang('en');
assert.strictEqual(I.T('newCount', 'Movies', 3), 'Movies: 3 new');
console.log('i18n ok (' + tr.length + ' keys, ' + Object.keys(used).length + ' used)');
