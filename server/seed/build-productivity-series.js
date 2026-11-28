#!/usr/bin/env node
/**
 * BLS's Labor Productivity and Costs → server/seed/data/productivity-series.json (lib/productivity-series.js reads it):
 *  - the major sectors (the pr file; the Statistical Abstract's table 642): every index (2017 = 100) for business,
 *    nonfarm business, nonfinancial corporations and manufacturing (durable, nondurable), quarterly, seasonally adjusted;
 *  - detailed industries (the ip file; tables 641 and 1015): the industries the tables print, matched by NAICS code —
 *    labor productivity, real output, hours worked and unit labor costs for 641's, employment and hours for 1015's
 *    manufacturing industries — national, yearly indexes. Rows whose industry BLS no longer publishes are listed.
 *
 * Usage: node server/seed/build-productivity-series.js [--dry-run]   (after fetch-downloads.js has pr, ip and the Abstract's tables)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import XLSX from 'xlsx';
import { DATA_DIR } from '../lib/data-dir.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'productivity-series.json');
const BLS = path.join(DATA_DIR, 'download.bls.gov', 'pub', 'time.series');
const TABLES = path.join(DATA_DIR, 'www2.census.gov', 'library', 'publications', '2011', 'compendia', 'statab', '131ed', 'tables');
const read = (survey, name) => {
  const [head, ...lines] = fs.readFileSync(path.join(BLS, survey, `${survey}.${name}`), 'utf8').split(/\r?\n/).filter(Boolean);
  const cols = head.split('\t').map(c => c.trim());
  return lines.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
};

// Major sectors: the indexes (duration 3).
const sectors = read('pr', 'series').filter(r => r.duration_code === '3')
  .map(r => ({ id: r.series_id, sector: r.sector_code, class: r.class_code, measure: r.measure_code, seasonal: r.seasonal,
    ...(r.begin_period === 'Q05' ? { yearlyOnly: true } : {}), begin: Number(r.begin_year), end: Number(r.end_year) }));

// Detailed industries: each table's printed NAICS codes ("44-45" is BLS's "44,45").
const WANT = { 641: ['L00', 'T01', 'L01', 'U10'], 1015: ['W01', 'L01'] };
const ipSeries = read('ip', 'series').filter(r => r.area_code === '000000' && r.duration_code === '0');
const have = new Set(ipSeries.map(r => `${r.industry_code} ${r.measure_code}`));
const ipIndustries = read('ip', 'industry');
const byNaics = new Map();
for (const r of ipIndustries) byNaics.set(r.naics_code.replace(/-/g, ','), [...(byNaics.get(r.naics_code.replace(/-/g, ',')) ?? []), r]);
const picked = new Map(); // industry code → { naics, text, tables }
const unmatched = {};
for (const [table, measures] of Object.entries(WANT)) {
  const file = path.join(TABLES, `12s${table.padStart(4, '0')}.xls`);
  const book = XLSX.read(fs.readFileSync(file));
  const sheet = book.Sheets[book.SheetNames[0]];
  for (const row of XLSX.utils.sheet_to_json(sheet, { header: 1 })) {
    const code = String(row[1] ?? '').trim();
    if (!/^\d[\d,-]*$/.test(code)) continue; // not the header ("2007 NAICS code")
    const match = (byNaics.get(code.replace(/-/g, ',')) ?? []).find(r => measures.every(m => have.has(`${r.industry_code} ${m}`)));
    if (!match) { (unmatched[table] ??= []).push(`${code} ${String(row[0]).replace(/^\.+/, '').trim()}`); continue; }
    // label: the row as the table prints it (shorter than BLS's NAICS title), from the first table printing it.
    const p = picked.get(match.industry_code) ?? { naics: match.naics_code, text: match.industry_text, label: String(row[0]).replace(/^\.+/, '').replace(/[\s:]+$/, '').trim(), tables: [] };
    p.tables.push(Number(table));
    picked.set(match.industry_code, p);
  }
}
const industries = [...picked].map(([code, p]) => ({ code, ...p }));
const ip = ipSeries.filter(r => picked.has(r.industry_code) && picked.get(r.industry_code).tables.some(t => WANT[t].includes(r.measure_code)))
  .map(r => ({ id: r.series_id, industry: r.industry_code, measure: r.measure_code, tables: picked.get(r.industry_code).tables.filter(t => WANT[t].includes(r.measure_code)),
    begin: Number(r.begin_year), end: Number(r.end_year) }));
console.log(`${sectors.length} major-sector indexes; ${industries.length} industries, ${ip.length} industry series; not published: ${Object.entries(unmatched).map(([t, l]) => `${t}: ${l.length}`).join(', ')}`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-productivity-series.js from BLS\'s pr and ip survey files and the Abstract\'s tables 641 and 1015; never edited by hand.';
  const lines = list => list.map(s => `  ${JSON.stringify(s)}`).join(',\n');
  fs.writeFileSync(OUT, `{\n "about": ${JSON.stringify(about)},\n "unpublished": ${JSON.stringify(unmatched)},\n "industries": [\n${lines(industries)}\n ],\n "sectors": [\n${lines(sectors)}\n ],\n "ip": [\n${lines(ip)}\n ]\n}\n`);
}
