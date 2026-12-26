export type SystemMode = 'RESEARCH' | 'PAPER' | 'LIVE';

export interface SystemHealth {
  status: 'HEALTHY' | 'SAFE_MODE' | 'DEGRADED' | string;
  environment: SystemMode | string;
  timestamp_utc: string;
}

export interface SystemState {
  environment: string;
  is_paused: boolean;
  pause_reason?: string | null;
  paused_by?: string | null;
  paused_at_utc?: string | null;
  safe_mode: boolean;
  safe_mode_reason?: string | null;
  safe_mode_triggered_by?: string | null;
  safe_mode_at_utc?: string | null;
}

export type CortexConnectionState =
  | 'CONNECTED'
  | 'MOCK_MODE'
  | 'UNCONFIGURED'
  | 'AUTH_FAILED'
  | 'MODEL_UNSUPPORTED'
  | 'TIMEOUT'
  | 'UNAVAILABLE';

export interface CortexStatus {
  status: CortexConnectionState;
  connected: boolean;
  is_mock: boolean;
  provider: string;
  model_id: string;
  reason: string;
  checked_at_utc: string;
}

export interface CortexChatResponse {
  status: 'SUCCESS' | 'MOCK_ONLY';
  provider: string;
  model_id: string;
  is_mock: boolean;
  prompt: string;
  response: string;
  tokens_used: number;
  latency_ms?: number;
}

export interface SystemResources {
  cpu_usage_pct: number;
  memory_used_mb: number;
  memory_total_mb: number;
  memory_headroom_pct: number;
  cloud_ceiling_mb: number;
  storage_used_gb: number | null;
  storage_total_gb: number | null;
  sqlite_ledger_bytes?: number;
  llama_concurrency_slots: number;
  active_model_id: string;
  llama_server_status?: string;
  cortex?: CortexStatus;
}

export interface SystemReadiness {
  environment: string;
  deployment_classification: string;
  ready: boolean;
  execution_allowed: boolean;
  checks: Record<string, string>;
  blocking_reasons: string[];
  evaluated_at_utc: string;
  build_sha?: string;
  database?: string;
  database_backend?: string;
  durable_backend?: string;
  groq_cloud_runtime?: string;
  cortex?: CortexStatus;
  symbol_master?: string;
  guardian_engine?: string;
  kill_switch_active?: boolean;
  kill_switch_reason?: string | null;
  kill_switch_incidents?: Array<Record<string, any>>;
  recovery_requirements?: string[];
  autonomous_trader?: string;
  runtime_capabilities?: {
    continuous_autonomous_supported: boolean;
    ephemeral_local_fs: boolean;
    note: string;
  };
  startup_recovery?: Record<string, any> | null;
  telegram_outbox?: Record<string, any>;
}

export interface DataQualityReport {
  active_feed: string;
  feed_caveat: string;
  counter_utc_date?: string;
  quotes_validated_today: number;
  bars_validated_today: number;
  lifetime_quotes_validated?: number;
  lifetime_bars_validated?: number;
  quarantined_items_count: number;
  average_latency_ms: number;
  stale_threshold_seconds?: number;
  latest_quote_timestamp_utc?: string | null;
  data_age_seconds?: number | null;
  is_stale?: boolean | null;
}

export interface SpecialistReviewResponse {
  strategy_id: string;
  review_status: string;
  decision?: 'APPROVED' | 'NEEDS_REVISION' | 'BLOCKED' | 'UNKNOWN' | string;
  approved?: boolean;
  proponent_verdict?: string;
  critic_verdict?: string;
  blocked: boolean;
  is_mock_only?: boolean;
  blocking_reason?: string;
  reviews: Array<Record<string, any>>;
  disagreement_preserved: boolean;
  saig_verdict?: string;
  saig_passed?: boolean;
}

export interface SpecialistRole {
  specialist_id?: string;
  role_id: string;
  group_id: string;
  responsibility?: string;
  primary_task: string;
  role_type: 'DETERMINISTIC' | 'LLM_WORKER';
  hard_boundary: string;
  is_quarantined: boolean;
  inputs?: string;
  required_output?: string;
  prompt?: string;
  status?: 'REGISTERED_IDLE' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | string;
  cognitive_state?: 'THINKING' | 'ANALYZING' | 'VALIDATING' | 'MONITORING' | 'STANDBY' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | string;
  heartbeat_at_utc?: string | null;
  latest_event_summary?: string | null;
  evidence_source?: string | null;
  current_thought?: string | null;
  thought_history?: Array<{ thought: string; timestamp_utc: string; task_id?: string }>;
  tokens_processed?: number;
  last_active_utc?: string | null;
}

