import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getModelCount } from './db.js';
import { apiRouter } from './routes/api.js';
import { runSync, startAutoSyncScheduler } from './sync/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Prevent stale caching & log API requests cleanly
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  const start = Date.now();
  res.on('finish', () => {
    console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next();
});

// Mount REST API v1
app.use('/api/v1', apiRouter);

// Serve built frontend in production if present
const webDistDir = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(webDistDir)) {
  app.use(express.static(webDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(webDistDir, 'index.html'));
  });
}

const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`[Meridian API] Listening on http://${HOST}:${PORT}`);
  startAutoSyncScheduler();

  // Automatically hydrate on first boot if database is empty
  if (getModelCount() === 0) {
    console.log('[Meridian API] Empty database detected — launching initial live sync...');
    runSync('startup')
      .then((run) => {
        console.log(
          `[Meridian API] Startup sync complete: ${run.models_synced} models, ${run.providers_synced} providers, ${run.endpoints_synced} endpoints in ${run.duration_ms}ms`
        );
      })
      .catch((err) => {
        console.error('[Meridian API] Startup sync failed:', err);
      });
  }
});
