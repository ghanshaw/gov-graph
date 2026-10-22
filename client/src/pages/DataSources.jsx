import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client/react';
import { GET_SOURCE_PROGRAMS } from '../queries';
import PageLayout from '../components/PageLayout';
import Crumbs from '../components/Crumbs';
import { RailGroup, RadioOptions, Fact } from '../components/Rail';
import Loading from '../components/Loading';
import SearchBox from '../components/SearchBox';
import { bytes, LICENCE_CHIP, accessChip, ABSTRACT_OPTIONS, DOWNLOAD_OPTIONS, DATABASE_OPTIONS, publishers } from '../sources';

// Every program (statistics) and collection (documents) GovGraph uses (seed/data/sources.json): who publishes it,
// its terms, how it is fetched, and what was downloaded. Programs first, then collections, each in the file's order.
export default function DataSources() {
  const { data, loading, error } = useQuery(GET_SOURCE_PROGRAMS);
  const [filters, setFilters] = useState({ publisher: null, licence: null, access: null, abstract: null, download: null, database: null });
  const [search, setSearch] = useState('');
  const all = data?.sourcePrograms ?? [];
  const vocabulary = data?.sourceVocabulary;

  // Words typed in the search field: a program matches when every word is in its name, description, notes or
  // its organizations' names.
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const text = d => [d.name, d.slug, d.description, d.notes, d.outsideAbstract,
    ...d.organizations.flatMap(({ organization: o }) => [o.name, o.shortName, o.parentName])].filter(Boolean).join(' ').toLowerCase();
  const matches = d => words.every(w => text(d).includes(w));

  // Each filter's test; a program shows when it matches the search and passes every filter that is set.
  const tests = {
    publisher: v => d => publishers(d).some(o => o.kind === v),
    licence: v => d => d.licence === v,
    access: v => d => d.accessUsed.includes(v),
    abstract: v => ABSTRACT_OPTIONS.find(o => o.value === v).test,
    download: v => DOWNLOAD_OPTIONS.find(o => o.value === v).test,
    database: v => DATABASE_OPTIONS.find(o => o.value === v).test,
  };
  const passes = (d, except) => matches(d) && Object.entries(filters).every(([key, v]) => key === except || v == null || tests[key](v)(d));
  const shown = all.filter(d => passes(d));

  // A filter's options with how many programs each would show, given the other filters; only those in use.
  const options = (key, labels) => {
    const rest = all.filter(d => passes(d, key));
    const list = Object.entries(labels)
      .map(([value, label]) => ({ value, label, n: rest.filter(tests[key](value)).length }))
      .filter(o => o.n > 0 || filters[key] === o.value);
    return [{ value: null, label: `All (${rest.length})` }, ...list.map(o => ({ value: o.value, label: `${o.label} (${o.n})` }))];
  };
  const set = key => value => setFilters(f => ({ ...f, [key]: value }));

  // The filters in force, as [key, group, value label], so a narrowed list says why it is narrow.
  const labelOf = {
    publisher: ['Publisher', v => vocabulary?.organizationKinds[v]],
    licence: ['Terms', v => vocabulary?.licences[v]],
    access: ['Fetched by', v => vocabulary?.access[v]],
    abstract: ['Statistical Abstract', v => ABSTRACT_OPTIONS.find(o => o.value === v)?.label],
    download: ['Downloads', v => DOWNLOAD_OPTIONS.find(o => o.value === v)?.label],
    database: ['Database', v => DATABASE_OPTIONS.find(o => o.value === v)?.label],
  };
  const active = Object.entries(filters).filter(([, v]) => v != null)
    .map(([key, v]) => [key, labelOf[key][0], labelOf[key][1](v) ?? v]);

  const files = all.reduce((n, d) => n + d.fileCount, 0);
  const size = all.reduce((n, d) => n + d.fileBytes, 0);
  // How far along collecting is, over every program and collection known (licensed ones included).
  const progress = [
    ['Downloaded', 'files on disk', all.filter(d => d.fileCount > 0).length],
    ['In the database', 'series or documents loaded', all.filter(d => d.loaded).length],
  ];
  const organizations = new Set(all.flatMap(d => publishers(d).map(o => o.slug))).size;

  const rail = vocabulary && (
    <>
      <RailGroup title="Collected">
        <Fact label="Programs">{all.length}</Fact>
        <Fact label="Publishers">{organizations}</Fact>
        <Fact label="Files">{files.toLocaleString()}</Fact>
        <Fact label="On disk">{bytes(size)}</Fact>
      </RailGroup>
      <RailGroup title="Downloads">
        <RadioOptions label="Downloads"
          options={options('download', Object.fromEntries(DOWNLOAD_OPTIONS.map(o => [o.value, o.label])))}
          value={filters.download} onChange={set('download')} />
      </RailGroup>
      <RailGroup title="Database">
        <RadioOptions label="Database"
          options={options('database', Object.fromEntries(DATABASE_OPTIONS.map(o => [o.value, o.label])))}
          value={filters.database} onChange={set('database')} />
      </RailGroup>
      <RailGroup title="Publisher">
        <RadioOptions label="Publisher" options={options('publisher', vocabulary.organizationKinds)} value={filters.publisher} onChange={set('publisher')} />
      </RailGroup>
      <RailGroup title="Terms">
        <RadioOptions label="Terms" options={options('licence', vocabulary.licences)} value={filters.licence} onChange={set('licence')} />
      </RailGroup>
      <RailGroup title="Fetched by">
        <RadioOptions label="Fetched by" options={options('access', vocabulary.access)} value={filters.access} onChange={set('access')} />
      </RailGroup>
      <RailGroup title="Statistical Abstract">
        <RadioOptions label="Statistical Abstract"
          options={options('abstract', Object.fromEntries(ABSTRACT_OPTIONS.map(o => [o.value, o.label])))}
          value={filters.abstract} onChange={set('abstract')} />
      </RailGroup>
    </>
  );

  const groups = vocabulary ? Object.entries(vocabulary.programKinds).map(([kind, label]) => [kind, label, shown.filter(d => d.kind === kind)]) : [];

  return (
    <PageLayout rail={rail}>
      <Crumbs items={[{ label: 'Sources' }]} />
      <div className="page-head">
        <h1 className="page-title">
          Data Sources <small>{shown.length === all.length ? `${all.length} programs and collections` : `${shown.length} of ${all.length}`}</small>
        </h1>
        <SearchBox value={search} onChange={setSearch} placeholder="Program, publisher, subject…" />
      </div>
      {active.length > 0 && (
        <div className="source-active-filters">
          <span>Showing only, all at once:</span>
          {active.map(([key, group, label]) => (
            <button key={key} type="button" className="chip accent" onClick={() => set(key)(null)} title={`Take out ${group}: ${label}`}>
              {group}: {label} ×
            </button>
          ))}
          <button type="button" className="btn small" onClick={() => setFilters(f => Object.fromEntries(Object.keys(f).map(k => [k, null])))}>Clear filters</button>
          <span className="source-active-note">Counts in the rail are within the other filters; the bars below are over every program.</span>
        </div>
      )}
      {all.length > 0 && (
        <div className="source-progress">
          {progress.map(([label, what, n]) => (
            <div key={label} className="source-progress-item">
              <div className="source-progress-head">
                <span>{label}</span>
                <strong>{Math.round((100 * n) / all.length)}%</strong>
              </div>
              <div className="source-progress-bar"><span style={{ width: `${(100 * n) / all.length}%` }} /></div>
              <span className="sub">{n} of {all.length} programs and collections · {what}</span>
            </div>
          ))}
        </div>
      )}
      <p className="lede">
        Every program (statistics) and collection (documents) GovGraph uses: who publishes it, what its terms allow, how it is fetched, and each file
        downloaded. Federal works are public domain; other publishers' terms are read on their sites, and marked not checked until then. The 2012
        Statistical Abstract of the United States is the list of what to collect; those it does not cite say why
        they are here. <Link to="/sources/abstract-coverage" className="inline-link">Coverage of the Abstract, table by table</Link>
      </p>

      {loading && <Loading />}
      {error && <div className="error">Failed to load sources: {error.message}</div>}

      {groups.filter(([, , list]) => list.length).map(([kind, label, list]) => (
        <section key={kind} id={kind} className="page-section">
          <h2 className="section-title">{label}</h2>
          <table className="records">
            <thead>
              <tr>
                <th>{label.replace(/s$/, '')}</th>
                <th className="wide-only">Terms</th>
                <th className="wide-only">Fetched by</th>
                <th className="date">Files</th>
              </tr>
            </thead>
            <tbody>
              {list.map(d => (
                <tr key={d.slug}>
                  <td className="title">
                    <Link to={`/sources/${d.slug}`}>{d.name}</Link>
                    <span className="sub">
                      {publishers(d).map(o => o.shortName).join(', ')}
                      {d.status !== 'active' && ` · ${d.statusLabel}`}
                      {d.seriesCount > 0 && ` · ${d.seriesCount.toLocaleString()} series`}
                      {d.abstractTableCount > 0 && ` · ${d.abstractTableCount} Abstract ${d.abstractTableCount === 1 ? 'table' : 'tables'}`}
                    </span>
                    {d.downloadNotFetched && (
                      <span className="sub source-not-fetched">
                        <strong>Not fetched{d.downloadNeeds ? ` (${d.downloadNeeds.toLowerCase()})` : ''}:</strong> {d.downloadNotFetched}
                      </span>
                    )}
                    {d.inAbstract === false && (
                      <span className="sub source-flag" title={d.outsideAbstract}>Not in the Statistical Abstract: {d.outsideAbstract}</span>
                    )}
                  </td>
                  <td className="wide-only"><span className={LICENCE_CHIP[d.licence]}>{d.licenceLabel}</span></td>
                  <td className="wide-only">
                    <div className="chips">
                      {d.collected ? d.accessUsed.map(a => <span key={a} className={accessChip(a)}>{vocabulary.access[a]}</span>)
                        : <span className="chip">{d.fileCount ? 'Downloaded, not loaded' : 'Not collected'}</span>}
                      {d.downloadState === 'to-get' && <span className="chip">Still to get</span>}
                      {d.loaded && <span className="chip ok">In the database</span>}
                    </div>
                  </td>
                  <td className="date">
                    {d.fileCount ? d.fileCount.toLocaleString() : '—'}
                    {d.fileCount > 0 && <span className="sub">{bytes(d.fileBytes)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      {!loading && all.length > 0 && shown.length === 0 && (
        <div className="state">Nothing matches {words.length ? `“${search.trim()}”` : 'these filters'}.</div>
      )}
    </PageLayout>
  );
}
