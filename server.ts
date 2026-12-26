import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  bookedByMaster,
  bookingSources,
  changeRequests,
  commentMentions,
  comments,
  delegations,
  documents,
  documentVersions,
  exceptionOverrides,
  financialChangeLogs,
  financialExceptions,
  financialVerifications,
  inviteTokens,
  loanCheques,
  notificationOutbox,
  notifications,
  paymentPlans,
  physicalCustodyLogs,
  projects,
  roles,
  scheduledReportRuns,
  systemSettings,
  transactionCustomers,
  transactionFinancials,
  transactions,
  units,
  userRoles,
  users,
  workflowActions,
  workflowApprovals,
  workflows,
  workflowStageData,
  workflowTemplates,
} from './src/db/schema.ts';
import {
  appendAuditLog,
  getActiveDelegationsForUser,
  getActiveWorkflowOverrides,
  getResolvedWorkflowDefinitions,
  getSystemSettings,
  invalidateDelegationsCache,
  invalidateSettingsCache,
  invalidateWorkflowOverridesCache,
  queueNotification,
  recomputeTransactionAndUnitStatus,
} from './src/db/service.ts';
import { runSeedIfEmpty } from './src/db/seed.ts';
import { adminAuth, hasAdminCredentials } from './src/lib/firebase-admin.ts';
import { getInviteExpiryHours, sendInviteEmail } from './src/lib/mailer.ts';
import { invalidateAuthCache, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { generateReport, loadTransactionEnrichedList, toCsv } from './src/server/reports.ts';
import {
  DOC_TYPES,
  FINANCIAL_COMPONENTS,
  FINANCIAL_COMPONENT_LABELS,
  FINANCIAL_FIELD_MAP,
  PHYSICAL_HOLDER_LABELS,
  PHYSICAL_HOLDER_TYPES,
  REPORT_DEFINITIONS,
  ROLE_CODES,
  ROLE_TITLES,
  SEEDED_SUPER_ADMIN_EMAIL,
  UNIT_STATUS_LABELS,
  WORKFLOW_TYPES,
  type DocType,
  type FinancialComponentCode,
  type PhysicalHolderType,
  type ReceiptStatus,
  type ReportKey,
  type RoleCode,
  type UnitStatus,
  type WorkflowStatus,
  type WorkflowType,
} from './src/shared/types.ts';
import {
  REQUIRED_MGMT_GATES,
  WORKFLOW_DEFINITIONS,
  buildDriveFolderPath,
  buildVersionedFilename,
  canDelegateRole,
  canEditWorkflowFlows,
  evaluateTransition,
  getEffectiveNominalRole,
  getStageDef,
  normalizeBookedByName,
  resolveWorkflowSpec,
  validateWorkflowFlowConfig,
  type StageDefinition,
} from './src/shared/workflowEngine.ts';
import { actionRequiresEsign, validateEsignDataUrl } from './src/shared/esign.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);
const MAX_VERCEL_UPLOAD_BYTES = 4 * 1024 * 1024;
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IS_VERCEL ? MAX_VERCEL_UPLOAD_BYTES : 15 * 1024 * 1024 },
});

const app = express();
app.use(express.json({ limit: '4mb' }));

let seedPromise: Promise<void> | null = null;
async function ensureSeededOnce() {
  if (!seedPromise) {
    seedPromise = runSeedIfEmpty().catch((err) => {
      console.error('Seed check error:', err);
      seedPromise = null;
    });
  }
  return seedPromise;
}

function clientIp(req: Request): string {
  return String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
}

function apiError(res: Response, status: number, code: string, message: string, details?: unknown) {
  res.status(status).json({ error: { code, message, details } });
}

function requireRoles(req: AuthRequest, res: Response, allowed: RoleCode[], message?: string): boolean {
  const roles = req.auth?.effectiveRoles ?? [];
  if (!roles.some((r) => allowed.includes(r))) {
    apiError(res, 403, 'FORBIDDEN_ROLE', message ?? `This action requires role: ${allowed.join(' or ')}.`);
    return false;
  }
  return true;
}

// ── Health ───────────────────────────────────────────────────────────────────
app.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true, service: 'deedflow' });
});

// ── Invite-Only Token Helpers & Endpoints ────────────────────────────────────
function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function isValidRawInviteToken(rawToken: unknown): rawToken is string {
  return typeof rawToken === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(rawToken);
}

function resolveSafeAppBaseUrl(req: Request): string {
  const configured = (process.env['APP_URL'] ?? '').trim().replace(/\/+$/, '');
  if (configured && configured !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Fallback below
    }
  }
  const rawProto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0].trim();
  const proto = rawProto === 'http' ? 'http' : 'https';
  const rawHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  return 'http://localhost:3000';
}

async function issueAndEmailInvite(params: {
  userId: string;
  email: string;
  name: string;
  roleCodes: RoleCode[];
  inviterUserId: string;
  inviterName: string;
  req: Request;
}): Promise<{ emailSent: boolean; expiresAt: Date; emailError?: string }> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getInviteExpiryHours() * 3600_000);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashInviteToken(rawToken);

  // Revoke any previous unused invite tokens for this user before issuing a new one
  await db
    .update(inviteTokens)
    .set({ revokedAt: now })
    .where(and(eq(inviteTokens.userId, params.userId), isNull(inviteTokens.usedAt), isNull(inviteTokens.revokedAt)));

  await db.insert(inviteTokens).values({
    userId: params.userId,
    email: params.email.toLowerCase(),
    tokenHash,
    expiresAt,
    createdByUserId: params.inviterUserId,
  });

  const baseUrl = resolveSafeAppBaseUrl(params.req);
  const inviteUrl = `${baseUrl}/?invite=${encodeURIComponent(rawToken)}`;
  const roleTitles = params.roleCodes.map((rc) => ROLE_TITLES[rc] ?? rc);

  const mailResult = await sendInviteEmail({
    to: params.email,
    recipientName: params.name,
    roleTitles,
    inviterName: params.inviterName,
    inviteUrl,
    expiresAt,
  });

  // Log delivery status in outbox WITHOUT ever storing the raw token or invite URL
  try {
    await db.insert(notificationOutbox).values({
      recipientEmail: params.email,
      eventCode: 'USER_INVITE',
      subject: 'Your DeedFlow Invitation — Set Up Your Login',
      bodyText: `Single-use invitation link issued (expires ${expiresAt.toISOString()}). Link redacted for security.`,
      status: mailResult.sent ? 'SENT' : 'FAILED',
      attemptCount: 1,
      maxAttempts: 5,
      lastError: mailResult.sent ? '' : mailResult.error,
      sentAt: mailResult.sent ? new Date() : null,
      nextRetryAt: mailResult.sent ? new Date() : new Date(Date.now() + 5 * 60_000),
    });
  } catch (outboxErr) {
    console.error('Failed to record invite email status in outbox:', outboxErr);
  }

  return mailResult.sent
    ? { emailSent: true, expiresAt }
    : { emailSent: false, expiresAt, emailError: mailResult.error };
}

async function lookupValidInvite(rawToken: string) {
  const tokenHash = hashInviteToken(rawToken);
  const now = new Date();
  const [row] = await db
    .select({
      inviteId: inviteTokens.id,
      userId: inviteTokens.userId,
      email: inviteTokens.email,
      expiresAt: inviteTokens.expiresAt,
      usedAt: inviteTokens.usedAt,
      revokedAt: inviteTokens.revokedAt,
      userName: users.name,
      userActive: users.isActive,
      firebaseUid: users.firebaseUid,
    })
    .from(inviteTokens)
    .innerJoin(users, eq(inviteTokens.userId, users.id))
    .where(eq(inviteTokens.tokenHash, tokenHash))
    .limit(1);

  if (!row || !row.userActive || row.usedAt || row.revokedAt || row.expiresAt.getTime() <= now.getTime()) {
    return null;
  }
  return row;
}

app.get('/api/v1/auth/invite/verify', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const rawToken = req.query.token;
  if (!isValidRawInviteToken(rawToken)) {
    return apiError(res, 400, 'INVITE_INVALID', 'This invitation link is invalid, already used, or expired.');
  }
  try {
    const invite = await lookupValidInvite(rawToken);
    if (!invite) {
      return apiError(res, 400, 'INVITE_INVALID', 'This invitation link is invalid, already used, or expired.');
    }
    const roleRows = await db
      .select({ code: roles.code, title: roles.title })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(userRoles.userId, invite.userId), eq(userRoles.isActive, true)));

    res.json({
      valid: true,
      email: invite.email,
      name: invite.userName,
      roleTitles: roleRows.map((r) => r.title),
      expiresAt: invite.expiresAt,
      hasFirebaseAccount: !invite.firebaseUid.startsWith('pending-'),
      canSetPasswordServerSide: hasAdminCredentials(),
    });
  } catch (err) {
    console.error('GET /auth/invite/verify failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Unable to verify invitation link.');
  }
});

app.post('/api/v1/auth/invite/accept', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z
    .object({
      token: z.string(),
      password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    })
    .safeParse(req.body);
  if (!parsed.success || !isValidRawInviteToken(parsed.data.token)) {
    return apiError(res, 400, 'VALIDATION_FAILED', parsed.success ? 'Invalid invitation link.' : 'Password must be at least 8 characters.');
  }
  try {
    const invite = await lookupValidInvite(parsed.data.token);
    if (!invite) {
      return apiError(res, 400, 'INVITE_INVALID', 'This invitation link is invalid, already used, or expired.');
    }

    if (!hasAdminCredentials()) {
      // Client completes Firebase account creation/sign-in and immediately calls /api/v1/auth/invite/consume with verified ID token.
      return res.json({ mode: 'CLIENT_COMPLETE', email: invite.email, name: invite.userName });
    }

    // Atomically mark invite consumed before provisioning Firebase credentials (single-use guarantee)
    const now = new Date();
    const [consumed] = await db
      .update(inviteTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(inviteTokens.id, invite.inviteId),
          isNull(inviteTokens.usedAt),
          isNull(inviteTokens.revokedAt),
          gt(inviteTokens.expiresAt, now)
        )
      )
      .returning({ id: inviteTokens.id });
    if (!consumed) {
      return apiError(res, 400, 'INVITE_INVALID', 'This invitation link is invalid, already used, or expired.');
    }

    let fbUid = invite.firebaseUid;
    try {
      const existingFb = await adminAuth.getUserByEmail(invite.email);
      await adminAuth.updateUser(existingFb.uid, {
        password: parsed.data.password,
        displayName: invite.userName,
        emailVerified: true,
      });
      fbUid = existingFb.uid;
    } catch {
      const createdFb = await adminAuth.createUser({
        email: invite.email,
        password: parsed.data.password,
        displayName: invite.userName,
        emailVerified: true,
      });
      fbUid = createdFb.uid;
    }

    await db.update(users).set({ firebaseUid: fbUid }).where(eq(users.id, invite.userId));
    invalidateAuthCache(fbUid);
    invalidateAuthCache(invite.firebaseUid);

    await appendAuditLog({
      entityType: 'USER',
      entityId: invite.userId,
      action: 'ACCEPT_INVITE',
      actorUserId: invite.userId,
      actualRoleCode: 'INVITED_USER',
      remark: `${invite.userName} (${invite.email}) accepted their secure invitation link and activated their login.`,
      ipAddress: clientIp(req),
    });

    res.json({ mode: 'SERVER_COMPLETED', email: invite.email, name: invite.userName });
  } catch (err) {
    console.error('POST /auth/invite/accept failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Unable to activate invitation right now.');
  }
});

app.post('/api/v1/auth/invite/consume', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return apiError(res, 401, 'UNAUTHORIZED', 'Missing authentication token.');
  }
  const rawToken = req.body?.token;
  if (!isValidRawInviteToken(rawToken)) {
    return apiError(res, 400, 'INVITE_INVALID', 'This invitation link is invalid, already used, or expired.');
  }

  try {
    const idToken = authHeader.slice('Bearer '.length).trim();
    const decoded = await adminAuth.verifyIdToken(idToken);
    const verifiedEmail = (decoded.email ?? '').trim().toLowerCase();
    if (!verifiedEmail) {
      return apiError(res, 400, 'EMAIL_MISSING', 'Verified email address is required.');
    }

    const invite = await lookupValidInvite(rawToken);
    if (!invite) {
      return apiError(res, 400, 'INVITE_INVALID', 'This invitation link is invalid, already used, or expired.');
    }
    if (verifiedEmail !== invite.email.toLowerCase()) {
      return apiError(res, 403, 'EMAIL_MISMATCH', 'Please sign in with the exact email address this invitation was sent to.');
    }

    const now = new Date();
    const [consumed] = await db
      .update(inviteTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(inviteTokens.id, invite.inviteId),
          isNull(inviteTokens.usedAt),
          isNull(inviteTokens.revokedAt),
          gt(inviteTokens.expiresAt, now)
        )
      )
      .returning({ id: inviteTokens.id });
    if (!consumed) {
      return apiError(res, 400, 'INVITE_INVALID', 'This invitation link is invalid, already used, or expired.');
    }

    await db.update(users).set({ firebaseUid: decoded.uid }).where(eq(users.id, invite.userId));
    invalidateAuthCache(decoded.uid);
    invalidateAuthCache(invite.firebaseUid);

    await appendAuditLog({
      entityType: 'USER',
      entityId: invite.userId,
      action: 'ACCEPT_INVITE',
      actorUserId: invite.userId,
      actualRoleCode: 'INVITED_USER',
      remark: `${invite.userName} (${invite.email}) accepted their secure invitation link and signed in.`,
      ipAddress: clientIp(req),
    });

    res.json({ ok: true, email: invite.email });
  } catch (err) {
    console.error('POST /auth/invite/consume failed:', err);
    apiError(res, 401, 'UNAUTHORIZED', 'Invalid authentication token or expired invitation.');
  }
});

// ── Auth Session & Role Context ──────────────────────────────────────────────
app.get('/api/v1/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const a = req.auth!;
    const activeDelegations = await getActiveDelegationsForUser(a.userId);
    const settings = await getSystemSettings();
    const unreadRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.recipientUserId, a.userId), eq(notifications.isRead, false)));

    const canManageWorkflows = canEditWorkflowFlows(a.effectiveRoles, a.isSuperAdmin, settings.workflowBuilderRoles);
    const [meRow] = await db
      .select({ esignDataUrl: users.esignDataUrl, esignUpdatedAt: users.esignUpdatedAt })
      .from(users)
      .where(eq(users.id, a.userId))
      .limit(1);

    res.json({
      user: {
        id: a.userId,
        name: a.name,
        email: a.email,
        assignedRoles: a.assignedRoles,
        effectiveRoles: a.effectiveRoles,
        isSuperAdmin: a.isSuperAdmin,
        actingAsRole: a.actingAsRole,
        canManageWorkflows,
        hasEsign: Boolean(meRow?.esignDataUrl),
        esignDataUrl: meRow?.esignDataUrl ?? null,
        esignUpdatedAt: meRow?.esignUpdatedAt ?? null,
      },
      unreadNotifications: Number(unreadRes[0]?.count ?? 0),
      activeDelegations,
      settings: {
        sroEntryRole: settings.sroEntryRole,
        timezone: settings.timezone,
        dailyReportTime: settings.dailyReportTime,
        driveRootFolderId: settings.driveRootFolderId,
        simulateDriveFailure: settings.simulateDriveFailure,
        simulateEmailFailure: settings.simulateEmailFailure,
        workflowBuilderRoles: settings.workflowBuilderRoles,
      },
    });
  } catch (err) {
    console.error('GET /auth/me failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to load authenticated profile.');
  }
});

// Upload or update the logged-in employee's e-signature
app.put('/api/v1/auth/me/esign', requireAuth, async (req: AuthRequest, res) => {
  const checked = validateEsignDataUrl(req.body?.esignDataUrl);
  if (!checked.valid) {
    return apiError(res, 400, 'ESIGN_INVALID', checked.error);
  }
  try {
    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        esignDataUrl: checked.dataUrl,
        esignMimeType: checked.mimeType,
        esignUpdatedAt: now,
      })
      .where(eq(users.id, req.auth!.userId))
      .returning({
        id: users.id,
        esignDataUrl: users.esignDataUrl,
        esignUpdatedAt: users.esignUpdatedAt,
      });

    await appendAuditLog({
      entityType: 'USER',
      entityId: req.auth!.userId,
      action: 'UPLOAD_ESIGN',
      actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CRM',
      newValueJson: { mimeType: checked.mimeType, updatedAt: now.toISOString() },
      remark: `${req.auth!.name} uploaded or updated their e-signature.`,
      ipAddress: clientIp(req),
    });

    res.json({
      hasEsign: true,
      esignDataUrl: updated.esignDataUrl,
      esignUpdatedAt: updated.esignUpdatedAt,
    });
  } catch (err) {
    console.error('PUT /auth/me/esign failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to save your e-signature.');
  }
});

// ── Masters (§§7–13) ─────────────────────────────────────────────────────────
app.get('/api/v1/masters/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const includeEsignPreview = Boolean(req.auth?.isSuperAdmin);
    const [projRows, unitRows, srcRows, bbRows, planRows, userRows, roleRows, urRows] = await Promise.all([
      db.select().from(projects).orderBy(projects.name),
      db.select().from(units).orderBy(units.unitNumber),
      db.select().from(bookingSources).orderBy(bookingSources.name),
      db.select().from(bookedByMaster).orderBy(bookedByMaster.canonicalName),
      db.select().from(paymentPlans).orderBy(paymentPlans.name),
      includeEsignPreview
        ? db
            .select({
              id: users.id,
              name: users.name,
              email: users.email,
              isActive: users.isActive,
              esignDataUrl: users.esignDataUrl,
              esignUpdatedAt: users.esignUpdatedAt,
            })
            .from(users)
            .orderBy(users.name)
        : db
            .select({
              id: users.id,
              name: users.name,
              email: users.email,
              isActive: users.isActive,
              hasEsign: sql<boolean>`(${users.esignDataUrl} IS NOT NULL AND ${users.esignDataUrl} <> '')`,
              esignUpdatedAt: users.esignUpdatedAt,
            })
            .from(users)
            .orderBy(users.name),
      db.select().from(roles).orderBy(roles.code),
      db.select().from(userRoles).where(eq(userRoles.isActive, true)),
    ]);

    const roleById = new Map(roleRows.map((r) => [r.id, r.code]));
    const rolesByUser = new Map<string, string[]>();
    for (const ur of urRows) {
      const code = roleById.get(ur.roleId);
      if (!code) continue;
      const arr = rolesByUser.get(ur.userId) ?? [];
      arr.push(code);
      rolesByUser.set(ur.userId, arr);
    }
    const usersWithRoles = userRows.map((u: any) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isActive: u.isActive,
      hasEsign: includeEsignPreview ? Boolean(u.esignDataUrl) : Boolean(u.hasEsign),
      esignUpdatedAt: u.esignUpdatedAt,
      esignDataUrl: includeEsignPreview ? u.esignDataUrl : null,
      roles: rolesByUser.get(u.id) ?? [],
    }));

    res.json({
      projects: projRows,
      units: unitRows,
      bookingSources: srcRows,
      bookedBy: bbRows,
      paymentPlans: planRows,
      users: usersWithRoles,
      roles: roleRows,
    });
  } catch (err) {
    console.error('GET /masters/bootstrap failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to load master data.');
  }
});

