import {
  DashboardSummary,
  Project,
  Alert,
  RiskDetail,
  BenchmarkingData,
  ChatResponse,
  AssistantStatus,
  ConversationSummary,
  ConversationDetail,
  RagDocument,
  AuthSession,
  VulnerabilityAssessmentInput,
  VulnerabilityAssessmentResponse,
  VulnerabilityAssessmentSummaryItem,
  ProjectAssessmentHistoryResponse,
} from '../types';

const API_BASE = '/api/v1';

export async function fetchHealth(): Promise<any> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error('Failed to fetch system health');
  return res.json();
}

export async function fetchDashboardSummary(
  sector?: string,
  region?: string
): Promise<DashboardSummary> {
  const params = new URLSearchParams();
  if (sector && sector !== 'ALL') params.append('sector', sector);
  if (region && region !== 'ALL') params.append('region', region);

  const res = await fetch(`${API_BASE}/dashboard/summary?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch dashboard summary');
  return res.json();
}

export async function fetchProjects(params: {
  skip?: number;
  limit?: number;
  search?: string;
  sector?: string;
  region?: string;
  risk_level?: string;
  status?: string;
  sort_by?: string;
  sort_order?: string;
}): Promise<{ total: number; page: number; page_size: number; items: Project[] }> {
  const query = new URLSearchParams();
  if (params.skip !== undefined) query.append('skip', params.skip.toString());
  if (params.limit !== undefined) query.append('limit', params.limit.toString());
  if (params.search) query.append('search', params.search);
  if (params.sector && params.sector !== 'ALL') query.append('sector', params.sector);
  if (params.region && params.region !== 'ALL') query.append('region', params.region);
  if (params.risk_level && params.risk_level !== 'ALL') query.append('risk_level', params.risk_level);
  if (params.status && params.status !== 'ALL') query.append('status', params.status);
  if (params.sort_by) query.append('sort_by', params.sort_by);
  if (params.sort_order) query.append('sort_order', params.sort_order);

  const res = await fetch(`${API_BASE}/projects?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch projects');
  return res.json();
}

export async function fetchProjectDetails(projectId: string): Promise<any> {
  const res = await fetch(`${API_BASE}/projects/${projectId}`);
  if (!res.ok) throw new Error(`Failed to fetch project details for ${projectId}`);
  return res.json();
}

export async function fetchProjectRisk(projectId: string): Promise<RiskDetail> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/risk`);
  if (!res.ok) throw new Error(`Failed to fetch risk details for ${projectId}`);
  return res.json();
}

export async function triggerProjectPrediction(projectId: string): Promise<RiskDetail> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/predict`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(`Failed to re-run prediction for ${projectId}`);
  return res.json();
}

export async function fetchAlerts(params: {
  skip?: number;
  limit?: number;
  severity?: string;
  status?: string;
  project_id?: string;
}): Promise<{ total: number; items: Alert[] }> {
  const query = new URLSearchParams();
  if (params.skip !== undefined) query.append('skip', params.skip.toString());
  if (params.limit !== undefined) query.append('limit', params.limit.toString());
  if (params.severity && params.severity !== 'ALL') query.append('severity', params.severity);
  if (params.status && params.status !== 'ALL') query.append('status', params.status);
  if (params.project_id) query.append('project_id', params.project_id);

  const res = await fetch(`${API_BASE}/alerts?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch alerts');
  return res.json();
}

export async function updateAlertStatus(
  alertId: string,
  status: string,
  resolutionNotes?: string
): Promise<Alert> {
  const res = await fetch(`${API_BASE}/alerts/${alertId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, resolution_notes: resolutionNotes }),
  });
  if (!res.ok) throw new Error(`Failed to update alert ${alertId}`);
  return res.json();
}

export async function fetchBenchmarking(
  projectId: string,
  cohortSize: number = 5
): Promise<BenchmarkingData> {
  const res = await fetch(
    `${API_BASE}/benchmarking?project_id=${encodeURIComponent(projectId)}&cohort_size=${cohortSize}`
  );
  if (!res.ok) throw new Error(`Failed to fetch benchmarking for ${projectId}`);
  return res.json();
}

