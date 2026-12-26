import { ArrowDownToLine, FileText, Trash2 } from 'lucide-react';
import type { LockfileEntry, SkillRecord } from '../types/skillinabox';

export interface InstalledSkillRow {
  skill: SkillRecord;
  lockEntry?: LockfileEntry;
  busy: boolean;
}

interface InstalledSkillsTableProps {
  rows: InstalledSkillRow[];
  onInspect: (skill: SkillRecord) => void;
  onToggleEnabled: (skill: SkillRecord, enabled: boolean) => void;
  onUpdate: (skill: SkillRecord, entry: LockfileEntry) => void;
  onRepair: (skill: SkillRecord, entry?: LockfileEntry) => void;
  onUninstall: (skill: SkillRecord, entry?: LockfileEntry) => void;
}

function sourceLabel(entry?: LockfileEntry): string {
  if (!entry) return 'Untracked';
  return entry.sourceType === 'git'
    ? 'Git'
    : entry.sourceType === 'zip'
      ? 'ZIP'
      : 'Local';
}

function stateLabel(skill: SkillRecord): string {
  switch (skill.status) {
    case 'enabled':
      return 'Enabled';
    case 'disabled':
      return 'Disabled';
    case 'conflict':
      return 'Conflict';
    case 'missing':
      return 'Missing SKILL.md';
  }
}

export function InstalledSkillsTable({
  rows,
  onInspect,
  onToggleEnabled,
  onUpdate,
  onRepair,
  onUninstall,
}: InstalledSkillsTableProps) {
  return (
    <div className="rounded bg-surface-container border border-outline-variant overflow-x-auto">
      <table className="w-full min-w-[900px] text-left border-collapse">
        <thead>
          <tr className="border-b border-outline-variant bg-surface-container-low text-[11px] text-on-surface-variant font-label">
            <th className="py-2.5 px-3 font-bold">Skill</th>
            <th className="py-2.5 px-3 font-bold">Version / Commit</th>
            <th className="py-2.5 px-3 font-bold">Source</th>
            <th className="py-2.5 px-3 font-bold">Target Agents</th>
            <th className="py-2.5 px-3 font-bold">State</th>
            <th className="py-2.5 px-3 font-bold text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/70 text-[12px]">
          {rows.map(({ skill, lockEntry, busy }) => (
            <tr
              key={skill.id}
              className={`hover:bg-surface-container-high/40 transition-colors duration-100 ${
                skill.status === 'disabled' ? 'opacity-75' : ''
              } ${busy ? 'opacity-60' : ''}`}
            >
              <td className="py-2.5 px-3 max-w-[330px]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onInspect(skill)}
                  className="font-mono font-medium text-on-surface hover:text-primary text-left truncate max-w-full cursor-pointer"
                >
                  {skill.name}
                </button>
                <p className="text-[11px] leading-4 text-on-surface-variant truncate">
                  {skill.description || 'No description provided in SKILL.md frontmatter.'}
                </p>
              </td>
              <td className="py-2.5 px-3 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
                {skill.version || lockEntry?.commitOrVersion || '—'}
              </td>
              <td className="py-2.5 px-3 whitespace-nowrap">
                <span className="px-1.5 py-0.5 rounded-sm bg-surface border border-outline-variant text-[10px] text-on-surface-variant">
                  {sourceLabel(lockEntry)}
                </span>
              </td>
              <td className="py-2.5 px-3">
                <span
                  className="font-mono text-[11px] text-on-surface-variant truncate block max-w-[230px]"
                  title={skill.path}
                >
                  {skill.agentLabel}
                </span>
              </td>
              <td className="py-2.5 px-3 whitespace-nowrap">
                {skill.status === 'conflict' || skill.status === 'missing' ? (
                  <button
                    type="button"
                    onClick={() => onRepair(skill, lockEntry)}
                    className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-bold cursor-pointer ${
                      skill.status === 'conflict'
                        ? 'bg-error-container text-on-error-container border-error/50'
                        : 'bg-secondary-container text-on-secondary-container border-secondary/50'
                    }`}
                  >
                    {stateLabel(skill)} · Review
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={skill.status === 'enabled'}
                      aria-label={`Toggle ${skill.name}`}
                      disabled={busy}
                      onClick={() =>
                        onToggleEnabled(skill, skill.status !== 'enabled')
                      }
                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors duration-100 cursor-pointer disabled:opacity-50 ${
                        skill.status === 'enabled'
                          ? 'bg-primary/25 border-primary'
                          : 'bg-surface border-outline-variant'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 rounded-full transition-transform duration-100 ${
                          skill.status === 'enabled'
                            ? 'translate-x-3 bg-primary'
                            : 'translate-x-0.5 bg-on-surface-variant'
                        }`}
                      />
                    </button>
                    <span className="text-on-surface-variant">
                      {stateLabel(skill)}
                    </span>
                  </div>
                )}
              </td>
              <td className="py-2.5 px-3 whitespace-nowrap">
                <div className="flex items-center justify-end gap-1">
                  {lockEntry && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdate(skill, lockEntry)}
                      title="Review and update from tracked source"
                      className="h-7 px-2 rounded-sm bg-secondary hover:bg-secondary/90 text-on-secondary text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      Update
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onInspect(skill)}
                    className="h-7 px-2 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <FileText className="w-3 h-3" />
                    Inspect
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUninstall(skill, lockEntry)}
                    aria-label={`Uninstall ${skill.name}`}
                    className="h-7 w-7 rounded-sm text-on-surface-variant hover:text-on-error-container hover:bg-error-container inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
