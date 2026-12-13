import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { api, AuthSessionStatus, getApiBaseUrl } from '../api/client';
import { GuardianStatus, TelegramStatus } from '../types';

export const SettingsPage: React.FC = () => {
  const [session, setSession] = useState<AuthSessionStatus | null>(null);
  const [tgStatus, setTgStatus] = useState<TelegramStatus | null>(null);
  const [guardianStatus, setGuardianStatus] = useState<GuardianStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [sessRes, tgRes, gdRes] = await Promise.allSettled([
        api.getSession(signal),
        api.getTelegramStatus(signal),
        api.getGuardianStatus(signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (sessRes.status === 'fulfilled') setSession(sessRes.value);
      else errs.push(`session: ${sessRes.reason?.message || 'unavailable'}`);

      if (tgRes.status === 'fulfilled') setTgStatus(tgRes.value);
      else errs.push(`telegram: ${tgRes.reason?.message || 'unavailable'}`);

      if (gdRes.status === 'fulfilled') setGuardianStatus(gdRes.value);
      else errs.push(`guardian: ${gdRes.reason?.message || 'unavailable'}`);

      if (errs.length > 0) setError(errs.join(' | '));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadSettings(controller.signal);
    return () => controller.abort();
  }, [loadSettings]);

  const handleSignOut = async () => {
    await api.logout();
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Settings &amp; Security</h1>
          <p className="text-sm text-gray-400 mt-1">
            Operator session authentication, API routing, Guardian policy telemetry, and Telegram notification status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadSettings()}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>Partial settings telemetry error: {error}</span>
        </div>
      )}

      {/* Operator Session Status */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Operator Session (Signed HttpOnly Cookie)</h2>
            <p className="text-xs text-gray-400 mt-1">
              Authenticated via server-signed <span className="font-mono">HttpOnly</span> cookie + CSRF protection. Operator credentials and broker secrets are never stored in browser storage or Vite env vars.
            </p>
            <p className="text-[11px] font-mono text-gray-500 mt-1">
              Configured API Base: <span className="text-gray-300">{getApiBaseUrl()}</span>
            </p>
            {session?.expires_at_utc && (
              <p className="text-[11px] font-mono text-gray-500 mt-0.5">
                Session expires: {session.expires_at_utc}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                session?.authenticated
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
              }`}
            >
              {session ? (session.authenticated ? 'ACTIVE SESSION' : 'UNAUTHENTICATED') : 'UNAVAILABLE'}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-medium rounded-lg transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>

      {/* Live Backend & Notification Readiness */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-300">Telegram Alert Channel</span>
            <span
              className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                !tgStatus
                  ? 'bg-gray-800 text-gray-300 border-gray-700'
                  : tgStatus.configured
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
              }`}
            >
              {tgStatus ? (tgStatus.configured ? 'CONFIGURED' : 'UNCONFIGURED') : 'UNAVAILABLE'}
            </span>
          </div>
          {tgStatus && (
            <p className="text-xs text-gray-400 font-mono">
              Dispatched Alerts: {tgStatus.dispatched_count} | Token Present: {tgStatus.has_token ? 'Yes' : 'No'}
            </p>
          )}
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-300">Sukoon Guardian Risk Policy</span>
            <span
              className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                guardianStatus
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-gray-800 text-gray-300 border-gray-700'
              }`}
            >
              {guardianStatus ? 'ACTIVE' : 'UNAVAILABLE'}
            </span>
          </div>
          {guardianStatus && (
            <p className="text-xs text-gray-400 font-mono">
              Max Drawdown: {(guardianStatus.max_drawdown_limit_pct * 100).toFixed(2)}% | Max Order: $
              {guardianStatus.max_order_notional.toLocaleString()} | Live Budget: $
              {guardianStatus.live_risk_budget.toFixed(2)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
