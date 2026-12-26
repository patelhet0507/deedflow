import React, { useEffect } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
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
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

/** Global top indeterminate loading bar shown whenever data or actions are in progress. */
export function TopLoadingBar({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading"
      aria-busy="true"
      className="no-print fixed top-0 inset-x-0 z-[80] h-[3px] bg-slate-200/80 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-1/2 bg-[#1E3A5F] deedflow-loading-bar" />
    </div>
  );
}

/** Centered popup modal for every error, warning, success, or info message. */
export function NoticeModal({
  tone,
  title,
  message,
  onClose,
}: {
  tone: 'error' | 'success' | 'info' | 'warning';
  title?: string;
  message: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const meta =
    tone === 'error'
      ? {
          defaultTitle: 'Error',
          iconBg: 'bg-red-50 text-red-600 border-red-200',
          btnCls: 'bg-red-600 hover:bg-red-700 text-white',
          Icon: AlertCircle,
        }
      : tone === 'warning'
      ? {
          defaultTitle: 'Attention Required',
          iconBg: 'bg-amber-50 text-amber-600 border-amber-200',
          btnCls: 'bg-amber-600 hover:bg-amber-700 text-white',
          Icon: AlertTriangle,
        }
      : tone === 'success'
      ? {
          defaultTitle: 'Done',
          iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200',
          btnCls: 'bg-[#1E3A5F] hover:bg-[#152C49] text-white',
          Icon: CheckCircle2,
        }
      : {
          defaultTitle: 'Notice',
          iconBg: 'bg-slate-100 text-[#1E3A5F] border-slate-200',
          btnCls: 'bg-[#1E3A5F] hover:bg-[#152C49] text-white',
          Icon: Info,
        };

  const Icon = meta.Icon;

  return (
    <div
      className="no-print fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="notice-modal-title"
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 flex items-start gap-3.5">
          <div className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${meta.iconBg}`}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 id="notice-modal-title" className="text-sm font-semibold text-slate-900">
                {title || meta.defaultTitle}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close popup"
                className="p-1 -m-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed whitespace-pre-line break-words">
              {message}
            </p>
          </div>
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${meta.btnCls}`}
          >
            OK
          </button>
        </div>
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

export function LoadingRows({ rows = 5, withHeader = true }: { rows?: number; withHeader?: boolean }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {withHeader && (
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-4 animate-pulse">
          <div className="h-3 w-24 bg-slate-200 rounded" />
          <div className="h-3 w-28 bg-slate-200 rounded" />
          <div className="h-3 w-20 bg-slate-200 rounded" />
          <div className="h-3 w-32 bg-slate-200 rounded ml-auto" />
        </div>
      )}
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3.5 flex items-center gap-4 animate-pulse">
            <div className="h-3.5 w-24 bg-slate-200 rounded" />
            <div className="h-3.5 w-36 bg-slate-200 rounded" />
            <div className="h-3.5 w-28 bg-slate-100 rounded hidden sm:block" />
            <div className="h-3.5 flex-1 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      <TopLoadingBar active />
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-white border-r border-slate-200 p-4 space-y-6">
        <div className="h-6 w-28 bg-slate-200 rounded animate-pulse" />
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-8 bg-slate-100 rounded-md animate-pulse" />
          ))}
        </div>
        <div className="mt-auto pt-4 border-t border-slate-200 space-y-2">
          <div className="h-4 w-28 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-20 bg-slate-100 rounded animate-pulse" />
        </div>
      </aside>
      <div className="flex-1 flex flex-col">
        <div className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <div className="h-4 w-36 bg-slate-200 rounded animate-pulse" />
          <div className="h-8 w-48 bg-slate-100 rounded-md animate-pulse hidden sm:block" />
        </div>
        <div className="flex-1 px-4 md:px-6 py-5 max-w-[1440px] w-full mx-auto">
          <DashboardSkeleton />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 animate-pulse">
        <div className="space-y-2">
          <div className="h-6 w-48 bg-slate-200 rounded" />
          <div className="h-3 w-72 bg-slate-100 rounded" />
        </div>
        <div className="h-9 w-28 bg-slate-200 rounded-md" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[84px] bg-white border border-slate-200 rounded-lg p-4 space-y-2 animate-pulse">
            <div className="h-3 w-20 bg-slate-200 rounded" />
            <div className="h-6 w-12 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 h-56 bg-white border border-slate-200 rounded-lg p-4 space-y-3 animate-pulse">
          <div className="h-4 w-36 bg-slate-200 rounded" />
          <div className="h-40 bg-slate-100 rounded" />
        </div>
        <div className="lg:col-span-5 h-56 bg-white border border-slate-200 rounded-lg p-4 space-y-3 animate-pulse">
          <div className="h-4 w-32 bg-slate-200 rounded" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-7 bg-slate-100 rounded" />
          ))}
        </div>
      </div>
      <LoadingRows rows={6} />
    </div>
  );
}

