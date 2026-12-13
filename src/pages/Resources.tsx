import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, Server, HardDrive, RefreshCw, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import { SystemResources } from '../types';

export const ResourcesPage: React.FC = () => {
  const [res, setRes] = useState<SystemResources | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const loadResources = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setLoading(true);
      setError(null);
      const data = await api.getResources(signal);
      if (signal?.aborted) return;
      setRes(data);
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError(e?.message || 'Failed to load system resource telemetry.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadResources(controller.signal);
    const interval = setInterval(() => loadResources(controller.signal), 4000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [loadResources]);

  const ceilingMb = res?.cloud_ceiling_mb ?? 0;
  const memPct = res && ceilingMb > 0 ? Math.min(100, (res.memory_used_mb / ceilingMb) * 100) : 0;
  const storagePct =
    res && res.storage_used_gb != null && res.storage_total_gb != null && res.storage_total_gb > 0
      ? Math.min(100, (res.storage_used_gb / res.storage_total_gb) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Resource Budget &amp; Container Telemetry</h1>
          <p className="text-sm text-gray-400 mt-1">
            Live host memory, CPU, disk, and Cortex inference telemetry reported by /api/v1/system/resources.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadResources()}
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
          <span>Resource telemetry unavailable: {error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* RAM */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Host RAM &amp; Container Ceiling</span>
            <Cpu className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-white font-mono">
            {res ? `${res.memory_used_mb} MB` : 'UNAVAILABLE'}
            <span className="text-sm text-gray-500 font-normal">
              {res ? ` / ${res.cloud_ceiling_mb} MB Ceiling` : ''}
            </span>
          </div>
          <div className="mt-3 w-full bg-gray-800 rounded-full h-2">
            <div className="bg-purple-500 h-2 rounded-full transition-all" style={{ width: `${memPct}%` }} />
          </div>
          <p className="text-[11px] text-gray-400 mt-2 font-mono">
            {res
              ? `CPU: ${res.cpu_usage_pct}% • Host Total: ${res.memory_total_mb} MB • Free: ${res.memory_headroom_pct}%`
              : 'Memory telemetry unavailable'}
          </p>
        </div>

        {/* Storage */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Container Disk Usage</span>
            <HardDrive className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-white font-mono">
            {res && res.storage_used_gb != null ? `${res.storage_used_gb} GB` : 'UNAVAILABLE'}
            <span className="text-sm text-gray-500 font-normal">
              {res && res.storage_total_gb != null ? ` / ${res.storage_total_gb} GB` : ''}
            </span>
          </div>
          <div className="mt-3 w-full bg-gray-800 rounded-full h-2">
            <div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${storagePct}%` }} />
          </div>
          <p className="text-[11px] text-gray-400 mt-2 font-mono">
            {res?.sqlite_ledger_bytes != null
              ? `Local SQLite cache bytes: ${res.sqlite_ledger_bytes.toLocaleString()}`
              : 'Disk telemetry unavailable'}
          </p>
        </div>

        {/* Inference Concurrency */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Inference Slot Concurrency</span>
            <Server className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-2xl font-bold text-emerald-400 font-mono">
              {res ? `${res.llama_concurrency_slots} Slot` : 'UNAVAILABLE'}
            </span>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                res?.cortex?.connected || res?.llama_server_status === 'ONLINE_READY'
                  ? 'bg-emerald-950/70 border border-emerald-500/50 text-emerald-300'
                  : res?.cortex?.is_mock
                  ? 'bg-amber-950/70 border border-amber-500/50 text-amber-300'
                  : 'bg-rose-950/70 border border-rose-500/50 text-rose-300'
              }`}
            >
              ● {res?.cortex?.status || res?.llama_server_status || 'UNAVAILABLE'}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-3 font-mono">
            Active Model: <span className="text-white">{res?.cortex?.model_id || res?.active_model_id || 'UNAVAILABLE'}</span>
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {res?.cortex?.reason || 'Cortex provider status unavailable.'}
          </p>
        </div>
      </div>
    </div>
  );
};
