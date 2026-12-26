import { useCallback, useEffect, useMemo, useState } from 'react';
import { openPath } from '@tauri-apps/plugin-opener';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Info,
  Link2,
  LayoutGrid,
  Table2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { AppPreferencesView } from './components/AppPreferencesView';
import { AgentPathsTable } from './components/AgentPathsTable';
import { ConflictRepairModal } from './components/ConflictRepairModal';
import { DiscoverView } from './components/DiscoverView';
import { InspectorDrawer } from './components/InspectorDrawer';
import { InstalledSkillsTable } from './components/InstalledSkillsTable';
import { InstallDrawer } from './components/InstallDrawer';
import { LockfileView } from './components/LockfileView';
import { Sidebar, type AgentFilterOption } from './components/Sidebar';
import { SkillCard } from './components/SkillCard';
import { TopBar } from './components/TopBar';
import { UpdateDiffDrawer } from './components/UpdateDiffDrawer';
import {
  classifyBackendError,
  detectAgentPaths,
  formatErrorMessage,
  getAgentPaths,
  getLockfile,
  getOsInfo,
  inspectSkill,
  installFromGit,
  installFromLocal,
  isTauriRuntime,
  listInstalledSkills,
  removeLockfileEntry,
  saveAgentPaths,
  toggleSkill,
  uninstallSkill,
  updateSkill,
} from './lib/skillinabox';
import type {
  AgentFilter,
  AgentPathEntry,
  AppBanner,
  DeployMode,
  InstallDraft,
  InstallGitRequest,
  InstallLocalRequest,
  LockfileEntry,
  NavSection,
  OperationLog,
  OsInfo,
  SkillInspection,
  SkillRecord,
  SkillsLockfile,
  StatusFilter,
} from './types/skillinabox';

function formatNowTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function sanitizeSkillId(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/^-+|-+$/g, '') || 'skill'
  );
}

interface PendingUninstall {
  skill: SkillRecord;
  skillId: string;
  lockEntry?: LockfileEntry;
  scope: 'single' | 'all';
}

interface PendingUpdate {
  skill?: SkillRecord;
  entry: LockfileEntry;
}

interface PendingRepair {
  skill: SkillRecord;
  entry?: LockfileEntry;
}

const DEFAULT_DEPLOY_MODE_KEY = 'skillinabox.defaultDeployMode';

function readDefaultDeployMode(): { mode: DeployMode; error?: string } {
  try {
    const stored = window.localStorage.getItem(DEFAULT_DEPLOY_MODE_KEY);
    return {
      mode: stored === 'junctionOrSymlink' ? 'junctionOrSymlink' : 'copy',
    };
  } catch (err) {
    return { mode: 'copy', error: formatErrorMessage(err) };
  }
}