export function TasksSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 animate-pulse">
        <div className="space-y-2">
          <div className="h-6 w-32 bg-slate-200 rounded" />
          <div className="h-3 w-64 bg-slate-100 rounded" />
        </div>
        <div className="h-9 w-56 bg-slate-200 rounded-md" />
      </div>
      <LoadingRows rows={6} />
    </div>
  );
}

export function FinancialSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 animate-pulse">
        <div className="h-6 w-52 bg-slate-200 rounded" />
        <div className="h-3 w-80 bg-slate-100 rounded" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-[84px] bg-white border border-slate-200 rounded-lg p-4 space-y-2 animate-pulse">
            <div className="h-3 w-24 bg-slate-200 rounded" />
            <div className="h-6 w-20 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg p-4 space-y-2 animate-pulse">
            <div className="h-3 w-24 bg-slate-200 rounded" />
            <div className="h-5 w-16 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TransactionDetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 animate-pulse">
        <div className="h-8 w-28 bg-white border border-slate-200 rounded-md" />
        <div className="h-8 w-36 bg-white border border-slate-200 rounded-md" />
      </div>
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 animate-pulse">
        <div className="flex flex-wrap justify-between gap-4">
          <div className="space-y-2">
            <div className="h-6 w-56 bg-slate-200 rounded" />
            <div className="h-3 w-72 bg-slate-100 rounded" />
          </div>
          <div className="h-8 w-32 bg-slate-100 rounded" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-slate-100">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-100 rounded" />
          ))}
        </div>
      </div>
      <div className="flex gap-2 border-b border-slate-200 pb-2 animate-pulse">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-7 w-28 bg-slate-200 rounded" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 h-72 bg-white border border-slate-200 rounded-lg p-5 space-y-3 animate-pulse">
          <div className="h-4 w-44 bg-slate-200 rounded" />
          <div className="h-3 w-64 bg-slate-100 rounded" />
          <div className="h-44 bg-slate-100 rounded" />
        </div>
        <div className="lg:col-span-5 h-72 bg-white border border-slate-200 rounded-lg p-5 space-y-3 animate-pulse">
          <div className="h-4 w-36 bg-slate-200 rounded" />
          <LoadingRows rows={4} withHeader={false} />
        </div>
      </div>
    </div>
  );
}

export function WorkflowDesignerSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 animate-pulse">
        <div className="space-y-2">
          <div className="h-6 w-48 bg-slate-200 rounded" />
          <div className="h-3 w-80 bg-slate-100 rounded" />
        </div>
        <div className="h-9 w-32 bg-slate-200 rounded-md" />
      </div>
      <div className="flex gap-2 animate-pulse">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-9 w-32 bg-white border border-slate-200 rounded-md" />
        ))}
      </div>
      <LoadingRows rows={7} />
    </div>
  );
}

export function AlertBanner({
  tone,
  message,
  title,
  onDismiss,
}: {
  tone: 'error' | 'success' | 'info' | 'warning';
  message: string;
  title?: string;
  onDismiss?: () => void;
}) {
  // Every dismissible error/status feedback renders as a clean centered pop-up modal.
  if (onDismiss) {
    return <NoticeModal tone={tone} title={title} message={message} onClose={onDismiss} />;
  }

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
    </div>
  );
}
