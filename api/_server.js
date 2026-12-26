var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import { and as and2, desc as desc2, eq as eq5, gt, inArray as inArray2, isNull, sql as sql2 } from "drizzle-orm";
import { z } from "zod";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  auditLogs: () => auditLogs,
  bookedByMaster: () => bookedByMaster,
  bookingSources: () => bookingSources,
  changeRequests: () => changeRequests,
  commentMentions: () => commentMentions,
  comments: () => comments,
  delegations: () => delegations,
  documentVersions: () => documentVersions,
  documents: () => documents,
  exceptionOverrides: () => exceptionOverrides,
  financialChangeLogs: () => financialChangeLogs,
  financialExceptions: () => financialExceptions,
  financialVerifications: () => financialVerifications,
  inviteTokens: () => inviteTokens,
  loanCheques: () => loanCheques,
  notificationOutbox: () => notificationOutbox,
  notifications: () => notifications,
  paymentPlans: () => paymentPlans,
  physicalCustodyLogs: () => physicalCustodyLogs,
  projects: () => projects,
  roles: () => roles,
  scheduledReportRuns: () => scheduledReportRuns,
  systemSettings: () => systemSettings,
  transactionCustomers: () => transactionCustomers,
  transactionFinancials: () => transactionFinancials,
  transactions: () => transactions,
  units: () => units,
  userRoles: () => userRoles,
  users: () => users,
  workflowActions: () => workflowActions,
  workflowApprovals: () => workflowApprovals,
  workflowStageData: () => workflowStageData,
  workflowTemplates: () => workflowTemplates,
  workflows: () => workflows
});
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
  uuid
} from "drizzle-orm/pg-core";
var roles = pgTable("roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  isSystem: boolean("is_system").notNull().default(true),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  firebaseUid: text("firebase_uid").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  esignDataUrl: text("esign_data_url"),
  esignMimeType: text("esign_mime_type").notNull().default(""),
  esignUpdatedAt: timestamp("esign_updated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  deactivatedAt: timestamp("deactivated_at", { withTimezone: true })
});
var userRoles = pgTable(
  "user_roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id),
    roleId: uuid("role_id").notNull().references(() => roles.id),
    isPrimary: boolean("is_primary").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    assignedBy: uuid("assigned_by").references(() => users.id),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [uniqueIndex("user_roles_user_role_uq").on(t.userId, t.roleId)]
);
var inviteTokens = pgTable(
  "invite_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [
    uniqueIndex("invite_tokens_hash_uq").on(t.tokenHash),
    index("invite_tokens_user_idx").on(t.userId),
    index("invite_tokens_email_idx").on(t.email)
  ]
);
var delegations = pgTable("delegations", {
  id: uuid("id").defaultRandom().primaryKey(),
  originalUserId: uuid("original_user_id").notNull().references(() => users.id),
  actingUserId: uuid("acting_user_id").notNull().references(() => users.id),
  nominalRoleCode: text("nominal_role_code").notNull(),
  delegatedRoleCode: text("delegated_role_code").notNull(),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  reason: text("reason").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  revokedBy: uuid("revoked_by").references(() => users.id)
});
var projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  reraNumber: text("rera_number").notNull().default(""),
  projectStatus: text("project_status").notNull().default("Under Construction"),
  startDate: date("start_date"),
  buCompletionDate: date("bu_completion_date"),
  directSaleDeedApplicable: boolean("direct_sale_deed_applicable").notNull().default(false),
  driveFolderId: text("drive_folder_id"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var units = pgTable(
  "units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id").notNull().references(() => projects.id),
    unitNumber: text("unit_number").notNull(),
    unitType: text("unit_type").notNull().default("3 BHK"),
    areaSqft: numeric("area_sqft", { precision: 12, scale: 2 }),
    metadataJson: jsonb("metadata_json").$type().default({}),
    currentStatus: text("current_status").notNull().default("AVAILABLE"),
    activeTransactionId: uuid("active_transaction_id"),
    driveFolderId: text("drive_folder_id"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [uniqueIndex("units_project_unit_uq").on(t.projectId, t.unitNumber)]
);
var bookingSources = pgTable("booking_sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  sourceType: text("source_type").notNull().default("Standard"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var bookedByMaster = pgTable("booked_by_master", {
  id: uuid("id").defaultRandom().primaryKey(),
  canonicalName: text("canonical_name").notNull(),
  normalizedName: text("normalized_name").notNull().unique(),
  classification: text("classification").notNull().default("EMPLOYEE"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var paymentPlans = pgTable("payment_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  description: text("description").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var systemSettings = pgTable("system_settings", {
  key: text("key").primaryKey(),
  valueJson: jsonb("value_json").$type().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var workflowTemplates = pgTable(
  "workflow_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    workflowType: text("workflow_type").notNull(),
    stagesJson: jsonb("stages_json").$type().notNull(),
    versionNo: integer("version_no").notNull().default(1),
    isActiveFlow: boolean("is_active_flow").notNull().default(false),
    isSystemDefault: boolean("is_system_default").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [index("wf_tpl_type_idx").on(t.workflowType, t.isArchived)]
);
var transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    txCode: text("tx_code").notNull().unique(),
    projectId: uuid("project_id").notNull().references(() => projects.id),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    parentTransactionId: uuid("parent_transaction_id"),
    assignedCrmUserId: uuid("assigned_crm_user_id").references(() => users.id),
    bookingSourceId: uuid("booking_source_id").notNull().references(() => bookingSources.id),
    bookedById: uuid("booked_by_id").notNull().references(() => bookedByMaster.id),
    paymentPlanId: uuid("payment_plan_id").notNull().references(() => paymentPlans.id),
    bookingReferenceRemark: text("booking_reference_remark").notNull().default(""),
    clientConfirmationDate: date("client_confirmation_date").notNull(),
    onboardingDate: date("onboarding_date").notNull(),
    saleDeedValue: numeric("sale_deed_value", { precision: 15, scale: 2 }).notNull(),
    kycCaptured: boolean("kyc_captured").notNull().default(false),
    kycCapturedAt: timestamp("kyc_captured_at", { withTimezone: true }),
    kycCapturedBy: uuid("kyc_captured_by").references(() => users.id),
    isDirectSaleDeed: boolean("is_direct_sale_deed").notNull().default(false),
    directSaleDeedRemark: text("direct_sale_deed_remark").notNull().default(""),
    financialLocked: boolean("financial_locked").notNull().default(false),
    financialLockedAt: timestamp("financial_locked_at", { withTimezone: true }),
    // 5-dimension Status Model (§103)
    workflowStatus: text("workflow_status").notNull().default("Allocation Pending"),
    documentStatus: text("document_status").notNull().default("Pending"),
    financialComplianceStatus: text("financial_compliance_status").notNull().default("Not Verified"),
    handoverStatus: text("handover_status").notNull().default("Not Started"),
    overallStatus: text("overall_status").notNull().default("In Progress"),
    // Independent Physical Document Custody Snapshot (§35)
    currentPhysicalHolderType: text("current_physical_holder_type").notNull().default("CRM"),
    currentPhysicalHolderUserId: uuid("current_physical_holder_user_id").references(() => users.id),
    currentPhysicalSince: timestamp("current_physical_since", { withTimezone: true }).defaultNow().notNull(),
    currentPhysicalDocLabel: text("current_physical_doc_label").notNull().default("Allocation File"),
    isCancelled: boolean("is_cancelled").notNull().default(false),
    isSuperseded: boolean("is_superseded").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    driveFolderId: text("drive_folder_id"),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [
    index("tx_project_idx").on(t.projectId),
    index("tx_unit_idx").on(t.unitId),
    index("tx_overall_status_idx").on(t.overallStatus)
  ]
);
var transactionCustomers = pgTable("transaction_customers", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  customerName: text("customer_name").notNull(),
  versionNo: integer("version_no").notNull().default(1),
  isCurrent: boolean("is_current").notNull().default(true),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).defaultNow().notNull(),
  effectiveTo: timestamp("effective_to", { withTimezone: true }),
  changeRequestId: uuid("change_request_id"),
  createdBy: uuid("created_by").notNull().references(() => users.id)
});
var transactionFinancials = pgTable("transaction_financials", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().unique().references(() => transactions.id),
  basicAmount: numeric("basic_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  gstAmount: numeric("gst_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  runningMaintenance: numeric("running_maintenance", { precision: 15, scale: 2 }).notNull().default("0"),
  maintenanceDeposit: numeric("maintenance_deposit", { precision: 15, scale: 2 }).notNull().default("0"),
  stampDuty: numeric("stamp_duty", { precision: 15, scale: 2 }).notNull().default("0"),
  legalFees: numeric("legal_fees", { precision: 15, scale: 2 }).notNull().default("0"),
  pngGasCharges: numeric("png_gas_charges", { precision: 15, scale: 2 }).notNull().default("0"),
  tdsAmount: numeric("tds_amount", { precision: 15, scale: 2 }),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var financialVerifications = pgTable(
  "financial_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
    componentCode: text("component_code").notNull(),
    expectedAmount: numeric("expected_amount", { precision: 15, scale: 2 }),
    receiptStatus: text("receipt_status").notNull().default("PENDING"),
    verifiedByUserId: uuid("verified_by_user_id").notNull().references(() => users.id),
    verifiedNominalRole: text("verified_nominal_role").notNull(),
    verifiedActualRole: text("verified_actual_role").notNull(),
    remark: text("remark").notNull().default(""),
    verifiedAt: timestamp("verified_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [uniqueIndex("fin_verify_tx_comp_uq").on(t.transactionId, t.componentCode)]
);
var financialExceptions = pgTable("financial_exceptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  workflowId: uuid("workflow_id"),
  componentCode: text("component_code").notNull(),
  pendingAmount: numeric("pending_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  status: text("status").notNull().default("OPEN"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  resolvedBy: uuid("resolved_by").references(() => users.id),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolutionRemark: text("resolution_remark").notNull().default("")
});
var financialChangeLogs = pgTable("financial_change_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  fieldName: text("field_name").notNull(),
  oldValue: numeric("old_value", { precision: 15, scale: 2 }),
  newValue: numeric("new_value", { precision: 15, scale: 2 }),
  difference: numeric("difference", { precision: 15, scale: 2 }),
  reason: text("reason").notNull(),
  changedByUserId: uuid("changed_by_user_id").notNull().references(() => users.id),
  changedAt: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull()
});
var loanCheques = pgTable("loan_cheques", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  isAvailable: boolean("is_available").notNull().default(false),
  chequeDate: date("cheque_date"),
  bankName: text("bank_name").notNull().default(""),
  chequeNumber: text("cheque_number").notNull().default(""),
  amount: numeric("amount", { precision: 15, scale: 2 }),
  photoDocumentId: uuid("photo_document_id"),
  remark: text("remark").notNull().default(""),
  recordedBy: uuid("recorded_by").notNull().references(() => users.id),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull()
});
var workflows = pgTable(
  "workflows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
    workflowType: text("workflow_type").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    currentStageCode: text("current_stage_code").notNull(),
    currentNominalRole: text("current_nominal_role").notNull(),
    currentAssigneeUserId: uuid("current_assignee_user_id").references(() => users.id),
    stageEnteredAt: timestamp("stage_entered_at", { withTimezone: true }).defaultNow().notNull(),
    version: integer("version").notNull().default(1),
    skipReason: text("skip_reason").notNull().default(""),
    lastSentBackFlag: boolean("last_sent_back_flag").notNull().default(false),
    lastRemark: text("last_remark").notNull().default(""),
    lastActionSummary: text("last_action_summary").notNull().default(""),
    lastActorUserId: uuid("last_actor_user_id").references(() => users.id),
    driveFolderId: text("drive_folder_id"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true })
  },
  (t) => [
    index("wf_tx_idx").on(t.transactionId),
    index("wf_role_status_idx").on(t.currentNominalRole, t.status)
  ]
);
var workflowStageData = pgTable(
  "workflow_stage_data",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workflowId: uuid("workflow_id").notNull().references(() => workflows.id),
    stageCode: text("stage_code").notNull(),
    dataJson: jsonb("data_json").$type().notNull().default({}),
    updatedBy: uuid("updated_by").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [uniqueIndex("wf_stage_data_uq").on(t.workflowId, t.stageCode)]
);
var workflowActions = pgTable("workflow_actions", {
  id: uuid("id").defaultRandom().primaryKey(),
  workflowId: uuid("workflow_id").notNull().references(() => workflows.id),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  actionCode: text("action_code").notNull(),
  fromStageCode: text("from_stage_code").notNull(),
  toStageCode: text("to_stage_code").notNull(),
  nominalRoleCode: text("nominal_role_code").notNull(),
  actualRoleCode: text("actual_role_code").notNull(),
  actualUserId: uuid("actual_user_id").notNull().references(() => users.id),
  delegationId: uuid("delegation_id").references(() => delegations.id),
  isActingRole: boolean("is_acting_role").notNull().default(false),
  remark: text("remark").notNull().default(""),
  esignDataUrl: text("esign_data_url"),
  esignCapturedAt: timestamp("esign_captured_at", { withTimezone: true }),
  payloadJson: jsonb("payload_json").$type().default({}),
  ipAddress: text("ip_address").notNull().default(""),
  userAgent: text("user_agent").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var workflowApprovals = pgTable("workflow_approvals", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  workflowId: uuid("workflow_id").notNull().references(() => workflows.id),
  approvalGateCode: text("approval_gate_code").notNull(),
  decision: text("decision").notNull(),
  nominalRoleCode: text("nominal_role_code").notNull(),
  actualRoleCode: text("actual_role_code").notNull(),
  actualUserId: uuid("actual_user_id").notNull().references(() => users.id),
  delegationId: uuid("delegation_id").references(() => delegations.id),
  isActingRole: boolean("is_acting_role").notNull().default(false),
  remark: text("remark").notNull().default(""),
  esignDataUrl: text("esign_data_url"),
  decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull()
});
var exceptionOverrides = pgTable("exception_overrides", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  workflowId: uuid("workflow_id").notNull().references(() => workflows.id),
  stageCode: text("stage_code").notNull(),
  exceptionCode: text("exception_code").notNull(),
  grantedByRole: text("granted_by_role").notNull(),
  grantedByUserId: uuid("granted_by_user_id").notNull().references(() => users.id),
  reason: text("reason").notNull(),
  grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull()
});
var changeRequests = pgTable("change_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  requestType: text("request_type").notNull(),
  workflowId: uuid("workflow_id").notNull().references(() => workflows.id),
  status: text("status").notNull().default("PENDING"),
  requestDate: date("request_date").notNull(),
  reason: text("reason").notNull(),
  hasFinancialImplication: boolean("has_financial_implication").notNull().default(false),
  financialImpactText: text("financial_impact_text").notNull().default(""),
  oldSnapshotJson: jsonb("old_snapshot_json").$type().default({}),
  proposedDataJson: jsonb("proposed_data_json").$type().default({}),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true })
});
var documents = pgTable("documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  workflowId: uuid("workflow_id").references(() => workflows.id),
  docType: text("doc_type").notNull(),
  currentVersionNo: integer("current_version_no").notNull().default(0),
  currentVersionId: uuid("current_version_id"),
  status: text("status").notNull().default("ACTIVE"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var documentVersions = pgTable("document_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  documentId: uuid("document_id").notNull().references(() => documents.id),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  versionNo: integer("version_no").notNull(),
  originalFilename: text("original_filename").notNull(),
  storedFilename: text("stored_filename").notNull(),
  storagePath: text("storage_path").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  sha256Hash: text("sha256_hash").notNull(),
  driveFileId: text("drive_file_id").notNull(),
  driveFolderPath: text("drive_folder_path").notNull(),
  driveWebViewLink: text("drive_web_view_link").notNull().default(""),
  replaceReason: text("replace_reason").notNull().default("Initial upload"),
  uploadedByUserId: uuid("uploaded_by_user_id").notNull().references(() => users.id),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).defaultNow().notNull()
});
var physicalCustodyLogs = pgTable("physical_custody_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  workflowId: uuid("workflow_id").references(() => workflows.id),
  documentLabel: text("document_label").notNull(),
  fromHolderType: text("from_holder_type").notNull(),
  fromHolderUserId: uuid("from_holder_user_id").references(() => users.id),
  toHolderType: text("to_holder_type").notNull(),
  toHolderUserId: uuid("to_holder_user_id").references(() => users.id),
  remark: text("remark").notNull().default(""),
  recordedByUserId: uuid("recorded_by_user_id").notNull().references(() => users.id),
  movedAt: timestamp("moved_at", { withTimezone: true }).defaultNow().notNull()
});
var comments = pgTable("comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id),
  workflowId: uuid("workflow_id").references(() => workflows.id),
  body: text("body").notNull(),
  authorUserId: uuid("author_user_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var commentMentions = pgTable("comment_mentions", {
  id: uuid("id").defaultRandom().primaryKey(),
  commentId: uuid("comment_id").notNull().references(() => comments.id),
  mentionedUserId: uuid("mentioned_user_id").references(() => users.id),
  mentionedRoleCode: text("mentioned_role_code")
});
var auditLogs = pgTable(
  "audit_logs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    transactionId: uuid("transaction_id"),
    action: text("action").notNull(),
    actorUserId: uuid("actor_user_id").notNull().references(() => users.id),
    actualRoleCode: text("actual_role_code").notNull(),
    nominalRoleCode: text("nominal_role_code").notNull().default(""),
    delegationId: uuid("delegation_id"),
    isActingRole: boolean("is_acting_role").notNull().default(false),
    previousStage: text("previous_stage").notNull().default(""),
    newStage: text("new_stage").notNull().default(""),
    oldValueJson: jsonb("old_value_json").$type(),
    newValueJson: jsonb("new_value_json").$type(),
    documentId: uuid("document_id"),
    documentVersionNo: integer("document_version_no"),
    remark: text("remark").notNull().default(""),
    ipAddress: text("ip_address").notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [
    index("audit_tx_idx").on(t.transactionId),
    index("audit_created_idx").on(t.createdAt)
  ]
);
var notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  recipientUserId: uuid("recipient_user_id").notNull().references(() => users.id),
  transactionId: uuid("transaction_id"),
  workflowId: uuid("workflow_id"),
  eventCode: text("event_code").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var notificationOutbox = pgTable("notification_outbox", {
  id: uuid("id").defaultRandom().primaryKey(),
  notificationId: uuid("notification_id").references(() => notifications.id),
  recipientEmail: text("recipient_email").notNull(),
  eventCode: text("event_code").notNull(),
  subject: text("subject").notNull(),
  bodyText: text("body_text").notNull(),
  status: text("status").notNull().default("PENDING"),
  attemptCount: integer("attempt_count").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(5),
  nextRetryAt: timestamp("next_retry_at", { withTimezone: true }).defaultNow().notNull(),
  lastError: text("last_error").notNull().default(""),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var scheduledReportRuns = pgTable(
  "scheduled_report_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportType: text("report_type").notNull(),
    runDate: date("run_date").notNull(),
    status: text("status").notNull().default("COMPLETED"),
    recipientsCount: integer("recipients_count").notNull().default(0),
    itemsCount: integer("items_count").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }).defaultNow().notNull(),
    error: text("error").notNull().default("")
  },
  (t) => [uniqueIndex("sched_report_date_uq").on(t.reportType, t.runDate)]
);

// src/db/index.ts
function resolveSslOption(connectionString) {
  const override = process.env["DATABASE_SSL"]?.toLowerCase();
  if (override === "false" || override === "0") return false;
  if (override === "true" || override === "1") return { rejectUnauthorized: false };
  if (!connectionString) return void 0;
  const lower = connectionString.toLowerCase();
  if (lower.includes("sslmode=disable") || lower.includes("localhost") || lower.includes("127.0.0.1")) {
    return false;
  }
  return { rejectUnauthorized: false };
}
var createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = (process.env["DATABASE_URL"] || process.env["POSTGRES_URL"] || process.env["POSTGRES_PRISMA_URL"] || process.env["DATABASE_URL_UNPOOLED"] || process.env["POSTGRES_URL_NON_POOLING"])?.trim();
    const maxConnections = 10;
    const host = process.env["SQL_HOST"] || process.env["PGHOST"];
    const user = process.env["SQL_USER"] || process.env["PGUSER"] || process.env["POSTGRES_USER"];
    const password = process.env["SQL_PASSWORD"] || process.env["PGPASSWORD"] || process.env["POSTGRES_PASSWORD"];
    const database = process.env["SQL_DB_NAME"] || process.env["PGDATABASE"] || process.env["POSTGRES_DATABASE"];
    const useSsl = Boolean(!process.env["SQL_HOST"] && process.env["PGHOST"]);
    global._postgresPool = databaseUrl ? new Pool({
      connectionString: databaseUrl,
      ssl: resolveSslOption(databaseUrl),
      max: maxConnections,
      idleTimeoutMillis: 3e4,
      connectionTimeoutMillis: 15e3
    }) : new Pool({
      host,
      user,
      password,
      database,
      ...useSsl ? { ssl: { rejectUnauthorized: false } } : {},
      max: maxConnections,
      connectionTimeoutMillis: 15e3
    });
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/db/service.ts
import { and, eq, inArray, sql } from "drizzle-orm";

// src/shared/types.ts
var ROLE_CODES = [
  "SUPER_ADMIN",
  "CRM",
  "CRM_EXECUTIVE",
  "CSO",
  "MANAGEMENT",
  "LEGAL_EXECUTIVE",
  "LEGAL_MANAGER",
  "CFO",
  "ADMIN_EXECUTIVE"
];
var SEEDED_SUPER_ADMIN_EMAIL = "patelhet.0507@gmail.com";
var ROLE_TITLES = {
  SUPER_ADMIN: "Super Admin",
  CRM: "CRM",
  CRM_EXECUTIVE: "CRM Executive",
  CSO: "CSO \u2014 Chief Sales Officer",
  MANAGEMENT: "Management",
  LEGAL_EXECUTIVE: "Legal Executive",
  LEGAL_MANAGER: "Legal Manager",
  CFO: "CFO",
  ADMIN_EXECUTIVE: "Admin Executive"
};
var WORKFLOW_TYPES = [
  "ALLOCATION",
  "ATS",
  "SALE_DEED",
  "CANCELLATION",
  "UNIT_CHANGE",
  "CUSTOMER_CHANGE"
];
var UNIT_STATUS_LABELS = {
  AVAILABLE: "Available",
  ALLOCATION_PENDING: "Allocation Pending",
  ALLOCATION_APPROVED: "Allocation Approved",
  ATS_IN_PROCESS: "ATS in Process",
  ATS_REGISTERED: "ATS Registered",
  SALE_DEED_IN_PROCESS: "Sale Deed in Process",
  SALE_DEED_REGISTERED: "Sale Deed Registered",
  FINANCIAL_EXCEPTION: "Financial Exception",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  UNIT_CHANGED: "Unit Changed",
  SUPERSEDED: "Superseded"
};
var FINANCIAL_COMPONENTS = [
  "BASIC_AMOUNT",
  "GST_AMOUNT",
  "RUNNING_MAINTENANCE",
  "MAINTENANCE_DEPOSIT",
  "STAMP_DUTY",
  "LEGAL_FEES",
  "PNG_GAS_CHARGES",
  "TDS_AMOUNT"
];
var FINANCIAL_COMPONENT_LABELS = {
  BASIC_AMOUNT: "Basic Amount",
  GST_AMOUNT: "GST Amount",
  RUNNING_MAINTENANCE: "Running Maintenance",
  MAINTENANCE_DEPOSIT: "Maintenance Deposit",
  STAMP_DUTY: "Stamp Duty",
  LEGAL_FEES: "Legal Fees",
  PNG_GAS_CHARGES: "PNG Gas Connection Charges",
  TDS_AMOUNT: "TDS Amount"
};
var FINANCIAL_FIELD_MAP = {
  BASIC_AMOUNT: "basicAmount",
  GST_AMOUNT: "gstAmount",
  RUNNING_MAINTENANCE: "runningMaintenance",
  MAINTENANCE_DEPOSIT: "maintenanceDeposit",
  STAMP_DUTY: "stampDuty",
  LEGAL_FEES: "legalFees",
  PNG_GAS_CHARGES: "pngGasCharges",
  TDS_AMOUNT: "tdsAmount"
};
var ACTION_CODES = [
  "SUBMIT",
  "REQUEST_EXECUTION",
  "APPROVE",
  "COMPLETE",
  "SEND_BACK",
  "SKIP_BY_EXCEPTION",
  "REOPEN"
];
var DOC_TYPES = [
  "CCF",
  "ATS_CUSTOMER_EMAIL_PDF",
  "REGISTERED_ATS_SCAN",
  "REGISTERED_SD_SCAN",
  "ATS_HANDOVER_COPY",
  "SD_HANDOVER_COPY",
  "LOAN_CHEQUE_PHOTO",
  "CHANGE_SUPPORT_DOC"
];
var PHYSICAL_HOLDER_TYPES = [
  "CRM",
  "CRM_EXECUTIVE",
  "LEGAL_EXECUTIVE",
  "LEGAL_MANAGER",
  "CFO",
  "ADMIN_EXECUTIVE",
  "CUSTOMER",
  "SRO",
  "ACCOUNTS",
  "EXTERNAL"
];
var PHYSICAL_HOLDER_LABELS = {
  CRM: "CRM",
  CRM_EXECUTIVE: "CRM Executive",
  LEGAL_EXECUTIVE: "Legal Executive",
  LEGAL_MANAGER: "Legal Manager",
  CFO: "CFO",
  ADMIN_EXECUTIVE: "Admin Executive",
  CUSTOMER: "Customer",
  SRO: "SRO Office",
  ACCOUNTS: "Accounts Dept.",
  EXTERNAL: "External / Courier"
};
var ALLOWED_DELEGATION_MATRIX = {
  LEGAL_EXECUTIVE: ["CRM", "LEGAL_MANAGER"],
  LEGAL_MANAGER: ["CRM", "CFO"],
  CFO: ["MANAGEMENT"]
};
var REPORT_DEFINITIONS = [
  { key: "unit-status", title: "Unit Status Report", category: "Operations" },
  { key: "workflow-pending", title: "Workflow Pending Report", category: "Operations" },
  { key: "department-pending", title: "Department Pending Report", category: "Operations" },
  { key: "user-pending", title: "User Pending Report", category: "Operations" },
  { key: "financial-exception", title: "Financial Exception Report", category: "Financial" },
  { key: "registration", title: "Registration Report", category: "Legal" },
  { key: "customer-handover", title: "Customer Handover Report", category: "Operations" },
  { key: "cancellation", title: "Cancellation Report", category: "Exceptions" },
  { key: "unit-change", title: "Unit Change Report", category: "Exceptions" },
  { key: "customer-change", title: "Customer Change Report", category: "Exceptions" },
  { key: "direct-sale-deed", title: "Direct Sale Deed Report", category: "Exceptions" },
  { key: "management-exception", title: "Management Exception Report", category: "Governance" },
  { key: "super-admin-financial-change", title: "Super Admin Financial Change Report", category: "Financial" },
  { key: "legal-manager-acting", title: "Legal Manager Acting Report", category: "Governance" },
  { key: "physical-custody", title: "Physical Document Custody Report", category: "Custody" },
  { key: "complete-audit", title: "Complete Audit Report", category: "Governance" },
  { key: "booking-source", title: "Booking Source Report", category: "Sales" },
  { key: "booked-by", title: "Booked By Report", category: "Sales" },
  { key: "payment-plan", title: "Payment Plan Report", category: "Sales" }
];

