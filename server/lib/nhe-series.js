// CMS's National Health Expenditure Accounts (Office of the Actuary), collected for the Statistical Abstract's Section 3
// tables 134–141 (Phase 5c): spending on health care in the United States by calendar year, as CMS prints it in its
// historical files (released January 2026, data through 2024), read from the zips in the data folder.
//
// - NHE2024.csv ("type of service and source of funds"): a block of rows per type of spending (total, health
//   consumption, personal health care, hospital care, …, structures and equipment), each block's rows the sources of
//   funds, indented under the row they belong to (out of pocket; health insurance, then Medicare, Medicaid with its
//   federal and state and local shares, …). Millions of dollars, 1960–2024; "-" is not applicable (Medicare and
//   Medicaid began in July 1966, CHIP in 1998). Its POPULATION row is Census's, not read.
// - NHE24_Summary.csv (Table 1): per capita amounts, annual percent change, percent distribution and the share of GDP,
//   as CMS prints them. Its amounts in billions repeat NHE2024.csv's millions; its population and GDP rows are Census's
//   and BEA's; neither is read.
// - Table 5 of the NHE tables (nhe-tables.zip): spending by sponsor (who ultimately pays: businesses, households,
//   governments), billions of dollars, 1987–2024. Its percent change and distribution rows are not read (the first row
//   of each is printed as a fraction, the rest as percents).
//
// A series printed by two files is read from the first listed (FILES order), so NHE2024.csv's millions win.

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { mirrorFile } from './data-dir.js';
import { parseCsvRows } from './parse-fjc-justices.js';
import { readXlsx } from './xlsx.js';
import { nameProblems } from './series-names.js';

export const NHE_SERIES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'data', 'nhe-series.json');
let cache = null;
/** Every series of these files, from nhe-series.json ([] before it is built). */
export const nheSeries = () => (cache ??= fs.existsSync(NHE_SERIES_FILE) ? JSON.parse(fs.readFileSync(NHE_SERIES_FILE, 'utf8')).series : []);

const ZIPS = 'https://www.cms.gov/files/zip/';
const EDITION = 'CMS Office of the Actuary, National Health Expenditure Accounts, historical data 1960–2024 (released January 2026)';
export const FILES = [
  { id: 'NHE2024', url: `${ZIPS}national-health-expenditures-type-service-source-funds-cy-1960-2024.zip`, member: 'NHE2024.csv', abstract: [135, 136, 138, 139, 141] },
  { id: 'Table 1', url: `${ZIPS}nhe-summary-including-share-gdp-cy-1960-2024.zip`, member: 'NHE24_Summary.csv', abstract: [134, 137] },
  { id: 'Table 5', url: `${ZIPS}nhe-tables.zip`, member: 'Table 05 National Health Expenditures by Type of Sponsor.xlsx', abstract: [140] },
];

export const MEASURE = 'health-and-nutrition/health-expenditures/national-health-expenditures';
export const NHE_MEASURES = { [MEASURE]: { label: 'National health expenditures', dims: ['health_spending', 'health_payer', 'health_sponsor'] } };