export function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('installed');
  const [activeAgent, setActiveAgent] = useState<AgentFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [installedView, setInstalledView] = useState<'cards' | 'table'>('cards');
  const [defaultDeployMode, setDefaultDeployMode] = useState<DeployMode>('copy');

  const [osInfo, setOsInfo] = useState<OsInfo | null>(null);
  const [agentPaths, setAgentPaths] = useState<AgentPathEntry[]>([]);
  const [pathsDirty, setPathsDirty] = useState(false);
  const [savingPaths, setSavingPaths] = useState(false);

  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [lockfile, setLockfile] = useState<SkillsLockfile | null>(null);
  const [logs, setLogs] = useState<OperationLog[]>([]);
  const [banners, setBanners] = useState<AppBanner[]>([]);

  const [isScanning, setIsScanning] = useState(false);
  const [busySkillKey, setBusySkillKey] = useState<string | null>(null);

  const [installDrawerOpen, setInstallDrawerOpen] = useState(false);
  const [installDraft, setInstallDraft] = useState<Partial<InstallDraft> | undefined>(
    undefined,
  );
  const [installing, setInstalling] = useState(false);
  const [installError, setInstallError] = useState<string | null>(null);

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState<string | null>(null);
  const [inspection, setInspection] = useState<SkillInspection | null>(null);

  const [pendingUninstall, setPendingUninstall] = useState<PendingUninstall | null>(
    null,
  );
  const [pendingUpdate, setPendingUpdate] = useState<PendingUpdate | null>(null);
  const [pendingRepair, setPendingRepair] = useState<PendingRepair | null>(null);

  const pushBanner = useCallback((banner: AppBanner) => {
    setBanners((prev) => {
      const deduped = prev.filter(
        (b) => !(b.title === banner.title && b.detail === banner.detail),
      );
      return [banner, ...deduped.slice(0, 3)];
    });
  }, []);

  const dismissBanner = (id: string) => {
    setBanners((prev) => prev.filter((b) => b.id !== id));
  };

  const clearAllBanners = () => {
    setBanners([]);
  };

  useEffect(() => {
    const stored = readDefaultDeployMode();
    setDefaultDeployMode(stored.mode);
    if (stored.error) {
      pushBanner({
        id: `preferences-${Date.now()}`,
        kind: 'warning',
        title: 'Preferences Could Not Be Loaded',
        detail: stored.error,
      });
    }
  }, [pushBanner]);

  useEffect(() => {
    if (!pendingUninstall) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingUninstall(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingUninstall]);

  const appendLog = useCallback((entry: Omit<OperationLog, 'id' | 'timestamp'>) => {
    setLogs((prev) => [
      {
        ...entry,
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatNowTimestamp(),
      },
      ...prev,
    ]);
  }, []);

  const refreshWorkspace = useCallback(
    async (recordLog = false) => {
      if (!isTauriRuntime()) {
        return;
      }
      setIsScanning(true);
      try {
        const [os, paths, installed, lf] = await Promise.all([
          getOsInfo(),
          getAgentPaths(),
          listInstalledSkills(),
          getLockfile(),
        ]);
        setOsInfo(os);
        setAgentPaths(paths);
        setPathsDirty(false);
        setSkills(installed);
        setLockfile(lf);
        setBanners((prev) => prev.filter((b) => b.kind !== 'error'));
        setActiveAgent((prev) =>
          prev === 'all' || paths.some((p) => p.id === prev) ? prev : 'all',
        );

        if (recordLog) {
          appendLog({
            action: 'Scan',
            skill: '* (All Directories)',
            detail: `${paths.filter((p) => p.enabled).length} enabled agent paths scanned`,
            result: `${installed.length} found`,
            resultTone: 'success',
          });
        }
      } catch (err) {
        const banner = classifyBackendError(err, 'Workspace Scan');
        pushBanner(banner);
        appendLog({
          action: 'Scan',
          skill: '* (All Directories)',
          detail: banner.detail,
          result: 'Error',
          resultTone: 'error',
        });
      } finally {
        setIsScanning(false);
      }
    },
    [appendLog, pushBanner],
  );

  useEffect(() => {
    if (!isTauriRuntime()) {
      pushBanner({
        id: 'non-tauri-runtime',
        kind: 'info',
        title: 'Browser Preview Mode',
        detail:
          'Tauri desktop runtime was not detected. Launch Skillinabox via `npm run tauri dev` to connect live Rust commands.',
      });
      return;
    }
    void refreshWorkspace(true);
  }, [pushBanner, refreshWorkspace]);

  // Match scanned SkillRecords to tracked LockfileEntries
  const lockfileBySkillId = useMemo(() => {
    const map = new Map<string, LockfileEntry>();
    for (const entry of lockfile?.entries ?? []) {
      map.set(entry.skillId.toLowerCase(), entry);
      map.set(sanitizeSkillId(entry.name), entry);
    }
    return map;
  }, [lockfile]);

  const findLockEntryForSkill = useCallback(
    (skill: SkillRecord): LockfileEntry | undefined => {
      const folderSegment = skill.id.includes(':')
        ? skill.id.split(':').slice(1).join(':')
        : skill.id;
      return (
        lockfileBySkillId.get(folderSegment.toLowerCase()) ??
        lockfileBySkillId.get(sanitizeSkillId(skill.name))
      );
    },
    [lockfileBySkillId],
  );

  // Dynamic Sidebar Agent Filters
  const agentFilters: AgentFilterOption[] = useMemo(() => {
    const options: AgentFilterOption[] = [
      { id: 'all', label: 'All Agents', count: skills.length },
    ];
    for (const entry of agentPaths) {
      const count = skills.filter((s) => s.agentId === entry.id).length;
      const dotColor: AgentFilterOption['dotColor'] = !entry.exists
        ? 'muted'
        : entry.id === 'antigravity'
          ? 'primary'
          : entry.scope === 'project'
            ? 'muted'
            : 'secondary';
      options.push({
        id: entry.id,
        label: entry.id === 'generic' ? '.agents/skills' : entry.label,
        count,
        dotColor,
        monospace: entry.id === 'generic',
      });
    }
    return options;
  }, [agentPaths, skills]);

  // Summary metrics
  const metrics = useMemo(() => {
    const enabledCount = skills.filter(
      (s) => s.status === 'enabled' || s.status === 'conflict',
    ).length;
    const trackedCount = lockfile?.entries.length ?? 0;
    const conflictsCount = skills.filter(
      (s) => s.status === 'conflict' || s.status === 'missing',
    ).length;

    return {
      totalSkills: skills.length,
      enabledCount,
      trackedCount,
      conflictsCount,
    };
  }, [skills, lockfile]);
  const windowsLayout = osInfo?.os === 'windows';
  const junctionCount = useMemo(
    () =>
      skills.filter((skill) =>
        ['junction', 'symlink'].includes(skill.linkMode.toLowerCase()),
      ).length,
    [skills],
  );
  const copyCount = useMemo(
    () => skills.filter((skill) => skill.linkMode.toLowerCase() === 'copy').length,
    [skills],
  );

  // Filtered skills for Installed Skills grid
  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return skills.filter((skill) => {
      if (activeAgent !== 'all' && skill.agentId !== activeAgent) {
        return false;
      }

      if (
        statusFilter === 'enabled' &&
        skill.status !== 'enabled' &&
        skill.status !== 'conflict'
      ) {
        return false;
      }
      if (statusFilter === 'disabled' && skill.status !== 'disabled') {
        return false;
      }
      if (
        statusFilter === 'conflict' &&
        skill.status !== 'conflict' &&
        skill.status !== 'missing'
      ) {
        return false;
      }

      if (!q) return true;
      const lockEntry = findLockEntryForSkill(skill);
      const haystack = [
        skill.name,
        skill.description ?? '',
        skill.agentLabel,
        skill.path,
        skill.linkMode,
        lockEntry?.sourceUrl ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [skills, activeAgent, statusFilter, searchQuery, findLockEntryForSkill]);

  // --- Handlers ---

  const handleToggleEnabled = async (skill: SkillRecord, nextEnabled: boolean) => {
    setBusySkillKey(skill.id);
    try {
      const res = await toggleSkill(skill.path, nextEnabled);
      setLockfile(res.lockfile);
      appendLog({
        action: nextEnabled ? 'Enable' : 'Disable',
        skill: skill.name,
        detail: `${skill.agentLabel} · ${res.deployedPaths[0] ?? skill.path}`,
        result: nextEnabled ? 'Enabled' : 'Disabled',
        resultTone: nextEnabled ? 'success' : 'neutral',
      });
      const updated = await listInstalledSkills();
      setSkills(updated);
      if (inspectorOpen && inspection?.skillPath === skill.path) {
        setInspectorOpen(false);
        setInspection(null);
        setInspectorError(null);
      }
    } catch (err) {
      const banner = classifyBackendError(err, 'Toggle Skill');
      pushBanner(banner);
      appendLog({
        action: nextEnabled ? 'Enable' : 'Disable',
        skill: skill.name,
        detail: banner.detail,
        result: 'Failed',
        resultTone: 'error',
      });
    } finally {
      setBusySkillKey(null);
    }
  };

  const handleInspect = async (skill: SkillRecord) => {
    setInspectorOpen(true);
    setInspectorLoading(true);
    setInspectorError(null);
    setInspection(null);
    try {
      const data = await inspectSkill(skill.path);
      setInspection(data);
    } catch (err) {
      setInspectorError(formatErrorMessage(err));
    } finally {
      setInspectorLoading(false);
    }
  };

  const handleOpenExternal = async (targetPath: string) => {
    if (!isTauriRuntime()) return;
    try {
      await openPath(targetPath);
    } catch (err) {
      pushBanner(classifyBackendError(err, 'Open Path'));
    }
  };

  const handleUpdateSkill = async (skillId: string): Promise<boolean> => {
    setBusySkillKey(skillId);
    try {
      const res = await updateSkill(skillId);
      setLockfile(res.lockfile);
      const [updated, refreshedPaths] = await Promise.all([
        listInstalledSkills(),
        getAgentPaths(),
      ]);
      setSkills(updated);
      setAgentPaths(refreshedPaths);
      pushBanner({
        id: `upd-${Date.now()}`,
        kind: 'success',
        title: `Updated ${res.name}`,
        detail: res.message,
      });
      appendLog({
        action: 'Update',
        skill: res.name,
        detail: res.deployedPaths.join(', '),
        result: 'Updated',
        resultTone: 'success',
      });
      return true;
    } catch (err) {
      const banner = classifyBackendError(err, `Update ${skillId}`);
      pushBanner(banner);
      appendLog({
        action: 'Update',
        skill: skillId,
        detail: banner.detail,
        result: 'Failed',
        resultTone: 'error',
      });
      return false;
    } finally {
      setBusySkillKey(null);
    }
  };

  const handleConfirmUninstall = async () => {
    if (!pendingUninstall) return;
    const { skill, skillId, scope } = pendingUninstall;
    setBusySkillKey(skill.id);
    setPendingUninstall(null);

    try {
      const removeAgents = scope === 'single' ? [skill.agentId] : null;
      const res = await uninstallSkill(skillId, removeAgents);
      setLockfile(res.lockfile);
      const updated = await listInstalledSkills();
      setSkills(updated);
      if (inspectorOpen && inspection?.skillPath === skill.path) {
        setInspectorOpen(false);
        setInspection(null);
        setInspectorError(null);
      }
      pushBanner({
        id: `uninst-${Date.now()}`,
        kind: 'info',
        title: `Uninstalled ${skill.name}`,
        detail: res.message,
      });
      appendLog({
        action: 'Uninstall',
        skill: skill.name,
        detail: res.deployedPaths.join(', ') || skill.agentLabel,
        result: 'Removed',
        resultTone: 'neutral',
      });
    } catch (err) {
      const banner = classifyBackendError(err, `Uninstall ${skill.name}`);
      pushBanner(banner);
      appendLog({
        action: 'Uninstall',
        skill: skill.name,
        detail: banner.detail,
        result: 'Failed',
        resultTone: 'error',
      });
    } finally {
      setBusySkillKey(null);
    }
  };

  const handleInstallGit = async (req: InstallGitRequest) => {
    setInstalling(true);
    setInstallError(null);
    try {
      const res = await installFromGit(req);
      setLockfile(res.lockfile);
      const [updated, refreshedPaths] = await Promise.all([
        listInstalledSkills(),
        getAgentPaths(),
      ]);
      setSkills(updated);
      setAgentPaths(refreshedPaths);
      setInstallDrawerOpen(false);
      setActiveNav('installed');
      pushBanner({
        id: `inst-${Date.now()}`,
        kind: 'success',
        title: `Installed ${res.name}`,
        detail: res.message,
      });
      appendLog({
        action: 'Install',
        skill: res.name,
        detail: `${req.repoUrl} (${req.deployMode})`,
        result: 'Deployed',
        resultTone: 'success',
      });
    } catch (err) {
      const banner = classifyBackendError(err, 'Git Install');
      setInstallError(`${banner.title}: ${banner.detail}`);
      pushBanner(banner);
      appendLog({
        action: 'Install',
        skill: req.repoUrl,
        detail: banner.detail,
        result: 'Failed',
        resultTone: 'error',
      });
    } finally {
      setInstalling(false);
    }
  };

  const handleInstallLocal = async (req: InstallLocalRequest) => {
    setInstalling(true);
    setInstallError(null);
    try {
      const res = await installFromLocal(req);
      setLockfile(res.lockfile);
      const [updated, refreshedPaths] = await Promise.all([
        listInstalledSkills(),
        getAgentPaths(),
      ]);
      setSkills(updated);
      setAgentPaths(refreshedPaths);
      setInstallDrawerOpen(false);
      setActiveNav('installed');
      pushBanner({
        id: `inst-${Date.now()}`,
        kind: 'success',
        title: `Installed ${res.name}`,
        detail: res.message,
      });
      appendLog({
        action: 'Install',
        skill: res.name,
        detail: `${req.sourcePath} (${req.deployMode})`,
        result: 'Deployed',
        resultTone: 'success',
      });
    } catch (err) {
      const banner = classifyBackendError(err, 'Local Install');
      setInstallError(`${banner.title}: ${banner.detail}`);
      pushBanner(banner);
      appendLog({
        action: 'Install',
        skill: req.sourcePath,
        detail: banner.detail,
        result: 'Failed',
        resultTone: 'error',
      });
    } finally {
      setInstalling(false);
    }
  };

  const handleSaveAgentPaths = async () => {
    setSavingPaths(true);
    try {
      const saved = await saveAgentPaths(agentPaths);
      setAgentPaths(saved);
      setPathsDirty(false);
      setActiveAgent((prev) =>
        prev === 'all' || saved.some((p) => p.id === prev) ? prev : 'all',
      );
      const updated = await listInstalledSkills();
      setSkills(updated);
      pushBanner({
        id: `paths-${Date.now()}`,
        kind: 'success',
        title: 'Agent Paths Saved',
        detail: `Persisted ${saved.length} agent path entries and re-scanned skills.`,
      });
      appendLog({
        action: 'Paths',
        skill: 'agent-paths.json',
        detail: `${saved.length} paths persisted`,
        result: 'Saved',
        resultTone: 'success',
      });
    } catch (err) {
      pushBanner(classifyBackendError(err, 'Save Agent Paths'));
    } finally {
      setSavingPaths(false);
    }
  };

  const handleAutoDetectPaths = async (projectRoot?: string | null) => {
    setSavingPaths(true);
    try {
      const detected = await detectAgentPaths(projectRoot);
      setAgentPaths(detected);
      setPathsDirty(true);
      appendLog({
        action: 'Paths',
        skill: '* (Auto-Detect)',
        detail: projectRoot ? `Project root: ${projectRoot}` : 'OS defaults checked',
        result: `${detected.filter((d) => d.exists).length}/${detected.length} exist`,
        resultTone: 'success',
      });
    } catch (err) {
      pushBanner(classifyBackendError(err, 'Auto-Detect Paths'));
    } finally {
      setSavingPaths(false);
    }
  };

  const handleRemoveLockfileEntry = async (skillId: string) => {
    setBusySkillKey(skillId);
    try {
      const updated = await removeLockfileEntry(skillId);
      setLockfile(updated);
      appendLog({
        action: 'Lockfile',
        skill: skillId,
        detail: 'Removed entry from skills-lock.json',
        result: 'Untracked',
        resultTone: 'neutral',
      });
    } catch (err) {
      pushBanner(classifyBackendError(err, 'Remove Lockfile Entry'));
    } finally {
      setBusySkillKey(null);
    }
  };

  const handleOpenInstallWithDraft = (draft?: Partial<InstallDraft>) => {
    setInstallError(null);
    setInstallDraft({
      ...draft,
      deployMode: draft?.deployMode ?? defaultDeployMode,
    });
    setInstallDrawerOpen(true);
  };

  const handleSavePreferences = () => {
    try {
      window.localStorage.setItem(DEFAULT_DEPLOY_MODE_KEY, defaultDeployMode);
      pushBanner({
        id: `preferences-saved-${Date.now()}`,
        kind: 'success',
        title: 'Preferences Saved',
        detail: 'The default deployment mode will be used for new installs.',
      });
    } catch (err) {
      pushBanner(classifyBackendError(err, 'Save Preferences'));
    }
  };

  const requestUninstall = (
    skill: SkillRecord,
    lockEntry?: LockfileEntry,
  ) => {
    const folderSegment = skill.id.includes(':')
      ? skill.id.split(':').slice(1).join(':')
      : skill.id;
    setPendingUninstall({
      skill,
      skillId: lockEntry?.skillId ?? folderSegment,
      lockEntry,
      scope: 'single',
    });
  };

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      <Sidebar
        osInfo={osInfo}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        activeAgent={activeAgent}
        onSelectAgent={setActiveAgent}
        agentFilters={agentFilters}
        trackedCount={metrics.trackedCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          conflictsCount={metrics.conflictsCount}
          isScanning={isScanning}
          onScanNow={() => void refreshWorkspace(true)}
          onOpenInstallDrawer={() => handleOpenInstallWithDraft(undefined)}
        />

        <main className="flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-gutter-lg">
          {/* Persistent Git-Missing Warning */}
          {osInfo && !osInfo.gitAvailable && (
            <div className="rounded bg-secondary-container border border-secondary/60 px-gutter-lg py-2.5 flex items-start gap-2.5 text-[12px] text-on-secondary-container">
              <AlertTriangle className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Git is not available on PATH.</span>{' '}
                GitHub repository installs and Git-backed updates are disabled until Git is installed. Local folder and ZIP archive installs remain available.
              </div>
            </div>
          )}

          {/* Action / Error Banners */}
          {banners.length > 0 && (
            <div className="flex flex-col gap-2">
              {banners.length > 1 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={clearAllBanners}
                    className="text-[11px] font-mono text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    Dismiss all ({banners.length})
                  </button>
                </div>
              )}
              {banners.map((banner) => {
                const styles =
                  banner.kind === 'error'
                    ? 'bg-error-container border-error/60 text-on-error-container'
                    : banner.kind === 'warning'
                      ? 'bg-secondary-container border-secondary/60 text-on-secondary-container'
                      : banner.kind === 'success'
                        ? 'bg-success-container border-success/60 text-on-success-container'
                        : 'bg-surface-container border-outline-variant text-on-surface';
                const Icon =
                  banner.kind === 'error'
                    ? ShieldAlert
                    : banner.kind === 'warning'
                      ? AlertTriangle
                      : banner.kind === 'success'
                        ? CheckCircle2
                        : Info;

                return (
                  <div
                    key={banner.id}
                    className={`rounded border px-gutter-lg py-2.5 flex items-start justify-between gap-3 text-[12px] ${styles}`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-bold">{banner.title}: </span>
                        <span className="break-words">{banner.detail}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => dismissBanner(banner.id)}
                      aria-label="Dismiss notification"
                      className="p-0.5 rounded-sm opacity-80 hover:opacity-100 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Installed Skills View */}
          {activeNav === 'installed' && (
            <div className="flex flex-col gap-gutter-lg">
              {/* Summary Metric Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[12px] text-on-surface-variant">
                    <span>{windowsLayout ? 'Total Skills' : 'Detected Skills'}</span>
                    <Box className="w-4 h-4 text-primary" />
                  </div>
                  <div className="font-headline text-[24px] leading-[28px] font-semibold tabular-nums text-on-surface">
                    {metrics.totalSkills}
                  </div>
                </div>

                <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[12px] text-on-surface-variant">
                    <span>{windowsLayout ? 'Junctions / Copies' : 'Enabled'}</span>
                    <Link2 className="w-4 h-4 text-success" />
                  </div>
                  <div className="font-headline text-[24px] leading-[28px] font-semibold tabular-nums text-on-surface">
                    {windowsLayout
                      ? `${junctionCount} / ${copyCount}`
                      : metrics.enabledCount}
                  </div>
                </div>

                <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[12px] text-on-surface-variant">
                    <span>Lockfile Tracked</span>
                    <CheckCircle2 className="w-4 h-4 text-secondary" />
                  </div>
                  <div className="font-headline text-[24px] leading-[28px] font-semibold tabular-nums text-on-surface">
                    {metrics.trackedCount}
                  </div>
                </div>

                <div className="rounded bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[12px] text-on-surface-variant">
                    <span>{windowsLayout ? 'Junction Drift / Missing' : 'Conflicts / Missing'}</span>
                    <AlertTriangle className="w-4 h-4 text-error" />
                  </div>
                  <div className="font-headline text-[24px] leading-[28px] font-semibold tabular-nums text-on-surface">
                    {metrics.conflictsCount}
                  </div>
                </div>
              </div>

              {/* Section Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-headline text-headline-md text-on-surface">
                    Installed Skills
                  </h1>
                  {windowsLayout && (
                    <p className="font-mono text-[10px] text-on-surface-variant mt-0.5">
                      Windows layout · Junctions and copies are shown per target
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    Lockfile: skills-lock.json ({metrics.trackedCount} tracked)
                  </span>
                  <div
                    className="inline-flex rounded bg-surface-container border border-outline-variant p-0.5"
                    role="group"
                    aria-label="Installed skills layout"
                  >
                    <button
                      type="button"
                      aria-pressed={installedView === 'cards'}
                      onClick={() => setInstalledView('cards')}
                      className={`h-7 px-2 rounded-sm text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        installedView === 'cards'
                          ? 'bg-primary-container text-on-primary-container'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      Cards
                    </button>
                    <button
                      type="button"
                      aria-pressed={installedView === 'table'}
                      onClick={() => setInstalledView('table')}
                      className={`h-7 px-2 rounded-sm text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        installedView === 'table'
                          ? 'bg-primary-container text-on-primary-container'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <Table2 className="w-3.5 h-3.5" />
                      Table
                    </button>
                  </div>
                </div>
              </div>

              {/* 2-Column Skill Grid */}
              {filteredSkills.length === 0 ? (
                <div className="rounded bg-surface-container border border-outline-variant p-8 text-center flex flex-col items-center gap-2">
                  <p className="text-[13px] text-on-surface-variant">
                    {skills.length === 0
                      ? 'No installed skills were found in your enabled agent directories.'
                      : 'No skills match the current search and filter criteria.'}
                  </p>
                  {skills.length === 0 && (
                    <button
                      type="button"
                      onClick={() => handleOpenInstallWithDraft(undefined)}
                      className="mt-1 h-8 px-3 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold cursor-pointer"
                    >
                      + Install Your First Skill
                    </button>
                  )}
                </div>
              ) : installedView === 'table' ? (
                <InstalledSkillsTable
                  rows={filteredSkills.map((skill) => {
                    const lockEntry = findLockEntryForSkill(skill);
                    return {
                      skill,
                      lockEntry,
                      busy:
                        busySkillKey === skill.id ||
                        (lockEntry !== undefined &&
                          busySkillKey === lockEntry.skillId),
                    };
                  })}
                  onInspect={(skill) => void handleInspect(skill)}
                  onToggleEnabled={(skill, enabled) =>
                    void handleToggleEnabled(skill, enabled)
                  }
                  onUpdate={(skill, entry) =>
                    setPendingUpdate({ skill, entry })
                  }
                  onRepair={(skill, entry) =>
                    setPendingRepair({ skill, entry })
                  }
                  onUninstall={requestUninstall}
                />
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md">
                  {filteredSkills.map((skill) => {
                    const lockEntry = findLockEntryForSkill(skill);
                    const isBusy =
                      busySkillKey === skill.id ||
                      (lockEntry !== undefined && busySkillKey === lockEntry.skillId);
                    return (
                      <SkillCard
                        key={skill.id}
                        skill={skill}
                        lockEntry={lockEntry}
                        busy={isBusy}
                        onToggleEnabled={(s, next) => void handleToggleEnabled(s, next)}
                        onInspect={(s) => void handleInspect(s)}
                        onUpdate={(id) => {
                          const entry = lockfile?.entries.find(
                            (item) => item.skillId === id,
                          );
                          if (entry) setPendingUpdate({ skill, entry });
                        }}
                        onRepair={(s, entry) =>
                          setPendingRepair({ skill: s, entry })
                        }
                        onRequestUninstall={requestUninstall}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeNav === 'discover' && (
            <DiscoverView
              gitAvailable={osInfo?.gitAvailable ?? true}
              onOpenInstallWithDraft={handleOpenInstallWithDraft}
            />
          )}

          {activeNav === 'paths' && (
            <AgentPathsTable
              paths={agentPaths}
              dirty={pathsDirty}
              saving={savingPaths}
              onChangeEntries={(next) => {
                setAgentPaths(next);
                setPathsDirty(true);
              }}
              onSave={handleSaveAgentPaths}
              onAutoDetect={handleAutoDetectPaths}
              onOpenFolder={(p) => void handleOpenExternal(p)}
            />
          )}

          {activeNav === 'lockfile' && (
            <LockfileView
              logs={logs}
              lockfile={lockfile}
              busySkillId={busySkillKey}
              onRefreshLockfile={async () => {
                try {
                  const lf = await getLockfile();
                  setLockfile(lf);
                } catch (err) {
                  pushBanner(classifyBackendError(err, 'Reload Lockfile'));
                }
              }}
              onUpdateSkill={(skillId) => {
                const entry = lockfile?.entries.find(
                  (item) => item.skillId === skillId,
                );
                const skill = skills.find(
                  (item) => findLockEntryForSkill(item)?.skillId === skillId,
                );
                if (entry) setPendingUpdate({ skill, entry });
              }}
              onRemoveEntry={handleRemoveLockfileEntry}
            />
          )}

          {activeNav === 'preferences' && (
            <AppPreferencesView
              defaultDeployMode={defaultDeployMode}
              gitAvailable={osInfo?.gitAvailable ?? false}
              onDeployModeChange={setDefaultDeployMode}
              onSave={handleSavePreferences}
            />
          )}
        </main>
      </div>

      {/* Install Skill Drawer */}
      <InstallDrawer
        key={installDrawerOpen ? JSON.stringify(installDraft ?? {}) : 'closed'}
        open={installDrawerOpen}
        onClose={() => setInstallDrawerOpen(false)}
        agentPaths={agentPaths}
        gitAvailable={osInfo?.gitAvailable ?? true}
        isSubmitting={installing}
        submitError={installError}
        onClearError={() => setInstallError(null)}
        initialDraft={installDraft}
        onInstallGit={handleInstallGit}
        onInstallLocal={handleInstallLocal}
      />

      {/* SKILL.md & File-Tree Inspector Drawer */}
      <InspectorDrawer
        open={inspectorOpen}
        loading={inspectorLoading}
        error={inspectorError}
        inspection={inspection}
        onClose={() => setInspectorOpen(false)}
        onOpenExternal={(p) => void handleOpenExternal(p)}
      />

      <UpdateDiffDrawer
        skill={pendingUpdate?.skill ?? null}
        entry={pendingUpdate?.entry ?? null}
        agentPaths={agentPaths}
        busy={
          pendingUpdate !== null &&
          (busySkillKey === pendingUpdate.entry.skillId ||
            busySkillKey === pendingUpdate.skill?.id)
        }
        onClose={() => setPendingUpdate(null)}
        onApply={() => {
          if (!pendingUpdate) return;
          void handleUpdateSkill(pendingUpdate.entry.skillId).then((success) => {
            if (success) setPendingUpdate(null);
          });
        }}
      />

      <ConflictRepairModal
        skill={pendingRepair?.skill ?? null}
        entry={pendingRepair?.entry}
        agentPath={
          pendingRepair
            ? agentPaths.find((path) => path.id === pendingRepair.skill.agentId)
            : undefined
        }
        onClose={() => setPendingRepair(null)}
        onOpenFolder={(path) => void handleOpenExternal(path)}
        onOpenPaths={() => setActiveNav('paths')}
        onReviewUpdate={(skill, entry) => setPendingUpdate({ skill, entry })}
        onOpenCopyInstall={handleOpenInstallWithDraft}
      />

      {/* Uninstall Confirmation Modal */}
      {pendingUninstall && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-surface/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="uninstall-modal-title"
        >
          <div className="w-full max-w-[440px] rounded bg-surface-container border border-outline-variant shadow-2xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg border-b border-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-error" />
                <h2
                  id="uninstall-modal-title"
                  className="font-headline text-headline-md text-on-surface"
                >
                  Uninstall Skill
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPendingUninstall(null)}
                className="w-7 h-7 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-gutter-xl py-gutter-lg flex flex-col gap-3 text-[13px] text-on-surface-variant">
              <p>
                Remove <code className="font-mono text-on-surface">{pendingUninstall.skill.name}</code>? Files outside configured agent skill roots will never be touched.
              </p>

              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2 p-2.5 rounded bg-surface border border-outline-variant cursor-pointer">
                  <input
                    type="radio"
                    name="uninstall-scope"
                    checked={pendingUninstall.scope === 'single'}
                    onChange={() =>
                      setPendingUninstall((prev) =>
                        prev ? { ...prev, scope: 'single' } : null,
                      )
                    }
                    className="accent-primary"
                  />
                  <span className="text-[12px] text-on-surface">
                    Remove from <strong>{pendingUninstall.skill.agentLabel}</strong> only
                  </span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded bg-surface border border-outline-variant cursor-pointer">
                  <input
                    type="radio"
                    name="uninstall-scope"
                    checked={pendingUninstall.scope === 'all'}
                    onChange={() =>
                      setPendingUninstall((prev) =>
                        prev ? { ...prev, scope: 'all' } : null,
                      )
                    }
                    className="accent-primary"
                  />
                  <span className="text-[12px] text-on-surface">
                    Remove from <strong>all target agents</strong> and clean central store
                  </span>
                </label>
              </div>
            </div>

            <div className="px-gutter-xl py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingUninstall(null)}
                className="h-8 px-3 rounded bg-surface hover:bg-surface-container-high text-on-surface border border-outline-variant text-[12px] font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmUninstall()}
                className="h-8 px-3.5 rounded bg-error hover:bg-error/90 text-on-error text-[12px] font-bold cursor-pointer"
              >
                Confirm Uninstall
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
