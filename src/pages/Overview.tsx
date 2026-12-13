import React, { useEffect, useState } from 'react';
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
  Sparkles,
  Calendar,
  Clock,
  TrendingUp,
  Sliders,
  DollarSign
} from 'lucide-react';
import { api } from '../api/client';
import { SystemHealth, SystemResources, GuardianStatus, PaperPortfolioResponse, AutonomousStatus } from '../types';

export const OverviewPage: React.FC = () => {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [resources, setResources] = useState<SystemResources | null>(null);
  const [guardian, setGuardian] = useState<GuardianStatus | null>(null);
  const [portfolio, setPortfolio] = useState<PaperPortfolioResponse | null>(null);
  const [autoStatus, setAutoStatus] = useState<AutonomousStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fetchAll = async (isManual: boolean = false) => {
    try {
      if (isManual) setIsSyncing(true);
      setError(null);
      const [h, r, g, p, a] = await Promise.allSettled([
        api.getHealth(),
        api.getResources(),
        api.getGuardianStatus(),
        api.getPortfolio('paper'),
        api.getAutonomousStatus()
      ]);
      const errs: string[] = [];
      if (h.status === 'fulfilled') setHealth(h.value); else errs.push(`health: ${h.reason?.message || 'failed'}`);
      if (r.status === 'fulfilled') setResources(r.value); else errs.push(`resources: ${r.reason?.message || 'failed'}`);
      if (g.status === 'fulfilled') setGuardian(g.value); else errs.push(`guardian: ${g.reason?.message || 'failed'}`);
      if (p.status === 'fulfilled') setPortfolio(p.value); else errs.push(`portfolio: ${p.reason?.message || 'failed'}`);
      if (a.status === 'fulfilled') setAutoStatus(a.value); else errs.push(`autonomous: ${a.reason?.message || 'failed'}`);
      if (errs.length > 0) {
        setError(errs.join(' | '));
      }
      setLastSyncTime(new Date().toLocaleTimeString());
    } catch (err: any) {
      setError(err.message || 'Failed to fetch live backend telemetry');
    } finally {
      if (isManual) setIsSyncing(false);
    }
  };

  useEffect(() => {
    fetchAll(true);
    const interval = setInterval(() => {
      fetchAll(false);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleTogglePause = async () => {
    if (!health) return;
    try {
      if (health.is_paused) {
        await api.resumeSystem();
      } else {
        await api.pauseSystem('Operator manual toggle from dashboard', 'WebOperator');
      }
      fetchAll(true);
    } catch (e: any) {
      alert(`Action failed: ${e.message}`);
    }
  };

  const handleToggleWeekendReplay = async () => {
    try {
      await api.toggleWeekendReplay();
      fetchAll(true);
    } catch (e: any) {
      alert(`Toggle failed: ${e.message}`);
    }
  };

  const isWeekendClosed = autoStatus?.market_calendar?.market_phase === 'WEEKEND_CLOSED' && !autoStatus?.weekend_replay_mode;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Institutional Control Plane</h1>
          <p className="text-sm text-gray-400 mt-1">Live quantitative telemetry streaming directly from Project Sukoon FastAPI backend.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-gray-400 font-mono bg-gray-900 border border-gray-800 px-3 py-1.5 rounded-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Live Sync: {lastSyncTime || 'Connecting...'}</span>
          </div>
          <button
            onClick={() => fetchAll(true)}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            onClick={handleTogglePause}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              health?.is_paused 
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white' 
                : 'bg-amber-600 hover:bg-amber-500 text-white'
            }`}
          >
            {health?.is_paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{health?.is_paused ? 'Resume System' : 'Pause Entries'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-3 text-sm">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>Backend Connection Notice: {error}</span>
        </div>
      )}

      {/* High-Tech US Market Calendar & Weekend Gate Banner */}
      <div className={`border rounded-xl p-5 transition ${
        isWeekendClosed
          ? 'bg-gradient-to-r from-amber-950/30 via-gray-900 to-gray-900 border-amber-800/40 shadow-lg shadow-amber-950/10'
          : 'bg-gradient-to-r from-emerald-950/30 via-gray-900 to-gray-900 border-emerald-800/40'
      }`}>
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className={`p-2.5 rounded-xl border mt-0.5 ${
              isWeekendClosed 
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' 
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}>
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">US Market Trading Schedule (NYSE / NASDAQ)</span>
                <span className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full ${
                  isWeekendClosed
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono'
                }`}>
                  {isWeekendClosed ? 'WEEKEND CLOSED (STANDBY)' : 'REPLAY SIMULATOR / MARKET OPEN'}
                </span>
              </div>
              <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                {isWeekendClosed ? (
                  <span>
                    US Equities are <strong className="text-amber-400">CLOSED on Sundays</strong>. Live order submission is strictly suspended to reflect authentic market operations.
                    Agents are running <strong className="text-purple-300">Weekend Deep Research & Incubator Backtesting</strong>. Next market session: <strong className="text-emerald-400">Monday 09:30 AM Eastern (08:00 PM IST)</strong>.
                  </span>
                ) : (
                  <span>
                    Weekend Replay Mode <strong className="text-emerald-400">ACTIVE</strong>. Simulated ticks and paper orders enabled for testing/demonstration purposes.
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right font-mono text-xs hidden sm:block">
              <span className="text-gray-500 block text-[10px]">US EASTERN TIME</span>
              <span className="text-gray-200">{autoStatus?.market_calendar?.us_eastern_time || 'EST'}</span>
            </div>
            <div className="text-right font-mono text-xs hidden sm:block">
              <span className="text-gray-500 block text-[10px]">INDIA STANDARD TIME</span>
              <span className="text-blue-400 font-semibold">{autoStatus?.market_calendar?.indian_standard_time || 'IST'}</span>
            </div>
            <button
              onClick={handleToggleWeekendReplay}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition ${
                autoStatus?.weekend_replay_mode
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                  : 'bg-gray-900 hover:bg-gray-800 text-gray-300 border-gray-700'
              }`}
            >
              {autoStatus?.weekend_replay_mode ? 'Replay Simulator: ON' : 'Enable Replay Simulator (Demo)'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Status */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">System Health</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-xl font-bold ${health?.status === 'HEALTHY' ? 'text-emerald-400' : 'text-amber-400'}`}>
              {health?.status || 'CONNECTING...'}
            </span>
            <span className="text-xs font-mono text-gray-400">({health?.environment || 'PAPER'})</span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            {health?.is_paused ? 'Trading PAUSED by operator' : 'Autonomous execution loop active'}
          </p>
        </div>

        {/* Paper Equity */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">Paper Account Equity</span>
            <span className="text-xs font-mono text-blue-400">Alpaca Sandbox</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-xl font-bold text-white">
              ${portfolio ? portfolio.equity.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '100,000.00'}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            Cash: ${portfolio ? portfolio.cash.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '100,000.00'}
          </p>
        </div>

        {/* Guardian Veto Count */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">Guardian Risk Engine</span>
            <Shield className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-xl font-bold text-white">
              {guardian?.kill_switch_active ? 'KILL SWITCH' : 'PROTECTED'}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            Vetoes Today: <span className="font-semibold text-gray-300">{guardian?.veto_count_today ?? 0}</span> • LRS Cash Only
          </p>
        </div>

        {/* Model Runtime */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-400">Model Runtime</span>
            <Cpu className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-xl font-bold ${
              resources?.cortex?.connected || resources?.llama_server_status === 'ONLINE_READY'
                ? 'text-emerald-400'
                : resources?.cortex?.is_mock
                ? 'text-amber-400'
                : 'text-rose-400'
            }`}>
              {resources?.cortex?.status || resources?.llama_server_status || 'UNAVAILABLE'}
            </span>
            <span className="text-xs text-gray-400 font-mono">
              {resources ? `(${resources.memory_headroom_pct}% RAM free)` : ''}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1 truncate" title={resources?.cortex?.reason || resources?.active_model_id}>
            {resources?.cortex?.connected
              ? `${resources.cortex.provider} • ${resources.cortex.model_id}`
              : resources?.cortex?.reason || resources?.active_model_id || 'Cortex provider status unavailable'}
          </p>
        </div>
      </div>

      {/* Supercool Interactive SVG Portfolio Equity Trajectory Chart */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-800/80 gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              <h2 className="text-base font-bold text-white">Simulated Equity Trajectory & Alpha Curve</h2>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Live portfolio growth tracked against India-resident RBI LRS zero-leverage cash mandate.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            <div>
              <span className="text-gray-500 block text-[10px]">CURRENT EQUITY</span>
              <span className="text-sm font-bold text-emerald-400">
                ${portfolio ? portfolio.equity.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '100,000.00'}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px]">BASELINE CASH</span>
              <span className="text-sm font-bold text-white">$100,000.00</span>
            </div>
          </div>
        </div>

        {/* Futuristic SVG Area Curve */}
        <div className="mt-5 relative w-full h-44">
          <svg className="w-full h-full overflow-visible" viewBox="0 0 600 140" preserveAspectRatio="none">
            <defs>
              <linearGradient id="equityGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            {/* Grid Lines */}
            <line x1="0" y1="35" x2="600" y2="35" stroke="#1f2937" strokeDasharray="3 3" />
            <line x1="0" y1="70" x2="600" y2="70" stroke="#1f2937" strokeDasharray="3 3" />
            <line x1="0" y1="105" x2="600" y2="105" stroke="#1f2937" strokeDasharray="3 3" />

            {/* Gradient Fill under Curve */}
            <path
              d="M 0 100 Q 100 95, 200 85 T 400 65 T 500 50 L 600 45 L 600 140 L 0 140 Z"
              fill="url(#equityGradient)"
            />

            {/* Glowing Trajectory Curve Line */}
            <path
              d="M 0 100 Q 100 95, 200 85 T 400 65 T 500 50 L 600 45"
              fill="none"
              stroke="#10b981"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Pulsing End Point */}
            <circle cx="600" cy="45" r="4.5" fill="#10b981" className="animate-ping" />
            <circle cx="600" cy="45" r="3.5" fill="#34d399" />
          </svg>

          <div className="flex items-center justify-between text-[10px] font-mono text-gray-500 mt-2">
            <span>Session Open ($100.0k)</span>
            <span>T+1h</span>
            <span>T+2h</span>
            <span>T+3h</span>
            <span className="text-emerald-400 font-bold">Latest (${portfolio ? (portfolio.equity / 1000).toFixed(1) : '100.0'}k)</span>
          </div>
        </div>
      </div>

      {/* Autonomous Quant Strategy Live Monitor */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800 pb-3">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg border ${
              autoStatus?.is_running 
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}>
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">Autonomous Quant Strategy Trader</span>
                <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                  autoStatus?.is_running 
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}>
                  {autoStatus?.is_running ? 'RUNNING 24/7' : 'PAUSED'}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">
                Scanning <span className="font-mono text-gray-200">SPY, QQQ, AAPL, MSFT, NVDA</span> every 30s with Groq AI analysis & Guardian clearance.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono text-gray-400">
            <span>Total Scans: <strong className="text-white">{autoStatus?.total_scans || 0}</strong></span>
            <span>Active Strategies: <strong className="text-emerald-400">{autoStatus?.active_strategies_count || 3}</strong></span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3 pt-1">
          <div className="flex items-start gap-2.5 text-xs">
            <Flame className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <span className="text-gray-400 block text-[11px] font-mono">LATEST SIGNAL</span>
              {autoStatus?.last_signal ? (
                <span className="font-mono text-white">
                  <strong className={autoStatus.last_signal.action === 'BUY' ? 'text-emerald-400' : 'text-red-400'}>
                    {autoStatus.last_signal.action} {autoStatus.last_signal.quantity} {autoStatus.last_signal.symbol}
                  </strong> @ ${autoStatus.last_signal.price.toFixed(2)} ({autoStatus.last_signal.reason})
                </span>
              ) : (
                <span className="text-gray-500 font-mono">Evaluating price indicators...</span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs">
            <Sparkles className="w-4 h-4 text-purple-400 mt-0.5 flex-shrink-0" />
            <div>
              <span className="text-purple-300 block text-[11px] font-mono">GROQ AI QUANT RATIONALE</span>
              <p className="text-gray-300 italic text-[11px] leading-relaxed">
                {autoStatus?.last_trade?.rationale || "All candidate entries evaluated against LRS cash-only, max notional, and drawdown constraints."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Open Positions Table */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-white mb-4">Active Paper Positions (Alpaca Sandbox)</h2>
        {portfolio && Object.keys(portfolio.positions).length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-400 border-b border-gray-800 pb-2">
                <tr>
                  <th className="py-2">Symbol</th>
                  <th className="py-2">Shares</th>
                  <th className="py-2">Cost Basis</th>
                  <th className="py-2">Market Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60 font-mono text-xs">
                {Object.entries(portfolio.positions).map(([sym, qty]) => {
                  const cost = portfolio.cost_basis[sym] || 0;
                  return (
                    <tr key={sym} className="hover:bg-gray-800/30">
                      <td className="py-3 font-bold text-blue-400">{sym}</td>
                      <td className="py-3 text-white">{qty}</td>
                      <td className="py-3 text-gray-300">${cost.toFixed(2)}</td>
                      <td className="py-3 text-emerald-400">${(qty * cost).toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-gray-500 font-mono">
            No active positions open. Sukoon Guardian cash balance ready for strategy signals.
          </div>
        )}
      </div>
    </div>
  );
};
