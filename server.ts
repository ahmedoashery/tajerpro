import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createStoreApp } from './src/server/createApp.ts';

async function startServer() {
  const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : Number(process.env.PORT) || 3000;
  const lockPath = path.resolve(process.cwd(), 'data', '.tajirpro-server.lock');

  const placeholderApp = express();
  const httpServer = http.createServer(placeholderApp);
  const { app, scheduledReportsService } = createStoreApp({ httpServer });

  // Forward HTTP requests from httpServer to the configured Express app
  httpServer.removeAllListeners('request');
  httpServer.on('request', app);

  // Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
          path: '/__vite_ws',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let schedulerWarmup: ReturnType<typeof setTimeout> | null = null;
  let schedulerInterval: ReturnType<typeof setInterval> | null = null;

  const removeServerLock = () => {
    try {
      if (!fs.existsSync(lockPath)) return;
      const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      if (parsed && parsed.pid === process.pid) {
        fs.unlinkSync(lockPath);
      }
    } catch {
      // Ignore cleanup errors
    }
  };

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`TajirPro POS & Store Server is already active on port ${PORT}.`);
      process.exit(process.env.TAJIRPRO_ALLOW_EXISTING === '1' ? 0 : 1);
      return;
    }
    console.error('Server error:', err);
    process.exit(1);
  });

  httpServer.on('close', () => {
    if (schedulerWarmup) clearTimeout(schedulerWarmup);
    if (schedulerInterval) clearInterval(schedulerInterval);
    removeServerLock();
  });

  process.on('exit', removeServerLock);

  httpServer.listen(PORT, '0.0.0.0', () => {
    try {
      fs.mkdirSync(path.dirname(lockPath), { recursive: true });
      fs.writeFileSync(
        lockPath,
        JSON.stringify({ pid: process.pid, port: PORT, startedAt: Date.now() }),
        'utf8'
      );
    } catch {
      // Non-fatal
    }

    schedulerWarmup = setTimeout(() => {
      void scheduledReportsService.tick();
    }, 8000);
    schedulerInterval = setInterval(() => {
      void scheduledReportsService.tick();
    }, 60_000);

    console.log(`TajirPro POS & Store Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
