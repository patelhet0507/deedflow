import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKFLOW_DEFINITIONS,
  buildVersionedFilename,
  canDelegateRole,
  canEditWorkflowFlows,
  deriveStatuses,
  evaluateTransition,
  normalizeBookedByName,
  validateWorkflowFlowConfig,
} from './workflowEngine.ts';
import type { RoleCode } from './types.ts';

const NOW = new Date('2026-12-25T10:00:00Z');

test('Allocation cannot submit without CCF or without KYC checkbox (§21, §109)', () => {
  const noCcf = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_DRAFT',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SUBMIT',
    actorUserId: 'u-crm',
    actorRoles: ['CRM'],
    activeDelegations: [],
    availableDocTypes: [],
    transactionContext: {
      kycCaptured: true,
      isDirectSaleDeed: false,
      projectAllowsDirectSaleDeed: false,
    },
    now: NOW,
  });
  assert.equal(noCcf.ok, false);
  assert.equal(noCcf.errorCode, 'VALIDATION_FAILED');

  const noKyc = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_DRAFT',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SUBMIT',
    actorUserId: 'u-crm',
    actorRoles: ['CRM'],
    activeDelegations: [],
    availableDocTypes: ['CCF'],
    transactionContext: {
      kycCaptured: false,
      isDirectSaleDeed: false,
      projectAllowsDirectSaleDeed: false,
    },
    now: NOW,
  });
  assert.equal(noKyc.ok, false);
  assert.equal(noKyc.errorCode, 'VALIDATION_FAILED');

  const ok = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_DRAFT',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SUBMIT',
    actorUserId: 'u-crm',
    actorRoles: ['CRM'],
    activeDelegations: [],
    availableDocTypes: ['CCF'],
    transactionContext: {
      kycCaptured: true,
      isDirectSaleDeed: false,
      projectAllowsDirectSaleDeed: false,
    },
    now: NOW,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.nextStageCode, 'ALLOC_CSO_APPROVAL');
});

test('Direct Sale Deed requires project flag and mandatory remark (§26, §109)', () => {
  const missingRemark = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_DRAFT',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SUBMIT',
    actorUserId: 'u-crm',
    actorRoles: ['CRM'],
    activeDelegations: [],
    availableDocTypes: ['CCF'],
    transactionContext: {
      kycCaptured: true,
      isDirectSaleDeed: true,
      directSaleDeedRemark: '   ',
      projectAllowsDirectSaleDeed: true,
    },
    now: NOW,
  });
  assert.equal(missingRemark.ok, false);

  const projectDisabled = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_DRAFT',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SUBMIT',
    actorUserId: 'u-crm',
    actorRoles: ['CRM'],
    activeDelegations: [],
    availableDocTypes: ['CCF'],
    transactionContext: {
      kycCaptured: true,
      isDirectSaleDeed: true,
      directSaleDeedRemark: 'BU received',
      projectAllowsDirectSaleDeed: false,
    },
    now: NOW,
  });
  assert.equal(projectDisabled.ok, false);
});

test('Reject action is forbidden at every single stage (§70, §109)', () => {
  for (const def of Object.values(WORKFLOW_DEFINITIONS)) {
    for (const stage of def.stages) {
      if (stage.isTerminal) continue;
      const res = evaluateTransition({
        workflowType: def.type,
        workflowStatus: 'ACTIVE',
        currentStageCode: stage.code,
        currentVersion: 1,
        expectedVersion: 1,
        actionCode: 'REJECT',
        remark: 'Trying to reject',
        actorUserId: 'u-admin',
        actorRoles: ['SUPER_ADMIN', 'MANAGEMENT', 'CSO', 'CFO', 'CRM', 'LEGAL_MANAGER'],
        activeDelegations: [],
        availableDocTypes: [],
        now: NOW,
      });
      assert.equal(res.ok, false, `Expected REJECT to fail at ${stage.code}`);
      assert.equal(res.errorCode, 'REJECT_NOT_ALLOWED');
    }
  }
});

