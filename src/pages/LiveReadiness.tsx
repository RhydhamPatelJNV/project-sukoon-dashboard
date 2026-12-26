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
  CortexStatus,
  DataQualityReport,
  GuardianStatus,
  SystemHealth,
  SystemReadiness,
} from '../types';

type CheckTone = 'PASS' | 'LOCAL' | 'WARN' | 'FAIL' | 'UNKNOWN';

interface ReadinessCheckItem {
  id: string;
  label: string;
  status: string;
  tone: CheckTone;
  source: string;
  checkedAt: string | null;
  detail: string;
}

const BACKEND_CHECK_SPECS: Array<{ key: string; label: string; detail: string }> = [
  { key: 'operator_auth', label: 'Operator Auth', detail: 'Operator authentication credential configuration check' },
  { key: 'guardian_secret', label: 'Guardian Secret', detail: 'Independent Guardian cryptographic secret check' },
  { key: 'storage_verification', label: 'Storage Verification', detail: 'Read/write storage verification' },
  { key: 'durable_storage', label: 'Durable Storage', detail: 'Convex / durable storage verification for deployed paper' },
  { key: 'ledger_recovery', label: 'Ledger Recovery', detail: 'Immutable event ledger integrity check' },
  { key: 'startup_recovery', label: 'Startup Recovery', detail: 'Portfolio & ledger startup recovery completion' },
  { key: 'paper_account_identity', label: 'Paper Account Identity', detail: 'Verified Alpaca Paper endpoint & account identity' },
  { key: 'broker_connection', label: 'Broker Connection', detail: 'Broker API connectivity and credentials' },
  { key: 'reconciliation', label: 'Broker Reconciliation', detail: 'Broker-to-local reconciliation & freshness window' },
  { key: 'unknown_orders', label: 'Unknown Orders', detail: 'Unresolved UNKNOWN_REQUIRES_RECONCILIATION orders' },
  { key: 'market_calendar', label: 'Market Calendar', detail: 'US Eastern market session calendar check' },
  { key: 'telegram_outbox_persistence', label: 'Telegram Outbox Persistence', detail: 'Durable Telegram outbox persistence' },
  { key: 'telegram_delivery', label: 'Telegram Delivery', detail: 'Telegram startup delivery / credential verification' },
  { key: 'guardian_kill_switch', label: 'Guardian Kill-Switch', detail: 'Guardian emergency kill-switch interlock' },
  { key: 'safe_mode', label: 'Safe Mode', detail: 'System SAFE_MODE state' },
  { key: 'system_pause', label: 'System Pause', detail: 'Operator trading-system pause state' },
  { key: 'live_lock', label: 'Live Trading Lock', detail: 'Live risk budget enforcement when environment=LIVE' },
];

export function interpretReadinessCheckTone(rawVal?: string): CheckTone {
  if (!rawVal) return 'UNKNOWN';
  switch (rawVal.trim().toUpperCase()) {
    case 'PASS':
      return 'PASS';
    case 'LOCAL_SQLITE':
    case 'LOCAL_OPTIONAL':
    case 'OFFLINE_SIM':
    case 'DEMO_EPHEMERAL':
    case 'PAUSED_IGNORED':
      return 'LOCAL';
    case 'STALE':
      return 'WARN';
    case 'FAIL':
    case 'ACTIVE':
    case 'ENGAGED':
    case 'LOCKED':
      return 'FAIL';
    default:
      return 'UNKNOWN';
  }
}

