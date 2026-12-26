import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { roles, userRoles, users } from '../db/schema.ts';
import { ROLE_CODES, ROLE_TITLES, SEEDED_SUPER_ADMIN_EMAIL, type RoleCode } from '../shared/types.ts';

export class NotInvitedError extends Error {
  code = 'NOT_INVITED';
  constructor(message = 'Access denied. This workspace is invite-only. Ask your Super Admin to add your email and send you an invite link.') {
    super(message);
    this.name = 'NotInvitedError';
  }
}

export interface AuthContext {
  userId: string;
  firebaseUid: string;
  name: string;
  email: string;
  assignedRoles: RoleCode[];
  effectiveRoles: RoleCode[];
  isSuperAdmin: boolean;
  actingAsRole: RoleCode | null;
}

export interface AuthRequest extends Request {
  auth?: AuthContext;
}

interface CachedUserSync {
  userId: string;
  name: string;
  email: string;
  isActive: boolean;
  assignedRoles: RoleCode[];
  expiresAt: number;
}

const AUTH_CACHE_TTL_MS = 20_000;
const AUTH_CACHE_MAX_SIZE = 500;
const authSyncCache = new Map<string, CachedUserSync>();
let rolesEnsuredPromise: Promise<void> | null = null;

export function invalidateAuthCache(firebaseUid?: string): void {
  if (firebaseUid) {
    authSyncCache.delete(firebaseUid);
  } else {
    authSyncCache.clear();
  }
}

async function ensureRolesExistOnce(): Promise<void> {
  if (!rolesEnsuredPromise) {
    rolesEnsuredPromise = db
      .insert(roles)
      .values(ROLE_CODES.map((code) => ({ code, title: ROLE_TITLES[code], isSystem: true, isActive: true })))
      .onConflictDoNothing({ target: roles.code })
      .then(() => undefined)
      .catch((err) => {
        rolesEnsuredPromise = null;
        throw err;
      });
  }
  return rolesEnsuredPromise;
}

const VALID_ROLE_SET = new Set<string>(ROLE_CODES);

