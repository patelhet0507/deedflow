import React, { useState } from 'react';
import { ShieldCheck, FileCheck2, Scale, Landmark, Mail, Lock, User } from 'lucide-react';

type AuthMode = 'SIGN_IN' | 'SIGN_UP';

export function SignedOutScreen({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  isSigningIn,
  notice,
  successNotice,
  onClearNotice,
}: {
  onGoogleSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (name: string, email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  isSigningIn: boolean;
  notice: string | null;
  successNotice: string | null;
  onClearNotice: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>('SIGN_IN');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    onClearNotice();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearNotice();

    if (mode === 'SIGN_UP') {
      if (!name.trim()) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      await onEmailSignUp(name.trim(), email.trim(), password);
    } else {
      await onEmailSignIn(email.trim(), password);
    }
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

  const displayedError = localError || notice;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
      <header className="w-full px-6 md:px-10 py-5 flex items-center justify-between gap-4 border-b border-slate-200 bg-white">
        <div className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">DeedFlow</div>
        <div className="hidden sm:block text-xs text-slate-500 truncate">Real Estate Document Workflow & Transaction Control</div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-8 lg:py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center order-2 lg:order-1">
            <p className="text-xs font-semibold text-[#1E3A5F] tracking-wide">Enterprise Transaction Control</p>
            <h1 className="mt-2 text-3xl md:text-4xl font-semibold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              End-to-end control for Allocation, ATS, and Sale Deed workflows.
            </h1>
            <p className="mt-4 text-sm text-slate-600 leading-relaxed max-w-xl">
              Replace paper control sheets with a role-based workflow engine connecting CRM, CSO, Management, Legal, CFO, and Admin Executive — while keeping physical legal documents, financial locks, custody logs, and immutable audit trails synchronized.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-200 pt-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Scale className="w-3.5 h-3.5 text-[#1E3A5F]" />
                  <span>Three Separate Approvals</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">Independent gates for Allocation, ATS, and Sale Deed execution.</p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Landmark className="w-3.5 h-3.5 text-[#1E3A5F]" />
                  <span>Financial Lock & Exceptions</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">Baseline amounts lock after approval; pending receipts stay tracked post-registration.</p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#1E3A5F]" />
                  <span>Physical Custody & Drive</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">Track document holder separately from workflow stage with versioned archives.</p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1E3A5F]" />
                  <span>Immutable Audit Trail</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">No hard deletes, no Reject shortcuts — Send Back requires mandatory remarks.</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex items-center order-1 lg:order-2">
            <div className="w-full bg-white border border-slate-200 rounded-lg p-6 sm:p-7">
              <div className="flex border-b border-slate-200 mb-5">
                <button
                  type="button"
                  onClick={() => switchMode('SIGN_IN')}
                  className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    mode === 'SIGN_IN'
                      ? 'border-[#1E3A5F] text-[#1E3A5F]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('SIGN_UP')}
                  className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    mode === 'SIGN_UP'
                      ? 'border-[#1E3A5F] text-[#1E3A5F]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <h2 className="text-base font-semibold text-slate-900">
                {mode === 'SIGN_IN' ? 'Sign in to workspace' : 'Create your account'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                {mode === 'SIGN_IN'
                  ? 'Use your email and password or continue with Google.'
                  : 'Register with your email and password. Your assigned role is synced automatically.'}
              </p>

              {displayedError && (
                <div className="mt-4 px-3 py-2.5 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md">
                  {displayedError}
                </div>
              )}

              {successNotice && (
                <div className="mt-4 px-3 py-2.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md">
                  {successNotice}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3">
                {mode === 'SIGN_UP' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full h-10 pl-9 pr-3 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1E3A5F]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-[11px] font-medium text-slate-600 mb-1">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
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
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="auth-password" className="block text-[11px] font-medium text-slate-600">
                      Password
                    </label>
                    {mode === 'SIGN_IN' && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        disabled={isSigningIn}
                        className="text-[11px] font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'SIGN_IN' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'SIGN_UP' ? 'At least 6 characters' : 'Enter your password'}
                      className="w-full h-10 pl-9 pr-3 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1E3A5F]"
                    />
                  </div>
                </div>

                {mode === 'SIGN_UP' && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-confirm-password"
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full h-10 pl-9 pr-3 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1E3A5F]"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="w-full h-10 bg-[#1E3A5F] hover:bg-[#162D4A] text-white text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSigningIn
                    ? mode === 'SIGN_IN'
                      ? 'Signing in...'
                      : 'Creating account...'
                    : mode === 'SIGN_IN'
                    ? 'Sign in with Email'
                    : 'Create Account'}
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
                Role titles govern every stage · Actual logged-in user recorded in audit trail
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="px-6 md:px-10 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>DeedFlow Transaction Control</span>
        <span>Cloud SQL PostgreSQL · Role-Based Access Control · Immutable Audit</span>
      </footer>
    </div>
  );
}