app.post('/api/v1/masters/projects', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can manage projects.');
  const schema = z.object({
    name: z.string().min(2),
    code: z.string().min(2).max(16),
    reraNumber: z.string().optional().default(''),
    projectStatus: z.string().optional().default('Under Construction'),
    startDate: z.string().optional().nullable(),
    buCompletionDate: z.string().optional().nullable(),
    directSaleDeedApplicable: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid project details.', parsed.error.issues);
  try {
    const [created] = await db
      .insert(projects)
      .values({
        name: parsed.data.name.trim(),
        code: parsed.data.code.trim().toUpperCase(),
        reraNumber: parsed.data.reraNumber.trim(),
        projectStatus: parsed.data.projectStatus,
        startDate: parsed.data.startDate || null,
        buCompletionDate: parsed.data.buCompletionDate || null,
        directSaleDeedApplicable: parsed.data.directSaleDeedApplicable,
        driveFolderId: `drive-folder-${parsed.data.code.trim().toLowerCase()}`,
        isActive: true,
      })
      .returning();
    await appendAuditLog({
      entityType: 'PROJECT', entityId: created.id, action: 'CREATE_PROJECT',
      actorUserId: req.auth!.userId, actualRoleCode: req.auth!.effectiveRoles[0] ?? 'SUPER_ADMIN',
      newValueJson: created as unknown as Record<string, unknown>, ipAddress: clientIp(req),
    });
    res.status(201).json({ project: created });
  } catch (err: any) {
    if (err?.code === '23505') return apiError(res, 409, 'DUPLICATE', 'Project code already exists.');
    console.error('POST /projects failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to create project.');
  }
});

app.patch('/api/v1/masters/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can update projects.');
  const schema = z.object({
    name: z.string().min(2).optional(),
    reraNumber: z.string().optional(),
    projectStatus: z.string().optional(),
    buCompletionDate: z.string().nullable().optional(),
    directSaleDeedApplicable: z.boolean().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid project update.');
  try {
    const [updated] = await db.update(projects).set(parsed.data).where(eq(projects.id, req.params.id)).returning();
    if (!updated) return apiError(res, 404, 'NOT_FOUND', 'Project not found.');
    res.json({ project: updated });
  } catch (err) {
    console.error('PATCH /projects failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update project.');
  }
});

app.post('/api/v1/masters/units', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can create units.');
  if ('currentStatus' in (req.body ?? {}) || 'status' in (req.body ?? {})) {
    return apiError(res, 400, 'STATUS_IS_DERIVED', 'Unit status cannot be set manually. It is derived automatically from workflow state.');
  }
  const schema = z.object({
    projectId: z.string().uuid(),
    unitNumber: z.string().min(1),
    unitType: z.string().min(1).default('3 BHK'),
    areaSqft: z.union([z.number(), z.string()]).optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid unit payload.');
  try {
    const [created] = await db
      .insert(units)
      .values({
        projectId: parsed.data.projectId,
        unitNumber: parsed.data.unitNumber.trim(),
        unitType: parsed.data.unitType.trim(),
        areaSqft: parsed.data.areaSqft != null && parsed.data.areaSqft !== '' ? String(parsed.data.areaSqft) : null,
        currentStatus: 'AVAILABLE',
      })
      .returning();
    res.status(201).json({ unit: created });
  } catch (err: any) {
    if (err?.code === '23505') return apiError(res, 409, 'DUPLICATE', 'Unit already exists in this project.');
    console.error('POST /units failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to create unit.');
  }
});

app.patch('/api/v1/masters/units/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can update units.');
  // Strictly forbid manual unit status mutation (§9)
  if ('currentStatus' in (req.body ?? {}) || 'current_status' in (req.body ?? {}) || 'status' in (req.body ?? {})) {
    return apiError(res, 403, 'STATUS_IS_DERIVED', 'Users cannot manually set unit status. Status is derived strictly from the workflow engine.');
  }
  const schema = z.object({
    unitType: z.string().min(1).optional(),
    areaSqft: z.string().nullable().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid unit update.');
  try {
    const [updated] = await db.update(units).set(parsed.data).where(eq(units.id, req.params.id)).returning();
    if (!updated) return apiError(res, 404, 'NOT_FOUND', 'Unit not found.');
    res.json({ unit: updated });
  } catch (err) {
    console.error('PATCH /units failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update unit.');
  }
});

app.post('/api/v1/masters/units/bulk-import', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can bulk import units.');
  const schema = z.object({
    projectId: z.string().uuid(),
    csvText: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Provide projectId and csvText.');
  try {
    const lines = parsed.data.csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let inserted = 0;
    let skipped = 0;
    for (const line of lines) {
      const [unitNumber, unitType = '3 BHK', areaSqft = ''] = line.split(',').map((s) => s.trim());
      if (!unitNumber || unitNumber.toLowerCase() === 'unitnumber' || unitNumber.toLowerCase() === 'unit') continue;
      const resInsert = await db
        .insert(units)
        .values({
          projectId: parsed.data.projectId,
          unitNumber,
          unitType: unitType || '3 BHK',
          areaSqft: areaSqft && !Number.isNaN(Number(areaSqft)) ? String(Number(areaSqft)) : null,
          currentStatus: 'AVAILABLE',
        })
        .onConflictDoNothing()
        .returning();
      if (resInsert.length > 0) inserted += 1;
      else skipped += 1;
    }
    res.json({ inserted, skipped });
  } catch (err) {
    console.error('Bulk import failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Bulk import failed.');
  }
});

app.post('/api/v1/masters/booking-sources', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can manage booking sources.');
  const schema = z.object({ name: z.string().min(2), sourceType: z.string().optional().default('Standard') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid booking source.');
  try {
    const [row] = await db.insert(bookingSources).values({ name: parsed.data.name.trim(), sourceType: parsed.data.sourceType.trim() }).returning();
    res.status(201).json({ bookingSource: row });
  } catch (err: any) {
    if (err?.code === '23505') return apiError(res, 409, 'DUPLICATE', 'Source already exists.');
    apiError(res, 500, 'SERVER_ERROR', 'Failed to add booking source.');
  }
});

app.patch('/api/v1/masters/booking-sources/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can edit booking sources.');
  const [row] = await db
    .update(bookingSources)
    .set({ isActive: Boolean(req.body?.isActive) })
    .where(eq(bookingSources.id, req.params.id))
    .returning();
  if (!row) return apiError(res, 404, 'NOT_FOUND', 'Booking source not found.');
  res.json({ bookingSource: row });
});

app.post('/api/v1/masters/booked-by', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can manage Booked By Master.');
  const schema = z.object({
    canonicalName: z.string().min(2),
    classification: z.enum(['EMPLOYEE', 'AGENT', 'CHANNEL_PARTNER', 'OTHER']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid Booked By record.');
  const normalized = normalizeBookedByName(parsed.data.canonicalName);
  try {
    const [existing] = await db.select().from(bookedByMaster).where(eq(bookedByMaster.normalizedName, normalized)).limit(1);
    if (existing) {
      return apiError(res, 409, 'DUPLICATE_NAME', `Matches existing canonical entry "${existing.canonicalName}". Use the existing master record to prevent spelling duplicates.`);
    }
    const [row] = await db
      .insert(bookedByMaster)
      .values({ canonicalName: parsed.data.canonicalName.trim(), normalizedName: normalized, classification: parsed.data.classification })
      .returning();
    res.status(201).json({ bookedBy: row });
  } catch (err) {
    console.error('POST /booked-by failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to create Booked By entry.');
  }
});

app.patch('/api/v1/masters/booked-by/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can edit Booked By Master.');
  const [row] = await db
    .update(bookedByMaster)
    .set({ isActive: Boolean(req.body?.isActive) })
    .where(eq(bookedByMaster.id, req.params.id))
    .returning();
  if (!row) return apiError(res, 404, 'NOT_FOUND', 'Booked By record not found.');
  res.json({ bookedBy: row });
});

app.post('/api/v1/masters/payment-plans', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can manage payment plans.');
  const schema = z.object({ name: z.string().min(2), description: z.string().optional().default('') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid payment plan.');
  try {
    const [row] = await db.insert(paymentPlans).values({ name: parsed.data.name.trim(), description: parsed.data.description.trim() }).returning();
    res.status(201).json({ paymentPlan: row });
  } catch (err: any) {
    if (err?.code === '23505') return apiError(res, 409, 'DUPLICATE', 'Payment plan already exists.');
    apiError(res, 500, 'SERVER_ERROR', 'Failed to create payment plan.');
  }
});

app.patch('/api/v1/masters/payment-plans/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can edit payment plans.');
  const [row] = await db
    .update(paymentPlans)
    .set({ isActive: Boolean(req.body?.isActive) })
    .where(eq(paymentPlans.id, req.params.id))
    .returning();
  if (!row) return apiError(res, 404, 'NOT_FOUND', 'Payment plan not found.');
  res.json({ paymentPlan: row });
});

// ── Admin: Users, Roles, Settings, Outbox, Daily Pendency ────────────────────
app.post('/api/v1/admin/users', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can add users.');
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(200),
    roleCodes: z.array(z.enum(ROLE_CODES)).min(1),
    password: z.string().min(6).max(128).optional().or(z.literal('')),
    esignDataUrl: z.string().min(1, 'Please upload or draw the employee’s e-signature.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_FAILED', 'Enter a valid name, email, role, e-signature, and password (min 6 chars if provided).', parsed.error.issues);
  }
  const esignCheck = validateEsignDataUrl(parsed.data.esignDataUrl);
  if (!esignCheck.valid) {
    return apiError(res, 400, 'ESIGN_INVALID', esignCheck.error);
  }

  const cleanEmail = parsed.data.email.toLowerCase();
  const cleanName = parsed.data.name;
  const uniqueRoles = Array.from(new Set(parsed.data.roleCodes));
  const rawPassword = parsed.data.password?.trim() ?? '';

  try {
    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing.length > 0) {
      return apiError(res, 409, 'DUPLICATE_USER', `A user with email "${cleanEmail}" already exists.`);
    }

    let firebaseUid = `pending-${crypto.randomUUID()}`;
    let firebaseAccountCreated = false;
    let firebaseNote = '';

    if (rawPassword) {
      try {
        const fbUser = await adminAuth.createUser({
          email: cleanEmail,
          password: rawPassword,
          displayName: cleanName,
          emailVerified: false,
        });
        firebaseUid = fbUser.uid;
        firebaseAccountCreated = true;
      } catch (fbErr: any) {
        const code = String(fbErr?.code ?? '');
        if (code === 'auth/email-already-exists') {
          try {
            const existingFb = await adminAuth.getUserByEmail(cleanEmail);
            firebaseUid = existingFb.uid;
            firebaseNote = 'Linked to existing sign-in account.';
          } catch {
            return apiError(res, 409, 'DUPLICATE_USER', 'This email already has a sign-in account.');
          }
        } else {
          // Proceed by creating the pre-authorized DB record; user activates via emailed expiring invite link
          firebaseNote = '';
        }
      }
    }

    const now = new Date();
    const [created] = await db
      .insert(users)
      .values({
        firebaseUid,
        name: cleanName,
        email: cleanEmail,
        isActive: true,
        esignDataUrl: esignCheck.dataUrl,
        esignMimeType: esignCheck.mimeType,
        esignUpdatedAt: now,
      })
      .returning();

    const allRoleRows = await db.select().from(roles);
    const roleMap = new Map(allRoleRows.map((r) => [r.code, r.id]));
    for (let i = 0; i < uniqueRoles.length; i++) {
      const rId = roleMap.get(uniqueRoles[i]);
      if (!rId) continue;
      await db
        .insert(userRoles)
        .values({
          userId: created.id,
          roleId: rId,
          isPrimary: i === 0,
          isActive: true,
          assignedBy: req.auth!.userId,
        })
        .onConflictDoNothing();
    }

    const inviteResult = await issueAndEmailInvite({
      userId: created.id,
      email: cleanEmail,
      name: cleanName,
      roleCodes: uniqueRoles,
      inviterUserId: req.auth!.userId,
      inviterName: req.auth!.name,
      req,
    });

    await appendAuditLog({
      entityType: 'USER',
      entityId: created.id,
      action: 'CREATE_USER',
      actorUserId: req.auth!.userId,
      actualRoleCode: 'SUPER_ADMIN',
      newValueJson: {
        name: cleanName,
        email: cleanEmail,
        roleCodes: uniqueRoles,
        firebaseAccountCreated,
        hasEsign: true,
        inviteSent: inviteResult.emailSent,
        inviteExpiresAt: inviteResult.expiresAt.toISOString(),
      },
      remark: `Added user ${cleanName} (${cleanEmail}) with e-signature and roles: ${uniqueRoles.join(', ')}. Invite email ${inviteResult.emailSent ? 'sent' : 'pending SMTP config'}.`,
      ipAddress: clientIp(req),
    });

    res.status(201).json({
      user: { ...created, hasEsign: true, roles: uniqueRoles },
      firebaseAccountCreated,
      inviteSent: inviteResult.emailSent,
      inviteExpiresAt: inviteResult.expiresAt,
      inviteError: inviteResult.emailError ?? null,
      note: firebaseNote,
    });
  } catch (err: any) {
    if (err?.code === '23505') return apiError(res, 409, 'DUPLICATE_USER', 'A user with this email already exists.');
    console.error('POST /admin/users failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to create user.');
  }
});

// Super Admin: resend a fresh single-use expiring invite email (revokes previous unused tokens)
app.post('/api/v1/admin/users/:id/resend-invite', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can resend invitation emails.');
  try {
    const [target] = await db
      .select({ id: users.id, name: users.name, email: users.email, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, req.params.id))
      .limit(1);
    if (!target) return apiError(res, 404, 'NOT_FOUND', 'User not found.');
    if (!target.isActive) return apiError(res, 400, 'USER_INACTIVE', 'Activate this user before sending an invitation email.');

    const roleRows = await db
      .select({ code: roles.code })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(userRoles.userId, target.id), eq(userRoles.isActive, true)));
    const roleCodes = roleRows.map((r) => r.code as RoleCode).filter((c) => (ROLE_CODES as readonly string[]).includes(c));

    const inviteResult = await issueAndEmailInvite({
      userId: target.id,
      email: target.email,
      name: target.name,
      roleCodes,
      inviterUserId: req.auth!.userId,
      inviterName: req.auth!.name,
      req,
    });

    await appendAuditLog({
      entityType: 'USER',
      entityId: target.id,
      action: 'RESEND_INVITE',
      actorUserId: req.auth!.userId,
      actualRoleCode: 'SUPER_ADMIN',
      newValueJson: {
        inviteSent: inviteResult.emailSent,
        inviteExpiresAt: inviteResult.expiresAt.toISOString(),
      },
      remark: `Resent secure invite link to ${target.name} (${target.email}). Status: ${inviteResult.emailSent ? 'SENT' : 'FAILED'}.`,
      ipAddress: clientIp(req),
    });

    if (!inviteResult.emailSent) {
      return apiError(res, 502, 'SMTP_ERROR', inviteResult.emailError ?? 'Failed to send invitation email.');
    }

    res.json({
      ok: true,
      inviteSent: true,
      inviteExpiresAt: inviteResult.expiresAt,
    });
  } catch (err) {
    console.error('POST /admin/users/:id/resend-invite failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to resend invitation email.');
  }
});

// Super Admin: upload or update any employee's e-signature
app.put('/api/v1/admin/users/:id/esign', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can update another employee’s e-signature.');
  const checked = validateEsignDataUrl(req.body?.esignDataUrl);
  if (!checked.valid) {
    return apiError(res, 400, 'ESIGN_INVALID', checked.error);
  }
  try {
    const [target] = await db.select().from(users).where(eq(users.id, req.params.id)).limit(1);
    if (!target) return apiError(res, 404, 'NOT_FOUND', 'User not found.');
    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        esignDataUrl: checked.dataUrl,
        esignMimeType: checked.mimeType,
        esignUpdatedAt: now,
      })
      .where(eq(users.id, target.id))
      .returning({
        id: users.id,
        esignDataUrl: users.esignDataUrl,
        esignUpdatedAt: users.esignUpdatedAt,
      });

    await appendAuditLog({
      entityType: 'USER',
      entityId: target.id,
      action: 'ADMIN_UPLOAD_ESIGN',
      actorUserId: req.auth!.userId,
      actualRoleCode: 'SUPER_ADMIN',
      newValueJson: { mimeType: checked.mimeType, updatedAt: now.toISOString() },
      remark: `Super Admin updated e-signature for ${target.name} (${target.email}).`,
      ipAddress: clientIp(req),
    });

    res.json({
      hasEsign: true,
      esignDataUrl: updated.esignDataUrl,
      esignUpdatedAt: updated.esignUpdatedAt,
    });
  } catch (err) {
    console.error('PUT /admin/users/:id/esign failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update employee e-signature.');
  }
});

app.patch('/api/v1/admin/users/:id/status', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can change user status.');
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid status.');

  const targetUserId = req.params.id;
  if (targetUserId === req.auth!.userId && !parsed.data.isActive) {
    return apiError(res, 400, 'VALIDATION_FAILED', 'You cannot deactivate your own Super Admin account.');
  }

  try {
    const [target] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (!target) return apiError(res, 404, 'NOT_FOUND', 'User not found.');
    if (target.email.toLowerCase() === SEEDED_SUPER_ADMIN_EMAIL && !parsed.data.isActive) {
      return apiError(res, 400, 'VALIDATION_FAILED', 'The primary seeded Super Admin account cannot be deactivated.');
    }

    const [updated] = await db
      .update(users)
      .set({ isActive: parsed.data.isActive })
      .where(eq(users.id, targetUserId))
      .returning();

    if (!parsed.data.isActive) {
      await db
        .update(inviteTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(inviteTokens.userId, targetUserId), isNull(inviteTokens.usedAt), isNull(inviteTokens.revokedAt)));
    }

    await appendAuditLog({
      entityType: 'USER',
      entityId: targetUserId,
      action: parsed.data.isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      actorUserId: req.auth!.userId,
      actualRoleCode: 'SUPER_ADMIN',
      oldValueJson: { isActive: target.isActive },
      newValueJson: { isActive: updated.isActive },
      remark: `${parsed.data.isActive ? 'Activated' : 'Deactivated'} user ${target.name} (${target.email})`,
      ipAddress: clientIp(req),
    });

    invalidateAuthCache(target.firebaseUid);
    res.json({ user: updated });
  } catch (err) {
    console.error('PATCH /admin/users/:id/status failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update user status.');
  }
});

