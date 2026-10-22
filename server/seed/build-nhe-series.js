#!/usr/bin/env node
/**
 * Write server/seed/data/nhe-series.json: the series of CMS's National Health Expenditure Accounts collected for the
 * Statistical Abstract's Section 3 (lib/nhe-series.js), read from the zips in the data folder. Re-run after CMS's
 * yearly release is downloaded and the file names in lib/nhe-series.js are moved to it, and check the diff.
 *
 * Usage: node server/seed/build-nhe-series.js [--dry-run]
 */

import fs from 'fs';
import { buildNheSeries, NHE_SERIES_FILE } from '../lib/nhe-series.js';

const series = buildNheSeries();
const byFile = Object.entries(Object.groupBy(series, s => s.parts[0].file)).map(([f, l]) => `${f} ${l.length}`).join(', ');
console.log(`${series.length} series (${byFile})`);
if (!process.argv.includes('--dry-run')) {
  const about = 'Written by server/seed/build-nhe-series.js from CMS’s National Health Expenditure files in the data folder (lib/nhe-series.js); never edited by hand.';
  fs.writeFileSync(NHE_SERIES_FILE, `{\n "about": ${JSON.stringify(about)},\n "series": [\n${series.map(s => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
}