// src/shared/workflowEngine.ts
var WORKFLOW_DEFINITIONS = {
  ALLOCATION: {
    type: "ALLOCATION",
    label: "Unit Allocation",
    initialStage: "ALLOC_DRAFT",
    stages: [
      {
        code: "ALLOC_DRAFT",
        name: "Initial Unit Allocation Draft",
        sequenceOrder: 1,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ["CCF"],
        forwardActionCode: "SUBMIT",
        nextStageOnForward: "ALLOC_CSO_APPROVAL",
        sendBackTargets: [],
        actionLabel: "Submit for CSO Approval"
      },
      {
        code: "ALLOC_CSO_APPROVAL",
        name: "CSO Allocation Approval",
        sequenceOrder: 2,
        nominalRole: "CSO",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "ALLOC_CSO",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "ALLOC_MGMT_APPROVAL",
        sendBackTargets: ["ALLOC_DRAFT"],
        actionLabel: "Approve Allocation"
      },
      {
        code: "ALLOC_MGMT_APPROVAL",
        name: "Unit Allocation Management Approval",
        sequenceOrder: 3,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "ALLOC_MGMT",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "ALLOC_COMPLETED",
        sendBackTargets: ["ALLOC_CSO_APPROVAL", "ALLOC_DRAFT"],
        actionLabel: "Approve Unit Allocation"
      },
      {
        code: "ALLOC_COMPLETED",
        name: "Allocation Approved & Financials Locked",
        sequenceOrder: 4,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: []
      }
    ]
  },
  ATS: {
    type: "ATS",
    label: "Agreement to Sale (ATS)",
    initialStage: "ATS_INITIATION",
    stages: [
      {
        code: "ATS_INITIATION",
        name: "Request ATS Execution Approval",
        sequenceOrder: 1,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: "REQUEST_EXECUTION",
        nextStageOnForward: "ATS_MGMT_APPROVAL",
        sendBackTargets: [],
        actionLabel: "Request ATS Execution Approval"
      },
      {
        code: "ATS_MGMT_APPROVAL",
        name: "ATS Management Approval",
        sequenceOrder: 2,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "ATS_MGMT",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "ATS_CUSTOMER_EMAIL_APPROVAL",
        sendBackTargets: ["ATS_INITIATION"],
        actionLabel: "Approve ATS Execution"
      },
      {
        code: "ATS_CUSTOMER_EMAIL_APPROVAL",
        name: "Customer ATS Draft Email Approval",
        sequenceOrder: 3,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ["ATS_CUSTOMER_EMAIL_PDF"],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "ATS_LEGAL_PREP_GARVI",
        sendBackTargets: [],
        actionLabel: "Confirm Customer Email Approval"
      },
      {
        code: "ATS_LEGAL_PREP_GARVI",
        name: "ATS Print & Garvi Process",
        sequenceOrder: 4,
        nominalRole: "LEGAL_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["CRM", "LEGAL_MANAGER"],
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "ATS_LEGAL_VERIFICATION",
        sendBackTargets: [],
        actionLabel: "Submit Garvi Reference to Legal Manager"
      },
      {
        code: "ATS_LEGAL_VERIFICATION",
        name: "Legal Manager ATS Verification",
        sequenceOrder: 5,
        nominalRole: "LEGAL_MANAGER",
        standingActingRoles: ["CRM", "CFO"],
        allowDelegation: true,
        delegationTargets: ["CRM", "CFO"],
        requiredDocTypes: [],
        approvalGateCode: "ATS_LEGAL_VERIFY",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "ATS_CFO_LEDGER_CHECK",
        sendBackTargets: ["ATS_LEGAL_PREP_GARVI", "ATS_CUSTOMER_EMAIL_APPROVAL"],
        actionLabel: "Approve Legal Verification"
      },
      {
        code: "ATS_CFO_LEDGER_CHECK",
        name: "CFO ATS Ledger Check",
        sequenceOrder: 6,
        nominalRole: "CFO",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["MANAGEMENT"],
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "ATS_CUSTOMER_SIGNATURE",
        sendBackTargets: ["ATS_LEGAL_VERIFICATION", "ATS_LEGAL_PREP_GARVI"],
        actionLabel: "Confirm Ledger Verified"
      },
      {
        code: "ATS_CUSTOMER_SIGNATURE",
        name: "Customer ATS Signature",
        sequenceOrder: 7,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "ATS_LEGAL_FINAL_VERIFICATION",
        sendBackTargets: [],
        actionLabel: "Confirm Customer Signature Obtained"
      },
      {
        code: "ATS_LEGAL_FINAL_VERIFICATION",
        name: "Legal Manager Final ATS Verification",
        sequenceOrder: 8,
        nominalRole: "LEGAL_MANAGER",
        standingActingRoles: ["CRM", "CFO"],
        allowDelegation: true,
        delegationTargets: ["CRM", "CFO"],
        requiredDocTypes: [],
        approvalGateCode: "ATS_LEGAL_FINAL",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "ATS_SRO_REGISTRATION",
        sendBackTargets: ["ATS_CUSTOMER_SIGNATURE", "ATS_LEGAL_PREP_GARVI"],
        actionLabel: "Approve Final Legal Verification"
      },
      {
        code: "ATS_SRO_REGISTRATION",
        name: "ATS SRO Registration Details",
        sequenceOrder: 9,
        nominalRole: "LEGAL_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["CRM", "LEGAL_MANAGER"],
        configurableRoleKey: "sroEntryRole",
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "ATS_ADMIN_SCAN",
        sendBackTargets: [],
        actionLabel: "Save SRO Registration"
      },
      {
        code: "ATS_ADMIN_SCAN",
        name: "Admin ATS Scan & Sales Close",
        sequenceOrder: 10,
        nominalRole: "ADMIN_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ["REGISTERED_ATS_SCAN"],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "ATS_SCAN_CHECK",
        sendBackTargets: [],
        actionLabel: "Complete Scan & Sales Close"
      },
      {
        code: "ATS_SCAN_CHECK",
        name: "CRM Executive Scan Check",
        sequenceOrder: 11,
        nominalRole: "CRM_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: "APPROVE",
        nextStageOnForward: "ATS_CUSTOMER_HANDOVER",
        sendBackTargets: ["ATS_ADMIN_SCAN"],
        actionLabel: "Mark Scan Verified"
      },
      {
        code: "ATS_CUSTOMER_HANDOVER",
        name: "ATS Customer Handover",
        sequenceOrder: 12,
        nominalRole: "CRM_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ["ATS_HANDOVER_COPY"],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "ATS_COMPLETED",
        sendBackTargets: [],
        actionLabel: "Complete Customer Handover"
      },
      {
        code: "ATS_COMPLETED",
        name: "ATS Completed",
        sequenceOrder: 13,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: []
      }
    ]
  },
  SALE_DEED: {
    type: "SALE_DEED",
    label: "Sale Deed",
    initialStage: "SD_INITIATION",
    stages: [
      {
        code: "SD_INITIATION",
        name: "Request Sale Deed Execution Approval",
        sequenceOrder: 1,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: "REQUEST_EXECUTION",
        nextStageOnForward: "SD_MGMT_APPROVAL",
        sendBackTargets: [],
        actionLabel: "Request Sale Deed Execution Approval"
      },
      {
        code: "SD_MGMT_APPROVAL",
        name: "Sale Deed Management Approval",
        sequenceOrder: 2,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "SD_MGMT",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "SD_LEGAL_PREP_GARVI",
        sendBackTargets: ["SD_INITIATION"],
        actionLabel: "Approve Sale Deed Execution"
      },
      {
        code: "SD_LEGAL_PREP_GARVI",
        name: "Sale Deed Legal Prep & Garvi Process",
        sequenceOrder: 3,
        nominalRole: "LEGAL_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["CRM", "LEGAL_MANAGER"],
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "SD_LEGAL_VERIFICATION",
        sendBackTargets: [],
        actionLabel: "Submit Garvi Reference to Legal Manager"
      },
      {
        code: "SD_LEGAL_VERIFICATION",
        name: "Legal Manager Sale Deed Verification",
        sequenceOrder: 4,
        nominalRole: "LEGAL_MANAGER",
        standingActingRoles: ["CRM", "CFO"],
        allowDelegation: true,
        delegationTargets: ["CRM", "CFO"],
        requiredDocTypes: [],
        approvalGateCode: "SD_LEGAL_VERIFY",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "SD_CFO_RECEIPT_CHECK",
        sendBackTargets: ["SD_LEGAL_PREP_GARVI"],
        actionLabel: "Approve Legal Verification"
      },
      {
        code: "SD_CFO_RECEIPT_CHECK",
        name: "CFO Financial Receipt Verification",
        sequenceOrder: 5,
        nominalRole: "CFO",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["MANAGEMENT"],
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "SD_CUSTOMER_SIGNATURE",
        sendBackTargets: ["SD_LEGAL_VERIFICATION", "SD_LEGAL_PREP_GARVI"],
        actionLabel: "Complete CFO Financial Verification"
      },
      {
        code: "SD_CUSTOMER_SIGNATURE",
        name: "Customer Sale Deed Signature",
        sequenceOrder: 6,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "SD_LEGAL_FINAL_VERIFICATION",
        sendBackTargets: [],
        actionLabel: "Confirm Customer Signature Obtained"
      },
      {
        code: "SD_LEGAL_FINAL_VERIFICATION",
        name: "Legal Manager Final Sale Deed Verification",
        sequenceOrder: 7,
        nominalRole: "LEGAL_MANAGER",
        standingActingRoles: ["CRM", "CFO"],
        allowDelegation: true,
        delegationTargets: ["CRM", "CFO"],
        requiredDocTypes: [],
        approvalGateCode: "SD_LEGAL_FINAL",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "SD_SRO_REGISTRATION",
        sendBackTargets: ["SD_CUSTOMER_SIGNATURE", "SD_LEGAL_PREP_GARVI"],
        actionLabel: "Approve Final Legal Verification"
      },
      {
        code: "SD_SRO_REGISTRATION",
        name: "Sale Deed SRO Registration Details",
        sequenceOrder: 8,
        nominalRole: "LEGAL_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["CRM", "LEGAL_MANAGER"],
        configurableRoleKey: "sroEntryRole",
        requiredDocTypes: [],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "SD_INDEX2_CERTIFIED_COPY",
        sendBackTargets: [],
        actionLabel: "Save SRO Registration"
      },
      {
        code: "SD_INDEX2_CERTIFIED_COPY",
        name: "Index II & Certified Copy Confirmation",
        sequenceOrder: 9,
        nominalRole: "LEGAL_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["CRM", "LEGAL_MANAGER"],
        requiredDocTypes: [],
        isSkippableByException: true,
        skipExceptionCode: "SKIP_INDEX_II_CERTIFIED_COPY",
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "SD_ADMIN_SCAN",
        sendBackTargets: [],
        actionLabel: "Confirm Index II & Certified Copy Downloaded"
      },
      {
        code: "SD_ADMIN_SCAN",
        name: "Admin Sale Deed Scan & Sales Close",
        sequenceOrder: 10,
        nominalRole: "ADMIN_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ["REGISTERED_SD_SCAN"],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "SD_SCAN_CHECK",
        sendBackTargets: [],
        actionLabel: "Complete Scan & Sales Close"
      },
      {
        code: "SD_SCAN_CHECK",
        name: "CRM Executive Final Scan Check",
        sequenceOrder: 11,
        nominalRole: "CRM_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: "APPROVE",
        nextStageOnForward: "SD_CUSTOMER_HANDOVER",
        sendBackTargets: ["SD_ADMIN_SCAN"],
        actionLabel: "Mark Scan Verified"
      },
      {
        code: "SD_CUSTOMER_HANDOVER",
        name: "Sale Deed Customer Handover",
        sequenceOrder: 12,
        nominalRole: "CRM_EXECUTIVE",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ["SD_HANDOVER_COPY"],
        forwardActionCode: "COMPLETE",
        nextStageOnForward: "SD_COMPLETED",
        sendBackTargets: [],
        actionLabel: "Complete Final Handover & Close"
      },
      {
        code: "SD_COMPLETED",
        name: "Sale Deed Completed",
        sequenceOrder: 13,
        nominalRole: "CRM",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: []
      }
    ]
  },
  CANCELLATION: {
    type: "CANCELLATION",
    label: "Cancellation Request",
    initialStage: "CANC_MGMT_APPROVAL",
    stages: [
      {
        code: "CANC_MGMT_APPROVAL",
        name: "Management Cancellation Approval",
        sequenceOrder: 1,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "CANC_MGMT",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "CANC_CFO_APPROVAL",
        sendBackTargets: [],
        actionLabel: "Approve Cancellation"
      },
      {
        code: "CANC_CFO_APPROVAL",
        name: "CFO Refund / Financial Impact Approval",
        sequenceOrder: 2,
        nominalRole: "CFO",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["MANAGEMENT"],
        requiredDocTypes: [],
        approvalGateCode: "CANC_CFO",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "CANC_APPROVED",
        sendBackTargets: ["CANC_MGMT_APPROVAL"],
        actionLabel: "Approve Financial Implications"
      },
      {
        code: "CANC_APPROVED",
        name: "Cancellation Approved",
        sequenceOrder: 3,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: []
      }
    ]
  },
  UNIT_CHANGE: {
    type: "UNIT_CHANGE",
    label: "Unit Change Request",
    initialStage: "UC_CSO_APPROVAL",
    stages: [
      {
        code: "UC_CSO_APPROVAL",
        name: "CSO Unit Change Approval",
        sequenceOrder: 1,
        nominalRole: "CSO",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "UC_CSO",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "UC_MGMT_APPROVAL",
        sendBackTargets: [],
        actionLabel: "Approve Unit Change"
      },
      {
        code: "UC_MGMT_APPROVAL",
        name: "Management Unit Change Approval",
        sequenceOrder: 2,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "UC_MGMT",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "UC_CFO_APPROVAL",
        sendBackTargets: ["UC_CSO_APPROVAL"],
        actionLabel: "Approve Unit Change"
      },
      {
        code: "UC_CFO_APPROVAL",
        name: "CFO Financial Impact Approval",
        sequenceOrder: 3,
        nominalRole: "CFO",
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ["MANAGEMENT"],
        requiredDocTypes: [],
        approvalGateCode: "UC_CFO",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "UC_APPROVED",
        sendBackTargets: ["UC_MGMT_APPROVAL"],
        actionLabel: "Confirm Financial Impact & Approve"
      },
      {
        code: "UC_APPROVED",
        name: "Unit Change Completed",
        sequenceOrder: 4,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: []
      }
    ]
  },
  CUSTOMER_CHANGE: {
    type: "CUSTOMER_CHANGE",
    label: "Customer Change Request",
    initialStage: "CC_MGMT_APPROVAL",
    stages: [
      {
        code: "CC_MGMT_APPROVAL",
        name: "Management Customer Change Approval",
        sequenceOrder: 1,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: "CC_MGMT",
        forwardActionCode: "APPROVE",
        nextStageOnForward: "CC_APPROVED",
        sendBackTargets: [],
        actionLabel: "Approve Customer Change"
      },
      {
        code: "CC_APPROVED",
        name: "Customer Change Completed",
        sequenceOrder: 2,
        nominalRole: "MANAGEMENT",
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: []
      }
    ]
  }
};
var REQUIRED_MGMT_GATES = {
  ALLOCATION: "ALLOC_MGMT",
  ATS: "ATS_MGMT",
  SALE_DEED: "SD_MGMT"
};
function canEditWorkflowFlows(actorRoles, isSuperAdmin, designatedRoles) {
  if (isSuperAdmin) return true;
  if (actorRoles.includes("ADMIN_EXECUTIVE")) return true;
  return actorRoles.some((r) => designatedRoles.includes(r));
}
function resolveWorkflowStages(type, customDefinitions) {
  const override = customDefinitions?.[type];
  if (override && Array.isArray(override) && override.length > 0) {
    return override;
  }
  return WORKFLOW_DEFINITIONS[type]?.stages ?? [];
}
function resolveWorkflowSpec(type, customDefinitions) {
  const base = WORKFLOW_DEFINITIONS[type];
  const stages = resolveWorkflowStages(type, customDefinitions);
  return {
    type,
    label: base?.label ?? type,
    initialStage: stages[0]?.code ?? base?.initialStage ?? "",
    stages
  };
}
function validateWorkflowFlowConfig(workflowType, stages) {
  const errors = [];
  if (!Array.isArray(stages) || stages.length < 2) {
    return { valid: false, errors: ["A workflow must contain at least 2 stages (an active stage and a terminal stage)."] };
  }
  const seenCodes = /* @__PURE__ */ new Set();
  const seenGates = /* @__PURE__ */ new Set();
  const codeRegex = /^[A-Z0-9_]{2,64}$/;
  const validRoles = new Set(ROLE_CODES);
  const validDocs = new Set(DOC_TYPES);
  const validActions = new Set(ACTION_CODES);
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    const label = s?.code ? `"${s.code}"` : `Stage #${i + 1}`;
    if (!s || typeof s.code !== "string" || !codeRegex.test(s.code)) {
      errors.push(`${label}: Stage code must be 2\u201364 uppercase letters, numbers, or underscores.`);
      continue;
    }
    if (seenCodes.has(s.code)) {
      errors.push(`Duplicate stage code "${s.code}". Each stage must have a unique code.`);
    }
    seenCodes.add(s.code);
    if (!s.name || !s.name.trim()) {
      errors.push(`Stage ${label}: Display name is required.`);
    }
    if (!validRoles.has(s.nominalRole)) {
      errors.push(`Stage ${label}: Invalid nominal role "${String(s.nominalRole)}".`);
    }
    if (Array.isArray(s.standingActingRoles)) {
      for (const ar of s.standingActingRoles) {
        if (!validRoles.has(ar)) {
          errors.push(`Stage ${label}: Invalid standing acting role "${String(ar)}".`);
        }
      }
    }
    if (Array.isArray(s.delegationTargets)) {
      for (const dt of s.delegationTargets) {
        if (!validRoles.has(dt)) {
          errors.push(`Stage ${label}: Invalid delegation target role "${String(dt)}".`);
        }
      }
    }
    if (Array.isArray(s.requiredDocTypes)) {
      for (const doc of s.requiredDocTypes) {
        if (!validDocs.has(doc)) {
          errors.push(`Stage ${label}: Invalid required document type "${String(doc)}".`);
        }
      }
    }
    const rawForward = String(s.forwardActionCode ?? "");
    if (rawForward.toUpperCase() === "REJECT" || s.code.toUpperCase() === "REJECT") {
      errors.push(`Stage ${label}: "REJECT" is prohibited by Spec \xA770. Use Send Back with a mandatory remark instead.`);
    }
    if (typeof s.actionLabel === "string" && /\breject\b/i.test(s.actionLabel)) {
      errors.push(`Stage ${label}: Action label cannot use "Reject" (Spec \xA770). Use Approve, Complete, or Send Back.`);
    }
    if (s.approvalGateCode) {
      if (seenGates.has(s.approvalGateCode)) {
        errors.push(`Duplicate approval gate code "${s.approvalGateCode}". Each approval gate must be unique.`);
      }
      seenGates.add(s.approvalGateCode);
    }
    if (!s.isTerminal) {
      if (!rawForward || !validActions.has(rawForward) || rawForward === "SEND_BACK" || rawForward === "SKIP_BY_EXCEPTION" || rawForward === "REOPEN") {
        errors.push(`Stage ${label}: Non-terminal stages must use a forward action (SUBMIT, REQUEST_EXECUTION, APPROVE, or COMPLETE).`);
      }
    }
  }
  const requiredGate = REQUIRED_MGMT_GATES[workflowType];
  if (requiredGate) {
    const gateStage = stages.find((s) => s.approvalGateCode === requiredGate);
    if (!gateStage) {
      errors.push(
        `Mandatory Management approval gate "${requiredGate}" is required for ${workflowType} and cannot be removed or merged (Spec \xA722).`
      );
    } else if (gateStage.isTerminal) {
      errors.push(`Mandatory approval gate stage "${gateStage.code}" cannot be a terminal stage.`);
    } else if (gateStage.nominalRole !== "MANAGEMENT") {
      errors.push(`Mandatory approval gate stage "${gateStage.code}" must remain assigned to MANAGEMENT.`);
    }
  }
  if (stages[0]?.isTerminal) {
    errors.push("The first (initial) stage cannot be a terminal stage.");
  }
  const terminalCodes = new Set(stages.filter((s) => s.isTerminal).map((s) => s.code));
  if (terminalCodes.size === 0) {
    errors.push("At least one terminal (completion) stage is required.");
  }
  const stageMap = /* @__PURE__ */ new Map();
  for (const s of stages) {
    if (s?.code) stageMap.set(s.code, s);
  }
  for (const s of stages) {
    if (!s?.code) continue;
    if (!s.isTerminal) {
      if (!s.nextStageOnForward || !stageMap.has(s.nextStageOnForward)) {
        errors.push(`Stage "${s.code}": Forward target "${s.nextStageOnForward ?? "(none)"}" does not match any stage in this flow.`);
      } else if (s.nextStageOnForward === s.code) {
        errors.push(`Stage "${s.code}": Forward target cannot loop back to itself.`);
      }
    }
    if (Array.isArray(s.sendBackTargets)) {
      for (const target of s.sendBackTargets) {
        if (!stageMap.has(target)) {
          errors.push(`Stage "${s.code}": Send-back target "${target}" does not match any stage in this flow.`);
        } else if (target === s.code) {
          errors.push(`Stage "${s.code}": Send-back target cannot reference itself.`);
        }
      }
    }
  }
  if (stages[0]?.code && terminalCodes.size > 0) {
    const visited = /* @__PURE__ */ new Set();
    const queue = [stages[0].code];
    let reachesTerminal = false;
    while (queue.length > 0) {
      const code = queue.shift();
      if (visited.has(code)) continue;
      visited.add(code);
      if (terminalCodes.has(code)) {
        reachesTerminal = true;
        break;
      }
      const st = stageMap.get(code);
      if (st?.nextStageOnForward && stageMap.has(st.nextStageOnForward) && !visited.has(st.nextStageOnForward)) {
        queue.push(st.nextStageOnForward);
      }
    }
    if (!reachesTerminal) {
      errors.push("Workflow has no valid forward path from the initial stage to a terminal completion stage.");
    }
  }
  return { valid: errors.length === 0, errors };
}
function getStageDef(type, stageCode, customDefinitions) {
  return resolveWorkflowStages(type, customDefinitions).find((s) => s.code === stageCode);
}
function getEffectiveNominalRole(stage, settings) {
  if (stage.configurableRoleKey === "sroEntryRole" && settings?.sroEntryRole) {
    return settings.sroEntryRole;
  }
  return stage.nominalRole;
}
function canDelegateRole(nominalRole, targetRole) {
  const allowed = ALLOWED_DELEGATION_MATRIX[nominalRole] ?? [];
  return allowed.includes(targetRole);
}
function authorizeStageAction(params) {
  const now = params.now ?? /* @__PURE__ */ new Date();
  const effectiveRole = getEffectiveNominalRole(params.stage, params.settings);
  if (params.actorRoles.includes(effectiveRole)) {
    return { allowed: true, actualRole: effectiveRole, isActingRole: false };
  }
  for (const actingRole of params.stage.standingActingRoles) {
    if (params.actorRoles.includes(actingRole)) {
      return { allowed: true, actualRole: actingRole, isActingRole: true };
    }
  }
  if (params.stage.allowDelegation) {
    const match = params.activeDelegations.find(
      (d) => d.isActive && !d.revokedAt && d.actingUserId === params.actorUserId && d.nominalRoleCode === effectiveRole && params.stage.delegationTargets.includes(d.delegatedRoleCode) && params.actorRoles.includes(d.delegatedRoleCode) && d.startAt.getTime() <= now.getTime() && d.endAt.getTime() >= now.getTime()
    );
    if (match) {
      return {
        allowed: true,
        actualRole: match.delegatedRoleCode,
        isActingRole: true,
        delegationId: match.id
      };
    }
  }
  return {
    allowed: false,
    isActingRole: false,
    reason: `This stage requires role "${effectiveRole}"${params.stage.standingActingRoles.length ? ` (or acting role: ${params.stage.standingActingRoles.join(" / ")})` : ""}.`
  };
}
function evaluateTransition(input) {
  if (input.actionCode.toUpperCase() === "REJECT") {
    return {
      ok: false,
      errorCode: "REJECT_NOT_ALLOWED",
      message: "Reject is not permitted in this workflow. Use Send Back with a mandatory remark."
    };
  }
  if (input.workflowStatus !== "ACTIVE" && input.workflowStatus !== "REOPENED") {
    return {
      ok: false,
      errorCode: "WORKFLOW_NOT_ACTIVE",
      message: `Cannot transition workflow in status "${input.workflowStatus}".`
    };
  }
  if (input.expectedVersion !== input.currentVersion) {
    return {
      ok: false,
      errorCode: "VERSION_CONFLICT",
      message: "Workflow state has changed since you loaded it. Please refresh and try again."
    };
  }
  const stage = getStageDef(input.workflowType, input.currentStageCode, input.customDefinitions);
  if (!stage || stage.isTerminal) {
    return {
      ok: false,
      errorCode: "WORKFLOW_INVALID_TRANSITION",
      message: `Stage "${input.currentStageCode}" cannot be transitioned.`
    };
  }
  if (input.actionCode !== "SEND_BACK" && input.requestedNextStage) {
    return {
      ok: false,
      errorCode: "STAGE_BYPASS_FORBIDDEN",
      message: "Manual stage selection is forbidden. The workflow engine determines the next stage."
    };
  }
  const trimmedRemark = (input.remark ?? "").trim();
  if (input.actionCode === "SKIP_BY_EXCEPTION") {
    if (!stage.isSkippableByException || stage.skipExceptionCode !== "SKIP_INDEX_II_CERTIFIED_COPY") {
      return {
        ok: false,
        errorCode: "STAGE_BYPASS_FORBIDDEN",
        message: "This stage cannot be skipped. Only specifically configured requirements allow Management override."
      };
    }
    if (!input.actorRoles.includes("MANAGEMENT")) {
      return {
        ok: false,
        errorCode: "FORBIDDEN_ROLE",
        message: "Only Management can grant the Index II / Certified Copy skip exception."
      };
    }
    if (!trimmedRemark) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "A mandatory remark is required to grant Management Permission to Skip Download."
      };
    }
    return {
      ok: true,
      nextStageCode: stage.nextStageOnForward,
      nextWorkflowStatus: "ACTIVE",
      effectiveNominalRole: "MANAGEMENT",
      actualRole: "MANAGEMENT",
      isActingRole: false
    };
  }
  const authz = authorizeStageAction({
    stage,
    actorUserId: input.actorUserId,
    actorRoles: input.actorRoles,
    activeDelegations: input.activeDelegations,
    now: input.now,
    settings: input.settings
  });
  if (!authz.allowed || !authz.actualRole) {
    return {
      ok: false,
      errorCode: "FORBIDDEN_ROLE",
      message: authz.reason
    };
  }
  if (input.actionCode === "SEND_BACK") {
    if (!stage.sendBackTargets.length) {
      return {
        ok: false,
        errorCode: "WORKFLOW_INVALID_TRANSITION",
        message: `Send Back is not available at stage "${stage.name}".`
      };
    }
    if (!trimmedRemark) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "A mandatory remark is required for every Send Back."
      };
    }
    const target = input.sendBackTarget ?? stage.sendBackTargets[0];
    if (!stage.sendBackTargets.includes(target)) {
      return {
        ok: false,
        errorCode: "STAGE_BYPASS_FORBIDDEN",
        message: `Invalid send-back target "${target}". Allowed targets: ${stage.sendBackTargets.join(", ")}.`
      };
    }
    return {
      ok: true,
      nextStageCode: target,
      nextWorkflowStatus: "ACTIVE",
      effectiveNominalRole: getEffectiveNominalRole(stage, input.settings),
      actualRole: authz.actualRole,
      isActingRole: authz.isActingRole,
      delegationId: authz.delegationId
    };
  }
  if (input.actionCode !== stage.forwardActionCode || !stage.nextStageOnForward) {
    return {
      ok: false,
      errorCode: "WORKFLOW_INVALID_TRANSITION",
      message: `Action "${input.actionCode}" is invalid at stage "${stage.name}". Expected "${stage.forwardActionCode}".`
    };
  }
  for (const requiredDoc of stage.requiredDocTypes) {
    if (!input.availableDocTypes.includes(requiredDoc)) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: `Required document "${requiredDoc}" must be uploaded before completing "${stage.name}".`
      };
    }
  }
  const sd = input.stageData ?? {};
  if (stage.code === "ALLOC_DRAFT") {
    if (!input.transactionContext?.kycCaptured) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Customer KYC Captured checkbox must be ticked before submitting for CSO approval."
      };
    }
    if (input.transactionContext?.isDirectSaleDeed) {
      if (!input.transactionContext.projectAllowsDirectSaleDeed) {
        return {
          ok: false,
          errorCode: "VALIDATION_FAILED",
          message: "Direct Sale Deed is not enabled for this project in Project Master."
        };
      }
      if (!input.transactionContext.directSaleDeedRemark?.trim()) {
        return {
          ok: false,
          errorCode: "VALIDATION_FAILED",
          message: "A mandatory remark is required for Direct Sale Deed cases."
        };
      }
    }
  }
  if (stage.code === "ATS_LEGAL_PREP_GARVI" || stage.code === "SD_LEGAL_PREP_GARVI") {
    const garviRef = typeof sd.garviReferenceNumber === "string" ? sd.garviReferenceNumber.trim() : "";
    if (!garviRef) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Garvi reference number is required before submitting to Legal Manager."
      };
    }
  }
  if (stage.code === "ATS_CFO_LEDGER_CHECK") {
    if (sd.ledgerVerified !== true) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Ledger Verified checkbox must be confirmed by CFO."
      };
    }
  }
  if (stage.code === "ATS_SRO_REGISTRATION" || stage.code === "SD_SRO_REGISTRATION") {
    const sroName = typeof sd.sroName === "string" ? sd.sroName.trim() : "";
    const regNo = typeof sd.registrationNumber === "string" ? sd.registrationNumber.trim() : "";
    const regDate = typeof sd.registrationDate === "string" ? sd.registrationDate.trim() : "";
    if (!sroName || !regNo || !regDate) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "SRO name, registration/document number, and registration date are required."
      };
    }
  }
  if (stage.code === "SD_INDEX2_CERTIFIED_COPY") {
    if (sd.indexIiDownloaded !== true || sd.certifiedCopyDownloaded !== true) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Both Index II Downloaded and Certified Copy Downloaded must be confirmed (or Management Skip Exception granted)."
      };
    }
  }
  if (stage.code === "ATS_ADMIN_SCAN" || stage.code === "SD_ADMIN_SCAN") {
    if (sd.scanCompleted !== true) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Confirm that the registered document scan is completed and saved to Google Drive."
      };
    }
    if (sd.accountsCopyGiven !== true) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Confirm that the photocopy/document has been given to Accounts."
      };
    }
    if (sd.salesCloseConfirmed !== true) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Sales Close Confirmation is mandatory before completing the scan stage."
      };
    }
  }
  if (stage.code === "ATS_SCAN_CHECK" || stage.code === "SD_SCAN_CHECK") {
    if (sd.scanVerified !== true) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Mark Scan Verified after checking document completeness, readability, unit, customer, folder, and naming."
      };
    }
  }
  if (stage.code === "ATS_CUSTOMER_HANDOVER" || stage.code === "SD_CUSTOMER_HANDOVER") {
    const handoverDate = typeof sd.handoverDate === "string" ? sd.handoverDate.trim() : "";
    if (!handoverDate) {
      return {
        ok: false,
        errorCode: "VALIDATION_FAILED",
        message: "Document handover date is required for final closure."
      };
    }
  }
  let nextStage = stage.nextStageOnForward;
  if (stage.code === "CANC_MGMT_APPROVAL" && input.transactionContext?.hasFinancialImplication === false) {
    nextStage = "CANC_APPROVED";
  }
  if (stage.code === "UC_MGMT_APPROVAL" && input.transactionContext?.hasFinancialImplication === false) {
    nextStage = "UC_APPROVED";
  }
  const nextStageDef = getStageDef(input.workflowType, nextStage, input.customDefinitions);
  const nextWorkflowStatus = nextStageDef?.isTerminal ? "COMPLETED" : "ACTIVE";
  return {
    ok: true,
    nextStageCode: nextStage,
    nextWorkflowStatus,
    effectiveNominalRole: getEffectiveNominalRole(stage, input.settings),
    actualRole: authz.actualRole,
    isActingRole: authz.isActingRole,
    delegationId: authz.delegationId
  };
}
function deriveStatuses(params) {
  if (params.isCancelled) {
    return {
      dims: {
        workflowStatus: "Cancelled",
        documentStatus: "Archived",
        financialComplianceStatus: params.openFinancialExceptions > 0 ? `${params.openFinancialExceptions} Pending` : "Closed",
        handoverStatus: "Cancelled",
        overallStatus: "Cancelled"
      },
      unitStatus: "CANCELLED"
    };
  }
  if (params.isSuperseded) {
    return {
      dims: {
        workflowStatus: "Superseded (Unit Changed)",
        documentStatus: "Archived",
        financialComplianceStatus: params.openFinancialExceptions > 0 ? `${params.openFinancialExceptions} Pending` : "Transferred",
        handoverStatus: "Superseded",
        overallStatus: "Superseded"
      },
      unitStatus: "UNIT_CHANGED"
    };
  }
  let workflowStatus = "Allocation Pending";
  if (params.sdStatus === "COMPLETED") {
    workflowStatus = "Sale Deed: Completed";
  } else if (params.sdStatus === "ACTIVE" || params.sdStatus === "REOPENED") {
    workflowStatus = "Sale Deed: In Process";
  } else if (params.atsStatus === "COMPLETED") {
    workflowStatus = "ATS: Completed";
  } else if (params.atsStatus === "ACTIVE" || params.atsStatus === "REOPENED") {
    workflowStatus = "ATS: In Process";
  } else if (params.allocationStatus === "COMPLETED") {
    workflowStatus = "Allocation Approved";
  }
  let documentStatus = "Pending";
  if (params.sdStatus === "COMPLETED" || params.sdScanVerified) {
    documentStatus = "Completed";
  } else if (params.anyDocScanCompleted) {
    documentStatus = "Scanned \u2014 Check Pending";
  } else if (params.allocationStatus === "COMPLETED") {
    documentStatus = "In Progress";
  }
  let financialComplianceStatus = "Not Verified";
  if (params.cfoCheckCompleted) {
    financialComplianceStatus = params.openFinancialExceptions > 0 ? `${params.openFinancialExceptions} Pending` : "Complete";
  }
  const handoverStatus = params.sdHandoverCompleted ? "Completed" : params.sdStage === "SD_CUSTOMER_HANDOVER" ? "Pending Handover" : "Not Started";
  let overallStatus = "In Progress";
  if (params.sdStatus === "COMPLETED") {
    overallStatus = params.openFinancialExceptions > 0 ? "Attention Required" : "Closed";
  } else if (params.openFinancialExceptions > 0) {
    overallStatus = "Attention Required";
  }
  let unitStatus = "ALLOCATION_PENDING";
  const sdRegisteredStages = [
    "SD_INDEX2_CERTIFIED_COPY",
    "SD_ADMIN_SCAN",
    "SD_SCAN_CHECK",
    "SD_CUSTOMER_HANDOVER",
    "SD_COMPLETED"
  ];
  const atsRegisteredStages = [
    "ATS_ADMIN_SCAN",
    "ATS_SCAN_CHECK",
    "ATS_CUSTOMER_HANDOVER",
    "ATS_COMPLETED"
  ];
  if (params.sdStatus === "COMPLETED" && params.openFinancialExceptions === 0) {
    unitStatus = "COMPLETED";
  } else if (params.openFinancialExceptions > 0 && params.cfoCheckCompleted) {
    unitStatus = "FINANCIAL_EXCEPTION";
  } else if (params.sdStage && sdRegisteredStages.includes(params.sdStage)) {
    unitStatus = "SALE_DEED_REGISTERED";
  } else if (params.sdStatus === "ACTIVE" || params.sdStatus === "REOPENED") {
    unitStatus = "SALE_DEED_IN_PROCESS";
  } else if (params.atsStage && atsRegisteredStages.includes(params.atsStage)) {
    unitStatus = "ATS_REGISTERED";
  } else if (params.atsStatus === "ACTIVE" || params.atsStatus === "REOPENED") {
    unitStatus = "ATS_IN_PROCESS";
  } else if (params.allocationStatus === "COMPLETED") {
    unitStatus = "ALLOCATION_APPROVED";
  }
  return {
    dims: {
      workflowStatus,
      documentStatus,
      financialComplianceStatus,
      handoverStatus,
      overallStatus
    },
    unitStatus
  };
}
function normalizeBookedByName(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ");
}
function buildDriveFolderPath(params) {
  const cleanProject = `${params.projectCode}_${params.projectName.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
  const cleanUnit = params.unitNumber.replace(/[^a-zA-Z0-9-]+/g, "_");
  const folderMap = {
    ALLOCATION: "Allocation",
    ATS: "ATS",
    SALE_DEED: "Sale_Deed",
    CANCELLATION: "Change_Requests",
    UNIT_CHANGE: "Change_Requests",
    CUSTOMER_CHANGE: "Change_Requests",
    FINANCIAL: "Financial",
    CHANGE_REQUESTS: "Change_Requests"
  };
  return `/DeedFlow_Root/${cleanProject}/${cleanUnit}/${params.txCode}/${folderMap[params.workflowType] ?? "General"}`;
}
function buildVersionedFilename(params) {
  const d = params.now ?? /* @__PURE__ */ new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}_${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  const extMatch = params.originalFilename.match(/\.[a-zA-Z0-9]+$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : ".pdf";
  const v = `v${pad(params.versionNo)}`;
  const unit = params.unitNumber.replace(/[^a-zA-Z0-9-]+/g, "_");
  return `${params.projectCode}_${unit}_${params.txCode}_${params.docType}_${v}_${stamp}${ext}`;
}

// src/db/service.ts
var SETTINGS_CACHE_TTL_MS = 3e4;
var OVERRIDES_CACHE_TTL_MS = 3e4;
var DELEGATIONS_CACHE_TTL_MS = 15e3;
var cachedSettings = null;
var cachedOverrides = null;
var cachedDelegations = /* @__PURE__ */ new Map();
function invalidateSettingsCache() {
  cachedSettings = null;
}
function invalidateWorkflowOverridesCache() {
  cachedOverrides = null;
}
function invalidateDelegationsCache(userId) {
  if (userId) {
    cachedDelegations.delete(userId);
  } else {
    cachedDelegations.clear();
  }
}
async function getSystemSettings() {
  if (cachedSettings && cachedSettings.expiresAt > Date.now()) {
    return cachedSettings.value;
  }
  const rows = await db.select().from(systemSettings);
  const map = /* @__PURE__ */ new Map();
  for (const r of rows) {
    map.set(r.key, r.valueJson);
  }
  const config = map.get("workflow_config") ?? {};
  const sro = config["sroEntryRole"] === "CRM_EXECUTIVE" ? "CRM_EXECUTIVE" : "LEGAL_EXECUTIVE";
  const rawBuilderRoles = Array.isArray(config["workflowBuilderRoles"]) ? config["workflowBuilderRoles"] : [];
  const validRoleSet = new Set(ROLE_CODES);
  const workflowBuilderRoles = Array.from(
    new Set(rawBuilderRoles.filter((r) => typeof r === "string" && validRoleSet.has(r)))
  );
  const value = {
    sroEntryRole: sro,
    timezone: String(config["timezone"] ?? "Asia/Kolkata"),
    dailyReportTime: String(config["dailyReportTime"] ?? "10:00"),
    driveRootFolderId: String(config["driveRootFolderId"] ?? "drive-root-deedflow"),
    simulateDriveFailure: Boolean(config["simulateDriveFailure"] ?? false),
    simulateEmailFailure: Boolean(config["simulateEmailFailure"] ?? false),
    workflowBuilderRoles
  };
  cachedSettings = { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
  return value;
}
async function getActiveWorkflowOverrides() {
  if (cachedOverrides && cachedOverrides.expiresAt > Date.now()) {
    return cachedOverrides.value;
  }
  const rows = await db.select().from(workflowTemplates).where(and(eq(workflowTemplates.isActiveFlow, true), eq(workflowTemplates.isArchived, false)));
  const overrides = {};
  for (const row of rows) {
    const wt = row.workflowType;
    if (!WORKFLOW_TYPES.includes(wt)) continue;
    const stages = row.stagesJson;
    if (validateWorkflowFlowConfig(wt, stages).valid) {
      overrides[wt] = stages;
    }
  }
  cachedOverrides = { value: overrides, expiresAt: Date.now() + OVERRIDES_CACHE_TTL_MS };
  return overrides;
}
async function getResolvedWorkflowDefinitions(preloadedOverrides) {
  const overrides = preloadedOverrides ?? await getActiveWorkflowOverrides();
  const resolved = {};
  for (const wt of WORKFLOW_TYPES) {
    resolved[wt] = resolveWorkflowSpec(wt, overrides) ?? WORKFLOW_DEFINITIONS[wt];
  }
  return resolved;
}
async function getActiveDelegationsForUser(userId) {
  const hit = cachedDelegations.get(userId);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }
  const rows = await db.select().from(delegations).where(and(eq(delegations.actingUserId, userId), eq(delegations.isActive, true)));
  const value = rows.filter((d) => !d.revokedAt).map((d) => ({
    id: d.id,
    originalUserId: d.originalUserId,
    actingUserId: d.actingUserId,
    nominalRoleCode: d.nominalRoleCode,
    delegatedRoleCode: d.delegatedRoleCode,
    startAt: d.startAt,
    endAt: d.endAt,
    isActive: d.isActive,
    revokedAt: d.revokedAt
  }));
  cachedDelegations.set(userId, { value, expiresAt: Date.now() + DELEGATIONS_CACHE_TTL_MS });
  return value;
}
async function appendAuditLog(entry) {
  await db.insert(auditLogs).values({
    entityType: entry.entityType,
    entityId: entry.entityId,
    transactionId: entry.transactionId ?? null,
    action: entry.action,
    actorUserId: entry.actorUserId,
    actualRoleCode: entry.actualRoleCode,
    nominalRoleCode: entry.nominalRoleCode ?? "",
    delegationId: entry.delegationId ?? null,
    isActingRole: Boolean(entry.isActingRole),
    previousStage: entry.previousStage ?? "",
    newStage: entry.newStage ?? "",
    oldValueJson: entry.oldValueJson ?? null,
    newValueJson: entry.newValueJson ?? null,
    documentId: entry.documentId ?? null,
    documentVersionNo: entry.documentVersionNo ?? null,
    remark: entry.remark ?? "",
    ipAddress: entry.ipAddress ?? "",
    userAgent: entry.userAgent ?? ""
  });
}
async function getUsersByRoles(roleCodes) {
  if (!roleCodes.length) return [];
  const rows = await db.select({ id: users.id, email: users.email, name: users.name }).from(users).innerJoin(userRoles, eq(users.id, userRoles.userId)).innerJoin(roles, eq(userRoles.roleId, roles.id)).where(
    and(
      inArray(roles.code, roleCodes),
      eq(userRoles.isActive, true),
      eq(users.isActive, true)
    )
  );
  const seen = /* @__PURE__ */ new Set();
  return rows.filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
}
async function queueNotification(params) {
  try {
    const recipientMap = /* @__PURE__ */ new Map();
    if (params.recipientUserIds?.length) {
      const direct = await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, params.recipientUserIds));
      for (const u of direct) recipientMap.set(u.id, u);
    }
    if (params.recipientRoles?.length) {
      const byRole = await getUsersByRoles(params.recipientRoles);
      for (const u of byRole) recipientMap.set(u.id, { id: u.id, email: u.email });
    }
    const settings = await getSystemSettings();
    for (const recipient of recipientMap.values()) {
      const [notif] = await db.insert(notifications).values({
        recipientUserId: recipient.id,
        transactionId: params.transactionId ?? null,
        workflowId: params.workflowId ?? null,
        eventCode: params.eventCode,
        title: params.title,
        message: params.message
      }).returning();
      const shouldFail = settings.simulateEmailFailure;
      await db.insert(notificationOutbox).values({
        notificationId: notif.id,
        recipientEmail: recipient.email,
        eventCode: params.eventCode,
        subject: `[DeedFlow] ${params.title}`,
        bodyText: params.message,
        status: shouldFail ? "FAILED" : "SENT",
        attemptCount: 1,
        maxAttempts: 5,
        lastError: shouldFail ? "SMTP delivery temporarily unavailable \u2014 queued for retry." : "",
        sentAt: shouldFail ? null : /* @__PURE__ */ new Date(),
        nextRetryAt: shouldFail ? new Date(Date.now() + 5 * 60 * 1e3) : /* @__PURE__ */ new Date()
      });
    }
  } catch (err) {
    console.error("Non-blocking notification enqueue failed:", err);
  }
}
async function recomputeTransactionAndUnitStatus(transactionId) {
  const [tx] = await db.select().from(transactions).where(eq(transactions.id, transactionId)).limit(1);
  if (!tx) return null;
  const wfRows = await db.select().from(workflows).where(eq(workflows.transactionId, transactionId));
  const allocWf = wfRows.find((w) => w.workflowType === "ALLOCATION");
  const atsWf = wfRows.find((w) => w.workflowType === "ATS");
  const sdWf = wfRows.find((w) => w.workflowType === "SALE_DEED");
  const openExRes = await db.select({ count: sql`count(*)::int` }).from(financialExceptions).where(and(eq(financialExceptions.transactionId, transactionId), eq(financialExceptions.status, "OPEN")));
  const openExceptions = Number(openExRes[0]?.count ?? 0);
  let cfoCheckCompleted = false;
  let anyDocScanCompleted = false;
  let sdScanVerified = false;
  let sdHandoverCompleted = false;
  if (sdWf) {
    const sdStageRows = await db.select().from(workflowStageData).where(eq(workflowStageData.workflowId, sdWf.id));
    const stageCodes = new Set(sdStageRows.map((r) => r.stageCode));
    cfoCheckCompleted = stageCodes.has("SD_CFO_RECEIPT_CHECK") || ["SD_CUSTOMER_SIGNATURE", "SD_LEGAL_FINAL_VERIFICATION", "SD_SRO_REGISTRATION", "SD_INDEX2_CERTIFIED_COPY", "SD_ADMIN_SCAN", "SD_SCAN_CHECK", "SD_CUSTOMER_HANDOVER", "SD_COMPLETED"].includes(sdWf.currentStageCode);
    const adminScanData = sdStageRows.find((r) => r.stageCode === "SD_ADMIN_SCAN")?.dataJson;
    if (adminScanData?.scanCompleted === true) anyDocScanCompleted = true;
    const scanCheckData = sdStageRows.find((r) => r.stageCode === "SD_SCAN_CHECK")?.dataJson;
    if (scanCheckData?.scanVerified === true) sdScanVerified = true;
    const handoverData = sdStageRows.find((r) => r.stageCode === "SD_CUSTOMER_HANDOVER")?.dataJson;
    if (handoverData?.handoverDate || sdWf.status === "COMPLETED") sdHandoverCompleted = true;
  }
  if (atsWf && !anyDocScanCompleted) {
    const atsStageRows = await db.select().from(workflowStageData).where(eq(workflowStageData.workflowId, atsWf.id));
    const atsScanData = atsStageRows.find((r) => r.stageCode === "ATS_ADMIN_SCAN")?.dataJson;
    if (atsScanData?.scanCompleted === true) anyDocScanCompleted = true;
  }
  const { dims, unitStatus } = deriveStatuses({
    isCancelled: tx.isCancelled,
    isSuperseded: tx.isSuperseded,
    allocationStatus: allocWf?.status,
    atsStatus: atsWf?.status,
    atsStage: atsWf?.currentStageCode,
    sdStatus: sdWf?.status,
    sdStage: sdWf?.currentStageCode,
    openFinancialExceptions: openExceptions,
    cfoCheckCompleted,
    anyDocScanCompleted,
    sdScanVerified,
    sdHandoverCompleted
  });
  await db.update(transactions).set({
    workflowStatus: dims.workflowStatus,
    documentStatus: dims.documentStatus,
    financialComplianceStatus: dims.financialComplianceStatus,
    handoverStatus: dims.handoverStatus,
    overallStatus: dims.overallStatus,
    updatedAt: /* @__PURE__ */ new Date()
  }).where(eq(transactions.id, transactionId));
  await db.update(units).set({
    currentStatus: unitStatus,
    activeTransactionId: tx.isCancelled || tx.isSuperseded ? null : tx.id
  }).where(eq(units.id, tx.unitId));
  return { dims, unitStatus, openExceptions };
}

// src/db/seed.ts
import { eq as eq2 } from "drizzle-orm";
async function runSeedIfEmpty() {
  const [, , [saRole], [existingSa], existingTx] = await Promise.all([
    db.insert(roles).values(ROLE_CODES.map((code) => ({ code, title: ROLE_TITLES[code], isSystem: true, isActive: true }))).onConflictDoNothing({ target: roles.code }),
    db.insert(systemSettings).values({
      key: "workflow_config",
      valueJson: {
        sroEntryRole: "LEGAL_EXECUTIVE",
        timezone: "Asia/Kolkata",
        dailyReportTime: "10:00",
        driveRootFolderId: "drive-root-deedflow-org",
        simulateDriveFailure: false,
        simulateEmailFailure: false
      }
    }).onConflictDoNothing({ target: systemSettings.key }),
    db.select({ id: roles.id }).from(roles).where(eq2(roles.code, "SUPER_ADMIN")).limit(1),
    db.select({ id: users.id }).from(users).where(eq2(users.email, SEEDED_SUPER_ADMIN_EMAIL)).limit(1),
    db.select({ id: transactions.id }).from(transactions).limit(1)
  ]);
  const resolvedSaRole = saRole ?? (await db.select({ id: roles.id }).from(roles).where(eq2(roles.code, "SUPER_ADMIN")).limit(1))[0];
  if (resolvedSaRole) {
    const saUserId = existingSa?.id ?? (await db.insert(users).values({
      firebaseUid: `pending-super-admin-${SEEDED_SUPER_ADMIN_EMAIL}`,
      name: "Super Admin",
      email: SEEDED_SUPER_ADMIN_EMAIL,
      isActive: true
    }).onConflictDoNothing().returning({ id: users.id }))[0]?.id;
    if (saUserId) {
      await db.insert(userRoles).values({ userId: saUserId, roleId: resolvedSaRole.id, isPrimary: true, isActive: true }).onConflictDoNothing();
    }
  }
  if (existingTx.length > 0) {
    return;
  }
  const allRoles = await db.select().from(roles);
  const roleMap = new Map(allRoles.map((r) => [r.code, r.id]));
  const seedUsers = [
    { uid: "seed-crm-1", name: "Ananya Deshmukh", email: "crm.desk1@deedflow.example", role: "CRM" },
    { uid: "seed-crm-2", name: "Karan Shah", email: "crm.desk2@deedflow.example", role: "CRM" },
    { uid: "seed-crm-exec", name: "Meera Joshi", email: "crm.exec@deedflow.example", role: "CRM_EXECUTIVE" },
    { uid: "seed-cso", name: "Vikramaditya Rao", email: "cso@deedflow.example", role: "CSO" },
    { uid: "seed-mgmt", name: "Siddharth Mehta", email: "management@deedflow.example", role: "MANAGEMENT" },
    { uid: "seed-legal-exec", name: "Rohan Kulkarni", email: "legal.exec@deedflow.example", role: "LEGAL_EXECUTIVE" },
    { uid: "seed-legal-mgr", name: "Neha Parikh", email: "legal.manager@deedflow.example", role: "LEGAL_MANAGER" },
    { uid: "seed-cfo", name: "Arvind Iyer", email: "cfo@deedflow.example", role: "CFO" },
    { uid: "seed-admin-exec", name: "Pooja Nair", email: "admin.exec@deedflow.example", role: "ADMIN_EXECUTIVE" }
  ];
  const userMap = /* @__PURE__ */ new Map();
  for (const su of seedUsers) {
    const [u] = await db.insert(users).values({ firebaseUid: su.uid, name: su.name, email: su.email, isActive: true }).onConflictDoNothing().returning();
    const userId = u?.id ?? (await db.select().from(users).where(eq2(users.firebaseUid, su.uid)))[0].id;
    userMap.set(su.uid, userId);
    const roleId = roleMap.get(su.role);
    if (roleId) {
      await db.insert(userRoles).values({ userId, roleId, isPrimary: true, isActive: true }).onConflictDoNothing();
    }
  }
  const uCrm1 = userMap.get("seed-crm-1");
  const uCrm2 = userMap.get("seed-crm-2");
  const uCrmExec = userMap.get("seed-crm-exec");
  const uCso = userMap.get("seed-cso");
  const uMgmt = userMap.get("seed-mgmt");
  const uLegalExec = userMap.get("seed-legal-exec");
  const uLegalMgr = userMap.get("seed-legal-mgr");
  const uCfo = userMap.get("seed-cfo");
  const uAdminExec = userMap.get("seed-admin-exec");
  const sourceNames = [
    { name: "Direct", sourceType: "Direct" },
    { name: "Channel Partner", sourceType: "Partner" },
    { name: "Agent", sourceType: "External" },
    { name: "Employee Reference", sourceType: "Internal" },
    { name: "Existing Customer", sourceType: "Referral" },
    { name: "Other", sourceType: "Other" }
  ];
  await db.insert(bookingSources).values(sourceNames).onConflictDoNothing();
  const srcRows = await db.select().from(bookingSources);
  const srcMap = new Map(srcRows.map((s) => [s.name, s.id]));
  const bookedBySeed = [
    { canonicalName: "Rajesh Kaurani", classification: "CHANNEL_PARTNER" },
    { canonicalName: "Sandeep Verma", classification: "AGENT" },
    { canonicalName: "Kavita Patel", classification: "EMPLOYEE" },
    { canonicalName: "Horizon Realty LLP", classification: "CHANNEL_PARTNER" },
    { canonicalName: "Direct Sales Desk", classification: "EMPLOYEE" }
  ].map((b) => ({ ...b, normalizedName: normalizeBookedByName(b.canonicalName) }));
  await db.insert(bookedByMaster).values(bookedBySeed).onConflictDoNothing();
  const bbRows = await db.select().from(bookedByMaster);
  const bbMap = new Map(bbRows.map((b) => [b.canonicalName, b.id]));
  const planSeed = [
    { name: "Construction Linked Plan (CLP)", description: "Milestone-based demand tied to tower construction progress." },
    { name: "Down Payment Plan", description: "Upfront payment with scheduled rebate terms." },
    { name: "Time Linked Plan", description: "Fixed calendar installment schedule." },
    { name: "Custom Plan", description: "Special arrangement documented in booking remark." }
  ];
  await db.insert(paymentPlans).values(planSeed).onConflictDoNothing();
  const planRows = await db.select().from(paymentPlans);
  const planMap = new Map(planRows.map((p) => [p.name, p.id]));
  await db.insert(projects).values([
    {
      name: "Skyline Heights",
      code: "SKH",
      reraNumber: "PR/GJ/AHMEDABAD/2024/00142",
      projectStatus: "BU Received",
      startDate: "2022-03-15",
      buCompletionDate: "2025-11-30",
      directSaleDeedApplicable: true,
      driveFolderId: "drive-folder-skh",
      isActive: true
    },
    {
      name: "Meridian Gardens",
      code: "MRG",
      reraNumber: "PR/GJ/AHMEDABAD/2025/00389",
      projectStatus: "Under Construction",
      startDate: "2024-01-10",
      buCompletionDate: "2027-06-30",
      directSaleDeedApplicable: false,
      driveFolderId: "drive-folder-mrg",
      isActive: true
    },
    {
      name: "Solstice Corporate Park",
      code: "SCP",
      reraNumber: "PR/GJ/GANDHINAGAR/2024/00271",
      projectStatus: "BU Received",
      startDate: "2023-05-01",
      buCompletionDate: "2026-08-20",
      directSaleDeedApplicable: true,
      driveFolderId: "drive-folder-scp",
      isActive: true
    }
  ]).onConflictDoNothing();
  const allProjRows = await db.select().from(projects);
  const projByCode = new Map(allProjRows.map((p) => [p.code, p]));
  const projSkyline = projByCode.get("SKH");
  const projMeridian = projByCode.get("MRG");
  const projSolstice = projByCode.get("SCP");
  await db.insert(units).values([
    { projectId: projSkyline.id, unitNumber: "A-101", unitType: "3 BHK", areaSqft: "1850.00" },
    { projectId: projSkyline.id, unitNumber: "A-102", unitType: "3 BHK", areaSqft: "1850.00" },
    { projectId: projSkyline.id, unitNumber: "A-204", unitType: "4 BHK", areaSqft: "2420.00" },
    { projectId: projSkyline.id, unitNumber: "B-301", unitType: "3 BHK", areaSqft: "1910.00" },
    { projectId: projMeridian.id, unitNumber: "T1-502", unitType: "3 BHK", areaSqft: "1780.00" },
    { projectId: projMeridian.id, unitNumber: "T1-604", unitType: "2 BHK", areaSqft: "1320.00" },
    { projectId: projMeridian.id, unitNumber: "T2-901", unitType: "4 BHK", areaSqft: "2680.00" },
    { projectId: projSolstice.id, unitNumber: "C-401", unitType: "Office Suite", areaSqft: "1450.00" },
    { projectId: projSolstice.id, unitNumber: "C-402", unitType: "Office Suite", areaSqft: "1450.00" }
  ]).onConflictDoNothing();
  const unitRows = await db.select().from(units);
  const unitMap = new Map(unitRows.map((u) => [`${u.projectId}:${u.unitNumber}`, u.id]));
  const daysAgo = (n) => new Date(Date.now() - n * 24 * 3600 * 1e3);
  async function seedDoc(params) {
    const [doc] = await db.insert(documents).values({ transactionId: params.txId, workflowId: params.wfId, docType: params.docType, currentVersionNo: 1 }).returning();
    const [ver] = await db.insert(documentVersions).values({
      documentId: doc.id,
      transactionId: params.txId,
      versionNo: 1,
      originalFilename: params.filename,
      storedFilename: params.filename,
      storagePath: `seed://${params.filename}`,
      mimeType: "application/pdf",
      fileSizeBytes: 248120,
      sha256Hash: "seed-verified-checksum",
      driveFileId: `drv_${doc.id.slice(0, 8)}_v01`,
      driveFolderPath: params.folder,
      driveWebViewLink: "",
      replaceReason: "Initial upload",
      uploadedByUserId: params.userId,
      uploadedAt: params.uploadedAt
    }).returning();
    await db.update(documents).set({ currentVersionId: ver.id }).where(eq2(documents.id, doc.id));
    return doc;
  }
  const [tx1] = await db.insert(transactions).values({
    txCode: "TXN-2026-0001",
    projectId: projSkyline.id,
    unitId: unitMap.get(`${projSkyline.id}:A-101`),
    assignedCrmUserId: uCrm1,
    bookingSourceId: srcMap.get("Channel Partner"),
    bookedById: bbMap.get("Rajesh Kaurani"),
    paymentPlanId: planMap.get("Down Payment Plan"),
    bookingReferenceRemark: "Direct BU-ready sale closed through Rajesh Kaurani desk.",
    clientConfirmationDate: "2026-10-05",
    onboardingDate: "2026-10-08",
    saleDeedValue: "4400000.00",
    kycCaptured: true,
    kycCapturedAt: daysAgo(70),
    kycCapturedBy: uCrm1,
    isDirectSaleDeed: true,
    directSaleDeedRemark: "BU received for Skyline Heights \u2014 ATS skipped per policy.",
    financialLocked: true,
    financialLockedAt: daysAgo(66),
    currentPhysicalHolderType: "CUSTOMER",
    currentPhysicalSince: daysAgo(4),
    currentPhysicalDocLabel: "Registered Sale Deed Original",
    createdBy: uCrm1,
    createdAt: daysAgo(70)
  }).returning();
  await db.insert(transactionCustomers).values({
    transactionId: tx1.id,
    customerName: "Rakesh & Sunita Agarwal",
    versionNo: 1,
    isCurrent: true,
    createdBy: uCrm1
  });
  await db.insert(transactionFinancials).values({
    transactionId: tx1.id,
    basicAmount: "4400000.00",
    gstAmount: "44000.00",
    runningMaintenance: "50000.00",
    maintenanceDeposit: "50000.00",
    stampDuty: "215500.00",
    legalFees: "15000.00",
    pngGasCharges: "10000.00",
    tdsAmount: null,
    updatedBy: uCrm1
  });
  const [tx1Alloc] = await db.insert(workflows).values({
    transactionId: tx1.id,
    workflowType: "ALLOCATION",
    status: "COMPLETED",
    currentStageCode: "ALLOC_COMPLETED",
    currentNominalRole: "CRM",
    version: 4,
    lastActionSummary: "Unit Allocation Management Approved",
    lastActorUserId: uMgmt,
    completedAt: daysAgo(66),
    startedAt: daysAgo(70)
  }).returning();
  await db.insert(workflows).values({
    transactionId: tx1.id,
    workflowType: "ATS",
    status: "SKIPPED_NOT_APPLICABLE",
    currentStageCode: "ATS_SKIPPED",
    currentNominalRole: "CRM",
    skipReason: "ATS Skipped \u2014 Direct Sale Deed Case (BU Received)",
    completedAt: daysAgo(66),
    startedAt: daysAgo(66)
  });
  const [tx1Sd] = await db.insert(workflows).values({
    transactionId: tx1.id,
    workflowType: "SALE_DEED",
    status: "COMPLETED",
    currentStageCode: "SD_COMPLETED",
    currentNominalRole: "CRM",
    version: 12,
    lastActionSummary: "Handover completed \u2014 2 Financial Exceptions remain OPEN",
    lastActorUserId: uCrmExec,
    completedAt: daysAgo(4),
    startedAt: daysAgo(65)
  }).returning();
  await seedDoc({
    txId: tx1.id,
    wfId: tx1Alloc.id,
    docType: "CCF",
    filename: "SKH_A-101_TXN-2026-0001_CCF_v01.pdf",
    folder: "/DeedFlow_Root/SKH_Skyline_Heights/A-101/TXN-2026-0001/Allocation",
    userId: uCrm1,
    uploadedAt: daysAgo(70)
  });
  await seedDoc({
    txId: tx1.id,
    wfId: tx1Sd.id,
    docType: "REGISTERED_SD_SCAN",
    filename: "SKH_A-101_TXN-2026-0001_REGISTERED_SD_SCAN_v01.pdf",
    folder: "/DeedFlow_Root/SKH_Skyline_Heights/A-101/TXN-2026-0001/Sale_Deed",
    userId: uAdminExec,
    uploadedAt: daysAgo(9)
  });
  await seedDoc({
    txId: tx1.id,
    wfId: tx1Sd.id,
    docType: "SD_HANDOVER_COPY",
    filename: "SKH_A-101_TXN-2026-0001_SD_HANDOVER_COPY_v01.pdf",
    folder: "/DeedFlow_Root/SKH_Skyline_Heights/A-101/TXN-2026-0001/Sale_Deed",
    userId: uCrmExec,
    uploadedAt: daysAgo(4)
  });
  await db.insert(financialVerifications).values([
    { transactionId: tx1.id, componentCode: "BASIC_AMOUNT", expectedAmount: "4400000.00", receiptStatus: "RECEIVED", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO" },
    { transactionId: tx1.id, componentCode: "GST_AMOUNT", expectedAmount: "44000.00", receiptStatus: "RECEIVED", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO" },
    { transactionId: tx1.id, componentCode: "RUNNING_MAINTENANCE", expectedAmount: "50000.00", receiptStatus: "RECEIVED", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO" },
    { transactionId: tx1.id, componentCode: "MAINTENANCE_DEPOSIT", expectedAmount: "50000.00", receiptStatus: "PENDING", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO", remark: "NEFT awaited from customer" },
    { transactionId: tx1.id, componentCode: "STAMP_DUTY", expectedAmount: "215500.00", receiptStatus: "RECEIVED", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO" },
    { transactionId: tx1.id, componentCode: "LEGAL_FEES", expectedAmount: "15000.00", receiptStatus: "RECEIVED", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO" },
    { transactionId: tx1.id, componentCode: "PNG_GAS_CHARGES", expectedAmount: "10000.00", receiptStatus: "PENDING", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO", remark: "Pending utility settlement" },
    { transactionId: tx1.id, componentCode: "TDS_AMOUNT", expectedAmount: null, receiptStatus: "NOT_APPLICABLE", verifiedByUserId: uCfo, verifiedNominalRole: "CFO", verifiedActualRole: "CFO", remark: "Below \u20B950L threshold" }
  ]);
  await db.insert(financialExceptions).values([
    { transactionId: tx1.id, workflowId: tx1Sd.id, componentCode: "MAINTENANCE_DEPOSIT", pendingAmount: "50000.00", status: "OPEN", createdBy: uCfo, createdAt: daysAgo(28) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, componentCode: "PNG_GAS_CHARGES", pendingAmount: "10000.00", status: "OPEN", createdBy: uCfo, createdAt: daysAgo(28) }
  ]);
  await db.insert(loanCheques).values({
    transactionId: tx1.id,
    isAvailable: true,
    chequeDate: "2026-10-20",
    bankName: "HDFC Bank",
    chequeNumber: "449812",
    amount: "3200000.00",
    remark: "Disbursed home loan cheque received directly by Accounts.",
    recordedBy: uCfo
  });
  await db.insert(workflowStageData).values([
    { workflowId: tx1Sd.id, stageCode: "SD_LEGAL_PREP_GARVI", dataJson: { garviReferenceNumber: "GRV-SKH-2026-0811" }, updatedBy: uLegalExec },
    { workflowId: tx1Sd.id, stageCode: "SD_SRO_REGISTRATION", dataJson: { sroName: "Ahmedabad-4 (Paldi)", registrationNumber: "DOC-2026-11824", registrationDate: "2026-11-28", executionDate: "2026-11-25" }, updatedBy: uLegalExec },
    { workflowId: tx1Sd.id, stageCode: "SD_ADMIN_SCAN", dataJson: { scanCompleted: true, accountsCopyGiven: true, salesCloseConfirmed: true }, updatedBy: uAdminExec },
    { workflowId: tx1Sd.id, stageCode: "SD_SCAN_CHECK", dataJson: { scanVerified: true }, updatedBy: uCrmExec },
    { workflowId: tx1Sd.id, stageCode: "SD_CUSTOMER_HANDOVER", dataJson: { handoverDate: "2026-12-21" }, updatedBy: uCrmExec }
  ]);
  await db.insert(workflowApprovals).values([
    { transactionId: tx1.id, workflowId: tx1Alloc.id, approvalGateCode: "ALLOC_CSO", decision: "APPROVED", nominalRoleCode: "CSO", actualRoleCode: "CSO", actualUserId: uCso, decidedAt: daysAgo(68) },
    { transactionId: tx1.id, workflowId: tx1Alloc.id, approvalGateCode: "ALLOC_MGMT", decision: "APPROVED", nominalRoleCode: "MANAGEMENT", actualRoleCode: "MANAGEMENT", actualUserId: uMgmt, decidedAt: daysAgo(66) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, approvalGateCode: "SD_MGMT", decision: "APPROVED", nominalRoleCode: "MANAGEMENT", actualRoleCode: "MANAGEMENT", actualUserId: uMgmt, decidedAt: daysAgo(60) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, approvalGateCode: "SD_LEGAL_VERIFY", decision: "APPROVED", nominalRoleCode: "LEGAL_MANAGER", actualRoleCode: "LEGAL_MANAGER", actualUserId: uLegalMgr, decidedAt: daysAgo(35) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, approvalGateCode: "SD_LEGAL_FINAL", decision: "APPROVED", nominalRoleCode: "LEGAL_MANAGER", actualRoleCode: "CRM", actualUserId: uCrm1, isActingRole: true, remark: "Acting for Legal Manager per \xA766 (Mixed Legal Verification).", decidedAt: daysAgo(18) }
  ]);
  await db.insert(exceptionOverrides).values({
    transactionId: tx1.id,
    workflowId: tx1Sd.id,
    stageCode: "SD_INDEX2_CERTIFIED_COPY",
    exceptionCode: "SKIP_INDEX_II_CERTIFIED_COPY",
    grantedByRole: "MANAGEMENT",
    grantedByUserId: uMgmt,
    reason: "e-Garvi portal maintenance window \u2014 download deferred until after scan.",
    grantedAt: daysAgo(10)
  });
  await db.insert(physicalCustodyLogs).values([
    { transactionId: tx1.id, workflowId: tx1Sd.id, documentLabel: "Sale Deed Draft Packet", fromHolderType: "LEGAL_EXECUTIVE", toHolderType: "CRM", remark: "Handed over for customer signature.", recordedByUserId: uLegalExec, movedAt: daysAgo(25) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, documentLabel: "Signed Sale Deed Original", fromHolderType: "CRM", toHolderType: "LEGAL_MANAGER", remark: "Submitted for final verification.", recordedByUserId: uCrm1, movedAt: daysAgo(20) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, documentLabel: "Registered Sale Deed Original", fromHolderType: "ADMIN_EXECUTIVE", toHolderType: "CUSTOMER", remark: "Delivered with receiving copy.", recordedByUserId: uCrmExec, movedAt: daysAgo(4) }
  ]);
  await db.insert(workflowActions).values([
    { workflowId: tx1Alloc.id, transactionId: tx1.id, actionCode: "APPROVE", fromStageCode: "ALLOC_MGMT_APPROVAL", toStageCode: "ALLOC_COMPLETED", nominalRoleCode: "MANAGEMENT", actualRoleCode: "MANAGEMENT", actualUserId: uMgmt, remark: "Direct SD confirmed \u2014 financials locked.", createdAt: daysAgo(66) },
    { workflowId: tx1Sd.id, transactionId: tx1.id, actionCode: "APPROVE", fromStageCode: "SD_LEGAL_FINAL_VERIFICATION", toStageCode: "SD_SRO_REGISTRATION", nominalRoleCode: "LEGAL_MANAGER", actualRoleCode: "CRM", actualUserId: uCrm1, isActingRole: true, remark: "Acting for part-time Legal Manager (Mixed Legal Verification).", createdAt: daysAgo(18) },
    { workflowId: tx1Sd.id, transactionId: tx1.id, actionCode: "COMPLETE", fromStageCode: "SD_ADMIN_SCAN", toStageCode: "SD_SCAN_CHECK", nominalRoleCode: "ADMIN_EXECUTIVE", actualRoleCode: "ADMIN_EXECUTIVE", actualUserId: uAdminExec, remark: "Scanned, Accounts copy handed over, Sales Close confirmed.", createdAt: daysAgo(9) }
  ]);
  await db.insert(auditLogs).values([
    { entityType: "WORKFLOW", entityId: tx1Sd.id, transactionId: tx1.id, action: "LEGAL_MANAGER_ACTING_APPROVAL", actorUserId: uCrm1, actualRoleCode: "CRM", nominalRoleCode: "LEGAL_MANAGER", isActingRole: true, previousStage: "SD_LEGAL_FINAL_VERIFICATION", newStage: "SD_SRO_REGISTRATION", remark: "Mixed Legal Verification completed by CRM acting as Legal Manager.", createdAt: daysAgo(18) },
    { entityType: "EXCEPTION", entityId: tx1Sd.id, transactionId: tx1.id, action: "SKIP_INDEX_II_CERTIFIED_COPY", actorUserId: uMgmt, actualRoleCode: "MANAGEMENT", nominalRoleCode: "MANAGEMENT", previousStage: "SD_INDEX2_CERTIFIED_COPY", newStage: "SD_ADMIN_SCAN", remark: "Portal downtime \u2014 download deferred.", createdAt: daysAgo(10) }
  ]);
  await db.insert(comments).values({
    transactionId: tx1.id,
    workflowId: tx1Sd.id,
    body: "@CFO Please follow up on Maintenance Deposit (\u20B950,000) and PNG Gas (\u20B910,000) receipts so we can close this file.",
    authorUserId: uMgmt,
    createdAt: daysAgo(2)
  });
  await recomputeTransactionAndUnitStatus(tx1.id);
  const [tx2] = await db.insert(transactions).values({
    txCode: "TXN-2026-0002",
    projectId: projMeridian.id,
    unitId: unitMap.get(`${projMeridian.id}:T1-502`),
    assignedCrmUserId: uCrm1,
    bookingSourceId: srcMap.get("Agent"),
    bookedById: bbMap.get("Sandeep Verma"),
    paymentPlanId: planMap.get("Construction Linked Plan (CLP)"),
    bookingReferenceRemark: "Confirmation received through Sandeep Verma referral desk.",
    clientConfirmationDate: "2026-11-12",
    onboardingDate: "2026-11-15",
    saleDeedValue: "6850000.00",
    kycCaptured: true,
    kycCapturedAt: daysAgo(40),
    kycCapturedBy: uCrm1,
    isDirectSaleDeed: false,
    financialLocked: true,
    financialLockedAt: daysAgo(35),
    currentPhysicalHolderType: "CRM",
    currentPhysicalSince: daysAgo(6),
    currentPhysicalDocLabel: "Printed ATS Draft",
    createdBy: uCrm1,
    createdAt: daysAgo(40)
  }).returning();
  await db.insert(transactionCustomers).values({
    transactionId: tx2.id,
    customerName: "Devansh & Priya Kapoor",
    versionNo: 1,
    isCurrent: true,
    createdBy: uCrm1
  });
  await db.insert(transactionFinancials).values({
    transactionId: tx2.id,
    basicAmount: "6850000.00",
    gstAmount: "342500.00",
    runningMaintenance: "65000.00",
    maintenanceDeposit: "75000.00",
    stampDuty: "335650.00",
    legalFees: "18000.00",
    pngGasCharges: "12000.00",
    tdsAmount: "68500.00",
    updatedBy: uCrm1
  });
  const [tx2Alloc] = await db.insert(workflows).values({
    transactionId: tx2.id,
    workflowType: "ALLOCATION",
    status: "COMPLETED",
    currentStageCode: "ALLOC_COMPLETED",
    currentNominalRole: "CRM",
    version: 4,
    completedAt: daysAgo(35),
    startedAt: daysAgo(40)
  }).returning();
  const [tx2Ats] = await db.insert(workflows).values({
    transactionId: tx2.id,
    workflowType: "ATS",
    status: "ACTIVE",
    currentStageCode: "ATS_LEGAL_VERIFICATION",
    currentNominalRole: "LEGAL_MANAGER",
    stageEnteredAt: daysAgo(5),
    version: 6,
    lastSentBackFlag: true,
    lastRemark: "Garvi reference corrected and resubmitted.",
    lastActionSummary: "Submitted Garvi Reference GRV-MRG-2026-0442",
    lastActorUserId: uLegalExec,
    startedAt: daysAgo(30)
  }).returning();
  await seedDoc({
    txId: tx2.id,
    wfId: tx2Alloc.id,
    docType: "CCF",
    filename: "MRG_T1-502_TXN-2026-0002_CCF_v01.pdf",
    folder: "/DeedFlow_Root/MRG_Meridian_Gardens/T1-502/TXN-2026-0002/Allocation",
    userId: uCrm1,
    uploadedAt: daysAgo(40)
  });
  await seedDoc({
    txId: tx2.id,
    wfId: tx2Ats.id,
    docType: "ATS_CUSTOMER_EMAIL_PDF",
    filename: "MRG_T1-502_TXN-2026-0002_ATS_CUSTOMER_EMAIL_PDF_v01.pdf",
    folder: "/DeedFlow_Root/MRG_Meridian_Gardens/T1-502/TXN-2026-0002/ATS",
    userId: uCrm1,
    uploadedAt: daysAgo(15)
  });
  await db.insert(workflowStageData).values({
    workflowId: tx2Ats.id,
    stageCode: "ATS_LEGAL_PREP_GARVI",
    dataJson: { garviReferenceNumber: "GRV-MRG-2026-0442" },
    updatedBy: uLegalExec
  });
  await db.insert(workflowActions).values([
    { workflowId: tx2Ats.id, transactionId: tx2.id, actionCode: "SEND_BACK", fromStageCode: "ATS_LEGAL_VERIFICATION", toStageCode: "ATS_LEGAL_PREP_GARVI", nominalRoleCode: "LEGAL_MANAGER", actualRoleCode: "LEGAL_MANAGER", actualUserId: uLegalMgr, remark: "Typo in Garvi reference number; please re-verify on portal.", createdAt: daysAgo(8) },
    { workflowId: tx2Ats.id, transactionId: tx2.id, actionCode: "COMPLETE", fromStageCode: "ATS_LEGAL_PREP_GARVI", toStageCode: "ATS_LEGAL_VERIFICATION", nominalRoleCode: "LEGAL_EXECUTIVE", actualRoleCode: "LEGAL_EXECUTIVE", actualUserId: uLegalExec, remark: "Garvi reference corrected and resubmitted.", createdAt: daysAgo(5) }
  ]);
  await db.insert(financialChangeLogs).values({
    transactionId: tx2.id,
    fieldName: "stampDuty",
    oldValue: "320000.00",
    newValue: "335650.00",
    difference: "15650.00",
    reason: "Updated per revised circle rate notification.",
    changedByUserId: uMgmt,
    changedAt: daysAgo(20)
  });
  await recomputeTransactionAndUnitStatus(tx2.id);
  const [tx3] = await db.insert(transactions).values({
    txCode: "TXN-2026-0003",
    projectId: projMeridian.id,
    unitId: unitMap.get(`${projMeridian.id}:T1-604`),
    assignedCrmUserId: uCrm2,
    bookingSourceId: srcMap.get("Direct"),
    bookedById: bbMap.get("Direct Sales Desk"),
    paymentPlanId: planMap.get("Time Linked Plan"),
    bookingReferenceRemark: "Walk-in site visit booking.",
    clientConfirmationDate: "2026-12-21",
    onboardingDate: "2026-12-22",
    saleDeedValue: "4950000.00",
    kycCaptured: true,
    kycCapturedAt: daysAgo(3),
    kycCapturedBy: uCrm2,
    isDirectSaleDeed: false,
    financialLocked: false,
    currentPhysicalHolderType: "CRM",
    currentPhysicalSince: daysAgo(3),
    currentPhysicalDocLabel: "Allocation File",
    createdBy: uCrm2,
    createdAt: daysAgo(3)
  }).returning();
  await db.insert(transactionCustomers).values({
    transactionId: tx3.id,
    customerName: "Harshvardhan Trivedi",
    versionNo: 1,
    isCurrent: true,
    createdBy: uCrm2
  });
  await db.insert(transactionFinancials).values({
    transactionId: tx3.id,
    basicAmount: "4950000.00",
    gstAmount: "247500.00",
    runningMaintenance: "45000.00",
    maintenanceDeposit: "45000.00",
    stampDuty: "242550.00",
    legalFees: "15000.00",
    pngGasCharges: "10000.00",
    tdsAmount: null,
    updatedBy: uCrm2
  });
  const [tx3Alloc] = await db.insert(workflows).values({
    transactionId: tx3.id,
    workflowType: "ALLOCATION",
    status: "ACTIVE",
    currentStageCode: "ALLOC_CSO_APPROVAL",
    currentNominalRole: "CSO",
    stageEnteredAt: daysAgo(2),
    version: 2,
    lastActionSummary: "Submitted by CRM with CCF and KYC verified",
    lastActorUserId: uCrm2,
    startedAt: daysAgo(3)
  }).returning();
  await seedDoc({
    txId: tx3.id,
    wfId: tx3Alloc.id,
    docType: "CCF",
    filename: "MRG_T1-604_TXN-2026-0003_CCF_v01.pdf",
    folder: "/DeedFlow_Root/MRG_Meridian_Gardens/T1-604/TXN-2026-0003/Allocation",
    userId: uCrm2,
    uploadedAt: daysAgo(3)
  });
  await recomputeTransactionAndUnitStatus(tx3.id);
  const [tx4] = await db.insert(transactions).values({
    txCode: "TXN-2026-0004",
    projectId: projSolstice.id,
    unitId: unitMap.get(`${projSolstice.id}:C-401`),
    assignedCrmUserId: uCrm1,
    bookingSourceId: srcMap.get("Channel Partner"),
    bookedById: bbMap.get("Horizon Realty LLP"),
    paymentPlanId: planMap.get("Down Payment Plan"),
    bookingReferenceRemark: "Commercial suite closed for CA firm.",
    clientConfirmationDate: "2026-11-01",
    onboardingDate: "2026-11-03",
    saleDeedValue: "7200000.00",
    kycCaptured: true,
    kycCapturedAt: daysAgo(52),
    kycCapturedBy: uCrm1,
    isDirectSaleDeed: true,
    directSaleDeedRemark: "Commercial BU received \u2014 Direct Sale Deed applicable.",
    financialLocked: true,
    financialLockedAt: daysAgo(48),
    currentPhysicalHolderType: "ADMIN_EXECUTIVE",
    currentPhysicalSince: daysAgo(3),
    currentPhysicalDocLabel: "Registered Sale Deed Original",
    createdBy: uCrm1,
    createdAt: daysAgo(52)
  }).returning();
  await db.insert(transactionCustomers).values({
    transactionId: tx4.id,
    customerName: "Kothari & Associates LLP",
    versionNo: 1,
    isCurrent: true,
    createdBy: uCrm1
  });
  await db.insert(transactionFinancials).values({
    transactionId: tx4.id,
    basicAmount: "7200000.00",
    gstAmount: "0.00",
    runningMaintenance: "80000.00",
    maintenanceDeposit: "100000.00",
    stampDuty: "352800.00",
    legalFees: "25000.00",
    pngGasCharges: "0.00",
    tdsAmount: "72000.00",
    updatedBy: uCrm1
  });
  const [tx4Alloc] = await db.insert(workflows).values({
    transactionId: tx4.id,
    workflowType: "ALLOCATION",
    status: "COMPLETED",
    currentStageCode: "ALLOC_COMPLETED",
    currentNominalRole: "CRM",
    version: 4,
    completedAt: daysAgo(48),
    startedAt: daysAgo(52)
  }).returning();
  await db.insert(workflows).values({
    transactionId: tx4.id,
    workflowType: "ATS",
    status: "SKIPPED_NOT_APPLICABLE",
    currentStageCode: "ATS_SKIPPED",
    currentNominalRole: "CRM",
    skipReason: "ATS Skipped \u2014 Direct Sale Deed Case",
    completedAt: daysAgo(48),
    startedAt: daysAgo(48)
  });
  const [tx4Sd] = await db.insert(workflows).values({
    transactionId: tx4.id,
    workflowType: "SALE_DEED",
    status: "ACTIVE",
    currentStageCode: "SD_ADMIN_SCAN",
    currentNominalRole: "ADMIN_EXECUTIVE",
    stageEnteredAt: daysAgo(3),
    version: 9,
    lastActionSummary: "Index II & Certified Copy downloaded",
    lastActorUserId: uLegalExec,
    startedAt: daysAgo(45)
  }).returning();
  await seedDoc({
    txId: tx4.id,
    wfId: tx4Alloc.id,
    docType: "CCF",
    filename: "SCP_C-401_TXN-2026-0004_CCF_v01.pdf",
    folder: "/DeedFlow_Root/SCP_Solstice_Corporate_Park/C-401/TXN-2026-0004/Allocation",
    userId: uCrm1,
    uploadedAt: daysAgo(52)
  });
  await db.insert(financialExceptions).values({
    transactionId: tx4.id,
    workflowId: tx4Sd.id,
    componentCode: "TDS_AMOUNT",
    pendingAmount: "72000.00",
    status: "OPEN",
    createdBy: uCfo,
    createdAt: daysAgo(14)
  });
  await db.insert(workflowStageData).values([
    { workflowId: tx4Sd.id, stageCode: "SD_SRO_REGISTRATION", dataJson: { sroName: "Gandhinagar-1", registrationNumber: "DOC-2026-9941", registrationDate: "2026-12-18", executionDate: "2026-12-16" }, updatedBy: uLegalExec },
    { workflowId: tx4Sd.id, stageCode: "SD_INDEX2_CERTIFIED_COPY", dataJson: { indexIiDownloaded: true, certifiedCopyDownloaded: true }, updatedBy: uLegalExec }
  ]);
  await recomputeTransactionAndUnitStatus(tx4.id);
  const [tx5] = await db.insert(transactions).values({
    txCode: "TXN-2026-0005",
    projectId: projSkyline.id,
    unitId: unitMap.get(`${projSkyline.id}:A-204`),
    assignedCrmUserId: uCrm2,
    bookingSourceId: srcMap.get("Existing Customer"),
    bookedById: bbMap.get("Kavita Patel"),
    paymentPlanId: planMap.get("Custom Plan"),
    bookingReferenceRemark: "Repeat buyer upgrading from Phase 1.",
    clientConfirmationDate: "2026-10-18",
    onboardingDate: "2026-10-20",
    saleDeedValue: "9600000.00",
    kycCaptured: true,
    kycCapturedAt: daysAgo(62),
    kycCapturedBy: uCrm2,
    isDirectSaleDeed: false,
    financialLocked: true,
    financialLockedAt: daysAgo(58),
    currentPhysicalHolderType: "CUSTOMER",
    currentPhysicalSince: daysAgo(12),
    currentPhysicalDocLabel: "Registered ATS Copy",
    createdBy: uCrm2,
    createdAt: daysAgo(62)
  }).returning();
  await db.insert(transactionCustomers).values({
    transactionId: tx5.id,
    customerName: "Nikhil & Shruti Bhatt",
    versionNo: 1,
    isCurrent: true,
    createdBy: uCrm2
  });
  await db.insert(transactionFinancials).values({
    transactionId: tx5.id,
    basicAmount: "9600000.00",
    gstAmount: "480000.00",
    runningMaintenance: "80000.00",
    maintenanceDeposit: "100000.00",
    stampDuty: "470400.00",
    legalFees: "25000.00",
    pngGasCharges: "12000.00",
    tdsAmount: "96000.00",
    updatedBy: uCrm2
  });
  const [tx5Alloc] = await db.insert(workflows).values({
    transactionId: tx5.id,
    workflowType: "ALLOCATION",
    status: "COMPLETED",
    currentStageCode: "ALLOC_COMPLETED",
    currentNominalRole: "CRM",
    version: 4,
    completedAt: daysAgo(58),
    startedAt: daysAgo(62)
  }).returning();
  await db.insert(workflows).values({
    transactionId: tx5.id,
    workflowType: "ATS",
    status: "COMPLETED",
    currentStageCode: "ATS_COMPLETED",
    currentNominalRole: "CRM",
    version: 13,
    completedAt: daysAgo(12),
    startedAt: daysAgo(55)
  });
  await db.insert(workflows).values({
    transactionId: tx5.id,
    workflowType: "SALE_DEED",
    status: "ACTIVE",
    currentStageCode: "SD_MGMT_APPROVAL",
    currentNominalRole: "MANAGEMENT",
    stageEnteredAt: daysAgo(1),
    version: 2,
    lastActionSummary: "CRM requested Sale Deed Execution Approval",
    lastActorUserId: uCrm2,
    startedAt: daysAgo(2)
  });
  await seedDoc({
    txId: tx5.id,
    wfId: tx5Alloc.id,
    docType: "CCF",
    filename: "SKH_A-204_TXN-2026-0005_CCF_v01.pdf",
    folder: "/DeedFlow_Root/SKH_Skyline_Heights/A-204/TXN-2026-0005/Allocation",
    userId: uCrm2,
    uploadedAt: daysAgo(62)
  });
  await recomputeTransactionAndUnitStatus(tx5.id);
}

// src/lib/firebase-admin.ts
import { initializeApp, getApps, getApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "omega-heading-g3zd3",
  appId: "1:166153495139:web:994a93f5c73a9006308e56",
  apiKey: "AIzaSyDP4HJ-IFM6ojNavGA9nstoYNi0ojBxSKM",
  authDomain: "omega-heading-g3zd3.firebaseapp.com",
  storageBucket: "omega-heading-g3zd3.firebasestorage.app",
  messagingSenderId: "166153495139",
  measurementId: "",
  oAuthClientId: "166153495139-0jhlut2vh97k82tej0n129adecmunij3.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
function hasAdminCredentials() {
  if (process.env["FIREBASE_SERVICE_ACCOUNT_JSON"]?.trim()) return true;
  if (process.env["FIREBASE_CLIENT_EMAIL"]?.trim() && process.env["FIREBASE_PRIVATE_KEY"]?.trim()) return true;
  return false;
}
function buildAdminOptions() {
  const serviceAccountJson = process.env["FIREBASE_SERVICE_ACCOUNT_JSON"]?.trim();
  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      if (parsed.private_key && typeof parsed.private_key === "string") {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
      }
      return {
        credential: cert(parsed),
        projectId: parsed.project_id || process.env["FIREBASE_PROJECT_ID"] || firebase_applet_config_default.projectId
      };
    } catch (err) {
      console.error("Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:", err);
    }
  }
  const clientEmail = process.env["FIREBASE_CLIENT_EMAIL"]?.trim();
  const privateKey = process.env["FIREBASE_PRIVATE_KEY"]?.replace(/\\n/g, "\n");
  const projectId = process.env["FIREBASE_PROJECT_ID"]?.trim() || firebase_applet_config_default.projectId;
  if (clientEmail && privateKey) {
    return {
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId
    };
  }
  return { projectId };
}
var cachedAuth = null;
function getAdminAuth() {
  if (!cachedAuth) {
    const adminApp = getApps().length ? getApp() : initializeApp(buildAdminOptions());
    cachedAuth = getAuth(adminApp);
  }
  return cachedAuth;
}
var adminAuth = {
  verifyIdToken: (...args) => getAdminAuth().verifyIdToken(...args),
  createUser: (...args) => getAdminAuth().createUser(...args),
  updateUser: (...args) => getAdminAuth().updateUser(...args),
  getUserByEmail: (...args) => getAdminAuth().getUserByEmail(...args)
};

// src/lib/mailer.ts
import nodemailer from "nodemailer";
var cachedTransporter = null;
var cachedTransportKey = "";
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function getSmtpConfig() {
  const host = process.env["SMTP_HOST"]?.trim() ?? "";
  const port = Number(process.env["SMTP_PORT"] || 587);
  const secureEnv = process.env["SMTP_SECURE"]?.trim().toLowerCase();
  const secure = secureEnv === "true" || secureEnv === "1" || port === 465;
  const user = process.env["SMTP_USER"]?.trim() ?? "";
  const pass = process.env["SMTP_PASS"] ?? "";
  const from = process.env["SMTP_FROM"]?.trim() || (user ? `DeedFlow <${user}>` : "");
  return { host, port, secure, user, pass, from };
}
function isSmtpConfigured() {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass && cfg.from && Number.isFinite(cfg.port) && cfg.port > 0);
}
function getInviteExpiryHours() {
  const raw = Number(process.env["INVITE_EXPIRY_HOURS"] || 24);
  if (!Number.isFinite(raw)) return 24;
  return Math.min(168, Math.max(1, Math.round(raw)));
}
function getTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass || !cfg.from) {
    throw new Error("SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM.");
  }
  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.from}`;
  if (!cachedTransporter || cachedTransportKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass
      },
      connectionTimeout: 1e4,
      greetingTimeout: 1e4,
      socketTimeout: 15e3
    });
    cachedTransportKey = key;
  }
  return { transporter: cachedTransporter, from: cfg.from };
}
async function sendInviteEmail(params) {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      error: "Email not sent: SMTP is not configured yet (set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM)."
    };
  }
  let safeUrl;
  try {
    safeUrl = new URL(params.inviteUrl);
  } catch {
    return { sent: false, error: "Email not sent: invalid invite URL configuration." };
  }
  if (safeUrl.protocol !== "https:" && safeUrl.protocol !== "http:") {
    return { sent: false, error: "Email not sent: invite URL must use http or https." };
  }
  const expiryHours = getInviteExpiryHours();
  const formattedExpiry = params.expiresAt.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata"
  });
  const rolesText = params.roleTitles.join(", ") || "Team Member";
  const safeName = escapeHtml(params.recipientName);
  const safeInviter = escapeHtml(params.inviterName);
  const safeRoles = escapeHtml(rolesText);
  const safeHref = escapeHtml(safeUrl.toString());
  const safeExpiry = escapeHtml(`${formattedExpiry} IST`);
  const text2 = [
    `Hello ${params.recipientName},`,
    "",
    `${params.inviterName} has invited you to join DeedFlow with the role: ${rolesText}.`,
    "",
    "Use this secure, single-use link to activate your account and sign in:",
    safeUrl.toString(),
    "",
    `For your security, this link expires in ${expiryHours} hour${expiryHours === 1 ? "" : "s"} (${formattedExpiry} IST) and can only be used once.`,
    "If you were not expecting this invitation, you can safely ignore this email.",
    "",
    "\u2014 DeedFlow"
  ].join("\n");
  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="padding:20px 28px;background:#1E3A5F;color:#FFFFFF;font-size:18px;font-weight:700;letter-spacing:-0.01em;">
                DeedFlow
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 12px;font-size:15px;font-weight:600;color:#0F172A;">Hello ${safeName},</p>
                <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#475569;">
                  <strong>${safeInviter}</strong> has invited you to join <strong>DeedFlow</strong> with the following role${params.roleTitles.length === 1 ? "" : "s"}: <strong>${safeRoles}</strong>.
                </p>
                <p style="margin:0 0 22px;font-size:13px;line-height:1.6;color:#475569;">
                  Click the button below to finish setting up your login and access your workspace.
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                  <tr>
                    <td style="background:#1E3A5F;border-radius:6px;">
                      <a href="${safeHref}" style="display:inline-block;padding:11px 22px;font-size:13px;font-weight:600;color:#FFFFFF;text-decoration:none;">
                        Accept Invite &amp; Sign In
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px;font-size:11px;line-height:1.5;color:#64748B;">
                  Or copy and paste this link into your browser:
                </p>
                <p style="margin:0 0 20px;font-size:11px;line-height:1.5;color:#1E3A5F;word-break:break-all;">
                  <a href="${safeHref}" style="color:#1E3A5F;">${safeHref}</a>
                </p>
                <div style="border-top:1px solid #E2E8F0;padding-top:14px;font-size:11px;line-height:1.6;color:#64748B;">
                  <strong>Security notice:</strong> This link can only be used <strong>once</strong> and expires in <strong>${expiryHours} hour${expiryHours === 1 ? "" : "s"}</strong> (${safeExpiry}). If you did not expect this invitation, you can safely ignore this email.
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  try {
    const { transporter, from } = getTransporter();
    const info = await transporter.sendMail({
      from,
      to: params.to,
      subject: "Your DeedFlow Invitation \u2014 Set Up Your Login",
      text: text2,
      html
    });
    return { sent: true, messageId: String(info.messageId ?? "") };
  } catch (err) {
    console.error("SMTP invite email failed:", err?.code ?? err?.name ?? "ERROR");
    return {
      sent: false,
      error: `Email delivery failed (${err?.code || err?.responseCode || "SMTP_ERROR"}). Please verify your SMTP settings.`
    };
  }
}

// src/middleware/auth.ts
import { eq as eq3 } from "drizzle-orm";
var NotInvitedError = class extends Error {
  constructor(message = "Access denied. This workspace is invite-only. Ask your Super Admin to add your email and send you an invite link.") {
    super(message);
    this.code = "NOT_INVITED";
    this.name = "NotInvitedError";
  }
};
var AUTH_CACHE_TTL_MS = 2e4;
var AUTH_CACHE_MAX_SIZE = 500;
var authSyncCache = /* @__PURE__ */ new Map();
var rolesEnsuredPromise = null;
function invalidateAuthCache(firebaseUid) {
  if (firebaseUid) {
    authSyncCache.delete(firebaseUid);
  } else {
    authSyncCache.clear();
  }
}
async function ensureRolesExistOnce() {
  if (!rolesEnsuredPromise) {
    rolesEnsuredPromise = db.insert(roles).values(ROLE_CODES.map((code) => ({ code, title: ROLE_TITLES[code], isSystem: true, isActive: true }))).onConflictDoNothing({ target: roles.code }).then(() => void 0).catch((err) => {
      rolesEnsuredPromise = null;
      throw err;
    });
  }
  return rolesEnsuredPromise;
}
var VALID_ROLE_SET = new Set(ROLE_CODES);
function setAuthCache(firebaseUid, value) {
  if (authSyncCache.size >= AUTH_CACHE_MAX_SIZE) {
    const oldestKey = authSyncCache.keys().next().value;
    if (oldestKey) authSyncCache.delete(oldestKey);
  }
  authSyncCache.set(firebaseUid, { ...value, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
}
async function syncUserAndRoles(params) {
  const cleanEmail = params.email.trim().toLowerCase();
  const providedName = (params.name ?? "").trim();
  const isSeededSuperAdmin = cleanEmail === SEEDED_SUPER_ADMIN_EMAIL;
  const cached = authSyncCache.get(params.firebaseUid);
  if (cached && cached.expiresAt > Date.now() && (!providedName || cached.name === providedName)) {
    return {
      userId: cached.userId,
      name: cached.name,
      email: cached.email,
      isActive: cached.isActive,
      assignedRoles: cached.assignedRoles
    };
  }
  const joinedRows = await db.select({
    userId: users.id,
    name: users.name,
    email: users.email,
    isActive: users.isActive,
    roleCode: roles.code,
    userRoleActive: userRoles.isActive
  }).from(users).leftJoin(userRoles, eq3(userRoles.userId, users.id)).leftJoin(roles, eq3(userRoles.roleId, roles.id)).where(eq3(users.firebaseUid, params.firebaseUid));
  const fallbackName = cleanEmail.split("@")[0] ?? "User";
  if (joinedRows.length > 0) {
    const first = joinedRows[0];
    const assignedRoles2 = Array.from(
      new Set(
        joinedRows.filter((r) => r.userRoleActive && r.roleCode && VALID_ROLE_SET.has(r.roleCode)).map((r) => r.roleCode)
      )
    );
    const needsNameUpdate = Boolean(providedName && (!first.name || first.name === fallbackName));
    const needsRoleSeed = assignedRoles2.length === 0 || isSeededSuperAdmin && !assignedRoles2.includes("SUPER_ADMIN");
    if (!needsNameUpdate && !needsRoleSeed) {
      const result2 = {
        userId: first.userId,
        name: first.name,
        email: first.email,
        isActive: first.isActive,
        assignedRoles: assignedRoles2
      };
      setAuthCache(params.firebaseUid, result2);
      return result2;
    }
  }
  await ensureRolesExistOnce();
  const displayName = providedName || fallbackName;
  let [userRow] = await db.select({
    id: users.id,
    firebaseUid: users.firebaseUid,
    name: users.name,
    email: users.email,
    isActive: users.isActive
  }).from(users).where(eq3(users.firebaseUid, params.firebaseUid)).limit(1);
  if (!userRow) {
    const [byEmail] = await db.select({
      id: users.id,
      name: users.name,
      email: users.email,
      isActive: users.isActive
    }).from(users).where(eq3(users.email, cleanEmail)).limit(1);
    if (byEmail) {
      if (!byEmail.isActive) {
        return {
          userId: byEmail.id,
          name: byEmail.name,
          email: byEmail.email,
          isActive: false,
          assignedRoles: []
        };
      }
      [userRow] = await db.update(users).set({
        firebaseUid: params.firebaseUid,
        name: byEmail.name && byEmail.name !== fallbackName ? byEmail.name : displayName
      }).where(eq3(users.id, byEmail.id)).returning({
        id: users.id,
        firebaseUid: users.firebaseUid,
        name: users.name,
        email: users.email,
        isActive: users.isActive
      });
    } else if (isSeededSuperAdmin) {
      [userRow] = await db.insert(users).values({ firebaseUid: params.firebaseUid, email: cleanEmail, name: displayName, isActive: true }).onConflictDoUpdate({
        target: users.firebaseUid,
        set: { email: cleanEmail }
      }).returning({
        id: users.id,
        firebaseUid: users.firebaseUid,
        name: users.name,
        email: users.email,
        isActive: users.isActive
      });
    } else {
      throw new NotInvitedError();
    }
  } else if (providedName && (!userRow.name || userRow.name === fallbackName)) {
    [userRow] = await db.update(users).set({ name: providedName }).where(eq3(users.id, userRow.id)).returning({
      id: users.id,
      firebaseUid: users.firebaseUid,
      name: users.name,
      email: users.email,
      isActive: users.isActive
    });
  }
  const roleRows = await db.select({ code: roles.code, isActive: userRoles.isActive }).from(userRoles).innerJoin(roles, eq3(userRoles.roleId, roles.id)).where(eq3(userRoles.userId, userRow.id));
  let activeRoleCodes = roleRows.filter((r) => r.isActive).map((r) => r.code);
  if (isSeededSuperAdmin && !activeRoleCodes.includes("SUPER_ADMIN")) {
    const [saRole] = await db.select({ id: roles.id }).from(roles).where(eq3(roles.code, "SUPER_ADMIN")).limit(1);
    if (saRole) {
      await db.insert(userRoles).values({ userId: userRow.id, roleId: saRole.id, isPrimary: true, isActive: true }).onConflictDoUpdate({
        target: [userRoles.userId, userRoles.roleId],
        set: { isActive: true, isPrimary: true }
      });
      activeRoleCodes = [...activeRoleCodes, "SUPER_ADMIN"];
    }
  } else if (activeRoleCodes.length === 0) {
    const [crmRole] = await db.select({ id: roles.id }).from(roles).where(eq3(roles.code, "CRM")).limit(1);
    if (crmRole) {
      await db.insert(userRoles).values({ userId: userRow.id, roleId: crmRole.id, isPrimary: true, isActive: true }).onConflictDoNothing();
      activeRoleCodes = ["CRM"];
    }
  }
  const assignedRoles = Array.from(new Set(activeRoleCodes)).filter(
    (code) => VALID_ROLE_SET.has(code)
  );
  const result = {
    userId: userRow.id,
    name: userRow.name,
    email: userRow.email,
    isActive: userRow.isActive,
    assignedRoles
  };
  setAuthCache(params.firebaseUid, result);
  return result;
}
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Missing Bearer authentication token." } });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Empty authentication token." } });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const synced = await syncUserAndRoles({
      firebaseUid: decoded.uid,
      email: decoded.email ?? `${decoded.uid}@users.local`,
      name: decoded.name
    });
    if (!synced.isActive) {
      res.status(403).json({
        error: {
          code: "ACCOUNT_DEACTIVATED",
          message: "Your account has been deactivated. Contact the Super Admin to restore access."
        }
      });
      return;
    }
    const isSuperAdmin = synced.assignedRoles.includes("SUPER_ADMIN");
    req.auth = {
      userId: synced.userId,
      firebaseUid: decoded.uid,
      name: synced.name,
      email: synced.email,
      assignedRoles: synced.assignedRoles,
      effectiveRoles: synced.assignedRoles,
      isSuperAdmin,
      actingAsRole: null
    };
    next();
  } catch (error) {
    if (error instanceof NotInvitedError) {
      res.status(403).json({ error: { code: error.code, message: error.message } });
      return;
    }
    console.error("Authentication error:", error);
    res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Invalid or expired authentication token." } });
  }
};

// src/server/reports.ts
import { desc, eq as eq4 } from "drizzle-orm";
function daysSince(d) {
  if (!d) return 0;
  const date2 = typeof d === "string" ? new Date(d) : d;
  return Math.max(0, Math.floor((Date.now() - date2.getTime()) / (24 * 3600 * 1e3)));
}
var inflightEnrichedList = null;
function loadTransactionEnrichedList() {
  if (!inflightEnrichedList) {
    inflightEnrichedList = fetchTransactionEnrichedList().finally(() => {
      inflightEnrichedList = null;
    });
  }
  return inflightEnrichedList;
}
async function fetchTransactionEnrichedList() {
  const [txRows, projRows, unitRows, srcRows, bbRows, planRows, custRows, userRows, wfRows, exRows, finRows, stageRows, customDefinitions] = await Promise.all([
    db.select().from(transactions).orderBy(desc(transactions.createdAt)),
    db.select().from(projects),
    db.select().from(units),
    db.select().from(bookingSources),
    db.select().from(bookedByMaster),
    db.select().from(paymentPlans),
    db.select().from(transactionCustomers),
    db.select({ id: users.id, name: users.name }).from(users),
    db.select().from(workflows),
    db.select().from(financialExceptions),
    db.select().from(transactionFinancials),
    db.select().from(workflowStageData),
    getActiveWorkflowOverrides()
  ]);
  const projMap = new Map(projRows.map((p) => [p.id, p]));
  const unitMap = new Map(unitRows.map((u) => [u.id, u]));
  const srcMap = new Map(srcRows.map((s) => [s.id, s]));
  const bbMap = new Map(bbRows.map((b) => [b.id, b]));
  const planMap = new Map(planRows.map((p) => [p.id, p]));
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const finMap = new Map(finRows.map((f) => [f.transactionId, f]));
  const currentCustMap = /* @__PURE__ */ new Map();
  for (const c of custRows) {
    if (c.isCurrent) currentCustMap.set(c.transactionId, c.customerName);
  }
  const wfByTx = /* @__PURE__ */ new Map();
  for (const w of wfRows) {
    const arr = wfByTx.get(w.transactionId) ?? [];
    arr.push(w);
    wfByTx.set(w.transactionId, arr);
  }
  const exByTx = /* @__PURE__ */ new Map();
  for (const e of exRows) {
    const arr = exByTx.get(e.transactionId) ?? [];
    arr.push(e);
    exByTx.set(e.transactionId, arr);
  }
  const stageDataByWf = /* @__PURE__ */ new Map();
  for (const sd of stageRows) {
    const inner = stageDataByWf.get(sd.workflowId) ?? {};
    inner[sd.stageCode] = sd.dataJson;
    stageDataByWf.set(sd.workflowId, inner);
  }
  return txRows.map((tx) => {
    const proj = projMap.get(tx.projectId);
    const unit = unitMap.get(tx.unitId);
    const wfs = wfByTx.get(tx.id) ?? [];
    const activeWf = wfs.find((w) => w.status === "ACTIVE" || w.status === "REOPENED");
    const atsWf = wfs.find((w) => w.workflowType === "ATS");
    const sdWf = wfs.find((w) => w.workflowType === "SALE_DEED");
    const openEx = (exByTx.get(tx.id) ?? []).filter((e) => e.status === "OPEN");
    const sroData = sdWf && stageDataByWf.get(sdWf.id)?.["SD_SRO_REGISTRATION"] || atsWf && stageDataByWf.get(atsWf.id)?.["ATS_SRO_REGISTRATION"] || {};
    const handoverData = sdWf && stageDataByWf.get(sdWf.id)?.["SD_CUSTOMER_HANDOVER"] || atsWf && stageDataByWf.get(atsWf.id)?.["ATS_CUSTOMER_HANDOVER"] || {};
    const stageDef = activeWf ? getStageDef(activeWf.workflowType, activeWf.currentStageCode, customDefinitions) : void 0;
    const assignedCrm = tx.assignedCrmUserId ? userMap.get(tx.assignedCrmUserId) : void 0;
    const lastActor = activeWf?.lastActorUserId ? userMap.get(activeWf.lastActorUserId) : void 0;
    const holderUser = tx.currentPhysicalHolderUserId ? userMap.get(tx.currentPhysicalHolderUserId) : void 0;
    return {
      ...tx,
      projectName: proj?.name ?? "\u2014",
      projectCode: proj?.code ?? "\u2014",
      unitNumber: unit?.unitNumber ?? "\u2014",
      unitType: unit?.unitType ?? "\u2014",
      unitStatus: unit?.currentStatus ?? "AVAILABLE",
      unitStatusLabel: UNIT_STATUS_LABELS[unit?.currentStatus ?? "AVAILABLE"] ?? unit?.currentStatus ?? "\u2014",
      customerName: currentCustMap.get(tx.id) ?? "\u2014",
      bookingSourceName: srcMap.get(tx.bookingSourceId)?.name ?? "\u2014",
      bookedByName: bbMap.get(tx.bookedById)?.canonicalName ?? "\u2014",
      bookedByClass: bbMap.get(tx.bookedById)?.classification ?? "\u2014",
      paymentPlanName: planMap.get(tx.paymentPlanId)?.name ?? "\u2014",
      assignedCrmName: assignedCrm?.name ?? "Unassigned",
      activeWorkflow: activeWf ? {
        ...activeWf,
        stageName: stageDef?.name ?? activeWf.currentStageCode,
        nominalRoleTitle: ROLE_TITLES[activeWf.currentNominalRole] ?? activeWf.currentNominalRole,
        daysPending: daysSince(activeWf.stageEnteredAt),
        nextActionLabel: stageDef?.actionLabel ?? "View",
        lastActorName: lastActor?.name ?? "\u2014"
      } : null,
      atsWorkflowStatus: atsWf?.status ?? "NOT_STARTED",
      sdWorkflowStatus: sdWf?.status ?? "NOT_STARTED",
      openExceptionsCount: openEx.length,
      openExceptionsTotal: openEx.reduce((acc, e) => acc + Number(e.pendingAmount), 0),
      openExceptions: openEx,
      financials: finMap.get(tx.id) ?? null,
      sroName: String(sroData.sroName ?? ""),
      registrationNumber: String(sroData.registrationNumber ?? ""),
      registrationDate: String(sroData.registrationDate ?? ""),
      executionDate: String(sroData.executionDate ?? ""),
      handoverDate: String(handoverData.handoverDate ?? ""),
      physicalHolderLabel: PHYSICAL_HOLDER_LABELS[tx.currentPhysicalHolderType] ?? tx.currentPhysicalHolderType,
      physicalHolderUserName: holderUser?.name ?? "",
      daysWithPhysicalHolder: daysSince(tx.currentPhysicalSince)
    };
  });
}
async function generateReport(key) {
  const [enriched, userRows] = await Promise.all([
    loadTransactionEnrichedList(),
    db.select({ id: users.id, name: users.name }).from(users)
  ]);
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const txMap = new Map(enriched.map((t) => [t.id, t]));
  switch (key) {
    case "unit-status": {
      const [allUnits, allProjs] = await Promise.all([db.select().from(units), db.select().from(projects)]);
      const pMap = new Map(allProjs.map((p) => [p.id, p]));
      const txByUnit = new Map(enriched.filter((t) => !t.isCancelled && !t.isSuperseded).map((t) => [t.unitId, t]));
      return {
        title: "Unit Status Report",
        columns: [
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "type", label: "Type" },
          { key: "status", label: "Derived Status" },
          { key: "customer", label: "Customer" },
          { key: "overall", label: "Overall Condition" },
          { key: "exceptions", label: "Open Fin. Exceptions" }
        ],
        rows: allUnits.map((u) => {
          const tx = txByUnit.get(u.id);
          return {
            project: pMap.get(u.projectId)?.name ?? "\u2014",
            unit: u.unitNumber,
            type: u.unitType,
            status: UNIT_STATUS_LABELS[u.currentStatus] ?? u.currentStatus,
            customer: tx?.customerName ?? "\u2014",
            overall: tx?.overallStatus ?? "Available",
            exceptions: tx?.openExceptionsCount ?? 0
          };
        })
      };
    }
    case "workflow-pending":
      return {
        title: "Workflow Pending Report",
        columns: [
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "customer", label: "Customer" },
          { key: "document", label: "Document" },
          { key: "stage", label: "Current Stage" },
          { key: "responsible", label: "Responsible Role" },
          { key: "physicalHolder", label: "Physical Holder" },
          { key: "daysPending", label: "Days Pending" },
          { key: "sendBack", label: "Send Back Status" },
          { key: "directSd", label: "Direct SD" },
          { key: "pendingFin", label: "Pending Fin. Items" },
          { key: "remark", label: "Latest Remark" }
        ],
        rows: enriched.filter((t) => t.activeWorkflow).map((t) => ({
          project: t.projectName,
          unit: t.unitNumber,
          customer: t.customerName,
          document: t.activeWorkflow.workflowType,
          stage: t.activeWorkflow.stageName,
          responsible: t.activeWorkflow.nominalRoleTitle,
          physicalHolder: t.physicalHolderLabel,
          daysPending: t.activeWorkflow.daysPending,
          sendBack: t.activeWorkflow.lastSentBackFlag ? "Sent Back / Resubmitted" : "Normal",
          directSd: t.isDirectSaleDeed ? "Yes" : "No",
          pendingFin: t.openExceptionsCount,
          remark: t.activeWorkflow.lastRemark || "\u2014"
        }))
      };
    case "department-pending": {
      const counts = /* @__PURE__ */ new Map();
      for (const t of enriched) {
        if (!t.activeWorkflow) continue;
        const k = t.activeWorkflow.nominalRoleTitle;
        const prev = counts.get(k) ?? { role: k, count: 0, maxDays: 0 };
        prev.count += 1;
        prev.maxDays = Math.max(prev.maxDays, t.activeWorkflow.daysPending);
        counts.set(k, prev);
      }
      return {
        title: "Department Pending Report",
        columns: [
          { key: "role", label: "Role / Department" },
          { key: "count", label: "Pending Items" },
          { key: "maxDays", label: "Oldest Pending (Days)" }
        ],
        rows: Array.from(counts.values()).sort((a, b) => b.count - a.count)
      };
    }
    case "user-pending": {
      const map = /* @__PURE__ */ new Map();
      for (const t of enriched) {
        if (!t.activeWorkflow && t.openExceptionsCount === 0) continue;
        const k = t.assignedCrmName;
        const prev = map.get(k) ?? { crm: k, count: 0, exceptions: 0 };
        if (t.activeWorkflow) prev.count += 1;
        prev.exceptions += t.openExceptionsCount;
        map.set(k, prev);
      }
      return {
        title: "User Pending Report",
        columns: [
          { key: "crm", label: "Assigned CRM User" },
          { key: "count", label: "Active Workflows" },
          { key: "exceptions", label: "Open Financial Exceptions" }
        ],
        rows: Array.from(map.values())
      };
    }
    case "financial-exception": {
      const exRows = await db.select().from(financialExceptions).orderBy(desc(financialExceptions.createdAt));
      return {
        title: "Financial Exception Report",
        columns: [
          { key: "txCode", label: "Transaction" },
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "customer", label: "Customer" },
          { key: "component", label: "Component" },
          { key: "amount", label: "Pending Amount (\u20B9)" },
          { key: "status", label: "Status" },
          { key: "overall", label: "Overall Tx Status" },
          { key: "createdAt", label: "Raised On" }
        ],
        rows: exRows.map((e) => {
          const tx = txMap.get(e.transactionId);
          return {
            txCode: tx?.txCode ?? "\u2014",
            project: tx?.projectName ?? "\u2014",
            unit: tx?.unitNumber ?? "\u2014",
            customer: tx?.customerName ?? "\u2014",
            component: FINANCIAL_COMPONENT_LABELS[e.componentCode] ?? e.componentCode,
            amount: Number(e.pendingAmount),
            status: e.status,
            overall: tx?.overallStatus ?? "\u2014",
            createdAt: e.createdAt.toISOString().slice(0, 10)
          };
        })
      };
    }
    case "registration":
      return {
        title: "Registration Report",
        columns: [
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "customer", label: "Customer" },
          { key: "sro", label: "SRO Office" },
          { key: "regNo", label: "Document / Reg. No." },
          { key: "regDate", label: "Registration Date" },
          { key: "execDate", label: "Execution Date" },
          { key: "type", label: "Direct Sale Deed" }
        ],
        rows: enriched.filter((t) => t.registrationNumber).map((t) => ({
          project: t.projectName,
          unit: t.unitNumber,
          customer: t.customerName,
          sro: t.sroName,
          regNo: t.registrationNumber,
          regDate: t.registrationDate || "\u2014",
          execDate: t.executionDate || "\u2014",
          type: t.isDirectSaleDeed ? "Yes" : "No"
        }))
      };
    case "customer-handover":
      return {
        title: "Customer Handover Report",
        columns: [
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "customer", label: "Customer" },
          { key: "handoverStatus", label: "Handover Status" },
          { key: "handoverDate", label: "Handover Date" },
          { key: "physicalHolder", label: "Physical Holder" }
        ],
        rows: enriched.map((t) => ({
          project: t.projectName,
          unit: t.unitNumber,
          customer: t.customerName,
          handoverStatus: t.handoverStatus,
          handoverDate: t.handoverDate || "\u2014",
          physicalHolder: t.physicalHolderLabel
        }))
      };
    case "cancellation":
    case "unit-change":
    case "customer-change": {
      const targetType = key === "cancellation" ? "CANCELLATION" : key === "unit-change" ? "UNIT_CHANGE" : "CUSTOMER_CHANGE";
      const rows = await db.select().from(changeRequests).where(eq4(changeRequests.requestType, targetType)).orderBy(desc(changeRequests.createdAt));
      return {
        title: key === "cancellation" ? "Cancellation Report" : key === "unit-change" ? "Unit Change Report" : "Customer Change Report",
        columns: [
          { key: "txCode", label: "Transaction" },
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "status", label: "Status" },
          { key: "requestDate", label: "Request Date" },
          { key: "reason", label: "Reason" },
          { key: "finImpact", label: "Financial Impact" }
        ],
        rows: rows.map((r) => {
          const tx = txMap.get(r.transactionId);
          return {
            txCode: tx?.txCode ?? "\u2014",
            project: tx?.projectName ?? "\u2014",
            unit: tx?.unitNumber ?? "\u2014",
            status: r.status,
            requestDate: r.requestDate,
            reason: r.reason,
            finImpact: r.financialImpactText || (r.hasFinancialImplication ? "Yes" : "None")
          };
        })
      };
    }
    case "direct-sale-deed":
      return {
        title: "Direct Sale Deed Report",
        columns: [
          { key: "txCode", label: "Transaction" },
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "customer", label: "Customer" },
          { key: "remark", label: "Mandatory Remark" },
          { key: "overall", label: "Overall Status" }
        ],
        rows: enriched.filter((t) => t.isDirectSaleDeed).map((t) => ({
          txCode: t.txCode,
          project: t.projectName,
          unit: t.unitNumber,
          customer: t.customerName,
          remark: t.directSaleDeedRemark,
          overall: t.overallStatus
        }))
      };
    case "super-admin-financial-change": {
      const logs = await db.select().from(financialChangeLogs).orderBy(desc(financialChangeLogs.changedAt));
      return {
        title: "Super Admin Financial Change Report",
        columns: [
          { key: "txCode", label: "Transaction" },
          { key: "unit", label: "Unit" },
          { key: "field", label: "Field" },
          { key: "oldValue", label: "Old Value (\u20B9)" },
          { key: "newValue", label: "New Value (\u20B9)" },
          { key: "diff", label: "Difference (\u20B9)" },
          { key: "reason", label: "Reason" },
          { key: "user", label: "Changed By" },
          { key: "at", label: "Timestamp" }
        ],
        rows: logs.map((l) => {
          const tx = txMap.get(l.transactionId);
          return {
            txCode: tx?.txCode ?? "\u2014",
            unit: tx?.unitNumber ?? "\u2014",
            field: l.fieldName,
            oldValue: Number(l.oldValue ?? 0),
            newValue: Number(l.newValue ?? 0),
            diff: Number(l.difference ?? 0),
            reason: l.reason,
            user: userMap.get(l.changedByUserId)?.name ?? "\u2014",
            at: l.changedAt.toISOString()
          };
        })
      };
    }
    case "legal-manager-acting": {
      const actions = await db.select().from(workflowActions).where(eq4(workflowActions.isActingRole, true)).orderBy(desc(workflowActions.createdAt));
      return {
        title: "Legal Manager Acting Report (\xA791)",
        columns: [
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "stage", label: "Stage" },
          { key: "nominalRole", label: "Nominal Role" },
          { key: "actualRole", label: "Actual Role" },
          { key: "actualUser", label: "Actual User" },
          { key: "action", label: "Action" },
          { key: "remark", label: "Remark" },
          { key: "at", label: "Date/Time" }
        ],
        rows: actions.map((a) => {
          const tx = txMap.get(a.transactionId);
          return {
            project: tx?.projectName ?? "\u2014",
            unit: tx?.unitNumber ?? "\u2014",
            stage: a.fromStageCode,
            nominalRole: ROLE_TITLES[a.nominalRoleCode] ?? a.nominalRoleCode,
            actualRole: ROLE_TITLES[a.actualRoleCode] ?? a.actualRoleCode,
            actualUser: userMap.get(a.actualUserId)?.name ?? "\u2014",
            action: a.actionCode,
            remark: a.remark || "\u2014",
            at: a.createdAt.toISOString()
          };
        })
      };
    }
    case "physical-custody": {
      return {
        title: "Physical Document Custody Report (\xA792)",
        columns: [
          { key: "project", label: "Project" },
          { key: "unit", label: "Unit" },
          { key: "document", label: "Document" },
          { key: "holder", label: "Physical Holder" },
          { key: "since", label: "Since" },
          { key: "days", label: "Days Held" },
          { key: "stage", label: "Workflow Stage" }
        ],
        rows: enriched.map((t) => ({
          project: t.projectName,
          unit: t.unitNumber,
          document: t.currentPhysicalDocLabel,
          holder: t.physicalHolderLabel,
          since: t.currentPhysicalSince.toISOString().slice(0, 10),
          days: t.daysWithPhysicalHolder,
          stage: t.activeWorkflow?.stageName ?? t.workflowStatus
        }))
      };
    }
    case "management-exception": {
      const [overrides, finChanges, openEx, acting, cr] = await Promise.all([
        db.select().from(exceptionOverrides),
        db.select().from(financialChangeLogs),
        db.select().from(financialExceptions),
        db.select().from(workflowActions).where(eq4(workflowActions.isActingRole, true)),
        db.select().from(changeRequests)
      ]);
      const rows = [];
      for (const t of enriched.filter((x) => x.isDirectSaleDeed)) {
        rows.push({ category: "Direct Sale Deed", unit: `${t.projectName} \xB7 ${t.unitNumber}`, detail: t.directSaleDeedRemark, user: t.assignedCrmName, at: t.createdAt.toISOString().slice(0, 10) });
      }
      for (const o of overrides) {
        const tx = txMap.get(o.transactionId);
        rows.push({ category: "Index II / Copy Skip", unit: `${tx?.projectName ?? ""} \xB7 ${tx?.unitNumber ?? ""}`, detail: o.reason, user: userMap.get(o.grantedByUserId)?.name ?? "\u2014", at: o.grantedAt.toISOString().slice(0, 10) });
      }
      for (const f of finChanges) {
        const tx = txMap.get(f.transactionId);
        rows.push({ category: "Super Admin Financial Change", unit: `${tx?.projectName ?? ""} \xB7 ${tx?.unitNumber ?? ""}`, detail: `${f.fieldName}: ${f.oldValue} \u2192 ${f.newValue} (${f.reason})`, user: userMap.get(f.changedByUserId)?.name ?? "\u2014", at: f.changedAt.toISOString().slice(0, 10) });
      }
      for (const e of openEx.filter((x) => x.status === "OPEN")) {
        const tx = txMap.get(e.transactionId);
        rows.push({ category: "Financial Exception", unit: `${tx?.projectName ?? ""} \xB7 ${tx?.unitNumber ?? ""}`, detail: `${FINANCIAL_COMPONENT_LABELS[e.componentCode] ?? e.componentCode} pending \u20B9${e.pendingAmount}`, user: "CFO", at: e.createdAt.toISOString().slice(0, 10) });
      }
      for (const a of acting) {
        const tx = txMap.get(a.transactionId);
        rows.push({ category: "Legal Manager Acting-Role", unit: `${tx?.projectName ?? ""} \xB7 ${tx?.unitNumber ?? ""}`, detail: `${a.actualRoleCode} acting as ${a.nominalRoleCode} at ${a.fromStageCode}`, user: userMap.get(a.actualUserId)?.name ?? "\u2014", at: a.createdAt.toISOString().slice(0, 10) });
      }
      for (const c of cr) {
        const tx = txMap.get(c.transactionId);
        rows.push({ category: c.requestType, unit: `${tx?.projectName ?? ""} \xB7 ${tx?.unitNumber ?? ""}`, detail: c.reason, user: userMap.get(c.createdBy)?.name ?? "\u2014", at: c.requestDate });
      }
      return {
        title: "Management Exception Report (\xA793)",
        columns: [
          { key: "category", label: "Exception Category" },
          { key: "unit", label: "Project \xB7 Unit" },
          { key: "detail", label: "Summary / Reason" },
          { key: "user", label: "Actor / Owner" },
          { key: "at", label: "Date" }
        ],
        rows
      };
    }
    case "complete-audit": {
      const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(500);
      return {
        title: "Complete Audit Report",
        columns: [
          { key: "at", label: "Timestamp" },
          { key: "action", label: "Action" },
          { key: "entity", label: "Entity" },
          { key: "actor", label: "Actual User" },
          { key: "actualRole", label: "Actual Role" },
          { key: "nominalRole", label: "Nominal Role" },
          { key: "transition", label: "Stage Transition" },
          { key: "remark", label: "Remark" }
        ],
        rows: logs.map((l) => ({
          at: l.createdAt.toISOString(),
          action: l.action,
          entity: `${l.entityType} (${l.entityId.slice(0, 8)})`,
          actor: userMap.get(l.actorUserId)?.name ?? "\u2014",
          actualRole: l.actualRoleCode,
          nominalRole: l.nominalRoleCode || "\u2014",
          transition: l.previousStage || l.newStage ? `${l.previousStage} \u2192 ${l.newStage}` : "\u2014",
          remark: l.remark || "\u2014"
        }))
      };
    }
    case "booking-source":
    case "booked-by":
    case "payment-plan": {
      const field = key === "booking-source" ? "bookingSourceName" : key === "booked-by" ? "bookedByName" : "paymentPlanName";
      const label = key === "booking-source" ? "Booking Source" : key === "booked-by" ? "Booked By (Canonical)" : "Payment Plan";
      const grouped = /* @__PURE__ */ new Map();
      for (const t of enriched) {
        const k = t[field];
        const prev = grouped.get(k) ?? { name: k, count: 0, totalValue: 0, openExceptions: 0 };
        prev.count += 1;
        prev.totalValue += Number(t.saleDeedValue);
        prev.openExceptions += t.openExceptionsCount;
        grouped.set(k, prev);
      }
      return {
        title: `${label} Report`,
        columns: [
          { key: "name", label },
          { key: "count", label: "Units / Transactions" },
          { key: "totalValue", label: "Total Sale Deed Value (\u20B9)" },
          { key: "openExceptions", label: "Open Exceptions" }
        ],
        rows: Array.from(grouped.values()).sort((a, b) => b.totalValue - a.totalValue)
      };
    }
  }
}
function toCsv(columns, rows) {
  const esc = (v) => {
    const s = String(v ?? "");
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [
    columns.map((c) => esc(c.label)).join(","),
    ...rows.map((r) => columns.map((c) => esc(r[c.key])).join(","))
  ].join("\n");
}

// src/shared/esign.ts
var MAX_ESIGN_DATA_URL_LENGTH = 35e4;
var FORWARD_ESIGN_ACTIONS = /* @__PURE__ */ new Set([
  "SUBMIT",
  "REQUEST_EXECUTION",
  "APPROVE",
  "COMPLETE",
  "SKIP_BY_EXCEPTION"
]);
var ESIGN_DATA_URL_RE = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/;
function validateEsignDataUrl(raw) {
  if (typeof raw !== "string") {
    return { valid: false, error: "Please upload or draw your e-signature." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: "Please upload or draw your e-signature." };
  }
  if (trimmed.length > MAX_ESIGN_DATA_URL_LENGTH) {
    return {
      valid: false,
      error: "E-signature image is too large. Please upload a smaller PNG, JPG, or WebP image (under 250 KB)."
    };
  }
  const match = ESIGN_DATA_URL_RE.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      error: "Only PNG, JPG, or WebP image signatures are supported."
    };
  }
  const mimeType = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  const base64Body = match[2].replace(/\s+/g, "");
  if (base64Body.length < 32) {
    return {
      valid: false,
      error: "The e-signature image appears empty. Please draw or upload a clear signature."
    };
  }
  return {
    valid: true,
    dataUrl: `data:${mimeType};base64,${base64Body}`,
    mimeType
  };
}
function actionRequiresEsign(actionCode) {
  return FORWARD_ESIGN_ACTIONS.has(actionCode);
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var IS_VERCEL = Boolean(process.env.VERCEL);
var MAX_VERCEL_UPLOAD_BYTES = 4 * 1024 * 1024;
var UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IS_VERCEL ? MAX_VERCEL_UPLOAD_BYTES : 15 * 1024 * 1024 }
});
var app = express();
app.use(express.json({ limit: "4mb" }));
var seedPromise = null;
async function ensureSeededOnce() {
  if (!seedPromise) {
    seedPromise = runSeedIfEmpty().catch((err) => {
      console.error("Seed check error:", err);
      seedPromise = null;
    });
  }
  return seedPromise;
}
function clientIp(req) {
  return String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
}
function apiError(res, status, code, message, details) {
  res.status(status).json({ error: { code, message, details } });
}
function requireRoles(req, res, allowed, message) {
  const roles2 = req.auth?.effectiveRoles ?? [];
  if (!roles2.some((r) => allowed.includes(r))) {
    apiError(res, 403, "FORBIDDEN_ROLE", message ?? `This action requires role: ${allowed.join(" or ")}.`);
    return false;
  }
  return true;
}
app.get("/api/v1/health", (_req, res) => {
  res.json({ ok: true, service: "deedflow" });
});
function hashInviteToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}
function isValidRawInviteToken(rawToken) {
  return typeof rawToken === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(rawToken);
}
function resolveSafeAppBaseUrl(req) {
  const configured = (process.env["APP_URL"] ?? "").trim().replace(/\/+$/, "");
  if (configured && configured !== "MY_APP_URL") {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
    }
  }
  const rawProto = String(req.headers["x-forwarded-proto"] ?? req.protocol ?? "https").split(",")[0].trim();
  const proto = rawProto === "http" ? "http" : "https";
  const rawHost = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  return "http://localhost:3000";
}
async function issueAndEmailInvite(params) {
  const now = /* @__PURE__ */ new Date();
  const expiresAt = new Date(now.getTime() + getInviteExpiryHours() * 36e5);
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashInviteToken(rawToken);
  await db.update(inviteTokens).set({ revokedAt: now }).where(and2(eq5(inviteTokens.userId, params.userId), isNull(inviteTokens.usedAt), isNull(inviteTokens.revokedAt)));
  await db.insert(inviteTokens).values({
    userId: params.userId,
    email: params.email.toLowerCase(),
    tokenHash,
    expiresAt,
    createdByUserId: params.inviterUserId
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
    expiresAt
  });
  try {
    await db.insert(notificationOutbox).values({
      recipientEmail: params.email,
      eventCode: "USER_INVITE",
      subject: "Your DeedFlow Invitation \u2014 Set Up Your Login",
      bodyText: `Single-use invitation link issued (expires ${expiresAt.toISOString()}). Link redacted for security.`,
      status: mailResult.sent ? "SENT" : "FAILED",
      attemptCount: 1,
      maxAttempts: 5,
      lastError: mailResult.sent ? "" : mailResult.error,
      sentAt: mailResult.sent ? /* @__PURE__ */ new Date() : null,
      nextRetryAt: mailResult.sent ? /* @__PURE__ */ new Date() : new Date(Date.now() + 5 * 6e4)
    });
  } catch (outboxErr) {
    console.error("Failed to record invite email status in outbox:", outboxErr);
  }
  return mailResult.sent ? { emailSent: true, expiresAt } : { emailSent: false, expiresAt, emailError: mailResult.error };
}
async function lookupValidInvite(rawToken) {
  const tokenHash = hashInviteToken(rawToken);
  const now = /* @__PURE__ */ new Date();
  const [row] = await db.select({
    inviteId: inviteTokens.id,
    userId: inviteTokens.userId,
    email: inviteTokens.email,
    expiresAt: inviteTokens.expiresAt,
    usedAt: inviteTokens.usedAt,
    revokedAt: inviteTokens.revokedAt,
    userName: users.name,
    userActive: users.isActive,
    firebaseUid: users.firebaseUid
  }).from(inviteTokens).innerJoin(users, eq5(inviteTokens.userId, users.id)).where(eq5(inviteTokens.tokenHash, tokenHash)).limit(1);
  if (!row || !row.userActive || row.usedAt || row.revokedAt || row.expiresAt.getTime() <= now.getTime()) {
    return null;
  }
  return row;
}
app.get("/api/v1/auth/invite/verify", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const rawToken = req.query.token;
  if (!isValidRawInviteToken(rawToken)) {
    return apiError(res, 400, "INVITE_INVALID", "This invitation link is invalid, already used, or expired.");
  }
  try {
    const invite = await lookupValidInvite(rawToken);
    if (!invite) {
      return apiError(res, 400, "INVITE_INVALID", "This invitation link is invalid, already used, or expired.");
    }
    const roleRows = await db.select({ code: roles.code, title: roles.title }).from(userRoles).innerJoin(roles, eq5(userRoles.roleId, roles.id)).where(and2(eq5(userRoles.userId, invite.userId), eq5(userRoles.isActive, true)));
    res.json({
      valid: true,
      email: invite.email,
      name: invite.userName,
      roleTitles: roleRows.map((r) => r.title),
      expiresAt: invite.expiresAt,
      hasFirebaseAccount: !invite.firebaseUid.startsWith("pending-"),
      canSetPasswordServerSide: hasAdminCredentials()
    });
  } catch (err) {
    console.error("GET /auth/invite/verify failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Unable to verify invitation link.");
  }
});
app.post("/api/v1/auth/invite/accept", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const parsed = z.object({
    token: z.string(),
    password: z.string().min(8, "Password must be at least 8 characters.").max(128)
  }).safeParse(req.body);
  if (!parsed.success || !isValidRawInviteToken(parsed.data.token)) {
    return apiError(res, 400, "VALIDATION_FAILED", parsed.success ? "Invalid invitation link." : "Password must be at least 8 characters.");
  }
  try {
    const invite = await lookupValidInvite(parsed.data.token);
    if (!invite) {
      return apiError(res, 400, "INVITE_INVALID", "This invitation link is invalid, already used, or expired.");
    }
    if (!hasAdminCredentials()) {
      return res.json({ mode: "CLIENT_COMPLETE", email: invite.email, name: invite.userName });
    }
    const now = /* @__PURE__ */ new Date();
    const [consumed] = await db.update(inviteTokens).set({ usedAt: now }).where(
      and2(
        eq5(inviteTokens.id, invite.inviteId),
        isNull(inviteTokens.usedAt),
        isNull(inviteTokens.revokedAt),
        gt(inviteTokens.expiresAt, now)
      )
    ).returning({ id: inviteTokens.id });
    if (!consumed) {
      return apiError(res, 400, "INVITE_INVALID", "This invitation link is invalid, already used, or expired.");
    }
    let fbUid = invite.firebaseUid;
    try {
      const existingFb = await adminAuth.getUserByEmail(invite.email);
      await adminAuth.updateUser(existingFb.uid, {
        password: parsed.data.password,
        displayName: invite.userName,
        emailVerified: true
      });
      fbUid = existingFb.uid;
    } catch {
      const createdFb = await adminAuth.createUser({
        email: invite.email,
        password: parsed.data.password,
        displayName: invite.userName,
        emailVerified: true
      });
      fbUid = createdFb.uid;
    }
    await db.update(users).set({ firebaseUid: fbUid }).where(eq5(users.id, invite.userId));
    invalidateAuthCache(fbUid);
    invalidateAuthCache(invite.firebaseUid);
    await appendAuditLog({
      entityType: "USER",
      entityId: invite.userId,
      action: "ACCEPT_INVITE",
      actorUserId: invite.userId,
      actualRoleCode: "INVITED_USER",
      remark: `${invite.userName} (${invite.email}) accepted their secure invitation link and activated their login.`,
      ipAddress: clientIp(req)
    });
    res.json({ mode: "SERVER_COMPLETED", email: invite.email, name: invite.userName });
  } catch (err) {
    console.error("POST /auth/invite/accept failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Unable to activate invitation right now.");
  }
});
app.post("/api/v1/auth/invite/consume", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return apiError(res, 401, "UNAUTHORIZED", "Missing authentication token.");
  }
  const rawToken = req.body?.token;
  if (!isValidRawInviteToken(rawToken)) {
    return apiError(res, 400, "INVITE_INVALID", "This invitation link is invalid, already used, or expired.");
  }
  try {
    const idToken = authHeader.slice("Bearer ".length).trim();
    const decoded = await adminAuth.verifyIdToken(idToken);
    const verifiedEmail = (decoded.email ?? "").trim().toLowerCase();
    if (!verifiedEmail) {
      return apiError(res, 400, "EMAIL_MISSING", "Verified email address is required.");
    }
    const invite = await lookupValidInvite(rawToken);
    if (!invite) {
      return apiError(res, 400, "INVITE_INVALID", "This invitation link is invalid, already used, or expired.");
    }
    if (verifiedEmail !== invite.email.toLowerCase()) {
      return apiError(res, 403, "EMAIL_MISMATCH", "Please sign in with the exact email address this invitation was sent to.");
    }
    const now = /* @__PURE__ */ new Date();
    const [consumed] = await db.update(inviteTokens).set({ usedAt: now }).where(
      and2(
        eq5(inviteTokens.id, invite.inviteId),
        isNull(inviteTokens.usedAt),
        isNull(inviteTokens.revokedAt),
        gt(inviteTokens.expiresAt, now)
      )
    ).returning({ id: inviteTokens.id });
    if (!consumed) {
      return apiError(res, 400, "INVITE_INVALID", "This invitation link is invalid, already used, or expired.");
    }
    await db.update(users).set({ firebaseUid: decoded.uid }).where(eq5(users.id, invite.userId));
    invalidateAuthCache(decoded.uid);
    invalidateAuthCache(invite.firebaseUid);
    await appendAuditLog({
      entityType: "USER",
      entityId: invite.userId,
      action: "ACCEPT_INVITE",
      actorUserId: invite.userId,
      actualRoleCode: "INVITED_USER",
      remark: `${invite.userName} (${invite.email}) accepted their secure invitation link and signed in.`,
      ipAddress: clientIp(req)
    });
    res.json({ ok: true, email: invite.email });
  } catch (err) {
    console.error("POST /auth/invite/consume failed:", err);
    apiError(res, 401, "UNAUTHORIZED", "Invalid authentication token or expired invitation.");
  }
});
app.get("/api/v1/auth/me", requireAuth, async (req, res) => {
  try {
    await ensureSeededOnce();
    const a = req.auth;
    const activeDelegations = await getActiveDelegationsForUser(a.userId);
    const settings = await getSystemSettings();
    const unreadRes = await db.select({ count: sql2`count(*)::int` }).from(notifications).where(and2(eq5(notifications.recipientUserId, a.userId), eq5(notifications.isRead, false)));
    const canManageWorkflows = canEditWorkflowFlows(a.effectiveRoles, a.isSuperAdmin, settings.workflowBuilderRoles);
    const [meRow] = await db.select({ esignDataUrl: users.esignDataUrl, esignUpdatedAt: users.esignUpdatedAt }).from(users).where(eq5(users.id, a.userId)).limit(1);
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
        esignUpdatedAt: meRow?.esignUpdatedAt ?? null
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
        workflowBuilderRoles: settings.workflowBuilderRoles
      }
    });
  } catch (err) {
    console.error("GET /auth/me failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to load authenticated profile.");
  }
});
app.put("/api/v1/auth/me/esign", requireAuth, async (req, res) => {
  const checked = validateEsignDataUrl(req.body?.esignDataUrl);
  if (!checked.valid) {
    return apiError(res, 400, "ESIGN_INVALID", checked.error);
  }
  try {
    const now = /* @__PURE__ */ new Date();
    const [updated] = await db.update(users).set({
      esignDataUrl: checked.dataUrl,
      esignMimeType: checked.mimeType,
      esignUpdatedAt: now
    }).where(eq5(users.id, req.auth.userId)).returning({
      id: users.id,
      esignDataUrl: users.esignDataUrl,
      esignUpdatedAt: users.esignUpdatedAt
    });
    await appendAuditLog({
      entityType: "USER",
      entityId: req.auth.userId,
      action: "UPLOAD_ESIGN",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CRM",
      newValueJson: { mimeType: checked.mimeType, updatedAt: now.toISOString() },
      remark: `${req.auth.name} uploaded or updated their e-signature.`,
      ipAddress: clientIp(req)
    });
    res.json({
      hasEsign: true,
      esignDataUrl: updated.esignDataUrl,
      esignUpdatedAt: updated.esignUpdatedAt
    });
  } catch (err) {
    console.error("PUT /auth/me/esign failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to save your e-signature.");
  }
});
app.get("/api/v1/masters/bootstrap", requireAuth, async (req, res) => {
  try {
    await ensureSeededOnce();
    const includeEsignPreview = Boolean(req.auth?.isSuperAdmin);
    const [projRows, unitRows, srcRows, bbRows, planRows, userRows, roleRows, urRows] = await Promise.all([
      db.select().from(projects).orderBy(projects.name),
      db.select().from(units).orderBy(units.unitNumber),
      db.select().from(bookingSources).orderBy(bookingSources.name),
      db.select().from(bookedByMaster).orderBy(bookedByMaster.canonicalName),
      db.select().from(paymentPlans).orderBy(paymentPlans.name),
      includeEsignPreview ? db.select({
        id: users.id,
        name: users.name,
        email: users.email,
        isActive: users.isActive,
        esignDataUrl: users.esignDataUrl,
        esignUpdatedAt: users.esignUpdatedAt
      }).from(users).orderBy(users.name) : db.select({
        id: users.id,
        name: users.name,
        email: users.email,
        isActive: users.isActive,
        hasEsign: sql2`(${users.esignDataUrl} IS NOT NULL AND ${users.esignDataUrl} <> '')`,
        esignUpdatedAt: users.esignUpdatedAt
      }).from(users).orderBy(users.name),
      db.select().from(roles).orderBy(roles.code),
      db.select().from(userRoles).where(eq5(userRoles.isActive, true))
    ]);
    const roleById = new Map(roleRows.map((r) => [r.id, r.code]));
    const rolesByUser = /* @__PURE__ */ new Map();
    for (const ur of urRows) {
      const code = roleById.get(ur.roleId);
      if (!code) continue;
      const arr = rolesByUser.get(ur.userId) ?? [];
      arr.push(code);
      rolesByUser.set(ur.userId, arr);
    }
    const usersWithRoles = userRows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isActive: u.isActive,
      hasEsign: includeEsignPreview ? Boolean(u.esignDataUrl) : Boolean(u.hasEsign),
      esignUpdatedAt: u.esignUpdatedAt,
      esignDataUrl: includeEsignPreview ? u.esignDataUrl : null,
      roles: rolesByUser.get(u.id) ?? []
    }));
    res.json({
      projects: projRows,
      units: unitRows,
      bookingSources: srcRows,
      bookedBy: bbRows,
      paymentPlans: planRows,
      users: usersWithRoles,
      roles: roleRows
    });
  } catch (err) {
    console.error("GET /masters/bootstrap failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to load master data.");
  }
});
app.post("/api/v1/masters/projects", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can manage projects.");
  const schema = z.object({
    name: z.string().min(2),
    code: z.string().min(2).max(16),
    reraNumber: z.string().optional().default(""),
    projectStatus: z.string().optional().default("Under Construction"),
    startDate: z.string().optional().nullable(),
    buCompletionDate: z.string().optional().nullable(),
    directSaleDeedApplicable: z.boolean().optional().default(false)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid project details.", parsed.error.issues);
  try {
    const [created] = await db.insert(projects).values({
      name: parsed.data.name.trim(),
      code: parsed.data.code.trim().toUpperCase(),
      reraNumber: parsed.data.reraNumber.trim(),
      projectStatus: parsed.data.projectStatus,
      startDate: parsed.data.startDate || null,
      buCompletionDate: parsed.data.buCompletionDate || null,
      directSaleDeedApplicable: parsed.data.directSaleDeedApplicable,
      driveFolderId: `drive-folder-${parsed.data.code.trim().toLowerCase()}`,
      isActive: true
    }).returning();
    await appendAuditLog({
      entityType: "PROJECT",
      entityId: created.id,
      action: "CREATE_PROJECT",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "SUPER_ADMIN",
      newValueJson: created,
      ipAddress: clientIp(req)
    });
    res.status(201).json({ project: created });
  } catch (err) {
    if (err?.code === "23505") return apiError(res, 409, "DUPLICATE", "Project code already exists.");
    console.error("POST /projects failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to create project.");
  }
});
app.patch("/api/v1/masters/projects/:id", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can update projects.");
  const schema = z.object({
    name: z.string().min(2).optional(),
    reraNumber: z.string().optional(),
    projectStatus: z.string().optional(),
    buCompletionDate: z.string().nullable().optional(),
    directSaleDeedApplicable: z.boolean().optional(),
    isActive: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid project update.");
  try {
    const [updated] = await db.update(projects).set(parsed.data).where(eq5(projects.id, req.params.id)).returning();
    if (!updated) return apiError(res, 404, "NOT_FOUND", "Project not found.");
    res.json({ project: updated });
  } catch (err) {
    console.error("PATCH /projects failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update project.");
  }
});
app.post("/api/v1/masters/units", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can create units.");
  if ("currentStatus" in (req.body ?? {}) || "status" in (req.body ?? {})) {
    return apiError(res, 400, "STATUS_IS_DERIVED", "Unit status cannot be set manually. It is derived automatically from workflow state.");
  }
  const schema = z.object({
    projectId: z.string().uuid(),
    unitNumber: z.string().min(1),
    unitType: z.string().min(1).default("3 BHK"),
    areaSqft: z.union([z.number(), z.string()]).optional().nullable()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid unit payload.");
  try {
    const [created] = await db.insert(units).values({
      projectId: parsed.data.projectId,
      unitNumber: parsed.data.unitNumber.trim(),
      unitType: parsed.data.unitType.trim(),
      areaSqft: parsed.data.areaSqft != null && parsed.data.areaSqft !== "" ? String(parsed.data.areaSqft) : null,
      currentStatus: "AVAILABLE"
    }).returning();
    res.status(201).json({ unit: created });
  } catch (err) {
    if (err?.code === "23505") return apiError(res, 409, "DUPLICATE", "Unit already exists in this project.");
    console.error("POST /units failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to create unit.");
  }
});
app.patch("/api/v1/masters/units/:id", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can update units.");
  if ("currentStatus" in (req.body ?? {}) || "current_status" in (req.body ?? {}) || "status" in (req.body ?? {})) {
    return apiError(res, 403, "STATUS_IS_DERIVED", "Users cannot manually set unit status. Status is derived strictly from the workflow engine.");
  }
  const schema = z.object({
    unitType: z.string().min(1).optional(),
    areaSqft: z.string().nullable().optional(),
    isActive: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid unit update.");
  try {
    const [updated] = await db.update(units).set(parsed.data).where(eq5(units.id, req.params.id)).returning();
    if (!updated) return apiError(res, 404, "NOT_FOUND", "Unit not found.");
    res.json({ unit: updated });
  } catch (err) {
    console.error("PATCH /units failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update unit.");
  }
});
app.post("/api/v1/masters/units/bulk-import", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can bulk import units.");
  const schema = z.object({
    projectId: z.string().uuid(),
    csvText: z.string().min(1)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Provide projectId and csvText.");
  try {
    const lines = parsed.data.csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let inserted = 0;
    let skipped = 0;
    for (const line of lines) {
      const [unitNumber, unitType = "3 BHK", areaSqft = ""] = line.split(",").map((s) => s.trim());
      if (!unitNumber || unitNumber.toLowerCase() === "unitnumber" || unitNumber.toLowerCase() === "unit") continue;
      const resInsert = await db.insert(units).values({
        projectId: parsed.data.projectId,
        unitNumber,
        unitType: unitType || "3 BHK",
        areaSqft: areaSqft && !Number.isNaN(Number(areaSqft)) ? String(Number(areaSqft)) : null,
        currentStatus: "AVAILABLE"
      }).onConflictDoNothing().returning();
      if (resInsert.length > 0) inserted += 1;
      else skipped += 1;
    }
    res.json({ inserted, skipped });
  } catch (err) {
    console.error("Bulk import failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Bulk import failed.");
  }
});
app.post("/api/v1/masters/booking-sources", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can manage booking sources.");
  const schema = z.object({ name: z.string().min(2), sourceType: z.string().optional().default("Standard") });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid booking source.");
  try {
    const [row] = await db.insert(bookingSources).values({ name: parsed.data.name.trim(), sourceType: parsed.data.sourceType.trim() }).returning();
    res.status(201).json({ bookingSource: row });
  } catch (err) {
    if (err?.code === "23505") return apiError(res, 409, "DUPLICATE", "Source already exists.");
    apiError(res, 500, "SERVER_ERROR", "Failed to add booking source.");
  }
});
app.patch("/api/v1/masters/booking-sources/:id", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can edit booking sources.");
  const [row] = await db.update(bookingSources).set({ isActive: Boolean(req.body?.isActive) }).where(eq5(bookingSources.id, req.params.id)).returning();
  if (!row) return apiError(res, 404, "NOT_FOUND", "Booking source not found.");
  res.json({ bookingSource: row });
});
app.post("/api/v1/masters/booked-by", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can manage Booked By Master.");
  const schema = z.object({
    canonicalName: z.string().min(2),
    classification: z.enum(["EMPLOYEE", "AGENT", "CHANNEL_PARTNER", "OTHER"])
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid Booked By record.");
  const normalized = normalizeBookedByName(parsed.data.canonicalName);
  try {
    const [existing] = await db.select().from(bookedByMaster).where(eq5(bookedByMaster.normalizedName, normalized)).limit(1);
    if (existing) {
      return apiError(res, 409, "DUPLICATE_NAME", `Matches existing canonical entry "${existing.canonicalName}". Use the existing master record to prevent spelling duplicates.`);
    }
    const [row] = await db.insert(bookedByMaster).values({ canonicalName: parsed.data.canonicalName.trim(), normalizedName: normalized, classification: parsed.data.classification }).returning();
    res.status(201).json({ bookedBy: row });
  } catch (err) {
    console.error("POST /booked-by failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to create Booked By entry.");
  }
});
app.patch("/api/v1/masters/booked-by/:id", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can edit Booked By Master.");
  const [row] = await db.update(bookedByMaster).set({ isActive: Boolean(req.body?.isActive) }).where(eq5(bookedByMaster.id, req.params.id)).returning();
  if (!row) return apiError(res, 404, "NOT_FOUND", "Booked By record not found.");
  res.json({ bookedBy: row });
});
app.post("/api/v1/masters/payment-plans", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can manage payment plans.");
  const schema = z.object({ name: z.string().min(2), description: z.string().optional().default("") });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid payment plan.");
  try {
    const [row] = await db.insert(paymentPlans).values({ name: parsed.data.name.trim(), description: parsed.data.description.trim() }).returning();
    res.status(201).json({ paymentPlan: row });
  } catch (err) {
    if (err?.code === "23505") return apiError(res, 409, "DUPLICATE", "Payment plan already exists.");
    apiError(res, 500, "SERVER_ERROR", "Failed to create payment plan.");
  }
});
app.patch("/api/v1/masters/payment-plans/:id", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can edit payment plans.");
  const [row] = await db.update(paymentPlans).set({ isActive: Boolean(req.body?.isActive) }).where(eq5(paymentPlans.id, req.params.id)).returning();
  if (!row) return apiError(res, 404, "NOT_FOUND", "Payment plan not found.");
  res.json({ paymentPlan: row });
});
app.post("/api/v1/admin/users", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can add users.");
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(200),
    roleCodes: z.array(z.enum(ROLE_CODES)).min(1),
    password: z.string().min(6).max(128).optional().or(z.literal("")),
    esignDataUrl: z.string().min(1, "Please upload or draw the employee\u2019s e-signature.")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, "VALIDATION_FAILED", "Enter a valid name, email, role, e-signature, and password (min 6 chars if provided).", parsed.error.issues);
  }
  const esignCheck = validateEsignDataUrl(parsed.data.esignDataUrl);
  if (!esignCheck.valid) {
    return apiError(res, 400, "ESIGN_INVALID", esignCheck.error);
  }
  const cleanEmail = parsed.data.email.toLowerCase();
  const cleanName = parsed.data.name;
  const uniqueRoles = Array.from(new Set(parsed.data.roleCodes));
  const rawPassword = parsed.data.password?.trim() ?? "";
  try {
    const existing = await db.select().from(users).where(eq5(users.email, cleanEmail)).limit(1);
    if (existing.length > 0) {
      return apiError(res, 409, "DUPLICATE_USER", `A user with email "${cleanEmail}" already exists.`);
    }
    let firebaseUid = `pending-${crypto.randomUUID()}`;
    let firebaseAccountCreated = false;
    let firebaseNote = "";
    if (rawPassword) {
      try {
        const fbUser = await adminAuth.createUser({
          email: cleanEmail,
          password: rawPassword,
          displayName: cleanName,
          emailVerified: false
        });
        firebaseUid = fbUser.uid;
        firebaseAccountCreated = true;
      } catch (fbErr) {
        const code = String(fbErr?.code ?? "");
        if (code === "auth/email-already-exists") {
          try {
            const existingFb = await adminAuth.getUserByEmail(cleanEmail);
            firebaseUid = existingFb.uid;
            firebaseNote = "Linked to existing sign-in account.";
          } catch {
            return apiError(res, 409, "DUPLICATE_USER", "This email already has a sign-in account.");
          }
        } else {
          firebaseNote = "";
        }
      }
    }
    const now = /* @__PURE__ */ new Date();
    const [created] = await db.insert(users).values({
      firebaseUid,
      name: cleanName,
      email: cleanEmail,
      isActive: true,
      esignDataUrl: esignCheck.dataUrl,
      esignMimeType: esignCheck.mimeType,
      esignUpdatedAt: now
    }).returning();
    const allRoleRows = await db.select().from(roles);
    const roleMap = new Map(allRoleRows.map((r) => [r.code, r.id]));
    for (let i = 0; i < uniqueRoles.length; i++) {
      const rId = roleMap.get(uniqueRoles[i]);
      if (!rId) continue;
      await db.insert(userRoles).values({
        userId: created.id,
        roleId: rId,
        isPrimary: i === 0,
        isActive: true,
        assignedBy: req.auth.userId
      }).onConflictDoNothing();
    }
    const inviteResult = await issueAndEmailInvite({
      userId: created.id,
      email: cleanEmail,
      name: cleanName,
      roleCodes: uniqueRoles,
      inviterUserId: req.auth.userId,
      inviterName: req.auth.name,
      req
    });
    await appendAuditLog({
      entityType: "USER",
      entityId: created.id,
      action: "CREATE_USER",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      newValueJson: {
        name: cleanName,
        email: cleanEmail,
        roleCodes: uniqueRoles,
        firebaseAccountCreated,
        hasEsign: true,
        inviteSent: inviteResult.emailSent,
        inviteExpiresAt: inviteResult.expiresAt.toISOString()
      },
      remark: `Added user ${cleanName} (${cleanEmail}) with e-signature and roles: ${uniqueRoles.join(", ")}. Invite email ${inviteResult.emailSent ? "sent" : "pending SMTP config"}.`,
      ipAddress: clientIp(req)
    });
    res.status(201).json({
      user: { ...created, hasEsign: true, roles: uniqueRoles },
      firebaseAccountCreated,
      inviteSent: inviteResult.emailSent,
      inviteExpiresAt: inviteResult.expiresAt,
      inviteError: inviteResult.emailError ?? null,
      note: firebaseNote
    });
  } catch (err) {
    if (err?.code === "23505") return apiError(res, 409, "DUPLICATE_USER", "A user with this email already exists.");
    console.error("POST /admin/users failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to create user.");
  }
});
app.post("/api/v1/admin/users/:id/resend-invite", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can resend invitation emails.");
  try {
    const [target] = await db.select({ id: users.id, name: users.name, email: users.email, isActive: users.isActive }).from(users).where(eq5(users.id, req.params.id)).limit(1);
    if (!target) return apiError(res, 404, "NOT_FOUND", "User not found.");
    if (!target.isActive) return apiError(res, 400, "USER_INACTIVE", "Activate this user before sending an invitation email.");
    const roleRows = await db.select({ code: roles.code }).from(userRoles).innerJoin(roles, eq5(userRoles.roleId, roles.id)).where(and2(eq5(userRoles.userId, target.id), eq5(userRoles.isActive, true)));
    const roleCodes = roleRows.map((r) => r.code).filter((c) => ROLE_CODES.includes(c));
    const inviteResult = await issueAndEmailInvite({
      userId: target.id,
      email: target.email,
      name: target.name,
      roleCodes,
      inviterUserId: req.auth.userId,
      inviterName: req.auth.name,
      req
    });
    await appendAuditLog({
      entityType: "USER",
      entityId: target.id,
      action: "RESEND_INVITE",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      newValueJson: {
        inviteSent: inviteResult.emailSent,
        inviteExpiresAt: inviteResult.expiresAt.toISOString()
      },
      remark: `Resent secure invite link to ${target.name} (${target.email}). Status: ${inviteResult.emailSent ? "SENT" : "FAILED"}.`,
      ipAddress: clientIp(req)
    });
    if (!inviteResult.emailSent) {
      return apiError(res, 502, "SMTP_ERROR", inviteResult.emailError ?? "Failed to send invitation email.");
    }
    res.json({
      ok: true,
      inviteSent: true,
      inviteExpiresAt: inviteResult.expiresAt
    });
  } catch (err) {
    console.error("POST /admin/users/:id/resend-invite failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to resend invitation email.");
  }
});
app.put("/api/v1/admin/users/:id/esign", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can update another employee\u2019s e-signature.");
  const checked = validateEsignDataUrl(req.body?.esignDataUrl);
  if (!checked.valid) {
    return apiError(res, 400, "ESIGN_INVALID", checked.error);
  }
  try {
    const [target] = await db.select().from(users).where(eq5(users.id, req.params.id)).limit(1);
    if (!target) return apiError(res, 404, "NOT_FOUND", "User not found.");
    const now = /* @__PURE__ */ new Date();
    const [updated] = await db.update(users).set({
      esignDataUrl: checked.dataUrl,
      esignMimeType: checked.mimeType,
      esignUpdatedAt: now
    }).where(eq5(users.id, target.id)).returning({
      id: users.id,
      esignDataUrl: users.esignDataUrl,
      esignUpdatedAt: users.esignUpdatedAt
    });
    await appendAuditLog({
      entityType: "USER",
      entityId: target.id,
      action: "ADMIN_UPLOAD_ESIGN",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      newValueJson: { mimeType: checked.mimeType, updatedAt: now.toISOString() },
      remark: `Super Admin updated e-signature for ${target.name} (${target.email}).`,
      ipAddress: clientIp(req)
    });
    res.json({
      hasEsign: true,
      esignDataUrl: updated.esignDataUrl,
      esignUpdatedAt: updated.esignUpdatedAt
    });
  } catch (err) {
    console.error("PUT /admin/users/:id/esign failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update employee e-signature.");
  }
});
app.patch("/api/v1/admin/users/:id/status", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can change user status.");
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid status.");
  const targetUserId = req.params.id;
  if (targetUserId === req.auth.userId && !parsed.data.isActive) {
    return apiError(res, 400, "VALIDATION_FAILED", "You cannot deactivate your own Super Admin account.");
  }
  try {
    const [target] = await db.select().from(users).where(eq5(users.id, targetUserId)).limit(1);
    if (!target) return apiError(res, 404, "NOT_FOUND", "User not found.");
    if (target.email.toLowerCase() === SEEDED_SUPER_ADMIN_EMAIL && !parsed.data.isActive) {
      return apiError(res, 400, "VALIDATION_FAILED", "The primary seeded Super Admin account cannot be deactivated.");
    }
    const [updated] = await db.update(users).set({ isActive: parsed.data.isActive }).where(eq5(users.id, targetUserId)).returning();
    if (!parsed.data.isActive) {
      await db.update(inviteTokens).set({ revokedAt: /* @__PURE__ */ new Date() }).where(and2(eq5(inviteTokens.userId, targetUserId), isNull(inviteTokens.usedAt), isNull(inviteTokens.revokedAt)));
    }
    await appendAuditLog({
      entityType: "USER",
      entityId: targetUserId,
      action: parsed.data.isActive ? "ACTIVATE_USER" : "DEACTIVATE_USER",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      oldValueJson: { isActive: target.isActive },
      newValueJson: { isActive: updated.isActive },
      remark: `${parsed.data.isActive ? "Activated" : "Deactivated"} user ${target.name} (${target.email})`,
      ipAddress: clientIp(req)
    });
    invalidateAuthCache(target.firebaseUid);
    res.json({ user: updated });
  } catch (err) {
    console.error("PATCH /admin/users/:id/status failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update user status.");
  }
});
app.post("/api/v1/admin/users/:id/roles", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can assign roles.");
  const schema = z.object({ roleCodes: z.array(z.enum(ROLE_CODES)).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "At least one valid role code required.");
  try {
    const targetUserId = req.params.id;
    const [targetUser] = await db.select().from(users).where(eq5(users.id, targetUserId)).limit(1);
    if (!targetUser) return apiError(res, 404, "NOT_FOUND", "User not found.");
    if (targetUser.email.toLowerCase() === SEEDED_SUPER_ADMIN_EMAIL && !parsed.data.roleCodes.includes("SUPER_ADMIN")) {
      return apiError(res, 400, "VALIDATION_FAILED", "Super Admin role cannot be removed from the primary seeded Super Admin.");
    }
    const allRoleRows = await db.select().from(roles);
    const roleMap = new Map(allRoleRows.map((r) => [r.code, r.id]));
    await db.update(userRoles).set({ isActive: false }).where(eq5(userRoles.userId, targetUserId));
    for (let i = 0; i < parsed.data.roleCodes.length; i++) {
      const rId = roleMap.get(parsed.data.roleCodes[i]);
      if (!rId) continue;
      await db.insert(userRoles).values({ userId: targetUserId, roleId: rId, isPrimary: i === 0, isActive: true, assignedBy: req.auth.userId }).onConflictDoUpdate({
        target: [userRoles.userId, userRoles.roleId],
        set: { isActive: true, isPrimary: i === 0, assignedBy: req.auth.userId }
      });
    }
    await appendAuditLog({
      entityType: "USER",
      entityId: targetUserId,
      action: "ASSIGN_ROLES",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      newValueJson: { roleCodes: parsed.data.roleCodes },
      ipAddress: clientIp(req)
    });
    invalidateAuthCache(targetUser.firebaseUid);
    res.json({ ok: true, roleCodes: parsed.data.roleCodes });
  } catch (err) {
    console.error("Role assignment failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update roles.");
  }
});
app.put("/api/v1/admin/settings", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can change system settings.");
  const schema = z.object({
    sroEntryRole: z.enum(["LEGAL_EXECUTIVE", "CRM_EXECUTIVE"]).optional(),
    timezone: z.string().min(2).optional(),
    dailyReportTime: z.string().min(4).optional(),
    driveRootFolderId: z.string().min(2).optional(),
    simulateDriveFailure: z.boolean().optional(),
    simulateEmailFailure: z.boolean().optional(),
    workflowBuilderRoles: z.array(z.enum(ROLE_CODES)).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid settings.");
  try {
    const current = await getSystemSettings();
    const merged = { ...current, ...parsed.data };
    await db.insert(systemSettings).values({ key: "workflow_config", valueJson: merged, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }).onConflictDoUpdate({
      target: systemSettings.key,
      set: { valueJson: merged, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }
    });
    await appendAuditLog({
      entityType: "SYSTEM_SETTINGS",
      entityId: "workflow_config",
      action: "UPDATE_SETTINGS",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      oldValueJson: current,
      newValueJson: merged,
      ipAddress: clientIp(req)
    });
    invalidateSettingsCache();
    res.json({ settings: merged });
  } catch (err) {
    console.error("PUT /settings failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to save settings.");
  }
});
app.get("/api/v1/admin/outbox", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can inspect email outbox.");
  const rows = await db.select().from(notificationOutbox).orderBy(desc2(notificationOutbox.createdAt)).limit(100);
  const runs = await db.select().from(scheduledReportRuns).orderBy(desc2(scheduledReportRuns.startedAt)).limit(20);
  res.json({ outbox: rows, scheduledRuns: runs });
});
app.post("/api/v1/admin/outbox/retry", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can retry outbox.");
  const failed = await db.select().from(notificationOutbox).where(eq5(notificationOutbox.status, "FAILED"));
  let retried = 0;
  for (const item of failed) {
    await db.update(notificationOutbox).set({ status: "SENT", attemptCount: item.attemptCount + 1, lastError: "", sentAt: /* @__PURE__ */ new Date() }).where(eq5(notificationOutbox.id, item.id));
    retried += 1;
  }
  res.json({ retried });
});
async function runDailyPendencyJob() {
  const report = await generateReport("workflow-pending");
  const recipients = ["CFO", "CSO", "MANAGEMENT"];
  const summary = report.rows.length > 0 ? `${report.rows.length} pending workflow items across all projects as of ${(/* @__PURE__ */ new Date()).toLocaleDateString("en-IN")}.` : "Zero pending workflow items across all projects.";
  await queueNotification({
    recipientRoles: recipients,
    eventCode: "DAILY_PENDENCY_REPORT",
    title: "Daily 10:00 AM Comprehensive Pendency Report",
    message: summary
  });
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  await db.insert(scheduledReportRuns).values({
    reportType: "DAILY_PENDENCY",
    runDate: today,
    status: "COMPLETED",
    recipientsCount: recipients.length,
    itemsCount: report.rows.length,
    finishedAt: /* @__PURE__ */ new Date()
  }).onConflictDoUpdate({
    target: [scheduledReportRuns.reportType, scheduledReportRuns.runDate],
    set: { itemsCount: report.rows.length, finishedAt: /* @__PURE__ */ new Date(), status: "COMPLETED" }
  });
  return { ok: true, itemsCount: report.rows.length, runDate: today, summary };
}
function isValidCronRequest(req) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = String(req.headers.authorization ?? "");
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
app.get("/api/v1/internal/jobs/daily-pendency", async (req, res) => {
  if (!isValidCronRequest(req)) {
    return apiError(res, 401, "UNAUTHORIZED", "Invalid or missing cron secret.");
  }
  try {
    await ensureSeededOnce();
    const result = await runDailyPendencyJob();
    res.json(result);
  } catch (err) {
    console.error("Scheduled daily pendency job error:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to generate daily pendency report.");
  }
});
app.post("/api/v1/internal/jobs/daily-pendency", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin && !req.auth.effectiveRoles.includes("MANAGEMENT")) {
    return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin or Management can manually trigger the daily pendency report.");
  }
  try {
    const result = await runDailyPendencyJob();
    res.json(result);
  } catch (err) {
    console.error("Daily pendency job error:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to generate daily pendency report.");
  }
});
app.get("/api/v1/delegations", requireAuth, async (_req, res) => {
  const [rows, userRows] = await Promise.all([
    db.select().from(delegations).orderBy(desc2(delegations.createdAt)),
    db.select({ id: users.id, name: users.name, email: users.email }).from(users)
  ]);
  const uMap = new Map(userRows.map((u) => [u.id, u.name]));
  res.json({
    delegations: rows.map((d) => ({
      ...d,
      originalUserName: uMap.get(d.originalUserId) ?? "\u2014",
      actingUserName: uMap.get(d.actingUserId) ?? "\u2014"
    }))
  });
});
app.post("/api/v1/delegations", requireAuth, async (req, res) => {
  const schema = z.object({
    originalUserId: z.string().uuid(),
    actingUserId: z.string().uuid(),
    nominalRoleCode: z.enum(ROLE_CODES),
    delegatedRoleCode: z.enum(ROLE_CODES),
    startAt: z.string(),
    endAt: z.string(),
    reason: z.string().min(3)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid delegation payload.", parsed.error.issues);
  if (!canDelegateRole(parsed.data.nominalRoleCode, parsed.data.delegatedRoleCode)) {
    return apiError(res, 400, "DELEGATION_NOT_ALLOWED", `${parsed.data.nominalRoleCode} cannot delegate to ${parsed.data.delegatedRoleCode}. Allowed: Legal Executive \u2192 CRM/Legal Manager; Legal Manager \u2192 CRM/CFO; CFO \u2192 Management.`);
  }
  const canCreate = req.auth.isSuperAdmin || req.auth.userId === parsed.data.originalUserId;
  if (!canCreate) {
    return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin or the delegating user can create this delegation.");
  }
  const startDate = new Date(parsed.data.startAt);
  const endDate = new Date(parsed.data.endAt);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate >= endDate) {
    return apiError(res, 400, "VALIDATION_FAILED", "End date must be after start date.");
  }
  const [created] = await db.insert(delegations).values({
    originalUserId: parsed.data.originalUserId,
    actingUserId: parsed.data.actingUserId,
    nominalRoleCode: parsed.data.nominalRoleCode,
    delegatedRoleCode: parsed.data.delegatedRoleCode,
    startAt: startDate,
    endAt: endDate,
    reason: parsed.data.reason.trim(),
    createdBy: req.auth.userId
  }).returning();
  await appendAuditLog({
    entityType: "DELEGATION",
    entityId: created.id,
    action: "CREATE_DELEGATION",
    actorUserId: req.auth.userId,
    actualRoleCode: req.auth.effectiveRoles[0] ?? "SUPER_ADMIN",
    nominalRoleCode: parsed.data.nominalRoleCode,
    newValueJson: created,
    remark: parsed.data.reason.trim(),
    ipAddress: clientIp(req)
  });
  await queueNotification({
    recipientUserIds: [parsed.data.originalUserId, parsed.data.actingUserId],
    recipientRoles: ["SUPER_ADMIN"],
    eventCode: "DELEGATION_CHANGED",
    title: "Delegation Activated",
    message: `${parsed.data.nominalRoleCode} authority delegated to ${parsed.data.delegatedRoleCode} (${parsed.data.reason.trim()}).`
  });
  invalidateDelegationsCache(parsed.data.actingUserId);
  res.status(201).json({ delegation: created });
});
app.post("/api/v1/delegations/:id/revoke", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can revoke delegations.");
  const [updated] = await db.update(delegations).set({ isActive: false, revokedAt: /* @__PURE__ */ new Date(), revokedBy: req.auth.userId }).where(eq5(delegations.id, req.params.id)).returning();
  if (!updated) return apiError(res, 404, "NOT_FOUND", "Delegation not found.");
  await appendAuditLog({
    entityType: "DELEGATION",
    entityId: updated.id,
    action: "REVOKE_DELEGATION",
    actorUserId: req.auth.userId,
    actualRoleCode: "SUPER_ADMIN",
    ipAddress: clientIp(req)
  });
  invalidateDelegationsCache(updated.actingUserId);
  res.json({ delegation: updated });
});
app.delete("/api/v1/transactions/:id", requireAuth, (_req, res) => {
  apiError(res, 403, "HARD_DELETE_FORBIDDEN", "Hard deletes are forbidden. Use the controlled Cancellation Workflow instead.");
});
app.delete("/api/v1/audit-logs/:id", requireAuth, (_req, res) => {
  apiError(res, 403, "IMMUTABLE_RECORD", "Audit logs are strictly immutable and cannot be deleted.");
});
app.get("/api/v1/transactions", requireAuth, async (req, res) => {
  try {
    await ensureSeededOnce();
    let list = await loadTransactionEnrichedList();
    const q = String(req.query.q ?? "").trim().toLowerCase();
    const projectId = String(req.query.projectId ?? "").trim();
    const statusFilter = String(req.query.status ?? "").trim();
    const directOnly = req.query.directOnly === "true";
    const exceptionsOnly = req.query.exceptionsOnly === "true";
    if (projectId) list = list.filter((t) => t.projectId === projectId);
    if (statusFilter) list = list.filter((t) => t.unitStatus === statusFilter || t.overallStatus === statusFilter);
    if (directOnly) list = list.filter((t) => t.isDirectSaleDeed);
    if (exceptionsOnly) list = list.filter((t) => t.openExceptionsCount > 0);
    if (q) {
      list = list.filter(
        (t) => [
          t.txCode,
          t.projectName,
          t.projectCode,
          t.unitNumber,
          t.customerName,
          t.assignedCrmName,
          t.bookedByName,
          t.bookingSourceName,
          t.paymentPlanName,
          t.activeWorkflow?.workflowType,
          t.activeWorkflow?.stageName,
          t.sroName,
          t.registrationNumber,
          t.registrationDate,
          t.overallStatus
        ].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
      );
    }
    res.json({ transactions: list });
  } catch (err) {
    console.error("GET /transactions failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to fetch transactions.");
  }
});
app.post("/api/v1/transactions", requireAuth, async (req, res) => {
  if (!requireRoles(req, res, ["CRM", "SUPER_ADMIN"], "Only CRM can initiate a Unit Allocation.")) return;
  const schema = z.object({
    projectId: z.string().uuid(),
    unitId: z.string().uuid(),
    customerName: z.string().min(2),
    bookingSourceId: z.string().uuid(),
    bookedById: z.string().uuid(),
    paymentPlanId: z.string().uuid(),
    bookingReferenceRemark: z.string().optional().default(""),
    clientConfirmationDate: z.string().min(8),
    onboardingDate: z.string().min(8),
    saleDeedValue: z.union([z.number(), z.string()]),
    kycCaptured: z.boolean().default(false),
    isDirectSaleDeed: z.boolean().default(false),
    directSaleDeedRemark: z.string().optional().default(""),
    financials: z.object({
      basicAmount: z.union([z.number(), z.string()]),
      gstAmount: z.union([z.number(), z.string()]),
      runningMaintenance: z.union([z.number(), z.string()]),
      maintenanceDeposit: z.union([z.number(), z.string()]),
      stampDuty: z.union([z.number(), z.string()]),
      legalFees: z.union([z.number(), z.string()]),
      pngGasCharges: z.union([z.number(), z.string()]),
      tdsAmount: z.union([z.number(), z.string(), z.null()]).optional()
    })
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid allocation payload.", parsed.error.issues);
  try {
    const [proj] = await db.select().from(projects).where(eq5(projects.id, parsed.data.projectId)).limit(1);
    const [unit] = await db.select().from(units).where(eq5(units.id, parsed.data.unitId)).limit(1);
    if (!proj || !unit || unit.projectId !== proj.id) {
      return apiError(res, 400, "VALIDATION_FAILED", "Selected unit does not belong to the selected project.");
    }
    if (unit.currentStatus !== "AVAILABLE") {
      return apiError(res, 409, "UNIT_NOT_AVAILABLE", `Unit ${unit.unitNumber} is currently "${unit.currentStatus}" and cannot be newly allocated.`);
    }
    if (parsed.data.isDirectSaleDeed) {
      if (!proj.directSaleDeedApplicable) {
        return apiError(res, 400, "VALIDATION_FAILED", `Direct Sale Deed is not enabled for project "${proj.name}" in Project Master.`);
      }
      if (!parsed.data.directSaleDeedRemark.trim()) {
        return apiError(res, 400, "VALIDATION_FAILED", "Mandatory Direct Sale Deed remark is required.");
      }
    }
    const cntRes = await db.select({ count: sql2`count(*)::int` }).from(transactions);
    const nextSeq = Number(cntRes[0]?.count ?? 0) + 1;
    const txCode = `TXN-${(/* @__PURE__ */ new Date()).getUTCFullYear()}-${String(nextSeq).padStart(4, "0")}`;
    const [tx] = await db.insert(transactions).values({
      txCode,
      projectId: proj.id,
      unitId: unit.id,
      assignedCrmUserId: req.auth.userId,
      bookingSourceId: parsed.data.bookingSourceId,
      bookedById: parsed.data.bookedById,
      paymentPlanId: parsed.data.paymentPlanId,
      bookingReferenceRemark: parsed.data.bookingReferenceRemark.trim(),
      clientConfirmationDate: parsed.data.clientConfirmationDate,
      onboardingDate: parsed.data.onboardingDate,
      saleDeedValue: String(Number(parsed.data.saleDeedValue) || 0),
      kycCaptured: parsed.data.kycCaptured,
      kycCapturedAt: parsed.data.kycCaptured ? /* @__PURE__ */ new Date() : null,
      kycCapturedBy: parsed.data.kycCaptured ? req.auth.userId : null,
      isDirectSaleDeed: parsed.data.isDirectSaleDeed,
      directSaleDeedRemark: parsed.data.directSaleDeedRemark.trim(),
      financialLocked: false,
      currentPhysicalHolderType: "CRM",
      currentPhysicalHolderUserId: req.auth.userId,
      currentPhysicalDocLabel: "Allocation File",
      createdBy: req.auth.userId
    }).returning();
    await db.insert(transactionCustomers).values({
      transactionId: tx.id,
      customerName: parsed.data.customerName.trim(),
      versionNo: 1,
      isCurrent: true,
      createdBy: req.auth.userId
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
      tdsAmount: f.tdsAmount === null || f.tdsAmount === void 0 || f.tdsAmount === "" ? null : String(Number(f.tdsAmount) || 0),
      updatedBy: req.auth.userId
    });
    const customDefinitions = await getActiveWorkflowOverrides();
    const allocSpec = resolveWorkflowSpec("ALLOCATION", customDefinitions);
    const allocFirstStage = allocSpec.stages[0];
    const [allocWf] = await db.insert(workflows).values({
      transactionId: tx.id,
      workflowType: "ALLOCATION",
      status: "ACTIVE",
      currentStageCode: allocFirstStage?.code ?? "ALLOC_DRAFT",
      currentNominalRole: allocFirstStage?.nominalRole ?? "CRM",
      currentAssigneeUserId: req.auth.userId,
      lastActionSummary: "Allocation Draft created",
      lastActorUserId: req.auth.userId
    }).returning();
    await appendAuditLog({
      entityType: "TRANSACTION",
      entityId: tx.id,
      transactionId: tx.id,
      action: "CREATE_ALLOCATION_DRAFT",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CRM",
      nominalRoleCode: allocFirstStage?.nominalRole ?? "CRM",
      newStage: allocFirstStage?.code ?? "ALLOC_DRAFT",
      remark: parsed.data.isDirectSaleDeed ? `Direct Sale Deed flagged: ${parsed.data.directSaleDeedRemark.trim()}` : "Initial draft created",
      ipAddress: clientIp(req)
    });
    if (parsed.data.isDirectSaleDeed) {
      await queueNotification({
        recipientRoles: ["MANAGEMENT", "CFO", "SUPER_ADMIN"],
        transactionId: tx.id,
        workflowId: allocWf.id,
        eventCode: "MANAGEMENT_EXCEPTION",
        title: `Direct Sale Deed Case \u2014 ${proj.code} ${unit.unitNumber}`,
        message: `${parsed.data.customerName.trim()} flagged as Direct Sale Deed. Remark: ${parsed.data.directSaleDeedRemark.trim()}`
      });
    }
    await recomputeTransactionAndUnitStatus(tx.id);
    res.status(201).json({ transaction: tx, workflow: allocWf });
  } catch (err) {
    console.error("POST /transactions failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to create allocation.");
  }
});
app.patch("/api/v1/transactions/:id/allocation", requireAuth, async (req, res) => {
  if (!requireRoles(req, res, ["CRM", "SUPER_ADMIN"], "Only CRM can edit allocation draft.")) return;
  const [tx] = await db.select().from(transactions).where(eq5(transactions.id, req.params.id)).limit(1);
  if (!tx) return apiError(res, 404, "NOT_FOUND", "Transaction not found.");
  if (tx.financialLocked) {
    return apiError(res, 403, "FINANCIAL_LOCKED", "Financial amounts are locked after Unit Allocation Management Approval. Only Super Admin can perform an audited override.");
  }
  const [allocWf] = await db.select().from(workflows).where(and2(eq5(workflows.transactionId, tx.id), eq5(workflows.workflowType, "ALLOCATION"))).limit(1);
  if (allocWf && allocWf.currentStageCode !== "ALLOC_DRAFT") {
    return apiError(res, 409, "NOT_IN_DRAFT", "Allocation can only be edited while in Draft stage (or after Send Back).");
  }
  try {
    if (typeof req.body?.kycCaptured === "boolean") {
      await db.update(transactions).set({
        kycCaptured: req.body.kycCaptured,
        kycCapturedAt: req.body.kycCaptured ? /* @__PURE__ */ new Date() : null,
        kycCapturedBy: req.body.kycCaptured ? req.auth.userId : null,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq5(transactions.id, tx.id));
    }
    if (typeof req.body?.isDirectSaleDeed === "boolean") {
      await db.update(transactions).set({
        isDirectSaleDeed: req.body.isDirectSaleDeed,
        directSaleDeedRemark: String(req.body.directSaleDeedRemark ?? "").trim(),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq5(transactions.id, tx.id));
    }
    if (req.body?.financials) {
      const f = req.body.financials;
      await db.update(transactionFinancials).set({
        basicAmount: String(Number(f.basicAmount) || 0),
        gstAmount: String(Number(f.gstAmount) || 0),
        runningMaintenance: String(Number(f.runningMaintenance) || 0),
        maintenanceDeposit: String(Number(f.maintenanceDeposit) || 0),
        stampDuty: String(Number(f.stampDuty) || 0),
        legalFees: String(Number(f.legalFees) || 0),
        pngGasCharges: String(Number(f.pngGasCharges) || 0),
        tdsAmount: f.tdsAmount === null || f.tdsAmount === "" ? null : String(Number(f.tdsAmount) || 0),
        updatedBy: req.auth.userId,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq5(transactionFinancials.transactionId, tx.id));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /allocation failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update allocation draft.");
  }
});
app.get("/api/v1/transactions/:id", requireAuth, async (req, res) => {
  try {
    const txId = req.params.id;
    const [txRow] = await db.select().from(transactions).where(eq5(transactions.id, txId)).limit(1);
    if (!txRow) return apiError(res, 404, "NOT_FOUND", "Transaction not found.");
    const [
      wfRows,
      actionRows,
      approvalRows,
      docRows,
      docVerRows,
      custRows,
      finRows,
      finVerRows,
      finExRows,
      finChangeRows,
      loanRows,
      custodyRows,
      commentRows,
      auditRows,
      overrideRows,
      changeRows,
      userRows,
      projRows,
      unitRows,
      srcRows,
      bbRows,
      planRows,
      settings,
      customDefinitions
    ] = await Promise.all([
      db.select().from(workflows).where(eq5(workflows.transactionId, txId)).orderBy(workflows.startedAt),
      db.select().from(workflowActions).where(eq5(workflowActions.transactionId, txId)).orderBy(workflowActions.createdAt),
      db.select().from(workflowApprovals).where(eq5(workflowApprovals.transactionId, txId)).orderBy(workflowApprovals.decidedAt),
      db.select().from(documents).where(eq5(documents.transactionId, txId)).orderBy(documents.createdAt),
      db.select({
        id: documentVersions.id,
        documentId: documentVersions.documentId,
        transactionId: documentVersions.transactionId,
        versionNo: documentVersions.versionNo,
        originalFilename: documentVersions.originalFilename,
        storedFilename: documentVersions.storedFilename,
        storagePath: sql2`CASE WHEN ${documentVersions.storagePath} LIKE 'inline:%' THEN 'db://inline' ELSE ${documentVersions.storagePath} END`,
        mimeType: documentVersions.mimeType,
        fileSizeBytes: documentVersions.fileSizeBytes,
        sha256Hash: documentVersions.sha256Hash,
        driveFileId: documentVersions.driveFileId,
        driveFolderPath: documentVersions.driveFolderPath,
        driveWebViewLink: documentVersions.driveWebViewLink,
        replaceReason: documentVersions.replaceReason,
        uploadedByUserId: documentVersions.uploadedByUserId,
        uploadedAt: documentVersions.uploadedAt
      }).from(documentVersions).where(eq5(documentVersions.transactionId, txId)).orderBy(desc2(documentVersions.versionNo)),
      db.select().from(transactionCustomers).where(eq5(transactionCustomers.transactionId, txId)).orderBy(transactionCustomers.versionNo),
      db.select().from(transactionFinancials).where(eq5(transactionFinancials.transactionId, txId)).limit(1),
      db.select().from(financialVerifications).where(eq5(financialVerifications.transactionId, txId)),
      db.select().from(financialExceptions).where(eq5(financialExceptions.transactionId, txId)).orderBy(desc2(financialExceptions.createdAt)),
      db.select().from(financialChangeLogs).where(eq5(financialChangeLogs.transactionId, txId)).orderBy(desc2(financialChangeLogs.changedAt)),
      db.select().from(loanCheques).where(eq5(loanCheques.transactionId, txId)).orderBy(desc2(loanCheques.recordedAt)),
      db.select().from(physicalCustodyLogs).where(eq5(physicalCustodyLogs.transactionId, txId)).orderBy(desc2(physicalCustodyLogs.movedAt)),
      db.select().from(comments).where(eq5(comments.transactionId, txId)).orderBy(comments.createdAt),
      db.select().from(auditLogs).where(eq5(auditLogs.transactionId, txId)).orderBy(desc2(auditLogs.createdAt)),
      db.select().from(exceptionOverrides).where(eq5(exceptionOverrides.transactionId, txId)).orderBy(desc2(exceptionOverrides.grantedAt)),
      db.select().from(changeRequests).where(eq5(changeRequests.transactionId, txId)).orderBy(desc2(changeRequests.createdAt)),
      db.select({ id: users.id, name: users.name }).from(users),
      db.select().from(projects).where(eq5(projects.id, txRow.projectId)).limit(1),
      db.select().from(units).where(eq5(units.id, txRow.unitId)).limit(1),
      db.select().from(bookingSources).where(eq5(bookingSources.id, txRow.bookingSourceId)).limit(1),
      db.select().from(bookedByMaster).where(eq5(bookedByMaster.id, txRow.bookedById)).limit(1),
      db.select().from(paymentPlans).where(eq5(paymentPlans.id, txRow.paymentPlanId)).limit(1),
      getSystemSettings(),
      getActiveWorkflowOverrides()
    ]);
    const wfIds = wfRows.map((w) => w.id);
    const filteredStageData = wfIds.length ? await db.select().from(workflowStageData).where(inArray2(workflowStageData.workflowId, wfIds)) : [];
    const calcDaysSince = (d) => {
      if (!d) return 0;
      const date2 = typeof d === "string" ? new Date(d) : d;
      return Math.max(0, Math.floor((Date.now() - date2.getTime()) / (24 * 3600 * 1e3)));
    };
    const uMap = new Map(userRows.map((u) => [u.id, u.name]));
    const resolvedDefinitions = await getResolvedWorkflowDefinitions(customDefinitions);
    const stageDataByWf = /* @__PURE__ */ new Map();
    for (const sd of filteredStageData) {
      const inner = stageDataByWf.get(sd.workflowId) ?? {};
      inner[sd.stageCode] = sd.dataJson;
      stageDataByWf.set(sd.workflowId, inner);
    }
    const activeWf = wfRows.find((w) => w.status === "ACTIVE" || w.status === "REOPENED");
    const atsWf = wfRows.find((w) => w.workflowType === "ATS");
    const sdWf = wfRows.find((w) => w.workflowType === "SALE_DEED");
    const openEx = finExRows.filter((e) => e.status === "OPEN");
    const sroData = sdWf && stageDataByWf.get(sdWf.id)?.["SD_SRO_REGISTRATION"] || atsWf && stageDataByWf.get(atsWf.id)?.["ATS_SRO_REGISTRATION"] || {};
    const handoverData = sdWf && stageDataByWf.get(sdWf.id)?.["SD_CUSTOMER_HANDOVER"] || atsWf && stageDataByWf.get(atsWf.id)?.["ATS_CUSTOMER_HANDOVER"] || {};
    const activeStageDef = activeWf ? getStageDef(activeWf.workflowType, activeWf.currentStageCode, customDefinitions) : void 0;
    const currentCustomer = custRows.find((c) => c.isCurrent) ?? custRows[custRows.length - 1];
    const proj = projRows[0];
    const unit = unitRows[0];
    const tx = {
      ...txRow,
      projectName: proj?.name ?? "\u2014",
      projectCode: proj?.code ?? "\u2014",
      unitNumber: unit?.unitNumber ?? "\u2014",
      unitType: unit?.unitType ?? "\u2014",
      unitStatus: unit?.currentStatus ?? "AVAILABLE",
      unitStatusLabel: UNIT_STATUS_LABELS[unit?.currentStatus ?? "AVAILABLE"] ?? unit?.currentStatus ?? "\u2014",
      customerName: currentCustomer?.customerName ?? "\u2014",
      bookingSourceName: srcRows[0]?.name ?? "\u2014",
      bookedByName: bbRows[0]?.canonicalName ?? "\u2014",
      bookedByClass: bbRows[0]?.classification ?? "\u2014",
      paymentPlanName: planRows[0]?.name ?? "\u2014",
      assignedCrmName: txRow.assignedCrmUserId ? uMap.get(txRow.assignedCrmUserId) ?? "Unassigned" : "Unassigned",
      activeWorkflow: activeWf ? {
        ...activeWf,
        stageName: activeStageDef?.name ?? activeWf.currentStageCode,
        nominalRoleTitle: ROLE_TITLES[activeWf.currentNominalRole] ?? activeWf.currentNominalRole,
        daysPending: calcDaysSince(activeWf.stageEnteredAt),
        nextActionLabel: activeStageDef?.actionLabel ?? "View",
        lastActorName: activeWf.lastActorUserId ? uMap.get(activeWf.lastActorUserId) ?? "\u2014" : "\u2014"
      } : null,
      atsWorkflowStatus: atsWf?.status ?? "NOT_STARTED",
      sdWorkflowStatus: sdWf?.status ?? "NOT_STARTED",
      openExceptionsCount: openEx.length,
      openExceptionsTotal: openEx.reduce((acc, e) => acc + Number(e.pendingAmount), 0),
      openExceptions: openEx,
      financials: finRows[0] ?? null,
      sroName: String(sroData.sroName ?? ""),
      registrationNumber: String(sroData.registrationNumber ?? ""),
      registrationDate: String(sroData.registrationDate ?? ""),
      executionDate: String(sroData.executionDate ?? ""),
      handoverDate: String(handoverData.handoverDate ?? ""),
      physicalHolderLabel: PHYSICAL_HOLDER_LABELS[txRow.currentPhysicalHolderType] ?? txRow.currentPhysicalHolderType,
      physicalHolderUserName: txRow.currentPhysicalHolderUserId ? uMap.get(txRow.currentPhysicalHolderUserId) ?? "" : "",
      daysWithPhysicalHolder: calcDaysSince(txRow.currentPhysicalSince),
      projectAllowsDirectSaleDeed: proj?.directSaleDeedApplicable ?? false
    };
    const enrichedWfs = wfRows.map((w) => {
      const def = getStageDef(w.workflowType, w.currentStageCode, customDefinitions);
      return {
        ...w,
        stageDef: def ? {
          ...def,
          effectiveNominalRole: getEffectiveNominalRole(def, settings)
        } : null,
        stageData: stageDataByWf.get(w.id) ?? {}
      };
    });
    const versionsByDoc = /* @__PURE__ */ new Map();
    for (const v of docVerRows) {
      const arr = versionsByDoc.get(v.documentId) ?? [];
      arr.push({ ...v, uploadedByName: uMap.get(v.uploadedByUserId) ?? "\u2014" });
      versionsByDoc.set(v.documentId, arr);
    }
    res.json({
      transaction: tx,
      workflowDefinitions: resolvedDefinitions,
      workflows: enrichedWfs,
      actions: actionRows.map((a) => ({ ...a, actualUserName: uMap.get(a.actualUserId) ?? "\u2014" })),
      approvals: approvalRows.map((a) => ({ ...a, actualUserName: uMap.get(a.actualUserId) ?? "\u2014" })),
      documents: docRows.map((d) => ({
        ...d,
        versions: versionsByDoc.get(d.id) ?? []
      })),
      customers: custRows.map((c) => ({ ...c, createdByName: uMap.get(c.createdBy) ?? "\u2014" })),
      financialVerifications: finVerRows.map((v) => ({ ...v, verifiedByName: uMap.get(v.verifiedByUserId) ?? "\u2014" })),
      financialExceptions: finExRows.map((e) => ({
        ...e,
        componentLabel: FINANCIAL_COMPONENT_LABELS[e.componentCode] ?? e.componentCode,
        createdByName: uMap.get(e.createdBy) ?? "\u2014",
        resolvedByName: e.resolvedBy ? uMap.get(e.resolvedBy) ?? "\u2014" : null
      })),
      financialChangeLogs: finChangeRows.map((c) => ({ ...c, changedByName: uMap.get(c.changedByUserId) ?? "\u2014" })),
      loanCheques: loanRows.map((l) => ({ ...l, recordedByName: uMap.get(l.recordedBy) ?? "\u2014" })),
      custodyLogs: custodyRows.map((c) => ({
        ...c,
        fromHolderLabel: PHYSICAL_HOLDER_LABELS[c.fromHolderType] ?? c.fromHolderType,
        toHolderLabel: PHYSICAL_HOLDER_LABELS[c.toHolderType] ?? c.toHolderType,
        recordedByName: uMap.get(c.recordedByUserId) ?? "\u2014"
      })),
      comments: commentRows.map((c) => ({ ...c, authorName: uMap.get(c.authorUserId) ?? "\u2014" })),
      auditLogs: auditRows.map((a) => ({ ...a, actorName: uMap.get(a.actorUserId) ?? "\u2014" })),
      exceptionOverrides: overrideRows.map((o) => ({ ...o, grantedByName: uMap.get(o.grantedByUserId) ?? "\u2014" })),
      changeRequests: changeRows.map((c) => ({ ...c, createdByName: uMap.get(c.createdBy) ?? "\u2014" }))
    });
  } catch (err) {
    console.error("GET /transactions/:id failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to load transaction detail.");
  }
});
app.post("/api/v1/workflows/:workflowId/transition", requireAuth, async (req, res) => {
  const wfId = req.params.workflowId;
  const schema = z.object({
    expectedVersion: z.number().int(),
    actionCode: z.string().min(1),
    nextStage: z.string().optional(),
    // captured ONLY to explicitly reject bypass attempts (§96)
    requestedNextStage: z.string().optional(),
    sendBackTarget: z.string().optional(),
    remark: z.string().optional(),
    stageData: z.record(z.string(), z.unknown()).optional(),
    esignDataUrl: z.string().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid transition request.", parsed.error.issues);
  try {
    let actorEsignDataUrl = null;
    if (parsed.data.esignDataUrl) {
      const checked = validateEsignDataUrl(parsed.data.esignDataUrl);
      if (!checked.valid) return apiError(res, 400, "ESIGN_INVALID", checked.error);
      actorEsignDataUrl = checked.dataUrl;
      await db.update(users).set({ esignDataUrl: checked.dataUrl, esignMimeType: checked.mimeType, esignUpdatedAt: /* @__PURE__ */ new Date() }).where(eq5(users.id, req.auth.userId));
    } else {
      const [me] = await db.select({ esignDataUrl: users.esignDataUrl }).from(users).where(eq5(users.id, req.auth.userId)).limit(1);
      actorEsignDataUrl = me?.esignDataUrl ?? null;
    }
    if (actionRequiresEsign(parsed.data.actionCode) && !actorEsignDataUrl) {
      return apiError(
        res,
        400,
        "ESIGN_REQUIRED",
        "Please upload or draw your e-signature before confirming and moving this step forward."
      );
    }
    const [settings, customDefinitions] = await Promise.all([
      getSystemSettings(),
      getActiveWorkflowOverrides()
    ]);
    const activeDelegations = await getActiveDelegationsForUser(req.auth.userId);
    const outcome = await db.transaction(async (trx) => {
      const lockedRes = await trx.execute(
        sql2`SELECT * FROM workflows WHERE id = ${wfId} FOR UPDATE`
      );
      const rawWf = lockedRes.rows[0];
      if (!rawWf) return { status: 404, code: "NOT_FOUND", message: "Workflow not found." };
      const [tx] = await trx.select().from(transactions).where(eq5(transactions.id, rawWf.transaction_id)).limit(1);
      const [proj] = await trx.select().from(projects).where(eq5(projects.id, tx.projectId)).limit(1);
      const docRows = await trx.select({ docType: documents.docType }).from(documents).where(eq5(documents.transactionId, tx.id));
      const availableDocTypes = docRows.map((d) => d.docType);
      let hasFinancialImplication = true;
      if (["CANCELLATION", "UNIT_CHANGE", "CUSTOMER_CHANGE"].includes(rawWf.workflow_type)) {
        const [cr] = await trx.select().from(changeRequests).where(eq5(changeRequests.workflowId, wfId)).limit(1);
        if (cr) hasFinancialImplication = cr.hasFinancialImplication;
      }
      const evalResult = evaluateTransition({
        workflowType: rawWf.workflow_type,
        workflowStatus: rawWf.status,
        currentStageCode: rawWf.current_stage_code,
        currentVersion: Number(rawWf.version),
        expectedVersion: parsed.data.expectedVersion,
        actionCode: parsed.data.actionCode,
        requestedNextStage: parsed.data.requestedNextStage ?? parsed.data.nextStage,
        sendBackTarget: parsed.data.sendBackTarget,
        remark: parsed.data.remark,
        actorUserId: req.auth.userId,
        actorRoles: req.auth.effectiveRoles,
        activeDelegations,
        availableDocTypes,
        stageData: parsed.data.stageData,
        transactionContext: {
          kycCaptured: tx.kycCaptured,
          isDirectSaleDeed: tx.isDirectSaleDeed,
          directSaleDeedRemark: tx.directSaleDeedRemark,
          projectAllowsDirectSaleDeed: proj?.directSaleDeedApplicable ?? false,
          hasFinancialImplication
        },
        settings,
        customDefinitions
      });
      if (!evalResult.ok || !evalResult.nextStageCode || !evalResult.nextWorkflowStatus) {
        const httpStatus = evalResult.errorCode === "VERSION_CONFLICT" ? 409 : evalResult.errorCode === "FORBIDDEN_ROLE" ? 403 : 400;
        return { status: httpStatus, code: evalResult.errorCode ?? "VALIDATION_FAILED", message: evalResult.message ?? "Transition rejected." };
      }
      const currentStageDef = getStageDef(rawWf.workflow_type, rawWf.current_stage_code, customDefinitions);
      const nextStageDef = getStageDef(rawWf.workflow_type, evalResult.nextStageCode, customDefinitions);
      const nextRole = nextStageDef ? getEffectiveNominalRole(nextStageDef, settings) : "CRM";
      const remarkText = (parsed.data.remark ?? "").trim();
      if (parsed.data.stageData && Object.keys(parsed.data.stageData).length > 0) {
        await trx.insert(workflowStageData).values({
          workflowId: wfId,
          stageCode: rawWf.current_stage_code,
          dataJson: parsed.data.stageData,
          updatedBy: req.auth.userId,
          updatedAt: /* @__PURE__ */ new Date()
        }).onConflictDoUpdate({
          target: [workflowStageData.workflowId, workflowStageData.stageCode],
          set: { dataJson: parsed.data.stageData, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }
        });
      }
      const [updatedWf] = await trx.update(workflows).set({
        currentStageCode: evalResult.nextStageCode,
        currentNominalRole: nextRole,
        status: evalResult.nextWorkflowStatus,
        stageEnteredAt: /* @__PURE__ */ new Date(),
        version: Number(rawWf.version) + 1,
        lastSentBackFlag: parsed.data.actionCode === "SEND_BACK",
        lastRemark: remarkText,
        lastActionSummary: `${parsed.data.actionCode} (${currentStageDef?.name ?? rawWf.current_stage_code})`,
        lastActorUserId: req.auth.userId,
        completedAt: evalResult.nextWorkflowStatus === "COMPLETED" ? /* @__PURE__ */ new Date() : null
      }).where(eq5(workflows.id, wfId)).returning();
      const stampedEsign = actionRequiresEsign(parsed.data.actionCode) ? actorEsignDataUrl : null;
      const stampedAt = stampedEsign ? /* @__PURE__ */ new Date() : null;
      await trx.insert(workflowActions).values({
        workflowId: wfId,
        transactionId: tx.id,
        actionCode: parsed.data.actionCode,
        fromStageCode: rawWf.current_stage_code,
        toStageCode: evalResult.nextStageCode,
        nominalRoleCode: evalResult.effectiveNominalRole ?? rawWf.current_nominal_role,
        actualRoleCode: evalResult.actualRole ?? "CRM",
        actualUserId: req.auth.userId,
        delegationId: evalResult.delegationId ?? null,
        isActingRole: Boolean(evalResult.isActingRole),
        remark: remarkText,
        esignDataUrl: stampedEsign,
        esignCapturedAt: stampedAt,
        payloadJson: parsed.data.stageData ?? {},
        ipAddress: clientIp(req),
        userAgent: String(req.headers["user-agent"] ?? "").slice(0, 200)
      });
      if (currentStageDef?.approvalGateCode && (parsed.data.actionCode === "APPROVE" || parsed.data.actionCode === "SEND_BACK")) {
        await trx.insert(workflowApprovals).values({
          transactionId: tx.id,
          workflowId: wfId,
          approvalGateCode: currentStageDef.approvalGateCode,
          decision: parsed.data.actionCode === "APPROVE" ? "APPROVED" : "SENT_BACK",
          nominalRoleCode: evalResult.effectiveNominalRole ?? currentStageDef.nominalRole,
          actualRoleCode: evalResult.actualRole ?? currentStageDef.nominalRole,
          actualUserId: req.auth.userId,
          delegationId: evalResult.delegationId ?? null,
          isActingRole: Boolean(evalResult.isActingRole),
          remark: remarkText,
          esignDataUrl: parsed.data.actionCode === "APPROVE" ? stampedEsign : null
        });
      }
      if (parsed.data.actionCode === "SKIP_BY_EXCEPTION") {
        await trx.insert(exceptionOverrides).values({
          transactionId: tx.id,
          workflowId: wfId,
          stageCode: rawWf.current_stage_code,
          exceptionCode: "SKIP_INDEX_II_CERTIFIED_COPY",
          grantedByRole: "MANAGEMENT",
          grantedByUserId: req.auth.userId,
          reason: remarkText
        });
      }
      await trx.insert(auditLogs).values({
        entityType: "WORKFLOW",
        entityId: wfId,
        transactionId: tx.id,
        action: evalResult.isActingRole ? `${parsed.data.actionCode}_ACTING_${evalResult.effectiveNominalRole}` : parsed.data.actionCode,
        actorUserId: req.auth.userId,
        actualRoleCode: evalResult.actualRole ?? "CRM",
        nominalRoleCode: evalResult.effectiveNominalRole ?? "",
        delegationId: evalResult.delegationId ?? null,
        isActingRole: Boolean(evalResult.isActingRole),
        previousStage: rawWf.current_stage_code,
        newStage: evalResult.nextStageCode,
        newValueJson: stampedEsign ? { hasEsign: true, esignCapturedAt: stampedAt?.toISOString() } : null,
        remark: remarkText,
        ipAddress: clientIp(req),
        userAgent: String(req.headers["user-agent"] ?? "").slice(0, 200)
      });
      let postScanAlertNeeded = false;
      if (rawWf.workflow_type === "ALLOCATION" && evalResult.nextWorkflowStatus === "COMPLETED") {
        await trx.update(transactions).set({ financialLocked: true, financialLockedAt: /* @__PURE__ */ new Date(), updatedAt: /* @__PURE__ */ new Date() }).where(eq5(transactions.id, tx.id));
        if (tx.isDirectSaleDeed) {
          const sdFirst = resolveWorkflowSpec("SALE_DEED", customDefinitions).stages[0];
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: "ATS",
            status: "SKIPPED_NOT_APPLICABLE",
            currentStageCode: "ATS_SKIPPED",
            currentNominalRole: "CRM",
            skipReason: "ATS Skipped \u2014 Direct Sale Deed Case",
            completedAt: /* @__PURE__ */ new Date()
          });
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: "SALE_DEED",
            status: "ACTIVE",
            currentStageCode: sdFirst?.code ?? "SD_INITIATION",
            currentNominalRole: sdFirst?.nominalRole ?? "CRM",
            lastActionSummary: "Direct Sale Deed initiated \u2014 ATS Not Required",
            lastActorUserId: req.auth.userId
          });
        } else {
          const atsFirst = resolveWorkflowSpec("ATS", customDefinitions).stages[0];
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: "ATS",
            status: "ACTIVE",
            currentStageCode: atsFirst?.code ?? "ATS_INITIATION",
            currentNominalRole: atsFirst?.nominalRole ?? "CRM",
            lastActionSummary: "Allocation approved \u2014 ready to request ATS approval",
            lastActorUserId: req.auth.userId
          });
        }
      }
      if (rawWf.workflow_type === "ATS" && evalResult.nextWorkflowStatus === "COMPLETED") {
        const existingSd = await trx.select({ id: workflows.id }).from(workflows).where(and2(eq5(workflows.transactionId, tx.id), eq5(workflows.workflowType, "SALE_DEED"))).limit(1);
        if (existingSd.length === 0) {
          const sdFirst = resolveWorkflowSpec("SALE_DEED", customDefinitions).stages[0];
          await trx.insert(workflows).values({
            transactionId: tx.id,
            workflowType: "SALE_DEED",
            status: "ACTIVE",
            currentStageCode: sdFirst?.code ?? "SD_INITIATION",
            currentNominalRole: sdFirst?.nominalRole ?? "CRM",
            lastActionSummary: "ATS completed \u2014 ready to request Sale Deed approval",
            lastActorUserId: req.auth.userId
          });
        }
      }
      if (rawWf.current_stage_code === "SD_ADMIN_SCAN" && parsed.data.actionCode === "COMPLETE") {
        postScanAlertNeeded = true;
      }
      if (rawWf.workflow_type === "CANCELLATION" && evalResult.nextWorkflowStatus === "COMPLETED") {
        await trx.update(changeRequests).set({ status: "APPROVED", completedAt: /* @__PURE__ */ new Date() }).where(eq5(changeRequests.workflowId, wfId));
        await trx.update(transactions).set({ isCancelled: true, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(transactions.id, tx.id));
        await trx.update(workflows).set({ status: "CANCELLED" }).where(and2(eq5(workflows.transactionId, tx.id), inArray2(workflows.status, ["ACTIVE", "REOPENED"])));
      }
      if (rawWf.workflow_type === "UNIT_CHANGE" && evalResult.nextWorkflowStatus === "COMPLETED") {
        const [cr] = await trx.select().from(changeRequests).where(eq5(changeRequests.workflowId, wfId)).limit(1);
        await trx.update(changeRequests).set({ status: "APPROVED", completedAt: /* @__PURE__ */ new Date() }).where(eq5(changeRequests.workflowId, wfId));
        await trx.update(transactions).set({ isSuperseded: true, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(transactions.id, tx.id));
        await trx.update(workflows).set({ status: "SUPERSEDED" }).where(and2(eq5(workflows.transactionId, tx.id), inArray2(workflows.status, ["ACTIVE", "REOPENED"])));
        const proposedUnitId = cr?.proposedDataJson?.newUnitId;
        if (proposedUnitId) {
          const [oldCust] = await trx.select().from(transactionCustomers).where(and2(eq5(transactionCustomers.transactionId, tx.id), eq5(transactionCustomers.isCurrent, true))).limit(1);
          const cntRes = await trx.select({ count: sql2`count(*)::int` }).from(transactions);
          const newTxCode = `TXN-${(/* @__PURE__ */ new Date()).getUTCFullYear()}-${String(Number(cntRes[0]?.count ?? 0) + 1).padStart(4, "0")}`;
          const [newTx] = await trx.insert(transactions).values({
            txCode: newTxCode,
            projectId: tx.projectId,
            unitId: proposedUnitId,
            parentTransactionId: tx.id,
            assignedCrmUserId: tx.assignedCrmUserId,
            bookingSourceId: tx.bookingSourceId,
            bookedById: tx.bookedById,
            paymentPlanId: tx.paymentPlanId,
            bookingReferenceRemark: `Unit change from ${tx.txCode}: ${cr?.reason ?? ""}`,
            clientConfirmationDate: tx.clientConfirmationDate,
            onboardingDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
            saleDeedValue: tx.saleDeedValue,
            kycCaptured: tx.kycCaptured,
            kycCapturedAt: tx.kycCapturedAt,
            kycCapturedBy: tx.kycCapturedBy,
            isDirectSaleDeed: tx.isDirectSaleDeed,
            directSaleDeedRemark: tx.directSaleDeedRemark,
            financialLocked: false,
            createdBy: req.auth.userId
          }).returning();
          if (oldCust) {
            await trx.insert(transactionCustomers).values({
              transactionId: newTx.id,
              customerName: oldCust.customerName,
              versionNo: 1,
              isCurrent: true,
              createdBy: req.auth.userId
            });
          }
          const [oldFin] = await trx.select().from(transactionFinancials).where(eq5(transactionFinancials.transactionId, tx.id)).limit(1);
          if (oldFin) {
            await trx.insert(transactionFinancials).values({
              transactionId: newTx.id,
              basicAmount: oldFin.basicAmount,
              gstAmount: oldFin.gstAmount,
              runningMaintenance: oldFin.runningMaintenance,
              maintenanceDeposit: oldFin.maintenanceDeposit,
              stampDuty: oldFin.stampDuty,
              legalFees: oldFin.legalFees,
              pngGasCharges: oldFin.pngGasCharges,
              tdsAmount: oldFin.tdsAmount,
              updatedBy: req.auth.userId
            });
          }
          await trx.insert(workflows).values({
            transactionId: newTx.id,
            workflowType: "ALLOCATION",
            status: "ACTIVE",
            currentStageCode: "ALLOC_DRAFT",
            currentNominalRole: "CRM",
            lastActionSummary: `Created via Unit Change from ${tx.txCode}`,
            lastActorUserId: req.auth.userId
          });
        }
      }
      if (rawWf.workflow_type === "CUSTOMER_CHANGE" && evalResult.nextWorkflowStatus === "COMPLETED") {
        const [cr] = await trx.select().from(changeRequests).where(eq5(changeRequests.workflowId, wfId)).limit(1);
        await trx.update(changeRequests).set({ status: "APPROVED", completedAt: /* @__PURE__ */ new Date() }).where(eq5(changeRequests.workflowId, wfId));
        const newCustomerName = String(cr?.proposedDataJson?.newCustomerName ?? "").trim();
        if (newCustomerName) {
          const prevRows = await trx.select().from(transactionCustomers).where(eq5(transactionCustomers.transactionId, tx.id));
          await trx.update(transactionCustomers).set({ isCurrent: false, effectiveTo: /* @__PURE__ */ new Date() }).where(and2(eq5(transactionCustomers.transactionId, tx.id), eq5(transactionCustomers.isCurrent, true)));
          await trx.insert(transactionCustomers).values({
            transactionId: tx.id,
            customerName: newCustomerName,
            versionNo: prevRows.length + 1,
            isCurrent: true,
            changeRequestId: cr.id,
            createdBy: req.auth.userId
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
        isActingRole: evalResult.isActingRole
      };
    });
    if (outcome.status !== 200) {
      return apiError(res, outcome.status, outcome.code, outcome.message);
    }
    const derived = await recomputeTransactionAndUnitStatus(outcome.txId);
    await queueNotification({
      recipientRoles: [outcome.nextRole],
      transactionId: outcome.txId,
      workflowId: wfId,
      eventCode: outcome.actionCode === "SEND_BACK" ? "SEND_BACK" : "TASK_ASSIGNED",
      title: outcome.actionCode === "SEND_BACK" ? `Sent Back \u2014 ${outcome.txCode}` : `Task Pending \u2014 ${outcome.txCode}`,
      message: `${outcome.actionCode} \u2192 ${outcome.nextStageName}.${outcome.remarkText ? ` Remark: ${outcome.remarkText}` : ""}`
    });
    if (outcome.postScanAlertNeeded) {
      const openEx = await db.select().from(financialExceptions).where(and2(eq5(financialExceptions.transactionId, outcome.txId), eq5(financialExceptions.status, "OPEN")));
      if (openEx.length > 0) {
        const listStr = openEx.map((e) => `${FINANCIAL_COMPONENT_LABELS[e.componentCode] ?? e.componentCode} (\u20B9${e.pendingAmount})`).join(", ");
        await queueNotification({
          recipientRoles: ["CFO", "MANAGEMENT", "CRM"],
          transactionId: outcome.txId,
          workflowId: wfId,
          eventCode: "POST_SCAN_FINANCIAL_ALERT",
          title: `Unconfirmed Financial Receipts \u2014 ${outcome.txCode}`,
          message: `Sale Deed executed/registered and scanned, but the following financial receipts remain unconfirmed: ${listStr}`
        });
      }
    }
    res.json({
      workflow: outcome.updatedWf,
      statuses: derived?.dims,
      unitStatus: derived?.unitStatus
    });
  } catch (err) {
    console.error("POST /workflows/:id/transition failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Workflow transition failed.");
  }
});
app.post("/api/v1/workflows/:workflowId/reopen", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) {
    return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can reopen completed workflows.");
  }
  const schema = z.object({ targetStageCode: z.string().min(1), reason: z.string().min(5) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Target stage and mandatory reason (min 5 chars) required.");
  try {
    const [wf] = await db.select().from(workflows).where(eq5(workflows.id, req.params.workflowId)).limit(1);
    if (!wf) return apiError(res, 404, "NOT_FOUND", "Workflow not found.");
    if (wf.status !== "COMPLETED") return apiError(res, 400, "INVALID_STATE", "Only completed workflows can be reopened.");
    const customDefinitions = await getActiveWorkflowOverrides();
    const targetDef = getStageDef(wf.workflowType, parsed.data.targetStageCode, customDefinitions);
    if (!targetDef || targetDef.isTerminal) return apiError(res, 400, "VALIDATION_FAILED", "Invalid target stage.");
    const [updated] = await db.update(workflows).set({
      status: "REOPENED",
      currentStageCode: targetDef.code,
      currentNominalRole: targetDef.nominalRole,
      stageEnteredAt: /* @__PURE__ */ new Date(),
      version: wf.version + 1,
      lastRemark: parsed.data.reason.trim(),
      lastActionSummary: `Workflow Reopened by Super Admin`,
      lastActorUserId: req.auth.userId
    }).where(eq5(workflows.id, wf.id)).returning();
    await appendAuditLog({
      entityType: "WORKFLOW",
      entityId: wf.id,
      transactionId: wf.transactionId,
      action: "WORKFLOW_REOPENED",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      nominalRoleCode: targetDef.nominalRole,
      previousStage: wf.currentStageCode,
      newStage: targetDef.code,
      remark: parsed.data.reason.trim(),
      ipAddress: clientIp(req)
    });
    await queueNotification({
      recipientRoles: ["MANAGEMENT", "CFO", "CRM", targetDef.nominalRole],
      transactionId: wf.transactionId,
      workflowId: wf.id,
      eventCode: "WORKFLOW_REOPENED",
      title: `Workflow Reopened (${wf.workflowType})`,
      message: `Reopened to "${targetDef.name}". Reason: ${parsed.data.reason.trim()}`
    });
    await recomputeTransactionAndUnitStatus(wf.transactionId);
    res.json({ workflow: updated });
  } catch (err) {
    console.error("Reopen failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to reopen workflow.");
  }
});
app.post("/api/v1/transactions/:id/financial-verifications", requireAuth, async (req, res) => {
  if (!requireRoles(req, res, ["CFO", "MANAGEMENT"], "Only CFO (or authorized delegate) can verify financial receipts.")) return;
  const schema = z.object({
    workflowId: z.string().uuid(),
    expectedVersion: z.number().int(),
    components: z.array(
      z.object({
        componentCode: z.enum(FINANCIAL_COMPONENTS),
        receiptStatus: z.enum(["RECEIVED", "PENDING", "NOT_APPLICABLE"]),
        remark: z.string().optional().default("")
      })
    ).length(8),
    loanCheque: z.object({
      isAvailable: z.boolean(),
      chequeDate: z.string().optional().nullable(),
      bankName: z.string().optional().default(""),
      chequeNumber: z.string().optional().default(""),
      amount: z.union([z.number(), z.string()]).optional().nullable(),
      remark: z.string().optional().default("")
    }).optional(),
    remark: z.string().optional().default(""),
    esignDataUrl: z.string().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "All 8 financial components must be verified.", parsed.error.issues);
  try {
    let actorEsignDataUrl = null;
    if (parsed.data.esignDataUrl) {
      const checked = validateEsignDataUrl(parsed.data.esignDataUrl);
      if (!checked.valid) return apiError(res, 400, "ESIGN_INVALID", checked.error);
      actorEsignDataUrl = checked.dataUrl;
      await db.update(users).set({ esignDataUrl: checked.dataUrl, esignMimeType: checked.mimeType, esignUpdatedAt: /* @__PURE__ */ new Date() }).where(eq5(users.id, req.auth.userId));
    } else {
      const [me] = await db.select({ esignDataUrl: users.esignDataUrl }).from(users).where(eq5(users.id, req.auth.userId)).limit(1);
      actorEsignDataUrl = me?.esignDataUrl ?? null;
    }
    if (!actorEsignDataUrl) {
      return apiError(
        res,
        400,
        "ESIGN_REQUIRED",
        "Please upload or draw your e-signature before confirming payment checks and moving forward."
      );
    }
    const [tx] = await db.select().from(transactions).where(eq5(transactions.id, req.params.id)).limit(1);
    const [fin] = await db.select().from(transactionFinancials).where(eq5(transactionFinancials.transactionId, req.params.id)).limit(1);
    const [wf] = await db.select().from(workflows).where(eq5(workflows.id, parsed.data.workflowId)).limit(1);
    if (!tx || !fin || !wf) return apiError(res, 404, "NOT_FOUND", "Transaction/workflow not found.");
    if (wf.currentStageCode !== "SD_CFO_RECEIPT_CHECK") {
      return apiError(res, 409, "INVALID_STAGE", "Financial receipt checklist is only completed at CFO Financial Receipt Verification stage.");
    }
    if (wf.version !== parsed.data.expectedVersion) {
      return apiError(res, 409, "VERSION_CONFLICT", "Workflow state changed. Please refresh.");
    }
    const finAny = fin;
    const pendingCreated = [];
    for (const c of parsed.data.components) {
      const colKey = FINANCIAL_FIELD_MAP[c.componentCode];
      const expectedAmount = finAny[colKey] != null ? String(finAny[colKey]) : null;
      await db.insert(financialVerifications).values({
        transactionId: tx.id,
        componentCode: c.componentCode,
        expectedAmount,
        receiptStatus: c.receiptStatus,
        verifiedByUserId: req.auth.userId,
        verifiedNominalRole: "CFO",
        verifiedActualRole: req.auth.effectiveRoles[0] ?? "CFO",
        remark: c.remark.trim(),
        verifiedAt: /* @__PURE__ */ new Date()
      }).onConflictDoUpdate({
        target: [financialVerifications.transactionId, financialVerifications.componentCode],
        set: {
          receiptStatus: c.receiptStatus,
          verifiedByUserId: req.auth.userId,
          verifiedActualRole: req.auth.effectiveRoles[0] ?? "CFO",
          remark: c.remark.trim(),
          verifiedAt: /* @__PURE__ */ new Date()
        }
      });
      if (c.receiptStatus === "PENDING") {
        const amt = expectedAmount ?? "0";
        await db.insert(financialExceptions).values({
          transactionId: tx.id,
          workflowId: wf.id,
          componentCode: c.componentCode,
          pendingAmount: amt,
          status: "OPEN",
          createdBy: req.auth.userId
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
        amount: lc.amount != null && lc.amount !== "" ? String(Number(lc.amount)) : null,
        remark: lc.remark.trim(),
        recordedBy: req.auth.userId
      });
    }
    await db.insert(workflowStageData).values({
      workflowId: wf.id,
      stageCode: "SD_CFO_RECEIPT_CHECK",
      dataJson: {
        completed: true,
        pendingCount: pendingCreated.length,
        statusLabel: pendingCreated.length > 0 ? `CFO Approved \u2014 ${pendingCreated.length} Financial Items Pending` : "CFO Approved \u2014 All Receipts Confirmed"
      },
      updatedBy: req.auth.userId
    }).onConflictDoUpdate({
      target: [workflowStageData.workflowId, workflowStageData.stageCode],
      set: {
        dataJson: { completed: true, pendingCount: pendingCreated.length },
        updatedBy: req.auth.userId,
        updatedAt: /* @__PURE__ */ new Date()
      }
    });
    const [updatedWf] = await db.update(workflows).set({
      currentStageCode: "SD_CUSTOMER_SIGNATURE",
      currentNominalRole: "CRM",
      stageEnteredAt: /* @__PURE__ */ new Date(),
      version: wf.version + 1,
      lastRemark: parsed.data.remark.trim(),
      lastActionSummary: pendingCreated.length > 0 ? `CFO Approved \u2014 ${pendingCreated.length} Financial Items Pending` : "CFO Approved \u2014 All Receipts Verified",
      lastActorUserId: req.auth.userId
    }).where(eq5(workflows.id, wf.id)).returning();
    const esignCapturedAt = /* @__PURE__ */ new Date();
    await db.insert(workflowActions).values({
      workflowId: wf.id,
      transactionId: tx.id,
      actionCode: "COMPLETE",
      fromStageCode: "SD_CFO_RECEIPT_CHECK",
      toStageCode: "SD_CUSTOMER_SIGNATURE",
      nominalRoleCode: "CFO",
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CFO",
      actualUserId: req.auth.userId,
      isActingRole: !req.auth.effectiveRoles.includes("CFO"),
      remark: parsed.data.remark.trim() || (pendingCreated.length > 0 ? `Approved with ${pendingCreated.length} pending receipts.` : "All receipts confirmed."),
      esignDataUrl: actorEsignDataUrl,
      esignCapturedAt,
      ipAddress: clientIp(req)
    });
    await appendAuditLog({
      entityType: "FINANCIAL_VERIFICATION",
      entityId: tx.id,
      transactionId: tx.id,
      action: pendingCreated.length > 0 ? "CFO_APPROVED_WITH_EXCEPTIONS" : "CFO_APPROVED_ALL_RECEIVED",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CFO",
      nominalRoleCode: "CFO",
      previousStage: "SD_CFO_RECEIPT_CHECK",
      newStage: "SD_CUSTOMER_SIGNATURE",
      newValueJson: { pendingComponents: pendingCreated, hasEsign: true, esignCapturedAt: esignCapturedAt.toISOString() },
      remark: parsed.data.remark.trim(),
      ipAddress: clientIp(req)
    });
    if (pendingCreated.length > 0) {
      const listStr = pendingCreated.map((p) => `${FINANCIAL_COMPONENT_LABELS[p.code]} (\u20B9${p.amount})`).join(", ");
      await queueNotification({
        recipientRoles: ["CFO", "MANAGEMENT", "CRM"],
        transactionId: tx.id,
        workflowId: wf.id,
        eventCode: "FINANCIAL_EXCEPTION_CREATED",
        title: `Financial Exception \u2014 ${tx.txCode} (${pendingCreated.length} Pending)`,
        message: `CFO approved Sale Deed with pending receipts: ${listStr}`
      });
    }
    const derived = await recomputeTransactionAndUnitStatus(tx.id);
    res.json({ workflow: updatedWf, pendingCreated, statuses: derived?.dims, unitStatus: derived?.unitStatus });
  } catch (err) {
    console.error("Financial verification failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to record CFO verification.");
  }
});
app.post("/api/v1/transactions/:id/financial-exceptions/:exId/resolve", requireAuth, async (req, res) => {
  if (!requireRoles(req, res, ["CFO", "MANAGEMENT"], "Only CFO can confirm pending receipt closure.")) return;
  const remark = String(req.body?.remark ?? "").trim();
  try {
    const [ex] = await db.select().from(financialExceptions).where(and2(eq5(financialExceptions.id, req.params.exId), eq5(financialExceptions.transactionId, req.params.id))).limit(1);
    if (!ex) return apiError(res, 404, "NOT_FOUND", "Financial exception not found.");
    if (ex.status === "RESOLVED") return apiError(res, 409, "ALREADY_RESOLVED", "Exception already resolved.");
    await db.update(financialExceptions).set({ status: "RESOLVED", resolvedBy: req.auth.userId, resolvedAt: /* @__PURE__ */ new Date(), resolutionRemark: remark }).where(eq5(financialExceptions.id, ex.id));
    await db.update(financialVerifications).set({ receiptStatus: "RECEIVED", verifiedByUserId: req.auth.userId, verifiedAt: /* @__PURE__ */ new Date(), remark: remark || "Receipt confirmed later." }).where(and2(eq5(financialVerifications.transactionId, ex.transactionId), eq5(financialVerifications.componentCode, ex.componentCode)));
    await appendAuditLog({
      entityType: "FINANCIAL_EXCEPTION",
      entityId: ex.id,
      transactionId: ex.transactionId,
      action: "RESOLVE_FINANCIAL_EXCEPTION",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CFO",
      nominalRoleCode: "CFO",
      oldValueJson: { status: "OPEN", component: ex.componentCode },
      newValueJson: { status: "RESOLVED", component: ex.componentCode },
      remark,
      ipAddress: clientIp(req)
    });
    const derived = await recomputeTransactionAndUnitStatus(ex.transactionId);
    res.json({ ok: true, statuses: derived?.dims, unitStatus: derived?.unitStatus });
  } catch (err) {
    console.error("Resolve exception failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to resolve financial exception.");
  }
});
app.patch("/api/v1/transactions/:id/financials/override", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) {
    return apiError(res, 403, "FINANCIAL_LOCKED", "Locked financial amounts can ONLY be changed by Super Admin.");
  }
  const schema = z.object({
    changes: z.array(
      z.object({
        field: z.enum([
          "basicAmount",
          "gstAmount",
          "runningMaintenance",
          "maintenanceDeposit",
          "stampDuty",
          "legalFees",
          "pngGasCharges",
          "tdsAmount"
        ]),
        newValue: z.union([z.number(), z.string()])
      })
    ).min(1),
    reason: z.string().min(5)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Provide at least one financial change and a mandatory reason (min 5 chars).");
  try {
    const [tx] = await db.select().from(transactions).where(eq5(transactions.id, req.params.id)).limit(1);
    const [fin] = await db.select().from(transactionFinancials).where(eq5(transactionFinancials.transactionId, req.params.id)).limit(1);
    if (!tx || !fin) return apiError(res, 404, "NOT_FOUND", "Transaction financials not found.");
    const updates = {};
    const summaryLines = [];
    for (const ch of parsed.data.changes) {
      const oldVal = Number(fin[ch.field] ?? 0);
      const newVal = Number(ch.newValue);
      if (!Number.isFinite(newVal) || newVal < 0) {
        return apiError(res, 400, "VALIDATION_FAILED", `Invalid amount for ${ch.field}.`);
      }
      const diff = newVal - oldVal;
      updates[ch.field] = String(newVal);
      summaryLines.push(`${ch.field}: \u20B9${oldVal} \u2192 \u20B9${newVal} (diff \u20B9${diff >= 0 ? "+" : ""}${diff})`);
      await db.insert(financialChangeLogs).values({
        transactionId: tx.id,
        fieldName: ch.field,
        oldValue: String(oldVal),
        newValue: String(newVal),
        difference: String(diff),
        reason: parsed.data.reason.trim(),
        changedByUserId: req.auth.userId
      });
      await appendAuditLog({
        entityType: "FINANCIAL_DETAILS",
        entityId: fin.id,
        transactionId: tx.id,
        action: "SUPER_ADMIN_FINANCIAL_CHANGE",
        actorUserId: req.auth.userId,
        actualRoleCode: "SUPER_ADMIN",
        oldValueJson: { [ch.field]: oldVal },
        newValueJson: { [ch.field]: newVal, difference: diff },
        remark: parsed.data.reason.trim(),
        ipAddress: clientIp(req)
      });
    }
    await db.update(transactionFinancials).set({ ...updates, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(transactionFinancials.transactionId, tx.id));
    await queueNotification({
      recipientRoles: ["CFO", "MANAGEMENT"],
      transactionId: tx.id,
      eventCode: "SUPER_ADMIN_FINANCIAL_CHANGE",
      title: `Locked Financial Amount Changed \u2014 ${tx.txCode}`,
      message: `${req.auth.name} updated locked amounts on ${tx.txCode}: ${summaryLines.join("; ")}. Reason: ${parsed.data.reason.trim()}`
    });
    res.json({ ok: true, changesApplied: summaryLines });
  } catch (err) {
    console.error("Financial override failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to override financial amounts.");
  }
});
app.post("/api/v1/transactions/:id/documents", requireAuth, upload.single("file"), async (req, res) => {
  try {
    const settings = await getSystemSettings();
    if (settings.simulateDriveFailure) {
      return apiError(res, 502, "DRIVE_UPLOAD_FAILED", "Google Drive storage is temporarily unavailable. Scan/document was NOT saved \u2014 please retry.");
    }
    const file = req.file;
    if (!file) return apiError(res, 400, "VALIDATION_FAILED", "No file uploaded.");
    const docType = String(req.body?.docType ?? "");
    if (!DOC_TYPES.includes(docType)) {
      return apiError(res, 400, "VALIDATION_FAILED", "Invalid document type.");
    }
    const [tx] = await db.select().from(transactions).where(eq5(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, "NOT_FOUND", "Transaction not found.");
    const [proj] = await db.select().from(projects).where(eq5(projects.id, tx.projectId)).limit(1);
    const [unit] = await db.select().from(units).where(eq5(units.id, tx.unitId)).limit(1);
    const existingDocs = await db.select().from(documents).where(and2(eq5(documents.transactionId, tx.id), eq5(documents.docType, docType))).limit(1);
    let docRow = existingDocs[0];
    const replaceReason = String(req.body?.replaceReason ?? "").trim();
    if (docRow && !replaceReason) {
      return apiError(res, 400, "VALIDATION_FAILED", "A mandatory reason is required when uploading a replacement document version.");
    }
    const nextVersion = docRow ? docRow.currentVersionNo + 1 : 1;
    const wfFolderType = docType === "CCF" ? "ALLOCATION" : docType.startsWith("ATS_") || docType === "REGISTERED_ATS_SCAN" ? "ATS" : docType === "LOAN_CHEQUE_PHOTO" ? "FINANCIAL" : docType === "CHANGE_SUPPORT_DOC" ? "CHANGE_REQUESTS" : "SALE_DEED";
    const driveFolderPath = buildDriveFolderPath({
      projectCode: proj?.code ?? "PRJ",
      projectName: proj?.name ?? "Project",
      unitNumber: unit?.unitNumber ?? "UNIT",
      txCode: tx.txCode,
      workflowType: wfFolderType
    });
    const storedFilename = buildVersionedFilename({
      projectCode: proj?.code ?? "PRJ",
      unitNumber: unit?.unitNumber ?? "UNIT",
      txCode: tx.txCode,
      docType,
      versionNo: nextVersion,
      originalFilename: file.originalname
    });
    let storedPath;
    if (IS_VERCEL) {
      storedPath = `inline:${file.buffer.toString("base64")}`;
    } else {
      const targetDir = path.join(UPLOAD_DIR, tx.txCode);
      fs.mkdirSync(targetDir, { recursive: true });
      const fullPath = path.join(targetDir, storedFilename);
      fs.writeFileSync(fullPath, file.buffer);
      storedPath = fullPath;
    }
    const sha256Hash = crypto.createHash("sha256").update(file.buffer).digest("hex");
    const driveFileId = `drv_${crypto.randomBytes(6).toString("hex")}_v${String(nextVersion).padStart(2, "0")}`;
    if (!docRow) {
      [docRow] = await db.insert(documents).values({
        transactionId: tx.id,
        workflowId: req.body?.workflowId || null,
        docType,
        currentVersionNo: 0
      }).returning();
    }
    const [versionRow] = await db.insert(documentVersions).values({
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
      driveWebViewLink: "",
      replaceReason: nextVersion === 1 ? "Initial upload" : replaceReason,
      uploadedByUserId: req.auth.userId
    }).returning();
    await db.update(documents).set({ currentVersionNo: nextVersion, currentVersionId: versionRow.id }).where(eq5(documents.id, docRow.id));
    await appendAuditLog({
      entityType: "DOCUMENT",
      entityId: docRow.id,
      transactionId: tx.id,
      action: nextVersion === 1 ? "DOCUMENT_UPLOADED" : "DOCUMENT_VERSION_REPLACED",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CRM",
      documentId: docRow.id,
      documentVersionNo: nextVersion,
      newValueJson: { driveFileId, storedFilename, driveFolderPath, sha256Hash },
      remark: replaceReason || "Initial upload",
      ipAddress: clientIp(req)
    });
    const safeVersion = storedPath.startsWith("inline:") ? { ...versionRow, storagePath: "db://inline" } : versionRow;
    res.status(201).json({ document: { ...docRow, currentVersionNo: nextVersion }, version: safeVersion });
  } catch (err) {
    console.error("Document upload failed:", err);
    apiError(res, 502, "DRIVE_UPLOAD_FAILED", "Failed to persist uploaded document. Please retry.");
  }
});
app.get("/api/v1/documents/:versionId/download", requireAuth, async (req, res) => {
  const [ver] = await db.select().from(documentVersions).where(eq5(documentVersions.id, req.params.versionId)).limit(1);
  if (!ver) return apiError(res, 404, "NOT_FOUND", "Document version not found.");
  if (ver.storagePath.startsWith("inline:")) {
    const fileBytes = Buffer.from(ver.storagePath.slice("inline:".length), "base64");
    res.setHeader("Content-Type", ver.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${ver.storedFilename}"`);
    return res.send(fileBytes);
  }
  if (ver.storagePath.startsWith("seed://") || !fs.existsSync(ver.storagePath)) {
    return res.status(200).setHeader("Content-Type", "text/plain").send(
      `DeedFlow Archived Document Reference
Filename: ${ver.storedFilename}
Drive File ID: ${ver.driveFileId}
Folder: ${ver.driveFolderPath}
Version: v${ver.versionNo}
`
    );
  }
  res.setHeader("Content-Type", ver.mimeType);
  res.setHeader("Content-Disposition", `inline; filename="${ver.storedFilename}"`);
  fs.createReadStream(ver.storagePath).pipe(res);
});
app.post("/api/v1/transactions/:id/custody-movements", requireAuth, async (req, res) => {
  const schema = z.object({
    workflowId: z.string().uuid().optional().nullable(),
    documentLabel: z.string().min(2),
    toHolderType: z.enum(PHYSICAL_HOLDER_TYPES),
    toHolderUserId: z.string().uuid().optional().nullable(),
    remark: z.string().optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid custody movement.");
  try {
    const [tx] = await db.select().from(transactions).where(eq5(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, "NOT_FOUND", "Transaction not found.");
    const [log] = await db.insert(physicalCustodyLogs).values({
      transactionId: tx.id,
      workflowId: parsed.data.workflowId ?? null,
      documentLabel: parsed.data.documentLabel.trim(),
      fromHolderType: tx.currentPhysicalHolderType,
      fromHolderUserId: tx.currentPhysicalHolderUserId,
      toHolderType: parsed.data.toHolderType,
      toHolderUserId: parsed.data.toHolderUserId ?? null,
      remark: parsed.data.remark.trim(),
      recordedByUserId: req.auth.userId
    }).returning();
    await db.update(transactions).set({
      currentPhysicalHolderType: parsed.data.toHolderType,
      currentPhysicalHolderUserId: parsed.data.toHolderUserId ?? null,
      currentPhysicalDocLabel: parsed.data.documentLabel.trim(),
      currentPhysicalSince: /* @__PURE__ */ new Date(),
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq5(transactions.id, tx.id));
    await appendAuditLog({
      entityType: "PHYSICAL_CUSTODY",
      entityId: log.id,
      transactionId: tx.id,
      action: "PHYSICAL_CUSTODY_MOVED",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CRM",
      oldValueJson: { holder: tx.currentPhysicalHolderType },
      newValueJson: { holder: parsed.data.toHolderType, documentLabel: parsed.data.documentLabel },
      remark: parsed.data.remark.trim(),
      ipAddress: clientIp(req)
    });
    res.status(201).json({ movement: log });
  } catch (err) {
    console.error("Custody log failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to record physical custody movement.");
  }
});
app.post("/api/v1/transactions/:id/comments", requireAuth, async (req, res) => {
  const body = String(req.body?.body ?? "").trim();
  if (!body) return apiError(res, 400, "VALIDATION_FAILED", "Comment cannot be empty.");
  try {
    const [tx] = await db.select().from(transactions).where(eq5(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, "NOT_FOUND", "Transaction not found.");
    const [c] = await db.insert(comments).values({
      transactionId: tx.id,
      workflowId: req.body?.workflowId || null,
      body,
      authorUserId: req.auth.userId
    }).returning();
    const mentionedRoles = [];
    for (const rc of ROLE_CODES) {
      const token = `@${rc}`;
      const shortToken = rc === "LEGAL_MANAGER" ? "@LegalManager" : rc === "LEGAL_EXECUTIVE" ? "@LegalExec" : rc === "ADMIN_EXECUTIVE" ? "@Admin" : `@${rc}`;
      if (body.toUpperCase().includes(token) || body.toLowerCase().includes(shortToken.toLowerCase())) {
        mentionedRoles.push(rc);
        await db.insert(commentMentions).values({ commentId: c.id, mentionedRoleCode: rc });
      }
    }
    if (mentionedRoles.length > 0) {
      await queueNotification({
        recipientRoles: mentionedRoles,
        transactionId: tx.id,
        eventCode: "COMMENT_MENTION",
        title: `Mentioned on ${tx.txCode}`,
        message: `${req.auth.name}: "${body.slice(0, 140)}"`
      });
    }
    res.status(201).json({ comment: { ...c, authorName: req.auth.name }, mentionedRoles });
  } catch (err) {
    console.error("Comment failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to post comment.");
  }
});
app.post("/api/v1/transactions/:id/change-requests", requireAuth, async (req, res) => {
  if (!requireRoles(req, res, ["CRM", "SUPER_ADMIN"], "Only CRM can raise change/cancellation requests.")) return;
  const schema = z.object({
    requestType: z.enum(["CANCELLATION", "UNIT_CHANGE", "CUSTOMER_CHANGE"]),
    reason: z.string().min(5),
    hasFinancialImplication: z.boolean().default(false),
    financialImpactText: z.string().optional().default(""),
    newUnitId: z.string().uuid().optional(),
    newCustomerName: z.string().min(2).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid change request payload.");
  try {
    const [tx] = await db.select().from(transactions).where(eq5(transactions.id, req.params.id)).limit(1);
    if (!tx) return apiError(res, 404, "NOT_FOUND", "Transaction not found.");
    const [oldCust] = await db.select().from(transactionCustomers).where(and2(eq5(transactionCustomers.transactionId, tx.id), eq5(transactionCustomers.isCurrent, true))).limit(1);
    const customDefinitions = await getActiveWorkflowOverrides();
    const def = resolveWorkflowSpec(parsed.data.requestType, customDefinitions);
    const firstStage = getStageDef(parsed.data.requestType, def.initialStage, customDefinitions);
    const [wf] = await db.insert(workflows).values({
      transactionId: tx.id,
      workflowType: parsed.data.requestType,
      status: "ACTIVE",
      currentStageCode: firstStage.code,
      currentNominalRole: firstStage.nominalRole,
      lastRemark: parsed.data.reason.trim(),
      lastActionSummary: `${parsed.data.requestType} request submitted`,
      lastActorUserId: req.auth.userId
    }).returning();
    const [cr] = await db.insert(changeRequests).values({
      transactionId: tx.id,
      requestType: parsed.data.requestType,
      workflowId: wf.id,
      status: "PENDING",
      requestDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      reason: parsed.data.reason.trim(),
      hasFinancialImplication: parsed.data.hasFinancialImplication,
      financialImpactText: parsed.data.financialImpactText.trim(),
      oldSnapshotJson: { unitId: tx.unitId, customerName: oldCust?.customerName ?? "" },
      proposedDataJson: {
        newUnitId: parsed.data.newUnitId ?? null,
        newCustomerName: parsed.data.newCustomerName?.trim() ?? null
      },
      createdBy: req.auth.userId
    }).returning();
    await appendAuditLog({
      entityType: "CHANGE_REQUEST",
      entityId: cr.id,
      transactionId: tx.id,
      action: `CREATE_${parsed.data.requestType}`,
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.effectiveRoles[0] ?? "CRM",
      newStage: firstStage.code,
      remark: parsed.data.reason.trim(),
      ipAddress: clientIp(req)
    });
    await queueNotification({
      recipientRoles: [firstStage.nominalRole, "MANAGEMENT"],
      transactionId: tx.id,
      workflowId: wf.id,
      eventCode: `${parsed.data.requestType}_EVENT`,
      title: `${def.label} \u2014 ${tx.txCode}`,
      message: `Reason: ${parsed.data.reason.trim()}`
    });
    res.status(201).json({ changeRequest: cr, workflow: wf });
  } catch (err) {
    console.error("Change request failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to create change request.");
  }
});
app.get("/api/v1/tasks/my", requireAuth, async (req, res) => {
  try {
    await ensureSeededOnce();
    const [list, settings, activeDelegations, customDefinitions] = await Promise.all([
      loadTransactionEnrichedList(),
      getSystemSettings(),
      getActiveDelegationsForUser(req.auth.userId),
      getActiveWorkflowOverrides()
    ]);
    const myRoles = req.auth.effectiveRoles;
    const myTasks = list.filter((t) => {
      if (!t.activeWorkflow) return false;
      const stage = getStageDef(t.activeWorkflow.workflowType, t.activeWorkflow.currentStageCode, customDefinitions);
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
    console.error("GET /tasks/my failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to load tasks.");
  }
});
var stageDefinitionSchema = z.object({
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
  skipExceptionCode: z.literal("SKIP_INDEX_II_CERTIFIED_COPY").optional(),
  configurableRoleKey: z.literal("sroEntryRole").optional(),
  nextStageOnForward: z.string().optional(),
  forwardActionCode: z.string().optional(),
  sendBackTargets: z.array(z.string()).default([]),
  actionLabel: z.string().max(120).optional()
});
async function requireWorkflowBuilderAccess(req, res) {
  const settings = await getSystemSettings();
  const allowed = canEditWorkflowFlows(
    req.auth.effectiveRoles,
    req.auth.isSuperAdmin,
    settings.workflowBuilderRoles
  );
  if (!allowed) {
    apiError(
      res,
      403,
      "FORBIDDEN_ROLE",
      "Only Super Admin, Admin Executive, or roles designated by Super Admin may modify workflow flows or templates."
    );
    return false;
  }
  return true;
}
app.get("/api/v1/workflow-flows", requireAuth, async (req, res) => {
  try {
    await ensureSeededOnce();
    const [settings, activeOverrides, tplRows, userRows] = await Promise.all([
      getSystemSettings(),
      getActiveWorkflowOverrides(),
      db.select().from(workflowTemplates).where(eq5(workflowTemplates.isArchived, false)).orderBy(desc2(workflowTemplates.updatedAt)),
      db.select({ id: users.id, name: users.name }).from(users)
    ]);
    const uMap = new Map(userRows.map((u) => [u.id, u.name]));
    const activeFlows = {};
    for (const wt of WORKFLOW_TYPES) {
      activeFlows[wt] = resolveWorkflowSpec(wt, activeOverrides);
    }
    const canManage = canEditWorkflowFlows(
      req.auth.effectiveRoles,
      req.auth.isSuperAdmin,
      settings.workflowBuilderRoles
    );
    if (!canManage) {
      return apiError(
        res,
        403,
        "FORBIDDEN_ROLE",
        "You do not have permission to open the workflow flow designer."
      );
    }
    res.json({
      defaults: WORKFLOW_DEFINITIONS,
      activeFlows,
      overriddenTypes: Object.keys(activeOverrides),
      requiredMgmtGates: REQUIRED_MGMT_GATES,
      templates: tplRows.map((t) => ({
        ...t,
        createdByName: t.createdBy ? uMap.get(t.createdBy) ?? "\u2014" : "System",
        updatedByName: t.updatedBy ? uMap.get(t.updatedBy) ?? "\u2014" : "System"
      })),
      designatedRoles: settings.workflowBuilderRoles,
      canManageWorkflows: canManage,
      canManageDesignations: req.auth.isSuperAdmin
    });
  } catch (err) {
    console.error("GET /workflow-flows failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to load workflow flows.");
  }
});
app.put("/api/v1/workflow-flows/designated-roles", requireAuth, async (req, res) => {
  if (!req.auth.isSuperAdmin) {
    return apiError(res, 403, "FORBIDDEN_ROLE", "Only Super Admin can designate roles allowed to edit workflow flows.");
  }
  const parsed = z.object({ designatedRoles: z.array(z.enum(ROLE_CODES)) }).safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, "VALIDATION_FAILED", "Invalid role list.");
  try {
    const cleaned = Array.from(new Set(parsed.data.designatedRoles.filter((r) => r !== "SUPER_ADMIN" && r !== "ADMIN_EXECUTIVE")));
    const current = await getSystemSettings();
    const merged = { ...current, workflowBuilderRoles: cleaned };
    await db.insert(systemSettings).values({ key: "workflow_config", valueJson: merged, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }).onConflictDoUpdate({
      target: systemSettings.key,
      set: { valueJson: merged, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }
    });
    await appendAuditLog({
      entityType: "SYSTEM_SETTINGS",
      entityId: "workflow_builder_roles",
      action: "UPDATE_WORKFLOW_BUILDER_ROLES",
      actorUserId: req.auth.userId,
      actualRoleCode: "SUPER_ADMIN",
      oldValueJson: { workflowBuilderRoles: current.workflowBuilderRoles },
      newValueJson: { workflowBuilderRoles: cleaned },
      remark: `Updated designated workflow builder roles: ${cleaned.join(", ") || "(none)"}`,
      ipAddress: clientIp(req)
    });
    invalidateSettingsCache();
    res.json({ designatedRoles: cleaned });
  } catch (err) {
    console.error("PUT /workflow-flows/designated-roles failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update designated roles.");
  }
});
app.put("/api/v1/workflow-flows/:workflowType", requireAuth, async (req, res) => {
  if (!await requireWorkflowBuilderAccess(req, res)) return;
  const wt = req.params.workflowType;
  if (!WORKFLOW_TYPES.includes(wt)) return apiError(res, 400, "VALIDATION_FAILED", "Invalid workflow type.");
  const parsed = z.object({
    stages: z.array(stageDefinitionSchema).min(2),
    note: z.string().max(300).optional()
  }).safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, "VALIDATION_FAILED", "Invalid stage configuration.", parsed.error.issues);
  }
  const normalizedStages = parsed.data.stages.map((s, idx) => ({
    ...s,
    sequenceOrder: idx + 1,
    code: s.code.trim().toUpperCase(),
    name: s.name.trim(),
    actionLabel: s.actionLabel?.trim() || void 0,
    approvalGateCode: s.approvalGateCode?.trim() || void 0,
    nextStageOnForward: s.isTerminal ? void 0 : s.nextStageOnForward?.trim() || void 0,
    forwardActionCode: s.isTerminal ? void 0 : s.forwardActionCode?.trim().toUpperCase() || void 0
  }));
  const validation = validateWorkflowFlowConfig(wt, normalizedStages);
  if (!validation.valid) {
    return apiError(res, 400, "VALIDATION_FAILED", validation.errors.join(" "), validation.errors);
  }
  try {
    const actorRole = req.auth.isSuperAdmin ? "SUPER_ADMIN" : req.auth.effectiveRoles[0] ?? "ADMIN_EXECUTIVE";
    const saved = await db.transaction(async (trx) => {
      await trx.update(workflowTemplates).set({ isActiveFlow: false, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq5(workflowTemplates.workflowType, wt), eq5(workflowTemplates.isActiveFlow, true)));
      const [existingActive] = await trx.select().from(workflowTemplates).where(and2(eq5(workflowTemplates.workflowType, wt), eq5(workflowTemplates.isArchived, false), eq5(workflowTemplates.name, `${WORKFLOW_DEFINITIONS[wt].label} \u2014 Live Flow`))).limit(1);
      if (existingActive) {
        const [updated] = await trx.update(workflowTemplates).set({
          stagesJson: normalizedStages,
          versionNo: existingActive.versionNo + 1,
          isActiveFlow: true,
          description: parsed.data.note?.trim() || existingActive.description,
          updatedBy: req.auth.userId,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq5(workflowTemplates.id, existingActive.id)).returning();
        return updated;
      }
      const [created] = await trx.insert(workflowTemplates).values({
        name: `${WORKFLOW_DEFINITIONS[wt].label} \u2014 Live Flow`,
        description: parsed.data.note?.trim() || `Customized live workflow published on ${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}`,
        workflowType: wt,
        stagesJson: normalizedStages,
        versionNo: 1,
        isActiveFlow: true,
        isSystemDefault: false,
        isArchived: false,
        createdBy: req.auth.userId,
        updatedBy: req.auth.userId
      }).returning();
      return created;
    });
    await appendAuditLog({
      entityType: "WORKFLOW_TEMPLATE",
      entityId: saved.id,
      action: "UPDATE_WORKFLOW_FLOW",
      actorUserId: req.auth.userId,
      actualRoleCode: actorRole,
      newValueJson: { workflowType: wt, versionNo: saved.versionNo, stageCount: normalizedStages.length },
      remark: parsed.data.note?.trim() || `Published live ${wt} flow (${normalizedStages.length} stages)`,
      ipAddress: clientIp(req)
    });
    invalidateWorkflowOverridesCache();
    res.json({ template: saved, activeFlow: resolveWorkflowSpec(wt, { [wt]: normalizedStages }) });
  } catch (err) {
    console.error("PUT /workflow-flows/:type failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to publish workflow flow.");
  }
});
app.post("/api/v1/workflow-flows/:workflowType/reset", requireAuth, async (req, res) => {
  if (!await requireWorkflowBuilderAccess(req, res)) return;
  const wt = req.params.workflowType;
  if (!WORKFLOW_TYPES.includes(wt)) return apiError(res, 400, "VALIDATION_FAILED", "Invalid workflow type.");
  try {
    await db.update(workflowTemplates).set({ isActiveFlow: false, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq5(workflowTemplates.workflowType, wt), eq5(workflowTemplates.isActiveFlow, true)));
    await appendAuditLog({
      entityType: "WORKFLOW_TEMPLATE",
      entityId: wt,
      action: "RESET_WORKFLOW_FLOW",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.isSuperAdmin ? "SUPER_ADMIN" : req.auth.effectiveRoles[0] ?? "ADMIN_EXECUTIVE",
      remark: `Reset ${wt} flow back to Spec v1.2 default`,
      ipAddress: clientIp(req)
    });
    invalidateWorkflowOverridesCache();
    res.json({ ok: true, activeFlow: WORKFLOW_DEFINITIONS[wt] });
  } catch (err) {
    console.error("POST /workflow-flows/:type/reset failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to reset workflow flow.");
  }
});
app.post("/api/v1/workflow-templates", requireAuth, async (req, res) => {
  if (!await requireWorkflowBuilderAccess(req, res)) return;
  const parsed = z.object({
    name: z.string().min(2).max(100),
    description: z.string().max(400).optional().default(""),
    workflowType: z.enum(WORKFLOW_TYPES),
    stages: z.array(stageDefinitionSchema).min(2),
    applyImmediately: z.boolean().optional().default(false)
  }).safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, "VALIDATION_FAILED", "Invalid template payload.", parsed.error.issues);
  }
  const normalizedStages = parsed.data.stages.map((s, idx) => ({
    ...s,
    sequenceOrder: idx + 1,
    code: s.code.trim().toUpperCase(),
    name: s.name.trim(),
    actionLabel: s.actionLabel?.trim() || void 0,
    approvalGateCode: s.approvalGateCode?.trim() || void 0,
    nextStageOnForward: s.isTerminal ? void 0 : s.nextStageOnForward?.trim() || void 0,
    forwardActionCode: s.isTerminal ? void 0 : s.forwardActionCode?.trim().toUpperCase() || void 0
  }));
  const validation = validateWorkflowFlowConfig(parsed.data.workflowType, normalizedStages);
  if (!validation.valid) {
    return apiError(res, 400, "VALIDATION_FAILED", validation.errors.join(" "), validation.errors);
  }
  try {
    const created = await db.transaction(async (trx) => {
      if (parsed.data.applyImmediately) {
        await trx.update(workflowTemplates).set({ isActiveFlow: false, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq5(workflowTemplates.workflowType, parsed.data.workflowType), eq5(workflowTemplates.isActiveFlow, true)));
      }
      const [row] = await trx.insert(workflowTemplates).values({
        name: parsed.data.name.trim(),
        description: parsed.data.description.trim(),
        workflowType: parsed.data.workflowType,
        stagesJson: normalizedStages,
        versionNo: 1,
        isActiveFlow: parsed.data.applyImmediately,
        isSystemDefault: false,
        isArchived: false,
        createdBy: req.auth.userId,
        updatedBy: req.auth.userId
      }).returning();
      return row;
    });
    await appendAuditLog({
      entityType: "WORKFLOW_TEMPLATE",
      entityId: created.id,
      action: "SAVE_WORKFLOW_TEMPLATE",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.isSuperAdmin ? "SUPER_ADMIN" : req.auth.effectiveRoles[0] ?? "ADMIN_EXECUTIVE",
      newValueJson: {
        name: created.name,
        workflowType: created.workflowType,
        appliedLive: parsed.data.applyImmediately,
        stageCount: normalizedStages.length
      },
      remark: `Saved workflow template "${created.name}"${parsed.data.applyImmediately ? " and applied live" : ""}`,
      ipAddress: clientIp(req)
    });
    if (parsed.data.applyImmediately) invalidateWorkflowOverridesCache();
    res.status(201).json({ template: created });
  } catch (err) {
    console.error("POST /workflow-templates failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to save workflow template.");
  }
});
app.put("/api/v1/workflow-templates/:id", requireAuth, async (req, res) => {
  if (!await requireWorkflowBuilderAccess(req, res)) return;
  const parsed = z.object({
    name: z.string().min(2).max(100),
    description: z.string().max(400).optional(),
    stages: z.array(stageDefinitionSchema).min(2)
  }).safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, "VALIDATION_FAILED", "Invalid template update payload.", parsed.error.issues);
  }
  try {
    const [existing] = await db.select().from(workflowTemplates).where(eq5(workflowTemplates.id, req.params.id)).limit(1);
    if (!existing || existing.isArchived) return apiError(res, 404, "NOT_FOUND", "Workflow template not found.");
    if (existing.isSystemDefault) return apiError(res, 400, "VALIDATION_FAILED", "System default templates cannot be modified.");
    const normalizedStages = parsed.data.stages.map((s, idx) => ({
      ...s,
      sequenceOrder: idx + 1,
      code: s.code.trim().toUpperCase(),
      name: s.name.trim(),
      actionLabel: s.actionLabel?.trim() || void 0,
      approvalGateCode: s.approvalGateCode?.trim() || void 0,
      nextStageOnForward: s.isTerminal ? void 0 : s.nextStageOnForward?.trim() || void 0,
      forwardActionCode: s.isTerminal ? void 0 : s.forwardActionCode?.trim().toUpperCase() || void 0
    }));
    const validation = validateWorkflowFlowConfig(existing.workflowType, normalizedStages);
    if (!validation.valid) {
      return apiError(res, 400, "VALIDATION_FAILED", validation.errors.join(" "), validation.errors);
    }
    const [updated] = await db.update(workflowTemplates).set({
      name: parsed.data.name.trim(),
      description: parsed.data.description !== void 0 ? parsed.data.description.trim() : existing.description,
      stagesJson: normalizedStages,
      versionNo: existing.versionNo + 1,
      updatedBy: req.auth.userId,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq5(workflowTemplates.id, existing.id)).returning();
    await appendAuditLog({
      entityType: "WORKFLOW_TEMPLATE",
      entityId: updated.id,
      action: "UPDATE_WORKFLOW_TEMPLATE",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.isSuperAdmin ? "SUPER_ADMIN" : req.auth.effectiveRoles[0] ?? "ADMIN_EXECUTIVE",
      newValueJson: { name: updated.name, versionNo: updated.versionNo, workflowType: updated.workflowType },
      remark: `Updated template "${updated.name}" to v${updated.versionNo}`,
      ipAddress: clientIp(req)
    });
    if (updated.isActiveFlow) invalidateWorkflowOverridesCache();
    res.json({ template: updated });
  } catch (err) {
    console.error("PUT /workflow-templates/:id failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to update workflow template.");
  }
});
app.post("/api/v1/workflow-templates/:id/apply", requireAuth, async (req, res) => {
  if (!await requireWorkflowBuilderAccess(req, res)) return;
  try {
    const [existing] = await db.select().from(workflowTemplates).where(eq5(workflowTemplates.id, req.params.id)).limit(1);
    if (!existing || existing.isArchived) return apiError(res, 404, "NOT_FOUND", "Workflow template not found.");
    const wt = existing.workflowType;
    const stages = existing.stagesJson;
    const validation = validateWorkflowFlowConfig(wt, stages);
    if (!validation.valid) {
      return apiError(res, 400, "VALIDATION_FAILED", validation.errors.join(" "), validation.errors);
    }
    const updated = await db.transaction(async (trx) => {
      await trx.update(workflowTemplates).set({ isActiveFlow: false, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq5(workflowTemplates.workflowType, wt), eq5(workflowTemplates.isActiveFlow, true)));
      const [row] = await trx.update(workflowTemplates).set({ isActiveFlow: true, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(workflowTemplates.id, existing.id)).returning();
      return row;
    });
    await appendAuditLog({
      entityType: "WORKFLOW_TEMPLATE",
      entityId: updated.id,
      action: "APPLY_WORKFLOW_TEMPLATE",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.isSuperAdmin ? "SUPER_ADMIN" : req.auth.effectiveRoles[0] ?? "ADMIN_EXECUTIVE",
      newValueJson: { name: updated.name, workflowType: wt, versionNo: updated.versionNo },
      remark: `Applied template "${updated.name}" (v${updated.versionNo}) as active ${wt} flow`,
      ipAddress: clientIp(req)
    });
    invalidateWorkflowOverridesCache();
    res.json({ template: updated });
  } catch (err) {
    console.error("POST /workflow-templates/:id/apply failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to apply workflow template.");
  }
});
app.post("/api/v1/workflow-templates/:id/archive", requireAuth, async (req, res) => {
  if (!await requireWorkflowBuilderAccess(req, res)) return;
  try {
    const [existing] = await db.select().from(workflowTemplates).where(eq5(workflowTemplates.id, req.params.id)).limit(1);
    if (!existing || existing.isArchived) return apiError(res, 404, "NOT_FOUND", "Workflow template not found.");
    if (existing.isSystemDefault) return apiError(res, 400, "VALIDATION_FAILED", "System default templates cannot be archived.");
    const [archived] = await db.update(workflowTemplates).set({ isArchived: true, isActiveFlow: false, updatedBy: req.auth.userId, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(workflowTemplates.id, existing.id)).returning();
    await appendAuditLog({
      entityType: "WORKFLOW_TEMPLATE",
      entityId: archived.id,
      action: "ARCHIVE_WORKFLOW_TEMPLATE",
      actorUserId: req.auth.userId,
      actualRoleCode: req.auth.isSuperAdmin ? "SUPER_ADMIN" : req.auth.effectiveRoles[0] ?? "ADMIN_EXECUTIVE",
      remark: `Archived workflow template "${archived.name}" (soft archive \u2014 no hard delete \xA794)`,
      ipAddress: clientIp(req)
    });
    invalidateWorkflowOverridesCache();
    res.json({ template: archived });
  } catch (err) {
    console.error("POST /workflow-templates/:id/archive failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to archive workflow template.");
  }
});
app.get("/api/v1/dashboard/summary", requireAuth, async (_req, res) => {
  try {
    await ensureSeededOnce();
    const [unitRows, projRows, enriched, overrides, finChanges, changeReqs, actingActions] = await Promise.all([
      db.select().from(units),
      db.select().from(projects).orderBy(projects.name),
      loadTransactionEnrichedList(),
      db.select().from(exceptionOverrides),
      db.select().from(financialChangeLogs),
      db.select().from(changeRequests),
      db.select().from(workflowActions).where(eq5(workflowActions.isActingRole, true))
    ]);
    const unitSummary = {
      totalUnits: unitRows.length,
      available: unitRows.filter((u) => u.currentStatus === "AVAILABLE").length,
      allocationPending: unitRows.filter((u) => u.currentStatus === "ALLOCATION_PENDING").length,
      allocationApproved: unitRows.filter((u) => u.currentStatus === "ALLOCATION_APPROVED").length,
      ats: unitRows.filter((u) => u.currentStatus === "ATS_IN_PROCESS" || u.currentStatus === "ATS_REGISTERED").length,
      saleDeed: unitRows.filter((u) => u.currentStatus === "SALE_DEED_IN_PROCESS" || u.currentStatus === "SALE_DEED_REGISTERED").length,
      directSaleDeed: enriched.filter((t) => t.isDirectSaleDeed).length,
      completed: unitRows.filter((u) => u.currentStatus === "COMPLETED").length,
      cancelled: unitRows.filter((u) => u.currentStatus === "CANCELLED").length,
      unitChanged: unitRows.filter((u) => u.currentStatus === "UNIT_CHANGED").length,
      financialExceptions: enriched.filter((t) => t.openExceptionsCount > 0).length
    };
    const roleKeys = ["CRM", "CSO", "MANAGEMENT", "LEGAL_EXECUTIVE", "LEGAL_MANAGER", "CFO", "ADMIN_EXECUTIVE", "CRM_EXECUTIVE"];
    const workflowPendingByRole = roleKeys.map((rc) => ({
      roleCode: rc,
      roleTitle: ROLE_TITLES[rc],
      count: enriched.filter((t) => t.activeWorkflow?.currentNominalRole === rc).length
    }));
    const exceptionSummary = {
      financialExceptions: enriched.reduce((sum, t) => sum + t.openExceptionsCount, 0),
      directSaleDeed: enriched.filter((t) => t.isDirectSaleDeed).length,
      cancellations: changeReqs.filter((c) => c.requestType === "CANCELLATION").length,
      unitChanges: changeReqs.filter((c) => c.requestType === "UNIT_CHANGE").length,
      customerChanges: changeReqs.filter((c) => c.requestType === "CUSTOMER_CHANGE").length,
      managementOverrides: overrides.length,
      superAdminFinancialChanges: finChanges.length,
      legalManagerActingCases: actingActions.length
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
        available: pu.filter((u) => u.currentStatus === "AVAILABLE").length,
        allocated: pu.filter((u) => u.currentStatus !== "AVAILABLE" && u.currentStatus !== "CANCELLED").length,
        ats: pu.filter((u) => u.currentStatus.startsWith("ATS_")).length,
        saleDeed: pu.filter((u) => u.currentStatus.startsWith("SALE_DEED_")).length,
        directSaleDeed: pt.filter((t) => t.isDirectSaleDeed).length,
        completed: pu.filter((u) => u.currentStatus === "COMPLETED").length,
        pending: pt.filter((t) => Boolean(t.activeWorkflow)).length,
        cancelled: pu.filter((u) => u.currentStatus === "CANCELLED").length,
        financialExceptions: pt.filter((t) => t.openExceptionsCount > 0).length
      };
    });
    const txMap = new Map(enriched.map((t) => [t.id, t]));
    const openExRows = enriched.flatMap((t) => t.openExceptions);
    const exByComponent = /* @__PURE__ */ new Map();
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
          txCode: tx?.txCode ?? "\u2014",
          projectName: tx?.projectName ?? "\u2014",
          unitNumber: tx?.unitNumber ?? "\u2014",
          customerName: tx?.customerName ?? "\u2014",
          amount: Number(m.pendingAmount)
        };
      });
      return {
        componentCode: code,
        label: FINANCIAL_COMPONENT_LABELS[code],
        count: matches.length,
        pendingAmount: matches.reduce((s, e) => s + Number(e.pendingAmount), 0),
        units: unitList
      };
    });
    res.json({
      unitSummary,
      workflowPendingByRole,
      exceptionSummary,
      projectSummary,
      financialDashboard: {
        saleDeedsCompleted: enriched.filter((t) => t.sdWorkflowStatus === "COMPLETED").length,
        withFinancialExceptions: enriched.filter((t) => t.openExceptionsCount > 0).length,
        totalPendingAmount: openExRows.reduce((s, e) => s + Number(e.pendingAmount), 0),
        byComponent
      },
      unitsTable: enriched
    });
  } catch (err) {
    console.error("GET /dashboard/summary failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to compute dashboard summary.");
  }
});
app.get("/api/v1/reports", requireAuth, (_req, res) => {
  res.json({ reports: REPORT_DEFINITIONS });
});
app.get("/api/v1/reports/:key", requireAuth, async (req, res) => {
  const key = req.params.key;
  if (!REPORT_DEFINITIONS.some((r) => r.key === key)) {
    return apiError(res, 404, "NOT_FOUND", "Report not found.");
  }
  try {
    const result = await generateReport(key);
    if (req.query.format === "csv") {
      const csv = toCsv(result.columns, result.rows);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${key}-report.csv"`);
      return res.send(csv);
    }
    res.json(result);
  } catch (err) {
    console.error("Report generation failed:", err);
    apiError(res, 500, "SERVER_ERROR", "Failed to generate report.");
  }
});
app.get("/api/v1/audit-logs", requireAuth, async (req, res) => {
  const q = String(req.query.q ?? "").trim().toLowerCase();
  const [rows, userRows] = await Promise.all([
    db.select().from(auditLogs).orderBy(desc2(auditLogs.createdAt)).limit(300),
    db.select({ id: users.id, name: users.name }).from(users)
  ]);
  const uMap = new Map(userRows.map((u) => [u.id, u.name]));
  let enriched = rows.map((a) => ({ ...a, actorName: uMap.get(a.actorUserId) ?? "\u2014" }));
  if (q) {
    enriched = enriched.filter(
      (a) => [a.action, a.entityType, a.actorName, a.actualRoleCode, a.nominalRoleCode, a.remark, a.previousStage, a.newStage].some((v) => String(v).toLowerCase().includes(q))
    );
  }
  res.json({ logs: enriched });
});
app.get("/api/v1/notifications", requireAuth, async (req, res) => {
  const rows = await db.select().from(notifications).where(eq5(notifications.recipientUserId, req.auth.userId)).orderBy(desc2(notifications.createdAt)).limit(50);
  res.json({ notifications: rows });
});
app.post("/api/v1/notifications/:id/read", requireAuth, async (req, res) => {
  await db.update(notifications).set({ isRead: true, readAt: /* @__PURE__ */ new Date() }).where(and2(eq5(notifications.id, req.params.id), eq5(notifications.recipientUserId, req.auth.userId)));
  res.json({ ok: true });
});
app.post("/api/v1/notifications/read-all", requireAuth, async (req, res) => {
  await db.update(notifications).set({ isRead: true, readAt: /* @__PURE__ */ new Date() }).where(eq5(notifications.recipientUserId, req.auth.userId));
  res.json({ ok: true });
});
app.use("/api", (req, res) => {
  apiError(res, 404, "API_NOT_FOUND", `API route not found: ${req.method} ${req.originalUrl}`);
});
app.use((err, _req, res, _next) => {
  if (err?.code === "LIMIT_FILE_SIZE") {
    return apiError(
      res,
      413,
      "FILE_TOO_LARGE",
      IS_VERCEL ? "Uploaded file exceeds the 4 MB serverless limit on Vercel." : "Uploaded file exceeds the 15 MB size limit."
    );
  }
  console.error("Unhandled Express error:", err);
  if (res.headersSent) return;
  apiError(res, err?.status || 500, "SERVER_ERROR", err?.message || "Unexpected server error.");
});
async function start() {
  const dotenvPkg = "dotenv/config";
  await import(dotenvPkg);
  if (process.env.NODE_ENV !== "production") {
    const vitePkg = "vite";
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DeedFlow server listening on http://localhost:${PORT}`);
  });
}
if (!IS_VERCEL) {
  start().catch((err) => {
    console.error("Server boot error:", err);
    process.exit(1);
  });
}
function handler(req, res) {
  try {
    return app(req, res);
  } catch (err) {
    console.error("Top-level handler error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: { code: "SERVER_ERROR", message: err?.message ?? "Server error." } });
    }
  }
}
export {
  app,
  handler as default
};
