import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  delegations,
  financialExceptions,
  notificationOutbox,
  notifications,
  roles,
  systemSettings,
  transactions,
  units,
  userRoles,
  users,
  workflowStageData,
  workflowTemplates,
  workflows,
} from './schema.ts';
import {
  WORKFLOW_DEFINITIONS,
  deriveStatuses,
  resolveWorkflowSpec,
  validateWorkflowFlowConfig,
  type ActiveDelegation,
  type StageDefinition,
  type WorkflowDefinitionSpec,
  type WorkflowOverrides,
} from '../shared/workflowEngine.ts';
import { ROLE_CODES, WORKFLOW_TYPES, type RoleCode, type WorkflowStatus, type WorkflowType } from '../shared/types.ts';

const SETTINGS_CACHE_TTL_MS = 30_000;
const OVERRIDES_CACHE_TTL_MS = 30_000;
const DELEGATIONS_CACHE_TTL_MS = 15_000;

export interface SystemSettingsValue {
  sroEntryRole: RoleCode;
  timezone: string;
  dailyReportTime: string;
  driveRootFolderId: string;
  simulateDriveFailure: boolean;
  simulateEmailFailure: boolean;
  workflowBuilderRoles: RoleCode[];
}

let cachedSettings: { value: SystemSettingsValue; expiresAt: number } | null = null;
let cachedOverrides: { value: WorkflowOverrides; expiresAt: number } | null = null;
const cachedDelegations = new Map<string, { value: ActiveDelegation[]; expiresAt: number }>();

export function invalidateSettingsCache(): void {
  cachedSettings = null;
}

export function invalidateWorkflowOverridesCache(): void {
  cachedOverrides = null;
}

export function invalidateDelegationsCache(userId?: string): void {
  if (userId) {
    cachedDelegations.delete(userId);
  } else {
    cachedDelegations.clear();
  }
}

export async function getSystemSettings(): Promise<SystemSettingsValue> {
  if (cachedSettings && cachedSettings.expiresAt > Date.now()) {
    return cachedSettings.value;
  }
  const rows = await db.select().from(systemSettings);
  const map = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    map.set(r.key, r.valueJson);
  }
  const config = map.get('workflow_config') ?? {};
  const sro = config['sroEntryRole'] === 'CRM_EXECUTIVE' ? 'CRM_EXECUTIVE' : 'LEGAL_EXECUTIVE';
  const rawBuilderRoles = Array.isArray(config['workflowBuilderRoles']) ? config['workflowBuilderRoles'] : [];
  const validRoleSet = new Set<string>(ROLE_CODES);
  const workflowBuilderRoles = Array.from(
    new Set(rawBuilderRoles.filter((r): r is RoleCode => typeof r === 'string' && validRoleSet.has(r)))
  );
  const value: SystemSettingsValue = {
    sroEntryRole: sro,
    timezone: String(config['timezone'] ?? 'Asia/Kolkata'),
    dailyReportTime: String(config['dailyReportTime'] ?? '10:00'),
    driveRootFolderId: String(config['driveRootFolderId'] ?? 'drive-root-deedflow'),
    simulateDriveFailure: Boolean(config['simulateDriveFailure'] ?? false),
    simulateEmailFailure: Boolean(config['simulateEmailFailure'] ?? false),
    workflowBuilderRoles,
  };
  cachedSettings = { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
  return value;
}

/**
 * Loads all active, non-archived custom workflow templates from PostgreSQL.
 * Each row is re-validated against non-negotiable guardrails before being applied.
 */
export async function getActiveWorkflowOverrides(): Promise<WorkflowOverrides> {
  if (cachedOverrides && cachedOverrides.expiresAt > Date.now()) {
    return cachedOverrides.value;
  }
  const rows = await db
    .select()
    .from(workflowTemplates)
    .where(and(eq(workflowTemplates.isActiveFlow, true), eq(workflowTemplates.isArchived, false)));

  const overrides: WorkflowOverrides = {};
  for (const row of rows) {
    const wt = row.workflowType as WorkflowType;
    if (!WORKFLOW_TYPES.includes(wt)) continue;
    const stages = row.stagesJson as unknown as StageDefinition[];
    if (validateWorkflowFlowConfig(wt, stages).valid) {
      overrides[wt] = stages;
    }
  }
  cachedOverrides = { value: overrides, expiresAt: Date.now() + OVERRIDES_CACHE_TTL_MS };
  return overrides;
}

