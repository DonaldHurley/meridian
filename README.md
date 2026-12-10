# Meridian — Self-Updating AI Model & API Provider Analysis

A full-stack, self-updating AI model benchmarking and API provider intelligence platform inspired by [Artificial Analysis](https://artificialanalysis.ai/).

- **Live Auto-Updating Site (GitHub Pages):** https://donaldhurley.github.io/meridian/ *(automatically refreshed every 6 hours via GitHub Actions)*
- **Full-Stack Mode (Node 22 + SQLite + REST API):** Run locally or self-host via Docker for live on-demand sync, historical SQLite snapshots, and programmatic REST API access.

## Key Features

- **Zero-Key Multi-Source Auto-Sync Engine**: Automatically pulls, normalizes, deduplicates, and joins live data every 6 hours (configurable) from:
  - **LLM Pricing & Artificial Analysis v5 Feed** (`llmpricing.dev/api/models.json`) — Intelligence Index v5, 6 Capability Indexes, 29+ granular benchmarks, output speed (tok/s), TTFT, cost per task, and usage share
  - **Models.dev Open Catalog** (`models.dev/api.json`) — 329+ API providers, exact per-provider input/output/cache pricing, context windows, and reasoning effort metadata
  - **OpenRouter Live Catalog & Telemetry** (`openrouter.ai/api/v1/models` + `/endpoints`) — Live model catalog plus real-time 24h provider uptime and quantization telemetry on top frontier models
  - **LiteLLM Pricing Registry** — Cross-checked cloud provider pricing (AWS Bedrock, Vertex AI, Azure, etc.)
  - **Daily AI News & Frontier Signals** — Live RSS/Atom/JSON aggregation across 13 credible official AI labs (OpenAI, Google DeepMind, Google AI, Hugging Face), tech reporting (The Decoder, The Verge AI, TechCrunch AI, MIT Tech Review, Ars Technica, Simon Willison), and frontier community signals (Hacker News, Lobsters AI)
  - **Optional Artificial Analysis Direct API v2** — Plug in your free/pro `x-api-key` in **Pipeline & API** settings (or via `ARTIFICIAL_ANALYSIS_API_KEY`) to overlay direct AA v2 evaluations
- **Cross-Device Installable PWA**: Built for PC, phone, and tablet with responsive mobile-first layouts, frosted-glass sticky bottom navigation on `< 960px` viewports, `manifest.webmanifest`, vector app icons, Light/Dark editorial themes, and crisp multi-color vector brand logos.
- **Historical Snapshots & Auto-Diff Changelog**: Persists every sync run in SQLite (`node:sqlite`), tracks time-series snapshots, and automatically detects new models, score updates, speed shifts, and price drops/increases.
- **Interactive Analysis Views**:
  - **Overview**: 4-card Category Leaders strip, **Daily AI Briefing** (Official Labs, AI News, Rumours & Signals), flagship Intelligence / Speed / Cost-per-Task leaderboards, interactive **Pareto Efficiency Frontier** scatter plot, tabbed Capability Indexes explorer, and Releases & Changelog feed.
  - **Models Leaderboard**: 1,300+ models with brand-logo lab filters, 6 column presets, multi-filtering, inline micro-bars, comparison checkboxes, and CSV/JSON export.
  - **API Providers**: Per-Model Provider Matrix (pricing spread, prompt cache discounts, quantization, live 24h uptime) + searchable directory of 350+ API providers with slide-over detail drawers.
  - **Interactive Decision Tools**: Custom Weighted Index Builder, Production Workload Cost Calculator (with prompt cache hit savings), and Meridian Advisor Model Recommender.
  - **Side-by-Side Compare**: Up to 4 models overlaid on a 6-axis radar chart with winner-highlighted scorecards and granular benchmark diffs.
  - **Pipeline & REST API**: Live sync controls, upstream source health, scheduler settings, optional API key vault, audit logs, and built-in REST API v1 playground.

## Quick Start

```bash
# 1. Install dependencies
npm install && npm run install:all

# 2. Run an immediate live data sync
npm run sync

# 3. Start both backend API (port 3001) and Vite frontend (port 5173)
npm run dev
```

Or deploy in one command with Docker:

```bash
docker compose up --build -d
# Serves both the UI and REST API on http://localhost:3001
```

## REST API v1

- `GET /api/v1/health` — Dataset counts, scheduler config, and last sync summary
- `GET /api/v1/models` — Filterable & sortable language models (`q`, `lab`, `open_weights`, `reasoning`, `multimodal`, `benchmarked`, `max_price`, `min_context`, `sort`, `order`, `limit`)
- `GET /api/v1/models/:slug` — Full model profile, all provider endpoints, and snapshot history
- `GET /api/v1/providers` — API providers leaderboard (`q`, `tier`, `sort`)
- `GET /api/v1/endpoints?model_id=...` — Per-model provider pricing & uptime matrix
- `GET /api/v1/news` — Daily AI news, official lab announcements & frontier rumours (`category=all|official|news|rumour`, `limit`)
- `GET /api/v1/changelog` — Recent frontier releases and auto-detected price/score diffs
- `POST /api/v1/recommend` — Constraint-based model recommendation engine
- `POST /api/v1/sync` — Trigger an immediate live multi-source sync

## Attribution

Data aggregated with attribution from [Artificial Analysis](https://artificialanalysis.ai/), [Models.dev](https://models.dev/), [OpenRouter](https://openrouter.ai/), [llmpricing.dev](https://llmpricing.dev/), [LiteLLM](https://github.com/BerriAI/litellm), and official AI lab & tech publication RSS/Atom feeds.