export interface MarketSymbol {
  symbol: string;
  name: string;
  asset_class: string;
  is_active: boolean;
}

export interface MarketHoursStatus {
  is_regular_market_open: boolean;
  market_phase: string;
  us_eastern_time: string;
  indian_standard_time: string;
  utc_time: string;
  regular_hours_us: string;
  regular_hours_ist: string;
  is_dst_active: boolean;
  time_zone_difference: string;
}

export interface DataQualityReport {
  active_feed: string;
  feed_caveat: string;
  quotes_validated_today: number;
  bars_validated_today: number;
  quarantined_items_count: number;
  average_latency_ms: number;
}

export interface GuardianStatus {
  policy_id?: string;
  policy_version?: string;
  effective_timestamp_utc?: string;
  authorization_source?: string;
  conflict_flags?: string[];
  kill_switch_active: boolean;
  kill_switch_reason: string | null;
  recovery_requirements?: string[];
  kill_switch_incidents?: Array<Record<string, any>>;
  durable_backend?: string;
  cash_only_enforced: boolean;
  daily_loss_limit_pct: number;
  max_drawdown_limit_pct: number;
  max_position_concentration_pct: number;
  max_order_notional: number;
  quote_freshness_seconds?: number;
  veto_count_today: number;
  live_risk_budget: number;
}

export interface PaperPortfolioResponse {
  environment: string;
  cash: number;
  equity: number;
  positions: Record<string, number>;
  cost_basis: Record<string, number>;
  status?: string;
}

export interface OrderSubmitRequest {
  strategy_id: string;
  strategy_version: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  quantity: number;
  limit_price: number;
  order_type: 'LIMIT' | 'MARKET';
  idempotency_key: string;
}

export interface OrderSubmitResponse {
  status: string;
  order_id?: string;
  broker_order_id?: string;
  decision_id?: string;
  reasons?: string[];
  remaining_cash?: number;
  fill?: {
    filled_qty: number;
    fill_price: number;
    commission: number;
    slippage_bps: number;
  };
}

export interface EventLedgerItem {
  event_id: string;
  event_type: string;
  schema_version: number;
  occurred_at_utc: string;
  source: string;
  environment: string;
  payload: Record<string, any>;
}

export interface StrategySpec {
  strategy_id: string;
  version: string;
  name: string;
  description: string;
  universe: string[];
  timeframe: string;
  parameters: Record<string, any>;
  code_hash: string;
  created_at_utc: string;
  status: string;
}

export interface AutonomousStatus {
  is_running: boolean;
  desired_monitor_state?: string;
  monitor_state?: string;
  actual_loop_health?: {
    task_started?: boolean;
    task_alive?: boolean;
    last_loop_error?: string | null;
    start_failure_reason?: string | null;
  };
  monitor_revision?: number;
  monitor_updated_at_utc?: string | null;
  monitor_operator?: string | null;
  monitor_reason?: string | null;
  execution_ready?: boolean;
  order_execution_allowed?: boolean;
  blocking_reasons?: string[];
  global_paused?: boolean;
  safe_mode?: boolean;
  kill_switch_active?: boolean;
  loop_vs_execution_note?: string;
  total_scans: number;
  scan_interval_seconds: number;
  last_scan_utc: string | null;
  current_cycle_signal?: any;
  simultaneous_enabled: boolean;
  total_strategies_discovered?: number;
  research_candidates_count?: number;
  qualified_strategies_count?: number;
  verified_active_paper_deployments_count?: number;
  active_paper_deployments_count?: number;
  no_deployment_reason?: string | null;
  weekend_replay_mode?: boolean;
  market_phase?: string;
  market_calendar?: MarketHoursStatus;
  last_signal: {
    symbol: string;
    action: string;
    strategy_id: string;
    price: number;
    quantity: number;
    reason: string;
    rsi: number;
    timestamp_utc: string;
  } | null;
  last_signal_at_utc?: string | null;
  last_trade: {
    order_id: string;
    symbol: string;
    action: string;
    quantity: number;
    fill_price: number;
    strategy_id: string;
    rationale: string;
    timestamp_utc: string;
  } | null;
  last_cycle_summary?: Record<string, any> | null;
  active_strategies_count: number;
  recent_logs: Array<{
    timestamp_utc: string;
    level: string;
    message: string;
    details?: Record<string, any>;
  }>;
}

