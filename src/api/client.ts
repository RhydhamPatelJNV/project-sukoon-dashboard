import {
  SystemHealth,
  SystemState,
  SystemReadiness,
  SystemResources,
  SpecialistRole,
  MarketSymbol,
  MarketHoursStatus,
  DataQualityReport,
  GuardianStatus,
  PaperPortfolioResponse,
  EventLedgerItem,
  OrderSubmitRequest,
  OrderSubmitResponse,
  StrategySpec,
  AutonomousStatus,
  AutonomousDiagnosticsResponse,
  OrderHistoryItem,
  DynamicStrategy,
  ExperimentSummary,
  CortexStatus,
  CortexChatResponse,
  MarketNewsResponse,
  SecFilingsResponse,
  TelegramStatus,
  TelegramAlertItem,
} from '../types';

const isVercelHost =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app');

const API_BASE: string =
  (import.meta as any).env?.VITE_API_BASE_URL ||
  (isVercelHost || !(import.meta as any).env?.PROD
    ? '/api/v1'
    : 'https://sukoon-m98f.onrender.com/api/v1');

export function getApiBaseUrl(): string {
  return API_BASE;
}

const DEFAULT_TIMEOUT_MS = 15000;

// Non-secret CSRF token paired with the server-issued HttpOnly session cookie (kept in JS memory only).
let inMemoryCsrfToken = '';
let onUnauthorizedCallback: ((reason: string) => void) | null = null;

export function setUnauthorizedHandler(handler: ((reason: string) => void) | null): void {
  onUnauthorizedCallback = handler;
}

export function clearInMemorySession(): void {
  inMemoryCsrfToken = '';
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly isTimeout: boolean;

  constructor(message: string, status: number, detail: string, isTimeout = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.isTimeout = isTimeout;
  }
}

export interface AuthSessionStatus {
  authenticated: boolean;
  auth_method: 'cookie' | 'header' | null;
  expires_at_utc?: string | null;
  csrf_token?: string | null;
  reason?: string;
}

function extractErrorDetail(rawText: string, status: number): string {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return `HTTP ${status} with empty response body`;
  }
  if (trimmed.toLowerCase().startsWith('<!doctype') || trimmed.toLowerCase().startsWith('<html')) {
    return 'Received unexpected HTML response instead of JSON (check Vercel /api/* proxy rewrite or backend routing).';
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed.detail === 'string') {
      return parsed.detail;
    }
    if (parsed && parsed.detail && typeof parsed.detail === 'object') {
      if (typeof parsed.detail.message === 'string') {
        const extra = Array.isArray(parsed.detail.blocking_reasons) && parsed.detail.blocking_reasons.length > 0
          ? ` (${parsed.detail.blocking_reasons.join('; ')})`
          : '';
        return `${parsed.detail.message}${extra}`;
      }
      return JSON.stringify(parsed.detail);
    }
    if (parsed && typeof parsed.message === 'string') {
      return parsed.message;
    }
  } catch {
    // Keep raw text when not JSON
  }
  return trimmed.slice(0, 400);
}

function formatStatusGuidance(status: number, detail: string): string {
  switch (status) {
    case 400:
      return `Bad Request (400): ${detail}`;
    case 401:
      return `Unauthorized (401): ${detail}`;
    case 403:
      return `Forbidden / CSRF Rejected (403): ${detail}`;
    case 404:
      return `Not Found (404): ${detail}`;
    case 409:
      return `Conflict / Gate Blocked (409): ${detail}`;
    case 422:
      return `Validation Failed (422): ${detail}`;
    case 429:
      return `Rate Limited (429): ${detail}`;
    case 500:
      return `Backend Internal Error (500): ${detail}`;
    case 502:
      return `Bad Gateway (502): Backend proxy could not reach upstream service.`;
    case 503:
      return `Service Unavailable / Fail-Closed (503): ${detail}`;
    default:
      return `API ${status}: ${detail}`;
  }
}

async function fetchJson<T>(
  url: string,
  options?: RequestInit & { timeoutMs?: number }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const callerSignal = options?.signal;
  let timedOut = false;

  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const headers = new Headers(options?.headers || {});
    const method = (options?.method || 'GET').toUpperCase();
    if (inMemoryCsrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      headers.set('X-Sukoon-CSRF-Token', inMemoryCsrfToken);
    }

    const resp = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const rawBody = await resp.text();

    if (!resp.ok) {
      const detail = extractErrorDetail(rawBody, resp.status);
      if (resp.status === 401 && !url.endsWith('/auth/login') && onUnauthorizedCallback) {
        inMemoryCsrfToken = '';
        onUnauthorizedCallback(detail || 'Operator session expired. Please sign in again.');
      }
      const message = formatStatusGuidance(resp.status, detail);
      throw new ApiError(message, resp.status, detail, false);
    }

    if (
      contentType.includes('text/html') ||
      rawBody.trim().toLowerCase().startsWith('<!doctype') ||
      rawBody.trim().toLowerCase().startsWith('<html')
    ) {
      throw new ApiError(
        'Unexpected HTML response from API endpoint (check Vercel proxy rewrite configuration).',
        resp.status,
        'HTML_FALLBACK_RESPONSE',
        false
      );
    }

    try {
      return JSON.parse(rawBody) as T;
    } catch {
      throw new ApiError(
        `Invalid JSON received from ${url}`,
        resp.status,
        'INVALID_JSON_RESPONSE',
        false
      );
    }
  } catch (err: any) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err?.name === 'AbortError') {
      if (timedOut) {
        throw new ApiError(
          `Request timed out after ${Math.round(timeoutMs / 1000)}s`,
          0,
          'REQUEST_TIMEOUT',
          true
        );
      }
      throw err;
    }
    throw new ApiError(
      err?.message || 'Network request failed while contacting backend.',
      0,
      err?.message || 'NETWORK_ERROR',
      false
    );
  } finally {
    clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}

