import { Plus, RefreshCw, Search } from 'lucide-react';
import type { StatusFilter } from '../types/skillinabox';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (filter: StatusFilter) => void;
  conflictsCount: number;
  isScanning: boolean;
  onScanNow: () => void;
  onOpenInstallDrawer: () => void;
}

const STATUS_CHIPS: { id: StatusFilter; label: string; showDot?: boolean }[] = [
  { id: 'all', label: 'All' },
  { id: 'enabled', label: 'Enabled' },
  { id: 'disabled', label: 'Disabled' },
  { id: 'conflict', label: 'Conflicts', showDot: true },
];

export function TopBar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  conflictsCount,
  isScanning,
  onScanNow,
  onOpenInstallDrawer,
}: TopBarProps) {
  return (
    <header className="h-[56px] shrink-0 sticky top-0 z-20 bg-surface-container border-b border-outline-variant px-gutter-lg flex items-center justify-between gap-gutter-md">
      {/* Left: Search + Status Chips */}
      <div className="flex items-center gap-gutter-md flex-1 min-w-0">
        <div className="relative w-full max-w-[360px]">
          <Search
            className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={2}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search skills, repos, or paths..."
            aria-label="Search skills, repos, or paths"
            className="w-full h-8 pl-8 pr-3 rounded bg-surface border border-outline-variant text-[13px] text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-primary transition-colors duration-100 ease-out"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Filter by status">
          {STATUS_CHIPS.map((chip) => {
            const isActive = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onStatusFilterChange(chip.id)}
                className={`h-7 px-2.5 rounded-sm text-[12px] font-bold border inline-flex items-center gap-1.5 transition-colors duration-100 ease-out cursor-pointer ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container border-primary'
                    : 'bg-surface text-on-surface-variant border-outline-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                {chip.showDot && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      conflictsCount > 0 ? 'bg-secondary' : 'bg-outline'
                    }`}
                  />
                )}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Scan Now + Install Skill CTA */}
      <div className="flex items-center gap-gutter-sm shrink-0">
        <button
          type="button"
          onClick={onScanNow}
          disabled={isScanning}
          className="h-8 px-3 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 ease-out cursor-pointer disabled:opacity-60"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
          <span>{isScanning ? 'Scanning…' : 'Scan Now'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenInstallDrawer}
          className="h-8 px-3 rounded bg-primary hover:bg-primary/90 text-on-primary text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors duration-100 ease-out cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
          <span>Install Skill</span>
        </button>
      </div>
    </header>
  );
}
