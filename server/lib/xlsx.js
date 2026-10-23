// Reading the first worksheet of an .xlsx file (zipped XML) as rows of strings, without a
// spreadsheet library: the Census tables we read (household income, homeownership rates) are
// plain grids of text and numbers. Uses the system `unzip`, as data-dir.js does for zips.
// Old binary .xls files are not readable here.

import { execFileSync } from 'child_process';

const unzipPart = (file, part) => {
  try {
    return execFileSync('unzip', ['-p', file, part], { maxBuffer: 256 * 1024 * 1024 }).toString('utf8');
  } catch {
    return '';
  }
};

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = text => text.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return XML_ENTITIES[e.toLowerCase()];
});

/** The text of every <t> in a fragment (a shared string may be split into rich-text runs). */
const textOf = xml => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unescape(m[1])).join('');

/** "AB" → 27 (0-based column index 27). */
function columnIndex(ref) {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** A worksheet's part in the zip, by its tab name (workbook.xml → workbook.xml.rels). */
function sheetPart(file, name) {
  const workbook = unzipPart(file, 'xl/workbook.xml');
  const sheet = [...workbook.matchAll(/<sheet\b([^>]*)\/>/g)].find(m => unescape(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '') === name);
  const rid = sheet && /\br:id="([^"]*)"/.exec(sheet[1])?.[1];
  if (!rid) throw new Error(`${file}: no worksheet "${name}"`);
  const rels = unzipPart(file, 'xl/_rels/workbook.xml.rels');
  const target = [...rels.matchAll(/<Relationship\b([^>]*)\/>/g)].map(m => m[1]).find(a => a.includes(`Id="${rid}"`));
  const to = /\bTarget="([^"]*)"/.exec(target ?? '')?.[1];
  if (!to) throw new Error(`${file}: no part for worksheet "${name}"`);
  return to.startsWith('/') ? to.slice(1) : `xl/${to}`;
}

/** The names of a workbook's worksheets, in tab order. */
export function xlsxSheetNames(file) {
  return [...unzipPart(file, 'xl/workbook.xml').matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map(m => unescape(m[1]));
}

/**
 * A worksheet → rows (arrays of trimmed strings; empty cells are ''). The first worksheet unless
 * `sheetName` names another (CBO's workbooks hold a table per tab).
 */
export function readXlsx(file, sheetName = null) {
  const shared = [...unzipPart(file, 'xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => textOf(m[1]));
  const sheet = unzipPart(file, sheetName ? sheetPart(file, sheetName) : 'xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error(`${file}: no worksheet ${sheetName ? `"${sheetName}"` : '1'}`);
  const rows = [];
  for (const row of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cell[1];
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const type = /\bt="(\w+)"/.exec(attrs)?.[1];
      const body = cell[2] ?? '';
      const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = '';
      if (type === 's') value = shared[Number(raw)] ?? '';
      else if (type === 'inlineStr') value = textOf(body);
      else if (raw !== undefined) value = unescape(raw);
      cells[ref ? columnIndex(ref) : cells.length] = value.trim();
    }
    rows.push(Array.from(cells, c => c ?? ''));
  }
  return rows;
}

/**
 * The indent of each row's first cell (0 where none), in the order readXlsx gives the rows: tables that show a
 * row's depth by indenting its label, not by dots (DHS's Yearbook tables).
 */
export function readXlsxIndents(file, sheetName = null) {
  const styles = unzipPart(file, 'xl/styles.xml');
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  const indents = [...xfs.matchAll(/<xf\b[^>]*?(?:\/>|>([\s\S]*?)<\/xf>)/g)].map(m => Number(/\bindent="(\d+)"/.exec(m[1] ?? '')?.[1] ?? 0));
  const sheet = unzipPart(file, sheetName ? sheetPart(file, sheetName) : 'xl/worksheets/sheet1.xml');
  return [...sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(row => {
    const first = [...row[1].matchAll(/<c\b([^>]*?)(?:\/>|>)/g)].find(c => columnIndex(/\br="([A-Z]+\d+)"/.exec(c[1])?.[1] ?? 'A1') === 0);
    return first ? indents[Number(/\bs="(\d+)"/.exec(first[1])?.[1] ?? 0)] ?? 0 : 0;
  });
}

/**
 * The decimals each cell's number format shows (null for General or no format), in the rows and columns readXlsx
 * gives: a workbook whose values carry more digits than it prints (NCES's Digest: a pupil/teacher ratio of
 * 27.4331712597 shown as 27.4) is read at the precision it prints.
 */
export function readXlsxDecimals(file, sheetName = null) {
  const styles = unzipPart(file, 'xl/styles.xml');
  const custom = new Map([...(/<numFmts\b[^>]*>([\s\S]*?)<\/numFmts>/.exec(styles)?.[1] ?? '').matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)]
    .map(m => [Number(m[1]), unescape(m[2])]));
  const BUILT_IN = { 1: 0, 2: 2, 3: 0, 4: 2, 9: 0, 10: 2, 37: 0, 38: 0, 39: 2, 40: 2 };
  const decimalsOf = id => {
    if (id in BUILT_IN) return BUILT_IN[id];
    const code = custom.get(id);
    if (!code || /^general$/i.test(code)) return null;
    const first = code.split(';')[0].replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
    if (!/[0#]/.test(first)) return null;
    const m = /\.([0#]+)/.exec(first);
    return m ? m[1].length : 0;
  };
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  const formats = [...xfs.matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)].map(m => decimalsOf(Number(/\bnumFmtId="(\d+)"/.exec(m[1])?.[1] ?? 0)));
  const sheet = unzipPart(file, sheetName ? sheetPart(file, sheetName) : 'xl/worksheets/sheet1.xml');
  return [...sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(row => {
    const cells = [];
    for (const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>)/g)) {
      const ref = /\br="([A-Z]+\d+)"/.exec(cell[1])?.[1];
      const s = /\bs="(\d+)"/.exec(cell[1])?.[1];
      cells[ref ? columnIndex(ref) : cells.length] = s === undefined ? null : formats[Number(s)] ?? null;
    }
    return Array.from(cells, c => c ?? null);
  });
}

/**
 * Whether each row's first cell is bold, in the order readXlsx gives the rows: tables that show a row's depth by
 * setting its parents in bold, with no indent (NCES's Digest: "All institutions" in bold over its occupations).
 */
export function readXlsxBold(file, sheetName = null) {
  const styles = unzipPart(file, 'xl/styles.xml');
  const fonts = [...(/<fonts\b[^>]*>([\s\S]*?)<\/fonts>/.exec(styles)?.[1] ?? '').matchAll(/<font\b[^>]*?(?:\/>|>([\s\S]*?)<\/font>)/g)].map(m => /<b\s*\/>|<b\s+val="(1|true)"/.test(m[1] ?? ''));
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  const bold = [...xfs.matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)].map(m => fonts[Number(/\bfontId="(\d+)"/.exec(m[1])?.[1] ?? 0)] ?? false);
  const sheet = unzipPart(file, sheetName ? sheetPart(file, sheetName) : 'xl/worksheets/sheet1.xml');
  return [...sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(row => {
    const first = [...row[1].matchAll(/<c\b([^>]*?)(?:\/>|>)/g)].find(c => columnIndex(/\br="([A-Z]+\d+)"/.exec(c[1])?.[1] ?? 'A1') === 0);
    return first ? bold[Number(/\bs="(\d+)"/.exec(first[1])?.[1] ?? 0)] ?? false : false;
  });
}
