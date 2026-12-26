import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  DOC_TYPES,
  DOC_TYPE_LABELS,
  ROLE_CODES,
  ROLE_TITLES,
  WORKFLOW_TYPES,
  WORKFLOW_TYPE_LABELS,
  formatDateTime,
  type ActionCode,
  type DocType,
  type RoleCode,
  type WorkflowType,
} from '../shared/types.ts';
import {
  REQUIRED_MGMT_GATES,
  validateWorkflowFlowConfig,
  type StageDefinition,
  type WorkflowDefinitionSpec,
} from '../shared/workflowEngine.ts';
import { GLOSSARY } from '../shared/glossary.ts';
import { AlertBanner, FieldTip, InfoHint, Modal, TermHelp, WorkflowDesignerSkeleton } from './ui.tsx';

interface WorkflowTemplateRow {
  id: string;
  name: string;
  description: string;
  workflowType: WorkflowType;
  stagesJson: StageDefinition[];
  versionNo: number;
  isActiveFlow: boolean;
  isSystemDefault: boolean;
  isArchived: boolean;
  createdByName: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

const FORWARD_ACTION_OPTIONS: Array<{ value: ActionCode; label: string }> = [
  { value: 'SUBMIT', label: 'Submit' },
  { value: 'REQUEST_EXECUTION', label: 'Request Execution' },
  { value: 'APPROVE', label: 'Approve' },
  { value: 'COMPLETE', label: 'Complete' },
];

const DESIGNATABLE_ROLES: RoleCode[] = ROLE_CODES.filter(
  (r) => r !== 'SUPER_ADMIN' && r !== 'ADMIN_EXECUTIVE'
);

function cloneStages(stages: StageDefinition[]): StageDefinition[] {
  return stages.map((s) => ({
    ...s,
    standingActingRoles: [...(s.standingActingRoles ?? [])],
    delegationTargets: [...(s.delegationTargets ?? [])],
    requiredDocTypes: [...(s.requiredDocTypes ?? [])],
    sendBackTargets: [...(s.sendBackTargets ?? [])],
  }));
}

function makeStageCode(existing: StageDefinition[], prefix: string): string {
  const used = new Set(existing.map((s) => s.code));
  let idx = existing.length + 1;
  while (used.has(`${prefix}_CUSTOM_${idx}`)) idx++;
  return `${prefix}_CUSTOM_${idx}`;
}

export function WorkflowDesignerView({
  onWorkspaceUpdated,
}: {
  onWorkspaceUpdated: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'error' | 'success' | 'info' | 'warning'; message: string } | null>(null);

  const [defaults, setDefaults] = useState<Record<WorkflowType, WorkflowDefinitionSpec> | null>(null);
  const [activeFlows, setActiveFlows] = useState<Record<WorkflowType, WorkflowDefinitionSpec> | null>(null);
  const [overriddenTypes, setOverriddenTypes] = useState<string[]>([]);
  const [templates, setTemplates] = useState<WorkflowTemplateRow[]>([]);
  const [designatedRoles, setDesignatedRoles] = useState<RoleCode[]>([]);
  const [canManageDesignations, setCanManageDesignations] = useState(false);

  const [selectedType, setSelectedType] = useState<WorkflowType>('ALLOCATION');
  const [draftStages, setDraftStages] = useState<StageDefinition[]>([]);
  const [dirty, setDirty] = useState(false);
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [loadedTemplate, setLoadedTemplate] = useState<WorkflowTemplateRow | null>(null);
  const [publishNote, setPublishNote] = useState('');
  const [showAllTemplates, setShowAllTemplates] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [designationsOpen, setDesignationsOpen] = useState(false);

  // Save Template modal
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplApplyLive, setTplApplyLive] = useState(false);
  const [tplUpdateExisting, setTplUpdateExisting] = useState(false);

  const loadFlows = useCallback(async (preserveDraft = false) => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/workflow-flows');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load workflow flows.');
      setDefaults(json.defaults);
      setActiveFlows(json.activeFlows);
      setOverriddenTypes(json.overriddenTypes ?? []);
      setTemplates(json.templates ?? []);
      setDesignatedRoles(json.designatedRoles ?? []);
      setCanManageDesignations(Boolean(json.canManageDesignations));