test('Stage-bypass attempts are blocked at every single stage (§96, §109)', () => {
  for (const def of Object.values(WORKFLOW_DEFINITIONS)) {
    const terminal = def.stages[def.stages.length - 1];
    for (const stage of def.stages) {
      if (stage.isTerminal) continue;
      const res = evaluateTransition({
        workflowType: def.type,
        workflowStatus: 'ACTIVE',
        currentStageCode: stage.code,
        currentVersion: 2,
        expectedVersion: 2,
        actionCode: stage.forwardActionCode ?? 'COMPLETE',
        requestedNextStage: terminal.code,
        actorUserId: 'u-1',
        actorRoles: [stage.nominalRole],
        activeDelegations: [],
        availableDocTypes: stage.requiredDocTypes,
        now: NOW,
      });
      assert.equal(res.ok, false, `Stage bypass should be blocked at ${stage.code}`);
      assert.equal(res.errorCode, 'STAGE_BYPASS_FORBIDDEN');
    }
  }
});

test('Every Send Back requires a mandatory remark and valid target (§24, §25, §109)', () => {
  const noRemark = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_CSO_APPROVAL',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SEND_BACK',
    sendBackTarget: 'ALLOC_DRAFT',
    remark: '',
    actorUserId: 'u-cso',
    actorRoles: ['CSO'],
    activeDelegations: [],
    availableDocTypes: [],
    now: NOW,
  });
  assert.equal(noRemark.ok, false);
  assert.equal(noRemark.errorCode, 'VALIDATION_FAILED');

  const badTarget = evaluateTransition({
    workflowType: 'ATS',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ATS_LEGAL_VERIFICATION',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SEND_BACK',
    sendBackTarget: 'ATS_COMPLETED',
    remark: 'Trying to abuse send back to jump ahead',
    actorUserId: 'u-lm',
    actorRoles: ['LEGAL_MANAGER'],
    activeDelegations: [],
    availableDocTypes: [],
    now: NOW,
  });
  assert.equal(badTarget.ok, false);
  assert.equal(badTarget.errorCode, 'STAGE_BYPASS_FORBIDDEN');

  const valid = evaluateTransition({
    workflowType: 'ATS',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ATS_LEGAL_VERIFICATION',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SEND_BACK',
    sendBackTarget: 'ATS_LEGAL_PREP_GARVI',
    remark: 'Garvi ref mismatch',
    actorUserId: 'u-lm',
    actorRoles: ['LEGAL_MANAGER'],
    activeDelegations: [],
    availableDocTypes: [],
    now: NOW,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.nextStageCode, 'ATS_LEGAL_PREP_GARVI');
});

test('Three separate Management approvals have distinct gate codes (§22, §109)', () => {
  const allocGate = WORKFLOW_DEFINITIONS.ALLOCATION.stages.find((s) => s.code === 'ALLOC_MGMT_APPROVAL')?.approvalGateCode;
  const atsGate = WORKFLOW_DEFINITIONS.ATS.stages.find((s) => s.code === 'ATS_MGMT_APPROVAL')?.approvalGateCode;
  const sdGate = WORKFLOW_DEFINITIONS.SALE_DEED.stages.find((s) => s.code === 'SD_MGMT_APPROVAL')?.approvalGateCode;
  assert.equal(new Set([allocGate, atsGate, sdGate]).size, 3);
  assert.equal(allocGate, 'ALLOC_MGMT');
  assert.equal(atsGate, 'ATS_MGMT');
  assert.equal(sdGate, 'SD_MGMT');
});

test('CRM and CFO can act as Legal Manager without delegation and log acting role (§66, §109)', () => {
  for (const actingRole of ['CRM', 'CFO'] as RoleCode[]) {
    const res = evaluateTransition({
      workflowType: 'ATS',
      workflowStatus: 'ACTIVE',
      currentStageCode: 'ATS_LEGAL_VERIFICATION',
      currentVersion: 1,
      expectedVersion: 1,
      actionCode: 'APPROVE',
      actorUserId: `u-${actingRole}`,
      actorRoles: [actingRole],
      activeDelegations: [],
      availableDocTypes: [],
      now: NOW,
    });
    assert.equal(res.ok, true);
    assert.equal(res.effectiveNominalRole, 'LEGAL_MANAGER');
    assert.equal(res.actualRole, actingRole);
    assert.equal(res.isActingRole, true);
  }
});

