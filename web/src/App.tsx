import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { api } from './api/client';
import type {
  ChangelogEntry,
  HealthResponse,
  ModelRecord,
  NewsItemRecord,
  PageId,
  ProviderRecord,
} from './types';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { CommandSearch } from './components/CommandSearch';
import { ModelDrawer } from './components/ModelDrawer';
import { DataAttributionFooter } from './components/DataAttributionFooter';
import { OverviewPage } from './pages/OverviewPage';
import { ModelsPage } from './pages/ModelsPage';
import { ProvidersPage } from './pages/ProvidersPage';
import { ToolsPage } from './pages/ToolsPage';
import { ComparePage } from './pages/ComparePage';
import { PipelinePage } from './pages/PipelinePage';

const VALID_PAGES: PageId[] = ['overview', 'models', 'providers', 'tools', 'compare', 'pipeline'];

function readInitialPage(): PageId {
  const hash = window.location.hash.replace('#', '') as PageId;
  return VALID_PAGES.includes(hash) ? hash : 'overview';
}

function readInitialTheme(): 'light' | 'dark' {
  const stored = localStorage.getItem('meridian-theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

export function App() {
  const [page, setPage] = useState<PageId>(readInitialPage);
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);

  const [models, setModels] = useState<ModelRecord[]>([]);
  const [providers, setProviders] = useState<ProviderRecord[]>([]);
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);
  const [news, setNews] = useState<NewsItemRecord[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [selectedModel, setSelectedModel] = useState<ModelRecord | null>(null);
  const [focusedProviderId, setFocusedProviderId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('meridian-theme', theme);
  }, [theme]);

  // Sync URL hash with active page
  const navigate = useCallback((next: PageId) => {
    setPage(next);
    window.history.replaceState(null, '', `#${next}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => setPage(readInitialPage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [h, m, p, c, n] = await Promise.all([
        api.getHealth(),
        api.getModels({ limit: 1500 }),
        api.getProviders(),
        api.getChangelog(40),
        api.getNews('all', 65).catch(() => ({
          count: 0,
          counts_by_category: { all: 0, official: 0, news: 0, rumour: 0 },
          data: [] as NewsItemRecord[],
        })),
      ]);
      setHealth(h);
      setModels(m.data);
      setProviders(p.data);
      setChangelog(c.data);
      setNews(n.data);
      setSyncing(h.syncing);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach Meridian API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  // Poll briefly if backend is still running initial startup hydration
  useEffect(() => {
    if (!health?.syncing && models.length > 0) return;
    const timer = setInterval(() => {
      loadAll(false);
    }, 2500);
    return () => clearInterval(timer);
  }, [health?.syncing, models.length, loadAll]);

  const triggerSync = useCallback(async () => {
    setSyncing(true);
    try {
      await api.triggerSync();
      await loadAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  }, [loadAll]);

  const toggleCompare = useCallback((model: ModelRecord) => {
    setCompareIds((prev) => {
      if (prev.includes(model.id)) return prev.filter((id) => id !== model.id);
      if (prev.length >= 4) return prev;
      return [...prev, model.id];
    });
  }, []);

  const compareModels = compareIds
    .map((id) => models.find((m) => m.id === id))
    .filter((m): m is ModelRecord => Boolean(m));

  return (
    <div className="app-shell">
      <Navbar
        activePage={page}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenSearch={() => setSearchOpen(true)}
        health={health}
        compareCount={compareIds.length}
      />

      <main className="main-content">
        {error && (
          <div
            className="panel"
            style={{
              padding: '12px 16px',
              borderColor: 'var(--rose-border)',
              background: 'var(--rose-soft)',
              color: 'var(--rose)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>{error}</span>
            <button className="btn btn-sm" onClick={() => loadAll(true)}>
              Retry
            </button>
          </div>
        )}

        {loading && models.length === 0 ? (
          <div className="panel" style={{ padding: 36, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="skeleton-bar" style={{ width: '42%', height: 26 }} />
            <div className="skeleton-bar" style={{ width: '68%' }} />
            <div className="skeleton-bar" style={{ width: '100%', height: 220, marginTop: 12 }} />
          </div>
        ) : (
          <>
            {page === 'overview' && (
              <OverviewPage
                models={models}
                changelog={changelog}
                news={news}
                health={health}
                onSelectModel={setSelectedModel}
                onNavigate={navigate}
                onTriggerSync={triggerSync}
                syncing={syncing}
              />
            )}

            {page === 'models' && (
              <ModelsPage
                models={models}
                onSelectModel={setSelectedModel}
                compareIds={compareIds}
                onToggleCompare={toggleCompare}
              />
            )}

            {page === 'providers' && (
              <ProvidersPage
                models={models}
                providers={providers}
                initialProviderId={focusedProviderId}
                onSelectModel={setSelectedModel}
              />
            )}

            {page === 'tools' && (
              <ToolsPage models={models} onSelectModel={setSelectedModel} />
            )}

            {page === 'compare' && (
              <ComparePage
                models={models}
                compareIds={compareIds}
                onSetCompareIds={setCompareIds}
                onSelectModel={setSelectedModel}
              />
            )}

            {page === 'pipeline' && (
              <PipelinePage
                health={health}
                onTriggerSync={triggerSync}
                syncing={syncing}
              />
            )}
          </>
        )}
      </main>

      <DataAttributionFooter onNavigate={navigate} />

      {/* Mobile & Tablet Sticky Bottom Navigation */}
      <BottomNav activePage={page} onNavigate={navigate} compareCount={compareIds.length} />

      {/* Floating Compare Tray when models are checked outside the Compare page */}
      {compareModels.length > 0 && page !== 'compare' && (
        <div className="compare-tray" role="region" aria-label="Selected models for comparison">
          <div className="compare-tray-chips">
            {compareModels.map((m) => (
              <span key={m.id} className="compare-chip">
                {m.name}
                <button onClick={() => toggleCompare(m)} aria-label={`Remove ${m.name}`}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
          <button
            id="tray-open-compare"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('compare')}
          >
            Compare ({compareModels.length}) <ArrowRight size={13} />
          </button>
          <button
            className="btn btn-ghost btn-sm"
            style={{ color: 'inherit', opacity: 0.78 }}
            onClick={() => setCompareIds([])}
          >
            Clear
          </button>
        </div>
      )}

      {/* Global Model Deep-Dive Slide-Over Drawer */}
      <ModelDrawer
        model={selectedModel}
        onClose={() => setSelectedModel(null)}
        isCompared={selectedModel ? compareIds.includes(selectedModel.id) : false}
        onToggleCompare={toggleCompare}
      />

      {/* Global Cmd+K Spotlight Search */}
      <CommandSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        models={models}
        providers={providers}
        onSelectModel={(m) => setSelectedModel(m)}
        onSelectProvider={(p) => {
          setFocusedProviderId(p.id);
          navigate('providers');
        }}
      />
    </div>
  );
}

export default App;
