import { AlertTriangle, CheckCircle2, Save } from 'lucide-react';
import type { DeployMode } from '../types/skillinabox';

interface AppPreferencesViewProps {
  defaultDeployMode: DeployMode;
  gitAvailable: boolean;
  onDeployModeChange: (mode: DeployMode) => void;
  onSave: () => void;
}

export function AppPreferencesView({
  defaultDeployMode,
  gitAvailable,
  onDeployModeChange,
  onSave,
}: AppPreferencesViewProps) {
  return (
    <section className="flex flex-col gap-gutter-lg max-w-[920px]">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            App Preferences &amp; Git Settings
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Configure install defaults and review how Skillinabox uses your system Git setup.
          </p>
        </div>
        <button
          type="button"
          onClick={onSave}
          className="h-8 px-3 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          Save Preferences
        </button>
      </div>

      <section className="rounded bg-surface-container border border-outline-variant p-gutter-lg">
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-outline-variant/70">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Install Defaults
          </h2>
          <span className="font-mono text-[11px] text-on-surface-variant">
            Applied to new installs
          </span>
        </div>
        <div className="pt-3">
          <span className="block text-[12px] font-bold text-on-surface mb-2">
            Default Deployment Mode
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {([
              ['copy', 'Copy (Recommended)', 'Independent directory copies; avoids link permissions and target drift.'],
              ['junctionOrSymlink', 'Junction / Symlink', 'Links deployments to the managed source; edits are shared.'],
            ] as const).map(([mode, label, description]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={defaultDeployMode === mode}
                onClick={() => onDeployModeChange(mode)}
                className={`p-3 rounded border text-left cursor-pointer ${
                  defaultDeployMode === mode
                    ? 'bg-primary-container/40 border-primary'
                    : 'bg-surface border-outline-variant hover:border-outline'
                }`}
              >
                <span className="block text-[12px] font-bold text-on-surface">
                  {label}
                </span>
                <span className="block text-[11px] leading-[15px] text-on-surface-variant mt-1">
                  {description}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded bg-surface-container border border-outline-variant p-gutter-lg">
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-outline-variant/70">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Git &amp; Authentication
          </h2>
          <span
            className={`px-2 py-0.5 rounded-sm font-mono text-[11px] ${
              gitAvailable
                ? 'bg-success-container text-on-success-container'
                : 'bg-error-container text-on-error-container'
            }`}
          >
            {gitAvailable ? 'Git detected' : 'Git not found'}
          </span>
        </div>
        <dl className="grid grid-cols-[150px_1fr] gap-x-3 gap-y-2 pt-3 text-[12px]">
          <dt className="text-on-surface-variant">Git executable</dt>
          <dd className="font-mono text-on-surface">System PATH</dd>
          <dt className="text-on-surface-variant">Transport</dt>
          <dd className="text-on-surface">HTTPS or SSH, as provided in the repository URL</dd>
          <dt className="text-on-surface-variant">Credentials</dt>
          <dd className="text-on-surface">
            Configure a Git credential helper or SSH agent on this machine.
          </dd>
        </dl>
        <p className="mt-3 text-[11px] leading-[16px] text-on-surface-variant">
          Skillinabox uses the system Git executable and disables interactive prompts during installs. It does not store a GitHub token.
        </p>
      </section>

      <section className="rounded bg-surface-container border border-outline-variant p-gutter-lg">
        <div className="pb-2.5 border-b border-outline-variant/70">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Scanning &amp; Integrity
          </h2>
        </div>
        <div className="flex items-start gap-2.5 pt-3 text-[12px] leading-[17px] text-on-surface-variant">
          {gitAvailable ? (
            <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
          )}
          <p>
            Workspace scans run on launch or when you choose <strong className="text-on-surface">Scan Now</strong>. Background intervals, upstream update checks, and checksum verification are not provided by the current Tauri backend.
          </p>
        </div>
      </section>

      <section className="rounded border border-error/50 bg-error-container/40 p-gutter-lg">
        <h2 className="font-headline text-headline-sm text-on-error-container">
          Storage &amp; Maintenance
        </h2>
        <p className="mt-2 text-[12px] leading-[17px] text-on-surface-variant">
          Cache directory management, lockfile relocation, and cache purging are not available in the current backend. Existing managed skills and lockfile data are unchanged by this screen.
        </p>
      </section>
    </section>
  );
}
