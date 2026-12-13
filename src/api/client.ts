import { 
  SystemHealth, 
  SystemResources, 
  SpecialistRole, 
  MarketSymbol, 
  DataQualityReport, 
  GuardianStatus, 
  PaperPortfolioResponse, 
  EventLedgerItem,
  OrderSubmitRequest,
  OrderSubmitResponse,
  StrategySpec,
  AutonomousStatus,
  OrderHistoryItem,
  DynamicStrategy,
  CortexStatus,
  CortexChatResponse
} from '../types';

const isVercelHost =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app');

const API_BASE =
  (import.meta as any).env?.VITE_API_BASE_URL ||
  (isVercelHost || !(import.meta as any).env?.PROD
    ? '/api/v1'
    : 'https://sukoon-m98f.onrender.com/api/v1');

// Non-secret CSRF token paired with the server-issued HttpOnly session cookie (kept in JS memory only).
let inMemoryCsrfToken = '';
let onUnauthorizedCallback: ((reason: string) => void) | null = null;

export function setUnauthorizedHandler(handler: ((reason: string) => void) | null): void {
  onUnauthorizedCallback = handler;
}

export function clearInMemorySession(): void {
  inMemoryCsrfToken = '';
}

export interface AuthSessionStatus {
  authenticated: boolean;
  auth_method: 'cookie' | 'header' | null;
  expires_at_utc?: string | null;
  csrf_token?: string | null;
  reason?: string;
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers || {});
  const method = (options?.method || 'GET').toUpperCase();
  if (inMemoryCsrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers.set('X-Sukoon-CSRF-Token', inMemoryCsrfToken);
  }
  const resp = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });
  if (!resp.ok) {
    const errorBody = await resp.text();
    let detail = errorBody;
    try {
      const parsed = JSON.parse(errorBody);
      if (parsed && typeof parsed.detail === 'string') {
        detail = parsed.detail;
      } else if (parsed && parsed.detail && typeof parsed.detail.message === 'string') {
        detail = parsed.detail.message;
      }
    } catch {
      // Keep raw text when not JSON
    }
    if (resp.status === 401 && !url.endsWith('/auth/login') && onUnauthorizedCallback) {
      inMemoryCsrfToken = '';
      onUnauthorizedCallback(detail || 'Operator session expired. Please sign in again.');
    }
    throw new Error(`API ${resp.status} ${resp.statusText}: ${detail}`);
  }
  return resp.json();
}

