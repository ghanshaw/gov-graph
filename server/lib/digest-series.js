// NCES's Digest of Education Statistics, collected for the Statistical Abstract's Section 4, Education (Phase 5c):
// the newest edition of each Digest table on disk (nces.ed.gov/programs/digest/dNN/tables/xls/tabnNNN.NN.xlsx), read
// as printed. Most of the surveys the Abstract cites (Common Core of Data, IPEDS, NAEP, the teacher and school surveys)
// publish their state and national tables here; the Digest also reprints other publishers' figures (NEA's salaries, the
// College Board's SAT scores), which it names in each table's source.
//
// Every Digest table has one layout: the title, a note in brackets ("[In thousands]"), heading rows, a row of column
// numbers ("1", "2", …: a value's column carries a number; the unnumbered columns beside it hold footnote marks, flags
// and standard errors, not read), the body, then the symbols, footnotes, note and source. A heading spanning several
// columns is printed in each (or only in the first; `readDigest` carries it right under the same heading above). Rows
// are years (`years: "rows"`), or places or groups with the years as columns (`years: "columns"`), or one year named in
// the title (`years: "title"`). A body row with no values heads the rows under it ("School level"), and an indent says
// a row's depth where the workbook sets one.
//
// `server/seed/data/digest-tables.json` (hand-kept) says, for each Digest table used, which Abstract tables it answers,
// its measure and unit, what each heading level and row level is (a breakdown, or a state), and how its series are
// named. A year whose label carries the footnote "Projected" is a projection: its own series ("Projected …",
// `estimate: projected`), never joined to the printed years. Values are stored as the workbook holds them (thousands
// stay thousands), at the decimals each cell's format prints (the workbooks carry more: a pupil/teacher ratio of
// 27.4331712597 printed 27.4); an old .xls without formats is cleaned to twelve significant digits.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { nameProblems, MAX_NAME } from './series-names.js';
import { stateByName } from './population/places.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DIGEST_SERIES_FILE = path.join(HERE, '..', 'seed', 'data', 'digest-series.json');
export const DIGEST_TABLES_FILE = path.join(HERE, '..', 'seed', 'data', 'digest-tables.json');
let cache = null;
let config = null;
/** Every series of these tables, from digest-series.json ([] before it is built). */
export const digestSeries = () => (cache ??= fs.existsSync(DIGEST_SERIES_FILE) ? JSON.parse(fs.readFileSync(DIGEST_SERIES_FILE, 'utf8')).series : []);
/** The hand-kept list of Digest tables read. */
export const digestTables = () => (config ??= JSON.parse(fs.readFileSync(DIGEST_TABLES_FILE, 'utf8')).tables);

/** A table's address: the newest edition on disk, named in digest-tables.json (`edition`, "d23"). */
export const digestUrl = t => `https://nces.ed.gov/programs/digest/${t.edition}/tables/xls/tabn${t.table}.${t.xls ? 'xls' : 'xlsx'}`;

// ---------------------------------------------------------------------------
// The layout.

