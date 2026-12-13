import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Send, RefreshCw, RotateCcw, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../api/client';
import { PaperPortfolioResponse, OrderSubmitRequest, OrderHistoryItem } from '../types';

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ui-${crypto.randomUUID()}`;
  }
  return `ui-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const PaperTradingPage: React.FC = () => {
  const [portfolio, setPortfolio] = useState<PaperPortfolioResponse | null>(null);
  const [orderHistory, setOrderHistory] = useState<OrderHistoryItem[]>([]);
  const [symbol, setSymbol] = useState<string>('SPY');
  const [action, setAction] = useState<'BUY' | 'SELL'>('BUY');
  const [quantity, setQuantity] = useState<string>('5');
  const [limitPrice, setLimitPrice] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => makeIdempotencyKey());
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [orderResult, setOrderResult] = useState<any>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [reconcileNote, setReconcileNote] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const inFlightRef = useRef<boolean>(false);
  const submitLockRef = useRef<boolean>(false);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      setLoadError(null);
      const [portRes, histRes] = await Promise.allSettled([
        api.getPortfolio('paper', signal),
        api.getOrderHistory(50, signal),
      ]);
      if (signal?.aborted) return;

      const errs: string[] = [];
      if (portRes.status === 'fulfilled') setPortfolio(portRes.value);
      else errs.push(`portfolio: ${portRes.reason?.message || 'unavailable'}`);

      if (histRes.status === 'fulfilled') setOrderHistory(histRes.value);
      else errs.push(`order history: ${histRes.reason?.message || 'unavailable'}`);

      if (errs.length > 0) setLoadError(errs.join(' | '));
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    const interval = setInterval(() => loadData(controller.signal), 4000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [loadData]);

  // Regenerate idempotency key only when the operator modifies order parameters
  const updateOrderInput = (fn: () => void) => {
    fn();
    setIdempotencyKey(makeIdempotencyKey());
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    const cleanSymbol = symbol.trim().toUpperCase();
    const qty = Number(quantity);
    const px = Number(limitPrice);
    if (!cleanSymbol || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(px) || px <= 0) {
      setOrderResult({
        status: 'ERROR',
        detail: 'Symbol, positive quantity, and positive limit price are required.',
      });
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setOrderResult(null);

    const req: OrderSubmitRequest = {
      strategy_id: 'manual_paper_desk',
      strategy_version: '1.0.0',
      symbol: cleanSymbol,
      action,
      quantity: qty,
      limit_price: px,
      order_type: 'LIMIT',
      idempotency_key: idempotencyKey,
    };

    try {
      const res = await api.submitPaperOrder(req);
      setOrderResult(res);
      setIdempotencyKey(makeIdempotencyKey());
      await loadData();
    } catch (err: any) {
      // Keep the same idempotencyKey on transient errors so retries remain idempotent
      setOrderResult({ status: 'ERROR', detail: err?.message || 'Order submission failed' });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResetPortfolio = async () => {
    if (
      !window.confirm(
        'Reset the Paper Portfolio? This action is gated by backend readiness and clears local paper positions.'
      )
    ) {
      return;
    }
    setIsResetting(true);
    setReconcileNote(null);
    try {
      const res = await api.resetPortfolio();
      setReconcileNote(`Portfolio reset response: ${res.status} (cash: $${res.cash.toLocaleString()})`);
      await loadData();
    } catch (err: any) {
      setReconcileNote(`Reset failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsResetting(false);
    }
  };

  const getOrderSourceBadge = (item: OrderHistoryItem) => {
    if (item.broker_order_id) {
      return (
        <span className="px-1.5 py-0.5 text-[9px] rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          BROKER CONFIRMED
        </span>
      );
    }
    if (item.status?.includes('VETO') || item.status?.includes('REJECT')) {
      return (
        <span className="px-1.5 py-0.5 text-[9px] rounded bg-red-500/15 text-red-300 border border-red-500/30">
          REJECTED / VETOED
        </span>
      );
    }
    return (
      <span className="px-1.5 py-0.5 text-[9px] rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
        LOCAL / UNCONFIRMED
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Paper Trading Execution Terminal</h1>
          <p className="text-sm text-gray-400 mt-1">
            Isolated paper-only order desk routed through Sukoon Guardian and Alpaca Paper sandbox. Live trading is disabled.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => loadData()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              setIsReconciling(true);
              setReconcileNote(null);
              try {
                const res = await api.reconcilePortfolio();
                setReconcileNote(
                  res.is_synchronized
                    ? 'Broker synchronized cleanly.'
                    : `Mismatch detected: ${res.position_mismatches?.join(', ') || res.action_required}`
                );
                await loadData();
              } catch (err: any) {
                setReconcileNote(`Reconciliation error: ${err?.message || 'failed'}`);
              } finally {
                setIsReconciling(false);
              }
            }}
            disabled={isReconciling}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 border border-blue-500/40 transition"
          >
            <CheckCircle2 className={`w-3.5 h-3.5 ${isReconciling ? 'animate-spin' : ''}`} />
            <span>{isReconciling ? 'Reconciling...' : 'Reconcile Broker'}</span>
          </button>
          <button
            type="button"
            onClick={handleResetPortfolio}
            disabled={isResetting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-800/40 transition"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
            <span>Reset Portfolio</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono">
          {loadError}
        </div>
      )}
      {reconcileNote && (
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs font-mono">
          {reconcileNote}
        </div>
      )}

      {/* Account Balance Summary Cards (No $100,000 fabricated fallback) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <span className="text-xs text-gray-400">Total Paper Equity</span>
          <div className="text-2xl font-bold text-white mt-1 font-mono">
            {portfolio ? `$${portfolio.equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : 'UNAVAILABLE'}
          </div>
          <span className="text-[11px] text-gray-400">
            {portfolio ? `Environment: ${portfolio.environment}` : 'Portfolio telemetry unavailable'}
          </span>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <span className="text-xs text-gray-400">Available Cash (Cash-Only LRS)</span>
          <div className="text-2xl font-bold text-emerald-400 mt-1 font-mono">
            {portfolio ? `$${portfolio.cash.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : 'UNAVAILABLE'}
          </div>
          <span className="text-[11px] text-gray-500">Zero margin / Zero leverage</span>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <span className="text-xs text-gray-400">Open Positions Count</span>
          <div className="text-2xl font-bold text-white mt-1 font-mono">
            {portfolio?.positions ? `${Object.keys(portfolio.positions).length} Equities` : 'UNAVAILABLE'}
          </div>
          <span className="text-[11px] text-blue-400">Subject to Guardian concentration caps</span>
        </div>
      </div>

      {/* Two Column: Order Form & Positions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-white mb-4">Submit Paper Order (Guardian Protected)</h2>
          <form onSubmit={handleOrderSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-gray-400 block mb-1">Symbol</label>
                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => updateOrderInput(() => setSymbol(e.target.value.toUpperCase()))}
                  className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Action</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateOrderInput(() => setAction('BUY'))}
                    className={`py-2 rounded-lg text-xs font-bold transition ${
                      action === 'BUY' ? 'bg-emerald-600 text-white' : 'bg-gray-800 text-gray-400'
                    }`}
                  >
                    BUY
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOrderInput(() => setAction('SELL'))}
                    className={`py-2 rounded-lg text-xs font-bold transition ${
                      action === 'SELL' ? 'bg-red-600 text-white' : 'bg-gray-800 text-gray-400'
                    }`}
                  >
                    SELL
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-gray-400 block mb-1">Quantity (Shares)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={(e) => updateOrderInput(() => setQuantity(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Limit Price ($ — Operator Required)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Enter explicit limit price"
                  value={limitPrice}
                  onChange={(e) => updateOrderInput(() => setLimitPrice(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs font-mono text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                  required
                />
              </div>
            </div>

            <div className="text-[11px] font-mono text-amber-300/90 bg-amber-950/20 border border-amber-800/30 rounded-lg px-3 py-2">
              Live Quote Lookup: UNAVAILABLE (backend does not expose a per-symbol quote endpoint; enter an explicit limit price). Backend still validates live NBBO freshness before broker submission.
            </div>

            <div className="text-[10px] font-mono text-gray-500">
              Idempotency Key: {idempotencyKey}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 mt-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20"
            >
              {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{submitting ? 'Submitting...' : 'Dispatch to Sukoon Guardian'}</span>
            </button>
          </form>

          {orderResult && (
            <div
              className={`mt-4 p-3 rounded-lg text-xs font-mono ${
                orderResult.status === 'EXECUTED' || orderResult.status === 'ACCEPTED' || orderResult.status === 'FILLED'
                  ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                  : orderResult.status === 'ERROR'
                  ? 'bg-red-500/10 border border-red-500/30 text-red-300'
                  : 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                {orderResult.status === 'EXECUTED' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertCircle className="w-4 h-4" />
                )}
                <span>{orderResult.status}</span>
              </div>
              {orderResult.detail && (
                <div className="mt-1 text-[11px] text-red-200 break-words">{orderResult.detail}</div>
              )}
              {orderResult.reasons && (
                <div className="mt-1 text-[11px] text-gray-300">{orderResult.reasons.join(', ')}</div>
              )}
              {orderResult.fill && (
                <div className="mt-1 text-[11px]">
                  Filled {orderResult.fill.filled_qty} shares @ ${orderResult.fill.fill_price}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-white mb-4">Portfolio Custody &amp; Positions</h2>
          {!portfolio ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-xs text-rose-300 font-mono">
              <span>Portfolio custody unavailable.</span>
            </div>
          ) : portfolio.positions && Object.keys(portfolio.positions).length > 0 ? (
            <div className="space-y-3 font-mono text-xs flex-1 overflow-y-auto max-h-72">
              {Object.entries(portfolio.positions).map(([sym, qty]) => {
                const basis = portfolio.cost_basis?.[sym];
                return (
                  <div
                    key={sym}
                    className="flex items-center justify-between p-3 rounded-lg bg-gray-900 border border-gray-800"
                  >
                    <div>
                      <span className="font-bold text-blue-400">{sym}</span>
                      <span className="text-gray-400 ml-2">({qty} shares)</span>
                    </div>
                    <div className="text-right">
                      <div className="text-white">
                        {basis != null ? `$${(basis * qty).toFixed(2)} (cost basis)` : 'Cost basis unavailable'}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {basis != null ? `Avg Cost: $${basis.toFixed(2)}` : '—'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-xs text-gray-500 font-mono">
              <Clock className="w-6 h-6 mb-2 opacity-50" />
              <span>Zero open positions.</span>
            </div>
          )}
        </div>
      </div>

      {/* Persistent Order Execution & Fills History Table */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-white">Paper Order History</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Distinguishes broker-confirmed executions from locally recorded, rejected, or unconfirmed orders.
            </p>
          </div>
          <span className="text-xs text-gray-400 font-mono">{orderHistory.length} Orders</span>
        </div>

        {orderHistory.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-[11px]">
                  <th className="pb-2.5 pr-3">Time (UTC)</th>
                  <th className="pb-2.5 pr-3">Order / Broker ID</th>
                  <th className="pb-2.5 pr-3">Source</th>
                  <th className="pb-2.5 pr-3">Symbol</th>
                  <th className="pb-2.5 pr-3">Action</th>
                  <th className="pb-2.5 pr-3">Req / Filled</th>
                  <th className="pb-2.5 pr-3">Limit Price</th>
                  <th className="pb-2.5 pr-3">Avg Fill Price</th>
                  <th className="pb-2.5 pr-3">Filled Notional</th>
                  <th className="pb-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {orderHistory.map((item) => {
                  const reqQty = item.requested_quantity ?? item.quantity;
                  const filledQty = item.filled_quantity ?? 0;
                  const filledNotional =
                    item.filled_notional ??
                    (filledQty > 0 && item.filled_avg_price != null
                      ? filledQty * item.filled_avg_price
                      : 0);
                  return (
                    <tr key={item.order_id} className="hover:bg-gray-800/30 transition">
                      <td className="py-2.5 pr-3 text-gray-400 text-[11px]">
                        {item.created_at_utc ? new Date(item.created_at_utc).toLocaleTimeString() : '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-gray-300 font-bold">
                        <div>{item.order_id}</div>
                        {item.broker_order_id && (
                          <div className="text-[10px] text-gray-500 font-normal">
                            Broker: {item.broker_order_id}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{getOrderSourceBadge(item)}</td>
                      <td className="py-2.5 pr-3 font-bold text-white">{item.symbol}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                            item.action === 'BUY'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                          }`}
                        >
                          {item.action}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-gray-200">
                        {reqQty} /{' '}
                        <span className={filledQty > 0 ? 'text-emerald-400 font-semibold' : 'text-gray-500'}>
                          {filledQty}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-gray-400">
                        {item.limit_price != null ? `$${item.limit_price.toFixed(2)}` : '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-gray-200">
                        {filledQty > 0 && item.filled_avg_price != null ? (
                          `$${item.filled_avg_price.toFixed(2)}`
                        ) : (
                          <span className="text-gray-500 italic">Not filled</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-emerald-400 font-semibold">
                        ${filledNotional.toFixed(2)}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded ${
                            item.status === 'FILLED'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : item.status?.includes('VETO') || item.status?.includes('REJECT')
                              ? 'bg-red-500/10 text-red-400'
                              : 'bg-blue-500/10 text-blue-400'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-gray-500 font-mono">
            No paper orders recorded.
          </div>
        )}
      </div>
    </div>
  );
};
