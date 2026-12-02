import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { closeDb, createSafeBackup } from './src/db/database.ts';
import { createOrbitServer } from './src/server/app.ts';

dotenv.config();

async function start() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  const { app, httpServer, db, hub } = createOrbitServer();

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[ORBIT] ${signal} alındı, veritabanı ve sunucu güvenle kapatılıyor...`);
    try {
      hub.close();
    } catch {
      // ignore hub close errors
    }
    const forceTimer = setTimeout(() => {
      closeDb();
      process.exit(0);
    }, 4000);
    forceTimer.unref();
    httpServer.close(() => {
      clearTimeout(forceTimer);
      closeDb();
      process.exit(0);
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`ORBIT server listening on http://0.0.0.0:${port}`);
    void createSafeBackup(db).catch((err) => {
      console.error('[ORBIT Backup] Başlangıç yedeği alınamadı:', err instanceof Error ? err.message : err);
    });
  });
}

start().catch((err) => {
  console.error('Failed to start ORBIT server:', err);
  closeDb();
  process.exit(1);
});
