import { useEffect } from 'react';
import { AlertTriangle, ArrowDownToLine, X } from 'lucide-react';
import type {
  AgentPathEntry,
  LockfileEntry,
  SkillRecord,
} from '../types/skillinabox';

interface UpdateDiffDrawerProps {
  skill: SkillRecord | null;
  entry: LockfileEntry | null;
  agentPaths: AgentPathEntry[];
  busy: boolean;
  onClose: () => void;
  onApply: () => void;
}

export function UpdateDiffDrawer({
  skill,
  entry,
  agentPaths,
  busy,
  onClose,
  onApply,
}: UpdateDiffDrawerProps) {
  useEffect(() => {
    if (!entry) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry, busy, onClose]);

  if (!entry) return null;
  const skillName = skill?.name ?? entry.name;

  const canUpdate = ['git', 'local', 'zip'].includes(entry.sourceType);
  const targets = entry.targetAgents
    .map((id) => agentPaths.find((path) => path.id === id))
    .filter((path): path is AgentPathEntry => Boolean(path));

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-surface/75 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-drawer-title"
    >
      <button
        type="button"
        className="flex-1 cursor-default"
        aria-label="Close update preview"
        disabled={busy}
        onClick={onClose}
      />
      <section className="w-full max-w-[600px] h-full bg-surface-container border-l border-outline-variant flex flex-col animate-drawer-in">
        <header className="px-gutter-xl py-gutter-lg border-b border-outline-variant flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="update-drawer-title"
                className="font-mono text-[14px] font-bold text-on-surface truncate"
              >
                {skillName}
              </h2>
              <span className="px-1.5 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container border border-secondary/50 font-mono text-[11px]">
                {entry.commitOrVersion || 'Tracked'}
              </span>
            </div>
            <p className="font-mono text-[11px] text-on-surface-variant mt-1 truncate">
              {entry.sourceUrl}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close update drawer"
            className="w-7 h-7 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-gutter-xl py-gutter-lg flex flex-col gap-5">
          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                Upstream Changelog
              </h3>
              <span className="font-mono text-[11px] text-on-surface-variant">
                Current: {entry.commitOrVersion || 'unknown'}
              </span>
            </div>
            <div className="rounded bg-surface border border-outline-variant p-3 text-[12px] leading-[18px] text-on-surface-variant">
              The current backend can reinstall the tracked source, but does not expose upstream commit history or a changelog preview.
            </div>
          </section>

          <section>
            <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-2">
              Diff Preview
            </h3>
            <div className="rounded bg-surface border border-outline-variant p-3 text-[12px] leading-[18px] text-on-surface-variant">
              File-level diffs are not available before updating. Applying the update replaces this skill from its tracked source and refreshes the lockfile entry.
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                Sync Targets &amp; Lockfile
              </h3>
              <span className="font-mono text-[11px] text-on-surface-variant">
                {targets.length} target{targets.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="rounded bg-surface border border-outline-variant p-3 flex flex-col gap-2">
              {targets.map((target) => (
                <div
                  key={target.id}
                  className="flex items-center justify-between gap-2 font-mono text-[11px]"
                >
                  <span className="text-on-surface truncate">{target.label}</span>
                  <span className="text-on-surface-variant shrink-0">
                    {entry.deployMode}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-outline-variant font-mono text-[11px] text-on-surface-variant break-all">
                skills-lock.json: {entry.skillId} · {entry.sourceType} ·{' '}
                {entry.commitOrVersion || 'no revision recorded'}
              </div>
            </div>
          </section>

          {!canUpdate && (
            <div className="rounded bg-secondary-container border border-secondary/50 p-3 text-[12px] text-on-secondary-container flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              This source type is not supported by the current update command.
            </div>
          )}
        </div>

        <footer className="px-gutter-xl py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-on-surface-variant truncate">
            {entry.sourceType} source
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !canUpdate}
              onClick={onApply}
              className="h-8 px-3.5 rounded bg-secondary hover:bg-secondary/90 text-on-secondary text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              {busy ? 'Updating…' : 'Apply Update'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
