// Shared domain types, enums, and constants for DeedFlow (Spec v1.2, Sections 1–110)

export const ROLE_CODES = [
  'SUPER_ADMIN',
  'CRM',
  'CRM_EXECUTIVE',
  'CSO',
  'MANAGEMENT',
  'LEGAL_EXECUTIVE',
  'LEGAL_MANAGER',
  'CFO',
  'ADMIN_EXECUTIVE',
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

/** Only this email is automatically seeded/bootstrapped as Super Admin. */
export const SEEDED_SUPER_ADMIN_EMAIL = 'patelhet.0507@gmail.com';

export const ROLE_TITLES: Record<RoleCode, string> = {
  SUPER_ADMIN: 'Super Admin',
  CRM: 'CRM',
  CRM_EXECUTIVE: 'CRM Executive',
  CSO: 'CSO — Chief Sales Officer',
  MANAGEMENT: 'Management',
  LEGAL_EXECUTIVE: 'Legal Executive',
  LEGAL_MANAGER: 'Legal Manager',
  CFO: 'CFO',
  ADMIN_EXECUTIVE: 'Admin Executive',
};

export const WORKFLOW_TYPES = [
  'ALLOCATION',
  'ATS',
  'SALE_DEED',
  'CANCELLATION',
  'UNIT_CHANGE',
  'CUSTOMER_CHANGE',
] as const;

export type WorkflowType = (typeof WORKFLOW_TYPES)[number];

export const WORKFLOW_TYPE_LABELS: Record<WorkflowType, string> = {
  ALLOCATION: 'Unit Allocation',
  ATS: 'Agreement to Sale (ATS)',
  SALE_DEED: 'Sale Deed',
  CANCELLATION: 'Cancellation',
  UNIT_CHANGE: 'Unit Change',
  CUSTOMER_CHANGE: 'Customer Change',
};

export const WORKFLOW_STATUSES = [
  'NOT_STARTED',
  'ACTIVE',
  'SKIPPED_NOT_APPLICABLE',
  'COMPLETED',
  'CANCELLED',
  'SUPERSEDED',
  'REOPENED',
] as const;

export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const UNIT_STATUSES = [
  'AVAILABLE',
  'ALLOCATION_PENDING',
  'ALLOCATION_APPROVED',
  'ATS_IN_PROCESS',
  'ATS_REGISTERED',
  'SALE_DEED_IN_PROCESS',
  'SALE_DEED_REGISTERED',
  'FINANCIAL_EXCEPTION',
  'COMPLETED',
  'CANCELLED',
  'UNIT_CHANGED',
  'SUPERSEDED',
] as const;

export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = {
  AVAILABLE: 'Available',
  ALLOCATION_PENDING: 'Allocation Pending',
  ALLOCATION_APPROVED: 'Allocation Approved',
  ATS_IN_PROCESS: 'ATS in Process',
  ATS_REGISTERED: 'ATS Registered',
  SALE_DEED_IN_PROCESS: 'Sale Deed in Process',
  SALE_DEED_REGISTERED: 'Sale Deed Registered',
  FINANCIAL_EXCEPTION: 'Financial Exception',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  UNIT_CHANGED: 'Unit Changed',
  SUPERSEDED: 'Superseded',
};

export const FINANCIAL_COMPONENTS = [
  'BASIC_AMOUNT',
  'GST_AMOUNT',
  'RUNNING_MAINTENANCE',
  'MAINTENANCE_DEPOSIT',
  'STAMP_DUTY',
  'LEGAL_FEES',
  'PNG_GAS_CHARGES',
  'TDS_AMOUNT',
] as const;

export type FinancialComponentCode = (typeof FINANCIAL_COMPONENTS)[number];

export const FINANCIAL_COMPONENT_LABELS: Record<FinancialComponentCode, string> = {
  BASIC_AMOUNT: 'Basic Amount',
  GST_AMOUNT: 'GST Amount',
  RUNNING_MAINTENANCE: 'Running Maintenance',
  MAINTENANCE_DEPOSIT: 'Maintenance Deposit',
  STAMP_DUTY: 'Stamp Duty',
  LEGAL_FEES: 'Legal Fees',
  PNG_GAS_CHARGES: 'PNG Gas Connection Charges',
  TDS_AMOUNT: 'TDS Amount',
};

export const FINANCIAL_FIELD_MAP: Record<FinancialComponentCode, string> = {
  BASIC_AMOUNT: 'basicAmount',
  GST_AMOUNT: 'gstAmount',
  RUNNING_MAINTENANCE: 'runningMaintenance',
  MAINTENANCE_DEPOSIT: 'maintenanceDeposit',
  STAMP_DUTY: 'stampDuty',
  LEGAL_FEES: 'legalFees',
  PNG_GAS_CHARGES: 'pngGasCharges',
  TDS_AMOUNT: 'tdsAmount',
};

export type ReceiptStatus = 'RECEIVED' | 'PENDING' | 'NOT_APPLICABLE';

export const ACTION_CODES = [
  'SUBMIT',
  'REQUEST_EXECUTION',
  'APPROVE',
  'COMPLETE',
  'SEND_BACK',
  'SKIP_BY_EXCEPTION',
  'REOPEN',
] as const;

export type ActionCode = (typeof ACTION_CODES)[number];

export const DOC_TYPES = [
  'CCF',
  'ATS_CUSTOMER_EMAIL_PDF',
  'REGISTERED_ATS_SCAN',
  'REGISTERED_SD_SCAN',
  'ATS_HANDOVER_COPY',
  'SD_HANDOVER_COPY',
  'LOAN_CHEQUE_PHOTO',
  'CHANGE_SUPPORT_DOC',
] as const;

export type DocType = (typeof DOC_TYPES)[number];

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  CCF: 'Client Confirmation Form',
  ATS_CUSTOMER_EMAIL_PDF: 'Customer ATS Approval Email (PDF)',
  REGISTERED_ATS_SCAN: 'Registered ATS Scan',
  REGISTERED_SD_SCAN: 'Registered Sale Deed Scan',
  ATS_HANDOVER_COPY: 'ATS Customer Receiving Copy',
  SD_HANDOVER_COPY: 'Sale Deed Customer Receiving Copy',
  LOAN_CHEQUE_PHOTO: 'Loan Cheque Photo',
  CHANGE_SUPPORT_DOC: 'Change / Cancellation Supporting Document',
};

