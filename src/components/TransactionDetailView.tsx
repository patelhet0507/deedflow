import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Lock,
  Printer,
  RotateCcw,
  Send,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  DOC_TYPES,
  DOC_TYPE_LABELS,
  FINANCIAL_COMPONENTS,
  FINANCIAL_COMPONENT_LABELS,
  FINANCIAL_FIELD_MAP,
  PHYSICAL_HOLDER_LABELS,
  PHYSICAL_HOLDER_TYPES,
  ROLE_TITLES,
  formatDate,
  formatDateTime,
  formatINR,
  type DocType,
  type FinancialComponentCode,
  type PhysicalHolderType,
  type ReceiptStatus,
  type RoleCode,
  type WorkflowType,
} from '../shared/types.ts';
import { WORKFLOW_DEFINITIONS, getStageDef } from '../shared/workflowEngine.ts';
import { AlertBanner, Modal, StatusText } from './ui.tsx';

type DetailTab = 'WORKFLOW' | 'CONTROL_SHEET' | 'TIMELINE' | 'DOCS_CUSTODY' | 'FINANCIALS' | 'COMMENTS_AUDIT';

export function TransactionDetailView({
  detail,
  user,
  masters,
  onBack,
  onRefresh,
  onOpenTransaction,
}: {
  detail: any;
  user: any;
  masters: any;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onOpenTransaction: (id: string) => void;
}) {
  const tx = detail.transaction;
  const workflowsList: any[] = detail.workflows ?? [];
  const actions: any[] = detail.actions ?? [];
  const approvals: any[] = detail.approvals ?? [];
  const docs: any[] = detail.documents ?? [];
  const customers: any[] = detail.customers ?? [];
  const finVerifications: any[] = detail.financialVerifications ?? [];
  const finExceptions: any[] = detail.financialExceptions ?? [];
  const finChanges: any[] = detail.financialChangeLogs ?? [];
  const loanCheques: any[] = detail.loanCheques ?? [];
  const custodyLogs: any[] = detail.custodyLogs ?? [];
  const commentsList: any[] = detail.comments ?? [];
  const auditList: any[] = detail.auditLogs ?? [];
  const overrides: any[] = detail.exceptionOverrides ?? [];
  const changeRequests: any[] = detail.changeRequests ?? [];
  const resolvedDefs = (detail.workflowDefinitions ?? WORKFLOW_DEFINITIONS) as typeof WORKFLOW_DEFINITIONS;
  const customStageOverrides = Object.fromEntries(
    Object.entries(resolvedDefs).map(([k, v]) => [k, v.stages])
  );

  const [tab, setTab] = useState<DetailTab>('WORKFLOW');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'error' | 'success' | 'info' | 'warning'; message: string } | null>(null);

  // Action panel state
  const [remark, setRemark] = useState('');
  const [sendBackTarget, setSendBackTarget] = useState('');
  const [stageInputs, setStageInputs] = useState<Record<string, any>>({});

  // CFO Receipt Verification state
  const [cfoChecklist, setCfoChecklist] = useState<Record<FinancialComponentCode, ReceiptStatus>>(() => {
    const initial: Record<string, ReceiptStatus> = {};
    for (const code of FINANCIAL_COMPONENTS) {
      const existing = finVerifications.find((v) => v.componentCode === code);
      initial[code] = (existing?.receiptStatus as ReceiptStatus) ?? (code === 'TDS_AMOUNT' && !tx.financials?.tdsAmount ? 'NOT_APPLICABLE' : 'RECEIVED');
    }
    return initial as Record<FinancialComponentCode, ReceiptStatus>;
  });
  const [cfoRemarks, setCfoRemarks] = useState<Record<string, string>>({});
  const [loanCheque, setLoanCheque] = useState({
    isAvailable: false,
    chequeDate: '',
    bankName: '',
    chequeNumber: '',
    amount: '',
    remark: '',
  });

  // Document upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadDocType, setUploadDocType] = useState<DocType>('CCF');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [replaceReason, setReplaceReason] = useState('');

  // Custody movement form
  const [custodyDocLabel, setCustodyDocLabel] = useState(tx.currentPhysicalDocLabel || 'Transaction File');
  const [custodyTo, setCustodyTo] = useState<PhysicalHolderType>('LEGAL_EXECUTIVE');
  const [custodyRemark, setCustodyRemark] = useState('');

  // Comments
  const [commentBody, setCommentBody] = useState('');

  // Modals: Super Admin Financial Override, Reopen, Change Request, Resolve Exception
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideField, setOverrideField] = useState<string>('basicAmount');
  const [overrideValue, setOverrideValue] = useState<string>('');
  const [overrideReason, setOverrideReason] = useState<string>('');

  const [reopenTargetWf, setReopenTargetWf] = useState<any | null>(null);
  const [reopenStage, setReopenStage] = useState<string>('');
  const [reopenReason, setReopenReason] = useState<string>('');

  const [changeOpen, setChangeOpen] = useState<'CANCELLATION' | 'UNIT_CHANGE' | 'CUSTOMER_CHANGE' | null>(null);
  const [changeReason, setChangeReason] = useState('');
  const [changeFinancialImp, setChangeFinancialImp] = useState(false);
  const [changeFinancialText, setChangeFinancialText] = useState('');
  const [changeNewUnitId, setChangeNewUnitId] = useState('');
  const [changeNewCustomerName, setChangeNewCustomerName] = useState('');

  const [resolveExTarget, setResolveExTarget] = useState<any | null>(null);
  const [resolveRemark, setResolveRemark] = useState('');

  // Active workflows (could include a primary workflow + an active change request workflow)
  const activeWorkflows = useMemo(
    () => workflowsList.filter((w) => w.status === 'ACTIVE' || w.status === 'REOPENED'),
    [workflowsList]
  );
  const primaryActiveWf =
    activeWorkflows.find((w) => ['ALLOCATION', 'ATS', 'SALE_DEED'].includes(w.workflowType)) ??
    activeWorkflows[0] ??
    null;

  const isSuperAdmin = Boolean(user?.isSuperAdmin);
  const effectiveRoles: RoleCode[] = user?.effectiveRoles ?? [];
  const availableUnitsForChange = useMemo(
    () => (masters?.units ?? []).filter((u: any) => u.projectId === tx.projectId && u.currentStatus === 'AVAILABLE' && u.isActive),
    [masters, tx.projectId]
  );

  const runTransition = async (wf: any, actionCode: string, extraStageData?: Record<string, unknown>, targetSendBack?: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        expectedVersion: wf.version,
        actionCode,
        remark: remark.trim(),
        stageData: extraStageData ?? stageInputs,
      };
      if (actionCode === 'SEND_BACK') {
        payload.sendBackTarget = targetSendBack || sendBackTarget || wf.stageDef?.sendBackTargets?.[0];
      }
      const res = await authFetch(`/api/v1/workflows/${wf.id}/transition`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? 'Workflow transition blocked by server rules.');
      }
      setRemark('');
      setSendBackTarget('');
      setStageInputs({});
      setBanner({ tone: 'success', message: `${actionCode.replace(/_/g, ' ')} recorded successfully.` });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCfoReceiptSubmit = async (wf: any) => {
    setBusy(true);
    setBanner(null);
    try {
      const components = FINANCIAL_COMPONENTS.map((code) => ({
        componentCode: code,
        receiptStatus: cfoChecklist[code],
        remark: cfoRemarks[code] ?? '',
      }));
      const res = await authFetch(`/api/v1/transactions/${tx.id}/financial-verifications`, {
        method: 'POST',
        body: JSON.stringify({
          workflowId: wf.id,
          expectedVersion: wf.version,
          components,
          loanCheque: {
            isAvailable: loanCheque.isAvailable,
            chequeDate: loanCheque.chequeDate || null,
            bankName: loanCheque.bankName,
            chequeNumber: loanCheque.chequeNumber,
            amount: loanCheque.amount || null,
            remark: loanCheque.remark,
          },
          remark: remark.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'CFO verification failed.');
      setRemark('');
      setBanner({
        tone: json.pendingCreated?.length > 0 ? 'warning' : 'success',
        message:
          json.pendingCreated?.length > 0
            ? `CFO approved with ${json.pendingCreated.length} financial exception(s) created. Notifications sent to CFO, Management, and CRM.`
            : 'CFO approved — all financial receipts confirmed.',
      });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setBanner({ tone: 'error', message: 'Choose a file to upload.' });
      return;
    }
    const existingDoc = docs.find((d) => d.docType === uploadDocType);
    if (existingDoc && !replaceReason.trim()) {
      setBanner({ tone: 'error', message: 'Provide a mandatory reason when replacing an existing document version.' });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('docType', uploadDocType);
      if (primaryActiveWf?.id) fd.append('workflowId', primaryActiveWf.id);
      if (replaceReason.trim()) fd.append('replaceReason', replaceReason.trim());
      const res = await authFetch(`/api/v1/transactions/${tx.id}/documents`, { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Document upload failed.');
      setUploadOpen(false);
      setUploadFile(null);
      setReplaceReason('');
      setBanner({ tone: 'success', message: `${DOC_TYPE_LABELS[uploadDocType]} uploaded (v${json.version?.versionNo ?? 1}) to Drive archive.` });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCustodyMove = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/transactions/${tx.id}/custody-movements`, {
        method: 'POST',
        body: JSON.stringify({
          workflowId: primaryActiveWf?.id ?? null,
          documentLabel: custodyDocLabel.trim() || 'Transaction File',
          toHolderType: custodyTo,
          remark: custodyRemark.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to record custody movement.');
      setCustodyRemark('');
      setBanner({ tone: 'success', message: `Physical custody moved to ${PHYSICAL_HOLDER_LABELS[custodyTo]}.` });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/transactions/${tx.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody.trim(), workflowId: primaryActiveWf?.id ?? null }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to post comment.');
      setCommentBody('');
      setBanner({
        tone: 'success',
        message:
          json.mentionedRoles?.length > 0
            ? `Comment posted. Notified ${json.mentionedRoles.join(', ')}.`
            : 'Internal comment added.',
      });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleFinancialOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/transactions/${tx.id}/financials/override`, {
        method: 'PATCH',
        body: JSON.stringify({
          changes: [{ field: overrideField, newValue: Number(overrideValue) }],
          reason: overrideReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Override failed.');
      setOverrideOpen(false);
      setOverrideReason('');
      setOverrideValue('');
      setBanner({ tone: 'warning', message: 'Locked financial amount updated. CFO and Management have been notified.' });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleResolveException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveExTarget) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/transactions/${tx.id}/financial-exceptions/${resolveExTarget.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ remark: resolveRemark.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to resolve financial exception.');
      setResolveExTarget(null);
      setResolveRemark('');
      setBanner({ tone: 'success', message: 'Receipt confirmed and financial exception resolved.' });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleReopenWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTargetWf) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/workflows/${reopenTargetWf.id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ targetStageCode: reopenStage, reason: reopenReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to reopen workflow.');
      setReopenTargetWf(null);
      setReopenReason('');
      setBanner({ tone: 'warning', message: `Workflow reopened to ${reopenStage}.` });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleChangeRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeOpen) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/transactions/${tx.id}/change-requests`, {
        method: 'POST',
        body: JSON.stringify({
          requestType: changeOpen,
          reason: changeReason.trim(),
          hasFinancialImplication: changeFinancialImp,
          financialImpactText: changeFinancialText.trim(),
          newUnitId: changeOpen === 'UNIT_CHANGE' ? changeNewUnitId : undefined,
          newCustomerName: changeOpen === 'CUSTOMER_CHANGE' ? changeNewCustomerName.trim() : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to submit change request.');
      setChangeOpen(null);
      setChangeReason('');
      setChangeFinancialText('');
      setChangeNewUnitId('');
      setChangeNewCustomerName('');
      setBanner({ tone: 'info', message: `${changeOpen.replace(/_/g, ' ')} workflow initiated and routed for approval.` });
      await onRefresh();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadVersion = async (versionId: string, filename: string) => {
    try {
      const res = await authFetch(`/api/v1/documents/${versionId}/download`);
      if (!res.ok) throw new Error('Failed to fetch document.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    }
  };

  // Render dynamic stage-specific form inputs
  const renderStageControls = (wf: any) => {
    const sc = wf.currentStageCode;
    const def = wf.stageDef;
    if (!def) return null;

    if (sc === 'SD_CFO_RECEIPT_CHECK') {
      return (
        <div className="space-y-4">
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-3">Component</th>
                  <th className="py-2 px-3 text-right">Locked Amount</th>
                  <th className="py-2 px-3">Receipt Status</th>
                  <th className="py-2 px-3">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FINANCIAL_COMPONENTS.map((code) => {
                  const amt = tx.financials?.[FINANCIAL_FIELD_MAP[code]];
                  return (
                    <tr key={code}>
                      <td className="py-2 px-3 font-medium text-slate-800">{FINANCIAL_COMPONENT_LABELS[code]}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">{formatINR(amt)}</td>
                      <td className="py-2 px-3">
                        <select
                          aria-label={`Receipt status for ${FINANCIAL_COMPONENT_LABELS[code]}`}
                          value={cfoChecklist[code]}
                          onChange={(e) => setCfoChecklist({ ...cfoChecklist, [code]: e.target.value as ReceiptStatus })}
                          className="h-8 px-2 border border-slate-300 rounded text-xs bg-white"
                        >
                          <option value="RECEIVED">Received (Yes)</option>
                          <option value="PENDING">Pending (Create Exception)</option>
                          <option value="NOT_APPLICABLE">N/A</option>
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={cfoRemarks[code] ?? ''}
                          onChange={(e) => setCfoRemarks({ ...cfoRemarks, [code]: e.target.value })}
                          placeholder="Optional note"
                          className="w-full h-8 px-2 border border-slate-200 rounded text-xs"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={loanCheque.isAvailable}
                onChange={(e) => setLoanCheque({ ...loanCheque, isAvailable: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>Loan Cheque Available</span>
            </label>
            {loanCheque.isAvailable && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  type="date"
                  value={loanCheque.chequeDate}
                  onChange={(e) => setLoanCheque({ ...loanCheque, chequeDate: e.target.value })}
                  className="h-8 px-2 border border-slate-300 rounded text-xs bg-white"
                  placeholder="Cheque Date"
                />
                <input
                  type="text"
                  value={loanCheque.bankName}
                  onChange={(e) => setLoanCheque({ ...loanCheque, bankName: e.target.value })}
                  className="h-8 px-2 border border-slate-300 rounded text-xs bg-white"
                  placeholder="Bank Name"
                />
                <input
                  type="text"
                  value={loanCheque.chequeNumber}
                  onChange={(e) => setLoanCheque({ ...loanCheque, chequeNumber: e.target.value })}
                  className="h-8 px-2 border border-slate-300 rounded text-xs bg-white"
                  placeholder="Cheque / Document No."
                />
                <input
                  type="number"
                  value={loanCheque.amount}
                  onChange={(e) => setLoanCheque({ ...loanCheque, amount: e.target.value })}
                  className="h-8 px-2 border border-slate-300 rounded text-xs bg-white"
                  placeholder="Amount (INR)"
                />
              </div>
            )}
          </div>

          <textarea
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            rows={2}
            placeholder="CFO verification remark (optional unless sending back)"
            className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCfoReceiptSubmit(wf)}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md cursor-pointer disabled:opacity-50"
            >
              Complete CFO Financial Verification
            </button>
            {def.sendBackTargets?.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => runTransition(wf, 'SEND_BACK')}
                className="px-4 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md cursor-pointer disabled:opacity-50"
              >
                Send Back (Remark Required)
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {(sc === 'ATS_LEGAL_PREP_GARVI' || sc === 'SD_LEGAL_PREP_GARVI') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Garvi Reference Number *</label>
              <input
                type="text"
                value={stageInputs.garviReference ?? ''}
                onChange={(e) => setStageInputs({ ...stageInputs, garviReference: e.target.value })}
                placeholder="e.g. GRV-2026-88412"
                className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs font-mono"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(stageInputs.printed)}
                onChange={(e) => setStageInputs({ ...stageInputs, printed: e.target.checked })}
              />
              <span>Document printed & Garvi process completed</span>
            </label>
          </div>
        )}

        {sc === 'ATS_CFO_LEDGER_CHECK' && (
          <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(stageInputs.ledgerVerified)}
              onChange={(e) => setStageInputs({ ...stageInputs, ledgerVerified: e.target.checked })}
            />
            <span>Ledger Verified (Yes)</span>
          </label>
        )}

        {(sc === 'ATS_SRO_REGISTRATION' || sc === 'SD_SRO_REGISTRATION') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">SRO Office *</label>
              <input
                type="text"
                value={stageInputs.sroName ?? ''}
                onChange={(e) => setStageInputs({ ...stageInputs, sroName: e.target.value })}
                placeholder="e.g. Sub-Registrar Pune City"
                className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Registration / Doc Number *</label>
              <input
                type="text"
                value={stageInputs.registrationNumber ?? ''}
                onChange={(e) => setStageInputs({ ...stageInputs, registrationNumber: e.target.value })}
                placeholder="e.g. DOC-4812/2026"
                className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Registration Date *</label>
              <input
                type="date"
                value={stageInputs.registrationDate ?? ''}
                onChange={(e) => setStageInputs({ ...stageInputs, registrationDate: e.target.value })}
                className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Execution Date</label>
              <input
                type="date"
                value={stageInputs.executionDate ?? ''}
                onChange={(e) => setStageInputs({ ...stageInputs, executionDate: e.target.value })}
                className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs"
              />
            </div>
          </div>
        )}

        {sc === 'SD_INDEX_II_CERTIFIED_COPY' && (
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(stageInputs.indexIIDownloaded)}
                onChange={(e) => setStageInputs({ ...stageInputs, indexIIDownloaded: e.target.checked })}
              />
              <span>Index II Downloaded</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(stageInputs.certifiedCopyDownloaded)}
                onChange={(e) => setStageInputs({ ...stageInputs, certifiedCopyDownloaded: e.target.checked })}
              />
              <span>Certified Copy Downloaded</span>
            </label>
          </div>
        )}

        {(sc === 'ATS_ADMIN_SCAN' || sc === 'SD_ADMIN_SCAN') && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(stageInputs.scanCompleted)}
                onChange={(e) => setStageInputs({ ...stageInputs, scanCompleted: e.target.checked })}
              />
              <span>Document Scan Completed</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(stageInputs.accountsCopyGiven)}
                onChange={(e) => setStageInputs({ ...stageInputs, accountsCopyGiven: e.target.checked })}
              />
              <span>Copy Given to Accounts</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(stageInputs.salesCloseConfirmed)}
                onChange={(e) => setStageInputs({ ...stageInputs, salesCloseConfirmed: e.target.checked })}
              />
              <span>Sales Close Confirmation *</span>
            </label>
          </div>
        )}

        {(sc === 'ATS_SCAN_CHECK' || sc === 'SD_SCAN_CHECK_HANDOVER') && (
          <div className="flex flex-wrap gap-5 items-end">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(stageInputs.scanVerified)}
                onChange={(e) => setStageInputs({ ...stageInputs, scanVerified: e.target.checked })}
              />
              <span>Scan Verified (Correct doc, unit, customer & Drive path)</span>
            </label>
            {sc === 'SD_SCAN_CHECK_HANDOVER' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Handover Date *</label>
                <input
                  type="date"
                  value={stageInputs.handoverDate ?? ''}
                  onChange={(e) => setStageInputs({ ...stageInputs, handoverDate: e.target.value })}
                  className="h-9 px-3 border border-slate-300 rounded-md text-xs"
                />
              </div>
            )}
          </div>
        )}

        {sc === 'ATS_CUSTOMER_HANDOVER' && (
          <div className="max-w-xs">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Document Handover Date *</label>
            <input
              type="date"
              value={stageInputs.handoverDate ?? ''}
              onChange={(e) => setStageInputs({ ...stageInputs, handoverDate: e.target.value })}
              className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs"
            />
          </div>
        )}

        {def.requiredDocTypes?.length > 0 && (
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <span>
              Required document(s):{' '}
              <span className="font-medium text-slate-900">
                {def.requiredDocTypes.map((dt: DocType) => DOC_TYPE_LABELS[dt] ?? dt).join(', ')}
              </span>
              {def.requiredDocTypes.every((dt: DocType) => docs.some((d) => d.docType === dt))
                ? ' — Uploaded'
                : ' — Missing (upload before advancing)'}
            </span>
            <button
              type="button"
              onClick={() => {
                setUploadDocType(def.requiredDocTypes[0]);
                setUploadOpen(true);
              }}
              className="text-[#1E3A5F] font-medium underline cursor-pointer"
            >
              Upload Document
            </button>
          </div>
        )}

        {def.sendBackTargets?.length > 1 && (
          <div className="max-w-sm">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Send-Back Target (if sending back)</label>
            <select
              value={sendBackTarget || def.sendBackTargets[0]}
              onChange={(e) => setSendBackTarget(e.target.value)}
              className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs bg-white"
            >
              {def.sendBackTargets.map((tc: string) => {
                const td = getStageDef(wf.workflowType as WorkflowType, tc, customStageOverrides);
                return (
                  <option key={tc} value={tc}>
                    {td?.name ?? tc}
                  </option>
                );
              })}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Formal Workflow Remark {def.sendBackTargets?.length > 0 ? '(Mandatory for Send Back / Exceptions)' : '(Optional)'}
          </label>
          <textarea
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            rows={2}
            placeholder="Record formal approval note, Garvi remark, or mandatory Send Back reason..."
            className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runTransition(wf, def.forwardActionCode ?? 'COMPLETE')}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md cursor-pointer disabled:opacity-50"
          >
            {def.actionLabel ?? 'Complete Stage'}
          </button>

          {def.sendBackTargets?.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runTransition(wf, 'SEND_BACK')}
              className="px-4 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md cursor-pointer disabled:opacity-50"
            >
              Send Back
            </button>
          )}

          {def.isSkippableByException && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runTransition(wf, 'SKIP_BY_EXCEPTION')}
              className="px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer disabled:opacity-50"
            >
              Management Permission to Skip Download
            </button>
          )}
        </div>
      </div>
    );
  };

  // Control Sheet items (§§81–82)
  const controlSheetSections = useMemo(() => {
    const wfByType = new Map(workflowsList.map((w) => [w.workflowType, w]));
    const latestActionFor = (wfType: string, stageCode: string) => {
      const wf = wfByType.get(wfType);
      if (!wf) return null;
      const matches = actions.filter((a) => a.workflowId === wf.id && a.fromStageCode === stageCode);
      return matches[matches.length - 1] ?? null;
    };

    const buildRows = (wfType: WorkflowType) => {
      const def = resolvedDefs[wfType] ?? WORKFLOW_DEFINITIONS[wfType];
      const wf = wfByType.get(wfType);
      return def.stages
        .filter((s) => !s.isTerminal)
        .map((s) => {
          const act = latestActionFor(wfType, s.code);
          let status = 'Pending';
          if (wf?.status === 'SKIPPED_NOT_APPLICABLE') status = 'Skipped — Direct Sale Deed';
          else if (act?.actionCode === 'SKIP_BY_EXCEPTION') status = 'Exception (Mgmt Skip)';
          else if (act?.actionCode === 'SEND_BACK') status = 'Sent Back';
          else if (act) status = 'Completed';
          else if (!wf) status = 'Not Applicable';
          else if (wf.currentStageCode === s.code) status = 'Pending';
          return {
            stage: s.name,
            role: ROLE_TITLES[s.nominalRole],
            status,
            actualUser: act?.actualUserName ?? '—',
            actingNote: act?.isActingRole ? `Acting as ${ROLE_TITLES[act.nominalRoleCode as RoleCode] ?? act.nominalRoleCode}` : '',
            at: act?.createdAt ? formatDateTime(act.createdAt) : '—',
            remark: act?.remark || (wf?.status === 'SKIPPED_NOT_APPLICABLE' ? 'ATS Not Required — Direct Sale Deed' : '—'),
          };
        });
    };

    return [
      { title: 'Unit Allocation', rows: buildRows('ALLOCATION') },
      { title: 'Agreement to Sale (ATS)', rows: buildRows('ATS') },
      { title: 'Sale Deed', rows: buildRows('SALE_DEED') },
    ];
  }, [workflowsList, actions]);

  const openExceptions = finExceptions.filter((e) => e.status === 'OPEN');

  return (
    <div className="space-y-5">
      {/* Top Action Bar (hidden when printing Control Sheet) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('CONTROL_SHEET');
              setTimeout(() => window.print(), 100);
            }}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Control Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Doc</span>
          </button>
          {(effectiveRoles.includes('CRM') || isSuperAdmin) && !tx.isCancelled && !tx.isSuperseded && (
            <>
              <button
                type="button"
                onClick={() => setChangeOpen('UNIT_CHANGE')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Unit Change
              </button>
              <button
                type="button"
                onClick={() => setChangeOpen('CUSTOMER_CHANGE')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Customer Change
              </button>
              <button
                type="button"
                onClick={() => setChangeOpen('CANCELLATION')}
                className="px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
              >
                Cancellation
              </button>
            </>
          )}
        </div>
      </div>

      {banner && <AlertBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />}

      {/* Transaction Header & 5-Dimension Status Model (§103) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono">{tx.txCode}</span>
              <span aria-hidden="true">·</span>
              <span>{tx.projectName}</span>
              <span aria-hidden="true">·</span>
              <span>{tx.bookedByName} ({tx.bookingSourceName})</span>
              {tx.isDirectSaleDeed && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#1E3A5F]">Direct Sale Deed</span>
                </>
              )}
              {tx.financialLocked && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    <Lock className="w-3 h-3" /> Financials Locked
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-1 text-xl font-semibold text-slate-900">
              {tx.unitNumber} — {tx.customerName}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Sale Deed Value: <span className="font-mono tabular-nums text-slate-900 font-medium">{formatINR(tx.saleDeedValue)}</span>
              <span className="mx-2">·</span>
              Plan: {tx.paymentPlanName}
              <span className="mx-2">·</span>
              Assigned CRM: {tx.assignedCrmName}
            </p>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-slate-500">Physical Document Currently With</div>
            <div className="text-sm font-semibold text-slate-900">
              {PHYSICAL_HOLDER_LABELS[tx.currentPhysicalHolderType as PhysicalHolderType] ?? tx.currentPhysicalHolderType}
            </div>
            <div className="text-[11px] text-slate-500">{tx.currentPhysicalDocLabel}</div>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 md:grid-cols-5 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Workflow Status</div>
            <div className="mt-0.5"><StatusText status={tx.workflowStatus} /></div>
          </div>
          <div>
            <div className="text-slate-500">Document Status</div>
            <div className="mt-0.5"><StatusText status={tx.documentStatus} /></div>
          </div>
          <div>
            <div className="text-slate-500">Financial Compliance</div>
            <div className="mt-0.5"><StatusText status={tx.financialComplianceStatus} /></div>
          </div>
          <div>
            <div className="text-slate-500">Handover Status</div>
            <div className="mt-0.5"><StatusText status={tx.handoverStatus} /></div>
          </div>
          <div>
            <div className="text-slate-500">Overall Transaction</div>
            <div className="mt-0.5"><StatusText status={tx.overallStatus} /></div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="no-print flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        {(
          [
            ['WORKFLOW', 'Workflow & Actions'],
            ['CONTROL_SHEET', 'Control Sheet'],
            ['TIMELINE', 'Timeline'],
            ['DOCS_CUSTODY', `Docs & Custody (${docs.length})`],
            ['FINANCIALS', `Financials${openExceptions.length ? ` (${openExceptions.length} Pending)` : ''}`],
            ['COMMENTS_AUDIT', `Comments & Audit (${auditList.length})`],
          ] as Array<[DetailTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
              tab === key
                ? 'border-[#1E3A5F] text-[#1E3A5F]'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'WORKFLOW' && (
        <div className="space-y-4">
          {tx.isDirectSaleDeed && (
            <div className="bg-slate-100 border border-slate-200 rounded-md px-4 py-2.5 text-xs text-slate-800">
              <span className="font-semibold">ATS Not Required — Direct Sale Deed.</span> Remark: {tx.directSaleDeedRemark}
            </div>
          )}

          {activeWorkflows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">No active workflow stage pending</div>
              <p className="text-xs text-slate-500">
                Overall Status: <StatusText status={tx.overallStatus} />.
                {openExceptions.length > 0 && ' Resolve pending financial receipts in the Financials tab to close the transaction.'}
              </p>
            </div>
          ) : (
            activeWorkflows.map((wf) => (
              <div key={wf.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      {WORKFLOW_DEFINITIONS[wf.workflowType as WorkflowType]?.label ?? wf.workflowType} · Version{' '}
                      <span className="font-mono">v{wf.version}</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                      {wf.stageDef?.name ?? wf.currentStageCode}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Required Role:{' '}
                      <span className="font-medium text-slate-800">
                        {ROLE_TITLES[(wf.stageDef?.effectiveNominalRole ?? wf.currentNominalRole) as RoleCode] ?? wf.currentNominalRole}
                      </span>
                      {wf.stageDef?.standingActingRoles?.length > 0 && (
                        <span>
                          {' '}· Permitted acting: {wf.stageDef.standingActingRoles.map((r: RoleCode) => ROLE_TITLES[r]).join(', ')}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <StatusText status={wf.lastSentBackFlag ? 'Sent Back' : wf.status} />
                    <div className="text-[11px] text-slate-500 mt-0.5">Entered {formatDate(wf.stageEnteredAt)}</div>
                  </div>
                </div>

                {wf.lastSentBackFlag && wf.lastRemark && (
                  <AlertBanner tone="warning" message={`Sent back with remark: "${wf.lastRemark}"`} />
                )}

                {renderStageControls(wf)}
              </div>
            ))
          )}

          {/* Three Separate Management Approval Gates (§22) */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-xs font-semibold text-slate-700 mb-3">Three Independent Management Approval Gates</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {(
                [
                  ['ALLOC_MGMT', '1. Unit Allocation Approval'],
                  ['ATS_MGMT', '2. ATS Execution Approval'],
                  ['SD_MGMT', '3. Sale Deed Execution Approval'],
                ] as const
              ).map(([code, title]) => {
                const match = approvals.filter((a) => a.approvalGateCode === code).slice(-1)[0];
                const skipped = code === 'ATS_MGMT' && tx.isDirectSaleDeed;
                return (
                  <div key={code} className="border border-slate-200 rounded-md p-3">
                    <div className="font-medium text-slate-900">{title}</div>
                    <div className="mt-1">
                      <StatusText
                        status={skipped ? 'Not Applicable — Direct Sale Deed' : match ? match.decision : 'Pending'}
                      />
                    </div>
                    {match && (
                      <div className="mt-1 text-[11px] text-slate-500">
                        {match.actualUserName} · {formatDateTime(match.decidedAt)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Super Admin Reopen option for completed workflows (§61) */}
          {isSuperAdmin && workflowsList.some((w) => w.status === 'COMPLETED') && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">Super Admin Recovery:</span> Reopen a completed workflow with a mandatory reason (preserves all history).
              </div>
              <div className="flex flex-wrap gap-2">
                {workflowsList
                  .filter((w) => w.status === 'COMPLETED')
                  .map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        const stages = (resolvedDefs[w.workflowType as WorkflowType] ?? WORKFLOW_DEFINITIONS[w.workflowType as WorkflowType])?.stages.filter((s) => !s.isTerminal) ?? [];
                        setReopenTargetWf(w);
                        setReopenStage(stages[stages.length - 1]?.code ?? '');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reopen {w.workflowType}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'CONTROL_SHEET' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Transaction Control Sheet</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {tx.projectName} · Unit {tx.unitNumber} · {tx.customerName} · {tx.txCode}
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>Overall: <StatusText status={tx.overallStatus} /></div>
              <div>Printed {formatDateTime(new Date())}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-slate-200 pb-4">
            <div><span className="text-slate-500">Client Conf. Date:</span> <span className="font-mono">{formatDate(tx.clientConfirmationDate)}</span></div>
            <div><span className="text-slate-500">Onboarding Date:</span> <span className="font-mono">{formatDate(tx.onboardingDate)}</span></div>
            <div><span className="text-slate-500">Source:</span> {tx.bookingSourceName}</div>
            <div><span className="text-slate-500">Booked By:</span> {tx.bookedByName}</div>
            <div><span className="text-slate-500">Sale Deed Value:</span> <span className="font-mono">{formatINR(tx.saleDeedValue)}</span></div>
            <div><span className="text-slate-500">KYC Captured:</span> {tx.kycCaptured ? 'Yes' : 'No'}</div>
            <div><span className="text-slate-500">Direct SD:</span> {tx.isDirectSaleDeed ? 'Yes' : 'No'}</div>
            <div><span className="text-slate-500">Financials Locked:</span> {tx.financialLocked ? 'Yes' : 'No'}</div>
          </div>

          {controlSheetSections.map((sec) => (
            <div key={sec.title} className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-800">{sec.title}</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-3">Checkpoint</th>
                      <th className="py-2 px-3">Role</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Actual User</th>
                      <th className="py-2 px-3">Date/Time</th>
                      <th className="py-2 px-3">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sec.rows.map((r) => (
                      <tr key={r.stage}>
                        <td className="py-2 px-3 font-medium text-slate-900">{r.stage}</td>
                        <td className="py-2 px-3 text-slate-600">{r.role}</td>
                        <td className="py-2 px-3"><StatusText status={r.status} /></td>
                        <td className="py-2 px-3 text-slate-800">
                          {r.actualUser}
                          {r.actingNote && <div className="text-[10px] text-amber-700">{r.actingNote}</div>}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{r.at}</td>
                        <td className="py-2 px-3 text-slate-600">{r.remark}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'TIMELINE' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Workflow Progression Timeline</h2>
          <div className="space-y-2.5">
            {workflowsList.map((wf) => (
              <div key={wf.id} className="border border-slate-200 rounded-md p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900">
                    {WORKFLOW_DEFINITIONS[wf.workflowType as WorkflowType]?.label ?? wf.workflowType}
                  </div>
                  <StatusText
                    status={wf.status === 'SKIPPED_NOT_APPLICABLE' ? 'ATS Not Required — Direct Sale Deed' : wf.status}
                    className="text-xs"
                  />
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {wf.status === 'SKIPPED_NOT_APPLICABLE'
                    ? 'ATS Skipped — Direct Sale Deed Case. ATS never appeared as pending.'
                    : `Current stage: ${wf.stageDef?.name ?? wf.currentStageCode} · Entered ${formatDateTime(wf.stageEnteredAt)}`}
                </div>
              </div>
            ))}
          </div>

          <h3 className="text-xs font-semibold text-slate-700 pt-2">Recorded Actions</h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
            {actions.length === 0 ? (
              <div className="px-4 py-6 text-xs text-slate-500 text-center">No transitions recorded yet.</div>
            ) : (
              actions.map((a) => (
                <div key={a.id} className="px-4 py-3 text-xs flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">
                      {a.actionCode.replace(/_/g, ' ')} · <span className="font-mono text-[11px]">{a.fromStageCode} → {a.toStageCode}</span>
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Nominal: {ROLE_TITLES[a.nominalRoleCode as RoleCode] ?? a.nominalRoleCode} · Actual: {a.actualUserName} ({ROLE_TITLES[a.actualRoleCode as RoleCode] ?? a.actualRoleCode})
                      {a.isActingRole && <span className="ml-1.5 text-amber-700 font-medium">Acting role</span>}
                    </div>
                    {a.remark && <div className="text-slate-500 mt-0.5">Remark: {a.remark}</div>}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 whitespace-nowrap">{formatDateTime(a.createdAt)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'DOCS_CUSTODY' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Versioned Documents (Google Drive Archive)</h2>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] rounded-md cursor-pointer"
              >
                Upload / Replace
              </button>
            </div>
            {docs.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-xs text-slate-500 text-center">
                No documents uploaded yet.
              </div>
            ) : (
              docs.map((d) => (
                <div key={d.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      <span>{DOC_TYPE_LABELS[d.docType as DocType] ?? d.docType}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">Latest v{d.currentVersionNo}</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {(d.versions ?? []).map((v: any) => (
                      <div key={v.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-mono text-[11px] text-slate-800">v{v.versionNo} · {v.storedFilename}</div>
                          <div className="text-[11px] text-slate-500">
                            Drive ID: <span className="font-mono">{v.driveFileId}</span> · {v.uploadedByName} · {formatDateTime(v.uploadedAt)}
                          </div>
                          {v.replaceReason && <div className="text-[11px] text-slate-500">Reason: {v.replaceReason}</div>}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadVersion(v.id, v.storedFilename)}
                          className="text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                        >
                          Download
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Record Physical Document Movement</h2>
              <form onSubmit={handleCustodyMove} className="space-y-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Document / File Label</label>
                  <input
                    type="text"
                    required
                    value={custodyDocLabel}
                    onChange={(e) => setCustodyDocLabel(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Handed Over To</label>
                  <select
                    value={custodyTo}
                    onChange={(e) => setCustodyTo(e.target.value as PhysicalHolderType)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
                  >
                    {PHYSICAL_HOLDER_TYPES.map((ht) => (
                      <option key={ht} value={ht}>{PHYSICAL_HOLDER_LABELS[ht]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Remark</label>
                  <input
                    type="text"
                    value={custodyRemark}
                    onChange={(e) => setCustodyRemark(e.target.value)}
                    placeholder="e.g. Sent for customer signature"
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-9 text-xs font-medium text-white bg-[#1E3A5F] rounded-md cursor-pointer disabled:opacity-50"
                >
                  Log Physical Handover
                </button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                Physical Custody History
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {custodyLogs.length === 0 ? (
                  <div className="px-4 py-5 text-xs text-slate-500 text-center">No physical movements logged yet.</div>
                ) : (
                  custodyLogs.map((cl) => (
                    <div key={cl.id} className="px-4 py-2.5 text-xs">
                      <div className="font-medium text-slate-900">
                        {cl.fromHolderLabel} → {cl.toHolderLabel}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {cl.documentLabel} · {cl.recordedByName} · {formatDateTime(cl.movedAt)}
                      </div>
                      {cl.remark && <div className="text-[11px] text-slate-600">{cl.remark}</div>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'FINANCIALS' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Baseline Financial Components</h2>
                <p className="text-xs text-slate-500">
                  {tx.financialLocked ? 'Locked after Unit Allocation Management Approval. Only Super Admin can modify.' : 'Editable while in Allocation Draft.'}
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setOverrideOpen(true)}
                  className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Super Admin Override</span>
                </button>
              )}
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-4">Component</th>
                  <th className="py-2 px-4 text-right">Amount</th>
                  <th className="py-2 px-4">CFO Receipt Status</th>
                  <th className="py-2 px-4">Verified By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FINANCIAL_COMPONENTS.map((code) => {
                  const ver = finVerifications.find((v) => v.componentCode === code);
                  const val = tx.financials?.[FINANCIAL_FIELD_MAP[code]];
                  return (
                    <tr key={code}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{FINANCIAL_COMPONENT_LABELS[code]}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">{formatINR(val)}</td>
                      <td className="py-2.5 px-4">
                        <StatusText status={ver ? ver.receiptStatus : 'Not Verified Yet'} />
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{ver?.verifiedByName ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {finExceptions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
                Financial Exceptions ({openExceptions.length} Open)
              </div>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-4">Component</th>
                    <th className="py-2 px-4 text-right">Pending Amount</th>
                    <th className="py-2 px-4">Status</th>
                    <th className="py-2 px-4">Created / Resolved</th>
                    <th className="py-2 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {finExceptions.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{ex.componentLabel}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(ex.pendingAmount)}</td>
                      <td className="py-2.5 px-4"><StatusText status={ex.status} /></td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {formatDateTime(ex.createdAt)}
                        {ex.resolvedAt && ` · Resolved by ${ex.resolvedByName}`}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {ex.status === 'OPEN' && (effectiveRoles.includes('CFO') || effectiveRoles.includes('MANAGEMENT') || isSuperAdmin) && (
                          <button
                            type="button"
                            onClick={() => setResolveExTarget(ex)}
                            className="text-[#1E3A5F] font-medium hover:underline cursor-pointer"
                          >
                            Confirm Receipt
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {loanCheques.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
              <div className="font-semibold text-slate-900">Recorded Loan Cheques</div>
              {loanCheques.map((lc) => (
                <div key={lc.id} className="text-slate-600">
                  {lc.bankName} · Cheque {lc.chequeNumber} · <span className="font-mono">{formatINR(lc.amount)}</span> · {formatDate(lc.chequeDate)}
                </div>
              ))}
            </div>
          )}

          {finChanges.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
                Super Admin Financial Change Log
              </div>
              <div className="divide-y divide-slate-100">
                {finChanges.map((fc) => (
                  <div key={fc.id} className="px-4 py-3 text-xs">
                    <div className="font-medium text-slate-900">
                      {fc.fieldName}: <span className="font-mono">{formatINR(fc.oldValue)} → {formatINR(fc.newValue)}</span> (diff {formatINR(fc.difference)})
                    </div>
                    <div className="text-slate-500">
                      {fc.changedByName} · {formatDateTime(fc.changedAt)} · Reason: {fc.reason}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'COMMENTS_AUDIT' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Internal Comments & @Mentions</h2>
            <form onSubmit={handlePostComment} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
              <textarea
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                rows={3}
                placeholder="Write a note... Mention @CRM, @CFO, @MANAGEMENT, @LEGAL_MANAGER to notify them."
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
              />
              <button
                type="submit"
                disabled={busy || !commentBody.trim()}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post Comment</span>
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
              {commentsList.length === 0 ? (
                <div className="px-4 py-6 text-xs text-slate-500 text-center">No internal comments yet.</div>
              ) : (
                commentsList.map((c) => (
                  <div key={c.id} className="px-4 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{c.authorName}</span>
                      <span className="font-mono text-[10px] text-slate-400">{formatDateTime(c.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-slate-700 whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))
              )}
            </div>

            {customers.length > 1 && (
              <div className="bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-1.5">
                <div className="font-semibold text-slate-900">Customer Ownership History</div>
                {customers.map((c) => (
                  <div key={c.id} className="text-slate-600">
                    v{c.versionNo}: <span className="font-medium text-slate-900">{c.customerName}</span> {c.isCurrent ? '(Current)' : '(Historical)'}
                  </div>
                ))}
              </div>
            )}

            {overrides.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-1.5">
                <div className="font-semibold text-slate-900">Management Skip Exceptions</div>
                {overrides.map((o) => (
                  <div key={o.id} className="text-slate-600">
                    {o.exceptionCode} by {o.grantedByName} · {o.reason}
                  </div>
                ))}
              </div>
            )}

            {changeRequests.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-1.5">
                <div className="font-semibold text-slate-900">Controlled Change Requests</div>
                {changeRequests.map((cr) => (
                  <div key={cr.id} className="text-slate-600">
                    {cr.requestType.replace(/_/g, ' ')} — <StatusText status={cr.status} /> · {cr.reason}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Immutable Audit Trail</h2>
            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
              {auditList.length === 0 ? (
                <div className="px-4 py-6 text-xs text-slate-500 text-center">No audit entries.</div>
              ) : (
                auditList.map((a) => (
                  <div key={a.id} className="px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{a.action}</span>
                      <span className="font-mono text-[10px] text-slate-500">{formatDateTime(a.createdAt)}</span>
                    </div>
                    <div className="mt-0.5 text-slate-600">
                      {a.actorName} ({a.actualRoleCode})
                      {a.nominalRoleCode && ` · Nominal: ${a.nominalRoleCode}`}
                      {a.isActingRole && <span className="ml-1 text-amber-700 font-medium">Acting</span>}
                    </div>
                    {(a.previousStage || a.newStage) && (
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {a.previousStage || '—'} → {a.newStage || '—'}
                      </div>
                    )}
                    {a.remark && <div className="mt-0.5 text-slate-700">Remark: {a.remark}</div>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      {uploadOpen && (
        <Modal
          title="Upload Versioned Document"
          subtitle="Files are stored with Google Drive references and versioned — never silently overwritten."
          onClose={() => setUploadOpen(false)}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleUploadDocument} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Document Type</label>
              <select
                value={uploadDocType}
                onChange={(e) => setUploadDocType(e.target.value as DocType)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
              >
                {DOC_TYPES.map((dt) => (
                  <option key={dt} value={dt}>{DOC_TYPE_LABELS[dt]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">File</label>
              <input
                type="file"
                required
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs"
              />
            </div>
            {docs.some((d) => d.docType === uploadDocType) && (
              <div>
                <label className="block text-[11px] font-medium text-amber-800 mb-1">Replacement Reason (Mandatory) *</label>
                <input
                  type="text"
                  required
                  value={replaceReason}
                  onChange={(e) => setReplaceReason(e.target.value)}
                  placeholder="Why is a new version being uploaded?"
                  className="w-full h-9 px-3 border border-amber-300 rounded-md"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setUploadOpen(false)} className="px-3.5 py-2 border border-slate-200 rounded-md cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3.5 py-2 bg-[#1E3A5F] text-white rounded-md cursor-pointer disabled:opacity-50">
                Upload
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Super Admin Financial Override Modal */}
      {overrideOpen && (
        <Modal
          title="Super Admin Financial Override"
          subtitle="Locked amounts are audited and immediately notify CFO and Management."
          onClose={() => setOverrideOpen(false)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleFinancialOverride} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Component</label>
              <select
                value={overrideField}
                onChange={(e) => setOverrideField(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
              >
                {FINANCIAL_COMPONENTS.map((code) => (
                  <option key={code} value={FINANCIAL_FIELD_MAP[code]}>
                    {FINANCIAL_COMPONENT_LABELS[code]} (current: {formatINR(tx.financials?.[FINANCIAL_FIELD_MAP[code]])})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">New Amount (INR) *</label>
              <input
                type="number"
                required
                min={0}
                value={overrideValue}
                onChange={(e) => setOverrideValue(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Mandatory Reason *</label>
              <textarea
                required
                minLength={5}
                rows={2}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOverrideOpen(false)} className="px-3.5 py-2 border border-slate-200 rounded-md cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3.5 py-2 bg-amber-700 text-white rounded-md cursor-pointer disabled:opacity-50">
                Apply Override & Notify
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Resolve Financial Exception Modal */}
      {resolveExTarget && (
        <Modal
          title={`Confirm Receipt — ${resolveExTarget.componentLabel}`}
          subtitle={`Pending amount: ${formatINR(resolveExTarget.pendingAmount)}`}
          onClose={() => setResolveExTarget(null)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleResolveException} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Confirmation Remark / Receipt Ref</label>
              <textarea
                rows={2}
                value={resolveRemark}
                onChange={(e) => setResolveRemark(e.target.value)}
                placeholder="e.g. NEFT receipt verified"
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResolveExTarget(null)} className="px-3.5 py-2 border border-slate-200 rounded-md cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3.5 py-2 bg-emerald-700 text-white rounded-md cursor-pointer disabled:opacity-50">
                Confirm Receipt Received
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reopen Workflow Modal */}
      {reopenTargetWf && (
        <Modal
          title={`Reopen ${reopenTargetWf.workflowType} Workflow`}
          subtitle="All historical actions and approvals remain intact."
          onClose={() => setReopenTargetWf(null)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleReopenWorkflow} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Target Stage</label>
              <select
                value={reopenStage}
                onChange={(e) => setReopenStage(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
              >
                {((resolvedDefs[reopenTargetWf.workflowType as WorkflowType] ?? WORKFLOW_DEFINITIONS[reopenTargetWf.workflowType as WorkflowType])?.stages ?? [])
                  .filter((s) => !s.isTerminal)
                  .map((s) => (
                    <option key={s.code} value={s.code}>{s.name}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Mandatory Reason *</label>
              <textarea
                required
                minLength={5}
                rows={2}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReopenTargetWf(null)} className="px-3.5 py-2 border border-slate-200 rounded-md cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3.5 py-2 bg-amber-700 text-white rounded-md cursor-pointer disabled:opacity-50">
                Reopen Workflow
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Controlled Change Request Modal (Cancellation / Unit Change / Customer Change) */}
      {changeOpen && (
        <Modal
          title={
            changeOpen === 'CANCELLATION'
              ? 'Controlled Cancellation Request'
              : changeOpen === 'UNIT_CHANGE'
              ? 'Unit Change Request'
              : 'Customer Change Request'
          }
          subtitle="Historical records, documents, and audit entries are permanently preserved."
          onClose={() => setChangeOpen(null)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleChangeRequestSubmit} className="space-y-3 text-xs">
            {changeOpen === 'UNIT_CHANGE' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Proposed New Unit *</label>
                <select
                  required
                  value={changeNewUnitId}
                  onChange={(e) => setChangeNewUnitId(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
                >
                  <option value="">Select available unit...</option>
                  {availableUnitsForChange.map((u: any) => (
                    <option key={u.id} value={u.id}>{u.unitNumber} ({u.unitType})</option>
                  ))}
                </select>
              </div>
            )}

            {changeOpen === 'CUSTOMER_CHANGE' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Proposed New Customer Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={changeNewCustomerName}
                  onChange={(e) => setChangeNewCustomerName(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-md"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Mandatory Reason *</label>
              <textarea
                required
                minLength={5}
                rows={2}
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={changeFinancialImp}
                onChange={(e) => setChangeFinancialImp(e.target.checked)}
              />
              <span>Has financial / refund implication (routes through CFO)</span>
            </label>

            {changeFinancialImp && (
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Financial Impact Summary</label>
                <input
                  type="text"
                  value={changeFinancialText}
                  onChange={(e) => setChangeFinancialText(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-md"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setChangeOpen(null)} className="px-3.5 py-2 border border-slate-200 rounded-md cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3.5 py-2 bg-[#1E3A5F] text-white rounded-md cursor-pointer disabled:opacity-50">
                Submit Request
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
