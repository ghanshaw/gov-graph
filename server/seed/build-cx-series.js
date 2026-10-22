#!/usr/bin/env node
/**
 * The Statistical Abstract's Consumer Expenditure Survey tables (seed/data/cx-tables.json, hand-kept) → BLS's cx series
 * that print their rows → server/seed/data/cx-series.json (lib/cx-series.js reads it), so the series list never depends
 * on the data folder.
 *
 * For each table, every row (an item) crossed with every household group is one series: the cx series of that item,
 * demographics and characteristics code, means only (process M). Rows with no series are listed. An item's parent is
 * the row above it one level up, from the first row list that names it (table 684's first).
 *
 * Usage: node server/seed/build-cx-series.js [--dry-run]   (after fetch-downloads.js has the cx survey)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DATA_DIR } from '../lib/data-dir.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'cx-series.json');
const SPEC = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'cx-tables.json'), 'utf8'));
const DIR = path.join(DATA_DIR, 'download.bls.gov', 'pub', 'time.series', 'cx');

const read = name => {
  const [head, ...lines] = fs.readFileSync(path.join(DIR, name), 'utf8').split(/\r?\n/).filter(Boolean);
  const cols = head.split('\t').map(c => c.trim());
  return lines.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
};
const index = new Map(read('cx.series').filter(r => r.process_code === 'M').map(r => [`${r.item_code}|${r.demographics_code}|${r.characteristics_code}`, r]));
const itemText = new Map(read('cx.item').map(r => [r.item_code, r.item_text]));

// Items: text as BLS prints it, and parent from the row lists.
const items = {};
for (const [list, rows] of Object.entries(SPEC.rows)) {
  const stack = [];
  for (const [depth, code] of rows) {
    stack.length = depth;
    stack[depth] = code;
    if (!items[code]) items[code] = { text: itemText.get(code) ?? null, parent: depth > 0 ? stack[depth - 1] ?? null : null, list };
    if (!items[code].text) throw new Error(`cx: no item ${code} in cx.item`);
  }
}

const found = new Map();
const misses = [];
for (const [table, { rows, groups }] of Object.entries(SPEC.tables)) {
  for (const [, item] of SPEC.rows[rows]) {
    for (const group of groups) {
      const [demo, char] = SPEC.groups[group];
      const r = index.get(`${item}|${demo}|${char}`);
      if (!r) { misses.push(`${table}: ${item} × ${group}`); continue; }
      if (!found.has(r.series_id)) found.set(r.series_id, { id: r.series_id, item, group, title: r.series_title, begin: Number(r.begin_year), end: Number(r.end_year), tables: [] });
      const s = found.get(r.series_id);
      if (!s.tables.includes(table)) s.tables.push(table);
    }
  }
}
const series = [...found.values()];
console.log(`${series.length} series, ${Object.keys(items).length} items; ${misses.length} rows with no series`);
if (misses.length) console.log(`  ${misses.slice(0, 40).join('\n  ')}${misses.length > 40 ? `\n  … ${misses.length - 40} more` : ''}`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-cx-series.js from cx-tables.json and BLS\'s cx survey files in the data folder; never edited by hand.';
  fs.writeFileSync(OUT, `{\n "about": ${JSON.stringify(about)},\n "items": {\n${Object.entries(items).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n },\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
