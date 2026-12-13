import React, { useEffect, useState } from 'react';
import { api, AuthSessionStatus } from '../api/client';
import { GuardianStatus, TelegramStatus } from '../types';

export const SettingsPage: React.FC = () => {
  const [session, setSession] = useState<AuthSessionStatus | null>(null);
  const [tgStatus, setTgStatus] = useState<TelegramStatus | null>(null);
  const [guardianStatus, setGuardianStatus] = useState<GuardianStatus | null>(null);

  useEffect(() => {
    api.getSession().then(setSession).catch(() => {});
    api.getTelegramStatus().then(setTgStatus).catch(() => {});
    api.getGuardianStatus().then(setGuardianStatus).catch(() => {});
  }, []);

  const handleSignOut = async () => {
    await api.logout();
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-gray-800 pb-4">
        <h1 className="text-2xl font-bold text-white">Settings</h1>
        <p className="text-sm text-gray-400 mt-1">
          Operator session authentication, Guardian policy telemetry, and Telegram notification status.
        </p>
      </div>

      {/* Operator Session Status */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Operator Session (Signed HttpOnly Cookie)</h2>
            <p className="text-xs text-gray-400 mt-1">
              Authenticated via server-signed <span className="font-mono">HttpOnly</span> cookie + CSRF protection. Operator credentials are never stored in browser storage.
            </p>
            {session?.expires_at_utc && (
              <p className="text-[11px] font-mono text-gray-500 mt-1">
                Session expires: {session.expires_at_utc}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
              {session?.authenticated ? 'ACTIVE SESSION' : 'CHECKING'}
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
                tgStatus?.configured
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
              }`}
            >
              {tgStatus ? (tgStatus.configured ? 'CONFIGURED' : 'UNCONFIGURED') : 'CHECKING...'}
            </span>
          </div>
          {tgStatus && (
            <p className="text-xs text-gray-400">
              Dispatched Alerts: {tgStatus.dispatched_count} | Token Present: {tgStatus.has_token ? 'Yes' : 'No'}
            </p>
          )}
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-300">Sukoon Guardian Risk Policy</span>
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              {guardianStatus ? `ACTIVE` : 'LOADING...'}
            </span>
          </div>
          {guardianStatus && (
            <p className="text-xs text-gray-400">
              Max Drawdown: {(guardianStatus.max_drawdown_limit_pct * 100).toFixed(1)}% | Max Order: ${guardianStatus.max_order_notional.toLocaleString()} | Live Budget: ${guardianStatus.live_risk_budget.toFixed(2)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