export interface AutonomousDiagnosticsResponse {
  monitor_state?: string;
  recent_cycles?: Array<Record<string, any>>;
  transition_events?: Array<Record<string, any>>;
  [key: string]: any;
}

export interface OrderHistoryItem {
  order_id: string;
  broker_order_id?: string | null;
  client_order_id?: string | null;
  strategy_id: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  requested_quantity?: number;
  quantity: number;
  limit_price: number | null;
  filled_quantity: number;
  filled_avg_price: number | null;
  status: string;
  filled_notional?: number;
  total_notional: number;
  created_at_utc: string;
  filled_at_utc: string | null;
}

export type StrategyLifecycle =
  | 'DISCOVERED'
  | 'GENERATED'
  | 'RESEARCH'
  | 'REVIEWING'
  | 'BACKTESTING'
  | 'VALIDATING'
  | 'OUT_OF_SAMPLE'
  | 'ROBUSTNESS_TESTING'
  | 'COMPETITION'
  | 'PAPER_QUALIFICATION'
  | 'INCUBATING'
  | 'PAPER_ACTIVE'
  | 'CONFIDENT_ACTIVE'
  | 'PROMOTION_ELIGIBLE'
  | 'PROBATION'
  | 'PAUSED'
  | 'NEEDS_REVISION'
  | 'REVIEW_BLOCKED'
  | 'SUSPENDED'
  | 'QUARANTINED'
  | 'REJECTED'
  | 'RETIRED'
  | 'DROPPED';

export type StrategyFactor = 'MOMENTUM' | 'MEAN_REVERSION' | 'VOLATILITY_BREAKOUT' | 'REGIME_ALPHA';

export interface DynamicStrategy {
  strategy_id: string;
  name: string;
  hypothesis: string;
  factor_type: StrategyFactor;
  universe: string[];
  timeframe: string;
  parameters: Record<string, any>;
  lifecycle: StrategyLifecycle;
  confidence_score: number;
  confidence_rationale: string;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number;
  profit_factor: number;
  sharpe_ratio: number;
  total_pnl: number;
  max_drawdown_pct: number;
  consecutive_losses: number;
  created_at_utc: string;
  last_evaluated_utc: string;
  is_user_overridden: boolean;
  version?: string;
  generation_source?: string;
  backtest_config_hash?: string;
  qualified?: boolean;
  transition_history?: Array<{
    from?: string;
    to?: string;
    reason?: string;
    operator?: string;
    timestamp_utc?: string;
    [key: string]: any;
  }>;
}

export interface ExperimentSummary {
  total_trials: number;
  by_family: Record<string, number>;
}

export interface MarketNewsItem {
  id: string;
  headline: string;
  summary: string;
  source: string;
  url: string;
  image?: string;
  category: string;
  related_symbols: string[];
  sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  sentiment_score: number;
  sentiment_confidence: number;
  timestamp_utc: string;
  time_ago: string;
  provider: string;
}

export interface MarketNewsResponse {
  status: string;
  provider: string;
  total_count: number;
  sentiment_breakdown: {
    bullish_pct: number;
    bearish_pct: number;
    neutral_pct: number;
    bullish_count: number;
    bearish_count: number;
    neutral_count: number;
  };
  news: MarketNewsItem[];
}

export interface SecFilingItem {
  id: string;
  headline: string;
  summary: string;
  source: string;
  url: string;
  category: string;
  related_symbols: string[];
  sentiment: string;
  sentiment_score: number;
  sentiment_confidence: number;
  timestamp_utc: string;
  time_ago: string;
  provider: string;
  form_type: string;
}

export interface SecFilingsResponse {
  status: string;
  symbol: string;
  provider: string;
  total_count: number;
  filings: SecFilingItem[];
}

export interface TelegramStatus {
  configured: boolean;
  chat_id: string;
  has_token: boolean;
  dispatched_count: number;
}

export interface TelegramAlertItem {
  severity: string;
  title: string;
  body: string;
  timestamp_utc: string;
  telegram_dispatched: boolean;
}