test('Delegation transfers Legal Executive task strictly within allowed matrix (§63–65, §109)', () => {
  assert.equal(canDelegateRole('LEGAL_EXECUTIVE', 'CRM'), true);
  assert.equal(canDelegateRole('LEGAL_EXECUTIVE', 'LEGAL_MANAGER'), true);
  assert.equal(canDelegateRole('LEGAL_EXECUTIVE', 'ADMIN_EXECUTIVE'), false);
  assert.equal(canDelegateRole('CFO', 'MANAGEMENT'), true);

  const delegated = evaluateTransition({
    workflowType: 'ATS',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ATS_LEGAL_PREP_GARVI',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'COMPLETE',
    actorUserId: 'u-crm-acting',
    actorRoles: ['CRM'],
    activeDelegations: [
      {
        id: 'del-1',
        originalUserId: 'u-legal-exec',
        actingUserId: 'u-crm-acting',
        nominalRoleCode: 'LEGAL_EXECUTIVE',
        delegatedRoleCode: 'CRM',
        startAt: new Date('2026-12-20T00:00:00Z'),
        endAt: new Date('2026-12-30T00:00:00Z'),
        isActive: true,
      },
    ],
    availableDocTypes: [],
    stageData: { garviReferenceNumber: 'GRV-2026-1098' },
    now: NOW,
  });
  assert.equal(delegated.ok, true);
  assert.equal(delegated.delegationId, 'del-1');
  assert.equal(delegated.isActingRole, true);
});

test('Admin cannot complete scan without Sales Close Confirmation (§40, §109)', () => {
  const res = evaluateTransition({
    workflowType: 'ATS',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ATS_ADMIN_SCAN',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'COMPLETE',
    actorUserId: 'u-admin-exec',
    actorRoles: ['ADMIN_EXECUTIVE'],
    activeDelegations: [],
    availableDocTypes: ['REGISTERED_ATS_SCAN'],
    stageData: { scanCompleted: true, accountsCopyGiven: true, salesCloseConfirmed: false },
    now: NOW,
  });
  assert.equal(res.ok, false);
  assert.match(res.message ?? '', /Sales Close Confirmation/);
});

test('Handover cannot close without receiving copy (§42, §57, §109)', () => {
  const res = evaluateTransition({
    workflowType: 'SALE_DEED',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'SD_CUSTOMER_HANDOVER',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'COMPLETE',
    actorUserId: 'u-crm-exec',
    actorRoles: ['CRM_EXECUTIVE'],
    activeDelegations: [],
    availableDocTypes: [],
    stageData: { handoverDate: '2026-12-25' },
    now: NOW,
  });
  assert.equal(res.ok, false);
  assert.match(res.message ?? '', /SD_HANDOVER_COPY/);
});

test('Management Skip Exception only works on Index II / Certified Copy with remark (§54)', () => {
  const blockedOtherStage = evaluateTransition({
    workflowType: 'SALE_DEED',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'SD_CFO_RECEIPT_CHECK',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SKIP_BY_EXCEPTION',
    remark: 'Skip CFO',
    actorUserId: 'u-mgmt',
    actorRoles: ['MANAGEMENT'],
    activeDelegations: [],
    availableDocTypes: [],
    now: NOW,
  });
  assert.equal(blockedOtherStage.ok, false);
  assert.equal(blockedOtherStage.errorCode, 'STAGE_BYPASS_FORBIDDEN');

  const okIndex = evaluateTransition({
    workflowType: 'SALE_DEED',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'SD_INDEX2_CERTIFIED_COPY',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SKIP_BY_EXCEPTION',
    remark: 'Portal downtime — download deferred per Mgmt approval',
    actorUserId: 'u-mgmt',
    actorRoles: ['MANAGEMENT'],
    activeDelegations: [],
    availableDocTypes: [],
    now: NOW,
  });
  assert.equal(okIndex.ok, true);
  assert.equal(okIndex.nextStageCode, 'SD_ADMIN_SCAN');
});

