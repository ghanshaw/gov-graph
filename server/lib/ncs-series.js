// BLS's National Compensation Survey, collected for the Statistical Abstract (Phase 5c, tables 158, 463, 551, 651, 654,
// 655, 656): the series that print each table's rows (user, 2026-10-17: the rows each table prints), from three survey
// files: ci (the Employment Cost Index, quarterly), cm (Employer Costs for Employee Compensation, quarterly, dollars per
// hour worked) and nb (employee benefits: access, participation, contributions; yearly, as of March). Rows and worker
// groups are hand-kept as BLS codes in server/seed/data/ncs-tables.json; server/seed/build-ncs-series.js finds the
// series in ncs-series.json. The tables' 2010 wage ranges in dollars are now BLS's wage percentile groups.
//
// Three measures: employer costs per hour (by compensation component), the Employment Cost Index (index and 12-month
// change), and employee benefits (by benefit and what is counted). Breakdowns: the employer (civilian, private industry,
// state and local government) and BLS's worker groups (occupation, industry, union, full or part time, establishment
// size, wage percentile group, region and division).

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { nameProblems } from './series-names.js';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data');
let cache = null;
const read = () => (cache ??= fs.existsSync(path.join(DATA, 'ncs-series.json'))
  ? JSON.parse(fs.readFileSync(path.join(DATA, 'ncs-series.json'), 'utf8')) : { texts: {}, series: [] });

const LFE = 'labor-force-employment-and-earnings';
const COSTS = `${LFE}/employment-benefits/employer-costs-per-hour`;
const ECI = `${LFE}/compensation-wages-and-earnings/employment-cost-index`;
const BENEFITS = `${LFE}/employment-benefits/employee-benefits`;
const GROUP_DIMS = ['employer', 'ncs_occupation', 'ncs_industry', 'bargaining', 'work_status', 'establishment_size', 'wage_level', 'region'];
export const NCS_MEASURES = {
  [COSTS]: { label: 'Employer costs per hour', dims: ['compensation_component', ...GROUP_DIMS] },
  [ECI]: { label: 'Employment cost index', dims: GROUP_DIMS },
  [BENEFITS]: { label: 'Employee benefits', dims: ['benefit', 'benefit_statistic', 'coverage', ...GROUP_DIMS] },
};

// ---------------------------------------------------------------------------
// Employers (owner codes) and worker groups: [label, words, parent].
const OWNERS = { 1: { key: 'civilian', label: 'Civilian workers (private industry and state and local government)', words: 'Civilian' },
  2: { key: 'private', label: 'Private industry', words: 'Private Industry', parent: 'civilian' },
  3: { key: 'state-local', label: 'State and local government', words: 'State and Local Government', parent: 'civilian' } };
