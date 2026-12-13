import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Lock,
} from 'lucide-react';
import { api } from '../api/client';
import {
  AutonomousStatus,
  CortexStatus,
  DataQualityReport,
  GuardianStatus,
  SystemHealth,
  SystemReadiness,
  SystemState,
} from '../types';

type CheckTone = 'PASS' | 'WARN' | 'FAIL' | 'UNAVAILABLE';

interface ReadinessCheckItem {
  id: string;
  label: string;
  status: string;
  tone: CheckTone;
  source: string;
  checkedAt: string | null;
  detail: string;
}

export const LiveReadinessPage: React.FC = () => {
  const [readiness, setReadiness] = useState<SystemReadiness | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [sysState, setSysState] = useState<SystemState | null>(null);
  const [guardian, setGuardian] = useState<GuardianStatus | null>(null);
  const [dataQuality, setDataQuality] = useState<DataQualityReport | null>(null);
  const [cortex, setCortex] = useState<CortexStatus | null>(null);
  const [autoStatus, setAutoStatus] = useState<AutonomousStatus | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncUtc, setLastSyncUtc] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const [rd, hl, st, gd, dq, cx, au] = await Promise.allSettled([
        api.getReadiness(signal),
        api.getHealth(signal),
        api.getSystemState(signal),
        api.getGuardianStatus(signal),
        api.getDataQuality(signal),
        api.getCortexStatus(false, signal),
        api.getAutonomousStatus(signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (rd.status === 'fulfilled') setReadiness(rd.value);
      else errs.push(`readiness: ${rd.reason?.message || 'unavailable'}`);

      if (hl.status === 'fulfilled') setHealth(hl.value);
      else errs.push(`health: ${hl.reason?.message || 'unavailable'}`);

      if (st.status === 'fulfilled') setSysState(st.value);
      else errs.push(`state: ${st.reason?.message || 'unavailable'}`);

      if (gd.status === 'fulfilled') setGuardian(gd.value);
      else errs.push(`guardian: ${gd.reason?.message || 'unavailable'}`);

      if (dq.status === 'fulfilled') setDataQuality(dq.value);
      else errs.push(`market/data-quality: ${dq.reason?.message || 'unavailable'}`);

      if (cx.status === 'fulfilled') setCortex(cx.value);
      else errs.push(`cortex/status: ${cx.reason?.message || 'unavailable'}`);

      if (au.status === 'fulfilled') setAutoStatus(au.value);
      else errs.push(`autonomous/status: ${au.reason?.message || 'unavailable'}`);

      if (errs.length > 0) setError(errs.join(' | '));
      setLastSyncUtc(new Date().toISOString());
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal);
    const interval = setInterval(() => loadAll(controller.signal), 8000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [loadAll]);

  const checkMap = readiness?.checks || {};
  const evalTs = readiness?.evaluated_at_utc || lastSyncUtc;

  const toneFromCheck = (val?: string): CheckTone => {
    if (!val) return 'UNAVAILABLE';
    const up = val.toUpperCase();
    if (up === 'PASS' || up === 'CONNECTED' || up === 'READY' || up === 'HEALTHY') return 'PASS';
    if (up.includes('DEMO') || up.includes('MOCK') || up.includes('WARN')) return 'WARN';
    return 'FAIL';
  };

  const items: ReadinessCheckItem[] = [
    {
      id: 'backend',
      label: 'Backend Availability',
      status: health ? health.status : 'UNAVAILABLE',
      tone: health ? (health.status === 'HEALTHY' ? 'PASS' : 'WARN') : 'UNAVAILABLE',
      source: 'GET /api/v1/system/health',
      checkedAt: health?.timestamp_utc || lastSyncUtc,
      detail: health
        ? `Environment: ${health.environment}, Guardian active: ${String(health.guardian_active)}`
        : 'Health endpoint did not respond.',
    },
    {
      id: 'database',
      label: 'Database & Durable Storage',
      status: readiness
        ? `${readiness.database || 'UNKNOWN'} (${readiness.database_backend || 'unknown'})`
        : 'UNAVAILABLE',
      tone: readiness
        ? readiness.database === 'CONNECTED' &&
          (checkMap.durable_storage === 'PASS' || checkMap.storage_verification === 'PASS')
          ? 'PASS'
          : checkMap.durable_storage === 'DEMO_EPHEMERAL'
          ? 'WARN'
          : 'FAIL'
        : 'UNAVAILABLE',
      source: 'GET /api/v1/system/readiness',
      checkedAt: evalTs,
      detail: readiness
        ? `storage_verification=${checkMap.storage_verification || 'UNKNOWN'}, durable_storage=${checkMap.durable_storage || 'UNKNOWN'}`
        : 'Readiness telemetry unavailable.',
    },
    {
      id: 'broker',
      label: 'Broker Connectivity & Account',
      status:
        checkMap.broker_connectivity ||
        checkMap.broker_account ||
        checkMap.broker_reconciliation ||
        (readiness ? 'NOT_REPORTED' : 'UNAVAILABLE'),
      tone: toneFromCheck(
        checkMap.broker_connectivity || checkMap.broker_account || checkMap.broker_reconciliation
      ),
      source: 'GET /api/v1/system/readiness',
      checkedAt: evalTs,
      detail: readiness
        ? `broker_reconciliation=${checkMap.broker_reconciliation || 'UNAVAILABLE'}, broker_account=${checkMap.broker_account || 'UNAVAILABLE'}`
        : 'Broker readiness unavailable.',
    },
    {
      id: 'market_data',
      label: 'Market-Data Availability',
      status: dataQuality
        ? `${dataQuality.active_feed.toUpperCase()} (${checkMap.market_data || 'TRACKED'})`
        : 'UNAVAILABLE',
      tone: dataQuality
        ? checkMap.market_data
          ? toneFromCheck(checkMap.market_data)
          : dataQuality.quotes_validated_today > 0 || dataQuality.bars_validated_today > 0
          ? 'PASS'
          : 'WARN'
        : 'UNAVAILABLE',
      source: 'GET /api/v1/market/data-quality',
      checkedAt: lastSyncUtc,
      detail: dataQuality
        ? `${dataQuality.feed_caveat} • Quotes today: ${dataQuality.quotes_validated_today}, Bars today: ${dataQuality.bars_validated_today}, Quarantined: ${dataQuality.quarantined_items_count}`
        : 'Market data quality report unavailable.',
    },
    {
      id: 'cortex',
      label: 'Cortex Availability',
      status: cortex ? cortex.status : 'UNAVAILABLE',
      tone: cortex ? (cortex.connected ? 'PASS' : cortex.is_mock ? 'WARN' : 'FAIL') : 'UNAVAILABLE',
      source: 'GET /api/v1/cortex/status',
      checkedAt: cortex?.checked_at_utc || lastSyncUtc,
      detail: cortex ? cortex.reason : 'Cortex status endpoint unavailable.',
    },
    {
      id: 'model_provider',
      label: 'Model / Provider Verification',
      status: cortex
        ? `${cortex.provider || 'UNKNOWN'} / ${cortex.model_id || 'UNKNOWN'}${cortex.is_mock ? ' (MOCK)' : ''}`
        : 'UNAVAILABLE',
      tone: cortex ? (cortex.connected && !cortex.is_mock ? 'PASS' : cortex.is_mock ? 'WARN' : 'FAIL') : 'UNAVAILABLE',
      source: 'GET /api/v1/cortex/status',
      checkedAt: cortex?.checked_at_utc || lastSyncUtc,
      detail: cortex
        ? `connected=${String(cortex.connected)}, is_mock=${String(cortex.is_mock)}`
        : 'Model verification unavailable.',
    },
    {
      id: 'guardian',
      label: 'Guardian Status',
      status: guardian
        ? guardian.kill_switch_active
          ? 'KILL_SWITCH_ENGAGED'
          : readiness?.guardian_engine || 'OPERATIONAL'
        : 'UNAVAILABLE',
      tone: guardian ? (guardian.kill_switch_active ? 'FAIL' : 'PASS') : 'UNAVAILABLE',
      source: 'GET /api/v1/guardian/status',
      checkedAt: guardian?.effective_timestamp_utc || lastSyncUtc,
      detail: guardian
        ? guardian.kill_switch_active
          ? `Kill-switch reason: ${guardian.kill_switch_reason || 'unspecified'}`
          : `Policy ${guardian.policy_id || 'default'} v${guardian.policy_version || '?'} • Vetoes today: ${guardian.veto_count_today}`
        : 'Guardian telemetry unavailable.',
    },
    {
      id: 'pause_state',
      label: 'Trading-System Pause State',
      status: sysState
        ? sysState.is_paused
          ? 'PAUSED'
          : 'NOT_PAUSED'
        : health
        ? health.is_paused
          ? 'PAUSED'
          : 'NOT_PAUSED'
        : 'UNAVAILABLE',
      tone: sysState
        ? sysState.is_paused
          ? 'WARN'
          : 'PASS'
        : health
        ? health.is_paused
          ? 'WARN'
          : 'PASS'
        : 'UNAVAILABLE',
      source: 'GET /api/v1/system/state',
      checkedAt: sysState?.paused_at_utc || lastSyncUtc,
      detail: sysState?.is_paused
        ? `Paused by ${sysState.paused_by || 'operator'}: ${sysState.pause_reason || 'no reason'}`
        : 'System entry gate is not paused.',
    },
    {
      id: 'safe_mode',
      label: 'Safe-Mode State',
      status: sysState
        ? sysState.safe_mode
          ? 'SAFE_MODE_ACTIVE'
          : 'NORMAL'
        : health
        ? health.safe_mode
          ? 'SAFE_MODE_ACTIVE'
          : 'NORMAL'
        : 'UNAVAILABLE',
      tone: sysState
        ? sysState.safe_mode
          ? 'FAIL'
          : 'PASS'
        : health
        ? health.safe_mode
          ? 'FAIL'
          : 'PASS'
        : 'UNAVAILABLE',
      source: 'GET /api/v1/system/state',
      checkedAt: sysState?.safe_mode_at_utc || lastSyncUtc,
      detail: sysState?.safe_mode
        ? `Triggered by ${sysState.safe_mode_triggered_by || 'system'}: ${sysState.safe_mode_reason || 'unspecified'}`
        : 'Safe mode is not engaged.',
    },
    {
      id: 'reconciliation',
      label: 'Portfolio & Ledger Reconciliation',
      status: checkMap.ledger_recovery || (readiness?.startup_recovery ? 'RECORDED' : 'UNAVAILABLE'),
      tone: toneFromCheck(checkMap.ledger_recovery),
      source: 'GET /api/v1/system/readiness',
      checkedAt: evalTs,
      detail: readiness?.startup_recovery
        ? `Startup recovery status: ${JSON.stringify(readiness.startup_recovery).slice(0, 180)}`
        : 'No startup recovery telemetry reported.',
    },
    {
      id: 'qualification',
      label: 'Strategy Qualification & Paper Deployments',
      status: autoStatus
        ? `${autoStatus.qualified_strategies_count ?? 0} Qualified / ${autoStatus.verified_active_paper_deployments_count ?? 0} Active Paper`
        : 'UNAVAILABLE',
      tone: autoStatus
        ? (autoStatus.verified_active_paper_deployments_count ?? 0) > 0
          ? 'PASS'
          : 'WARN'
        : 'UNAVAILABLE',
      source: 'GET /api/v1/autonomous/status',
      checkedAt: autoStatus?.last_scan_utc || lastSyncUtc,
      detail: autoStatus
        ? autoStatus.no_deployment_reason ||
          `Research candidates: ${autoStatus.research_candidates_count ?? autoStatus.total_strategies_discovered ?? 0}`
        : 'Autonomous strategy status unavailable.',
    },
    {
      id: 'risk_controls',
      label: 'Risk-Control Availability & Live Budget',
      status: guardian
        ? `Cash-Only=${String(guardian.cash_only_enforced)} • Live Budget=$${guardian.live_risk_budget.toFixed(2)}`
        : 'UNAVAILABLE',
      tone: guardian ? (guardian.cash_only_enforced ? 'PASS' : 'FAIL') : 'UNAVAILABLE',
      source: 'GET /api/v1/guardian/status',
      checkedAt: guardian?.effective_timestamp_utc || lastSyncUtc,
      detail: guardian
        ? `Daily loss ${(guardian.daily_loss_limit_pct * 100).toFixed(1)}%, Drawdown ${(guardian.max_drawdown_limit_pct * 100).toFixed(1)}%, Max order $${guardian.max_order_notional.toLocaleString()}`
        : 'Risk policy limits unavailable.',
    },
    {
      id: 'infra',
      label: 'Critical Infrastructure Health',
      status: readiness
        ? readiness.runtime_capabilities?.continuous_autonomous_supported
          ? `CONTINUOUS (${readiness.build_sha?.slice(0, 8) || 'NO_SHA'})`
          : `EPHEMERAL_HOST (${readiness.build_sha?.slice(0, 8) || 'NO_SHA'})`
        : 'UNAVAILABLE',
      tone: readiness
        ? readiness.runtime_capabilities?.continuous_autonomous_supported
          ? 'PASS'
          : 'WARN'
        : 'UNAVAILABLE',
      source: 'GET /api/v1/system/readiness',
      checkedAt: evalTs,
      detail: readiness?.runtime_capabilities?.note || 'Runtime host capability telemetry unavailable.',
    },
  ];

  const anyUnavailableOrFailed = items.some((i) => i.tone === 'UNAVAILABLE' || i.tone === 'FAIL');
  const paperExecutionReady = Boolean(
    readiness && readiness.ready && readiness.execution_allowed && !anyUnavailableOrFailed
  );
  const liveTradingReady = Boolean(
    paperExecutionReady &&
      health?.environment === 'LIVE' &&
      guardian &&
      guardian.live_risk_budget > 0
  );

  const badgeForTone = (tone: CheckTone) => {
    switch (tone) {
      case 'PASS':
        return 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30';
      case 'WARN':
        return 'bg-amber-500/10 text-amber-300 border-amber-500/30';
      case 'FAIL':
        return 'bg-red-500/10 text-red-300 border-red-500/30';
      default:
        return 'bg-gray-800 text-gray-300 border-gray-700';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Live Readiness & Safety Gates</h1>
          <p className="text-sm text-gray-400 mt-1">
            Independent verification of backend readiness, storage, broker reconciliation, Guardian interlocks, and live-budget gating.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadAll()}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Re-verify Checks</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>Partial telemetry failure: {error}</span>
        </div>
      )}

      {/* Overall Readiness Summary (Never infers Live Ready from Paper Trading) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          className={`rounded-xl border p-5 ${
            paperExecutionReady
              ? 'bg-emerald-950/20 border-emerald-700/40'
              : 'bg-amber-950/20 border-amber-700/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-gray-400">Paper Execution Readiness</span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${
                paperExecutionReady
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              }`}
            >
              {readiness ? (paperExecutionReady ? 'READY (PAPER ONLY)' : 'NOT READY / BLOCKED') : 'UNAVAILABLE'}
            </span>
          </div>
          <p className="text-xs text-gray-300 mt-2">
            Classification:{' '}
            <span className="font-mono text-white">{readiness?.deployment_classification || 'UNKNOWN'}</span>
          </p>
          {readiness?.blocking_reasons && readiness.blocking_reasons.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-amber-200 list-disc list-inside font-mono">
              {readiness.blocking_reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
        </div>

        <div
          className={`rounded-xl border p-5 ${
            liveTradingReady
              ? 'bg-emerald-950/20 border-emerald-700/40'
              : 'bg-gray-900 border-gray-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-gray-400 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-purple-400" />
              Live-Money Readiness
            </span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${
                liveTradingReady
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
              }`}
            >
              {liveTradingReady ? 'LIVE READY' : 'DISABLED (PAPER-ONLY SYSTEM)'}
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-2">
            Paper-trading readiness never unlocks live execution. Live risk budget is enforced server-side at{' '}
            <span className="font-mono text-white">
              {guardian ? `$${guardian.live_risk_budget.toFixed(2)}` : 'UNAVAILABLE'}
            </span>
            , and no live-trading activation control is exposed.
          </p>
        </div>
      </div>

      {/* Individual Checks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => (
          <div key={item.id} className="bg-[#111827] border border-gray-800 rounded-xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                {item.tone === 'PASS' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                ) : item.tone === 'WARN' ? (
                  <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0" />
                ) : item.tone === 'FAIL' ? (
                  <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-gray-500 flex-shrink-0" />
                )}
                <h2 className="text-sm font-semibold text-white">{item.label}</h2>
              </div>
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border font-mono ${badgeForTone(item.tone)}`}>
                {item.status}
              </span>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">{item.detail}</p>

            <div className="pt-2 border-t border-gray-800/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-gray-500">
              <span>Source: {item.source}</span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {item.checkedAt ? new Date(item.checkedAt).toLocaleString() : 'Not verified'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
