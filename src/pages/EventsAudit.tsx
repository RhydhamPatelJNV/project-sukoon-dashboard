import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, AlertTriangle, Search } from 'lucide-react';
import { api } from '../api/client';
import { EventLedgerItem } from '../types';

export const EventsAuditPage: React.FC = () => {
  const [events, setEvents] = useState<EventLedgerItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filterText, setFilterText] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const loadEvents = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setLoading(true);
      setError(null);
      const data = await api.getEvents(100, signal);
      if (signal?.aborted) return;
      setEvents(data);
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError(e?.message || 'Failed to load event ledger.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadEvents(controller.signal);
    return () => controller.abort();
  }, [loadEvents]);

  const filteredEvents = events.filter((e) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return (
      e.event_id.toLowerCase().includes(q) ||
      e.event_type.toLowerCase().includes(q) ||
      e.source.toLowerCase().includes(q) ||
      e.environment.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Immutable Events &amp; Audit Ledger</h1>
          <p className="text-sm text-gray-400 mt-1">
            Append-only event sourcing ledger from /api/v1/events. Click any row to inspect its recorded payload.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter event type or source..."
              className="bg-gray-900 border border-gray-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={() => loadEvents()}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>Event ledger unavailable: {error}</span>
        </div>
      )}

      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-gray-400 border-b border-gray-800 pb-2">
              <tr>
                <th className="py-2 pr-3">Event ID</th>
                <th className="py-2 pr-3">Event Type</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Occurred (UTC)</th>
                <th className="py-2">Environment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 font-mono text-xs">
              {filteredEvents.length > 0 ? (
                filteredEvents.map((e) => {
                  const expanded = expandedId === e.event_id;
                  return (
                    <React.Fragment key={e.event_id}>
                      <tr
                        onClick={() => setExpandedId(expanded ? null : e.event_id)}
                        className="hover:bg-gray-800/30 cursor-pointer"
                      >
                        <td className="py-3 pr-3 font-bold text-blue-400">{e.event_id}</td>
                        <td className="py-3 pr-3 text-white">{e.event_type}</td>
                        <td className="py-3 pr-3 text-gray-400">{e.source}</td>
                        <td className="py-3 pr-3 text-gray-300">{e.occurred_at_utc}</td>
                        <td className="py-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            {e.environment}
                          </span>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="bg-gray-950/60">
                          <td colSpan={5} className="p-3">
                            <pre className="text-[11px] text-gray-300 whitespace-pre-wrap break-all">
                              {JSON.stringify(e.payload, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-gray-500 font-mono">
                    {loading ? 'Loading event ledger...' : error ? 'Events unavailable.' : 'No matching events recorded.'}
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
