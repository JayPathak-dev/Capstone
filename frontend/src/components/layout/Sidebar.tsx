import React, { useEffect } from 'react';
import {
  LayoutDashboard,
  FolderGit2,
  ShieldAlert,
  Flame,
  AlertTriangle,
  Scale,
  Bot,
  FileSpreadsheet,
  Cpu,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  Activity,
} from 'lucide-react';

export type TabType =
  | 'overview'
  | 'projects'
  | 'vulnerability'
  | 'risk'
  | 'alerts'
  | 'benchmarking'
  | 'assistant'
  | 'data'
  | 'models'
  | 'settings';

interface SidebarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  alertCount?: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  alertCount = 0,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: Array<{
    id: TabType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'projects', label: 'Projects', icon: FolderGit2 },
    { id: 'vulnerability', label: 'Vulnerability Assessment', icon: ShieldAlert },
    { id: 'risk', label: 'Risk Intelligence', icon: Flame },
    {
      id: 'alerts',
      label: 'Early Warnings',
      icon: AlertTriangle,
      badge: alertCount > 0 ? alertCount : undefined,
    },
    { id: 'benchmarking', label: 'Benchmarking', icon: Scale },
    { id: 'assistant', label: 'AI Assistant', icon: Bot },
    { id: 'data', label: 'Data Management', icon: FileSpreadsheet },
    { id: 'models', label: 'Model Performance', icon: Cpu },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (tab: TabType) => {
    onTabChange(tab);
    onCloseMobile();
  };

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[#174D3A] text-white">
      <div>
        <div
          className={`flex h-16 items-center border-b border-[#285C45] px-4 ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-[#2D6B4F] text-white border border-[#477E60]">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            {!isCompact && (
              <div className="truncate">
                <div className="text-sm font-bold tracking-tight text-white">PAIMANA</div>
                <div className="text-[10px] font-medium tracking-wider text-[#AFC7AD] uppercase">
                  SIH26103 Analytics
                </div>
              </div>
            )}
          </div>

          {!isCompact && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md text-[#AFC7AD] hover:bg-[#285C45] hover:text-white transition-colors"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {isCompact && (
          <div className="hidden lg:flex justify-center pt-3">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#AFC7AD] hover:bg-[#285C45] hover:text-white transition-colors"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="mt-3 space-y-1 px-2.5" aria-label="Primary navigation">
          {!isCompact && (
            <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#AFC7AD]">
              Intelligence Suite
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={isCompact ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center rounded-md px-2.5 py-2 text-xs font-medium transition-colors duration-150 ${
                  isCompact ? 'justify-center' : 'justify-between'
                } ${
                  isActive
                    ? 'bg-[#2D6B4F] text-white shadow-xs ring-1 ring-[#AFC7AD]/40'
                    : 'text-white/85 hover:bg-[#285C45] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 flex-shrink-0 ${
                      isActive ? 'text-white' : 'text-[#AFC7AD]'
                    }`}
                  />
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </div>
                {!isCompact && item.badge !== undefined && (
                  <span className="ml-2 rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold text-white border border-white/20">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#285C45] p-3">
        <div
          className={`flex items-center gap-2.5 rounded-md bg-[#285C45]/70 p-2.5 ${
            isCompact ? 'justify-center' : ''
          }`}
        >
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#AFC7AD] text-[#174D3A] font-bold text-xs">
            PMO
          </div>
          {!isCompact && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">
                Director General (PMO)
              </div>
              <div className="truncate text-[10px] text-[#AFC7AD]">
                Cabinet Secretariat Oversight
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:flex flex-shrink-0 flex-col border-r border-[#174D3A] transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
          <div
            className="fixed inset-0 bg-[#20352B]/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col shadow-xl">
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 z-20 rounded-md p-1.5 text-[#AFC7AD] hover:bg-[#285C45] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
};
