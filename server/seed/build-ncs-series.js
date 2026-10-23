#!/usr/bin/env node
/**
 * The Statistical Abstract's National Compensation Survey tables (seed/data/ncs-tables.json, hand-kept) → BLS's ci, cm
 * and nb series that print their rows → server/seed/data/ncs-series.json (lib/ncs-series.js reads it), so the series
 * list never depends on the data folder.
 *
 * For each table, every row crossed with every cell (owner and worker group) is one or two series: those whose codes
 * match, with industry, occupation and subcell "all" unless the group names them, and the whole nation (area 99999).
 * Where BLS prints a series seasonally adjusted and not, both are kept. Rows with no series are listed. The code texts
 * (what each code means, as BLS prints it) are kept with the series, for names and labels.
 *
 * Usage: node server/seed/build-ncs-series.js [--dry-run] [--misses]   (after fetch-downloads.js has ci, cm and nb)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DATA_DIR } from '../lib/data-dir.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'ncs-series.json');
const SPEC = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'ncs-tables.json'), 'utf8'));
const DIR = survey => path.join(DATA_DIR, 'download.bls.gov', 'pub', 'time.series', survey);

const read = (survey, name) => {
  const [head, ...lines] = fs.readFileSync(path.join(DIR(survey), `${survey}.${name}`), 'utf8').split(/\r?\n/).filter(Boolean);
  const cols = head.split('\t').map(c => c.trim().replace(/_code$/, ''));
  return lines.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
};
// The codes that say what a series is, per survey (ownership is nb's name for owner).
const KEYS = { ci: ['owner', 'industry', 'occupation', 'subcell', 'area', 'periodicity', 'estimate'],
  cm: ['owner', 'industry', 'occupation', 'subcell', 'area', 'datatype', 'estimate'],
  nb: ['owner', 'industry', 'occupation', 'subcell', 'datatype', 'estimate', 'provision'] };
const DEFAULTS = { industry: '000000', occupation: '000000', subcell: '00', area: '99999' };

const found = new Map();
const misses = [];
const indexes = {};
for (const [table, { survey, rows, cells }] of Object.entries(SPEC.tables)) {
  if (!indexes[survey]) {
    const index = new Map();
    for (const r of read(survey, 'series')) {
      if (survey === 'nb') r.owner = r.ownership;
      const key = KEYS[survey].map(k => r[k]).join('|');
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(r);
    }
    indexes[survey] = index;
  }
  for (const row of rows) {
    for (const { owner, group } of cells) {
      const codes = { ...DEFAULTS, owner, ...(group === 'all' ? {} : SPEC.groups[group]), ...row };
      const list = indexes[survey].get(KEYS[survey].map(k => codes[k]).join('|')) ?? [];
      if (!list.length) { misses.push(`${table}: ${JSON.stringify(row)} × ${owner} ${group}`); continue; }
      for (const r of list) {
        if (!found.has(r.series_id)) {
          found.set(r.series_id, { id: r.series_id, survey, owner, group, row, seasonal: r.seasonal, title: r.series_title,
            begin: Number(r.begin_year), end: Number(r.end_year), periods: r.begin_period[0], tables: [] });
        }
        const s = found.get(r.series_id);
        if (!s.tables.includes(table)) s.tables.push(table);
      }
    }
  }
}
// What each code says, as BLS prints it.
const texts = {};
for (const [survey, names] of Object.entries({ ci: ['estimate', 'periodicity'], cm: ['estimate', 'datatype'], nb: ['estimate', 'datatype', 'provision'] })) {
  for (const name of names) {
    const col = `${name}_text`;
    texts[`${survey}.${name}`] = Object.fromEntries(read(survey, name).map(r => [r[name], r[col]]));
  }
}
const series = [...found.values()];
const bySurvey = Object.entries(Object.groupBy(series, s => s.survey)).map(([k, l]) => `${k} ${l.length}`).join(', ');
console.log(`${series.length} series (${bySurvey}); ${misses.length} rows × groups with no series`);
if (misses.length && process.argv.includes('--misses')) console.log(`  ${misses.join('\n  ')}`);
else if (misses.length) console.log(`  ${misses.slice(0, 15).join('\n  ')}${misses.length > 15 ? `\n  … ${misses.length - 15} more (--misses)` : ''}`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-ncs-series.js from ncs-tables.json and BLS\'s ci, cm and nb survey files in the data folder; never edited by hand.';
  const used = new Set(series.flatMap(s => Object.entries(s.row).map(([k, v]) => `${s.survey}.${k}|${v}`)));
  const kept = Object.fromEntries(Object.entries(texts).map(([k, m]) => [k, Object.fromEntries(Object.entries(m).filter(([c]) => used.has(`${k}|${c}`)))]));
  fs.writeFileSync(OUT, `{\n "about": ${JSON.stringify(about)},\n "texts": ${JSON.stringify(kept)},\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