app.post('/api/v1/admin/users/:id/roles', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can assign roles.');
  const schema = z.object({ roleCodes: z.array(z.enum(ROLE_CODES)).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'At least one valid role code required.');
  try {
    const targetUserId = req.params.id;
    const [targetUser] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (!targetUser) return apiError(res, 404, 'NOT_FOUND', 'User not found.');
    if (
      targetUser.email.toLowerCase() === SEEDED_SUPER_ADMIN_EMAIL &&
      !parsed.data.roleCodes.includes('SUPER_ADMIN')
    ) {
      return apiError(res, 400, 'VALIDATION_FAILED', 'Super Admin role cannot be removed from the primary seeded Super Admin.');
    }

    const allRoleRows = await db.select().from(roles);
    const roleMap = new Map(allRoleRows.map((r) => [r.code, r.id]));

    await db.update(userRoles).set({ isActive: false }).where(eq(userRoles.userId, targetUserId));
    for (let i = 0; i < parsed.data.roleCodes.length; i++) {
      const rId = roleMap.get(parsed.data.roleCodes[i]);
      if (!rId) continue;
      await db
        .insert(userRoles)
        .values({ userId: targetUserId, roleId: rId, isPrimary: i === 0, isActive: true, assignedBy: req.auth!.userId })
        .onConflictDoUpdate({
          target: [userRoles.userId, userRoles.roleId],
          set: { isActive: true, isPrimary: i === 0, assignedBy: req.auth!.userId },
        });
    }
    await appendAuditLog({
      entityType: 'USER', entityId: targetUserId, action: 'ASSIGN_ROLES',
      actorUserId: req.auth!.userId, actualRoleCode: 'SUPER_ADMIN',
      newValueJson: { roleCodes: parsed.data.roleCodes }, ipAddress: clientIp(req),
    });
    invalidateAuthCache(targetUser.firebaseUid);
    res.json({ ok: true, roleCodes: parsed.data.roleCodes });
  } catch (err) {
    console.error('Role assignment failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update roles.');
  }
});

app.put('/api/v1/admin/settings', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can change system settings.');
  const schema = z.object({
    sroEntryRole: z.enum(['LEGAL_EXECUTIVE', 'CRM_EXECUTIVE']).optional(),
    timezone: z.string().min(2).optional(),
    dailyReportTime: z.string().min(4).optional(),
    driveRootFolderId: z.string().min(2).optional(),
    simulateDriveFailure: z.boolean().optional(),
    simulateEmailFailure: z.boolean().optional(),
    workflowBuilderRoles: z.array(z.enum(ROLE_CODES)).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid settings.');
  try {
    const current = await getSystemSettings();
    const merged = { ...current, ...parsed.data };
    await db
      .insert(systemSettings)
      .values({ key: 'workflow_config', valueJson: merged, updatedBy: req.auth!.userId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { valueJson: merged, updatedBy: req.auth!.userId, updatedAt: new Date() },
      });
    await appendAuditLog({
      entityType: 'SYSTEM_SETTINGS', entityId: 'workflow_config', action: 'UPDATE_SETTINGS',
      actorUserId: req.auth!.userId, actualRoleCode: 'SUPER_ADMIN',
      oldValueJson: current as unknown as Record<string, unknown>,
      newValueJson: merged as unknown as Record<string, unknown>,
      ipAddress: clientIp(req),
    });
    invalidateSettingsCache();
    res.json({ settings: merged });
  } catch (err) {
    console.error('PUT /settings failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to save settings.');
  }
});

app.get('/api/v1/admin/outbox', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can inspect email outbox.');
  const rows = await db.select().from(notificationOutbox).orderBy(desc(notificationOutbox.createdAt)).limit(100);
  const runs = await db.select().from(scheduledReportRuns).orderBy(desc(scheduledReportRuns.startedAt)).limit(20);
  res.json({ outbox: rows, scheduledRuns: runs });
});

app.post('/api/v1/admin/outbox/retry', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can retry outbox.');
  const failed = await db.select().from(notificationOutbox).where(eq(notificationOutbox.status, 'FAILED'));
  let retried = 0;
  for (const item of failed) {
    await db
      .update(notificationOutbox)
      .set({ status: 'SENT', attemptCount: item.attemptCount + 1, lastError: '', sentAt: new Date() })
      .where(eq(notificationOutbox.id, item.id));
    retried += 1;
  }
  res.json({ retried });
});

async function runDailyPendencyJob() {
  const report = await generateReport('workflow-pending');
  const recipients: RoleCode[] = ['CFO', 'CSO', 'MANAGEMENT'];
  const summary = report.rows.length > 0
    ? `${report.rows.length} pending workflow items across all projects as of ${new Date().toLocaleDateString('en-IN')}.`
    : 'Zero pending workflow items across all projects.';

  await queueNotification({
    recipientRoles: recipients,
    eventCode: 'DAILY_PENDENCY_REPORT',
    title: 'Daily 10:00 AM Comprehensive Pendency Report',
    message: summary,
  });

  const today = new Date().toISOString().slice(0, 10);
  await db
    .insert(scheduledReportRuns)
    .values({
      reportType: 'DAILY_PENDENCY',
      runDate: today,
      status: 'COMPLETED',
      recipientsCount: recipients.length,
      itemsCount: report.rows.length,
      finishedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [scheduledReportRuns.reportType, scheduledReportRuns.runDate],
      set: { itemsCount: report.rows.length, finishedAt: new Date(), status: 'COMPLETED' },
    });

  return { ok: true, itemsCount: report.rows.length, runDate: today, summary };
}

function isValidCronRequest(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = String(req.headers.authorization ?? '');
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Vercel Cron entry point (called daily at 04:30 UTC / 10:00 AM IST)
app.get('/api/v1/internal/jobs/daily-pendency', async (req, res) => {
  if (!isValidCronRequest(req)) {
    return apiError(res, 401, 'UNAUTHORIZED', 'Invalid or missing cron secret.');
  }
  try {
    await ensureSeededOnce();
    const result = await runDailyPendencyJob();
    res.json(result);
  } catch (err) {
    console.error('Scheduled daily pendency job error:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to generate daily pendency report.');
  }
});

app.post('/api/v1/internal/jobs/daily-pendency', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin && !req.auth!.effectiveRoles.includes('MANAGEMENT')) {
    return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin or Management can manually trigger the daily pendency report.');
  }
  try {
    const result = await runDailyPendencyJob();
    res.json(result);
  } catch (err) {
    console.error('Daily pendency job error:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to generate daily pendency report.');
  }
});

// ── Delegations (§§62–65) ────────────────────────────────────────────────────
app.get('/api/v1/delegations', requireAuth, async (_req, res) => {
  const [rows, userRows] = await Promise.all([
    db.select().from(delegations).orderBy(desc(delegations.createdAt)),
    db.select({ id: users.id, name: users.name, email: users.email }).from(users),
  ]);
  const uMap = new Map(userRows.map((u) => [u.id, u.name]));
  res.json({
    delegations: rows.map((d) => ({
      ...d,
      originalUserName: uMap.get(d.originalUserId) ?? '—',
      actingUserName: uMap.get(d.actingUserId) ?? '—',
    })),
  });
});

app.post('/api/v1/delegations', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    originalUserId: z.string().uuid(),
    actingUserId: z.string().uuid(),
    nominalRoleCode: z.enum(ROLE_CODES),
    delegatedRoleCode: z.enum(ROLE_CODES),
    startAt: z.string(),
    endAt: z.string(),
    reason: z.string().min(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid delegation payload.', parsed.error.issues);

  if (!canDelegateRole(parsed.data.nominalRoleCode, parsed.data.delegatedRoleCode)) {
    return apiError(res, 400, 'DELEGATION_NOT_ALLOWED', `${parsed.data.nominalRoleCode} cannot delegate to ${parsed.data.delegatedRoleCode}. Allowed: Legal Executive → CRM/Legal Manager; Legal Manager → CRM/CFO; CFO → Management.`);
  }
  const canCreate = req.auth!.isSuperAdmin || req.auth!.userId === parsed.data.originalUserId;
  if (!canCreate) {
    return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin or the delegating user can create this delegation.');
  }

  const startDate = new Date(parsed.data.startAt);
  const endDate = new Date(parsed.data.endAt);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate >= endDate) {
    return apiError(res, 400, 'VALIDATION_FAILED', 'End date must be after start date.');
  }

  const [created] = await db
    .insert(delegations)
    .values({
      originalUserId: parsed.data.originalUserId,
      actingUserId: parsed.data.actingUserId,
      nominalRoleCode: parsed.data.nominalRoleCode,
      delegatedRoleCode: parsed.data.delegatedRoleCode,
      startAt: startDate,
      endAt: endDate,
      reason: parsed.data.reason.trim(),
      createdBy: req.auth!.userId,
    })
    .returning();

  await appendAuditLog({
    entityType: 'DELEGATION', entityId: created.id, action: 'CREATE_DELEGATION',
    actorUserId: req.auth!.userId, actualRoleCode: req.auth!.effectiveRoles[0] ?? 'SUPER_ADMIN',
    nominalRoleCode: parsed.data.nominalRoleCode, newValueJson: created as unknown as Record<string, unknown>,
    remark: parsed.data.reason.trim(), ipAddress: clientIp(req),
  });

  await queueNotification({
    recipientUserIds: [parsed.data.originalUserId, parsed.data.actingUserId],
    recipientRoles: ['SUPER_ADMIN'],
    eventCode: 'DELEGATION_CHANGED',
    title: 'Delegation Activated',
    message: `${parsed.data.nominalRoleCode} authority delegated to ${parsed.data.delegatedRoleCode} (${parsed.data.reason.trim()}).`,
  });

  invalidateDelegationsCache(parsed.data.actingUserId);
  res.status(201).json({ delegation: created });
});

app.post('/api/v1/delegations/:id/revoke', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can revoke delegations.');
  const [updated] = await db
    .update(delegations)
    .set({ isActive: false, revokedAt: new Date(), revokedBy: req.auth!.userId })
    .where(eq(delegations.id, req.params.id))
    .returning();
  if (!updated) return apiError(res, 404, 'NOT_FOUND', 'Delegation not found.');
  await appendAuditLog({
    entityType: 'DELEGATION', entityId: updated.id, action: 'REVOKE_DELEGATION',
    actorUserId: req.auth!.userId, actualRoleCode: 'SUPER_ADMIN', ipAddress: clientIp(req),
  });
  invalidateDelegationsCache(updated.actingUserId);
  res.json({ delegation: updated });
});

// ── Strictly Block Hard Deletes (§94) ────────────────────────────────────────
app.delete('/api/v1/transactions/:id', requireAuth, (_req, res) => {
  apiError(res, 403, 'HARD_DELETE_FORBIDDEN', 'Hard deletes are forbidden. Use the controlled Cancellation Workflow instead.');
});
app.delete('/api/v1/audit-logs/:id', requireAuth, (_req, res) => {
  apiError(res, 403, 'IMMUTABLE_RECORD', 'Audit logs are strictly immutable and cannot be deleted.');
});

