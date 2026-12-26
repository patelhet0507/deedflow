import React, { useEffect, useState } from 'react';
import { Mail, RefreshCw, UserPlus, PenTool } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  ALLOWED_DELEGATION_MATRIX,
  BOOKED_BY_CLASSIFICATIONS,
  ROLE_CODES,
  ROLE_TITLES,
  SEEDED_SUPER_ADMIN_EMAIL,
  formatDateTime,
  type BookedByClassification,
  type RoleCode,
} from '../shared/types.ts';
import { GLOSSARY } from '../shared/glossary.ts';
import { ESignUploader } from './ESignUploader.tsx';
import { AlertBanner, FieldTip, InfoHint, LoadingRows, Modal, StatusText, TermHelp } from './ui.tsx';

type AdminTab = 'MASTERS' | 'USERS' | 'DELEGATIONS' | 'AUTOMATION';

export function AdminView({
  masters,
  settings,
  currentUserId,
  onReloadAll,
}: {
  masters: any;
  settings: any;
  currentUserId?: string;
  onReloadAll: () => Promise<void>;
}) {
  const [tab, setTab] = useState<AdminTab>('MASTERS');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'error' | 'success' | 'info' | 'warning'; message: string } | null>(null);

  // Project form
  const [projName, setProjName] = useState('');
  const [projCode, setProjCode] = useState('');
  const [projRera, setProjRera] = useState('');
  const [projDirectSd, setProjDirectSd] = useState(false);

  // Unit & bulk CSV
  const [unitProjId, setUnitProjId] = useState(masters?.projects?.[0]?.id ?? '');
  const [unitNo, setUnitNo] = useState('');
  const [unitType, setUnitType] = useState('3 BHK');
  const [unitArea, setUnitArea] = useState('');
  const [bulkCsv, setBulkCsv] = useState('');

  // Booked By / Source / Payment Plan
  const [bbName, setBbName] = useState('');
  const [bbClass, setBbClass] = useState<BookedByClassification>('EMPLOYEE');
  const [srcName, setSrcName] = useState('');
  const [planName, setPlanName] = useState('');

  // Delegations
  const [delegationsList, setDelegationsList] = useState<any[]>([]);
  const [delOrig, setDelOrig] = useState('');
  const [delAct, setDelAct] = useState('');
  const [delNomRole, setDelNomRole] = useState<RoleCode>('LEGAL_MANAGER');
  const [delTargetRole, setDelTargetRole] = useState<RoleCode>('CRM');
  const [delStart, setDelStart] = useState(new Date().toISOString().slice(0, 16));
  const [delEnd, setDelEnd] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16));
  const [delReason, setDelReason] = useState('');

  // Add User form
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRoles, setNewUserRoles] = useState<RoleCode[]>(['CRM']);
  const [newUserEsign, setNewUserEsign] = useState<string | null>(null);
  const [editingEsignUser, setEditingEsignUser] = useState<any | null>(null);
  const [editingEsignDraft, setEditingEsignDraft] = useState<string | null>(null);

  // Outbox & Settings
  const [outbox, setOutbox] = useState<any[]>([]);
  const [scheduledRuns, setScheduledRuns] = useState<any[]>([]);
  const [delegationsLoading, setDelegationsLoading] = useState(false);
  const [outboxLoading, setOutboxLoading] = useState(false);
  const [cfgSroRole, setCfgSroRole] = useState<'LEGAL_EXECUTIVE' | 'CRM_EXECUTIVE'>(settings?.sroEntryRole ?? 'LEGAL_EXECUTIVE');
  const [cfgSimDrive, setCfgSimDrive] = useState(Boolean(settings?.simulateDriveFailure));
  const [cfgSimEmail, setCfgSimEmail] = useState(Boolean(settings?.simulateEmailFailure));

  const loadDelegations = async () => {
    setDelegationsLoading(true);
    try {
      const res = await authFetch('/api/v1/delegations');
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load delegations.');
      setDelegationsList(json?.delegations ?? []);
    } catch (err: any) {
      setBanner({ tone: 'error', message: err?.message ?? 'Unable to load delegations.' });
    } finally {
      setDelegationsLoading(false);
    }
  };

  const loadOutbox = async () => {
    setOutboxLoading(true);
    try {
      const res = await authFetch('/api/v1/admin/outbox');
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load email outbox.');
      setOutbox(json?.outbox ?? []);
      setScheduledRuns(json?.scheduledRuns ?? []);
    } catch (err: any) {
      setBanner({ tone: 'error', message: err?.message ?? 'Unable to load email outbox.' });
    } finally {
      setOutboxLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'DELEGATIONS') loadDelegations();
    if (tab === 'AUTOMATION') loadOutbox();
  }, [tab]);

  const callJson = async (url: string, init: RequestInit, okMessage: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(url, init);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Action failed.');
      setBanner({ tone: 'success', message: okMessage });
      await onReloadAll();
      return json;
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRole = async (u: any, rc: RoleCode) => {
    const cur: RoleCode[] = u.roles ?? [];
    const next = cur.includes(rc) ? cur.filter((x) => x !== rc) : [...cur, rc];
    if (next.length === 0) {
      setBanner({ tone: 'error', message: 'Every user must retain at least one role.' });
      return;
    }
    await callJson(`/api/v1/admin/users/${u.id}/roles`, {
      method: 'POST',
      body: JSON.stringify({ roleCodes: next }),
    }, `Updated roles for ${u.name}.`);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Admin &amp; Users</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage buildings, flats, team members, e-signatures, temporary handovers, and automatic email reports.
        </p>
      </div>

      {banner && <AlertBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />}

      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        {(
          [
            ['MASTERS', 'Projects & Flats', GLOSSARY.rera],
            ['USERS', 'Team & E-Signs', GLOSSARY.esign],
            ['DELEGATIONS', 'Leave Handovers', GLOSSARY.delegation],
            ['AUTOMATION', 'Emails & Reports', GLOSSARY.dailyReport],
          ] as Array<[AdminTab, string, string]>
        ).map(([k, label, tip]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === k ? 'border-[#1E3A5F] text-[#1E3A5F]' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>{label}</span>
            <InfoHint tip={tip} />
          </button>
        ))}
      </div>

      {tab === 'MASTERS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {/* Projects */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Project Master ({masters?.projects?.length ?? 0})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await callJson(
                  '/api/v1/masters/projects',
                  {
                    method: 'POST',
                    body: JSON.stringify({ name: projName, code: projCode, reraNumber: projRera, directSaleDeedApplicable: projDirectSd }),
                  },
                  `Project "${projName}" created.`
                );
                if (res) {
                  setProjName('');
                  setProjCode('');
                  setProjRera('');
                  setProjDirectSd(false);
                }
              }}
              className="grid grid-cols-2 gap-2"
            >
              <FieldTip tip={GLOSSARY.phProjectName}>
                <input required placeholder="Project Name" value={projName} onChange={(e) => setProjName(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
              </FieldTip>
              <FieldTip tip={GLOSSARY.phProjectCode}>
                <input required placeholder="Short Code (e.g. SKY)" value={projCode} onChange={(e) => setProjCode(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md font-mono" />
              </FieldTip>
              <FieldTip tip={GLOSSARY.phReraNumber}>
                <input placeholder="RERA Number" value={projRera} onChange={(e) => setProjRera(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
              </FieldTip>
              <label className="flex items-center gap-2 text-slate-700">
                <input type="checkbox" checked={projDirectSd} onChange={(e) => setProjDirectSd(e.target.checked)} />
                <TermHelp tip={GLOSSARY.directSaleDeed}>Allow Direct Sale Deed</TermHelp>
              </label>
              <button type="submit" disabled={busy} className="col-span-2 h-9 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer">
                Add Project
              </button>
            </form>
            <div className="divide-y divide-slate-100 border-t border-slate-200 pt-2">
              {(masters?.projects ?? []).map((p: any) => (
                <div key={p.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900">{p.name} <span className="font-mono text-slate-500">({p.code})</span></div>
                    <div className="text-[11px] text-slate-500">{p.reraNumber || 'No RERA'} · Direct SD: {p.directSaleDeedApplicable ? 'Enabled' : 'No'}</div>
                  </div>
                  <StatusText status={p.isActive ? 'Active' : 'Inactive'} />
                </div>
              ))}
            </div>
          </div>

          {/* Units + Bulk CSV */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Unit Master ({masters?.units?.length ?? 0})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await callJson(
                  '/api/v1/masters/units',
                  { method: 'POST', body: JSON.stringify({ projectId: unitProjId, unitNumber: unitNo, unitType, areaSqft: unitArea || null }) },
                  `Unit ${unitNo} added.`
                );
                if (res) {
                  setUnitNo('');
                  setUnitArea('');
                }
              }}
              className="grid grid-cols-2 gap-2"
            >
              <select value={unitProjId} onChange={(e) => setUnitProjId(e.target.value)} className="h-9 px-2.5 border border-slate-300 rounded-md bg-white col-span-2">
                {(masters?.projects ?? []).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                ))}
              </select>
              <FieldTip tip={GLOSSARY.phUnitNo}>
                <input required placeholder="Flat No. (e.g. B-404)" value={unitNo} onChange={(e) => setUnitNo(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
              </FieldTip>
              <FieldTip tip={GLOSSARY.phUnitType}>
                <input placeholder="Type (e.g. 3 BHK)" value={unitType} onChange={(e) => setUnitType(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
              </FieldTip>
              <FieldTip tip={GLOSSARY.phUnitArea}>
                <input placeholder="Size sq.ft" value={unitArea} onChange={(e) => setUnitArea(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
              </FieldTip>
              <button type="submit" disabled={busy} className="h-9 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer">
                Add Flat
              </button>
            </form>
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                Add Many Flats at Once (CSV)
                <InfoHint tip={GLOSSARY.csvImport} />
              </label>
              <FieldTip tip={GLOSSARY.phBulkCsv}>
                <textarea
                  rows={3}
                  value={bulkCsv}
                  onChange={(e) => setBulkCsv(e.target.value)}
                  placeholder={'C-101, 2 BHK, 1180\nC-102, 3 BHK, 1520'}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
                />
              </FieldTip>
              <button
                type="button"
                disabled={busy || !bulkCsv.trim()}
                onClick={async () => {
                  const res = await callJson(
                    '/api/v1/masters/units/bulk-import',
                    { method: 'POST', body: JSON.stringify({ projectId: unitProjId, csvText: bulkCsv }) },
                    'Bulk unit import complete.'
                  );
                  if (res) setBulkCsv('');
                }}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-md font-medium hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Import CSV Rows
              </button>
            </div>
          </div>

          {/* Booked By Master (normalized dedupe) */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Booked By Master (Deduplicated)</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await callJson(
                  '/api/v1/masters/booked-by',
                  { method: 'POST', body: JSON.stringify({ canonicalName: bbName, classification: bbClass }) },
                  `Added canonical Booked By entry "${bbName}".`
                );
                if (res) setBbName('');
              }}
              className="flex flex-wrap gap-2"
            >
              <FieldTip tip={GLOSSARY.phBookedByName} className="flex-1 min-w-[160px]">
                <input required placeholder="Person or partner name" value={bbName} onChange={(e) => setBbName(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
              </FieldTip>
              <select value={bbClass} onChange={(e) => setBbClass(e.target.value as BookedByClassification)} className="h-9 px-2.5 border border-slate-300 rounded-md bg-white">
                {BOOKED_BY_CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button type="submit" disabled={busy} className="h-9 px-3.5 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer">
                Add
              </button>
            </form>
            <div className="divide-y divide-slate-100 border-t border-slate-200 pt-1">
              {(masters?.bookedBy ?? []).map((b: any) => (
                <div key={b.id} className="py-1.5 flex items-center justify-between">
                  <span className="text-slate-900 font-medium">{b.canonicalName}</span>
                  <span className="text-[11px] text-slate-500">{b.classification}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Sources & Payment Plans */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">Booking Sources</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await callJson(
                    '/api/v1/masters/booking-sources',
                    { method: 'POST', body: JSON.stringify({ name: srcName }) },
                    `Source "${srcName}" added.`
                  );
                  if (res) setSrcName('');
                }}
                className="flex gap-2"
              >
                <FieldTip tip={GLOSSARY.phBookingSource} className="flex-1">
                  <input required placeholder="New Booking Source" value={srcName} onChange={(e) => setSrcName(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
                </FieldTip>
                <button type="submit" disabled={busy} className="h-9 px-3.5 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer">Add</button>
              </form>
              <div className="text-slate-600">{(masters?.bookingSources ?? []).map((s: any) => s.name).join(' · ')}</div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h2 className="text-sm font-semibold text-slate-900">
                <TermHelp tip={GLOSSARY.paymentPlan} underline={false}>Payment Plans</TermHelp>
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await callJson(
                    '/api/v1/masters/payment-plans',
                    { method: 'POST', body: JSON.stringify({ name: planName }) },
                    `Payment Plan "${planName}" added.`
                  );
                  if (res) setPlanName('');
                }}
                className="flex gap-2"
              >
                <FieldTip tip={GLOSSARY.phPaymentPlan} className="flex-1">
                  <input required placeholder="New Payment Plan" value={planName} onChange={(e) => setPlanName(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
                </FieldTip>
                <button type="submit" disabled={busy} className="h-9 px-3.5 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer">Add</button>
              </form>
              <div className="text-slate-600">{(masters?.paymentPlans ?? []).map((p: any) => p.name).join(' · ')}</div>
            </div>
          </div>
        </div>
      )}

      {tab === 'USERS' && (
        <div className="space-y-5 text-xs">
          {/* Add User Form (Super Admin only) */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
              <UserPlus className="w-4 h-4 text-[#1E3A5F]" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Add New Team Member</h2>
                <p className="text-[11px] text-slate-500">
                  Assign job roles and upload the employee’s e-signature. A single-use, expiring login link is emailed automatically via SMTP.
                </p>
              </div>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (newUserRoles.length === 0) {
                  setBanner({ tone: 'error', message: 'Select at least one role for the new user.' });
                  return;
                }
                if (!newUserEsign) {
                  setBanner({ tone: 'error', message: 'Please upload or draw the employee’s e-signature before adding them.' });
                  return;
                }
                const res = await callJson(
                  '/api/v1/admin/users',
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      name: newUserName.trim(),
                      email: newUserEmail.trim(),
                      roleCodes: newUserRoles,
                      password: newUserPassword.trim() || undefined,
                      esignDataUrl: newUserEsign,
                    }),
                  },
                  `Added user "${newUserName.trim()}" (${newUserEmail.trim()}).`
                );
                if (res) {
                  const expiryText = res.inviteExpiresAt
                    ? ` Link expires ${formatDateTime(res.inviteExpiresAt)}.`
                    : '';
                  if (res.inviteSent) {
                    setBanner({
                      tone: 'success',
                      message: `Added "${newUserName.trim()}" and emailed a secure invite link to ${newUserEmail.trim()}.${expiryText}`,
                    });
                  } else if (res.inviteError) {
                    setBanner({
                      tone: 'info',
                      message: `Added "${newUserName.trim()}" in DeedFlow, but the invite email was not sent: ${res.inviteError}`,
                    });
                  }
                  setNewUserName('');
                  setNewUserEmail('');
                  setNewUserPassword('');
                  setNewUserRoles(['CRM']);
                  setNewUserEsign(null);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name *</label>
                  <FieldTip tip={GLOSSARY.phNewUserName}>
                    <input
                      required
                      minLength={2}
                      placeholder="e.g., Priya Sharma"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
                    />
                  </FieldTip>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Email Address *</label>
                  <FieldTip tip={GLOSSARY.phNewUserEmail}>
                    <input
                      required
                      type="email"
                      placeholder="name@company.com"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
                    />
                  </FieldTip>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Starting Password (Optional)</label>
                  <FieldTip tip={GLOSSARY.phNewUserPassword}>
                    <input
                      type="password"
                      minLength={6}
                      placeholder="Leave blank — user sets it via invite link"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
                    />
                  </FieldTip>
                </div>
              </div>

              <div>
                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 mb-1.5">
                  Assigned Roles *
                  <InfoHint tip={GLOSSARY.roleTitle} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ROLE_CODES.map((rc) => {
                    const checked = newUserRoles.includes(rc);
                    return (
                      <button
                        key={rc}
                        type="button"
                        onClick={() =>
                          setNewUserRoles((prev) =>
                            prev.includes(rc) ? prev.filter((x) => x !== rc) : [...prev, rc]
                          )
                        }
                        className={`px-2.5 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {ROLE_TITLES[rc]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1">
                <ESignUploader
                  value={newUserEsign}
                  onChange={setNewUserEsign}
                  label="Employee E-Signature"
                  required
                  idPrefix="admin-new-user-esign"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 bg-[#1E3A5F] hover:bg-[#162D4A] text-white font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Team Member</span>
                </button>
              </div>
            </form>
          </div>

          {/* Users Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse min-w-[960px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-4">Team Member</th>
                    <th className="py-2.5 px-3">Assigned Roles (click to toggle)</th>
                    <th className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1">E-Sign <InfoHint tip={GLOSSARY.esign} /></span>
                    </th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(masters?.users ?? []).map((u: any) => {
                    const isSelf = currentUserId && u.id === currentUserId;
                    const isSeededSa = String(u.email ?? '').toLowerCase() === SEEDED_SUPER_ADMIN_EMAIL;
                    const lockStatus = Boolean(isSelf || isSeededSa);
                    return (
                      <tr key={u.id}>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{u.name}</div>
                          <div className="text-[11px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            {ROLE_CODES.map((rc) => {
                              const active = (u.roles ?? []).includes(rc);
                              const lockedSa = isSeededSa && rc === 'SUPER_ADMIN';
                              return (
                                <button
                                  key={rc}
                                  type="button"
                                  disabled={busy || lockedSa}
                                  title={lockedSa ? 'Primary Super Admin role cannot be removed' : undefined}
                                  onClick={() => handleToggleRole(u, rc)}
                                  className={`px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer disabled:opacity-70 ${
                                    active
                                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                                  }`}
                                >
                                  {ROLE_TITLES[rc]}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEsignUser(u);
                              setEditingEsignDraft(u.esignDataUrl ?? null);
                            }}
                            className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer hover:underline"
                          >
                            {u.hasEsign && u.esignDataUrl ? (
                              <span className="inline-flex items-center gap-1.5">
                                <img
                                  src={u.esignDataUrl}
                                  alt={`${u.name} e-sign`}
                                  className="h-6 max-w-[72px] object-contain border border-slate-200 rounded bg-white px-0.5"
                                />
                                <span className="text-emerald-700">Edit</span>
                              </span>
                            ) : u.hasEsign ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <PenTool className="w-3 h-3" /> Saved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-700">
                                <PenTool className="w-3 h-3" /> Upload
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusText status={u.isActive ? 'Active' : 'Inactive'} />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            {u.isActive && !isSelf && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  callJson(
                                    `/api/v1/admin/users/${u.id}/resend-invite`,
                                    { method: 'POST' },
                                    `Sent a fresh expiring invite link to ${u.email}.`
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E3A5F] hover:underline cursor-pointer disabled:opacity-40"
                              >
                                <Mail className="w-3 h-3" />
                                <span>Send Invite</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy || lockStatus}
                              onClick={() =>
                                callJson(
                                  `/api/v1/admin/users/${u.id}/status`,
                                  {
                                    method: 'PATCH',
                                    body: JSON.stringify({ isActive: !u.isActive }),
                                  },
                                  `${u.isActive ? 'Deactivated' : 'Activated'} ${u.name}.`
                                )
                              }
                              className={`text-[11px] font-medium cursor-pointer disabled:opacity-40 ${
                                u.isActive ? 'text-rose-700 hover:underline' : 'text-emerald-700 hover:underline'
                              }`}
                            >
                              {lockStatus ? 'Protected' : u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'DELEGATIONS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Create Formal Delegation</h2>
            <p className="text-[11px] text-slate-500">
              Allowed matrix: Legal Executive → CRM / Legal Manager · Legal Manager → CRM / CFO · CFO → Management.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await callJson(
                  '/api/v1/delegations',
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      originalUserId: delOrig,
                      actingUserId: delAct,
                      nominalRoleCode: delNomRole,
                      delegatedRoleCode: delTargetRole,
                      startAt: new Date(delStart).toISOString(),
                      endAt: new Date(delEnd).toISOString(),
                      reason: delReason,
                    }),
                  },
                  'Delegation activated and logged.'
                );
                if (res) {
                  setDelReason('');
                  await loadDelegations();
                }
              }}
              className="space-y-2.5"
            >
              <FieldTip tip={GLOSSARY.phNewUserSelect}>
                <select required value={delOrig} onChange={(e) => setDelOrig(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white">
                  <option value="">Select person stepping away...</option>
                  {(masters?.users ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </FieldTip>
              <FieldTip tip={GLOSSARY.phActingUserSelect}>
                <select required value={delAct} onChange={(e) => setDelAct(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white">
                  <option value="">Select teammate covering for them...</option>
                  {(masters?.users ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </FieldTip>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={delNomRole}
                  onChange={(e) => {
                    const r = e.target.value as RoleCode;
                    setDelNomRole(r);
                    setDelTargetRole(ALLOWED_DELEGATION_MATRIX[r]?.[0] ?? 'CRM');
                  }}
                  className="h-9 px-2.5 border border-slate-300 rounded-md bg-white"
                >
                  {(Object.keys(ALLOWED_DELEGATION_MATRIX) as RoleCode[]).map((r) => (
                    <option key={r} value={r}>{ROLE_TITLES[r]}</option>
                  ))}
                </select>
                <select value={delTargetRole} onChange={(e) => setDelTargetRole(e.target.value as RoleCode)} className="h-9 px-2.5 border border-slate-300 rounded-md bg-white">
                  {(ALLOWED_DELEGATION_MATRIX[delNomRole] ?? []).map((r) => (
                    <option key={r} value={r}>{ROLE_TITLES[r]}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <FieldTip tip={GLOSSARY.phStartDate}>
                  <input type="datetime-local" value={delStart} onChange={(e) => setDelStart(e.target.value)} className="w-full h-9 px-2 border border-slate-300 rounded-md" />
                </FieldTip>
                <FieldTip tip={GLOSSARY.phEndDate}>
                  <input type="datetime-local" value={delEnd} onChange={(e) => setDelEnd(e.target.value)} className="w-full h-9 px-2 border border-slate-300 rounded-md" />
                </FieldTip>
              </div>
              <FieldTip tip={GLOSSARY.phDelegationReason}>
                <input required minLength={3} placeholder="Reason for temporary handover" value={delReason} onChange={(e) => setDelReason(e.target.value)} className="w-full h-9 px-2.5 border border-slate-300 rounded-md" />
              </FieldTip>
              <button type="submit" disabled={busy} className="w-full h-9 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer">
                Start Handover
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-900">Active & Historical Delegations</div>
            {delegationsLoading ? (
              <LoadingRows rows={4} withHeader={false} />
            ) : (
              <div className="divide-y divide-slate-100">
                {delegationsList.length === 0 ? (
                  <div className="px-4 py-6 text-slate-500 text-center">No delegations recorded.</div>
                ) : (
                  delegationsList.map((d) => (
                    <div key={d.id} className="px-4 py-3 flex items-start justify-between gap-3">
                      <div>
                        <div className="font-medium text-slate-900">
                          {d.originalUserName} ({d.nominalRoleCode}) → {d.actingUserName} ({d.delegatedRoleCode})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateTime(d.startAt)} to {formatDateTime(d.endAt)} · {d.reason}
                        </div>
                      </div>
                      {d.isActive ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await callJson(`/api/v1/delegations/${d.id}/revoke`, { method: 'POST' }, 'Delegation revoked.');
                            await loadDelegations();
                          }}
                          className="text-red-700 hover:underline font-medium cursor-pointer"
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="text-slate-400">Revoked</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'AUTOMATION' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">System & Testing Settings</h2>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">SRO Registration Entry Role (§38)</label>
                <select value={cfgSroRole} onChange={(e) => setCfgSroRole(e.target.value as 'LEGAL_EXECUTIVE' | 'CRM_EXECUTIVE')} className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white">
                  <option value="LEGAL_EXECUTIVE">Legal Executive (Default)</option>
                  <option value="CRM_EXECUTIVE">CRM Executive</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-slate-800 cursor-pointer">
                <input type="checkbox" checked={cfgSimDrive} onChange={(e) => setCfgSimDrive(e.target.checked)} />
                <span>Simulate Google Drive failure (blocks upload & scan — §99 test)</span>
              </label>
              <label className="flex items-center gap-2 text-slate-800 cursor-pointer">
                <input type="checkbox" checked={cfgSimEmail} onChange={(e) => setCfgSimEmail(e.target.checked)} />
                <span>Simulate Email delivery failure (logs to outbox without blocking workflow — §98 test)</span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  callJson(
                    '/api/v1/admin/settings',
                    {
                      method: 'PUT',
                      body: JSON.stringify({
                        sroEntryRole: cfgSroRole,
                        simulateDriveFailure: cfgSimDrive,
                        simulateEmailFailure: cfgSimEmail,
                      }),
                    },
                    'System settings saved.'
                  )
                }
                className="px-4 py-2 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer"
              >
                Save Settings
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Daily 10:00 AM Pendency & Outbox</h2>
              <p className="text-slate-500">
                Trigger the comprehensive all-project pendency report for CFO, CSO, and Management, or retry failed email outbox entries.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await callJson('/api/v1/internal/jobs/daily-pendency', { method: 'POST' }, 'Daily pendency report dispatched.');
                    await loadOutbox();
                  }}
                  className="px-3.5 py-2 bg-[#1E3A5F] text-white font-medium rounded-md cursor-pointer"
                >
                  Run Daily Pendency Job Now
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await callJson('/api/v1/admin/outbox/retry', { method: 'POST' }, 'Failed emails retried.');
                    await loadOutbox();
                  }}
                  className="px-3.5 py-2 bg-white border border-slate-300 font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Failed Emails</span>
                </button>
              </div>
              {scheduledRuns.length > 0 && (
                <div className="border-t border-slate-200 pt-2 space-y-1">
                  <div className="font-medium text-slate-700">Recent Runs</div>
                  {scheduledRuns.slice(0, 3).map((r) => (
                    <div key={r.id} className="text-[11px] text-slate-500">
                      {r.runDate} · {r.itemsCount} pending items · {r.status}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-900">Email Notification Outbox ({outbox.length})</div>
            {outboxLoading ? (
              <LoadingRows rows={5} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-4">Created</th>
                      <th className="py-2 px-3">Recipient</th>
                      <th className="py-2 px-3">Subject</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Attempts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {outbox.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-slate-500">No outbox emails yet.</td></tr>
                    ) : (
                      outbox.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
                          <td className="py-2 px-3 text-slate-700">{o.recipientEmail}</td>
                          <td className="py-2 px-3 text-slate-900">{o.subject}</td>
                          <td className="py-2 px-3"><StatusText status={o.status} /></td>
                          <td className="py-2 px-3 font-mono tabular-nums">{o.attemptCount}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {editingEsignUser && (
        <Modal
          title={`E-Signature for ${editingEsignUser.name}`}
          subtitle="Upload or draw this employee's digital signature. Past signed stages keep their original snapshot."
          helpTip={GLOSSARY.esign}
          onClose={() => setEditingEsignUser(null)}
        >
          <div className="space-y-4">
            <ESignUploader
              value={editingEsignDraft}
              onChange={setEditingEsignDraft}
              label="Employee E-Signature"
              required
              idPrefix="admin-edit-user-esign"
            />
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingEsignUser(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !editingEsignDraft}
                onClick={async () => {
                  const res = await callJson(
                    `/api/v1/admin/users/${editingEsignUser.id}/esign`,
                    {
                      method: 'PUT',
                      body: JSON.stringify({ esignDataUrl: editingEsignDraft }),
                    },
                    `Updated e-signature for ${editingEsignUser.name}.`
                  );
                  if (res) setEditingEsignUser(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152C49] rounded-md cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save E-Signature'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
