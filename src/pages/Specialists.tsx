import React, { useEffect, useState } from 'react';
import { 
  Users, 
  Search, 
  Filter, 
  ShieldCheck, 
  Bot, 
  CheckCircle, 
  Cpu, 
  Sparkles, 
  Activity, 
  BrainCircuit, 
  Eye, 
  Lock, 
  ChevronRight, 
  X,
  Clock,
  Terminal,
  RefreshCw,
  Send,
  AlertTriangle
} from 'lucide-react';
import { api } from '../api/client';
import { CortexChatResponse, CortexStatus, SpecialistRole } from '../types';

export const SpecialistsPage: React.FC = () => {
  const [agents, setAgents] = useState<SpecialistRole[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedAgentForModal, setSelectedAgentForModal] = useState<SpecialistRole | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [cortexStatus, setCortexStatus] = useState<CortexStatus | null>(null);
  const [cortexChecking, setCortexChecking] = useState<boolean>(true);
  const [cortexStatusError, setCortexStatusError] = useState<string | null>(null);
  const [chatPrompt, setChatPrompt] = useState<string>('');
  const [chatBusy, setChatBusy] = useState<boolean>(false);
  const [chatResult, setChatResult] = useState<CortexChatResponse | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const groups = [
    'ALL', 'G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'G07',
    'G08', 'G09', 'G10', 'G11', 'G12', 'G13', 'G14', 'G15'
  ];

  const groupDescriptions: Record<string, string> = {
    'G01': 'Data Ingestion & Feed Quality Monitors',
    'G02': 'Microstructure & Order Book Depth Specialists',
    'G03': 'Corporate Actions & SEC Filings Ingestion',
    'G04': 'Macroeconomic & Interest Rate Economists',
    'G05': 'Statistical Arbitrage & Feature Engineering',
    'G06': 'Sukoon Guardian Deterministic Pre-Trade Risk',
    'G07': 'Capital Allocation & Multi-Strategy Sizing',
    'G08': 'Autonomous Strategy Discovery & Hypothesis Mining',
    'G09': 'Deterministic Historical Replay & Backtesting',
    'G10': 'Statistical Validation & Overfitting Deflation Gates',
    'G11': 'Execution Router & Marketable Slippage Minimizers',
    'G12': 'Broker Reconciliation & Fill Integrity Auditors',
    'G13': 'Append-Only Ledger & Outbox Transaction Custodians',
    'G14': 'Safe Mode, Drawdown Interlocks & Circuit Breakers',
    'G15': 'Operator Telemetry & Cryptographic Audit Proofs'
  };

  const loadAgents = async () => {
    try {
      const data = await api.getAgents(selectedGroup === 'ALL' ? undefined : selectedGroup);
      setAgents(data);
    } catch (err) {
      console.error('Failed to load specialists', err);
    } finally {
      setLoading(false);
    }
  };

  const loadCortexStatus = async (refresh: boolean = false) => {
    setCortexChecking(true);
    setCortexStatusError(null);
    try {
      const statusData = await api.getCortexStatus(refresh);
      setCortexStatus(statusData);
    } catch (err: any) {
      setCortexStatusError(err?.message || 'Unable to check Cortex status from backend.');
    } finally {
      setCortexChecking(false);
    }
  };

  const handleSendCortexChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatPrompt.trim();
    if (!trimmed || chatBusy) return;
    setChatBusy(true);
    setChatError(null);
    try {
      const res = await api.cortexChat(trimmed);
      setChatResult(res);
    } catch (err: any) {
      setChatError(err?.message || 'Cortex request failed.');
    } finally {
      setChatBusy(false);
    }
  };

  useEffect(() => {
    loadAgents();
    const interval = setInterval(loadAgents, 3500);
    return () => clearInterval(interval);
  }, [selectedGroup]);

  useEffect(() => {
    loadCortexStatus(false);
    const interval = setInterval(() => loadCortexStatus(false), 30000);
    return () => clearInterval(interval);
  }, []);

  const filteredAgents = agents.filter(a => {
    const resp = a.responsibility || a.primary_task;
    const summary = a.latest_event_summary || '';
    const matchesSearch = a.role_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      resp.toLowerCase().includes(searchTerm.toLowerCase()) ||
      summary.toLowerCase().includes(searchTerm.toLowerCase());

    const st = (a.status || a.cognitive_state || 'REGISTERED_IDLE').toUpperCase();
    const matchesState = selectedStateFilter === 'ALL' || st === selectedStateFilter;
    return matchesSearch && matchesState;
  });

  const latestActiveAgent = agents.find(a => Boolean(a.latest_event_summary && (a.heartbeat_at_utc || a.last_active_utc)));

  const getCognitiveBadge = (state?: string) => {
    switch ((state || '').toUpperCase()) {
      case 'RUNNING':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
            <Activity className="w-2.5 h-2.5 animate-pulse" />
            RUNNING
          </span>
        );
      case 'QUEUED':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
            <Activity className="w-2.5 h-2.5" />
            QUEUED
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <CheckCircle className="w-2.5 h-2.5" />
            COMPLETED
          </span>
        );
      case 'FAILED':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
            <AlertTriangle className="w-2.5 h-2.5" />
            FAILED
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-gray-800 text-gray-300 border border-gray-700">
            <Eye className="w-2.5 h-2.5" />
            REGISTERED_IDLE
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <BrainCircuit className="w-7 h-7 text-purple-400" />
            <span>Specialist Registry &amp; Activity Monitor</span>
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            100 registered specialist roles across 15 operational groups with evidence-backed runtime activity telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-gray-300">
          <div className={`px-3 py-1.5 rounded-lg flex items-center gap-2 border ${
            cortexChecking && !cortexStatus
              ? 'bg-gray-900 border-gray-800 text-gray-300'
              : cortexStatus?.connected
              ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
              : cortexStatus?.is_mock
              ? 'bg-amber-950/40 border-amber-700/50 text-amber-300'
              : 'bg-rose-950/40 border-rose-700/50 text-rose-300'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              cortexChecking && !cortexStatus
                ? 'bg-gray-400 animate-pulse'
                : cortexStatus?.connected
                ? 'bg-emerald-400 animate-pulse'
                : cortexStatus?.is_mock
                ? 'bg-amber-400'
                : 'bg-rose-400'
            }`}></span>
            <span>
              Cortex:{' '}
              <strong>
                {cortexChecking && !cortexStatus
                  ? 'CONNECTING'
                  : cortexStatusError
                  ? 'BACKEND_ERROR'
                  : cortexStatus?.status || 'UNAVAILABLE'}
              </strong>
            </span>
          </div>
          <div className="bg-purple-950/40 border border-purple-800/40 px-3 py-1.5 rounded-lg text-purple-300">
            {cortexStatus?.provider ? `${cortexStatus.provider} (${cortexStatus.model_id})` : 'Provider Unverified'}
          </div>
          <button
            onClick={() => loadCortexStatus(true)}
            disabled={cortexChecking}
            className="bg-gray-900 hover:bg-gray-800 disabled:opacity-50 border border-gray-700 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-gray-200 transition"
            title="Probe Cortex provider connectivity"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cortexChecking ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
        </div>
      </div>

      {/* Cortex Connectivity & Mock-Mode Diagnostic Banner */}
      {(cortexStatusError || (cortexStatus && !cortexStatus.connected)) && (
        <div className={`rounded-xl p-4 border flex items-start gap-3 text-xs ${
          cortexStatus?.is_mock
            ? 'bg-amber-950/30 border-amber-700/50 text-amber-200'
            : 'bg-rose-950/30 border-rose-700/50 text-rose-200'
        }`}>
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <div className="font-bold font-mono uppercase tracking-wider">
              {cortexStatus?.is_mock
                ? 'Cortex Running in Mock Mode (Not a Live Provider)'
                : `Cortex Provider ${cortexStatus?.status || 'Unavailable'}`}
            </div>
            <p className="mt-1 opacity-90">
              {cortexStatusError || cortexStatus?.reason || 'Cortex provider could not be reached.'}
            </p>
          </div>
        </div>
      )}

      {/* Cortex Specialist Inference Console (Optional / Non-blocking) */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-purple-400" />
            <span className="text-xs font-bold text-white">Cortex Specialist Console</span>
            {chatResult?.is_mock && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/60 border border-amber-600/50 text-amber-300">
                MOCK_ONLY
              </span>
            )}
          </div>
          <span className="text-[11px] font-mono text-gray-400">
            {cortexStatus?.connected ? `Ready • ${cortexStatus.provider}` : cortexStatus?.status || 'Checking...'}
          </span>
        </div>
        <form onSubmit={handleSendCortexChat} className="flex gap-2">
          <input
            type="text"
            value={chatPrompt}
            onChange={(e) => setChatPrompt(e.target.value)}
            placeholder="Ask Cortex Quantitative Risk Specialist (e.g. Summarize current regime risk)..."
            className="flex-1 bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 font-mono"
          />
          <button
            type="submit"
            disabled={chatBusy || !chatPrompt.trim()}
            className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5 transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{chatBusy ? 'Sending...' : 'Ask Cortex'}</span>
          </button>
        </form>
        {chatError && (
          <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-800/60 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span className="font-mono">{chatError}</span>
            <button
              type="button"
              onClick={() => loadCortexStatus(true)}
              className="px-2.5 py-1 rounded bg-rose-900/60 hover:bg-rose-800/60 text-[11px] font-mono text-white flex-shrink-0"
            >
              Re-check Provider
            </button>
          </div>
        )}
        {chatResult && (
          <div className={`p-3 rounded-lg border text-xs space-y-1 ${
            chatResult.is_mock
              ? 'bg-amber-950/20 border-amber-700/50 text-amber-100'
              : 'bg-gray-900/80 border-gray-800 text-gray-200'
          }`}>
            <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
              <span>{chatResult.provider} • {chatResult.model_id} {chatResult.is_mock ? '(MOCK — NOT LIVE)' : ''}</span>
              <span>{chatResult.tokens_used} tokens • {chatResult.latency_ms ?? 0}ms</span>
            </div>
            <p className="leading-relaxed">{chatResult.response}</p>
          </div>
        )}
      </div>

      {/* Latest Verified Specialist Activity Banner */}
      <div className="bg-gradient-to-r from-gray-900 via-gray-900 to-gray-950 border border-gray-800 rounded-xl p-4 flex items-center gap-4">
        <div className="p-2.5 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20 flex-shrink-0">
          <Activity className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-[10px] font-mono text-purple-400 block tracking-wider uppercase font-bold">
            Latest Specialist Runtime Activity
          </span>
          <p className="text-xs text-gray-200 font-mono truncate mt-0.5">
            {latestActiveAgent
              ? `${latestActiveAgent.role_id}: ${latestActiveAgent.latest_event_summary} (${latestActiveAgent.evidence_source || 'specialist_monitor'})`
              : 'Registered / no recent activity'}
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-stretch lg:items-center">
        {/* Search */}
        <div className="relative w-full lg:w-96">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-gray-500" />
          <input
            type="text"
            placeholder="Search role ID, responsibility, or activity..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#111827] border border-gray-800 rounded-lg pl-10 pr-4 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 font-mono transition"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-mono">
          {['ALL', 'RUNNING', 'QUEUED', 'COMPLETED', 'REGISTERED_IDLE'].map((state) => (
            <button
              key={state}
              onClick={() => setSelectedStateFilter(state)}
              className={`px-2.5 py-1 rounded-md transition ${
                selectedStateFilter === state
                  ? 'bg-purple-600 text-white font-bold'
                  : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
              }`}
            >
              {state}
            </button>
          ))}
        </div>
      </div>

      {/* Operational Group Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-mono">
        {groups.map((g) => (
          <button
            key={g}
            onClick={() => setSelectedGroup(g)}
            className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap ${
              selectedGroup === g
                ? 'bg-blue-600 text-white font-bold shadow-lg shadow-blue-600/20'
                : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
            }`}
          >
            {g === 'ALL' ? 'All 15 Groups' : `${g}: ${groupDescriptions[g]?.split(' ')[0] || g}`}
          </button>
        ))}
      </div>

      {/* Specialists Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredAgents.map((role) => (
          <div 
            key={role.role_id} 
            className="bg-[#111827] border border-gray-800/90 rounded-xl p-5 flex flex-col justify-between hover:border-purple-500/50 hover:shadow-lg hover:shadow-purple-950/20 transition group"
          >
            <div>
              {/* Card Header: Role ID + State + Type */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                    {role.role_id}
                  </span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    role.role_type === 'DETERMINISTIC' 
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                      : 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                  }`}>
                    {role.role_type}
                  </span>
                </div>
                {getCognitiveBadge(role.status || role.cognitive_state)}
              </div>

              {/* Responsibility */}
              <div className="mb-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500 block">Role / Responsibility</span>
                <h3 className="text-sm font-semibold text-white group-hover:text-purple-200 transition leading-snug">
                  {role.responsibility || role.primary_task}
                </h3>
              </div>

              {/* Evidence-Backed Current State */}
              <div className="my-3 p-3 rounded-lg bg-gray-950/70 border border-gray-800 text-xs font-mono">
                <div className="flex items-center justify-between text-[10px] text-gray-500 mb-1">
                  <span className="flex items-center gap-1 text-purple-400 font-semibold">
                    <Activity className="w-3 h-3" />
                    Current State
                  </span>
                  <span>{(role.heartbeat_at_utc || role.last_active_utc) ? new Date((role.heartbeat_at_utc || role.last_active_utc)!).toLocaleTimeString() : 'No heartbeat'}</span>
                </div>
                <p className="text-gray-300 text-[11px] leading-relaxed line-clamp-3">
                  {role.latest_event_summary || 'Registered / no recent activity'}
                </p>
                {role.evidence_source && (
                  <span className="text-[10px] text-gray-500 block mt-1 truncate">
                    Evidence: {role.evidence_source}
                  </span>
                )}
              </div>

              {/* Boundary Pill */}
              <div className="text-[11px] text-gray-400 mt-2 flex items-start gap-1.5">
                <Lock className="w-3 h-3 text-amber-400 mt-0.5 flex-shrink-0" />
                <span className="line-clamp-2">
                  <strong className="text-gray-300">Boundary:</strong> {role.hard_boundary}
                </span>
              </div>
            </div>

            {/* Card Footer: Telemetry & Modal Action */}
            <div className="mt-4 pt-3 border-t border-gray-800/80 flex items-center justify-between text-[11px] font-mono text-gray-500">
              <span className="flex items-center gap-1">
                <Cpu className="w-3 h-3 text-gray-400" />
                {(role.tokens_processed ?? 0).toLocaleString()} tokens
              </span>

              <button
                onClick={() => setSelectedAgentForModal(role)}
                className="flex items-center gap-1 text-purple-400 hover:text-purple-300 font-semibold transition"
              >
                <span>Inspect Activity</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Inspect Specialist Activity Drawer */}
      {selectedAgentForModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-end">
          <div className="w-full max-w-xl bg-[#111827] border-l border-gray-800 h-full p-6 overflow-y-auto space-y-5 animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                    {selectedAgentForModal.role_id}
                  </span>
                  <h2 className="text-base font-bold text-white">Specialist Activity &amp; Audit Detail</h2>
                </div>
                <span className="text-xs text-gray-400 mt-1 block">Group {selectedAgentForModal.group_id}: {groupDescriptions[selectedAgentForModal.group_id]}</span>
              </div>
              <button
                onClick={() => setSelectedAgentForModal(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Role / Responsibility & Current State */}
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
              <div>
                <span className="text-[10px] text-gray-400 font-mono uppercase">Responsibility</span>
                <div className="text-sm font-semibold text-white mt-0.5">
                  {selectedAgentForModal.responsibility || selectedAgentForModal.primary_task}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-gray-800">
                <span className="text-xs text-gray-400 font-mono">Current State</span>
                {getCognitiveBadge(selectedAgentForModal.status || selectedAgentForModal.cognitive_state)}
              </div>
            </div>

            {/* Verified Activity Summary */}
            <div>
              <span className="text-xs font-mono text-purple-400 block mb-2 font-bold uppercase tracking-wider">
                Verified Activity Summary
              </span>
              <div className="space-y-2.5 font-mono text-xs">
                <div className="p-3.5 rounded-lg bg-purple-950/30 border border-purple-800/40 text-purple-200">
                  <span className="text-[10px] text-purple-400 block mb-1 font-semibold">
                    LATEST EVENT {(selectedAgentForModal.heartbeat_at_utc || selectedAgentForModal.last_active_utc) ? `• ${selectedAgentForModal.heartbeat_at_utc || selectedAgentForModal.last_active_utc}` : ''}
                  </span>
                  {selectedAgentForModal.latest_event_summary || 'Registered / no recent activity'}
                  {selectedAgentForModal.evidence_source && (
                    <span className="text-[10px] text-gray-400 block mt-1.5">
                      Source: {selectedAgentForModal.evidence_source}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Operational Boundaries */}
            <div>
              <span className="text-xs font-mono text-amber-400 block mb-2 font-bold uppercase tracking-wider">
                Hard Security Boundary
              </span>
              <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-800/40 text-xs text-amber-200">
                {selectedAgentForModal.hard_boundary}
              </div>
            </div>

            {/* System Prompt Inspector */}
            <div>
              <span className="text-xs font-mono text-gray-400 block mb-2 font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-blue-400" />
                Specialist Prompt Instruction
              </span>
              <pre className="p-4 rounded-lg bg-gray-950 border border-gray-800 text-[11px] font-mono text-gray-300 whitespace-pre-wrap leading-relaxed">
                {selectedAgentForModal.prompt || "Role instruction loaded from Volume 03 catalog."}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
