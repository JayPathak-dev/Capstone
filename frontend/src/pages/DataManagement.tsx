import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  RefreshCw,
  FileCheck,
  XCircle,
} from 'lucide-react';
import { previewCsv, commitCsv } from '../services/api';

export const DataManagement: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (selectedFile: File) => {
    if (!selectedFile.name.endsWith('.csv')) {
      setError('Please select a valid CSV file (.csv)');
      return;
    }
    setFile(selectedFile);
    setError(null);
    setCommitResult(null);
    setLoading(true);

    try {
      const data = await previewCsv(selectedFile);
      setPreview(data);
    } catch (err: any) {
      setError(err.message || 'Failed to parse CSV file');
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!file) return;
    setCommitting(true);
    try {
      const res = await commitCsv(file);
      setCommitResult(res);
      setPreview(null);
      setFile(null);
    } catch (err: any) {
      setError('Import transaction failed: ' + err.message);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#20352B] flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#236348]" />
            <span>Data Ingestion & Schema Validation Studio</span>
          </h2>
          <p className="text-xs text-[#718276] mt-0.5">
            Import monthly monitoring updates, validate data integrity, and update risk pipelines
          </p>
        </div>

        <a
          href="/api/v1/data/sample-csv"
          download="paimana_projects_template.csv"
          className="btn-secondary"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download Sample Template CSV</span>
        </a>
      </div>

      {/* Upload Drag & Drop Area */}
      <div className="paimana-card border-2 border-dashed border-[#AFC7AD] hover:border-[#236348] p-8 text-center transition-colors">
        <Upload className="mx-auto h-10 w-10 text-[#236348] mb-3" />
        <h3 className="text-sm font-bold text-[#20352B]">Upload Infrastructure Progress Records (CSV)</h3>
        <p className="text-xs text-[#718276] mt-1 max-w-md mx-auto">
          Files are automatically checked for date logic, budget constraints, duplicate keys, and schema compatibility before committing.
        </p>

        <label className="btn-primary mt-4 cursor-pointer">
          <input
            type="file"
            accept=".csv"
            onChange={(e) => e.target.files?.[0] && handleFileChange(e.target.files[0])}
            className="hidden"
          />
          <span>Select CSV Document</span>
        </label>
        {file && <div className="mt-2 text-xs font-mono text-[#236348] font-semibold">{file.name}</div>}
      </div>

      {loading && (
        <div className="flex items-center justify-center p-8 text-[#236348] gap-2 text-xs font-semibold">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Validating schema fields, row constraints, and date sequences...</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-[#B91C1C] flex items-center gap-2">
          <XCircle className="h-5 w-5 text-[#B91C1C] flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {commitResult && (
        <div className="rounded-lg border border-[#AFC7AD] bg-[#E8EFE5] p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#174D3A] font-bold text-sm">
            <CheckCircle2 className="h-5 w-5 text-[#236348]" />
            <span>Import Transaction Completed Successfully</span>
          </div>
          <p className="text-xs text-[#20352B]">{commitResult.message}</p>
          <div className="text-xs font-mono text-[#236348] font-semibold">
            Imported: {commitResult.imported_count} projects | Skipped: {commitResult.skipped_count}
          </div>
        </div>
      )}

      {preview && (
        <div className="paimana-card p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E2E8DE] pb-4">
            <div>
              <h3 className="text-sm font-bold text-[#20352B] flex items-center gap-2">
                <FileCheck className="h-4 w-4 text-[#236348]" />
                <span>Pre-Commit Validation Report</span>
              </h3>
              <p className="text-xs text-[#718276]">
                Dry-run results: {preview.valid_rows} valid records, {preview.invalid_rows} invalid rows
              </p>
            </div>

            <button
              onClick={handleCommit}
              disabled={!preview.can_commit || committing}
              className="btn-primary"
            >
              {committing && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>{preview.can_commit ? 'Commit to Database' : 'Resolve Errors to Commit'}</span>
            </button>
          </div>

          {preview.errors.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#B91C1C] uppercase tracking-wider">
                Integrity Violations & Warnings ({preview.errors.length})
              </h4>
              <div className="rounded-lg border border-[#E2E8DE] overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8DE] bg-[#E8EFE5] text-[#20352B]">
                    <tr>
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Column</th>
                      <th className="py-2 px-3">Value</th>
                      <th className="py-2 px-3">Violation Message</th>
                      <th className="py-2 px-3">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8DE]">
                    {preview.errors.map((err: any, idx: number) => (
                      <tr key={idx} className="hover:bg-[#F8F8F2]">
                        <td className="py-2 px-3 font-mono text-[#718276]">{err.row}</td>
                        <td className="py-2 px-3 font-mono text-[#236348] font-semibold">{err.column}</td>
                        <td className="py-2 px-3 text-[#20352B] font-mono">{String(err.value)}</td>
                        <td className="py-2 px-3 text-[#20352B]">{err.message}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              err.severity === 'ERROR'
                                ? 'bg-red-50 text-[#B91C1C] border-red-200'
                                : 'bg-amber-50 text-[#D97706] border-amber-200'
                            }`}
                          >
                            {err.severity}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#20352B] uppercase tracking-wider">
              Data Sample (First {preview.preview_data.length} Rows)
            </h4>
            <div className="rounded-lg border border-[#E2E8DE] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8DE] bg-[#E8EFE5] text-[#20352B]">
                  <tr>
                    {preview.columns_detected.map((col: string) => (
                      <th key={col} className="py-2.5 px-3 font-mono whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8DE] font-mono">
                  {preview.preview_data.map((row: any, rIdx: number) => (
                    <tr key={rIdx} className="hover:bg-[#F8F8F2]">
                      {preview.columns_detected.map((col: string) => (
                        <td key={col} className="py-2 px-3 text-[#20352B] whitespace-nowrap">
                          {row[col] || '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
