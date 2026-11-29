// The laws a Congress enacted, read entirely from the database: `legislation` (its
// `details.laws` jsonb, stored by seed/load-bill-status-bulk.js from each bill's BILLSTATUS file)
// and `bill_actions`. The Statutes-at-Large citation and whether a slip law has been published on
// govinfo are themselves stored columns (legislation.statute_citation, legislation.slip_law_url,
// legislation.law_details_url), filled once per Congress by seed/load-enacted-laws.js.
//
// This file makes no live calls of its own \u2014 see features/database-only-serving. It used to ask
// Congress.gov for the law list, govinfo for which packages are published, and scrape a live HTML
// page per law for its citation; all three are now downloads, not something a page view triggers.

import { pool } from '../db.js';

/**
 * @param congress
 * @param lawType 'pub' | 'priv'
 */
export async function enactedLaws(congress, lawType) {
  const typeWord = lawType === 'priv' ? 'private' : 'public';
  const { rows } = await pool.query(
    `SELECT l.congress_number AS congress, l.bill_type AS type, l.bill_number AS number, l.title,
            l.details, l.source_id, l.statute_citation, l.slip_law_url, l.law_details_url,
            law ->> 'number' AS law_number
       FROM legislation l, jsonb_array_elements(l.details -> 'laws') law
      WHERE l.congress_number = $1 AND law ->> 'type' ILIKE $2`,
    [congress, `%${typeWord}%`]
  );
  if (!rows.length) return [];

  // A bill whose latest action is no longer its enactment: the stored actions have the date.
  const becameLawDate = async sourceId => {
    const { rows } = await pool.query(
      `SELECT a.action_date::text AS date FROM bill_actions a JOIN legislation l ON l.id = a.legislation_id
        WHERE l.source_id = $1 AND a.description ILIKE 'Became % Law%' ORDER BY a.action_date LIMIT 1`,
      [sourceId]
    );
    return rows[0]?.date ?? null;
  };

  return Promise.all(rows.map(async row => {
    const latest = row.details?.latestAction ?? {};
    const date = /Became (Public|Private) Law/i.test(latest.text ?? '')
      ? latest.actionDate
      : await becameLawDate(row.source_id);
    return {
      number: row.law_number,
      lawType,
      statuteCitation: row.statute_citation ?? null,
      slipLawUrl: row.slip_law_url ?? null,
      detailsUrl: row.law_details_url ?? null,
      date: date ?? null,
      bill: { congress: row.congress, type: row.type, number: String(row.number), title: row.title ?? null },
    };
  }));
}