// Types of spending: CMS's label, the name's words (`short` where a long source of funds would pass 80 characters), and
// the parent in CMS's accounts (none for the total).
const SPENDING = {
  'health-consumption': { label: 'Health consumption expenditures', name: 'Health Consumption Spending' },
  'personal-health-care': { label: 'Personal health care', name: 'Personal Health Care Spending', parent: 'health-consumption' },
  hospital: { label: 'Hospital care', name: 'Hospital Spending', parent: 'personal-health-care' },
  'physician-clinical': { label: 'Physician and clinical services', name: 'Physician and Clinical Spending', short: 'Physician and Clinic Spending', parent: 'personal-health-care' },
  dental: { label: 'Dental services', name: 'Dental Spending', parent: 'personal-health-care' },
  'other-professional': { label: 'Other professional services', name: 'Other Practitioner Spending', parent: 'personal-health-care' },
  'home-health': { label: 'Home health care', name: 'Home Health Care Spending', parent: 'personal-health-care' },
  'other-nondurable': { label: 'Other non-durable medical products', name: 'Nondurable Medical Products Spending', parent: 'personal-health-care' },
  'prescription-drugs': { label: 'Prescription drugs', name: 'Prescription Drug Spending', parent: 'personal-health-care' },
  'durable-equipment': { label: 'Durable medical equipment', name: 'Medical Equipment Spending', parent: 'personal-health-care' },
  'nursing-care': { label: 'Nursing care facilities and continuing care retirement communities', name: 'Nursing Home Spending', parent: 'personal-health-care' },
  'other-health-residential': { label: 'Other health, residential, and personal care', name: 'Other Health and Residential Care Spending', short: 'Residential Care Spending', parent: 'personal-health-care' },
  'administration-insurance': { label: 'Government administration and net cost of health insurance', name: 'Health Administration and Insurance Costs', short: 'Administrative Costs', parent: 'health-consumption' },
  'administration-state-local': { label: 'State and local government administration', name: 'State and Local Health Administration Costs', short: 'State and Local Administration', parent: 'administration-insurance' },
  'administration-federal': { label: 'Federal government administration', name: 'Federal Health Administration Costs', parent: 'administration-insurance' },
  'net-cost-insurance': { label: 'Net cost of health insurance (non-medical insurance expenditures)', name: 'Net Cost of Health Insurance', parent: 'administration-insurance' },
  'public-health': { label: 'Government public health activities', name: 'Public Health Spending', parent: 'health-consumption' },
  investment: { label: 'Investment', name: 'Health Investment Spending' },
  research: { label: 'Research', name: 'Health Research Spending', parent: 'investment' },
  'structures-equipment': { label: 'Structures and equipment', name: 'Health Structures and Equipment Spending', parent: 'investment' },
  structures: { label: 'Structures', name: 'Health Care Construction Spending', parent: 'structures-equipment' },
  equipment: { label: 'Equipment', name: 'Health Care Equipment Spending', parent: 'structures-equipment' },
};
const TOTAL_NAME = 'National Health Spending';
const spendingName = key => (key ? SPENDING[key].name : TOTAL_NAME);

