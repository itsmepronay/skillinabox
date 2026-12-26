import { useState } from 'react';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { FolderOpen, Plus, Radar, Save, Trash2 } from 'lucide-react';
import { isTauriRuntime } from '../lib/skillinabox';
import type { AgentPathEntry } from '../types/skillinabox';

interface AgentPathsTableProps {
  paths: AgentPathEntry[];
  dirty: boolean;
  saving: boolean;
  onChangeEntries: (next: AgentPathEntry[]) => void;
  onSave: () => Promise<void>;
  onAutoDetect: (projectRoot?: string | null) => Promise<void>;
  onOpenFolder: (path: string) => void;
}

export function AgentPathsTable({
  paths,
  dirty,
  saving,
  onChangeEntries,
  onSave,
  onAutoDetect,
  onOpenFolder,
}: AgentPathsTableProps) {
  const [projectRoot, setProjectRoot] = useState('');

  const updateEntry = (id: string, patch: Partial<AgentPathEntry>) => {
    onChangeEntries(
      paths.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    );
  };

  const handleBrowseProjectRoot = async () => {
    if (!isTauriRuntime()) return;
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: 'Select Project Root (for .agents/skills)',
    });
    if (typeof selected === 'string' && selected.trim()) {
      setProjectRoot(selected);
      await onAutoDetect(selected);
    }
  };

  const handleAddCustomPath = () => {
    const idx = paths.length + 1;
    onChangeEntries([
      ...paths,
      {
        id: `custom-${idx}`,
        label: `Custom Agent ${idx}`,
        scope: 'global',
        path: `~/.custom-agent-${idx}/skills`,
        exists: false,
        enabled: true,
      },
    ]);
  };

  const handleRemoveEntry = (id: string) => {
    onChangeEntries(paths.filter((entry) => entry.id !== id));
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Agent Paths Registry
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Configure OS-aware target directories persisted in <code className="font-mono text-on-surface">agent-paths.json</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={projectRoot}
              onChange={(e) => setProjectRoot(e.target.value)}
              placeholder="Optional project root…"
              aria-label="Optional project root for generic .agents/skills"
              className="h-8 w-[200px] px-2.5 rounded bg-surface border border-outline-variant font-mono text-[11px] text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={handleBrowseProjectRoot}
              title="Pick project root folder"
              className="h-8 px-2.5 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] inline-flex items-center cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-on-surface-variant" />
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => onAutoDetect(projectRoot.trim() || null)}
            className="h-8 px-3 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 cursor-pointer disabled:opacity-50"
          >
            <Radar className="w-3.5 h-3.5 text-primary" />
            <span>Auto-Detect Paths</span>
          </button>

          <button
            type="button"
            disabled={saving || !dirty}
            onClick={onSave}
            className="h-8 px-3 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving…' : 'Save Paths'}</span>
          </button>
        </div>
      </div>

      {/* Table Container */}
      <div className="rounded bg-surface-container border border-outline-variant overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-outline-variant bg-surface-container-low text-[12px] text-on-surface-variant font-label">
              <th className="py-2.5 px-gutter-lg font-bold">Enabled</th>
              <th className="py-2.5 px-3 font-bold">Agent</th>
              <th className="py-2.5 px-3 font-bold">Scope</th>
              <th className="py-2.5 px-3 font-bold">Configured Directory Path</th>
              <th className="py-2.5 px-3 font-bold">Health</th>
              <th className="py-2.5 px-gutter-lg font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/70 text-[13px]">
            {paths.map((entry) => {
              const isBuiltIn = ['antigravity', 'codex', 'claude-code', 'generic'].includes(
                entry.id,
              );
              return (
                <tr
                  key={entry.id}
                  className="hover:bg-surface-container-high/40 transition-colors duration-100"
                >
                  <td className="py-3 px-gutter-lg whitespace-nowrap">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={entry.enabled}
                      aria-label={`Enable ${entry.label}`}
                      onClick={() => updateEntry(entry.id, { enabled: !entry.enabled })}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-100 cursor-pointer ${
                        entry.enabled
                          ? 'bg-primary/25 border-primary'
                          : 'bg-surface border-outline-variant'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-100 ${
                          entry.enabled
                            ? 'translate-x-4 bg-primary'
                            : 'translate-x-0.5 bg-on-surface-variant'
                        }`}
                      />
                    </button>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {isBuiltIn ? (
                      <span className="font-bold text-on-surface">{entry.label}</span>
                    ) : (
                      <input
                        type="text"
                        value={entry.label}
                        onChange={(e) => updateEntry(entry.id, { label: e.target.value })}
                        className="h-8 w-[150px] px-2 rounded-sm bg-surface border border-outline-variant text-[12px] font-bold text-on-surface focus:outline-none focus:border-primary"
                      />
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-sm bg-surface border border-outline-variant font-mono text-[11px] text-on-surface-variant">
                      {entry.scope}
                    </span>
                  </td>
                  <td className="py-3 px-3 min-w-[280px]">
                    <input
                      type="text"
                      value={entry.path}
                      onChange={(e) => updateEntry(entry.id, { path: e.target.value })}
                      aria-label={`${entry.label} directory path`}
                      className="w-full h-8 px-2.5 rounded-sm bg-surface border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
                    />
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {entry.exists ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-success-container text-on-success-container font-mono text-[11px]">
                        <span className="w-1.5 h-1.5 rounded-full bg-success" />
                        Exists
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-error-container text-on-error-container font-mono text-[11px]">
                        <span className="w-1.5 h-1.5 rounded-full bg-error" />
                        Missing Dir
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-gutter-lg text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!entry.exists}
                        onClick={() => onOpenFolder(entry.path)}
                        className="h-7 px-2 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Open Folder</span>
                      </button>

                      {!isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => handleRemoveEntry(entry.id)}
                          aria-label={`Remove ${entry.label}`}
                          className="h-7 w-7 rounded-sm text-on-error-container hover:bg-error-container inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Info Banner + Add Custom Path */}
      <div className="rounded bg-surface-container border border-outline-variant px-gutter-lg py-3 flex flex-wrap items-center justify-between gap-gutter-md">
        <p className="text-[12px] text-on-surface-variant">
          {dirty
            ? 'You have unsaved path changes. Click "Save Paths" to persist and re-scan.'
            : 'Junction / Symlink mode on Windows uses NTFS directory junctions when unprivileged symlinks are restricted.'}
        </p>
        <button
          type="button"
          onClick={handleAddCustomPath}
          className="h-8 px-3 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
          <span>Add Custom Path</span>
        </button>
      </div>
    </section>
  );
}