export async function sendAssistantMessage(
  message: string,
  conversationId?: string,
  projectId?: string
): Promise<ChatResponse> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/assistant/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message,
      conversation_id: conversationId || undefined,
      project_id: projectId || undefined,
    }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Failed to get assistant response');
  }
  return res.json();
}

export async function streamAssistantMessage(
  message: string,
  conversationId: string | undefined,
  projectId: string | undefined,
  handlers: {
    onMeta?: (meta: Partial<ChatResponse>) => void;
    onToken?: (token: string) => void;
    onReplace?: (content: string) => void;
    onDone?: (finalRes: ChatResponse) => void;
  }
): Promise<ChatResponse> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/assistant/chat/stream`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message,
      conversation_id: conversationId || undefined,
      project_id: projectId || undefined,
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Failed to stream assistant response');
  }

  if (!res.body) {
    return sendAssistantMessage(message, conversationId, projectId);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalResponse: ChatResponse | null = null;

  const processBlock = (block: string) => {
    const lines = block.split('\n');
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');
    try {
      const parsed = JSON.parse(rawData);
      if (eventName === 'meta') {
        handlers.onMeta?.(parsed);
      } else if (eventName === 'token' && typeof parsed.token === 'string') {
        handlers.onToken?.(parsed.token);
      } else if (eventName === 'replace' && typeof parsed.content === 'string') {
        handlers.onReplace?.(parsed.content);
      } else if (eventName === 'done') {
        finalResponse = parsed as ChatResponse;
        handlers.onDone?.(finalResponse);
      }
    } catch {
      // ignore malformed SSE chunk
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
      let idx = buffer.indexOf('\n\n');
      while (idx !== -1) {
        const block = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        if (block.trim()) processBlock(block);
        idx = buffer.indexOf('\n\n');
      }
    }
    if (done) break;
  }

  if (buffer.trim()) {
    processBlock(buffer);
  }

  if (!finalResponse) {
    throw new Error('Assistant stream ended unexpectedly');
  }
  return finalResponse;
}

export async function fetchAssistantStatus(): Promise<AssistantStatus> {
  const res = await fetch(`${API_BASE}/assistant/status`);
  if (!res.ok) throw new Error('Failed to fetch assistant status');
  return res.json();
}

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/assistant/conversations`, { headers });
  if (!res.ok) throw new Error('Failed to fetch conversation history');
  return res.json();
}

export async function fetchConversationDetail(conversationId: string): Promise<ConversationDetail> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/assistant/conversations/${encodeURIComponent(conversationId)}`, {
    headers,
  });
  if (!res.ok) throw new Error('Failed to load conversation');
  return res.json();
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/assistant/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) throw new Error('Failed to delete conversation');
}

export async function uploadAssistantDocument(params: {
  file: File;
  documentType: string;
  projectId?: string;
  accessLevel?: string;
}): Promise<RagDocument> {
  const tk = await ensureAuthToken();
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('document_type', params.documentType);
  if (params.projectId) formData.append('project_id', params.projectId);
  formData.append('access_level', params.accessLevel || 'PUBLIC_PORTFOLIO');

  const res = await fetch(`${API_BASE}/assistant/documents/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tk}` },
    body: formData,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Document upload failed');
  }
  return res.json();
}

export async function fetchAssistantDocuments(
  projectId?: string
): Promise<{ total: number; items: RagDocument[] }> {
  const headers = await authHeaders();
  const query = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
  const res = await fetch(`${API_BASE}/assistant/documents${query}`, { headers });
  if (!res.ok) throw new Error('Failed to fetch documents');
  return res.json();
}

export async function deleteAssistantDocument(documentId: string): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE}/assistant/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) throw new Error('Failed to delete document');
}

export async function reindexAssistantDocument(documentId: string): Promise<RagDocument> {
  const headers = await authHeaders();
  const res = await fetch(
    `${API_BASE}/assistant/documents/${encodeURIComponent(documentId)}/reindex`,
    { method: 'POST', headers }
  );
  if (!res.ok) throw new Error('Failed to re-index document');
  return res.json();
}

export async function previewCsv(file: File): Promise<any> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE}/data/import/preview`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error('Failed to preview CSV file');
  return res.json();
}

