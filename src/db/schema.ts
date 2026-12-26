// Complete PostgreSQL / Drizzle ORM schema for DeedFlow (Spec v1.2, Sections 1–110)
// Enforces soft-delete/archive, append-only audit/history records, multi-dimension statuses,
// locked financial baselines, independent approvals, versioned documents, and physical custody.

import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// ── A. Identity, RBAC & Delegation ──────────────────────────────────────────

export const roles = pgTable('roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  isSystem: boolean('is_system').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  firebaseUid: text('firebase_uid').notNull().unique(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  isActive: boolean('is_active').notNull().default(true),
  esignDataUrl: text('esign_data_url'),
  esignMimeType: text('esign_mime_type').notNull().default(''),
  esignUpdatedAt: timestamp('esign_updated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
});

export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id),
    isPrimary: boolean('is_primary').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    assignedBy: uuid('assigned_by').references(() => users.id),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('user_roles_user_role_uq').on(t.userId, t.roleId)]
);

export const inviteTokens = pgTable(
  'invite_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    email: text('email').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('invite_tokens_hash_uq').on(t.tokenHash),
    index('invite_tokens_user_idx').on(t.userId),
    index('invite_tokens_email_idx').on(t.email),
  ]
);

export const delegations = pgTable('delegations', {
  id: uuid('id').defaultRandom().primaryKey(),
  originalUserId: uuid('original_user_id')
    .notNull()
    .references(() => users.id),
  actingUserId: uuid('acting_user_id')
    .notNull()
    .references(() => users.id),
  nominalRoleCode: text('nominal_role_code').notNull(),
  delegatedRoleCode: text('delegated_role_code').notNull(),
  startAt: timestamp('start_at', { withTimezone: true }).notNull(),
  endAt: timestamp('end_at', { withTimezone: true }).notNull(),
  reason: text('reason').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  revokedBy: uuid('revoked_by').references(() => users.id),
});

// ── B. Masters & System Settings ────────────────────────────────────────────

export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  reraNumber: text('rera_number').notNull().default(''),
  projectStatus: text('project_status').notNull().default('Under Construction'),
  startDate: date('start_date'),
  buCompletionDate: date('bu_completion_date'),
  directSaleDeedApplicable: boolean('direct_sale_deed_applicable').notNull().default(false),
  driveFolderId: text('drive_folder_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const units = pgTable(
  'units',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    unitNumber: text('unit_number').notNull(),
    unitType: text('unit_type').notNull().default('3 BHK'),
    areaSqft: numeric('area_sqft', { precision: 12, scale: 2 }),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().default({}),
    currentStatus: text('current_status').notNull().default('AVAILABLE'),
    activeTransactionId: uuid('active_transaction_id'),
    driveFolderId: text('drive_folder_id'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('units_project_unit_uq').on(t.projectId, t.unitNumber)]
);

