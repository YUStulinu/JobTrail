const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { files } = require('../page/build');
const strings = require('../page/strings');

test('docs/ matches lib/ and page/ (run: node page/build.js)', () => {
  for (const [name, text] of Object.entries(files())) {
    assert.equal(fs.readFileSync(path.join(__dirname, '..', 'docs', name), 'utf8').replace(/\r\n/g, '\n'), text, name);
  }
});

test('both languages have the same texts', () => {
  const keys = (o) => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k]));
  assert.deepEqual(keys(strings.ro), keys(strings.en));
});
