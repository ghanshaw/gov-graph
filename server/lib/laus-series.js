// BLS's Local Area Unemployment Statistics, statewide, collected for the Statistical Abstract (Phase 5c, tables 594 and
// 629): each state's, DC's and Puerto Rico's unemployment rate, unemployed, employed, labor force, employment-population
// ratio, participation rate and civilian population, monthly from 1976, seasonally adjusted and not as BLS prints them
// (population unadjusted only). The series list is server/seed/data/laus-series.json (build-laus-series.js).
//
// LAUS has no national row: the nation is the Current Population Survey's, already loaded (lib/cps-series.js and the
// hand-written unemployment series). Each state series is a place of that national series (`measure`, `place`), as the
// demographic series are, so it carries the national series' labels. Counts are persons, as LAUS prints them (the
// national CPS counts are thousands).

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { stateByName } from './population/places.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data', 'laus-series.json');
let cache = null;
const read = () => (cache ??= fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')).series : []);

// Measure code → the national CPS series it is a place of (by adjustment), its name, unit and words.
const MEASURES = {
  '03': { S: 'unemployment-rate', U: 'cps--lnu04000000', name: 'Unemployment Rate', unit: '%', what: 'the unemployment rate' },
  '04': { S: 'unemployed-persons', U: 'cps--lnu03000000', name: 'Number of Unemployed People', unit: 'people', what: 'the number of unemployed people' },
  '05': { S: 'cps--lns12000000', U: 'cps--lnu02000000', name: 'Number of Employed People', unit: 'people', what: 'the number of employed people' },
  '06': { S: 'cps--lns11000000', U: 'cps--lnu01000000', name: 'Civilian Labor Force', unit: 'people', what: 'the civilian labor force' },
  '07': { S: 'cps--lns12300000', U: 'cps--lnu02300000', name: 'Employment-Population Ratio', unit: '%', what: 'the employment-population ratio' },
  '08': { S: 'cps--lns11300000', U: 'cps--lnu01300000', name: 'Labor Force Participation Rate', unit: '%', what: 'the labor force participation rate' },
  '09': { U: 'cps--lnu00000000', name: 'Civilian Population (16 and Over)', unit: 'people', what: 'the civilian noninstitutional population aged 16 and over' },
};
const FIPS = new Map([...stateByName.values()].map(s => [s.fips, s]));
const PLACE = code => (code === '11' ? { abbr: 'dc', name: 'District of Columbia' } : code === '72' ? { abbr: 'pr', name: 'Puerto Rico' } : FIPS.get(code));

/** Every statewide series, as places of the national CPS series. */
export function lausSeries() {
  const adjusted = new Set(read().filter(s => s.seasonal === 'S').map(s => `${s.state}|${s.measure}`));
  return read().map(s => {
    const m = MEASURES[s.measure];
    const place = PLACE(s.state);
    if (!m || !m[s.seasonal]) throw new Error(`laus: no national series for measure ${s.measure} (${s.seasonal})`);
    if (!place) throw new Error(`laus: no place for state ${s.state}`);
    const twin = s.seasonal === 'U' && adjusted.has(`${s.state}|${s.measure}`);
    return {
      slug: `${m[s.seasonal]}--${place.abbr}`, source: 'bls-bulk', source_id: s.id, frequency: 'monthly',
      file: s.seasonal === 'S' ? 'la/la.data.3.AllStatesS' : 'la/la.data.2.AllStatesU',
      name: `${m.name}${twin ? ' (Unadjusted)' : ''}, ${place.name}`, unit: m.unit, category: 'unemployment',
      measure: m[s.seasonal], place: place.abbr,
      description: `${m.what[0].toUpperCase()}${m.what.slice(1)} in ${place.name}, monthly, ${s.seasonal === 'S' ? 'seasonally adjusted' : 'not seasonally adjusted'}${m.unit === 'people' ? ', in persons' : ''}, as BLS's Local Area Unemployment Statistics prints it (series ${s.id}).`,
    };
  });
}

