import { useEffect } from 'react';
import { AlertTriangle, FolderOpen, Settings2, Wrench, X } from 'lucide-react';
import type {
  AgentPathEntry,
  InstallDraft,
  LockfileEntry,
  SkillRecord,
} from '../types/skillinabox';

interface ConflictRepairModalProps {
  skill: SkillRecord | null;
  entry?: LockfileEntry;
  agentPath?: AgentPathEntry;
  onClose: () => void;
  onOpenFolder: (path: string) => void;
  onOpenPaths: () => void;
  onReviewUpdate: (skill: SkillRecord, entry: LockfileEntry) => void;
  onOpenCopyInstall: (draft: Partial<InstallDraft>) => void;
}

function makeCopyDraft(
  entry: LockfileEntry,
): Partial<InstallDraft> | null {
  const common = {
    targetAgents: entry.targetAgents,
    deployMode: 'copy' as const,
  };
  if (entry.sourceType === 'git') {
    return {
      ...common,
      sourceTab: 'git',
      repoUrl: entry.sourceUrl,
      subpath: entry.subpath ?? '',
    };
  }
  if (entry.sourceType === 'local') {
    return { ...common, sourceTab: 'local', localPath: entry.sourceUrl };
  }
  if (entry.sourceType === 'zip') {
    return { ...common, sourceTab: 'zip', zipPath: entry.sourceUrl };
  }
  return null;
}

export function ConflictRepairModal({
  skill,
  entry,
  agentPath,
  onClose,
  onOpenFolder,
  onOpenPaths,
  onReviewUpdate,
  onOpenCopyInstall,
}: ConflictRepairModalProps) {
  useEffect(() => {
    if (!skill) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [skill, onClose]);

  if (!skill) return null;

  const copyDraft = entry ? makeCopyDraft(entry) : null;
  const label =
    skill.status === 'missing'
      ? 'Missing SKILL.md'
      : skill.linkMode === 'unknown'
        ? 'Path or deployment conflict'
        : 'Junction / Symlink Conflict';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface/75 p-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="repair-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close repair dialog"
        onClick={onClose}
      />
      <section className="relative w-full max-w-[600px] rounded-md bg-surface-container border border-outline-variant shadow-2xl overflow-hidden">
        <header className="px-gutter-xl py-gutter-lg border-b border-outline-variant flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="repair-modal-title" className="font-headline text-headline-md text-on-surface">
                Resolve Conflict: {skill.name}
              </h2>
              <p className="font-mono text-[11px] text-on-surface-variant mt-0.5">
                Detected during workspace scan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close repair dialog"
            className="w-7 h-7 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="px-gutter-xl py-gutter-lg flex flex-col gap-4">
          <section>
            <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-2">
              Detected Diagnostics
            </h3>
            <div className="rounded bg-surface border border-outline-variant p-3">
              <span className="block font-mono text-[11px] text-on-surface break-all">
                {skill.path}
              </span>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="px-1.5 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container font-mono text-[10px]">
                  {label}
                </span>
                <span className="px-1.5 py-0.5 rounded-sm bg-surface-container-high text-on-surface-variant font-mono text-[10px]">
                  {skill.linkMode}
                </span>
                {entry && (
                  <span className="px-1.5 py-0.5 rounded-sm bg-surface-container-high text-on-surface-variant font-mono text-[10px]">
                    Tracked · {entry.commitOrVersion || entry.sourceType}
                  </span>
                )}
              </div>
            </div>
          </section>

          <section>
            <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-2">
              Resolution Strategy
            </h3>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={!entry}
                onClick={() => {
                  if (!entry) return;
                  onReviewUpdate(skill, entry);
                  onClose();
                }}
                className="w-full rounded border border-primary bg-primary-container/30 p-3 text-left hover:bg-primary-container/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="flex items-center gap-2 text-[12px] font-bold text-on-surface">
                  <Wrench className="w-3.5 h-3.5 text-primary" />
                  Restore from tracked source
                </span>
                <span className="block pl-[22px] mt-1 text-[11px] leading-[15px] text-on-surface-variant">
                  Review the tracked update, then reinstall from its recorded source.
                </span>
              </button>
              <button
                type="button"
                disabled={!copyDraft}
                onClick={() => {
                  if (!copyDraft) return;
                  onOpenCopyInstall(copyDraft);
                  onClose();
                }}
                className="w-full rounded border border-outline-variant bg-surface p-3 text-left hover:border-outline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="flex items-center gap-2 text-[12px] font-bold text-on-surface">
                  <Settings2 className="w-3.5 h-3.5 text-secondary" />
                  Switch to Copy Mode
                </span>
                <span className="block pl-[22px] mt-1 text-[11px] leading-[15px] text-on-surface-variant">
                  Opens the existing install flow with the recorded source and Copy selected.
                </span>
              </button>
            </div>
            {!entry && (
              <p className="mt-2 text-[11px] leading-[15px] text-on-surface-variant">
                This skill is not tracked, so it cannot be restored from a recorded source. Review its agent path or reinstall it from a source you trust.
              </p>
            )}
          </section>

          {agentPath && (
            <button
              type="button"
              disabled={!agentPath.exists}
              onClick={() => onOpenFolder(skill.path)}
              className="h-8 px-3 self-start rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open Target Folder
            </button>
          )}
        </div>

        <footer className="px-gutter-xl py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onOpenPaths();
              onClose();
            }}
            className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold cursor-pointer"
          >
            Agent Paths
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold cursor-pointer"
          >
            Cancel
          </button>
        </footer>
      </section>
    </div>
  );
}
