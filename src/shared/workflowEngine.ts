// Pure, database-independent Workflow State Machine Engine (Spec v1.2, Sections 21–74, 96, 103, 106–107)
// All transitions, role authorizations, send-back targets, and mandatory validations live here.

import {
  ACTION_CODES,
  ALLOWED_DELEGATION_MATRIX,
  DOC_TYPES,
  ROLE_CODES,
  type ActionCode,
  type ApprovalGateCode,
  type DocType,
  type FiveDimensionStatus,
  type RoleCode,
  type UnitStatus,
  type WorkflowStatus,
  type WorkflowType,
} from './types.ts';

export interface StageDefinition {
  code: string;
  name: string;
  sequenceOrder: number;
  nominalRole: RoleCode;
  /** Standing acting roles allowed even without formal delegation (§66). */
  standingActingRoles: RoleCode[];
  allowDelegation: boolean;
  /** Roles that may receive delegated authority when allowDelegation=true (§§63–65). */
  delegationTargets: RoleCode[];
  requiredDocTypes: DocType[];
  approvalGateCode?: ApprovalGateCode;
  isTerminal?: boolean;
  isSkippableByException?: boolean;
  skipExceptionCode?: 'SKIP_INDEX_II_CERTIFIED_COPY';
  /** Configurable override for SRO entry role (§38). */
  configurableRoleKey?: 'sroEntryRole';
  nextStageOnForward?: string;
  forwardActionCode?: ActionCode;
  sendBackTargets: string[];
  actionLabel?: string;
}

export interface WorkflowDefinitionSpec {
  type: WorkflowType;
  label: string;
  initialStage: string;
  stages: StageDefinition[];
}

