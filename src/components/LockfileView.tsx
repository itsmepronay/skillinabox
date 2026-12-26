import { useState } from 'react';
import { ArrowDownToLine, RefreshCw, Trash2 } from 'lucide-react';
import type { OperationLog, SkillsLockfile } from '../types/skillinabox';

interface LockfileViewProps {
  logs: OperationLog[];
  lockfile: SkillsLockfile | null;
  busySkillId: string | null;
  onRefreshLockfile: () => Promise<void>;
  onUpdateSkill: (skillId: string) => Promise<void>;
  onRemoveEntry: (skillId: string) => Promise<void>;
}

const ACTION_BADGE_MAP: Record<OperationLog['action'], string> = {
  Scan: 'bg-surface text-on-surface border-outline-variant',
  Install: 'bg-primary-container text-on-primary-container border-primary/50',
  Enable: 'bg-primary-container text-on-primary-container border-primary/50',
  Disable: 'bg-surface text-on-surface-variant border-outline-variant',
  Update: 'bg-secondary-container text-on-secondary-container border-secondary/50',
  Uninstall: 'bg-error-container text-on-error-container border-error/50',
  Paths: 'bg-surface text-on-surface border-outline-variant',
  Lockfile: 'bg-surface text-on-surface border-outline-variant',
};

const RESULT_TONE_MAP: Record<OperationLog['resultTone'], string> = {
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-secondary-container text-on-secondary-container',
  error: 'bg-error-container text-on-error-container',
  neutral: 'bg-surface text-on-surface-variant border border-outline-variant',
};

export function LockfileView({
  logs,
  lockfile,
  busySkillId,
  onRefreshLockfile,
  onUpdateSkill,
  onRemoveEntry,
}: LockfileViewProps) {
  const [activeTab, setActiveTab] = useState<'entries' | 'logs' | 'json'>('entries');
  const entries = lockfile?.entries ?? [];

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Lockfile &amp; Logs
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Inspect tracked entries in <code className="font-mono text-on-surface">skills-lock.json</code> and review recent session operations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded bg-surface-container border border-outline-variant p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('entries')}
              className={`px-3 py-1 rounded-sm text-[12px] font-bold transition-colors duration-100 cursor-pointer ${
                activeTab === 'entries'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Tracked ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-3 py-1 rounded-sm text-[12px] font-bold transition-colors duration-100 cursor-pointer ${
                activeTab === 'logs'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Operation Logs
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('json')}
              className={`px-3 py-1 rounded-sm font-mono text-[12px] transition-colors duration-100 cursor-pointer ${
                activeTab === 'json'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              skills-lock.json
            </button>
          </div>

          <button
            type="button"
            onClick={onRefreshLockfile}
            className="h-8 px-3 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-primary" />
            <span>Reload</span>
          </button>
        </div>
      </div>

      {/* Tracked Entries Tab */}
      {activeTab === 'entries' && (
        <div className="rounded bg-surface-container border border-outline-variant overflow-x-auto">
          {entries.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-on-surface-variant">
              No skills are currently tracked in <code className="font-mono text-on-surface">skills-lock.json</code>. Install a skill to record it here.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low text-[12px] text-on-surface-variant font-label">
                  <th className="py-2.5 px-gutter-lg font-bold">Skill ID</th>
                  <th className="py-2.5 px-3 font-bold">Source</th>
                  <th className="py-2.5 px-3 font-bold">Version / Commit</th>
                  <th className="py-2.5 px-3 font-bold">Mode</th>
                  <th className="py-2.5 px-3 font-bold">Target Agents</th>
                  <th className="py-2.5 px-gutter-lg font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/70 text-[12px]">
                {entries.map((entry) => {
                  const isBusy = busySkillId === entry.skillId;
                  return (
                    <tr
                      key={entry.skillId}
                      className="hover:bg-surface-container-high/40 transition-colors duration-100"
                    >
                      <td className="py-3 px-gutter-lg font-mono text-on-surface whitespace-nowrap">
                        <div>{entry.skillId}</div>
                        {entry.subpath && (
                          <div className="text-[11px] text-on-surface-variant">
                            subpath: {entry.subpath}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-on-surface-variant max-w-[260px] truncate" title={entry.sourceUrl}>
                        <span className="px-1.5 py-0.5 mr-1.5 rounded-sm bg-surface border border-outline-variant text-[10px] uppercase">
                          {entry.sourceType}
                        </span>
                        {entry.sourceUrl}
                      </td>
                      <td className="py-3 px-3 font-mono text-on-surface-variant whitespace-nowrap">
                        {entry.commitOrVersion || '—'}
                      </td>
                      <td className="py-3 px-3 font-mono text-on-surface-variant whitespace-nowrap">
                        {entry.deployMode}
                      </td>
                      <td className="py-3 px-3 font-mono text-on-surface-variant whitespace-nowrap">
                        {entry.targetAgents.join(', ')}
                      </td>
                      <td className="py-3 px-gutter-lg text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onUpdateSkill(entry.skillId)}
                            className="h-7 px-2.5 rounded-sm bg-secondary hover:bg-secondary/90 text-on-secondary text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <ArrowDownToLine className="w-3 h-3" />
                            <span>Update</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRemoveEntry(entry.skillId)}
                            title="Remove entry from skills-lock.json only"
                            className="h-7 px-2 rounded-sm bg-surface hover:bg-error-container text-on-error-container border border-outline-variant text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Untrack</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Operation Logs Tab */}
      {activeTab === 'logs' && (
        <div className="rounded bg-surface-container border border-outline-variant overflow-x-auto">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-on-surface-variant">
              No operations recorded in this session yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low text-[12px] text-on-surface-variant font-label">
                  <th className="py-2.5 px-gutter-lg font-bold">Timestamp</th>
                  <th className="py-2.5 px-3 font-bold">Action</th>
                  <th className="py-2.5 px-3 font-bold">Skill</th>
                  <th className="py-2.5 px-3 font-bold">Details</th>
                  <th className="py-2.5 px-gutter-lg font-bold">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/70 text-[12px]">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-surface-container-high/40 transition-colors duration-100"
                  >
                    <td className="py-3 px-gutter-lg font-mono tabular-nums text-on-surface-variant whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-sm border font-label text-[11px] font-bold ${ACTION_BADGE_MAP[log.action]}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-on-surface whitespace-nowrap">
                      {log.skill}
                    </td>
                    <td className="py-3 px-3 font-mono text-on-surface-variant max-w-[320px] truncate" title={log.detail}>
                      {log.detail}
                    </td>
                    <td className="py-3 px-gutter-lg whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-sm font-mono text-[11px] ${RESULT_TONE_MAP[log.resultTone]}`}
                      >
                        {log.result}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Raw JSON Tab */}
      {activeTab === 'json' && (
        <div className="rounded bg-surface-container border border-outline-variant overflow-hidden">
          <div className="px-gutter-lg py-2.5 bg-surface-container-low border-b border-outline-variant flex items-center justify-between font-mono text-[11px] text-on-surface-variant">
            <span>skills-lock.json (schema v{lockfile?.version ?? 1})</span>
            <span>Updated {lockfile?.updatedAt ?? '—'}</span>
          </div>
          <pre className="m-0 p-gutter-lg overflow-x-auto bg-surface font-mono text-[12px] leading-[19px] text-on-surface">
            {JSON.stringify(
              lockfile ?? { version: 1, updatedAt: '', entries: [] },
              null,
              2,
            )}
          </pre>
        </div>
      )}
    </section>
  );
}