export const api = {
  // Operator Session Auth (HttpOnly cookie + CSRF)
  getSession: async (): Promise<AuthSessionStatus> => {
    const data = await fetchJson<AuthSessionStatus>(`${API_BASE}/auth/session`);
    if (data.authenticated && data.csrf_token) {
      inMemoryCsrfToken = data.csrf_token;
    } else if (!data.authenticated) {
      inMemoryCsrfToken = '';
    }
    return data;
  },
  login: async (operatorKey: string): Promise<AuthSessionStatus> => {
    const data = await fetchJson<AuthSessionStatus>(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operator_key: operatorKey }),
    });
    if (data.authenticated && data.csrf_token) {
      inMemoryCsrfToken = data.csrf_token;
    }
    return data;
  },
  logout: async (): Promise<void> => {
    try {
      await fetchJson<{ authenticated: boolean }>(`${API_BASE}/auth/logout`, {
        method: 'POST',
      });
    } finally {
      inMemoryCsrfToken = '';
    }
  },
  // System Telemetry
  getHealth: () => fetchJson<SystemHealth>(`${API_BASE}/system/health`),
  getReadiness: () => fetchJson<{ ready: boolean; database: string; groq_cloud_runtime?: string; cortex?: CortexStatus }>(`${API_BASE}/system/readiness`),
  getResources: () => fetchJson<SystemResources>(`${API_BASE}/system/resources`),
  getCortexStatus: (refresh: boolean = false) =>
    fetchJson<CortexStatus>(`${API_BASE}/cortex/status${refresh ? '?refresh=true' : ''}`),
  cortexChat: (prompt: string, options?: { system_prompt?: string; max_tokens?: number; temperature?: number }) =>
    fetchJson<CortexChatResponse>(`${API_BASE}/cortex/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, ...options }),
    }),
  
  // Specialists
  getAgents: (groupId?: string) => fetchJson<SpecialistRole[]>(`${API_BASE}/agents${groupId ? `?group_id=${groupId}` : ''}`),
  getAgent: (agentId: string) => fetchJson<SpecialistRole>(`${API_BASE}/agents/${agentId}`),
  
  // Market Data
  getSymbols: () => fetchJson<MarketSymbol[]>(`${API_BASE}/market/symbols`),
  getDataQuality: () => fetchJson<DataQualityReport>(`${API_BASE}/market/data-quality`),
  
  // Guardian Risk Controls
  getGuardianStatus: () => fetchJson<GuardianStatus>(`${API_BASE}/guardian/status`),
  pauseSystem: (reason: string, authorizedBy: string) => 
    fetchJson<{ status: string }>(`${API_BASE}/system/pause`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, authorized_by: authorizedBy })
    }),
  resumeSystem: () => 
    fetchJson<{ status: string }>(`${API_BASE}/system/resume`, { method: 'POST' }),
  triggerSafeMode: (reason: string, triggeredBy: string) => 
    fetchJson<{ status: string }>(`${API_BASE}/system/safe-mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, triggered_by: triggeredBy })
    }),
  recoverKillSwitch: () =>
    fetchJson<{ status: string; message: string; readiness: any }>(`${API_BASE}/system/recover`, {
      method: 'POST',
    }),
  reconcileOrphan: (brokerOrderId: string, expectedAccountId: string, idempotencyKey?: string) =>
    fetchJson<any>(`${API_BASE}/system/reconcile-orphan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        broker_order_id: brokerOrderId,
        expected_account_id: expectedAccountId,
        ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      }),
    }),

  // Paper Trading & Portfolio
  getPortfolio: (env: string = 'paper') => fetchJson<PaperPortfolioResponse>(`${API_BASE}/portfolio/${env}`),
  submitPaperOrder: (req: OrderSubmitRequest) => 
    fetchJson<OrderSubmitResponse>(`${API_BASE}/orders/paper-submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req)
    }),
  getOrderHistory: (limit: number = 100) => 
    fetchJson<OrderHistoryItem[]>(`${API_BASE}/orders/history?limit=${limit}`),
  resetPortfolio: () => 
    fetchJson<{ status: string; cash: number }>(`${API_BASE}/portfolio/reset`, { method: 'POST' }),
  reconcilePortfolio: () =>
    fetchJson<{ is_synchronized: boolean; cash_delta: number; position_mismatches: string[]; action_required: string }>(`${API_BASE}/orders/paper/reconcile`, { method: 'POST' }),

  // Quantitative Strategies & Autonomous Evolution
  getStrategies: () => fetchJson<DynamicStrategy[]>(`${API_BASE}/strategies`),
  getEvolutionStrategies: () => fetchJson<DynamicStrategy[]>(`${API_BASE}/evolution/strategies`),
  auditStrategySaig: (strategyId: string) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${strategyId}/saig-audit`, { method: 'POST' }),
  generateStrategyHypothesis: () => fetchJson<DynamicStrategy>(`${API_BASE}/evolution/generate`, { method: 'POST' }),
  setStrategyAction: (strategyId: string, action: 'ACTIVATE' | 'PAUSE' | 'DROP' | 'AUTO') => 
    fetchJson<DynamicStrategy>(`${API_BASE}/evolution/strategy/${strategyId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action })
    }),
  toggleSimultaneous: () => 
    fetchJson<{ status: string; simultaneous_enabled: boolean }>(`${API_BASE}/evolution/simultaneous/toggle`, { method: 'POST' }),
  getAutonomousStatus: () => fetchJson<AutonomousStatus>(`${API_BASE}/autonomous/status`),
  toggleAutonomous: () => fetchJson<{ status: string; is_running: boolean }>(`${API_BASE}/autonomous/toggle`, { method: 'POST' }),
  pauseAutonomous: (reason?: string) =>
    fetchJson<any>(`${API_BASE}/autonomous/pause`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: reason || 'Operator paused monitor from dashboard' }),
    }),
  resumeAutonomous: (reason?: string) =>
    fetchJson<any>(`${API_BASE}/autonomous/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: reason || 'Operator resumed monitor from dashboard' }),
    }),
  getAutonomousDiagnostics: (limit: number = 20) =>
    fetchJson<any>(`${API_BASE}/autonomous/diagnostics?limit=${limit}`),
  qualifyStrategy: (strategyId: string) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${strategyId}/qualify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  deployStrategyToPaper: (strategyId: string) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${strategyId}/deploy-paper`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  triggerAutonomousScan: () => fetchJson<AutonomousStatus>(`${API_BASE}/autonomous/scan`, { method: 'POST' }),
  toggleWeekendReplay: () => fetchJson<{ status: string; weekend_replay_mode: boolean }>(`${API_BASE}/autonomous/weekend-replay/toggle`, { method: 'POST' }),

  // Events & Audit
  getEvents: (limit: number = 50) => fetchJson<EventLedgerItem[]>(`${API_BASE}/events?limit=${limit}`),

  // Live Market News & Regulatory Intelligence (Finnhub & SEC EDGAR)
  getMarketNews: (category: string = 'general', symbol?: string, forceRefresh: boolean = false) => {
    let url = `${API_BASE}/market/news?category=${category}`;
    if (symbol) url += `&symbol=${symbol}`;
    if (forceRefresh) url += `&force_refresh=true`;
    return fetchJson<import('../types').MarketNewsResponse>(url);
  },
  getSecFilings: (symbol: string = 'AAPL', forceRefresh: boolean = false) => 
    fetchJson<import('../types').SecFilingsResponse>(`${API_BASE}/market/sec-filings?symbol=${symbol}${forceRefresh ? '&force_refresh=true' : ''}`),

  // Operations & Telegram Alerts
  getTelegramStatus: () => fetchJson<import('../types').TelegramStatus>(`${API_BASE}/telegram/status`),
  getTelegramAlerts: (limit: number = 50) => fetchJson<import('../types').TelegramAlertItem[]>(`${API_BASE}/telegram/alerts?limit=${limit}`),
  sendTelegramTest: (message?: string) => 
    fetchJson<{ status: string; alert: import('../types').TelegramAlertItem }>(`${API_BASE}/telegram/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: message || 'Manual operational test ping from Sukoon Control Plane.' })
    })
};
