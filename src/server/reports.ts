// Server-side Report Builder for all 19 Spec v1.2 §89 reports + Daily 10:00 AM Pendency (§77) + CSV Export

import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  bookedByMaster,
  bookingSources,
  changeRequests,
  exceptionOverrides,
  financialChangeLogs,
  financialExceptions,
  paymentPlans,
  physicalCustodyLogs,
  projects,
  transactionCustomers,
  transactionFinancials,
  transactions,
  units,
  users,
  workflowActions,
  workflowStageData,
  workflows,
} from '../db/schema.ts';
import {
  FINANCIAL_COMPONENT_LABELS,
  PHYSICAL_HOLDER_LABELS,
  ROLE_TITLES,
  UNIT_STATUS_LABELS,
  type FinancialComponentCode,
  type PhysicalHolderType,
  type ReportKey,
  type RoleCode,
  type UnitStatus,
} from '../shared/types.ts';
import { getStageDef } from '../shared/workflowEngine.ts';
import { getActiveWorkflowOverrides } from '../db/service.ts';

function daysSince(d: Date | string | null | undefined): number {
  if (!d) return 0;
  const date = typeof d === 'string' ? new Date(d) : d;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / (24 * 3600 * 1000)));
}

let inflightEnrichedList: ReturnType<typeof fetchTransactionEnrichedList> | null = null;

export function loadTransactionEnrichedList() {
  if (!inflightEnrichedList) {
    inflightEnrichedList = fetchTransactionEnrichedList().finally(() => {
      inflightEnrichedList = null;
    });
  }
  return inflightEnrichedList;
}

