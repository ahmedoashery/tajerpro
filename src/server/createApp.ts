import type { Server as HttpServer } from 'node:http';
import express from 'express';
import { StoreDatabase } from './db/storeDatabase.ts';
import { RealtimeHub } from './realtime/wsHub.ts';
import { registerCommerceRoutes } from './routes/commerceRoutes.ts';
import { registerEquityAndReportsRoutes } from './routes/equityAndReportsRoutes.ts';
import { registerFeatureRoutes } from './routes/featureRoutes.ts';
import { registerPartnersAndTreasuryRoutes } from './routes/partnersAndTreasuryRoutes.ts';
import { registerQuotationsRoutes } from './routes/quotationsRoutes.ts';
import { registerScheduledReportsRoutes } from './routes/scheduledReportsRoutes.ts';
import { registerSecurityAndDataRoutes } from './routes/securityAndDataRoutes.ts';
import { createRouteAuthContext } from './security/authContext.ts';
import {
  safeJsonErrorMiddleware,
  securityHeadersMiddleware,
} from './security/requestValidation.ts';
import { ScheduledReportsService } from './services/scheduledReportsService.ts';

export interface StoreAppContext {
  app: express.Express;
  storeDb: StoreDatabase;
  wsHub: RealtimeHub;
  scheduledReportsService: ScheduledReportsService;
}

function isAllowedCorsOrigin(origin: string, reqHost?: string): boolean {
  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host === reqHost) return true;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    if (
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return true;
    }
    const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (extraOrigins.includes(origin)) return true;
    if (process.env.VERCEL && host.endsWith('.vercel.app')) return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * Builds the Express application with all Store API routes, security headers,
 * validated CORS, and authenticated WebSocket hub so both long-lived server.ts
 * and serverless adapters share one exact source of truth.
 */
export function createStoreApp(options?: { httpServer?: HttpServer | null }): StoreAppContext {
  const app = express();
  app.set('trust proxy', 1);
  const largeBackupRoutes = new Set(['/api/database/restore-json', '/api/database/validate-backup']);
  const generalJsonParser = express.json({ limit: '15mb' });
  app.use((req, res, next) => {
    if (largeBackupRoutes.has(req.path)) {
      next();
      return;
    }
    generalJsonParser(req, res, next);
  });
  app.use(securityHeadersMiddleware);

  // Allow same-origin, localhost, LAN cashiers, and configured origins with credentials support
  app.use((req, res, next) => {
    const origin = req.header('origin');
    const reqHost = req.header('host');
    if (origin) {
      if (isAllowedCorsOrigin(origin, reqHost)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
      } else if (req.method === 'OPTIONS') {
        res.sendStatus(403);
        return;
      }
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, x-actor-user-id, x-admin-pin, x-backup-password, x-restore-confirm, x-recompute-ledger-chain'
    );
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  const storeDb = new StoreDatabase();
  const wsHub = new RealtimeHub(options?.httpServer ?? null, {
    isLoginRequired: () => Boolean(storeDb.getSettings().requireLoginOnStart),
    verifyToken: (token) => storeDb.verifyAuthToken(token),
  });
  const scheduledReportsService = new ScheduledReportsService(storeDb, wsHub);
  const auth = createRouteAuthContext(storeDb);

  // Register modular domain route groups
  registerSecurityAndDataRoutes(app, storeDb, wsHub, auth);
  registerCommerceRoutes(app, storeDb, wsHub, auth);
  registerPartnersAndTreasuryRoutes(app, storeDb, wsHub, auth);
  registerQuotationsRoutes(app, storeDb, wsHub, auth);
  registerEquityAndReportsRoutes(app, storeDb, wsHub, auth);
  registerScheduledReportsRoutes(app, storeDb, scheduledReportsService, wsHub, auth);
  registerFeatureRoutes(app, storeDb, wsHub, auth);

  // Safe JSON error fallback for /api routes (hides stack traces in responses)
  app.use(safeJsonErrorMiddleware);

  return { app, storeDb, wsHub, scheduledReportsService };
}
