import React, { useState, useEffect } from 'react';
import {
  Search,
  Download,
  ArrowUpDown,
  ChevronRight,
  RefreshCw,
  FolderGit2,
} from 'lucide-react';
import { fetchProjects } from '../services/api';
import { Project } from '../types';
import { RiskBadge } from '../components/common/RiskBadge';

interface ProjectExplorerProps {
  onSelectProject: (projectId: string) => void;
  initialSearch?: string;
}

export const ProjectExplorer: React.FC<ProjectExplorerProps> = ({
  onSelectProject,
  initialSearch = '',
}) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(initialSearch);
  const [sector, setSector] = useState('ALL');
  const [region] = useState('ALL');
  const [riskLevel, setRiskLevel] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('current_risk_score');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  useEffect(() => {
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);

  const loadProjects = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchProjects({
        skip: (page - 1) * pageSize,
        limit: pageSize,
        search: search.trim() || undefined,
        sector,
        region,
        risk_level: riskLevel,
        status,
        sort_by: sortBy,
        sort_order: sortOrder,
      });
      setProjects(res.items);
      setTotal(res.total);
    } catch (err: any) {
      setError(err.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, [search, sector, region, riskLevel, status, sortBy, sortOrder, page]);

  const toggleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('desc');
    }
    setPage(1);
  };

  const exportToCsv = () => {
    if (!projects.length) return;
    const headers = [
      'Project Code',
      'Project Name',
      'Sector',
      'Region',
      'Agency',
      'Approved Budget (Cr)',
      'Actual Expenditure (Cr)',
      'Physical Progress (%)',
      'Risk Score',
      'Risk Level',
      'Predicted Delay Days',
      'Status',
    ];

    const rows = projects.map((p) => [
      p.project_code,
      `"${p.project_name.replace(/"/g, '""')}"`,
      p.sector,
      p.region,
      p.implementing_agency,
      p.approved_budget,
      p.actual_expenditure,
      p.current_physical_progress,
      p.current_risk_score,
      p.current_risk_level,
      p.predicted_delay_days,
      p.project_status,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `paimana_projects_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#20352B]">
            Project Explorer
          </h2>
          <p className="text-xs text-[#718276] mt-0.5">
            Monitor, filter, and drill down into sanctioned infrastructure schemes ({total} records)
          </p>
        </div>

        <button onClick={exportToCsv} className="btn-secondary">
          <Download className="h-3.5 w-3.5" />
          <span>Export Filtered CSV</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="paimana-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#718276]" aria-hidden="true" />
            <input
              type="text"
              placeholder="Search by code, title, agency..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input-base py-1.5 pl-9 pr-4"
            />
          </div>

          <select
            aria-label="Filter by sector"
            value={sector}
            onChange={(e) => {
              setSector(e.target.value);
              setPage(1);
            }}
            className="input-base py-1.5"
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
            aria-label="Filter by risk level"
            value={riskLevel}
            onChange={(e) => {
              setRiskLevel(e.target.value);
              setPage(1);
            }}
            className="input-base py-1.5"
          >
            <option value="ALL">All Risk Levels</option>
            <option value="CRITICAL">Critical Risk (75-100)</option>
            <option value="HIGH">High Risk (50-74)</option>
            <option value="MODERATE">Moderate Risk (30-49)</option>
            <option value="LOW">Low Risk (0-29)</option>
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="input-base py-1.5"
          >
            <option value="ALL">All Statuses</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DELAYED">Delayed</option>
            <option value="COMPLETED">Completed</option>
            <option value="STALLED">Stalled</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Projects Table */}
      <div className="paimana-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8DE] bg-[#E8EFE5] text-[#20352B]">
              <tr>
                <th className="py-3 px-4 font-semibold">Project Identifier</th>
                <th className="py-3 px-4 font-semibold">Sector & Region</th>
                <th
                  className="py-3 px-4 font-semibold cursor-pointer hover:text-[#236348]"
                  onClick={() => toggleSort('approved_budget')}
                >
                  <div className="flex items-center gap-1">
                    <span>Budget & Spend</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-4 font-semibold cursor-pointer hover:text-[#236348]"
                  onClick={() => toggleSort('current_physical_progress')}
                >
                  <div className="flex items-center gap-1">
                    <span>Physical Progress</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-4 font-semibold cursor-pointer hover:text-[#236348]"
                  onClick={() => toggleSort('predicted_delay_days')}
                >
                  <div className="flex items-center gap-1">
                    <span>Predicted Delay</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-4 font-semibold cursor-pointer hover:text-[#236348]"
                  onClick={() => toggleSort('current_risk_score')}
                >
                  <div className="flex items-center gap-1">
                    <span>Risk Level</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8DE]">
              {loading && projects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#718276]">
                    <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#236348] mb-2" />
                    <span>Loading projects...</span>
                  </td>
                </tr>
              ) : projects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#718276]">
                    <FolderGit2 className="mx-auto h-8 w-8 text-[#AFC7AD] mb-2" />
                    <span className="font-semibold text-[#20352B]">No projects match your filter criteria</span>
                    <p className="text-xs text-[#718276] mt-1">Try resetting the search keyword or sector filters.</p>
                  </td>
                </tr>
              ) : (
                projects.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => onSelectProject(p.id)}
                    className="cursor-pointer hover:bg-[#F8F8F2] transition-colors group"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-mono text-[11px] font-bold text-[#236348]">
                        {p.project_code}
                      </div>
                      <div className="font-semibold text-[#20352B] line-clamp-1 max-w-xs group-hover:text-[#174D3A]">
                        {p.project_name}
                      </div>
                      <div className="text-[11px] text-[#718276]">{p.implementing_agency}</div>
                    </td>

                    <td className="py-3.5 px-4 text-[#20352B]">
                      <div className="font-medium">{p.sector}</div>
                      <div className="text-[11px] text-[#718276]">{p.region} Region</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-mono font-semibold text-[#20352B]">
                        ₹ {p.actual_expenditure.toLocaleString()} Cr
                      </div>
                      <div className="text-[11px] text-[#718276]">
                        of ₹ {p.approved_budget.toLocaleString()} Cr ({p.current_financial_progress.toFixed(0)}%)
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#20352B] w-9">
                          {p.current_physical_progress.toFixed(0)}%
                        </span>
                        <div className="w-20 bg-[#E8EFE5] h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-[#236348] h-full rounded-full transition-all"
                            style={{ width: `${Math.min(100, p.current_physical_progress)}%` }}
                          />
                        </div>
                      </div>
                      {p.current_financial_progress > p.current_physical_progress + 15 && (
                        <div className="text-[10px] font-medium text-[#B91C1C] mt-0.5">
                          Burn {(p.current_financial_progress - p.current_physical_progress).toFixed(0)}% ahead
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {p.predicted_delay_days > 0 ? (
                        <span className="font-mono font-semibold text-[#C2621A]">
                          +{p.predicted_delay_days} days
                        </span>
                      ) : (
                        <span className="text-[#236348] font-semibold">On Schedule</span>
                      )}
                      <div className="text-[11px] text-[#718276]">Target: {p.expected_completion_date}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <RiskBadge level={p.current_risk_level} score={p.current_risk_score} size="sm" />
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProject(p.id);
                        }}
                        className="btn-outline px-2.5 py-1 text-[11px]"
                      >
                        <span>Dossier</span>
                        <ChevronRight className="h-3 w-3 text-[#718276]" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#E2E8DE] px-4 py-3 bg-[#F8F8F2] text-xs text-[#718276]">
          <div>
            Showing {total === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total} schemes
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="btn-outline px-2.5 py-1"
            >
              Previous
            </button>
            <span className="px-2 font-mono text-[#20352B] font-semibold">
              Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            <button
              disabled={page * pageSize >= total}
              onClick={() => setPage(page + 1)}
              className="btn-outline px-2.5 py-1"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
