// BLS's Consumer Expenditure Survey (the `cx` survey file) collected for the Statistical Abstract (Phase 5c, tables 143,
// 684, 686–688, 1148 and 1232): the series that print each table's rows, yearly, for the household groups each table
// prints (user, 2026-10-17: the rows each table prints). The rows and groups are hand-kept as BLS codes in
// server/seed/data/cx-tables.json; server/seed/build-cx-series.js finds their series in cx-series.json.
//
// Every value is an average per "consumer unit" (BLS's household: people who share their income and expenses), in
// dollars, except the number of consumer units (thousands). Three measures: household spending (by what it is spent
// on, `ce_item`), household income before and after taxes, and the number of consumer units; each broken down by the
// household groups BLS prints, labelled with the breakdowns already in use (age, race, Hispanic origin, region,
// household size, income fifth, education; of the reference person, BLS's householder) plus the income ranges.
// The tables' percent distributions, averages per unit (people, earners, vehicles), income sources, taxes and gifts
// are not loaded.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { nameProblems } from './series-names.js';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data');
let cache = null;
const read = () => (cache ??= fs.existsSync(path.join(DATA, 'cx-series.json'))
  ? JSON.parse(fs.readFileSync(path.join(DATA, 'cx-series.json'), 'utf8')) : { items: {}, series: [] });

const CE = 'income-expenditures-poverty-and-wealth/consumer-expenditures';
const SPENDING = `${CE}/household-spending`;
const INCOME = `${CE}/consumer-unit-income`;
const UNITS = `${CE}/consumer-units`;
const GROUP_DIMS = ['age', 'race', 'hispanic_origin', 'region', 'household_size', 'income_group', 'income_range', 'education'];
export const CX_MEASURES = {
  [SPENDING]: { label: 'Household spending', dims: ['ce_item', ...GROUP_DIMS] },
  [INCOME]: { label: 'Consumer unit income', dims: ['taxes', ...GROUP_DIMS] },
  [UNITS]: { label: 'Consumer units', dims: GROUP_DIMS },
};

// ---------------------------------------------------------------------------
// Household groups: label (breakdown values), and words after the name's comma.
const GROUPS = {
  'age:under-25': ['Under 25', 'Householder Under 25'], 'age:25-34': ['25–34', 'Householder 25 to 34'],
  'age:35-44': ['35–44', 'Householder 35 to 44'], 'age:45-54': ['45–54', 'Householder 45 to 54'],
  'age:55-64': ['55–64', 'Householder 55 to 64'], 'age:65-over': ['65 and over', 'Householder 65 and Over'],
  'age:65-74': ['65–74', 'Householder 65 to 74', '65-over'], 'age:75-over': ['75 and over', 'Householder 75 and Over', '65-over'],
  'race:all-but-black': ['White, Asian and all other races (all but Black)', 'Householder Not Black'],
  'race:all-but-black-or-asian': ['White and all other races (all but Black or Asian)', 'Householder Not Black or Asian', 'all-but-black'],
  'race:asian': ['Asian', 'Asian Householder'], 'race:black': ['Black', 'Black Householder'],
  'hispanic_origin:hispanic': ['Hispanic (of any race)', 'Hispanic Householder'], 'hispanic_origin:not-hispanic': ['Not Hispanic', 'Non-Hispanic Householder'],
  'region:northeast': ['Northeast', 'Northeast'], 'region:midwest': ['Midwest', 'Midwest'], 'region:south': ['South', 'South'], 'region:west': ['West', 'West'],
  'household_size:1': ['1', 'One-Person Households'], 'household_size:2-or-more': ['2 or more', 'Households of Two or More'],
  'household_size:2': ['2', 'Two-Person Households', '2-or-more'], 'household_size:3': ['3', 'Three-Person Households', '2-or-more'],
  'household_size:4': ['4', 'Four-Person Households', '2-or-more'], 'household_size:5-or-more': ['5 or more', 'Households of Five or More', '2-or-more'],
  'income_group:lowest-quintile': ['Lowest fifth', 'Lowest Income Fifth'], 'income_group:second-quintile': ['Second fifth', 'Second Income Fifth'],
  'income_group:middle-quintile': ['Middle fifth', 'Middle Income Fifth'], 'income_group:fourth-quintile': ['Fourth fifth', 'Fourth Income Fifth'],
  'income_group:highest-quintile': ['Highest fifth', 'Highest Income Fifth'],
  'education:no-diploma': ['No high school diploma', 'Householder Without Diploma'], 'education:high-school': ['High school, no college', 'Householder with Diploma'],
  'education:some-college': ['Some college', 'Householder with Some College'], 'education:associate': ['Associate degree', 'Householder with Associate Degree'],
  'education:bachelors': ['College graduates', 'Householder with Bachelor’s Degree'], 'education:graduate': ['Graduate degree', 'Householder with Graduate Degree'],
};
// BLS's income ranges (before taxes), by characteristics code.
const RANGES = {
  '02': [null, 5000], '03': [5000, 10000], '04': [10000, 15000], '05': [15000, 20000], '06': [20000, 30000], '07': [30000, 40000],
  '08': [40000, 50000], '09': [50000, 70000], 10: [70000, null], 11: [null, 70000], 12: [70000, 80000], 13: [80000, 100000],
  14: [100000, null], 15: [100000, 120000], 16: [120000, 150000], 17: [150000, null], 18: [null, 15000], 19: [15000, 30000],
  20: [70000, 100000], 21: [100000, 150000], 22: [150000, 200000], 23: [200000, null],
};
const money = n => `$${n.toLocaleString('en-US')}`;
const rangeWords = ([lo, hi]) => (lo === null ? `Under ${money(hi)}` : hi === null ? `${money(lo)} and Over` : `${money(lo)} to ${money(hi - 1)}`);
const rangeKey = ([lo, hi]) => (lo === null ? `under-${hi / 1000}k` : hi === null ? `${lo / 1000}k-over` : `${lo / 1000}k-${hi / 1000}k`);
function groupOf(key) {
  if (key === 'all') return null;
  const [dim, value] = key.split(':');
  if (dim === 'income_range') {
    const r = RANGES[value.slice(5)];
    return { dim, value: rangeKey(r), label: rangeWords(r).replace(' and Over', ' and over').replace('Under', 'Under'), words: `Income ${rangeWords(r)}` };
  }
  const [label, words, parent] = GROUPS[key];
  return { dim, value, label, words, parent };
}

