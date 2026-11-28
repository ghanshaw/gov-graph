import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { basicAuth } from '../auth.js';

const saved = { password: process.env.SITE_PASSWORD, username: process.env.SITE_USERNAME };

beforeEach(() => {
  delete process.env.SITE_PASSWORD;
  delete process.env.SITE_USERNAME;
});

afterEach(() => {
  for (const [key, value] of [['SITE_PASSWORD', saved.password], ['SITE_USERNAME', saved.username]]) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const basic = (user, password) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

// Runs the middleware against a fake request; reports whether next() was called and what was sent.
function run({ path = '/', authorization } = {}) {
  const req = { path, headers: authorization === undefined ? {} : { authorization } };
  const result = { nexted: false, status: null, headers: {}, body: null };
  const res = {
    set(name, value) { result.headers[name] = value; return this; },
    status(code) { result.status = code; return this; },
    send(body) { result.body = body; return this; },
  };
  basicAuth(req, res, () => { result.nexted = true; });
  return result;
}

const CHALLENGE = 'Basic realm="govgraph", charset="UTF-8"';

function assertRejected(result) {
  assert.equal(result.nexted, false);
  assert.equal(result.status, 401);
  assert.equal(result.headers['WWW-Authenticate'], CHALLENGE);
}

test('no password set: everything passes, with or without a header', () => {
  assert.equal(run().nexted, true);
  assert.equal(run({ authorization: basic('x', 'y') }).nexted, true);
});

test('empty password counts as not set', () => {
  process.env.SITE_PASSWORD = '';
  assert.equal(run().nexted, true);
});

test('missing header is rejected with a challenge', () => {
  process.env.SITE_PASSWORD = 's3cret';
  assertRejected(run());
});

test('a non-Basic scheme is rejected', () => {
  process.env.SITE_PASSWORD = 's3cret';
  assertRejected(run({ authorization: 'Bearer abc' }));
});

test('credentials without a colon are rejected', () => {
  process.env.SITE_PASSWORD = 's3cret';
  assertRejected(run({ authorization: `Basic ${Buffer.from('govgraph').toString('base64')}` }));
});

test('wrong user is rejected', () => {
  process.env.SITE_PASSWORD = 's3cret';
  assertRejected(run({ authorization: basic('someone', 's3cret') }));
});

test('wrong password is rejected, including one of a different length', () => {
  process.env.SITE_PASSWORD = 's3cret';
  assertRejected(run({ authorization: basic('govgraph', 'wrong') }));
  assertRejected(run({ authorization: basic('govgraph', 's3cret-and-more') }));
  assertRejected(run({ authorization: basic('govgraph', '') }));
});

test('right credentials pass, with the default username', () => {
  process.env.SITE_PASSWORD = 's3cret';
  assert.equal(run({ authorization: basic('govgraph', 's3cret') }).nexted, true);
});

test('SITE_USERNAME replaces the default username', () => {
  process.env.SITE_PASSWORD = 's3cret';
  process.env.SITE_USERNAME = 'friend';
  assert.equal(run({ authorization: basic('friend', 's3cret') }).nexted, true);
  assertRejected(run({ authorization: basic('govgraph', 's3cret') }));
});

test('a password containing a colon is split on the first colon only', () => {
  process.env.SITE_PASSWORD = 'pa:ss:word';
  assert.equal(run({ authorization: basic('govgraph', 'pa:ss:word') }).nexted, true);
  assertRejected(run({ authorization: basic('govgraph', 'ss:word') }));
});

test('a non-ASCII password works', () => {
  process.env.SITE_PASSWORD = 'pässwörd✓';
  assert.equal(run({ authorization: basic('govgraph', 'pässwörd✓') }).nexted, true);
});

test('/health is open when a password is set', () => {
  process.env.SITE_PASSWORD = 's3cret';
  assert.equal(run({ path: '/health' }).nexted, true);
});

test('other paths stay closed when a password is set', () => {
  process.env.SITE_PASSWORD = 's3cret';
  for (const path of ['/', '/graphql', '/pdf/eo/13636', '/health/x', '/assets/index.js']) {
    assertRejected(run({ path }));
  }
});
