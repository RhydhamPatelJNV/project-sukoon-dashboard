import React, { useEffect, useState } from 'react';
import { Send, RefreshCw, RotateCcw, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../api/client';
import { PaperPortfolioResponse, OrderSubmitRequest, OrderHistoryItem } from '../types';

export const PaperTradingPage: React.FC = () => {
  const [portfolio, setPortfolio] = useState<PaperPortfolioResponse | null>(null);
  const [orderHistory, setOrderHistory] = useState<OrderHistoryItem[]>([]);
  const [symbol, setSymbol] = useState<string>('SPY');
  const [action, setAction] = useState<'BUY' | 'SELL'>('BUY');
  const [quantity, setQuantity] = useState<number>(5);
  const [limitPrice, setLimitPrice] = useState<number>(592.50);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [orderResult, setOrderResult] = useState<any>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [reconcileNote, setReconcileNote] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoadError(null);
      const [port, hist] = await Promise.all([
        api.getPortfolio('paper'),
        api.getOrderHistory(50)
      ]);
      setPortfolio(port);
      setOrderHistory(hist);
    } catch (e: any) {
      setLoadError(e?.message || 'Failed to load portfolio or order history');
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setOrderResult(null);

    const req: OrderSubmitRequest = {
      strategy_id: 'manual_paper_desk',
      strategy_version: '1.0.0',
      symbol: symbol.toUpperCase(),
      action: action,
      quantity: Number(quantity),
      limit_price: Number(limitPrice),
      order_type: 'LIMIT',
      idempotency_key: `ui-${Date.now()}`
    };

    try {
      const res = await api.submitPaperOrder(req);
      setOrderResult(res);
      await loadData();
    } catch (err: any) {
      setOrderResult({ status: 'ERROR', detail: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPortfolio = async () => {
    if (!window.confirm("Are you sure you want to reset the Paper Portfolio to $100,000 cash and wipe simulated positions?")) {
      return;
    }
    setIsResetting(true);
    try {
      await api.resetPortfolio();
      await loadData();
    } catch (err: any) {
      alert(`Reset failed: ${err.message}`);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Paper Trading Execution Terminal</h1>
          <p className="text-sm text-gray-400 mt-1">
            Connected to Alpaca Paper Market Sandbox. Pre-trade evaluated by Sukoon Guardian with persistent disk storage.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => loadData()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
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
            onClick={handleResetPortfolio}
            disabled={isResetting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-800/40 transition"
            title="Reset cash to $100,000"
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

      {/* Account Balance Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <span className="text-xs text-gray-400">Total Paper Equity</span>
          <div className="text-2xl font-bold text-white mt-1">
            ${portfolio?.equity?.toLocaleString('en-US', { minimumFractionDigits: 2 }) || '100,000.00'}
          </div>
          <span className="text-[11px] text-emerald-400">Persisted & Survives Restarts</span>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <span className="text-xs text-gray-400">Available Cash (Cash-Only LRS)</span>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            ${portfolio?.cash?.toLocaleString('en-US', { minimumFractionDigits: 2 }) || '100,000.00'}
          </div>
          <span className="text-[11px] text-gray-500">Zero margin / Zero leverage</span>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
          <span className="text-xs text-gray-400">Open Positions Count</span>
          <div className="text-2xl font-bold text-white mt-1">
            {portfolio?.positions ? Object.keys(portfolio.positions).length : 0} Equities
          </div>
          <span className="text-[11px] text-blue-400">Max concentration 10% per equity</span>
        </div>
      </div>

      {/* Two Column: Order Entry & Positions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Order Form */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-white mb-4">Submit Paper Order (Guardian Protected)</h2>
          <form onSubmit={handleOrderSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-gray-400 block mb-1">Symbol</label>
                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Action</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAction('BUY')}
                    className={`py-2 rounded-lg text-xs font-bold transition ${
                      action === 'BUY' ? 'bg-emerald-600 text-white' : 'bg-gray-800 text-gray-400'
                    }`}
                  >
                    BUY
                  </button>
                  <button
                    type="button"
                    onClick={() => setAction('SELL')}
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
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Limit Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(Number(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 mt-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20"
            >
              {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Dispatch to Sukoon Guardian</span>
            </button>
          </form>

          {/* Feedback */}
          {orderResult && (
            <div className={`mt-4 p-3 rounded-lg text-xs font-mono ${
              orderResult.status === 'EXECUTED'
                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                : orderResult.status === 'ERROR'
                ? 'bg-red-500/10 border border-red-500/30 text-red-300'
                : 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
            }`}>
              <div className="font-bold flex items-center gap-1.5">
                {orderResult.status === 'EXECUTED' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                <span>{orderResult.status}</span>
              </div>
              {orderResult.detail && (
                <div className="mt-1 text-[11px] text-red-200 break-words">
                  {orderResult.detail}
                </div>
              )}
              {orderResult.reasons && (
                <div className="mt-1 text-[11px] text-gray-300">
                  {orderResult.reasons.join(', ')}
                </div>
              )}
              {orderResult.fill && (
                <div className="mt-1 text-[11px]">
                  Filled {orderResult.fill.filled_qty} shares @ ${orderResult.fill.fill_price}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Current Positions */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-white mb-4">Portfolio Custody & Positions</h2>
          {portfolio?.positions && Object.keys(portfolio.positions).length > 0 ? (
            <div className="space-y-3 font-mono text-xs flex-1 overflow-y-auto max-h-72">
              {Object.entries(portfolio.positions).map(([sym, qty]) => (
                <div key={sym} className="flex items-center justify-between p-3 rounded-lg bg-gray-900 border border-gray-800">
                  <div>
                    <span className="font-bold text-blue-400">{sym}</span>
                    <span className="text-gray-400 ml-2">({qty} shares)</span>
                  </div>
                  <div className="text-right">
                    <div className="text-white">${((portfolio.cost_basis[sym] || 0) * qty).toFixed(2)}</div>
                    <div className="text-[10px] text-gray-500">Avg Cost: ${(portfolio.cost_basis[sym] || 0).toFixed(2)}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-xs text-gray-500 font-mono">
              <Clock className="w-6 h-6 mb-2 opacity-50" />
              <span>Zero open positions. Ready for strategy execution.</span>
            </div>
          )}
        </div>
      </div>

      {/* Persistent Order Execution & Fills History Table */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-white">Order Execution History (Persistent)</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Live audit trail of manual and autonomous strategy orders recorded in local database.
            </p>
          </div>
          <span className="text-xs text-gray-400 font-mono">
            {orderHistory.length} Total Orders
          </span>
        </div>

        {orderHistory.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-[11px]">
                  <th className="pb-2.5">Time (UTC)</th>
                  <th className="pb-2.5">Order ID</th>
                  <th className="pb-2.5">Strategy</th>
                  <th className="pb-2.5">Symbol</th>
                  <th className="pb-2.5">Action</th>
                  <th className="pb-2.5">Req / Filled Qty</th>
                  <th className="pb-2.5">Limit Price</th>
                  <th className="pb-2.5">Avg Fill Price</th>
                  <th className="pb-2.5">Filled Notional ($)</th>
                  <th className="pb-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {orderHistory.map((item) => {
                  const reqQty = item.requested_quantity ?? item.quantity;
                  const filledQty = item.filled_quantity ?? 0;
                  const filledNotional = item.filled_notional ?? (filledQty > 0 && item.filled_avg_price != null ? filledQty * item.filled_avg_price : 0);
                  return (
                  <tr key={item.order_id} className="hover:bg-gray-800/30 transition">
                    <td className="py-2.5 text-gray-400 text-[11px]">
                      {item.created_at_utc ? new Date(item.created_at_utc).toLocaleTimeString() : '--:--:--'}
                    </td>
                    <td className="py-2.5 text-gray-300 font-bold">{item.order_id}</td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 text-[10px] rounded bg-gray-800 text-blue-300 border border-gray-700">
                        {item.strategy_id}
                      </span>
                    </td>
                    <td className="py-2.5 font-bold text-white">{item.symbol}</td>
                    <td className="py-2.5">
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        item.action === 'BUY' 
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                          : 'bg-red-500/20 text-red-400 border border-red-500/30'
                      }`}>
                        {item.action}
                      </span>
                    </td>
                    <td className="py-2.5 text-gray-200">
                      {reqQty} / <span className={filledQty > 0 ? 'text-emerald-400 font-semibold' : 'text-gray-500'}>{filledQty}</span>
                    </td>
                    <td className="py-2.5 text-gray-400">
                      {item.limit_price != null ? `$${item.limit_price.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-2.5 text-gray-200">
                      {filledQty > 0 && item.filled_avg_price != null ? `$${item.filled_avg_price.toFixed(2)}` : <span className="text-gray-500 italic">Not filled</span>}
                    </td>
                    <td className="py-2.5 text-emerald-400 font-semibold">
                      ${filledNotional.toFixed(2)}
                    </td>
                    <td className="py-2.5">
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded ${
                        item.status === 'FILLED'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-blue-500/10 text-blue-400'
                      }`}>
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
            No executed orders recorded yet. Submit an order or let the Autonomous Agent trade!
          </div>
        )}
      </div>
    </div>
  );
};