// ---------------------------------------------------------------------------
// What is counted. BLS's item text, title-cased, with shorter forms where names would be long.
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'with', 'but']);
const titleCase = text => text.split(' ').map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.replace(/^[a-z]/, c => c.toUpperCase()).replace(/-([a-z])/g, (_, c) => `-${c.toUpperCase()}`))).join(' ');
const SHORT = {
  TOTALEXP: null, '190904': 'Food on Out-of-Town Trips', '080110': 'Eggs', ANIMAL: 'Meat, Poultry, Fish, Eggs', CERBAKRY: 'Cereals and Baked Goods',
  CEREAL: 'Cereal Products', OWNMORTG: 'Mortgage Interest', OWNEXPEN: 'Home Upkeep and Insurance', UTILS: 'Utilities and Fuels',
  WATER: 'Water and Public Services', LAUNDRY: 'Laundry and Cleaning', HHFURNSH: 'Furnishings and Equipment', SMAPPHWR: 'Small Appliances',
  MISCHHEQ: 'Other Household Equipment', OTHAPPRL: 'Other Apparel and Services', GASOIL: 'Gasoline and Motor Oil', CAREPAIR: 'Vehicle Repairs',
  VEHRNTLC: 'Vehicle Rentals and Leases', PUBTRANS: 'Public Transportation', TVAUDIO: 'Audio and Video', PETSPLAY: 'Pets, Toys and Hobbies',
  ENTEROTH: 'Other Entertainment', TOBACCO: 'Tobacco', INSPENSN: 'Insurance and Pensions', LIFEINSR: 'Life Insurance',
  PENSIONS: 'Retirement Contributions', PERSCARE: 'Personal Care', '500110': 'Vehicle Insurance', '220211': 'Property Taxes',
  '270101': 'Landline and Pay Phones', '270102': 'Cell Phone Service', HEALTH: 'Health Care', VEHPURCH: 'Vehicle Purchases',
  NEWCARS: 'New Cars and Trucks', USEDCARS: 'Used Cars and Trucks', OTHRFUEL: 'Fuel Oil and Other Fuels', HHOTHXPN: 'Other Household Expenses',
  HKPGOTHR: 'Other Household Products', OTHVEHCL: 'Other Vehicles', VEHFINCH: 'Vehicle Finance Charges', VEHOTHXP: 'Other Vehicle Expenses',
};
const itemName = code => (code in SHORT ? SHORT[code] : titleCase(read().items[code].text.replace(/,\s*and\b/g, ' and')));
const itemLabel = code => read().items[code].text;

