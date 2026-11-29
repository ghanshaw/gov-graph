#!/usr/bin/env node
/**
 * Create what unified search needs (server/search.js, features/search): the pg_trgm and unaccent
 * extensions, a generated full-text column on each title or name, and the GIN indexes on them and
 * trigram indexes for typos. Safe to re-run: every statement is IF NOT EXISTS.
 *
 * Cost, from the live database (2026-11-28): adding a generated column rewrites its table.
 * The tables here are small (executive_documents 1,849 rows, court_decisions 391, usc_nodes 70,402,
 * reports 1), so each rewrite takes seconds. legislation (86,945 rows, 139 MB) is NOT rewritten: it
 * already has title_search. The one large index is the trigram index on bill_titles.title
 * (274,729 rows); expect a few tens of MB and under a minute.
 *
 * Usage:
 *   node --env-file=server/.env server/seed/create-search-indexes.js [--dry-run]
 *
 *   --dry-run   print the SQL and what exists now; change nothing
 *
 * Env:
 *   DATABASE_URL — Supabase Postgres connection URI
 */

import { pool } from '../db.js';
import { SCHEMA } from '../search.js';

const dryRun = process.argv.includes('--dry-run');

if (dryRun) {
  console.log('-- DRY RUN: nothing is applied\n');
  console.log(SCHEMA.trim());
  const { rows } = await pool.query(
    `SELECT extname FROM pg_extension WHERE extname IN ('pg_trgm', 'unaccent') ORDER BY 1`);
  console.log(`\n-- installed extensions now: ${rows.map(r => r.extname).join(', ') || 'none'}`);
  await pool.end();
  process.exit(0);
}

// One statement at a time, so a failure names the statement and the ones before it have taken effect.
const statements = SCHEMA
  .split('\n')
  .filter(line => !line.trim().startsWith('--'))
  .join('\n')
  .split(';')
  .map(s => s.trim())
  .filter(Boolean);

for (const sql of statements) {
  const started = Date.now();
  const label = sql.replace(/\s+/g, ' ').slice(0, 110);
  try {
    await pool.query(sql);
    console.log(`ok  ${((Date.now() - started) / 1000).toFixed(1).padStart(5)}s  ${label}`);
  } catch (err) {
    console.error(`FAILED  ${label}\n  ${err.message}`);
    await pool.end();
    process.exit(1);
  }
}

const { rows: sizes } = await pool.query(`
  SELECT c.relname AS name, pg_size_pretty(pg_relation_size(c.oid)) AS size
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'i'
     AND (c.relname LIKE '%\\_trgm\\_idx' OR c.relname LIKE '%\\_search\\_idx' OR c.relname = 'executive_documents_number_idx')
   ORDER BY pg_relation_size(c.oid) DESC`);
console.log('\nSearch indexes:');
for (const r of sizes) console.log(`  ${r.size.padStart(9)}  ${r.name}`);
await pool.end();