export async function getResolvedWorkflowDefinitions(
  preloadedOverrides?: WorkflowOverrides
): Promise<Record<WorkflowType, WorkflowDefinitionSpec>> {
  const overrides = preloadedOverrides ?? (await getActiveWorkflowOverrides());
  const resolved = {} as Record<WorkflowType, WorkflowDefinitionSpec>;
  for (const wt of WORKFLOW_TYPES) {
    resolved[wt] = resolveWorkflowSpec(wt, overrides) ?? WORKFLOW_DEFINITIONS[wt];
  }
  return resolved;
}

export async function getActiveDelegationsForUser(userId: string): Promise<ActiveDelegation[]> {
  const hit = cachedDelegations.get(userId);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }
  const rows = await db
    .select()
    .from(delegations)
    .where(and(eq(delegations.actingUserId, userId), eq(delegations.isActive, true)));

  const value: ActiveDelegation[] = rows
    .filter((d) => !d.revokedAt)
    .map((d) => ({
      id: d.id,
      originalUserId: d.originalUserId,
      actingUserId: d.actingUserId,
      nominalRoleCode: d.nominalRoleCode as RoleCode,
      delegatedRoleCode: d.delegatedRoleCode as RoleCode,
      startAt: d.startAt,
      endAt: d.endAt,
      isActive: d.isActive,
      revokedAt: d.revokedAt,
    }));
  cachedDelegations.set(userId, { value, expiresAt: Date.now() + DELEGATIONS_CACHE_TTL_MS });
  return value;
}