export const WORKFLOW_DEFINITIONS: Record<WorkflowType, WorkflowDefinitionSpec> = {
  ALLOCATION: {
    type: 'ALLOCATION',
    label: 'Unit Allocation',
    initialStage: 'ALLOC_DRAFT',
    stages: [
      {
        code: 'ALLOC_DRAFT',
        name: 'Initial Unit Allocation Draft',
        sequenceOrder: 1,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ['CCF'],
        forwardActionCode: 'SUBMIT',
        nextStageOnForward: 'ALLOC_CSO_APPROVAL',
        sendBackTargets: [],
        actionLabel: 'Submit for CSO Approval',
      },
      {
        code: 'ALLOC_CSO_APPROVAL',
        name: 'CSO Allocation Approval',
        sequenceOrder: 2,
        nominalRole: 'CSO',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'ALLOC_CSO',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'ALLOC_MGMT_APPROVAL',
        sendBackTargets: ['ALLOC_DRAFT'],
        actionLabel: 'Approve Allocation',
      },
      {
        code: 'ALLOC_MGMT_APPROVAL',
        name: 'Unit Allocation Management Approval',
        sequenceOrder: 3,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'ALLOC_MGMT',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'ALLOC_COMPLETED',
        sendBackTargets: ['ALLOC_CSO_APPROVAL', 'ALLOC_DRAFT'],
        actionLabel: 'Approve Unit Allocation',
      },
      {
        code: 'ALLOC_COMPLETED',
        name: 'Allocation Approved & Financials Locked',
        sequenceOrder: 4,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: [],
      },
    ],
  },

  ATS: {
    type: 'ATS',
    label: 'Agreement to Sale (ATS)',
    initialStage: 'ATS_INITIATION',
    stages: [
      {
        code: 'ATS_INITIATION',
        name: 'Request ATS Execution Approval',
        sequenceOrder: 1,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: 'REQUEST_EXECUTION',
        nextStageOnForward: 'ATS_MGMT_APPROVAL',
        sendBackTargets: [],
        actionLabel: 'Request ATS Execution Approval',
      },
      {
        code: 'ATS_MGMT_APPROVAL',
        name: 'ATS Management Approval',
        sequenceOrder: 2,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'ATS_MGMT',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'ATS_CUSTOMER_EMAIL_APPROVAL',
        sendBackTargets: ['ATS_INITIATION'],
        actionLabel: 'Approve ATS Execution',
      },
      {
        code: 'ATS_CUSTOMER_EMAIL_APPROVAL',
        name: 'Customer ATS Draft Email Approval',
        sequenceOrder: 3,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ['ATS_CUSTOMER_EMAIL_PDF'],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'ATS_LEGAL_PREP_GARVI',
        sendBackTargets: [],
        actionLabel: 'Confirm Customer Email Approval',
      },
      {
        code: 'ATS_LEGAL_PREP_GARVI',
        name: 'ATS Print & Garvi Process',
        sequenceOrder: 4,
        nominalRole: 'LEGAL_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['CRM', 'LEGAL_MANAGER'],
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'ATS_LEGAL_VERIFICATION',
        sendBackTargets: [],
        actionLabel: 'Submit Garvi Reference to Legal Manager',
      },
      {
        code: 'ATS_LEGAL_VERIFICATION',
        name: 'Legal Manager ATS Verification',
        sequenceOrder: 5,
        nominalRole: 'LEGAL_MANAGER',
        standingActingRoles: ['CRM', 'CFO'],
        allowDelegation: true,
        delegationTargets: ['CRM', 'CFO'],
        requiredDocTypes: [],
        approvalGateCode: 'ATS_LEGAL_VERIFY',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'ATS_CFO_LEDGER_CHECK',
        sendBackTargets: ['ATS_LEGAL_PREP_GARVI', 'ATS_CUSTOMER_EMAIL_APPROVAL'],
        actionLabel: 'Approve Legal Verification',
      },
      {
        code: 'ATS_CFO_LEDGER_CHECK',
        name: 'CFO ATS Ledger Check',
        sequenceOrder: 6,
        nominalRole: 'CFO',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['MANAGEMENT'],
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'ATS_CUSTOMER_SIGNATURE',
        sendBackTargets: ['ATS_LEGAL_VERIFICATION', 'ATS_LEGAL_PREP_GARVI'],
        actionLabel: 'Confirm Ledger Verified',
      },
      {
        code: 'ATS_CUSTOMER_SIGNATURE',
        name: 'Customer ATS Signature',
        sequenceOrder: 7,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'ATS_LEGAL_FINAL_VERIFICATION',
        sendBackTargets: [],
        actionLabel: 'Confirm Customer Signature Obtained',
      },
      {
        code: 'ATS_LEGAL_FINAL_VERIFICATION',
        name: 'Legal Manager Final ATS Verification',
        sequenceOrder: 8,
        nominalRole: 'LEGAL_MANAGER',
        standingActingRoles: ['CRM', 'CFO'],
        allowDelegation: true,
        delegationTargets: ['CRM', 'CFO'],
        requiredDocTypes: [],
        approvalGateCode: 'ATS_LEGAL_FINAL',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'ATS_SRO_REGISTRATION',
        sendBackTargets: ['ATS_CUSTOMER_SIGNATURE', 'ATS_LEGAL_PREP_GARVI'],
        actionLabel: 'Approve Final Legal Verification',
      },
      {
        code: 'ATS_SRO_REGISTRATION',
        name: 'ATS SRO Registration Details',
        sequenceOrder: 9,
        nominalRole: 'LEGAL_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['CRM', 'LEGAL_MANAGER'],
        configurableRoleKey: 'sroEntryRole',
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'ATS_ADMIN_SCAN',
        sendBackTargets: [],
        actionLabel: 'Save SRO Registration',
      },
      {
        code: 'ATS_ADMIN_SCAN',
        name: 'Admin ATS Scan & Sales Close',
        sequenceOrder: 10,
        nominalRole: 'ADMIN_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ['REGISTERED_ATS_SCAN'],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'ATS_SCAN_CHECK',
        sendBackTargets: [],
        actionLabel: 'Complete Scan & Sales Close',
      },
      {
        code: 'ATS_SCAN_CHECK',
        name: 'CRM Executive Scan Check',
        sequenceOrder: 11,
        nominalRole: 'CRM_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'ATS_CUSTOMER_HANDOVER',
        sendBackTargets: ['ATS_ADMIN_SCAN'],
        actionLabel: 'Mark Scan Verified',
      },
      {
        code: 'ATS_CUSTOMER_HANDOVER',
        name: 'ATS Customer Handover',
        sequenceOrder: 12,
        nominalRole: 'CRM_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ['ATS_HANDOVER_COPY'],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'ATS_COMPLETED',
        sendBackTargets: [],
        actionLabel: 'Complete Customer Handover',
      },
      {
        code: 'ATS_COMPLETED',
        name: 'ATS Completed',
        sequenceOrder: 13,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: [],
      },
    ],
  },

  SALE_DEED: {
    type: 'SALE_DEED',
    label: 'Sale Deed',
    initialStage: 'SD_INITIATION',
    stages: [
      {
        code: 'SD_INITIATION',
        name: 'Request Sale Deed Execution Approval',
        sequenceOrder: 1,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: 'REQUEST_EXECUTION',
        nextStageOnForward: 'SD_MGMT_APPROVAL',
        sendBackTargets: [],
        actionLabel: 'Request Sale Deed Execution Approval',
      },
      {
        code: 'SD_MGMT_APPROVAL',
        name: 'Sale Deed Management Approval',
        sequenceOrder: 2,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'SD_MGMT',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'SD_LEGAL_PREP_GARVI',
        sendBackTargets: ['SD_INITIATION'],
        actionLabel: 'Approve Sale Deed Execution',
      },
      {
        code: 'SD_LEGAL_PREP_GARVI',
        name: 'Sale Deed Legal Prep & Garvi Process',
        sequenceOrder: 3,
        nominalRole: 'LEGAL_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['CRM', 'LEGAL_MANAGER'],
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'SD_LEGAL_VERIFICATION',
        sendBackTargets: [],
        actionLabel: 'Submit Garvi Reference to Legal Manager',
      },
      {
        code: 'SD_LEGAL_VERIFICATION',
        name: 'Legal Manager Sale Deed Verification',
        sequenceOrder: 4,
        nominalRole: 'LEGAL_MANAGER',
        standingActingRoles: ['CRM', 'CFO'],
        allowDelegation: true,
        delegationTargets: ['CRM', 'CFO'],
        requiredDocTypes: [],
        approvalGateCode: 'SD_LEGAL_VERIFY',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'SD_CFO_RECEIPT_CHECK',
        sendBackTargets: ['SD_LEGAL_PREP_GARVI'],
        actionLabel: 'Approve Legal Verification',
      },
      {
        code: 'SD_CFO_RECEIPT_CHECK',
        name: 'CFO Financial Receipt Verification',
        sequenceOrder: 5,
        nominalRole: 'CFO',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['MANAGEMENT'],
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'SD_CUSTOMER_SIGNATURE',
        sendBackTargets: ['SD_LEGAL_VERIFICATION', 'SD_LEGAL_PREP_GARVI'],
        actionLabel: 'Complete CFO Financial Verification',
      },
      {
        code: 'SD_CUSTOMER_SIGNATURE',
        name: 'Customer Sale Deed Signature',
        sequenceOrder: 6,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'SD_LEGAL_FINAL_VERIFICATION',
        sendBackTargets: [],
        actionLabel: 'Confirm Customer Signature Obtained',
      },
      {
        code: 'SD_LEGAL_FINAL_VERIFICATION',
        name: 'Legal Manager Final Sale Deed Verification',
        sequenceOrder: 7,
        nominalRole: 'LEGAL_MANAGER',
        standingActingRoles: ['CRM', 'CFO'],
        allowDelegation: true,
        delegationTargets: ['CRM', 'CFO'],
        requiredDocTypes: [],
        approvalGateCode: 'SD_LEGAL_FINAL',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'SD_SRO_REGISTRATION',
        sendBackTargets: ['SD_CUSTOMER_SIGNATURE', 'SD_LEGAL_PREP_GARVI'],
        actionLabel: 'Approve Final Legal Verification',
      },
      {
        code: 'SD_SRO_REGISTRATION',
        name: 'Sale Deed SRO Registration Details',
        sequenceOrder: 8,
        nominalRole: 'LEGAL_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['CRM', 'LEGAL_MANAGER'],
        configurableRoleKey: 'sroEntryRole',
        requiredDocTypes: [],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'SD_INDEX2_CERTIFIED_COPY',
        sendBackTargets: [],
        actionLabel: 'Save SRO Registration',
      },
      {
        code: 'SD_INDEX2_CERTIFIED_COPY',
        name: 'Index II & Certified Copy Confirmation',
        sequenceOrder: 9,
        nominalRole: 'LEGAL_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['CRM', 'LEGAL_MANAGER'],
        requiredDocTypes: [],
        isSkippableByException: true,
        skipExceptionCode: 'SKIP_INDEX_II_CERTIFIED_COPY',
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'SD_ADMIN_SCAN',
        sendBackTargets: [],
        actionLabel: 'Confirm Index II & Certified Copy Downloaded',
      },
      {
        code: 'SD_ADMIN_SCAN',
        name: 'Admin Sale Deed Scan & Sales Close',
        sequenceOrder: 10,
        nominalRole: 'ADMIN_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ['REGISTERED_SD_SCAN'],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'SD_SCAN_CHECK',
        sendBackTargets: [],
        actionLabel: 'Complete Scan & Sales Close',
      },
      {
        code: 'SD_SCAN_CHECK',
        name: 'CRM Executive Final Scan Check',
        sequenceOrder: 11,
        nominalRole: 'CRM_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'SD_CUSTOMER_HANDOVER',
        sendBackTargets: ['SD_ADMIN_SCAN'],
        actionLabel: 'Mark Scan Verified',
      },
      {
        code: 'SD_CUSTOMER_HANDOVER',
        name: 'Sale Deed Customer Handover',
        sequenceOrder: 12,
        nominalRole: 'CRM_EXECUTIVE',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: ['SD_HANDOVER_COPY'],
        forwardActionCode: 'COMPLETE',
        nextStageOnForward: 'SD_COMPLETED',
        sendBackTargets: [],
        actionLabel: 'Complete Final Handover & Close',
      },
      {
        code: 'SD_COMPLETED',
        name: 'Sale Deed Completed',
        sequenceOrder: 13,
        nominalRole: 'CRM',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: [],
      },
    ],
  },

  CANCELLATION: {
    type: 'CANCELLATION',
    label: 'Cancellation Request',
    initialStage: 'CANC_MGMT_APPROVAL',
    stages: [
      {
        code: 'CANC_MGMT_APPROVAL',
        name: 'Management Cancellation Approval',
        sequenceOrder: 1,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'CANC_MGMT',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'CANC_CFO_APPROVAL',
        sendBackTargets: [],
        actionLabel: 'Approve Cancellation',
      },
      {
        code: 'CANC_CFO_APPROVAL',
        name: 'CFO Refund / Financial Impact Approval',
        sequenceOrder: 2,
        nominalRole: 'CFO',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['MANAGEMENT'],
        requiredDocTypes: [],
        approvalGateCode: 'CANC_CFO',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'CANC_APPROVED',
        sendBackTargets: ['CANC_MGMT_APPROVAL'],
        actionLabel: 'Approve Financial Implications',
      },
      {
        code: 'CANC_APPROVED',
        name: 'Cancellation Approved',
        sequenceOrder: 3,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: [],
      },
    ],
  },

  UNIT_CHANGE: {
    type: 'UNIT_CHANGE',
    label: 'Unit Change Request',
    initialStage: 'UC_CSO_APPROVAL',
    stages: [
      {
        code: 'UC_CSO_APPROVAL',
        name: 'CSO Unit Change Approval',
        sequenceOrder: 1,
        nominalRole: 'CSO',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'UC_CSO',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'UC_MGMT_APPROVAL',
        sendBackTargets: [],
        actionLabel: 'Approve Unit Change',
      },
      {
        code: 'UC_MGMT_APPROVAL',
        name: 'Management Unit Change Approval',
        sequenceOrder: 2,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'UC_MGMT',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'UC_CFO_APPROVAL',
        sendBackTargets: ['UC_CSO_APPROVAL'],
        actionLabel: 'Approve Unit Change',
      },
      {
        code: 'UC_CFO_APPROVAL',
        name: 'CFO Financial Impact Approval',
        sequenceOrder: 3,
        nominalRole: 'CFO',
        standingActingRoles: [],
        allowDelegation: true,
        delegationTargets: ['MANAGEMENT'],
        requiredDocTypes: [],
        approvalGateCode: 'UC_CFO',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'UC_APPROVED',
        sendBackTargets: ['UC_MGMT_APPROVAL'],
        actionLabel: 'Confirm Financial Impact & Approve',
      },
      {
        code: 'UC_APPROVED',
        name: 'Unit Change Completed',
        sequenceOrder: 4,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: [],
      },
    ],
  },

  CUSTOMER_CHANGE: {
    type: 'CUSTOMER_CHANGE',
    label: 'Customer Change Request',
    initialStage: 'CC_MGMT_APPROVAL',
    stages: [
      {
        code: 'CC_MGMT_APPROVAL',
        name: 'Management Customer Change Approval',
        sequenceOrder: 1,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        approvalGateCode: 'CC_MGMT',
        forwardActionCode: 'APPROVE',
        nextStageOnForward: 'CC_APPROVED',
        sendBackTargets: [],
        actionLabel: 'Approve Customer Change',
      },
      {
        code: 'CC_APPROVED',
        name: 'Customer Change Completed',
        sequenceOrder: 2,
        nominalRole: 'MANAGEMENT',
        standingActingRoles: [],
        allowDelegation: false,
        delegationTargets: [],
        requiredDocTypes: [],
        isTerminal: true,
        sendBackTargets: [],
      },
    ],
  },
};

