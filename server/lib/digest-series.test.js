import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readDigest, digestYear, digestValue } from './digest-series.js';

// A Digest layout in small: a spanning heading printed once, a value whose column number sits over its flag column,
// a heading row in the body, a projected year, and the footnotes.
const rows = [
  ['Table 999.10. Teachers, by control: Selected years, 1990 through 2030'],
  ['[In thousands]'],
  ['Year', 'Teachers', '', '', 'Ratio'],
  ['Year', 'Public', 'Private', '', 'Total'],
  ['1', '2', '', '3', '4'],
  ['All schools', '', '', '', ''],
  ['1990', '2398.1234', '353', '\\2\\', '17.21'],
  ['Fall 2029\\1\\', '3100', '400', '', '15'],
  ['\\1\\Projected.'],
  ['\\2\\Estimated.'],
  ['SOURCE: NCES.'],
];

test('readDigest reads headings, columns, rows and footnotes', () => {
  const d = readDigest({ rows, decimals: rows.map((r, i) => (i === 6 ? [null, 1, 0, null, 2] : [])) });
  assert.equal(d.title, 'Teachers, by control: Selected years, 1990 through 2030');
  assert.equal(d.note, '[In thousands]');
  assert.deepEqual(d.columns.map(c => [c.number, c.j, c.path.join(' > ')]), [['2', 1, 'Teachers > Public'], ['3', 2, 'Teachers > Private'], ['4', 4, 'Ratio > Total']]);
  assert.deepEqual(d.body.map(b => b.path.join(' > ')), ['All schools > 1990', 'All schools > Fall 2029']);
  assert.deepEqual([...d.body[0].values], [['2', '2398.1'], ['3', '353'], ['4', '17.21']]);
  assert.deepEqual(d.body[1].notes, ['1']);
  assert.equal(d.footnotes.get('1'), 'Projected.');
});

test('digestYear dates school years, falls and plain years', () => {
  assert.deepEqual(digestYear('2019-20'), { year: 2019, date: '2019-07-01' });
  assert.deepEqual(digestYear('1899-1900'), { year: 1899, date: '1899-07-01' });
  assert.deepEqual(digestYear('Fall 2019'), { year: 2019, date: '2019-10-01' });
  assert.deepEqual(digestYear('1980', 'fall'), { year: 1980, date: '1980-10-01' });
  assert.equal(digestYear('Total'), null);
});

test('digestValue reads numbers and leaves symbols out', () => {
  assert.equal(digestValue('1,286.0409999999999'), '1286.041');
  assert.equal(digestValue('27.4331712597', 1), '27.4');
  for (const s of ['---', '†', '‡', '#', '(1.5)']) assert.equal(digestValue(s), null);
});
