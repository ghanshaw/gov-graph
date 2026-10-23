// BLS's Current Employment Statistics (the payroll survey), collected for the Statistical Abstract (Phase 5c, tables
// 162, 630–633, 644, 901, 1013, 1014, 1016, 1050, 1064): the series that print each table's rows (user, 2026-10-17: the
// rows each table prints), monthly, seasonally adjusted and not as BLS prints them, from the national file (ce) and the
// states' (sm, statewide). Industries and data types are hand-kept in server/seed/data/ces-tables.json;
// server/seed/build-ces-series.js finds the series in ces-series.json.
//
// Three measures: payroll employment (all employees, women employees, production and nonsupervisory employees, in
// thousands), weekly hours (and overtime), and average earnings (hourly and weekly, current and 1982–84 dollars). Hours
// and earnings are those of production and nonsupervisory employees, as the 2010 tables print them. Industries are CES's
// (breakdown `ces_industry`, nested as BLS nests them). State series are places of their national series (`measure`,
// `place`), as the demographic series are.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { nameProblems } from './series-names.js';
import { stateByName } from './population/places.js';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data');
let cache = null;
const read = () => (cache ??= fs.existsSync(path.join(DATA, 'ces-series.json'))
  ? JSON.parse(fs.readFileSync(path.join(DATA, 'ces-series.json'), 'utf8')) : { industries: {}, states: {}, datatypes: {}, series: [] });

const LFE = 'labor-force-employment-and-earnings';
const JOBS = `${LFE}/employment-and-earnings-establishment-basis/payroll-employment`;
const HOURS = `${LFE}/employment-and-earnings-establishment-basis/weekly-hours`;
const EARNINGS = `${LFE}/compensation-wages-and-earnings/average-earnings`;
export const CES_MEASURES = {
  [JOBS]: { label: 'Payroll employment', dims: ['ces_industry', 'employees'] },
  [HOURS]: { label: 'Weekly hours', dims: ['ces_industry', 'employees', 'hours_kind'] },
  [EARNINGS]: { label: 'Average earnings', dims: ['ces_industry', 'employees', 'pay_period'] },
};

// Data types: measure, unit, form, labels, and the name's subject ({in} is " in Hospitals").
const PNS = 'production-nonsupervisory';
const DATATYPES = {
  '01': { measure: JOBS, unit: 'thousands', form: 'level', labels: {}, name: 'Jobs{in}' },
  10: { measure: JOBS, unit: 'thousands', form: 'level', labels: { employees: 'women' }, name: 'Women’s Jobs{in}' },
  '06': { measure: JOBS, unit: 'thousands', form: 'level', labels: { employees: PNS }, name: 'Production Jobs{in}' },
  '07': { measure: HOURS, unit: 'hours', form: 'average', labels: { employees: PNS }, name: 'Weekly Hours{in}' },
  '09': { measure: HOURS, unit: 'hours', form: 'average', labels: { employees: PNS, hours_kind: 'overtime' }, name: 'Weekly Overtime Hours{in}' },
  '08': { measure: EARNINGS, unit: '$', form: 'average', labels: { employees: PNS, pay_period: 'hourly' }, name: 'Hourly Earnings{in}' },
  30: { measure: EARNINGS, unit: '$', form: 'average', labels: { employees: PNS, pay_period: 'weekly' }, name: 'Weekly Earnings{in}' },
  32: { measure: EARNINGS, unit: '$', form: 'average', labels: { employees: PNS, pay_period: 'hourly', adjustment: 'real' }, name: 'Real Hourly Earnings{in}' },
  31: { measure: EARNINGS, unit: '$', form: 'average', labels: { employees: PNS, pay_period: 'weekly', adjustment: 'real' }, name: 'Real Weekly Earnings{in}' },
};

// Industry names as readers say them: CES's own, title-cased, with short forms where they would make names too long.
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'with', 'but']);
const titleCase = text => text.replace(/,\s*and\b/g, ' and').split(' ').map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase()
  : w.replace(/^[a-z(]/, c => c.toUpperCase()).replace(/-([a-z])/g, (_, c) => `-${c.toUpperCase()}`))).join(' ');
const AGGREGATES = { '00000000': null, '05000000': 'Private Industry', '06000000': 'Goods-Producing Industries', '07000000': 'Service-Providing Industries',
  '08000000': 'Private Service-Providing Industries' };
export const CES_SHORT = JSON.parse(fs.readFileSync(path.join(DATA, 'ces-names.json'), 'utf8')).names;
// CES's name, trimmed: no "(except …)" or ", except …" clause, "manufacturing" and "merchant wholesalers" said once by the
// context ("Jobs in Sawmills and Wood Preservation", "Jobs in Furniture Wholesalers").
const trimmed = name => name.replace(/\s*\((except|including)[^)]*\)/g, '').replace(/,? except [^,]+(?=,|$)/, '').replace(/ product manufacturing$| manufacturing$/, '')
  .replace(/ merchant wholesalers/, ' wholesalers').trim();
