#!/usr/bin/env node
/**
 * Download the list (Phase 5b): every file measured into server/seed/data/download-sizes.json by size-downloads.js
 * (run that first; it lists the folders, pages and catalogs in downloads.json) is saved into the data folder at the
 * publisher's path (lib/data-dir.js, mirrorFile) and logged with recordFetch. An entry with a `key` is requested with
 * that API key from server/.env and logged without it; a `signed` one through the short-lived address its URL gives.
 * Files that failed to measure are left out, unless --retry: then they are tried again (a site may have answered the
 * sizer with an error or challenge page), and each one that now comes back as a file is saved and marked measured in
 * download-sizes.json. A file already on disk is kept unless --refresh. Nothing is loaded.
 *
 * Requests go through lib/polite-fetch.js (2 at a time per host, 500 ms apart, backing off on 429 and 503), at most
 * 6 downloads at once in all. An HTML answer where a file was expected is refused, never saved. The run stops
 * starting downloads when the disk would drop below --min-free GB (default 8).
 *
 * Usage:
 *   node --env-file=server/.env server/seed/fetch-downloads.js [--program slug,slug] [--retry] [--refresh] [--dry-run] [--min-free 8]
 */

import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { readDownloads, readSizes, plannedFiles, keyed, resolveSigned, ARCHIVED, SIZES_FILE } from '../lib/downloads.js';
import { DATA_DIR, recordFetch } from '../lib/data-dir.js';
import { polite, headersFor, htmlExpected } from '../lib/polite-fetch.js';

const arg = name => {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1];
};
const ONLY = arg('--program')?.split(',');
const REFRESH = process.argv.includes('--refresh');
const RETRY = process.argv.includes('--retry');
const DRY = process.argv.includes('--dry-run');
const MIN_FREE = Number(arg('--min-free') ?? 8) * 1e9;
const AT_ONCE = 6;

const downloads = readDownloads();
const sizes = readSizes();

const todo = plannedFiles(downloads, sizes)
  .filter(f => (RETRY || f.status < 400) && downloads.programs[f.program]?.files && (!ONLY || ONLY.includes(f.program)))
  .map(f => ({ url: f.url, program: f.program, bytes: f.bytes ?? 0, name: f.name, key: f.key, signed: f.signed, file: f.file }));

const taken = new Map();
for (const t of todo) {
  if (taken.has(t.file)) throw new Error(`${t.url} and ${taken.get(t.file)} would both be saved as ${t.file}; give one a name`);
  taken.set(t.file, t.url);
}

const gb = n => `${(n / 1e9).toFixed(2)} GB`;
const mb = n => `${(n / 1e6).toFixed(1)} MB`;
const free = () => { const s = fs.statfsSync(DATA_DIR); return s.bavail * s.bsize; };

const waiting = todo.filter(t => REFRESH || !fs.existsSync(t.file));
const expected = waiting.reduce((s, t) => s + t.bytes, 0);
console.log(`${todo.length} files, ${todo.length - waiting.length} already on disk; ${waiting.length} to fetch, ${gb(expected)} measured`
  + ` (${waiting.filter(t => !t.bytes).length} of unknown size); ${gb(free())} free in ${DATA_DIR}`);
if (DRY) process.exit(0);

// At most AT_ONCE downloads in all, taken inside each host's turn so a busy host does not hold the others up.
let running = 0;
const queue = [];
const slot = async () => { while (running >= AT_ONCE) await new Promise(r => queue.push(r)); running++; };
const release = () => { running--; queue.shift()?.(); };

let done = 0, saved = 0, savedBytes = 0, stopped = false, inFlight = 0;
const failures = [];

async function download(t) {
  if (stopped) return { status: 'stopped' };
  // Counting what downloads already started will still write.
  if (free() - inFlight - t.bytes < MIN_FREE) {
    stopped = true;
    console.log(`STOP: ${gb(free())} free, under the ${gb(MIN_FREE)} floor; files not started are left for the next run`);
    return { status: 'stopped' };
  }
  await slot();
  inFlight += t.bytes;
  const part = `${t.file}.part`;
  try {
    const get = u => fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(3 * 3600e3), headers: headersFor(t.url) });
    const resolved = await resolveSigned(keyed(t.url, t.key), t.signed, get);
    if (!resolved.url) return { status: resolved.status };
    const res = await get(resolved.url);
    if (!res.ok) { res.body?.cancel().catch(() => {}); return { status: res.status }; }
    if (/text\/html/i.test(res.headers.get('content-type') ?? '') && !htmlExpected(t.url, t.name)) {
      res.body?.cancel().catch(() => {});
      return { status: 'html' };
    }
    fs.mkdirSync(path.dirname(t.file), { recursive: true });
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(part));
    fs.renameSync(part, t.file);
    const archived = t.url.match(ARCHIVED);
    recordFetch(t.file, archived ? archived[1] : t.url, { archive: archived ? t.url : null });
    return { status: 200, bytes: fs.statSync(t.file).size };
  } catch (err) {
    fs.rmSync(part, { force: true });
    return { status: 0, error: err.cause?.code ?? err.message };
  } finally {
    inFlight -= t.bytes;
    release();
  }
}

await Promise.all(waiting.map(async t => {
  const r = await polite(t.url, () => download(t));
  done++;
  const at = `[${done}/${waiting.length}]`;
  if (r.status === 200) {
    saved++;
    savedBytes += r.bytes;
    console.log(`${at} ok ${mb(r.bytes)} ${path.relative(DATA_DIR, t.file)}`);
  } else if (r.status !== 'stopped') {
    failures.push({ ...t, ...r });
    console.log(`${at} FAILED ${r.status}${r.error ? ` ${r.error}` : ''} ${t.url}`);
  }
}));

// A retried file that came back is measured now; one that failed again keeps what it answered this time.
const today = new Date().toISOString().slice(0, 10);
const retried = todo.filter(t => fs.existsSync(t.file) && !(sizes.files[t.url].status < 400));
if (RETRY && (retried.length || failures.length)) {
  for (const t of retried) Object.assign(sizes.files[t.url], { status: 200, bytes: fs.statSync(t.file).size, checked: today });
  for (const f of failures) if (f.status !== 0) Object.assign(sizes.files[f.url], { status: f.status, checked: today });
  fs.writeFileSync(SIZES_FILE, `${JSON.stringify(sizes, null, 1)}\n`);
  console.log(`download-sizes.json: ${retried.length} retried files marked measured, ${failures.length} failures recorded`);
}

console.log(`\n${saved} saved (${gb(savedBytes)}), ${failures.length} failed, ${waiting.length - saved - failures.length} not started; ${gb(free())} free`);
for (const f of failures) console.log(`FAILED ${f.status}${f.error ? ` ${f.error}` : ''} ${f.program} ${f.url}`);
