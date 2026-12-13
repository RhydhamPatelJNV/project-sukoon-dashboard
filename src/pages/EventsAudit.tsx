import React, { useEffect, useState } from 'react';
import { History, ShieldCheck, Database, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { EventLedgerItem } from '../types';

export const EventsAuditPage: React.FC = () => {
  const [events, setEvents] = useState<EventLedgerItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const loadEvents = async () => {
    try {
      setLoading(true);
      const data = await api.getEvents(50);
      setEvents(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Immutable Events & Audit Ledger</h1>
          <p className="text-sm text-gray-400 mt-1">
            Canonical append-only event sourcing ledger. Every decision, order, and quote is provably tracked.
          </p>
        </div>
        <button
          onClick={loadEvents}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-gray-400 border-b border-gray-800 pb-2">
              <tr>
                <th className="py-2">Event ID (ULID)</th>
                <th className="py-2">Event Type</th>
                <th className="py-2">Source</th>
                <th className="py-2">Occurred (UTC)</th>
                <th className="py-2">Environment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 font-mono text-xs">
              {events.length > 0 ? (
                events.map((e) => (
                  <tr key={e.event_id} className="hover:bg-gray-800/30">
                    <td className="py-3 font-bold text-blue-400">{e.event_id.slice(0, 16)}...</td>
                    <td className="py-3 text-white">{e.event_type}</td>
                    <td className="py-3 text-gray-400">{e.source}</td>
                    <td className="py-3 text-gray-300">{e.occurred_at_utc}</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        {e.environment}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-gray-500 font-mono">
                    Event ledger initialized and listening for incoming domain events.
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
