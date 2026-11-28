// BLS's Business Employment Dynamics, collected for the Statistical Abstract (Phase 5c, tables 635 and 636): gross job
// gains (from expanding and opening establishments) and gross job losses (from contracting and closing ones), private
// sector, as levels and rates (percent of employment), quarterly from 1992. National series by supersector, seasonally
// adjusted and not; each state's and Puerto Rico's all-industry series, seasonally adjusted, as places of the national
// series. The series list is server/seed/data/bed-series.json (build-bed-series.js). The tables print BLS's annual
// (year to March) figures, which are left on disk.
//
// One measure, gross job gains and losses, with breakdowns `job_flow` (gains nest expansions and openings, losses nest
// contractions and closings) and `bed_industry` (supersectors nested as BLS groups them).

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { stateByName } from './population/places.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data', 'bed-series.json');
let cache = null;
const read = () => (cache ??= fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { industries: {}, series: [] });

const MEASURE = 'labor-force-employment-and-earnings/job-gains-and-losses/gross-job-gains-and-losses';
export const BED_MEASURES = { [MEASURE]: { label: 'Gross job gains and losses', dims: ['job_flow', 'bed_industry'] } };

// Flows: [key, label, parent, name].
const FLOWS = { '01': ['gains', 'Gross job gains', null, 'Gross Job Gains'], '02': ['expansions', 'Expanding establishments', 'gains', 'Job Gains from Expansions'],
  '03': ['openings', 'Opening establishments', 'gains', 'Job Gains from Openings'], '04': ['losses', 'Gross job losses', null, 'Gross Job Losses'],
  '05': ['contractions', 'Contracting establishments', 'losses', 'Job Losses from Contractions'], '06': ['closings', 'Closing establishments', 'losses', 'Job Losses from Closings'] };
// Supersectors: short name (after "in") and parent.
const INDUSTRY = {
  '100000': ['Goods-Producing Industries'], '100010': ['Natural Resources and Mining', '100000'], '100020': ['Construction', '100000'],
  '100030': ['Manufacturing', '100000'], '200000': ['Service-Providing Industries'], '200010': ['Wholesale Trade', '200000'],
  '200020': ['Retail Trade', '200000'], '200030': ['Transportation and Warehousing', '200000'], '200040': ['Utilities', '200000'],
  '200050': ['Information', '200000'], '200060': ['Financial Activities', '200000'], '200070': ['Professional and Business Services', '200000'],
  '200080': ['Education and Health Services', '200000'], '200090': ['Leisure and Hospitality', '200000'], '200100': ['Other Services', '200000'],
};
const FIPS = new Map([...stateByName.values()].map(s => [s.fips, s]));
const PLACE = code => (code === '11' ? { abbr: 'dc', name: 'District of Columbia' } : code === '72' ? { abbr: 'pr', name: 'Puerto Rico' } : FIPS.get(code));
const slugOf = id => `bed--${id.toLowerCase()}`;
// A state's series is a place of the national series with the same flow and form (the national id with state 00).
const nationalId = id => `${id.slice(0, 9)}00${id.slice(11)}`;

function build() {
  const adjusted = new Set(read().series.filter(s => !s.state && s.seasonal === 'S').map(s => s.id.slice(3)));
  return read().series.map(s => {
    const [flow, label, , noun] = FLOWS[s.flow];
    // Rates name the component first ("Expansion Job Gains Rate") to keep the industry names within the limit.
    const base = s.level ? noun : FLOWS[s.flow][2] ? `${{ '02': 'Expansion', '03': 'Opening', '05': 'Contraction', '06': 'Closing' }[s.flow]} ${noun.split(' from ')[0]} Rate` : `${noun} Rate`;
    const common = { source: 'bls-bulk', source_id: s.id, frequency: 'quarterly', file: 'bd/bd.data.1.AllItems', category: 'unemployment' };
    const how = `quarterly, ${s.seasonal === 'S' ? 'seasonally adjusted' : 'not seasonally adjusted'}, as BLS's Business Employment Dynamics prints it (series ${s.id})`;
    if (s.state) {
      const place = PLACE(s.state);
      if (!place) throw new Error(`bed: no place for state ${s.state}`);
      const national = slugOf(nationalId(s.id));
      return { ...common, slug: `${national}--${place.abbr}`, name: `${base}, ${place.name}`, unit: s.level ? 'people' : '%', measure: national, place: place.abbr,
        description: `${label} in ${place.name}'s private sector, ${s.level ? 'in jobs' : 'as a percent of employment'}, ${how}.` };
    }
    const twin = s.seasonal === 'U' && adjusted.has(s.id.slice(3));
    const where = s.industry === '000000' ? '' : ` in ${INDUSTRY[s.industry][0]}`;
    return { ...common, slug: slugOf(s.id), name: `${base}${where}${twin ? ' (Unadjusted)' : ''}`, unit: s.level ? 'thousands' : '%',
      labels: { measure: MEASURE, form: s.level ? 'level' : 'rate', job_flow: flow, seasonal: s.seasonal === 'S' ? 'sa' : 'nsa',
        ...(s.industry !== '000000' ? { bed_industry: s.industry } : {}) },
      description: `${label} in ${s.industry === '000000' ? 'the private sector' : read().industries[s.industry].toLowerCase()}, ${s.level ? 'in thousands of jobs' : 'as a percent of employment'}, ${how}.` };
  });
}
let built = null;
export const bedSeries = (existing = []) => {
  const have = new Set(existing.filter(s => s.source === 'bls-bulk').map(s => s.source_id));
  return (built ??= build()).filter(s => !have.has(s.source_id));
};
/** The series printing an Abstract table's rows (coverage `bed:635`): 635 the nation's, 636 the states'. */
export function bedTable(table) {
  const ids = { 635: s => !s.state && s.industry === '000000', 636: s => Boolean(s.state) }[table];
  const list = ids ? read().series.filter(ids).map(s => s.id) : [];
  return list.length ? new Set(list) : null;
}
/** The breakdowns and their values. */
export function bedDimensions() {
  return {
    job_flow: { label: 'Job flow', values: Object.fromEntries(Object.values(FLOWS).map(([k, label, parent]) => [k, parent ? { label, parent } : label])) },
    bed_industry: { label: 'Industry (BED)', values: Object.fromEntries(Object.entries(INDUSTRY).map(([k, [, parent]]) => [k, parent ? { label: read().industries[k], parent } : read().industries[k]])) },
  };
}
