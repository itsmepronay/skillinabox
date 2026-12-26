import { useEffect } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileCode2,
  FileText,
  Folder,
  Loader2,
  X,
} from 'lucide-react';
import type { SkillInspection } from '../types/skillinabox';

interface InspectorDrawerProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  inspection: SkillInspection | null;
  onClose: () => void;
  onOpenExternal: (path: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function InspectorDrawer({
  open,
  loading,
  error,
  inspection,
  onClose,
  onOpenExternal,
}: InspectorDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-surface/75 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspector-drawer-title"
    >
      <div className="flex-1" onClick={onClose} />

      <div className="w-full max-w-[500px] h-full bg-surface-container border-l border-outline-variant shadow-2xl flex flex-col animate-drawer-in">
        {/* Header */}
        <div className="px-gutter-xl py-gutter-lg border-b border-outline-variant flex items-start justify-between gap-gutter-md">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="inspector-drawer-title"
                className="font-mono text-[14px] font-medium text-on-surface truncate"
              >
                {inspection?.name ?? 'Inspecting Skill…'}
              </h2>
              <span className="px-1.5 py-0.5 rounded-sm bg-primary-container text-on-primary-container border border-primary/50 font-mono text-[11px]">
                SKILL.md
              </span>
            </div>
            {inspection && (
              <p
                className="font-mono text-[11px] text-on-surface-variant mt-1 truncate"
                title={inspection.skillMdPath}
              >
                {inspection.skillMdPath}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector drawer"
            className="w-7 h-7 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex items-center justify-center transition-colors duration-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-gutter-xl py-gutter-lg flex flex-col gap-5">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-on-surface-variant">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>Reading SKILL.md and directory tree…</span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded bg-error-container border border-error/60 p-3 text-[12px] text-on-error-container flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {!loading && inspection && (
            <>
              {/* Parsed Frontmatter */}
              <section>
                <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                  Parsed Frontmatter
                </h3>
                <div className="rounded bg-surface border border-outline-variant divide-y divide-outline-variant/60 font-mono text-[12px]">
                  <div className="grid grid-cols-[100px_1fr] px-3 py-2 gap-2">
                    <span className="text-on-surface-variant">name</span>
                    <span className="text-on-surface truncate">{inspection.name}</span>
                  </div>
                  <div className="grid grid-cols-[100px_1fr] px-3 py-2 gap-2">
                    <span className="text-on-surface-variant">version</span>
                    <span className="text-on-surface">
                      {inspection.version || '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[100px_1fr] px-3 py-2 gap-2">
                    <span className="text-on-surface-variant">description</span>
                    <span className="text-on-surface font-body text-[12px]">
                      {inspection.description || '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[100px_1fr] px-3 py-2 gap-2">
                    <span className="text-on-surface-variant">directory</span>
                    <span
                      className="text-on-surface truncate"
                      title={inspection.skillPath}
                    >
                      {inspection.skillPath}
                    </span>
                  </div>
                </div>
              </section>

              {/* Package Tree */}
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                    Package Tree
                  </h3>
                  <span className="font-mono text-[11px] tabular-nums text-on-surface-variant">
                    {inspection.files.length} item{inspection.files.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="rounded bg-surface border border-outline-variant p-2 max-h-[220px] overflow-y-auto">
                  {inspection.files.length === 0 ? (
                    <div className="px-2 py-3 text-[12px] text-on-surface-variant">
                      Directory is empty.
                    </div>
                  ) : (
                    inspection.files.map((entry) => {
                      const depth = entry.relativePath.split('/').length - 1;
                      const isCode = /\.(py|rs|ts|tsx|js|sh|json|css|toml|yaml|yml)$/i.test(
                        entry.name,
                      );
                      return (
                        <div
                          key={entry.relativePath}
                          className="flex items-center justify-between py-1 px-2 rounded-sm hover:bg-surface-container-high/50 font-mono text-[12px]"
                          style={{ paddingLeft: `${depth * 14 + 8}px` }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {entry.isDir ? (
                              <Folder className="w-3.5 h-3.5 text-secondary shrink-0" />
                            ) : isCode ? (
                              <FileCode2 className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                            )}
                            <span
                              className={`truncate ${
                                entry.isDir
                                  ? 'text-on-surface font-medium'
                                  : 'text-on-surface-variant'
                              }`}
                            >
                              {entry.isDir ? `${entry.name}/` : entry.name}
                            </span>
                          </span>
                          {!entry.isDir && (
                            <span className="text-[11px] tabular-nums text-on-surface-variant/80 shrink-0 ml-2">
                              {formatBytes(entry.sizeBytes)}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Markdown Preview */}
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                    Markdown Preview
                  </h3>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    Read-only
                  </span>
                </div>
                <div className="rounded bg-surface border border-outline-variant p-3.5">
                  <pre className="m-0 whitespace-pre-wrap break-words font-mono text-[12px] leading-[19px] text-on-surface">
                    {inspection.content || '(SKILL.md is missing or empty)'}
                  </pre>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-gutter-xl py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            disabled={!inspection}
            onClick={() => inspection && onOpenExternal(inspection.skillMdPath)}
            className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 cursor-pointer disabled:opacity-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open SKILL.md</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold transition-colors duration-100 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