export const bookingSources = pgTable('booking_sources', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  sourceType: text('source_type').notNull().default('Standard'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const bookedByMaster = pgTable('booked_by_master', {
  id: uuid('id').defaultRandom().primaryKey(),
  canonicalName: text('canonical_name').notNull(),
  normalizedName: text('normalized_name').notNull().unique(),
  classification: text('classification').notNull().default('EMPLOYEE'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const paymentPlans = pgTable('payment_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').$type<Record<string, unknown>>().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workflowTemplates = pgTable(
  'workflow_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    workflowType: text('workflow_type').notNull(),
    stagesJson: jsonb('stages_json').$type<Array<Record<string, unknown>>>().notNull(),
    versionNo: integer('version_no').notNull().default(1),
    isActiveFlow: boolean('is_active_flow').notNull().default(false),
    isSystemDefault: boolean('is_system_default').notNull().default(false),
    isArchived: boolean('is_archived').notNull().default(false),
    createdBy: uuid('created_by').references(() => users.id),
    updatedBy: uuid('updated_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('wf_tpl_type_idx').on(t.workflowType, t.isArchived)]
);

// ── C. Transactions, Customer History & Financials ──────────────────────────

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    txCode: text('tx_code').notNull().unique(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    unitId: uuid('unit_id')
      .notNull()
      .references(() => units.id),
    parentTransactionId: uuid('parent_transaction_id'),
    assignedCrmUserId: uuid('assigned_crm_user_id').references(() => users.id),
    bookingSourceId: uuid('booking_source_id')
      .notNull()
      .references(() => bookingSources.id),
    bookedById: uuid('booked_by_id')
      .notNull()
      .references(() => bookedByMaster.id),
    paymentPlanId: uuid('payment_plan_id')
      .notNull()
      .references(() => paymentPlans.id),
    bookingReferenceRemark: text('booking_reference_remark').notNull().default(''),
    clientConfirmationDate: date('client_confirmation_date').notNull(),
    onboardingDate: date('onboarding_date').notNull(),
    saleDeedValue: numeric('sale_deed_value', { precision: 15, scale: 2 }).notNull(),
    kycCaptured: boolean('kyc_captured').notNull().default(false),
    kycCapturedAt: timestamp('kyc_captured_at', { withTimezone: true }),
    kycCapturedBy: uuid('kyc_captured_by').references(() => users.id),
    isDirectSaleDeed: boolean('is_direct_sale_deed').notNull().default(false),
    directSaleDeedRemark: text('direct_sale_deed_remark').notNull().default(''),
    financialLocked: boolean('financial_locked').notNull().default(false),
    financialLockedAt: timestamp('financial_locked_at', { withTimezone: true }),
    // 5-dimension Status Model (§103)
    workflowStatus: text('workflow_status').notNull().default('Allocation Pending'),
    documentStatus: text('document_status').notNull().default('Pending'),
    financialComplianceStatus: text('financial_compliance_status').notNull().default('Not Verified'),
    handoverStatus: text('handover_status').notNull().default('Not Started'),
    overallStatus: text('overall_status').notNull().default('In Progress'),
    // Independent Physical Document Custody Snapshot (§35)
    currentPhysicalHolderType: text('current_physical_holder_type').notNull().default('CRM'),
    currentPhysicalHolderUserId: uuid('current_physical_holder_user_id').references(() => users.id),
    currentPhysicalSince: timestamp('current_physical_since', { withTimezone: true }).defaultNow().notNull(),
    currentPhysicalDocLabel: text('current_physical_doc_label').notNull().default('Allocation File'),
    isCancelled: boolean('is_cancelled').notNull().default(false),
    isSuperseded: boolean('is_superseded').notNull().default(false),
    isArchived: boolean('is_archived').notNull().default(false),
    driveFolderId: text('drive_folder_id'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('tx_project_idx').on(t.projectId),
    index('tx_unit_idx').on(t.unitId),
    index('tx_overall_status_idx').on(t.overallStatus),
  ]
);

export const transactionCustomers = pgTable('transaction_customers', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  customerName: text('customer_name').notNull(),
  versionNo: integer('version_no').notNull().default(1),
  isCurrent: boolean('is_current').notNull().default(true),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).defaultNow().notNull(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  changeRequestId: uuid('change_request_id'),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
});

export const transactionFinancials = pgTable('transaction_financials', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .unique()
    .references(() => transactions.id),
  basicAmount: numeric('basic_amount', { precision: 15, scale: 2 }).notNull().default('0'),
  gstAmount: numeric('gst_amount', { precision: 15, scale: 2 }).notNull().default('0'),
  runningMaintenance: numeric('running_maintenance', { precision: 15, scale: 2 }).notNull().default('0'),
  maintenanceDeposit: numeric('maintenance_deposit', { precision: 15, scale: 2 }).notNull().default('0'),
  stampDuty: numeric('stamp_duty', { precision: 15, scale: 2 }).notNull().default('0'),
  legalFees: numeric('legal_fees', { precision: 15, scale: 2 }).notNull().default('0'),
  pngGasCharges: numeric('png_gas_charges', { precision: 15, scale: 2 }).notNull().default('0'),
  tdsAmount: numeric('tds_amount', { precision: 15, scale: 2 }),
  updatedBy: uuid('updated_by').references(() => users.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const financialVerifications = pgTable(
  'financial_verifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactions.id),
    componentCode: text('component_code').notNull(),
    expectedAmount: numeric('expected_amount', { precision: 15, scale: 2 }),
    receiptStatus: text('receipt_status').notNull().default('PENDING'),
    verifiedByUserId: uuid('verified_by_user_id')
      .notNull()
      .references(() => users.id),
    verifiedNominalRole: text('verified_nominal_role').notNull(),
    verifiedActualRole: text('verified_actual_role').notNull(),
    remark: text('remark').notNull().default(''),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('fin_verify_tx_comp_uq').on(t.transactionId, t.componentCode)]
);

export const financialExceptions = pgTable('financial_exceptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  workflowId: uuid('workflow_id'),
  componentCode: text('component_code').notNull(),
  pendingAmount: numeric('pending_amount', { precision: 15, scale: 2 }).notNull().default('0'),
  status: text('status').notNull().default('OPEN'),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  resolvedBy: uuid('resolved_by').references(() => users.id),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolutionRemark: text('resolution_remark').notNull().default(''),
});

export const financialChangeLogs = pgTable('financial_change_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  fieldName: text('field_name').notNull(),
  oldValue: numeric('old_value', { precision: 15, scale: 2 }),
  newValue: numeric('new_value', { precision: 15, scale: 2 }),
  difference: numeric('difference', { precision: 15, scale: 2 }),
  reason: text('reason').notNull(),
  changedByUserId: uuid('changed_by_user_id')
    .notNull()
    .references(() => users.id),
  changedAt: timestamp('changed_at', { withTimezone: true }).defaultNow().notNull(),
});

export const loanCheques = pgTable('loan_cheques', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  isAvailable: boolean('is_available').notNull().default(false),
  chequeDate: date('cheque_date'),
  bankName: text('bank_name').notNull().default(''),
  chequeNumber: text('cheque_number').notNull().default(''),
  amount: numeric('amount', { precision: 15, scale: 2 }),
  photoDocumentId: uuid('photo_document_id'),
  remark: text('remark').notNull().default(''),
  recordedBy: uuid('recorded_by')
    .notNull()
    .references(() => users.id),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
});

// ── D. Workflow Engine Instances, Actions, Approvals & Change Requests ──────

export const workflows = pgTable(
  'workflows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactions.id),
    workflowType: text('workflow_type').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    currentStageCode: text('current_stage_code').notNull(),
    currentNominalRole: text('current_nominal_role').notNull(),
    currentAssigneeUserId: uuid('current_assignee_user_id').references(() => users.id),
    stageEnteredAt: timestamp('stage_entered_at', { withTimezone: true }).defaultNow().notNull(),
    version: integer('version').notNull().default(1),
    skipReason: text('skip_reason').notNull().default(''),
    lastSentBackFlag: boolean('last_sent_back_flag').notNull().default(false),
    lastRemark: text('last_remark').notNull().default(''),
    lastActionSummary: text('last_action_summary').notNull().default(''),
    lastActorUserId: uuid('last_actor_user_id').references(() => users.id),
    driveFolderId: text('drive_folder_id'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    index('wf_tx_idx').on(t.transactionId),
    index('wf_role_status_idx').on(t.currentNominalRole, t.status),
  ]
);

export const workflowStageData = pgTable(
  'workflow_stage_data',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => workflows.id),
    stageCode: text('stage_code').notNull(),
    dataJson: jsonb('data_json').$type<Record<string, unknown>>().notNull().default({}),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('wf_stage_data_uq').on(t.workflowId, t.stageCode)]
);

export const workflowActions = pgTable('workflow_actions', {
  id: uuid('id').defaultRandom().primaryKey(),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflows.id),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  actionCode: text('action_code').notNull(),
  fromStageCode: text('from_stage_code').notNull(),
  toStageCode: text('to_stage_code').notNull(),
  nominalRoleCode: text('nominal_role_code').notNull(),
  actualRoleCode: text('actual_role_code').notNull(),
  actualUserId: uuid('actual_user_id')
    .notNull()
    .references(() => users.id),
  delegationId: uuid('delegation_id').references(() => delegations.id),
  isActingRole: boolean('is_acting_role').notNull().default(false),
  remark: text('remark').notNull().default(''),
  esignDataUrl: text('esign_data_url'),
  esignCapturedAt: timestamp('esign_captured_at', { withTimezone: true }),
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().default({}),
  ipAddress: text('ip_address').notNull().default(''),
  userAgent: text('user_agent').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workflowApprovals = pgTable('workflow_approvals', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflows.id),
  approvalGateCode: text('approval_gate_code').notNull(),
  decision: text('decision').notNull(),
  nominalRoleCode: text('nominal_role_code').notNull(),
  actualRoleCode: text('actual_role_code').notNull(),
  actualUserId: uuid('actual_user_id')
    .notNull()
    .references(() => users.id),
  delegationId: uuid('delegation_id').references(() => delegations.id),
  isActingRole: boolean('is_acting_role').notNull().default(false),
  remark: text('remark').notNull().default(''),
  esignDataUrl: text('esign_data_url'),
  decidedAt: timestamp('decided_at', { withTimezone: true }).defaultNow().notNull(),
});