async function fetchTransactionEnrichedList() {
  const [txRows, projRows, unitRows, srcRows, bbRows, planRows, custRows, userRows, wfRows, exRows, finRows, stageRows, customDefinitions] =
    await Promise.all([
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
      getActiveWorkflowOverrides(),
    ]);

  const projMap = new Map(projRows.map((p) => [p.id, p]));
  const unitMap = new Map(unitRows.map((u) => [u.id, u]));
  const srcMap = new Map(srcRows.map((s) => [s.id, s]));
  const bbMap = new Map(bbRows.map((b) => [b.id, b]));
  const planMap = new Map(planRows.map((p) => [p.id, p]));
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const finMap = new Map(finRows.map((f) => [f.transactionId, f]));

  const currentCustMap = new Map<string, string>();
  for (const c of custRows) {
    if (c.isCurrent) currentCustMap.set(c.transactionId, c.customerName);
  }

  const wfByTx = new Map<string, typeof wfRows>();
  for (const w of wfRows) {
    const arr = wfByTx.get(w.transactionId) ?? [];
    arr.push(w);
    wfByTx.set(w.transactionId, arr);
  }

  const exByTx = new Map<string, typeof exRows>();
  for (const e of exRows) {
    const arr = exByTx.get(e.transactionId) ?? [];
    arr.push(e);
    exByTx.set(e.transactionId, arr);
  }

  const stageDataByWf = new Map<string, Record<string, Record<string, unknown>>>();
  for (const sd of stageRows) {
    const inner = stageDataByWf.get(sd.workflowId) ?? {};
    inner[sd.stageCode] = sd.dataJson;
    stageDataByWf.set(sd.workflowId, inner);
  }

  return txRows.map((tx) => {
    const proj = projMap.get(tx.projectId);
    const unit = unitMap.get(tx.unitId);
    const wfs = wfByTx.get(tx.id) ?? [];
    const activeWf = wfs.find((w) => w.status === 'ACTIVE' || w.status === 'REOPENED');
    const atsWf = wfs.find((w) => w.workflowType === 'ATS');
    const sdWf = wfs.find((w) => w.workflowType === 'SALE_DEED');
    const openEx = (exByTx.get(tx.id) ?? []).filter((e) => e.status === 'OPEN');

    const sroData =
      (sdWf && stageDataByWf.get(sdWf.id)?.['SD_SRO_REGISTRATION']) ||
      (atsWf && stageDataByWf.get(atsWf.id)?.['ATS_SRO_REGISTRATION']) ||
      {};

    const handoverData =
      (sdWf && stageDataByWf.get(sdWf.id)?.['SD_CUSTOMER_HANDOVER']) ||
      (atsWf && stageDataByWf.get(atsWf.id)?.['ATS_CUSTOMER_HANDOVER']) ||
      {};

    const stageDef = activeWf ? getStageDef(activeWf.workflowType as any, activeWf.currentStageCode, customDefinitions) : undefined;
    const assignedCrm = tx.assignedCrmUserId ? userMap.get(tx.assignedCrmUserId) : undefined;
    const lastActor = activeWf?.lastActorUserId ? userMap.get(activeWf.lastActorUserId) : undefined;
    const holderUser = tx.currentPhysicalHolderUserId ? userMap.get(tx.currentPhysicalHolderUserId) : undefined;

    return {
      ...tx,
      projectName: proj?.name ?? '—',
      projectCode: proj?.code ?? '—',
      unitNumber: unit?.unitNumber ?? '—',
      unitType: unit?.unitType ?? '—',
      unitStatus: (unit?.currentStatus ?? 'AVAILABLE') as UnitStatus,
      unitStatusLabel: UNIT_STATUS_LABELS[(unit?.currentStatus ?? 'AVAILABLE') as UnitStatus] ?? unit?.currentStatus ?? '—',
      customerName: currentCustMap.get(tx.id) ?? '—',
      bookingSourceName: srcMap.get(tx.bookingSourceId)?.name ?? '—',
      bookedByName: bbMap.get(tx.bookedById)?.canonicalName ?? '—',
      bookedByClass: bbMap.get(tx.bookedById)?.classification ?? '—',
      paymentPlanName: planMap.get(tx.paymentPlanId)?.name ?? '—',
      assignedCrmName: assignedCrm?.name ?? 'Unassigned',
      activeWorkflow: activeWf
        ? {
            ...activeWf,
            stageName: stageDef?.name ?? activeWf.currentStageCode,
            nominalRoleTitle: ROLE_TITLES[activeWf.currentNominalRole as RoleCode] ?? activeWf.currentNominalRole,
            daysPending: daysSince(activeWf.stageEnteredAt),
            nextActionLabel: stageDef?.actionLabel ?? 'View',
            lastActorName: lastActor?.name ?? '—',
          }
        : null,
      atsWorkflowStatus: atsWf?.status ?? 'NOT_STARTED',
      sdWorkflowStatus: sdWf?.status ?? 'NOT_STARTED',
      openExceptionsCount: openEx.length,
      openExceptionsTotal: openEx.reduce((acc, e) => acc + Number(e.pendingAmount), 0),
      openExceptions: openEx,
      financials: finMap.get(tx.id) ?? null,
      sroName: String((sroData as any).sroName ?? ''),
      registrationNumber: String((sroData as any).registrationNumber ?? ''),
      registrationDate: String((sroData as any).registrationDate ?? ''),
      executionDate: String((sroData as any).executionDate ?? ''),
      handoverDate: String((handoverData as any).handoverDate ?? ''),
      physicalHolderLabel:
        PHYSICAL_HOLDER_LABELS[tx.currentPhysicalHolderType as PhysicalHolderType] ?? tx.currentPhysicalHolderType,
      physicalHolderUserName: holderUser?.name ?? '',
      daysWithPhysicalHolder: daysSince(tx.currentPhysicalSince),
    };
  });
}