// Sources of funds: CMS's label, the words after a spending name, and the parent row.
const PAYERS = {
  'out-of-pocket': { label: 'Out of pocket', name: 'Paid Out of Pocket' },
  'health-insurance': { label: 'Health insurance', name: 'Paid by Health Insurance' },
  'private-insurance': { label: 'Private health insurance', name: 'Paid by Private Insurance', parent: 'health-insurance' },
  medicare: { label: 'Medicare', name: 'Paid by Medicare', parent: 'health-insurance' },
  medicaid: { label: 'Medicaid (Title XIX)', name: 'Paid by Medicaid', parent: 'health-insurance' },
  'medicaid-federal': { label: 'Medicaid, federal', name: 'Paid by Federal Medicaid', parent: 'medicaid' },
  'medicaid-state-local': { label: 'Medicaid, state and local', name: 'Paid by State and Local Medicaid', parent: 'medicaid' },
  chip: { label: 'CHIP (Title XIX and Title XXI)', name: 'Paid by CHIP', parent: 'health-insurance' },
  'chip-federal': { label: 'CHIP, federal', name: 'Paid by Federal CHIP', parent: 'chip' },
  'chip-state-local': { label: 'CHIP, state and local', name: 'Paid by State and Local CHIP', parent: 'chip' },
  defense: { label: 'Department of Defense', name: 'Paid by the Defense Department', parent: 'health-insurance' },
  'veterans-affairs': { label: 'Department of Veterans Affairs', name: 'Paid by Veterans Affairs', parent: 'health-insurance' },
  'other-third-party': { label: 'Other third party payers and programs', name: 'Paid by Other Third Parties' },
  worksite: { label: 'Worksite health care', name: 'Paid by Worksite Health Care', parent: 'other-third-party' },
  'other-private-revenues': { label: 'Other private revenues', name: 'Paid by Other Private Revenues', parent: 'other-third-party' },
  'indian-health-service': { label: 'Indian Health Service', name: 'Paid by the Indian Health Service', parent: 'other-third-party' },
  'workers-compensation': { label: 'Workers’ compensation', name: 'Paid by Workers’ Compensation', parent: 'other-third-party' },
  'general-assistance': { label: 'General assistance', name: 'Paid by General Assistance', parent: 'other-third-party' },
  'maternal-child-health': { label: 'Maternal and child health', name: 'Paid by Maternal and Child Health', parent: 'other-third-party' },
  'maternal-child-health-federal': { label: 'Maternal and child health, federal', name: 'Paid by Federal Maternal and Child Health', parent: 'maternal-child-health' },
  'maternal-child-health-state-local': { label: 'Maternal and child health, state and local', name: 'Paid by State and Local Maternal and Child Health', parent: 'maternal-child-health' },
  'vocational-rehabilitation': { label: 'Vocational rehabilitation', name: 'Paid by Vocational Rehabilitation', parent: 'other-third-party' },
  'vocational-rehabilitation-federal': { label: 'Vocational rehabilitation, federal', name: 'Paid by Federal Vocational Rehabilitation', parent: 'vocational-rehabilitation' },
  'vocational-rehabilitation-state-local': { label: 'Vocational rehabilitation, state and local', name: 'Paid by State and Local Vocational Rehabilitation', parent: 'vocational-rehabilitation' },
  'other-federal-programs': { label: 'Other federal programs', name: 'Paid by Other Federal Programs', parent: 'other-third-party' },
  samhsa: { label: 'SAMHSA', name: 'Paid by SAMHSA', parent: 'other-third-party' },
  'other-state-local-programs': { label: 'Other state and local programs', name: 'Paid by Other State and Local Programs', parent: 'other-third-party' },
  'school-health': { label: 'School health', name: 'Paid by School Health Programs', parent: 'other-third-party' },
  'cms-programs': { label: 'CMS programs (Medicare, Medicaid and CHIP)', name: 'Paid by Medicare, Medicaid and CHIP' },
  federal: { label: 'Federal government', name: 'Paid by the Federal Government' },
  'state-local': { label: 'State and local governments', name: 'Paid by State and Local Governments' },
  private: { label: 'Private funds', name: 'Paid from Private Funds' },
};
// NHE2024.csv's row labels → a source of funds, or (ROW_SPENDING) a type of spending printed inside a block.
const PAYER_ROWS = {
  'out of pocket': 'out-of-pocket', 'health insurance': 'health-insurance', 'private health insurance': 'private-insurance', medicare: 'medicare',
  'medicaid (title xix)': 'medicaid', 'chip (title xix and title xxi)': 'chip', 'department of defense': 'defense',
  'department of veterans affairs': 'veterans-affairs', 'other third party payers and programs': 'other-third-party',
  'worksite health care': 'worksite', 'other private revenues': 'other-private-revenues', 'indian health services': 'indian-health-service',
  "workers' compensation": 'workers-compensation', 'general assistance': 'general-assistance', 'maternal/child health': 'maternal-child-health',
  'vocational rehabilitation': 'vocational-rehabilitation', 'other federal programs': 'other-federal-programs', samhsa: 'samhsa',
  'other state and local programs': 'other-state-local-programs', 'school health': 'school-health',
  'total cms programs (medicaid, chip and medicare)': 'cms-programs',
  // Funds of public health, research and structures and equipment.
  'federal funds': 'federal', 'state/local funds': 'state-local', "federal gov't": 'federal', "state and local gov't": 'state-local', private: 'private',
};
const SHARE_ROWS = { federal: 'federal', 'state and local': 'state-local' };
const ROW_SPENDING = {
  'public health activity': 'public-health', investment: 'investment', research: 'research',
  'structures & equipment': 'structures-equipment', structures: 'structures', equipment: 'equipment',
};
// Block headings (rows not indented).
const BLOCKS = {
  'total national health expenditures': null, 'health consumption expenditures': 'health-consumption', 'personal health care': 'personal-health-care',
  'total hospital expenditures': 'hospital', 'total physician and clinical expenditures': 'physician-clinical',
  'total dental services expenditures': 'dental', 'total other professional services expenditures': 'other-professional',
  'total home health care expenditures': 'home-health', 'other non-durable medical products expenditures': 'other-nondurable',
  'total prescription drug expenditures': 'prescription-drugs', 'total durable medical equipment expenditures': 'durable-equipment',
  'total nursing care facilities and continuing care retirement communities': 'nursing-care',
  'total other health, residential, and personal care expenditures': 'other-health-residential',
  'total administration and total non-medical insurance expenditures': 'administration-insurance',
  'state and local administration expenditures': 'administration-state-local', 'federal administration expenditures': 'administration-federal',
  'non-medical insurance expenditures': 'net-cost-insurance', 'public health activity': 'public-health', research: 'research',
  'total structures and equipment': 'structures-equipment',
};