const GROUPS = {
  'occupation:management-professional': ['Management, professional and related', 'Managers and Professionals'],
  'occupation:management-business-financial': ['Management, business and financial', 'Managers', 'management-professional'],
  'occupation:professional': ['Professional and related', 'Professionals', 'management-professional'],
  'occupation:teachers': ['Teachers', 'Teachers'],
  'occupation:k12-teachers': ['Preschool, elementary, middle, secondary and special education teachers', 'School Teachers', 'teachers'],
  'occupation:service': ['Service', 'Service Workers'],
  'occupation:sales-office': ['Sales and office', 'Sales and Office Workers'],
  'occupation:sales': ['Sales and related', 'Sales Workers', 'sales-office'],
  'occupation:office-admin': ['Office and administrative support', 'Office Workers', 'sales-office'],
  'occupation:natural-resources-construction-maintenance': ['Natural resources, construction and maintenance', 'Construction and Repair Workers'],
  'occupation:production-transportation': ['Production, transportation and material moving', 'Production and Transport Workers'],
  'occupation:production': ['Production', 'Production Workers', 'production-transportation'],
  'occupation:transportation-material-moving': ['Transportation and material moving', 'Transportation Workers', 'production-transportation'],
  'industry:goods': ['Goods-producing industries', 'Goods Production'], 'industry:construction': ['Construction', 'Construction', 'goods'],
  'industry:manufacturing': ['Manufacturing', 'Manufacturing', 'goods'], 'industry:service-providing': ['Service-providing industries', 'Service Industries'],
  'industry:trade-transportation-utilities': ['Trade, transportation and utilities', 'Trade and Transportation', 'service-providing'],
  'industry:information': ['Information', 'Information', 'service-providing'], 'industry:financial': ['Financial activities', 'Finance', 'service-providing'],
  'industry:professional-business': ['Professional and business services', 'Business Services', 'service-providing'],
  'industry:education-health': ['Education and health services', 'Education and Health', 'service-providing'],
  'industry:educational-services': ['Educational services', 'Education', 'education-health'], 'industry:schools': ['Schools', 'Schools', 'educational-services'],
  'industry:elementary-secondary': ['Elementary and secondary schools', 'K–12 Schools', 'educational-services'],
  'industry:colleges': ['Junior colleges, colleges and universities', 'Colleges', 'educational-services'],
  'industry:health-social-assistance': ['Health care and social assistance', 'Health Care', 'education-health'],
  'industry:hospitals': ['Hospitals', 'Hospitals', 'health-social-assistance'], 'industry:leisure-hospitality': ['Leisure and hospitality', 'Leisure and Hospitality', 'service-providing'],
  'industry:public-administration': ['Public administration', 'Public Administration', 'service-providing'],
  'bargaining:union': ['Union', 'Union'], 'bargaining:nonunion': ['Nonunion', 'Nonunion'],
  'work_status:full-time': ['Full time', 'Full-Time'], 'work_status:part-time': ['Part time', 'Part-Time'],
  'establishment_size:under-100': ['Fewer than 100 workers', 'Small Workplaces'], 'establishment_size:100-over': ['100 workers or more', 'Large Workplaces'],
  'wage_level:under-p10': ['Below the 10th percentile', 'Bottom Pay Tenth'], 'wage_level:p25-p50': ['25th to 50th percentile', 'Second Pay Quarter'],
  'wage_level:p50-p75': ['50th to 75th percentile', 'Third Pay Quarter'], 'wage_level:p90-over': ['90th percentile and above', 'Top Pay Tenth'],
  'wage_level:under-p25': ['Below the 25th percentile', 'Bottom Pay Quarter'], 'wage_level:p75-over': ['75th percentile and above', 'Top Pay Quarter'],
  'region:northeast': ['Northeast', 'Northeast'], 'region:new-england': ['New England', 'New England', 'northeast'], 'region:middle-atlantic': ['Middle Atlantic', 'Middle Atlantic States', 'northeast'],
  'region:south': ['South', 'South'], 'region:south-atlantic': ['South Atlantic', 'South Atlantic States', 'south'], 'region:east-south-central': ['East South Central', 'East South Central States', 'south'],
  'region:west-south-central': ['West South Central', 'West South Central States', 'south'], 'region:midwest': ['Midwest', 'Midwest'],
  'region:east-north-central': ['East North Central', 'East North Central States', 'midwest'], 'region:west-north-central': ['West North Central', 'West North Central States', 'midwest'],
  'region:west': ['West', 'West'], 'region:mountain': ['Mountain', 'Mountain States', 'west'], 'region:pacific': ['Pacific', 'Pacific States', 'west'],
};
const DIM = { occupation: 'ncs_occupation', industry: 'ncs_industry' };
let adjusted = null;
const adjustedIds = () => (adjusted ??= new Set(read().series.filter(s => s.seasonal === 'S').map(s => s.id)));
function groupOf(key) {
  if (key === 'all') return null;
  const [kind, value] = key.split(':');
  const [label, words, parent] = GROUPS[key];
  return { kind, dim: DIM[kind] ?? kind, value, label, words, parent };
}
/** "Private Union Workers", "State and Local Government Teachers", "Private Workers in Hospitals". */
const ADJ = { 1: 'Civilian', 2: 'Private', 3: 'State/Local' };
function who(owner, g) {
  const o = ADJ[owner];
  if (!g) return `${o} Workers`;
  if (g.kind === 'occupation') return `${o} ${g.words}`;
  if (g.kind === 'industry') return `${o} Workers in ${g.words}`;
  if (g.kind === 'bargaining' || g.kind === 'work_status') return `${o} ${g.words} Workers`;
  if (g.kind === 'establishment_size') return `${o} Workers at ${g.words}`;
  if (g.kind === 'wage_level') return `${o} Workers in the ${g.words}`;
  return `${o} Workers in the ${g.words}`;
}

