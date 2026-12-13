# Meridian — Self-Updating AI Model & API Provider Analysis

A full-stack, self-updating AI model benchmarking and API provider intelligence platform inspired by [Artificial Analysis](https://artificialanalysis.ai/).

- **Live Auto-Updating Site (GitHub Pages):** https://donaldhurley.github.io/meridian/ *(scheduled to refresh every 2 hours via GitHub Actions)*
- **Full-Stack Mode (Node 22 + SQLite + REST API):** Run locally or self-host via Docker for live on-demand sync, historical SQLite snapshots, and programmatic REST API access.

## Key Features

- **Zero-Key Multi-Source Auto-Sync Engine**: Automatically pulls, normalizes, deduplicates, and joins live data every 6 hours (configurable) from:
  - **Artificial Analysis** directly supplies benchmark configurations from its [leaderboard](https://artificialanalysis.ai/leaderboards/models) and public model pages. See [benchmark coverage](#benchmark-coverage).
  - **LLM Pricing & Artificial Analysis v5 Feed** (`llmpricing.dev/api/models.json`) — Intelligence Index v5, 6 Capability Indexes, 29+ granular benchmarks, output speed (tok/s), TTFT, cost per task, and usage share
  - **Models.dev Open Catalog** (`models.dev/api.json`) — 329+ API providers, exact per-provider input/output/cache pricing, context windows, and reasoning effort metadata
  - **OpenRouter Live Catalog & Telemetry** (`openrouter.ai/api/v1/models` + `/endpoints`) — Live model catalog plus real-time 24h provider uptime and quantization telemetry on top frontier models
  - **LiteLLM Pricing Registry** — Cross-checked cloud provider pricing (AWS Bedrock, Vertex AI, Azure, etc.)
  - **Daily AI News & Frontier Signals** — Live RSS/Atom/JSON aggregation across 13 credible official AI labs (OpenAI, Google DeepMind, Google AI, Hugging Face), tech reporting (The Decoder, The Verge AI, TechCrunch AI, MIT Tech Review, Ars Technica, Simon Willison), and frontier community signals (Hacker News, Lobsters AI)
  - **Optional Artificial Analysis Direct API v2** — Plug in your free/pro `x-api-key` in **Pipeline & API** settings (or via `ARTIFICIAL_ANALYSIS_API_KEY`) to overlay direct AA v2 evaluations
- **Cross-Device Installable PWA**: Built for PC, phone, and tablet with responsive mobile-first layouts, frosted-glass sticky bottom navigation on `< 960px` viewports, `manifest.webmanifest`, vector app icons, Light/Dark editorial themes, and crisp multi-color vector brand logos.
- **Historical Snapshots & Auto-Diff Changelog**: Persists every sync run in SQLite (`node:sqlite`), tracks time-series snapshots, and automatically detects new models, score updates, speed shifts, and price drops/increases.
- **Interactive Analysis Views**:
  - **Release spotlight** features the five latest dated, non-deprecated text models with at least two hosts and both token prices. New models appear before benchmark scores arrive. Search the full catalogue in Model explorer.
  - **Overview** links a cost/price frontier, top models, and a sortable explorer across all model reasoning settings by default (with a **Best per model** toggle and reasoning effort filters). Choose Intelligence, Coding or Agentic in Top models, switch the frontier axis between Task cost and Price / 1M, then set a blended price ceiling or select open weights in Model explorer. All three views update together. The log chart excludes zero and missing prices. The dashed line connects models for which no cheaper setting scores as well and no same-cost setting scores higher. Select a lab in the legend to highlight it. Advanced opens the full scatter plot with additional metrics.
  - **Models Leaderboard**: 1,300+ models with brand-logo lab filters, 6 column presets, multi-filtering, inline micro-bars, comparison checkboxes, and CSV/JSON export.
  - **API Providers**: Per-Model Provider Matrix (pricing spread, prompt cache discounts, quantization, live 24h uptime) + searchable directory of 350+ API providers with slide-over detail drawers.
  - **Interactive Decision Tools**: Custom Weighted Index Builder, Production Workload Cost Calculator (with prompt cache hit savings), and Meridian Advisor Model Recommender.
  - **Side-by-Side Compare**: Select up to 4 models and use **Copy link** to share the selection. Links store model IDs and show the latest available data. Scored selections use a six-axis radar. If any model lacks an Intelligence Index, the monthly cost chart uses uncached token rates alongside the scorecard.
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

Run `npm --prefix server run sync -- --export-only` to rebuild the static catalogue from the local SQLite database without fetching new data. Provider quotes for all models load on demand.

## Benchmark coverage

Open **Models → AA settings** or use `#models?settings=aa` to see configurations separately in the full leaderboard. Select up to four, including multiple efforts of one model. Overview shows all reasoning settings by default and lets you toggle to **Best per model** (highest available Intelligence Index per release). Task cost and performance come from each configuration. Releases with no Intelligence Index retain any individual evaluations. The Coding and Agentic columns use Meridian's composite estimates when direct values are absent.

The server refreshes the public leaderboard on every sync. It reads serialized JSON from the public pages without executing page scripts. The first sync also fetches individual release pages, including archived models, with three workers. Profiles in `server/data/aa-cache` are reused for seven days for active releases and 30 days for archived ones. Changes to the listed configuration names invalidate that cache. Pipeline reports missing or stale data. Public page structure can change. The optional keyed API supplements matching configurations. Browser-only refresh on GitHub Pages preserves direct results from the last deployed bundle.

Both model API responses and the static catalogue include `aa_variants`, keyed by the Artificial Analysis configuration ID. Each entry contains its original label, release slug, indices, evaluations, task cost in USD, task time in seconds and available performance metrics. Missing values are null or omitted. AA-only releases have synthetic IDs beginning with `aa/` when there is no clear provider match.

## REST API v1

- `GET /api/v1/health` — Dataset counts, scheduler config, and last sync summary
- `GET /api/v1/models` — Filterable & sortable language models (`q`, `lab`, `open_weights`, `reasoning`, `multimodal`, `benchmarked`, `max_price`, `min_context`, `sort`, `order`, `limit`, `offset`)
- `GET /api/v1/models/:slug` — Full model profile, all provider endpoints, and snapshot history
- `GET /api/v1/providers` — API providers leaderboard (`q`, `tier`, `sort`)
- `GET /api/v1/endpoints?model_id=...` — Per-model provider pricing & uptime matrix
- `GET /api/v1/news` — Daily AI news, official lab announcements & frontier rumours (`category=all|official|news|rumour`, `limit`)
- `GET /api/v1/changelog` — Recent frontier releases and auto-detected price/score diffs
- `POST /api/v1/recommend` — Constraint-based model recommendation engine
- `POST /api/v1/sync` — Trigger an immediate live multi-source sync

## Attribution

Data aggregated with attribution from [Artificial Analysis](https://artificialanalysis.ai/), [Models.dev](https://models.dev/), [OpenRouter](https://openrouter.ai/), [llmpricing.dev](https://llmpricing.dev/), [LiteLLM](https://github.com/BerriAI/litellm), and official AI lab & tech publication RSS/Atom feeds.