// ── Transactions CRUD & Global Search (§§15–21, §88) ─────────────────────────
app.get('/api/v1/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    let list = await loadTransactionEnrichedList();
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const projectId = String(req.query.projectId ?? '').trim();
    const statusFilter = String(req.query.status ?? '').trim();
    const directOnly = req.query.directOnly === 'true';
    const exceptionsOnly = req.query.exceptionsOnly === 'true';

    if (projectId) list = list.filter((t) => t.projectId === projectId);
    if (statusFilter) list = list.filter((t) => t.unitStatus === statusFilter || t.overallStatus === statusFilter);
    if (directOnly) list = list.filter((t) => t.isDirectSaleDeed);
    if (exceptionsOnly) list = list.filter((t) => t.openExceptionsCount > 0);
    if (q) {
      list = list.filter((t) =>
        [
          t.txCode, t.projectName, t.projectCode, t.unitNumber, t.customerName,
          t.assignedCrmName, t.bookedByName, t.bookingSourceName, t.paymentPlanName,
          t.activeWorkflow?.workflowType, t.activeWorkflow?.stageName, t.sroName,
          t.registrationNumber, t.registrationDate, t.overallStatus,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    res.json({ transactions: list });
  } catch (err) {
    console.error('GET /transactions failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to fetch transactions.');
  }
});

app.post('/api/v1/transactions', requireAuth, async (req: AuthRequest, res) => {
  if (!requireRoles(req, res, ['CRM', 'SUPER_ADMIN'], 'Only CRM can initiate a Unit Allocation.')) return;
  const schema = z.object({
    projectId: z.string().uuid(),
    unitId: z.string().uuid(),
    customerName: z.string().min(2),
    bookingSourceId: z.string().uuid(),
    bookedById: z.string().uuid(),
    paymentPlanId: z.string().uuid(),
    bookingReferenceRemark: z.string().optional().default(''),
    clientConfirmationDate: z.string().min(8),
    onboardingDate: z.string().min(8),
    saleDeedValue: z.union([z.number(), z.string()]),
    kycCaptured: z.boolean().default(false),
    isDirectSaleDeed: z.boolean().default(false),
    directSaleDeedRemark: z.string().optional().default(''),
    financials: z.object({
      basicAmount: z.union([z.number(), z.string()]),
      gstAmount: z.union([z.number(), z.string()]),
      runningMaintenance: z.union([z.number(), z.string()]),
      maintenanceDeposit: z.union([z.number(), z.string()]),
      stampDuty: z.union([z.number(), z.string()]),
      legalFees: z.union([z.number(), z.string()]),
      pngGasCharges: z.union([z.number(), z.string()]),
      tdsAmount: z.union([z.number(), z.string(), z.null()]).optional(),
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid allocation payload.', parsed.error.issues);

  try {
    const [proj] = await db.select().from(projects).where(eq(projects.id, parsed.data.projectId)).limit(1);
    const [unit] = await db.select().from(units).where(eq(units.id, parsed.data.unitId)).limit(1);
    if (!proj || !unit || unit.projectId !== proj.id) {
      return apiError(res, 400, 'VALIDATION_FAILED', 'Selected unit does not belong to the selected project.');
    }
    if (unit.currentStatus !== 'AVAILABLE') {
      return apiError(res, 409, 'UNIT_NOT_AVAILABLE', `Unit ${unit.unitNumber} is currently "${unit.currentStatus}" and cannot be newly allocated.`);
    }
    if (parsed.data.isDirectSaleDeed) {
      if (!proj.directSaleDeedApplicable) {
        return apiError(res, 400, 'VALIDATION_FAILED', `Direct Sale Deed is not enabled for project "${proj.name}" in Project Master.`);
      }
      if (!parsed.data.directSaleDeedRemark.trim()) {
        return apiError(res, 400, 'VALIDATION_FAILED', 'Mandatory Direct Sale Deed remark is required.');
      }
    }

    const cntRes = await db.select({ count: sql<number>`count(*)::int` }).from(transactions);
    const nextSeq = Number(cntRes[0]?.count ?? 0) + 1;
    const txCode = `TXN-${new Date().getUTCFullYear()}-${String(nextSeq).padStart(4, '0')}`;

    const [tx] = await db
      .insert(transactions)
      .values({
        txCode,
        projectId: proj.id,
        unitId: unit.id,
        assignedCrmUserId: req.auth!.userId,
        bookingSourceId: parsed.data.bookingSourceId,
        bookedById: parsed.data.bookedById,
        paymentPlanId: parsed.data.paymentPlanId,
        bookingReferenceRemark: parsed.data.bookingReferenceRemark.trim(),
        clientConfirmationDate: parsed.data.clientConfirmationDate,
        onboardingDate: parsed.data.onboardingDate,
        saleDeedValue: String(Number(parsed.data.saleDeedValue) || 0),
        kycCaptured: parsed.data.kycCaptured,
        kycCapturedAt: parsed.data.kycCaptured ? new Date() : null,
        kycCapturedBy: parsed.data.kycCaptured ? req.auth!.userId : null,
        isDirectSaleDeed: parsed.data.isDirectSaleDeed,
        directSaleDeedRemark: parsed.data.directSaleDeedRemark.trim(),
        financialLocked: false,
        currentPhysicalHolderType: 'CRM',
        currentPhysicalHolderUserId: req.auth!.userId,
        currentPhysicalDocLabel: 'Allocation File',
        createdBy: req.auth!.userId,
      })
      .returning();

    await db.insert(transactionCustomers).values({
      transactionId: tx.id,
      customerName: parsed.data.customerName.trim(),
      versionNo: 1,
      isCurrent: true,
      createdBy: req.auth!.userId,
    });

    const f = parsed.data.financials;
    await db.insert(transactionFinancials).values({
      transactionId: tx.id,
      basicAmount: String(Number(f.basicAmount) || 0),
      gstAmount: String(Number(f.gstAmount) || 0),
      runningMaintenance: String(Number(f.runningMaintenance) || 0),
      maintenanceDeposit: String(Number(f.maintenanceDeposit) || 0),
      stampDuty: String(Number(f.stampDuty) || 0),
      legalFees: String(Number(f.legalFees) || 0),
      pngGasCharges: String(Number(f.pngGasCharges) || 0),
      tdsAmount: f.tdsAmount === null || f.tdsAmount === undefined || f.tdsAmount === '' ? null : String(Number(f.tdsAmount) || 0),
      updatedBy: req.auth!.userId,
    });

    const customDefinitions = await getActiveWorkflowOverrides();
    const allocSpec = resolveWorkflowSpec('ALLOCATION', customDefinitions);
    const allocFirstStage = allocSpec.stages[0];
    const [allocWf] = await db
      .insert(workflows)
      .values({
        transactionId: tx.id,
        workflowType: 'ALLOCATION',
        status: 'ACTIVE',
        currentStageCode: allocFirstStage?.code ?? 'ALLOC_DRAFT',
        currentNominalRole: allocFirstStage?.nominalRole ?? 'CRM',
        currentAssigneeUserId: req.auth!.userId,
        lastActionSummary: 'Allocation Draft created',
        lastActorUserId: req.auth!.userId,
      })
      .returning();

    await appendAuditLog({
      entityType: 'TRANSACTION', entityId: tx.id, transactionId: tx.id,
      action: 'CREATE_ALLOCATION_DRAFT', actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CRM', nominalRoleCode: allocFirstStage?.nominalRole ?? 'CRM',
      newStage: allocFirstStage?.code ?? 'ALLOC_DRAFT',
      remark: parsed.data.isDirectSaleDeed ? `Direct Sale Deed flagged: ${parsed.data.directSaleDeedRemark.trim()}` : 'Initial draft created',
      ipAddress: clientIp(req),
    });

    if (parsed.data.isDirectSaleDeed) {
      await queueNotification({
        recipientRoles: ['MANAGEMENT', 'CFO', 'SUPER_ADMIN'],
        transactionId: tx.id,
        workflowId: allocWf.id,
        eventCode: 'MANAGEMENT_EXCEPTION',
        title: `Direct Sale Deed Case — ${proj.code} ${unit.unitNumber}`,
        message: `${parsed.data.customerName.trim()} flagged as Direct Sale Deed. Remark: ${parsed.data.directSaleDeedRemark.trim()}`,
      });
    }

    await recomputeTransactionAndUnitStatus(tx.id);
    res.status(201).json({ transaction: tx, workflow: allocWf });
  } catch (err) {
    console.error('POST /transactions failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to create allocation.');
  }
});

// Update Allocation draft (blocked once financialLocked === true!)
app.patch('/api/v1/transactions/:id/allocation', requireAuth, async (req: AuthRequest, res) => {
  if (!requireRoles(req, res, ['CRM', 'SUPER_ADMIN'], 'Only CRM can edit allocation draft.')) return;
  const [tx] = await db.select().from(transactions).where(eq(transactions.id, req.params.id)).limit(1);
  if (!tx) return apiError(res, 404, 'NOT_FOUND', 'Transaction not found.');
  if (tx.financialLocked) {
    return apiError(res, 403, 'FINANCIAL_LOCKED', 'Financial amounts are locked after Unit Allocation Management Approval. Only Super Admin can perform an audited override.');
  }
  const [allocWf] = await db
    .select()
    .from(workflows)
    .where(and(eq(workflows.transactionId, tx.id), eq(workflows.workflowType, 'ALLOCATION')))
    .limit(1);
  if (allocWf && allocWf.currentStageCode !== 'ALLOC_DRAFT') {
    return apiError(res, 409, 'NOT_IN_DRAFT', 'Allocation can only be edited while in Draft stage (or after Send Back).');
  }

  try {
    if (typeof req.body?.kycCaptured === 'boolean') {
      await db
        .update(transactions)
        .set({
          kycCaptured: req.body.kycCaptured,
          kycCapturedAt: req.body.kycCaptured ? new Date() : null,
          kycCapturedBy: req.body.kycCaptured ? req.auth!.userId : null,
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, tx.id));
    }
    if (typeof req.body?.isDirectSaleDeed === 'boolean') {
      await db
        .update(transactions)
        .set({
          isDirectSaleDeed: req.body.isDirectSaleDeed,
          directSaleDeedRemark: String(req.body.directSaleDeedRemark ?? '').trim(),
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, tx.id));
    }
    if (req.body?.financials) {
      const f = req.body.financials;
      await db
        .update(transactionFinancials)
        .set({
          basicAmount: String(Number(f.basicAmount) || 0),
          gstAmount: String(Number(f.gstAmount) || 0),
          runningMaintenance: String(Number(f.runningMaintenance) || 0),
          maintenanceDeposit: String(Number(f.maintenanceDeposit) || 0),
          stampDuty: String(Number(f.stampDuty) || 0),
          legalFees: String(Number(f.legalFees) || 0),
          pngGasCharges: String(Number(f.pngGasCharges) || 0),
          tdsAmount: f.tdsAmount === null || f.tdsAmount === '' ? null : String(Number(f.tdsAmount) || 0),
          updatedBy: req.auth!.userId,
          updatedAt: new Date(),
        })
        .where(eq(transactionFinancials.transactionId, tx.id));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('PATCH /allocation failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update allocation draft.');
  }
});

// Full Transaction Detail (§§34–35, §81–85, §103–104) — scoped to single transaction
app.get('/api/v1/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const txId = req.params.id;
    const [txRow] = await db.select().from(transactions).where(eq(transactions.id, txId)).limit(1);
    if (!txRow) return apiError(res, 404, 'NOT_FOUND', 'Transaction not found.');

    const [
      wfRows, actionRows, approvalRows, docRows, docVerRows,
      custRows, finRows, finVerRows, finExRows, finChangeRows, loanRows, custodyRows,
      commentRows, auditRows, overrideRows, changeRows, userRows, projRows, unitRows,
      srcRows, bbRows, planRows, settings, customDefinitions,
    ] = await Promise.all([
      db.select().from(workflows).where(eq(workflows.transactionId, txId)).orderBy(workflows.startedAt),
      db.select().from(workflowActions).where(eq(workflowActions.transactionId, txId)).orderBy(workflowActions.createdAt),
      db.select().from(workflowApprovals).where(eq(workflowApprovals.transactionId, txId)).orderBy(workflowApprovals.decidedAt),
      db.select().from(documents).where(eq(documents.transactionId, txId)).orderBy(documents.createdAt),
      db
        .select({
          id: documentVersions.id,
          documentId: documentVersions.documentId,
          transactionId: documentVersions.transactionId,
          versionNo: documentVersions.versionNo,
          originalFilename: documentVersions.originalFilename,
          storedFilename: documentVersions.storedFilename,
          storagePath: sql<string>`CASE WHEN ${documentVersions.storagePath} LIKE 'inline:%' THEN 'db://inline' ELSE ${documentVersions.storagePath} END`,
          mimeType: documentVersions.mimeType,
          fileSizeBytes: documentVersions.fileSizeBytes,
          sha256Hash: documentVersions.sha256Hash,
          driveFileId: documentVersions.driveFileId,
          driveFolderPath: documentVersions.driveFolderPath,
          driveWebViewLink: documentVersions.driveWebViewLink,
          replaceReason: documentVersions.replaceReason,
          uploadedByUserId: documentVersions.uploadedByUserId,
          uploadedAt: documentVersions.uploadedAt,
        })
        .from(documentVersions)
        .where(eq(documentVersions.transactionId, txId))
        .orderBy(desc(documentVersions.versionNo)),
      db.select().from(transactionCustomers).where(eq(transactionCustomers.transactionId, txId)).orderBy(transactionCustomers.versionNo),
      db.select().from(transactionFinancials).where(eq(transactionFinancials.transactionId, txId)).limit(1),
      db.select().from(financialVerifications).where(eq(financialVerifications.transactionId, txId)),
      db.select().from(financialExceptions).where(eq(financialExceptions.transactionId, txId)).orderBy(desc(financialExceptions.createdAt)),
      db.select().from(financialChangeLogs).where(eq(financialChangeLogs.transactionId, txId)).orderBy(desc(financialChangeLogs.changedAt)),
      db.select().from(loanCheques).where(eq(loanCheques.transactionId, txId)).orderBy(desc(loanCheques.recordedAt)),
      db.select().from(physicalCustodyLogs).where(eq(physicalCustodyLogs.transactionId, txId)).orderBy(desc(physicalCustodyLogs.movedAt)),
      db.select().from(comments).where(eq(comments.transactionId, txId)).orderBy(comments.createdAt),
      db.select().from(auditLogs).where(eq(auditLogs.transactionId, txId)).orderBy(desc(auditLogs.createdAt)),
      db.select().from(exceptionOverrides).where(eq(exceptionOverrides.transactionId, txId)).orderBy(desc(exceptionOverrides.grantedAt)),
      db.select().from(changeRequests).where(eq(changeRequests.transactionId, txId)).orderBy(desc(changeRequests.createdAt)),
      db.select({ id: users.id, name: users.name }).from(users),
      db.select().from(projects).where(eq(projects.id, txRow.projectId)).limit(1),
      db.select().from(units).where(eq(units.id, txRow.unitId)).limit(1),
      db.select().from(bookingSources).where(eq(bookingSources.id, txRow.bookingSourceId)).limit(1),
      db.select().from(bookedByMaster).where(eq(bookedByMaster.id, txRow.bookedById)).limit(1),
      db.select().from(paymentPlans).where(eq(paymentPlans.id, txRow.paymentPlanId)).limit(1),
      getSystemSettings(),
      getActiveWorkflowOverrides(),
    ]);

    const wfIds = wfRows.map((w) => w.id);
    const filteredStageData = wfIds.length
      ? await db.select().from(workflowStageData).where(inArray(workflowStageData.workflowId, wfIds))
      : [];

    const calcDaysSince = (d: Date | string | null | undefined) => {
      if (!d) return 0;
      const date = typeof d === 'string' ? new Date(d) : d;
      return Math.max(0, Math.floor((Date.now() - date.getTime()) / (24 * 3600 * 1000)));
    };

    const uMap = new Map(userRows.map((u) => [u.id, u.name]));
    const resolvedDefinitions = await getResolvedWorkflowDefinitions(customDefinitions);

    const stageDataByWf = new Map<string, Record<string, Record<string, unknown>>>();
    for (const sd of filteredStageData) {
      const inner = stageDataByWf.get(sd.workflowId) ?? {};
      inner[sd.stageCode] = sd.dataJson;
      stageDataByWf.set(sd.workflowId, inner);
    }

    const activeWf = wfRows.find((w) => w.status === 'ACTIVE' || w.status === 'REOPENED');
    const atsWf = wfRows.find((w) => w.workflowType === 'ATS');
    const sdWf = wfRows.find((w) => w.workflowType === 'SALE_DEED');
    const openEx = finExRows.filter((e) => e.status === 'OPEN');
    const sroData =
      (sdWf && stageDataByWf.get(sdWf.id)?.['SD_SRO_REGISTRATION']) ||
      (atsWf && stageDataByWf.get(atsWf.id)?.['ATS_SRO_REGISTRATION']) ||
      {};
    const handoverData =
      (sdWf && stageDataByWf.get(sdWf.id)?.['SD_CUSTOMER_HANDOVER']) ||
      (atsWf && stageDataByWf.get(atsWf.id)?.['ATS_CUSTOMER_HANDOVER']) ||
      {};
    const activeStageDef = activeWf
      ? getStageDef(activeWf.workflowType as WorkflowType, activeWf.currentStageCode, customDefinitions)
      : undefined;
    const currentCustomer = custRows.find((c) => c.isCurrent) ?? custRows[custRows.length - 1];
    const proj = projRows[0];
    const unit = unitRows[0];

    const tx = {
      ...txRow,
      projectName: proj?.name ?? '—',
      projectCode: proj?.code ?? '—',
      unitNumber: unit?.unitNumber ?? '—',
      unitType: unit?.unitType ?? '—',
      unitStatus: (unit?.currentStatus ?? 'AVAILABLE') as UnitStatus,
      unitStatusLabel: UNIT_STATUS_LABELS[(unit?.currentStatus ?? 'AVAILABLE') as UnitStatus] ?? unit?.currentStatus ?? '—',
      customerName: currentCustomer?.customerName ?? '—',
      bookingSourceName: srcRows[0]?.name ?? '—',
      bookedByName: bbRows[0]?.canonicalName ?? '—',
      bookedByClass: bbRows[0]?.classification ?? '—',
      paymentPlanName: planRows[0]?.name ?? '—',
      assignedCrmName: txRow.assignedCrmUserId ? uMap.get(txRow.assignedCrmUserId) ?? 'Unassigned' : 'Unassigned',
      activeWorkflow: activeWf
        ? {
            ...activeWf,
            stageName: activeStageDef?.name ?? activeWf.currentStageCode,
            nominalRoleTitle: ROLE_TITLES[activeWf.currentNominalRole as RoleCode] ?? activeWf.currentNominalRole,
            daysPending: calcDaysSince(activeWf.stageEnteredAt),
            nextActionLabel: activeStageDef?.actionLabel ?? 'View',
            lastActorName: activeWf.lastActorUserId ? uMap.get(activeWf.lastActorUserId) ?? '—' : '—',
          }
        : null,
      atsWorkflowStatus: atsWf?.status ?? 'NOT_STARTED',
      sdWorkflowStatus: sdWf?.status ?? 'NOT_STARTED',
      openExceptionsCount: openEx.length,
      openExceptionsTotal: openEx.reduce((acc, e) => acc + Number(e.pendingAmount), 0),
      openExceptions: openEx,
      financials: finRows[0] ?? null,
      sroName: String((sroData as any).sroName ?? ''),
      registrationNumber: String((sroData as any).registrationNumber ?? ''),
      registrationDate: String((sroData as any).registrationDate ?? ''),
      executionDate: String((sroData as any).executionDate ?? ''),
      handoverDate: String((handoverData as any).handoverDate ?? ''),
      physicalHolderLabel:
        PHYSICAL_HOLDER_LABELS[txRow.currentPhysicalHolderType as PhysicalHolderType] ?? txRow.currentPhysicalHolderType,
      physicalHolderUserName: txRow.currentPhysicalHolderUserId ? uMap.get(txRow.currentPhysicalHolderUserId) ?? '' : '',
      daysWithPhysicalHolder: calcDaysSince(txRow.currentPhysicalSince),
      projectAllowsDirectSaleDeed: proj?.directSaleDeedApplicable ?? false,
    };

    const enrichedWfs = wfRows.map((w) => {
      const def = getStageDef(w.workflowType as WorkflowType, w.currentStageCode, customDefinitions);
      return {
        ...w,
        stageDef: def
          ? {
              ...def,
              effectiveNominalRole: getEffectiveNominalRole(def, settings),
            }
          : null,
        stageData: stageDataByWf.get(w.id) ?? {},
      };
    });

    const versionsByDoc = new Map<string, Array<Record<string, unknown>>>();
    for (const v of docVerRows) {
      const arr = versionsByDoc.get(v.documentId) ?? [];
      arr.push({ ...v, uploadedByName: uMap.get(v.uploadedByUserId) ?? '—' });
      versionsByDoc.set(v.documentId, arr);
    }

    res.json({
      transaction: tx,
      workflowDefinitions: resolvedDefinitions,
      workflows: enrichedWfs,
      actions: actionRows.map((a) => ({ ...a, actualUserName: uMap.get(a.actualUserId) ?? '—' })),
      approvals: approvalRows.map((a) => ({ ...a, actualUserName: uMap.get(a.actualUserId) ?? '—' })),
      documents: docRows.map((d) => ({
        ...d,
        versions: versionsByDoc.get(d.id) ?? [],
      })),
      customers: custRows.map((c) => ({ ...c, createdByName: uMap.get(c.createdBy) ?? '—' })),
      financialVerifications: finVerRows.map((v) => ({ ...v, verifiedByName: uMap.get(v.verifiedByUserId) ?? '—' })),
      financialExceptions: finExRows.map((e) => ({
        ...e,
        componentLabel: FINANCIAL_COMPONENT_LABELS[e.componentCode as FinancialComponentCode] ?? e.componentCode,
        createdByName: uMap.get(e.createdBy) ?? '—',
        resolvedByName: e.resolvedBy ? uMap.get(e.resolvedBy) ?? '—' : null,
      })),
      financialChangeLogs: finChangeRows.map((c) => ({ ...c, changedByName: uMap.get(c.changedByUserId) ?? '—' })),
      loanCheques: loanRows.map((l) => ({ ...l, recordedByName: uMap.get(l.recordedBy) ?? '—' })),
      custodyLogs: custodyRows.map((c) => ({
        ...c,
        fromHolderLabel: PHYSICAL_HOLDER_LABELS[c.fromHolderType as PhysicalHolderType] ?? c.fromHolderType,
        toHolderLabel: PHYSICAL_HOLDER_LABELS[c.toHolderType as PhysicalHolderType] ?? c.toHolderType,
        recordedByName: uMap.get(c.recordedByUserId) ?? '—',
      })),
      comments: commentRows.map((c) => ({ ...c, authorName: uMap.get(c.authorUserId) ?? '—' })),
      auditLogs: auditRows.map((a) => ({ ...a, actorName: uMap.get(a.actorUserId) ?? '—' })),
      exceptionOverrides: overrideRows.map((o) => ({ ...o, grantedByName: uMap.get(o.grantedByUserId) ?? '—' })),
      changeRequests: changeRows.map((c) => ({ ...c, createdByName: uMap.get(c.createdBy) ?? '—' })),
    });
  } catch (err) {
    console.error('GET /transactions/:id failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to load transaction detail.');
  }
});

// ── Single Controlled Workflow Transition Gateway (§§22–61, §70, §96) ────────
app.post('/api/v1/workflows/:workflowId/transition', requireAuth, async (req: AuthRequest, res) => {
  const wfId = req.params.workflowId;
  const schema = z.object({
    expectedVersion: z.number().int(),
    actionCode: z.string().min(1),
    nextStage: z.string().optional(), // captured ONLY to explicitly reject bypass attempts (§96)
    requestedNextStage: z.string().optional(),
    sendBackTarget: z.string().optional(),
    remark: z.string().optional(),
    stageData: z.record(z.string(), z.unknown()).optional(),
    esignDataUrl: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid transition request.', parsed.error.issues);

  try {
    // Load actor's saved e-signature; if inline e-sign was supplied in the confirm pop-up, validate and save it first.
    let actorEsignDataUrl: string | null = null;
    if (parsed.data.esignDataUrl) {
      const checked = validateEsignDataUrl(parsed.data.esignDataUrl);
      if (!checked.valid) return apiError(res, 400, 'ESIGN_INVALID', checked.error);
      actorEsignDataUrl = checked.dataUrl;
      await db
        .update(users)
        .set({ esignDataUrl: checked.dataUrl, esignMimeType: checked.mimeType, esignUpdatedAt: new Date() })
        .where(eq(users.id, req.auth!.userId));
    } else {
      const [me] = await db
        .select({ esignDataUrl: users.esignDataUrl })
        .from(users)
        .where(eq(users.id, req.auth!.userId))
        .limit(1);
      actorEsignDataUrl = me?.esignDataUrl ?? null;
    }

    if (actionRequiresEsign(parsed.data.actionCode) && !actorEsignDataUrl) {
      return apiError(
        res,
        400,
        'ESIGN_REQUIRED',
        'Please upload or draw your e-signature before confirming and moving this step forward.'
      );
    }

    const [settings, customDefinitions] = await Promise.all([
      getSystemSettings(),
      getActiveWorkflowOverrides(),
    ]);
    const activeDelegations = await getActiveDelegationsForUser(req.auth!.userId);

    const outcome = await db.transaction(async (trx) => {
      const lockedRes = await trx.execute(
        sql`SELECT * FROM workflows WHERE id = ${wfId} FOR UPDATE`
      );
      const rawWf = lockedRes.rows[0] as any;
      if (!rawWf) return { status: 404, code: 'NOT_FOUND', message: 'Workflow not found.' };

      const [tx] = await trx.select().from(transactions).where(eq(transactions.id, rawWf.transaction_id)).limit(1);
      const [proj] = await trx.select().from(projects).where(eq(projects.id, tx.projectId)).limit(1);
      const docRows = await trx.select({ docType: documents.docType }).from(documents).where(eq(documents.transactionId, tx.id));
      const availableDocTypes = docRows.map((d) => d.docType as DocType);

      // Load linked changeRequest if applicable
      let hasFinancialImplication = true;
      if (['CANCELLATION', 'UNIT_CHANGE', 'CUSTOMER_CHANGE'].includes(rawWf.workflow_type)) {
        const [cr] = await trx.select().from(changeRequests).where(eq(changeRequests.workflowId, wfId)).limit(1);
        if (cr) hasFinancialImplication = cr.hasFinancialImplication;
      }

      const evalResult = evaluateTransition({
        workflowType: rawWf.workflow_type as WorkflowType,
        workflowStatus: rawWf.status as WorkflowStatus,
        currentStageCode: rawWf.current_stage_code,
        currentVersion: Number(rawWf.version),
        expectedVersion: parsed.data.expectedVersion,
        actionCode: parsed.data.actionCode,
        requestedNextStage: parsed.data.requestedNextStage ?? parsed.data.nextStage,
        sendBackTarget: parsed.data.sendBackTarget,
        remark: parsed.data.remark,
        actorUserId: req.auth!.userId,
        actorRoles: req.auth!.effectiveRoles,
        activeDelegations,
        availableDocTypes,
        stageData: parsed.data.stageData,
        transactionContext: {
          kycCaptured: tx.kycCaptured,
          isDirectSaleDeed: tx.isDirectSaleDeed,
          directSaleDeedRemark: tx.directSaleDeedRemark,
          projectAllowsDirectSaleDeed: proj?.directSaleDeedApplicable ?? false,
          hasFinancialImplication,
        },
        settings,
        customDefinitions,
      });

      if (!evalResult.ok || !evalResult.nextStageCode || !evalResult.nextWorkflowStatus) {
        const httpStatus =
          evalResult.errorCode === 'VERSION_CONFLICT' ? 409 : evalResult.errorCode === 'FORBIDDEN_ROLE' ? 403 : 400;
        return { status: httpStatus, code: evalResult.errorCode ?? 'VALIDATION_FAILED', message: evalResult.message ?? 'Transition rejected.' };
      }

      const currentStageDef = getStageDef(rawWf.workflow_type as WorkflowType, rawWf.current_stage_code, customDefinitions);
      const nextStageDef = getStageDef(rawWf.workflow_type as WorkflowType, evalResult.nextStageCode, customDefinitions);
      const nextRole = nextStageDef ? getEffectiveNominalRole(nextStageDef, settings) : 'CRM';
      const remarkText = (parsed.data.remark ?? '').trim();

      // Persist stage-specific checkpoint data
      if (parsed.data.stageData && Object.keys(parsed.data.stageData).length > 0) {
        await trx
          .insert(workflowStageData)
          .values({
            workflowId: wfId,
            stageCode: rawWf.current_stage_code,
            dataJson: parsed.data.stageData,
            updatedBy: req.auth!.userId,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [workflowStageData.workflowId, workflowStageData.stageCode],
            set: { dataJson: parsed.data.stageData, updatedBy: req.auth!.userId, updatedAt: new Date() },
          });
      }

      // Advance workflow atomically
      const [updatedWf] = await trx
        .update(workflows)
        .set({
          currentStageCode: evalResult.nextStageCode,
          currentNominalRole: nextRole,
          status: evalResult.nextWorkflowStatus,
          stageEnteredAt: new Date(),
          version: Number(rawWf.version) + 1,
          lastSentBackFlag: parsed.data.actionCode === 'SEND_BACK',
          lastRemark: remarkText,
          lastActionSummary: `${parsed.data.actionCode} (${currentStageDef?.name ?? rawWf.current_stage_code})`,
          lastActorUserId: req.auth!.userId,
          completedAt: evalResult.nextWorkflowStatus === 'COMPLETED' ? new Date() : null,
        })
        .where(eq(workflows.id, wfId))
        .returning();

      const stampedEsign = actionRequiresEsign(parsed.data.actionCode) ? actorEsignDataUrl : null;
      const stampedAt = stampedEsign ? new Date() : null;

      // Immutable workflow_actions log (§71)
      await trx.insert(workflowActions).values({
        workflowId: wfId,
        transactionId: tx.id,
        actionCode: parsed.data.actionCode,
        fromStageCode: rawWf.current_stage_code,
        toStageCode: evalResult.nextStageCode,
        nominalRoleCode: evalResult.effectiveNominalRole ?? rawWf.current_nominal_role,
        actualRoleCode: evalResult.actualRole ?? 'CRM',
        actualUserId: req.auth!.userId,
        delegationId: evalResult.delegationId ?? null,
        isActingRole: Boolean(evalResult.isActingRole),
        remark: remarkText,
        esignDataUrl: stampedEsign,
        esignCapturedAt: stampedAt,
        payloadJson: parsed.data.stageData ?? {},
        ipAddress: clientIp(req),
        userAgent: String(req.headers['user-agent'] ?? '').slice(0, 200),
      });

      // Separate explicit approval gate records (§22)
      if (currentStageDef?.approvalGateCode && (parsed.data.actionCode === 'APPROVE' || parsed.data.actionCode === 'SEND_BACK')) {
        await trx.insert(workflowApprovals).values({
          transactionId: tx.id,
          workflowId: wfId,
          approvalGateCode: currentStageDef.approvalGateCode,
          decision: parsed.data.actionCode === 'APPROVE' ? 'APPROVED' : 'SENT_BACK',
          nominalRoleCode: evalResult.effectiveNominalRole ?? currentStageDef.nominalRole,
          actualRoleCode: evalResult.actualRole ?? currentStageDef.nominalRole,
          actualUserId: req.auth!.userId,
          delegationId: evalResult.delegationId ?? null,
          isActingRole: Boolean(evalResult.isActingRole),
          remark: remarkText,
          esignDataUrl: parsed.data.actionCode === 'APPROVE' ? stampedEsign : null,
        });
      }

      // Specific Management Skip Exception record (§54)
      if (parsed.data.actionCode === 'SKIP_BY_EXCEPTION') {
        await trx.insert(exceptionOverrides).values({
          transactionId: tx.id,
          workflowId: wfId,
          stageCode: rawWf.current_stage_code,
          exceptionCode: 'SKIP_INDEX_II_CERTIFIED_COPY',
          grantedByRole: 'MANAGEMENT',
          grantedByUserId: req.auth!.userId,
          reason: remarkText,
        });
      }

      // Immutable Audit Log
      await trx.insert(auditLogs).values({
        entityType: 'WORKFLOW',
        entityId: wfId,
        transactionId: tx.id,
        action: evalResult.isActingRole
          ? `${parsed.data.actionCode}_ACTING_${evalResult.effectiveNominalRole}`
          : parsed.data.actionCode,
        actorUserId: req.auth!.userId,
        actualRoleCode: evalResult.actualRole ?? 'CRM',
        nominalRoleCode: evalResult.effectiveNominalRole ?? '',
        delegationId: evalResult.delegationId ?? null,
        isActingRole: Boolean(evalResult.isActingRole),
        previousStage: rawWf.current_stage_code,
        newStage: evalResult.nextStageCode,
        newValueJson: stampedEsign ? { hasEsign: true, esignCapturedAt: stampedAt?.toISOString() } : null,
        remark: remarkText,
        ipAddress: clientIp(req),
        userAgent: String(req.headers['user-agent'] ?? '').slice(0, 200),
      });

      // ── Side Effects on Terminal Completions ──
      let postScanAlertNeeded = false;
      if (rawWf.workflow_type === 'ALLOCATION' && evalResult.nextWorkflowStatus === 'COMPLETED') {
        // Lock financials immediately after Unit Allocation Management Approval (§19)
        await trx
          .update(transactions)
          .set({ financialLocked: true, financialLockedAt: new Date(), updatedAt: new Date() })
          .where(eq(transactions.id, tx.id));

        if (tx.isDirectSaleDeed) {
          // §26 & §28: Skip ATS permanently and spawn SALE_DEED
          const sdFirst = resolveWorkflowSpec('SALE_DEED', customDefinitions).stages[0];
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: 'ATS',
            status: 'SKIPPED_NOT_APPLICABLE',
            currentStageCode: 'ATS_SKIPPED',
            currentNominalRole: 'CRM',
            skipReason: 'ATS Skipped — Direct Sale Deed Case',
            completedAt: new Date(),
          });
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: 'SALE_DEED',
            status: 'ACTIVE',
            currentStageCode: sdFirst?.code ?? 'SD_INITIATION',
            currentNominalRole: sdFirst?.nominalRole ?? 'CRM',
            lastActionSummary: 'Direct Sale Deed initiated — ATS Not Required',
            lastActorUserId: req.auth!.userId,
          });
        } else {
          // §27: Spawn normal ATS workflow
          const atsFirst = resolveWorkflowSpec('ATS', customDefinitions).stages[0];
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: 'ATS',
            status: 'ACTIVE',
            currentStageCode: atsFirst?.code ?? 'ATS_INITIATION',
            currentNominalRole: atsFirst?.nominalRole ?? 'CRM',
            lastActionSummary: 'Allocation approved — ready to request ATS approval',
            lastActorUserId: req.auth!.userId,
          });
        }
      }

      if (rawWf.workflow_type === 'ATS' && evalResult.nextWorkflowStatus === 'COMPLETED') {
        const existingSd = await trx
          .select({ id: workflows.id })
          .from(workflows)
          .where(and(eq(workflows.transactionId, tx.id), eq(workflows.workflowType, 'SALE_DEED')))
          .limit(1);
        if (existingSd.length === 0) {
          const sdFirst = resolveWorkflowSpec('SALE_DEED', customDefinitions).stages[0];
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: 'SALE_DEED',
            status: 'ACTIVE',
            currentStageCode: sdFirst?.code ?? 'SD_INITIATION',
            currentNominalRole: sdFirst?.nominalRole ?? 'CRM',
            lastActionSummary: 'ATS completed — ready to request Sale Deed approval',
            lastActorUserId: req.auth!.userId,
          });
        }
      }

      if (rawWf.current_stage_code === 'SD_ADMIN_SCAN' && parsed.data.actionCode === 'COMPLETE') {
        postScanAlertNeeded = true;
      }

      // Change request completions (§§58–60)
      if (rawWf.workflow_type === 'CANCELLATION' && evalResult.nextWorkflowStatus === 'COMPLETED') {
        await trx.update(changeRequests).set({ status: 'APPROVED', completedAt: new Date() }).where(eq(changeRequests.workflowId, wfId));
        await trx.update(transactions).set({ isCancelled: true, updatedAt: new Date() }).where(eq(transactions.id, tx.id));
        await trx.update(workflows).set({ status: 'CANCELLED' }).where(and(eq(workflows.transactionId, tx.id), inArray(workflows.status, ['ACTIVE', 'REOPENED'])));
      }
      if (rawWf.workflow_type === 'UNIT_CHANGE' && evalResult.nextWorkflowStatus === 'COMPLETED') {
        const [cr] = await trx.select().from(changeRequests).where(eq(changeRequests.workflowId, wfId)).limit(1);
        await trx.update(changeRequests).set({ status: 'APPROVED', completedAt: new Date() }).where(eq(changeRequests.workflowId, wfId));
        await trx.update(transactions).set({ isSuperseded: true, updatedAt: new Date() }).where(eq(transactions.id, tx.id));
        await trx.update(workflows).set({ status: 'SUPERSEDED' }).where(and(eq(workflows.transactionId, tx.id), inArray(workflows.status, ['ACTIVE', 'REOPENED'])));
        const proposedUnitId = (cr?.proposedDataJson as any)?.newUnitId;
        if (proposedUnitId) {
          const [oldCust] = await trx.select().from(transactionCustomers).where(and(eq(transactionCustomers.transactionId, tx.id), eq(transactionCustomers.isCurrent, true))).limit(1);
          const cntRes = await trx.select({ count: sql<number>`count(*)::int` }).from(transactions);
          const newTxCode = `TXN-${new Date().getUTCFullYear()}-${String(Number(cntRes[0]?.count ?? 0) + 1).padStart(4, '0')}`;
          const [newTx] = await trx.insert(transactions).values({
            txCode: newTxCode,
            projectId: tx.projectId,
            unitId: proposedUnitId,
            parentTransactionId: tx.id,
            assignedCrmUserId: tx.assignedCrmUserId,
            bookingSourceId: tx.bookingSourceId,
            bookedById: tx.bookedById,
            paymentPlanId: tx.paymentPlanId,
            bookingReferenceRemark: `Unit change from ${tx.txCode}: ${cr?.reason ?? ''}`,
            clientConfirmationDate: tx.clientConfirmationDate,
            onboardingDate: new Date().toISOString().slice(0, 10),
            saleDeedValue: tx.saleDeedValue,
            kycCaptured: tx.kycCaptured,
            kycCapturedAt: tx.kycCapturedAt,
            kycCapturedBy: tx.kycCapturedBy,
            isDirectSaleDeed: tx.isDirectSaleDeed,
            directSaleDeedRemark: tx.directSaleDeedRemark,
            financialLocked: false,
            createdBy: req.auth!.userId,
          }).returning();
          if (oldCust) {
            await trx.insert(transactionCustomers).values({
              transactionId: newTx.id, customerName: oldCust.customerName, versionNo: 1, isCurrent: true, createdBy: req.auth!.userId,
            });
          }
          const [oldFin] = await trx.select().from(transactionFinancials).where(eq(transactionFinancials.transactionId, tx.id)).limit(1);
          if (oldFin) {
            await trx.insert(transactionFinancials).values({
              transactionId: newTx.id, basicAmount: oldFin.basicAmount, gstAmount: oldFin.gstAmount,
              runningMaintenance: oldFin.runningMaintenance, maintenanceDeposit: oldFin.maintenanceDeposit,
              stampDuty: oldFin.stampDuty, legalFees: oldFin.legalFees, pngGasCharges: oldFin.pngGasCharges,
              tdsAmount: oldFin.tdsAmount, updatedBy: req.auth!.userId,
            });
          }
          await trx.insert(workflows).values({
            transactionId: newTx.id, workflowType: 'ALLOCATION', status: 'ACTIVE',
            currentStageCode: 'ALLOC_DRAFT', currentNominalRole: 'CRM',
            lastActionSummary: `Created via Unit Change from ${tx.txCode}`, lastActorUserId: req.auth!.userId,
          });
        }
      }
      if (rawWf.workflow_type === 'CUSTOMER_CHANGE' && evalResult.nextWorkflowStatus === 'COMPLETED') {
        const [cr] = await trx.select().from(changeRequests).where(eq(changeRequests.workflowId, wfId)).limit(1);
        await trx.update(changeRequests).set({ status: 'APPROVED', completedAt: new Date() }).where(eq(changeRequests.workflowId, wfId));
        const newCustomerName = String((cr?.proposedDataJson as any)?.newCustomerName ?? '').trim();
        if (newCustomerName) {
          const prevRows = await trx.select().from(transactionCustomers).where(eq(transactionCustomers.transactionId, tx.id));
          await trx
            .update(transactionCustomers)
            .set({ isCurrent: false, effectiveTo: new Date() })
            .where(and(eq(transactionCustomers.transactionId, tx.id), eq(transactionCustomers.isCurrent, true)));
          await trx.insert(transactionCustomers).values({
            transactionId: tx.id,
            customerName: newCustomerName,
            versionNo: prevRows.length + 1,
            isCurrent: true,
            changeRequestId: cr.id,
            createdBy: req.auth!.userId,
          });
        }
      }

      return {
        status: 200,
        txId: tx.id,
        txCode: tx.txCode,
        updatedWf,
        nextStageName: nextStageDef?.name ?? evalResult.nextStageCode,
        nextRole,
        actionCode: parsed.data.actionCode,
        remarkText,
        postScanAlertNeeded,
        isActingRole: evalResult.isActingRole,
      };
    });

    if (outcome.status !== 200) {
      return apiError(res, outcome.status, outcome.code!, outcome.message!);
    }

    // Recompute 5-dim status & derived unit status
    const derived = await recomputeTransactionAndUnitStatus(outcome.txId!);

    // Non-blocking notifications (§97–§98)
    await queueNotification({
      recipientRoles: [outcome.nextRole as RoleCode],
      transactionId: outcome.txId,
      workflowId: wfId,
      eventCode: outcome.actionCode === 'SEND_BACK' ? 'SEND_BACK' : 'TASK_ASSIGNED',
      title: outcome.actionCode === 'SEND_BACK' ? `Sent Back — ${outcome.txCode}` : `Task Pending — ${outcome.txCode}`,
      message: `${outcome.actionCode} → ${outcome.nextStageName}.${outcome.remarkText ? ` Remark: ${outcome.remarkText}` : ''}`,
    });

    // §52 Post-Scan Financial Alert (exact wording required by spec!)
    if (outcome.postScanAlertNeeded) {
      const openEx = await db
        .select()
        .from(financialExceptions)
        .where(and(eq(financialExceptions.transactionId, outcome.txId!), eq(financialExceptions.status, 'OPEN')));
      if (openEx.length > 0) {
        const listStr = openEx
          .map((e) => `${FINANCIAL_COMPONENT_LABELS[e.componentCode as FinancialComponentCode] ?? e.componentCode} (₹${e.pendingAmount})`)
          .join(', ');
        await queueNotification({
          recipientRoles: ['CFO', 'MANAGEMENT', 'CRM'],
          transactionId: outcome.txId,
          workflowId: wfId,
          eventCode: 'POST_SCAN_FINANCIAL_ALERT',
          title: `Unconfirmed Financial Receipts — ${outcome.txCode}`,
          message: `Sale Deed executed/registered and scanned, but the following financial receipts remain unconfirmed: ${listStr}`,
        });
      }
    }

    res.json({
      workflow: outcome.updatedWf,
      statuses: derived?.dims,
      unitStatus: derived?.unitStatus,
    });
  } catch (err) {
    console.error('POST /workflows/:id/transition failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Workflow transition failed.');
  }
});

