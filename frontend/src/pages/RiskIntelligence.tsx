import React, { useState, useEffect } from 'react';
import {
  Flame,
  AlertTriangle,
  RefreshCw,
  ArrowUpRight,
} from 'lucide-react';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ZAxis,
  Cell,
} from 'recharts';
import { fetchProjects, fetchDashboardSummary, fetchVulnerabilityAssessments } from '../services/api';
import { Project, DashboardSummary, VulnerabilityAssessmentSummaryItem } from '../types';
import { RiskBadge } from '../components/common/RiskBadge';

interface RiskIntelligenceProps {
  onSelectProject: (projectId: string) => void;
  onNavigateToVulnerability?: () => void;
}

export const RiskIntelligence: React.FC<RiskIntelligenceProps> = ({
  onSelectProject,
  onNavigateToVulnerability,
}) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentAssessments, setRecentAssessments] = useState<VulnerabilityAssessmentSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [projRes, sumRes] = await Promise.all([
        fetchProjects({ limit: 100, sort_by: 'current_risk_score', sort_order: 'desc' }),
        fetchDashboardSummary(),
      ]);
      setProjects(projRes.items);
      setSummary(sumRes);
      try {
        const vulnRes = await fetchVulnerabilityAssessments({ limit: 4 });
        setRecentAssessments(vulnRes.items);
      } catch {
        setRecentAssessments([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading || !summary) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex items-center gap-3 text-[#236348]">
          <RefreshCw className="h-5 w-5 animate-spin" />
          <span className="text-sm font-medium">Computing portfolio risk intelligence...</span>
        </div>
      </div>
    );
  }

  const scatterData = projects.map((p) => ({
    x: p.current_physical_progress,
    y: p.predicted_delay_days,
    z: p.current_risk_score,
    name: p.project_name,
    code: p.project_code,
    level: p.current_risk_level,
    id: p.id,
  }));

  const topDistressed = projects.filter((p) => p.current_risk_score >= 50.0).slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#20352B] flex items-center gap-2">
            <Flame className="h-5 w-5 text-[#C2621A]" />
            <span>Risk Intelligence & Vulnerability Matrix</span>
          </h2>
          <p className="text-xs text-[#718276] mt-0.5">
            Multi-dimensional risk scoring, schedule slippage correlation, and sector exposure
          </p>
        </div>

        <button onClick={loadData} className="btn-secondary">
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Analysis</span>
        </button>
      </div>

      {/* High-Risk Project Priority Ranking */}
      <div className="paimana-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#20352B] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#B91C1C]" />
              <span>Priority Distressed Infrastructure Watchlist (Score ≥ 50)</span>
            </h3>
            <p className="text-xs text-[#718276]">
              Schemes exhibiting velocity collapse or financial divergence requiring immediate PMC intervention
            </p>
          </div>
          <span className="text-xs font-mono text-[#B91C1C] bg-red-50 px-2.5 py-0.5 rounded border border-red-200 font-semibold">
            {topDistressed.length} Projects in Danger Band
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {topDistressed.map((p) => (
            <div
              key={p.id}
              onClick={() => onSelectProject(p.id)}
              className="cursor-pointer rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-4 hover:border-[#236348] hover:bg-white transition-colors group space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#236348]">{p.project_code}</span>
                <RiskBadge level={p.current_risk_level} score={p.current_risk_score} size="sm" />
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#20352B] line-clamp-1 group-hover:text-[#174D3A]">
                  {p.project_name}
                </h4>
                <div className="text-[11px] text-[#718276] mt-0.5">{p.sector} | {p.region}</div>
              </div>

              <div className="pt-2 border-t border-[#E2E8DE] grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-[#718276] uppercase">Physical</span>
                  <div className="font-mono font-bold text-[#20352B]">{p.current_physical_progress.toFixed(0)}%</div>
                </div>
                <div>
                  <span className="text-[10px] text-[#718276] uppercase">Est. Delay</span>
                  <div className="font-mono font-bold text-[#C2621A]">+{p.predicted_delay_days}d</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Scatter Matrix & Sector Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 paimana-card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[#20352B]">Physical Progress vs. Predicted Delay Days</h3>
            <p className="text-xs text-[#718276]">Bubble color represents risk severity across active portfolio</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8DE" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Physical Progress"
                  unit="%"
                  stroke="#718276"
                  fontSize={11}
                  domain={[0, 100]}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Predicted Delay"
                  unit=" days"
                  stroke="#718276"
                  fontSize={11}
                />
                <ZAxis type="number" dataKey="z" range={[60, 200]} name="Risk Score" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="rounded-lg border border-[#E2E8DE] bg-white p-2.5 text-xs text-[#20352B] shadow-elevated">
                          <div className="font-bold text-[#236348] font-mono">{d.code}</div>
                          <div className="font-semibold text-[#20352B] mt-0.5">{d.name}</div>
                          <div className="mt-1">Physical Progress: <span className="font-mono font-bold">{d.x}%</span></div>
                          <div>Predicted Delay: <span className="font-mono text-[#C2621A] font-bold">{d.y} days</span></div>
                          <div>Risk Score: <span className="font-mono text-[#B91C1C] font-bold">{d.z.toFixed(1)}/100</span></div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Scatter
                  name="Projects"
                  data={scatterData}
                  onClick={(entry) => onSelectProject(entry.id)}
                  cursor="pointer"
                >
                  {scatterData.map((entry, index) => {
                    let color = '#236348';
                    if (entry.level === 'MODERATE') color = '#D97706';
                    else if (entry.level === 'HIGH') color = '#C2621A';
                    else if (entry.level === 'CRITICAL') color = '#B91C1C';
                    return <Cell key={`cell-${index}`} fill={color} />;
                  })}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="paimana-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#20352B] mb-1">Sector Vulnerability Breakdown</h3>
            <p className="text-xs text-[#718276] mb-4">Average composite risk score by sector</p>

            <div className="space-y-3">
              {summary.sector_breakdown.map((sec) => (
                <div key={sec.sector} className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#20352B]">{sec.sector}</span>
                    <span
                      className={`text-xs font-mono font-bold ${
                        sec.avg_risk_score >= 60
                          ? 'text-[#B91C1C]'
                          : sec.avg_risk_score >= 40
                          ? 'text-[#D97706]'
                          : 'text-[#236348]'
                      }`}
                    >
                      {sec.avg_risk_score.toFixed(1)}/100
                    </span>
                  </div>

                  <div className="w-full bg-[#E8EFE5] h-1.5 rounded-full overflow-hidden mt-2">
                    <div
                      className={`h-full rounded-full ${
                        sec.avg_risk_score >= 60
                          ? 'bg-[#B91C1C]'
                          : sec.avg_risk_score >= 40
                          ? 'bg-[#D97706]'
                          : 'bg-[#236348]'
                      }`}
                      style={{ width: `${sec.avg_risk_score}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center text-[11px] text-[#718276] mt-1.5">
                    <span>{sec.count} schemes | ₹ {sec.approved_budget.toLocaleString()} Cr</span>
                    <span className="text-[#C2621A] font-medium">{sec.high_risk_count} high risk</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Standalone Vulnerability Assessments Integration */}
      {recentAssessments.length > 0 && (
        <div className="paimana-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#20352B]">Recent Project Vulnerability Assessments</h3>
              <p className="text-xs text-[#718276]">
                Standalone and linked project diagnostics submitted via the Vulnerability Assessment module
              </p>
            </div>
            {onNavigateToVulnerability && (
              <button
                onClick={onNavigateToVulnerability}
                className="flex items-center gap-1 text-xs font-semibold text-[#236348] hover:text-[#174D3A]"
              >
                <span>Open Module</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentAssessments.map((va) => (
              <div key={va.id} className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-[#236348]">{va.assessment_code}</span>
                  <RiskBadge level={va.vulnerability_category} score={va.overall_score} size="sm" />
                </div>
                <div className="text-xs font-semibold text-[#20352B] line-clamp-1">{va.project_name}</div>
                <div className="text-[11px] text-[#718276]">
                  {va.project_sector} • {va.project_stage}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