// Table 1's row labels (in each of its parts) → a type of spending; null is the total.
const SUMMARY_ROWS = {
  'national health expenditures': null, 'health consumption expenditures': 'health-consumption', 'personal health care': 'personal-health-care',
  'government administration and non-medical insurance expenditures': 'administration-insurance',
  'government public health activities': 'public-health', investment: 'investment',
};
// Table 1's parts, by the heading row that opens each.
const SUMMARY_PARTS = [
  { match: /^National Health Expenditures \(Amount in Billions\)/, form: null },
  { match: /^National Health Expenditures \(Annual Percent Change\)/, form: 'growth-rate', unit: '%' },
  { match: /^National Health Expenditures \(Percent Distribution\)/, form: 'share-of-total', unit: '%' },
  { match: /^National Health Expenditures \(Per Capita Amount\)/, form: 'per-person', unit: '$' },
  { match: /^National Health Expenditures as a Percent of Gross Domestic Product/, form: 'share-of-gdp', unit: '%' },
];

// Table 5's sponsors: CMS's label, the words after "National Health Spending", the parent.
const SPONSORS = {
  private: { label: 'Business, households and other private', name: 'Financed by Private Sponsors' },
  business: { label: 'Private business', name: 'Financed by Private Businesses', parent: 'private' },
  household: { label: 'Households', name: 'Financed by Households', parent: 'private' },
  'other-private': { label: 'Other private sponsors', name: 'Financed by Other Private Sponsors', parent: 'private' },
  government: { label: 'Government', name: 'Financed by Government' },
  federal: { label: 'Federal government', name: 'Financed by the Federal Government', parent: 'government' },
  'state-local': { label: 'State and local governments', name: 'Financed by State and Local Governments', parent: 'government' },
};
const SPONSOR_ROWS = {
  'business, households and other private': 'private', 'private business': 'business', household: 'household',
  'other private sponsors': 'other-private', government: 'government', federal: 'federal', 'state and local': 'state-local',
};

const text = c => String(c ?? '').replace(/\s+/g, ' ').trim();
const key = label => text(label).replace(/\*+$/, '').replace(/(?<=[A-Za-z)])\d+$/, '').trim().toLowerCase();
/** "27,122" → 27122; "-", "" → null. */
const number = c => {
  const t = text(c).replace(/,/g, '');
  return /^-?\d+(\.\d+)?(E-?\d+)?$/i.test(t) ? Number(t) : null;
};
/** Table 5's cells carry float noise ("576.70000000000005"); CMS prints one decimal. */
const tenths = v => Math.round(v * 10) / 10;

// ---------------------------------------------------------------------------
// Reading the zips: each is unzipped once into a temporary folder.

const unzipped = new Map();
function memberFile(f) {
  const zip = mirrorFile(f.url);
  if (!fs.existsSync(zip)) throw new Error(`no file at ${zip}; run fetch-downloads.js first`);
  if (!unzipped.has(zip)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'govgraph-nhe-'));
    execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);
    process.once('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
    unzipped.set(zip, dir);
  }
  return path.join(unzipped.get(zip), f.member);
}
const grids = new Map();
/** A file's rows as cells (CSV read as Latin-1: a note line carries a stray byte). */
function rowsOf(f) {
  if (!grids.has(f.id)) {
    const file = memberFile(f);
    grids.set(f.id, file.endsWith('.xlsx') ? readXlsx(file) : parseCsvRows(fs.readFileSync(file, 'latin1')));
  }
  return grids.get(f.id);
}

/** The years across the heading row (the first row whose cells after the first are years). */
function yearColumns(rows) {
  const i = rows.findIndex(r => r.slice(1, 4).every(c => /^(19|20)\d{2}$/.test(text(c))));
  if (i < 0) throw new Error('nhe: no row of years');
  return { head: i, years: rows[i].map((c, j) => (j > 0 && /^(19|20)\d{2}$/.test(text(c)) ? Number(text(c)) : null)) };
}

/**
 * One file's cells as [{ labels, row, values: [[year, value]] }]: `labels` the series' breakdowns (health_spending,
 * health_payer, health_sponsor; form), `row` the file's own labels for the publisher's title.
 */
