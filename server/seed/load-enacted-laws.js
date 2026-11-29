#!/usr/bin/env node
/**
 * One-time (per Congress) fetch of each enacted law's Statutes-at-Large citation and whether its
 * slip law has been published on govinfo, stored on `legislation` (statute_citation, slip_law_url,
 * law_details_url) so server/lib/enacted-laws.js \u2014 the enactedLaws resolver \u2014 never has to ask
 * live (features/database-only-serving).
 *
 * The bills and their law numbers are read from `legislation.details.laws`, already loaded by
 * load-bill-status-bulk.js; Congress.gov is not asked here at all, only govinfo (the list of
 * published packages, and each published law's own printed page \u2014 for the "[[Page N STAT. M]]"
 * marker at its head \u2014 mirrored to gov-graph-data and never re-fetched once saved).
 *
 * Usage:
 *   node --env-file=server/.env server/seed/load-enacted-laws.js --congress 119 [--type pub|priv] [--dry-run]
 *
 * Env:
 *   DATABASE_URL, GOV_INFO_KEY
 *
 * Safe to re-run \u2014 rerun on a schedule as new laws publish.
 */

import fs from 'fs';
import path from 'path';
import axios from 'axios';
import pg from 'pg';
import { mirrorFile, recordFetch } from '../lib/data-dir.js';

const DRY_RUN = process.argv.includes('--dry-run');
const arg = name => {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1];
};
const CONGRESS = arg('--congress');
const LAW_TYPE = arg('--type') ?? 'pub';
if (!CONGRESS || !['pub', 'priv'].includes(LAW_TYPE)) {
  console.error('Usage: --congress 119 [--type pub|priv] [--dry-run]');
  process.exit(1);
}

const GOVINFO_API = 'https://api.govinfo.gov';
const GOVINFO = 'https://www.govinfo.gov';
const packageId = (congress, lawType, number) => `PLAW-${congress}${lawType === 'priv' ? 'pvtl' : 'publ'}${number}`;

/** The packages govinfo has published for a Congress's laws (a downloader call, not a serving path). */
async function publishedPackages(congress) {
  const start = `${2 * congress + 1787}-01-01T00:00:00Z`; // the Congress's first year
  const ids = new Set();
  let offsetMark = '*';
  while (offsetMark) {
    const { data } = await axios.get(`${GOVINFO_API}/collections/PLAW/${start}`, {
      params: { congress, offsetMark, pageSize: 1000, api_key: process.env.GOV_INFO_KEY },
    });
    for (const p of data.packages ?? []) ids.add(p.packageId);
    offsetMark = data.nextPage ? new URL(data.nextPage).searchParams.get('offsetMark') : null;
  }
  return ids;
}

/**
 * A published law's own Statutes at Large citation, from the page marker at the head of its text
 * ("[[Page 140 STAT. 1061]]"). Published text does not change, so it is mirrored to gov-graph-data
 * and read from disk on every re-run after the first.
 */
async function statuteCitation(id) {
  const url = `${GOVINFO}/content/pkg/${id}/html/${id}.htm`;
  const file = mirrorFile(url);
  if (!fs.existsSync(file)) {
    const { data } = await axios.get(url, { responseType: 'text', headers: { 'User-Agent': 'Mozilla/5.0 (govgraph)' } });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    recordFetch(file, url);
  }
  const m = /\[\[Page (\d+) STAT\. (\d+)\]\]/.exec(fs.readFileSync(file, 'utf8'));
  return m ? `${m[1]} Stat. ${m[2]}` : null;
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function run() {
  const congress = Number(CONGRESS);
  const typeWord = LAW_TYPE === 'priv' ? 'private' : 'public';

  await pool.query(`
    ALTER TABLE legislation
      ADD COLUMN IF NOT EXISTS statute_citation TEXT,
      ADD COLUMN IF NOT EXISTS slip_law_url TEXT,
      ADD COLUMN IF NOT EXISTS law_details_url TEXT
  `);

  const { rows } = await pool.query(
    `SELECT l.id, law ->> 'number' AS law_number
       FROM legislation l, jsonb_array_elements(l.details -> 'laws') law
      WHERE l.congress_number = $1 AND law ->> 'type' ILIKE $2`,
    [congress, `%${typeWord}%`]
  );
  console.log(`${rows.length} ${typeWord} laws in the database for Congress ${congress}`);
  if (!rows.length) { await pool.end(); return; }

  console.log('Listing published packages on govinfo...');
  const published = await publishedPackages(congress);

  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    const number = row.law_number.split('-')[1];
    const id = packageId(congress, LAW_TYPE, number);
    if (!published.has(id)) { skipped++; continue; }

    const citation = await statuteCitation(id).catch(err => {
      console.error(`  ${id}: ${err.message}`);
      return null;
    });

    if (!DRY_RUN) {
      await pool.query(
        `UPDATE legislation SET statute_citation = $1, slip_law_url = $2, law_details_url = $3 WHERE id = $4`,
        [citation, `${GOVINFO}/content/pkg/${id}/pdf/${id}.pdf`, `${GOVINFO}/app/details/${id}`, row.id]
      );
    }
    updated++;
  }

  await pool.end();
  console.log(`${updated} published laws updated, ${skipped} not yet published on govinfo`);
  console.log(DRY_RUN ? 'Dry run \u2014 nothing written.' : 'Load complete.');
}

run().catch(err => { console.error(err); process.exit(1); });
