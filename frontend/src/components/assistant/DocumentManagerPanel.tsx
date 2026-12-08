import React, { useState } from 'react';
import {
  FileText,
  Upload,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Loader2,
} from 'lucide-react';
import { Project, RagDocument } from '../../types';
import {
  deleteAssistantDocument,
  reindexAssistantDocument,
  uploadAssistantDocument,
} from '../../services/api';

interface DocumentManagerPanelProps {
  documents: RagDocument[];
  projects: Project[];
  loading: boolean;
  onRefresh: () => void;
}

const DOC_TYPES = [
  'DPR',
  'Feasibility Report',
  'Progress Report',
  'Inspection Report',
  'Environmental Clearance',
  'Land Acquisition Report',
  'Tender Document',
  'Contractor Report',
  'Meeting Minutes',
  'Government Guideline',
  'General',
];

export const DocumentManagerPanel: React.FC<DocumentManagerPanelProps> = ({
  documents,
  projects,
  loading,
  onRefresh,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('DPR');
  const [projectId, setProjectId] = useState('');
  const [accessLevel, setAccessLevel] = useState('PUBLIC_PORTFOLIO');
  const [uploading, setUploading] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    setFeedback(null);
    try {
      const res = await uploadAssistantDocument({
        file: selectedFile,
        documentType: docType,
        projectId: projectId || undefined,
        accessLevel,
      });
      setSelectedFile(null);
      if (res.indexing_status === 'OCR_REQUIRED') {
        setFeedback({
          type: 'err',
          msg: `${res.filename}: ${res.error_message || 'Scanned PDF requires OCR before indexing.'}`,
        });
      } else if (res.indexing_status === 'FAILED') {
        setFeedback({
          type: 'err',
          msg: `${res.filename}: Indexing failed (${res.error_message}).`,
        });
      } else {
        setFeedback({
          type: 'ok',
          msg: `Indexed '${res.filename}' into ${res.chunk_count} vector chunks.`,
        });
      }
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err.message || 'Upload failed' });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: RagDocument) => {
    setBusyDocId(doc.id);
    setFeedback(null);
    try {
      await deleteAssistantDocument(doc.id);
      setFeedback({ type: 'ok', msg: `Deleted '${doc.filename}' and purged vector entries.` });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err.message || 'Delete failed' });
    } finally {
      setBusyDocId(null);
    }
  };

  const handleReindex = async (doc: RagDocument) => {
    setBusyDocId(doc.id);
    setFeedback(null);
    try {
      const updated = await reindexAssistantDocument(doc.id);
      setFeedback({
        type: updated.indexing_status === 'INDEXED' ? 'ok' : 'err',
        msg:
          updated.indexing_status === 'INDEXED'
            ? `Re-indexed '${updated.filename}' (${updated.chunk_count} chunks).`
            : `Re-index status: ${updated.indexing_status} (${updated.error_message || ''})`,
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err.message || 'Re-index failed' });
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <div className="border-b border-[#E2E8DE] bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-[#20352B] flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-[#236348]" />
            <span>Project Document Knowledge Base (PDF, DOCX, TXT)</span>
          </h4>
          <p className="text-[11px] text-[#718276]">
            Uploaded documents are chunked locally, embedded via SentenceTransformers, and stored in persistent FAISS.
          </p>
        </div>
        <button type="button" onClick={onRefresh} className="btn-outline py-1 text-[11px]">
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="grid grid-cols-1 md:grid-cols-12 gap-2.5 rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-[10px] font-semibold uppercase text-[#718276] mb-1">
            Document File (.pdf, .docx, .txt)
          </label>
          <input
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="block w-full text-[11px] text-[#20352B] file:mr-2 file:rounded file:border-0 file:bg-[#E8EFE5] file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-[#174D3A]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[10px] font-semibold uppercase text-[#718276] mb-1">
            Document Type
          </label>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="input-base py-1.5"
          >
            {DOC_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[10px] font-semibold uppercase text-[#718276] mb-1">
            Project Scope
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="input-base py-1.5"
          >
            <option value="">Portfolio-Wide / General</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} — {p.project_name.slice(0, 24)}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[10px] font-semibold uppercase text-[#718276] mb-1">
            Access Level
          </label>
          <select
            value={accessLevel}
            onChange={(e) => setAccessLevel(e.target.value)}
            className="input-base py-1.5"
          >
            <option value="PUBLIC_PORTFOLIO">Portfolio</option>
            <option value="PROJECT_RESTRICTED">Project Restricted</option>
            <option value="OFFICIAL_ONLY">Official Only</option>
          </select>
        </div>

        <div className="md:col-span-1">
          <button
            type="submit"
            disabled={!selectedFile || uploading}
            className="btn-primary w-full py-1.5"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          </button>
        </div>
      </form>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            feedback.type === 'ok'
              ? 'border-[#AFC7AD] bg-[#E8EFE5] text-[#174D3A]'
              : 'border-red-200 bg-red-50 text-[#B91C1C]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Documents List */}
      {documents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#AFC7AD] bg-[#F8F8F2] p-4 text-center text-xs text-[#718276]">
          No documents uploaded yet. Upload a DPR, inspection report, or clearance document above.
        </div>
      ) : (
        <div className="max-h-48 overflow-y-auto rounded-lg border border-[#E2E8DE]">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-[#E2E8DE] bg-[#E8EFE5] text-[#20352B]">
              <tr>
                <th className="px-3 py-2 font-semibold">Document</th>
                <th className="px-3 py-2 font-semibold">Type & Access</th>
                <th className="px-3 py-2 font-semibold">Status & Chunks</th>
                <th className="px-3 py-2 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8DE]">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-[#F8F8F2]">
                  <td className="px-3 py-2">
                    <div className="font-semibold text-[#20352B]">{doc.filename}</div>
                    {doc.error_message && (
                      <div className="text-[10px] text-[#B91C1C] mt-0.5">{doc.error_message}</div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-[#718276]">
                    <div>{doc.document_type}</div>
                    <span className="inline-flex items-center gap-1 text-[10px]">
                      <Lock className="h-2.5 w-2.5" />
                      {doc.access_level}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        doc.indexing_status === 'INDEXED'
                          ? 'bg-[#E8EFE5] text-[#174D3A] border-[#AFC7AD]'
                          : doc.indexing_status === 'OCR_REQUIRED'
                          ? 'bg-amber-50 text-[#D97706] border-amber-200'
                          : 'bg-red-50 text-[#B91C1C] border-red-200'
                      }`}
                    >
                      {doc.indexing_status}
                    </span>
                    <span className="ml-2 text-[#718276]">{doc.chunk_count} chunks</span>
                  </td>
                  <td className="px-3 py-2 text-right space-x-1.5">
                    <button
                      type="button"
                      disabled={busyDocId === doc.id}
                      onClick={() => handleReindex(doc)}
                      title="Re-index document"
                      className="btn-outline px-2 py-1 text-[10px]"
                    >
                      <RefreshCw className={`h-3 w-3 ${busyDocId === doc.id ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      disabled={busyDocId === doc.id}
                      onClick={() => handleDelete(doc)}
                      title="Delete document"
                      className="btn-outline px-2 py-1 text-[10px] hover:border-red-300 hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
