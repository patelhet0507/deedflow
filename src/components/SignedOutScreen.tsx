import React, { useState } from 'react';
import { ShieldCheck, FileCheck2, Scale, Landmark, Mail, Lock, CheckCircle2, Clock } from 'lucide-react';
import { GLOSSARY } from '../shared/glossary.ts';
import { FieldTip, TermHelp } from './HelpTooltip.tsx';
import { NoticeModal } from './ui.tsx';

export interface VerifiedInviteInfo {
  email: string;
  name: string;
  roleTitles: string[];
  expiresAt: string;
  hasFirebaseAccount: boolean;
  canSetPasswordServerSide: boolean;
}

export function SignedOutScreen({
  onGoogleSignIn,
  onEmailSignIn,
  onResetPassword,
  inviteInfo,
  inviteLoading,
  inviteError,
  onAcceptInvitePassword,
  onAcceptInviteGoogle,
  onDismissInvite,
  isSigningIn,
  notice,
  successNotice,
  onClearNotice,
}: {
  onGoogleSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  inviteInfo: VerifiedInviteInfo | null;
  inviteLoading: boolean;
  inviteError: string | null;
  onAcceptInvitePassword: (password: string) => Promise<void>;
  onAcceptInviteGoogle: () => Promise<void>;
  onDismissInvite: () => void;
  isSigningIn: boolean;
  notice: string | null;
  successNotice: string | null;
  onClearNotice: () => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearNotice();
    await onEmailSignIn(email.trim(), password);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearNotice();
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    await onAcceptInvitePassword(password);
  };

  const handleForgotPassword = async () => {
    setLocalError(null);
    onClearNotice();
    if (!email.trim()) {
      setLocalError('Enter your email address above first, then click Forgot password.');
      return;
    }
    await onResetPassword(email.trim());
  };

  const displayedError = localError || notice || inviteError;
  const formattedExpiry = inviteInfo?.expiresAt
    ? new Date(inviteInfo.expiresAt).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
      <header className="w-full px-6 md:px-10 py-5 flex items-center justify-between gap-4 border-b border-slate-200 bg-white">
        <div className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">DeedFlow</div>
        <div className="hidden sm:block text-xs text-slate-500 truncate">Simple Tracking for Property Bookings, Agreements &amp; Sale Deeds</div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-8 lg:py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center order-2 lg:order-1">
            <p className="text-xs font-semibold text-[#1E3A5F] tracking-wide">Property Paperwork Made Simple</p>
            <h1 className="mt-2 text-3xl md:text-4xl font-semibold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Track every{' '}
              <TermHelp tip={GLOSSARY.allocation}>Booking</TermHelp>,{' '}
              <TermHelp tip={GLOSSARY.ats}>ATS</TermHelp>, and{' '}
              <TermHelp tip={GLOSSARY.saleDeed}>Sale Deed</TermHelp>{' '}
              in one place.
            </h1>
            <p className="mt-4 text-sm text-slate-600 leading-relaxed max-w-xl">
              Replace messy paper checklists with one clear tracker shared by Sales (CRM), CSO, Management, Legal, Finance (CFO), and Admin. Hover over any underlined word or input box to see what it means.
            </p>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-200 pt-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Scale className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" />
                  <TermHelp tip={GLOSSARY.threeApprovals} underline={false}>
                    3 Separate Approvals
                  </TermHelp>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Management approves Booking, ATS, and Sale Deed one by one.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Landmark className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" />
                  <TermHelp tip={GLOSSARY.moneyLock} underline={false}>
                    Price Lock &amp; Unpaid Alerts
                  </TermHelp>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Prices lock after booking approval. Any unpaid fees stay flagged until paid.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" />
                  <TermHelp tip={GLOSSARY.paperTracking} underline={false}>
                    Paper File Tracking
                  </TermHelp>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Always see who holds the physical folder, with scans backed up safely in Drive.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" />
                  <TermHelp tip={GLOSSARY.permanentHistory} underline={false}>
                    Permanent History
                  </TermHelp>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Nothing is deleted. Mistakes are fixed using{' '}
                  <TermHelp tip={GLOSSARY.sendBack} className="text-slate-700 font-medium">
                    Send Back
                  </TermHelp>{' '}
                  with a short reason.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex items-center order-1 lg:order-2">
            <div className="w-full bg-white border border-slate-200 rounded-lg p-6 sm:p-7">
              {inviteLoading ? (
                <div className="space-y-4 animate-pulse py-2" aria-label="Verifying your invitation">
                  <div className="h-3.5 w-32 bg-emerald-100 rounded" />
                  <div className="h-5 w-48 bg-slate-200 rounded" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-full bg-slate-100 rounded" />
                    <div className="h-3 w-4/5 bg-slate-100 rounded" />
                  </div>
                  <div className="h-9 w-full bg-amber-50 border border-amber-100 rounded-md" />
                  <div className="space-y-3 pt-2">
                    <div className="h-10 w-full bg-slate-100 rounded-md" />
                    <div className="h-10 w-full bg-slate-100 rounded-md" />
                    <div className="h-10 w-full bg-slate-200 rounded-md" />
                  </div>
                </div>
              ) : inviteInfo ? (
                <>
                  <div className="flex items-center gap-2 text-emerald-700 mb-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] font-semibold uppercase tracking-wide">Invitation Verified</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">Welcome, {inviteInfo.name}</h2>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    Set a password for <strong className="text-slate-800">{inviteInfo.email}</strong> ({inviteInfo.roleTitles.join(', ') || 'Team Member'}) to activate your account.
                  </p>
                  {formattedExpiry && (
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Single-use link expires {formattedExpiry}</span>
                    </div>
                  )}

                  <form onSubmit={handleInviteSubmit} className="mt-5 space-y-3">
                    <div>
                      <label htmlFor="invite-password" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Choose Password (min 8 characters)
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="invite-password"
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="At least 8 characters"
                          className="w-full h-10 pl-9 pr-3 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1E3A5F]"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="invite-confirm-password" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="invite-confirm-password"
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your password"
                          className="w-full h-10 pl-9 pr-3 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1E3A5F]"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={isSigningIn}
                      className="w-full h-10 bg-[#1E3A5F] hover:bg-[#162D4A] text-white text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isSigningIn ? 'Activating account...' : 'Activate & Sign In'}
                    </button>
                  </form>

                  <div className="my-4 flex items-center gap-3">
                    <div className="flex-1 h-px bg-slate-200" />
                    <span className="text-[11px] text-slate-400">or</span>
                    <div className="flex-1 h-px bg-slate-200" />
                  </div>

                  <button
                    type="button"
                    onClick={onAcceptInviteGoogle}
                    disabled={isSigningIn}
                    className="w-full h-10 flex items-center justify-center gap-2.5 px-4 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span>Accept with Google ({inviteInfo.email})</span>
                  </button>

                  <button
                    type="button"
                    onClick={onDismissInvite}
                    className="mt-4 w-full text-center text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Back to standard sign in
                  </button>
                </>
              ) : (
                <>
                  <h2 className="text-base font-semibold text-slate-900">Sign in to DeedFlow</h2>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    Invite-only access. Sign in with the email invited by your Super Admin.
                  </p>

                  <form onSubmit={handleSignInSubmit} className="mt-5 space-y-3">
                    <div>
                      <label htmlFor="auth-email" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Email address
                      </label>
                      <FieldTip tip={GLOSSARY.phAuthEmail}>
                        <div className="relative">
                          <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@company.com"
                            className="w-full h-10 pl-9 pr-3 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1E3A5F]"
                          />
                        </div>
                      </FieldTip>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="auth-password" className="block text-[11px] font-medium text-slate-600">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={handleForgotPassword}
                          disabled={isSigningIn}
                          className="text-[11px] font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <FieldTip tip={GLOSSARY.phAuthPasswordSignIn}>
                        <div className="relative">
                          <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-password"
                            type="password"
                            required
                            minLength={6}
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full h-10 pl-9 pr-3 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1E3A5F]"
                          />
                        </div>
                      </FieldTip>
                    </div>

                    <button
                      type="submit"
                      disabled={isSigningIn}
                      className="w-full h-10 bg-[#1E3A5F] hover:bg-[#162D4A] text-white text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isSigningIn ? 'Signing in...' : 'Sign in with Email'}
                    </button>
                  </form>

                  <div className="my-4 flex items-center gap-3">
                    <div className="flex-1 h-px bg-slate-200" />
                    <span className="text-[11px] text-slate-400">or</span>
                    <div className="flex-1 h-px bg-slate-200" />
                  </div>

                  <button
                    type="button"
                    onClick={onGoogleSignIn}
                    disabled={isSigningIn}
                    className="w-full h-10 flex items-center justify-center gap-2.5 px-4 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <p className="mt-4 text-[11px] text-slate-400 text-center">
                    Need access? Ask your Super Admin to add you and email an invite link.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="px-6 md:px-10 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>DeedFlow</span>
        <span>Invite-only access · Role-based security · Permanent history</span>
      </footer>

      {displayedError && (
        <NoticeModal
          tone="error"
          title={inviteError ? 'Invitation Link Issue' : 'Sign-In Error'}
          message={displayedError}
          onClose={() => {
            setLocalError(null);
            onClearNotice();
          }}
        />
      )}

      {!displayedError && successNotice && (
        <NoticeModal
          tone="success"
          title="Email Sent"
          message={successNotice}
          onClose={onClearNotice}
        />
      )}
    </div>
  );
}