// ── Super Admin Reopen Completed Workflow (§61) ──────────────────────────────
app.post('/api/v1/workflows/:workflowId/reopen', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) {
    return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can reopen completed workflows.');
  }
  const schema = z.object({ targetStageCode: z.string().min(1), reason: z.string().min(5) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Target stage and mandatory reason (min 5 chars) required.');

  try {
    const [wf] = await db.select().from(workflows).where(eq(workflows.id, req.params.workflowId)).limit(1);
    if (!wf) return apiError(res, 404, 'NOT_FOUND', 'Workflow not found.');
    if (wf.status !== 'COMPLETED') return apiError(res, 400, 'INVALID_STATE', 'Only completed workflows can be reopened.');
    const customDefinitions = await getActiveWorkflowOverrides();
    const targetDef = getStageDef(wf.workflowType as WorkflowType, parsed.data.targetStageCode, customDefinitions);
    if (!targetDef || targetDef.isTerminal) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid target stage.');

    const [updated] = await db
      .update(workflows)
      .set({
        status: 'REOPENED',
        currentStageCode: targetDef.code,
        currentNominalRole: targetDef.nominalRole,
        stageEnteredAt: new Date(),
        version: wf.version + 1,
        lastRemark: parsed.data.reason.trim(),
        lastActionSummary: `Workflow Reopened by Super Admin`,
        lastActorUserId: req.auth!.userId,
      })
      .where(eq(workflows.id, wf.id))
      .returning();

    await appendAuditLog({
      entityType: 'WORKFLOW', entityId: wf.id, transactionId: wf.transactionId,
      action: 'WORKFLOW_REOPENED', actorUserId: req.auth!.userId,
      actualRoleCode: 'SUPER_ADMIN', nominalRoleCode: targetDef.nominalRole,
      previousStage: wf.currentStageCode, newStage: targetDef.code,
      remark: parsed.data.reason.trim(), ipAddress: clientIp(req),
    });

    await queueNotification({
      recipientRoles: ['MANAGEMENT', 'CFO', 'CRM', targetDef.nominalRole],
      transactionId: wf.transactionId, workflowId: wf.id,
      eventCode: 'WORKFLOW_REOPENED',
      title: `Workflow Reopened (${wf.workflowType})`,
      message: `Reopened to "${targetDef.name}". Reason: ${parsed.data.reason.trim()}`,
    });

    await recomputeTransactionAndUnitStatus(wf.transactionId);
    res.json({ workflow: updated });
  } catch (err) {
    console.error('Reopen failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to reopen workflow.');
  }
});