test('Financial Exception keeps overall transaction Attention Required until closed (§50, §103, §109)', () => {
  const openEx = deriveStatuses({
    isCancelled: false,
    isSuperseded: false,
    allocationStatus: 'COMPLETED',
    atsStatus: 'SKIPPED_NOT_APPLICABLE',
    sdStatus: 'COMPLETED',
    sdStage: 'SD_COMPLETED',
    openFinancialExceptions: 2,
    cfoCheckCompleted: true,
    anyDocScanCompleted: true,
    sdScanVerified: true,
    sdHandoverCompleted: true,
  });
  assert.equal(openEx.dims.workflowStatus, 'Sale Deed: Completed');
  assert.equal(openEx.dims.financialComplianceStatus, '2 Pending');
  assert.equal(openEx.dims.overallStatus, 'Attention Required');
  assert.equal(openEx.unitStatus, 'FINANCIAL_EXCEPTION');

  const closedEx = deriveStatuses({
    isCancelled: false,
    isSuperseded: false,
    allocationStatus: 'COMPLETED',
    atsStatus: 'SKIPPED_NOT_APPLICABLE',
    sdStatus: 'COMPLETED',
    sdStage: 'SD_COMPLETED',
    openFinancialExceptions: 0,
    cfoCheckCompleted: true,
    anyDocScanCompleted: true,
    sdScanVerified: true,
    sdHandoverCompleted: true,
  });
  assert.equal(closedEx.dims.financialComplianceStatus, 'Complete');
  assert.equal(closedEx.dims.overallStatus, 'Closed');
  assert.equal(closedEx.unitStatus, 'COMPLETED');
});

test('Booked By normalization prevents case/punctuation duplicates (§11)', () => {
  assert.equal(normalizeBookedByName('Rajesh Kaurani'), normalizeBookedByName('RAJESH KAURANI'));
  assert.equal(normalizeBookedByName('Rajesh Kaurani.'), normalizeBookedByName('  rajesh   kaurani  '));
});

test('Drive versioned filenames are immutable and deterministic (§74)', () => {
  const fn1 = buildVersionedFilename({
    projectCode: 'PRJ01',
    unitNumber: 'A-101',
    txCode: 'TXN-2026-0001',
    docType: 'REGISTERED_ATS_SCAN',
    versionNo: 1,
    originalFilename: 'ATS Scan Final.PDF',
    now: NOW,
  });
  const fn2 = buildVersionedFilename({
    projectCode: 'PRJ01',
    unitNumber: 'A-101',
    txCode: 'TXN-2026-0001',
    docType: 'REGISTERED_ATS_SCAN',
    versionNo: 2,
    originalFilename: 'ATS Scan Corrected.pdf',
    now: NOW,
  });
  assert.equal(fn1, 'PRJ01_A-101_TXN-2026-0001_REGISTERED_ATS_SCAN_v01_20261225_100000.pdf');
  assert.equal(fn2, 'PRJ01_A-101_TXN-2026-0001_REGISTERED_ATS_SCAN_v02_20261225_100000.pdf');
});

test('Only Super Admin, Admin Executive, and Super-Admin-designated roles can edit workflows', () => {
  assert.equal(canEditWorkflowFlows(['SUPER_ADMIN'], true, []), true);
  assert.equal(canEditWorkflowFlows(['ADMIN_EXECUTIVE'], false, []), true);
  assert.equal(canEditWorkflowFlows(['CRM'], false, []), false);
  assert.equal(canEditWorkflowFlows(['LEGAL_MANAGER'], false, ['LEGAL_MANAGER', 'CSO']), true);
  assert.equal(canEditWorkflowFlows(['CSO'], false, ['LEGAL_MANAGER']), false);
});

test('Flow validator rejects REJECT action, removed/duplicate Mgmt gates, self-loops, and unreachable terminals', () => {
  // Valid defaults across all 6 workflow types
  for (const def of Object.values(WORKFLOW_DEFINITIONS)) {
    const res = validateWorkflowFlowConfig(def.type, def.stages);
    assert.equal(res.valid, true, `Default ${def.type} should be valid: ${res.errors.join('; ')}`);
  }

  // Block REJECT action (§70)
  const withReject = WORKFLOW_DEFINITIONS.ALLOCATION.stages.map((s) =>
    s.code === 'ALLOC_CSO_APPROVAL' ? { ...s, forwardActionCode: 'REJECT' as any } : s
  );
  assert.equal(validateWorkflowFlowConfig('ALLOCATION', withReject).valid, false);

  // Block removing mandatory Management approval gate (§22)
  const missingMgmtGate = WORKFLOW_DEFINITIONS.ATS.stages
    .filter((s) => s.approvalGateCode !== 'ATS_MGMT')
    .map((s) => (s.nextStageOnForward === 'ATS_MGMT_APPROVAL' ? { ...s, nextStageOnForward: 'ATS_CUSTOMER_EMAIL_APPROVAL' } : s));
  assert.equal(validateWorkflowFlowConfig('ATS', missingMgmtGate).valid, false);

  // Block reassigning mandatory gate away from MANAGEMENT
  const wrongRoleGate = WORKFLOW_DEFINITIONS.SALE_DEED.stages.map((s) =>
    s.approvalGateCode === 'SD_MGMT' ? { ...s, nominalRole: 'CRM' as RoleCode } : s
  );
  assert.equal(validateWorkflowFlowConfig('SALE_DEED', wrongRoleGate).valid, false);

  // Block self-loop
  const selfLoop = WORKFLOW_DEFINITIONS.ALLOCATION.stages.map((s) =>
    s.code === 'ALLOC_CSO_APPROVAL' ? { ...s, nextStageOnForward: 'ALLOC_CSO_APPROVAL' } : s
  );
  assert.equal(validateWorkflowFlowConfig('ALLOCATION', selfLoop).valid, false);

  // Block unreachable terminal stage
  const unreachable = WORKFLOW_DEFINITIONS.ALLOCATION.stages.map((s) =>
    s.code === 'ALLOC_MGMT_APPROVAL' ? { ...s, nextStageOnForward: 'ALLOC_CSO_APPROVAL' } : s
  );
  assert.equal(validateWorkflowFlowConfig('ALLOCATION', unreachable).valid, false);
});