export const LiveReadinessPage: React.FC = () => {
  const [readiness, setReadiness] = useState<SystemReadiness | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [guardian, setGuardian] = useState<GuardianStatus | null>(null);
  const [dataQuality, setDataQuality] = useState<DataQualityReport | null>(null);
  const [cortex, setCortex] = useState<CortexStatus | null>(null);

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
      const [rd, hl, gd, dq, cx] = await Promise.allSettled([
        api.getReadiness(signal),
        api.getHealth(signal),
        api.getGuardianStatus(signal),
        api.getDataQuality(signal),
        api.getCortexStatus(false, signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (rd.status === 'fulfilled') setReadiness(rd.value);
      else errs.push(`readiness: ${rd.reason?.message || 'unavailable'}`);

      if (hl.status === 'fulfilled') setHealth(hl.value);
      else errs.push(`health: ${hl.reason?.message || 'unavailable'}`);

      if (gd.status === 'fulfilled') setGuardian(gd.value);
      else errs.push(`guardian: ${gd.reason?.message || 'unavailable'}`);

      if (dq.status === 'fulfilled') setDataQuality(dq.value);
      else errs.push(`market/data-quality: ${dq.reason?.message || 'unavailable'}`);

      if (cx.status === 'fulfilled') setCortex(cx.value);
      else errs.push(`cortex/status: ${cx.reason?.message || 'unavailable'}`);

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
  const evalTs = readiness?.evaluated_at_utc || null;

  const backendCheckItems: ReadinessCheckItem[] = BACKEND_CHECK_SPECS
    .filter((spec) => spec.key !== 'live_lock' || checkMap.live_lock !== undefined)
    .map((spec) => {
      const rawVal = checkMap[spec.key];
      const tone = interpretReadinessCheckTone(rawVal);
      return {
        id: spec.key,
        label: `${spec.label} (${spec.key})`,
        status: rawVal ?? 'UNKNOWN',
        tone,
        source: 'GET /api/v1/system/readiness',
        checkedAt: evalTs,
        detail: rawVal
          ? `${spec.detail}${tone === 'LOCAL' ? ' (Local/Demo mode — not eligible for deployed paper)' : ''}`
          : `Check "${spec.key}" was not returned by /api/v1/system/readiness.`,
      };
    });

  const hasMarketFreshnessEvidence = Boolean(
    dataQuality &&
      dataQuality.latest_quote_timestamp_utc &&
      dataQuality.data_age_seconds != null &&
      dataQuality.is_stale === false
  );
  const marketDataStatus = !dataQuality
    ? 'UNAVAILABLE'
    : dataQuality.is_stale === true
    ? 'STALE'
    : hasMarketFreshnessEvidence
    ? 'FRESH'
    : 'UNKNOWN';

  const marketDataTone: CheckTone = !dataQuality
    ? 'UNKNOWN'
    : dataQuality.is_stale === true
    ? 'WARN'
    : hasMarketFreshnessEvidence
    ? 'PASS'
    : 'UNKNOWN';

  const extraChecks: ReadinessCheckItem[] = [
    {
      id: 'backend_health',
      label: 'Backend Operational Health',
      status: health?.status || 'UNKNOWN',
      tone: health ? (health.status === 'HEALTHY' ? 'PASS' : 'WARN') : 'UNKNOWN',
      source: 'GET /api/v1/system/health',
      checkedAt: health?.timestamp_utc || null,
      detail: health
        ? `Environment: ${health.environment} • Timestamp: ${health.timestamp_utc}`
        : 'Health endpoint unavailable.',
    },
    {
      id: 'market_data_freshness',
      label: 'Market-Data Freshness & Feed Quality',
      status: marketDataStatus,
      tone: marketDataTone,
      source: 'GET /api/v1/market/data-quality',
      checkedAt: dataQuality?.latest_quote_timestamp_utc || null,
      detail: dataQuality
        ? `Feed: ${dataQuality.active_feed.toUpperCase()} (${dataQuality.feed_caveat}) • Quarantined: ${dataQuality.quarantined_items_count}. ${
            hasMarketFreshnessEvidence
              ? `Quote age: ${dataQuality.data_age_seconds}s`
              : 'Missing latest_quote_timestamp_utc / data_age_seconds / is_stale from backend; historical daily counts do not prove live freshness.'
          }`
        : 'Market data quality report unavailable.',
    },
    {
      id: 'cortex_provider',
      label: 'Cortex & Model Provider Verification',
      status: cortex ? cortex.status : 'UNKNOWN',
      tone: cortex ? (cortex.connected && !cortex.is_mock ? 'PASS' : cortex.is_mock ? 'LOCAL' : 'FAIL') : 'UNKNOWN',
      source: 'GET /api/v1/cortex/status',
      checkedAt: cortex?.checked_at_utc || null,
      detail: cortex
        ? `${cortex.provider || 'UNKNOWN'} / ${cortex.model_id || 'UNKNOWN'} • ${cortex.reason}`
        : 'Cortex status unavailable.',
    },
  ];

  const allChecks = [...backendCheckItems, ...extraChecks];

  // Three strictly separated readiness concepts
  const backendOperationalReady = Boolean(health && health.status === 'HEALTHY');
  const paperExecutionEligible = Boolean(
    readiness &&
      readiness.ready === true &&
      readiness.execution_allowed === true &&
      readiness.deployment_classification === 'DEPLOYED_PAPER' &&
      readiness.environment.toUpperCase() === 'PAPER'
  );

  const badgeForTone = (tone: CheckTone) => {
    switch (tone) {
      case 'PASS':
        return 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30';
      case 'LOCAL':
        return 'bg-blue-500/10 text-blue-300 border-blue-500/30';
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
          <h1 className="text-2xl font-bold text-white tracking-tight">Live Readiness &amp; Safety Gates</h1>
          <p className="text-sm text-gray-400 mt-1">
            Mapped 1:1 to backend ExecutionReadinessGate checks. Unknown or missing checks never default to PASS.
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

      {/* Three Distinct Readiness Concepts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-gray-400">1. Backend Operational</span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full border font-mono ${
                health
                  ? backendOperationalReady
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-gray-800 text-gray-300 border-gray-700'
              }`}
            >
              {health ? health.status : 'UNKNOWN'}
            </span>
          </div>
          <p className="text-xs text-gray-400">
            Environment: <span className="font-mono text-white">{readiness?.environment || health?.environment || 'UNKNOWN'}</span> • Build:{' '}
            <span className="font-mono text-gray-300">{readiness?.build_sha?.slice(0, 8) || 'UNKNOWN'}</span>
          </p>
        </div>

        <div
          className={`rounded-xl border p-5 space-y-2 ${
            paperExecutionEligible
              ? 'bg-emerald-950/20 border-emerald-700/40'
              : 'bg-amber-950/20 border-amber-700/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-gray-400">2. Paper Execution Eligibility</span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full border font-mono ${
                readiness
                  ? paperExecutionEligible
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-gray-800 text-gray-300 border-gray-700'
              }`}
            >
              {readiness ? (paperExecutionEligible ? 'ELIGIBLE (PAPER)' : 'BLOCKED') : 'UNKNOWN'}
            </span>
          </div>
          <p className="text-xs text-gray-300">
            Classification: <span className="font-mono text-white">{readiness?.deployment_classification || 'UNKNOWN'}</span>
          </p>
          {readiness?.blocking_reasons && readiness.blocking_reasons.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-amber-200 list-disc list-inside font-mono">
              {readiness.blocking_reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-gray-400 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-purple-400" />
              3. Live-Trading Authorization
            </span>
            <span className="px-2.5 py-0.5 text-xs font-bold rounded-full border font-mono bg-rose-500/15 text-rose-300 border-rose-500/30">
              LIVE LOCKED — EXPLICIT ACTIVATION NOT IMPLEMENTED
            </span>
          </div>
          <p className="text-xs text-gray-400">
            Live authorization is never inferred from readiness or risk budget. Server-side live activation is not implemented; live risk budget:{' '}
            <span className="font-mono text-white">
              {guardian ? `$${guardian.live_risk_budget.toFixed(2)}` : 'UNKNOWN'}
            </span>
            .
          </p>
        </div>
      </div>

      {/* Individual Checks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {allChecks.map((item) => (
          <div key={item.id} className="bg-[#111827] border border-gray-800 rounded-xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                {item.tone === 'PASS' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                ) : item.tone === 'LOCAL' || item.tone === 'WARN' ? (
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
                {item.checkedAt ? new Date(item.checkedAt).toLocaleString() : lastSyncUtc ? 'Timestamp not reported' : 'Not verified'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