export async function commitCsv(file: File): Promise<any> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE}/data/import/commit`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error('Failed to commit CSV file');
  return res.json();
}

export async function fetchModelStatus(): Promise<any> {
  const res = await fetch(`${API_BASE}/models/status`);
  if (!res.ok) throw new Error('Failed to fetch model status');
  return res.json();
}

const TOKEN_STORAGE_KEY = 'paimana_auth_session';

export function getStoredAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function issueAuthSession(params: {
  username: string;
  role: 'GOVERNMENT_OFFICIAL' | 'PROJECT_MANAGER' | 'ADMIN' | 'AUDITOR';
  full_name?: string;
  department?: string;
}): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error('Failed to obtain authorized official session');
  }
  const session: AuthSession = await res.json();
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
  return session;
}

export async function ensureAuthToken(): Promise<string> {
  const existing = getStoredAuthSession();
  if (existing?.access_token) return existing.access_token;
  const fresh = await issueAuthSession({
    username: 'dg_pmo',
    role: 'GOVERNMENT_OFFICIAL',
    full_name: 'Director General (PMO)',
    department: 'Cabinet Secretariat Oversight',
  });
  return fresh.access_token;
}

async function authHeaders(token?: string): Promise<Record<string, string>> {
  const tk = token || (await ensureAuthToken());
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${tk}`,
  };
}

export async function submitVulnerabilityAssessment(
  payload: VulnerabilityAssessmentInput,
  token?: string
): Promise<VulnerabilityAssessmentResponse> {
  const headers = await authHeaders(token);
  const res = await fetch(`${API_BASE}/vulnerability/assess`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || `Assessment failed (${res.status})`);
  }
  return res.json();
}

export async function fetchVulnerabilityAssessments(
  params: {
    skip?: number;
    limit?: number;
    search?: string;
    sector?: string;
    stage?: string;
    category?: string;
  } = {},
  token?: string
): Promise<{ total: number; page: number; page_size: number; items: VulnerabilityAssessmentSummaryItem[] }> {
  const headers = await authHeaders(token);
  const query = new URLSearchParams();
  if (params.skip !== undefined) query.append('skip', params.skip.toString());
  if (params.limit !== undefined) query.append('limit', params.limit.toString());
  if (params.search) query.append('search', params.search);
  if (params.sector && params.sector !== 'ALL') query.append('sector', params.sector);
  if (params.stage && params.stage !== 'ALL') query.append('stage', params.stage);
  if (params.category && params.category !== 'ALL') query.append('category', params.category);

  const res = await fetch(`${API_BASE}/vulnerability/assessments?${query.toString()}`, {
    headers,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Failed to fetch vulnerability assessments');
  }
  return res.json();
}

export async function fetchVulnerabilityAssessmentDetail(
  assessmentId: string,
  token?: string
): Promise<VulnerabilityAssessmentResponse> {
  const headers = await authHeaders(token);
  const res = await fetch(`${API_BASE}/vulnerability/assessments/${encodeURIComponent(assessmentId)}`, {
    headers,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Failed to load assessment detail');
  }
  return res.json();
}

export async function fetchVulnerabilityProjectHistory(
  projectIdOrKey: string,
  token?: string
): Promise<ProjectAssessmentHistoryResponse> {
  const headers = await authHeaders(token);
  const res = await fetch(
    `${API_BASE}/vulnerability/projects/${encodeURIComponent(projectIdOrKey)}/history`,
    { headers }
  );
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Failed to load project assessment history');
  }
  return res.json();
}

export async function reassessVulnerability(
  assessmentId: string,
  overrides?: Record<string, any>,
  token?: string
): Promise<VulnerabilityAssessmentResponse> {
  const headers = await authHeaders(token);
  const res = await fetch(
    `${API_BASE}/vulnerability/assessments/${encodeURIComponent(assessmentId)}/reassess`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ overrides: overrides || null, generate_alert_if_eligible: true }),
    }
  );
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Failed to reassess project');
  }
  return res.json();
}

export async function downloadVulnerabilityReportPdf(
  assessmentId: string,
  assessmentCode: string,
  token?: string
): Promise<void> {
  const tk = token || (await ensureAuthToken());
  const res = await fetch(
    `${API_BASE}/vulnerability/assessments/${encodeURIComponent(assessmentId)}/report`,
    {
      headers: { Authorization: `Bearer ${tk}` },
    }
  );
  if (!res.ok) {
    throw new Error('Failed to generate PDF report');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${assessmentCode}_vulnerability_report.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
