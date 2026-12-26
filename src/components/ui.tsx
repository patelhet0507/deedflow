import React from 'react';
import { X } from 'lucide-react';
import { InfoHint, TermHelp, FieldTip } from './HelpTooltip.tsx';

export { InfoHint, TermHelp, FieldTip };

/** Semantic unboxed text status label (zero pill spam; accessible hue + explicit text). */
export function StatusText({ status, className = '' }: { status: string; className?: string }) {
  const s = (status || '').toLowerCase();
  let tone = 'text-slate-700';
  if (s.includes('completed') || s.includes('complete') || s.includes('closed') || s.includes('approved') || s === 'resolved' || s === 'sent') {
    tone = 'text-emerald-700';
  } else if (s.includes('exception') || s.includes('attention') || s.includes('pending') || s.includes('sent back') || s.includes('failed') || s.includes('open') || s.includes('reopen')) {
    tone = 'text-amber-700';
  } else if (s.includes('cancel') || s.includes('supersed') || s.includes('error')) {
    tone = 'text-red-700';
  } else if (s.includes('skip') || s.includes('not applicable') || s.includes('n/a') || s === 'available') {
    tone = 'text-slate-500';
  } else if (s.includes('process') || s.includes('active')) {
    tone = 'text-[#1E3A5F]';
  }
  return <span className={`font-medium ${tone} ${className}`}>{status}</span>;
}

export function KpiMetric({
  label,
  value,
  sub,
  tone = 'default',
  helpTip,
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'default' | 'accent' | 'warning' | 'danger' | 'success';
  helpTip?: string;
  onClick?: () => void;
}) {
  const valueColor =
    tone === 'warning'
      ? 'text-amber-700'
      : tone === 'danger'
      ? 'text-red-700'
      : tone === 'success'
      ? 'text-emerald-700'
      : tone === 'accent'
      ? 'text-[#1E3A5F]'
      : 'text-slate-900';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`text-left bg-white border border-slate-200 rounded-lg px-4 py-3.5 transition-colors ${
        onClick ? 'hover:border-slate-300 hover:bg-slate-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F]' : ''
      }`}
    >
      <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
        <span className="truncate">{label}</span>
        {helpTip && <InfoHint tip={helpTip} label={`Explain ${label}`} />}
      </div>
      <div className={`mt-1 text-2xl font-semibold tracking-tight font-mono tabular-nums ${valueColor}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500 truncate">{sub}</div>}
    </div>
  );
}

export function Modal({
  title,
  subtitle,
  helpTip,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  title: string;
  subtitle?: string;
  helpTip?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-lg shadow-lg`}>
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
              <span>{title}</span>
              {helpTip && <InfoHint tip={helpTip} label={`Explain ${title}`} />}
            </h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg py-12 px-6 text-center">
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3.5 flex items-center gap-4 animate-pulse">
          <div className="h-3.5 w-24 bg-slate-200 rounded" />
          <div className="h-3.5 w-36 bg-slate-200 rounded" />
          <div className="h-3.5 w-28 bg-slate-200 rounded" />
          <div className="h-3.5 flex-1 bg-slate-100 rounded" />
        </div>
      ))}
    </div>
  );
}

export function AlertBanner({
  tone,
  message,
  onDismiss,
}: {
  tone: 'error' | 'success' | 'info' | 'warning';
  message: string;
  onDismiss?: () => void;
}) {
  const styles =
    tone === 'error'
      ? 'bg-red-50 border-red-200 text-red-800'
      : tone === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : tone === 'warning'
      ? 'bg-amber-50 border-amber-200 text-amber-800'
      : 'bg-slate-100 border-slate-200 text-slate-800';

  return (
    <div className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium border rounded-md ${styles}`} role="alert">
      <span>{message}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="underline whitespace-nowrap shrink-0 cursor-pointer">
          Dismiss
        </button>
      )}
    </div>
  );
}
