import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { sendAssistantMessage } from '../services/api';
import { ChatResponse, ChatReferencedProject } from '../types';
import { RiskBadge } from '../components/common/RiskBadge';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  toolsUsed?: string[];
  referencedProjects?: ChatReferencedProject[];
  followups?: string[];
  timestamp: string;
}

interface AIAssistantProps {
  onSelectProject: (projectId: string) => void;
}

export const AIAssistant: React.FC<AIAssistantProps> = ({ onSelectProject }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text:
        'Welcome to **PAIMANA Infrastructure Intelligence Assistant**. I use governed, read-only tools to query verified project monitoring data, vulnerability assessments, milestone schedules, and ML risk evaluations.\n\nHow can I assist your infrastructure monitoring review today?',
      toolsUsed: ['system_initialization'],
      followups: [
        'Which 5 projects currently have the highest risk?',
        'Which projects may exceed their approved budgets?',
        'What critical milestones are overdue across railway projects?',
        'Why is the latest assessed project vulnerable?',
      ],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const handleSend = async (messageText?: string) => {
    const textToSend = messageText || input;
    if (!textToSend.trim() || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!messageText) setInput('');
    setLoading(true);

    try {
      const res: ChatResponse = await sendAssistantMessage(textToSend.trim(), conversationId);
      setConversationId(res.conversation_id);

      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: res.response,
        toolsUsed: res.tools_used,
        referencedProjects: res.referenced_projects,
        followups: res.suggested_followups,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: 'Sorry, I encountered an issue communicating with the backend tool orchestrator: ' + err.message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] shadow-card overflow-hidden">
      {/* Assistant Header */}
      <div className="flex items-center justify-between border-b border-[#E2E8DE] bg-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8EFE5] text-[#236348] border border-[#AFC7AD]">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#20352B] flex flex-wrap items-center gap-2">
              <span>PAIMANA Grounded AI Assistant</span>
              <span className="text-[10px] font-mono text-[#174D3A] bg-[#E8EFE5] px-2 py-0.5 rounded border border-[#AFC7AD]">
                Governed Tool Execution
              </span>
            </h3>
            <p className="text-[11px] text-[#718276]">
              Verified against live infrastructure databases & vulnerability assessments
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#718276]">
          <ShieldCheck className="h-4 w-4 text-[#236348]" />
          <span className="hidden sm:inline font-medium">Read-Only Decision Support</span>
        </div>
      </div>

      {/* Warm-White Conversation Area */}
      <div className="flex-1 overflow-y-auto bg-[#F8F8F2] p-5 space-y-5">
        {messages.map((m) => {
          const isUser = m.sender === 'user';
          return (
            <div
              key={m.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-2xl rounded-xl p-4 text-xs leading-relaxed shadow-card ${
                  isUser
                    ? 'bg-[#E8EFE5] border border-[#AFC7AD] text-[#20352B] rounded-br-none'
                    : 'bg-white border border-[#E2E8DE] text-[#20352B] rounded-bl-none'
                }`}
              >
                {!isUser && m.toolsUsed && m.toolsUsed.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mb-2.5 pb-2 border-b border-[#E2E8DE]">
                    <span className="text-[10px] font-semibold text-[#718276] uppercase">
                      Tools Invoked:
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
                )}

                <div className="whitespace-pre-wrap">{m.text}</div>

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

                <div className="mt-2 text-[10px] text-right text-[#718276] font-mono">
                  {m.timestamp}
                </div>
              </div>

              {!isUser && m.followups && m.followups.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2.5 max-w-2xl">
                  {m.followups.map((q, idx) => (
                    <button
                      key={idx}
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

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#236348] bg-white p-3 rounded-lg border border-[#E2E8DE] w-fit shadow-card">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            <span>Consulting PAIMANA monitoring records & risk engine...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form Bar */}
      <div className="border-t border-[#E2E8DE] bg-white p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            placeholder="Ask about project delays, vulnerability scores, budget breaches, or overdue milestones..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            className="input-base flex-1 py-2.5"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="btn-primary h-9 w-9 p-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        <div className="mt-2 text-[10px] text-[#718276] text-center">
          PAIMANA Assistant queries live SQLite/PostgreSQL tables using parameterized tools. Strictly no unrestricted SQL.
        </div>
      </div>
    </div>
  );
};
