import React from 'react';
import { X } from 'lucide-react';
import { formatDateTime } from '../shared/types.ts';

export function NotificationsDrawer({
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onOpenTransaction,
}: {
  notifications: any[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenTransaction: (txId: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
            <p className="text-[11px] text-slate-500">In-app alerts always remain available even if email delivery fails.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
            >
              Mark all read
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-slate-500">You are all caught up.</div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.isRead) onMarkRead(n.id);
                  if (n.transactionId) {
                    onOpenTransaction(n.transactionId);
                    onClose();
                  }
                }}
                className={`px-5 py-3.5 text-xs cursor-pointer hover:bg-slate-50 transition-colors ${
                  n.isRead ? 'bg-white' : 'bg-slate-50/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-semibold ${n.isRead ? 'text-slate-700' : 'text-slate-900'}`}>{n.title}</span>
                  <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">{formatDateTime(n.createdAt)}</span>
                </div>
                <p className="mt-1 text-slate-600 leading-relaxed">{n.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