// ---------------------------------------------------------------------------
// What is counted. cm and ci estimates; nb rows by estimate|datatype|provision.
const COMPONENTS = { '01': 'Total Compensation', '02': 'Wages and Salaries', '03': 'Benefits', '04': 'Paid Leave', '05': 'Vacation', '06': 'Holidays',
  '07': 'Sick Leave', '08': 'Personal Leave', '09': 'Supplemental Pay', 10: 'Overtime Pay', 11: 'Shift Pay', 12: 'Nonproduction Bonuses',
  13: 'Insurance', 14: 'Life Insurance', 15: 'Health Insurance', 16: 'Short-Term Disability', 17: 'Long-Term Disability',
  18: 'Retirement and Savings', 19: 'Defined Benefit Pensions', 20: 'Defined Contribution Plans', 21: 'Required Benefits',
  22: 'Social Security and Medicare', 23: 'Social Security', 24: 'Medicare', 25: 'Federal Unemployment Tax',
  26: 'State Unemployment Tax', 27: 'Workers’ Compensation' };
const COMPONENT_PARENT = { '02': '01', '03': '01', '04': '03', '05': '04', '06': '04', '07': '04', '08': '04', '09': '03', 10: '09', 11: '09', 12: '09',
  13: '03', 14: '13', 15: '13', 16: '13', 17: '13', 18: '03', 19: '18', 20: '18', 21: '03', 22: '21', 23: '22', 24: '22', 25: '21', 26: '21', 27: '21' };
const BENEFIT_ROWS = {
  '15|26|179': ['medical', 'participation', null], '15|26|240': ['dental', 'participation', null], '15|26|243': ['vision', 'participation', null],
  '15|26|246': ['prescription-drugs', 'participation', null], '15|20|185': ['medical', 'contribution-required', 'single'],
  '15|30|187': ['medical', 'monthly-contribution', 'single'], '15|20|214': ['medical', 'contribution-required', 'family'],
  '15|30|216': ['medical', 'monthly-contribution', 'family'], '90|26|320': ['retirement', 'participation', null],
  '90|26|291': ['defined-benefit', 'participation', null], '90|26|313': ['defined-contribution', 'participation', null],
  '90|28|319': ['retirement', 'access', null], '19|28|290': ['defined-benefit', 'access', null], '20|28|312': ['defined-contribution', 'access', null],
  '15|28|178': ['medical', 'access', null], '15|28|239': ['dental', 'access', null], '15|28|242': ['vision', 'access', null],
  '15|28|245': ['prescription-drugs', 'access', null], '06|33|073': ['paid-holidays', 'access', null], '07|33|087': ['paid-sick-leave', 'access', null],
  '05|33|030': ['paid-vacation', 'access', null], '86|33|348': ['paid-personal-leave', 'access', null], '84|33|346': ['jury-duty-leave', 'access', null],
  '87|33|349': ['paid-family-leave', 'access', null], '88|33|350': ['unpaid-family-leave', 'access', null], '56|33|351': ['child-care', 'access', null],
  '73|33|357': ['flexible-workplace', 'access', null],
  '66|33|355': ['subsidized-commuting', 'access', null],
  '12|28|133': ['nonproduction-bonuses', 'access', null], '12|28|134': ['profit-sharing-bonus', 'access', null],
  '12|28|136': ['end-of-year-bonus', 'access', null],
};
// [label, words after "Access to" / "Enrolled in", parent]
const BENEFITS_TEXT = {
  medical: ['Medical care', 'Medical Care', 'health-care'], dental: ['Dental care', 'Dental Care', 'health-care'], vision: ['Vision care', 'Vision Care', 'health-care'],
  'prescription-drugs': ['Outpatient prescription drug coverage', 'Drug Coverage', 'health-care'], 'health-care': ['Health care', 'Health Care'],
  retirement: ['Retirement plans', 'Retirement Plan'], 'defined-benefit': ['Defined benefit pensions', 'Pension', 'retirement'],
  'defined-contribution': ['Defined contribution plans', '401(k)-Type Plan', 'retirement'], 'paid-holidays': ['Paid holidays', 'Paid Holidays', 'leave'],
  'paid-sick-leave': ['Paid sick leave', 'Paid Sick Leave', 'leave'], 'paid-vacation': ['Paid vacation', 'Paid Vacation', 'leave'],
  'paid-personal-leave': ['Paid personal leave', 'Paid Personal Leave', 'leave'], 'jury-duty-leave': ['Paid jury duty leave', 'Paid Jury Duty Leave', 'leave'],
  'paid-family-leave': ['Paid family leave', 'Paid Family Leave', 'leave'], 'unpaid-family-leave': ['Unpaid family leave', 'Unpaid Family Leave', 'leave'],
  leave: ['Leave', 'Leave'], 'child-care': ['Employer help with child care', 'Child Care Help'], 'flexible-workplace': ['Flexible workplace', 'Flexible Workplace'],
  'subsidized-commuting': ['Subsidized commuting', 'Subsidized Commuting'], 'nonproduction-bonuses': ['Nonproduction bonuses', 'Bonus'],
  'profit-sharing-bonus': ['Cash profit-sharing bonuses', 'Profit-Sharing Bonus', 'nonproduction-bonuses'],
  'end-of-year-bonus': ['End-of-year bonuses', 'End-of-Year Bonus', 'nonproduction-bonuses'],
};
const STATISTICS = { access: 'Percent with access', participation: 'Percent participating', 'contribution-required': 'Percent of participants who must contribute',
  'monthly-contribution': 'Average monthly employee contribution' };

