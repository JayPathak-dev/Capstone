import React, { useEffect, useState } from 'react';
import { Settings as SettingsIcon, ShieldCheck, CheckCircle2, RefreshCw, Sliders } from 'lucide-react';
import { AuthSession } from '../types';
import {
  fetchHealth,
  fetchModelStatus,
  getStoredAuthSession,
  issueAuthSession,
} from '../services/api';

interface SettingsProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  sidebarCollapsed,
  onToggleSidebar,
}) => {
  const [session, setSession] = useState<AuthSession | null>(getStoredAuthSession());
  const [health, setHealth] = useState<any>(null);
  const [modelStatus, setModelStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [defaultStage, setDefaultStage] = useState<string>(() => {
    try {
      return localStorage.getItem('paimana_default_stage') || 'Ongoing';
    } catch {
      return 'Ongoing';
    }
  });

  useEffect(() => {
    const loadInfo = async () => {
      setLoading(true);
      try {
        const [h, m] = await Promise.all([fetchHealth(), fetchModelStatus()]);
        setHealth(h);
        setModelStatus(m);
      } catch {
        // ignore offline
      } finally {
        setLoading(false);
      }
    };
    loadInfo();
  }, []);

  const handleRoleChange = async (role: AuthSession['role']) => {
    try {
      const fresh = await issueAuthSession({
        username: role === 'AUDITOR' ? 'cag_auditor' : 'dg_pmo',
        role,
        full_name: role === 'AUDITOR' ? 'Portfolio Auditor (Read-Only)' : 'Director General (PMO)',
        department: role === 'AUDITOR' ? 'Audit & Oversight Cell' : 'Cabinet Secretariat Oversight',
      });
      setSession(fresh);
      setSavedNotice(`Active official role updated to ${role}.`);
      setTimeout(() => setSavedNotice(null), 3000);
    } catch {
      // ignore
    }
  };

  const handleStageChange = (stage: string) => {
    setDefaultStage(stage);
    try {
      localStorage.setItem('paimana_default_stage', stage);
      setSavedNotice(`Default assessment stage set to '${stage}'.`);
      setTimeout(() => setSavedNotice(null), 3000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#20352B] flex items-center gap-2">
          <SettingsIcon className="h-5 w-5 text-[#236348]" />
          <span>Platform & Governance Settings</span>
        </h2>
        <p className="text-xs text-[#718276] mt-0.5">
          Manage official session roles, workspace preferences, and risk calibration governance
        </p>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#AFC7AD] bg-[#E8EFE5] px-4 py-2.5 text-xs font-medium text-[#174D3A]">
          <CheckCircle2 className="h-4 w-4 text-[#236348]" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Session & Access Control */}
        <div className="paimana-card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E2E8DE] pb-3">
            <ShieldCheck className="h-4 w-4 text-[#236348]" />
            <h3 className="text-sm font-bold text-[#20352B]">Authorization & Official Session</h3>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="settings-role" className="block font-semibold text-[#20352B] mb-1">
                Active Governance Role
              </label>
              <select
                id="settings-role"
                value={session?.role || 'GOVERNMENT_OFFICIAL'}
                onChange={(e) => handleRoleChange(e.target.value as AuthSession['role'])}
                className="input-base"
              >
                <option value="GOVERNMENT_OFFICIAL">Government Official (Full Assess & Read)</option>
                <option value="PROJECT_MANAGER">Project Manager (Full Assess & Read)</option>
                <option value="ADMIN">System Admin (Full Access)</option>
                <option value="AUDITOR">Auditor (Read-Only Oversight)</option>
              </select>
              <p className="mt-1 text-[11px] text-[#718276]">
                Controls bearer-token permissions on the Vulnerability Assessment & Re-assessment APIs.
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-[#718276]">Authenticated Identity:</span>
                <span className="font-semibold text-[#20352B]">{session?.full_name || 'Director General (PMO)'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#718276]">Department:</span>
                <span className="font-medium text-[#20352B]">{session?.department || 'Cabinet Secretariat Oversight'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Preferences */}
        <div className="paimana-card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E2E8DE] pb-3">
            <Sliders className="h-4 w-4 text-[#236348]" />
            <h3 className="text-sm font-bold text-[#20352B]">Workspace & Assessment Preferences</h3>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-[#20352B]">Compact Desktop Navigation Rail</div>
                <div className="text-[11px] text-[#718276]">
                  Collapse left sidebar labels to icon-only navigation on desktop screens
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleSidebar}
                className="btn-secondary"
              >
                {sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              </button>
            </div>

            <div className="border-t border-[#E2E8DE] pt-3">
              <label htmlFor="default-stage" className="block font-semibold text-[#20352B] mb-1">
                Default Project Stage in Vulnerability Wizard
              </label>
              <select
                id="default-stage"
                value={defaultStage}
                onChange={(e) => handleStageChange(e.target.value)}
                className="input-base"
              >
                <option value="Proposed">Proposed</option>
                <option value="Planning">Planning</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Near Completion">Near Completion</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* System Health & Risk Threshold Governance */}
      <div className="paimana-card p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E8DE] pb-3">
          <h3 className="text-sm font-bold text-[#20352B]">System Diagnostics & Provisional Risk Thresholds</h3>
          {loading && <RefreshCw className="h-4 w-4 animate-spin text-[#236348]" />}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3.5">
            <div className="text-[10px] font-semibold uppercase text-[#718276]">API & Database Status</div>
            <div className="mt-1 font-bold text-[#236348]">
              {health?.status === 'healthy' ? 'Healthy & Connected' : 'Checking...'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#718276]">
              Environment: {health?.environment || 'development'}
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3.5">
            <div className="text-[10px] font-semibold uppercase text-[#718276]">Active ML Engine</div>
            <div className="mt-1 font-mono font-bold text-[#20352B]">
              {modelStatus?.active_engine || 'GradientBoostingEnsemble'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#718276]">
              Fallback Enabled: {health?.fallback_enabled ? 'Yes' : 'No'}
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3.5">
            <div className="text-[10px] font-semibold uppercase text-[#718276]">Severity Band Policy</div>
            <div className="mt-1 font-mono font-semibold text-[#20352B]">
              0-29 Low • 30-49 Mod • 50-74 High • 75-100 Crit
            </div>
            <div className="mt-0.5 text-[11px] text-[#718276]">
              Early warning alert trigger ≥ 50.0
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