// ── CFO Sale Deed Receipt Verification & Financial Exceptions (§§46–51) ──────
app.post('/api/v1/transactions/:id/financial-verifications', requireAuth, async (req: AuthRequest, res) => {
  if (!requireRoles(req, res, ['CFO', 'MANAGEMENT'], 'Only CFO (or authorized delegate) can verify financial receipts.')) return;
  const schema = z.object({
    workflowId: z.string().uuid(),
    expectedVersion: z.number().int(),
    components: z.array(
      z.object({
        componentCode: z.enum(FINANCIAL_COMPONENTS),
        receiptStatus: z.enum(['RECEIVED', 'PENDING', 'NOT_APPLICABLE']),
        remark: z.string().optional().default(''),
      })
    ).length(8),
    loanCheque: z.object({
      isAvailable: z.boolean(),
      chequeDate: z.string().optional().nullable(),
      bankName: z.string().optional().default(''),
      chequeNumber: z.string().optional().default(''),
      amount: z.union([z.number(), z.string()]).optional().nullable(),
      remark: z.string().optional().default(''),
    }).optional(),
    remark: z.string().optional().default(''),
    esignDataUrl: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'All 8 financial components must be verified.', parsed.error.issues);

  try {
    let actorEsignDataUrl: string | null = null;
    if (parsed.data.esignDataUrl) {
      const checked = validateEsignDataUrl(parsed.data.esignDataUrl);
      if (!checked.valid) return apiError(res, 400, 'ESIGN_INVALID', checked.error);
      actorEsignDataUrl = checked.dataUrl;
      await db
        .update(users)
        .set({ esignDataUrl: checked.dataUrl, esignMimeType: checked.mimeType, esignUpdatedAt: new Date() })
        .where(eq(users.id, req.auth!.userId));
    } else {
      const [me] = await db
        .select({ esignDataUrl: users.esignDataUrl })
        .from(users)
        .where(eq(users.id, req.auth!.userId))
        .limit(1);
      actorEsignDataUrl = me?.esignDataUrl ?? null;
    }
    if (!actorEsignDataUrl) {
      return apiError(
        res,
        400,
        'ESIGN_REQUIRED',
        'Please upload or draw your e-signature before confirming payment checks and moving forward.'
      );
    }

    const [tx] = await db.select().from(transactions).where(eq(transactions.id, req.params.id)).limit(1);
    const [fin] = await db.select().from(transactionFinancials).where(eq(transactionFinancials.transactionId, req.params.id)).limit(1);
    const [wf] = await db.select().from(workflows).where(eq(workflows.id, parsed.data.workflowId)).limit(1);
    if (!tx || !fin || !wf) return apiError(res, 404, 'NOT_FOUND', 'Transaction/workflow not found.');
    if (wf.currentStageCode !== 'SD_CFO_RECEIPT_CHECK') {
      return apiError(res, 409, 'INVALID_STAGE', 'Financial receipt checklist is only completed at CFO Financial Receipt Verification stage.');
    }
    if (wf.version !== parsed.data.expectedVersion) {
      return apiError(res, 409, 'VERSION_CONFLICT', 'Workflow state changed. Please refresh.');
    }

    const finAny = fin as Record<string, unknown>;
    const pendingCreated: Array<{ code: FinancialComponentCode; amount: string }> = [];

    for (const c of parsed.data.components) {
      const colKey = FINANCIAL_FIELD_MAP[c.componentCode];
      const expectedAmount = finAny[colKey] != null ? String(finAny[colKey]) : null;
      await db
        .insert(financialVerifications)
        .values({
          transactionId: tx.id,
          componentCode: c.componentCode,
          expectedAmount,
          receiptStatus: c.receiptStatus,
          verifiedByUserId: req.auth!.userId,
          verifiedNominalRole: 'CFO',
          verifiedActualRole: req.auth!.effectiveRoles[0] ?? 'CFO',
          remark: c.remark.trim(),
          verifiedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [financialVerifications.transactionId, financialVerifications.componentCode],
          set: {
            receiptStatus: c.receiptStatus,
            verifiedByUserId: req.auth!.userId,
            verifiedActualRole: req.auth!.effectiveRoles[0] ?? 'CFO',
            remark: c.remark.trim(),
            verifiedAt: new Date(),
          },
        });

      if (c.receiptStatus === 'PENDING') {
        const amt = expectedAmount ?? '0';
        await db.insert(financialExceptions).values({
          transactionId: tx.id,
          workflowId: wf.id,
          componentCode: c.componentCode,
          pendingAmount: amt,
          status: 'OPEN',
          createdBy: req.auth!.userId,
        });
        pendingCreated.push({ code: c.componentCode, amount: amt });
      }
    }

    if (parsed.data.loanCheque) {
      const lc = parsed.data.loanCheque;
      await db.insert(loanCheques).values({
        transactionId: tx.id,
        isAvailable: lc.isAvailable,
        chequeDate: lc.chequeDate || null,
        bankName: lc.bankName.trim(),
        chequeNumber: lc.chequeNumber.trim(),
        amount: lc.amount != null && lc.amount !== '' ? String(Number(lc.amount)) : null,
        remark: lc.remark.trim(),
        recordedBy: req.auth!.userId,
      });
    }

    // Advance SD workflow forward (§48 — workflow continues even with pending amounts!)
    await db
      .insert(workflowStageData)
      .values({
        workflowId: wf.id,
        stageCode: 'SD_CFO_RECEIPT_CHECK',
        dataJson: {
          completed: true,
          pendingCount: pendingCreated.length,
          statusLabel: pendingCreated.length > 0 ? `CFO Approved — ${pendingCreated.length} Financial Items Pending` : 'CFO Approved — All Receipts Confirmed',
        },
        updatedBy: req.auth!.userId,
      })
      .onConflictDoUpdate({
        target: [workflowStageData.workflowId, workflowStageData.stageCode],
        set: {
          dataJson: { completed: true, pendingCount: pendingCreated.length },
          updatedBy: req.auth!.userId,
          updatedAt: new Date(),
        },
      });

    const [updatedWf] = await db
      .update(workflows)
      .set({
        currentStageCode: 'SD_CUSTOMER_SIGNATURE',
        currentNominalRole: 'CRM',
        stageEnteredAt: new Date(),
        version: wf.version + 1,
        lastRemark: parsed.data.remark.trim(),
        lastActionSummary: pendingCreated.length > 0 ? `CFO Approved — ${pendingCreated.length} Financial Items Pending` : 'CFO Approved — All Receipts Verified',
        lastActorUserId: req.auth!.userId,
      })
      .where(eq(workflows.id, wf.id))
      .returning();

    const esignCapturedAt = new Date();
    await db.insert(workflowActions).values({
      workflowId: wf.id,
      transactionId: tx.id,
      actionCode: 'COMPLETE',
      fromStageCode: 'SD_CFO_RECEIPT_CHECK',
      toStageCode: 'SD_CUSTOMER_SIGNATURE',
      nominalRoleCode: 'CFO',
      actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CFO',
      actualUserId: req.auth!.userId,
      isActingRole: !req.auth!.effectiveRoles.includes('CFO'),
      remark: parsed.data.remark.trim() || (pendingCreated.length > 0 ? `Approved with ${pendingCreated.length} pending receipts.` : 'All receipts confirmed.'),
      esignDataUrl: actorEsignDataUrl,
      esignCapturedAt,
      ipAddress: clientIp(req),
    });

    await appendAuditLog({
      entityType: 'FINANCIAL_VERIFICATION', entityId: tx.id, transactionId: tx.id,
      action: pendingCreated.length > 0 ? 'CFO_APPROVED_WITH_EXCEPTIONS' : 'CFO_APPROVED_ALL_RECEIVED',
      actorUserId: req.auth!.userId, actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CFO', nominalRoleCode: 'CFO',
      previousStage: 'SD_CFO_RECEIPT_CHECK', newStage: 'SD_CUSTOMER_SIGNATURE',
      newValueJson: { pendingComponents: pendingCreated, hasEsign: true, esignCapturedAt: esignCapturedAt.toISOString() },
      remark: parsed.data.remark.trim(), ipAddress: clientIp(req),
    });

    // §51 Immediate notification listing exact pending components
    if (pendingCreated.length > 0) {
      const listStr = pendingCreated
        .map((p) => `${FINANCIAL_COMPONENT_LABELS[p.code]} (₹${p.amount})`)
        .join(', ');
      await queueNotification({
        recipientRoles: ['CFO', 'MANAGEMENT', 'CRM'],
        transactionId: tx.id, workflowId: wf.id,
        eventCode: 'FINANCIAL_EXCEPTION_CREATED',
        title: `Financial Exception — ${tx.txCode} (${pendingCreated.length} Pending)`,
        message: `CFO approved Sale Deed with pending receipts: ${listStr}`,
      });
    }

    const derived = await recomputeTransactionAndUnitStatus(tx.id);
    res.json({ workflow: updatedWf, pendingCreated, statuses: derived?.dims, unitStatus: derived?.unitStatus });
  } catch (err) {
    console.error('Financial verification failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to record CFO verification.');
  }
});

// Resolve individual Financial Exception later (§50)
app.post('/api/v1/transactions/:id/financial-exceptions/:exId/resolve', requireAuth, async (req: AuthRequest, res) => {
  if (!requireRoles(req, res, ['CFO', 'MANAGEMENT'], 'Only CFO can confirm pending receipt closure.')) return;
  const remark = String(req.body?.remark ?? '').trim();
  try {
    const [ex] = await db
      .select()
      .from(financialExceptions)
      .where(and(eq(financialExceptions.id, req.params.exId), eq(financialExceptions.transactionId, req.params.id)))
      .limit(1);
    if (!ex) return apiError(res, 404, 'NOT_FOUND', 'Financial exception not found.');
    if (ex.status === 'RESOLVED') return apiError(res, 409, 'ALREADY_RESOLVED', 'Exception already resolved.');

    await db
      .update(financialExceptions)
      .set({ status: 'RESOLVED', resolvedBy: req.auth!.userId, resolvedAt: new Date(), resolutionRemark: remark })
      .where(eq(financialExceptions.id, ex.id));

    await db
      .update(financialVerifications)
      .set({ receiptStatus: 'RECEIVED', verifiedByUserId: req.auth!.userId, verifiedAt: new Date(), remark: remark || 'Receipt confirmed later.' })
      .where(and(eq(financialVerifications.transactionId, ex.transactionId), eq(financialVerifications.componentCode, ex.componentCode)));

    await appendAuditLog({
      entityType: 'FINANCIAL_EXCEPTION', entityId: ex.id, transactionId: ex.transactionId,
      action: 'RESOLVE_FINANCIAL_EXCEPTION', actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CFO', nominalRoleCode: 'CFO',
      oldValueJson: { status: 'OPEN', component: ex.componentCode },
      newValueJson: { status: 'RESOLVED', component: ex.componentCode },
      remark, ipAddress: clientIp(req),
    });

    const derived = await recomputeTransactionAndUnitStatus(ex.transactionId);
    res.json({ ok: true, statuses: derived?.dims, unitStatus: derived?.unitStatus });
  } catch (err) {
    console.error('Resolve exception failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to resolve financial exception.');
  }
});

// Super Admin Locked Financial Amount Override (§20)
app.patch('/api/v1/transactions/:id/financials/override', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) {
    return apiError(res, 403, 'FINANCIAL_LOCKED', 'Locked financial amounts can ONLY be changed by Super Admin.');
  }
  const schema = z.object({
    changes: z.array(
      z.object({
        field: z.enum([
          'basicAmount', 'gstAmount', 'runningMaintenance', 'maintenanceDeposit',
          'stampDuty', 'legalFees', 'pngGasCharges', 'tdsAmount',
        ]),
        newValue: z.union([z.number(), z.string()]),
      })
    ).min(1),
    reason: z.string().min(5),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Provide at least one financial change and a mandatory reason (min 5 chars).');

  try {
    const [tx] = await db.select().from(transactions).where(eq(transactions.id, req.params.id)).limit(1);
    const [fin] = await db.select().from(transactionFinancials).where(eq(transactionFinancials.transactionId, req.params.id)).limit(1);
    if (!tx || !fin) return apiError(res, 404, 'NOT_FOUND', 'Transaction financials not found.');

    const updates: Record<string, string> = {};
    const summaryLines: string[] = [];
    for (const ch of parsed.data.changes) {
      const oldVal = Number((fin as any)[ch.field] ?? 0);
      const newVal = Number(ch.newValue);
      if (!Number.isFinite(newVal) || newVal < 0) {
        return apiError(res, 400, 'VALIDATION_FAILED', `Invalid amount for ${ch.field}.`);
      }
      const diff = newVal - oldVal;
      updates[ch.field] = String(newVal);
      summaryLines.push(`${ch.field}: ₹${oldVal} → ₹${newVal} (diff ₹${diff >= 0 ? '+' : ''}${diff})`);

      await db.insert(financialChangeLogs).values({
        transactionId: tx.id,
        fieldName: ch.field,
        oldValue: String(oldVal),
        newValue: String(newVal),
        difference: String(diff),
        reason: parsed.data.reason.trim(),
        changedByUserId: req.auth!.userId,
      });

      await appendAuditLog({
        entityType: 'FINANCIAL_DETAILS', entityId: fin.id, transactionId: tx.id,
        action: 'SUPER_ADMIN_FINANCIAL_CHANGE', actorUserId: req.auth!.userId,
        actualRoleCode: 'SUPER_ADMIN',
        oldValueJson: { [ch.field]: oldVal }, newValueJson: { [ch.field]: newVal, difference: diff },
        remark: parsed.data.reason.trim(), ipAddress: clientIp(req),
      });
    }

    await db
      .update(transactionFinancials)
      .set({ ...updates, updatedBy: req.auth!.userId, updatedAt: new Date() })
      .where(eq(transactionFinancials.transactionId, tx.id));

    // §20 Mandatory immediate notification to CFO and Management
    await queueNotification({
      recipientRoles: ['CFO', 'MANAGEMENT'],
      transactionId: tx.id,
      eventCode: 'SUPER_ADMIN_FINANCIAL_CHANGE',
      title: `Locked Financial Amount Changed — ${tx.txCode}`,
      message: `${req.auth!.name} updated locked amounts on ${tx.txCode}: ${summaryLines.join('; ')}. Reason: ${parsed.data.reason.trim()}`,
    });

    res.json({ ok: true, changesApplied: summaryLines });
  } catch (err) {
    console.error('Financial override failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to override financial amounts.');
  }
});

// ── Versioned Document Upload (Google Drive Ref + §99 Failure Gate) ──────────
app.post('/api/v1/transactions/:id/documents', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
  try {
    const settings = await getSystemSettings();
    // §99 Mandatory Google Drive failure behavior — do NOT silently continue
    if (settings.simulateDriveFailure) {
      return apiError(res, 502, 'DRIVE_UPLOAD_FAILED', 'Google Drive storage is temporarily unavailable. Scan/document was NOT saved — please retry.');
    }

    const file = req.file;
    if (!file) return apiError(res, 400, 'VALIDATION_FAILED', 'No file uploaded.');

    const docType = String(req.body?.docType ?? '') as DocType;
    if (!(DOC_TYPES as readonly string[]).includes(docType)) {
      return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid document type.');
    }

    const [tx] = await db.select().from(transactions).where(eq(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, 'NOT_FOUND', 'Transaction not found.');
    const [proj] = await db.select().from(projects).where(eq(projects.id, tx.projectId)).limit(1);
    const [unit] = await db.select().from(units).where(eq(units.id, tx.unitId)).limit(1);

    const existingDocs = await db
      .select()
      .from(documents)
      .where(and(eq(documents.transactionId, tx.id), eq(documents.docType, docType)))
      .limit(1);

    let docRow = existingDocs[0];
    const replaceReason = String(req.body?.replaceReason ?? '').trim();
    if (docRow && !replaceReason) {
      return apiError(res, 400, 'VALIDATION_FAILED', 'A mandatory reason is required when uploading a replacement document version.');
    }

    const nextVersion = docRow ? docRow.currentVersionNo + 1 : 1;
    const wfFolderType =
      docType === 'CCF' ? 'ALLOCATION'
        : docType.startsWith('ATS_') || docType === 'REGISTERED_ATS_SCAN' ? 'ATS'
        : docType === 'LOAN_CHEQUE_PHOTO' ? 'FINANCIAL'
        : docType === 'CHANGE_SUPPORT_DOC' ? 'CHANGE_REQUESTS'
        : 'SALE_DEED';

    const driveFolderPath = buildDriveFolderPath({
      projectCode: proj?.code ?? 'PRJ',
      projectName: proj?.name ?? 'Project',
      unitNumber: unit?.unitNumber ?? 'UNIT',
      txCode: tx.txCode,
      workflowType: wfFolderType,
    });

    const storedFilename = buildVersionedFilename({
      projectCode: proj?.code ?? 'PRJ',
      unitNumber: unit?.unitNumber ?? 'UNIT',
      txCode: tx.txCode,
      docType,
      versionNo: nextVersion,
      originalFilename: file.originalname,
    });

    let storedPath: string;
    if (IS_VERCEL) {
      // Serverless filesystems are read-only/ephemeral; persist uploaded bytes inline in Postgres.
      storedPath = `inline:${file.buffer.toString('base64')}`;
    } else {
      const targetDir = path.join(UPLOAD_DIR, tx.txCode);
      fs.mkdirSync(targetDir, { recursive: true });
      const fullPath = path.join(targetDir, storedFilename);
      fs.writeFileSync(fullPath, file.buffer);
      storedPath = fullPath;
    }

    const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const driveFileId = `drv_${crypto.randomBytes(6).toString('hex')}_v${String(nextVersion).padStart(2, '0')}`;

    if (!docRow) {
      [docRow] = await db
        .insert(documents)
        .values({
          transactionId: tx.id,
          workflowId: req.body?.workflowId || null,
          docType,
          currentVersionNo: 0,
        })
        .returning();
    }

    const [versionRow] = await db
      .insert(documentVersions)
      .values({
        documentId: docRow.id,
        transactionId: tx.id,
        versionNo: nextVersion,
        originalFilename: file.originalname,
        storedFilename,
        storagePath: storedPath,
        mimeType: file.mimetype,
        fileSizeBytes: file.size,
        sha256Hash,
        driveFileId,
        driveFolderPath,
        driveWebViewLink: '',
        replaceReason: nextVersion === 1 ? 'Initial upload' : replaceReason,
        uploadedByUserId: req.auth!.userId,
      })
      .returning();

    await db
      .update(documents)
      .set({ currentVersionNo: nextVersion, currentVersionId: versionRow.id })
      .where(eq(documents.id, docRow.id));

    await appendAuditLog({
      entityType: 'DOCUMENT', entityId: docRow.id, transactionId: tx.id,
      action: nextVersion === 1 ? 'DOCUMENT_UPLOADED' : 'DOCUMENT_VERSION_REPLACED',
      actorUserId: req.auth!.userId, actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CRM',
      documentId: docRow.id, documentVersionNo: nextVersion,
      newValueJson: { driveFileId, storedFilename, driveFolderPath, sha256Hash },
      remark: replaceReason || 'Initial upload', ipAddress: clientIp(req),
    });

    const safeVersion = storedPath.startsWith('inline:')
      ? { ...versionRow, storagePath: 'db://inline' }
      : versionRow;
    res.status(201).json({ document: { ...docRow, currentVersionNo: nextVersion }, version: safeVersion });
  } catch (err) {
    console.error('Document upload failed:', err);
    apiError(res, 502, 'DRIVE_UPLOAD_FAILED', 'Failed to persist uploaded document. Please retry.');
  }
});

app.get('/api/v1/documents/:versionId/download', requireAuth, async (req, res) => {
  const [ver] = await db.select().from(documentVersions).where(eq(documentVersions.id, req.params.versionId)).limit(1);
  if (!ver) return apiError(res, 404, 'NOT_FOUND', 'Document version not found.');
  if (ver.storagePath.startsWith('inline:')) {
    const fileBytes = Buffer.from(ver.storagePath.slice('inline:'.length), 'base64');
    res.setHeader('Content-Type', ver.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${ver.storedFilename}"`);
    return res.send(fileBytes);
  }
  if (ver.storagePath.startsWith('seed://') || !fs.existsSync(ver.storagePath)) {
    return res.status(200).setHeader('Content-Type', 'text/plain').send(
      `DeedFlow Archived Document Reference\nFilename: ${ver.storedFilename}\nDrive File ID: ${ver.driveFileId}\nFolder: ${ver.driveFolderPath}\nVersion: v${ver.versionNo}\n`
    );
  }
  res.setHeader('Content-Type', ver.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${ver.storedFilename}"`);
  fs.createReadStream(ver.storagePath).pipe(res);
});

// ── Physical Document Custody (§§34–35, §72) ─────────────────────────────────
app.post('/api/v1/transactions/:id/custody-movements', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    workflowId: z.string().uuid().optional().nullable(),
    documentLabel: z.string().min(2),
    toHolderType: z.enum(PHYSICAL_HOLDER_TYPES),
    toHolderUserId: z.string().uuid().optional().nullable(),
    remark: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid custody movement.');

  try {
    const [tx] = await db.select().from(transactions).where(eq(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, 'NOT_FOUND', 'Transaction not found.');

    const [log] = await db
      .insert(physicalCustodyLogs)
      .values({
        transactionId: tx.id,
        workflowId: parsed.data.workflowId ?? null,
        documentLabel: parsed.data.documentLabel.trim(),
        fromHolderType: tx.currentPhysicalHolderType,
        fromHolderUserId: tx.currentPhysicalHolderUserId,
        toHolderType: parsed.data.toHolderType,
        toHolderUserId: parsed.data.toHolderUserId ?? null,
        remark: parsed.data.remark.trim(),
        recordedByUserId: req.auth!.userId,
      })
      .returning();

    await db
      .update(transactions)
      .set({
        currentPhysicalHolderType: parsed.data.toHolderType,
        currentPhysicalHolderUserId: parsed.data.toHolderUserId ?? null,
        currentPhysicalDocLabel: parsed.data.documentLabel.trim(),
        currentPhysicalSince: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(transactions.id, tx.id));

    await appendAuditLog({
      entityType: 'PHYSICAL_CUSTODY', entityId: log.id, transactionId: tx.id,
      action: 'PHYSICAL_CUSTODY_MOVED', actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CRM',
      oldValueJson: { holder: tx.currentPhysicalHolderType },
      newValueJson: { holder: parsed.data.toHolderType, documentLabel: parsed.data.documentLabel },
      remark: parsed.data.remark.trim(), ipAddress: clientIp(req),
    });

    res.status(201).json({ movement: log });
  } catch (err) {
    console.error('Custody log failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to record physical custody movement.');
  }
});

// ── Internal Comments & @Mentions (§§68–69) ──────────────────────────────────
app.post('/api/v1/transactions/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  const body = String(req.body?.body ?? '').trim();
  if (!body) return apiError(res, 400, 'VALIDATION_FAILED', 'Comment cannot be empty.');
  try {
    const [tx] = await db.select().from(transactions).where(eq(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, 'NOT_FOUND', 'Transaction not found.');

    const [c] = await db
      .insert(comments)
      .values({
        transactionId: tx.id,
        workflowId: req.body?.workflowId || null,
        body,
        authorUserId: req.auth!.userId,
      })
      .returning();

    const mentionedRoles: RoleCode[] = [];
    for (const rc of ROLE_CODES) {
      const token = `@${rc}`;
      const shortToken = rc === 'LEGAL_MANAGER' ? '@LegalManager' : rc === 'LEGAL_EXECUTIVE' ? '@LegalExec' : rc === 'ADMIN_EXECUTIVE' ? '@Admin' : `@${rc}`;
      if (body.toUpperCase().includes(token) || body.toLowerCase().includes(shortToken.toLowerCase())) {
        mentionedRoles.push(rc);
        await db.insert(commentMentions).values({ commentId: c.id, mentionedRoleCode: rc });
      }
    }

    if (mentionedRoles.length > 0) {
      await queueNotification({
        recipientRoles: mentionedRoles,
        transactionId: tx.id,
        eventCode: 'COMMENT_MENTION',
        title: `Mentioned on ${tx.txCode}`,
        message: `${req.auth!.name}: "${body.slice(0, 140)}"`,
      });
    }

    res.status(201).json({ comment: { ...c, authorName: req.auth!.name }, mentionedRoles });
  } catch (err) {
    console.error('Comment failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to post comment.');
  }
});

// ── Controlled Change Requests: Cancellation, Unit Change, Customer Change ───
app.post('/api/v1/transactions/:id/change-requests', requireAuth, async (req: AuthRequest, res) => {
  if (!requireRoles(req, res, ['CRM', 'SUPER_ADMIN'], 'Only CRM can raise change/cancellation requests.')) return;
  const schema = z.object({
    requestType: z.enum(['CANCELLATION', 'UNIT_CHANGE', 'CUSTOMER_CHANGE']),
    reason: z.string().min(5),
    hasFinancialImplication: z.boolean().default(false),
    financialImpactText: z.string().optional().default(''),
    newUnitId: z.string().uuid().optional(),
    newCustomerName: z.string().min(2).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid change request payload.');

  try {
    const [tx] = await db.select().from(transactions).where(eq(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, 'NOT_FOUND', 'Transaction not found.');
    const [oldCust] = await db.select().from(transactionCustomers).where(and(eq(transactionCustomers.transactionId, tx.id), eq(transactionCustomers.isCurrent, true))).limit(1);

    const customDefinitions = await getActiveWorkflowOverrides();
    const def = resolveWorkflowSpec(parsed.data.requestType, customDefinitions);
    const firstStage = getStageDef(parsed.data.requestType, def.initialStage, customDefinitions)!;

    const [wf] = await db
      .insert(workflows)
      .values({
        transactionId: tx.id,
        workflowType: parsed.data.requestType,
        status: 'ACTIVE',
        currentStageCode: firstStage.code,
        currentNominalRole: firstStage.nominalRole,
        lastRemark: parsed.data.reason.trim(),
        lastActionSummary: `${parsed.data.requestType} request submitted`,
        lastActorUserId: req.auth!.userId,
      })
      .returning();

    const [cr] = await db
      .insert(changeRequests)
      .values({
        transactionId: tx.id,
        requestType: parsed.data.requestType,
        workflowId: wf.id,
        status: 'PENDING',
        requestDate: new Date().toISOString().slice(0, 10),
        reason: parsed.data.reason.trim(),
        hasFinancialImplication: parsed.data.hasFinancialImplication,
        financialImpactText: parsed.data.financialImpactText.trim(),
        oldSnapshotJson: { unitId: tx.unitId, customerName: oldCust?.customerName ?? '' },
        proposedDataJson: {
          newUnitId: parsed.data.newUnitId ?? null,
          newCustomerName: parsed.data.newCustomerName?.trim() ?? null,
        },
        createdBy: req.auth!.userId,
      })
      .returning();

    await appendAuditLog({
      entityType: 'CHANGE_REQUEST', entityId: cr.id, transactionId: tx.id,
      action: `CREATE_${parsed.data.requestType}`, actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.effectiveRoles[0] ?? 'CRM',
      newStage: firstStage.code, remark: parsed.data.reason.trim(), ipAddress: clientIp(req),
    });

    await queueNotification({
      recipientRoles: [firstStage.nominalRole, 'MANAGEMENT'],
      transactionId: tx.id, workflowId: wf.id,
      eventCode: `${parsed.data.requestType}_EVENT`,
      title: `${def.label} — ${tx.txCode}`,
      message: `Reason: ${parsed.data.reason.trim()}`,
    });

    res.status(201).json({ changeRequest: cr, workflow: wf });
  } catch (err) {
    console.error('Change request failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to create change request.');
  }
});

// ── Tasks (§86 My Tasks & §87 Pending With Others) ───────────────────────────
app.get('/api/v1/tasks/my', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const [list, settings, activeDelegations, customDefinitions] = await Promise.all([
      loadTransactionEnrichedList(),
      getSystemSettings(),
      getActiveDelegationsForUser(req.auth!.userId),
      getActiveWorkflowOverrides(),
    ]);
    const myRoles = req.auth!.effectiveRoles;

    const myTasks = list.filter((t) => {
      if (!t.activeWorkflow) return false;
      const stage = getStageDef(t.activeWorkflow.workflowType as WorkflowType, t.activeWorkflow.currentStageCode, customDefinitions);
      if (!stage) return false;
      const effectiveNominal = getEffectiveNominalRole(stage, settings);
      if (myRoles.includes(effectiveNominal)) return true;
      if (stage.standingActingRoles.some((r) => myRoles.includes(r))) return true;
      if (stage.allowDelegation && activeDelegations.some((d) => d.nominalRoleCode === effectiveNominal && d.isActive && !d.revokedAt)) {
        return true;
      }
      return false;
    });

    const pendingWithOthers = list.filter(
      (t) => t.activeWorkflow && !myTasks.some((m) => m.id === t.id)
    );

    res.json({ myTasks, pendingWithOthers });
  } catch (err) {
    console.error('GET /tasks/my failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to load tasks.');
  }
});

// ── Workflow Flows & Reusable Templates (Admin / Super Admin / Designated Roles) ──
const stageDefinitionSchema = z.object({
  code: z.string().min(2).max(64),
  name: z.string().min(1).max(120),
  sequenceOrder: z.number().int().min(1),
  nominalRole: z.enum(ROLE_CODES),
  standingActingRoles: z.array(z.enum(ROLE_CODES)).default([]),
  allowDelegation: z.boolean().default(false),
  delegationTargets: z.array(z.enum(ROLE_CODES)).default([]),
  requiredDocTypes: z.array(z.enum(DOC_TYPES)).default([]),
  approvalGateCode: z.string().optional(),
  isTerminal: z.boolean().optional(),
  isSkippableByException: z.boolean().optional(),
  skipExceptionCode: z.literal('SKIP_INDEX_II_CERTIFIED_COPY').optional(),
  configurableRoleKey: z.literal('sroEntryRole').optional(),
  nextStageOnForward: z.string().optional(),
  forwardActionCode: z.string().optional(),
  sendBackTargets: z.array(z.string()).default([]),
  actionLabel: z.string().max(120).optional(),
});

async function requireWorkflowBuilderAccess(req: AuthRequest, res: Response): Promise<boolean> {
  const settings = await getSystemSettings();
  const allowed = canEditWorkflowFlows(
    req.auth!.effectiveRoles,
    req.auth!.isSuperAdmin,
    settings.workflowBuilderRoles
  );
  if (!allowed) {
    apiError(
      res,
      403,
      'FORBIDDEN_ROLE',
      'Only Super Admin, Admin Executive, or roles designated by Super Admin may modify workflow flows or templates.'
    );
    return false;
  }
  return true;
}

app.get('/api/v1/workflow-flows', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const [settings, activeOverrides, tplRows, userRows] = await Promise.all([
      getSystemSettings(),
      getActiveWorkflowOverrides(),
      db.select().from(workflowTemplates).where(eq(workflowTemplates.isArchived, false)).orderBy(desc(workflowTemplates.updatedAt)),
      db.select({ id: users.id, name: users.name }).from(users),
    ]);
    const uMap = new Map(userRows.map((u) => [u.id, u.name]));
    const activeFlows = {} as Record<WorkflowType, ReturnType<typeof resolveWorkflowSpec>>;
    for (const wt of WORKFLOW_TYPES) {
      activeFlows[wt] = resolveWorkflowSpec(wt, activeOverrides);
    }

    const canManage = canEditWorkflowFlows(
      req.auth!.effectiveRoles,
      req.auth!.isSuperAdmin,
      settings.workflowBuilderRoles
    );
    if (!canManage) {
      return apiError(
        res,
        403,
        'FORBIDDEN_ROLE',
        'You do not have permission to open the workflow flow designer.'
      );
    }

    res.json({
      defaults: WORKFLOW_DEFINITIONS,
      activeFlows,
      overriddenTypes: Object.keys(activeOverrides),
      requiredMgmtGates: REQUIRED_MGMT_GATES,
      templates: tplRows.map((t) => ({
        ...t,
        createdByName: t.createdBy ? uMap.get(t.createdBy) ?? '—' : 'System',
        updatedByName: t.updatedBy ? uMap.get(t.updatedBy) ?? '—' : 'System',
      })),
      designatedRoles: settings.workflowBuilderRoles,
      canManageWorkflows: canManage,
      canManageDesignations: req.auth!.isSuperAdmin,
    });
  } catch (err) {
    console.error('GET /workflow-flows failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to load workflow flows.');
  }
});

app.put('/api/v1/workflow-flows/designated-roles', requireAuth, async (req: AuthRequest, res) => {
  if (!req.auth!.isSuperAdmin) {
    return apiError(res, 403, 'FORBIDDEN_ROLE', 'Only Super Admin can designate roles allowed to edit workflow flows.');
  }
  const parsed = z.object({ designatedRoles: z.array(z.enum(ROLE_CODES)) }).safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid role list.');

  try {
    const cleaned = Array.from(new Set(parsed.data.designatedRoles.filter((r) => r !== 'SUPER_ADMIN' && r !== 'ADMIN_EXECUTIVE')));
    const current = await getSystemSettings();
    const merged = { ...current, workflowBuilderRoles: cleaned };
    await db
      .insert(systemSettings)
      .values({ key: 'workflow_config', valueJson: merged, updatedBy: req.auth!.userId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { valueJson: merged, updatedBy: req.auth!.userId, updatedAt: new Date() },
      });

    await appendAuditLog({
      entityType: 'SYSTEM_SETTINGS',
      entityId: 'workflow_builder_roles',
      action: 'UPDATE_WORKFLOW_BUILDER_ROLES',
      actorUserId: req.auth!.userId,
      actualRoleCode: 'SUPER_ADMIN',
      oldValueJson: { workflowBuilderRoles: current.workflowBuilderRoles },
      newValueJson: { workflowBuilderRoles: cleaned },
      remark: `Updated designated workflow builder roles: ${cleaned.join(', ') || '(none)'}`,
      ipAddress: clientIp(req),
    });

    invalidateSettingsCache();
    res.json({ designatedRoles: cleaned });
  } catch (err) {
    console.error('PUT /workflow-flows/designated-roles failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update designated roles.');
  }
});

app.put('/api/v1/workflow-flows/:workflowType', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireWorkflowBuilderAccess(req, res))) return;
  const wt = req.params.workflowType as WorkflowType;
  if (!WORKFLOW_TYPES.includes(wt)) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid workflow type.');

  const parsed = z.object({
    stages: z.array(stageDefinitionSchema).min(2),
    note: z.string().max(300).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid stage configuration.', parsed.error.issues);
  }

  const normalizedStages = parsed.data.stages.map((s, idx) => ({
    ...s,
    sequenceOrder: idx + 1,
    code: s.code.trim().toUpperCase(),
    name: s.name.trim(),
    actionLabel: s.actionLabel?.trim() || undefined,
    approvalGateCode: s.approvalGateCode?.trim() || undefined,
    nextStageOnForward: s.isTerminal ? undefined : s.nextStageOnForward?.trim() || undefined,
    forwardActionCode: s.isTerminal ? undefined : s.forwardActionCode?.trim().toUpperCase() || undefined,
  })) as StageDefinition[];

  const validation = validateWorkflowFlowConfig(wt, normalizedStages);
  if (!validation.valid) {
    return apiError(res, 400, 'VALIDATION_FAILED', validation.errors.join(' '), validation.errors);
  }

  try {
    const actorRole = req.auth!.isSuperAdmin ? 'SUPER_ADMIN' : (req.auth!.effectiveRoles[0] ?? 'ADMIN_EXECUTIVE');
    const saved = await db.transaction(async (trx) => {
      // Deactivate any previous live flow for this type (keep history intact — §94)
      await trx
        .update(workflowTemplates)
        .set({ isActiveFlow: false, updatedAt: new Date() })
        .where(and(eq(workflowTemplates.workflowType, wt), eq(workflowTemplates.isActiveFlow, true)));

      const [existingActive] = await trx
        .select()
        .from(workflowTemplates)
        .where(and(eq(workflowTemplates.workflowType, wt), eq(workflowTemplates.isArchived, false), eq(workflowTemplates.name, `${WORKFLOW_DEFINITIONS[wt].label} — Live Flow`)))
        .limit(1);

      if (existingActive) {
        const [updated] = await trx
          .update(workflowTemplates)
          .set({
            stagesJson: normalizedStages as unknown as Record<string, unknown>[],
            versionNo: existingActive.versionNo + 1,
            isActiveFlow: true,
            description: parsed.data.note?.trim() || existingActive.description,
            updatedBy: req.auth!.userId,
            updatedAt: new Date(),
          })
          .where(eq(workflowTemplates.id, existingActive.id))
          .returning();
        return updated;
      }

      const [created] = await trx
        .insert(workflowTemplates)
        .values({
          name: `${WORKFLOW_DEFINITIONS[wt].label} — Live Flow`,
          description: parsed.data.note?.trim() || `Customized live workflow published on ${new Date().toISOString().slice(0, 10)}`,
          workflowType: wt,
          stagesJson: normalizedStages as unknown as Record<string, unknown>[],
          versionNo: 1,
          isActiveFlow: true,
          isSystemDefault: false,
          isArchived: false,
          createdBy: req.auth!.userId,
          updatedBy: req.auth!.userId,
        })
        .returning();
      return created;
    });

    await appendAuditLog({
      entityType: 'WORKFLOW_TEMPLATE',
      entityId: saved.id,
      action: 'UPDATE_WORKFLOW_FLOW',
      actorUserId: req.auth!.userId,
      actualRoleCode: actorRole,
      newValueJson: { workflowType: wt, versionNo: saved.versionNo, stageCount: normalizedStages.length },
      remark: parsed.data.note?.trim() || `Published live ${wt} flow (${normalizedStages.length} stages)`,
      ipAddress: clientIp(req),
    });

    invalidateWorkflowOverridesCache();
    res.json({ template: saved, activeFlow: resolveWorkflowSpec(wt, { [wt]: normalizedStages }) });
  } catch (err) {
    console.error('PUT /workflow-flows/:type failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to publish workflow flow.');
  }
});

app.post('/api/v1/workflow-flows/:workflowType/reset', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireWorkflowBuilderAccess(req, res))) return;
  const wt = req.params.workflowType as WorkflowType;
  if (!WORKFLOW_TYPES.includes(wt)) return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid workflow type.');

  try {
    await db
      .update(workflowTemplates)
      .set({ isActiveFlow: false, updatedBy: req.auth!.userId, updatedAt: new Date() })
      .where(and(eq(workflowTemplates.workflowType, wt), eq(workflowTemplates.isActiveFlow, true)));

    await appendAuditLog({
      entityType: 'WORKFLOW_TEMPLATE',
      entityId: wt,
      action: 'RESET_WORKFLOW_FLOW',
      actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.isSuperAdmin ? 'SUPER_ADMIN' : (req.auth!.effectiveRoles[0] ?? 'ADMIN_EXECUTIVE'),
      remark: `Reset ${wt} flow back to Spec v1.2 default`,
      ipAddress: clientIp(req),
    });

    invalidateWorkflowOverridesCache();
    res.json({ ok: true, activeFlow: WORKFLOW_DEFINITIONS[wt] });
  } catch (err) {
    console.error('POST /workflow-flows/:type/reset failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to reset workflow flow.');
  }
});

