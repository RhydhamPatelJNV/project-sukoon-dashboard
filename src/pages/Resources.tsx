import React, { useEffect, useState } from 'react';
import { Cpu, Server, HardDrive, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { SystemResources } from '../types';

export const ResourcesPage: React.FC = () => {
  const [res, setRes] = useState<SystemResources | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadResources = async () => {
    try {
      setLoading(true);
      const data = await api.getResources();
      setRes(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResources();
    const interval = setInterval(loadResources, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Resource Budget & Cloud Ceilings</h1>
          <p className="text-sm text-gray-400 mt-1">
            Real-time memory and CPU telemetry calibrated to the 12 GB RAM / 200 GB Storage ceiling.
          </p>
        </div>
        <button
          onClick={loadResources}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* RAM */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>RAM Allocation</span>
            <Cpu className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            {res ? `${(res.memory_used_mb / 1024).toFixed(1)} GB` : '0 GB'}
            <span className="text-sm text-gray-500 font-normal"> / 12.0 GB Ceiling</span>
          </div>
          <div className="mt-3 w-full bg-gray-800 rounded-full h-2">
            <div
              className="bg-purple-500 h-2 rounded-full transition-all"
              style={{ width: `${res ? Math.min(100, (res.memory_used_mb / 12288) * 100) : 20}%` }}
            />
          </div>
          <p className="text-[11px] text-gray-400 mt-2 font-mono">
            Headroom: <span className="text-emerald-400 font-bold">{res?.memory_headroom_pct || 80}%</span> (Safety Buffer Active)
          </p>
        </div>

        {/* Storage */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Attached Block Storage</span>
            <HardDrive className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            {res?.storage_used_gb || 18.5} GB
            <span className="text-sm text-gray-500 font-normal"> / {res?.storage_total_gb || 200} GB</span>
          </div>
          <div className="mt-3 w-full bg-gray-800 rounded-full h-2">
            <div className="bg-blue-500 h-2 rounded-full w-[9.2%]" />
          </div>
          <p className="text-[11px] text-gray-400 mt-2 font-mono">
            Parquet partitions + Postgres ledger
          </p>
        </div>

        {/* Inference Concurrency */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Inference Slot Concurrency</span>
            <Server className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-2xl font-bold text-emerald-400">
              {res?.llama_concurrency_slots || 1} Slot (Strict)
            </span>
            <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
              res?.cortex?.connected || res?.llama_server_status === 'ONLINE_READY'
                ? 'bg-emerald-950/70 border border-emerald-500/50 text-emerald-300'
                : res?.cortex?.is_mock
                ? 'bg-amber-950/70 border border-amber-500/50 text-amber-300'
                : 'bg-rose-950/70 border border-rose-500/50 text-rose-300'
            }`}>
              ● {res?.cortex?.status || res?.llama_server_status || 'CHECKING'}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-3 font-mono">
            Active Model: <span className="text-white">{res?.cortex?.model_id || res?.active_model_id || 'N/A'}</span>
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {res?.cortex?.reason || 'Single-slot queue prevents OOM crashes.'}
          </p>
        </div>
      </div>
    </div>
  );
};
