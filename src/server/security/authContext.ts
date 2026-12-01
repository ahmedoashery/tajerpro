import type express from 'express';
import type { PermissionKey, StaffUser, UserRole } from '../../shared/types.ts';
import type { StoreDatabase } from '../db/storeDatabase.ts';

export const SESSION_COOKIE_NAME = 'tajirpro_session';

export interface RouteAuthContext {
  extractToken: (req: express.Request) => string;
  setSessionCookie: (req: express.Request, res: express.Response, token: string) => void;
  clearSessionCookie: (req: express.Request, res: express.Response) => void;
  resolveActor: (req: express.Request) => StaffUser | null;
  hasValidAdminPin: (req: express.Request) => boolean;
  checkActorPerm: (req: express.Request, res: express.Response, perm: PermissionKey) => boolean;
  checkAnyActorPerm: (req: express.Request, res: express.Response, perms: PermissionKey[]) => boolean;
  getActorContext: (req: express.Request) => { id: string; name: string; role: UserRole } | null;
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    if (k === name) {
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return '';
}

function isHttpsRequest(req: express.Request): boolean {
  const fwdProto = (req.header('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  return Boolean(req.secure || fwdProto === 'https');
}

/**
 * Centralizes authentication resolution (Bearer header or HttpOnly session cookie),
 * PIN override verification, and RBAC permission guards across all Express routes.
 */
export function createRouteAuthContext(storeDb: StoreDatabase): RouteAuthContext {
  const extractToken = (req: express.Request): string => {
    const authHeader = req.header('authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      const bearer = authHeader.slice(7).trim();
      if (bearer) return bearer;
    }
    return parseCookieHeader(req.header('cookie'), SESSION_COOKIE_NAME);
  };

  const setSessionCookie = (req: express.Request, res: express.Response, token: string): void => {
    const https = isHttpsRequest(req);
    const sameSite = https ? 'None' : 'Lax';
    const secureFlag = https ? '; Secure' : '';
    const maxAgeSec = 7 * 24 * 3600;
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${maxAgeSec}; SameSite=${sameSite}${secureFlag}`
    );
  };

  const clearSessionCookie = (req: express.Request, res: express.Response): void => {
    const https = isHttpsRequest(req);
    const sameSite = https ? 'None' : 'Lax';
    const secureFlag = https ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0; SameSite=${sameSite}${secureFlag}`
    );
  };

  const resolveActor = (req: express.Request): StaffUser | null => {
    const token = extractToken(req);
    if (!token) return null;
    return storeDb.verifyAuthToken(token);
  };

  const hasValidAdminPin = (req: express.Request): boolean => {
    const adminPin = req.header('x-admin-pin');
    if (!adminPin) return false;
    const fwd = req.header('x-forwarded-for');
    const clientIp = (fwd ? fwd.split(',')[0].trim() : req.socket?.remoteAddress) || 'local';
    return storeDb.verifyAnyOwnerPin(String(adminPin), clientIp);
  };

  const checkAnyActorPerm = (
    req: express.Request,
    res: express.Response,
    perms: PermissionKey[]
  ): boolean => {
    if (req.header('x-admin-pin')) {
      if (hasValidAdminPin(req)) {
        return true;
      }
      res.status(401).json({
        error: 'رمز المالك (PIN) غير صحيح أو تم إيقاف المحاولات مؤقتاً لكثرة الأخطاء.',
      });
      return false;
    }
    const actor = resolveActor(req);
    if (!actor) {
      res.status(401).json({
        error: 'انتهت جلسة العمل أو لم يتم تسجيل الدخول. يرجى تسجيل الدخول برمز PIN.',
      });
      return false;
    }
    if (!perms.some((perm) => storeDb.hasPermission(actor.id, perm))) {
      res.status(403).json({
        error: 'ليست لديك صلاحية تنفيذ هذا الإجراء. يرجى مراجعة مالك المحل أو إدخال رمز PIN المالك.',
      });
      return false;
    }
    return true;
  };

  const checkActorPerm = (
    req: express.Request,
    res: express.Response,
    perm: PermissionKey
  ): boolean => checkAnyActorPerm(req, res, [perm]);

  const getActorContext = (
    req: express.Request
  ): { id: string; name: string; role: UserRole } | null => {
    const actor = resolveActor(req);
    if (actor) {
      return { id: actor.id, name: actor.name, role: actor.role };
    }
    if (hasValidAdminPin(req)) {
      const primaryOwner = storeDb.getStaffUsers().find((u) => u.role === 'owner' && u.active);
      return {
        id: primaryOwner?.id || 'usr-owner',
        name: primaryOwner?.name || 'مالك المحل (PIN)',
        role: 'owner',
      };
    }
    return null;
  };

  return {
    extractToken,
    setSessionCookie,
    clearSessionCookie,
    resolveActor,
    hasValidAdminPin,
    checkActorPerm,
    checkAnyActorPerm,
    getActorContext,
  };
}