function fileCells(f) {
  const rows = rowsOf(f);
  const { head, years } = yearColumns(rows);
  const valuesOf = r => years.flatMap((y, j) => (y && number(r[j]) !== null ? [[y, number(r[j])]] : []));
  const out = [];
  if (f.id === 'NHE2024') {
    let block;
    let blockLabel;
    let ctx = null; // the row the federal and state and local shares belong to: { spending, payer }
    for (const r of rows.slice(head + 1)) {
      const raw = String(r[0] ?? '');
      const k = key(raw);
      if (!k || /^\*/.test(text(raw)) || /^(note|source):/.test(k)) continue;
      if (k === 'population') { block = undefined; continue; }
      if (!/^\s/.test(raw) && k in BLOCKS && !(k === 'total cms programs (medicaid, chip and medicare)')) {
        block = BLOCKS[k];
        blockLabel = text(raw);
        ctx = { spending: block, payer: null, row: null };
        out.push({ labels: { health_spending: block, health_payer: null, unit: '$m' }, row: blockLabel, values: valuesOf(r) });
        continue;
      }
      if (block === undefined) throw new Error(`nhe: row "${text(raw)}" outside a block`);
      let spending = block;
      let payer;
      if (k in ROW_SPENDING && /^\s/.test(raw)) {
        spending = ROW_SPENDING[k];
        payer = null;
        ctx = { spending, payer: null, row: text(raw) };
      } else if (k in SHARE_ROWS) {
        if (!ctx) throw new Error(`nhe: share "${text(raw)}" with nothing above it`);
        spending = ctx.spending;
        payer = ctx.payer ? `${ctx.payer}-${SHARE_ROWS[k]}` : SHARE_ROWS[k];
      } else if (k in PAYER_ROWS) {
        payer = PAYER_ROWS[k];
        // Private, federal and state and local funds belong to the type of spending above them (research, structures).
        if (['private', 'federal', 'state-local'].includes(payer)) spending = ctx.spending;
        else ctx = { spending: block, payer, row: text(raw) };
      } else throw new Error(`nhe: no meaning for row "${text(raw)}" under "${blockLabel}"`);
      if (!(payer === null || PAYERS[payer])) throw new Error(`nhe: no source of funds "${payer}"`);
      // A share ("Federal") or a type of spending's funds ("Private") is named with the row above it.
      const above = (k in SHARE_ROWS || ['private', 'federal', 'state-local'].includes(payer)) && ctx.row ? ` / ${ctx.row}` : '';
      out.push({ labels: { health_spending: spending, health_payer: payer, unit: '$m' }, row: `${blockLabel}${above} / ${text(raw)}`, values: valuesOf(r) });
    }
  } else if (f.id === 'Table 1') {
    let part = null;
    let partLabel = null;
    for (const r of rows.slice(head + 1)) {
      const label = text(r[0]);
      const opens = SUMMARY_PARTS.find(p => p.match.test(label));
      if (opens) { part = opens; partLabel = label; }
      if (!part) continue;
      if (/^U\.S\. Population|^Gross Domestic Product/.test(label)) continue; // Census's and BEA's
      if (/^\d?(U\.S\.|NOTE|SOURCE)/.test(label)) break;
      if (!part.form) continue;
      const spending = opens ? null : SUMMARY_ROWS[key(label)];
      if (spending === undefined) throw new Error(`nhe: Table 1 row "${label}"`);
      if (part.form === 'share-of-total' && spending === null) continue; // 100 every year
      out.push({ labels: { health_spending: spending, health_payer: null, form: part.form, unit: part.unit }, row: opens ? label : `${partLabel} / ${label}`, values: valuesOf(r) });
    }
  } else {
    for (const r of rows.slice(head + 1)) {
      const label = text(r[0]);
      if (/^Annual Percent Change$/.test(text(r[1]))) break;
      if (!label) continue;
      const k = key(label);
      if (k === 'national health expenditures') continue; // NHE2024.csv's total, in millions
      const sponsor = SPONSOR_ROWS[k];
      if (!sponsor) throw new Error(`nhe: Table 5 row "${label}"`);
      out.push({ labels: { health_sponsor: sponsor, unit: '$bn' }, row: label.replace(/\d+$/, ''), values: valuesOf(r).map(([y, v]) => [y, tenths(v)]) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Series

const slugOf = l => ['health-spending', l.health_spending, l.health_payer && `paid-by-${l.health_payer}`, l.health_sponsor && `sponsor-${l.health_sponsor}`,
  l.form && l.form !== 'level' && l.form].filter(Boolean).join('--');

function nameOf(l) {
  const spending = spendingName(l.health_spending);
  if (l.health_sponsor) return `${TOTAL_NAME} ${SPONSORS[l.health_sponsor].name}`;
  if (l.form === 'per-person') return `${spending} per Person`;
  if (l.form === 'share-of-gdp') return `${spending} as a Share of GDP`;
  if (l.form === 'growth-rate') return `Growth in ${spending}`;
  if (l.form === 'share-of-total') return `${spending} as a Share of All Health Spending`;
  if (!l.health_payer) return spending;
  const name = `${spending} ${PAYERS[l.health_payer].name}`;
  return name.length > 80 && SPENDING[l.health_spending]?.short ? `${SPENDING[l.health_spending].short} ${PAYERS[l.health_payer].name}` : name;
}

const lower = s => s[0].toLowerCase() + s.slice(1);
function whatOf(l) {
  const spending = l.health_spending ? `spending on ${lower(SPENDING[l.health_spending].label)}` : 'national health expenditures (all spending on health care, public health, research and health care structures and equipment)';
  if (l.health_sponsor) return `national health expenditures financed by ${lower(SPONSORS[l.health_sponsor].label)} (the sponsor: who ultimately pays, through premiums, taxes and payroll taxes, or directly), in billions of dollars`;
  if (l.form === 'per-person') return `${spending} per person in the United States, in dollars`;
  if (l.form === 'share-of-gdp') return `${spending} as a percent of gross domestic product`;
  if (l.form === 'growth-rate') return `the percent change in ${spending} from the year before`;
  if (l.form === 'share-of-total') return `${spending} as a percent of national health expenditures`;
  const paid = l.health_payer === 'out-of-pocket' ? ', paid out of pocket' : l.health_payer ? `, paid by ${lower(PAYERS[l.health_payer].label)}` : '';
  return `${spending}${paid}, in millions of dollars`;
}

/** Every series of the files (for build-nhe-series.js): [{ slug, source: 'nhe', url, parts, labels, name, unit, … }]. */
export function buildNheSeries() {
  const bySlug = new Map();
  const bad = [];
  for (const f of FILES) {
    for (const cell of fileCells(f)) {
      if (!cell.values.length) continue; // not applicable in every year
      const { unit, form = 'level', ...dims } = cell.labels;
      const labels = Object.fromEntries(Object.entries(dims).filter(([, v]) => v));
      const slug = slugOf({ ...labels, form });
      if (bySlug.has(slug)) continue; // printed by an earlier file
      const name = nameOf({ ...labels, form });
      for (const p of nameProblems(name)) bad.push(`${slug}: “${name}” ${p}`);
      const what = whatOf({ ...labels, form });
      const [first, last] = [cell.values[0][0], cell.values.at(-1)[0]];
      bySlug.set(slug, {
        slug, source: 'nhe', source_id: `${f.id}: ${cell.row}`, url: f.url, frequency: 'annual', category: 'health', unit, name,
        labels: { measure: MEASURE, form, ...labels },
        parts: [{ file: f.id, member: f.member, row: cell.row, labels: cell.labels }],
        abstract: f.abstract,
        description: `${what[0].toUpperCase()}${what.slice(1)}, by calendar year, ${first}–${last}, as CMS prints it. ${EDITION}, ${f.member}.`,
      });
    }
  }
  if (bad.length) throw new Error(`nhe: names that break the rules:\n${bad.join('\n')}`);
  return [...bySlug.values()];
}

/** One series' observations, read from its file. */
export function readNheSeries(s) {
  const [part] = s.parts;
  const f = FILES.find(x => x.id === part.file);
  const cell = fileCells(f).find(c => JSON.stringify(c.labels) === JSON.stringify(part.labels));
  if (!cell?.values.length) throw new Error(`${s.slug}: nothing at "${part.row}" in ${f.member}`);
  return { description: s.description, observations: cell.values.map(([y, v]) => [`${y}-01-01`, String(v)]), skipped: 0 };
}

/** The file's title and row, for the publisher's title. */
export function nheTitle(s) {
  const [part] = s.parts;
  const f = FILES.find(x => x.id === part.file);
  const title = text(rowsOf(f)[0][0]);
  return `${title}: ${part.row}`;
}

const tree = defs => Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, { label: d.label, ...(d.parent ? { parent: d.parent } : {}) }]));
/** The breakdowns these files add ({ id: { label, values: { key: { label, parent } } } }). */
export function nheDimensions() {
  return {
    health_spending: { label: 'Spent on', values: tree(SPENDING) },
    health_payer: { label: 'Paid by (source of funds)', values: tree(PAYERS) },
    health_sponsor: { label: 'Financed by (sponsor)', values: tree(SPONSORS) },
  };
}