function setAuthCache(firebaseUid: string, value: Omit<CachedUserSync, 'expiresAt'>): void {
  if (authSyncCache.size >= AUTH_CACHE_MAX_SIZE) {
    const oldestKey = authSyncCache.keys().next().value;
    if (oldestKey) authSyncCache.delete(oldestKey);
  }
  authSyncCache.set(firebaseUid, { ...value, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
}

export async function syncUserAndRoles(params: {
  firebaseUid: string;
  email: string;
  name?: string;
}): Promise<{ userId: string; name: string; email: string; isActive: boolean; assignedRoles: RoleCode[] }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const providedName = (params.name ?? '').trim();
  const isSeededSuperAdmin = cleanEmail === SEEDED_SUPER_ADMIN_EMAIL;

  // Fast path: warm in-memory cache (avoids redundant DB round-trips on burst parallel requests)
  const cached = authSyncCache.get(params.firebaseUid);
  if (cached && cached.expiresAt > Date.now() && (!providedName || cached.name === providedName)) {
    return {
      userId: cached.userId,
      name: cached.name,
      email: cached.email,
      isActive: cached.isActive,
      assignedRoles: cached.assignedRoles,
    };
  }

  // Fast steady-state DB path: single JOIN query (never selects base64 esign_data_url)
  const joinedRows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      isActive: users.isActive,
      roleCode: roles.code,
      userRoleActive: userRoles.isActive,
    })
    .from(users)
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .leftJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(users.firebaseUid, params.firebaseUid));

  const fallbackName = cleanEmail.split('@')[0] ?? 'User';

  if (joinedRows.length > 0) {
    const first = joinedRows[0];
    const assignedRoles = Array.from(
      new Set(
        joinedRows
          .filter((r) => r.userRoleActive && r.roleCode && VALID_ROLE_SET.has(r.roleCode))
          .map((r) => r.roleCode as RoleCode)
      )
    );

    const needsNameUpdate = Boolean(providedName && (!first.name || first.name === fallbackName));
    const needsRoleSeed = assignedRoles.length === 0 || (isSeededSuperAdmin && !assignedRoles.includes('SUPER_ADMIN'));

    if (!needsNameUpdate && !needsRoleSeed) {
      const result = {
        userId: first.userId,
        name: first.name,
        email: first.email,
        isActive: first.isActive,
        assignedRoles,
      };
      setAuthCache(params.firebaseUid, result);
      return result;
    }
  }

  // Slow path: link pre-invited user by email, provision sole Super Admin, or update missing name/role
  await ensureRolesExistOnce();

  const displayName = providedName || fallbackName;
  let [userRow] = await db
    .select({
      id: users.id,
      firebaseUid: users.firebaseUid,
      name: users.name,
      email: users.email,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.firebaseUid, params.firebaseUid))
    .limit(1);

  if (!userRow) {
    const [byEmail] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (byEmail) {
      if (!byEmail.isActive) {
        return {
          userId: byEmail.id,
          name: byEmail.name,
          email: byEmail.email,
          isActive: false,
          assignedRoles: [],
        };
      }
      [userRow] = await db
        .update(users)
        .set({
          firebaseUid: params.firebaseUid,
          name: byEmail.name && byEmail.name !== fallbackName ? byEmail.name : displayName,
        })
        .where(eq(users.id, byEmail.id))
        .returning({
          id: users.id,
          firebaseUid: users.firebaseUid,
          name: users.name,
          email: users.email,
          isActive: users.isActive,
        });
    } else if (isSeededSuperAdmin) {
      // Only the primary seeded Super Admin may auto-initialize on first login; all others must be added by Super Admin.
      [userRow] = await db
        .insert(users)
        .values({ firebaseUid: params.firebaseUid, email: cleanEmail, name: displayName, isActive: true })
        .onConflictDoUpdate({
          target: users.firebaseUid,
          set: { email: cleanEmail },
        })
        .returning({
          id: users.id,
          firebaseUid: users.firebaseUid,
          name: users.name,
          email: users.email,
          isActive: users.isActive,
        });
    } else {
      throw new NotInvitedError();
    }
  } else if (providedName && (!userRow.name || userRow.name === fallbackName)) {
    [userRow] = await db
      .update(users)
      .set({ name: providedName })
      .where(eq(users.id, userRow.id))
      .returning({
        id: users.id,
        firebaseUid: users.firebaseUid,
        name: users.name,
        email: users.email,
        isActive: users.isActive,
      });
  }

  const roleRows = await db
    .select({ code: roles.code, isActive: userRoles.isActive })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userRow.id));

  let activeRoleCodes = roleRows.filter((r) => r.isActive).map((r) => r.code);

  if (isSeededSuperAdmin && !activeRoleCodes.includes('SUPER_ADMIN')) {
    const [saRole] = await db.select({ id: roles.id }).from(roles).where(eq(roles.code, 'SUPER_ADMIN')).limit(1);
    if (saRole) {
      await db
        .insert(userRoles)
        .values({ userId: userRow.id, roleId: saRole.id, isPrimary: true, isActive: true })
        .onConflictDoUpdate({
          target: [userRoles.userId, userRoles.roleId],
          set: { isActive: true, isPrimary: true },
        });
      activeRoleCodes = [...activeRoleCodes, 'SUPER_ADMIN'];
    }
  } else if (activeRoleCodes.length === 0) {
    const [crmRole] = await db.select({ id: roles.id }).from(roles).where(eq(roles.code, 'CRM')).limit(1);
    if (crmRole) {
      await db
        .insert(userRoles)
        .values({ userId: userRow.id, roleId: crmRole.id, isPrimary: true, isActive: true })
        .onConflictDoNothing();
      activeRoleCodes = ['CRM'];
    }
  }

  const assignedRoles = Array.from(new Set(activeRoleCodes)).filter((code): code is RoleCode =>
    VALID_ROLE_SET.has(code)
  );

  const result = {
    userId: userRow.id,
    name: userRow.name,
    email: userRow.email,
    isActive: userRow.isActive,
    assignedRoles,
  };
  setAuthCache(params.firebaseUid, result);
  return result;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing Bearer authentication token.' } });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Empty authentication token.' } });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const synced = await syncUserAndRoles({
      firebaseUid: decoded.uid,
      email: decoded.email ?? `${decoded.uid}@users.local`,
      name: decoded.name,
    });

    if (!synced.isActive) {
      res.status(403).json({
        error: {
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Your account has been deactivated. Contact the Super Admin to restore access.',
        },
      });
      return;
    }

    const isSuperAdmin = synced.assignedRoles.includes('SUPER_ADMIN');
    req.auth = {
      userId: synced.userId,
      firebaseUid: decoded.uid,
      name: synced.name,
      email: synced.email,
      assignedRoles: synced.assignedRoles,
      effectiveRoles: synced.assignedRoles,
      isSuperAdmin,
      actingAsRole: null,
    };

    next();
  } catch (error) {
    if (error instanceof NotInvitedError) {
      res.status(403).json({ error: { code: error.code, message: error.message } });
      return;
    }
    console.error('Authentication error:', error);
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired authentication token.' } });
  }
};
