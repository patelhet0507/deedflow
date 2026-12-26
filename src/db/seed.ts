// Idempotent seed script for DeedFlow (Spec v1.2)
// Never hard-codes employee names into workflow rules (§5); role titles drive the workflow.
// Sample users are seeded solely as directory records so all 9 role queues and dashboards display real relational data.

import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  bookedByMaster,
  bookingSources,
  comments,
  documents,
  documentVersions,
  exceptionOverrides,
  financialChangeLogs,
  financialExceptions,
  financialVerifications,
  loanCheques,
  paymentPlans,
  physicalCustodyLogs,
  projects,
  roles,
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
} from './schema.ts';
import { ROLE_CODES, ROLE_TITLES, SEEDED_SUPER_ADMIN_EMAIL } from '../shared/types.ts';
import { normalizeBookedByName } from '../shared/workflowEngine.ts';
import { recomputeTransactionAndUnitStatus } from './service.ts';

export async function runSeedIfEmpty() {
  // Always ensure system roles and default settings exist in parallel (batched single insert)
  const [, , [saRole], [existingSa], existingTx] = await Promise.all([
    db
      .insert(roles)
      .values(ROLE_CODES.map((code) => ({ code, title: ROLE_TITLES[code], isSystem: true, isActive: true })))
      .onConflictDoNothing({ target: roles.code }),
    db
      .insert(systemSettings)
      .values({
        key: 'workflow_config',
        valueJson: {
          sroEntryRole: 'LEGAL_EXECUTIVE',
          timezone: 'Asia/Kolkata',
          dailyReportTime: '10:00',
          driveRootFolderId: 'drive-root-deedflow-org',
          simulateDriveFailure: false,
          simulateEmailFailure: false,
        },
      })
      .onConflictDoNothing({ target: systemSettings.key }),
    db.select({ id: roles.id }).from(roles).where(eq(roles.code, 'SUPER_ADMIN')).limit(1),
    db.select({ id: users.id }).from(users).where(eq(users.email, SEEDED_SUPER_ADMIN_EMAIL)).limit(1),
    db.select({ id: transactions.id }).from(transactions).limit(1),
  ]);

  // Always ensure ONLY patelhet.0507@gmail.com is seeded as SUPER_ADMIN
  const resolvedSaRole =
    saRole ?? (await db.select({ id: roles.id }).from(roles).where(eq(roles.code, 'SUPER_ADMIN')).limit(1))[0];
  if (resolvedSaRole) {
    const saUserId =
      existingSa?.id ??
      (
        await db
          .insert(users)
          .values({
            firebaseUid: `pending-super-admin-${SEEDED_SUPER_ADMIN_EMAIL}`,
            name: 'Super Admin',
            email: SEEDED_SUPER_ADMIN_EMAIL,
            isActive: true,
          })
          .onConflictDoNothing()
          .returning({ id: users.id })
      )[0]?.id;
    if (saUserId) {
      await db
        .insert(userRoles)
        .values({ userId: saUserId, roleId: resolvedSaRole.id, isPrimary: true, isActive: true })
        .onConflictDoNothing();
    }
  }

  // Skip demo records if transactions already seeded
  if (existingTx.length > 0) {
    return;
  }

  const allRoles = await db.select().from(roles);
  const roleMap = new Map(allRoles.map((r) => [r.code, r.id]));

  // Directory users for the 9 initial roles (actual employees mapped separately from workflow role titles)
  const seedUsers = [
    { uid: 'seed-crm-1', name: 'Ananya Deshmukh', email: 'crm.desk1@deedflow.example', role: 'CRM' },
    { uid: 'seed-crm-2', name: 'Karan Shah', email: 'crm.desk2@deedflow.example', role: 'CRM' },
    { uid: 'seed-crm-exec', name: 'Meera Joshi', email: 'crm.exec@deedflow.example', role: 'CRM_EXECUTIVE' },
    { uid: 'seed-cso', name: 'Vikramaditya Rao', email: 'cso@deedflow.example', role: 'CSO' },
    { uid: 'seed-mgmt', name: 'Siddharth Mehta', email: 'management@deedflow.example', role: 'MANAGEMENT' },
    { uid: 'seed-legal-exec', name: 'Rohan Kulkarni', email: 'legal.exec@deedflow.example', role: 'LEGAL_EXECUTIVE' },
    { uid: 'seed-legal-mgr', name: 'Neha Parikh', email: 'legal.manager@deedflow.example', role: 'LEGAL_MANAGER' },
    { uid: 'seed-cfo', name: 'Arvind Iyer', email: 'cfo@deedflow.example', role: 'CFO' },
    { uid: 'seed-admin-exec', name: 'Pooja Nair', email: 'admin.exec@deedflow.example', role: 'ADMIN_EXECUTIVE' },
  ];

  const userMap = new Map<string, string>();
  for (const su of seedUsers) {
    const [u] = await db
      .insert(users)
      .values({ firebaseUid: su.uid, name: su.name, email: su.email, isActive: true })
      .onConflictDoNothing()
      .returning();
    const userId = u?.id ?? (await db.select().from(users).where(eq(users.firebaseUid, su.uid)))[0].id;
    userMap.set(su.uid, userId);
    const roleId = roleMap.get(su.role);
    if (roleId) {
      await db
        .insert(userRoles)
        .values({ userId, roleId, isPrimary: true, isActive: true })
        .onConflictDoNothing();
    }
  }

  const uCrm1 = userMap.get('seed-crm-1')!;
  const uCrm2 = userMap.get('seed-crm-2')!;
  const uCrmExec = userMap.get('seed-crm-exec')!;
  const uCso = userMap.get('seed-cso')!;
  const uMgmt = userMap.get('seed-mgmt')!;
  const uLegalExec = userMap.get('seed-legal-exec')!;
  const uLegalMgr = userMap.get('seed-legal-mgr')!;
  const uCfo = userMap.get('seed-cfo')!;
  const uAdminExec = userMap.get('seed-admin-exec')!;

  // Masters: Booking Sources (§10) — idempotent
  const sourceNames = [
    { name: 'Direct', sourceType: 'Direct' },
    { name: 'Channel Partner', sourceType: 'Partner' },
    { name: 'Agent', sourceType: 'External' },
    { name: 'Employee Reference', sourceType: 'Internal' },
    { name: 'Existing Customer', sourceType: 'Referral' },
    { name: 'Other', sourceType: 'Other' },
  ];
  await db.insert(bookingSources).values(sourceNames).onConflictDoNothing();
  const srcRows = await db.select().from(bookingSources);
  const srcMap = new Map(srcRows.map((s) => [s.name, s.id]));

  // Masters: Booked By (§11 — canonical names normalized) — idempotent
  const bookedBySeed = [
    { canonicalName: 'Rajesh Kaurani', classification: 'CHANNEL_PARTNER' },
    { canonicalName: 'Sandeep Verma', classification: 'AGENT' },
    { canonicalName: 'Kavita Patel', classification: 'EMPLOYEE' },
    { canonicalName: 'Horizon Realty LLP', classification: 'CHANNEL_PARTNER' },
    { canonicalName: 'Direct Sales Desk', classification: 'EMPLOYEE' },
  ].map((b) => ({ ...b, normalizedName: normalizeBookedByName(b.canonicalName) }));
  await db.insert(bookedByMaster).values(bookedBySeed).onConflictDoNothing();
  const bbRows = await db.select().from(bookedByMaster);
  const bbMap = new Map(bbRows.map((b) => [b.canonicalName, b.id]));

  // Masters: Payment Plans (§13) — idempotent
  const planSeed = [
    { name: 'Construction Linked Plan (CLP)', description: 'Milestone-based demand tied to tower construction progress.' },
    { name: 'Down Payment Plan', description: 'Upfront payment with scheduled rebate terms.' },
    { name: 'Time Linked Plan', description: 'Fixed calendar installment schedule.' },
    { name: 'Custom Plan', description: 'Special arrangement documented in booking remark.' },
  ];
  await db.insert(paymentPlans).values(planSeed).onConflictDoNothing();
  const planRows = await db.select().from(paymentPlans);
  const planMap = new Map(planRows.map((p) => [p.name, p.id]));

  // Projects (§7) — idempotent
  await db
    .insert(projects)
    .values([
      {
        name: 'Skyline Heights',
        code: 'SKH',
        reraNumber: 'PR/GJ/AHMEDABAD/2024/00142',
        projectStatus: 'BU Received',
        startDate: '2022-03-15',
        buCompletionDate: '2025-11-30',
        directSaleDeedApplicable: true,
        driveFolderId: 'drive-folder-skh',
        isActive: true,
      },
      {
        name: 'Meridian Gardens',
        code: 'MRG',
        reraNumber: 'PR/GJ/AHMEDABAD/2025/00389',
        projectStatus: 'Under Construction',
        startDate: '2024-01-10',
        buCompletionDate: '2027-06-30',
        directSaleDeedApplicable: false,
        driveFolderId: 'drive-folder-mrg',
        isActive: true,
      },
      {
        name: 'Solstice Corporate Park',
        code: 'SCP',
        reraNumber: 'PR/GJ/GANDHINAGAR/2024/00271',
        projectStatus: 'BU Received',
        startDate: '2023-05-01',
        buCompletionDate: '2026-08-20',
        directSaleDeedApplicable: true,
        driveFolderId: 'drive-folder-scp',
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  const allProjRows = await db.select().from(projects);
  const projByCode = new Map(allProjRows.map((p) => [p.code, p]));
  const projSkyline = projByCode.get('SKH')!;
  const projMeridian = projByCode.get('MRG')!;
  const projSolstice = projByCode.get('SCP')!;

  // Units (§8) — idempotent
  await db
    .insert(units)
    .values([
      { projectId: projSkyline.id, unitNumber: 'A-101', unitType: '3 BHK', areaSqft: '1850.00' },
      { projectId: projSkyline.id, unitNumber: 'A-102', unitType: '3 BHK', areaSqft: '1850.00' },
      { projectId: projSkyline.id, unitNumber: 'A-204', unitType: '4 BHK', areaSqft: '2420.00' },
      { projectId: projSkyline.id, unitNumber: 'B-301', unitType: '3 BHK', areaSqft: '1910.00' },
      { projectId: projMeridian.id, unitNumber: 'T1-502', unitType: '3 BHK', areaSqft: '1780.00' },
      { projectId: projMeridian.id, unitNumber: 'T1-604', unitType: '2 BHK', areaSqft: '1320.00' },
      { projectId: projMeridian.id, unitNumber: 'T2-901', unitType: '4 BHK', areaSqft: '2680.00' },
      { projectId: projSolstice.id, unitNumber: 'C-401', unitType: 'Office Suite', areaSqft: '1450.00' },
      { projectId: projSolstice.id, unitNumber: 'C-402', unitType: 'Office Suite', areaSqft: '1450.00' },
    ])
    .onConflictDoNothing();

  const unitRows = await db.select().from(units);
  const unitMap = new Map(unitRows.map((u) => [`${u.projectId}:${u.unitNumber}`, u.id]));

  const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000);

  // Helper to attach dummy versioned doc metadata
  async function seedDoc(params: {
    txId: string;
    wfId: string;
    docType: string;
    filename: string;
    folder: string;
    userId: string;
    uploadedAt: Date;
  }) {
    const [doc] = await db
      .insert(documents)
      .values({ transactionId: params.txId, workflowId: params.wfId, docType: params.docType, currentVersionNo: 1 })
      .returning();
    const [ver] = await db
      .insert(documentVersions)
      .values({
        documentId: doc.id,
        transactionId: params.txId,
        versionNo: 1,
        originalFilename: params.filename,
        storedFilename: params.filename,
        storagePath: `seed://${params.filename}`,
        mimeType: 'application/pdf',
        fileSizeBytes: 248120,
        sha256Hash: 'seed-verified-checksum',
        driveFileId: `drv_${doc.id.slice(0, 8)}_v01`,
        driveFolderPath: params.folder,
        driveWebViewLink: '',
        replaceReason: 'Initial upload',
        uploadedByUserId: params.userId,
        uploadedAt: params.uploadedAt,
      })
      .returning();
    await db.update(documents).set({ currentVersionId: ver.id }).where(eq(documents.id, doc.id));
    return doc;
  }

  // ── Case 1: Direct Sale Deed — Completed w/ 2 Open Financial Exceptions (§50, §103) ──
  const [tx1] = await db
    .insert(transactions)
    .values({
      txCode: 'TXN-2026-0001',
      projectId: projSkyline.id,
      unitId: unitMap.get(`${projSkyline.id}:A-101`)!,
      assignedCrmUserId: uCrm1,
      bookingSourceId: srcMap.get('Channel Partner')!,
      bookedById: bbMap.get('Rajesh Kaurani')!,
      paymentPlanId: planMap.get('Down Payment Plan')!,
      bookingReferenceRemark: 'Direct BU-ready sale closed through Rajesh Kaurani desk.',
      clientConfirmationDate: '2026-10-05',
      onboardingDate: '2026-10-08',
      saleDeedValue: '4400000.00',
      kycCaptured: true,
      kycCapturedAt: daysAgo(70),
      kycCapturedBy: uCrm1,
      isDirectSaleDeed: true,
      directSaleDeedRemark: 'BU received for Skyline Heights — ATS skipped per policy.',
      financialLocked: true,
      financialLockedAt: daysAgo(66),
      currentPhysicalHolderType: 'CUSTOMER',
      currentPhysicalSince: daysAgo(4),
      currentPhysicalDocLabel: 'Registered Sale Deed Original',
      createdBy: uCrm1,
      createdAt: daysAgo(70),
    })
    .returning();

  await db.insert(transactionCustomers).values({
    transactionId: tx1.id,
    customerName: 'Rakesh & Sunita Agarwal',
    versionNo: 1,
    isCurrent: true,
    createdBy: uCrm1,
  });

  await db.insert(transactionFinancials).values({
    transactionId: tx1.id,
    basicAmount: '4400000.00',
    gstAmount: '44000.00',
    runningMaintenance: '50000.00',
    maintenanceDeposit: '50000.00',
    stampDuty: '215500.00',
    legalFees: '15000.00',
    pngGasCharges: '10000.00',
    tdsAmount: null,
    updatedBy: uCrm1,
  });

  const [tx1Alloc] = await db
    .insert(workflows)
    .values({
      transactionId: tx1.id,
      workflowType: 'ALLOCATION',
      status: 'COMPLETED',
      currentStageCode: 'ALLOC_COMPLETED',
      currentNominalRole: 'CRM',
      version: 4,
      lastActionSummary: 'Unit Allocation Management Approved',
      lastActorUserId: uMgmt,
      completedAt: daysAgo(66),
      startedAt: daysAgo(70),
    })
    .returning();

  await db.insert(workflows).values({
    transactionId: tx1.id,
    workflowType: 'ATS',
    status: 'SKIPPED_NOT_APPLICABLE',
    currentStageCode: 'ATS_SKIPPED',
    currentNominalRole: 'CRM',
    skipReason: 'ATS Skipped — Direct Sale Deed Case (BU Received)',
    completedAt: daysAgo(66),
    startedAt: daysAgo(66),
  });

  const [tx1Sd] = await db
    .insert(workflows)
    .values({
      transactionId: tx1.id,
      workflowType: 'SALE_DEED',
      status: 'COMPLETED',
      currentStageCode: 'SD_COMPLETED',
      currentNominalRole: 'CRM',
      version: 12,
      lastActionSummary: 'Handover completed — 2 Financial Exceptions remain OPEN',
      lastActorUserId: uCrmExec,
      completedAt: daysAgo(4),
      startedAt: daysAgo(65),
    })
    .returning();

  await seedDoc({
    txId: tx1.id, wfId: tx1Alloc.id, docType: 'CCF',
    filename: 'SKH_A-101_TXN-2026-0001_CCF_v01.pdf',
    folder: '/DeedFlow_Root/SKH_Skyline_Heights/A-101/TXN-2026-0001/Allocation',
    userId: uCrm1, uploadedAt: daysAgo(70),
  });
  await seedDoc({
    txId: tx1.id, wfId: tx1Sd.id, docType: 'REGISTERED_SD_SCAN',
    filename: 'SKH_A-101_TXN-2026-0001_REGISTERED_SD_SCAN_v01.pdf',
    folder: '/DeedFlow_Root/SKH_Skyline_Heights/A-101/TXN-2026-0001/Sale_Deed',
    userId: uAdminExec, uploadedAt: daysAgo(9),
  });
  await seedDoc({
    txId: tx1.id, wfId: tx1Sd.id, docType: 'SD_HANDOVER_COPY',
    filename: 'SKH_A-101_TXN-2026-0001_SD_HANDOVER_COPY_v01.pdf',
    folder: '/DeedFlow_Root/SKH_Skyline_Heights/A-101/TXN-2026-0001/Sale_Deed',
    userId: uCrmExec, uploadedAt: daysAgo(4),
  });

  await db.insert(financialVerifications).values([
    { transactionId: tx1.id, componentCode: 'BASIC_AMOUNT', expectedAmount: '4400000.00', receiptStatus: 'RECEIVED', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO' },
    { transactionId: tx1.id, componentCode: 'GST_AMOUNT', expectedAmount: '44000.00', receiptStatus: 'RECEIVED', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO' },
    { transactionId: tx1.id, componentCode: 'RUNNING_MAINTENANCE', expectedAmount: '50000.00', receiptStatus: 'RECEIVED', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO' },
    { transactionId: tx1.id, componentCode: 'MAINTENANCE_DEPOSIT', expectedAmount: '50000.00', receiptStatus: 'PENDING', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO', remark: 'NEFT awaited from customer' },
    { transactionId: tx1.id, componentCode: 'STAMP_DUTY', expectedAmount: '215500.00', receiptStatus: 'RECEIVED', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO' },
    { transactionId: tx1.id, componentCode: 'LEGAL_FEES', expectedAmount: '15000.00', receiptStatus: 'RECEIVED', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO' },
    { transactionId: tx1.id, componentCode: 'PNG_GAS_CHARGES', expectedAmount: '10000.00', receiptStatus: 'PENDING', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO', remark: 'Pending utility settlement' },
    { transactionId: tx1.id, componentCode: 'TDS_AMOUNT', expectedAmount: null, receiptStatus: 'NOT_APPLICABLE', verifiedByUserId: uCfo, verifiedNominalRole: 'CFO', verifiedActualRole: 'CFO', remark: 'Below ₹50L threshold' },
  ]);

  await db.insert(financialExceptions).values([
    { transactionId: tx1.id, workflowId: tx1Sd.id, componentCode: 'MAINTENANCE_DEPOSIT', pendingAmount: '50000.00', status: 'OPEN', createdBy: uCfo, createdAt: daysAgo(28) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, componentCode: 'PNG_GAS_CHARGES', pendingAmount: '10000.00', status: 'OPEN', createdBy: uCfo, createdAt: daysAgo(28) },
  ]);

  await db.insert(loanCheques).values({
    transactionId: tx1.id,
    isAvailable: true,
    chequeDate: '2026-10-20',
    bankName: 'HDFC Bank',
    chequeNumber: '449812',
    amount: '3200000.00',
    remark: 'Disbursed home loan cheque received directly by Accounts.',
    recordedBy: uCfo,
  });

  await db.insert(workflowStageData).values([
    { workflowId: tx1Sd.id, stageCode: 'SD_LEGAL_PREP_GARVI', dataJson: { garviReferenceNumber: 'GRV-SKH-2026-0811' }, updatedBy: uLegalExec },
    { workflowId: tx1Sd.id, stageCode: 'SD_SRO_REGISTRATION', dataJson: { sroName: 'Ahmedabad-4 (Paldi)', registrationNumber: 'DOC-2026-11824', registrationDate: '2026-11-28', executionDate: '2026-11-25' }, updatedBy: uLegalExec },
    { workflowId: tx1Sd.id, stageCode: 'SD_ADMIN_SCAN', dataJson: { scanCompleted: true, accountsCopyGiven: true, salesCloseConfirmed: true }, updatedBy: uAdminExec },
    { workflowId: tx1Sd.id, stageCode: 'SD_SCAN_CHECK', dataJson: { scanVerified: true }, updatedBy: uCrmExec },
    { workflowId: tx1Sd.id, stageCode: 'SD_CUSTOMER_HANDOVER', dataJson: { handoverDate: '2026-12-21' }, updatedBy: uCrmExec },
  ]);

  await db.insert(workflowApprovals).values([
    { transactionId: tx1.id, workflowId: tx1Alloc.id, approvalGateCode: 'ALLOC_CSO', decision: 'APPROVED', nominalRoleCode: 'CSO', actualRoleCode: 'CSO', actualUserId: uCso, decidedAt: daysAgo(68) },
    { transactionId: tx1.id, workflowId: tx1Alloc.id, approvalGateCode: 'ALLOC_MGMT', decision: 'APPROVED', nominalRoleCode: 'MANAGEMENT', actualRoleCode: 'MANAGEMENT', actualUserId: uMgmt, decidedAt: daysAgo(66) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, approvalGateCode: 'SD_MGMT', decision: 'APPROVED', nominalRoleCode: 'MANAGEMENT', actualRoleCode: 'MANAGEMENT', actualUserId: uMgmt, decidedAt: daysAgo(60) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, approvalGateCode: 'SD_LEGAL_VERIFY', decision: 'APPROVED', nominalRoleCode: 'LEGAL_MANAGER', actualRoleCode: 'LEGAL_MANAGER', actualUserId: uLegalMgr, decidedAt: daysAgo(35) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, approvalGateCode: 'SD_LEGAL_FINAL', decision: 'APPROVED', nominalRoleCode: 'LEGAL_MANAGER', actualRoleCode: 'CRM', actualUserId: uCrm1, isActingRole: true, remark: 'Acting for Legal Manager per §66 (Mixed Legal Verification).', decidedAt: daysAgo(18) },
  ]);

  await db.insert(exceptionOverrides).values({
    transactionId: tx1.id,
    workflowId: tx1Sd.id,
    stageCode: 'SD_INDEX2_CERTIFIED_COPY',
    exceptionCode: 'SKIP_INDEX_II_CERTIFIED_COPY',
    grantedByRole: 'MANAGEMENT',
    grantedByUserId: uMgmt,
    reason: 'e-Garvi portal maintenance window — download deferred until after scan.',
    grantedAt: daysAgo(10),
  });

  await db.insert(physicalCustodyLogs).values([
    { transactionId: tx1.id, workflowId: tx1Sd.id, documentLabel: 'Sale Deed Draft Packet', fromHolderType: 'LEGAL_EXECUTIVE', toHolderType: 'CRM', remark: 'Handed over for customer signature.', recordedByUserId: uLegalExec, movedAt: daysAgo(25) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, documentLabel: 'Signed Sale Deed Original', fromHolderType: 'CRM', toHolderType: 'LEGAL_MANAGER', remark: 'Submitted for final verification.', recordedByUserId: uCrm1, movedAt: daysAgo(20) },
    { transactionId: tx1.id, workflowId: tx1Sd.id, documentLabel: 'Registered Sale Deed Original', fromHolderType: 'ADMIN_EXECUTIVE', toHolderType: 'CUSTOMER', remark: 'Delivered with receiving copy.', recordedByUserId: uCrmExec, movedAt: daysAgo(4) },
  ]);

  await db.insert(workflowActions).values([
    { workflowId: tx1Alloc.id, transactionId: tx1.id, actionCode: 'APPROVE', fromStageCode: 'ALLOC_MGMT_APPROVAL', toStageCode: 'ALLOC_COMPLETED', nominalRoleCode: 'MANAGEMENT', actualRoleCode: 'MANAGEMENT', actualUserId: uMgmt, remark: 'Direct SD confirmed — financials locked.', createdAt: daysAgo(66) },
    { workflowId: tx1Sd.id, transactionId: tx1.id, actionCode: 'APPROVE', fromStageCode: 'SD_LEGAL_FINAL_VERIFICATION', toStageCode: 'SD_SRO_REGISTRATION', nominalRoleCode: 'LEGAL_MANAGER', actualRoleCode: 'CRM', actualUserId: uCrm1, isActingRole: true, remark: 'Acting for part-time Legal Manager (Mixed Legal Verification).', createdAt: daysAgo(18) },
    { workflowId: tx1Sd.id, transactionId: tx1.id, actionCode: 'COMPLETE', fromStageCode: 'SD_ADMIN_SCAN', toStageCode: 'SD_SCAN_CHECK', nominalRoleCode: 'ADMIN_EXECUTIVE', actualRoleCode: 'ADMIN_EXECUTIVE', actualUserId: uAdminExec, remark: 'Scanned, Accounts copy handed over, Sales Close confirmed.', createdAt: daysAgo(9) },
  ]);

  await db.insert(auditLogs).values([
    { entityType: 'WORKFLOW', entityId: tx1Sd.id, transactionId: tx1.id, action: 'LEGAL_MANAGER_ACTING_APPROVAL', actorUserId: uCrm1, actualRoleCode: 'CRM', nominalRoleCode: 'LEGAL_MANAGER', isActingRole: true, previousStage: 'SD_LEGAL_FINAL_VERIFICATION', newStage: 'SD_SRO_REGISTRATION', remark: 'Mixed Legal Verification completed by CRM acting as Legal Manager.', createdAt: daysAgo(18) },
    { entityType: 'EXCEPTION', entityId: tx1Sd.id, transactionId: tx1.id, action: 'SKIP_INDEX_II_CERTIFIED_COPY', actorUserId: uMgmt, actualRoleCode: 'MANAGEMENT', nominalRoleCode: 'MANAGEMENT', previousStage: 'SD_INDEX2_CERTIFIED_COPY', newStage: 'SD_ADMIN_SCAN', remark: 'Portal downtime — download deferred.', createdAt: daysAgo(10) },
  ]);

  await db.insert(comments).values({
    transactionId: tx1.id,
    workflowId: tx1Sd.id,
    body: '@CFO Please follow up on Maintenance Deposit (₹50,000) and PNG Gas (₹10,000) receipts so we can close this file.',
    authorUserId: uMgmt,
    createdAt: daysAgo(2),
  });

  await recomputeTransactionAndUnitStatus(tx1.id);

  // ── Case 2: Normal ATS Flow — Pending Legal Manager Verification (with prior Send Back) ──
  const [tx2] = await db
    .insert(transactions)
    .values({
      txCode: 'TXN-2026-0002',
      projectId: projMeridian.id,
      unitId: unitMap.get(`${projMeridian.id}:T1-502`)!,
      assignedCrmUserId: uCrm1,
      bookingSourceId: srcMap.get('Agent')!,
      bookedById: bbMap.get('Sandeep Verma')!,
      paymentPlanId: planMap.get('Construction Linked Plan (CLP)')!,
      bookingReferenceRemark: 'Confirmation received through Sandeep Verma referral desk.',
      clientConfirmationDate: '2026-11-12',
      onboardingDate: '2026-11-15',
      saleDeedValue: '6850000.00',
      kycCaptured: true,
      kycCapturedAt: daysAgo(40),
      kycCapturedBy: uCrm1,
      isDirectSaleDeed: false,
      financialLocked: true,
      financialLockedAt: daysAgo(35),
      currentPhysicalHolderType: 'CRM',
      currentPhysicalSince: daysAgo(6),
      currentPhysicalDocLabel: 'Printed ATS Draft',
      createdBy: uCrm1,
      createdAt: daysAgo(40),
    })
    .returning();

  await db.insert(transactionCustomers).values({
    transactionId: tx2.id, customerName: 'Devansh & Priya Kapoor', versionNo: 1, isCurrent: true, createdBy: uCrm1,
  });

  await db.insert(transactionFinancials).values({
    transactionId: tx2.id,
    basicAmount: '6850000.00', gstAmount: '342500.00', runningMaintenance: '65000.00',
    maintenanceDeposit: '75000.00', stampDuty: '335650.00', legalFees: '18000.00',
    pngGasCharges: '12000.00', tdsAmount: '68500.00', updatedBy: uCrm1,
  });

  const [tx2Alloc] = await db
    .insert(workflows)
    .values({
      transactionId: tx2.id, workflowType: 'ALLOCATION', status: 'COMPLETED',
      currentStageCode: 'ALLOC_COMPLETED', currentNominalRole: 'CRM', version: 4,
      completedAt: daysAgo(35), startedAt: daysAgo(40),
    })
    .returning();

  const [tx2Ats] = await db
    .insert(workflows)
    .values({
      transactionId: tx2.id, workflowType: 'ATS', status: 'ACTIVE',
      currentStageCode: 'ATS_LEGAL_VERIFICATION', currentNominalRole: 'LEGAL_MANAGER',
      stageEnteredAt: daysAgo(5), version: 6,
      lastSentBackFlag: true,
      lastRemark: 'Garvi reference corrected and resubmitted.',
      lastActionSummary: 'Submitted Garvi Reference GRV-MRG-2026-0442',
      lastActorUserId: uLegalExec, startedAt: daysAgo(30),
    })
    .returning();

  await seedDoc({
    txId: tx2.id, wfId: tx2Alloc.id, docType: 'CCF',
    filename: 'MRG_T1-502_TXN-2026-0002_CCF_v01.pdf',
    folder: '/DeedFlow_Root/MRG_Meridian_Gardens/T1-502/TXN-2026-0002/Allocation',
    userId: uCrm1, uploadedAt: daysAgo(40),
  });
  await seedDoc({
    txId: tx2.id, wfId: tx2Ats.id, docType: 'ATS_CUSTOMER_EMAIL_PDF',
    filename: 'MRG_T1-502_TXN-2026-0002_ATS_CUSTOMER_EMAIL_PDF_v01.pdf',
    folder: '/DeedFlow_Root/MRG_Meridian_Gardens/T1-502/TXN-2026-0002/ATS',
    userId: uCrm1, uploadedAt: daysAgo(15),
  });

  await db.insert(workflowStageData).values({
    workflowId: tx2Ats.id, stageCode: 'ATS_LEGAL_PREP_GARVI',
    dataJson: { garviReferenceNumber: 'GRV-MRG-2026-0442' }, updatedBy: uLegalExec,
  });

  await db.insert(workflowActions).values([
    { workflowId: tx2Ats.id, transactionId: tx2.id, actionCode: 'SEND_BACK', fromStageCode: 'ATS_LEGAL_VERIFICATION', toStageCode: 'ATS_LEGAL_PREP_GARVI', nominalRoleCode: 'LEGAL_MANAGER', actualRoleCode: 'LEGAL_MANAGER', actualUserId: uLegalMgr, remark: 'Typo in Garvi reference number; please re-verify on portal.', createdAt: daysAgo(8) },
    { workflowId: tx2Ats.id, transactionId: tx2.id, actionCode: 'COMPLETE', fromStageCode: 'ATS_LEGAL_PREP_GARVI', toStageCode: 'ATS_LEGAL_VERIFICATION', nominalRoleCode: 'LEGAL_EXECUTIVE', actualRoleCode: 'LEGAL_EXECUTIVE', actualUserId: uLegalExec, remark: 'Garvi reference corrected and resubmitted.', createdAt: daysAgo(5) },
  ]);

  await db.insert(financialChangeLogs).values({
    transactionId: tx2.id, fieldName: 'stampDuty', oldValue: '320000.00', newValue: '335650.00',
    difference: '15650.00', reason: 'Updated per revised circle rate notification.',
    changedByUserId: uMgmt, changedAt: daysAgo(20),
  });

  await recomputeTransactionAndUnitStatus(tx2.id);

  // ── Case 3: Allocation Pending CSO Approval (§23) ─────────────────────────
  const [tx3] = await db
    .insert(transactions)
    .values({
      txCode: 'TXN-2026-0003',
      projectId: projMeridian.id,
      unitId: unitMap.get(`${projMeridian.id}:T1-604`)!,
      assignedCrmUserId: uCrm2,
      bookingSourceId: srcMap.get('Direct')!,
      bookedById: bbMap.get('Direct Sales Desk')!,
      paymentPlanId: planMap.get('Time Linked Plan')!,
      bookingReferenceRemark: 'Walk-in site visit booking.',
      clientConfirmationDate: '2026-12-21',
      onboardingDate: '2026-12-22',
      saleDeedValue: '4950000.00',
      kycCaptured: true,
      kycCapturedAt: daysAgo(3),
      kycCapturedBy: uCrm2,
      isDirectSaleDeed: false,
      financialLocked: false,
      currentPhysicalHolderType: 'CRM',
      currentPhysicalSince: daysAgo(3),
      currentPhysicalDocLabel: 'Allocation File',
      createdBy: uCrm2,
      createdAt: daysAgo(3),
    })
    .returning();

  await db.insert(transactionCustomers).values({
    transactionId: tx3.id, customerName: 'Harshvardhan Trivedi', versionNo: 1, isCurrent: true, createdBy: uCrm2,
  });

  await db.insert(transactionFinancials).values({
    transactionId: tx3.id,
    basicAmount: '4950000.00', gstAmount: '247500.00', runningMaintenance: '45000.00',
    maintenanceDeposit: '45000.00', stampDuty: '242550.00', legalFees: '15000.00',
    pngGasCharges: '10000.00', tdsAmount: null, updatedBy: uCrm2,
  });

  const [tx3Alloc] = await db
    .insert(workflows)
    .values({
      transactionId: tx3.id, workflowType: 'ALLOCATION', status: 'ACTIVE',
      currentStageCode: 'ALLOC_CSO_APPROVAL', currentNominalRole: 'CSO',
      stageEnteredAt: daysAgo(2), version: 2,
      lastActionSummary: 'Submitted by CRM with CCF and KYC verified',
      lastActorUserId: uCrm2, startedAt: daysAgo(3),
    })
    .returning();

  await seedDoc({
    txId: tx3.id, wfId: tx3Alloc.id, docType: 'CCF',
    filename: 'MRG_T1-604_TXN-2026-0003_CCF_v01.pdf',
    folder: '/DeedFlow_Root/MRG_Meridian_Gardens/T1-604/TXN-2026-0003/Allocation',
    userId: uCrm2, uploadedAt: daysAgo(3),
  });

  await recomputeTransactionAndUnitStatus(tx3.id);

  // ── Case 4: Sale Deed Pending Admin Scan (§56) ────────────────────────────
  const [tx4] = await db
    .insert(transactions)
    .values({
      txCode: 'TXN-2026-0004',
      projectId: projSolstice.id,
      unitId: unitMap.get(`${projSolstice.id}:C-401`)!,
      assignedCrmUserId: uCrm1,
      bookingSourceId: srcMap.get('Channel Partner')!,
      bookedById: bbMap.get('Horizon Realty LLP')!,
      paymentPlanId: planMap.get('Down Payment Plan')!,
      bookingReferenceRemark: 'Commercial suite closed for CA firm.',
      clientConfirmationDate: '2026-11-01',
      onboardingDate: '2026-11-03',
      saleDeedValue: '7200000.00',
      kycCaptured: true,
      kycCapturedAt: daysAgo(52),
      kycCapturedBy: uCrm1,
      isDirectSaleDeed: true,
      directSaleDeedRemark: 'Commercial BU received — Direct Sale Deed applicable.',
      financialLocked: true,
      financialLockedAt: daysAgo(48),
      currentPhysicalHolderType: 'ADMIN_EXECUTIVE',
      currentPhysicalSince: daysAgo(3),
      currentPhysicalDocLabel: 'Registered Sale Deed Original',
      createdBy: uCrm1,
      createdAt: daysAgo(52),
    })
    .returning();

  await db.insert(transactionCustomers).values({
    transactionId: tx4.id, customerName: 'Kothari & Associates LLP', versionNo: 1, isCurrent: true, createdBy: uCrm1,
  });

  await db.insert(transactionFinancials).values({
    transactionId: tx4.id,
    basicAmount: '7200000.00', gstAmount: '0.00', runningMaintenance: '80000.00',
    maintenanceDeposit: '100000.00', stampDuty: '352800.00', legalFees: '25000.00',
    pngGasCharges: '0.00', tdsAmount: '72000.00', updatedBy: uCrm1,
  });

  const [tx4Alloc] = await db
    .insert(workflows)
    .values({
      transactionId: tx4.id, workflowType: 'ALLOCATION', status: 'COMPLETED',
      currentStageCode: 'ALLOC_COMPLETED', currentNominalRole: 'CRM', version: 4,
      completedAt: daysAgo(48), startedAt: daysAgo(52),
    })
    .returning();

  await db.insert(workflows).values({
    transactionId: tx4.id, workflowType: 'ATS', status: 'SKIPPED_NOT_APPLICABLE',
    currentStageCode: 'ATS_SKIPPED', currentNominalRole: 'CRM',
    skipReason: 'ATS Skipped — Direct Sale Deed Case', completedAt: daysAgo(48), startedAt: daysAgo(48),
  });

  const [tx4Sd] = await db
    .insert(workflows)
    .values({
      transactionId: tx4.id, workflowType: 'SALE_DEED', status: 'ACTIVE',
      currentStageCode: 'SD_ADMIN_SCAN', currentNominalRole: 'ADMIN_EXECUTIVE',
      stageEnteredAt: daysAgo(3), version: 9,
      lastActionSummary: 'Index II & Certified Copy downloaded',
      lastActorUserId: uLegalExec, startedAt: daysAgo(45),
    })
    .returning();

  await seedDoc({
    txId: tx4.id, wfId: tx4Alloc.id, docType: 'CCF',
    filename: 'SCP_C-401_TXN-2026-0004_CCF_v01.pdf',
    folder: '/DeedFlow_Root/SCP_Solstice_Corporate_Park/C-401/TXN-2026-0004/Allocation',
    userId: uCrm1, uploadedAt: daysAgo(52),
  });

  await db.insert(financialExceptions).values({
    transactionId: tx4.id, workflowId: tx4Sd.id, componentCode: 'TDS_AMOUNT',
    pendingAmount: '72000.00', status: 'OPEN', createdBy: uCfo, createdAt: daysAgo(14),
  });

  await db.insert(workflowStageData).values([
    { workflowId: tx4Sd.id, stageCode: 'SD_SRO_REGISTRATION', dataJson: { sroName: 'Gandhinagar-1', registrationNumber: 'DOC-2026-9941', registrationDate: '2026-12-18', executionDate: '2026-12-16' }, updatedBy: uLegalExec },
    { workflowId: tx4Sd.id, stageCode: 'SD_INDEX2_CERTIFIED_COPY', dataJson: { indexIiDownloaded: true, certifiedCopyDownloaded: true }, updatedBy: uLegalExec },
  ]);

  await recomputeTransactionAndUnitStatus(tx4.id);

  // ── Case 5: Sale Deed Management Approval Pending (Gate #3) ───────────────
  const [tx5] = await db
    .insert(transactions)
    .values({
      txCode: 'TXN-2026-0005',
      projectId: projSkyline.id,
      unitId: unitMap.get(`${projSkyline.id}:A-204`)!,
      assignedCrmUserId: uCrm2,
      bookingSourceId: srcMap.get('Existing Customer')!,
      bookedById: bbMap.get('Kavita Patel')!,
      paymentPlanId: planMap.get('Custom Plan')!,
      bookingReferenceRemark: 'Repeat buyer upgrading from Phase 1.',
      clientConfirmationDate: '2026-10-18',
      onboardingDate: '2026-10-20',
      saleDeedValue: '9600000.00',
      kycCaptured: true,
      kycCapturedAt: daysAgo(62),
      kycCapturedBy: uCrm2,
      isDirectSaleDeed: false,
      financialLocked: true,
      financialLockedAt: daysAgo(58),
      currentPhysicalHolderType: 'CUSTOMER',
      currentPhysicalSince: daysAgo(12),
      currentPhysicalDocLabel: 'Registered ATS Copy',
      createdBy: uCrm2,
      createdAt: daysAgo(62),
    })
    .returning();

  await db.insert(transactionCustomers).values({
    transactionId: tx5.id, customerName: 'Nikhil & Shruti Bhatt', versionNo: 1, isCurrent: true, createdBy: uCrm2,
  });

  await db.insert(transactionFinancials).values({
    transactionId: tx5.id,
    basicAmount: '9600000.00', gstAmount: '480000.00', runningMaintenance: '80000.00',
    maintenanceDeposit: '100000.00', stampDuty: '470400.00', legalFees: '25000.00',
    pngGasCharges: '12000.00', tdsAmount: '96000.00', updatedBy: uCrm2,
  });

  const [tx5Alloc] = await db.insert(workflows).values({
    transactionId: tx5.id, workflowType: 'ALLOCATION', status: 'COMPLETED',
    currentStageCode: 'ALLOC_COMPLETED', currentNominalRole: 'CRM', version: 4,
    completedAt: daysAgo(58), startedAt: daysAgo(62),
  }).returning();

  await db.insert(workflows).values({
    transactionId: tx5.id, workflowType: 'ATS', status: 'COMPLETED',
    currentStageCode: 'ATS_COMPLETED', currentNominalRole: 'CRM', version: 13,
    completedAt: daysAgo(12), startedAt: daysAgo(55),
  });

  await db.insert(workflows).values({
    transactionId: tx5.id, workflowType: 'SALE_DEED', status: 'ACTIVE',
    currentStageCode: 'SD_MGMT_APPROVAL', currentNominalRole: 'MANAGEMENT',
    stageEnteredAt: daysAgo(1), version: 2,
    lastActionSummary: 'CRM requested Sale Deed Execution Approval',
    lastActorUserId: uCrm2, startedAt: daysAgo(2),
  });

  await seedDoc({
    txId: tx5.id, wfId: tx5Alloc.id, docType: 'CCF',
    filename: 'SKH_A-204_TXN-2026-0005_CCF_v01.pdf',
    folder: '/DeedFlow_Root/SKH_Skyline_Heights/A-204/TXN-2026-0005/Allocation',
    userId: uCrm2, uploadedAt: daysAgo(62),
  });

  await recomputeTransactionAndUnitStatus(tx5.id);
}
