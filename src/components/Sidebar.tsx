import {
  Box,
  Download,
  FileCode2,
  FolderGit2,
  Layers,
  Settings,
} from 'lucide-react';
import type { AgentFilter, NavSection, OsInfo } from '../types/skillinabox';

export interface AgentFilterOption {
  id: AgentFilter;
  label: string;
  count: number;
  dotColor?: 'primary' | 'secondary' | 'muted' | 'success';
  monospace?: boolean;
}

interface SidebarProps {
  osInfo: OsInfo | null;
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  activeAgent: AgentFilter;
  onSelectAgent: (agent: AgentFilter) => void;
  agentFilters: AgentFilterOption[];
  trackedCount: number;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Layers }[] = [
  { id: 'installed', label: 'Installed Skills', icon: Layers },
  { id: 'discover', label: 'Install / Discover', icon: Download },
  { id: 'paths', label: 'Agent Paths', icon: FolderGit2 },
  { id: 'lockfile', label: 'Lockfile & Logs', icon: FileCode2 },
  { id: 'preferences', label: 'Preferences', icon: Settings },
];

const DOT_CLASSES: Record<NonNullable<AgentFilterOption['dotColor']>, string> = {
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  success: 'bg-success',
  muted: 'bg-on-surface-variant',
};

function formatOsBadge(osInfo: OsInfo | null): string {
  if (!osInfo) return 'Detecting…';
  const osLabel =
    osInfo.os === 'windows'
      ? 'Win'
      : osInfo.os === 'linux'
        ? 'Linux'
        : osInfo.os === 'macos'
          ? 'macOS'
          : osInfo.os;
  return `${osLabel} ${osInfo.arch}`;
}

export function Sidebar({
  osInfo,
  activeNav,
  onSelectNav,
  activeAgent,
  onSelectAgent,
  agentFilters,
  trackedCount,
}: SidebarProps) {
  const gitAvailable = osInfo?.gitAvailable ?? false;

  return (
    <aside className="w-[240px] shrink-0 h-screen sticky top-0 bg-surface-container border-r border-outline-variant flex flex-col justify-between p-gutter-md select-none">
      <div className="flex flex-col gap-gutter-xl overflow-y-auto">
        {/* App Mark + OS Badge */}
        <div className="flex items-center justify-between gap-gutter-sm px-gutter-xs pt-gutter-xs">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-7 h-7 shrink-0 rounded bg-primary-container border border-primary flex items-center justify-center text-on-primary-container">
              <Box className="w-4 h-4" strokeWidth={2} />
            </div>
            <span className="font-headline text-headline-md text-on-surface tracking-tight truncate">
              Skillinabox
            </span>
          </div>
          <span
            className="px-1.5 py-0.5 rounded-sm bg-surface text-on-surface-variant border border-outline-variant font-mono text-[10px] leading-[13px] text-center shrink-0 max-w-[88px] truncate"
            title={
              osInfo
                ? `${osInfo.os} (${osInfo.arch}) · ${osInfo.homeDir}`
                : 'Detecting OS environment'
            }
          >
            {formatOsBadge(osInfo)}
          </span>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Workspace navigation" className="flex flex-col gap-gutter-xs">
          <span className="px-gutter-sm font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">
            Workspace
          </span>
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectNav(id)}
                className={`w-full flex items-center gap-gutter-sm px-gutter-sm py-2 rounded text-left text-[13px] font-medium border transition-colors duration-100 ease-out cursor-pointer ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container border-primary'
                    : 'bg-transparent text-on-surface-variant border-transparent hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Target Agents Filter */}
        <div className="flex flex-col gap-gutter-xs">
          <span className="px-gutter-sm font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">
            Target Agents
          </span>
          {agentFilters.map((agent) => {
            const isActive = activeAgent === agent.id;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => {
                  onSelectAgent(agent.id);
                  if (activeNav !== 'installed') {
                    onSelectNav('installed');
                  }
                }}
                className={`w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded text-left border transition-colors duration-100 ease-out cursor-pointer ${
                  isActive
                    ? 'bg-surface-container-high text-on-surface border-outline-variant'
                    : 'bg-transparent text-on-surface-variant border-transparent hover:bg-surface-container-high/60 hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {agent.dotColor && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[agent.dotColor]}`}
                    />
                  )}
                  <span
                    className={`truncate ${
                      agent.monospace ? 'font-mono text-mono-sm' : 'text-[13px]'
                    }`}
                  >
                    {agent.label}
                  </span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-on-surface-variant">
                  {agent.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Git Status Pill */}
      <div className="pt-gutter-md border-t border-outline-variant/60">
        <div className="flex items-center justify-between px-2.5 py-2 rounded bg-surface border border-outline-variant">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                osInfo === null
                  ? 'bg-outline'
                  : gitAvailable
                    ? 'bg-success'
                    : 'bg-error'
              }`}
            />
            <span className="text-[12px] font-bold text-on-surface truncate">
              {osInfo === null
                ? 'Checking Git…'
                : gitAvailable
                  ? 'Git Ready'
                  : 'Git Missing'}
            </span>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-on-surface-variant shrink-0">
            {trackedCount} tracked
          </span>
        </div>
      </div>
    </aside>
  );
}
