import { Link, useLocation } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Search' },
  { to: '/presidents', label: 'Presidents' },
  { to: '/executive-orders', label: 'Executive Orders' },
  { to: '/supreme-court', label: 'Supreme Court' },
  { to: '/congress', label: 'Congress' },
  { to: '/code', label: 'U.S. Code' },
  { to: '/reports', label: 'Reports' },
  { to: '/people', label: 'People' },
  { to: '/demographics', label: 'Demographics' },
  { to: '/timeline', label: 'Timeline' },
  { to: '/economy', label: 'Economic Data' },
  { to: '/corpus', label: 'Corpus' },
  { to: '/case-graph', label: 'Case Graph' },
  { to: '/taxonomies', label: 'Taxonomies' },
  { to: '/sources', label: 'Sources' },
  { to: '/tags', label: 'Tags' },
  { to: '/favorites', label: 'Favorites' },
];

export default function Header() {
  const { pathname } = useLocation();

  return (
    <header className="top">
      <div className="top-inner">
        <Link className="brand" to="/">GovGraph <span>Public Records</span></Link>
        <nav>
          {NAV.map(({ to, label }) => {
            // Search is the home page, and only that. President pages live at the root (/:slug/…), so
            // "Presidents" is /presidents and whatever else no other item claims.
            const claimed = path => NAV.some(item => item.to !== '/' && item.to !== '/presidents' && path.startsWith(item.to));
            const active = to === '/' ? pathname === '/'
              : to === '/presidents' ? pathname.startsWith('/presidents') || (pathname !== '/' && !claimed(pathname))
              : pathname.startsWith(to);
            return <Link key={to} to={to} className={active ? 'on' : undefined}>{label}</Link>;
          })}
        </nav>
      </div>
    </header>
  );
}
