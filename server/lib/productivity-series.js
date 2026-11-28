// BLS's Labor Productivity and Costs, collected for the Statistical Abstract (Phase 5c, tables 641, 642 and 1015). The
// series list is server/seed/data/productivity-series.json (build-productivity-series.js).
//  - Major sectors (the pr file, table 642): business, nonfarm business, nonfinancial corporations and manufacturing
//    (durable, nondurable), every index BLS prints (2017 = 100), quarterly and seasonally adjusted, and yearly (BLS's
//    annual averages, period Q05 in the file).
//  - Detailed industries (the ip file, tables 641 and 1015): the industries the tables print, by NAICS code, as yearly
//    indexes: labor productivity, real output, hours worked and unit labor costs (641), employment and hours (1015).
//    The tables print percent changes and 2002-based indexes; these are BLS's current 2017-based indexes.
//
// Two measures: productivity and costs (major sectors: `lpc_measure`, `lpc_sector`) and industry productivity
// (`lpc_measure`, `lpc_industry`, nested by NAICS code).

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { titleCase } from './nipa-series.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data', 'productivity-series.json');
let cache = null;
const read = () => (cache ??= fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { industries: [], sectors: [], ip: [] });

const SECTORS_MEASURE = 'labor-force-employment-and-earnings/productivity/productivity-and-costs';
const INDUSTRY_MEASURE = 'labor-force-employment-and-earnings/productivity/industry-productivity';
export const PRODUCTIVITY_MEASURES = {
  [SECTORS_MEASURE]: { label: 'Productivity and costs', dims: ['lpc_measure', 'lpc_sector'] },
  [INDUSTRY_MEASURE]: { label: 'Industry productivity', dims: ['lpc_measure', 'lpc_industry'] },
};

// BLS's measure codes (pr's numbers, ip's letters) → [key, name].
const MEASURE = {
  '01': ['employment', 'Employment'], '02': ['average-weekly-hours', 'Average Weekly Hours'], '03': ['hours', 'Hours Worked'],
  '04': ['real-value-added-output', 'Real Value-Added Output'], '05': ['value-added-output', 'Value-Added Output'],
  '06': ['labor-compensation', 'Labor Compensation'], '08': ['nonlabor-payments', 'Nonlabor Payments'], '09': ['productivity', 'Labor Productivity'],
  '10': ['hourly-compensation', 'Hourly Compensation'], '11': ['unit-labor-costs', 'Unit Labor Costs'], '12': ['unit-nonlabor-costs', 'Unit Nonlabor Costs'],
  '13': ['unit-nonlabor-payments', 'Unit Nonlabor Payments'], '14': ['value-added-price-deflator', 'Output Price Deflator'],
  '15': ['real-hourly-compensation', 'Real Hourly Compensation'], '16': ['output-per-worker', 'Output per Worker'], '17': ['labor-share', 'Labor Share'],
  '18': ['profits', 'Profits'], '19': ['unit-profits', 'Unit Profits'], '20': ['unit-combined-input-costs', 'Unit Combined Input Costs'],
  '21': ['real-sectoral-output', 'Real Sectoral Output'], '22': ['sectoral-output-price-deflator', 'Sectoral Output Price Deflator'],
  '23': ['sectoral-output', 'Sectoral Output'],
  L00: ['productivity', 'Labor Productivity'], T01: ['real-sectoral-output', 'Real Output'], L01: ['hours', 'Hours Worked'],
  U10: ['unit-labor-costs', 'Unit Labor Costs'], W01: ['employment', 'Employment'],
};
const MEASURE_LABEL = { 'real-sectoral-output': 'Real output' };
// Sectors: [name after "in", label, parent].
const SECTOR = { 8400: ['the Business Sector', 'Business'], 8500: ['Nonfarm Business', 'Nonfarm business', 8400],
  8800: ['Nonfinancial Corporations', 'Nonfinancial corporations'], 3000: ['Manufacturing', 'Manufacturing', 8500],
  3100: ['Durable Goods Manufacturing', 'Durable goods manufacturing', 3000], 3200: ['Nondurable Goods Manufacturing', 'Nondurable goods manufacturing', 3000] };
// Where the table's row is cut short.
const LABEL = { 3114: 'Fruit and vegetable preserving and specialty foods' };

