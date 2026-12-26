import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Plus } from 'lucide-react';
import { InfoHint, KpiMetric, LoadingRows, StatusText, TermHelp } from './ui.tsx';
import { formatDate } from '../shared/types.ts';
import { GLOSSARY } from '../shared/glossary.ts';

export function DashboardView({
  data,
  loading,
  canCreateAllocation,
  onOpenTransaction,
  onNewAllocation,
  onOpenFinancialDashboard,
  onOpenRoleFilter,
}: {
  data: any;
  loading: boolean;
  canCreateAllocation: boolean;
  onOpenTransaction: (id: string) => void;
  onNewAllocation: () => void;
  onOpenFinancialDashboard: () => void;
  onOpenRoleFilter: (role: string) => void;
}) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('ALL');
  const [filterMode, setFilterMode] = useState<'ALL' | 'PENDING' | 'EXCEPTIONS' | 'DIRECT_SD'>('ALL');

  const filteredUnits = useMemo(() => {
    const list: any[] = data?.unitsTable ?? [];
    return list.filter((t) => {
      if (selectedProjectId !== 'ALL' && t.projectId !== selectedProjectId) return false;
      if (filterMode === 'PENDING' && !t.activeWorkflow) return false;
      if (filterMode === 'EXCEPTIONS' && t.openExceptionsCount === 0) return false;
      if (filterMode === 'DIRECT_SD' && !t.isDirectSaleDeed) return false;
      return true;
    });
  }, [data, selectedProjectId, filterMode]);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <LoadingRows rows={6} />
      </div>
    );
  }

  const u = data.unitSummary;
  const ex = data.exceptionSummary;
  const projects: any[] = data.projectSummary ?? [];
  const roleQueue: any[] = data.workflowPendingByRole ?? [];

  const chartData = projects.map((p) => ({
    name: p.code,
    Available: p.available,
    'In Progress': p.pending,
    Done: p.completed,
    'Unpaid Fees': p.financialExceptions,
  }));

  return (
    <div className="space-y-7">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Overview Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            See where every flat is, who needs to act next, who holds the paper folder, and which payments are still unpaid.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenFinancialDashboard}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            Payment Summary
          </button>
          {canCreateAllocation && (
            <button
              type="button"
              onClick={onNewAllocation}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Booking</span>
            </button>
          )}
        </div>
      </div>

      {/* Unit Summary Strip */}
      <section>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-2.5">
          <span>Unit Summary</span>
          <InfoHint tip="Counts update automatically from each deal's current step. Nobody edits unit status manually." />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiMetric
            label="Total Units"
            value={u.totalUnits}
            sub={`${u.available} available`}
            helpTip="Total flats/units across all active projects."
          />
          <KpiMetric
            label="Booking Waiting"
            value={u.allocationPending}
            tone={u.allocationPending > 0 ? 'accent' : 'default'}
            helpTip={GLOSSARY.allocation}
          />
          <KpiMetric
            label="ATS in Progress"
            value={u.ats}
            tone="accent"
            helpTip={GLOSSARY.ats}
          />
          <KpiMetric
            label="Sale Deed Active"
            value={u.saleDeed}
            sub={`${u.directSaleDeed} direct`}
            helpTip={GLOSSARY.saleDeed}
          />
          <KpiMetric
            label="Completed"
            value={u.completed}
            tone="success"
            helpTip="Units where paperwork, payments, and buyer handover are all finished."
          />
          <KpiMetric
            label="Unpaid Items"
            value={ex.financialExceptions}
            sub={`${u.financialExceptions} unit(s) open`}
            tone={ex.financialExceptions > 0 ? 'warning' : 'default'}
            helpTip={GLOSSARY.pendingPayment}
            onClick={onOpenFinancialDashboard}
          />
        </div>
      </section>

      {/* Chart + Queue by Role */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <span>Units by Project</span>
              <InfoHint tip="Compares how many units are free, in progress, done, or have unpaid fees in each project." />
            </h2>
            <span className="text-xs text-slate-400">Updates automatically</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#E2E8F0' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Available" fill="#CBD5E1" radius={[3, 3, 0, 0]} />
                <Bar dataKey="In Progress" fill="#1E3A5F" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Done" fill="#16A34A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Unpaid Fees" fill="#D97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <span>Waiting by Team Role</span>
              <InfoHint tip="Shows how many deals are currently waiting for each job role to take action." />
            </h2>
            <span className="text-xs text-slate-400">Open tasks</span>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {roleQueue.map((r) => (
              <button
                key={r.roleCode}
                type="button"
                onClick={() => onOpenRoleFilter(r.roleTitle)}
                className="w-full py-2 flex items-center justify-between text-xs hover:bg-slate-50 px-1.5 -mx-1.5 rounded transition-colors cursor-pointer"
              >
                <span className="text-slate-700 font-medium">{r.roleTitle}</span>
                <span className={`font-mono tabular-nums font-semibold ${r.count > 0 ? 'text-[#1E3A5F]' : 'text-slate-400'}`}>
                  {r.count}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
            <div className="flex justify-between gap-1">
              <TermHelp tip={GLOSSARY.directSaleDeed} underline={false}>Direct Deeds</TermHelp>
              <span className="font-mono tabular-nums text-slate-800">{ex.directSaleDeed}</span>
            </div>
            <div className="flex justify-between gap-1">
              <TermHelp tip={GLOSSARY.skipDownload} underline={false}>Skipped Downloads</TermHelp>
              <span className="font-mono tabular-nums text-slate-800">{ex.managementOverrides}</span>
            </div>
            <div className="flex justify-between gap-1">
              <TermHelp tip={GLOSSARY.actingRole} underline={false}>Cover Approvals</TermHelp>
              <span className="font-mono tabular-nums text-slate-800">{ex.legalManagerActingCases}</span>
            </div>
            <div className="flex justify-between gap-1">
              <TermHelp tip={GLOSSARY.moneyLock} underline={false}>Price Edits</TermHelp>
              <span className="font-mono tabular-nums text-slate-800">{ex.superAdminFinancialChanges}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Project-Wise Summary Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Summary by Project</h2>
          <span className="text-xs text-slate-400">Click any project row to filter the unit list below</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 px-4">Project</th>
                <th className="py-2.5 px-3">
                  <TermHelp tip={GLOSSARY.buStatus} underline={false}>Permit (BU)</TermHelp>
                </th>
                <th className="py-2.5 px-3">
                  <TermHelp tip={GLOSSARY.directSaleDeed} underline={false}>Direct Deed</TermHelp>
                </th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">Free</th>
                <th className="py-2.5 px-3 text-right">
                  <TermHelp tip={GLOSSARY.ats} underline={false}>ATS</TermHelp>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <TermHelp tip={GLOSSARY.saleDeed} underline={false}>Sale Deed</TermHelp>
                </th>
                <th className="py-2.5 px-3 text-right">Done</th>
                <th className="py-2.5 px-4 text-right">
                  <TermHelp tip={GLOSSARY.pendingPayment} underline={false}>Unpaid</TermHelp>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => setSelectedProjectId((cur) => (cur === p.id ? 'ALL' : p.id))}
                  className={`cursor-pointer transition-colors ${selectedProjectId === p.id ? 'bg-slate-100' : 'hover:bg-slate-50'}`}
                >
                  <td className="py-2.5 px-4 font-medium text-slate-900">
                    {p.name} <span className="text-slate-400 font-mono font-normal">· {p.code}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{p.projectStatus}</td>
                  <td className="py-2.5 px-3 text-slate-600">{p.directSaleDeedApplicable ? 'Allowed' : 'No'}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.totalUnits}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">{p.available}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.ats}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.saleDeed}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">{p.completed}</td>
                  <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium ${p.financialExceptions > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
                    {p.financialExceptions}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unit-Wise Operational Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-900">All Deals by Unit</h2>
            {selectedProjectId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedProjectId('ALL')}
                className="text-xs text-[#1E3A5F] underline cursor-pointer"
              >
                Show all projects
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(
              [
                ['ALL', 'All'],
                ['PENDING', 'In Progress'],
                ['EXCEPTIONS', 'Unpaid Fees'],
                ['DIRECT_SD', 'Direct Deed'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterMode(k)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  filterMode === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[1040px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 px-4">Project · Unit</th>
                <th className="py-2.5 px-3">Buyer</th>
                <th className="py-2.5 px-3">
                  <TermHelp tip={GLOSSARY.workflow} underline={false}>Track</TermHelp>
                </th>
                <th className="py-2.5 px-3">
                  <TermHelp tip={GLOSSARY.stage} underline={false}>Current Step</TermHelp>
                </th>
                <th className="py-2.5 px-3">Who Acts Next</th>
                <th className="py-2.5 px-3">
                  <TermHelp tip={GLOSSARY.paperTracking} underline={false}>Paper File With</TermHelp>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <TermHelp tip="Number of days this deal has waited at the current step." underline={false}>Days</TermHelp>
                </th>
                <th className="py-2.5 px-3">
                  <TermHelp tip="Whether all required fees have been received and confirmed." underline={false}>Payments</TermHelp>
                </th>
                <th className="py-2.5 px-3">
                  <TermHelp tip="Combined status of paperwork, payments, and handover." underline={false}>Overall</TermHelp>
                </th>
                <th className="py-2.5 px-4 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUnits.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No deals match this filter.
                  </td>
                </tr>
              )}
              {filteredUnits.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => onOpenTransaction(t.id)}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <div className="font-semibold text-slate-900">{t.unitNumber}</div>
                    <div className="text-[11px] text-slate-500">{t.projectName} · <span className="font-mono">{t.txCode}</span></div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 max-w-[180px] truncate">{t.customerName}</td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                    {t.isDirectSaleDeed ? 'Direct Sale Deed' : t.activeWorkflow?.workflowType?.replace(/_/g, ' ') ?? 'Normal ATS'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 max-w-[190px] truncate">
                    {t.activeWorkflow ? t.activeWorkflow.stageName : t.workflowStatus}
                    {t.activeWorkflow?.lastSentBackFlag && <span className="text-amber-700 ml-1">· Sent Back</span>}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                    {t.activeWorkflow ? t.activeWorkflow.nominalRoleTitle : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                    {t.physicalHolderLabel}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {t.activeWorkflow ? t.activeWorkflow.daysPending : formatDate(t.updatedAt)}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <StatusText status={t.financialComplianceStatus} />
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <StatusText status={t.overallStatus} />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <span className="inline-flex items-center gap-1 text-[#1E3A5F] font-medium">
                      View <ArrowRight className="w-3 h-3" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
