import React, { useState } from 'react';
import { Lock, ShieldCheck, AlertCircle } from 'lucide-react';
import { api } from '../api/client';

interface LoginScreenProps {
  notice?: string | null;
  onAuthenticated: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ notice, onAuthenticated }) => {
  const [operatorKey, setOperatorKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = operatorKey.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const session = await api.login(trimmed);
      if (session.authenticated) {
        setOperatorKey('');
        onAuthenticated();
      } else {
        setError('Authentication failed.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Verify your operator credential.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-gray-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#111827] border border-gray-800 rounded-2xl p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/20">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">Project Sukoon</h1>
            <p className="text-xs text-gray-400 font-mono">Operator Session Sign-In</p>
          </div>
        </div>

        {notice && (
          <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-700/50 text-xs text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-700/50 text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span className="font-mono">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1.5">
              Operator Credential
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-3" />
              <input
                type="password"
                autoComplete="current-password"
                value={operatorKey}
                onChange={(e) => setOperatorKey(e.target.value)}
                placeholder="Enter SUKOON_OPERATOR_API_KEY"
                className="w-full bg-gray-950 border border-gray-700 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono"
                required
              />
            </div>
            <p className="text-[11px] text-gray-500 mt-1.5">
              Validated server-side via signed <span className="font-mono">HttpOnly</span> cookie. Never stored in browser storage.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting || !operatorKey.trim()}
            className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white transition"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};
