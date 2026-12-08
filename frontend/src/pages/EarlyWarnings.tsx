import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Filter,
  RefreshCw,
  Check,
} from 'lucide-react';
import { fetchAlerts, updateAlertStatus } from '../services/api';
import { Alert } from '../types';
import { RiskBadge } from '../components/common/RiskBadge';

interface EarlyWarningsProps {
  onSelectProject: (projectId: string) => void;
}

export const EarlyWarnings: React.FC<EarlyWarningsProps> = ({ onSelectProject }) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [severity, setSeverity] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await fetchAlerts({
        limit: 100,
        severity,
        status,
      });
      setAlerts(res.items);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [severity, status]);

  const handleAcknowledge = async (alertId: string) => {
    try {
      await updateAlertStatus(alertId, 'ACKNOWLEDGED', 'Notified responsible field engineer.');
      loadAlerts();
    } catch (err: any) {
      alert('Failed to acknowledge alert: ' + err.message);
    }
  };

  const handleResolve = async (alertId: string) => {
    try {
      await updateAlertStatus(
        alertId,
        'RESOLVED',
        resolutionNotes.trim() || 'Corrective action implemented and verified on site.'
      );
      setResolvingId(null);
      setResolutionNotes('');
      loadAlerts();
    } catch (err: any) {
      alert('Failed to resolve alert: ' + err.message);
    }
  };

  const critCount = alerts.filter((a) => a.severity === 'CRITICAL').length;
  const highCount = alerts.filter((a) => a.severity === 'HIGH').length;
  const newCount = alerts.filter((a) => a.status === 'NEW').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#20352B] flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[#D97706]" />
            <span>Early Warning & Anomaly Center</span>
          </h2>
          <p className="text-xs text-[#718276] mt-0.5">
            Automated alerts triggered by budget burn discrepancies, schedule slippage, and milestone breaches
          </p>
        </div>

        <button onClick={loadAlerts} className="btn-secondary">
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Stat Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="paimana-card border-red-200 p-4">
          <div className="text-[11px] font-semibold text-[#B91C1C] uppercase">Critical Severity</div>
          <div className="text-2xl font-bold font-mono text-[#B91C1C] mt-1">{critCount} Alerts</div>
          <div className="text-[11px] text-[#718276] mt-0.5">Requiring Secretary / PMO intervention</div>
        </div>

        <div className="paimana-card border-orange-200 p-4">
          <div className="text-[11px] font-semibold text-[#C2621A] uppercase">High Severity</div>
          <div className="text-2xl font-bold font-mono text-[#C2621A] mt-1">{highCount} Alerts</div>
          <div className="text-[11px] text-[#718276] mt-0.5">Requiring contractor cure notices</div>
        </div>

        <div className="paimana-card border-[#AFC7AD] bg-[#E8EFE5]/40 p-4">
          <div className="text-[11px] font-semibold text-[#174D3A] uppercase">Pending Acknowledgments</div>
          <div className="text-2xl font-bold font-mono text-[#236348] mt-1">{newCount} Unread</div>
          <div className="text-[11px] text-[#718276] mt-0.5">Awaiting Project Officer review</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="paimana-card p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs text-[#718276] font-semibold mr-2">
          <Filter className="h-3.5 w-3.5 text-[#236348]" />
          <span>Filters:</span>
        </div>

        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="input-base w-auto py-1.5"
        >
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
        </select>

        <select
          aria-label="Filter by alert status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="input-base w-auto py-1.5"
        >
          <option value="ALL">All Statuses</option>
          <option value="NEW">New (Unreviewed)</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {/* Alerts List */}
      <div className="space-y-4">
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <RefreshCw className="h-6 w-6 animate-spin text-[#236348]" />
          </div>
        ) : alerts.length === 0 ? (
          <div className="paimana-card p-12 text-center text-xs text-[#718276]">
            <CheckCircle2 className="mx-auto h-8 w-8 text-[#236348] mb-2" />
            <span className="font-semibold text-[#20352B]">No active early warnings matching filters</span>
            <p className="mt-1">All monitored parameters are running within nominal boundaries.</p>
          </div>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className="paimana-card p-5 space-y-3 hover:border-[#AFC7AD] transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <RiskBadge level={alert.severity} size="sm" />
                  <span className="font-mono text-xs font-bold text-[#236348]">
                    {alert.project_code}
                  </span>
                  <span className="text-xs text-[#718276]">• {alert.sector}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-mono font-semibold uppercase border ${
                      alert.status === 'RESOLVED'
                        ? 'bg-[#E8EFE5] text-[#174D3A] border-[#AFC7AD]'
                        : alert.status === 'ACKNOWLEDGED'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-[#B91C1C] border-red-200'
                    }`}
                  >
                    {alert.status}
                  </span>
                  <span className="text-[11px] text-[#718276]">
                    {alert.created_at ? new Date(alert.created_at).toLocaleDateString() : 'Active'}
                  </span>
                </div>
              </div>

              <div>
                <h3
                  onClick={() => alert.project_id && onSelectProject(alert.project_id)}
                  className="text-sm font-bold text-[#20352B] hover:text-[#236348] cursor-pointer transition-colors"
                >
                  {alert.title}
                </h3>
                <p className="text-xs text-[#718276] mt-1 leading-relaxed">{alert.description}</p>
              </div>

              <div className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3.5 text-xs">
                <div className="flex items-center gap-1.5 text-[#236348] font-bold text-[11px] uppercase tracking-wider mb-1">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Mandated Operational Next Step</span>
                </div>
                <p className="text-[#20352B]">{alert.recommended_action}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8DE]">
                <button
                  onClick={() => alert.project_id && onSelectProject(alert.project_id)}
                  className="text-xs text-[#236348] hover:text-[#174D3A] font-semibold"
                >
                  View Project Dossier →
                </button>

                <div className="flex items-center gap-2">
                  {alert.status === 'NEW' && (
                    <button
                      onClick={() => handleAcknowledge(alert.id)}
                      className="btn-outline py-1.5"
                    >
                      <Check className="h-3 w-3 text-[#D97706]" />
                      <span>Acknowledge</span>
                    </button>
                  )}

                  {alert.status !== 'RESOLVED' && (
                    <>
                      {resolvingId === alert.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            placeholder="Add resolution remarks..."
                            value={resolutionNotes}
                            onChange={(e) => setResolutionNotes(e.target.value)}
                            className="input-base w-48 py-1"
                          />
                          <button onClick={() => handleResolve(alert.id)} className="btn-primary py-1">
                            Save
                          </button>
                          <button onClick={() => setResolvingId(null)} className="btn-outline py-1">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setResolvingId(alert.id);
                            setResolutionNotes('');
                          }}
                          className="btn-primary py-1.5"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Resolve Warning</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
