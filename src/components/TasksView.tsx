import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { EmptyState, InfoHint, LoadingRows, StatusText } from './ui.tsx';
import { ROLE_TITLES, type RoleCode } from '../shared/types.ts';
import { GLOSSARY } from '../shared/glossary.ts';

export function TasksView({
  myTasks,
  pendingWithOthers,
  effectiveRoles,
  loading,
  onOpenTransaction,
}: {
  myTasks: any[];
  pendingWithOthers: any[];
  effectiveRoles: RoleCode[];
  loading: boolean;
  onOpenTransaction: (id: string) => void;
}) {
  const [tab, setTab] = useState<'MY' | 'OTHERS'>('MY');
  const rows = tab === 'MY' ? myTasks : pendingWithOthers;
  const roleLabel = effectiveRoles.map((r) => ROLE_TITLES[r] ?? r).join(', ');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">My Tasks</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Files waiting for <span className="font-medium text-slate-800">{roleLabel}</span> — including cover work and temporary handovers.
          </p>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 rounded-md">
          <button
            type="button"
            onClick={() => setTab('MY')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'MY' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Tasks ({myTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('OTHERS')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'OTHERS' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pending With Others ({pendingWithOthers.length})
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tab === 'MY' ? 'Your task queue is clear' : 'No tasks pending elsewhere'}
          description={
            tab === 'MY'
              ? `No workflow stages currently require action from ${roleLabel}. Switch to "Pending With Others" to monitor other departments.`
              : 'All tracked transactions are either completed or assigned to your queue.'
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2.5 px-4">Project · Flat</th>
                  <th className="py-2.5 px-3">Buyer</th>
                  <th className="py-2.5 px-3">Document</th>
                  <th className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1">Current Step <InfoHint tip={GLOSSARY.stage} /></span>
                  </th>
                  <th className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1">Job Role <InfoHint tip={GLOSSARY.roleTitle} /></span>
                  </th>
                  <th className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1">Paper File With <InfoHint tip={GLOSSARY.paperTracking} /></span>
                  </th>
                  <th className="py-2.5 px-3 text-right">Days Waiting</th>
                  <th className="py-2.5 px-3">Next Action</th>
                  <th className="py-2.5 px-4 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((t) => {
                  const wf = t.activeWorkflow;
                  return (
                    <tr
                      key={t.id}
                      onClick={() => onOpenTransaction(t.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{t.unitNumber}</div>
                        <div className="text-[11px] text-slate-500">{t.projectName} · <span className="font-mono">{t.txCode}</span></div>
                      </td>
                      <td className="py-3 px-3 text-slate-800">{t.customerName}</td>
                      <td className="py-3 px-3 text-slate-600">{wf?.workflowType?.replace('_', ' ')}</td>
                      <td className="py-3 px-3">
                        <div className="text-slate-900 font-medium">{wf?.stageName}</div>
                        {wf?.lastSentBackFlag && <StatusText status="Sent Back" className="text-[11px]" />}
                      </td>
                      <td className="py-3 px-3 text-slate-700">{wf?.nominalRoleTitle}</td>
                      <td className="py-3 px-3 text-slate-600">{t.physicalHolderLabel}</td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${wf?.daysPending >= 5 ? 'text-amber-700' : 'text-slate-700'}`}>
                        {wf?.daysPending ?? 0}d
                      </td>
                      <td className="py-3 px-3 text-slate-700 max-w-[200px] truncate">{wf?.nextActionLabel}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-[#1E3A5F] font-medium">
                          Open <ArrowRight className="w-3 h-3" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