const naicsKey = n => n.replace(/,/g, '-');
function industryNames() {
  const list = read().industries;
  const count = new Map();
  for (const i of list) count.set(i.label, (count.get(i.label) ?? 0) + 1);
  // Two rows the tables print alike (323 and 3231): the more detailed one says its NAICS code.
  const shallow = new Map();
  for (const i of list) if (!shallow.has(i.label) || i.naics.length < shallow.get(i.label).length) shallow.set(i.label, i.naics);
  return new Map(list.map(i => [i.code, titleCase(LABEL[i.naics] ?? i.label) + (count.get(i.label) > 1 && shallow.get(i.label) !== i.naics ? ` (NAICS ${i.naics})` : '')]));
}
const slugOf = id => `lpc--${id.toLowerCase().replace(/_/g, '')}`;

function build() {
  const out = [];
  for (const s of read().sectors) {
    const [key, noun] = MEASURE[s.measure];
    const [where, label] = SECTOR[s.sector];
    const who = s.class === '3' ? 'employees' : 'all workers';
    // Some manufacturing indexes are yearly only (period Q05 throughout); they need no "Yearly" to tell them apart.
    for (const yearly of s.yearlyOnly ? [true] : [false, true]) {
      out.push({
        slug: `${slugOf(s.id)}${yearly ? '-yearly' : ''}`, source: 'bls-bulk', source_id: s.id, frequency: yearly ? 'annual' : 'quarterly', file: 'pr/pr.data.1.AllData',
        name: `${yearly && !s.yearlyOnly ? 'Yearly ' : ''}${noun} in ${where}`, unit: 'index', category: 'labor-force',
        labels: { measure: SECTORS_MEASURE, form: 'index', lpc_measure: key, lpc_sector: String(s.sector), ...(yearly ? {} : { seasonal: 'sa' }) },
        description: `${noun} (index, 2017 = 100) for ${label.toLowerCase()} (${who}), ${yearly ? 'yearly (BLS\'s annual average)' : 'quarterly, seasonally adjusted'}, as BLS's Productivity and Costs prints it (series ${s.id}).`,
      });
    }
  }
  const names = industryNames();
  const byCode = new Map(read().industries.map(i => [i.code, i]));
  for (const s of read().ip) {
    const [key, noun] = MEASURE[s.measure];
    const i = byCode.get(s.industry);
    out.push({
      slug: slugOf(s.id), source: 'bls-bulk', source_id: s.id, frequency: 'annual', file: 'ip/ip.data.1.AllData',
      name: `${noun} in ${names.get(s.industry)}`, unit: 'index', category: 'labor-force',
      labels: { measure: INDUSTRY_MEASURE, form: 'index', lpc_measure: key, lpc_industry: naicsKey(i.naics) },
      description: `${noun} (index, 2017 = 100) in ${i.text.toLowerCase()} (NAICS ${i.naics}), yearly, as BLS's Labor Productivity and Costs prints it for detailed industries (series ${s.id}).`,
    });
  }
  return out;
}
let built = null;
export const productivitySeries = (existing = []) => {
  const have = new Set(existing.filter(s => s.source === 'bls-bulk').map(s => `${s.source_id} ${s.frequency}`));
  return (built ??= build()).filter(s => !have.has(`${s.source_id} ${s.frequency}`));
};
/** The series printing an Abstract table's rows (coverage `lpc:642`): 642 the major sectors, 641 and 1015 their industries. */
export function productivityTable(table) {
  const ids = String(table) === '642' ? read().sectors.filter(s => s.sector !== '8800' && ['09', '23', '21', '03', '10', '15', '11', '04'].includes(s.measure)).map(s => s.id)
    : read().ip.filter(s => s.tables.includes(Number(table))).map(s => s.id);
  return ids.length ? new Set(ids) : null;
}
/** The breakdowns and their values. */
export function productivityDimensions() {
  const list = read().industries;
  const codes = list.map(i => naicsKey(i.naics));
  // An industry's parent: the most detailed other printed industry whose code begins its own ("44-45" holds 441).
  const parentOf = code => codes.filter(c => c !== code && c.split('-').some(p => code.startsWith(p)) && c.length < code.length).sort((a, b) => b.length - a.length)[0];
  return {
    lpc_measure: { label: 'Productivity measure', values: Object.fromEntries(Object.values(MEASURE).map(([k, name]) => [k, MEASURE_LABEL[k] ?? name[0] + name.slice(1).toLowerCase()])) },
    lpc_sector: { label: 'Sector', values: Object.fromEntries(Object.entries(SECTOR).map(([k, [, label, parent]]) => [k, parent ? { label, parent: String(parent) } : label])) },
    lpc_industry: { label: 'Industry (NAICS)', values: Object.fromEntries(list.map(i => {
      const code = naicsKey(i.naics); const parent = parentOf(code);
      return [code, parent ? { label: i.label, parent } : i.label];
    })) },
  };
}