export type WorkflowOverrides = Partial<Record<WorkflowType, StageDefinition[]>>;

/** Three distinct Management approvals that can never be removed or merged (§22). */
export const REQUIRED_MGMT_GATES: Partial<Record<WorkflowType, ApprovalGateCode>> = {
  ALLOCATION: 'ALLOC_MGMT',
  ATS: 'ATS_MGMT',
  SALE_DEED: 'SD_MGMT',
};

/**
 * Super Admin, Admin Executive ("admin"), and any roles explicitly designated
 * by Super Admin may edit workflow flows and manage saved templates.
 */
export function canEditWorkflowFlows(
  actorRoles: RoleCode[],
  isSuperAdmin: boolean,
  designatedRoles: RoleCode[]
): boolean {
  if (isSuperAdmin) return true;
  if (actorRoles.includes('ADMIN_EXECUTIVE')) return true;
  return actorRoles.some((r) => designatedRoles.includes(r));
}

export function resolveWorkflowStages(
  type: WorkflowType,
  customDefinitions?: WorkflowOverrides
): StageDefinition[] {
  const override = customDefinitions?.[type];
  if (override && Array.isArray(override) && override.length > 0) {
    return override;
  }
  return WORKFLOW_DEFINITIONS[type]?.stages ?? [];
}

