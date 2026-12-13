import { configurations, resolveSelections, selectionId } from './utils/efforts';
import { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { comparisonHash, readShortlist } from './utils/shortlist';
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
  const hash = window.location.hash.slice(1).split('?')[0] as PageId;
  return VALID_PAGES.includes(hash) ? hash : 'overview';
}

function readInitialTheme(): 'light' | 'dark' {
  const stored = localStorage.getItem('meridian-theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return 'dark';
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
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [selectedModel, setSelectedModel] = useState<ModelRecord | null>(null);
  const [focusedProviderId, setFocusedProviderId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>(() => readShortlist(window.location.hash));
  const [searchOpen, setSearchOpen] = useState(false);

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('meridian-theme', theme);
  }, [theme]);

  // Sync URL hash with active page
  const navigate = useCallback((next: PageId, query?: string) => {
    const hash =
      next === 'compare'
        ? comparisonHash(compareIds)
        : `#${next}${query ? `?${query}` : ''}`;
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [compareIds]);

  useEffect(() => {
    const onHashChange = () => {
      const page = readInitialPage();
      setPage(page);
      if (page === 'compare') {
        const ids = readShortlist(window.location.hash);
        setCompareIds(models.length ? resolveSelections(ids, models) : ids);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [models]);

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
        api.getModels({ limit: 2000 }),
        api.getProviders(),
        api.getChangelog(40),
        api.getNews('all', 65).catch(() => ({
          count: 0,
          counts_by_category: { all: 0, official: 0, news: 0, rumour: 0 },
          data: [] as NewsItemRecord[],
        })),
      ]);
      if (!api.isStatic() && m.data.length === 2000) {
        while (m.data.length < h.counts.total_models) {
          const next = await api.getModels({limit:2000,offset:m.data.length});
          if (!next.data.length) break;
          m.data.push(...next.data);
        }
      }
      setHealth(h);
      setModels(m.data);
      if (m.data.length) {
        setCompareIds(ids => resolveSelections(ids,m.data));
      }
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

  const showToast = useCallback((message: string) => {
    setSyncToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setSyncToast(null);
    }, 6000);
  }, []);

  const triggerSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    setError(null);
    try {
      const res = await api.triggerSync();
      await loadAll(false);
      showToast(res.summary || 'Live sync complete — latest benchmarks & news loaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live sync failed — please retry.');
    } finally {
      setSyncing(false);
    }
  }, [syncing, loadAll, showToast]);

  const toggleCompare = useCallback((model: ModelRecord) => {
    const id = selectionId(model);
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((other) => other !== id);
      if (prev.length >= 4) return prev;
      return [...prev,id];
    });
  }, []);

  const options = useMemo(() => configurations(models), [models]);
  const compareModels = compareIds
    .map((id) => options.find((m) => m.id === id))
    .filter((m): m is ModelRecord => Boolean(m));

  const effectiveHealth = health ? { ...health, syncing: syncing || health.syncing } : null;

  return (
    <div className="app-shell">
      <Navbar
        activePage={page}
        onNavigate={navigate}
        onTriggerSync={triggerSync}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenSearch={() => setSearchOpen(true)}
        health={effectiveHealth}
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
                compareIds={compareIds}
                onToggleCompare={toggleCompare}
                models={models}
                changelog={changelog}
                news={news}
                health={effectiveHealth}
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
                models={options}
                compareIds={compareIds}
                onSetCompareIds={ids => {
                  setCompareIds(ids);
                  window.history.replaceState(null, '', comparisonHash(ids));
                }}
                onSelectModel={setSelectedModel}
              />
            )}

            {page === 'pipeline' && (
              <PipelinePage
                health={effectiveHealth}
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

      {/* Live Sync Confirmation Toast */}
      {syncToast && (
        <div id="sync-toast" className="sync-toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} className="sync-toast-icon" />
          <span style={{ flex: 1 }}>{syncToast}</span>
          <button
            type="button"
            className="sync-toast-close"
            onClick={() => setSyncToast(null)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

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
        compareIds={compareIds}
        onSelect={setSelectedModel}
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
