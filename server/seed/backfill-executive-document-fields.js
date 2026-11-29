#!/usr/bin/env node
/**
 * Add the columns executiveOrder/presidentialDocument/executiveOrders/executiveOrderYearCounts
 * used to fetch live from the Federal Register on every request, and fill them from the Federal
 * Register JSON already on disk (seed/data/fr-eos-<president>.json, fr-memoranda-<president>.json
 * \u2014 built by fetch-federal-register-executive-orders.js). No network calls here.
 *
 * Usage:
 *   node --env-file=server/.env server/seed/backfill-executive-document-fields.js [--dry-run]
 *
 * Env:
 *   DATABASE_URL \u2014 Supabase Postgres connection URI
 *
 * Safe to re-run: columns are added IF NOT EXISTS, rows are matched and updated by source_id.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const DRY_RUN = process.argv.includes('--dry-run');

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');

// Same president list fetch-federal-register-executive-orders.js uses; the slug here is our own
// internal slug (already disambiguates the two Trump terms), stored straight from each file's
// `president.slug`, which the fetch script sets to this same key.
const PRESIDENTS = ['barack-obama', 'donald-trump', 'joseph-biden', 'donald-trump-47'];
const TYPES = { executive_order: 'eos', memorandum: 'memoranda' };

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function run() {
  const client = await pool.connect();
  let updated = 0;
  let missing = 0;
  try {
    await client.query('BEGIN');
    await client.query(`
      ALTER TABLE executive_documents
        ADD COLUMN IF NOT EXISTS citation TEXT,
        ADD COLUMN IF NOT EXISTS published_date DATE,
        ADD COLUMN IF NOT EXISTS abstract TEXT,
        ADD COLUMN IF NOT EXISTS full_text_xml_url TEXT,
        ADD COLUMN IF NOT EXISTS raw_text_url TEXT,
        ADD COLUMN IF NOT EXISTS body_html_url TEXT,
        ADD COLUMN IF NOT EXISTS pdf_url TEXT,
        ADD COLUMN IF NOT EXISTS topics TEXT[],
        ADD COLUMN IF NOT EXISTS president_slug TEXT
    `);

    for (const [docType, prefix] of Object.entries(TYPES)) {
      for (const slug of PRESIDENTS) {
        const file = path.join(DATA_DIR, `fr-${prefix}-${slug}.json`);
        if (!fs.existsSync(file)) continue;
        const docs = JSON.parse(fs.readFileSync(file, 'utf8'));

        for (const doc of docs) {
          const res = await client.query(
            `UPDATE executive_documents
                SET citation = $1, published_date = $2, abstract = $3, full_text_xml_url = $4,
                    raw_text_url = $5, body_html_url = $6, pdf_url = $7, topics = $8, president_slug = $9
              WHERE doc_type = $10 AND source_id = $11
              RETURNING id`,
            [
              doc.citation || null,
              doc.publication_date || null,
              doc.abstract || null,
              doc.full_text_xml_url || null,
              doc.raw_text_url || null,
              doc.body_html_url || null,
              doc.pdf_url || null,
              doc.topics?.length ? doc.topics : null,
              doc.president?.slug || slug,
              docType,
              doc.document_number,
            ]
          );
          if (res.rows.length) updated++; else missing++;
        }
        console.log(`  ${path.basename(file)}: ${docs.length} documents`);
      }
    }

    await client.query(DRY_RUN ? 'ROLLBACK' : 'COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }

  console.log(`\n${updated} rows updated, ${missing} documents had no matching row (not loaded yet; run load-executive-order-structure.js first)`);
  console.log(DRY_RUN ? 'Dry run \u2014 nothing written.' : 'Backfill complete.');
}

run().catch(err => { console.error(err); process.exit(1); });
