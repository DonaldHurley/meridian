import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { ModelRecord, ProviderRecord } from '../types';
import { fmtPrice, fmtScore, fmtSpeed } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { LabBadge } from './LabBadge';

interface CommandSearchProps {
  open: boolean;
  onClose: () => void;
  models: ModelRecord[];
  providers: ProviderRecord[];
  onSelectModel: (model: ModelRecord) => void;
  onSelectProvider: (provider: ProviderRecord) => void;
}

export function CommandSearch({
  open,
  onClose,
  models,
  providers,
  onSelectModel,
  onSelectProvider,
}: CommandSearchProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const { matchedModels, matchedProviders } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        matchedModels: models.filter((m) => m.intelligence_index != null).slice(0, 8),
        matchedProviders: providers.slice(0, 5),
      };
    }
    const mm = models
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q) ||
          m.lab.toLowerCase().includes(q)
      )
      .slice(0, 10);
    const mp = providers
      .filter(
        (p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
      )
      .slice(0, 6);
    return { matchedModels: mm, matchedProviders: mp };
  }, [query, models, providers]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Quick search">
      <div className="command-modal" onClick={(e) => e.stopPropagation()}>
        <div className="command-input-row">
          <Search size={17} style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            id="command-search-input"
            className="command-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any AI model, lab, or API provider…"
          />
          <button className="icon-btn" onClick={onClose} aria-label="Close search">
            <X size={15} />
          </button>
        </div>

        <div className="command-results">
          {matchedModels.length > 0 && (
            <>
              <div className="command-section-label">Language Models</div>
              {matchedModels.map((m) => (
                <button
                  key={m.id}
                  className="command-item"
                  onClick={() => {
                    onSelectModel(m);
                    onClose();
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <LabBadge lab={m.lab} showName={false} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{m.name}</div>
                      <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {m.id}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    {m.intelligence_index != null && (
                      <span className="badge badge-blue mono">Idx {fmtScore(m.intelligence_index)}</span>
                    )}
                    <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {fmtPrice(m.price_blended)}/M
                    </span>
                    {m.speed_tps != null && (
                      <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {fmtSpeed(m.speed_tps)}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </>
          )}

          {matchedProviders.length > 0 && (
            <>
              <div className="command-section-label" style={{ marginTop: 8 }}>
                API Providers
              </div>
              {matchedProviders.map((p) => (
                <button
                  key={p.id}
                  className="command-item"
                  onClick={() => {
                    onSelectProvider(p);
                    onClose();
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <BrandLogo id={p.id} size={20} variant="provider" />
                    <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{p.name}</span>
                    <span className="badge badge-neutral">{p.tier}</span>
                  </div>
                  <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {p.model_count} models · {p.frontier_count} frontier
                  </span>
                </button>
              ))}
            </>
          )}

          {matchedModels.length === 0 && matchedProviders.length === 0 && (
            <div className="empty-state">No models or providers matching “{query}”.</div>
          )}
        </div>
      </div>
    </div>
  );
}
