import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSearchQuery, normalizeQuery, isIdentifierLike, SCHEMES } from './search-query.js';

const kinds = q => parseSearchQuery(q).map(r => r.scheme);
const first = q => parseSearchQuery(q)[0];

test('words are not identifiers', () => {
  for (const q of ['', '   ', null, undefined, 'birthright citizenship', 'Affordable Care Act', 'act', 'executive order on tariffs', 'the 14th amendment']) {
    assert.deepEqual(parseSearchQuery(q), [], String(q));
  }
});

test('bills and laws are delegated to parseBillQuery', () => {
  assert.deepEqual(first('H.R. 1'), { scheme: 'bill', kind: 'bill', type: 'hr', number: '1' });
  assert.deepEqual(first('119-hr-1'), { scheme: 'bill', kind: 'bill', congress: 119, type: 'hr', number: '1' });
  assert.deepEqual(first('P.L. 119-21'), { scheme: 'law', kind: 'law', lawType: 'public', congress: 119, number: '21' });
  assert.deepEqual(first('Pub. L. No. 119-21'), { scheme: 'law', kind: 'law', lawType: 'public', congress: 119, number: '21' });
});

test('executive orders', () => {
  for (const q of ['EO 14160', 'E.O. 14160', 'eo14160', 'e.o.14160', 'Executive Order 14160', 'executive order no. 14160', 'Executive Order No. 14160', 'E.O. No. 14160']) {
    assert.deepEqual(first(q), { scheme: 'eo', number: '14160' }, q);
  }
  assert.deepEqual(first('EO 13526'), { scheme: 'eo', number: '13526' });
  assert.deepEqual(first('EO 9066'), { scheme: 'eo', number: '9066' });
  // "Executive Order" and a title are words, not an identifier.
  assert.deepEqual(parseSearchQuery('Executive Order on tariffs'), []);
});

test('a bare number is an executive order, and is ranked below a labelled one', () => {
  assert.deepEqual(first('14160'), { scheme: 'eo', number: '14160', bare: true });
  // Too short to be an order number worth reading (orders from 1 to 5 digits exist; "1" is not a search).
  assert.deepEqual(parseSearchQuery('1'), []);
  assert.deepEqual(parseSearchQuery('12'), []);
  assert.equal(first('14160').bare, true);
  assert.equal(first('EO 14160').bare, undefined);
});

test('Supreme Court dockets', () => {
  assert.deepEqual(first('25-332'), { scheme: 'docket', slug: '25-332' });
  assert.deepEqual(first('No. 25-332'), { scheme: 'docket', slug: '25-332' });
  assert.deepEqual(first('no 25-332'), { scheme: 'docket', slug: '25-332' });
  assert.deepEqual(first('24a884'), { scheme: 'docket', slug: '24a884' });
  assert.deepEqual(first('24A884'), { scheme: 'docket', slug: '24a884' });
  assert.deepEqual(first('No. 24A884'), { scheme: 'docket', slug: '24a884' });
  assert.deepEqual(first('145-orig'), { scheme: 'docket', slug: '145-orig' });
  assert.deepEqual(first('No. 145, Orig.'), { scheme: 'docket', slug: '145-orig' });
  assert.deepEqual(first('145 original'), { scheme: 'docket', slug: '145-orig' });
  assert.deepEqual(first('25–332'), { scheme: 'docket', slug: '25-332' }, 'en dash');
});

test('U.S. Code sections', () => {
  const s = (title, section) => ({ scheme: 'usc', title, section });
  assert.deepEqual(first('42 U.S.C. 1983'), s('42', '1983'));
  assert.deepEqual(first('42 USC 1983'), s('42', '1983'));
  assert.deepEqual(first('42 u.s.c. § 1983'), s('42', '1983'));
  assert.deepEqual(first('42 U.S.C. §1983'), s('42', '1983'));
  assert.deepEqual(first('42 U.S.C.§1983'), s('42', '1983'));
  assert.deepEqual(first('10 USC 1074c'), s('10', '1074c'));
  assert.deepEqual(first('10 USC 1074C'), s('10', '1074c'));
  assert.deepEqual(first('8 U.S. Code 1401'), s('8', '1401'));
  assert.deepEqual(first('8 U.S. Code § 1401'), s('8', '1401'));
  assert.deepEqual(first('Title 8 Section 1401'), s('8', '1401'));
  assert.deepEqual(first('5a USC 101'), s('5a', '101'));
  // Hyphens and en dashes: the address uses a hyphen (usc.js sectionSlug).
  assert.deepEqual(first('42 U.S.C. § 300h-6'), s('42', '300h-6'));
  assert.deepEqual(first('42 U.S.C. § 300h–6'), s('42', '300h-6'));
  assert.deepEqual(first('42 U.S.C. § 300h—6'), s('42', '300h-6'));
  // A subsection is not part of the section: it is kept for later, not matched.
  assert.deepEqual(first('42 U.S.C. 1983(a)'), s('42', '1983'));
  assert.deepEqual(first('42 U.S.C. § 1983(a)(1)'), s('42', '1983'));
  // Title alone is not a section.
  assert.deepEqual(parseSearchQuery('42 U.S.C.'), []);
});

