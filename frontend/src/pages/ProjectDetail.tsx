import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  Calendar,
  Building2,
  MapPin,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { fetchProjectDetails, fetchProjectRisk, triggerProjectPrediction, updateAlertStatus } from '../services/api';
import { RiskDetail, Alert } from '../types';
import { RiskBadge } from '../components/common/RiskBadge';

interface ProjectDetailProps {
  projectId: string;
  onBack: () => void;
  onBenchmark?: (projectId: string) => void;
}

export const ProjectDetail: React.FC<ProjectDetailProps> = ({
  projectId,
  onBack,
  onBenchmark,
}) => {
  const [project, setProject] = useState<any>(null);
  const [risk, setRisk] = useState<RiskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [repredicting, setRepredicting] = useState(false);
  const [activeTab, setActiveTab] = useState<'risk' | 'milestones' | 'updates' | 'alerts'>('risk');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [projData, riskData] = await Promise.all([
        fetchProjectDetails(projectId),
        fetchProjectRisk(projectId),
      ]);
      setProject(projData);
      setRisk(riskData);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [projectId]);

  const handleRepredict = async () => {
    setRepredicting(true);
    try {
      const newRisk = await triggerProjectPrediction(projectId);
      setRisk(newRisk);
      const updatedProj = await fetchProjectDetails(projectId);
      setProject(updatedProj);
      setActionSuccess('Prediction updated in real-time using current monitoring data.');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      alert('Failed to re-run prediction: ' + err.message);
    } finally {
      setRepredicting(false);
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    try {
      await updateAlertStatus(alertId, 'RESOLVED', 'Acknowledged and addressed by Project Officer.');
      const updatedProj = await fetchProjectDetails(projectId);
      setProject(updatedProj);
    } catch (err: any) {
      alert('Error updating alert: ' + err.message);
    }
  };

  if (loading || !project || !risk) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex items-center gap-3 text-[#236348]">
          <RefreshCw className="h-5 w-5 animate-spin" />
          <span className="text-sm font-medium">Loading project dossier and risk model...</span>
        </div>
      </div>
    );
  }

  const costVariance = risk.forecast_final_cost - project.approved_budget;
  const isOverrun = costVariance > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Back to projects"
            className="btn-outline h-9 w-9 p-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#236348] bg-[#E8EFE5] px-2 py-0.5 rounded border border-[#AFC7AD]">
                {project.project_code}
              </span>
              <RiskBadge level={risk.risk_level} score={risk.risk_score} size="md" />
              <span className="rounded bg-white text-[#718276] text-xs px-2 py-0.5 border border-[#E2E8DE] font-medium">
                {project.project_status}
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-[#20352B] mt-1">
              {project.project_name}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {onBenchmark && (
            <button onClick={() => onBenchmark(project.id)} className="btn-secondary">
              <span>Benchmark with Peers</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}

          <button onClick={handleRepredict} disabled={repredicting} className="btn-primary">
            <RefreshCw className={`h-3.5 w-3.5 ${repredicting ? 'animate-spin' : ''}`} />
            <span>{repredicting ? 'Evaluating ML...' : 'Re-Run Prediction'}</span>
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="rounded-lg border border-[#AFC7AD] bg-[#E8EFE5] p-3 text-xs text-[#174D3A] flex items-center gap-2 font-medium">
          <CheckCircle2 className="h-4 w-4 text-[#236348]" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Meta Specs Grid */}
      <div className="paimana-card p-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-[#718276]">Implementing Agency</span>
          <div className="font-semibold text-[#20352B] mt-0.5 flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-[#236348]" />
            <span>{project.implementing_agency}</span>
          </div>
          <div className="text-[11px] text-[#718276] mt-0.5">{project.department}</div>
        </div>

        <div>
          <span className="text-[#718276]">Sector & Geographic Zone</span>
          <div className="font-semibold text-[#20352B] mt-0.5 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#236348]" />
            <span>{project.sector}</span>
          </div>
          <div className="text-[11px] text-[#718276] mt-0.5">{project.region} Region</div>
        </div>

        <div>
          <span className="text-[#718276]">Planned Start & End</span>
          <div className="font-semibold text-[#20352B] mt-0.5 flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-[#236348]" />
            <span>{project.planned_start_date}</span>
          </div>
          <div className="text-[11px] text-[#718276] mt-0.5">Target: {project.expected_completion_date}</div>
        </div>

        <div>
          <span className="text-[#718276]">Model Engine Version</span>
          <div className="font-semibold text-[#236348] mt-0.5 font-mono">
            {risk.model_version}
          </div>
          <div className="text-[11px] text-[#718276]">
            {risk.is_fallback ? 'Calibrated Heuristic Fallback' : 'Active Gradient Boosting Pipeline'}
          </div>
        </div>
      </div>

      {/* Key Metric Highlights Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="paimana-card p-4">
          <div className="text-[11px] font-semibold uppercase text-[#718276]">Sanctioned Outlay</div>
          <div className="mt-2 text-2xl font-bold font-mono text-[#20352B]">
            ₹ {project.approved_budget.toLocaleString()} Cr
          </div>
          {project.revised_budget && (
            <div className="mt-1 text-xs font-medium text-[#D97706]">
              Revised: ₹ {project.revised_budget.toLocaleString()} Cr
            </div>
          )}
        </div>

        <div className="paimana-card p-4">
          <div className="text-[11px] font-semibold uppercase text-[#718276]">Actual Expenditure</div>
          <div className="mt-2 text-2xl font-bold font-mono text-[#236348]">
            ₹ {project.actual_expenditure.toLocaleString()} Cr
          </div>
          <div className="mt-1 text-xs text-[#718276]">
            {project.current_financial_progress.toFixed(1)}% of sanction disbursed
          </div>
        </div>

        <div className="paimana-card p-4">
          <div className="text-[11px] font-semibold uppercase text-[#718276]">Forecast Final Cost</div>
          <div className={`mt-2 text-2xl font-bold font-mono ${isOverrun ? 'text-[#B91C1C]' : 'text-[#236348]'}`}>
            ₹ {risk.forecast_final_cost.toLocaleString()} Cr
          </div>
          <div className="mt-1 text-xs font-medium">
            {isOverrun ? (
              <span className="text-[#B91C1C]">+₹ {costVariance.toLocaleString()} Cr Overrun</span>
            ) : (
              <span className="text-[#236348]">Within Sanction</span>
            )}
          </div>
        </div>

        <div className="paimana-card p-4">
          <div className="text-[11px] font-semibold uppercase text-[#718276]">Predicted Delay</div>
          <div
            className={`mt-2 text-2xl font-bold font-mono ${
              risk.predicted_delay_days > 60 ? 'text-[#C2621A]' : 'text-[#20352B]'
            }`}
          >
            {risk.predicted_delay_days > 0 ? `+${risk.predicted_delay_days} Days` : 'On Time'}
          </div>
          <div className="mt-1 text-xs text-[#718276]">
            Probability of delay: {(risk.delay_probability * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap border-b border-[#E2E8DE] text-xs font-medium bg-white rounded-t-lg px-2">
        {[
          { id: 'risk' as const, label: 'Predictive Risk & Explainability (XAI)' },
          { id: 'milestones' as const, label: `Milestones Tracker (${project.milestones?.length || 0})` },
          { id: 'updates' as const, label: `Monthly Updates History (${project.progress_updates?.length || 0})` },
          { id: 'alerts' as const, label: `Active Warnings (${project.alerts?.length || 0})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`py-3 px-4 border-b-2 font-semibold transition-colors ${
              activeTab === tab.id
                ? 'border-[#236348] text-[#236348]'
                : 'border-transparent text-[#718276] hover:text-[#20352B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Risk & Explainability */}
      {activeTab === 'risk' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="paimana-card p-5">
            <h3 className="text-sm font-bold text-[#20352B] mb-1">Composite Risk Scoring</h3>
            <p className="text-xs text-[#718276] mb-4">
              Calibrated 0-100 index combining cost risk, schedule slippage, physical-financial gap, and milestone bottlenecks.
            </p>

            <div className="flex items-center justify-center p-6 bg-[#F8F8F2] rounded-lg border border-[#E2E8DE] mb-4">
              <div className="text-center">
                <div className="text-4xl font-extrabold font-mono text-[#20352B]">
                  {risk.risk_score.toFixed(1)}
                </div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#718276] mt-1">
                  Index Score / 100
                </div>
                <div className="mt-2.5">
                  <RiskBadge level={risk.risk_level} size="lg" />
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#E2E8DE]">
                <span className="text-[#718276]">Cost Overrun Probability:</span>
                <span className="font-mono font-bold text-[#20352B]">
                  {(risk.cost_overrun_probability * 100).toFixed(0)}%
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E2E8DE]">
                <span className="text-[#718276]">Schedule Delay Probability:</span>
                <span className="font-mono font-bold text-[#20352B]">
                  {(risk.delay_probability * 100).toFixed(0)}%
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E2E8DE]">
                <span className="text-[#718276]">Physical Execution Rate:</span>
                <span className="font-mono font-bold text-[#236348]">
                  {project.current_physical_progress.toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#718276]">Financial Burn Rate:</span>
                <span className="font-mono font-bold text-[#C2621A]">
                  {project.current_financial_progress.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 paimana-card p-5">
            <div className="mb-4">
              <h3 className="text-sm font-bold text-[#20352B] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#236348]" />
                <span>Explainable Risk Drivers (XAI)</span>
              </h3>
              <p className="text-xs text-[#718276]">
                Feature attributions identifying root causes behind the {risk.risk_score.toFixed(1)} risk score
              </p>
            </div>

            <div className="space-y-3">
              {risk.explanation.top_factors.map((factor, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#20352B]">{factor.factor}</span>
                    <span className="font-mono text-xs font-semibold text-[#C2621A] bg-orange-50 px-2 py-0.5 rounded border border-orange-200">
                      {factor.impact}
                    </span>
                  </div>
                  <p className="text-xs text-[#718276] leading-relaxed">{factor.description}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-lg border border-[#AFC7AD] bg-[#E8EFE5] p-4">
              <h4 className="text-xs font-bold text-[#174D3A] uppercase tracking-wider mb-2">
                Prescriptive Corrective Actions
              </h4>
              <ul className="space-y-1.5 text-xs text-[#20352B] list-disc list-inside">
                {risk.explanation.recommended_actions.map((act, i) => (
                  <li key={i}>{act}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Milestones Tracker */}
      {activeTab === 'milestones' && (
        <div className="paimana-card overflow-hidden">
          <div className="p-4 border-b border-[#E2E8DE] bg-[#E8EFE5]">
            <h3 className="text-sm font-bold text-[#20352B]">Work Breakdown Structure (WBS) Milestones</h3>
            <p className="text-xs text-[#718276]">Contractual deliverables on the project critical path</p>
          </div>
          <div className="divide-y divide-[#E2E8DE]">
            {project.milestones?.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#718276]">No milestones recorded.</div>
            ) : (
              project.milestones.map((m: any, idx: number) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8EFE5] text-xs font-bold text-[#174D3A] border border-[#AFC7AD] flex-shrink-0 mt-0.5">
                      {idx + 1}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#20352B]">{m.milestone_name}</div>
                      <div className="text-[11px] text-[#718276] mt-0.5">
                        Target Date: <span className="font-mono text-[#20352B]">{m.planned_date}</span>
                        {m.actual_date && (
                          <span> | Completed: <span className="font-mono text-[#236348]">{m.actual_date}</span></span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-28 text-right">
                      <div className="font-mono text-xs font-semibold text-[#20352B]">
                        {m.completion_percentage.toFixed(0)}%
                      </div>
                      <div className="w-full bg-[#E8EFE5] h-1.5 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full ${
                            m.status === 'COMPLETED' ? 'bg-[#236348]' : m.status === 'DELAYED' ? 'bg-[#B91C1C]' : 'bg-[#3B7A75]'
                          }`}
                          style={{ width: `${m.completion_percentage}%` }}
                        />
                      </div>
                    </div>

                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-medium border ${
                        m.status === 'COMPLETED'
                          ? 'bg-[#E8EFE5] text-[#174D3A] border-[#AFC7AD]'
                          : m.status === 'DELAYED'
                          ? 'bg-red-50 text-[#B91C1C] border-red-200'
                          : 'bg-[#F8F8F2] text-[#718276] border-[#E2E8DE]'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Monthly Progress Updates */}
      {activeTab === 'updates' && (
        <div className="paimana-card overflow-hidden">
          <div className="p-4 border-b border-[#E2E8DE] bg-[#E8EFE5]">
            <h3 className="text-sm font-bold text-[#20352B]">Periodic Progress Logs</h3>
            <p className="text-xs text-[#718276]">Monthly inspection vouchers and ground-truth measurements</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8DE] bg-[#F8F8F2] text-[#718276]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Reporting Date</th>
                  <th className="py-3 px-4 font-semibold">Planned Progress</th>
                  <th className="py-3 px-4 font-semibold">Actual Progress</th>
                  <th className="py-3 px-4 font-semibold">Cumulative Spend</th>
                  <th className="py-3 px-4 font-semibold">Reported Field Bottlenecks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8DE]">
                {project.progress_updates?.map((u: any) => (
                  <tr key={u.id} className="hover:bg-[#F8F8F2]">
                    <td className="py-3 px-4 font-mono font-semibold text-[#236348]">{u.reporting_date}</td>
                    <td className="py-3 px-4 font-mono text-[#718276]">{u.planned_progress.toFixed(1)}%</td>
                    <td className="py-3 px-4 font-mono text-[#20352B] font-semibold">{u.actual_progress.toFixed(1)}%</td>
                    <td className="py-3 px-4 font-mono text-[#20352B]">₹ {u.cumulative_expenditure.toLocaleString()} Cr</td>
                    <td className="py-3 px-4 text-[#718276]">
                      {u.reported_issues ? (
                        <span className="text-[#C2621A] font-medium">{u.reported_issues}</span>
                      ) : (
                        <span>Routine progress; no escalation.</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Project Early Warnings */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          {project.alerts?.length === 0 ? (
            <div className="paimana-card p-8 text-center text-xs text-[#718276]">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#236348] mb-2" />
              <span className="font-semibold text-[#20352B]">No active early warnings for this project</span>
              <p className="mt-1">Variance parameters are operating within safe contract boundaries.</p>
            </div>
          ) : (
            project.alerts.map((a: Alert) => (
              <div key={a.id} className="paimana-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <RiskBadge level={a.severity} size="sm" />
                    <span className="text-xs font-mono text-[#718276]">[{a.alert_type}]</span>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-medium border ${
                      a.status === 'RESOLVED'
                        ? 'bg-[#E8EFE5] text-[#174D3A] border-[#AFC7AD]'
                        : a.status === 'ACKNOWLEDGED'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-[#B91C1C] border-red-200'
                    }`}
                  >
                    {a.status}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-[#20352B]">{a.title}</h4>
                  <p className="text-xs text-[#718276] mt-1">{a.description}</p>
                </div>

                <div className="rounded-lg bg-[#F8F8F2] p-3 border border-[#E2E8DE] text-xs">
                  <span className="font-semibold text-[#236348] uppercase text-[10px] tracking-wider block mb-1">
                    Mandated Remedy
                  </span>
                  <p className="text-[#20352B]">{a.recommended_action}</p>
                </div>

                {a.status !== 'RESOLVED' && (
                  <div className="flex justify-end pt-2">
                    <button onClick={() => handleResolveAlert(a.id)} className="btn-primary py-1.5">
                      Mark as Resolved
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