app.post('/api/v1/workflow-templates', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireWorkflowBuilderAccess(req, res))) return;
  const parsed = z.object({
    name: z.string().min(2).max(100),
    description: z.string().max(400).optional().default(''),
    workflowType: z.enum(WORKFLOW_TYPES),
    stages: z.array(stageDefinitionSchema).min(2),
    applyImmediately: z.boolean().optional().default(false),
  }).safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid template payload.', parsed.error.issues);
  }

  const normalizedStages = parsed.data.stages.map((s, idx) => ({
    ...s,
    sequenceOrder: idx + 1,
    code: s.code.trim().toUpperCase(),
    name: s.name.trim(),
    actionLabel: s.actionLabel?.trim() || undefined,
    approvalGateCode: s.approvalGateCode?.trim() || undefined,
    nextStageOnForward: s.isTerminal ? undefined : s.nextStageOnForward?.trim() || undefined,
    forwardActionCode: s.isTerminal ? undefined : s.forwardActionCode?.trim().toUpperCase() || undefined,
  })) as StageDefinition[];

  const validation = validateWorkflowFlowConfig(parsed.data.workflowType, normalizedStages);
  if (!validation.valid) {
    return apiError(res, 400, 'VALIDATION_FAILED', validation.errors.join(' '), validation.errors);
  }

  try {
    const created = await db.transaction(async (trx) => {
      if (parsed.data.applyImmediately) {
        await trx
          .update(workflowTemplates)
          .set({ isActiveFlow: false, updatedAt: new Date() })
          .where(and(eq(workflowTemplates.workflowType, parsed.data.workflowType), eq(workflowTemplates.isActiveFlow, true)));
      }
      const [row] = await trx
        .insert(workflowTemplates)
        .values({
          name: parsed.data.name.trim(),
          description: parsed.data.description.trim(),
          workflowType: parsed.data.workflowType,
          stagesJson: normalizedStages as unknown as Record<string, unknown>[],
          versionNo: 1,
          isActiveFlow: parsed.data.applyImmediately,
          isSystemDefault: false,
          isArchived: false,
          createdBy: req.auth!.userId,
          updatedBy: req.auth!.userId,
        })
        .returning();
      return row;
    });

    await appendAuditLog({
      entityType: 'WORKFLOW_TEMPLATE',
      entityId: created.id,
      action: 'SAVE_WORKFLOW_TEMPLATE',
      actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.isSuperAdmin ? 'SUPER_ADMIN' : (req.auth!.effectiveRoles[0] ?? 'ADMIN_EXECUTIVE'),
      newValueJson: {
        name: created.name,
        workflowType: created.workflowType,
        appliedLive: parsed.data.applyImmediately,
        stageCount: normalizedStages.length,
      },
      remark: `Saved workflow template "${created.name}"${parsed.data.applyImmediately ? ' and applied live' : ''}`,
      ipAddress: clientIp(req),
    });

    if (parsed.data.applyImmediately) invalidateWorkflowOverridesCache();
    res.status(201).json({ template: created });
  } catch (err) {
    console.error('POST /workflow-templates failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to save workflow template.');
  }
});