export function resolveWorkflowSpec(
  type: WorkflowType,
  customDefinitions?: WorkflowOverrides
): WorkflowDefinitionSpec {
  const base = WORKFLOW_DEFINITIONS[type];
  const stages = resolveWorkflowStages(type, customDefinitions);
  return {
    type,
    label: base?.label ?? type,
    initialStage: stages[0]?.code ?? base?.initialStage ?? '',
    stages,
  };
}

export interface FlowValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates a custom workflow flow or template against all Spec v1.2 non-negotiables:
 * - At least 2 stages, unique valid codes, non-empty names
 * - No REJECT action anywhere (§70)
 * - Mandatory distinct Management approval gates preserved (§22)
 * - No duplicate approval gate codes in a single flow
 * - Valid forward / send-back references with no self-loops
 * - Terminal stage cannot be the initial stage; at least one terminal stage must be reachable from stage 0
 */
export function validateWorkflowFlowConfig(
  workflowType: WorkflowType,
  stages: StageDefinition[]
): FlowValidationResult {
  const errors: string[] = [];

  if (!Array.isArray(stages) || stages.length < 2) {
    return { valid: false, errors: ['A workflow must contain at least 2 stages (an active stage and a terminal stage).'] };
  }

  const seenCodes = new Set<string>();
  const seenGates = new Set<string>();
  const codeRegex = /^[A-Z0-9_]{2,64}$/;
  const validRoles = new Set<string>(ROLE_CODES);
  const validDocs = new Set<string>(DOC_TYPES);
  const validActions = new Set<string>(ACTION_CODES);

  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    const label = s?.code ? `"${s.code}"` : `Stage #${i + 1}`;

    if (!s || typeof s.code !== 'string' || !codeRegex.test(s.code)) {
      errors.push(`${label}: Stage code must be 2–64 uppercase letters, numbers, or underscores.`);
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

    // §70: No Reject action anywhere
    const rawForward = String(s.forwardActionCode ?? '');
    if (rawForward.toUpperCase() === 'REJECT' || s.code.toUpperCase() === 'REJECT') {
      errors.push(`Stage ${label}: "REJECT" is prohibited by Spec §70. Use Send Back with a mandatory remark instead.`);
    }
    if (typeof s.actionLabel === 'string' && /\breject\b/i.test(s.actionLabel)) {
      errors.push(`Stage ${label}: Action label cannot use "Reject" (Spec §70). Use Approve, Complete, or Send Back.`);
    }

    if (s.approvalGateCode) {
      if (seenGates.has(s.approvalGateCode)) {
        errors.push(`Duplicate approval gate code "${s.approvalGateCode}". Each approval gate must be unique.`);
      }
      seenGates.add(s.approvalGateCode);
    }

    if (!s.isTerminal) {
      if (!rawForward || !validActions.has(rawForward) || rawForward === 'SEND_BACK' || rawForward === 'SKIP_BY_EXCEPTION' || rawForward === 'REOPEN') {
        errors.push(`Stage ${label}: Non-terminal stages must use a forward action (SUBMIT, REQUEST_EXECUTION, APPROVE, or COMPLETE).`);
      }
    }
  }

  // §22: Ensure mandatory distinct Management approval gates cannot be removed or merged
  const requiredGate = REQUIRED_MGMT_GATES[workflowType];
  if (requiredGate) {
    const gateStage = stages.find((s) => s.approvalGateCode === requiredGate);
    if (!gateStage) {
      errors.push(
        `Mandatory Management approval gate "${requiredGate}" is required for ${workflowType} and cannot be removed or merged (Spec §22).`
      );
    } else if (gateStage.isTerminal) {
      errors.push(`Mandatory approval gate stage "${gateStage.code}" cannot be a terminal stage.`);
    } else if (gateStage.nominalRole !== 'MANAGEMENT') {
      errors.push(`Mandatory approval gate stage "${gateStage.code}" must remain assigned to MANAGEMENT.`);
    }
  }

  if (stages[0]?.isTerminal) {
    errors.push('The first (initial) stage cannot be a terminal stage.');
  }

  const terminalCodes = new Set(stages.filter((s) => s.isTerminal).map((s) => s.code));
  if (terminalCodes.size === 0) {
    errors.push('At least one terminal (completion) stage is required.');
  }

  // Validate forward & send-back targets
  const stageMap = new Map<string, StageDefinition>();
  for (const s of stages) {
    if (s?.code) stageMap.set(s.code, s);
  }

  for (const s of stages) {
    if (!s?.code) continue;
    if (!s.isTerminal) {
      if (!s.nextStageOnForward || !stageMap.has(s.nextStageOnForward)) {
        errors.push(`Stage "${s.code}": Forward target "${s.nextStageOnForward ?? '(none)'}" does not match any stage in this flow.`);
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

  // BFS reachability from initial stage to at least one terminal stage
  if (stages[0]?.code && terminalCodes.size > 0) {
    const visited = new Set<string>();
    const queue: string[] = [stages[0].code];
    let reachesTerminal = false;
    while (queue.length > 0) {
      const code = queue.shift()!;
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
      errors.push('Workflow has no valid forward path from the initial stage to a terminal completion stage.');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function getStageDef(
  type: WorkflowType,
  stageCode: string,
  customDefinitions?: WorkflowOverrides
): StageDefinition | undefined {
  return resolveWorkflowStages(type, customDefinitions).find((s) => s.code === stageCode);
}

export function getEffectiveNominalRole(
  stage: StageDefinition,
  settings?: { sroEntryRole?: RoleCode }
): RoleCode {
  if (stage.configurableRoleKey === 'sroEntryRole' && settings?.sroEntryRole) {
    return settings.sroEntryRole;
  }
  return stage.nominalRole;
}

export interface ActiveDelegation {
  id: string;
  originalUserId: string;
  actingUserId: string;
  nominalRoleCode: RoleCode;
  delegatedRoleCode: RoleCode;
  startAt: Date;
  endAt: Date;
  isActive: boolean;
  revokedAt?: Date | null;
}

export interface AuthorizationResult {
  allowed: boolean;
  actualRole?: RoleCode;
  isActingRole: boolean;
  delegationId?: string;
  reason?: string;
}

export function canDelegateRole(nominalRole: RoleCode, targetRole: RoleCode): boolean {
  const allowed = ALLOWED_DELEGATION_MATRIX[nominalRole] ?? [];
  return allowed.includes(targetRole);
}

export function authorizeStageAction(params: {
  stage: StageDefinition;
  actorUserId: string;
  actorRoles: RoleCode[];
  activeDelegations: ActiveDelegation[];
  now?: Date;
  settings?: { sroEntryRole?: RoleCode };
}): AuthorizationResult {
  const now = params.now ?? new Date();
  const effectiveRole = getEffectiveNominalRole(params.stage, params.settings);

  // 1. Direct nominal role match
  if (params.actorRoles.includes(effectiveRole)) {
    return { allowed: true, actualRole: effectiveRole, isActingRole: false };
  }

  // 2. Standing acting role match (e.g., CRM or CFO performing Legal Manager functions §66)
  for (const actingRole of params.stage.standingActingRoles) {
    if (params.actorRoles.includes(actingRole)) {
      return { allowed: true, actualRole: actingRole, isActingRole: true };
    }
  }

  // 3. Active formal delegation (§§62–65)
  if (params.stage.allowDelegation) {
    const match = params.activeDelegations.find(
      (d) =>
        d.isActive &&
        !d.revokedAt &&
        d.actingUserId === params.actorUserId &&
        d.nominalRoleCode === effectiveRole &&
        params.stage.delegationTargets.includes(d.delegatedRoleCode) &&
        params.actorRoles.includes(d.delegatedRoleCode) &&
        d.startAt.getTime() <= now.getTime() &&
        d.endAt.getTime() >= now.getTime()
    );
    if (match) {
      return {
        allowed: true,
        actualRole: match.delegatedRoleCode,
        isActingRole: true,
        delegationId: match.id,
      };
    }
  }

  return {
    allowed: false,
    isActingRole: false,
    reason: `This stage requires role "${effectiveRole}"${
      params.stage.standingActingRoles.length
        ? ` (or acting role: ${params.stage.standingActingRoles.join(' / ')})`
        : ''
    }.`,
  };
}

export interface TransitionEvaluationInput {
  workflowType: WorkflowType;
  workflowStatus: WorkflowStatus;
  currentStageCode: string;
  currentVersion: number;
  expectedVersion: number;
  actionCode: string;
  /** Strictly rejected if passed on any forward move (§96). */
  requestedNextStage?: string;
  sendBackTarget?: string;
  remark?: string;
  actorUserId: string;
  actorRoles: RoleCode[];
  activeDelegations: ActiveDelegation[];
  availableDocTypes: DocType[];
  stageData?: Record<string, unknown>;
  transactionContext?: {
    kycCaptured: boolean;
    isDirectSaleDeed: boolean;
    directSaleDeedRemark?: string | null;
    projectAllowsDirectSaleDeed: boolean;
    hasFinancialImplication?: boolean;
  };
  settings?: { sroEntryRole?: RoleCode };
  customDefinitions?: WorkflowOverrides;
  now?: Date;
}

export interface TransitionEvaluationResult {
  ok: boolean;
  errorCode?:
    | 'WORKFLOW_NOT_ACTIVE'
    | 'VERSION_CONFLICT'
    | 'REJECT_NOT_ALLOWED'
    | 'STAGE_BYPASS_FORBIDDEN'
    | 'WORKFLOW_INVALID_TRANSITION'
    | 'FORBIDDEN_ROLE'
    | 'VALIDATION_FAILED';
  message?: string;
  nextStageCode?: string;
  nextWorkflowStatus?: WorkflowStatus;
  effectiveNominalRole?: RoleCode;
  actualRole?: RoleCode;
  isActingRole?: boolean;
  delegationId?: string;
}

/**
 * Core Server-Side Workflow Engine Gate.
 * Strictly prohibits REJECT, arbitrary stage jumping, unauthorized role actions,
 * and missing mandatory documents/checkboxes/remarks.
 */
export function evaluateTransition(input: TransitionEvaluationInput): TransitionEvaluationResult {
  // Rule: No Reject action anywhere (§70)
  if (input.actionCode.toUpperCase() === 'REJECT') {
    return {
      ok: false,
      errorCode: 'REJECT_NOT_ALLOWED',
      message: 'Reject is not permitted in this workflow. Use Send Back with a mandatory remark.',
    };
  }

  // Rule: Only ACTIVE or REOPENED workflows accept transitions
  if (input.workflowStatus !== 'ACTIVE' && input.workflowStatus !== 'REOPENED') {
    return {
      ok: false,
      errorCode: 'WORKFLOW_NOT_ACTIVE',
      message: `Cannot transition workflow in status "${input.workflowStatus}".`,
    };
  }

  // Rule: Optimistic concurrency prevents double-approval or stale stage jumps
  if (input.expectedVersion !== input.currentVersion) {
    return {
      ok: false,
      errorCode: 'VERSION_CONFLICT',
      message: 'Workflow state has changed since you loaded it. Please refresh and try again.',
    };
  }

  const stage = getStageDef(input.workflowType, input.currentStageCode, input.customDefinitions);
  if (!stage || stage.isTerminal) {
    return {
      ok: false,
      errorCode: 'WORKFLOW_INVALID_TRANSITION',
      message: `Stage "${input.currentStageCode}" cannot be transitioned.`,
    };
  }

  // Rule: Strictly forbid client-specified future stage override (§96)
  if (input.actionCode !== 'SEND_BACK' && input.requestedNextStage) {
    return {
      ok: false,
      errorCode: 'STAGE_BYPASS_FORBIDDEN',
      message: 'Manual stage selection is forbidden. The workflow engine determines the next stage.',
    };
  }

  const trimmedRemark = (input.remark ?? '').trim();

  // Special Management-only Skip Index II Exception (§54)
  if (input.actionCode === 'SKIP_BY_EXCEPTION') {
    if (!stage.isSkippableByException || stage.skipExceptionCode !== 'SKIP_INDEX_II_CERTIFIED_COPY') {
      return {
        ok: false,
        errorCode: 'STAGE_BYPASS_FORBIDDEN',
        message: 'This stage cannot be skipped. Only specifically configured requirements allow Management override.',
      };
    }
    if (!input.actorRoles.includes('MANAGEMENT')) {
      return {
        ok: false,
        errorCode: 'FORBIDDEN_ROLE',
        message: 'Only Management can grant the Index II / Certified Copy skip exception.',
      };
    }
    if (!trimmedRemark) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'A mandatory remark is required to grant Management Permission to Skip Download.',
      };
    }
    return {
      ok: true,
      nextStageCode: stage.nextStageOnForward,
      nextWorkflowStatus: 'ACTIVE',
      effectiveNominalRole: 'MANAGEMENT',
      actualRole: 'MANAGEMENT',
      isActingRole: false,
    };
  }

  // Role / Acting / Delegation Authorization
  const authz = authorizeStageAction({
    stage,
    actorUserId: input.actorUserId,
    actorRoles: input.actorRoles,
    activeDelegations: input.activeDelegations,
    now: input.now,
    settings: input.settings,
  });

  if (!authz.allowed || !authz.actualRole) {
    return {
      ok: false,
      errorCode: 'FORBIDDEN_ROLE',
      message: authz.reason,
    };
  }

  // Handle SEND_BACK (§24, §25, §70)
  if (input.actionCode === 'SEND_BACK') {
    if (!stage.sendBackTargets.length) {
      return {
        ok: false,
        errorCode: 'WORKFLOW_INVALID_TRANSITION',
        message: `Send Back is not available at stage "${stage.name}".`,
      };
    }
    if (!trimmedRemark) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'A mandatory remark is required for every Send Back.',
      };
    }
    const target = input.sendBackTarget ?? stage.sendBackTargets[0];
    if (!stage.sendBackTargets.includes(target)) {
      return {
        ok: false,
        errorCode: 'STAGE_BYPASS_FORBIDDEN',
        message: `Invalid send-back target "${target}". Allowed targets: ${stage.sendBackTargets.join(', ')}.`,
      };
    }
    return {
      ok: true,
      nextStageCode: target,
      nextWorkflowStatus: 'ACTIVE',
      effectiveNominalRole: getEffectiveNominalRole(stage, input.settings),
      actualRole: authz.actualRole,
      isActingRole: authz.isActingRole,
      delegationId: authz.delegationId,
    };
  }

  // Forward transition validation
  if (input.actionCode !== stage.forwardActionCode || !stage.nextStageOnForward) {
    return {
      ok: false,
      errorCode: 'WORKFLOW_INVALID_TRANSITION',
      message: `Action "${input.actionCode}" is invalid at stage "${stage.name}". Expected "${stage.forwardActionCode}".`,
    };
  }

  // Mandatory Document checks
  for (const requiredDoc of stage.requiredDocTypes) {
    if (!input.availableDocTypes.includes(requiredDoc)) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: `Required document "${requiredDoc}" must be uploaded before completing "${stage.name}".`,
      };
    }
  }

  const sd = input.stageData ?? {};

  // Stage-specific non-negotiable validations
  if (stage.code === 'ALLOC_DRAFT') {
    if (!input.transactionContext?.kycCaptured) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Customer KYC Captured checkbox must be ticked before submitting for CSO approval.',
      };
    }
    if (input.transactionContext?.isDirectSaleDeed) {
      if (!input.transactionContext.projectAllowsDirectSaleDeed) {
        return {
          ok: false,
          errorCode: 'VALIDATION_FAILED',
          message: 'Direct Sale Deed is not enabled for this project in Project Master.',
        };
      }
      if (!input.transactionContext.directSaleDeedRemark?.trim()) {
        return {
          ok: false,
          errorCode: 'VALIDATION_FAILED',
          message: 'A mandatory remark is required for Direct Sale Deed cases.',
        };
      }
    }
  }

  if (stage.code === 'ATS_LEGAL_PREP_GARVI' || stage.code === 'SD_LEGAL_PREP_GARVI') {
    const garviRef = typeof sd.garviReferenceNumber === 'string' ? sd.garviReferenceNumber.trim() : '';
    if (!garviRef) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Garvi reference number is required before submitting to Legal Manager.',
      };
    }
  }

  if (stage.code === 'ATS_CFO_LEDGER_CHECK') {
    if (sd.ledgerVerified !== true) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Ledger Verified checkbox must be confirmed by CFO.',
      };
    }
  }

  if (stage.code === 'ATS_SRO_REGISTRATION' || stage.code === 'SD_SRO_REGISTRATION') {
    const sroName = typeof sd.sroName === 'string' ? sd.sroName.trim() : '';
    const regNo = typeof sd.registrationNumber === 'string' ? sd.registrationNumber.trim() : '';
    const regDate = typeof sd.registrationDate === 'string' ? sd.registrationDate.trim() : '';
    if (!sroName || !regNo || !regDate) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'SRO name, registration/document number, and registration date are required.',
      };
    }
  }

  if (stage.code === 'SD_INDEX2_CERTIFIED_COPY') {
    if (sd.indexIiDownloaded !== true || sd.certifiedCopyDownloaded !== true) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Both Index II Downloaded and Certified Copy Downloaded must be confirmed (or Management Skip Exception granted).',
      };
    }
  }

  if (stage.code === 'ATS_ADMIN_SCAN' || stage.code === 'SD_ADMIN_SCAN') {
    if (sd.scanCompleted !== true) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Confirm that the registered document scan is completed and saved to Google Drive.',
      };
    }
    if (sd.accountsCopyGiven !== true) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Confirm that the photocopy/document has been given to Accounts.',
      };
    }
    if (sd.salesCloseConfirmed !== true) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Sales Close Confirmation is mandatory before completing the scan stage.',
      };
    }
  }

  if (stage.code === 'ATS_SCAN_CHECK' || stage.code === 'SD_SCAN_CHECK') {
    if (sd.scanVerified !== true) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Mark Scan Verified after checking document completeness, readability, unit, customer, folder, and naming.',
      };
    }
  }

  if (stage.code === 'ATS_CUSTOMER_HANDOVER' || stage.code === 'SD_CUSTOMER_HANDOVER') {
    const handoverDate = typeof sd.handoverDate === 'string' ? sd.handoverDate.trim() : '';
    if (!handoverDate) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        message: 'Document handover date is required for final closure.',
      };
    }
  }

  // Conditional bypass inside CANCELLATION / UNIT_CHANGE when no financial impact exists
  let nextStage = stage.nextStageOnForward;
  if (
    stage.code === 'CANC_MGMT_APPROVAL' &&
    input.transactionContext?.hasFinancialImplication === false
  ) {
    nextStage = 'CANC_APPROVED';
  }
  if (
    stage.code === 'UC_MGMT_APPROVAL' &&
    input.transactionContext?.hasFinancialImplication === false
  ) {
    nextStage = 'UC_APPROVED';
  }

  const nextStageDef = getStageDef(input.workflowType, nextStage, input.customDefinitions);
  const nextWorkflowStatus: WorkflowStatus = nextStageDef?.isTerminal ? 'COMPLETED' : 'ACTIVE';

  return {
    ok: true,
    nextStageCode: nextStage,
    nextWorkflowStatus,
    effectiveNominalRole: getEffectiveNominalRole(stage, input.settings),
    actualRole: authz.actualRole,
    isActingRole: authz.isActingRole,
    delegationId: authz.delegationId,
  };
}

