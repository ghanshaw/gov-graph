import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSearchable, compileSynonyms, expandQuery, MIN_WORD_CHARS } from './search-text.js';

const FILE = {
  synonyms: [
    { terms: ['Obamacare', 'ObamaCare'], means: ['Patient Protection and Affordable Care Act', 'Affordable Care Act'] },
    { terms: ['ACA'], means: ['Affordable Care Act'] },
  ],
};
const rules = compileSynonyms(FILE);

test('what is worth searching', () => {
  assert.equal(MIN_WORD_CHARS, 3);
  for (const q of ['act', 'ACA', 'tax', 'birthright citizenship', 'H.R. 1', 'EO 14160', 'été']) assert.equal(isSearchable(q), true, q);
  for (const q of ['', '  ', null, undefined, 'a', 'ab', 'a b', '12', '1.2', '---', '§ 1', '123']) assert.equal(isSearchable(q), false, String(q));
});

test('a synonym adds alternatives and keeps the search as typed first', () => {
  assert.deepEqual(expandQuery('Obamacare', rules), ['Obamacare', 'Patient Protection and Affordable Care Act', 'Affordable Care Act']);
  assert.deepEqual(expandQuery('obamacare', rules)[0], 'obamacare');
  assert.deepEqual(expandQuery('ACA', rules), ['ACA', 'Affordable Care Act']);
});

test('the term is replaced inside a longer search', () => {
  assert.deepEqual(expandQuery('repeal obamacare', rules), [
    'repeal obamacare', 'repeal Patient Protection and Affordable Care Act', 'repeal Affordable Care Act']);
});

test('only whole words: ACA is not found inside another word', () => {
  assert.deepEqual(expandQuery('academic', rules), ['academic']);
  assert.deepEqual(expandQuery('vacation', rules), ['vacation']);
  assert.deepEqual(expandQuery('ACA-related', rules), ['ACA-related', 'Affordable Care Act-related']);
});

test('no synonym, or no rules, leaves the search alone', () => {
  assert.deepEqual(expandQuery('birthright citizenship', rules), ['birthright citizenship']);
  assert.deepEqual(expandQuery('Obamacare', []), ['Obamacare']);
  assert.deepEqual(expandQuery('Obamacare', compileSynonyms({})), ['Obamacare']);
  assert.deepEqual(expandQuery('Obamacare', compileSynonyms(null)), ['Obamacare']);
});

test('terms with punctuation are matched literally', () => {
  const r = compileSynonyms({ synonyms: [{ terms: ['D.C.'], means: ['District of Columbia'] }] });
  assert.deepEqual(expandQuery('D.C. statehood', r), ['D.C. statehood', 'District of Columbia statehood']);
  assert.deepEqual(expandQuery('DXC', r), ['DXC']);
});
