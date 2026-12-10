import { useMemo, useState } from 'react';
import { ArrowUpRight, Flame, MessageSquare, Newspaper, Radio, RefreshCw, Sparkles } from 'lucide-react';
import type { NewsItemRecord } from '../types';
import { fmtRelativeTime } from '../utils/format';
import { getLabMeta } from '../utils/labs';
import { BrandLogo, SourceLogo } from './BrandLogo';

interface DailyNewsBriefingProps {
  items: NewsItemRecord[];
  onRefresh?: () => void;
  syncing?: boolean;
}

type NewsTab = 'all' | 'official' | 'news' | 'rumour';

const CATEGORY_META: Record<
  NewsItemRecord['category'],
  { label: string; badgeClass: string }
> = {
  official: { label: 'Official Lab', badgeClass: 'badge-emerald' },
  news: { label: 'AI News', badgeClass: 'badge-blue' },
  rumour: { label: 'Rumour & Signal', badgeClass: 'badge-amber' },
};

export function DailyNewsBriefing({ items, onRefresh, syncing = false }: DailyNewsBriefingProps) {
  const [tab, setTab] = useState<NewsTab>('all');
  const [expanded, setExpanded] = useState(false);

  const counts = useMemo(
    () => ({
      all: items.length,
      official: items.filter((i) => i.category === 'official').length,
      news: items.filter((i) => i.category === 'news').length,
      rumour: items.filter((i) => i.category === 'rumour').length,
    }),
    [items]
  );

  const filtered = useMemo(() => {
    if (tab === 'all') return items;
    return items.filter((i) => i.category === tab);
  }, [items, tab]);

  // Select Lead Story (prefer a rich story with summary & lab mention near the top)
  const { lead, secondary, wire } = useMemo(() => {
    if (filtered.length === 0) {
      return { lead: null, secondary: [] as NewsItemRecord[], wire: [] as NewsItemRecord[] };
    }
    const leadIdx = filtered.findIndex(
      (i, idx) => idx < 10 && i.summary && i.summary.length > 60 && i.mentioned_labs.length > 0
    );
    const chosenLeadIdx = leadIdx >= 0 ? leadIdx : 0;
    const leadItem = filtered[chosenLeadIdx];
    const rest = filtered.filter((_, idx) => idx !== chosenLeadIdx);

    // Pick 2 secondary feature cards (ideally varied categories when viewing "All")
    const sec: NewsItemRecord[] = [];
    const usedIds = new Set<string>([leadItem.id]);

    if (tab === 'all') {
      const wantedCats: Array<NewsItemRecord['category']> = ['rumour', 'official', 'news'];
      for (const cat of wantedCats) {
        if (sec.length >= 2) break;
        if (cat === leadItem.category) continue;
        const match = rest.find(
          (i) => !usedIds.has(i.id) && i.category === cat && (i.summary || i.points != null)
        );
        if (match) {
          sec.push(match);
          usedIds.add(match.id);
        }
      }
    }
    for (const item of rest) {
      if (sec.length >= 2) break;
      if (!usedIds.has(item.id)) {
        sec.push(item);
        usedIds.add(item.id);
      }
    }

    const wireList = rest.filter((i) => !usedIds.has(i.id));
    return { lead: leadItem, secondary: sec, wire: wireList };
  }, [filtered, tab]);

  const visibleWire = expanded ? wire.slice(0, 22) : wire.slice(0, 6);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      id="daily-ai-briefing"
      className="panel news-panel animate-rise stagger-2"
      aria-label="Daily AI News and Frontier Rumours"
    >
      <div className="panel-header">
        <div className="panel-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2>Daily AI Briefing</h2>
            <span className="badge badge-neutral mono" style={{ fontSize: '0.7rem' }}>
              13 live feeds
            </span>
            {onRefresh && (
              <button
                id="news-refresh-btn"
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ height: 24, padding: '0 8px', fontSize: '0.73rem' }}
                onClick={onRefresh}
                disabled={syncing}
                title="Pull latest stories and live benchmarks now"
              >
                <RefreshCw size={12} className={syncing ? 'spin' : ''} />
                {syncing ? 'Refreshing…' : 'Refresh'}
              </button>
            )}
          </div>
          <span className="panel-subtitle">
            Credible official lab blogs, frontier news reporting &amp; vetted rumours and community signals
          </span>
        </div>

        <div className="segmented news-tabs" role="tablist" aria-label="Filter briefing by source type">
          {(
            [
              { id: 'all', label: 'All Stories', count: counts.all, icon: Newspaper },
              { id: 'official', label: 'Official Labs', count: counts.official, icon: Sparkles },
              { id: 'news', label: 'AI News', count: counts.news, icon: Radio },
              { id: 'rumour', label: 'Rumours & Signals', count: counts.rumour, icon: Flame },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                id={`news-tab-${t.id}`}
                role="tab"
                aria-selected={tab === t.id}
                className={`seg-btn news-seg-btn${tab === t.id ? ' active' : ''}`}
                onClick={() => {
                  setTab(t.id);
                  setExpanded(false);
                }}
              >
                <Icon size={13} />
                <span>{t.label}</span>
                <span className="news-tab-count">{t.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="news-layout">
        {/* Left Column: Lead Editorial Feature + 2 Secondary Highlights + Source Strip */}
        <div className="news-featured-col">
          {lead && (
            <a
              href={lead.url}
              target="_blank"
              rel="noreferrer noopener"
              className="news-lead-card"
            >
              <div className="news-meta-row">
                <div className="news-source-pill">
                  <SourceLogo sourceId={lead.source_id} size={22} />
                  <span className="news-source-name">{lead.source_name}</span>
                </div>
                <div className="news-meta-right">
                  <span className={`badge ${CATEGORY_META[lead.category].badgeClass}`}>
                    {CATEGORY_META[lead.category].label}
                  </span>
                  <span className="news-time">{fmtRelativeTime(lead.published_at)}</span>
                </div>
              </div>

              <h3 className="news-lead-title">{lead.title}</h3>

              {lead.summary && <p className="news-lead-summary">{lead.summary}</p>}

              <div className="news-card-foot">
                <div className="news-labs-row">
                  {lead.mentioned_labs.map((lab) => {
                    const meta = getLabMeta(lab);
                    return (
                      <span key={lab} className="news-lab-tag" title={meta.name}>
                        <BrandLogo id={lab} size={16} />
                        <span>{meta.name}</span>
                      </span>
                    );
                  })}
                  {lead.points != null && (
                    <span className="badge badge-amber mono">▲ {lead.points}</span>
                  )}
                </div>
                <span className="news-read-link">
                  Read story <ArrowUpRight size={13} />
                </span>
              </div>
            </a>
          )}

          {secondary.length > 0 && (
            <div className="news-secondary-grid">
              {secondary.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="news-secondary-card"
                >
                  <div className="news-meta-row">
                    <div className="news-source-pill">
                      <SourceLogo sourceId={item.source_id} size={18} />
                      <span className="news-source-name">{item.source_name}</span>
                    </div>
                    <span className={`badge ${CATEGORY_META[item.category].badgeClass}`}>
                      {CATEGORY_META[item.category].label}
                    </span>
                  </div>

                  <h4 className="news-secondary-title">{item.title}</h4>

                  {item.summary && <p className="news-secondary-summary">{item.summary}</p>}

                  <div className="news-card-foot">
                    <div className="news-labs-row">
                      {item.mentioned_labs.slice(0, 2).map((lab) => (
                        <BrandLogo key={lab} id={lab} size={16} />
                      ))}
                      {item.points != null && (
                        <span className="mono news-points-mini">▲ {item.points}</span>
                      )}
                    </div>
                    <span className="news-time">{fmtRelativeTime(item.published_at)}</span>
                  </div>
                </a>
              ))}
            </div>
          )}

          <div className="news-sources-strip" aria-label="Tracked credible AI sources">
            <span className="news-sources-label">Sources</span>
            <div className="news-sources-logos">
              {[
                ['openai', 'OpenAI'],
                ['deepmind', 'DeepMind'],
                ['huggingface', 'Hugging Face'],
                ['the-decoder', 'The Decoder'],
                ['the-verge', 'The Verge'],
                ['techcrunch', 'TechCrunch'],
                ['mit-tech-review', 'MIT Tech Review'],
                ['ars-technica', 'Ars Technica'],
                ['simon-willison', 'Simon Willison'],
                ['hacker-news', 'Hacker News'],
              ].map(([sid, label]) => (
                <span key={sid} className="news-source-dot-chip" title={label}>
                  <SourceLogo sourceId={sid} size={16} />
                  <span>{label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Scannable Live Wire */}
        <div className="news-wire-col">
          <div className="news-wire-header">
            <span className="news-wire-label">Live Wire</span>
            <span className="news-wire-count">
              Showing {Math.min(visibleWire.length, wire.length)} of {wire.length} stories
            </span>
          </div>

          <div className="news-wire-list">
            {visibleWire.map((item) => (
              <div key={item.id} className="news-wire-row">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="news-wire-link"
                >
                  <SourceLogo sourceId={item.source_id} size={20} />
                  <div className="news-wire-body">
                    <div className="news-wire-top">
                      <span className="news-wire-source">{item.source_name}</span>
                      <span className={`news-cat-dot cat-${item.category}`} aria-hidden="true" />
                      <span className="news-wire-cat">{CATEGORY_META[item.category].label}</span>
                      <span className="news-wire-dot">·</span>
                      <span className="news-time">{fmtRelativeTime(item.published_at)}</span>
                    </div>
                    <div className="news-wire-title">{item.title}</div>
                  </div>
                  <ArrowUpRight size={14} className="news-wire-arrow" />
                </a>

                {(item.mentioned_labs.length > 0 || item.points != null || item.discussion_url) && (
                  <div className="news-wire-extras">
                    <div className="news-labs-row">
                      {item.mentioned_labs.map((lab) => (
                        <span key={lab} className="news-lab-mini" title={getLabMeta(lab).name}>
                          <BrandLogo id={lab} size={14} />
                          <span>{getLabMeta(lab).name}</span>
                        </span>
                      ))}
                    </div>
                    {item.discussion_url && (
                      <a
                        href={item.discussion_url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="news-discuss-link"
                        title="Open community discussion thread"
                      >
                        {item.points != null && <span>▲ {item.points}</span>}
                        {item.comments != null && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <MessageSquare size={11} /> {item.comments}
                          </span>
                        )}
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {wire.length > 6 && (
            <div className="news-wire-footer">
              <button
                id="news-toggle-more"
                className="btn btn-sm"
                style={{ width: '100%' }}
                onClick={() => setExpanded((e) => !e)}
              >
                {expanded ? 'Show fewer stories' : `Show ${Math.min(16, wire.length - 6)} more stories`}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