/**
 * Multi-dimension Status Model (§103) + Automatic Derived Unit Status (§9)
 */
export function deriveStatuses(params: {
  isCancelled: boolean;
  isSuperseded: boolean;
  allocationStatus?: WorkflowStatus;
  atsStatus?: WorkflowStatus;
  atsStage?: string;
  sdStatus?: WorkflowStatus;
  sdStage?: string;
  openFinancialExceptions: number;
  cfoCheckCompleted: boolean;
  anyDocScanCompleted: boolean;
  sdScanVerified: boolean;
  sdHandoverCompleted: boolean;
}): { dims: FiveDimensionStatus; unitStatus: UnitStatus } {
  if (params.isCancelled) {
    return {
      dims: {
        workflowStatus: 'Cancelled',
        documentStatus: 'Archived',
        financialComplianceStatus: params.openFinancialExceptions > 0 ? `${params.openFinancialExceptions} Pending` : 'Closed',
        handoverStatus: 'Cancelled',
        overallStatus: 'Cancelled',
      },
      unitStatus: 'CANCELLED',
    };
  }

  if (params.isSuperseded) {
    return {
      dims: {
        workflowStatus: 'Superseded (Unit Changed)',
        documentStatus: 'Archived',
        financialComplianceStatus: params.openFinancialExceptions > 0 ? `${params.openFinancialExceptions} Pending` : 'Transferred',
        handoverStatus: 'Superseded',
        overallStatus: 'Superseded',
      },
      unitStatus: 'UNIT_CHANGED',
    };
  }

  // Workflow Status
  let workflowStatus = 'Allocation Pending';
  if (params.sdStatus === 'COMPLETED') {
    workflowStatus = 'Sale Deed: Completed';
  } else if (params.sdStatus === 'ACTIVE' || params.sdStatus === 'REOPENED') {
    workflowStatus = 'Sale Deed: In Process';
  } else if (params.atsStatus === 'COMPLETED') {
    workflowStatus = 'ATS: Completed';
  } else if (params.atsStatus === 'ACTIVE' || params.atsStatus === 'REOPENED') {
    workflowStatus = 'ATS: In Process';
  } else if (params.allocationStatus === 'COMPLETED') {
    workflowStatus = 'Allocation Approved';
  }

  // Document Status
  let documentStatus = 'Pending';
  if (params.sdStatus === 'COMPLETED' || params.sdScanVerified) {
    documentStatus = 'Completed';
  } else if (params.anyDocScanCompleted) {
    documentStatus = 'Scanned — Check Pending';
  } else if (params.allocationStatus === 'COMPLETED') {
    documentStatus = 'In Progress';
  }

  // Financial Compliance
  let financialComplianceStatus = 'Not Verified';
  if (params.cfoCheckCompleted) {
    financialComplianceStatus =
      params.openFinancialExceptions > 0
        ? `${params.openFinancialExceptions} Pending`
        : 'Complete';
  }

  // Handover Status
  const handoverStatus = params.sdHandoverCompleted
    ? 'Completed'
    : params.sdStage === 'SD_CUSTOMER_HANDOVER'
    ? 'Pending Handover'
    : 'Not Started';

  // Overall Status (§50, §103)
  let overallStatus = 'In Progress';
  if (params.sdStatus === 'COMPLETED') {
    overallStatus = params.openFinancialExceptions > 0 ? 'Attention Required' : 'Closed';
  } else if (params.openFinancialExceptions > 0) {
    overallStatus = 'Attention Required';
  }

  // Derived Unit Status (§9)
  let unitStatus: UnitStatus = 'ALLOCATION_PENDING';
  const sdRegisteredStages = [
    'SD_INDEX2_CERTIFIED_COPY',
    'SD_ADMIN_SCAN',
    'SD_SCAN_CHECK',
    'SD_CUSTOMER_HANDOVER',
    'SD_COMPLETED',
  ];
  const atsRegisteredStages = [
    'ATS_ADMIN_SCAN',
    'ATS_SCAN_CHECK',
    'ATS_CUSTOMER_HANDOVER',
    'ATS_COMPLETED',
  ];

  if (params.sdStatus === 'COMPLETED' && params.openFinancialExceptions === 0) {
    unitStatus = 'COMPLETED';
  } else if (params.openFinancialExceptions > 0 && params.cfoCheckCompleted) {
    unitStatus = 'FINANCIAL_EXCEPTION';
  } else if (params.sdStage && sdRegisteredStages.includes(params.sdStage)) {
    unitStatus = 'SALE_DEED_REGISTERED';
  } else if (params.sdStatus === 'ACTIVE' || params.sdStatus === 'REOPENED') {
    unitStatus = 'SALE_DEED_IN_PROCESS';
  } else if (params.atsStage && atsRegisteredStages.includes(params.atsStage)) {
    unitStatus = 'ATS_REGISTERED';
  } else if (params.atsStatus === 'ACTIVE' || params.atsStatus === 'REOPENED') {
    unitStatus = 'ATS_IN_PROCESS';
  } else if (params.allocationStatus === 'COMPLETED') {
    unitStatus = 'ALLOCATION_APPROVED';
  }

  return {
    dims: {
      workflowStatus,
      documentStatus,
      financialComplianceStatus,
      handoverStatus,
      overallStatus,
    },
    unitStatus,
  };
}

