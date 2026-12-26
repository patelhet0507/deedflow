import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Bell,
  CheckSquare,
  FileBarChart2,
  GitBranch,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PenTool,
  Search,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  auth,
  authFetch,
  completeInvitedEmailSignUp,
  logOut,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from './lib/firebase.ts';
import { ROLE_TITLES, type RoleCode } from './shared/types.ts';
import { SignedOutScreen, type VerifiedInviteInfo } from './components/SignedOutScreen.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { TasksView } from './components/TasksView.tsx';
import { NewAllocationModal } from './components/NewAllocationModal.tsx';
import { TransactionDetailView } from './components/TransactionDetailView.tsx';
import { FinancialDashboardView } from './components/FinancialDashboardView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { AuditView } from './components/AuditView.tsx';
import { AdminView } from './components/AdminView.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { WorkflowDesignerView } from './components/WorkflowDesignerView.tsx';
import { ESignUploader } from './components/ESignUploader.tsx';
import {
  AppShellSkeleton,
  FieldTip,
  LoadingRows,
  Modal,
  NoticeModal,
  TopLoadingBar,
  TransactionDetailSkeleton,
} from './components/ui.tsx';
import { trackLoading, useGlobalLoading } from './lib/loadingTracker.ts';
import { GLOSSARY } from './shared/glossary.ts';

type ActiveView = 'DASHBOARD' | 'TASKS' | 'FINANCIAL' | 'REPORTS' | 'AUDIT' | 'WORKFLOW_FLOWS' | 'ADMIN' | 'TRANSACTION';

