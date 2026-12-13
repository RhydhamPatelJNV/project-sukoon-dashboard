import React, { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck, AlertOctagon, CheckCircle2, Lock, FileText } from 'lucide-react';
import { api } from '../api/client';
import { GuardianStatus } from '../types';

export const GuardianPage: React.FC = () => {
  const [status, setStatus] = useState<GuardianStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [panicReason, setPanicReason] = useState<string>('');
  const [recovering, setRecovering] = useState<boolean>(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryMsg, setRecoveryMsg] = useState<string | null>(null);
  const [orphanOrderId, setOrphanOrderId] = useState<string>('');
  const [orphanAccountId, setOrphanAccountId] = useState<string>('');
  const [reconcilingOrphan, setReconcilingOrphan] = useState<boolean>(false);
  const [orphanMsg, setOrphanMsg] = useState<string | null>(null);

  const loadStatus = async () => {
    try {
      setLoading(true);
      const data = await api.getGuardianStatus();
      setStatus(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleTriggerSafeMode = async () => {
    const reason = panicReason.trim() || 'Manual emergency stop triggered via operator dashboard';
    if (!confirm(`Engage Emergency Kill-Switch? Reason: ${reason}`)) return;
    try {
      await api.triggerSafeMode(reason, 'WebDashboardOperator');
      setPanicReason('');
      loadStatus();
    } catch (e: any) {
      alert(`Error engaging kill-switch: ${e.message}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-gray-800 pb-4">
        <h1 className="text-2xl font-bold text-white tracking-tight">Sukoon Guardian — Deterministic Authority</h1>
        <p className="text-sm text-gray-400 mt-1">
          Independent pre-trade risk engine. Cortex and AI models cannot modify policy or override vetoes.
        </p>
      </div>

      {/* Kill Switch Banner */}
      <div className={`p-6 rounded-2xl border ${
        status?.kill_switch_active 
          ? 'bg-red-500/10 border-red-500/30' 
          : 'bg-emerald-500/10 border-emerald-500/20'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {status?.kill_switch_active ? (
              <AlertOctagon className="w-8 h-8 text-red-500" />
            ) : (
              <ShieldCheck className="w-8 h-8 text-emerald-400" />
            )}
            <div>
              <h2 className="text-lg font-bold text-white">
                {status?.kill_switch_active ? 'EMERGENCY KILL SWITCH ENGAGED' : 'GUARDIAN INTERLOCKS ACTIVE'}
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                {status?.kill_switch_active 
                  ? `Entries Halted: ${status.kill_switch_reason}` 
                  : 'All 10 deterministic pre-trade interlocks continuously evaluating.'}
              </p>
              {status?.kill_switch_active && Array.isArray((status as any)?.recovery_requirements) && (status as any).recovery_requirements.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-red-300 list-disc list-inside">
                  {(status as any).recovery_requirements.map((req: string, idx: number) => (
                    <li key={idx}>{req}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {status?.kill_switch_active && (
            <button
              disabled={recovering}
              onClick={async () => {
                setRecovering(true);
                setRecoveryError(null);
                setRecoveryMsg(null);
                try {
                  const res = await api.recoverKillSwitch();
                  setRecoveryMsg(res?.message || 'Kill switch recovered after all readiness checks passed.');
                  await loadStatus();
                } catch (err: any) {
                  setRecoveryError(
                    err?.message || 'Kill switch recovery blocked until all readiness and broker reconciliation checks pass.'
                  );
                } finally {
                  setRecovering(false);
                }
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              {recovering ? 'Verifying & Recovering...' : 'Verify & Recover Kill Switch'}
            </button>
          )}
        </div>
        {recoveryError && (
          <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
            Recovery Blocked: {recoveryError}
          </div>
        )}
        {recoveryMsg && (
          <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
            {recoveryMsg}
          </div>
        )}
        {status?.kill_switch_active && (
          <div className="mt-4 pt-4 border-t border-red-500/20">
            <div className="text-xs font-semibold text-gray-200 mb-2">
              Reconcile Broker Orphan (Audited Zero-Fill Terminal Verification)
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Broker Order ID (from Alpaca Paper)"
                value={orphanOrderId}
                onChange={(e) => setOrphanOrderId(e.target.value)}
                className="flex-1 bg-gray-950 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-white font-mono"
              />
              <input
                type="text"
                placeholder="Expected Paper Account ID"
                value={orphanAccountId}
                onChange={(e) => setOrphanAccountId(e.target.value)}
                className="flex-1 bg-gray-950 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-white font-mono"
              />
              <button
                disabled={reconcilingOrphan || !orphanOrderId.trim() || !orphanAccountId.trim()}
                onClick={async () => {
                  if (!confirm(`Verify and reconcile broker order ${orphanOrderId.trim()} on paper account ${orphanAccountId.trim()}?`)) return;
                  setReconcilingOrphan(true);
                  setOrphanMsg(null);
                  try {
                    const res = await api.reconcileOrphan(orphanOrderId.trim(), orphanAccountId.trim(), `ui-orphan-${orphanOrderId.trim()}`);
                    setOrphanMsg(`Reconciled: ${res.resolution_status || 'TERMINAL_ZERO_FILL_RESOLVED'}`);
                    await loadStatus();
                  } catch (err: any) {
                    setOrphanMsg(`Orphan reconciliation blocked: ${err?.message || 'Unknown error'}`);
                  } finally {
                    setReconcilingOrphan(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {reconcilingOrphan ? 'Verifying...' : 'Reconcile Orphan'}
              </button>
            </div>
            {orphanMsg && (
              <div className="mt-2 text-xs font-mono text-amber-200">{orphanMsg}</div>
            )}
          </div>
        )}
      </div>

      {/* 10 Interlocks Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>India LRS Compliance</span>
            <Lock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">CASH ONLY</div>
          <p className="text-[11px] text-gray-500 mt-1">Zero margin borrowing, zero shorting, zero leverage.</p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Daily Loss Limit</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-amber-400">
            {status ? `${(status.daily_loss_limit_pct * 100).toFixed(1)}%` : '2.0%'}
          </div>
          <p className="text-[11px] text-gray-500 mt-1">Intraday loss halts entries for remainder of day.</p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Max Trailing Drawdown</span>
            <ShieldAlert className="w-4 h-4 text-red-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-red-400">
            {status ? `${(status.max_drawdown_limit_pct * 100).toFixed(1)}%` : '6.0%'}
          </div>
          <p className="text-[11px] text-gray-500 mt-1">Breach triggers emergency safe mode and Telegram alert.</p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Single Stock Concentration</span>
            <FileText className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">
            {status ? `${(status.max_position_concentration_pct * 100).toFixed(1)}%` : '10.0%'}
          </div>
          <p className="text-[11px] text-gray-500 mt-1">Maximum portfolio allocation per equity.</p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Single Order Notional Cap</span>
            <FileText className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">
            ${status?.max_order_notional?.toLocaleString() || '25,000'}
          </div>
          <p className="text-[11px] text-gray-500 mt-1">Max dollar value for any individual order.</p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Live Risk Allocation</span>
            <Lock className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">$0.00</div>
          <p className="text-[11px] text-gray-500 mt-1">Default live budget. Gated by signed user activation.</p>
        </div>
      </div>

      {/* Manual Emergency Kill Switch Action */}
      <div className="bg-[#111827] border border-red-900/40 rounded-xl p-6">
        <h2 className="text-base font-semibold text-white">Emergency Panic Action (Safe Mode)</h2>
        <p className="text-xs text-gray-400 mt-1">
          Instantly halts all pending entries, notifies Telegram, and locks strategy execution.
        </p>
        <div className="mt-4 flex gap-3">
          <input
            type="text"
            placeholder="Reason for manual emergency stop (optional)..."
            value={panicReason}
            onChange={(e) => setPanicReason(e.target.value)}
            className="flex-1 bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-xs text-white focus:outline-none focus:border-red-500 font-mono"
          />
          <button
            onClick={handleTriggerSafeMode}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition shadow-lg shadow-red-600/20"
          >
            ENGAGE KILL SWITCH
          </button>
        </div>
      </div>
    </div>
  );
};