export const exceptionOverrides = pgTable('exception_overrides', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflows.id),
  stageCode: text('stage_code').notNull(),
  exceptionCode: text('exception_code').notNull(),
  grantedByRole: text('granted_by_role').notNull(),
  grantedByUserId: uuid('granted_by_user_id')
    .notNull()
    .references(() => users.id),
  reason: text('reason').notNull(),
  grantedAt: timestamp('granted_at', { withTimezone: true }).defaultNow().notNull(),
});

export const changeRequests = pgTable('change_requests', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  requestType: text('request_type').notNull(),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflows.id),
  status: text('status').notNull().default('PENDING'),
  requestDate: date('request_date').notNull(),
  reason: text('reason').notNull(),
  hasFinancialImplication: boolean('has_financial_implication').notNull().default(false),
  financialImpactText: text('financial_impact_text').notNull().default(''),
  oldSnapshotJson: jsonb('old_snapshot_json').$type<Record<string, unknown>>().default({}),
  proposedDataJson: jsonb('proposed_data_json').$type<Record<string, unknown>>().default({}),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
});

// ── E. Documents (Versioned + Drive Refs), Physical Custody, Comments, Audit ─

export const documents = pgTable('documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  workflowId: uuid('workflow_id').references(() => workflows.id),
  docType: text('doc_type').notNull(),
  currentVersionNo: integer('current_version_no').notNull().default(0),
  currentVersionId: uuid('current_version_id'),
  status: text('status').notNull().default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const documentVersions = pgTable('document_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  documentId: uuid('document_id')
    .notNull()
    .references(() => documents.id),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  versionNo: integer('version_no').notNull(),
  originalFilename: text('original_filename').notNull(),
  storedFilename: text('stored_filename').notNull(),
  storagePath: text('storage_path').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  sha256Hash: text('sha256_hash').notNull(),
  driveFileId: text('drive_file_id').notNull(),
  driveFolderPath: text('drive_folder_path').notNull(),
  driveWebViewLink: text('drive_web_view_link').notNull().default(''),
  replaceReason: text('replace_reason').notNull().default('Initial upload'),
  uploadedByUserId: uuid('uploaded_by_user_id')
    .notNull()
    .references(() => users.id),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).defaultNow().notNull(),
});