app.put('/api/v1/workflow-templates/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireWorkflowBuilderAccess(req, res))) return;
  const parsed = z.object({
    name: z.string().min(2).max(100),
    description: z.string().max(400).optional(),
    stages: z.array(stageDefinitionSchema).min(2),
  }).safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_FAILED', 'Invalid template update payload.', parsed.error.issues);
  }

  try {
    const [existing] = await db.select().from(workflowTemplates).where(eq(workflowTemplates.id, req.params.id)).limit(1);
    if (!existing || existing.isArchived) return apiError(res, 404, 'NOT_FOUND', 'Workflow template not found.');
    if (existing.isSystemDefault) return apiError(res, 400, 'VALIDATION_FAILED', 'System default templates cannot be modified.');

    const normalizedStages = parsed.data.stages.map((s, idx) => ({
      ...s,
      sequenceOrder: idx + 1,
      code: s.code.trim().toUpperCase(),
      name: s.name.trim(),
      actionLabel: s.actionLabel?.trim() || undefined,
      approvalGateCode: s.approvalGateCode?.trim() || undefined,
      nextStageOnForward: s.isTerminal ? undefined : s.nextStageOnForward?.trim() || undefined,
      forwardActionCode: s.isTerminal ? undefined : s.forwardActionCode?.trim().toUpperCase() || undefined,
    })) as StageDefinition[];

    const validation = validateWorkflowFlowConfig(existing.workflowType as WorkflowType, normalizedStages);
    if (!validation.valid) {
      return apiError(res, 400, 'VALIDATION_FAILED', validation.errors.join(' '), validation.errors);
    }

    const [updated] = await db
      .update(workflowTemplates)
      .set({
        name: parsed.data.name.trim(),
        description: parsed.data.description !== undefined ? parsed.data.description.trim() : existing.description,
        stagesJson: normalizedStages as unknown as Record<string, unknown>[],
        versionNo: existing.versionNo + 1,
        updatedBy: req.auth!.userId,
        updatedAt: new Date(),
      })
      .where(eq(workflowTemplates.id, existing.id))
      .returning();

    await appendAuditLog({
      entityType: 'WORKFLOW_TEMPLATE',
      entityId: updated.id,
      action: 'UPDATE_WORKFLOW_TEMPLATE',
      actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.isSuperAdmin ? 'SUPER_ADMIN' : (req.auth!.effectiveRoles[0] ?? 'ADMIN_EXECUTIVE'),
      newValueJson: { name: updated.name, versionNo: updated.versionNo, workflowType: updated.workflowType },
      remark: `Updated template "${updated.name}" to v${updated.versionNo}`,
      ipAddress: clientIp(req),
    });

    if (updated.isActiveFlow) invalidateWorkflowOverridesCache();
    res.json({ template: updated });
  } catch (err) {
    console.error('PUT /workflow-templates/:id failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to update workflow template.');
  }
});

app.post('/api/v1/workflow-templates/:id/apply', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireWorkflowBuilderAccess(req, res))) return;
  try {
    const [existing] = await db.select().from(workflowTemplates).where(eq(workflowTemplates.id, req.params.id)).limit(1);
    if (!existing || existing.isArchived) return apiError(res, 404, 'NOT_FOUND', 'Workflow template not found.');

    const wt = existing.workflowType as WorkflowType;
    const stages = existing.stagesJson as unknown as StageDefinition[];
    const validation = validateWorkflowFlowConfig(wt, stages);
    if (!validation.valid) {
      return apiError(res, 400, 'VALIDATION_FAILED', validation.errors.join(' '), validation.errors);
    }

    const updated = await db.transaction(async (trx) => {
      await trx
        .update(workflowTemplates)
        .set({ isActiveFlow: false, updatedAt: new Date() })
        .where(and(eq(workflowTemplates.workflowType, wt), eq(workflowTemplates.isActiveFlow, true)));

      const [row] = await trx
        .update(workflowTemplates)
        .set({ isActiveFlow: true, updatedBy: req.auth!.userId, updatedAt: new Date() })
        .where(eq(workflowTemplates.id, existing.id))
        .returning();
      return row;
    });

    await appendAuditLog({
      entityType: 'WORKFLOW_TEMPLATE',
      entityId: updated.id,
      action: 'APPLY_WORKFLOW_TEMPLATE',
      actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.isSuperAdmin ? 'SUPER_ADMIN' : (req.auth!.effectiveRoles[0] ?? 'ADMIN_EXECUTIVE'),
      newValueJson: { name: updated.name, workflowType: wt, versionNo: updated.versionNo },
      remark: `Applied template "${updated.name}" (v${updated.versionNo}) as active ${wt} flow`,
      ipAddress: clientIp(req),
    });

    invalidateWorkflowOverridesCache();
    res.json({ template: updated });
  } catch (err) {
    console.error('POST /workflow-templates/:id/apply failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to apply workflow template.');
  }
});

app.post('/api/v1/workflow-templates/:id/archive', requireAuth, async (req: AuthRequest, res) => {
  if (!(await requireWorkflowBuilderAccess(req, res))) return;
  try {
    const [existing] = await db.select().from(workflowTemplates).where(eq(workflowTemplates.id, req.params.id)).limit(1);
    if (!existing || existing.isArchived) return apiError(res, 404, 'NOT_FOUND', 'Workflow template not found.');
    if (existing.isSystemDefault) return apiError(res, 400, 'VALIDATION_FAILED', 'System default templates cannot be archived.');

    const [archived] = await db
      .update(workflowTemplates)
      .set({ isArchived: true, isActiveFlow: false, updatedBy: req.auth!.userId, updatedAt: new Date() })
      .where(eq(workflowTemplates.id, existing.id))
      .returning();

    await appendAuditLog({
      entityType: 'WORKFLOW_TEMPLATE',
      entityId: archived.id,
      action: 'ARCHIVE_WORKFLOW_TEMPLATE',
      actorUserId: req.auth!.userId,
      actualRoleCode: req.auth!.isSuperAdmin ? 'SUPER_ADMIN' : (req.auth!.effectiveRoles[0] ?? 'ADMIN_EXECUTIVE'),
      remark: `Archived workflow template "${archived.name}" (soft archive — no hard delete §94)`,
      ipAddress: clientIp(req),
    });

    invalidateWorkflowOverridesCache();
    res.json({ template: archived });
  } catch (err) {
    console.error('POST /workflow-templates/:id/archive failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to archive workflow template.');
  }
});

// ── Dashboards (§§78–80, §90) ────────────────────────────────────────────────
app.get('/api/v1/dashboard/summary', requireAuth, async (_req, res) => {
  try {
    await ensureSeededOnce();
    const [unitRows, projRows, enriched, overrides, finChanges, changeReqs, actingActions] = await Promise.all([
      db.select().from(units),
      db.select().from(projects).orderBy(projects.name),
      loadTransactionEnrichedList(),
      db.select().from(exceptionOverrides),
      db.select().from(financialChangeLogs),
      db.select().from(changeRequests),
      db.select().from(workflowActions).where(eq(workflowActions.isActingRole, true)),
    ]);

    const unitSummary = {
      totalUnits: unitRows.length,
      available: unitRows.filter((u) => u.currentStatus === 'AVAILABLE').length,
      allocationPending: unitRows.filter((u) => u.currentStatus === 'ALLOCATION_PENDING').length,
      allocationApproved: unitRows.filter((u) => u.currentStatus === 'ALLOCATION_APPROVED').length,
      ats: unitRows.filter((u) => u.currentStatus === 'ATS_IN_PROCESS' || u.currentStatus === 'ATS_REGISTERED').length,
      saleDeed: unitRows.filter((u) => u.currentStatus === 'SALE_DEED_IN_PROCESS' || u.currentStatus === 'SALE_DEED_REGISTERED').length,
      directSaleDeed: enriched.filter((t) => t.isDirectSaleDeed).length,
      completed: unitRows.filter((u) => u.currentStatus === 'COMPLETED').length,
      cancelled: unitRows.filter((u) => u.currentStatus === 'CANCELLED').length,
      unitChanged: unitRows.filter((u) => u.currentStatus === 'UNIT_CHANGED').length,
      financialExceptions: enriched.filter((t) => t.openExceptionsCount > 0).length,
    };

    const roleKeys: RoleCode[] = ['CRM', 'CSO', 'MANAGEMENT', 'LEGAL_EXECUTIVE', 'LEGAL_MANAGER', 'CFO', 'ADMIN_EXECUTIVE', 'CRM_EXECUTIVE'];
    const workflowPendingByRole = roleKeys.map((rc) => ({
      roleCode: rc,
      roleTitle: ROLE_TITLES[rc],
      count: enriched.filter((t) => t.activeWorkflow?.currentNominalRole === rc).length,
    }));

    const exceptionSummary = {
      financialExceptions: enriched.reduce((sum, t) => sum + t.openExceptionsCount, 0),
      directSaleDeed: enriched.filter((t) => t.isDirectSaleDeed).length,
      cancellations: changeReqs.filter((c) => c.requestType === 'CANCELLATION').length,
      unitChanges: changeReqs.filter((c) => c.requestType === 'UNIT_CHANGE').length,
      customerChanges: changeReqs.filter((c) => c.requestType === 'CUSTOMER_CHANGE').length,
      managementOverrides: overrides.length,
      superAdminFinancialChanges: finChanges.length,
      legalManagerActingCases: actingActions.length,
    };

    const projectSummary = projRows.map((p) => {
      const pu = unitRows.filter((u) => u.projectId === p.id);
      const pt = enriched.filter((t) => t.projectId === p.id);
      return {
        id: p.id,
        name: p.name,
        code: p.code,
        reraNumber: p.reraNumber,
        projectStatus: p.projectStatus,
        directSaleDeedApplicable: p.directSaleDeedApplicable,
        totalUnits: pu.length,
        available: pu.filter((u) => u.currentStatus === 'AVAILABLE').length,
        allocated: pu.filter((u) => u.currentStatus !== 'AVAILABLE' && u.currentStatus !== 'CANCELLED').length,
        ats: pu.filter((u) => u.currentStatus.startsWith('ATS_')).length,
        saleDeed: pu.filter((u) => u.currentStatus.startsWith('SALE_DEED_')).length,
        directSaleDeed: pt.filter((t) => t.isDirectSaleDeed).length,
        completed: pu.filter((u) => u.currentStatus === 'COMPLETED').length,
        pending: pt.filter((t) => Boolean(t.activeWorkflow)).length,
        cancelled: pu.filter((u) => u.currentStatus === 'CANCELLED').length,
        financialExceptions: pt.filter((t) => t.openExceptionsCount > 0).length,
      };
    });

    // Financial Management Dashboard (§90) — reuse openExceptions already loaded in enriched list
    const txMap = new Map(enriched.map((t) => [t.id, t]));
    const openExRows = enriched.flatMap((t) => t.openExceptions);
    const exByComponent = new Map<string, typeof openExRows>();
    for (const e of openExRows) {
      const arr = exByComponent.get(e.componentCode) ?? [];
      arr.push(e);
      exByComponent.set(e.componentCode, arr);
    }
    const byComponent = FINANCIAL_COMPONENTS.map((code) => {
      const matches = exByComponent.get(code) ?? [];
      const unitList = matches.map((m) => {
        const tx = txMap.get(m.transactionId);
        return {
          transactionId: m.transactionId,
          txCode: tx?.txCode ?? '—',
          projectName: tx?.projectName ?? '—',
          unitNumber: tx?.unitNumber ?? '—',
          customerName: tx?.customerName ?? '—',
          amount: Number(m.pendingAmount),
        };
      });
      return {
        componentCode: code,
        label: FINANCIAL_COMPONENT_LABELS[code],
        count: matches.length,
        pendingAmount: matches.reduce((s, e) => s + Number(e.pendingAmount), 0),
        units: unitList,
      };
    });

    res.json({
      unitSummary,
      workflowPendingByRole,
      exceptionSummary,
      projectSummary,
      financialDashboard: {
        saleDeedsCompleted: enriched.filter((t) => t.sdWorkflowStatus === 'COMPLETED').length,
        withFinancialExceptions: enriched.filter((t) => t.openExceptionsCount > 0).length,
        totalPendingAmount: openExRows.reduce((s, e) => s + Number(e.pendingAmount), 0),
        byComponent,
      },
      unitsTable: enriched,
    });
  } catch (err) {
    console.error('GET /dashboard/summary failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to compute dashboard summary.');
  }
});

// ── Reports (All 19 §89 Reports) & CSV Export ────────────────────────────────
app.get('/api/v1/reports', requireAuth, (_req, res) => {
  res.json({ reports: REPORT_DEFINITIONS });
});

app.get('/api/v1/reports/:key', requireAuth, async (req, res) => {
  const key = req.params.key as ReportKey;
  if (!REPORT_DEFINITIONS.some((r) => r.key === key)) {
    return apiError(res, 404, 'NOT_FOUND', 'Report not found.');
  }
  try {
    const result = await generateReport(key);
    if (req.query.format === 'csv') {
      const csv = toCsv(result.columns, result.rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${key}-report.csv"`);
      return res.send(csv);
    }
    res.json(result);
  } catch (err) {
    console.error('Report generation failed:', err);
    apiError(res, 500, 'SERVER_ERROR', 'Failed to generate report.');
  }
});

// ── Global Immutable Audit Trail (§71) ───────────────────────────────────────
app.get('/api/v1/audit-logs', requireAuth, async (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const [rows, userRows] = await Promise.all([
    db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(300),
    db.select({ id: users.id, name: users.name }).from(users),
  ]);
  const uMap = new Map(userRows.map((u) => [u.id, u.name]));
  let enriched = rows.map((a) => ({ ...a, actorName: uMap.get(a.actorUserId) ?? '—' }));
  if (q) {
    enriched = enriched.filter((a) =>
      [a.action, a.entityType, a.actorName, a.actualRoleCode, a.nominalRoleCode, a.remark, a.previousStage, a.newStage]
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }
  res.json({ logs: enriched });
});

// ── Notifications (§97) ──────────────────────────────────────────────────────
app.get('/api/v1/notifications', requireAuth, async (req: AuthRequest, res) => {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.recipientUserId, req.auth!.userId))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
  res.json({ notifications: rows });
});

app.post('/api/v1/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(and(eq(notifications.id, req.params.id), eq(notifications.recipientUserId, req.auth!.userId)));
  res.json({ ok: true });
});

app.post('/api/v1/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(eq(notifications.recipientUserId, req.auth!.userId));
  res.json({ ok: true });
});

// ── API 404 & Error Handlers (always return JSON for /api/*) ────────────────
app.use('/api', (req, res) => {
  apiError(res, 404, 'API_NOT_FOUND', `API route not found: ${req.method} ${req.originalUrl}`);
});

app.use((err: any, _req: Request, res: Response, _next: express.NextFunction) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return apiError(
      res,
      413,
      'FILE_TOO_LARGE',
      IS_VERCEL
        ? 'Uploaded file exceeds the 4 MB serverless limit on Vercel.'
        : 'Uploaded file exceeds the 15 MB size limit.'
    );
  }
  console.error('Unhandled Express error:', err);
  if (res.headersSent) return;
  apiError(res, err?.status || 500, 'SERVER_ERROR', err?.message || 'Unexpected server error.');
});

// ── Serve Vite Dev / Production Dist (Standalone / AI Studio) ───────────────
async function start() {
  const dotenvPkg = 'dotenv/config';
  await import(dotenvPkg);
  if (process.env.NODE_ENV !== 'production') {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DeedFlow server listening on http://localhost:${PORT}`);
  });
}

if (!IS_VERCEL) {
  start().catch((err) => {
    console.error('Server boot error:', err);
    process.exit(1);
  });
}

export default function handler(req: Request, res: Response) {
  try {
    return app(req, res);
  } catch (err: any) {
    console.error('Top-level handler error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: { code: 'SERVER_ERROR', message: err?.message ?? 'Server error.' } });
    }
  }
}

export { app };
