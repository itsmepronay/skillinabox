import { useEffect, useMemo, useState } from 'react';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { AlertTriangle, Check, CheckCircle2, Circle, FolderOpen, X } from 'lucide-react';
import { isTauriRuntime } from '../lib/skillinabox';
import type {
  AgentPathEntry,
  DeployMode,
  InstallDraft,
  InstallGitRequest,
  InstallLocalRequest,
  SourceTab,
} from '../types/skillinabox';

interface InstallDrawerProps {
  open: boolean;
  onClose: () => void;
  agentPaths: AgentPathEntry[];
  gitAvailable: boolean;
  isSubmitting: boolean;
  submitError: string | null;
  onClearError?: () => void;
  initialDraft?: Partial<InstallDraft>;
  onInstallGit: (req: InstallGitRequest) => Promise<void>;
  onInstallLocal: (req: InstallLocalRequest) => Promise<void>;
}

const SOURCE_TABS: { id: SourceTab; label: string }[] = [
  { id: 'git', label: 'GitHub URL' },
  { id: 'local', label: 'Local Folder' },
  { id: 'zip', label: 'ZIP Archive' },
];

function joinDisplayPath(base: string, child: string): string {
  const sep = base.includes('\\') && !base.includes('/') ? '\\' : '/';
  return `${base.replace(/[\\/]+$/, '')}${sep}${child}`;
}