export async function appendAuditLog(entry: {
  entityType: string;
  entityId: string;
  transactionId?: string | null;
  action: string;
  actorUserId: string;
  actualRoleCode: string;
  nominalRoleCode?: string;
  delegationId?: string | null;
  isActingRole?: boolean;
  previousStage?: string;
  newStage?: string;
  oldValueJson?: Record<string, unknown> | null;
  newValueJson?: Record<string, unknown> | null;
  documentId?: string | null;
  documentVersionNo?: number | null;
  remark?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  await db.insert(auditLogs).values({
    entityType: entry.entityType,
    entityId: entry.entityId,
    transactionId: entry.transactionId ?? null,
    action: entry.action,
    actorUserId: entry.actorUserId,
    actualRoleCode: entry.actualRoleCode,
    nominalRoleCode: entry.nominalRoleCode ?? '',
    delegationId: entry.delegationId ?? null,
    isActingRole: Boolean(entry.isActingRole),
    previousStage: entry.previousStage ?? '',
    newStage: entry.newStage ?? '',
    oldValueJson: entry.oldValueJson ?? null,
    newValueJson: entry.newValueJson ?? null,
    documentId: entry.documentId ?? null,
    documentVersionNo: entry.documentVersionNo ?? null,
    remark: entry.remark ?? '',
    ipAddress: entry.ipAddress ?? '',
    userAgent: entry.userAgent ?? '',
  });
}

export async function getUsersByRoles(roleCodes: RoleCode[]): Promise<Array<{ id: string; email: string; name: string }>> {
  if (!roleCodes.length) return [];
  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .innerJoin(userRoles, eq(users.id, userRoles.userId))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(
      and(
        inArray(roles.code, roleCodes),
        eq(userRoles.isActive, true),
        eq(users.isActive, true)
      )
    );
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
}

/**
 * Enqueues both in-app notifications and non-blocking email outbox entries (§97–§98).
 * Email failure NEVER throws or blocks the workflow transaction.
 */
export async function queueNotification(params: {
  recipientUserIds?: string[];
  recipientRoles?: RoleCode[];
  transactionId?: string | null;
  workflowId?: string | null;
  eventCode: string;
  title: string;
  message: string;
}) {
  try {
    const recipientMap = new Map<string, { id: string; email: string }>();

    if (params.recipientUserIds?.length) {
      const direct = await db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(inArray(users.id, params.recipientUserIds));
      for (const u of direct) recipientMap.set(u.id, u);
    }

    if (params.recipientRoles?.length) {
      const byRole = await getUsersByRoles(params.recipientRoles);
      for (const u of byRole) recipientMap.set(u.id, { id: u.id, email: u.email });
    }

    const settings = await getSystemSettings();

    for (const recipient of recipientMap.values()) {
      const [notif] = await db
        .insert(notifications)
        .values({
          recipientUserId: recipient.id,
          transactionId: params.transactionId ?? null,
          workflowId: params.workflowId ?? null,
          eventCode: params.eventCode,
          title: params.title,
          message: params.message,
        })
        .returning();

      // Outbox status: simulated delivery queue (or failure logged for retry §98)
      const shouldFail = settings.simulateEmailFailure;
      await db.insert(notificationOutbox).values({
        notificationId: notif.id,
        recipientEmail: recipient.email,
        eventCode: params.eventCode,
        subject: `[DeedFlow] ${params.title}`,
        bodyText: params.message,
        status: shouldFail ? 'FAILED' : 'SENT',
        attemptCount: 1,
        maxAttempts: 5,
        lastError: shouldFail ? 'SMTP delivery temporarily unavailable — queued for retry.' : '',
        sentAt: shouldFail ? null : new Date(),
        nextRetryAt: shouldFail ? new Date(Date.now() + 5 * 60 * 1000) : new Date(),
      });
    }
  } catch (err) {
    console.error('Non-blocking notification enqueue failed:', err);
  }
}

/**
 * Recomputes all 5 independent transaction statuses (§103) AND derived unit status (§9).
 * Users never set unit status manually.
 */
export async function recomputeTransactionAndUnitStatus(transactionId: string) {
  const [tx] = await db.select().from(transactions).where(eq(transactions.id, transactionId)).limit(1);
  if (!tx) return null;

  const wfRows = await db.select().from(workflows).where(eq(workflows.transactionId, transactionId));
  const allocWf = wfRows.find((w) => w.workflowType === 'ALLOCATION');
  const atsWf = wfRows.find((w) => w.workflowType === 'ATS');
  const sdWf = wfRows.find((w) => w.workflowType === 'SALE_DEED');

  const openExRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(financialExceptions)
    .where(and(eq(financialExceptions.transactionId, transactionId), eq(financialExceptions.status, 'OPEN')));
  const openExceptions = Number(openExRes[0]?.count ?? 0);

  let cfoCheckCompleted = false;
  let anyDocScanCompleted = false;
  let sdScanVerified = false;
  let sdHandoverCompleted = false;

  if (sdWf) {
    const sdStageRows = await db
      .select()
      .from(workflowStageData)
      .where(eq(workflowStageData.workflowId, sdWf.id));
    const stageCodes = new Set(sdStageRows.map((r) => r.stageCode));
    cfoCheckCompleted =
      stageCodes.has('SD_CFO_RECEIPT_CHECK') ||
      ['SD_CUSTOMER_SIGNATURE', 'SD_LEGAL_FINAL_VERIFICATION', 'SD_SRO_REGISTRATION', 'SD_INDEX2_CERTIFIED_COPY', 'SD_ADMIN_SCAN', 'SD_SCAN_CHECK', 'SD_CUSTOMER_HANDOVER', 'SD_COMPLETED'].includes(sdWf.currentStageCode);
    const adminScanData = sdStageRows.find((r) => r.stageCode === 'SD_ADMIN_SCAN')?.dataJson;
    if (adminScanData?.scanCompleted === true) anyDocScanCompleted = true;
    const scanCheckData = sdStageRows.find((r) => r.stageCode === 'SD_SCAN_CHECK')?.dataJson;
    if (scanCheckData?.scanVerified === true) sdScanVerified = true;
    const handoverData = sdStageRows.find((r) => r.stageCode === 'SD_CUSTOMER_HANDOVER')?.dataJson;
    if (handoverData?.handoverDate || sdWf.status === 'COMPLETED') sdHandoverCompleted = true;
  }

  if (atsWf && !anyDocScanCompleted) {
    const atsStageRows = await db
      .select()
      .from(workflowStageData)
      .where(eq(workflowStageData.workflowId, atsWf.id));
    const atsScanData = atsStageRows.find((r) => r.stageCode === 'ATS_ADMIN_SCAN')?.dataJson;
    if (atsScanData?.scanCompleted === true) anyDocScanCompleted = true;
  }

  const { dims, unitStatus } = deriveStatuses({
    isCancelled: tx.isCancelled,
    isSuperseded: tx.isSuperseded,
    allocationStatus: allocWf?.status as WorkflowStatus | undefined,
    atsStatus: atsWf?.status as WorkflowStatus | undefined,
    atsStage: atsWf?.currentStageCode,
    sdStatus: sdWf?.status as WorkflowStatus | undefined,
    sdStage: sdWf?.currentStageCode,
    openFinancialExceptions: openExceptions,
    cfoCheckCompleted,
    anyDocScanCompleted,
    sdScanVerified,
    sdHandoverCompleted,
  });

  await db
    .update(transactions)
    .set({
      workflowStatus: dims.workflowStatus,
      documentStatus: dims.documentStatus,
      financialComplianceStatus: dims.financialComplianceStatus,
      handoverStatus: dims.handoverStatus,
      overallStatus: dims.overallStatus,
      updatedAt: new Date(),
    })
    .where(eq(transactions.id, transactionId));

  await db
    .update(units)
    .set({
      currentStatus: unitStatus,
      activeTransactionId: tx.isCancelled || tx.isSuperseded ? null : tx.id,
    })
    .where(eq(units.id, tx.unitId));

  return { dims, unitStatus, openExceptions };
}