function kindOf(item) {
  if (item === 'CONSUNIT') return { measure: UNITS, unit: 'thousands', form: 'level' };
  if (item === 'INCBEFTX' || item === 'INCAFTTX') return { measure: INCOME, unit: '$', form: 'average', taxes: item === 'INCBEFTX' ? 'before' : 'after' };
  return { measure: SPENDING, unit: '$', form: 'average' };
}
function nameOf(item, group) {
  let base;
  if (item === 'CONSUNIT') base = 'Number of Consumer Units';
  else if (item === 'INCBEFTX') base = 'Household Income Before Taxes';
  else if (item === 'INCAFTTX') base = 'Household Income After Taxes';
  else base = item === 'TOTALEXP' ? 'Household Spending' : `Household Spending on ${itemName(item)}`;
  if (!group) return base;
  if (group.dim === 'region') return `${base} in the ${group.words}`;
  return `${base}, ${group.words}`;
}
function describe(s, group, kind) {
  const who = group ? ` (${groupText(group)})` : '';
  const what = s.item === 'CONSUNIT' ? `The number of consumer units${who}, in thousands`
    : kind.measure === INCOME ? `Average income ${kind.taxes} taxes per consumer unit${who}, in dollars`
      : s.item === 'TOTALEXP' ? `Average annual spending per consumer unit${who}, in dollars`
        : `Average annual spending per consumer unit${who} on ${itemLabel(s.item).replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}, in dollars`;
  return `${what}, by year, as BLS's Consumer Expenditure Survey prints it (cx series ${s.id}). A consumer unit is BLS's household: people living together who share their income and expenses.${s.end < 2020 ? ` BLS stopped publishing this series after ${s.end}.` : ''}`;
}
const groupText = g => ({ age: `householder aged ${g.label.replace('–', ' to ')}`, race: `${g.label} householder`, hispanic_origin: `${g.label} householder`,
  region: `in the ${g.label}`, household_size: `${g.label} ${g.label === '1' ? 'person' : 'people'}`, income_group: `${g.label.toLowerCase()} of incomes before taxes`,
  income_range: `income before taxes ${g.label.toLowerCase()}`, education: `householder’s education: ${g.label.toLowerCase()}` }[g.dim]);

/** Every series, from cx-series.json: { slug, source: 'bls-bulk', source_id, file, frequency, name, … }. */
export function cxSeries(existing = []) {
  const have = new Set(existing.filter(s => s.source === 'bls-bulk').map(s => s.source_id));
  const out = [];
  for (const s of read().series) {
    if (have.has(s.id)) continue;
    const group = groupOf(s.group);
    const kind = kindOf(s.item);
    const labels = { measure: kind.measure, form: kind.form, ...(kind.measure === SPENDING && s.item !== 'TOTALEXP' ? { ce_item: s.item.toLowerCase() } : {}),
      ...(kind.taxes ? { taxes: kind.taxes } : {}), ...(group ? { [group.dim]: group.value } : {}) };
    out.push({
      slug: `cx--${s.id.toLowerCase()}`, source: 'bls-bulk', source_id: s.id, frequency: 'annual', file: 'cx/cx.data.1.AllData',
      name: nameOf(s.item, group), unit: kind.unit, category: 'consumers', labels, description: describe(s, group, kind),
    });
  }
  return out;
}

/** Names that break the rules, for build-cx-series.js and the tests. */
export const cxNameProblems = () => cxSeries().flatMap(s => nameProblems(s.name).map(p => `${s.slug}: “${s.name}” ${p}`));

/** The series printing an Abstract table's rows (coverage `cx:684`), by BLS id. */
export function cxTable(table) {
  const ids = read().series.filter(s => s.tables.includes(String(table))).map(s => s.id);
  return ids.length ? new Set(ids) : null;
}

/** The breakdowns and their values ({ id: { label, values: { key: label | { label, parent } } } }). */
export function cxDimensions() {
  const items = read().items;
  const ce_item = {};
  for (const [code, it] of Object.entries(items)) {
    if (['TOTALEXP', 'CONSUNIT', 'INCBEFTX', 'INCAFTTX'].includes(code)) continue;
    const parent = it.parent && it.parent !== 'TOTALEXP' ? it.parent.toLowerCase() : null;
    ce_item[code.toLowerCase()] = parent ? { label: it.text, parent } : it.text;
  }
  const dims = { ce_item: { label: 'Spent on', values: ce_item }, taxes: { label: 'Income', values: { before: 'Before taxes', after: 'After taxes' } } };
  for (const key of new Set(read().series.map(s => s.group))) {
    const g = groupOf(key);
    if (!g) continue;
    dims[g.dim] ??= { label: { income_range: 'Income before taxes' }[g.dim] ?? g.dim, values: {} };
    dims[g.dim].values[g.value] = g.parent ? { label: g.label, parent: g.parent } : g.label;
  }
  return dims;
}
