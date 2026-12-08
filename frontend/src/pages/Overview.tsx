import React, { useState, useEffect } from 'react';
import {
  FolderGit2,
  AlertTriangle,
  Clock,
  IndianRupee,
  ArrowUpRight,
  RefreshCw,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { fetchDashboardSummary } from '../services/api';
import { DashboardSummary } from '../types';
import { StatCard } from '../components/common/StatCard';
import { RiskBadge } from '../components/common/RiskBadge';

const RISK_COLORS = {
  low: '#236348',
  moderate: '#D97706',
  high: '#C2621A',
  critical: '#B91C1C',
};

interface OverviewProps {
  onSelectProject?: (projectId: string) => void;
  onNavigateToAlerts?: () => void;
  onNavigateToProjects?: () => void;
}

export const Overview: React.FC<OverviewProps> = ({
  onNavigateToAlerts,
  onNavigateToProjects,
}) => {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [selectedRegion, setSelectedRegion] = useState<string>('ALL');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const summary = await fetchDashboardSummary(selectedSector, selectedRegion);
      setData(summary);
    } catch (err: any) {
      setError(err.message || 'Failed to load executive summary');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedSector, selectedRegion]);

  if (loading && !data) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex items-center gap-3 text-[#236348]">
          <RefreshCw className="h-5 w-5 animate-spin" />
          <span className="text-sm font-medium">Loading PAIMANA Intelligence Engine...</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="paimana-card border-red-200 bg-red-50/70 p-8 text-center text-[#B91C1C]">
        <AlertTriangle className="mx-auto h-10 w-10 text-[#B91C1C] mb-3" />
        <h3 className="text-base font-bold text-[#20352B]">Failed to Connect to Backend Engine</h3>
        <p className="mt-1 text-xs text-[#718276]">{error || 'Make sure the FastAPI server is running on port 8000.'}</p>
        <button onClick={loadData} className="btn-primary mt-4">
          Retry Connection
        </button>
      </div>
    );
  }

  const pieData = [
    { name: 'Low Risk (0-29)', value: data.risk_distribution.low, color: RISK_COLORS.low },
    { name: 'Moderate (30-49)', value: data.risk_distribution.moderate, color: RISK_COLORS.moderate },
    { name: 'High (50-74)', value: data.risk_distribution.high, color: RISK_COLORS.high },
    { name: 'Critical (75-100)', value: data.risk_distribution.critical, color: RISK_COLORS.critical },
  ];

  const sectorChartData = data.sector_breakdown.map((s) => ({
    name: s.sector.length > 15 ? s.sector.slice(0, 14) + '...' : s.sector,
    approved: Math.round(s.approved_budget),
    spent: Math.round(s.actual_expenditure),
  }));

  return (
    <div className="space-y-6">
      {/* Top Filter and Headline Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#20352B]">
            Portfolio Command & Early Warning Center
          </h2>
          <p className="text-xs text-[#718276] mt-0.5">
            Real-time monitoring across {data.total_projects} active infrastructure schemes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by sector"
            value={selectedSector}
            onChange={(e) => setSelectedSector(e.target.value)}
            className="input-base w-auto py-1.5"
          >
            <option value="ALL">All Sectors</option>
            <option value="Roads & Highways">Roads & Highways</option>
            <option value="Railways">Railways</option>
            <option value="Urban Mass Transit">Urban Mass Transit</option>
            <option value="Power & Renewable Energy">Power & Renewable Energy</option>
            <option value="Water & Sanitation">Water & Sanitation</option>
            <option value="Ports & Shipping">Ports & Shipping</option>
          </select>

          <select
            aria-label="Filter by region"
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="input-base w-auto py-1.5"
          >
            <option value="ALL">All Regions</option>
            <option value="Northern">Northern</option>
            <option value="Western">Western</option>
            <option value="Southern">Southern</option>
            <option value="Eastern">Eastern</option>
            <option value="Central">Central</option>
            <option value="North-Eastern">North-Eastern</option>
          </select>

          <button onClick={loadData} className="btn-secondary">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Monitored Projects"
          value={data.total_projects}
          subValue={`Avg ${data.average_physical_progress.toFixed(1)}% physical`}
          icon={FolderGit2}
          variant="teal"
        />
        <StatCard
          title="Elevated Risk Watchlist"
          value={data.high_critical_risk_projects}
          subValue={`${((data.high_critical_risk_projects / Math.max(1, data.total_projects)) * 100).toFixed(0)}% of portfolio`}
          icon={AlertTriangle}
          variant={data.high_critical_risk_projects > 5 ? 'danger' : 'warning'}
          change={`${data.high_critical_risk_projects} flagged`}
          isPositive={false}
        />
        <StatCard
          title="Predicted Cost Overruns"
          value={data.predicted_cost_overrun_projects}
          subValue={`Net Variance: ₹ ${(data.net_cost_variance / 1000).toFixed(1)}k Cr`}
          icon={IndianRupee}
          variant="warning"
        />
        <StatCard
          title="Forecast Schedule Slippage"
          value={data.predicted_delay_projects}
          subValue="Projects delay >30d"
          icon={Clock}
          variant="danger"
        />
      </div>

      {/* Secondary Financial KPI Strip */}
      <div className="paimana-card p-5 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div>
          <div className="text-[11px] text-[#718276] font-semibold uppercase tracking-wider">Approved Capital Outlay</div>
          <div className="text-lg font-bold font-mono text-[#20352B] mt-1">
            ₹ {data.total_approved_budget.toLocaleString('en-IN', { maximumFractionDigits: 1 })} Cr
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#718276] font-semibold uppercase tracking-wider">Cumulative Expenditure</div>
          <div className="text-lg font-bold font-mono text-[#236348] mt-1">
            ₹ {data.total_actual_expenditure.toLocaleString('en-IN', { maximumFractionDigits: 1 })} Cr
          </div>
          <div className="text-[11px] text-[#718276]">
            {((data.total_actual_expenditure / Math.max(1, data.total_approved_budget)) * 100).toFixed(1)}% burn rate
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#718276] font-semibold uppercase tracking-wider">Forecast Final Cost</div>
          <div className="text-lg font-bold font-mono text-[#C2621A] mt-1">
            ₹ {data.total_forecast_final_cost.toLocaleString('en-IN', { maximumFractionDigits: 1 })} Cr
          </div>
          <div className="text-[11px] text-[#C2621A] font-medium">
            +₹ {Math.max(0, data.net_cost_variance).toLocaleString('en-IN', { maximumFractionDigits: 1 })} Cr overrun
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#718276] font-semibold uppercase tracking-wider">Physical vs Financial Gap</div>
          <div
            className={`text-lg font-bold font-mono mt-1 ${
              data.average_financial_progress > data.average_physical_progress
                ? 'text-[#B91C1C]'
                : 'text-[#236348]'
            }`}
          >
            {(data.average_financial_progress - data.average_physical_progress).toFixed(1)}% pts
          </div>
          <div className="text-[11px] text-[#718276]">
            {data.average_financial_progress > data.average_physical_progress
              ? 'Financial burn outpaces works'
              : 'Expenditure aligned'}
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 paimana-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#20352B]">Sector Outlay vs. Cumulative Expenditure</h3>
              <p className="text-xs text-[#718276]">Capital comparison in ₹ Crores</p>
            </div>
            <button
              onClick={onNavigateToProjects}
              className="flex items-center gap-1 text-xs text-[#236348] hover:text-[#174D3A] font-semibold"
            >
              <span>Explore Projects</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectorChartData} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8DE" />
                <XAxis dataKey="name" stroke="#718276" fontSize={11} angle={-15} textAnchor="end" />
                <YAxis stroke="#718276" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8DE',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#20352B',
                  }}
                />
                <Bar dataKey="approved" name="Sanctioned Outlay (₹ Cr)" fill="#236348" radius={[4, 4, 0, 0]} />
                <Bar dataKey="spent" name="Actual Expenditure (₹ Cr)" fill="#AFC7AD" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="paimana-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#20352B]">Portfolio Risk Classification</h3>
            <p className="text-xs text-[#718276]">Calibrated multi-factor risk index</p>
          </div>
          <div className="h-56 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8DE',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#20352B',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#E2E8DE]">
            {pieData.map((p) => (
              <div key={p.name} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                <span className="text-[#718276]">{p.name.split(' ')[0]}:</span>
                <span className="font-bold text-[#20352B] font-mono">{p.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Trends & Priority Alerts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 paimana-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#20352B]">Monthly Execution Trajectory</h3>
              <p className="text-xs text-[#718276]">Average planned vs actual physical delivery %</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-[#20352B]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#236348]" /> Planned Progress %
              </span>
              <span className="flex items-center gap-1.5 text-[#20352B]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3B7A75]" /> Actual Progress %
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.monthly_trends} margin={{ top: 10, right: 10, left: -10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8DE" />
                <XAxis dataKey="month" stroke="#718276" fontSize={11} />
                <YAxis stroke="#718276" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8DE',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#20352B',
                  }}
                />
                <Line type="monotone" dataKey="planned_progress" name="Planned %" stroke="#236348" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="actual_progress" name="Actual %" stroke="#3B7A75" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="paimana-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#20352B]">Active Early Warnings</h3>
              <p className="text-xs text-[#718276]">Triggered by ML and divergence rules</p>
            </div>
            <button
              onClick={onNavigateToAlerts}
              className="text-xs text-[#236348] hover:text-[#174D3A] font-semibold"
            >
              View All ({data.recent_alerts.length})
            </button>
          </div>

          <div className="space-y-2.5 overflow-y-auto max-h-72 pr-1">
            {data.recent_alerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3 hover:border-[#AFC7AD] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[#236348] font-bold">{alert.project_code}</span>
                  <RiskBadge level={alert.severity} size="sm" />
                </div>
                <div className="text-xs font-semibold text-[#20352B] mt-1 line-clamp-1">{alert.title}</div>
                <div className="text-[11px] text-[#718276] mt-0.5 line-clamp-2">{alert.description}</div>
              </div>
            ))}
          </div>

          <button onClick={onNavigateToAlerts} className="btn-secondary w-full mt-3 py-2">
            Review & Acknowledge Warnings
          </button>
        </div>
      </div>
    </div>
  );
};
