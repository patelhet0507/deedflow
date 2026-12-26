import React, { useMemo, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import { AlertBanner, Modal } from './ui.tsx';

export function NewAllocationModal({
  masters,
  onClose,
  onCreated,
}: {
  masters: any;
  onClose: () => void;
  onCreated: (txId: string) => void;
}) {
  const activeProjects = useMemo(() => (masters?.projects ?? []).filter((p: any) => p.isActive), [masters]);
  const [projectId, setProjectId] = useState(activeProjects[0]?.id ?? '');
  const selectedProject = activeProjects.find((p: any) => p.id === projectId);

  const availableUnits = useMemo(
    () => (masters?.units ?? []).filter((u: any) => u.projectId === projectId && u.currentStatus === 'AVAILABLE' && u.isActive),
    [masters, projectId]
  );

  const [unitId, setUnitId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [bookingSourceId, setBookingSourceId] = useState(masters?.bookingSources?.[0]?.id ?? '');
  const [bookedById, setBookedById] = useState(masters?.bookedBy?.[0]?.id ?? '');
  const [paymentPlanId, setPaymentPlanId] = useState(masters?.paymentPlans?.[0]?.id ?? '');
  const [bookingReferenceRemark, setBookingReferenceRemark] = useState('');
  const [clientConfirmationDate, setClientConfirmationDate] = useState(new Date().toISOString().slice(0, 10));
  const [onboardingDate, setOnboardingDate] = useState(new Date().toISOString().slice(0, 10));
  const [saleDeedValue, setSaleDeedValue] = useState('4500000');
  const [kycCaptured, setKycCaptured] = useState(false);
  const [isDirectSaleDeed, setIsDirectSaleDeed] = useState(false);
  const [directSaleDeedRemark, setDirectSaleDeedRemark] = useState('');
  const [ccfFile, setCcfFile] = useState<File | null>(null);
  const [submitImmediately, setSubmitImmediately] = useState(false);

  const [fin, setFin] = useState({
    basicAmount: '4500000',
    gstAmount: '225000',
    runningMaintenance: '50000',
    maintenanceDeposit: '50000',
    stampDuty: '220500',
    legalFees: '15000',
    pngGasCharges: '10000',
    tdsAmount: '',
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!projectId || !unitId) {
      setError('Select a project and an available unit.');
      return;
    }
    if (customerName.trim().length < 2) {
      setError('Enter the customer name.');
      return;
    }
    if (isDirectSaleDeed && !selectedProject?.directSaleDeedApplicable) {
      setError('Direct Sale Deed is not enabled for the selected project in Project Master.');
      return;
    }
    if (isDirectSaleDeed && !directSaleDeedRemark.trim()) {
      setError('Direct Sale Deed requires a mandatory remark.');
      return;
    }

    setBusy(true);
    try {
      const createRes = await authFetch('/api/v1/transactions', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          unitId,
          customerName: customerName.trim(),
          bookingSourceId,
          bookedById,
          paymentPlanId,
          bookingReferenceRemark,
          clientConfirmationDate,
          onboardingDate,
          saleDeedValue,
          kycCaptured,
          isDirectSaleDeed,
          directSaleDeedRemark,
          financials: {
            ...fin,
            tdsAmount: fin.tdsAmount.trim() === '' ? null : fin.tdsAmount,
          },
        }),
      });
      const createJson = await createRes.json();
      if (!createRes.ok) {
        throw new Error(createJson?.error?.message ?? 'Failed to create allocation.');
      }

      const txId = createJson.transaction.id as string;
      const wfId = createJson.workflow.id as string;
      let wfVersion = Number(createJson.workflow.version);

      // Upload CCF if attached (§17, §21)
      if (ccfFile) {
        const fd = new FormData();
        fd.append('file', ccfFile);
        fd.append('docType', 'CCF');
        fd.append('workflowId', wfId);
        const upRes = await authFetch(`/api/v1/transactions/${txId}/documents`, {
          method: 'POST',
          body: fd,
        });
        const upJson = await upRes.json();
        if (!upRes.ok) {
          throw new Error(upJson?.error?.message ?? 'CCF upload failed. Draft saved; retry upload inside transaction.');
        }
      }

      // If user clicked "Create & Submit to CSO", validate strictly on server (§21)
      if (submitImmediately) {
        const trRes = await authFetch(`/api/v1/workflows/${wfId}/transition`, {
          method: 'POST',
          body: JSON.stringify({ expectedVersion: wfVersion, actionCode: 'SUBMIT' }),
        });
        const trJson = await trRes.json();
        if (!trRes.ok) {
          throw new Error(`Draft saved, but CSO submission blocked by server validation: ${trJson?.error?.message}`);
        }
      }

      onCreated(txId);
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="New Unit Allocation"
      subtitle="Initial booking, financial baseline (locks after Management Approval), CCF upload, and KYC checkpoint."
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Project *</span>
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setUnitId('');
                setIsDirectSaleDeed(false);
              }}
              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
              required
            >
              {activeProjects.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code}){p.directSaleDeedApplicable ? ' · Direct SD Enabled' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Available Unit *</span>
            <select
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
              required
            >
              <option value="">Select unit...</option>
              {availableUnits.map((u: any) => (
                <option key={u.id} value={u.id}>
                  {u.unitNumber} · {u.unitType} {u.areaSqft ? `(${u.areaSqft} sq ft)` : ''}
                </option>
              ))}
            </select>
            {availableUnits.length === 0 && (
              <span className="text-[11px] text-amber-700 mt-1 block">No available units in this project. Add units in Admin.</span>
            )}
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Client Name *</span>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Rakesh & Sunita Agarwal"
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
              required
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Sale Deed Value (₹) *</span>
            <input
              type="number"
              min="0"
              value={saleDeedValue}
              onChange={(e) => setSaleDeedValue(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
              required
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Source of Booking * (Master)</span>
            <select
              value={bookingSourceId}
              onChange={(e) => setBookingSourceId(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
            >
              {(masters?.bookingSources ?? []).filter((s: any) => s.isActive).map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Booked By * (Canonical Master)</span>
            <select
              value={bookedById}
              onChange={(e) => setBookedById(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
            >
              {(masters?.bookedBy ?? []).filter((b: any) => b.isActive).map((b: any) => (
                <option key={b.id} value={b.id}>{b.canonicalName} · {b.classification}</option>
              ))}
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Payment Plan * (Master)</span>
            <select
              value={paymentPlanId}
              onChange={(e) => setPaymentPlanId(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
            >
              {(masters?.paymentPlans ?? []).filter((p: any) => p.isActive).map((p: any) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Confirmation Date</span>
              <input
                type="date"
                value={clientConfirmationDate}
                onChange={(e) => setClientConfirmationDate(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md"
                required
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Onboarding Date</span>
              <input
                type="date"
                value={onboardingDate}
                onChange={(e) => setOnboardingDate(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md"
                required
              />
            </label>
          </div>
        </div>

        <label className="block text-xs">
          <span className="font-medium text-slate-700">Booking / Reference Remark (Operational note)</span>
          <input
            type="text"
            value={bookingReferenceRemark}
            onChange={(e) => setBookingReferenceRemark(e.target.value)}
            placeholder="e.g. Confirmation received through specific agent/reference person"
            className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
          />
        </label>

        {/* Financial Baseline (§18) */}
        <div className="border-t border-slate-200 pt-4">
          <div className="text-xs font-semibold text-slate-900 mb-2">Financial Baseline (8 Components — Locks after Allocation Approval)</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(
              [
                ['basicAmount', 'Basic Amount'],
                ['gstAmount', 'GST Amount'],
                ['runningMaintenance', 'Running Maint.'],
                ['maintenanceDeposit', 'Maint. Deposit'],
                ['stampDuty', 'Stamp Duty'],
                ['legalFees', 'Legal Fees'],
                ['pngGasCharges', 'PNG Gas Charges'],
                ['tdsAmount', 'TDS (blank = N/A)'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="block text-xs">
                <span className="text-slate-600">{label}</span>
                <input
                  type="number"
                  min="0"
                  value={fin[k]}
                  onChange={(e) => setFin((prev) => ({ ...prev, [k]: e.target.value }))}
                  placeholder={k === 'tdsAmount' ? 'N/A' : '0'}
                  className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Mandatory Controls (§17, §21, §26) */}
        <div className="border-t border-slate-200 pt-4 space-y-3">
          <div className="text-xs font-semibold text-slate-900">Mandatory Controls Before CSO Submission</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Client Confirmation Form (CCF Upload)</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setCcfFile(e.target.files?.[0] ?? null)}
                className="mt-1 w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
              />
            </label>

            <label className="flex items-start gap-2.5 text-xs pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={kycCaptured}
                onChange={(e) => setKycCaptured(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span className="text-slate-700">
                <strong>Customer KYC Captured</strong> (Checkbox confirmation — KYC document itself is not uploaded)
              </span>
            </label>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <label className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isDirectSaleDeed}
                disabled={!selectedProject?.directSaleDeedApplicable}
                onChange={(e) => setIsDirectSaleDeed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 disabled:opacity-40"
              />
              <span className="text-slate-700">
                <strong>Direct Sale Deed Case</strong> (Skips ATS permanently; ATS shown as Not Applicable)
                {!selectedProject?.directSaleDeedApplicable && (
                  <span className="block text-[11px] text-slate-400">Disabled for this project in Project Master.</span>
                )}
              </span>
            </label>
            {isDirectSaleDeed && (
              <input
                type="text"
                value={directSaleDeedRemark}
                onChange={(e) => setDirectSaleDeedRemark(e.target.value)}
                placeholder="Mandatory Direct Sale Deed remark (e.g. BU received — ATS not required)"
                className="w-full px-3 py-2 text-xs border border-amber-300 bg-amber-50/40 rounded-md"
                required
              />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            onClick={() => setSubmitImmediately(false)}
            className="px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer disabled:opacity-50"
          >
            {busy && !submitImmediately ? 'Saving...' : 'Save as Draft'}
          </button>
          <button
            type="submit"
            disabled={busy}
            onClick={() => setSubmitImmediately(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md cursor-pointer disabled:opacity-50"
          >
            {busy && submitImmediately ? 'Submitting...' : 'Create & Submit to CSO'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
