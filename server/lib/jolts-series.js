// BLS's Job Openings and Labor Turnover Survey, collected for the Statistical Abstract (Phase 5c, tables 637 and 638):
// hires, total separations, quits, layoffs and discharges and other separations, as levels (thousands) and rates
// (percent of employment), monthly from December 2000, seasonally adjusted and not, for the nation by the tables'
// industries and for the four census regions. The series list is server/seed/data/jolts-series.json
// (build-jolts-series.js). Job openings, the survey's headline, are printed by neither table and are not loaded.
//
// One measure, hires and separations, with breakdowns `labor_flow` (separations nest quits, layoffs and discharges and
// other separations), `jolts_industry` (nested as BLS groups them) and `region`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data', 'jolts-series.json');
let cache = null;
const read = () => (cache ??= fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { industries: {}, series: [] });

const MEASURE = 'labor-force-employment-and-earnings/job-gains-and-losses/hires-and-separations';
export const JOLTS_MEASURES = { [MEASURE]: { label: 'Hires and separations', dims: ['labor_flow', 'jolts_industry', 'region'] } };

// Flows: [label, name's noun, parent].
const FLOWS = { HI: ['Hires', 'Hires', null, 'Hires Rate'], TS: ['Total separations', 'Separations', null, 'Separations Rate'], QU: ['Quits', 'Quits', 'TS', 'Quits Rate'],
  LD: ['Layoffs and discharges', 'Layoffs and Discharges', 'TS', 'Layoffs Rate'], OS: ['Other separations (retirement, death, disability, transfers)', 'Other Separations', 'TS', 'Other Separations Rate'] };
// Industries: short name (after "in") and parent.
const INDUSTRY = {
  '100000': ['Private Industry'], '110099': ['Mining and Logging', '100000'], '230000': ['Construction', '100000'], '300000': ['Manufacturing', '100000'],
  '320000': ['Durable Goods Manufacturing', '300000'], '340000': ['Nondurable Goods Manufacturing', '300000'],
  '400000': ['Trade, Transportation and Utilities', '100000'], '420000': ['Wholesale Trade', '400000'], '440000': ['Retail Trade', '400000'],
  '480099': ['Transportation and Utilities', '400000'], '510000': ['Information', '100000'], '510099': ['Financial Activities', '100000'],
  '520000': ['Finance and Insurance', '510099'], '530000': ['Real Estate', '510099'], '540099': ['Professional and Business Services', '100000'],
  '600000': ['Private Education and Health Services', '100000'], '610000': ['Private Educational Services', '600000'],
  '620000': ['Health Care and Social Assistance', '600000'], '700000': ['Leisure and Hospitality', '100000'],
  '710000': ['Arts, Entertainment and Recreation', '700000'], '720000': ['Accommodation and Food Services', '700000'],
  '810000': ['Other Services', '100000'], '900000': ['Government'], '910000': ['the Federal Government', '900000'],
  '920000': ['State and Local Government', '900000'],
};
const REGIONS = { NE: ['northeast', 'Northeast'], SO: ['south', 'South'], MW: ['midwest', 'Midwest'], WE: ['west', 'West'] };

function build() {
  const adjusted = new Set(read().series.filter(s => s.seasonal === 'S').map(s => s.id.slice(3)));
  return read().series.map(s => {
    const [flowLabel, noun, , rate] = FLOWS[s.element];
    const where = s.region ? ` in the ${REGIONS[s.region][1]}` : s.industry === '000000' ? '' : ` in ${INDUSTRY[s.industry][0]}`;
    const base = s.level ? `${s.industry === '000000' && !s.region ? 'Total Nonfarm ' : ''}${noun}${where}` : `${rate}${where}`;
    const twin = s.seasonal === 'U' && adjusted.has(s.id.slice(3));
    const who = s.region ? `in the ${REGIONS[s.region][1]} region (all industries)` : s.industry === '000000' ? 'in total nonfarm employment' : `in ${read().industries[s.industry].toLowerCase()}`;
    return {
      slug: `jolts--${s.id.toLowerCase()}`, source: 'bls-bulk', source_id: s.id, frequency: 'monthly', file: 'jt/jt.data.1.AllItems',
      name: `${base}${twin ? ' (Unadjusted)' : ''}`, unit: s.level ? 'thousands' : '%', category: 'unemployment',
      labels: { measure: MEASURE, form: s.level ? 'level' : 'rate', labor_flow: s.element.toLowerCase(), seasonal: s.seasonal === 'S' ? 'sa' : 'nsa',
        ...(s.industry !== '000000' ? { jolts_industry: s.industry } : {}), ...(s.region ? { region: REGIONS[s.region][0] } : {}) },
      description: `${flowLabel} ${who}, ${s.level ? 'in thousands' : 'as a percent of employment'}, monthly, ${s.seasonal === 'S' ? 'seasonally adjusted' : 'not seasonally adjusted'}, as BLS's Job Openings and Labor Turnover Survey prints it (series ${s.id}).`,
    };
  });
}
let built = null;
export const joltsSeries = (existing = []) => {
  const have = new Set(existing.filter(s => s.source === 'bls-bulk').map(s => s.source_id));
  return (built ??= build()).filter(s => !have.has(s.source_id));
};
/** The series printing an Abstract table's rows (coverage `jolts:637`). 637 prints hires and total separations, 638 every kind of separation. */
export function joltsTable(table) {
  const want = { 637: ['HI', 'TS'], 638: ['TS', 'QU', 'LD', 'OS'] }[table];
  const ids = want ? read().series.filter(s => want.includes(s.element) && (table === '637' || (table === '638' && !s.region))).map(s => s.id) : [];
  return ids.length ? new Set(ids) : null;
}
/** The breakdowns and their values. */
export function joltsDimensions() {
  return {
    labor_flow: { label: 'Flow', values: Object.fromEntries(Object.entries(FLOWS).map(([k, [label, , parent]]) => [k.toLowerCase(), parent ? { label, parent: parent.toLowerCase() } : label])) },
    jolts_industry: { label: 'Industry (JOLTS)', values: Object.fromEntries(Object.entries(read().industries).filter(([k]) => k !== '000000')
      .map(([k, label]) => [k, INDUSTRY[k][1] ? { label, parent: INDUSTRY[k][1] } : label])) },
  };
}
