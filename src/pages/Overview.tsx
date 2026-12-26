import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Shield,
  Cpu,
  RefreshCw,
  AlertTriangle,
  Play,
  Pause,
  Bot,
  Flame,
  Calendar,
} from 'lucide-react';
import { api } from '../api/client';
import { SystemHealth, SystemState, SystemResources, GuardianStatus, PaperPortfolioResponse, AutonomousStatus } from '../types';

export const OverviewPage: React.FC = () => {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [sysState, setSysState] = useState<SystemState | null>(null);
  const [resources, setResources] = useState<SystemResources | null>(null);
  const [guardian, setGuardian] = useState<GuardianStatus | null>(null);
  const [portfolio, setPortfolio] = useState<PaperPortfolioResponse | null>(null);
  const [autoStatus, setAutoStatus] = useState<AutonomousStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const inFlightRef = useRef<boolean>(false);

  const fetchAll = useCallback(async (isManual: boolean = false, signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      if (isManual) setIsSyncing(true);
      setError(null);
      const [h, s, r, g, p, a] = await Promise.allSettled([
        api.getHealth(signal),
        api.getSystemState(signal),
        api.getResources(signal),
        api.getGuardianStatus(signal),
        api.getPortfolio('paper', signal),
        api.getAutonomousStatus(signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (h.status === 'fulfilled') setHealth(h.value);
      else errs.push(`health: ${h.reason?.message || 'failed'}`);
      if (s.status === 'fulfilled') setSysState(s.value);
      else errs.push(`state: ${s.reason?.message || 'failed'}`);
      if (r.status === 'fulfilled') setResources(r.value);
      else errs.push(`resources: ${r.reason?.message || 'failed'}`);
      if (g.status === 'fulfilled') setGuardian(g.value);
      else errs.push(`guardian: ${g.reason?.message || 'failed'}`);
      if (p.status === 'fulfilled') setPortfolio(p.value);
      else errs.push(`portfolio: ${p.reason?.message || 'failed'}`);
      if (a.status === 'fulfilled') setAutoStatus(a.value);
      else errs.push(`autonomous: ${a.reason?.message || 'failed'}`);

      if (errs.length > 0) setError(errs.join(' | '));
      setLastSyncTime(new Date().toLocaleTimeString());
    } finally {
      inFlightRef.current = false;
      if (isManual) setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchAll(true, controller.signal);
    const interval = setInterval(() => fetchAll(false, controller.signal), 4000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [fetchAll]);

  const handleTogglePause = async () => {
    if (!sysState) return;
    setActionMsg(null);
    try {
      if (sysState.is_paused) {
        await api.resumeSystem();
        setActionMsg('System entries resumed.');
      } else {
        await api.pauseSystem('Operator manual toggle from dashboard', 'WebOperator');
        setActionMsg('System entries paused.');
      }
      await fetchAll(true);
    } catch (e: any) {
      setActionMsg(`Pause/resume failed: ${e.message}`);
    }
  };

  const handleToggleWeekendReplay = async () => {
    setActionMsg(null);
    try {
      const res = await api.toggleWeekendReplay();
      setActionMsg(`Weekend replay mode: ${res.weekend_replay_mode ? 'ON' : 'OFF'}`);
      await fetchAll(true);
    } catch (e: any) {
      setActionMsg(`Toggle failed: ${e.message}`);
    }
  };

  const marketPhase = autoStatus?.market_calendar?.market_phase || autoStatus?.market_phase || 'UNKNOWN';
  const isRegularOpen = Boolean(autoStatus?.market_calendar?.is_regular_market_open);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Institutional Control Plane</h1>
          <p className="text-sm text-gray-400 mt-1">
            Live telemetry from Project Sukoon FastAPI backend. No fabricated balances or equity curves.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-gray-400 font-mono bg-gray-900 border border-gray-800 px-3 py-1.5 rounded-lg">
            <span className={`w-2 h-2 rounded-full ${error ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'}`} />
            <span>Sync: {lastSyncTime || 'Connecting...'}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchAll(true)}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={handleTogglePause}
            disabled={!sysState}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition disabled:opacity-50 ${
              sysState?.is_paused
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-amber-600 hover:bg-amber-500 text-white'
            }`}
          >
            {sysState?.is_paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{sysState?.is_paused ? 'Resume System' : 'Pause Entries'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-3 text-xs font-mono">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>Backend Telemetry Notice: {error}</span>
        </div>
      )}

      {actionMsg && (
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs font-mono">
          {actionMsg}
        </div>
      )}

      {/* US Market Calendar Banner */}
      <div
        className={`border rounded-xl p-5 transition ${
          isRegularOpen
            ? 'bg-gradient-to-r from-emerald-950/30 via-gray-900 to-gray-900 border-emerald-800/40'
            : 'bg-gradient-to-r from-amber-950/30 via-gray-900 to-gray-900 border-amber-800/40'
        }`}
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`p-2.5 rounded-xl border mt-0.5 ${
                isRegularOpen
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              }`}
            >
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">US Market Schedule (NYSE / NASDAQ)</span>
                <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-gray-900 text-amber-300 border border-amber-500/30 font-mono">
                  {marketPhase}
                </span>
              </div>
              <p className="text-xs text-gray-300 mt-1">
                {autoStatus?.loop_vs_execution_note || 'Market session and execution readiness loaded from backend.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right font-mono text-xs hidden sm:block">
              <span className="text-gray-500 block text-[10px]">US EASTERN TIME</span>
              <span className="text-gray-200">{autoStatus?.market_calendar?.us_eastern_time || 'UNAVAILABLE'}</span>
            </div>
            <div className="text-right font-mono text-xs hidden sm:block">
              <span className="text-gray-500 block text-[10px]">INDIA STANDARD TIME</span>
              <span className="text-blue-400 font-semibold">
                {autoStatus?.market_calendar?.indian_standard_time || 'UNAVAILABLE'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleWeekendReplay}
              disabled={!autoStatus}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition disabled:opacity-50 ${
                autoStatus?.weekend_replay_mode
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                  : 'bg-gray-900 hover:bg-gray-800 text-gray-300 border-gray-700'
              }`}
            >
              {autoStatus?.weekend_replay_mode ? 'Replay Simulator: ON' : 'Replay Simulator: OFF'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards (No fabricated fallbacks) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">System Health</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-xl font-bold ${health?.status === 'HEALTHY' ? 'text-emerald-400' : 'text-amber-400'}`}>
              {health?.status || 'UNAVAILABLE'}
            </span>
            <span className="text-xs font-mono text-gray-400">({health?.environment || 'UNKNOWN'})</span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            {sysState
              ? sysState.safe_mode
                ? 'SAFE_MODE active'
                : sysState.is_paused
                ? 'Trading PAUSED by operator'
                : 'Operator pause inactive'
              : 'System state unavailable'}
          </p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">Paper Account Equity</span>
            <span className="text-xs font-mono text-blue-400">Alpaca Paper</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-xl font-bold text-white font-mono">
              {portfolio ? `$${portfolio.equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : 'UNAVAILABLE'}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1 font-mono">
            Cash: {portfolio ? `$${portfolio.cash.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : 'UNAVAILABLE'}
          </p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">Guardian Risk Engine</span>
            <Shield className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-xl font-bold ${guardian?.kill_switch_active ? 'text-rose-400' : 'text-white'}`}>
              {guardian ? (guardian.kill_switch_active ? 'KILL SWITCH' : 'ACTIVE') : 'UNAVAILABLE'}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1 font-mono">
            Vetoes Today: {guardian ? guardian.veto_count_today : '—'} • Cash-Only:{' '}
            {guardian ? String(guardian.cash_only_enforced) : '—'}
          </p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">Model Runtime</span>
            <Cpu className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-xl font-bold ${
                resources?.cortex?.connected || resources?.llama_server_status === 'ONLINE_READY'
                  ? 'text-emerald-400'
                  : resources?.cortex?.is_mock
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            >
              {resources?.cortex?.status || resources?.llama_server_status || 'UNAVAILABLE'}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1 truncate">
            {resources?.cortex?.connected
              ? `${resources.cortex.provider} • ${resources.cortex.model_id}`
              : resources?.cortex?.reason || resources?.active_model_id || 'Cortex provider status unavailable'}
          </p>
        </div>
      </div>

      {/* Autonomous Quant Strategy Live Monitor */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800 pb-3">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-lg border ${
                autoStatus?.is_running
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              }`}
            >
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">Autonomous Strategy Monitor</span>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-gray-900 text-gray-200 border border-gray-700 font-mono">
                  {autoStatus ? (autoStatus.desired_monitor_state || (autoStatus.is_running ? 'RUNNING' : 'PAUSED')) : 'UNAVAILABLE'}
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full font-mono border ${
                    autoStatus?.order_execution_allowed
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  Orders: {autoStatus ? (autoStatus.order_execution_allowed ? 'ALLOWED' : 'BLOCKED') : 'UNKNOWN'}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">
                {autoStatus?.blocking_reasons && autoStatus.blocking_reasons.length > 0
                  ? `Blockers: ${autoStatus.blocking_reasons.join(' • ')}`
                  : 'No execution blockers reported.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-gray-400">
            <span>
              Scans: <strong className="text-white">{autoStatus ? autoStatus.total_scans : '—'}</strong>
            </span>
            <span>
              Verified Paper Deployments:{' '}
              <strong className="text-emerald-400">
                {autoStatus ? autoStatus.verified_active_paper_deployments_count ?? autoStatus.active_strategies_count : '—'}
              </strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3 pt-1">
          <div className="flex items-start gap-2.5 text-xs">
            <Flame className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <span className="text-gray-400 block text-[11px] font-mono">LAST RECORDED SIGNAL</span>
              {autoStatus?.last_signal ? (
                <span className="font-mono text-white">
                  <strong className={autoStatus.last_signal.action === 'BUY' ? 'text-emerald-400' : 'text-red-400'}>
                    {autoStatus.last_signal.action} {autoStatus.last_signal.quantity} {autoStatus.last_signal.symbol}
                  </strong>{' '}
                  @ ${autoStatus.last_signal.price.toFixed(2)} ({autoStatus.last_signal.reason})
                </span>
              ) : (
                <span className="text-gray-500 font-mono">No signal recorded.</span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs">
            <div>
              <span className="text-gray-400 block text-[11px] font-mono">LAST AUTONOMOUS TRADE</span>
              <p className="text-gray-300 text-[11px] leading-relaxed font-mono">
                {autoStatus?.last_trade
                  ? `${autoStatus.last_trade.action} ${autoStatus.last_trade.quantity} ${autoStatus.last_trade.symbol} @ $${autoStatus.last_trade.fill_price}`
                  : 'No autonomous trade recorded.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Open Positions Table */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-white mb-4">Active Paper Positions (Alpaca Paper)</h2>
        {!portfolio ? (
          <div className="py-8 text-center text-xs text-rose-300 font-mono">
            Portfolio positions unavailable until /api/v1/portfolio/paper responds.
          </div>
        ) : Object.keys(portfolio.positions).length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-400 border-b border-gray-800 pb-2">
                <tr>
                  <th className="py-2 pr-3">Symbol</th>
                  <th className="py-2 pr-3">Shares</th>
                  <th className="py-2 pr-3">Cost Basis</th>
                  <th className="py-2">Cost-Basis Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60 font-mono text-xs">
                {Object.entries(portfolio.positions).map(([sym, qty]) => {
                  const cost = portfolio.cost_basis?.[sym];
                  return (
                    <tr key={sym} className="hover:bg-gray-800/30">
                      <td className="py-3 pr-3 font-bold text-blue-400">{sym}</td>
                      <td className="py-3 pr-3 text-white">{qty}</td>
                      <td className="py-3 pr-3 text-gray-300">{cost != null ? `$${cost.toFixed(2)}` : 'UNAVAILABLE'}</td>
                      <td className="py-3 text-emerald-400">{cost != null ? `$${(qty * cost).toFixed(2)}` : 'UNAVAILABLE'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-gray-500 font-mono">
            No active positions open.
          </div>
        )}
      </div>
    </div>
  );
};
