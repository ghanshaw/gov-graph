#!/usr/bin/env node
/**
 * The Statistical Abstract's Current Employment Statistics tables (seed/data/ces-tables.json, hand-kept) → BLS's ce
 * (national) and sm (state) series that print their rows → server/seed/data/ces-series.json (lib/ces-series.js reads
 * it), so the series list never depends on the data folder.
 *
 * For each table, every industry crossed with every data type is one or two series (seasonally adjusted and not, as
 * BLS prints them); a state table takes each state's statewide series (DC and Puerto Rico included). Rows with no
 * series are listed. Industry names and their nesting (ce.industry's display levels, in its order) are kept for labels.
 *
 * Usage: node server/seed/build-ces-series.js [--dry-run] [--misses]   (after fetch-downloads.js has ce and sm)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DATA_DIR } from '../lib/data-dir.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'ces-series.json');
const SPEC = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'ces-tables.json'), 'utf8')).tables;
const DIR = file => path.join(DATA_DIR, 'download.bls.gov', 'pub', 'time.series', file);
const read = (file, name) => {
  const [head, ...lines] = fs.readFileSync(path.join(DIR(file), `${file}.${name}`), 'utf8').split(/\r?\n/).filter(Boolean);
  const cols = head.split('\t').map(c => c.trim());
  return lines.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
};

// National: by industry and data type. States: statewide (area 00000), by state, industry and data type.
const ce = new Map();
for (const r of read('ce', 'series')) {
  const key = `${r.industry_code}|${r.data_type_code}`;
  if (!ce.has(key)) ce.set(key, []);
  ce.get(key).push(r);
}
const STATES = new Set(read('sm', 'state').map(r => r.state_code).filter(c => !['00', '78', '99'].includes(c)));
const sm = new Map();
for (const r of read('sm', 'series')) {
  if (r.area_code !== '00000' || !STATES.has(r.state_code)) continue;
  const key = `${r.industry_code}|${r.data_type_code}`;
  if (!sm.has(key)) sm.set(key, []);
  sm.get(key).push(r);
}

const found = new Map();
const misses = [];
for (const [table, t] of Object.entries(SPEC)) {
  for (const industry of t.industries) {
    for (const datatype of t.datatypes) {
      const list = (t.file === 'ce' ? ce : sm).get(`${industry}|${datatype}`) ?? [];
      if (!list.length) { misses.push(`${table}: ${industry} × ${datatype}`); continue; }
      for (const r of list) {
        if (!found.has(r.series_id)) {
          found.set(r.series_id, { id: r.series_id, file: t.file, industry, datatype, ...(t.file === 'sm' ? { state: r.state_code } : {}),
            seasonal: r.seasonal, begin: Number(r.begin_year), end: Number(r.end_year), tables: [] });
        }
        if (!found.get(r.series_id).tables.includes(table)) found.get(r.series_id).tables.push(table);
      }
    }
  }
}
// A state table's national counterparts (the same industry and data type for the nation) are taken too: state series
// are places of their national series.
for (const [table, t] of Object.entries(SPEC)) {
  if (t.file !== 'sm') continue;
  for (const industry of t.industries) {
    for (const datatype of t.datatypes) {
      for (const r of ce.get(`${industry}|${datatype}`) ?? []) {
        if (!found.has(r.series_id)) found.set(r.series_id, { id: r.series_id, file: 'ce', industry, datatype, seasonal: r.seasonal, begin: Number(r.begin_year), end: Number(r.end_year), tables: [] });
        if (!found.get(r.series_id).tables.includes(table)) found.get(r.series_id).tables.push(table);
      }
    }
  }
}
// Industry names and parents (the nearest industry above at a lower display level), for every industry used.
const industries = {};
const stack = [];
for (const r of read('ce', 'industry')) {
  const level = Number(r.display_level);
  stack.length = level;
  stack[level] = r.industry_code;
  industries[r.industry_code] = { name: r.industry_name, naics: r.naics_code, parent: level > 0 ? stack.slice(0, level).filter(Boolean).at(-1) ?? null : null };
}
const used = new Set([...found.values()].map(s => s.industry));
const kept = {};
for (const code of used) {
  // Keep the chain up to the top, so a used industry's parent is always described.
  for (let c = code; c && !kept[c]; c = industries[c]?.parent) kept[c] = industries[c];
}
const datatypes = Object.fromEntries(read('ce', 'datatype').map(r => [r.data_type_code, r.data_type_text]));
const states = Object.fromEntries(read('sm', 'state').filter(r => STATES.has(r.state_code)).map(r => [r.state_code, r.state_name]));

const series = [...found.values()];
console.log(`${series.length} series (ce ${series.filter(s => s.file === 'ce').length}, sm ${series.filter(s => s.file === 'sm').length}); ${misses.length} industries × data types with no series`);
if (misses.length) console.log(`  ${(process.argv.includes('--misses') ? misses : misses.slice(0, 20)).join('\n  ')}${!process.argv.includes('--misses') && misses.length > 20 ? `\n  … ${misses.length - 20} more (--misses)` : ''}`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-ces-series.js from ces-tables.json and BLS\'s ce and sm survey files in the data folder; never edited by hand.';
  fs.writeFileSync(OUT, `{\n "about": ${JSON.stringify(about)},\n "datatypes": ${JSON.stringify(datatypes)},\n "states": ${JSON.stringify(states)},\n "industries": {\n${Object.entries(kept).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n },\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
