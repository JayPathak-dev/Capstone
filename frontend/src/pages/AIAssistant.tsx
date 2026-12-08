import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Database,
  ExternalLink,
  FileText,
  FolderOpen,
  History,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  deleteConversation,
  fetchAssistantDocuments,
  fetchAssistantStatus,
  fetchConversationDetail,
  fetchConversations,
  fetchProjects,
  streamAssistantMessage,
} from '../services/api';
import {
  AssistantStatus,
  ChatReferencedProject,
  ChatResponse,
  ConversationSummary,
  DataReference,
  DocumentSource,
  PredictionReference,
  Project,
  RagDocument,
} from '../types';
import { RiskBadge } from '../components/common/RiskBadge';
import { DocumentManagerPanel } from '../components/assistant/DocumentManagerPanel';
import { FormattedMarkdown } from '../components/assistant/FormattedMarkdown';
import { useVoiceAssistant, VoiceLang } from '../hooks/useVoiceAssistant';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  toolsUsed?: string[];
  referencedProjects?: ChatReferencedProject[];
  sources?: DocumentSource[];
  dataReferences?: DataReference[];
  predictionReferences?: PredictionReference[];
  followups?: string[];
  model?: string;
  status?: string;
  streaming?: boolean;
  timestamp: string;
}

interface AIAssistantProps {
  onSelectProject: (projectId: string) => void;
}

const WELCOME_MESSAGE = (): Message => ({
  id: 'welcome',
  sender: 'assistant',
  text:
    'Welcome to **PAIMANA Hybrid Agentic RAG Assistant**. I combine structured PostgreSQL/SQLite project records, uploaded project documents (DPRs, inspection & clearance reports via FAISS), and live ML prediction models orchestrated through LangGraph & Ollama (Qwen).\n\nSelect a project scope or ask a question below using text or voice.',
  toolsUsed: ['langgraph_orchestrator'],
  followups: [
    'Which 5 projects currently have the highest risk?',
    'Summarize the DPR or inspection reports in the knowledge base.',
    'Which projects are likely to exceed their approved budgets?',
    'Why is the latest assessed project vulnerable?',
  ],
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
});