function kindOf(s) {
  const r = s.row;
  if (s.survey === 'cm') return { measure: COSTS, unit: '$', form: 'average', labels: { compensation_component: r.estimate } };
  if (s.survey === 'ci') return r.periodicity === 'I' ? { measure: ECI, unit: 'index', form: 'index', labels: {} } : { measure: ECI, unit: '%', form: 'growth-rate', labels: {} };
  const [benefit, statistic, coverage] = BENEFIT_ROWS[`${r.estimate}|${r.datatype}|${r.provision}`];
  return { measure: BENEFITS, unit: statistic === 'monthly-contribution' ? '$' : '%', form: statistic === 'monthly-contribution' ? 'average' : 'rate',
    labels: { benefit, benefit_statistic: statistic, ...(coverage ? { coverage } : {}) }, benefit, statistic, coverage };
}
function nameOf(s, k, g) {
  const w = who(s.owner, g);
  const allCivilian = s.owner === '1' && !g;
  if (s.survey === 'cm') {
    const c = COMPONENTS[s.row.estimate];
    const base = s.row.estimate === '01' ? 'Compensation Cost per Hour' : s.row.estimate === '02' ? 'Wages and Salaries per Hour' : `Hourly ${c} Cost`;
    return allCivilian ? base : `${base}, ${w}`;
  }
  if (s.survey === 'ci') {
    // As the CPS: "(Unadjusted)" only where BLS prints the same series seasonally adjusted too.
    const base = `Employment Cost Index${s.row.periodicity === 'I' ? '' : ' Change'}`;
    const twin = s.seasonal === 'U' && adjustedIds().has(`CIS${s.id.slice(3)}`);
    return `${allCivilian ? base : `${base}, ${w}`}${twin ? ' (Unadjusted)' : ''}`;
  }
  const b = BENEFITS_TEXT[k.benefit][1];
  const cov = k.coverage === 'single' ? 'Single' : 'Family';
  if (k.statistic === 'access') return `${b} Access, ${w}`;
  if (k.statistic === 'participation') return `${b} Enrollment, ${w}`;
  if (k.statistic === 'contribution-required') return `Share Paying for ${cov} Coverage, ${w}`;
  return `Monthly ${cov}-Coverage Premium, ${w}`;
}
const whoText = (owner, g) => `${OWNERS[owner].label.toLowerCase().replace(/^civilian workers.*$/, 'civilian workers')}${g ? `, ${GROUP_TEXT[g.kind]}: ${g.label.toLowerCase()}` : ''}`;
const GROUP_TEXT = { occupation: 'occupation', industry: 'industry', bargaining: 'bargaining status', work_status: 'work schedule', establishment_size: 'establishment size',
  wage_level: 'average hourly wage (private industry percentiles)', region: 'region or division' };
