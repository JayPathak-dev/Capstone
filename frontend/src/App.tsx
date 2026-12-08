import React, { useState, useEffect } from 'react';
import { Navbar } from './components/layout/Navbar';
import { Sidebar, TabType } from './components/layout/Sidebar';
import { Overview } from './pages/Overview';
import { ProjectExplorer } from './pages/ProjectExplorer';
import { ProjectDetail } from './pages/ProjectDetail';
import { RiskIntelligence } from './pages/RiskIntelligence';
import { EarlyWarnings } from './pages/EarlyWarnings';
import { Benchmarking } from './pages/Benchmarking';
import { AIAssistant } from './pages/AIAssistant';
import { DataManagement } from './pages/DataManagement';
import { ModelPerformance } from './pages/ModelPerformance';
import { ProjectVulnerabilityAssessment } from './pages/ProjectVulnerabilityAssessment';
import { Settings } from './pages/Settings';
import { fetchAlerts } from './services/api';

const PAGE_TITLES: Record<TabType, string> = {
  overview: 'Portfolio Command Center',
  projects: 'Projects Directory',
  vulnerability: 'Project Vulnerability Assessment',
  risk: 'Risk Intelligence',
  alerts: 'Early Warnings',
  benchmarking: 'Peer Benchmarking',
  assistant: 'AI Assistant',
  data: 'Data Management',
  models: 'Model Performance',
  settings: 'Platform Settings',
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [benchmarkProjectId, setBenchmarkProjectId] = useState<string | undefined>(undefined);
  const [alertCount, setAlertCount] = useState<number>(0);
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('paimana_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const loadAlertCount = async () => {
    try {
      const res = await fetchAlerts({ status: 'NEW', limit: 1 });
      setAlertCount(res.total);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    loadAlertCount();
    const interval = setInterval(loadAlertCount, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleToggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('paimana_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleGlobalSearch = (val: string) => {
    setGlobalSearch(val);
    if (val.trim() && activeTab !== 'projects') {
      setSelectedProjectId(null);
      setActiveTab('projects');
    }
  };

  const handleSelectProject = (projectId: string) => {
    setSelectedProjectId(projectId);
  };

  const handleBackToProjects = () => {
    setSelectedProjectId(null);
  };

  const handleBenchmarkFromProject = (projectId: string) => {
    setSelectedProjectId(null);
    setBenchmarkProjectId(projectId);
    setActiveTab('benchmarking');
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8F8F2] text-[#20352B]">
      <Sidebar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setSelectedProjectId(null);
        }}
        alertCount={alertCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleCollapse}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <Navbar
          activeTitle={selectedProjectId ? 'Project Dossier' : PAGE_TITLES[activeTab]}
          searchValue={globalSearch}
          onSearchChange={handleGlobalSearch}
          unreadAlertCount={alertCount}
          onAlertClick={() => {
            setSelectedProjectId(null);
            setActiveTab('alerts');
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 overflow-y-auto bg-[#F8F8F2] p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">
            {selectedProjectId ? (
              <ProjectDetail
                projectId={selectedProjectId}
                onBack={handleBackToProjects}
                onBenchmark={handleBenchmarkFromProject}
              />
            ) : (
              <>
                {activeTab === 'overview' && (
                  <Overview
                    onSelectProject={handleSelectProject}
                    onNavigateToAlerts={() => setActiveTab('alerts')}
                    onNavigateToProjects={() => setActiveTab('projects')}
                  />
                )}
                {activeTab === 'projects' && (
                  <ProjectExplorer
                    onSelectProject={handleSelectProject}
                    initialSearch={globalSearch}
                  />
                )}
                {activeTab === 'vulnerability' && <ProjectVulnerabilityAssessment />}
                {activeTab === 'risk' && (
                  <RiskIntelligence
                    onSelectProject={handleSelectProject}
                    onNavigateToVulnerability={() => setActiveTab('vulnerability')}
                  />
                )}
                {activeTab === 'alerts' && (
                  <EarlyWarnings onSelectProject={handleSelectProject} />
                )}
                {activeTab === 'benchmarking' && (
                  <Benchmarking
                    initialProjectId={benchmarkProjectId}
                    onSelectProject={handleSelectProject}
                  />
                )}
                {activeTab === 'assistant' && (
                  <AIAssistant onSelectProject={handleSelectProject} />
                )}
                {activeTab === 'data' && <DataManagement />}
                {activeTab === 'models' && <ModelPerformance />}
                {activeTab === 'settings' && (
                  <Settings
                    sidebarCollapsed={sidebarCollapsed}
                    onToggleSidebar={handleToggleCollapse}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default App;