      if (!preserveDraft && json.activeFlows?.[selectedType]) {
        setDraftStages(cloneStages(json.activeFlows[selectedType].stages));
        setDirty(false);
        setLoadedTemplate(null);
      }
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message ?? 'Unable to load workflow designer.' });
    } finally {
      setLoading(false);
    }
  }, [selectedType]);

  useEffect(() => {
    loadFlows(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectType = (wt: WorkflowType) => {
    setSelectedType(wt);
    setBanner(null);
    setExpandedCode(null);
    setLoadedTemplate(null);
    setConfirmResetOpen(false);
    setPublishNote('');
    if (activeFlows?.[wt]) {
      setDraftStages(cloneStages(activeFlows[wt].stages));
    }
    setDirty(false);
  };

  const validation = useMemo(
    () => validateWorkflowFlowConfig(selectedType, draftStages),
    [selectedType, draftStages]
  );

  const requiredMgmtGate = REQUIRED_MGMT_GATES[selectedType];
  const isCustomActive = overriddenTypes.includes(selectedType);
  const visibleTemplates = useMemo(
    () => (showAllTemplates ? templates : templates.filter((t) => t.workflowType === selectedType)),
    [templates, selectedType, showAllTemplates]
  );

  const updateStage = (idx: number, patch: Partial<StageDefinition>) => {
    setDraftStages((prev) => {
      const next = cloneStages(prev);
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
    setDirty(true);
  };

  const toggleStageArrayItem = <T extends string>(
    idx: number,
    field: 'standingActingRoles' | 'delegationTargets' | 'requiredDocTypes' | 'sendBackTargets',
    item: T
  ) => {
    setDraftStages((prev) => {
      const next = cloneStages(prev);
      const list = new Set<string>(next[idx][field] as string[]);
      if (list.has(item)) list.delete(item);
      else list.add(item);
      (next[idx] as any)[field] = Array.from(list);
      return next;
    });
    setDirty(true);
  };

  const relinkSequentialForwardTargets = (stages: StageDefinition[]): StageDefinition[] => {
    return stages.map((s, idx) => {
      if (s.isTerminal) {
        return { ...s, sequenceOrder: idx + 1, nextStageOnForward: undefined };
      }
      const nextStage = stages[idx + 1];
      return {
        ...s,
        sequenceOrder: idx + 1,
        nextStageOnForward: nextStage?.code ?? s.nextStageOnForward,
      };
    });
  };

  const moveStage = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= draftStages.length) return;
    if (draftStages[idx].isTerminal || draftStages[targetIdx].isTerminal) return;
    setDraftStages((prev) => {
      const next = cloneStages(prev);
      const tmp = next[idx];
      next[idx] = next[targetIdx];
      next[targetIdx] = tmp;
      return relinkSequentialForwardTargets(next);
    });
    setDirty(true);
  };

  const addCustomStage = () => {
    const prefix = selectedType === 'SALE_DEED' ? 'SD' : selectedType === 'UNIT_CHANGE' ? 'UC' : selectedType === 'CUSTOMER_CHANGE' ? 'CC' : selectedType === 'CANCELLATION' ? 'CANC' : selectedType;
    const newCode = makeStageCode(draftStages, prefix);
    const terminalIdx = draftStages.findIndex((s) => s.isTerminal);
    const insertIdx = terminalIdx >= 0 ? terminalIdx : draftStages.length;
    const newStage: StageDefinition = {
      code: newCode,
      name: 'New Review Stage',
      sequenceOrder: insertIdx + 1,
      nominalRole: 'CRM',
      standingActingRoles: [],
      allowDelegation: false,
      delegationTargets: [],
      requiredDocTypes: [],
      forwardActionCode: 'APPROVE',
      actionLabel: 'Approve & Continue',
      nextStageOnForward: draftStages[insertIdx]?.code,
      sendBackTargets: draftStages[insertIdx - 1] ? [draftStages[insertIdx - 1].code] : [],
    };
    setDraftStages((prev) => {
      const next = cloneStages(prev);
      next.splice(insertIdx, 0, newStage);
      return relinkSequentialForwardTargets(next);
    });
    setExpandedCode(newCode);
    setDirty(true);
  };

  const removeStage = (idx: number) => {
    const stage = draftStages[idx];
    if (!stage) return;
    if (stage.isTerminal || (requiredMgmtGate && stage.approvalGateCode === requiredMgmtGate)) return;
    setDraftStages((prev) => {
      const removedCode = prev[idx].code;
      const remaining = cloneStages(prev)
        .filter((_, i) => i !== idx)
        .map((s) => ({
          ...s,
          sendBackTargets: (s.sendBackTargets ?? []).filter((t) => t !== removedCode),
        }));
      return relinkSequentialForwardTargets(remaining);
    });
    if (expandedCode === stage.code) setExpandedCode(null);
    setDirty(true);
  };

  const handlePublishLive = async () => {
    if (!validation.valid) {
      setBanner({ tone: 'error', message: `Cannot publish: ${validation.errors[0]}` });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/workflow-flows/${selectedType}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stages: draftStages,
          note: publishNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to publish flow.');
      setDirty(false);
      setPublishNote('');
      setBanner({ tone: 'success', message: `${WORKFLOW_TYPE_LABELS[selectedType]} live workflow published (v${json.template.versionNo}).` });
      await loadFlows(true);
      await onWorkspaceUpdated();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleResetToDefault = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/workflow-flows/${selectedType}/reset`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to reset workflow.');
      setConfirmResetOpen(false);
      if (defaults?.[selectedType]) {
        setDraftStages(cloneStages(defaults[selectedType].stages));
      }
      setLoadedTemplate(null);
      setDirty(false);
      setBanner({ tone: 'info', message: `${WORKFLOW_TYPE_LABELS[selectedType]} reset to Spec v1.2 default.` });
      await loadFlows(true);
      await onWorkspaceUpdated();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const openSaveTemplateModal = () => {
    if (loadedTemplate && !loadedTemplate.isSystemDefault && loadedTemplate.workflowType === selectedType) {
      setTplName(loadedTemplate.name);
      setTplDesc(loadedTemplate.description);
      setTplUpdateExisting(true);
    } else {
      setTplName(`${WORKFLOW_TYPE_LABELS[selectedType]} Template`);
      setTplDesc('');
      setTplUpdateExisting(false);
    }
    setTplApplyLive(false);
    setSaveModalOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) {
      setBanner({ tone: 'error', message: `Fix flow errors before saving template: ${validation.errors[0]}` });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const isUpdate = tplUpdateExisting && loadedTemplate && loadedTemplate.workflowType === selectedType && !loadedTemplate.isSystemDefault;
      const url = isUpdate ? `/api/v1/workflow-templates/${loadedTemplate!.id}` : '/api/v1/workflow-templates';
      const method = isUpdate ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: tplName.trim(),
          description: tplDesc.trim(),
          workflowType: selectedType,
          stages: draftStages,
          ...(isUpdate ? {} : { applyImmediately: tplApplyLive }),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to save template.');
      setSaveModalOpen(false);
      setLoadedTemplate(json.template);
      setDirty(false);
      setBanner({
        tone: 'success',
        message: isUpdate
          ? `Template "${json.template.name}" updated to v${json.template.versionNo}.`
          : `Template "${json.template.name}" saved${tplApplyLive ? ' and applied live' : ''}.`,
      });
      await loadFlows(true);
      if (tplApplyLive) await onWorkspaceUpdated();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleLoadTemplate = (tpl: WorkflowTemplateRow) => {
    setSelectedType(tpl.workflowType);
    setDraftStages(cloneStages(tpl.stagesJson));
    setLoadedTemplate(tpl);
    setDirty(true);
    setExpandedCode(null);
    setBanner({
      tone: 'info',
      message: `Loaded template "${tpl.name}" (v${tpl.versionNo}) into the editor. Review and click Publish Live Flow to activate.`,
    });
  };

  const handleApplyTemplate = async (tpl: WorkflowTemplateRow) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/workflow-templates/${tpl.id}/apply`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to apply template.');
      if (tpl.workflowType === selectedType) {
        setDraftStages(cloneStages(tpl.stagesJson));
        setLoadedTemplate(json.template);
        setDirty(false);
      }
      setBanner({
        tone: 'success',
        message: `Template "${tpl.name}" (v${tpl.versionNo}) is now live for ${WORKFLOW_TYPE_LABELS[tpl.workflowType]}.`,
      });
      await loadFlows(true);
      await onWorkspaceUpdated();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveTemplate = async (tplId: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/v1/workflow-templates/${tplId}/archive`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to archive template.');
      setConfirmArchiveId(null);
      if (loadedTemplate?.id === tplId) setLoadedTemplate(null);
      setBanner({ tone: 'info', message: `Archived template "${json.template.name}". Historical audit record preserved.` });
      await loadFlows(true);
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const toggleDesignatedRole = async (role: RoleCode) => {
    const next = designatedRoles.includes(role)
      ? designatedRoles.filter((r) => r !== role)
      : [...designatedRoles, role];
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/v1/workflow-flows/designated-roles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ designatedRoles: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to update designated roles.');
      setDesignatedRoles(json.designatedRoles);
      setBanner({
        tone: 'success',
        message: `Updated workflow builder access. Designated roles: ${
          json.designatedRoles.length
            ? json.designatedRoles.map((r: RoleCode) => ROLE_TITLES[r]).join(', ')
            : 'None (Super Admin & Admin Executive only)'
        }.`,
      });
      await onWorkspaceUpdated();
    } catch (err: any) {
      setBanner({ tone: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (loading && !activeFlows) {
    return <WorkflowDesignerSkeleton />;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <span>Edit Steps & Templates</span>
            <InfoHint tip={GLOSSARY.workflowTemplate} />
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Change the order of steps, pick who handles each step, and set send-back rules. Required Management approvals and the no-Reject rule stay locked.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canManageDesignations && (
            <button
              type="button"
              onClick={() => setDesignationsOpen((o) => !o)}
              className="h-9 px-3 text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Who Can Edit ({designatedRoles.length})</span>
              <InfoHint tip={GLOSSARY.designatedRoles} />
            </button>
          )}
        </div>
      </div>

      {banner && <AlertBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />}

      {/* Super Admin Designated Roles Card */}
      {canManageDesignations && designationsOpen && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Who Can Edit Steps & Templates</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Super Admin and Admin Executive always have access. Pick extra roles allowed to change steps or manage saved templates.
              </p>
            </div>
            <span className="text-[11px] font-medium text-slate-500">Super Admin Only</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
            {DESIGNATABLE_ROLES.map((role) => {
              const checked = designatedRoles.includes(role);
              return (
                <label
                  key={role}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-md border text-xs cursor-pointer transition-colors ${
                    checked ? 'border-[#1E3A5F] bg-slate-50 text-slate-900' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy}
                    onChange={() => toggleDesignatedRole(role)}
                    className="rounded border-slate-300 text-[#1E3A5F]"
                  />
                  <span className="font-medium truncate">{ROLE_TITLES[role]}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Workflow Type Tabs */}
      <div className="border-b border-slate-200 overflow-x-auto">
        <div className="flex gap-5 min-w-max">
          {WORKFLOW_TYPES.map((wt) => {
            const active = selectedType === wt;
            const custom = overriddenTypes.includes(wt);
            return (
              <button
                key={wt}
                type="button"
                onClick={() => handleSelectType(wt)}
                className={`pb-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#1E3A5F] text-[#1E3A5F]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {WORKFLOW_TYPE_LABELS[wt]}
                {custom && <span className="ml-1.5 text-[10px] font-mono text-amber-700">• Custom</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Editor + Saved Templates Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Stage Editor */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">{WORKFLOW_TYPE_LABELS[selectedType]}</h2>
                  <span className="text-[11px] font-medium text-slate-500">
                    · {isCustomActive ? 'Custom Live Flow' : 'Spec v1.2 Default'}
                    {dirty ? ' · Unsaved Changes' : ''}
                  </span>
                </div>
                {loadedTemplate && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Editing from template: <span className="font-medium text-slate-700">{loadedTemplate.name}</span> (v{loadedTemplate.versionNo})
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={addCustomStage}
                  className="h-8 px-2.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Step</span>
                </button>
                <button
                  type="button"
                  onClick={openSaveTemplateModal}
                  disabled={busy || !validation.valid}
                  className="h-8 px-2.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Template</span>
                </button>
                {isCustomActive && (
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    disabled={busy}
                    className="h-8 px-2.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Default</span>
                  </button>
                )}
              </div>
            </div>

            {confirmResetOpen && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>Reset {WORKFLOW_TYPE_LABELS[selectedType]} to the Spec v1.2 default? Saved templates stay preserved.</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="px-2.5 py-1 border border-amber-300 bg-white rounded text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToDefault}
                    disabled={busy}
                    className="px-2.5 py-1 bg-amber-700 text-white rounded text-xs font-medium cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            )}

            {/* Live Forward Path Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
              <div className="text-[11px] font-medium text-slate-500 mb-2">Forward Path Preview</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {draftStages.map((s, idx) => (
                  <React.Fragment key={`${s.code}-${idx}`}>
                    <span className={`font-medium ${s.isTerminal ? 'text-emerald-700' : s.approvalGateCode && s.approvalGateCode === requiredMgmtGate ? 'text-[#1E3A5F]' : 'text-slate-700'}`}>
                      {idx + 1}. {s.name || s.code}
                    </span>
                    {idx < draftStages.length - 1 && <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Live Validation Errors */}
            {!validation.valid && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md space-y-1 text-xs text-rose-800">
                <div className="font-semibold">Fix these workflow guardrail issues before saving:</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Ordered Stages */}
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
              {draftStages.map((stage, idx) => {
                const isProtectedGate = Boolean(requiredMgmtGate && stage.approvalGateCode === requiredMgmtGate);
                const isLocked = isProtectedGate || Boolean(stage.isTerminal);
                const isExpanded = expandedCode === stage.code;
                const otherStages = draftStages.filter((o) => o.code !== stage.code);

                return (
                  <div key={`${stage.code}-${idx}`} className="bg-white">
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedCode(isExpanded ? null : stage.code)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className="font-mono text-[11px] text-slate-400 w-5 shrink-0 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 truncate">{stage.name || '(Unnamed Stage)'}</span>
                            {isProtectedGate && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#1E3A5F]">
                                <Lock className="w-2.5 h-2.5" />
                                Mandatory Gate ({stage.approvalGateCode})
                              </span>
                            )}
                            {stage.isTerminal && (
                              <span className="text-[10px] font-medium text-emerald-700">Terminal Stage</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            <span className="font-mono">{stage.code}</span> · {ROLE_TITLES[stage.nominalRole] ?? stage.nominalRole}
                            {stage.standingActingRoles?.length
                              ? ` (acting: ${stage.standingActingRoles.map((r) => ROLE_TITLES[r]).join(', ')})`
                              : ''}
                            {!stage.isTerminal && stage.nextStageOnForward ? ` → ${stage.nextStageOnForward}` : ''}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveStage(idx, -1)}
                          disabled={idx === 0 || Boolean(stage.isTerminal)}
                          title="Move up"
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStage(idx, 1)}
                          disabled={idx >= draftStages.length - 1 || Boolean(stage.isTerminal) || Boolean(draftStages[idx + 1]?.isTerminal)}
                          title="Move down"
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeStage(idx)}
                          disabled={isLocked}
                          title={isLocked ? 'Mandatory gate or terminal stage cannot be deleted' : 'Remove stage'}
                          className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded disabled:opacity-25 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 bg-slate-50/50 space-y-4 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Step Name * <InfoHint tip="Plain name shown to users on the deal checklist and timeline." className="ml-0.5" />
                            </label>
                            <FieldTip tip="Type a short, easy name for this step (for example: Manager Check).">
                              <input
                                type="text"
                                value={stage.name}
                                onChange={(e) => updateStage(idx, { name: e.target.value })}
                                placeholder="e.g. Manager Check"
                                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white text-xs"
                              />
                            </FieldTip>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              <TermHelp tip={GLOSSARY.stageCode}>Step Code</TermHelp>
                            </label>
                            <FieldTip tip={GLOSSARY.stageCode}>
                              <input
                                type="text"
                                value={stage.code}
                                disabled={isLocked}
                                onChange={(e) => {
                                  const code = e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
                                  const oldCode = stage.code;
                                  setDraftStages((prev) =>
                                    cloneStages(prev).map((item, i) => {
                                      if (i === idx) return { ...item, code };
                                      return {
                                        ...item,
                                        nextStageOnForward: item.nextStageOnForward === oldCode ? code : item.nextStageOnForward,
                                        sendBackTargets: (item.sendBackTargets ?? []).map((t) => (t === oldCode ? code : t)),
                                      };
                                    })
                                  );
                                  setExpandedCode(code);
                                  setDirty(true);
                                }}
                                placeholder="e.g. ALLOC_CHECK"
                                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white disabled:bg-slate-100 font-mono text-xs"
                              />
                            </FieldTip>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              <TermHelp tip={GLOSSARY.nominalRole}>Main Role</TermHelp>
                            </label>
                            <FieldTip tip={GLOSSARY.nominalRole}>
                              <select
                                value={stage.nominalRole}
                                disabled={isProtectedGate}
                                onChange={(e) => updateStage(idx, { nominalRole: e.target.value as RoleCode })}
                                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white disabled:bg-slate-100 text-xs"
                              >
                                {ROLE_CODES.filter((r) => r !== 'SUPER_ADMIN').map((rc) => (
                                  <option key={rc} value={rc}>{ROLE_TITLES[rc]}</option>
                                ))}
                              </select>
                            </FieldTip>
                          </div>

                          {!stage.isTerminal && (
                            <>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  <TermHelp tip={GLOSSARY.forwardAction}>Button Action</TermHelp>
                                </label>
                                <FieldTip tip={GLOSSARY.forwardAction}>
                                  <select
                                    value={stage.forwardActionCode ?? 'APPROVE'}
                                    onChange={(e) => updateStage(idx, { forwardActionCode: e.target.value as ActionCode })}
                                    className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white text-xs"
                                  >
                                    {FORWARD_ACTION_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                  </select>
                                </FieldTip>
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Button Text <InfoHint tip={GLOSSARY.phActionLabel} className="ml-0.5" />
                                </label>
                                <FieldTip tip={GLOSSARY.phActionLabel}>
                                  <input
                                    type="text"
                                    value={stage.actionLabel ?? ''}
                                    onChange={(e) => updateStage(idx, { actionLabel: e.target.value })}
                                    placeholder="e.g., Approve & Send Next"
                                    className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white text-xs"
                                  />
                                </FieldTip>
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Next Step After Confirm <InfoHint tip="Which step the deal jumps to automatically once this step is confirmed." className="ml-0.5" />
                                </label>
                                <FieldTip tip="Pick the next step that should open automatically after this step is completed.">
                                  <select
                                    value={stage.nextStageOnForward ?? ''}
                                    onChange={(e) => updateStage(idx, { nextStageOnForward: e.target.value })}
                                    className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white text-xs"
                                  >
                                    <option value="">Select next step...</option>
                                    {otherStages.map((o) => (
                                      <option key={o.code} value={o.code}>{o.name} ({o.code})</option>
                                    ))}
                                  </select>
                                </FieldTip>
                              </div>
                            </>
                          )}
                        </div>

                        {!stage.isTerminal && (
                          <>
                            {/* Send-Back Targets */}
                            <div>
                              <div className="text-[11px] font-medium text-slate-600 mb-1.5 flex items-center gap-1.5">
                                <TermHelp tip={GLOSSARY.sendBackTargets}>Allowed Send-Back Steps</TermHelp>
                                <span className="text-slate-400 font-normal">(reason required — no Reject button)</span>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {otherStages.filter((o) => !o.isTerminal).map((o) => {
                                  const checked = (stage.sendBackTargets ?? []).includes(o.code);
                                  return (
                                    <label
                                      key={o.code}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded text-[11px] cursor-pointer ${
                                        checked ? 'border-[#1E3A5F] bg-white text-slate-900' : 'border-slate-200 text-slate-500 bg-white'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleStageArrayItem(idx, 'sendBackTargets', o.code)}
                                        className="rounded border-slate-300"
                                      />
                                      <span>{o.name}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Standing Acting Roles */}
                            <div>
                              <div className="text-[11px] font-medium text-slate-600 mb-1.5">
                                <TermHelp tip={GLOSSARY.standingActing}>Backup Roles (Can Always Step In)</TermHelp>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {ROLE_CODES.filter((r) => r !== 'SUPER_ADMIN' && r !== stage.nominalRole).map((rc) => {
                                  const checked = (stage.standingActingRoles ?? []).includes(rc);
                                  return (
                                    <label
                                      key={rc}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded text-[11px] cursor-pointer ${
                                        checked ? 'border-[#1E3A5F] bg-white text-slate-900' : 'border-slate-200 text-slate-500 bg-white'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleStageArrayItem(idx, 'standingActingRoles', rc)}
                                        className="rounded border-slate-300"
                                      />
                                      <span>{ROLE_TITLES[rc]}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Delegation Toggle & Targets */}
                            <div className="space-y-2">
                              <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(stage.allowDelegation)}
                                  onChange={(e) => updateStage(idx, { allowDelegation: e.target.checked })}
                                  className="rounded border-slate-300"
                                />
                                <span>Allow formal role delegation for this stage</span>
                              </label>
                              {stage.allowDelegation && (
                                <div className="flex flex-wrap gap-2 pl-5">
                                  {ROLE_CODES.filter((r) => r !== 'SUPER_ADMIN' && r !== stage.nominalRole).map((rc) => {
                                    const checked = (stage.delegationTargets ?? []).includes(rc);
                                    return (
                                      <label
                                        key={rc}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded text-[11px] cursor-pointer ${
                                          checked ? 'border-[#1E3A5F] bg-white text-slate-900' : 'border-slate-200 text-slate-500 bg-white'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => toggleStageArrayItem(idx, 'delegationTargets', rc)}
                                          className="rounded border-slate-300"
                                        />
                                        <span>{ROLE_TITLES[rc]}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Required Documents */}
                            <div>
                              <div className="text-[11px] font-medium text-slate-600 mb-1.5">Required Uploaded Documents</div>
                              <div className="flex flex-wrap gap-2">
                                {DOC_TYPES.map((dt) => {
                                  const checked = (stage.requiredDocTypes ?? []).includes(dt);
                                  return (
                                    <label
                                      key={dt}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded text-[11px] cursor-pointer ${
                                        checked ? 'border-[#1E3A5F] bg-white text-slate-900' : 'border-slate-200 text-slate-500 bg-white'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleStageArrayItem(idx, 'requiredDocTypes', dt as DocType)}
                                        className="rounded border-slate-300"
                                      />
                                      <span>{DOC_TYPE_LABELS[dt]}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Publish Footer */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <FieldTip tip={GLOSSARY.phFlowAuditNote} className="flex-1 min-w-[220px]">
                <input
                  type="text"
                  value={publishNote}
                  onChange={(e) => setPublishNote(e.target.value)}
                  placeholder="Optional note explaining why you changed these steps..."
                  className="w-full h-9 px-3 border border-slate-300 rounded-md text-xs bg-white"
                />
              </FieldTip>
              <button
                type="button"
                onClick={handlePublishLive}
                disabled={busy || !validation.valid}
                className="h-9 px-4 bg-[#1E3A5F] hover:bg-[#162D4A] disabled:opacity-50 text-white text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Make Flow Live</span>
              </button>
            </div>
          </div>
        </div>

        {/* Saved Templates Panel */}
        <div className="lg:col-span-4 space-y-3">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <span>Saved Templates</span>
                  <InfoHint tip={GLOSSARY.workflowTemplate} />
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">Reusable step-by-step setups</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllTemplates((s) => !s)}
                className="text-[11px] font-medium text-[#1E3A5F] hover:underline cursor-pointer whitespace-nowrap"
              >
                {showAllTemplates ? 'This flow only' : 'Show all'}
              </button>
            </div>

            {visibleTemplates.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 space-y-1">
                <p>No saved templates yet{showAllTemplates ? '' : ` for ${WORKFLOW_TYPE_LABELS[selectedType]}`}.</p>
                <p className="text-[11px] text-slate-400">Use Save Template to capture a reusable flow version.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleTemplates.map((tpl) => (
                  <div key={tpl.id} className="border border-slate-200 rounded-md p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">{tpl.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {WORKFLOW_TYPE_LABELS[tpl.workflowType]} · <span className="font-mono">v{tpl.versionNo}</span> ·{' '}
                          <span className="font-mono tabular-nums">{tpl.stagesJson?.length ?? 0}</span> stages
                        </div>
                      </div>
                      {tpl.isActiveFlow && (
                        <span className="text-[10px] font-semibold text-emerald-700 whitespace-nowrap inline-flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          Live
                        </span>
                      )}
                    </div>

                    {tpl.description && <p className="text-[11px] text-slate-600 leading-relaxed">{tpl.description}</p>}

                    <div className="text-[10px] text-slate-400">
                      Updated by {tpl.updatedByName} · {formatDateTime(tpl.updatedAt)}
                    </div>

                    {confirmArchiveId === tpl.id ? (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-800">Archive template?</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveId(null)}
                            className="px-2 py-1 border border-slate-300 rounded text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchiveTemplate(tpl.id)}
                            disabled={busy}
                            className="px-2 py-1 bg-amber-700 text-white rounded font-medium cursor-pointer"
                          >
                            Archive
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLoadTemplate(tpl)}
                          className="px-2 py-1 text-[11px] font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          Load
                        </button>
                        {!tpl.isActiveFlow && (
                          <button
                            type="button"
                            onClick={() => handleApplyTemplate(tpl)}
                            disabled={busy}
                            className="px-2 py-1 text-[11px] font-medium border border-[#1E3A5F] text-[#1E3A5F] hover:bg-slate-50 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            Apply Live
                          </button>
                        )}
                        {!tpl.isSystemDefault && (
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveId(tpl.id)}
                            disabled={busy}
                            className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-amber-800 hover:bg-amber-50 rounded inline-flex items-center gap-1 cursor-pointer ml-auto"
                          >
                            <Archive className="w-3 h-3" />
                            Archive
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Save Template Modal */}
      {saveModalOpen && (
        <Modal
          title="Save Workflow Template"
          subtitle={`Save the current ${WORKFLOW_TYPE_LABELS[selectedType]} flow (${draftStages.length} stages) as a reusable template.`}
          onClose={() => setSaveModalOpen(false)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveTemplate} className="space-y-3.5 text-xs">
            {loadedTemplate && !loadedTemplate.isSystemDefault && loadedTemplate.workflowType === selectedType && (
              <div className="flex gap-4 pb-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={tplUpdateExisting}
                    onChange={() => setTplUpdateExisting(true)}
                  />
                  <span>Update "{loadedTemplate.name}"</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={!tplUpdateExisting}
                    onChange={() => setTplUpdateExisting(false)}
                  />
                  <span>Save as new</span>
                </label>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Template Name * <InfoHint tip={GLOSSARY.phTemplateName} className="ml-0.5" />
              </label>
              <FieldTip tip={GLOSSARY.phTemplateName}>
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="e.g., Fast Sale Deed Check"
                  className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
                />
              </FieldTip>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Short Description <InfoHint tip={GLOSSARY.phTemplateDesc} className="ml-0.5" />
              </label>
              <FieldTip tip={GLOSSARY.phTemplateDesc}>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={tplDesc}
                  onChange={(e) => setTplDesc(e.target.value)}
                  placeholder="When should the team use this template?"
                  className="w-full p-2.5 border border-slate-300 rounded-md bg-white"
                />
              </FieldTip>
            </div>

            {!(tplUpdateExisting && loadedTemplate && !loadedTemplate.isSystemDefault) && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplApplyLive}
                  onChange={(e) => setTplApplyLive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Apply immediately as the live {WORKFLOW_TYPE_LABELS[selectedType]} workflow</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="px-3 py-2 border border-slate-300 rounded-md text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 bg-[#1E3A5F] hover:bg-[#162D4A] disabled:opacity-50 text-white rounded-md font-medium cursor-pointer"
              >
                {tplUpdateExisting ? 'Update Template' : 'Save Template'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
