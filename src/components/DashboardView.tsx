import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Plus } from 'lucide-react';
import { KpiMetric, LoadingRows, StatusText } from './ui.tsx';
import { formatDate } from '../shared/types.ts';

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
    'In Process': p.pending,
    Completed: p.completed,
    'Fin. Exception': p.financialExceptions,
  }));

  return (
    <div className="space-y-7">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Executive Operations Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live status across projects, units, workflow queues, physical custody, and financial exceptions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenFinancialDashboard}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            Financial Dashboard
          </button>
          {canCreateAllocation && (
            <button
              type="button"
              onClick={onNewAllocation}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Allocation</span>
            </button>
          )}
        </div>
      </div>

      {/* §78 Unit Summary Strip */}
      <section>
        <div className="text-xs font-semibold text-slate-500 mb-2.5">Unit Summary</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiMetric label="Total Units" value={u.totalUnits} sub={`${u.available} available`} />
          <KpiMetric label="Allocation Pending" value={u.allocationPending} tone={u.allocationPending > 0 ? 'accent' : 'default'} />
          <KpiMetric label="ATS in Process / Reg." value={u.ats} tone="accent" />
          <KpiMetric label="Sale Deed Active" value={u.saleDeed} sub={`${u.directSaleDeed} direct SD`} />
          <KpiMetric label="Completed" value={u.completed} tone="success" />
          <KpiMetric
            label="Financial Exceptions"
            value={ex.financialExceptions}
            sub={`${u.financialExceptions} unit(s) open`}
            tone={ex.financialExceptions > 0 ? 'warning' : 'default'}
            onClick={onOpenFinancialDashboard}
          />
        </div>
      </section>

      {/* §78 Workflow Pending by Role + Exception Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Project-Wise Unit Distribution</h2>
            <span className="text-xs text-slate-400">Units by derived workflow state</span>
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
                <Bar dataKey="In Process" fill="#1E3A5F" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Completed" fill="#16A34A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Fin. Exception" fill="#D97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Pending Queue by Role</h2>
            <span className="text-xs text-slate-400">Active stages</span>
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
            <div className="flex justify-between"><span>Direct Sale Deeds</span><span className="font-mono tabular-nums text-slate-800">{ex.directSaleDeed}</span></div>
            <div className="flex justify-between"><span>Mgmt Overrides</span><span className="font-mono tabular-nums text-slate-800">{ex.managementOverrides}</span></div>
            <div className="flex justify-between"><span>Acting-Role Actions</span><span className="font-mono tabular-nums text-slate-800">{ex.legalManagerActingCases}</span></div>
            <div className="flex justify-between"><span>SA Fin. Changes</span><span className="font-mono tabular-nums text-slate-800">{ex.superAdminFinancialChanges}</span></div>
          </div>
        </div>
      </div>

      {/* §79 Project-Wise Summary Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Project-Wise Summary</h2>
          <span className="text-xs text-slate-400">Click a project row to filter unit table below</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 px-4">Project</th>
                <th className="py-2.5 px-3">BU Status</th>
                <th className="py-2.5 px-3">Direct SD</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">Available</th>
                <th className="py-2.5 px-3 text-right">ATS</th>
                <th className="py-2.5 px-3 text-right">Sale Deed</th>
                <th className="py-2.5 px-3 text-right">Completed</th>
                <th className="py-2.5 px-4 text-right">Fin. Exc.</th>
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
                  <td className="py-2.5 px-3 text-slate-600">{p.directSaleDeedApplicable ? 'Enabled' : 'No'}</td>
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

      {/* §80 Unit-Wise Operational Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Unit-Wise Transaction Status</h2>
            {selectedProjectId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedProjectId('ALL')}
                className="text-xs text-[#1E3A5F] underline cursor-pointer"
              >
                Clear project filter
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(
              [
                ['ALL', 'All'],
                ['PENDING', 'Active'],
                ['EXCEPTIONS', 'Fin. Exceptions'],
                ['DIRECT_SD', 'Direct SD'],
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
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Flow</th>
                <th className="py-2.5 px-3">Current Stage</th>
                <th className="py-2.5 px-3">Responsible</th>
                <th className="py-2.5 px-3">Physical Holder</th>
                <th className="py-2.5 px-3 text-right">Days</th>
                <th className="py-2.5 px-3">Financial</th>
                <th className="py-2.5 px-3">Overall</th>
                <th className="py-2.5 px-4 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUnits.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No transactions match this filter.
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
                    {t.isDirectSaleDeed ? 'Direct Sale Deed' : t.activeWorkflow?.workflowType ?? 'Normal ATS'}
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
