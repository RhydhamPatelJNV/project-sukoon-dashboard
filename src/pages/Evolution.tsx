import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  FlaskConical,
  ShieldCheck,
  FileSearch,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import {
  AutonomousDiagnosticsResponse,
  DynamicStrategy,
  ExperimentSummary,
} from '../types';

export const EvolutionPage: React.FC = () => {
  const [strategies, setStrategies] = useState<DynamicStrategy[]>([]);
  const [experiments, setExperiments] = useState<ExperimentSummary | null>(null);
  const [diagnostics, setDiagnostics] = useState<AutonomousDiagnosticsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [generating, setGenerating] = useState<boolean>(false);
  const [busyStrategyId, setBusyStrategyId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [saigResults, setSaigResults] = useState<Record<string, any>>({});
  const [reviewResults, setReviewResults] = useState<Record<string, any>>({});

  const inFlightRef = useRef<boolean>(false);

  const loadEvolution = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const [stratsRes, expRes, diagRes] = await Promise.allSettled([
        api.getEvolutionStrategies(signal),
        api.getExperiments(signal),
        api.getAutonomousDiagnostics(15, signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (stratsRes.status === 'fulfilled') setStrategies(stratsRes.value);
      else errs.push(`strategies: ${stratsRes.reason?.message || 'unavailable'}`);

      if (expRes.status === 'fulfilled') setExperiments(expRes.value);
      else errs.push(`experiments: ${expRes.reason?.message || 'unavailable'}`);

      if (diagRes.status === 'fulfilled') setDiagnostics(diagRes.value);
      else errs.push(`diagnostics: ${diagRes.reason?.message || 'unavailable'}`);

      if (errs.length > 0) setError(errs.join(' | '));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadEvolution(controller.signal);
    return () => controller.abort();
  }, [loadEvolution]);

  const handleGenerate = async () => {
    setGenerating(true);
    setActionFeedback(null);
    try {
      const created = await api.generateStrategyHypothesis();
      setActionFeedback({
        ok: true,
        text: `Generated hypothesis ${created.strategy_id} (${created.name}) in state ${created.lifecycle}.`,
      });
      await loadEvolution();
    } catch (err: any) {
      setActionFeedback({ ok: false, text: err?.message || 'Failed to generate hypothesis.' });
    } finally {
      setGenerating(false);
    }
  };

  const classifyVerdict = (
    rawStatus: any,
    explicitBool?: boolean | null
  ): 'PASS' | 'CONDITIONAL' | 'FAIL' | 'BLOCKED' | 'INCOMPLETE' | 'ERROR' | 'UNKNOWN' => {
    const up = typeof rawStatus === 'string' ? rawStatus.trim().toUpperCase() : '';
    if (up === 'PASS' || up === 'PASSED' || up === 'APPROVED' || up === 'CLEARED_FOR_PAPER') {
      return explicitBool === false ? 'FAIL' : 'PASS';
    }
    if (up === 'CONDITIONAL_PASS') return 'CONDITIONAL';
    if (up === 'FAIL' || up === 'FAILED' || up === 'REJECTED' || up === 'NEEDS_REVISION' || up === 'CHALLENGE') {
      return 'FAIL';
    }
    if (up.includes('BLOCK')) return 'BLOCKED';
    if (up.includes('INCOMPLETE') || up.includes('INSUFFICIENT') || up.includes('UNAVAILABLE')) return 'INCOMPLETE';
    if (up.includes('ERROR')) return 'ERROR';
    // COMPLETED means operation finished — never treat COMPLETED as PASS
    if (up === 'COMPLETED') {
      return explicitBool === true ? 'PASS' : explicitBool === false ? 'FAIL' : 'UNKNOWN';
    }
    if (explicitBool === true) return 'PASS';
    if (explicitBool === false) return 'FAIL';
    return 'UNKNOWN';
  };

  const evaluateReviewDecision = (res: any): { ok: boolean; label: string } => {
    if (!res || typeof res !== 'object') return { ok: false, label: 'UNKNOWN' };
    if (res.blocked || res.review_status === 'REVIEW_BLOCKED') {
      return { ok: false, label: 'BLOCKED' };
    }
    if (res.is_mock_only || res.review_status === 'MOCK_ONLY') {
      return { ok: false, label: 'BLOCKED (MOCK_ONLY)' };
    }
    const reviews: Array<Record<string, any>> = Array.isArray(res.reviews) ? res.reviews : [];
    const prop = reviews.find((r) => String(r.role || '').toUpperCase() === 'PROPONENT');
    const crit = reviews.find((r) => String(r.role || '').toUpperCase() === 'CRITIC');
    const propVerdict = String(res.proponent_verdict || prop?.verdict || 'UNKNOWN').toUpperCase();
    const critVerdict = String(res.critic_verdict || crit?.verdict || 'UNKNOWN').toUpperCase();
    const saigOk = res.saig_passed === true;

    if (critVerdict === 'CHALLENGE' || res.decision === 'NEEDS_REVISION') {
      return { ok: false, label: `NEEDS_REVISION (CRITIC=${critVerdict})` };
    }
    if (res.decision === 'APPROVED' && propVerdict === 'APPROVE' && critVerdict === 'PASS' && saigOk) {
      return { ok: true, label: 'APPROVED' };
    }
    if (propVerdict === 'APPROVE' && critVerdict === 'PASS' && saigOk && res.approved === true) {
      return { ok: true, label: 'APPROVED' };
    }
    return {
      ok: false,
      label: String(res.decision || 'UNKNOWN'),
    };
  };

  const handleSaigAudit = async (strategyId: string) => {
    setBusyStrategyId(strategyId);
    setActionFeedback(null);
    try {
      const res = await api.auditStrategySaig(strategyId);
      setSaigResults((prev) => ({ ...prev, [strategyId]: res }));
      const verdict = classifyVerdict(res?.verdict || res?.status, res?.passed);
      setActionFeedback({
        ok: verdict === 'PASS',
        text: `SAIG audit for ${strategyId}: ${verdict}${res?.verdict ? ` (${res.verdict})` : ''}.`,
      });
      await loadEvolution();
    } catch (err: any) {
      setActionFeedback({ ok: false, text: `SAIG audit ERROR for ${strategyId}: ${err?.message}` });
    } finally {
      setBusyStrategyId(null);
    }
  };

  const handleSpecialistReview = async (strategyId: string) => {
    setBusyStrategyId(strategyId);
    setActionFeedback(null);
    try {
      const res = await api.reviewStrategy(strategyId);
      setReviewResults((prev) => ({ ...prev, [strategyId]: res }));
      const evalRes = evaluateReviewDecision(res);
      setActionFeedback({
        ok: evalRes.ok,
        text: `Specialist review for ${strategyId}: ${evalRes.label}${res?.blocking_reason ? ` — ${res.blocking_reason}` : ''}.`,
      });
      await loadEvolution();
    } catch (err: any) {
      setActionFeedback({ ok: false, text: `Specialist review ERROR for ${strategyId}: ${err?.message}` });
    } finally {
      setBusyStrategyId(null);
    }
  };

  const handleQualify = async (strategyId: string) => {
    setBusyStrategyId(strategyId);
    setActionFeedback(null);
    try {
      const res = await api.qualifyStrategy(strategyId);
      const verdict = res?.qualified === true
        ? 'PASS'
        : classifyVerdict(res?.decision || res?.verdict || res?.status, res?.qualified);
      setActionFeedback({
        ok: verdict === 'PASS' && res?.qualified === true,
        text: `Qualification for ${strategyId}: ${verdict} — ${res?.summary || res?.reason || ''}`,
      });
      await loadEvolution();
    } catch (err: any) {
      setActionFeedback({ ok: false, text: `Qualification ERROR/BLOCKED for ${strategyId}: ${err?.message}` });
    } finally {
      setBusyStrategyId(null);
    }
  };

  const failedOrRejected = strategies.filter((s) =>
    ['REJECTED', 'DROPPED', 'RETIRED', 'NEEDS_REVISION', 'REVIEW_BLOCKED', 'QUARANTINED', 'SUSPENDED'].includes(
      s.lifecycle
    )
  );
  const paperTesting = strategies.filter((s) =>
    ['INCUBATING', 'PAPER_ACTIVE', 'PROBATION'].includes(s.lifecycle)
  );
  const promotionEligible = strategies.filter((s) =>
    ['CONFIDENT_ACTIVE', 'PROMOTION_ELIGIBLE'].includes(s.lifecycle)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Evolution Sandbox & Research Evidence</h1>
          <p className="text-sm text-gray-400 mt-1">
            Strategy hypothesis synthesis, experiment registry trials, SAIG adversarial audits, CSCV/PBO qualification, and lifecycle transitions.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadEvolution()}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white"
          >
            <Sparkles className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>{generating ? 'Synthesizing...' : 'Generate Hypothesis'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>Backend telemetry error: {error}</span>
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

      {/* Experiment Registry & Lifecycle Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Recorded Experiment Trials</span>
            <FlaskConical className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white font-mono">
            {experiments ? experiments.total_trials : 'UNAVAILABLE'}
          </div>
          <p className="text-[11px] text-gray-500 mt-1 font-mono">
            {experiments
              ? Object.entries(experiments.by_family)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(' • ')
              : 'Experiment registry unavailable'}
          </p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <span className="text-xs text-gray-400">Paper Testing / Incubating</span>
          <div className="mt-2 text-2xl font-bold text-blue-400 font-mono">{paperTesting.length}</div>
          <p className="text-[11px] text-gray-500 mt-1">
            INCUBATING, PAPER_ACTIVE, or PROBATION
          </p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <span className="text-xs text-gray-400">Promotion Eligible (Live Locked)</span>
          <div className="mt-2 text-2xl font-bold text-emerald-400 font-mono">{promotionEligible.length}</div>
          <p className="text-[11px] text-gray-500 mt-1">
            CONFIDENT_ACTIVE / PROMOTION_ELIGIBLE
          </p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <span className="text-xs text-gray-400">Rejected / Dropped / Blocked</span>
          <div className="mt-2 text-2xl font-bold text-rose-400 font-mono">{failedOrRejected.length}</div>
          <p className="text-[11px] text-gray-500 mt-1">
            Failed validation, SAIG, review, or retired
          </p>
        </div>
      </div>

      {/* Strategy Evidence & Audit History */}
      <div className="space-y-4">
        <h2 className="text-base font-semibold text-white">Strategy Development, Validation & Transition History</h2>
        {strategies.length === 0 ? (
          <div className="bg-[#111827] border border-gray-800 rounded-xl p-8 text-center text-xs font-mono text-gray-400">
            {loading ? 'Loading strategy development records...' : 'No strategy hypotheses found in backend registry.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {strategies.map((s) => {
              const saig = saigResults[s.strategy_id];
              const review = reviewResults[s.strategy_id];
              const busy = busyStrategyId === s.strategy_id;
              return (
                <div key={s.strategy_id} className="bg-[#111827] border border-gray-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-white">{s.name}</h3>
                      <p className="text-[11px] font-mono text-gray-400">
                        {s.strategy_id} • v{s.version || '1.0.0'} • {s.factor_type} •{' '}
                        {s.generation_source || 'UNKNOWN_SOURCE'}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full border bg-gray-800 text-gray-200 border-gray-700 font-mono">
                      {s.lifecycle}
                    </span>
                  </div>

                  <p className="text-xs text-gray-300 bg-gray-900/60 border border-gray-800/80 rounded-lg p-2.5">
                    {s.hypothesis}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono text-xs">
                    <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                      <span className="text-[10px] text-gray-500 block">TRADES</span>
                      <span className="text-white font-bold">{s.total_trades}</span>
                    </div>
                    <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                      <span className="text-[10px] text-gray-500 block">SHARPE</span>
                      <span className="text-emerald-400 font-bold">{s.sharpe_ratio.toFixed(2)}</span>
                    </div>
                    <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                      <span className="text-[10px] text-gray-500 block">PROFIT FACTOR</span>
                      <span className="text-blue-400 font-bold">{s.profit_factor.toFixed(2)}</span>
                    </div>
                    <div className="bg-gray-900/60 p-2 rounded border border-gray-800">
                      <span className="text-[10px] text-gray-500 block">MAX DD</span>
                      <span className="text-amber-400 font-bold">{s.max_drawdown_pct.toFixed(2)}%</span>
                    </div>
                  </div>

                  {/* Research / Audit Status */}
                  <div className="text-[11px] font-mono text-gray-400 space-y-1 bg-gray-950/60 border border-gray-800 rounded-lg p-2.5">
                    <div>
                      Qualification:{' '}
                      <span className="text-white">
                        {s.qualified ? 'QUALIFIED' : 'NOT_QUALIFIED / PENDING'}
                      </span>
                    </div>
                    <div>
                      Backtest Config Hash:{' '}
                      <span className="text-gray-300">{s.backtest_config_hash || 'UNAVAILABLE'}</span>
                    </div>
                    <div>
                      SAIG Adversarial Audit:{' '}
                      {saig ? (() => {
                        const v = classifyVerdict(saig.verdict || saig.status, saig.passed);
                        return (
                          <span className={v === 'PASS' ? 'text-emerald-300' : 'text-rose-300'}>
                            {v}{saig.verdict ? ` (${saig.verdict})` : ''}
                          </span>
                        );
                      })() : (
                        <span className="text-gray-500">NOT RUN IN THIS SESSION (click Run SAIG Audit)</span>
                      )}
                    </div>
                    <div>
                      Specialist vs Critic Review:{' '}
                      {review ? (() => {
                        const evalRes = evaluateReviewDecision(review);
                        return (
                          <span className={evalRes.ok ? 'text-emerald-300' : 'text-amber-300'}>
                            {evalRes.label}
                            {review.blocking_reason ? ` — ${review.blocking_reason}` : ''}
                          </span>
                        );
                      })() : (
                        <span className="text-gray-500">NOT RUN IN THIS SESSION (click Run Review)</span>
                      )}
                    </div>
                  </div>

                  {/* Lifecycle Transition Audit History */}
                  <div>
                    <div className="text-[10px] font-mono uppercase text-gray-500 mb-1">
                      Lifecycle Transition History
                    </div>
                    {Array.isArray(s.transition_history) && s.transition_history.length > 0 ? (
                      <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono">
                        {s.transition_history.slice(-5).map((tr, idx) => (
                          <div key={idx} className="bg-gray-900/60 px-2 py-1 rounded border border-gray-800/70 text-gray-300">
                            {tr.from || '?'} → <span className="text-white font-semibold">{tr.to || '?'}</span>{' '}
                            {tr.reason ? `(${tr.reason})` : ''}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] font-mono text-gray-500">No lifecycle transitions recorded yet.</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-800">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSpecialistReview(s.strategy_id)}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200"
                    >
                      <FileSearch className="w-3 h-3" />
                      <span>Run Review</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaigAudit(s.strategy_id)}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-purple-600/30 hover:bg-purple-600/50 disabled:opacity-50 text-purple-200 border border-purple-500/40"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>Run SAIG Audit</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleQualify(s.strategy_id)}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-blue-600/30 hover:bg-blue-600/50 disabled:opacity-50 text-blue-200 border border-blue-500/40"
                    >
                      {s.qualified ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      <span>Run CSCV/PBO Qualification</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Autonomous Diagnostics Audit Trail */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-white">Recent Autonomous Scan & Transition Diagnostics</h2>
        {diagnostics && Array.isArray(diagnostics.recent_cycles) && diagnostics.recent_cycles.length > 0 ? (
          <div className="space-y-2 max-h-64 overflow-y-auto font-mono text-xs">
            {diagnostics.recent_cycles.slice(0, 10).map((cyc, idx) => (
              <div key={cyc.cycle_id || idx} className="p-2.5 rounded-lg bg-gray-900/70 border border-gray-800 text-gray-300">
                <div className="flex flex-wrap justify-between gap-2 text-white">
                  <span>Cycle {cyc.cycle_id || idx}</span>
                  <span className="text-gray-400">{cyc.started_at_utc || cyc.ended_at_utc || ''}</span>
                </div>
                <div className="text-[11px] text-gray-400 mt-1">
                  Phase: {cyc.market_phase || 'UNKNOWN'} • Verified Paper Deployments: {cyc.verified_paper_deployments ?? 0} • Outcomes: {JSON.stringify(cyc.reason_counts || cyc.outcomes || {})}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs font-mono text-gray-500">
            {diagnostics ? 'No persisted scan cycle diagnostics recorded yet.' : 'Diagnostics unavailable.'}
          </p>
        )}
      </div>
    </div>
  );
};
