import { useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@apollo/client/react';
import { SEARCH, GET_EXPLORE_OVERVIEW } from '../queries';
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

// Kinds as the server names them (server/search.js), in the order they are listed.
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

const PLACEHOLDER = 'A title, EO 14160, 25-332, 42 U.S.C. 1983, H.R. 1…';

const count = ({ count: n, capped }) => `${n.toLocaleString()}${capped ? '+' : ''}`;

// The box on the results page. It holds what is being typed and writes it to the address after a pause,
// replacing the entry so each keystroke is not history. The page keys it by the address's search, so it
// starts again from the address when that changes from outside (back, forward, an example chip).
function Box({ query, onSearch }) {
  const [input, setInput] = useState(query);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const type = value => {
    setInput(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch(value), 400);
  };
  return <SearchBox className="angular" value={input} onChange={type} placeholder={PLACEHOLDER} autoFocus />;
}

// The home page's box: square, with a button. Enter or the button searches at once; typing searches
// after the same pause as the results page's box. It starts from what the address has (a search too
// short to run stays in the box, with a note, instead of vanishing).
function AtlasBox({ query, onSearch }) {
  const [input, setInput] = useState(query);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const type = value => {
    setInput(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch(value), 400);
  };
  const submit = e => {
    e.preventDefault();
    clearTimeout(timer.current);
    onSearch(input);
  };
  return (
    <form className="atlas-search" role="search" onSubmit={submit}>
      <span className="glass" aria-hidden="true">⌕</span>
      <input type="text" value={input} placeholder={PLACEHOLDER} aria-label="Search" autoFocus onChange={e => type(e.target.value)} />
      <button type="submit" aria-label="Search">→</button>
    </form>
  );
}

// A search of too few characters is not run (MIN_CHARS), and the box says so.
const TOO_SHORT = `Type at least ${MIN_CHARS} characters.`;

// A tile's count: 1,249; 86,945.
const n = value => value.toLocaleString();

// The home page before a search: a box, then a tile for each kind of document with real examples to
// click, and a strip of documents by year. Layout: server/references/search-design/c-atlas.html.
function Atlas({ query, onSearch }) {
  const { data } = useQuery(GET_EXPLORE_OVERVIEW);
  const overview = data?.exploreOverview;
  const byKind = Object.fromEntries((overview?.kinds ?? []).map(k => [k.kind, k]));

  const years = overview?.years ?? [];
  const tallest = Math.max(1, ...years.map(y => y.count));
  const first = years[0]?.year;
  const last = years.at(-1)?.year;
  // Every fifth year is labelled; the bar's share of the tallest is passed to the CSS as --h.
  const ticks = years.length ? [...new Set([first, ...years.map(y => y.year).filter(y => y % 5 === 0), last])] : [];

  return (
    <div className="atlas">
      <section className="atlas-hero">
        <p className="atlas-eyebrow">Public records of the federal government</p>
        <h1 className="atlas-title">What would you like to <em>explore?</em></h1>
        <p className="atlas-lede">
          Orders, laws, court decisions, the U.S. Code and reports, searchable by number or by title.
        </p>
        <AtlasBox key={query} query={query} onSearch={onSearch} />
        {query.trim() && <p className="atlas-note">{TOO_SHORT}</p>}
        <div className="atlas-try">
          {EXAMPLES.map(example => (
            <Link key={example} className="atlas-chip" to={`/?q=${encodeURIComponent(example)}`}>{example}</Link>
          ))}
        </div>
      </section>

      <section className="atlas-grid">
        {KINDS.map(({ kind, heading }) => {
          const k = byKind[kind];
          return (
            <div key={kind} className="atlas-tile">
              <div className="atlas-tile-head">
                <h2>{heading}</h2>
                {k && <span className="atlas-tile-n">{n(k.count)}</span>}
              </div>
              <p className="atlas-tile-how">{k?.how ?? ' '}</p>
              <ul>
                {(k?.examples ?? []).map(e => (
                  <li key={e.ref}>
                    <Link to={e.href}><span className="no">{e.label}</span><span className="t">{e.title}</span></Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {years.length > 0 && (
        <section className="atlas-span">
          <h3><span>Orders, memoranda and decisions by year</span><Link to="/timeline">Open the timeline →</Link></h3>
          <div className="atlas-bars" role="img" aria-label={`Documents per year, ${first} to ${last}`}>
            {years.map(y => (
              <i key={y.year} className={y.year >= last - 1 ? 'hi' : undefined} style={{ '--h': `${Math.round((y.count / tallest) * 100)}%` }} title={`${y.year}: ${n(y.count)}`} />
            ))}
          </div>
          <div className="atlas-years">{ticks.map(y => <span key={y}>{y}</span>)}</div>
          <p className="atlas-note">
            Executive orders from {first}, memoranda from 2009, Supreme Court decisions from 2020. Bills are not
            counted here: they are loaded from 2017 only.
          </p>
        </section>
      )}
    </div>
  );
}

// A search: the rail of kinds with counts, and the rows.
function Results({ query, kind, text, setParams }) {
  // A page number belongs to one search and one kind; for any other it is the first page.
  const scope = `${text}|${kind ?? ''}`;
  const [paged, setPaged] = useState({ scope, page: 1 });
  const page = paged.scope === scope ? paged.page : 1;
  const goToPage = p => { setPaged({ scope, page: p }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const search = value => setParams(value.trim() ? { q: value } : {}, { replace: true });

  const { data, loading, error } = useQuery(SEARCH, {
    variables: { query: text, kinds: kind ? [kind] : undefined, page, perPage: PER_PAGE },
  });
  const results = data?.search;
  // The counts cover every kind whichever kind is chosen, so the rail keeps all its options.
  const counts = results?.counts ?? [];
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  const capped = counts.some(c => c.capped);

  const choose = value => {
    const next = new URLSearchParams({ q: query });
    if (value) next.set('kind', value);
    setParams(next, { replace: true });
  };

  const rail = (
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
  );

  // Only the best rows of each kind can be paged to, which can be fewer than the count shown.
  const totalPages = results ? Math.max(1, Math.ceil(results.reachable / PER_PAGE)) : 1;

  return (
    <PageLayout rail={rail}>
      <div className="page-head">
        <h1 className="page-title">
          Search
          {results && !loading && (
            <small>
              {results.totalCount.toLocaleString()}{capped ? '+' : ''} {results.totalCount === 1 ? 'result' : 'results'} for “{text}”
              {kind && ` · ${HEADING[kind] ?? kind}`}
            </small>
          )}
        </h1>
        <Box key={query} query={query} onSearch={search} />
      </div>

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
    </PageLayout>
  );
}

export default function Explore() {
  // The search and the kind filter live in the address, so a result list can be linked to.
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const kind = params.get('kind') || null;
  const text = query.trim();

  // Too short a search is not run; the home page stays, with its box empty.
  if (text.length >= MIN_CHARS) return <Results query={query} kind={kind} text={text} setParams={setParams} />;
  return <Atlas query={query} onSearch={value => setParams(value.trim() ? { q: value } : {}, { replace: true })} />;
}