const text = c => String(c ?? '').replace(/\s+/g, ' ').trim();
/** A label without its footnote marks ("Total\\3\\" → "Total") and the marks: { label, notes: ['3'] }. */
export function marked(c) {
  const notes = [];
  const label = text(c).replace(/\\(\d+(?:,\d+)*)\\/g, (_, n) => { notes.push(...n.split(',')); return ''; }).replace(/\s*\.{2,}\s*$/, '').replace(/\s+/g, ' ').trim();
  return { label, notes };
}
const isNumberRow = r => {
  const cells = r.slice(1).map(text).filter(Boolean);
  return cells.length > 0 && cells.every(c => /^\d+$/.test(c)) && text(r[0]).match(/^(1|)$/);
};
/** A printed value, or null for a symbol ("---" not available, "†" not applicable, "‡" not reported, "#" rounds to zero). */
export function digestValue(c, decimals = null) {
  const t = text(c).replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(t)) return null;
  // At the decimals the cell's format prints, where the workbook says (the values carry more digits).
  if (decimals != null) return String(Number(Number(t).toFixed(decimals)));
  return String(Number(Number(t).toPrecision(12)));
}
const ENDS = /^(\\\d|---\s*not available|†\s*not applicable|‡\s*reporting|#\s*rounds|!\s*interpret|NOTE:|SOURCE:|\*\s*p\s*<)/i;

/**
 * A Digest workbook ({ rows, indents }) → { title, note, columns: [{ j, number, path }], body: [{ i, label, notes,
 * depth, path, values: Map(number → value) }], footnotes: Map(mark → text) }. `path` of a column is its heading
 * words from top to bottom (repeats dropped); of a row, the heading rows and parents above it, then its own label.
 */
export function readDigest({ rows, indents = [], decimals = [], bold = [] }, { boldParents = false, parentLabels = null } = {}) {
  const numberRow = rows.findIndex(isNumberRow);
  if (numberRow < 0) throw new Error('digest: no row of column numbers');
  const title = text(rows[0][0]).replace(/^Table [\d.]+\.\s*/, '');
  let first = 1;
  const note = /^\[/.test(text(rows[1]?.[0])) ? text(rows[first++][0]) : null;
  const heads = rows.slice(first, numberRow).map(r => r.map(c => marked(c).label));
  const width = Math.max(...rows.map(r => r.length));
  // A heading cell left empty under a heading that spans it takes the heading to its left.
  const filled = heads.map(r => Array.from({ length: width }, (_, j) => r[j] ?? ''));
  filled.forEach((r, h) => {
    for (let j = 2; j < width; j++) {
      if (!r[j] && r[j - 1] && filled.slice(0, h).every(above => above[j] === above[j - 1])) r[j] = r[j - 1];
    }
  });
  // A column's number may sit over its value or (in some tables) over the flag column to its right; the value's
  // column is the one, among those numbered alike and an unnumbered column just left of them, holding most numbers.
  const numbers = rows[numberRow].map(text);
  const numeric = j => rows.slice(numberRow + 1).filter(r => digestValue(r[j]) !== null).length;
  const columns = [];
  for (const number of [...new Set(numbers.slice(1).filter(n => /^\d+$/.test(n)))]) {
    const own = numbers.map((n, j) => (j > 0 && n === number ? j : -1)).filter(j => j >= 0);
    const left = own[0] - 1;
    // The numbered column itself unless it holds few numbers (flags) beside a fuller one just left of it; of two
    // columns numbered alike (a misprint), the first.
    const j = left > 0 && !numbers[left] && numeric(own[0]) < numeric(left) / 2 ? left : own[0];
    const path = filled.map(r => r[own[0]] || r[j]).filter(Boolean).filter((h, k, a) => a[k - 1] !== h);
    columns.push({ j, number, path });
  }
  const footnotes = new Map();
  const body = [];
  const stack = []; // heading rows and parents: [{ depth, label }]
  // A row's depth: its indent where the workbook sets one; else, in a table marked `boldParents` (its parents set in
  // bold, with no indent), a bold row is a parent (depth 0) of the plain rows under it (depth 1).
  const bodyRows = rows.map((r, i) => i).filter(i => i > numberRow && text(rows[i][0]));
  const valued = i => columns.some(c => digestValue(rows[i][c.j]) !== null);
  const useBold = boldParents && !bodyRows.some(i => indents[i] > 0) && bodyRows.some(i => bold[i] && valued(i)) && bodyRows.some(i => !bold[i] && valued(i));
  // Or the table names its parent rows (`parentLabels`: "Catholic" over its tuition ranges), the rest under the last.
  const depthOf = i => (parentLabels ? (parentLabels.includes(marked(rows[i][0]).label) ? 0 : 1) : useBold ? (bold[i] ? 0 : 1) : indents[i] ?? 0);
  const anyIndent = Boolean(parentLabels) || useBold || bodyRows.some(i => indents[i] > 0);
  let ended = false;
  let yearHeading = null;
  for (let i = numberRow + 1; i < rows.length; i++) {
    const r = rows[i];
    const raw = text(r[0]);
    if (ended || ENDS.test(raw)) {
      ended = true;
      const f = /^\\(\d+)\\\s*(.*)$/.exec(raw);
      if (f) footnotes.set(f[1], f[2]);
      continue;
    }
    if (!raw && r.every(c => !text(c))) continue;
    let { label, notes } = marked(r[0]);
    const values = new Map();
    for (const c of columns) { const v = digestValue(r[c.j], decimals[i]?.[c.j]); if (v !== null) values.set(c.number, v); }
    const symbols = columns.some(c => /^(---|†|‡|#)$/.test(text(r[c.j])));
    const depth = anyIndent ? depthOf(i) : 0;
    if (!values.size && !symbols) {
      // A heading row: it heads the rows below it, at its depth. Some tables print it in a later column ("Current
      // dollars" across the body).
      if (!label) label = marked(r.find(c => text(c)) ?? '').label;
      // A year heading ("2020-21" over the rows of that year) stands over every row until the next, whatever its depth.
      if (digestYear(label)) { yearHeading = label; stack.length = 0; continue; }
      while (stack.length && stack.at(-1).depth >= depth && (anyIndent || stack.at(-1).heading)) stack.pop();
      stack.push({ depth, label, heading: true });
      continue;
    }
    if (anyIndent) while (stack.length && stack.at(-1).depth >= depth) stack.pop();
    body.push({ i, label, notes, depth, path: [...(yearHeading ? [yearHeading] : []), ...stack.map(s => s.label), label], values });
    if (anyIndent) stack.push({ depth, label, heading: false });
  }
  return { title, note, columns, body, footnotes };
}

/** A year label → { date, year } or null: "1980", "Fall 2019", "2019-20", "1899-1900", "2019–20". */
export function digestYear(label, dates) {
  const l = label.replace(/–/g, '-').trim();
  let m = /^(Fall|Spring)?\s*((?:18|19|20)\d{2})(?:-(\d{2}|\d{4}))?$/i.exec(l);
  if (!m) return null;
  const year = Number(m[2]);
  const season = m[1]?.toLowerCase();
  if (dates === 'fiscal' && !season && !m[3]) return { year, date: `${year - 1}-10-01` }; // a federal fiscal year, from October 1
  if (season === 'fall') return { year, date: `${year}-10-01` };
  if (season === 'spring') return { year, date: `${year}-04-01` };
  if (m[3]) return { year, date: `${year}-07-01` }; // a school or academic year, from July 1
  return { year, date: `${year}-${dates === 'fall' ? '10' : dates === 'school-year' ? '07' : '01'}-01` };
}

// ---------------------------------------------------------------------------
// Breakdowns. Common headings have fixed values; other breakdowns take NCES's label as the value (slugged).

const slug = s => s.toLowerCase().replace(/’|'/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const VOCAB = {
  sex: { male: 'men', males: 'men', men: 'men', female: 'women', females: 'women', women: 'women' },
  control: { public: 'public', private: 'private', 'private, total': 'private', nonprofit: 'private-nonprofit', 'private nonprofit': 'private-nonprofit',
    'for-profit': 'private-for-profit', 'private for-profit': 'private-for-profit' },
  attendance: { 'full-time': 'full-time', 'part-time': 'part-time' },
  race: { white: 'white', black: 'black', hispanic: 'hispanic', asian: 'asian', 'pacific islander': 'pacific-islander',
    'asian/pacific islander': 'asian-pacific-islander', 'american indian/alaska native': 'american-indian', 'two or more races': 'two-or-more',
    'u.s. nonresident': 'nonresident', nonresident: 'nonresident' },
};
const VOCAB_TEXT = { men: 'Men', women: 'Women', public: 'Public', private: 'Private', 'private-nonprofit': 'Private nonprofit',
  'private-for-profit': 'Private for-profit', 'full-time': 'Full-time', 'part-time': 'Part-time', white: 'White', black: 'Black', hispanic: 'Hispanic',
  asian: 'Asian', 'pacific-islander': 'Pacific Islander', 'asian-pacific-islander': 'Asian/Pacific Islander', 'american-indian': 'American Indian/Alaska Native',
  'two-or-more': 'Two or more races', nonresident: 'U.S. nonresident' };
const DIM_LABELS = { sex: 'Sex', control: 'Control of institution', attendance: 'Attendance', race: 'Race and ethnicity' };
const isTotal = (label, t) => /^(total|all\b|total,)/i.test(label) || (t.totals ?? []).includes(label);

const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'with', 'but', 'through']);
/** NCES's label in Title Case for a name ("Bachelor's degrees" → "Bachelor’s Degrees"). */
export const titleWords = s => s.replace(/'/g, '’').split(' ').map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase()
  : w.replace(/^([("“]*)([a-z])/, (_, p, c) => p + c.toUpperCase()))).join(' ');

/** A heading or row label read as a breakdown value: { dim, value, label } (null for a total). */
function valueOf(dim, label, t) {
  if (!dim) return null;
  const words = (t.words ?? {})[label];
  const key = label.toLowerCase().replace(/\s+/g, ' ');
  if (isTotal(label, t) && !(t.values ?? {})[label]) return null;
  if ((t.values ?? {})[label]) { const v = t.values[label]; return { dim, value: v, label: VOCAB_TEXT[v] ?? label, words: words ?? VOCAB_TEXT[v] ?? titleWords(label) }; }
  if (VOCAB[dim]) {
    const v = VOCAB[dim][key];
    if (!v) throw new Error(`digest ${t.table}: no ${dim} for "${label}"`);
    return { dim, value: v, label: VOCAB_TEXT[v], words: words ?? VOCAB_TEXT[v] };
  }
  return { dim, value: slug(label), label, words: words ?? titleWords(label) };
}

// The measures, by key (the Abstract category and a name); their breakdowns are those their tables use.

// ---------------------------------------------------------------------------
// Series.

/** Fill a name template: "{degree_level}[ Earned by {sex}]" — a bracket is kept only when its breakdowns are set. */
function fill(template, words) {
  const one = s => s.replace(/\{(\w+)\}/g, (_, k) => words[k] ?? '');
  return one(template.replace(/\[([^\]]*)\]/g, (m, inner) => ([...inner.matchAll(/\{(\w+)\}/g)].every(x => words[x[1]]) ? inner : '')))
    .replace(/\s+/g, ' ').trim();
}

const VALUE_TEXT = () => JSON.parse(fs.readFileSync(DIGEST_TABLES_FILE, 'utf8')).valueText ?? {};

/** The cells of one table: Map(slug → { labels, words, place, column, row, date values }) given its workbook. */
function tableCells(t, sheet) {
  const d = readDigest(sheet, { boldParents: t.boldParents, parentLabels: t.parentLabels });
  const projected = new Set([...d.footnotes].filter(([, f]) => /^projected/i.test(f)).map(([n]) => n));
  const titleYear = t.years === 'title' ? digestYear(/:\s*(?:.*?\b)?((?:Fall |Spring )?(?:18|19|20)\d{2}(?:[-–]\d{2,4})?)\s*$/.exec(d.title)?.[1] ?? '', t.dates) : null;
  if (t.years === 'title' && !titleYear) throw new Error(`digest ${t.table}: no year in the title "${d.title}"`);
  const cells = new Map();
  const colDims = t.columns ?? [];
  const rowDims = t.rows ?? [];
  const labelsOf = (pathParts, dims, place0) => {
    const labels = {};
    const words = {};
    const vlabels = {};
    let place = place0;
    pathParts.forEach((p, k) => {
      const dim = dims[k] ?? dims.at(-1);
      if (dim === 'place') {
        if (/^united states$/i.test(p) || isTotal(p, t)) return;
        const abbr = stateByName.get(p.toLowerCase())?.abbr;
        place = abbr ?? false; // a region or other place: not read
        return;
      }
      // `labelMap` reads a label as breakdowns of its own ("Public 4-year" → control and institution level), its words
      // standing for it in the name as {group}.
      const mapped = (t.labelMap ?? {})[p];
      if (mapped) { Object.assign(labels, mapped.labels); words.group = mapped.words ?? titleWords(p); return; }
      if (dim === 'skip') return;
      const v = valueOf(dim, p, t);
      if (v) { labels[v.dim] = v.value; words[v.dim] = v.words; vlabels[v.dim] = v.label; }
    });
    return { labels, words, vlabels, place };
  };
  for (const c of d.columns) {
    const colPath = t.years === 'columns' ? c.path.filter(p => !digestYear(p, t.dates)) : c.path;
    const colYear = t.years === 'columns' ? c.path.map(p => digestYear(p, t.dates)).find(Boolean) : null;
    if (t.years === 'columns' && !colYear) continue;
    // A table with `colMap` names each column it reads (its heading path, " > " between levels); other columns are
    // not read. Otherwise `columns` gives a breakdown per heading level, and `special` a column read differently.
    let special;
    let col;
    if (t.colMap) {
      special = t.colMap[colPath.join(' > ')];
      if (special === undefined && !(t.colSkip ?? []).some(k => colPath.join(' > ').startsWith(k))) throw new Error(`digest ${t.table}: column "${colPath.join(' > ')}" is not in colMap`);
      if (!special) continue;
      col = { labels: {}, words: special.words ?? {} };
    } else {
      special = Object.entries(t.special ?? {}).find(([k]) => colPath.includes(k) || colPath.join(' > ') === k)?.[1];
      if (special === null || (special && special.skip)) continue;
      col = labelsOf(colPath, colDims, null);
    }
    for (const r of d.body) {
      let rowPath = r.path;
      let date = null;
      let isProjected = false;
      if (t.years === 'rows') {
        // The year is the row's label, or a heading over it ("1999-2000" over "Total", "Catholic", …).
        const k = r.path.map(p => digestYear(p, t.dates)).findLastIndex(Boolean);
        if (k < 0) continue;
        date = digestYear(r.path[k], t.dates).date;
        isProjected = k === r.path.length - 1 && r.notes.some(n => projected.has(n));
        rowPath = r.path.filter((_, j) => j !== k).filter(p => !(t.skipHeadings ?? []).includes(p));
      } else if (t.years === 'columns') {
        date = colYear.date;
        isProjected = c.path.some(p => /projected/i.test(p));
      } else date = titleYear.date;
      if ((t.skipRows ?? []).some(s => rowPath.includes(s))) continue;
      const v = r.values.get(c.number);
      if (v === undefined) continue;
      let row;
      let rowKind = null;
      if (t.rowMap) {
        // A table with `rowMap` names each row it reads (its path, " > " between levels), as `colMap` does columns.
        rowKind = t.rowMap[rowPath.join(' > ')];
        if (rowKind === undefined && !(t.rowSkip ?? []).some(k => rowPath.join(' > ').startsWith(k))) throw new Error(`digest ${t.table}: row "${rowPath.join(' > ')}" is not in rowMap`);
        if (!rowKind) continue;
        row = { labels: rowKind.labels ?? {}, words: rowKind.words ?? {}, vlabels: {}, place: null };
      } else row = labelsOf(t.years === 'rows' ? rowPath : rowPath.filter(p => !(t.skipHeadings ?? []).includes(p)), rowDims, null);
      if (row.place === false) continue;
      if (t.national && !row.place) continue; // the nation is printed by the table named in `national`
      const labels = { ...(t.fixed ?? {}), ...row.labels, ...col.labels, ...(special?.labels ?? {}), ...(isProjected ? { estimate: 'projected' } : {}) };
      const words = { ...row.words, ...col.words, ...(t.fixedWords ?? {}) };
      const vlabels = { ...row.vlabels, ...col.vlabels, ...(special?.valueLabels ?? {}) };
      const kind = { ...(rowKind ?? {}), ...(special ?? {}) };
      if ((t.require ?? []).some(k => !labels[k])) continue; // a cell another table prints (a total)
      const base = slugOf(t, labels, kind);
      const key = row.place ? `${base}--${row.place.toLowerCase()}` : base;
      if (!cells.has(key)) cells.set(key, { labels, words, vlabels, kind, place: row.place ?? null, national: t.national ?? base, column: c.path.join(' / '), row: rowPath.join(' / '), values: new Map() });
      const cell = cells.get(key);
      if (cell.values.has(date) && cell.values.get(date) !== v) throw new Error(`digest ${t.table}: ${key} printed twice for ${date}, differently`);
      cell.values.set(date, v);
    }
  }
  return { d, cells };
}

function slugOf(t, labels, kind) {
  const parts = Object.keys(labels).sort().filter(k => labels[k] && !['measure', 'form'].includes(k)).map(k => labels[k]);
  return ['nces', t.table.replace('.', '-'), kind.slug, ...parts].filter(Boolean).join('--').slice(0, 180);
}

/**
 * The series of every table (for build-digest-series.js), given `rowsOf(url)` → { rows, indents }: [{ slug, source:
 * 'nces-digest', url, table, parts, labels | measure+place, name, unit, frequency, description, abstract }].
 */
export function buildDigestSeries(rowsOf) {
  const out = new Map();
  const bad = [];
  for (const t of digestTables()) {
    const { d, cells } = tableCells(t, rowsOf(digestUrl(t)));
    for (const [key, c] of cells) {
      const measure = c.kind.measure ?? t.measure;
      if (out.has(key)) throw new Error(`digest: ${key} from ${t.table} is also a series of ${out.get(key).table}`);
      const projected = c.labels.estimate === 'projected';
      const national = `${projected ? 'Projected ' : ''}${fill(c.kind.name ?? t.name, c.words)}`;
      const state = c.place && [...stateByName.values()].find(s => s.abbr === c.place);
      // A name that would pass the limit with “District of Columbia” says “DC”, as NCHS’s do.
      const name = !state ? national : `${national}, ${state.name}`.length > MAX_NAME && state.abbr.toUpperCase() === 'DC' ? `${national}, DC` : `${national}, ${state.name}`;
      for (const p of nameProblems(name)) bad.push(`${key}: “${name}” ${p}`);
      const unit = c.kind.unit ?? t.unit;
      const where = [c.column, t.years === 'rows' ? c.row : c.row].filter(Boolean).join('; ');
      out.set(key, {
        slug: key, source: 'nces-digest', table: t.table, url: digestUrl(t), frequency: t.dates === 'fiscal' ? 'fiscal-year' : 'annual', category: 'education', unit, name,
        ...(state ? { measure: c.national, place: c.place } : { labels: { measure, form: c.kind.form ?? t.form ?? 'level', ...c.labels } }),
        source_id: `Table ${t.table}: ${where}`, abstract: t.abstract, ...(Object.keys(c.vlabels).length && !state ? { valueLabels: c.vlabels } : {}),
        description: `${projected ? 'Projected: ' : ''}${where}${state ? `, ${state.name}` : ''}. NCES, Digest of Education Statistics ${2000 + Number(t.edition.slice(1))}, Table ${t.table}: “${d.title}”${d.note ? ` ${d.note}` : ''}.${t.dates === 'school-year' || t.datesNote ? ` ${t.datesNote ?? 'School and academic years are dated at their first July 1; fall enrollment at October 1 of the fall.'}` : ''}${projected ? ' NCES’s projections, apart from the years it prints as data.' : ''}`,
      });
    }
  }
  if (bad.length) throw new Error(`digest: names that break the rules:\n${bad.slice(0, 40).join('\n')}${bad.length > 40 ? `\n… ${bad.length - 40} more` : ''}`);
  return [...out.values()];
}

/** One series' observations, given `rowsOf(url)`. */
export function readDigestSeries(s, rowsOf) {
  const t = digestTables().find(x => x.table === s.table);
  if (!t) throw new Error(`${s.slug}: no Digest table ${s.table}`);
  const c = tableCells(t, rowsOf(digestUrl(t))).cells.get(s.slug);
  if (!c) throw new Error(`${s.slug}: nothing in Digest table ${s.table}`);
  return { description: s.description, observations: [...c.values].sort(([a], [b]) => a.localeCompare(b)), skipped: 0 };
}

/** The Digest's breakdowns ({ id: { label, values } }), from the series built. */
export function digestDimensions() {
  const dims = { estimate: { label: 'Estimate', values: { projected: 'Projected' } } };
  for (const s of digestSeries()) {
    for (const [k, v] of Object.entries(s.labels ?? {})) {
      if (['measure', 'form'].includes(k) || dims[k]?.values[v]) continue;
      dims[k] ??= { label: DIM_LABELS[k] ?? (digestTables().find(t => (t.dimLabels ?? {})[k])?.dimLabels[k]) ?? k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), values: {} };
      dims[k].values[v] = VOCAB_TEXT[v] ?? s.valueLabels?.[k] ?? VALUE_TEXT()[k]?.[v] ?? v;
    }
  }
  return dims;
}

/** The measures and their breakdowns, from the series built. */
export function digestMeasures() {
  const m = {};
  const add = (key, label) => { m[key] ??= { label: label ?? key.split('/').at(-1).replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), dims: new Set() }; };
  for (const t of digestTables()) {
    add(t.measure, t.measureLabel);
    for (const c of Object.values(t.colMap ?? {})) if (c?.measure) add(c.measure, c.measureLabel);
  }
  for (const s of digestSeries()) if (s.labels) for (const k of Object.keys(s.labels)) if (!['measure', 'form'].includes(k)) m[s.labels.measure].dims.add(k);
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { label: v.label, dims: [...v.dims] }]));
}

/** The table and its cell, for the publisher's title. */
export const digestTitle = s => `Digest of Education Statistics, ${s.source_id}`;
