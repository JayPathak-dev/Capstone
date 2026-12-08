import React from 'react';
import { Search, Bell, Menu, CheckCircle2 } from 'lucide-react';

interface NavbarProps {
  onSearchChange?: (val: string) => void;
  searchValue?: string;
  unreadAlertCount?: number;
  onAlertClick?: () => void;
  onOpenMobileMenu?: () => void;
  activeTitle?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  onSearchChange,
  searchValue = '',
  unreadAlertCount = 0,
  onAlertClick,
  onOpenMobileMenu,
  activeTitle = 'Portfolio Command Center',
}) => {
  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-[#E2E8DE] bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8DE] bg-white text-[#20352B] hover:bg-[#E8EFE5]"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm sm:text-base font-bold tracking-tight text-[#20352B]">
              {activeTitle}
            </h1>
            <span className="hidden md:inline-flex items-center rounded bg-[#E8EFE5] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#236348] border border-[#AFC7AD]">
              SIH26103
            </span>
          </div>
          <p className="hidden sm:block truncate text-[11px] text-[#718276]">
            Ministry Infrastructure Early Warning & Predictive Analytics Platform
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative hidden md:block w-64 lg:w-72">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#718276]" aria-hidden="true" />
          <input
            type="search"
            value={searchValue}
            placeholder="Search projects, agencies..."
            aria-label="Global project search"
            onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
            className="input-base py-1.5 pl-9 pr-3"
          />
        </div>

        <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-[#AFC7AD] bg-[#E8EFE5] px-3 py-1 text-[11px] font-semibold text-[#174D3A]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[#236348]" aria-hidden="true" />
          <span>API & ML Connected</span>
        </div>

        <button
          type="button"
          onClick={onAlertClick}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8DE] bg-white text-[#20352B] hover:bg-[#E8EFE5] hover:border-[#AFC7AD] transition-colors"
          title="Early Warnings"
          aria-label={`View early warnings (${unreadAlertCount} unread)`}
        >
          <Bell className="h-4 w-4" />
          {unreadAlertCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-bold text-white">
              {unreadAlertCount > 9 ? '9+' : unreadAlertCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
