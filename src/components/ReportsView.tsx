import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { REPORT_DEFINITIONS, type ReportKey } from '../shared/types.ts';
import { AlertBanner, FieldTip, LoadingRows } from './ui.tsx';
import { GLOSSARY } from '../shared/glossary.ts';

export function ReportsView() {
  const [selectedKey, setSelectedKey] = useState<ReportKey>('workflow-pending');
  const [report, setReport] = useState<{ title: string; columns: string[]; rows: Record<string, unknown>[] } | null>(null);
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reportCacheRef = React.useRef<Partial<Record<ReportKey, { title: string; columns: string[]; rows: Record<string, unknown>[] }>>>({});

  useEffect(() => {
    let active = true;
    const cached = reportCacheRef.current[selectedKey];
    if (cached) {
      setReport(cached);
      setLoading(false);
    }
    const load = async () => {
      if (!cached) setLoading(true);
      setError(null);
      try {
        const res = await authFetch(`/api/v1/reports/${selectedKey}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load report.');
        reportCacheRef.current[selectedKey] = json;
        if (active) setReport(json);
      } catch (err: any) {
        if (active && !cached) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [selectedKey]);

  const handleDownloadCsv = async () => {
    setDownloading(true);
    try {
      const res = await authFetch(`/api/v1/reports/${selectedKey}?format=csv`);
      if (!res.ok) throw new Error('CSV export failed.');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedKey}-report.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  };

  const rows = (report?.rows ?? []).filter((r) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Reports &amp; Downloads</h1>
          <p className="text-xs text-slate-500 mt-0.5">All 19 built-in reports for bookings, waiting files, payments, paper folders, and changes.</p>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          disabled={downloading}
          className="px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{downloading ? 'Downloading...' : 'Download CSV'}</span>
        </button>
      </div>

      {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
          {REPORT_DEFINITIONS.map((def) => (
            <button
              key={def.key}
              type="button"
              onClick={() => setSelectedKey(def.key)}
              className={`w-full text-left px-3.5 py-2.5 text-xs transition-colors cursor-pointer ${
                selectedKey === def.key
                  ? 'bg-slate-100 text-[#1E3A5F] font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div>{def.title}</div>
              <div className="text-[10px] text-slate-400 font-normal mt-0.5">{def.category}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-9 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {report?.title ?? REPORT_DEFINITIONS.find((r) => r.key === selectedKey)?.title} ({rows.length})
            </h2>
            <FieldTip tip={GLOSSARY.phReportFilter}>
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter rows..."
                className="h-8 px-3 border border-slate-200 rounded-md text-xs bg-white w-56"
              />
            </FieldTip>
          </div>

          {loading ? (
            <LoadingRows rows={6} />
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                      {(report?.columns ?? []).map((col) => (
                        <th key={col} className="py-2.5 px-3 whitespace-nowrap">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={(report?.columns ?? []).length || 1} className="py-8 px-4 text-center text-slate-500">
                          No rows match this report right now.
                        </td>
                      </tr>
                    ) : (
                      rows.map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          {(report?.columns ?? []).map((col) => (
                            <td key={col} className="py-2.5 px-3 text-slate-800 whitespace-nowrap font-mono tabular-nums text-[11px]">
                              {String(r[col] ?? '—')}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
