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
        <Link className="brand" to="/">
          <svg className="brand-mark" viewBox="-3.4 0.6 64.76 64.76" fill="none" aria-hidden="true">
            <path
              d="M10 3 L39 3 L53 17 L53 57 Q53 60 50 60 L10 60 Q7 60 7 57 L7 6 Q7 3 10 3 Z"
              fill="#e6f4f2"
              stroke="#14181f"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M39 3 L39 17 L53 17 Z" fill="#0f766e" stroke="#14181f" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="33" y1="44" x2="47" y2="61" stroke="#14181f" strokeWidth="7.4" strokeLinecap="round" />
            <line x1="33" y1="44" x2="47" y2="61" stroke="#0f766e" strokeWidth="5.2" strokeLinecap="round" />
            <circle cx="22" cy="31" r="17" fill="#0f766e" stroke="#14181f" strokeWidth="1.9" />
            <circle cx="22" cy="31" r="11" fill="#e6f4f2" stroke="#14181f" strokeWidth="1.7" />
            <path d="M16.5 26.5 Q14 31.5 17.5 35.5" fill="none" stroke="#14181f" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
          GovGraph <span>Public Records</span>
        </Link>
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