export const AIAssistant: React.FC<AIAssistantProps> = ({ onSelectProject }) => {
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE()]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  const [assistantStatus, setAssistantStatus] = useState<AssistantStatus | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [showDocsPanel, setShowDocsPanel] = useState(false);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(false);

  const [autoRead, setAutoRead] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedSourcesIds, setExpandedSourcesIds] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const voice = useVoiceAssistant((transcript) => {
    setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
  });

  const loadMetadata = async () => {
    setLoadingDocs(true);
    try {
      const [statusRes, projRes] = await Promise.all([
        fetchAssistantStatus().catch(() => null),
        fetchProjects({ limit: 50 }).catch(() => ({ items: [] })),
      ]);
      if (statusRes) setAssistantStatus(statusRes);
      setProjects(projRes.items || []);

      const [docsRes, convRes] = await Promise.all([
        fetchAssistantDocuments().catch(() => ({ total: 0, items: [] })),
        fetchConversations().catch(() => []),
      ]);
      setDocuments(docsRes.items || []);
      setConversations(convRes || []);
    } finally {
      setLoadingDocs(false);
    }
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleNewChat = () => {
    voice.stopSpeaking();
    setConversationId(undefined);
    setMessages([WELCOME_MESSAGE()]);
  };

  const handleOpenConversation = async (convId: string) => {
    voice.stopSpeaking();
    setLoading(true);
    try {
      const detail = await fetchConversationDetail(convId);
      setConversationId(detail.id);
      if (detail.project_id) setSelectedProjectId(detail.project_id);
      setMessages(
        detail.messages.map((m) => ({
          id: m.id,
          sender: m.role,
          text: m.content,
          sources: m.sources,
          dataReferences: m.data_references,
          predictionReferences: m.prediction_references,
          toolsUsed: m.tools_used,
          model: m.model_name || undefined,
          status: m.status,
          timestamp: new Date(m.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }))
      );
      setShowHistoryPanel(false);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (conversationId === convId) {
        handleNewChat();
      }
    } catch {
      // ignore
    }
  };

  const handleSend = async (messageText?: string) => {
    const textToSend = (messageText ?? input).trim();
    if (!textToSend || loading) return;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const botMsgId = `a-${Date.now() + 1}`;
    const placeholderMsg: Message = {
      id: botMsgId,
      sender: 'assistant',
      text: '',
      streaming: true,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    if (messageText === undefined) {
      setInput('');
      voice.clearVoiceStatus();
    }
    setLoading(true);

    try {
      const res: ChatResponse = await streamAssistantMessage(
        textToSend,
        conversationId,
        selectedProjectId || undefined,
        {
          onMeta: (meta) => {
            if (meta.conversation_id) setConversationId(meta.conversation_id);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId
                  ? {
                      ...m,
                      toolsUsed: meta.tools_used || m.toolsUsed,
                      referencedProjects: meta.referenced_projects || m.referencedProjects,
                      sources: meta.sources || m.sources,
                      dataReferences: meta.data_references || m.dataReferences,
                      predictionReferences: meta.prediction_references || m.predictionReferences,
                    }
                  : m
              )
            );
          },
          onToken: (token) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === botMsgId ? { ...m, text: m.text + token } : m))
            );
          },
          onReplace: (content) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === botMsgId ? { ...m, text: content } : m))
            );
          },
        }
      );

      setConversationId(res.conversation_id);
      const botText = res.answer || res.response;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: botText,
                toolsUsed: res.tools_used,
                referencedProjects: res.referenced_projects,
                sources: res.sources || [],
                dataReferences: res.data_references || [],
                predictionReferences: res.prediction_references || [],
                followups: res.suggested_followups,
                model: res.model,
                status: res.status,
                streaming: false,
              }
            : m
        )
      );
      fetchConversations().then(setConversations).catch(() => {});

      if (autoRead) {
        voice.speak(botMsgId, botText);
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: `Unable to reach assistant orchestrator: ${err.message}`,
                status: 'error',
                streaming: false,
              }
            : m
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = (msgIndex: number) => {
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].sender === 'user') {
        handleSend(messages[i].text);
        break;
      }
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const ollamaBadge = assistantStatus?.ollama_connected && assistantStatus?.model_available;

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] shadow-card overflow-hidden">
      {/* Assistant Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8DE] bg-white px-4 sm:px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8EFE5] text-[#236348] border border-[#AFC7AD]">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#20352B]">PAIMANA AI Assistant</h3>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${
                  ollamaBadge
                    ? 'text-[#174D3A] bg-[#E8EFE5] border-[#AFC7AD]'
                    : 'text-[#D97706] bg-amber-50 border-amber-200'
                }`}
              >
                {ollamaBadge
                  ? `Ollama • ${assistantStatus?.configured_model}`
                  : `LLM Offline (${assistantStatus?.configured_model || 'qwen2.5:3b'}) • Verified Data Mode`}
              </span>
            </div>
            <p className="text-[11px] text-[#718276]">
              LangGraph Hybrid RAG • {assistantStatus?.indexed_documents ?? documents.filter((d) => d.indexing_status === 'INDEXED').length} docs ({assistantStatus?.total_indexed_vectors ?? 0} vectors)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Auto-read toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !autoRead;
              setAutoRead(next);
              if (!next) voice.stopSpeaking();
            }}
            className={autoRead ? 'btn-secondary py-1 text-[11px]' : 'btn-outline py-1 text-[11px]'}
            title="Automatically read new assistant responses aloud"
          >
            {autoRead ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>Auto-read: {autoRead ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowDocsPanel((v) => !v);
              setShowHistoryPanel(false);
            }}
            className={showDocsPanel ? 'btn-primary py-1 text-[11px]' : 'btn-outline py-1 text-[11px]'}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Knowledge Base ({documents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowHistoryPanel((v) => !v);
              setShowDocsPanel(false);
            }}
            className={showHistoryPanel ? 'btn-primary py-1 text-[11px]' : 'btn-outline py-1 text-[11px]'}
          >
            <History className="h-3.5 w-3.5" />
            <span>History ({conversations.length})</span>
          </button>

          <button type="button" onClick={handleNewChat} className="btn-secondary py-1 text-[11px]">
            <Plus className="h-3.5 w-3.5" />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {/* Collapsible Knowledge Base Upload Panel */}
      {showDocsPanel && (
        <DocumentManagerPanel
          documents={documents}
          projects={projects}
          loading={loadingDocs}
          onRefresh={loadMetadata}
        />
      )}

      {/* Workspace Body: Optional History Sidebar + Conversation Area */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {showHistoryPanel && (
          <aside className="w-72 flex-shrink-0 border-r border-[#E2E8DE] bg-white flex flex-col overflow-hidden">
            <div className="border-b border-[#E2E8DE] bg-[#E8EFE5] px-4 py-2.5 text-xs font-bold text-[#174D3A] flex items-center justify-between">
              <span>Saved Conversations</span>
              <span className="font-mono text-[10px]">{conversations.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {conversations.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#718276]">
                  No persisted conversations yet.
                </div>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => handleOpenConversation(c.id)}
                    className={`cursor-pointer rounded-lg border p-2.5 text-xs transition-colors flex items-start justify-between gap-2 ${
                      c.id === conversationId
                        ? 'border-[#236348] bg-[#E8EFE5]/70'
                        : 'border-[#E2E8DE] bg-white hover:bg-[#F8F8F2]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#20352B] line-clamp-1">{c.title}</div>
                      <div className="text-[10px] text-[#718276] mt-0.5">
                        {c.message_count} msgs • {new Date(c.updated_at).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteConversation(c.id, e)}
                      aria-label="Delete conversation"
                      className="text-[#718276] hover:text-[#B91C1C] p-1"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto bg-[#F8F8F2] p-5 space-y-5">
          {assistantStatus && !assistantStatus.ollama_connected && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-[#D97706] mt-0.5 flex-shrink-0" />
              <div>
                <strong>Ollama Local LLM Offline:</strong> {assistantStatus.error_detail || 'Start Ollama via Docker Compose (`docker compose up -d ollama`) to enable Qwen synthesis.'} Structured database queries, ML predictions, and document chunk retrieval remain operational.
              </div>
            </div>
          )}

          {messages.map((m, idx) => {
            const isUser = m.sender === 'user';
            const isSpeakingThis = voice.activeMessageId === m.id && voice.ttsState === 'speaking';
            const isPausedThis = voice.activeMessageId === m.id && voice.ttsState === 'paused';
            const hasSources =
              (m.sources && m.sources.length > 0) ||
              (m.dataReferences && m.dataReferences.length > 0) ||
              (m.predictionReferences && m.predictionReferences.length > 0);
            const showSources = expandedSourcesIds[m.id] ?? true;

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-3xl rounded-xl p-4 text-xs leading-relaxed shadow-card ${
                    isUser
                      ? 'bg-[#E8EFE5] border border-[#AFC7AD] text-[#20352B] rounded-br-none'
                      : 'bg-white border border-[#E2E8DE] text-[#20352B] rounded-bl-none'
                  }`}
                >
                  {!isUser && m.toolsUsed && m.toolsUsed.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 pb-2 border-b border-[#E2E8DE]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-[#718276] uppercase">
                          Tools:
                        </span>
                        {m.toolsUsed.map((tool) => (
                          <span
                            key={tool}
                            className="rounded bg-[#E8EFE5] text-[#174D3A] font-mono text-[10px] px-2 py-0.5 border border-[#AFC7AD]"
                          >
                            {tool}()
                          </span>
                        ))}
                      </div>
                      {m.model && (
                        <span className="font-mono text-[10px] text-[#718276]">{m.model}</span>
                      )}
                    </div>
                  )}

                  {isUser ? (
                    <div className="whitespace-pre-wrap">{m.text}</div>
                  ) : m.text ? (
                    <div>
                      <FormattedMarkdown text={m.text} />
                      {m.streaming && (
                        <span className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-[#236348] animate-pulse rounded-sm" />
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#236348]">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Retrieving verified data & starting response...</span>
                    </div>
                  )}

                  {/* Grounded Sources, Data Refs & ML Predictions */}
                  {!isUser && hasSources && showSources && (
                    <div className="mt-3 pt-3 border-t border-[#E2E8DE] space-y-2.5">
                      {m.sources && m.sources.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-[#174D3A] uppercase flex items-center gap-1">
                            <FileText className="h-3 w-3" />
                            <span>Document Citations ({m.sources.length})</span>
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {m.sources.map((src, sIdx) => (
                              <div
                                key={`${src.document_id}-${sIdx}`}
                                className="rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-2.5 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[11px] text-[#20352B] truncate">
                                    {src.document_name}
                                  </span>
                                  <span className="font-mono text-[10px] text-[#236348] bg-[#E8EFE5] px-1.5 py-0.5 rounded border border-[#AFC7AD]">
                                    {src.page_number ? `p.${src.page_number}` : src.document_type}
                                  </span>
                                </div>
                                {src.section_heading && (
                                  <div className="text-[10px] font-medium text-[#718276]">
                                    Section: {src.section_heading}
                                  </div>
                                )}
                                <p className="text-[11px] text-[#718276] line-clamp-3">
                                  "{src.excerpt}..."
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {m.dataReferences && m.dataReferences.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold text-[#718276] uppercase flex items-center gap-1">
                            <Database className="h-3 w-3 text-[#236348]" />
                            <span>Data Refs:</span>
                          </span>
                          {m.dataReferences.map((dr, dIdx) => (
                            <span
                              key={dIdx}
                              className="rounded border border-[#E2E8DE] bg-[#F8F8F2] px-2 py-0.5 text-[10px] font-medium text-[#20352B]"
                            >
                              {dr.label}
                            </span>
                          ))}
                        </div>
                      )}

                      {m.predictionReferences && m.predictionReferences.length > 0 && (
                        <div className="space-y-1">
                          {m.predictionReferences.map((pr, pIdx) => (
                            <div
                              key={pIdx}
                              className="rounded border border-[#AFC7AD] bg-[#E8EFE5]/50 px-2.5 py-1.5 text-[11px] text-[#174D3A]"
                            >
                              <strong>ML Service ({pr.model_name}):</strong> {pr.summary}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Referenced Project Dossier Cards */}
                  {!isUser && m.referencedProjects && m.referencedProjects.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-[#E2E8DE] space-y-2">
                      <span className="text-[10px] font-semibold text-[#718276] uppercase block">
                        Referenced Project Records:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {m.referencedProjects.map((p) => (
                          <div
                            key={p.project_id}
                            onClick={() => onSelectProject(p.project_id)}
                            className="cursor-pointer rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-2.5 hover:border-[#236348] hover:bg-white transition-colors group"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[10px] font-bold text-[#236348]">
                                {p.project_code}
                              </span>
                              <RiskBadge level={p.risk_level} score={p.risk_score} size="sm" />
                            </div>
                            <div className="text-[11px] font-semibold text-[#20352B] line-clamp-1 mt-1 group-hover:text-[#174D3A]">
                              {p.project_name}
                            </div>
                            <div className="text-[10px] text-[#718276] mt-0.5 flex items-center justify-between">
                              <span>{p.sector}</span>
                              <span className="text-[#236348] font-semibold flex items-center gap-0.5">
                                Open Dossier <ExternalLink className="h-2.5 w-2.5" />
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Assistant Actions Footer (Read Aloud, Pause/Resume/Stop, Copy, Sources, Regenerate) */}
                  <div className="mt-3 pt-2 border-t border-[#E2E8DE] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#718276]">
                    {!isUser ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isSpeakingThis && !isPausedThis ? (
                          <button
                            type="button"
                            onClick={() => voice.speak(m.id, m.text)}
                            aria-label="Read aloud"
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8DE] bg-[#F8F8F2] px-2 py-1 font-semibold text-[#20352B] hover:border-[#236348] hover:bg-[#E8EFE5]"
                          >
                            <Volume2 className="h-3 w-3 text-[#236348]" />
                            <span>Read Aloud</span>
                          </button>
                        ) : (
                          <>
                            {isSpeakingThis ? (
                              <button
                                type="button"
                                onClick={voice.pauseSpeaking}
                                aria-label="Pause reading"
                                className="inline-flex items-center gap-1 rounded border border-[#AFC7AD] bg-[#E8EFE5] px-2 py-1 font-semibold text-[#174D3A]"
                              >
                                <Pause className="h-3 w-3" />
                                <span>Pause</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={voice.resumeSpeaking}
                                aria-label="Resume reading"
                                className="inline-flex items-center gap-1 rounded border border-[#AFC7AD] bg-[#E8EFE5] px-2 py-1 font-semibold text-[#174D3A]"
                              >
                                <Play className="h-3 w-3" />
                                <span>Resume</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={voice.stopSpeaking}
                              aria-label="Stop reading"
                              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 font-semibold text-[#B91C1C]"
                            >
                              <Square className="h-3 w-3" />
                              <span>Stop</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopy(m.id, m.text)}
                          className="inline-flex items-center gap-1 rounded border border-[#E2E8DE] bg-white px-2 py-1 hover:bg-[#F8F8F2]"
                        >
                          {copiedId === m.id ? (
                            <Check className="h-3 w-3 text-[#236348]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        {hasSources && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSourcesIds((prev) => ({
                                ...prev,
                                [m.id]: !showSources,
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8DE] bg-white px-2 py-1 hover:bg-[#F8F8F2]"
                          >
                            <span>{showSources ? 'Hide Sources' : 'View Sources'}</span>
                          </button>
                        )}

                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleRegenerate(idx)}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8DE] bg-white px-2 py-1 hover:bg-[#F8F8F2]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <span />
                    )}
                    <span className="font-mono">{m.timestamp}</span>
                  </div>
                </div>

                {!isUser && m.followups && m.followups.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5 max-w-3xl">
                    {m.followups.map((q, qIdx) => (
                      <button
                        key={qIdx}
                        onClick={() => handleSend(q)}
                        className="rounded-full border border-[#E2E8DE] bg-white px-3 py-1 text-[11px] text-[#20352B] hover:border-[#236348] hover:bg-[#E8EFE5] transition-colors flex items-center gap-1.5"
                      >
                        <Sparkles className="h-3 w-3 text-[#236348]" />
                        <span>{q}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Voice + Text Input Bar */}
      <div className="border-t border-[#E2E8DE] bg-white p-3.5 space-y-2">
        {/* Voice & Context Status Strip */}
        {(voice.sttMessage || voice.ttsNotice) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#AFC7AD] bg-[#E8EFE5]/60 px-3 py-1.5 text-[11px] text-[#174D3A]">
            <span>{voice.sttMessage || voice.ttsNotice}</span>
            <button
              type="button"
              onClick={voice.clearVoiceStatus}
              className="text-[10px] font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          {/* Optional Project Scope Selector */}
          <select
            aria-label="Project scope"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="input-base w-full sm:w-48 py-2"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} — {p.project_name.slice(0, 20)}
              </option>
            ))}
          </select>

          {/* Voice Language Selector */}
          <select
            aria-label="Voice language"
            value={voice.lang}
            onChange={(e) => voice.setLang(e.target.value as VoiceLang)}
            className="input-base w-auto py-2"
          >
            <option value="en-IN">EN (India)</option>
            <option value="hi-IN">HI (India)</option>
          </select>

          <input
            type="text"
            placeholder="Ask about project budgets, vulnerability scores, DPRs, or speak via microphone..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            className="input-base flex-1 py-2"
          />

          {/* Microphone Button */}
          <button
            type="button"
            onClick={
              voice.sttState === 'listening' ? voice.stopListening : voice.startListening
            }
            disabled={loading}
            aria-label={
              voice.sttState === 'listening' ? 'Stop voice recording' : 'Start voice input'
            }
            title={`Voice input (${voice.sttState})`}
            className={`inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border transition-colors ${
              voice.sttState === 'listening'
                ? 'border-[#B91C1C] bg-red-50 text-[#B91C1C] animate-pulse'
                : 'border-[#AFC7AD] bg-[#E8EFE5] text-[#174D3A] hover:bg-[#DCE7D8]'
            }`}
          >
            {voice.sttState === 'listening' ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>

          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="btn-primary h-9 w-9 flex-shrink-0 p-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between text-[10px] text-[#718276] px-1">
          <span className="flex items-center gap-1">
            <ShieldCheck className="h-3 w-3 text-[#236348]" />
            <span>Controlled LangGraph tools • Local FAISS + SentenceTransformers • No unrestricted SQL</span>
          </span>
          <span>
            Voice status: <strong className="text-[#20352B]">{voice.sttState}</strong>
            {voice.ttsState !== 'idle' && ` • Audio: ${voice.ttsState}`}
          </span>
        </div>
      </div>
    </div>
  );
};