const industryName = code => (code in AGGREGATES ? AGGREGATES[code] : CES_SHORT[code] ?? titleCase(trimmed(read().industries[code].name)));

const STATE_ABBR = name => (name === 'District of Columbia' ? 'dc' : name === 'Puerto Rico' ? 'pr' : stateByName.get(name.toLowerCase())?.abbr);

function nationalSlug(s) {
  return `ces--ce${s.seasonal === 'S' ? 's' : 'u'}${s.industry}${s.datatype}`.toLowerCase();
}
function build() {
  const out = [];
  const adjusted = new Set(read().series.filter(s => s.seasonal === 'S').map(s => `${s.file}|${s.state ?? ''}|${s.industry}|${s.datatype}`));
  for (const s of read().series) {
    const d = DATATYPES[s.datatype];
    if (!d) throw new Error(`ces: no data type ${s.datatype}`);
    const ind = industryName(s.industry);
    let name = s.industry === '00000000' && s.datatype === '01' ? 'Total Nonfarm Payroll Jobs'
      : d.name.replace('{in}', ind ? ` in ${ind}` : s.industry === '00000000' ? ' in All Nonfarm Industries' : '');
    if (s.seasonal === 'U' && adjusted.has(`${s.file}|${s.state ?? ''}|${s.industry}|${s.datatype}`)) name += ' (Unadjusted)';
    const what = `${read().datatypes[s.datatype].toLowerCase().replace(/, thousands$/, '').replace(/^(.)/, c => c)} (${s.industry === '00000000' ? 'total nonfarm' : read().industries[s.industry].name.toLowerCase()})`;
    const unitWords = d.unit === 'thousands' ? ', in thousands' : d.unit === '$' ? ', in dollars' : '';
    if (s.file === 'sm') {
      const stateName = read().states[s.state];
      const abbr = STATE_ABBR(stateName);
      if (!abbr) throw new Error(`ces: no place for ${stateName}`);
      out.push({ slug: `${nationalSlug(s)}--${abbr}`, source: 'bls-bulk', source_id: s.id, frequency: 'monthly', file: 'sm/sm.data.1.AllData',
        name: `${name}, ${stateName}`, unit: d.unit, category: 'unemployment', measure: nationalSlug(s), place: abbr,
        description: `${what[0].toUpperCase()}${what.slice(1)}${unitWords}, ${stateName}, monthly, ${s.seasonal === 'S' ? 'seasonally adjusted' : 'not seasonally adjusted'}, as BLS's State and Metro Area Employment, Hours, and Earnings prints it (series ${s.id}).` });
      continue;
    }
    const labels = { measure: d.measure, form: d.form, ...d.labels, ...(s.industry !== '00000000' ? { ces_industry: s.industry } : {}), seasonal: s.seasonal === 'S' ? 'sa' : 'nsa' };
    out.push({ slug: nationalSlug(s), source: 'bls-bulk', source_id: s.id, frequency: 'monthly', file: 'ce/ce.data.0.AllCESSeries',
      name, unit: d.unit, category: 'unemployment', labels,
      description: `${what[0].toUpperCase()}${what.slice(1)}${unitWords}, monthly, ${s.seasonal === 'S' ? 'seasonally adjusted' : 'not seasonally adjusted'}, as BLS's Current Employment Statistics prints it (series ${s.id}).${s.end < 2025 ? ` BLS stopped publishing this series after ${s.end}.` : ''}` });
  }
  return out;
}
let built = null;
/** Every series, from ces-series.json; national ones labelled, state ones as places of theirs. */
export function cesSeries(existing = []) {
  const have = new Set(existing.filter(s => s.source === 'bls-bulk').map(s => s.source_id));
  return (built ??= build()).filter(s => !have.has(s.source_id));
}
export const cesNameProblems = () => cesSeries().filter(s => !s.place).flatMap(s => nameProblems(s.name).map(p => `${s.slug}: “${s.name}” ${p}`));

/** The series printing an Abstract table's rows (coverage `ces:632`), by BLS id. */
export function cesTable(table) {
  const ids = read().series.filter(s => s.tables.includes(String(table))).map(s => s.id);
  return ids.length ? new Set(ids) : null;
}

/** The breakdowns and their values. */
export function cesDimensions() {
  const inds = read().industries;
  const ces_industry = {};
  for (const [code, i] of Object.entries(inds)) {
    if (code === '00000000') continue;
    const parent = i.parent && i.parent !== '00000000' ? i.parent : null;
    const label = `${i.name}${i.naics && i.naics !== '-' ? ` (NAICS ${i.naics})` : ''}`;
    ces_industry[code] = parent ? { label, parent } : label;
  }
  return {
    ces_industry: { label: 'Industry (payroll survey)', values: ces_industry },
    employees: { label: 'Employees', values: { women: 'Women', [PNS]: 'Production and nonsupervisory employees' } },
    hours_kind: { label: 'Hours', values: { overtime: 'Overtime' } },
    pay_period: { label: 'Earnings per', values: { hourly: 'Hour', weekly: 'Week' } },
  };
}
