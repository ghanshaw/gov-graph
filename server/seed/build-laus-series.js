#!/usr/bin/env node
/**
 * BLS's Local Area Unemployment Statistics, statewide (la.series, area type A) → server/seed/data/laus-series.json
 * (lib/laus-series.js reads it), so the series list never depends on the data folder: every state's (and DC's and
 * Puerto Rico's) unemployment rate, unemployment, employment, labor force, employment-population ratio, participation
 * rate and population, seasonally adjusted and not as BLS prints them.
 *
 * Usage: node server/seed/build-laus-series.js [--dry-run]   (after fetch-downloads.js has the la survey)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DATA_DIR } from '../lib/data-dir.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'laus-series.json');
const DIR = path.join(DATA_DIR, 'download.bls.gov', 'pub', 'time.series', 'la');
const [head, ...lines] = fs.readFileSync(path.join(DIR, 'la.series'), 'utf8').split(/\r?\n/).filter(Boolean);
const cols = head.split('\t').map(c => c.trim());
const series = lines.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])))
  .filter(r => r.area_type_code === 'A')
  .map(r => ({ id: r.series_id, state: r.area_code.slice(2, 4), measure: r.measure_code, seasonal: r.seasonal, title: r.series_title, begin: Number(r.begin_year), end: Number(r.end_year) }));
console.log(`${series.length} statewide series, ${new Set(series.map(s => s.state)).size} states and areas`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-laus-series.js from BLS\'s la.series (statewide series) in the data folder; never edited by hand.';
  fs.writeFileSync(OUT, `{\n "about": ${JSON.stringify(about)},\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