export const PHYSICAL_HOLDER_TYPES = [
  'CRM',
  'CRM_EXECUTIVE',
  'LEGAL_EXECUTIVE',
  'LEGAL_MANAGER',
  'CFO',
  'ADMIN_EXECUTIVE',
  'CUSTOMER',
  'SRO',
  'ACCOUNTS',
  'EXTERNAL',
] as const;

export type PhysicalHolderType = (typeof PHYSICAL_HOLDER_TYPES)[number];

export const PHYSICAL_HOLDER_LABELS: Record<PhysicalHolderType, string> = {
  CRM: 'CRM',
  CRM_EXECUTIVE: 'CRM Executive',
  LEGAL_EXECUTIVE: 'Legal Executive',
  LEGAL_MANAGER: 'Legal Manager',
  CFO: 'CFO',
  ADMIN_EXECUTIVE: 'Admin Executive',
  CUSTOMER: 'Customer',
  SRO: 'SRO Office',
  ACCOUNTS: 'Accounts Dept.',
  EXTERNAL: 'External / Courier',
};

export const BOOKED_BY_CLASSIFICATIONS = [
  'EMPLOYEE',
  'AGENT',
  'CHANNEL_PARTNER',
  'OTHER',
] as const;

export type BookedByClassification = (typeof BOOKED_BY_CLASSIFICATIONS)[number];

export type ApprovalGateCode =
  | 'ALLOC_CSO'
  | 'ALLOC_MGMT'
  | 'ATS_MGMT'
  | 'SD_MGMT'
  | 'ATS_LEGAL_VERIFY'
  | 'ATS_LEGAL_FINAL'
  | 'SD_LEGAL_VERIFY'
  | 'SD_LEGAL_FINAL'
  | 'CANC_MGMT'
  | 'CANC_CFO'
  | 'UC_CSO'
  | 'UC_MGMT'
  | 'UC_CFO'
  | 'CC_MGMT';

export type FiveDimensionStatus = {
  workflowStatus: string;
  documentStatus: string;
  financialComplianceStatus: string;
  handoverStatus: string;
  overallStatus: string;
};

export const ALLOWED_DELEGATION_MATRIX: Partial<Record<RoleCode, RoleCode[]>> = {
  LEGAL_EXECUTIVE: ['CRM', 'LEGAL_MANAGER'],
  LEGAL_MANAGER: ['CRM', 'CFO'],
  CFO: ['MANAGEMENT'],
};

export const REPORT_DEFINITIONS = [
  { key: 'unit-status', title: 'Unit Status Report', category: 'Operations' },
  { key: 'workflow-pending', title: 'Workflow Pending Report', category: 'Operations' },
  { key: 'department-pending', title: 'Department Pending Report', category: 'Operations' },
  { key: 'user-pending', title: 'User Pending Report', category: 'Operations' },
  { key: 'financial-exception', title: 'Financial Exception Report', category: 'Financial' },
  { key: 'registration', title: 'Registration Report', category: 'Legal' },
  { key: 'customer-handover', title: 'Customer Handover Report', category: 'Operations' },
  { key: 'cancellation', title: 'Cancellation Report', category: 'Exceptions' },
  { key: 'unit-change', title: 'Unit Change Report', category: 'Exceptions' },
  { key: 'customer-change', title: 'Customer Change Report', category: 'Exceptions' },
  { key: 'direct-sale-deed', title: 'Direct Sale Deed Report', category: 'Exceptions' },
  { key: 'management-exception', title: 'Management Exception Report', category: 'Governance' },
  { key: 'super-admin-financial-change', title: 'Super Admin Financial Change Report', category: 'Financial' },
  { key: 'legal-manager-acting', title: 'Legal Manager Acting Report', category: 'Governance' },
  { key: 'physical-custody', title: 'Physical Document Custody Report', category: 'Custody' },
  { key: 'complete-audit', title: 'Complete Audit Report', category: 'Governance' },
  { key: 'booking-source', title: 'Booking Source Report', category: 'Sales' },
  { key: 'booked-by', title: 'Booked By Report', category: 'Sales' },
  { key: 'payment-plan', title: 'Payment Plan Report', category: 'Sales' },
] as const;

export type ReportKey = (typeof REPORT_DEFINITIONS)[number]['key'];

export function formatINR(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'N/A';
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return 'N/A';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
