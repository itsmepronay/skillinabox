import { useState } from 'react';
import {
  ArrowDownToLine,
  FileText,
  MoreVertical,
  Trash2,
} from 'lucide-react';
import type { LockfileEntry, SkillRecord } from '../types/skillinabox';

interface SkillCardProps {
  skill: SkillRecord;
  lockEntry?: LockfileEntry;
  busy?: boolean;
  onToggleEnabled: (skill: SkillRecord, nextEnabled: boolean) => void;
  onInspect: (skill: SkillRecord) => void;
  onUpdate: (skillId: string) => void;
  onRepair: (skill: SkillRecord, lockEntry?: LockfileEntry) => void;
  onRequestUninstall: (skill: SkillRecord, lockEntry?: LockfileEntry) => void;
}

function getSourceBadge(sourceType?: string): { label: string; className: string } {
  switch (sourceType) {
    case 'git':
      return {
        label: 'Git',
        className: 'bg-primary-container/70 text-on-primary-container border-primary/40',
      };
    case 'local':
      return {
        label: 'Local',
        className: 'bg-surface text-on-surface border-outline-variant',
      };
    case 'zip':
      return {
        label: 'Zip',
        className: 'bg-surface text-on-surface-variant border-outline-variant',
      };
    default:
      return {
        label: 'Untracked',
        className: 'bg-surface text-on-surface-variant border-outline-variant',
      };
  }
}

export function SkillCard({
  skill,
  lockEntry,
  busy = false,
  onToggleEnabled,
  onInspect,
  onUpdate,
  onRepair,
  onRequestUninstall,
}: SkillCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isEnabled = skill.status === 'enabled' || skill.status === 'conflict';
  const sourceBadge = getSourceBadge(lockEntry?.sourceType);
  const versionLabel = skill.version || lockEntry?.commitOrVersion || null;

  const statusDotClass =
    skill.status === 'conflict' || skill.status === 'missing'
      ? 'bg-error'
      : skill.status === 'disabled'
        ? 'bg-outline'
        : 'bg-success';

  return (
    <article
      className={`rounded bg-surface-container border border-outline-variant hover:border-outline transition-colors duration-100 ease-out p-gutter-lg flex flex-col justify-between gap-gutter-md ${
        skill.status === 'disabled' ? 'opacity-80' : ''
      } ${busy ? 'opacity-65 pointer-events-none' : ''}`}
    >
      {/* Top Row: Name + Version + Conflict/Missing Badge + Source */}
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onInspect(skill)}
              className="font-mono text-[13px] font-medium text-on-surface hover:text-primary text-left truncate cursor-pointer"
              title="Inspect SKILL.md and package files"
            >
              {skill.name}
            </button>
            {versionLabel && (
              <span className="px-1.5 py-0.5 rounded-sm bg-surface text-on-surface-variant border border-outline-variant font-mono text-[11px] leading-[14px]">
                {versionLabel}
              </span>
            )}
            {skill.status === 'conflict' && (
              <button
                type="button"
                onClick={() => onRepair(skill, lockEntry)}
                className="px-1.5 py-0.5 rounded-sm bg-error-container text-on-error-container border border-error/60 font-mono text-[11px] leading-[14px] cursor-pointer hover:border-error"
              >
                Conflict
              </button>
            )}
            {skill.status === 'missing' && (
              <button
                type="button"
                onClick={() => onRepair(skill, lockEntry)}
                className="px-1.5 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container border border-secondary/60 font-mono text-[11px] leading-[14px] cursor-pointer hover:border-secondary"
              >
                Missing SKILL.md
              </button>
            )}
          </div>

          <span
            className={`px-2 py-0.5 rounded-sm border font-label text-[11px] font-bold shrink-0 ${sourceBadge.className}`}
          >
            {sourceBadge.label}
          </span>
        </div>

        {/* Description */}
        <p className="text-[13px] leading-[19px] text-on-surface-variant line-clamp-2">
          {skill.description || 'No description provided in SKILL.md frontmatter.'}
        </p>

        {/* Agent & Link Mode Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span
            title={skill.path}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-surface border border-outline-variant font-mono text-[11px] text-on-surface-variant"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
            <span>{skill.agentLabel}</span>
          </span>
          <span className="px-2 py-0.5 rounded-sm bg-surface border border-outline-variant font-mono text-[11px] text-on-surface-variant">
            {skill.linkMode}
          </span>
        </div>
      </div>

      {/* Footer Row: Toggle + Update + Inspect + Menu */}
      <div className="pt-2.5 border-t border-outline-variant/70 flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <button
            type="button"
            role="switch"
            aria-checked={isEnabled}
            aria-label={`Toggle ${skill.name}`}
            disabled={busy || skill.status === 'missing'}
            onClick={() => onToggleEnabled(skill, !isEnabled)}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-100 ease-out cursor-pointer disabled:opacity-50 ${
              isEnabled
                ? 'bg-primary/25 border-primary'
                : 'bg-surface border-outline-variant'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-100 ease-out ${
                isEnabled
                  ? 'translate-x-4 bg-primary'
                  : 'translate-x-0.5 bg-on-surface-variant'
              }`}
            />
          </button>
          <span
            className={`text-[12px] font-bold ${
              isEnabled ? 'text-on-surface' : 'text-on-surface-variant'
            }`}
          >
            {isEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </label>

        <div className="flex items-center gap-2 relative">
          {lockEntry && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onUpdate(lockEntry.skillId)}
              className="h-7 px-2.5 rounded-sm bg-secondary hover:bg-secondary/90 text-on-secondary text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 ease-out cursor-pointer disabled:opacity-50"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span>Update</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onInspect(skill)}
            className="h-7 px-2 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors duration-100 ease-out cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" strokeWidth={1.8} />
            <span>Inspect SKILL.md</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={`More actions for ${skill.name}`}
            className="h-7 w-7 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex items-center justify-center transition-colors duration-100 ease-out cursor-pointer"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 bottom-8 z-30 w-44 rounded bg-surface-container-high border border-outline-variant py-1 shadow-lg"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onInspect(skill);
                }}
                className="w-full px-3 py-1.5 text-left text-[12px] text-on-surface hover:bg-surface-container-highest flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-on-surface-variant" />
                <span>Inspect Files</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onRequestUninstall(skill, lockEntry);
                }}
                className="w-full px-3 py-1.5 text-left text-[12px] text-on-error-container hover:bg-error-container flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-error" />
                <span>Uninstall Skill</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
