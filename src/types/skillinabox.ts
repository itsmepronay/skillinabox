export type {
  AgentPathEntry,
  AppBanner,
  BannerKind,
  DeployMode,
  InstallGitRequest,
  InstallLocalRequest,
  LockfileEntry,
  OsInfo,
  SkillActionResult,
  SkillFileEntry,
  SkillInspection,
  SkillRecord,
  SkillStatus,
  SkillsLockfile,
} from '../lib/skillinabox';

export type NavSection = 'installed' | 'discover' | 'paths' | 'lockfile' | 'preferences';

export type AgentFilter = 'all' | string;

export type StatusFilter = 'all' | 'enabled' | 'disabled' | 'conflict';

export type SourceTab = 'git' | 'local' | 'zip';

export interface InstallDraft {
  sourceTab: SourceTab;
  repoUrl: string;
  subpath: string;
  branch: string;
  localPath: string;
  zipPath: string;
  targetAgents: string[];
  deployMode: 'copy' | 'junctionOrSymlink';
}

export interface OperationLog {
  id: string;
  timestamp: string;
  action: 'Scan' | 'Install' | 'Enable' | 'Disable' | 'Update' | 'Uninstall' | 'Paths' | 'Lockfile';
  skill: string;
  detail: string;
  result: string;
  resultTone: 'success' | 'warning' | 'error' | 'neutral';
}
