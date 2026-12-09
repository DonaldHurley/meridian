import { Moon, RefreshCw, Search, Sun } from 'lucide-react';
import type { HealthResponse, PageId } from '../types';
import { fmtRelativeTime } from '../utils/format';

interface NavbarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  health: HealthResponse | null;
  compareCount: number;
}

const NAV_ITEMS: Array<{ id: PageId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'models', label: 'Models' },
  { id: 'providers', label: 'API Providers' },
  { id: 'tools', label: 'Tools' },
  { id: 'compare', label: 'Compare' },
  { id: 'pipeline', label: 'Pipeline & API' },
];

export function Navbar({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  onOpenSearch,
  health,
  compareCount,
}: NavbarProps) {
  const syncing = health?.syncing;
  const lastSync = health?.last_sync;
  const dotClass = syncing
    ? 'status-dot syncing'
    : lastSync?.status === 'error'
      ? 'status-dot error'
      : 'status-dot';

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button
          id="nav-brand-btn"
          className="brand-btn"
          onClick={() => onNavigate('overview')}
          aria-label="Meridian Home"
        >
          <span className="brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 19V5l6 8 6-8v14"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="20.5" cy="7.5" r="2" fill="#3B82F6" />
              <path d="M20.5 11.5V19" stroke="#3B82F6" strokeWidth="2.3" strokeLinecap="round" />
            </svg>
          </span>
          <span>Meridian</span>
          <span className="brand-sub">AI Index</span>
        </button>

        <nav className="nav-links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              id={`nav-link-${item.id}`}
              className={`nav-link${activePage === item.id ? ' active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <span>{item.label}</span>
              {item.id === 'compare' && compareCount > 0 && (
                <span className="nav-badge">{compareCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <button
            id="open-command-search"
            className="search-trigger"
            onClick={onOpenSearch}
            title="Quick search (⌘K)"
          >
            <Search size={14} />
            <span>Search models…</span>
            <kbd className="kbd">⌘K</kbd>
          </button>

          <button
            id="nav-sync-status"
            className="sync-status-btn"
            onClick={() => onNavigate('pipeline')}
            title="View live sync pipeline & upstream feeds"
          >
            {syncing ? <RefreshCw size={13} className="spin" /> : <span className={dotClass} />}
            <span className="mono" style={{ fontSize: '0.76rem' }}>
              {syncing
                ? 'Syncing…'
                : lastSync?.completed_at
                  ? fmtRelativeTime(lastSync.completed_at)
                  : 'Live'}
            </span>
          </button>

          <button
            id="theme-toggle-btn"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
        </div>
      </div>
    </header>
  );
}
