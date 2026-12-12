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
  { id: 'providers', label: 'Providers' },
  { id: 'tools', label: 'Tools' },
  { id: 'compare', label: 'Compare' },
  { id: 'pipeline', label: 'Pipeline' },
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
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button
          id="nav-brand-btn"
          className="brand-btn"
          onClick={() => onNavigate('overview')}
          aria-label="Meridian Home"
        >
          <img src="./icon.svg" width="34" height="34" alt="" />
          <span className="brand-wordmark">Meridian</span>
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
            aria-label="Search models"
            className="search-trigger"
            onClick={onOpenSearch}
            title="Quick search (⌘K)"
          >
            <Search size={14} />
            <span>Search models</span>
            <kbd className="kbd">⌘K</kbd>
          </button>

          <button
            id="nav-sync-status" aria-label="Sync data"
            type="button"
            className="sync-status-btn"
            onClick={onTriggerSync}
            disabled={Boolean(syncing)}
            title={lastSync?.completed_at ? `Updated ${fmtRelativeTime(lastSync.completed_at)}. Sync now` : 'Sync now'}
          >
            {syncing ? <RefreshCw size={13} className="spin" /> : <RefreshCw size={16} />}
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