function describe(s, k, g) {
  const w = whoText(s.owner, g);
  const texts = read().texts;
  let what;
  if (s.survey === 'cm') what = `Employer cost per hour worked for ${texts['cm.estimate'][s.row.estimate].toLowerCase()}, ${w}, in dollars, quarterly (Employer Costs for Employee Compensation)`;
  else if (s.survey === 'ci') what = `The Employment Cost Index for total compensation, ${w}: ${texts['ci.periodicity'][s.row.periodicity].toLowerCase()} (December 2005 = 100), quarterly${s.seasonal === 'S' ? ', seasonally adjusted' : ', not seasonally adjusted'}`;
  else what = `${STATISTICS[k.statistic]}${k.statistic === 'monthly-contribution' ? ' (dollars, flat-amount plans)' : ''}: ${texts['nb.provision'][s.row.provision].toLowerCase()} (${w}), yearly as of March`;
  return `${what}, as BLS's National Compensation Survey prints it (series ${s.id}).`;
}

// Series BLS lists but prints only as "-": state and local governments pay no federal unemployment tax.
const NO_VALUES = new Set(['CMU3250000000000D']);

/** Every series, from ncs-series.json: { slug, source: 'bls-bulk', source_id, file, frequency, name, … }. */
export function ncsSeries(existing = []) {
  const have = new Set(existing.filter(s => s.source === 'bls-bulk').map(s => s.source_id));
  const out = [];
  for (const s of read().series) {
    if (have.has(s.id) || NO_VALUES.has(s.id)) continue;
    const g = groupOf(s.group);
    const k = kindOf(s);
    const labels = { measure: k.measure, form: k.form, employer: OWNERS[s.owner].key, ...k.labels, ...(g ? { [g.dim]: g.value } : {}),
      ...(s.survey === 'ci' ? { seasonal: s.seasonal === 'S' ? 'sa' : 'nsa' } : {}) };
    out.push({
      slug: `ncs--${s.id.toLowerCase()}`, source: 'bls-bulk', source_id: s.id, frequency: s.periods === 'Q' ? 'quarterly' : 'annual',
      file: `${s.survey}/${s.survey}.data.1.AllData`, name: nameOf(s, k, g), unit: k.unit, category: 'unemployment', labels, description: describe(s, k, g),
    });
  }
  return out;
}

export const ncsNameProblems = () => ncsSeries().flatMap(s => nameProblems(s.name).map(p => `${s.slug}: “${s.name}” ${p}`));

/** The series printing an Abstract table's rows (coverage `ncs:654`), by BLS id. */
export function ncsTable(table) {
  const ids = read().series.filter(s => s.tables.includes(String(table))).map(s => s.id);
  return ids.length ? new Set(ids) : null;
}

/** The breakdowns and their values ({ id: { label, values: { key: label | { label, parent } } } }). */
export function ncsDimensions() {
  const v = (label, parent) => (parent ? { label, parent } : label);
  const dims = {
    employer: { label: 'Employer', values: Object.fromEntries(Object.values(OWNERS).map(o => [o.key, v(o.label, o.parent)])) },
    compensation_component: { label: 'Paid as', values: Object.fromEntries(Object.entries(COMPONENTS).map(([c, l]) => [c, v(read().texts['cm.estimate']?.[c] ?? l, COMPONENT_PARENT[c])])) },
    benefit: { label: 'Benefit', values: Object.fromEntries(Object.entries(BENEFITS_TEXT).map(([key, [label, , parent]]) => [key, v(label, parent)])) },
    benefit_statistic: { label: 'Counted', values: STATISTICS },
    coverage: { label: 'Coverage', values: { single: 'Single coverage', family: 'Family coverage' } },
  };
  for (const key of new Set(read().series.map(s => s.group))) {
    const g = groupOf(key);
    if (!g) continue;
    dims[g.dim] ??= { label: { ncs_occupation: 'Occupation (NCS)', ncs_industry: 'Industry (NCS)', bargaining: 'Union', work_status: 'Works', establishment_size: 'Employer size', wage_level: 'Pay level', region: 'Region' }[g.dim], values: {} };
    dims[g.dim].values[g.value] = v(g.label, g.parent);
  }
  return dims;
}