test('evaluateTransition executes custom live workflow overrides seamlessly', () => {
  const customAlloc = [
    {
      ...WORKFLOW_DEFINITIONS.ALLOCATION.stages[0],
      nextStageOnForward: 'ALLOC_CUSTOM_QA',
    },
    {
      code: 'ALLOC_CUSTOM_QA',
      name: 'Pre-CSO Quality Check',
      sequenceOrder: 2,
      nominalRole: 'CRM_EXECUTIVE' as RoleCode,
      standingActingRoles: [] as RoleCode[],
      allowDelegation: false,
      delegationTargets: [] as RoleCode[],
      requiredDocTypes: [],
      forwardActionCode: 'APPROVE' as const,
      nextStageOnForward: 'ALLOC_CSO_APPROVAL',
      sendBackTargets: ['ALLOC_DRAFT'],
      actionLabel: 'Approve QA',
    },
    WORKFLOW_DEFINITIONS.ALLOCATION.stages[1],
    WORKFLOW_DEFINITIONS.ALLOCATION.stages[2],
    WORKFLOW_DEFINITIONS.ALLOCATION.stages[3],
  ];
  assert.equal(validateWorkflowFlowConfig('ALLOCATION', customAlloc).valid, true);

  const customDefinitions = { ALLOCATION: customAlloc };

  // Submitting draft moves to custom QA stage instead of CSO directly
  const step1 = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_DRAFT',
    currentVersion: 1,
    expectedVersion: 1,
    actionCode: 'SUBMIT',
    actorUserId: 'u-crm',
    actorRoles: ['CRM'],
    activeDelegations: [],
    availableDocTypes: ['CCF'],
    transactionContext: {
      kycCaptured: true,
      isDirectSaleDeed: false,
      projectAllowsDirectSaleDeed: false,
    },
    customDefinitions,
    now: NOW,
  });
  assert.equal(step1.ok, true);
  assert.equal(step1.nextStageCode, 'ALLOC_CUSTOM_QA');

  // Wrong role blocked at custom QA stage
  const wrongRole = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_CUSTOM_QA',
    currentVersion: 2,
    expectedVersion: 2,
    actionCode: 'APPROVE',
    actorUserId: 'u-crm',
    actorRoles: ['CRM'],
    activeDelegations: [],
    availableDocTypes: [],
    customDefinitions,
    now: NOW,
  });
  assert.equal(wrongRole.ok, false);
  assert.equal(wrongRole.errorCode, 'FORBIDDEN_ROLE');

  // CRM_EXECUTIVE approves custom QA stage -> advances to CSO
  const step2 = evaluateTransition({
    workflowType: 'ALLOCATION',
    workflowStatus: 'ACTIVE',
    currentStageCode: 'ALLOC_CUSTOM_QA',
    currentVersion: 2,
    expectedVersion: 2,
    actionCode: 'APPROVE',
    actorUserId: 'u-crm-exec',
    actorRoles: ['CRM_EXECUTIVE'],
    activeDelegations: [],
    availableDocTypes: [],
    customDefinitions,
    now: NOW,
  });
  assert.equal(step2.ok, true);
  assert.equal(step2.nextStageCode, 'ALLOC_CSO_APPROVAL');
});