/**
 * Normalize Booked By Master names to prevent spelling/case/punctuation duplicates (§11).
 */
export function normalizeBookedByName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Build Google Drive path & versioned immutable filename (§73–§74).
 */
export function buildDriveFolderPath(params: {
  projectCode: string;
  projectName: string;
  unitNumber: string;
  txCode: string;
  workflowType: WorkflowType | 'FINANCIAL' | 'CHANGE_REQUESTS';
}): string {
  const cleanProject = `${params.projectCode}_${params.projectName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
  const cleanUnit = params.unitNumber.replace(/[^a-zA-Z0-9-]+/g, '_');
  const folderMap: Record<string, string> = {
    ALLOCATION: 'Allocation',
    ATS: 'ATS',
    SALE_DEED: 'Sale_Deed',
    CANCELLATION: 'Change_Requests',
    UNIT_CHANGE: 'Change_Requests',
    CUSTOMER_CHANGE: 'Change_Requests',
    FINANCIAL: 'Financial',
    CHANGE_REQUESTS: 'Change_Requests',
  };
  return `/DeedFlow_Root/${cleanProject}/${cleanUnit}/${params.txCode}/${folderMap[params.workflowType] ?? 'General'}`;
}

export function buildVersionedFilename(params: {
  projectCode: string;
  unitNumber: string;
  txCode: string;
  docType: DocType;
  versionNo: number;
  originalFilename: string;
  now?: Date;
}): string {
  const d = params.now ?? new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}_${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  const extMatch = params.originalFilename.match(/\.[a-zA-Z0-9]+$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.pdf';
  const v = `v${pad(params.versionNo)}`;
  const unit = params.unitNumber.replace(/[^a-zA-Z0-9-]+/g, '_');
  return `${params.projectCode}_${unit}_${params.txCode}_${params.docType}_${v}_${stamp}${ext}`;
}
