import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { RealtimeEvent, StaffUser } from '../../shared/types.ts';
import { parseCookieHeader, SESSION_COOKIE_NAME } from '../security/authContext.ts';

export interface RealtimeHubAuthOptions {
  isLoginRequired?: () => boolean;
  verifyToken?: (token: string) => StaffUser | null;
}

interface WsClientMeta {
  authenticated: boolean;
  userId: string | null;
}

export class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private clientMeta = new WeakMap<WebSocket, WsClientMeta>();
  private readonly isLoginRequired: () => boolean;
  private readonly verifyToken: (token: string) => StaffUser | null;
  public readonly enabled: boolean;

  constructor(httpServer: HttpServer | null, options?: RealtimeHubAuthOptions) {
    this.isLoginRequired = options?.isLoginRequired || (() => false);
    this.verifyToken = options?.verifyToken || (() => null);

    if (!httpServer) {
      this.enabled = false;
      return;
    }

    this.enabled = true;
    const wss = new WebSocketServer({ noServer: true });
    this.wss = wss;

    httpServer.on('upgrade', (req, socket, head) => {
      const pathname = (req.url || '').split('?')[0];
      if (pathname !== '/ws') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    });

    wss.on('connection', (socket, req: IncomingMessage) => {
      const actor = this.resolveWsActor(req);
      this.clientMeta.set(socket, {
        authenticated: Boolean(actor),
        userId: actor?.id || null,
      });

      const count = this.getClientCount();
      this.sendTo(socket, {
        type: 'connected',
        connectedTerminals: count,
        serverTime: new Date().toISOString(),
      });
      this.broadcast({
        type: 'presence:updated',
        connectedTerminals: count,
      });

      socket.on('message', (raw) => {
        try {
          const parsed = JSON.parse(String(raw)) as { type?: string; token?: string };
          if (parsed?.type === 'auth') {
            const nextActor = parsed.token ? this.verifyToken(String(parsed.token)) : null;
            this.clientMeta.set(socket, {
              authenticated: Boolean(nextActor),
              userId: nextActor?.id || null,
            });
          }
        } catch {
          // Ignore invalid WS messages
        }
      });

      socket.on('close', () => {
        this.broadcast({
          type: 'presence:updated',
          connectedTerminals: this.getClientCount(),
        });
      });

      socket.on('error', () => {
        // Ignore transient client socket errors
      });
    });
  }

  private resolveWsActor(req: IncomingMessage): StaffUser | null {
    try {
      const rawUrl = req.url || '/ws';
      const url = new URL(rawUrl, 'http://localhost');
      const queryToken = (url.searchParams.get('token') || '').trim();
      if (queryToken) {
        return this.verifyToken(queryToken);
      }
      const cookieToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
      if (cookieToken) {
        return this.verifyToken(cookieToken);
      }
    } catch {
      // Ignore parse errors
    }
    return null;
  }

  public getClientCount(): number {
    if (!this.wss) return 1;
    let active = 0;
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        active += 1;
      }
    }
    return Math.max(1, active);
  }

  private sendTo(socket: WebSocket, event: RealtimeEvent): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(event));
    }
  }

  public broadcast(event: RealtimeEvent): void {
    if (!this.wss) return;
    const isPresenceOnly = event.type === 'connected' || event.type === 'presence:updated';
    const enforceAuth = !isPresenceOnly && this.isLoginRequired();
    const payload = JSON.stringify(event);
    for (const client of this.wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (enforceAuth) {
        const meta = this.clientMeta.get(client);
        if (!meta?.authenticated) continue;
      }
      client.send(payload);
    }
  }
}
