import React, { useEffect, useState } from 'react';
import { 
  Play, 
  Pause, 
  RefreshCw, 
  Sparkles, 
  Cpu, 
  BarChart3, 
  CheckCircle2, 
  Flame, 
  Search,
  PlusCircle,
  Sliders,
  TrendingUp,
  AlertOctagon,
  Layers,
  ArrowRight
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
  const [simultaneous, setSimultaneous] = useState<boolean>(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoadError(null);
      const [stratsRes, statusRes] = await Promise.allSettled([
        api.getEvolutionStrategies(),
        api.getAutonomousStatus()
      ]);
      const errs: string[] = [];
      if (stratsRes.status === 'fulfilled') setStrategies(stratsRes.value);
      else errs.push(stratsRes.reason?.message || 'strategies failed');
      if (statusRes.status === 'fulfilled') {
        setAutoStatus(statusRes.value);
        setSimultaneous(statusRes.value.simultaneous_enabled);
      } else {
        errs.push(statusRes.reason?.message || 'autonomous status failed');
      }
      if (errs.length > 0) setLoadError(errs.join(' | '));
    } catch (e: any) {
      setLoadError(e?.message || 'Failed to load strategy lab telemetry');
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleGenerateStrategy = async () => {
    setIsGenerating(true);
    try {
      await api.generateStrategyHypothesis();
      await loadData();
    } catch (e: any) {
      alert(`Strategy synthesis failed: ${e.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleSimultaneous = async () => {
    try {
      const res = await api.toggleSimultaneous();
      setSimultaneous(res.simultaneous_enabled);
      await loadData();
    } catch (e: any) {
      alert(`Failed to toggle simultaneous mode: ${e.message}`);
    }
  };

  const handleStrategyAction = async (strategyId: string, action: 'ACTIVATE' | 'PAUSE' | 'DROP' | 'AUTO') => {
    setActionLoadingId(strategyId);
    try {
      await api.setStrategyAction(strategyId, action);
      await loadData();
    } catch (e: any) {
      alert(`Action ${action} failed: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleAutonomous = async () => {
    setIsToggling(true);
    try {
      await api.toggleAutonomous();
      await loadData();
    } catch (e: any) {
      alert(`Toggle failed: ${e.message}`);
    } finally {
      setIsToggling(false);
    }
  };

  const handleTriggerScan = async () => {
    setIsScanning(true);
    try {
      const updated = await api.triggerAutonomousScan();
      setAutoStatus(updated);
      await loadData();
    } catch (e: any) {
      alert(`Scan failed: ${e.message}`);
    } finally {
      setIsScanning(false);
    }
  };

  const filteredStrategies = strategies.filter((strat) => {
    if (selectedFilter === 'ALL') return true;
    if (selectedFilter === 'CONFIDENT_ACTIVE') return strat.lifecycle === 'CONFIDENT_ACTIVE';
    if (selectedFilter === 'INCUBATING') return strat.lifecycle === 'INCUBATING';
    if (selectedFilter === 'PROBATION') return strat.lifecycle === 'PROBATION';
    if (selectedFilter === 'DROPPED') return strat.lifecycle === 'DROPPED';
    return true;
  });

  const getLifecycleBadge = (lifecycle: StrategyLifecycle) => {
    switch (lifecycle) {
      case 'CONFIDENT_ACTIVE':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
            UPHELD (REAL MONEY CANDIDATE)
          </span>
        );
      case 'INCUBATING':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/40">
            INCUBATING IN PAPER
          </span>
        );
      case 'PROBATION':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40">
            PROBATION (REDUCED RISK)
          </span>
        );
      case 'DROPPED':
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-red-500/20 text-red-400 border border-red-500/40">
            DROPPED (ALPHA DECAY)
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-gray-500/20 text-gray-400">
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

  return (
    <div className="space-y-6">
      {/* Page Header with Operator Action Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Autonomous Strategy Evolution & Monitoring Hub</h1>
          <p className="text-sm text-gray-400 mt-1">
            System autonomously decides when to build strategies, upholds high-confidence edges, drops decayed alpha, and runs simultaneous execution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleGenerateStrategy}
            disabled={isGenerating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/20 transition"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            <span>{isGenerating ? 'Synthesizing Hypothesis...' : 'Spawn Strategy Hypothesis'}</span>
          </button>

          <button
            onClick={handleToggleSimultaneous}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition ${
              simultaneous
                ? 'bg-blue-950/60 border-blue-600 text-blue-300'
                : 'bg-gray-900 border-gray-700 text-gray-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Simultaneous: {simultaneous ? 'ON (Concurrent)' : 'OFF (Champion Only)'}</span>
          </button>

          <button
            onClick={handleTriggerScan}
            disabled={isScanning}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 transition"
          >
            <Search className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Scan Now</span>
          </button>

          <button
            onClick={handleToggleAutonomous}
            disabled={isToggling}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              autoStatus?.is_running
                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {autoStatus?.is_running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoStatus?.is_running ? 'Pause Engine' : 'Activate Engine'}</span>
          </button>
        </div>
      </div>

      {/* Live Autonomous Agent Status Card */}
      <div className="bg-gradient-to-r from-blue-950/40 via-purple-950/30 to-gray-900 border border-blue-900/40 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-xl border ${
              autoStatus?.is_running 
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}>
              <Cpu className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-white">Continuous Multi-Strategy Monitor</span>
                <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                  autoStatus?.is_running 
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}>
                  {autoStatus?.is_running ? 'RUNNING CONTINUOUSLY' : 'PAUSED'}
                </span>
              </div>
              <p className="text-xs text-gray-300 mt-1">
                Active Pool: <span className="font-mono text-emerald-400 font-bold">{strategies.filter(s => s.lifecycle !== 'DROPPED').length} strategies</span> | Concurrent Execution: <span className="text-blue-400 font-semibold">{simultaneous ? 'Multi-Strategy Parallel' : 'Solo Champion'}</span> | Drop Threshold: <span className="text-red-400 font-mono">&lt;45% Confidence</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6 font-mono text-xs text-gray-300">
            <div>
              <span className="text-gray-500 block text-[10px]">TOTAL SCANS</span>
              <span className="text-base font-bold text-white">{autoStatus?.total_scans || 0}</span>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px]">DISCOVERED TOTAL</span>
              <span className="text-base font-bold text-purple-400">{strategies.length}</span>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px]">LAST CYCLE</span>
              <span className="text-gray-200">
                {autoStatus?.last_scan_utc ? new Date(autoStatus.last_scan_utc).toLocaleTimeString() : 'Pending...'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Signal & Groq AI Specialist Rationale */}
        <div className="mt-5 pt-5 border-t border-gray-800/80 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-gray-950/60 border border-gray-800/80 rounded-lg p-3.5">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
              <span className="font-medium text-gray-300 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                Latest Autonomous Signal
              </span>
              <span className="text-[11px] font-mono text-gray-500">
                {autoStatus?.last_signal?.timestamp_utc ? new Date(autoStatus.last_signal.timestamp_utc).toLocaleTimeString() : 'Listening'}
              </span>
            </div>
            {autoStatus?.last_signal ? (
              <div className="font-mono text-xs space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                    autoStatus.last_signal.action === 'BUY' 
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                      : 'bg-red-500/20 text-red-400 border border-red-500/30'
                  }`}>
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
              <div className="text-xs text-gray-500 font-mono py-1">
                Evaluating universe indicators across concurrent strategies...
              </div>
            )}
          </div>

          <div className="bg-gray-950/60 border border-gray-800/80 rounded-lg p-3.5">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
              <span className="font-medium text-purple-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                Groq AI Specialist Quantitative Rationale
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-900/40 text-purple-300 border border-purple-800/40 font-mono">
                qwen3.8-27b
              </span>
            </div>
            <p className="text-xs text-gray-300 italic font-sans leading-relaxed">
              {autoStatus?.last_trade?.rationale 
                || "The autonomous engine continuously validates signals against strategy confidence weights and Sukoon Guardian pre-trade risk gates."}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-800 pb-3 overflow-x-auto text-xs font-medium">
        {[
          { id: 'ALL', label: `All Strategies (${strategies.length})` },
          { id: 'CONFIDENT_ACTIVE', label: `Upheld For Real Money (${strategies.filter(s => s.lifecycle === 'CONFIDENT_ACTIVE').length})` },
          { id: 'INCUBATING', label: `Incubating Paper (${strategies.filter(s => s.lifecycle === 'INCUBATING').length})` },
          { id: 'PROBATION', label: `Probation (${strategies.filter(s => s.lifecycle === 'PROBATION').length})` },
          { id: 'DROPPED', label: `Dropped Alpha (${strategies.filter(s => s.lifecycle === 'DROPPED').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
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

      {/* Dynamic Strategy Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filteredStrategies.map((strat) => (
          <div 
            key={strat.strategy_id} 
            className={`bg-[#111827] border rounded-xl p-5 flex flex-col justify-between transition ${
              strat.lifecycle === 'CONFIDENT_ACTIVE' 
                ? 'border-emerald-600/40 shadow-lg shadow-emerald-950/20' 
                : strat.lifecycle === 'DROPPED'
                ? 'border-red-900/40 opacity-70'
                : 'border-gray-800 hover:border-gray-700'
            }`}
          >
            <div>
              {/* Top Row: Title, Factor & Status */}
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-[9px] font-bold rounded bg-gray-800 text-purple-300 font-mono border border-gray-700">
                      {strat.factor_type}
                    </span>
                    <h3 className="text-base font-bold text-white tracking-tight">{strat.name}</h3>
                  </div>
                  <span className="text-[11px] font-mono text-gray-400">{strat.strategy_id}</span>
                </div>
                {getLifecycleBadge(strat.lifecycle)}
              </div>

              {/* Confidence Meter Bar */}
              <div className="my-3 bg-gray-900/80 border border-gray-800 rounded-lg p-3">
                <div className="flex items-center justify-between text-xs mb-1.5 font-mono">
                  <span className="text-gray-400">System Confidence Score:</span>
                  <span className={`font-bold text-sm ${
                    strat.confidence_score >= 75.0 ? 'text-emerald-400' :
                    strat.confidence_score >= 60.0 ? 'text-blue-400' :
                    strat.confidence_score >= 45.0 ? 'text-amber-400' : 'text-red-400'
                  }`}>
                    {strat.confidence_score.toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                  <div 
                    className={`h-2 rounded-full transition-all duration-500 ${getConfidenceBarColor(strat.confidence_score)}`}
                    style={{ width: `${strat.confidence_score}%` }}
                  />
                </div>
                <p className="text-[11px] text-gray-300 italic mt-2 leading-relaxed">
                  "{strat.confidence_rationale}"
                </p>
              </div>

              {/* System Hypothesis (Why the system built it) */}
              <div className="mb-3 text-xs">
                <span className="text-gray-500 block text-[10px] font-mono mb-0.5">AUTONOMOUS EDGE HYPOTHESIS</span>
                <p className="text-gray-300 text-xs leading-relaxed bg-gray-900/40 p-2.5 rounded-lg border border-gray-800/60">
                  {strat.hypothesis}
                </p>
              </div>

              {/* Key Quantitative Metrics */}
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

              {/* Universe & Timeframe */}
              <div className="flex items-center justify-between text-xs font-mono text-gray-400 mt-2">
                <div>
                  <span className="text-gray-500 text-[10px] block mb-1">UNIVERSE:</span>
                  <div className="flex flex-wrap gap-1">
                    {strat.universe.map((sym) => (
                      <span key={sym} className="px-1.5 py-0.5 rounded text-[10px] bg-gray-900 border border-gray-800 text-gray-300">
                        {sym}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-gray-500 text-[10px] block">TIMEFRAME</span>
                  <span className="text-white font-bold">{strat.timeframe}</span>
                </div>
              </div>
            </div>

            {/* Operator Manual Run Change Controls */}
            <div className="mt-4 pt-4 border-t border-gray-800/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-gray-400 font-mono flex items-center gap-1">
                  <Sliders className="w-3 h-3 text-blue-400" />
                  Manual Run Override:
                </span>
                
                <div className="flex items-center gap-1.5">
                  {strat.lifecycle !== 'CONFIDENT_ACTIVE' && (
                    <button
                      onClick={() => handleStrategyAction(strat.strategy_id, 'ACTIVATE')}
                      disabled={actionLoadingId === strat.strategy_id}
                      className="px-2.5 py-1 text-[10px] font-bold rounded bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 transition"
                      title="Force uphold this strategy for live paper / production"
                    >
                      Promote
                    </button>
                  )}

                  {strat.lifecycle !== 'PROBATION' && (
                    <button
                      onClick={() => handleStrategyAction(strat.strategy_id, 'PAUSE')}
                      disabled={actionLoadingId === strat.strategy_id}
                      className="px-2.5 py-1 text-[10px] font-bold rounded bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 border border-amber-500/40 transition"
                      title="Pause execution temporarily"
                    >
                      Pause
                    </button>
                  )}

                  {strat.lifecycle !== 'DROPPED' && (
                    <button
                      onClick={() => handleStrategyAction(strat.strategy_id, 'DROP')}
                      disabled={actionLoadingId === strat.strategy_id}
                      className="px-2.5 py-1 text-[10px] font-bold rounded bg-red-600/30 hover:bg-red-600/50 text-red-300 border border-red-500/40 transition"
                      title="Drop strategy and trigger synthesis of new replacement"
                    >
                      Drop
                    </button>
                  )}

                  <button
                    onClick={() => handleStrategyAction(strat.strategy_id, 'AUTO')}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-700 transition"
                    title="Restore full autonomous evaluation"
                  >
                    Auto
                  </button>
                  <button
                    onClick={async () => {
                      setActionLoadingId(strat.strategy_id);
                      try {
                        const res = await api.qualifyStrategy(strat.strategy_id);
                        alert(`Qualification ${res?.qualified ? 'PASSED' : 'FAILED'}: ${res?.summary || ''}`);
                        await loadData();
                      } catch (e: any) {
                        alert(`Qualification failed: ${e?.message}`);
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-500/40 transition"
                  >
                    Qualify
                  </button>
                  <button
                    onClick={async () => {
                      setActionLoadingId(strat.strategy_id);
                      try {
                        await api.deployStrategyToPaper(strat.strategy_id);
                        await loadData();
                      } catch (e: any) {
                        alert(`Deploy to paper failed: ${e?.message}`);
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                    disabled={actionLoadingId === strat.strategy_id}
                    className="px-2.5 py-1 text-[10px] font-bold rounded bg-purple-600/30 hover:bg-purple-600/50 text-purple-300 border border-purple-500/40 transition"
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
          No strategies found matching filter "{selectedFilter}". Click "Spawn Strategy Hypothesis" to generate new alpha!
        </div>
      )}
    </div>
  );
};
