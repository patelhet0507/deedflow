import type { Request, Response, NextFunction } from 'express';
import { eq, and } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { roles, userRoles, users } from '../db/schema.ts';
import { ROLE_CODES, ROLE_TITLES, SEEDED_SUPER_ADMIN_EMAIL, type RoleCode } from '../shared/types.ts';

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

async function ensureRolesExist() {
  for (const code of ROLE_CODES) {
    await db
      .insert(roles)
      .values({ code, title: ROLE_TITLES[code], isSystem: true, isActive: true })
      .onConflictDoNothing({ target: roles.code });
  }
}

export async function syncUserAndRoles(params: {
  firebaseUid: string;
  email: string;
  name?: string;
}): Promise<{ userId: string; name: string; email: string; isActive: boolean; assignedRoles: RoleCode[] }> {
  await ensureRolesExist();

  const cleanEmail = params.email.trim().toLowerCase();
  const fallbackName = cleanEmail.split('@')[0] ?? 'User';
  const providedName = (params.name ?? '').trim();
  const displayName = providedName || fallbackName;
  const isSeededSuperAdmin = cleanEmail === SEEDED_SUPER_ADMIN_EMAIL;

  // Check if user exists by firebaseUid or email (linking pre-created Admin users seamlessly)
  let [userRow] = await db.select().from(users).where(eq(users.firebaseUid, params.firebaseUid)).limit(1);
  if (!userRow) {
    const [byEmail] = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (byEmail) {
      [userRow] = await db
        .update(users)
        .set({
          firebaseUid: params.firebaseUid,
          name: byEmail.name && byEmail.name !== fallbackName ? byEmail.name : displayName,
        })
        .where(eq(users.id, byEmail.id))
        .returning();
    } else {
      [userRow] = await db
        .insert(users)
        .values({ firebaseUid: params.firebaseUid, email: cleanEmail, name: displayName, isActive: true })
        .onConflictDoUpdate({
          target: users.firebaseUid,
          set: { email: cleanEmail },
        })
        .returning();
    }
  } else if (providedName && (!userRow.name || userRow.name === fallbackName)) {
    [userRow] = await db
      .update(users)
      .set({ name: providedName })
      .where(eq(users.id, userRow.id))
      .returning();
  }

  let roleRows = await db
    .select({ code: roles.code })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(userRoles.userId, userRow.id), eq(userRoles.isActive, true)));

  // Only patelhet.0507@gmail.com is ever auto-assigned SUPER_ADMIN; all other new signups default to CRM.
  if (isSeededSuperAdmin && !roleRows.some((r) => r.code === 'SUPER_ADMIN')) {
    const [saRole] = await db.select().from(roles).where(eq(roles.code, 'SUPER_ADMIN')).limit(1);
    if (saRole) {
      await db
        .insert(userRoles)
        .values({ userId: userRow.id, roleId: saRole.id, isPrimary: true, isActive: true })
        .onConflictDoUpdate({
          target: [userRoles.userId, userRoles.roleId],
          set: { isActive: true, isPrimary: true },
        });
      roleRows = [...roleRows, { code: 'SUPER_ADMIN' }];
    }
  } else if (roleRows.length === 0) {
    const [crmRole] = await db.select().from(roles).where(eq(roles.code, 'CRM')).limit(1);
    if (crmRole) {
      await db
        .insert(userRoles)
        .values({ userId: userRow.id, roleId: crmRole.id, isPrimary: true, isActive: true })
        .onConflictDoNothing();
      roleRows = [{ code: 'CRM' }];
    }
  }

  const assignedRoles = roleRows
    .map((r) => r.code as RoleCode)
    .filter((code) => (ROLE_CODES as readonly string[]).includes(code));

  return {
    userId: userRow.id,
    name: userRow.name,
    email: userRow.email,
    isActive: userRow.isActive,
    assignedRoles,
  };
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
    console.error('Authentication error:', error);
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired authentication token.' } });
  }
};
