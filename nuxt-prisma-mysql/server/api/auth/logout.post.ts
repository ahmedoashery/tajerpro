import { defineEventHandler } from 'h3';
import {
  clearNuxtSessionCookie,
  extractAuthToken,
  logSecurityAudit,
  resolveActor,
  revokeAuthToken,
} from '../../utils/crypto';

export default defineEventHandler(async (event) => {
  const token = extractAuthToken(event);
  const actor = await resolveActor(event).catch(() => null);
  if (token) {
    revokeAuthToken(token);
  }
  clearNuxtSessionCookie(event);
  if (actor) {
    await logSecurityAudit(actor, 'تسجيل خروج من الجلسة', 'auth', actor.id);
  }
  return { ok: true };
});
