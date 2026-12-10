import { Moon, RefreshCw, Search, Sun } from 'lucide-react';
import type { HealthResponse, PageId } from '../types';
import { fmtRelativeTime } from '../utils/format';

interface NavbarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onTriggerSync: () => void;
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
  onTriggerSync,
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
          <span className="brand-mark brand-mark-meridian" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.6" />
              <path
                d="M5.5 16.5 9.2 8.2l3.1 4.6 3.5-5.6 2.7 9.3"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="15.8" cy="7.2" r="2.1" fill="#3B82F6" />
            </svg>
          </span>
          <span className="brand-wordmark">Meridian</span>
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
            type="button"
            className="sync-status-btn"
            onClick={onTriggerSync}
            disabled={Boolean(syncing)}
            title="Click to sync live benchmarks, pricing & AI news now"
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
            className="icon-btn theme-btn"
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
