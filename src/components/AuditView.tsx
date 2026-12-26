import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatDateTime } from '../shared/types.ts';
import { AlertBanner, FieldTip, InfoHint, LoadingRows } from './ui.tsx';
import { GLOSSARY } from '../shared/glossary.ts';

export function AuditView() {
  const [logs, setLogs] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (query: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/v1/audit-logs${query ? `?q=${encodeURIComponent(query)}` : ''}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load audit logs.');
      setLogs(json.logs ?? []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('');
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await authFetch('/api/v1/reports/complete-audit?format=csv');
      if (!res.ok) throw new Error('Export failed.');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'complete-audit-report.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            History Log{' '}
            <InfoHint tip={GLOSSARY.permanentHistory} />
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Every approval, send-back, e-signature, price change, and file upload. Saved forever — nothing can be edited or deleted.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              load(q);
            }}
            className="flex items-center gap-2"
          >
            <FieldTip tip={GLOSSARY.phAuditSearch}>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search action, person, step..."
                className="h-9 px-3 border border-slate-200 rounded-md text-xs bg-white w-56"
              />
            </FieldTip>
            <button
              type="submit"
              className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Search
            </button>
          </form>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="h-9 px-3.5 text-xs font-medium text-white bg-[#1E3A5F] rounded-md inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      {loading ? (
        <LoadingRows rows={7} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2.5 px-4">Date &amp; Time</th>
                  <th className="py-2.5 px-3">What Happened</th>
                  <th className="py-2.5 px-3">Done By</th>
                  <th className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1">Main Role <InfoHint tip={GLOSSARY.actingRole} /></span>
                  </th>
                  <th className="py-2.5 px-3">Step Change</th>
                  <th className="py-2.5 px-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">No audit records match your search.</td>
                  </tr>
                ) : (
                  logs.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {a.action}
                        <div className="text-[10px] text-slate-400 font-normal">{a.entityType}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                        {a.actorName}
                        <span className="text-slate-500"> ({a.actualRoleCode})</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {a.nominalRoleCode || '—'}
                        {a.isActingRole && <div className="text-[10px] text-amber-700 font-medium">Acting</div>}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {a.previousStage || a.newStage ? `${a.previousStage || '—'} → ${a.newStage || '—'}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">{a.remark || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
