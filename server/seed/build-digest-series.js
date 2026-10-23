#!/usr/bin/env node
/**
 * Write server/seed/data/digest-series.json: the series of the NCES Digest of Education Statistics tables collected for
 * the Statistical Abstract's Section 4 (lib/digest-series.js, tables in seed/data/digest-tables.json), read from the
 * workbooks in the data folder. Re-run after they are downloaded again, and check the diff.
 *
 * Usage: node server/seed/build-digest-series.js [--dry-run]
 */

import fs from 'fs';
import { mirrorFile } from '../lib/data-dir.js';
import { readXlsx, readXlsxIndents, readXlsxDecimals, readXlsxBold } from '../lib/xlsx.js';
import { readXls } from '../lib/xls.js';
import { buildDigestSeries, DIGEST_SERIES_FILE } from '../lib/digest-series.js';

const rowsOf = url => {
  const file = mirrorFile(url);
  if (!fs.existsSync(file)) throw new Error(`no file at ${file}; run fetch-downloads.js first`);
  return file.endsWith('.xlsx') ? { rows: readXlsx(file), indents: readXlsxIndents(file), decimals: readXlsxDecimals(file), bold: readXlsxBold(file) } : { rows: readXls(file) };
};

const series = buildDigestSeries(rowsOf);
const byTable = Object.entries(Object.groupBy(series, s => s.table)).map(([t, l]) => `${t} ${l.length}`).join(', ');
console.log(`${series.length} series (${byTable}); ${series.filter(s => s.place).length} of them states`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-digest-series.js from the Digest tables in the data folder (lib/digest-series.js, seed/data/digest-tables.json); never edited by hand.';
  fs.writeFileSync(DIGEST_SERIES_FILE, `{\n "about": ${JSON.stringify(about)},\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