export const api = {
  // Operator Session Auth (HttpOnly cookie + CSRF)
  getSession: async (signal?: AbortSignal): Promise<AuthSessionStatus> => {
    const data = await fetchJson<AuthSessionStatus>(`${API_BASE}/auth/session`, { signal });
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

  // System Telemetry & Readiness
  getHealth: (signal?: AbortSignal) =>
    fetchJson<SystemHealth>(`${API_BASE}/system/health`, { signal }),
  getSystemState: (signal?: AbortSignal) =>
    fetchJson<SystemState>(`${API_BASE}/system/state`, { signal }),
  getReadiness: (signal?: AbortSignal) =>
    fetchJson<SystemReadiness>(`${API_BASE}/system/readiness`, { signal }),
  getResources: (signal?: AbortSignal) =>
    fetchJson<SystemResources>(`${API_BASE}/system/resources`, { signal }),
  getCortexStatus: (refresh: boolean = false, signal?: AbortSignal) =>
    fetchJson<CortexStatus>(`${API_BASE}/cortex/status${refresh ? '?refresh=true' : ''}`, { signal }),
  cortexChat: (
    prompt: string,
    options?: { system_prompt?: string; max_tokens?: number; temperature?: number }
  ) =>
    fetchJson<CortexChatResponse>(`${API_BASE}/cortex/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, ...options }),
      timeoutMs: 30000,
    }),

  // Specialists
  getAgents: (groupId?: string, signal?: AbortSignal) =>
    fetchJson<SpecialistRole[]>(
      `${API_BASE}/agents${groupId ? `?group_id=${encodeURIComponent(groupId)}` : ''}`,
      { signal }
    ),
  getAgent: (agentId: string, signal?: AbortSignal) =>
    fetchJson<SpecialistRole>(`${API_BASE}/agents/${encodeURIComponent(agentId)}`, { signal }),

  // Market Data
  getMarketHours: (signal?: AbortSignal) =>
    fetchJson<MarketHoursStatus>(`${API_BASE}/market/hours`, { signal }),
  getSymbols: (signal?: AbortSignal) =>
    fetchJson<MarketSymbol[]>(`${API_BASE}/market/symbols`, { signal }),
  getDataQuality: (signal?: AbortSignal) =>
    fetchJson<DataQualityReport>(`${API_BASE}/market/data-quality`, { signal }),

  // Guardian Risk Controls
  getGuardianStatus: (signal?: AbortSignal) =>
    fetchJson<GuardianStatus>(`${API_BASE}/guardian/status`, { signal }),
  pauseSystem: (reason: string, authorizedBy: string) =>
    fetchJson<{ status: string }>(`${API_BASE}/system/pause`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, authorized_by: authorizedBy }),
    }),
  resumeSystem: () =>
    fetchJson<{ status: string }>(`${API_BASE}/system/resume`, { method: 'POST' }),
  triggerSafeMode: (reason: string, triggeredBy: string) =>
    fetchJson<{ status: string }>(`${API_BASE}/system/safe-mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, triggered_by: triggeredBy }),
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
  getPortfolio: (env: string = 'paper', signal?: AbortSignal) =>
    fetchJson<PaperPortfolioResponse>(`${API_BASE}/portfolio/${encodeURIComponent(env)}`, { signal }),
  submitPaperOrder: (req: OrderSubmitRequest) =>
    fetchJson<OrderSubmitResponse>(`${API_BASE}/orders/paper-submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    }),
  getOrderHistory: (limit: number = 100, signal?: AbortSignal) =>
    fetchJson<OrderHistoryItem[]>(`${API_BASE}/orders/history?limit=${limit}`, { signal }),
  resetPortfolio: () =>
    fetchJson<{ status: string; cash: number }>(`${API_BASE}/portfolio/reset`, { method: 'POST' }),
  reconcilePortfolio: () =>
    fetchJson<{
      is_synchronized: boolean;
      cash_delta: number;
      position_mismatches: string[];
      action_required: string;
    }>(`${API_BASE}/orders/paper/reconcile`, { method: 'POST' }),

  // Quantitative Strategies & Autonomous Evolution
  getStrategies: (signal?: AbortSignal) =>
    fetchJson<StrategySpec[]>(`${API_BASE}/strategies`, { signal }),
  getEvolutionStrategies: (signal?: AbortSignal) =>
    fetchJson<DynamicStrategy[]>(`${API_BASE}/evolution/strategies`, { signal }),
  getExperiments: (signal?: AbortSignal) =>
    fetchJson<ExperimentSummary>(`${API_BASE}/evolution/experiments`, { signal }),
  auditStrategySaig: (strategyId: string) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${encodeURIComponent(strategyId)}/saig-audit`, {
      method: 'POST',
    }),
  getSaigAudit: (strategyId: string, signal?: AbortSignal) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${encodeURIComponent(strategyId)}/saig-audit`, {
      signal,
    }),
  reviewStrategy: (strategyId: string) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${encodeURIComponent(strategyId)}/review`, {
      method: 'POST',
    }),
  generateStrategyHypothesis: () =>
    fetchJson<DynamicStrategy>(`${API_BASE}/evolution/generate`, { method: 'POST', timeoutMs: 30000 }),
  setStrategyAction: (strategyId: string, action: 'ACTIVATE' | 'PAUSE' | 'DROP' | 'AUTO') =>
    fetchJson<DynamicStrategy>(`${API_BASE}/evolution/strategy/${encodeURIComponent(strategyId)}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    }),
  toggleSimultaneous: () =>
    fetchJson<{ status: string; simultaneous_enabled: boolean }>(
      `${API_BASE}/evolution/simultaneous/toggle`,
      { method: 'POST' }
    ),
  getAutonomousStatus: (signal?: AbortSignal) =>
    fetchJson<AutonomousStatus>(`${API_BASE}/autonomous/status`, { signal }),
  toggleAutonomous: () =>
    fetchJson<any>(`${API_BASE}/autonomous/toggle`, { method: 'POST' }),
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
  getAutonomousDiagnostics: (limit: number = 20, signal?: AbortSignal) =>
    fetchJson<AutonomousDiagnosticsResponse>(
      `${API_BASE}/autonomous/diagnostics?limit=${limit}`,
      { signal }
    ),
  qualifyStrategy: (strategyId: string) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${encodeURIComponent(strategyId)}/qualify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      timeoutMs: 45000,
    }),
  deployStrategyToPaper: (strategyId: string) =>
    fetchJson<any>(`${API_BASE}/evolution/strategy/${encodeURIComponent(strategyId)}/deploy-paper`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  triggerAutonomousScan: () =>
    fetchJson<AutonomousStatus>(`${API_BASE}/autonomous/scan`, { method: 'POST', timeoutMs: 30000 }),
  toggleWeekendReplay: () =>
    fetchJson<{ status: string; weekend_replay_mode: boolean }>(
      `${API_BASE}/autonomous/weekend-replay/toggle`,
      { method: 'POST' }
    ),

  // Events & Audit
  getEvents: (limit: number = 50, signal?: AbortSignal) =>
    fetchJson<EventLedgerItem[]>(`${API_BASE}/events?limit=${limit}`, { signal }),

  // Live Market News & Regulatory Intelligence
  getMarketNews: (
    category: string = 'general',
    symbol?: string,
    forceRefresh: boolean = false,
    signal?: AbortSignal
  ) => {
    let url = `${API_BASE}/market/news?category=${encodeURIComponent(category)}`;
    if (symbol) url += `&symbol=${encodeURIComponent(symbol)}`;
    if (forceRefresh) url += `&force_refresh=true`;
    return fetchJson<MarketNewsResponse>(url, { signal });
  },
  getSecFilings: (symbol: string = 'AAPL', forceRefresh: boolean = false, signal?: AbortSignal) =>
    fetchJson<SecFilingsResponse>(
      `${API_BASE}/market/sec-filings?symbol=${encodeURIComponent(symbol)}${forceRefresh ? '&force_refresh=true' : ''}`,
      { signal }
    ),

  // Operations & Telegram Alerts
  getTelegramStatus: (signal?: AbortSignal) =>
    fetchJson<TelegramStatus>(`${API_BASE}/telegram/status`, { signal }),
  getTelegramAlerts: (limit: number = 50, signal?: AbortSignal) =>
    fetchJson<TelegramAlertItem[]>(`${API_BASE}/telegram/alerts?limit=${limit}`, { signal }),
  getTelegramDeadLetters: (signal?: AbortSignal) =>
    fetchJson<{ count: number; dead_letters: Array<Record<string, any>> }>(
      `${API_BASE}/system/telegram/dead-letters`,
      { signal }
    ),
  sendTelegramTest: (message?: string) =>
    fetchJson<{ status: string; alert: TelegramAlertItem }>(`${API_BASE}/telegram/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: message || 'Manual operational test ping from Sukoon Control Plane.',
      }),
    }),
};
