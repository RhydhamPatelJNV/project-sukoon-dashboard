import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, AlertTriangle, Database } from 'lucide-react';
import { api } from '../api/client';
import { MarketSymbol, DataQualityReport, MarketHoursStatus } from '../types';

export const MarketPage: React.FC = () => {
  const [symbols, setSymbols] = useState<MarketSymbol[]>([]);
  const [dataQuality, setDataQuality] = useState<DataQualityReport | null>(null);
  const [marketHours, setMarketHours] = useState<MarketHoursStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncUtc, setLastSyncUtc] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const loadMarket = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setLoading(true);
      setError(null);
      const [symsRes, dqRes, hrsRes] = await Promise.allSettled([
        api.getSymbols(signal),
        api.getDataQuality(signal),
        api.getMarketHours(signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (symsRes.status === 'fulfilled') setSymbols(symsRes.value);
      else errs.push(`symbols: ${symsRes.reason?.message || 'unavailable'}`);

      if (dqRes.status === 'fulfilled') setDataQuality(dqRes.value);
      else errs.push(`data-quality: ${dqRes.reason?.message || 'unavailable'}`);

      if (hrsRes.status === 'fulfilled') setMarketHours(hrsRes.value);
      else errs.push(`market/hours: ${hrsRes.reason?.message || 'unavailable'}`);

      if (errs.length > 0) setError(errs.join(' | '));
      setLastSyncUtc(new Date().toISOString());
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadMarket(controller.signal);
    return () => controller.abort();
  }, [loadMarket]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Market Data &amp; Instrument Integrity</h1>
          <p className="text-sm text-gray-400 mt-1">
            Approved instrument universe, authoritative feed identity, data quality counters, and US market hours.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadMarket()}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>Market data telemetry error: {error}</span>
        </div>
      )}

      {/* Feed Status Banner */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Database className={`w-5 h-5 ${dataQuality ? 'text-blue-400' : 'text-gray-500'}`} />
          <div>
            <div className="text-sm font-semibold text-white">
              Active Feed:{' '}
              <span className="uppercase text-amber-400 font-mono">
                {dataQuality ? dataQuality.active_feed : 'UNAVAILABLE'}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {dataQuality ? dataQuality.feed_caveat : 'Feed status unavailable from /api/v1/market/data-quality'}
            </p>
            {lastSyncUtc && (
              <p className="text-[10px] font-mono text-gray-500 mt-0.5">
                Last verified: {new Date(lastSyncUtc).toLocaleTimeString()}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-mono text-gray-400">
          <div>
            Quotes Validated:{' '}
            <span className="text-emerald-400 font-bold">
              {dataQuality ? dataQuality.quotes_validated_today : 'UNAVAILABLE'}
            </span>
          </div>
          <div>
            Bars Validated:{' '}
            <span className="text-blue-400 font-bold">
              {dataQuality ? dataQuality.bars_validated_today : 'UNAVAILABLE'}
            </span>
          </div>
          <div>
            Quarantined:{' '}
            <span className="text-amber-400 font-bold">
              {dataQuality ? dataQuality.quarantined_items_count : 'UNAVAILABLE'}
            </span>
          </div>
          <div>
            Avg Latency:{' '}
            <span className="text-white font-bold">
              {dataQuality ? `${dataQuality.average_latency_ms}ms` : 'UNAVAILABLE'}
            </span>
          </div>
        </div>
      </div>

      {/* Market Hours */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
        <div>
          <span className="text-gray-500">MARKET PHASE: </span>
          <span className="text-white font-bold">{marketHours?.market_phase || 'UNAVAILABLE'}</span>
        </div>
        <div className="text-gray-400">
          ET: <span className="text-gray-200">{marketHours?.us_eastern_time || 'UNAVAILABLE'}</span> | IST:{' '}
          <span className="text-blue-400">{marketHours?.indian_standard_time || 'UNAVAILABLE'}</span>
        </div>
      </div>

      {/* Symbols Table */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-white mb-4">
          Approved Tradable Universe ({symbols.length} Instruments)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-gray-400 border-b border-gray-800 pb-2">
              <tr>
                <th className="py-2 pr-3">Symbol</th>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Asset Class</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Session Eligibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 font-mono text-xs">
              {symbols.length > 0 ? (
                symbols.map((s) => (
                  <tr key={s.symbol} className="hover:bg-gray-800/30">
                    <td className="py-3 pr-3 font-bold text-blue-400">{s.symbol}</td>
                    <td className="py-3 pr-3 text-white font-sans">{s.name}</td>
                    <td className="py-3 pr-3 text-gray-400">{s.asset_class}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          s.is_active
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-gray-800 text-gray-400 border-gray-700'
                        }`}
                      >
                        {s.is_active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="py-3 text-gray-400 font-sans text-xs">Regular Hours Only (Ext-Hours Gated)</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-gray-500 font-mono">
                    {loading ? 'Loading approved instrument universe...' : 'No instruments returned by backend.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
