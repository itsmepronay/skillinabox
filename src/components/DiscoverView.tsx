import { useState } from 'react';
import {
  Archive,
  Download,
  Folder,
  Link2,
} from 'lucide-react';
import type { InstallDraft } from '../types/skillinabox';

interface DiscoverViewProps {
  gitAvailable: boolean;
  onOpenInstallWithDraft: (draft: Partial<InstallDraft>) => void;
}

export function DiscoverView({
  gitAvailable,
  onOpenInstallWithDraft,
}: DiscoverViewProps) {
  const [quickUrl, setQuickUrl] = useState('');
  const [quickSubpath, setQuickSubpath] = useState('');

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">
          Install / Discover
        </h1>
        <p className="text-[13px] text-on-surface-variant mt-0.5">
          Fetch a skill package directly from a GitHub/Git repository (with optional subfolder), a local directory, or a ZIP archive.
        </p>
      </div>

      {/* Direct Fetch Bar */}
      <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-3">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px_auto] gap-2.5">
          <div className="relative">
            <Link2 className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={quickUrl}
              onChange={(e) => setQuickUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              className="w-full h-9 pl-9 pr-3 rounded bg-surface border border-outline-variant font-mono text-[12px] text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
            />
          </div>

          <input
            type="text"
            value={quickSubpath}
            onChange={(e) => setQuickSubpath(e.target.value)}
            placeholder="Subfolder (optional)"
            className="h-9 px-3 rounded bg-surface border border-outline-variant font-mono text-[12px] text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
          />

          <button
            type="button"
            disabled={!gitAvailable}
            onClick={() =>
              onOpenInstallWithDraft({
                sourceTab: 'git',
                repoUrl: quickUrl.trim(),
                subpath: quickSubpath.trim(),
              })
            }
            className="h-9 px-3.5 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors duration-100 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Configure &amp; Deploy</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/60">
          <button
            type="button"
            onClick={() => onOpenInstallWithDraft({ sourceTab: 'local' })}
            className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 cursor-pointer"
          >
            <Folder className="w-3.5 h-3.5 text-primary" />
            <span>Install from Local Folder</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenInstallWithDraft({ sourceTab: 'zip' })}
            className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5 text-secondary" />
            <span>Install from ZIP Archive</span>
          </button>
        </div>
      </div>

      {/* Guidance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-1.5">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Git Repositories
          </h2>
          <p className="text-[12px] text-on-surface-variant leading-[18px]">
            Clones via system <code className="font-mono text-on-surface">git --depth 1</code> with interactive prompts disabled. Supports monorepo subfolder extraction.
          </p>
        </div>
        <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-1.5">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Local Folders &amp; ZIPs
          </h2>
          <p className="text-[12px] text-on-surface-variant leading-[18px]">
            Validates <code className="font-mono text-on-surface">SKILL.md</code>, enforces Zip Slip traversal protection, and preserves all binary assets byte-for-byte.
          </p>
        </div>
        <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-1.5">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Safe Deployment Modes
          </h2>
          <p className="text-[12px] text-on-surface-variant leading-[18px]">
            Defaults to isolated <code className="font-mono text-on-surface">copy</code> mode. Optional <code className="font-mono text-on-surface">junction_or_symlink</code> links to the central store.
          </p>
        </div>
      </div>
    </section>
  );
}
