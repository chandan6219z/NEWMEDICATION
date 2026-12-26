import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  SESSION_COOKIE_NAME,
  isTrustedOriginOrCustomHeader,
  parseCookies,
} from '../lib/security.ts';
import { findSessionUser, upsertFirebaseCaretaker } from '../db/queries.ts';
import type { AuthUser } from '../types.ts';

export interface AuthRequest extends Request {
  authUser?: AuthUser;
  rawSessionToken?: string;
}

const HEX_SESSION_TOKEN_RE = /^[a-f0-9]{64}$/;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function resolveAuthFromRequest(
  req: AuthRequest,
): Promise<{ user: AuthUser | null; usedCookie: boolean; rawSessionToken?: string }> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      if (HEX_SESSION_TOKEN_RE.test(token)) {
        const sessionUser = await findSessionUser(token);
        if (sessionUser) {
          return { user: sessionUser, usedCookie: false, rawSessionToken: token };
        }
      } else {
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          const dbUser = await upsertFirebaseCaretaker({
            uid: decoded.uid,
            email: decoded.email ?? `${decoded.uid}@caretaker.carenest`,
            name: decoded.name ?? decoded.email?.split('@')[0] ?? 'Caretaker',
          });
          return {
            user: {
              id: dbUser.id,
              name: dbUser.name,
              email: dbUser.email,
              role: 'caretaker',
            },
            usedCookie: false,
          };
        } catch (error) {
          console.error('Firebase ID token verification failed:', error);
        }
      }
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && HEX_SESSION_TOKEN_RE.test(cookieToken)) {
    const sessionUser = await findSessionUser(cookieToken);
    if (sessionUser) {
      return { user: sessionUser, usedCookie: true, rawSessionToken: cookieToken };
    }
  }

  return { user: null, usedCookie: false };
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { user, usedCookie, rawSessionToken } = await resolveAuthFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }

    if (usedCookie && MUTATING_METHODS.has(req.method) && !isTrustedOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'Request origin could not be verified.' });
      return;
    }

    req.authUser = user;
    req.rawSessionToken = rawSessionToken;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication check failed.' });
  }
}

export function requireCaretaker(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'caretaker') {
    res.status(403).json({ error: 'Caretaker access required.' });
    return;
  }
  next();
}

export function requirePatient(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'patient' || !req.authUser.residentId) {
    res.status(403).json({ error: 'Resident access required.' });
    return;
  }
  next();
}