export const physicalCustodyLogs = pgTable('physical_custody_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  workflowId: uuid('workflow_id').references(() => workflows.id),
  documentLabel: text('document_label').notNull(),
  fromHolderType: text('from_holder_type').notNull(),
  fromHolderUserId: uuid('from_holder_user_id').references(() => users.id),
  toHolderType: text('to_holder_type').notNull(),
  toHolderUserId: uuid('to_holder_user_id').references(() => users.id),
  remark: text('remark').notNull().default(''),
  recordedByUserId: uuid('recorded_by_user_id')
    .notNull()
    .references(() => users.id),
  movedAt: timestamp('moved_at', { withTimezone: true }).defaultNow().notNull(),
});

export const comments = pgTable('comments', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .notNull()
    .references(() => transactions.id),
  workflowId: uuid('workflow_id').references(() => workflows.id),
  body: text('body').notNull(),
  authorUserId: uuid('author_user_id')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const commentMentions = pgTable('comment_mentions', {
  id: uuid('id').defaultRandom().primaryKey(),
  commentId: uuid('comment_id')
    .notNull()
    .references(() => comments.id),
  mentionedUserId: uuid('mentioned_user_id').references(() => users.id),
  mentionedRoleCode: text('mentioned_role_code'),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    transactionId: uuid('transaction_id'),
    action: text('action').notNull(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id),
    actualRoleCode: text('actual_role_code').notNull(),
    nominalRoleCode: text('nominal_role_code').notNull().default(''),
    delegationId: uuid('delegation_id'),
    isActingRole: boolean('is_acting_role').notNull().default(false),
    previousStage: text('previous_stage').notNull().default(''),
    newStage: text('new_stage').notNull().default(''),
    oldValueJson: jsonb('old_value_json').$type<Record<string, unknown> | null>(),
    newValueJson: jsonb('new_value_json').$type<Record<string, unknown> | null>(),
    documentId: uuid('document_id'),
    documentVersionNo: integer('document_version_no'),
    remark: text('remark').notNull().default(''),
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('audit_tx_idx').on(t.transactionId),
    index('audit_created_idx').on(t.createdAt),
  ]
);

// ── F. Notifications, Outbox Queue & Scheduled Report Runs ──────────────────

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  recipientUserId: uuid('recipient_user_id')
    .notNull()
    .references(() => users.id),
  transactionId: uuid('transaction_id'),
  workflowId: uuid('workflow_id'),
  eventCode: text('event_code').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const notificationOutbox = pgTable('notification_outbox', {
  id: uuid('id').defaultRandom().primaryKey(),
  notificationId: uuid('notification_id').references(() => notifications.id),
  recipientEmail: text('recipient_email').notNull(),
  eventCode: text('event_code').notNull(),
  subject: text('subject').notNull(),
  bodyText: text('body_text').notNull(),
  status: text('status').notNull().default('PENDING'),
  attemptCount: integer('attempt_count').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(5),
  nextRetryAt: timestamp('next_retry_at', { withTimezone: true }).defaultNow().notNull(),
  lastError: text('last_error').notNull().default(''),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const scheduledReportRuns = pgTable(
  'scheduled_report_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reportType: text('report_type').notNull(),
    runDate: date('run_date').notNull(),
    status: text('status').notNull().default('COMPLETED'),
    recipientsCount: integer('recipients_count').notNull().default(0),
    itemsCount: integer('items_count').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }).defaultNow().notNull(),
    error: text('error').notNull().default(''),
  },
  (t) => [uniqueIndex('sched_report_date_uq').on(t.reportType, t.runDate)]
);
