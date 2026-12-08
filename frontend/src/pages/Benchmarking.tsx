import React, { useState, useEffect } from 'react';
import { Scale, RefreshCw } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { fetchBenchmarking, fetchProjects } from '../services/api';
import { BenchmarkingData, Project } from '../types';
import { RiskBadge } from '../components/common/RiskBadge';

interface BenchmarkingProps {
  initialProjectId?: string;
  onSelectProject: (projectId: string) => void;
}

export const Benchmarking: React.FC<BenchmarkingProps> = ({
  initialProjectId,
  onSelectProject,
}) => {
  const [projectList, setProjectList] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [benchData, setBenchData] = useState<BenchmarkingData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const res = await fetchProjects({ limit: 50 });
        setProjectList(res.items);
        if (initialProjectId) {
          setSelectedId(initialProjectId);
        } else if (res.items.length > 0) {
          setSelectedId(res.items[0].id);
        }
      } catch (err) {
        console.error(err);
      }
    };
    init();
  }, [initialProjectId]);

  useEffect(() => {
    if (!selectedId) return;
    const runBench = async () => {
      setLoading(true);
      try {
        const data = await fetchBenchmarking(selectedId, 5);
        setBenchData(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    runBench();
  }, [selectedId]);

  const target = benchData?.target_project;

  const comparisonChartData = target && benchData ? [
    {
      metric: 'Physical Progress (%)',
      Target: target.physical_progress,
      CohortAverage: benchData.cohort_avg_progress,
    },
    {
      metric: 'Financial Burn (%)',
      Target: target.financial_progress,
      CohortAverage: benchData.cohort_avg_budget > 0 ? Math.min(100, (target.actual_expenditure / target.approved_budget) * 100) : 0,
    },
    {
      metric: 'Risk Score / 100',
      Target: target.risk_score,
      CohortAverage: benchData.cohort_avg_risk_score,
    },
  ] : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#20352B] flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#236348]" />
            <span>Similar-Project Peer Benchmarking</span>
          </h2>
          <p className="text-xs text-[#718276] mt-0.5">
            Empirical multi-dimensional comparison against historical schemes in same sector and budget tier
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="bench-select" className="text-xs text-[#718276] font-semibold whitespace-nowrap">
            Select Scheme:
          </label>
          <select
            id="bench-select"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="input-base max-w-xs py-1.5"
          >
            {projectList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} — {p.project_name.slice(0, 30)}...
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading || !benchData || !target ? (
        <div className="flex h-96 items-center justify-center">
          <div className="flex items-center gap-3 text-[#236348]">
            <RefreshCw className="h-5 w-5 animate-spin" />
            <span className="text-sm font-medium">Calculating multi-factor peer distances...</span>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="paimana-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#174D3A] bg-[#E8EFE5] px-2 py-0.5 rounded border border-[#AFC7AD]">
                    {target.project_code}
                  </span>
                  <RiskBadge level={target.risk_level} score={target.risk_score} size="sm" />
                </div>
                <h3 className="text-base font-bold text-[#20352B] mt-1.5">{target.project_name}</h3>
                <div className="text-xs text-[#718276] mt-0.5">
                  {target.sector} | {target.region} Region | Sanction: ₹ {target.approved_budget.toLocaleString()} Cr
                </div>
              </div>

              <div className="sm:text-right">
                <span className="text-[11px] text-[#718276] uppercase font-semibold">Benchmark Cohort</span>
                <div className="text-sm font-bold text-[#236348] font-mono">
                  {benchData.cohort_count} Comparable Projects
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-3 border-t border-[#E2E8DE] text-xs">
              <div>
                <span className="text-[#718276]">Physical Delivery</span>
                <div className="font-mono font-bold text-[#20352B] text-base mt-0.5">
                  {target.physical_progress.toFixed(1)}%
                </div>
                <div className="text-[11px] text-[#718276]">
                  Cohort Average: {benchData.cohort_avg_progress.toFixed(1)}%
                </div>
              </div>

              <div>
                <span className="text-[#718276]">Risk Vulnerability Score</span>
                <div className="font-mono font-bold text-[#20352B] text-base mt-0.5">
                  {target.risk_score.toFixed(1)}/100
                </div>
                <div className="text-[11px] text-[#718276]">
                  Cohort Average: {benchData.cohort_avg_risk_score.toFixed(1)}/100
                </div>
              </div>

              <div>
                <span className="text-[#718276]">Estimated Delay Days</span>
                <div className="font-mono font-bold text-[#C2621A] text-base mt-0.5">
                  +{target.predicted_delay_days} Days
                </div>
                <div className="text-[11px] text-[#718276]">
                  Cohort Average: +{benchData.cohort_avg_delay_days.toFixed(0)} Days
                </div>
              </div>

              <div>
                <span className="text-[#718276]">Cohort Overrun Frequency</span>
                <div className="font-mono font-bold text-[#B91C1C] text-base mt-0.5">
                  {(benchData.cohort_cost_overrun_rate * 100).toFixed(0)}%
                </div>
                <div className="text-[11px] text-[#718276]">Historic peers over budget</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="paimana-card p-5">
              <h4 className="text-sm font-bold text-[#20352B] mb-1">Target Scheme vs. Peer Cohort</h4>
              <p className="text-xs text-[#718276] mb-4">Normalized variance comparison</p>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonChartData} margin={{ top: 10, right: 10, left: -10, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8DE" />
                    <XAxis dataKey="metric" stroke="#718276" fontSize={11} />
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
                    <Legend />
                    <Bar dataKey="Target" name="Selected Scheme" fill="#236348" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="CohortAverage" name="Cohort Average" fill="#AFC7AD" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="paimana-card p-5 space-y-3">
              <div>
                <h4 className="text-sm font-bold text-[#20352B]">Closest Comparable Infrastructure Peers</h4>
                <p className="text-xs text-[#718276]">Ranked by multi-dimensional similarity score</p>
              </div>

              <div className="space-y-2.5 overflow-y-auto max-h-72 pr-1">
                {benchData.similar_projects.map((peer) => (
                  <div
                    key={peer.project_id}
                    onClick={() => onSelectProject(peer.project_id)}
                    className="cursor-pointer rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3 hover:border-[#236348] hover:bg-white transition-colors group space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#236348]">
                          {peer.project_code}
                        </span>
                        <RiskBadge level={peer.risk_level} score={peer.risk_score} size="sm" />
                      </div>
                      <span className="font-mono text-xs font-bold text-[#174D3A] bg-[#E8EFE5] px-2 py-0.5 rounded border border-[#AFC7AD]">
                        {(peer.similarity_score * 100).toFixed(0)}% Match
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-[#20352B] line-clamp-1 group-hover:text-[#174D3A]">
                      {peer.project_name}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#718276] pt-1 border-t border-[#E2E8DE]">
                      <span>Physical: {peer.physical_progress.toFixed(0)}%</span>
                      <span>Budget: ₹ {peer.approved_budget.toLocaleString()} Cr</span>
                      <span>Delay: +{peer.predicted_delay_days}d</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
