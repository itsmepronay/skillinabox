import { invoke } from '@tauri-apps/api/core';

export interface OsInfo {
  os: string;
  arch: string;
  homeDir: string;
  gitAvailable: boolean;
}

export interface AgentPathEntry {
  id: string;
  label: string;
  scope: string;
  path: string;
  exists: boolean;
  enabled: boolean;
}

export type SkillStatus = 'enabled' | 'disabled' | 'missing' | 'conflict';

export interface SkillRecord {
  id: string;
  name: string;
  description: string | null;
  version: string | null;
  agentId: string;
  agentLabel: string;
  path: string;
  skillMdPath: string;
  status: SkillStatus;
  linkMode: string;
}

export interface SkillFileEntry {
  name: string;
  relativePath: string;
  isDir: boolean;
  sizeBytes: number;
}

export interface SkillInspection {
  skillPath: string;
  skillMdPath: string;
  name: string;
  description: string | null;
  version: string | null;
  content: string;
  files: SkillFileEntry[];
}

export interface LockfileEntry {
  skillId: string;
  name: string;
  sourceType: string;
  sourceUrl: string;
  subpath: string | null;
  commitOrVersion: string | null;
  deployMode: string;
  targetAgents: string[];
  installedAt: string;
  updatedAt: string;
}

export interface SkillsLockfile {
  version: number;
  updatedAt: string;
  entries: LockfileEntry[];
}

export type DeployMode = 'copy' | 'junctionOrSymlink';

export interface InstallGitRequest {
  repoUrl: string;
  subpath?: string | null;
  branch?: string | null;
  targetAgents: string[];
  deployMode: DeployMode;
}

export interface InstallLocalRequest {
  sourcePath: string;
  targetAgents: string[];
  deployMode: DeployMode;
}

export interface SkillActionResult {
  skillId: string;
  name: string;
  message: string;
  deployedPaths: string[];
  lockfile: SkillsLockfile;
}

export type BannerKind = 'error' | 'warning' | 'info' | 'success';

export interface AppBanner {
  id: string;
  kind: BannerKind;
  title: string;
  detail: string;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

function serializeDeployMode(mode: DeployMode): 'copy' | 'junction_or_symlink' {
  return mode === 'junctionOrSymlink' ? 'junction_or_symlink' : 'copy';
}

export function formatErrorMessage(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function classifyBackendError(err: unknown, context?: string): AppBanner {
  const raw = formatErrorMessage(err);
  const lower = raw.toLowerCase();

  if (lower.includes('git executable not found') || lower.includes('git is not recognized')) {
    return {
      id: `err-${Date.now()}`,
      kind: 'error',
      title: 'Git Executable Not Found',
      detail: `${raw} Install Git and ensure it is available on your PATH, or install from a local folder / ZIP archive.`,
    };
  }

  if (
    lower.includes('authentication failed') ||
    lower.includes('permission denied (publickey)') ||
    lower.includes('could not read username') ||
    lower.includes('terminal prompts disabled') ||
    lower.includes('batchmode')
  ) {
    return {
      id: `err-${Date.now()}`,
      kind: 'error',
      title: 'Git Authentication Failed',
      detail: `${raw} Skillinabox disables interactive Git prompts so clones never hang. Configure a Git credential helper or SSH key in ssh-agent, then retry.`,
    };
  }

  if (
    lower.includes('mklink') ||
    lower.includes('junction') ||
    lower.includes('symlink') ||
    lower.includes('reparse') ||
    lower.includes('privilege')
  ) {
    return {
      id: `err-${Date.now()}`,
      kind: 'error',
      title: 'Junction / Symlink Unsupported on Target Drive',
      detail: `${raw} Switch Deployment Mode to "Copy (Recommended)" for non-NTFS drives, network shares, or restricted environments.`,
    };
  }

  if (
    lower.includes('already exists') ||
    lower.includes('conflict') ||
    lower.includes('outside all configured agent skill roots') ||
    lower.includes('outside agent root')
  ) {
    return {
      id: `err-${Date.now()}`,
      kind: 'warning',
      title: 'Path Conflict or Safety Guard Triggered',
      detail: raw,
    };
  }

  return {
    id: `err-${Date.now()}`,
    kind: 'error',
    title: context ? `${context} Failed` : 'Operation Failed',
    detail: raw,
  };
}

// --- Phase 2 Commands: OS Info & Agent Path Registry ---

export async function getOsInfo(): Promise<OsInfo> {
  return invoke<OsInfo>('get_os_info');
}

export async function getAgentPaths(): Promise<AgentPathEntry[]> {
  return invoke<AgentPathEntry[]>('get_agent_paths');
}

export async function saveAgentPaths(
  entries: AgentPathEntry[],
): Promise<AgentPathEntry[]> {
  return invoke<AgentPathEntry[]>('save_agent_paths', { entries });
}

export async function detectAgentPaths(
  projectRoot?: string | null,
): Promise<AgentPathEntry[]> {
  return invoke<AgentPathEntry[]>('detect_agent_paths', {
    projectRoot: projectRoot ?? null,
  });
}

// --- Phase 2 Commands: Skill Scanner & Inspector ---

export async function listInstalledSkills(
  agentIds?: string[] | null,
): Promise<SkillRecord[]> {
  return invoke<SkillRecord[]>('list_installed_skills', {
    agentIds: agentIds && agentIds.length > 0 ? agentIds : null,
  });
}

export async function inspectSkill(skillPath: string): Promise<SkillInspection> {
  return invoke<SkillInspection>('inspect_skill', { skillPath });
}

// --- Phase 3 Commands: Lockfile ---

export async function getLockfile(): Promise<SkillsLockfile> {
  return invoke<SkillsLockfile>('get_lockfile');
}

export async function removeLockfileEntry(
  skillId: string,
): Promise<SkillsLockfile> {
  return invoke<SkillsLockfile>('remove_lockfile_entry', { skillId });
}

// --- Phase 3 Commands: Installer & Lifecycle ---

export async function installFromGit(
  req: InstallGitRequest,
): Promise<SkillActionResult> {
  return invoke<SkillActionResult>('install_from_git', {
    req: {
      repoUrl: req.repoUrl,
      subpath: req.subpath?.trim() ? req.subpath.trim() : null,
      branch: req.branch?.trim() ? req.branch.trim() : null,
      targetAgents: req.targetAgents,
      deployMode: serializeDeployMode(req.deployMode),
    },
  });
}

export async function installFromLocal(
  req: InstallLocalRequest,
): Promise<SkillActionResult> {
  return invoke<SkillActionResult>('install_from_local', {
    req: {
      sourcePath: req.sourcePath,
      targetAgents: req.targetAgents,
      deployMode: serializeDeployMode(req.deployMode),
    },
  });
}

export async function toggleSkill(
  skillPath: string,
  enabled: boolean,
): Promise<SkillActionResult> {
  return invoke<SkillActionResult>('toggle_skill', { skillPath, enabled });
}

export async function updateSkill(skillId: string): Promise<SkillActionResult> {
  return invoke<SkillActionResult>('update_skill', { skillId });
}

export async function uninstallSkill(
  skillId: string,
  removeFromAgents?: string[] | null,
): Promise<SkillActionResult> {
  return invoke<SkillActionResult>('uninstall_skill', {
    skillId,
    removeFromAgents:
      removeFromAgents && removeFromAgents.length > 0 ? removeFromAgents : null,
  });
}
