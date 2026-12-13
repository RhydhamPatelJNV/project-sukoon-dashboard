import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  CheckCircle,
  Activity,
  BrainCircuit,
  Eye,
  X,
  RefreshCw,
  Send,
  AlertTriangle,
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
  const [agentsError, setAgentsError] = useState<string | null>(null);

  const [cortexStatus, setCortexStatus] = useState<CortexStatus | null>(null);
  const [cortexChecking, setCortexChecking] = useState<boolean>(true);
  const [cortexStatusError, setCortexStatusError] = useState<string | null>(null);
  const [chatPrompt, setChatPrompt] = useState<string>('');
  const [chatBusy, setChatBusy] = useState<boolean>(false);
  const [chatResult, setChatResult] = useState<CortexChatResponse | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const agentsInFlightRef = useRef<boolean>(false);
  const cortexInFlightRef = useRef<boolean>(false);

  const groups = [
    'ALL', 'G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'G07',
    'G08', 'G09', 'G10', 'G11', 'G12', 'G13', 'G14', 'G15',
  ];

  // Aligned 1:1 with backend sukoon/cortex/catalog.py group responsibilities
  const groupDescriptions: Record<string, string> = {
    G01: 'Market data ingestion, provider connection/heartbeat & payload integrity',
    G02: 'Trend, momentum persistence & directional structure',
    G03: 'Return distribution, tail behaviour & volatility estimation',
    G04: 'SEC EDGAR filings, accruals & fundamental accounting',
    G05: 'News ingestion, publisher allowlist & event extraction',
    G06: 'Volatility & market regime classification',
    G07: 'Evidence normalization, reliability & independence scoring',
    G08: 'Falsifiable hypothesis proposal & strategy specification',
    G09: 'Point-in-time completeness & deterministic event-driven replay',
    G10: 'Rolling train/validation/test evaluation & holdout protection',
    G11: 'Paper adapter submission & expected-vs-observed fill comparison',
    G12: 'Environment/account verification & quote/risk gatekeeping',
    G13: 'Live authorization scope, Guardian-authorized order transmission, broker reconciliation, execution-quality measurement and recovery coordination',
    G14: 'Outcome attribution, failure-cluster investigation, sandbox-only strategy evolution, experiment records, champion/challenger comparison, drift detection and rollback verification',
    G15: 'Adversarial debate, overfitting investigation and independent protection',
  };

  const groupRoleCounts = agents.reduce((acc, a) => {
    acc[a.group_id] = (acc[a.group_id] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const loadAgents = useCallback(async (signal?: AbortSignal) => {
    if (agentsInFlightRef.current) return;
    agentsInFlightRef.current = true;
    try {
      setAgentsError(null);
      const data = await api.getAgents(selectedGroup === 'ALL' ? undefined : selectedGroup, signal);
      if (signal?.aborted) return;
      setAgents(data);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setAgentsError(err?.message || 'Unable to load specialist registry from backend.');
    } finally {
      agentsInFlightRef.current = false;
      setLoading(false);
    }
  }, [selectedGroup]);

  const loadCortexStatus = useCallback(async (refresh: boolean = false, signal?: AbortSignal) => {
    if (cortexInFlightRef.current) return;
    cortexInFlightRef.current = true;
    setCortexChecking(true);
    setCortexStatusError(null);
    try {
      const statusData = await api.getCortexStatus(refresh, signal);
      if (signal?.aborted) return;
      setCortexStatus(statusData);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setCortexStatusError(err?.message || 'Unable to check Cortex status from backend.');
    } finally {
      cortexInFlightRef.current = false;
      setCortexChecking(false);
    }
  }, []);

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
    const controller = new AbortController();
    loadAgents(controller.signal);
    const interval = setInterval(() => loadAgents(controller.signal), 5000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [loadAgents]);

  useEffect(() => {
    const controller = new AbortController();
    loadCortexStatus(false, controller.signal);
    const interval = setInterval(() => loadCortexStatus(false, controller.signal), 30000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [loadCortexStatus]);

  const normalizeState = (a: SpecialistRole): string => {
    if (agentsError && agents.length === 0) return 'UNAVAILABLE';
    const raw = (a.status || a.cognitive_state || 'REGISTERED_IDLE').toUpperCase();
    return raw;
  };

  const stateCounts = agents.reduce(
    (acc, a) => {
      const st = normalizeState(a);
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const filteredAgents = agents.filter((a) => {
    const resp = a.responsibility || a.primary_task || '';
    const summary = a.latest_event_summary || '';
    const matchesSearch =
      a.role_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      resp.toLowerCase().includes(searchTerm.toLowerCase()) ||
      summary.toLowerCase().includes(searchTerm.toLowerCase());

    const st = normalizeState(a);
    const matchesState = selectedStateFilter === 'ALL' || st === selectedStateFilter;
    return matchesSearch && matchesState;
  });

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
      case 'UNAVAILABLE':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-950/60 text-rose-300 border border-rose-700/50">
            UNAVAILABLE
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
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <BrainCircuit className="w-7 h-7 text-purple-400" />
            <span>Specialist Registry &amp; Activity Monitor</span>
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            {agents.length > 0
              ? `${agents.length} registered specialist roles (${selectedGroup === 'ALL' ? 'all 15 groups' : selectedGroup}). Registered roles remain REGISTERED_IDLE unless backed by real execution evidence.`
              : 'Specialist registry loaded from backend /api/v1/agents.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-gray-300">
          <div
            className={`px-3 py-1.5 rounded-lg flex items-center gap-2 border ${
              cortexChecking && !cortexStatus
                ? 'bg-gray-900 border-gray-800 text-gray-300'
                : cortexStatus?.connected
                ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                : cortexStatus?.is_mock
                ? 'bg-amber-950/40 border-amber-700/50 text-amber-300'
                : 'bg-rose-950/40 border-rose-700/50 text-rose-300'
            }`}
          >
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
            type="button"
            onClick={() => loadCortexStatus(true)}
            disabled={cortexChecking}
            className="bg-gray-900 hover:bg-gray-800 disabled:opacity-50 border border-gray-700 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-gray-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cortexChecking ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
        </div>
      </div>

      {agentsError && (
        <div className="rounded-xl p-4 border bg-rose-950/30 border-rose-700/50 text-rose-200 text-xs font-mono flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>Registry load failed: {agentsError}</span>
        </div>
      )}

      {(cortexStatusError || (cortexStatus && !cortexStatus.connected)) && (
        <div
          className={`rounded-xl p-4 border flex items-start gap-3 text-xs ${
            cortexStatus?.is_mock
              ? 'bg-amber-950/30 border-amber-700/50 text-amber-200'
              : 'bg-rose-950/30 border-rose-700/50 text-rose-200'
          }`}
        >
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

      {/* Honest Runtime State Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs font-mono">
        {[
          { label: 'REGISTERED', val: agents.length, cls: 'text-white' },
          { label: 'IDLE', val: stateCounts['REGISTERED_IDLE'] || 0, cls: 'text-gray-300' },
          { label: 'QUEUED', val: stateCounts['QUEUED'] || 0, cls: 'text-sky-300' },
          { label: 'RUNNING', val: stateCounts['RUNNING'] || 0, cls: 'text-purple-300' },
          { label: 'COMPLETED', val: stateCounts['COMPLETED'] || 0, cls: 'text-emerald-300' },
          { label: 'FAILED', val: stateCounts['FAILED'] || 0, cls: 'text-rose-300' },
        ].map((box) => (
          <div key={box.label} className="bg-[#111827] border border-gray-800 rounded-lg p-3">
            <span className="text-[10px] text-gray-500 block">{box.label}</span>
            <span className={`text-lg font-bold ${box.cls}`}>{agentsError && agents.length === 0 ? 'UNAVAILABLE' : box.val}</span>
          </div>
        ))}
      </div>

      {/* Cortex Test Console */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-gray-200">Cortex Diagnostic Probe</span>
          <span className="text-[11px] font-mono text-gray-400">
            {cortexStatus?.checked_at_utc ? `Checked: ${new Date(cortexStatus.checked_at_utc).toLocaleTimeString()}` : 'Not checked'}
          </span>
        </div>
        <form onSubmit={handleSendCortexChat} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={chatPrompt}
            onChange={(e) => setChatPrompt(e.target.value)}
            placeholder="Send diagnostic prompt to POST /api/v1/cortex/chat..."
            className="flex-1 bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={chatBusy || !chatPrompt.trim()}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{chatBusy ? 'Sending...' : 'Probe Cortex'}</span>
          </button>
        </form>
        {chatError && <div className="text-xs font-mono text-rose-300">{chatError}</div>}
        {chatResult && (
          <div className="p-3 rounded-lg bg-gray-950 border border-gray-800 text-xs font-mono text-gray-200 space-y-1">
            <div className="text-[10px] text-gray-400">
              Status: {chatResult.status} • {chatResult.provider} ({chatResult.model_id}) • Tokens: {chatResult.tokens_used}
            </div>
            <p className="text-gray-200 font-sans">{chatResult.response}</p>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search specialist ID, responsibility, or latest activity..."
            className="w-full bg-[#111827] border border-gray-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={selectedGroup}
          onChange={(e) => setSelectedGroup(e.target.value)}
          className="bg-[#111827] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
        >
          {groups.map((g) => (
            <option key={g} value={g}>
              {g === 'ALL'
                ? `All Groups (G01–G15 • ${agents.length} roles)`
                : `${g} (${groupRoleCounts[g] ?? 0}): ${groupDescriptions[g] || ''}`}
            </option>
          ))}
        </select>
        <select
          value={selectedStateFilter}
          onChange={(e) => setSelectedStateFilter(e.target.value)}
          className="bg-[#111827] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
        >
          <option value="ALL">All States</option>
          <option value="REGISTERED_IDLE">REGISTERED_IDLE</option>
          <option value="QUEUED">QUEUED</option>
          <option value="RUNNING">RUNNING</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="FAILED">FAILED</option>
        </select>
      </div>

      {/* Specialist Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredAgents.map((agent) => (
          <button
            key={agent.role_id}
            type="button"
            onClick={() => setSelectedAgentForModal(agent)}
            className="text-left bg-[#111827] border border-gray-800 hover:border-gray-700 rounded-xl p-4 space-y-2.5 transition"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-blue-400 font-mono">{agent.role_id}</span>
                <span className="ml-2 text-[10px] font-mono text-gray-500">{agent.group_id} • {agent.role_type}</span>
              </div>
              {getCognitiveBadge(normalizeState(agent))}
            </div>
            <p className="text-xs text-gray-200 line-clamp-2">{agent.responsibility || agent.primary_task}</p>
            <div className="text-[11px] font-mono text-gray-400">
              Latest: {agent.latest_event_summary || 'No execution events recorded'}
            </div>
            <div className="text-[10px] font-mono text-gray-500 flex justify-between pt-1 border-t border-gray-800/80">
              <span>Heartbeat: {agent.heartbeat_at_utc ? new Date(agent.heartbeat_at_utc).toLocaleTimeString() : 'None'}</span>
              <span>Source: {agent.evidence_source || 'Catalog'}</span>
            </div>
          </button>
        ))}
      </div>

      {!loading && filteredAgents.length === 0 && (
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-8 text-center text-xs font-mono text-gray-500">
          {agentsError ? 'Specialists unavailable due to backend error.' : 'No specialists match the current filters.'}
        </div>
      )}

      {/* Detail Modal */}
      {selectedAgentForModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#111827] border border-gray-800 rounded-2xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white font-mono">{selectedAgentForModal.role_id}</h2>
                <p className="text-xs text-gray-400">
                  {selectedAgentForModal.group_id}: {groupDescriptions[selectedAgentForModal.group_id] || 'Specialist Group'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close specialist details"
                onClick={() => setSelectedAgentForModal(null)}
                className="p-1.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div><strong className="text-gray-400">Primary Task:</strong> <span className="text-gray-200">{selectedAgentForModal.primary_task}</span></div>
              <div><strong className="text-gray-400">Hard Boundary:</strong> <span className="text-amber-300">{selectedAgentForModal.hard_boundary}</span></div>
              <div><strong className="text-gray-400">Status:</strong> <span className="font-mono text-white">{normalizeState(selectedAgentForModal)}</span></div>
              <div><strong className="text-gray-400">Heartbeat:</strong> <span className="font-mono text-gray-300">{selectedAgentForModal.heartbeat_at_utc || 'None'}</span></div>
              <div><strong className="text-gray-400">Latest Event:</strong> <span className="text-gray-300">{selectedAgentForModal.latest_event_summary || 'None'}</span></div>
              <div><strong className="text-gray-400">Evidence Source:</strong> <span className="font-mono text-gray-300">{selectedAgentForModal.evidence_source || 'None'}</span></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