test('Federal Register document numbers', () => {
  assert.deepEqual(first('2025-01234'), { scheme: 'fr', number: '2025-01234' });
  assert.deepEqual(first('FR Doc. 2025-01234'), { scheme: 'fr', number: '2025-01234' });
  assert.deepEqual(first('FR Doc 2025-01234'), { scheme: 'fr', number: '2025-01234' });
  assert.deepEqual(first('2025–01234'), { scheme: 'fr', number: '2025-01234' }, 'en dash');
  // Older shapes stored as source_id: two-digit year, an E or C prefix.
  assert.deepEqual(first('E9-12345'), { scheme: 'fr', number: 'E9-12345' });
  assert.deepEqual(first('e9-12345'), { scheme: 'fr', number: 'E9-12345' });
  assert.deepEqual(first('C1-2025-01234'), { scheme: 'fr', number: 'C1-2025-01234' });
  assert.deepEqual(first('2016-12345'), { scheme: 'fr', number: '2016-12345' });
});

test('ambiguity: every plausible reading, best first', () => {
  // 25-332 is a Supreme Court docket; it is also shaped like a Federal Register number from
  // 2025 with a short serial, and like a Public Law 25-332 (no such law: the 25th Congress ended 1839).
  const r = parseSearchQuery('25-332');
  assert.deepEqual(r.map(x => x.scheme), ['docket', 'fr']);
  assert.deepEqual(r[0], { scheme: 'docket', slug: '25-332' });
  assert.deepEqual(r[1], { scheme: 'fr', number: '25-332' });

  // 24-1234: a four-digit docket serial and a Federal Register number of 2024, serial 1234.
  assert.deepEqual(kinds('24-1234'), ['docket', 'fr']);

  // A bare number is read as an executive order; only that.
  assert.deepEqual(kinds('14160'), ['eo']);

  // 2025-01234 is a Federal Register number; a docket is two digits, so it is not read as one.
  assert.deepEqual(kinds('2025-01234'), ['fr']);

  // "119-21" bare is the shape of a law number but not named as one: not read as a law.
  assert.ok(!kinds('119-21').includes('law'));
  // Labelled, it is one.
  assert.deepEqual(kinds('P.L. 119-21'), ['law']);
});

test('a docket with a letter is not a bare number', () => {
  assert.deepEqual(kinds('24a884'), ['docket']);
  assert.deepEqual(kinds('145-orig'), ['docket']);
});

test('the registry has one entry per scheme', () => {
  const names = SCHEMES.map(s => s.scheme);
  assert.equal(new Set(names).size, names.length);
  for (const s of SCHEMES) {
    assert.equal(typeof s.scheme, 'string');
    assert.equal(typeof s.parse, 'function');
  }
  assert.deepEqual(names.sort(), ['bill', 'docket', 'eo', 'fr', 'law', 'usc']);
});

test('normalizeQuery: spaces, dashes, case, accents, quotes', () => {
  assert.equal(normalizeQuery('  Affordable   Care\tAct  '), 'Affordable Care Act');
  assert.equal(normalizeQuery('25–332'), '25-332');
  assert.equal(normalizeQuery('25—332'), '25-332');
  assert.equal(normalizeQuery('“birthright citizenship”'), '"birthright citizenship"');
  assert.equal(normalizeQuery('Mel’s'), "Mel's");
  assert.equal(normalizeQuery(null), '');
  assert.equal(normalizeQuery(undefined), '');
});

test('isIdentifierLike: a search with digits and no real words', () => {
  assert.equal(isIdentifierLike('25-332'), true);
  assert.equal(isIdentifierLike('EO 14160'), true);
  assert.equal(isIdentifierLike('H.R. 1'), true);
  assert.equal(isIdentifierLike('birthright citizenship'), false);
  assert.equal(isIdentifierLike('Affordable Care Act'), false);
  assert.equal(isIdentifierLike(''), false);
});
