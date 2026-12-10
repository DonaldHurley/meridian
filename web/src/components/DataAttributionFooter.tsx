import type { PageId } from '../types';

interface FooterProps {
  onNavigate: (page: PageId) => void;
}

export function DataAttributionFooter({ onNavigate }: FooterProps) {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Meridian</strong> — Self-updating open
          AI model &amp; API provider intelligence.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
          <span>
            Benchmarks &amp; pricing aggregated with attribution from{' '}
            <a href="https://artificialanalysis.ai/" target="_blank" rel="noreferrer">
              Artificial Analysis
            </a>
            ,{' '}
            <a href="https://models.dev/" target="_blank" rel="noreferrer">
              Models.dev
            </a>
            ,{' '}
            <a href="https://openrouter.ai/" target="_blank" rel="noreferrer">
              OpenRouter
            </a>
            ,{' '}
            <a href="https://llmpricing.dev/" target="_blank" rel="noreferrer">
              llmpricing.dev
            </a>{' '}
            &amp;{' '}
            <a href="https://github.com/BerriAI/litellm" target="_blank" rel="noreferrer">
              LiteLLM
            </a>
            , plus live RSS/Atom feeds from official AI labs &amp; tech publications.
          </span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate('pipeline')}
          >
            REST API &amp; Sync Logs
          </button>
        </div>
      </div>
    </footer>
  );
}
