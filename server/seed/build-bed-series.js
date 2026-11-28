#!/usr/bin/env node
/**
 * BLS's Business Employment Dynamics (the bd file) → server/seed/data/bed-series.json (lib/bed-series.js reads it): the
 * series behind the Statistical Abstract's tables 635 and 636 — gross job gains (from expanding and opening
 * establishments) and gross job losses (from contracting and closing ones), as levels and rates, private sector, all
 * size classes, quarterly from 1992. For the nation by supersector, seasonally adjusted and not; for each state and
 * Puerto Rico, all private industries, seasonally adjusted. The Virgin Islands (no GovGraph place), establishment counts,
 * births and deaths, size classes and BLS's annual (year to March) series are left on disk.
 *
 * Usage: node server/seed/build-bed-series.js [--dry-run]   (after fetch-downloads.js has the bd survey)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DATA_DIR } from '../lib/data-dir.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'bed-series.json');
const DIR = path.join(DATA_DIR, 'download.bls.gov', 'pub', 'time.series', 'bd');
const read = name => {
  const [head, ...lines] = fs.readFileSync(path.join(DIR, `bd.${name}`), 'utf8').split(/\r?\n/).filter(Boolean);
  const cols = head.split('\t').map(c => c.trim());
  return lines.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
};
// Total private and BLS's supersectors (the six-digit codes below 300000); detailed industries are left on disk.
const INDUSTRIES = new Set(read('industry').map(r => r.industry_code).filter(c => Number(c) < 300000));
const CLASSES = new Set(['01', '02', '03', '04', '05', '06']);
const series = read('series').filter(r => r.msa_code === '00000' && r.county_code === '000' && r.dataelement_code === '1'
  && r.sizeclass_code === '00' && r.periodicity_code === 'Q' && CLASSES.has(r.dataclass_code)
  && ((r.state_code === '00' && INDUSTRIES.has(r.industry_code))
    || (r.state_code !== '00' && r.state_code !== '78' && r.industry_code === '000000' && r.seasonal === 'S')))
  .map(r => ({ id: r.series_id, state: r.state_code === '00' ? null : r.state_code, industry: r.industry_code, flow: r.dataclass_code,
    level: r.ratelevel_code === 'L', seasonal: r.seasonal, title: r.series_title, begin: Number(r.begin_year), end: Number(r.end_year) }));
const industries = Object.fromEntries(read('industry').filter(r => INDUSTRIES.has(r.industry_code)).map(r => [r.industry_code, r.industry_name]));
console.log(`${series.length} series (${series.filter(s => s.state).length} by state)`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-bed-series.js from BLS\'s bd survey files in the data folder; never edited by hand.';
  fs.writeFileSync(OUT, `{\n "about": ${JSON.stringify(about)},\n "industries": ${JSON.stringify(industries)},\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
