import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Sparkles,
  Cpu,
  Flame,
  Search,
  Sliders,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api/client';
import { DynamicStrategy, AutonomousStatus, StrategyLifecycle } from '../types';

export const StrategyLabPage: React.FC = () => {
  const [strategies, setStrategies] = useState<DynamicStrategy[]>([]);
  const [autoStatus, setAutoStatus] = useState<AutonomousStatus | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isToggling, setIsToggling] = useState<boolean>(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const inFlightRef = useRef<boolean>(false);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setLoadError(null);
      const [stratsRes, statusRes] = await Promise.allSettled([
        api.getEvolutionStrategies(signal),
        api.getAutonomousStatus(signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (stratsRes.status === 'fulfilled') setStrategies(stratsRes.value);
      else errs.push(stratsRes.reason?.message || 'strategies failed');

      if (statusRes.status === 'fulfilled') setAutoStatus(statusRes.value);
      else errs.push(statusRes.reason?.message || 'autonomous status failed');

      if (errs.length > 0) setLoadError(errs.join(' | '));
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    const interval = setInterval(() => loadData(controller.signal), 4000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [loadData]);

  const handleGenerateStrategy = async () => {
    setIsGenerating(true);
    setActionFeedback(null);
    try {
      const created = await api.generateStrategyHypothesis();
      setActionFeedback({
        ok: true,
        text: `Synthesized ${created.strategy_id} (${created.name}) • Lifecycle: ${created.lifecycle}`,
      });
      await loadData();
    } catch (e: any) {
      setActionFeedback({ ok: false, text: `Strategy synthesis failed: ${e.message}` });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleSimultaneous = async () => {
    setActionFeedback(null);
    try {
      const res = await api.toggleSimultaneous();
      setActionFeedback({
        ok: true,
        text: `Simultaneous execution mode set to ${res.simultaneous_enabled ? 'ON' : 'OFF'}.`,
      });
      await loadData();
    } catch (e: any) {
      setActionFeedback({ ok: false, text: `Failed to toggle simultaneous mode: ${e.message}` });
    }
  };

  const handleStrategyAction = async (
    strategyId: string,
    action: 'ACTIVATE' | 'PAUSE' | 'DROP' | 'AUTO'
  ) => {
    if (
      action === 'DROP' &&
      !window.confirm(`Drop strategy ${strategyId}? This retires it from paper execution.`)
    ) {
      return;
    }
    if (
      action === 'ACTIVATE' &&
      !window.confirm(
        `Request paper-desk activation override for ${strategyId}? (Note: Live real-money trading remains disabled.)`
      )
    ) {
      return;
    }
    setActionLoadingId(strategyId);
    setActionFeedback(null);
    try {
      const updated = await api.setStrategyAction(strategyId, action);
      setActionFeedback({
        ok: true,
        text: `Action ${action} applied to ${strategyId}: lifecycle is now ${updated.lifecycle}.`,
      });
      await loadData();
    } catch (e: any) {
      setActionFeedback({ ok: false, text: `Action ${action} failed: ${e.message}` });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleAutonomous = async () => {
    setIsToggling(true);
    setActionFeedback(null);
    try {
      const res = await api.toggleAutonomous();
      setActionFeedback({
        ok: true,
        text: `Autonomous monitor desired state: ${res?.monitor_state || res?.desired_monitor_state || (res?.is_running ? 'RUNNING' : 'PAUSED')}`,
      });
      await loadData();
    } catch (e: any) {
      setActionFeedback({ ok: false, text: `Monitor toggle failed: ${e.message}` });
    } finally {
      setIsToggling(false);
    }
  };

  const handleTriggerScan = async () => {
    setIsScanning(true);
    setActionFeedback(null);
    try {
      const updated = await api.triggerAutonomousScan();
      setAutoStatus(updated);
      setActionFeedback({
        ok: true,
        text: `Manual scan completed. Total scans: ${updated.total_scans}.`,
      });
      await loadData();
    } catch (e: any) {
      setActionFeedback({ ok: false, text: `Scan failed: ${e.message}` });
    } finally {
      setIsScanning(false);
    }
  };

  const filteredStrategies = strategies.filter((strat) => {
    if (selectedFilter === 'ALL') return true;
    if (selectedFilter === 'PAPER_ACTIVE')
      return strat.lifecycle === 'PAPER_ACTIVE' || strat.lifecycle === 'CONFIDENT_ACTIVE';
    if (selectedFilter === 'INCUBATING') return strat.lifecycle === 'INCUBATING';
    if (selectedFilter === 'PROBATION') return strat.lifecycle === 'PROBATION';
    if (selectedFilter === 'RESEARCH')
      return ['DISCOVERED', 'GENERATED', 'RESEARCH', 'REVIEWING', 'BACKTESTING', 'VALIDATING', 'OUT_OF_SAMPLE', 'ROBUSTNESS_TESTING', 'COMPETITION', 'PAPER_QUALIFICATION'].includes(
        strat.lifecycle
      );
    if (selectedFilter === 'DROPPED')
      return ['DROPPED', 'RETIRED', 'REJECTED', 'PAUSED', 'SUSPENDED', 'QUARANTINED'].includes(
        strat.lifecycle
      );
    return true;
  });

  const getLifecycleBadge = (lifecycle: StrategyLifecycle) => {
    switch (lifecycle) {
      case 'PAPER_ACTIVE':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
            PAPER_ACTIVE
          </span>
        );
      case 'CONFIDENT_ACTIVE':
      case 'PROMOTION_ELIGIBLE':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
            {lifecycle} (LIVE LOCKED)
          </span>
        );
      case 'INCUBATING':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/40 font-mono">
            INCUBATING (PAPER)
          </span>
        );
      case 'PROBATION':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
            PROBATION
          </span>
        );
      case 'DROPPED':
      case 'REJECTED':
      case 'RETIRED':
      case 'SUSPENDED':
      case 'QUARANTINED':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-red-500/20 text-red-300 border border-red-500/40 font-mono">
            {lifecycle}
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-gray-800 text-gray-300 border border-gray-700 font-mono">
            {lifecycle}
          </span>
        );
    }
  };

  const getConfidenceBarColor = (score: number) => {
    if (score >= 75.0) return 'bg-emerald-500';
    if (score >= 60.0) return 'bg-blue-500';
    if (score >= 45.0) return 'bg-amber-500';
    return 'bg-red-500';
  };

  const simultaneous = autoStatus?.simultaneous_enabled ?? false;
  const loopAlive = autoStatus?.actual_loop_health?.task_alive;

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Strategy Lab & Paper Deployment</h1>
          <p className="text-sm text-gray-400 mt-1">
            Separates research candidates, CSCV/PBO qualification, and verified paper deployments. Live real-money execution remains disabled.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleGenerateStrategy}
            disabled={isGenerating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white transition"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            <span>{isGenerating ? 'Synthesizing...' : 'Spawn Hypothesis'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSimultaneous}
            disabled={!autoStatus}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition ${
              simultaneous
                ? 'bg-blue-950/60 border-blue-600 text-blue-300'
                : 'bg-gray-900 border-gray-700 text-gray-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Simultaneous: {autoStatus ? (simultaneous ? 'ON' : 'OFF') : 'UNKNOWN'}</span>
          </button>

          <button
            type="button"
            onClick={handleTriggerScan}
            disabled={isScanning}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200 transition"
          >
            <Search className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Scan Now</span>
          </button>

          <button
            type="button"
            onClick={handleToggleAutonomous}
            disabled={isToggling || !autoStatus}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition disabled:opacity-50 ${
              autoStatus?.is_running
                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {autoStatus?.is_running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoStatus?.is_running ? 'Pause Monitor' : 'Resume Monitor'}</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>Backend telemetry error: {loadError}</span>
        </div>
      )}

      {actionFeedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-mono ${
            actionFeedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {actionFeedback.text}
        </div>
      )}

      {/* 5-Stage Governance Pipeline Banner */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-4 text-xs text-gray-300">
        <span className="font-mono text-[10px] uppercase text-gray-500 block mb-1">
          Required Governance Progression (No Step Auto-Unlocks Live Money)
        </span>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-700">1. Research &amp; Review</span>
          <span>→</span>
          <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-700">2. CSCV/PBO Qualification</span>
          <span>→</span>
          <span className="px-2 py-0.5 rounded bg-blue-950/60 border border-blue-800 text-blue-300">3. Paper Deployment</span>
          <span>→</span>
          <span className="px-2 py-0.5 rounded bg-gray-900 border border-gray-700">4. Live Eligibility</span>
          <span>→</span>
          <span className="px-2 py-0.5 rounded bg-rose-950/60 border border-rose-800 text-rose-300">5. Live Auth (Disabled: $0.00 Budget)</span>
        </div>
      </div>

      {/* Live Autonomous Monitor Status Card */}
      <div className="bg-gradient-to-r from-blue-950/40 via-purple-950/30 to-gray-900 border border-blue-900/40 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`p-3 rounded-xl border ${
                autoStatus?.is_running
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              }`}
            >
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold text-white">Autonomous Strategy Monitor</span>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full font-mono ${
                    autoStatus
                      ? autoStatus.is_running
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-gray-800 text-gray-400 border border-gray-700'
                  }`}
                >
                  {autoStatus ? (autoStatus.desired_monitor_state || (autoStatus.is_running ? 'RUNNING' : 'PAUSED')) : 'UNAVAILABLE'}
                </span>
                <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-gray-900 border border-gray-700 text-gray-300">
                  Loop Task: {autoStatus ? (loopAlive ? 'ALIVE' : 'STOPPED') : 'UNKNOWN'}
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono rounded-full border ${
                    autoStatus?.order_execution_allowed
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  Orders: {autoStatus ? (autoStatus.order_execution_allowed ? 'ALLOWED' : 'BLOCKED') : 'UNKNOWN'}
                </span>
              </div>
              <p className="text-xs text-gray-300 mt-1">
                {autoStatus?.loop_vs_execution_note || 'Monitor telemetry unavailable.'}
              </p>
              {autoStatus?.blocking_reasons && autoStatus.blocking_reasons.length > 0 && (
                <p className="text-[11px] font-mono text-amber-300 mt-1">
                  Blockers: {autoStatus.blocking_reasons.join(' • ')}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs text-gray-300">
            <div>
              <span className="text-gray-500 block text-[10px]">TOTAL SCANS</span>
              <span className="text-base font-bold text-white">{autoStatus ? autoStatus.total_scans : '—'}</span>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px]">CANDIDATES</span>
              <span className="text-base font-bold text-purple-400">
                {autoStatus?.research_candidates_count ?? strategies.length}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px]">QUALIFIED</span>
              <span className="text-base font-bold text-blue-400">
                {autoStatus?.qualified_strategies_count ?? '—'}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px]">PAPER DEPLOYED</span>
              <span className="text-base font-bold text-emerald-400">
                {autoStatus?.verified_active_paper_deployments_count ?? '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Latest Signal */}
        <div className="mt-5 pt-5 border-t border-gray-800/80 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-gray-950/60 border border-gray-800/80 rounded-lg p-3.5">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
              <span className="font-medium text-gray-300 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                Last Recorded Signal
              </span>
              <span className="text-[11px] font-mono text-gray-500">
                {autoStatus?.last_signal?.timestamp_utc
                  ? new Date(autoStatus.last_signal.timestamp_utc).toLocaleString()
                  : 'None recorded'}
              </span>
            </div>
            {autoStatus?.last_signal ? (
              <div className="font-mono text-xs space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                      autoStatus.last_signal.action === 'BUY'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-red-500/20 text-red-400 border border-red-500/30'
                    }`}
                  >
                    {autoStatus.last_signal.action} {autoStatus.last_signal.quantity} {autoStatus.last_signal.symbol}
                  </span>
                  <span className="text-gray-400">@ ${autoStatus.last_signal.price.toFixed(2)}</span>
                  <span className="text-purple-400 text-[11px]">[{autoStatus.last_signal.strategy_id}]</span>
                </div>
                <div className="text-gray-300 text-[11px]">
                  {autoStatus.last_signal.reason} (RSI: {autoStatus.last_signal.rsi})
                </div>
              </div>
            ) : (
              <div className="text-xs text-gray-500 font-mono py-1">No signal recorded yet.</div>
            )}
          </div>

          <div className="bg-gray-950/60 border border-gray-800/80 rounded-lg p-3.5">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
              <span className="font-medium text-purple-300">Last Autonomous Trade Rationale</span>
              <span className="text-[10px] font-mono text-gray-500">
                {autoStatus?.last_scan_utc ? `Last scan: ${new Date(autoStatus.last_scan_utc).toLocaleTimeString()}` : 'No scan yet'}
              </span>
            </div>
            <p className="text-xs text-gray-300 italic font-sans leading-relaxed">
              {autoStatus?.last_trade?.rationale || 'No autonomous trade executed yet.'}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-800 pb-3 overflow-x-auto text-xs font-medium">
        {[
          { id: 'ALL', label: `All (${strategies.length})` },
          {
            id: 'PAPER_ACTIVE',
            label: `Paper Active / Confident (${strategies.filter((s) => s.lifecycle === 'PAPER_ACTIVE' || s.lifecycle === 'CONFIDENT_ACTIVE').length})`,
          },
          { id: 'INCUBATING', label: `Incubating (${strategies.filter((s) => s.lifecycle === 'INCUBATING').length})` },
          { id: 'PROBATION', label: `Probation (${strategies.filter((s) => s.lifecycle === 'PROBATION').length})` },
          {
            id: 'RESEARCH',
            label: `Research / Pipeline (${strategies.filter((s) => ['DISCOVERED', 'GENERATED', 'RESEARCH', 'REVIEWING', 'BACKTESTING', 'VALIDATING', 'OUT_OF_SAMPLE', 'ROBUSTNESS_TESTING', 'COMPETITION', 'PAPER_QUALIFICATION'].includes(s.lifecycle)).length})`,
          },
          {
            id: 'DROPPED',
            label: `Paused / Rejected / Dropped (${strategies.filter((s) => ['DROPPED', 'RETIRED', 'REJECTED', 'PAUSED', 'SUSPENDED', 'QUARANTINED'].includes(s.lifecycle)).length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSelectedFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap ${
              selectedFilter === tab.id
                ? 'bg-blue-600 text-white font-bold'
                : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Strategy Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filteredStrategies.map((strat) => (
          <div
            key={strat.strategy_id}
            className="bg-[#111827] border border-gray-800 rounded-xl p-5 flex flex-col justify-between transition hover:border-gray-700"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-[9px] font-bold rounded bg-gray-800 text-purple-300 font-mono border border-gray-700">
                      {strat.factor_type}
                    </span>
                    <h3 className="text-base font-bold text-white tracking-tight">{strat.name}</h3>
                  </div>
                  <span className="text-[11px] font-mono text-gray-400">
                    {strat.strategy_id} • v{strat.version || '1.0.0'}
                  </span>
                </div>
                {getLifecycleBadge(strat.lifecycle)}
              </div>

              {/* Mathematical Heuristic Score (Not statistical probability of live profit) */}
              <div className="my-3 bg-gray-900/80 border border-gray-800 rounded-lg p-3">
                <div className="flex items-center justify-between text-xs mb-1.5 font-mono">
                  <span className="text-gray-400">Heuristic Score (0-100 scale, not live reliability):</span>
                  <span className="font-bold text-sm text-white">{strat.confidence_score.toFixed(1)}</span>
                </div>
                <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-2 rounded-full transition-all duration-500 ${getConfidenceBarColor(strat.confidence_score)}`}
                    style={{ width: `${Math.min(100, Math.max(0, strat.confidence_score))}%` }}
                  />
                </div>
                <p className="text-[11px] text-gray-300 italic mt-2 leading-relaxed">
                  {strat.confidence_rationale}
                </p>
              </div>

              <div className="mb-3 text-xs">
                <span className="text-gray-500 block text-[10px] font-mono mb-0.5">HYPOTHESIS</span>
                <p className="text-gray-300 text-xs leading-relaxed bg-gray-900/40 p-2.5 rounded-lg border border-gray-800/60">
                  {strat.hypothesis}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2 font-mono text-xs my-3 text-center">
                <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                  <span className="text-[10px] text-gray-500 block">WIN RATE</span>
                  <span className="font-bold text-white">{strat.win_rate}%</span>
                </div>
                <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                  <span className="text-[10px] text-gray-500 block">SHARPE</span>
                  <span className="font-bold text-emerald-400">{strat.sharpe_ratio.toFixed(2)}</span>
                </div>
                <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                  <span className="text-[10px] text-gray-500 block">MAX DD</span>
                  <span className="font-bold text-amber-400">{strat.max_drawdown_pct}%</span>
                </div>
                <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                  <span className="text-[10px] text-gray-500 block">TRADES</span>
                  <span className="font-bold text-gray-200">{strat.total_trades}</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs font-mono text-gray-400 mt-2">
                <div className="flex flex-wrap gap-1">
                  {strat.universe.map((sym) => (
                    <span key={sym} className="px-1.5 py-0.5 rounded text-[10px] bg-gray-900 border border-gray-800 text-gray-300">
                      {sym}
                    </span>
                  ))}
                </div>
                <span className="text-white font-bold">{strat.timeframe}</span>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-gray-400 font-mono flex items-center gap-1">
                  <Sliders className="w-3 h-3 text-blue-400" />
                  Controls:
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStrategyAction(strat.strategy_id, 'ACTIVATE')}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-emerald-600/30 hover:bg-emerald-600/50 disabled:opacity-50 text-emerald-300 border border-emerald-500/40"
                  >
                    Activate (Paper)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStrategyAction(strat.strategy_id, 'PAUSE')}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-amber-600/30 hover:bg-amber-600/50 disabled:opacity-50 text-amber-300 border border-amber-500/40"
                  >
                    Pause
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStrategyAction(strat.strategy_id, 'DROP')}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-red-600/30 hover:bg-red-600/50 disabled:opacity-50 text-red-300 border border-red-500/40"
                  >
                    Drop
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStrategyAction(strat.strategy_id, 'AUTO')}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-300 border border-gray-700"
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setActionLoadingId(strat.strategy_id);
                      setActionFeedback(null);
                      try {
                        const res = await api.qualifyStrategy(strat.strategy_id);
                        setActionFeedback({
                          ok: Boolean(res?.qualified),
                          text: `Qualification for ${strat.strategy_id}: ${res?.qualified ? 'PASSED' : 'FAILED'} ${res?.summary || ''}`,
                        });
                        await loadData();
                      } catch (e: any) {
                        setActionFeedback({ ok: false, text: `Qualification failed: ${e?.message}` });
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-blue-600/30 hover:bg-blue-600/50 disabled:opacity-50 text-blue-300 border border-blue-500/40"
                  >
                    Qualify
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setActionLoadingId(strat.strategy_id);
                      setActionFeedback(null);
                      try {
                        const res = await api.deployStrategyToPaper(strat.strategy_id);
                        setActionFeedback({
                          ok: true,
                          text: `Deployed ${strat.strategy_id} to paper execution: ${JSON.stringify(res).slice(0, 140)}`,
                        });
                        await loadData();
                      } catch (e: any) {
                        setActionFeedback({ ok: false, text: `Deploy to paper blocked: ${e?.message}` });
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-purple-600/30 hover:bg-purple-600/50 disabled:opacity-50 text-purple-300 border border-purple-500/40"
                  >
                    Deploy Paper
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredStrategies.length === 0 && (
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-12 text-center font-mono text-xs text-gray-500">
          No strategies match filter "{selectedFilter}".
        </div>
      )}
    </div>
  );
};
