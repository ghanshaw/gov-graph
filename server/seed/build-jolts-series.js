#!/usr/bin/env node
/**
 * BLS's Job Openings and Labor Turnover Survey (the jt file) → server/seed/data/jolts-series.json (lib/jolts-series.js
 * reads it): the series printing the Statistical Abstract's tables 637 and 638 — hires, total separations, quits,
 * layoffs and discharges and other separations, as levels and rates, seasonally adjusted and not, for the nation by the
 * tables' industries and for the four census regions (all industries). All size classes, monthly from December 2000.
 *
 * Usage: node server/seed/build-jolts-series.js [--dry-run]   (after fetch-downloads.js has the jt survey)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DATA_DIR } from '../lib/data-dir.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'jolts-series.json');
const DIR = path.join(DATA_DIR, 'download.bls.gov', 'pub', 'time.series', 'jt');
const read = name => {
  const [head, ...lines] = fs.readFileSync(path.join(DIR, `jt.${name}`), 'utf8').split(/\r?\n/).filter(Boolean);
  const cols = head.split('\t').map(c => c.trim());
  return lines.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
};
// The tables' rows: every industry they print (state and local government's two parts are not printed).
const INDUSTRIES = new Set(read('industry').map(r => r.industry_code).filter(c => !['923000', '929000'].includes(c)));
const ELEMENTS = new Set(['HI', 'TS', 'QU', 'LD', 'OS']);
const REGIONS = new Set(['NE', 'SO', 'MW', 'WE']);
const series = read('series').filter(r => r.area_code === '00000' && r.sizeclass_code === '00' && ELEMENTS.has(r.dataelement_code)
  && ((r.state_code === '00' && INDUSTRIES.has(r.industry_code)) || (REGIONS.has(r.state_code) && r.industry_code === '000000')))
  .map(r => ({ id: r.series_id, industry: r.industry_code, region: r.state_code === '00' ? null : r.state_code, element: r.dataelement_code,
    level: r.ratelevel_code === 'L', seasonal: r.seasonal, begin: Number(r.begin_year), end: Number(r.end_year) }));
const industries = Object.fromEntries(read('industry').filter(r => INDUSTRIES.has(r.industry_code)).map(r => [r.industry_code, r.industry_text]));
console.log(`${series.length} series (${series.filter(s => s.region).length} regional)`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-jolts-series.js from BLS\'s jt survey files in the data folder; never edited by hand.';
  fs.writeFileSync(OUT, `{\n "about": ${JSON.stringify(about)},\n "industries": ${JSON.stringify(industries)},\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