export async function generateReport(key: ReportKey): Promise<{
  title: string;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, unknown>>;
}> {
  const [enriched, userRows] = await Promise.all([
    loadTransactionEnrichedList(),
    db.select({ id: users.id, name: users.name }).from(users),
  ]);
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const txMap = new Map(enriched.map((t) => [t.id, t]));

  switch (key) {
    case 'unit-status': {
      const [allUnits, allProjs] = await Promise.all([db.select().from(units), db.select().from(projects)]);
      const pMap = new Map(allProjs.map((p) => [p.id, p]));
      const txByUnit = new Map(enriched.filter((t) => !t.isCancelled && !t.isSuperseded).map((t) => [t.unitId, t]));
      return {
        title: 'Unit Status Report',
        columns: [
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'type', label: 'Type' },
          { key: 'status', label: 'Derived Status' },
          { key: 'customer', label: 'Customer' },
          { key: 'overall', label: 'Overall Condition' },
          { key: 'exceptions', label: 'Open Fin. Exceptions' },
        ],
        rows: allUnits.map((u) => {
          const tx = txByUnit.get(u.id);
          return {
            project: pMap.get(u.projectId)?.name ?? '—',
            unit: u.unitNumber,
            type: u.unitType,
            status: UNIT_STATUS_LABELS[u.currentStatus as UnitStatus] ?? u.currentStatus,
            customer: tx?.customerName ?? '—',
            overall: tx?.overallStatus ?? 'Available',
            exceptions: tx?.openExceptionsCount ?? 0,
          };
        }),
      };
    }

    case 'workflow-pending':
      return {
        title: 'Workflow Pending Report',
        columns: [
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'customer', label: 'Customer' },
          { key: 'document', label: 'Document' },
          { key: 'stage', label: 'Current Stage' },
          { key: 'responsible', label: 'Responsible Role' },
          { key: 'physicalHolder', label: 'Physical Holder' },
          { key: 'daysPending', label: 'Days Pending' },
          { key: 'sendBack', label: 'Send Back Status' },
          { key: 'directSd', label: 'Direct SD' },
          { key: 'pendingFin', label: 'Pending Fin. Items' },
          { key: 'remark', label: 'Latest Remark' },
        ],
        rows: enriched
          .filter((t) => t.activeWorkflow)
          .map((t) => ({
            project: t.projectName,
            unit: t.unitNumber,
            customer: t.customerName,
            document: t.activeWorkflow!.workflowType,
            stage: t.activeWorkflow!.stageName,
            responsible: t.activeWorkflow!.nominalRoleTitle,
            physicalHolder: t.physicalHolderLabel,
            daysPending: t.activeWorkflow!.daysPending,
            sendBack: t.activeWorkflow!.lastSentBackFlag ? 'Sent Back / Resubmitted' : 'Normal',
            directSd: t.isDirectSaleDeed ? 'Yes' : 'No',
            pendingFin: t.openExceptionsCount,
            remark: t.activeWorkflow!.lastRemark || '—',
          })),
      };

    case 'department-pending': {
      const counts = new Map<string, { role: string; count: number; maxDays: number }>();
      for (const t of enriched) {
        if (!t.activeWorkflow) continue;
        const k = t.activeWorkflow.nominalRoleTitle;
        const prev = counts.get(k) ?? { role: k, count: 0, maxDays: 0 };
        prev.count += 1;
        prev.maxDays = Math.max(prev.maxDays, t.activeWorkflow.daysPending);
        counts.set(k, prev);
      }
      return {
        title: 'Department Pending Report',
        columns: [
          { key: 'role', label: 'Role / Department' },
          { key: 'count', label: 'Pending Items' },
          { key: 'maxDays', label: 'Oldest Pending (Days)' },
        ],
        rows: Array.from(counts.values()).sort((a, b) => b.count - a.count),
      };
    }

    case 'user-pending': {
      const map = new Map<string, { crm: string; count: number; exceptions: number }>();
      for (const t of enriched) {
        if (!t.activeWorkflow && t.openExceptionsCount === 0) continue;
        const k = t.assignedCrmName;
        const prev = map.get(k) ?? { crm: k, count: 0, exceptions: 0 };
        if (t.activeWorkflow) prev.count += 1;
        prev.exceptions += t.openExceptionsCount;
        map.set(k, prev);
      }
      return {
        title: 'User Pending Report',
        columns: [
          { key: 'crm', label: 'Assigned CRM User' },
          { key: 'count', label: 'Active Workflows' },
          { key: 'exceptions', label: 'Open Financial Exceptions' },
        ],
        rows: Array.from(map.values()),
      };
    }

    case 'financial-exception': {
      const exRows = await db.select().from(financialExceptions).orderBy(desc(financialExceptions.createdAt));
      return {
        title: 'Financial Exception Report',
        columns: [
          { key: 'txCode', label: 'Transaction' },
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'customer', label: 'Customer' },
          { key: 'component', label: 'Component' },
          { key: 'amount', label: 'Pending Amount (₹)' },
          { key: 'status', label: 'Status' },
          { key: 'overall', label: 'Overall Tx Status' },
          { key: 'createdAt', label: 'Raised On' },
        ],
        rows: exRows.map((e) => {
          const tx = txMap.get(e.transactionId);
          return {
            txCode: tx?.txCode ?? '—',
            project: tx?.projectName ?? '—',
            unit: tx?.unitNumber ?? '—',
            customer: tx?.customerName ?? '—',
            component: FINANCIAL_COMPONENT_LABELS[e.componentCode as FinancialComponentCode] ?? e.componentCode,
            amount: Number(e.pendingAmount),
            status: e.status,
            overall: tx?.overallStatus ?? '—',
            createdAt: e.createdAt.toISOString().slice(0, 10),
          };
        }),
      };
    }

    case 'registration':
      return {
        title: 'Registration Report',
        columns: [
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'customer', label: 'Customer' },
          { key: 'sro', label: 'SRO Office' },
          { key: 'regNo', label: 'Document / Reg. No.' },
          { key: 'regDate', label: 'Registration Date' },
          { key: 'execDate', label: 'Execution Date' },
          { key: 'type', label: 'Direct Sale Deed' },
        ],
        rows: enriched
          .filter((t) => t.registrationNumber)
          .map((t) => ({
            project: t.projectName,
            unit: t.unitNumber,
            customer: t.customerName,
            sro: t.sroName,
            regNo: t.registrationNumber,
            regDate: t.registrationDate || '—',
            execDate: t.executionDate || '—',
            type: t.isDirectSaleDeed ? 'Yes' : 'No',
          })),
      };

    case 'customer-handover':
      return {
        title: 'Customer Handover Report',
        columns: [
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'customer', label: 'Customer' },
          { key: 'handoverStatus', label: 'Handover Status' },
          { key: 'handoverDate', label: 'Handover Date' },
          { key: 'physicalHolder', label: 'Physical Holder' },
        ],
        rows: enriched.map((t) => ({
          project: t.projectName,
          unit: t.unitNumber,
          customer: t.customerName,
          handoverStatus: t.handoverStatus,
          handoverDate: t.handoverDate || '—',
          physicalHolder: t.physicalHolderLabel,
        })),
      };

    case 'cancellation':
    case 'unit-change':
    case 'customer-change': {
      const targetType =
        key === 'cancellation' ? 'CANCELLATION' : key === 'unit-change' ? 'UNIT_CHANGE' : 'CUSTOMER_CHANGE';
      const rows = await db
        .select()
        .from(changeRequests)
        .where(eq(changeRequests.requestType, targetType))
        .orderBy(desc(changeRequests.createdAt));
      return {
        title: key === 'cancellation' ? 'Cancellation Report' : key === 'unit-change' ? 'Unit Change Report' : 'Customer Change Report',
        columns: [
          { key: 'txCode', label: 'Transaction' },
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'status', label: 'Status' },
          { key: 'requestDate', label: 'Request Date' },
          { key: 'reason', label: 'Reason' },
          { key: 'finImpact', label: 'Financial Impact' },
        ],
        rows: rows.map((r) => {
          const tx = txMap.get(r.transactionId);
          return {
            txCode: tx?.txCode ?? '—',
            project: tx?.projectName ?? '—',
            unit: tx?.unitNumber ?? '—',
            status: r.status,
            requestDate: r.requestDate,
            reason: r.reason,
            finImpact: r.financialImpactText || (r.hasFinancialImplication ? 'Yes' : 'None'),
          };
        }),
      };
    }

    case 'direct-sale-deed':
      return {
        title: 'Direct Sale Deed Report',
        columns: [
          { key: 'txCode', label: 'Transaction' },
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'customer', label: 'Customer' },
          { key: 'remark', label: 'Mandatory Remark' },
          { key: 'overall', label: 'Overall Status' },
        ],
        rows: enriched
          .filter((t) => t.isDirectSaleDeed)
          .map((t) => ({
            txCode: t.txCode,
            project: t.projectName,
            unit: t.unitNumber,
            customer: t.customerName,
            remark: t.directSaleDeedRemark,
            overall: t.overallStatus,
          })),
      };

    case 'super-admin-financial-change': {
      const logs = await db.select().from(financialChangeLogs).orderBy(desc(financialChangeLogs.changedAt));
      return {
        title: 'Super Admin Financial Change Report',
        columns: [
          { key: 'txCode', label: 'Transaction' },
          { key: 'unit', label: 'Unit' },
          { key: 'field', label: 'Field' },
          { key: 'oldValue', label: 'Old Value (₹)' },
          { key: 'newValue', label: 'New Value (₹)' },
          { key: 'diff', label: 'Difference (₹)' },
          { key: 'reason', label: 'Reason' },
          { key: 'user', label: 'Changed By' },
          { key: 'at', label: 'Timestamp' },
        ],
        rows: logs.map((l) => {
          const tx = txMap.get(l.transactionId);
          return {
            txCode: tx?.txCode ?? '—',
            unit: tx?.unitNumber ?? '—',
            field: l.fieldName,
            oldValue: Number(l.oldValue ?? 0),
            newValue: Number(l.newValue ?? 0),
            diff: Number(l.difference ?? 0),
            reason: l.reason,
            user: userMap.get(l.changedByUserId)?.name ?? '—',
            at: l.changedAt.toISOString(),
          };
        }),
      };
    }

    case 'legal-manager-acting': {
      const actions = await db
        .select()
        .from(workflowActions)
        .where(eq(workflowActions.isActingRole, true))
        .orderBy(desc(workflowActions.createdAt));
      return {
        title: 'Legal Manager Acting Report (§91)',
        columns: [
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'stage', label: 'Stage' },
          { key: 'nominalRole', label: 'Nominal Role' },
          { key: 'actualRole', label: 'Actual Role' },
          { key: 'actualUser', label: 'Actual User' },
          { key: 'action', label: 'Action' },
          { key: 'remark', label: 'Remark' },
          { key: 'at', label: 'Date/Time' },
        ],
        rows: actions.map((a) => {
          const tx = txMap.get(a.transactionId);
          return {
            project: tx?.projectName ?? '—',
            unit: tx?.unitNumber ?? '—',
            stage: a.fromStageCode,
            nominalRole: ROLE_TITLES[a.nominalRoleCode as RoleCode] ?? a.nominalRoleCode,
            actualRole: ROLE_TITLES[a.actualRoleCode as RoleCode] ?? a.actualRoleCode,
            actualUser: userMap.get(a.actualUserId)?.name ?? '—',
            action: a.actionCode,
            remark: a.remark || '—',
            at: a.createdAt.toISOString(),
          };
        }),
      };
    }

    case 'physical-custody': {
      return {
        title: 'Physical Document Custody Report (§92)',
        columns: [
          { key: 'project', label: 'Project' },
          { key: 'unit', label: 'Unit' },
          { key: 'document', label: 'Document' },
          { key: 'holder', label: 'Physical Holder' },
          { key: 'since', label: 'Since' },
          { key: 'days', label: 'Days Held' },
          { key: 'stage', label: 'Workflow Stage' },
        ],
        rows: enriched.map((t) => ({
          project: t.projectName,
          unit: t.unitNumber,
          document: t.currentPhysicalDocLabel,
          holder: t.physicalHolderLabel,
          since: t.currentPhysicalSince.toISOString().slice(0, 10),
          days: t.daysWithPhysicalHolder,
          stage: t.activeWorkflow?.stageName ?? t.workflowStatus,
        })),
      };
    }

    case 'management-exception': {
      const [overrides, finChanges, openEx, acting, cr] = await Promise.all([
        db.select().from(exceptionOverrides),
        db.select().from(financialChangeLogs),
        db.select().from(financialExceptions),
        db.select().from(workflowActions).where(eq(workflowActions.isActingRole, true)),
        db.select().from(changeRequests),
      ]);
      const rows: Array<Record<string, unknown>> = [];
      for (const t of enriched.filter((x) => x.isDirectSaleDeed)) {
        rows.push({ category: 'Direct Sale Deed', unit: `${t.projectName} · ${t.unitNumber}`, detail: t.directSaleDeedRemark, user: t.assignedCrmName, at: t.createdAt.toISOString().slice(0, 10) });
      }
      for (const o of overrides) {
        const tx = txMap.get(o.transactionId);
        rows.push({ category: 'Index II / Copy Skip', unit: `${tx?.projectName ?? ''} · ${tx?.unitNumber ?? ''}`, detail: o.reason, user: userMap.get(o.grantedByUserId)?.name ?? '—', at: o.grantedAt.toISOString().slice(0, 10) });
      }
      for (const f of finChanges) {
        const tx = txMap.get(f.transactionId);
        rows.push({ category: 'Super Admin Financial Change', unit: `${tx?.projectName ?? ''} · ${tx?.unitNumber ?? ''}`, detail: `${f.fieldName}: ${f.oldValue} → ${f.newValue} (${f.reason})`, user: userMap.get(f.changedByUserId)?.name ?? '—', at: f.changedAt.toISOString().slice(0, 10) });
      }
      for (const e of openEx.filter((x) => x.status === 'OPEN')) {
        const tx = txMap.get(e.transactionId);
        rows.push({ category: 'Financial Exception', unit: `${tx?.projectName ?? ''} · ${tx?.unitNumber ?? ''}`, detail: `${FINANCIAL_COMPONENT_LABELS[e.componentCode as FinancialComponentCode] ?? e.componentCode} pending ₹${e.pendingAmount}`, user: 'CFO', at: e.createdAt.toISOString().slice(0, 10) });
      }
      for (const a of acting) {
        const tx = txMap.get(a.transactionId);
        rows.push({ category: 'Legal Manager Acting-Role', unit: `${tx?.projectName ?? ''} · ${tx?.unitNumber ?? ''}`, detail: `${a.actualRoleCode} acting as ${a.nominalRoleCode} at ${a.fromStageCode}`, user: userMap.get(a.actualUserId)?.name ?? '—', at: a.createdAt.toISOString().slice(0, 10) });
      }
      for (const c of cr) {
        const tx = txMap.get(c.transactionId);
        rows.push({ category: c.requestType, unit: `${tx?.projectName ?? ''} · ${tx?.unitNumber ?? ''}`, detail: c.reason, user: userMap.get(c.createdBy)?.name ?? '—', at: c.requestDate });
      }
      return {
        title: 'Management Exception Report (§93)',
        columns: [
          { key: 'category', label: 'Exception Category' },
          { key: 'unit', label: 'Project · Unit' },
          { key: 'detail', label: 'Summary / Reason' },
          { key: 'user', label: 'Actor / Owner' },
          { key: 'at', label: 'Date' },
        ],
        rows,
      };
    }

    case 'complete-audit': {
      const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(500);
      return {
        title: 'Complete Audit Report',
        columns: [
          { key: 'at', label: 'Timestamp' },
          { key: 'action', label: 'Action' },
          { key: 'entity', label: 'Entity' },
          { key: 'actor', label: 'Actual User' },
          { key: 'actualRole', label: 'Actual Role' },
          { key: 'nominalRole', label: 'Nominal Role' },
          { key: 'transition', label: 'Stage Transition' },
          { key: 'remark', label: 'Remark' },
        ],
        rows: logs.map((l) => ({
          at: l.createdAt.toISOString(),
          action: l.action,
          entity: `${l.entityType} (${l.entityId.slice(0, 8)})`,
          actor: userMap.get(l.actorUserId)?.name ?? '—',
          actualRole: l.actualRoleCode,
          nominalRole: l.nominalRoleCode || '—',
          transition: l.previousStage || l.newStage ? `${l.previousStage} → ${l.newStage}` : '—',
          remark: l.remark || '—',
        })),
      };
    }

    case 'booking-source':
    case 'booked-by':
    case 'payment-plan': {
      const field =
        key === 'booking-source' ? 'bookingSourceName' : key === 'booked-by' ? 'bookedByName' : 'paymentPlanName';
      const label =
        key === 'booking-source' ? 'Booking Source' : key === 'booked-by' ? 'Booked By (Canonical)' : 'Payment Plan';
      const grouped = new Map<string, { name: string; count: number; totalValue: number; openExceptions: number }>();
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
          { key: 'name', label },
          { key: 'count', label: 'Units / Transactions' },
          { key: 'totalValue', label: 'Total Sale Deed Value (₹)' },
          { key: 'openExceptions', label: 'Open Exceptions' },
        ],
        rows: Array.from(grouped.values()).sort((a, b) => b.totalValue - a.totalValue),
      };
    }
  }
}

export function toCsv(columns: Array<{ key: string; label: string }>, rows: Array<Record<string, unknown>>): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [
    columns.map((c) => esc(c.label)).join(','),
    ...rows.map((r) => columns.map((c) => esc(r[c.key])).join(',')),
  ].join('\n');
}