export function InstallDrawer({
  open,
  onClose,
  agentPaths,
  gitAvailable,
  isSubmitting,
  submitError,
  onClearError,
  initialDraft,
  onInstallGit,
  onInstallLocal,
}: InstallDrawerProps) {
  const defaultTargets = useMemo(() => {
    const enabledIds = agentPaths.filter((p) => p.enabled && p.exists).map((p) => p.id);
    if (enabledIds.length > 0) return enabledIds;
    return agentPaths.slice(0, 1).map((p) => p.id);
  }, [agentPaths]);

  const [sourceTab, setSourceTab] = useState<SourceTab>(
    initialDraft?.sourceTab ?? 'git',
  );
  const [repoUrl, setRepoUrl] = useState(initialDraft?.repoUrl ?? '');
  const [subpath, setSubpath] = useState(initialDraft?.subpath ?? '');
  const [branch, setBranch] = useState(initialDraft?.branch ?? 'main');
  const [localPath, setLocalPath] = useState(initialDraft?.localPath ?? '');
  const [zipPath, setZipPath] = useState(initialDraft?.zipPath ?? '');
  const [selectedAgents, setSelectedAgents] = useState<string[]>(
    initialDraft?.targetAgents && initialDraft.targetAgents.length > 0
      ? initialDraft.targetAgents
      : defaultTargets,
  );
  const [deployMode, setDeployMode] = useState<DeployMode>(
    initialDraft?.deployMode ?? 'copy',
  );

  const derivedSkillName = useMemo(() => {
    if (sourceTab === 'git') {
      const candidate = subpath.trim() || repoUrl.trim();
      const parts = candidate.replace(/\.git$/, '').split(/[/:]/).filter(Boolean);
      return parts[parts.length - 1] || 'new-skill';
    }
    if (sourceTab === 'local') {
      const parts = localPath.trim().split(/[\\/]/).filter(Boolean);
      return parts[parts.length - 1] || 'local-skill';
    }
    const base = zipPath.trim().split(/[\\/]/).filter(Boolean).pop() || 'archive-skill';
    return base.replace(/\.zip$/i, '');
  }, [sourceTab, repoUrl, subpath, localPath, zipPath]);

  const targetPreviews = useMemo(() => {
    return agentPaths
      .filter((entry) => selectedAgents.includes(entry.id))
      .map((entry) => joinDisplayPath(entry.path, derivedSkillName));
  }, [agentPaths, selectedAgents, derivedSkillName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const toggleAgent = (agentId: string) => {
    setSelectedAgents((prev) =>
      prev.includes(agentId)
        ? prev.filter((id) => id !== agentId)
        : [...prev, agentId],
    );
  };

  const handleBrowseFolder = async () => {
    if (!isTauriRuntime()) return;
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: 'Select Skill Directory',
    });
    if (typeof selected === 'string' && selected.trim()) {
      setLocalPath(selected);
    }
  };

  const handleBrowseZip = async () => {
    if (!isTauriRuntime()) return;
    const selected = await openDialog({
      directory: false,
      multiple: false,
      title: 'Select Skill ZIP Archive',
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
    });
    if (typeof selected === 'string' && selected.trim()) {
      setZipPath(selected);
    }
  };

  const canSubmit =
    !isSubmitting &&
    selectedAgents.length > 0 &&
    (sourceTab === 'git'
      ? gitAvailable && repoUrl.trim().length > 0
      : sourceTab === 'local'
        ? localPath.trim().length > 0
        : zipPath.trim().length > 0);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    if (sourceTab === 'git') {
      await onInstallGit({
        repoUrl: repoUrl.trim(),
        subpath: subpath.trim() || null,
        branch: branch.trim() || null,
        targetAgents: selectedAgents,
        deployMode,
      });
    } else {
      await onInstallLocal({
        sourcePath: sourceTab === 'local' ? localPath.trim() : zipPath.trim(),
        targetAgents: selectedAgents,
        deployMode,
      });
    }
  };

  const compactSource =
    sourceTab === 'git'
      ? repoUrl.trim() || 'https://github.com/owner/repo'
      : sourceTab === 'local'
        ? localPath.trim() || '/path/to/skill'
        : zipPath.trim() || '/path/to/skill.zip';

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-surface/75 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-drawer-title"
    >
      <div className="flex-1" onClick={isSubmitting ? undefined : onClose} />

      <div className="w-full max-w-[540px] h-full bg-surface-container border-l border-outline-variant shadow-2xl flex flex-col animate-drawer-in">
        {/* Header */}
        <div className="px-gutter-xl py-gutter-lg border-b border-outline-variant flex items-start justify-between gap-gutter-md">
          <div>
            <h2
              id="install-drawer-title"
              className="font-headline text-headline-md text-on-surface"
            >
              Install Skill
            </h2>
            <p className="text-[12px] text-on-surface-variant mt-0.5">
              Fetch a skill package, select target agents, and preview lockfile changes.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close install drawer"
            className="w-7 h-7 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex items-center justify-center transition-colors duration-100 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-gutter-xl py-gutter-lg flex flex-col gap-5">
          {submitError && (
            <div className="rounded bg-error-container border border-error/60 px-3 py-2.5 text-[12px] text-on-error-container flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
              <span className="break-words">{submitError}</span>
            </div>
          )}

          {/* Source Type Tabs */}
          <div className="flex items-center gap-5 border-b border-outline-variant">
            {SOURCE_TABS.map((tab) => {
              const active = sourceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSourceTab(tab.id);
                    onClearError?.();
                  }}
                  className={`pb-2.5 text-[13px] font-bold border-b-2 transition-colors duration-100 cursor-pointer ${
                    active
                      ? 'border-primary text-on-surface'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Source Inputs */}
          {sourceTab === 'git' && (
            <div className="flex flex-col gap-3">
              {!gitAvailable && (
                <div className="rounded bg-secondary-container border border-secondary/60 px-3 py-2 text-[12px] text-on-secondary-container">
                  Git was not detected in PATH. Install Git to clone repositories, or switch to Local Folder / ZIP Archive.
                </div>
              )}

              <div>
                <label className="block text-[12px] font-bold text-on-surface mb-1.5">
                  Repository URL (HTTPS or SSH)
                </label>
                <input
                  type="text"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="w-full h-9 px-3 rounded bg-surface border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[12px] font-bold text-on-surface mb-1.5">
                    Subfolder (Optional)
                  </label>
                  <input
                    type="text"
                    value={subpath}
                    onChange={(e) => setSubpath(e.target.value)}
                    placeholder="skills/my-skill"
                    className="w-full h-9 px-3 rounded bg-surface border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-bold text-on-surface mb-1.5">
                    Branch / Tag
                  </label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    className="w-full h-9 px-3 rounded bg-surface border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {sourceTab === 'local' && (
            <div>
              <label className="block text-[12px] font-bold text-on-surface mb-1.5">
                Local Skill Directory Path
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={localPath}
                  onChange={(e) => setLocalPath(e.target.value)}
                  placeholder="/path/to/skill-folder"
                  className="flex-1 h-9 px-3 rounded bg-surface border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={handleBrowseFolder}
                  className="h-9 px-3 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-primary" />
                  <span>Browse…</span>
                </button>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-1.5">
                Directory must contain a valid <code className="font-mono text-on-surface">SKILL.md</code> manifest.
              </p>
            </div>
          )}

          {sourceTab === 'zip' && (
            <div>
              <label className="block text-[12px] font-bold text-on-surface mb-1.5">
                ZIP Archive Path
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={zipPath}
                  onChange={(e) => setZipPath(e.target.value)}
                  placeholder="/path/to/skill-package.zip"
                  className="flex-1 h-9 px-3 rounded bg-surface border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={handleBrowseZip}
                  className="h-9 px-3 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-primary" />
                  <span>Browse…</span>
                </button>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-1.5">
                Extracted with Zip Slip protection while preserving binary assets untouched.
              </p>
            </div>
          )}

          {/* Target Agents */}
          <div>
            <span className="block text-[12px] font-bold text-on-surface mb-2">
              Target Agents
            </span>
            <div className="grid grid-cols-2 gap-2">
              {agentPaths.map((agent) => {
                const checked = selectedAgents.includes(agent.id);
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => toggleAgent(agent.id)}
                    className={`px-2.5 py-2 rounded border text-left flex items-center justify-between gap-2 transition-colors duration-100 cursor-pointer ${
                      checked
                        ? 'bg-primary-container/50 border-primary text-on-surface'
                        : 'bg-surface border-outline-variant text-on-surface-variant hover:border-outline'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-primary border-primary text-on-primary'
                            : 'bg-surface border-outline'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                      </span>
                      <span className="text-[12px] font-bold truncate">
                        {agent.label}
                      </span>
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        agent.exists ? 'bg-success' : 'bg-secondary'
                      }`}
                      title={agent.exists ? 'Directory exists' : 'Will be created on deploy'}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deployment Mode */}
          <div>
            <span className="block text-[12px] font-bold text-on-surface mb-2">
              Deployment Mode
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeployMode('copy')}
                className={`p-3 rounded border text-left transition-colors duration-100 cursor-pointer ${
                  deployMode === 'copy'
                    ? 'bg-primary-container/40 border-primary'
                    : 'bg-surface border-outline-variant hover:border-outline'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[12px] font-bold text-on-surface">
                    Copy (Recommended)
                  </span>
                  {deployMode === 'copy' ? (
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-outline shrink-0" />
                  )}
                </div>
                <p className="text-[11px] leading-[15px] text-on-surface-variant">
                  Isolated directory copy; zero symlink permission issues.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDeployMode('junctionOrSymlink')}
                className={`p-3 rounded border text-left transition-colors duration-100 cursor-pointer ${
                  deployMode === 'junctionOrSymlink'
                    ? 'bg-primary-container/40 border-primary'
                    : 'bg-surface border-outline-variant hover:border-outline'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[12px] font-bold text-on-surface">
                    Junction / Symlink
                  </span>
                  {deployMode === 'junctionOrSymlink' ? (
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-outline shrink-0" />
                  )}
                </div>
                <p className="text-[11px] leading-[15px] text-on-surface-variant">
                  Live link to central store; instant local edits.
                </p>
              </button>
            </div>
          </div>

          {/* Live Deployment Preview */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-on-surface">
                Live Deployment Preview
              </span>
              <span className="font-mono text-[11px] tabular-nums text-on-surface-variant">
                {targetPreviews.length} destination{targetPreviews.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="rounded bg-surface border border-outline-variant p-3 flex flex-col gap-3 font-mono text-[11px] leading-[17px]">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-on-surface-variant mb-1">
                  Target Paths
                </div>
                {targetPreviews.length === 0 ? (
                  <div className="text-on-error-container">
                    Select at least one target agent above.
                  </div>
                ) : (
                  targetPreviews.map((path) => (
                    <div key={path} className="text-on-surface truncate" title={path}>
                      {path}
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-outline-variant/60 pt-2.5">
                <div className="text-[10px] uppercase tracking-wider text-on-surface-variant mb-1">
                  skills-lock.json Entry Preview
                </div>
                <pre className="m-0 overflow-x-auto text-[11px] leading-[17px]">
                  <span className="block bg-success-container/70 text-on-success-container px-1">
                    {`+ "skillId": "${derivedSkillName}",`}
                  </span>
                  <span className="block bg-success-container/70 text-on-success-container px-1">
                    {`+ "sourceType": "${sourceTab}",`}
                  </span>
                  <span className="block bg-success-container/70 text-on-success-container px-1">
                    {`+ "sourceUrl": "${compactSource}",`}
                  </span>
                  {sourceTab === 'git' && subpath.trim() && (
                    <span className="block bg-success-container/70 text-on-success-container px-1">
                      {`+ "subpath": "${subpath.trim()}",`}
                    </span>
                  )}
                  <span className="block bg-success-container/70 text-on-success-container px-1">
                    {`+ "deployMode": "${deployMode === 'junctionOrSymlink' ? 'junction_or_symlink' : 'copy'}",`}
                  </span>
                  <span className="block bg-success-container/70 text-on-success-container px-1">
                    {`+ "targetAgents": [${selectedAgents.map((a) => `"${a}"`).join(', ')}]`}
                  </span>
                </pre>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-gutter-xl py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-md">
          <span className="font-mono text-[11px] text-on-surface-variant">
            {isSubmitting ? 'Deploying skill package…' : 'SKILL.md verified on install'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold transition-colors duration-100 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="h-8 px-3.5 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold transition-colors duration-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Deploying…' : 'Confirm & Deploy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