export default function App() {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteInfo, setInviteInfo] = useState<VerifiedInviteInfo | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [me, setMe] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);
  const [masters, setMasters] = useState<any>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [tasksData, setTasksData] = useState<{ myTasks: any[]; pendingWithOthers: any[] }>({ myTasks: [], pendingWithOthers: [] });
  const [notificationsList, setNotificationsList] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [activeView, setActiveView] = useState<ActiveView>('DASHBOARD');
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [txDetail, setTxDetail] = useState<any>(null);
  const [txLoading, setTxLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [newAllocOpen, setNewAllocOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [esignModalOpen, setEsignModalOpen] = useState(false);
  const [myEsignDraft, setMyEsignDraft] = useState<string | null>(null);
  const [savingEsign, setSavingEsign] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const isApiLoading = useGlobalLoading();

  const loadWorkspace = useCallback(async () => {
    setLoadingData(true);
    setGlobalError(null);
    try {
      const [meRes, mastersRes, dashRes, tasksRes, notifRes] = await Promise.all([
        authFetch('/api/v1/auth/me'),
        authFetch('/api/v1/masters/bootstrap'),
        authFetch('/api/v1/dashboard/summary'),
        authFetch('/api/v1/tasks/my'),
        authFetch('/api/v1/notifications'),
      ]);

      if (meRes.ok) {
        const mj = await meRes.json();
        setMe(mj.user);
        setSettings(mj.settings);
        setUnreadCount(mj.unreadNotifications ?? 0);
      } else {
        const rawText = await meRes.text().catch(() => '');
        let serverMsg = '';
        let serverCode = '';
        try {
          const ej = JSON.parse(rawText);
          serverMsg = ej?.error?.message ?? '';
          serverCode = ej?.error?.code ?? '';
        } catch {
          serverMsg = '';
        }
        if (meRes.status === 403 && (serverCode === 'NOT_INVITED' || serverCode === 'ACCOUNT_DEACTIVATED')) {
          setAuthNotice(serverMsg || 'Access denied. This workspace is invite-only.');
          await logOut().catch(() => undefined);
          return;
        }
        const statusHint = `HTTP ${meRes.status}`;
        const detail = serverMsg || (rawText ? rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) : '');
        throw new Error(detail ? `${detail} (${statusHint})` : `Unable to load workspace profile (${statusHint}).`);
      }
      const partialErrors: string[] = [];
      if (mastersRes.ok) {
        setMasters(await mastersRes.json());
      } else {
        const ej = await mastersRes.json().catch(() => null);
        partialErrors.push(ej?.error?.message ?? `Failed to load masters (HTTP ${mastersRes.status}).`);
      }
      if (dashRes.ok) {
        setDashboard(await dashRes.json());
      } else {
        const ej = await dashRes.json().catch(() => null);
        partialErrors.push(ej?.error?.message ?? `Failed to load dashboard (HTTP ${dashRes.status}).`);
      }
      if (tasksRes.ok) {
        setTasksData(await tasksRes.json());
      } else {
        const ej = await tasksRes.json().catch(() => null);
        partialErrors.push(ej?.error?.message ?? `Failed to load tasks (HTTP ${tasksRes.status}).`);
      }
      if (notifRes.ok) {
        const nj = await notifRes.json();
        setNotificationsList(nj.notifications ?? []);
      } else {
        const ej = await notifRes.json().catch(() => null);
        partialErrors.push(ej?.error?.message ?? `Failed to load notifications (HTTP ${notifRes.status}).`);
      }
      if (partialErrors.length > 0) {
        setGlobalError(partialErrors[0]);
      }
    } catch (err: any) {
      setGlobalError(err.message ?? 'Failed to sync workspace.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  const activeTxReqRef = useRef(0);
  const workspaceDirtyRef = useRef(false);

  const loadTransaction = useCallback(async (txId: string) => {
    const reqId = ++activeTxReqRef.current;
    setSelectedTxId(txId);
    setActiveView('TRANSACTION');
    setSearchResults(null);
    setTxLoading(true);
    setGlobalError(null);
    try {
      const res = await authFetch(`/api/v1/transactions/${txId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load transaction.');
      if (activeTxReqRef.current === reqId) setTxDetail(json);
    } catch (err: any) {
      if (activeTxReqRef.current === reqId) setGlobalError(err.message);
    } finally {
      if (activeTxReqRef.current === reqId) setTxLoading(false);
    }
  }, []);

  // Read ?invite=<token> once on mount, immediately strip from URL bar so token does not persist in history/referrers
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('invite');
    if (!token) return;

    window.history.replaceState({}, '', window.location.pathname);
    setInviteToken(token);
    setInviteLoading(true);
    setInviteError(null);
    trackLoading(fetch(`/api/v1/auth/invite/verify?token=${encodeURIComponent(token)}`, { cache: 'no-store' }))
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.valid) {
          throw new Error(json?.error?.message ?? 'This invitation link is invalid, already used, or expired.');
        }
        setInviteInfo({
          email: json.email,
          name: json.name,
          roleTitles: json.roleTitles ?? [],
          expiresAt: json.expiresAt,
          hasFirebaseAccount: Boolean(json.hasFirebaseAccount),
          canSetPasswordServerSide: Boolean(json.canSetPasswordServerSide),
        });
      })
      .catch((err: any) => {
        setInviteToken(null);
        setInviteInfo(null);
        setInviteError(err?.message ?? 'This invitation link is invalid, already used, or expired.');
      })
      .finally(() => setInviteLoading(false));
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      setAuthReady(true);
      if (u) {
        if (!inviteToken) {
          loadWorkspace();
        }
      } else {
        setMe(null);
        setDashboard(null);
        setMasters(null);
        setTxDetail(null);
        setSelectedTxId(null);
      }
    });
    return unsub;
  }, [loadWorkspace, inviteToken]);

  const formatAuthError = (err: any): string => {
    const code = String(err?.code ?? '');
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console Authentication settings.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    return err?.message ?? 'Authentication failed. Please try again.';
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthNotice(null);
    setAuthSuccess(null);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setAuthNotice(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setSigningIn(true);
    setAuthNotice(null);
    setAuthSuccess(null);
    try {
      await signInWithEmail(email, password);
    } catch (err: any) {
      setAuthNotice(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const consumeInviteWithCurrentAuth = async (token: string) => {
    const res = await authFetch('/api/v1/auth/invite/consume', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      await logOut().catch(() => undefined);
      throw new Error(json?.error?.message ?? 'Unable to accept this invitation link.');
    }
    setInviteToken(null);
    setInviteInfo(null);
    setInviteError(null);
    await loadWorkspace();
  };

  const handleAcceptInvitePassword = async (password: string) => {
    if (!inviteToken || !inviteInfo) return;
    setSigningIn(true);
    setAuthNotice(null);
    setAuthSuccess(null);
    try {
      const acceptRes = await trackLoading(
        fetch('/api/v1/auth/invite/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: inviteToken, password }),
        })
      );
      const acceptJson = await acceptRes.json().catch(() => null);
      if (!acceptRes.ok) {
        throw new Error(acceptJson?.error?.message ?? 'This invitation link is invalid, already used, or expired.');
      }

      if (acceptJson?.mode === 'SERVER_COMPLETED') {
        await signInWithEmail(inviteInfo.email, password);
        setInviteToken(null);
        setInviteInfo(null);
        setInviteError(null);
        await loadWorkspace();
        return;
      }

      // Client-completed fallback (when Firebase Service Account key is not configured)
      try {
        await completeInvitedEmailSignUp(inviteInfo.name, inviteInfo.email, password);
      } catch (fbErr: any) {
        if (fbErr?.code === 'auth/email-already-in-use') {
          await signInWithEmail(inviteInfo.email, password).catch(() => {
            throw new Error('This email already has an account. Enter your existing password or click Accept with Google.');
          });
        } else {
          throw fbErr;
        }
      }
      await consumeInviteWithCurrentAuth(inviteToken);
    } catch (err: any) {
      setAuthNotice(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleAcceptInviteGoogle = async () => {
    if (!inviteToken) return;
    setSigningIn(true);
    setAuthNotice(null);
    setAuthSuccess(null);
    try {
      await signInWithGoogle();
      await consumeInviteWithCurrentAuth(inviteToken);
    } catch (err: any) {
      setAuthNotice(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSaveMyEsign = async () => {
    if (!myEsignDraft) {
      setGlobalError('Please upload or draw your e-signature before saving.');
      return;
    }
    setSavingEsign(true);
    setGlobalError(null);
    try {
      const res = await authFetch('/api/v1/auth/me/esign', {
        method: 'PUT',
        body: JSON.stringify({ esignDataUrl: myEsignDraft }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Could not save e-signature.');
      setMe((prev: any) => (prev ? { ...prev, hasEsign: true, esignDataUrl: json.esignDataUrl, esignUpdatedAt: json.esignUpdatedAt } : prev));
      setEsignModalOpen(false);
    } catch (err: any) {
      setGlobalError(err.message);
    } finally {
      setSavingEsign(false);
    }
  };

  const handleResetPassword = async (email: string) => {
    setSigningIn(true);
    setAuthNotice(null);
    setAuthSuccess(null);
    try {
      await requestPasswordReset(email);
      setAuthSuccess(`Password reset email sent to ${email}.`);
    } catch (err: any) {
      setAuthNotice(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearchBusy(true);
    try {
      const res = await authFetch(`/api/v1/transactions?q=${encodeURIComponent(q)}`);
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message ?? 'Search failed.');
      setSearchResults(json?.transactions ?? []);
    } catch (err: any) {
      setGlobalError(err?.message ?? 'Unable to complete search.');
      setSearchResults(null);
    } finally {
      setSearchBusy(false);
    }
  };

  useEffect(() => {
    if (me && activeView === 'WORKFLOW_FLOWS' && !me.canManageWorkflows) {
      setActiveView('DASHBOARD');
    }
  }, [me, activeView]);

  const handleMarkRead = async (id: string) => {
    try {
      const res = await authFetch(`/api/v1/notifications/${id}/read`, { method: 'POST' });
      if (!res.ok) throw new Error('Unable to mark notification as read.');
      setNotificationsList((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err: any) {
      setGlobalError(err?.message ?? 'Unable to mark notification as read.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await authFetch('/api/v1/notifications/read-all', { method: 'POST' });
      if (!res.ok) throw new Error('Unable to mark all notifications as read.');
      setNotificationsList((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err: any) {
      setGlobalError(err?.message ?? 'Unable to mark all notifications as read.');
    }
  };

  const topBarActive = isApiLoading || loadingData || txLoading || inviteLoading || signingIn || searchBusy;

  if (!authReady) {
    return <AppShellSkeleton />;
  }

  if (!fbUser || inviteInfo || inviteLoading) {
    return (
      <>
        <TopLoadingBar active={topBarActive} />
        <SignedOutScreen
          onGoogleSignIn={handleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onResetPassword={handleResetPassword}
          inviteInfo={inviteInfo}
          inviteLoading={inviteLoading}
          inviteError={inviteError}
          onAcceptInvitePassword={handleAcceptInvitePassword}
          onAcceptInviteGoogle={handleAcceptInviteGoogle}
          onDismissInvite={() => {
            setInviteToken(null);
            setInviteInfo(null);
            setInviteError(null);
          }}
          isSigningIn={signingIn}
          notice={authNotice}
          successNotice={authSuccess}
          onClearNotice={() => {
            setAuthNotice(null);
            setAuthSuccess(null);
            setInviteError(null);
          }}
        />
      </>
    );
  }

  const effectiveRoles: RoleCode[] = me?.effectiveRoles ?? [];
  const isSuperAdmin = Boolean(me?.isSuperAdmin);
  const canCreateAllocation = isSuperAdmin || effectiveRoles.includes('CRM');
  const canManageWorkflows = Boolean(me?.canManageWorkflows);

  const navItems: Array<{ key: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'DASHBOARD', label: 'Overview', icon: LayoutDashboard },
    { key: 'TASKS', label: `My Tasks (${tasksData.myTasks.length})`, icon: CheckSquare },
    { key: 'FINANCIAL', label: 'Payments', icon: Landmark },
    { key: 'REPORTS', label: 'Reports', icon: FileBarChart2 },
    { key: 'AUDIT', label: 'History Log', icon: ShieldCheck },
    ...(canManageWorkflows ? [{ key: 'WORKFLOW_FLOWS' as ActiveView, label: 'Edit Steps', icon: GitBranch }] : []),
    ...(isSuperAdmin ? [{ key: 'ADMIN' as ActiveView, label: 'Admin & Users', icon: Settings }] : []),
  ];

  const breadcrumb =
    activeView === 'TRANSACTION' && txDetail?.transaction
      ? `Transactions / ${txDetail.transaction.unitNumber}`
      : navItems.find((n) => n.key === activeView)?.label.replace(/\s*\(\d+\)$/, '') ?? 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      <TopLoadingBar active={topBarActive} />
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex flex-col w-60 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 h-14 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveView('DASHBOARD')}
            className="text-lg font-bold tracking-tight text-[#0F172A] cursor-pointer whitespace-nowrap"
          >
            DeedFlow
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveView(item.key);
                  setSearchResults(null);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  active ? 'bg-slate-100 text-[#1E3A5F]' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-slate-200 space-y-2.5">
          <div className="text-xs">
            <div className="font-semibold text-slate-900 truncate">{me?.name ?? fbUser.displayName ?? 'User'}</div>
            <div className="text-[11px] text-slate-500 truncate">
              {effectiveRoles.length > 0 ? (
                effectiveRoles.map((r) => ROLE_TITLES[r] ?? r).join(', ')
              ) : (
                <span className="inline-block h-3 w-24 bg-slate-200 rounded animate-pulse align-middle" />
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setMyEsignDraft(me?.esignDataUrl ?? null);
              setEsignModalOpen(true);
            }}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
              me?.hasEsign
                ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>{me?.hasEsign ? 'My E-Sign' : 'Upload E-Sign'}</span>
            </span>
            <span className={`text-[10px] font-medium ${me?.hasEsign ? 'text-emerald-700' : 'text-amber-700'}`}>
              {me?.hasEsign ? 'Saved' : 'Needed'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="px-4 h-14 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-[#0F172A]">DeedFlow</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu" className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveView(item.key);
                      setMobileMenuOpen(false);
                      setSearchResults(null);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md cursor-pointer ${
                      active ? 'bg-slate-100 text-[#1E3A5F]' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setMyEsignDraft(me?.esignDataUrl ?? null);
                  setEsignModalOpen(true);
                }}
                className="w-full py-2 text-xs font-medium text-[#1E3A5F] border border-slate-200 rounded-md cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{me?.hasEsign ? 'My E-Sign (Saved)' : 'Upload E-Sign (Needed)'}</span>
              </button>
              <button type="button" onClick={() => logOut()} className="w-full py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-md cursor-pointer">
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs font-medium text-slate-500 truncate whitespace-nowrap">
              <span className="text-slate-900 font-semibold">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <form onSubmit={handleSearch} className="relative hidden sm:block">
              <FieldTip tip={GLOSSARY.phGlobalSearch} className="w-52 md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setSearchResults(null);
                  }}
                  placeholder="Search flat, buyer, office..."
                  className="h-8 pl-8 pr-3 w-full text-xs border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:border-[#1E3A5F]"
                />
              </FieldTip>
            </form>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="relative p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[10px] font-mono leading-4 text-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Global Search Results Dropdown */}
        {(searchBusy || searchResults !== null) && (
          <div className="no-print mx-4 md:mx-6 mt-3 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                {searchBusy ? 'Searching transactions...' : `Search results (${searchResults?.length ?? 0})`}
              </span>
              {!searchBusy && (
                <button type="button" onClick={() => setSearchResults(null)} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                  Clear
                </button>
              )}
            </div>
            {searchBusy ? (
              <LoadingRows rows={3} withHeader={false} />
            ) : !searchResults || searchResults.length === 0 ? (
              <div className="px-4 py-5 text-xs text-slate-500 text-center">No matching transactions found.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {searchResults.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => loadTransaction(t.id)}
                    className="w-full text-left px-4 py-2.5 text-xs hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{t.unitNumber}</span>
                      <span className="text-slate-500"> · {t.projectName} · {t.customerName} · </span>
                      <span className="font-mono text-slate-500">{t.txCode}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">{t.activeWorkflow?.stageName ?? t.overallStatus}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-4 md:px-6 py-5 max-w-[1440px] w-full mx-auto space-y-4">
          {globalError && (
            <NoticeModal
              tone="error"
              title="Action Needed"
              message={globalError}
              onClose={() => setGlobalError(null)}
            />
          )}

          {activeView === 'DASHBOARD' && (
            <DashboardView
              data={dashboard}
              loading={loadingData && !dashboard}
              canCreateAllocation={canCreateAllocation}
              onOpenTransaction={loadTransaction}
              onNewAllocation={() => setNewAllocOpen(true)}
              onOpenFinancialDashboard={() => setActiveView('FINANCIAL')}
              onOpenRoleFilter={() => setActiveView('TASKS')}
            />
          )}

          {activeView === 'TASKS' && (
            <TasksView
              myTasks={tasksData.myTasks}
              pendingWithOthers={tasksData.pendingWithOthers}
              effectiveRoles={effectiveRoles}
              loading={loadingData && !dashboard}
              onOpenTransaction={loadTransaction}
            />
          )}

          {activeView === 'FINANCIAL' && (
            <FinancialDashboardView
              data={dashboard}
              loading={loadingData && !dashboard}
              onOpenTransaction={loadTransaction}
            />
          )}

          {activeView === 'REPORTS' && <ReportsView />}

          {activeView === 'AUDIT' && <AuditView />}

          {activeView === 'WORKFLOW_FLOWS' && canManageWorkflows && (
            <WorkflowDesignerView onWorkspaceUpdated={loadWorkspace} />
          )}

          {activeView === 'ADMIN' && isSuperAdmin && (
            <AdminView masters={masters} settings={settings} currentUserId={me?.id} onReloadAll={loadWorkspace} />
          )}

          {activeView === 'TRANSACTION' && (
            txLoading || !txDetail ? (
              <TransactionDetailSkeleton />
            ) : (
              <TransactionDetailView
                detail={txDetail}
                user={me}
                masters={masters}
                onBack={() => {
                  setActiveView('DASHBOARD');
                  if (workspaceDirtyRef.current) {
                    workspaceDirtyRef.current = false;
                    loadWorkspace();
                  }
                }}
                onRefresh={async () => {
                  workspaceDirtyRef.current = true;
                  await Promise.all([
                    selectedTxId ? loadTransaction(selectedTxId) : Promise.resolve(),
                    loadWorkspace(),
                  ]);
                  workspaceDirtyRef.current = false;
                }}
                onOpenTransaction={loadTransaction}
              />
            )
          )}
        </main>
      </div>

      {newAllocOpen && masters && (
        <NewAllocationModal
          masters={masters}
          onClose={() => setNewAllocOpen(false)}
          onCreated={async (txId) => {
            setNewAllocOpen(false);
            await loadWorkspace();
            await loadTransaction(txId);
          }}
        />
      )}

      {notifOpen && (
        <NotificationsDrawer
          notifications={notificationsList}
          onClose={() => setNotifOpen(false)}
          onMarkRead={handleMarkRead}
          onMarkAllRead={handleMarkAllRead}
          onOpenTransaction={loadTransaction}
        />
      )}

      {esignModalOpen && (
        <Modal
          title="My E-Signature"
          subtitle="This signature is automatically stamped every time you confirm completing a step, and appears on the printed document."
          helpTip={GLOSSARY.esign}
          onClose={() => setEsignModalOpen(false)}
        >
          <div className="space-y-4">
            <ESignUploader
              value={myEsignDraft}
              onChange={setMyEsignDraft}
              label="Signature Image"
              required
              idPrefix="my-esign"
            />
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEsignModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEsign || !myEsignDraft}
                onClick={handleSaveMyEsign}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md cursor-pointer disabled:opacity-50"
              >
                {savingEsign ? 'Saving...' : 'Save E-Signature'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
