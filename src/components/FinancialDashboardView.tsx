import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { formatINR } from '../shared/types.ts';
import { FinancialSkeleton, KpiMetric } from './ui.tsx';
import { GLOSSARY } from '../shared/glossary.ts';

export function FinancialDashboardView({
  data,
  loading,
  onOpenTransaction,
}: {
  data: any;
  loading: boolean;
  onOpenTransaction: (id: string) => void;
}) {
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  if (loading || !data) {
    return <FinancialSkeleton />;
  }

  const fd = data.financialDashboard;
  const components: any[] = fd?.byComponent ?? [];
  const selected = components.find((c) => c.componentCode === selectedCode) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Payments &amp; Unpaid Alerts</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Track unpaid fees separately from Sale Deed registration. Click any fee box to see which flats still owe that amount.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiMetric label="Sale Deeds Done" value={fd?.saleDeedsCompleted ?? 0} tone="success" helpTip={GLOSSARY.saleDeed} />
        <KpiMetric
          label="Flats With Unpaid Fees"
          value={fd?.withFinancialExceptions ?? 0}
          tone={(fd?.withFinancialExceptions ?? 0) > 0 ? 'warning' : 'default'}
          helpTip={GLOSSARY.pendingPayment}
        />
        <KpiMetric
          label="Total Unpaid Amount"
          value={formatINR(fd?.totalPendingAmount ?? 0)}
          tone={(fd?.totalPendingAmount ?? 0) > 0 ? 'danger' : 'success'}
          helpTip={GLOSSARY.pendingPayment}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {components.map((c) => {
          const active = selectedCode === c.componentCode;
          return (
            <button
              key={c.componentCode}
              type="button"
              onClick={() => setSelectedCode(active ? null : c.componentCode)}
              className={`text-left bg-white border rounded-lg px-4 py-3.5 transition-colors cursor-pointer ${
                active ? 'border-[#1E3A5F] bg-slate-50' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-medium text-slate-500 truncate">{c.label}</div>
              <div className={`mt-1 text-lg font-semibold font-mono tabular-nums ${c.pendingAmount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                {formatINR(c.pendingAmount)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {c.count} {c.count === 1 ? 'unit' : 'units'} pending
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div className="text-sm font-semibold text-slate-900">
              {selected.label} — Pending Units ({selected.units.length})
            </div>
            <button
              type="button"
              onClick={() => setSelectedCode(null)}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Clear selection
            </button>
          </div>
          {selected.units.length === 0 ? (
            <div className="px-4 py-8 text-xs text-slate-500 text-center">No pending receipts for {selected.label}.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-4">Project · Unit</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3 text-right">Pending Amount</th>
                    <th className="py-2.5 px-4 text-right">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selected.units.map((u: any) => (
                    <tr
                      key={`${u.transactionId}-${selected.componentCode}`}
                      onClick={() => onOpenTransaction(u.transactionId)}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {u.unitNumber} <span className="text-slate-500 font-normal">· {u.projectName} · <span className="font-mono">{u.txCode}</span></span>
                      </td>
                      <td className="py-3 px-3 text-slate-700">{u.customerName}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-amber-700">{formatINR(u.amount)}</td>
                      <td className="py-3 px-4 text-right">
                        <ArrowRight className="w-3.5 h-3.5 inline text-slate-400" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
