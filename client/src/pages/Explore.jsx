import { useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@apollo/client/react';
import { SEARCH } from '../queries';

import PageLayout from '../components/PageLayout';
import SearchBox from '../components/SearchBox';
import { RailGroup } from '../components/Rail';
import Pagination from '../components/Pagination';
import Loading from '../components/Loading';
import { shortDate } from '../dates';

const PER_PAGE = 20;

// Searches shorter than this are not run (server/lib/search-text.js MIN_WORD_CHARS); identifiers such as
// "EO 14160" and "25-332" are longer in practice, and the server decides.
const MIN_CHARS = 3;

// Kinds as the server names them (server/search.js), in the order the rail lists them.
const KINDS = [
  { kind: 'eo', heading: 'Executive orders' },
  { kind: 'memo', heading: 'Memoranda' },
  { kind: 'bill', heading: 'Bills and laws' },
  { kind: 'decision', heading: 'Supreme Court' },
  { kind: 'code', heading: 'U.S. Code' },
  { kind: 'report', heading: 'Reports' },
];
const HEADING = Object.fromEntries(KINDS.map(k => [k.kind, k.heading]));

// What to try: an identifier of each kind, and words.
const EXAMPLES = ['H.R. 1', 'EO 14160', 'birthright citizenship', '42 U.S.C. 1983', '25-332'];

const MODE_NOTE = {
  id: 'Matched by number.',
  typo: 'Nothing matched exactly; these titles are close to what you typed.',
};

const count = ({ count: n, capped }) => `${n.toLocaleString()}${capped ? '+' : ''}`;

// The box. It holds what is being typed and writes it to the address after a pause, replacing the
// entry so each keystroke is not history. The page keys it by the address's search, so it starts
// again from the address when that changes from outside (back, forward, an example chip).
function Box({ query, onSearch }) {
  const [input, setInput] = useState(query);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const type = value => {
    setInput(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch(value), 400);
  };
  return (
    <SearchBox
      value={input}
      onChange={type}
      placeholder="A title, EO 14160, 25-332, 42 U.S.C. 1983, H.R. 1…"
      autoFocus
    />
  );
}

export default function Explore() {
  // The search and the kind filter live in the address, so a result list can be linked to.
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const kind = params.get('kind') || null;

  // A page number belongs to one search and one kind; for any other it is the first page.
  const scope = `${query.trim()}|${kind ?? ''}`;
  const [paged, setPaged] = useState({ scope, page: 1 });
  const page = paged.scope === scope ? paged.page : 1;
  const goToPage = p => { setPaged({ scope, page: p }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const search = value => setParams(value.trim() ? { q: value } : {}, { replace: true });

  const text = query.trim();
  const searching = text.length >= MIN_CHARS;

  const { data, loading, error } = useQuery(SEARCH, {
    variables: { query: text, kinds: kind ? [kind] : undefined, page, perPage: PER_PAGE },
    skip: !searching,
  });
  const results = data?.search;
  // The counts cover every kind whichever kind is chosen, so the rail keeps all its options.
  const counts = results?.counts ?? [];
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  const capped = counts.some(c => c.capped);

  const choose = value => {
    const next = new URLSearchParams(params);
    if (value) next.set('kind', value); else next.delete('kind');
    setParams(next, { replace: true });
  };

  const rail = searching ? (
    <RailGroup title="Kind">
      <button type="button" className={kind ? 'kind-row' : 'kind-row on'} aria-pressed={!kind} onClick={() => choose(null)}>
        <span>All</span>
        <span className="count">{counts.length ? `${total.toLocaleString()}${capped ? '+' : ''}` : ''}</span>
      </button>
      {KINDS.filter(k => counts.some(c => c.kind === k.kind)).map(k => {
        const c = counts.find(x => x.kind === k.kind);
        return (
          <button key={k.kind} type="button" className={kind === k.kind ? 'kind-row on' : 'kind-row'} aria-pressed={kind === k.kind} onClick={() => choose(k.kind)}>
            <span>{k.heading}</span>
            <span className="count">{count(c)}</span>
          </button>
        );
      })}
    </RailGroup>
  ) : false; // the home page, before a search, has no rail (PageLayout)

  // Only the best rows of each kind can be paged to, which can be fewer than the count shown.
  const totalPages = results ? Math.max(1, Math.ceil(results.reachable / PER_PAGE)) : 1;

  return (
    <PageLayout rail={rail}>
      <div className={searching ? 'page-head' : 'explore-hero'}>
        <h1 className={searching ? 'page-title' : 'explore-title'}>
          {searching ? 'Search' : 'What would you like to explore?'}
          {searching && results && !loading && (
            <small>
              {results.totalCount.toLocaleString()}{capped ? '+' : ''} {results.totalCount === 1 ? 'result' : 'results'} for “{text}”
              {kind && ` · ${HEADING[kind] ?? kind}`}
            </small>
          )}
        </h1>
        <Box key={query} query={query} onSearch={search} />
      </div>

      {!searching && (
        <>
          <p className="lede">
            Search every kind of document we hold, by its number or by its title: an executive order, a Supreme Court
            decision, a bill or law, a section of the U.S. Code, a report.
            {text && ` Type at least ${MIN_CHARS} characters.`}
          </p>
          <div className="chips explore-examples">
            {EXAMPLES.map(example => (
              <Link key={example} className="chip accent" to={`/?q=${encodeURIComponent(example)}`}>{example}</Link>
            ))}
          </div>
        </>
      )}

      {searching && (
        <>
          {loading && <Loading label="Searching…" />}
          {error && <div className="error">Search failed: {error.message}</div>}
          {results && !loading && MODE_NOTE[results.mode] && results.rows.length > 0 && (
            <p className="search-scope">{MODE_NOTE[results.mode]}</p>
          )}
          {results && !loading && (results.rows.length === 0
            ? <div className="state">Nothing found for “{text}”. Try fewer words, or a number such as EO 14160.</div>
            : (
              <table className="records">
                <tbody>
                  {results.rows.map(row => (
                    <tr key={row.ref}>
                      <td className="no">{row.label ?? row.ref}</td>
                      <td className="title">
                        {row.href ? <Link to={row.href}>{row.title || row.label}</Link> : (row.title || row.ref)}
                        <span className="sub">
                          {HEADING[row.kind] ?? row.kind}
                          {row.matchedField === 'title' && row.matchedText && row.matchedText !== row.title && ` · matched “${row.matchedText}”`}
                        </span>
                      </td>
                      <td className="date">{shortDate(row.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
          {results && !loading && (
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={results.reachable}
              perPage={PER_PAGE}
              onPageChange={goToPage}
            />
          )}
        </>
      )}
    </PageLayout>
  );
}
