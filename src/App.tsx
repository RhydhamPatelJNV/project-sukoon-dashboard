import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, ShieldAlert, LogOut, Wifi, WifiOff, Menu, X } from 'lucide-react';
import { api, clearInMemorySession, getApiBaseUrl, setUnauthorizedHandler } from './api/client';
import { SystemHealth, SystemState, SystemResources, GuardianStatus, DataQualityReport } from './types';
import { LoginScreen } from './components/LoginScreen';

import { OverviewPage } from './pages/Overview';
import { MarketPage } from './pages/Market';
import { SpecialistsPage } from './pages/Specialists';
import { StrategyLabPage } from './pages/StrategyLab';
import { PaperTradingPage } from './pages/PaperTrading';
import { GuardianPage } from './pages/Guardian';
import { LiveReadinessPage } from './pages/LiveReadiness';
import { EventsAuditPage } from './pages/EventsAudit';
import { SettingsPage } from './pages/Settings';
import { ResourcesPage } from './pages/Resources';
import { EvolutionPage } from './pages/Evolution';
import { MarketNewsPage } from './pages/MarketNews';

type Tab =
  | 'overview'
  | 'market'
  | 'market-news'
  | 'specialists'
  | 'strategy-lab'
  | 'paper-trading'
  | 'guardian'
  | 'live-readiness'
  | 'events-audit'
  | 'settings'
  | 'resources'
  | 'evolution';

export const App: React.FC = () => {
  const [authState, setAuthState] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [sysState, setSysState] = useState<SystemState | null>(null);
  const [resources, setResources] = useState<SystemResources | null>(null);
  const [guardian, setGuardian] = useState<GuardianStatus | null>(null);
  const [dataQuality, setDataQuality] = useState<DataQualityReport | null>(null);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const [lastTopSyncUtc, setLastTopSyncUtc] = useState<string | null>(null);

  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();
    setUnauthorizedHandler((reason) => {
      setAuthState('unauthenticated');
      setAuthNotice(reason);
    });
    api
      .getSession(controller.signal)
      .then((sess) => {
        if (controller.signal.aborted) return;
        if (sess.authenticated) {
          setAuthState('authenticated');
          setAuthNotice(null);
        } else {
          setAuthState('unauthenticated');
          if (sess.reason === 'SESSION_EXPIRED') {
            setAuthNotice('Your operator session expired. Please sign in again.');
          }
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setAuthState('unauthenticated');
        setAuthNotice('Unable to verify session with backend.');
      });
    return () => {
      controller.abort();
      setUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    if (authState !== 'authenticated') return;
    let active = true;
    let activeController: AbortController | null = null;

    const fetchTopBar = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      activeController = new AbortController();
      const signal = activeController.signal;
      try {
        const [h, s, r, g, dq] = await Promise.allSettled([
          api.getHealth(signal),
          api.getSystemState(signal),
          api.getResources(signal),
          api.getGuardianStatus(signal),
          api.getDataQuality(signal),
        ]);
        if (!active || signal.aborted) return;

        let anySuccess = false;
        if (h.status === 'fulfilled') {
          setHealth(h.value);
          anySuccess = true;
        }
        if (s.status === 'fulfilled') {
          setSysState(s.value);
          anySuccess = true;
        }
        if (r.status === 'fulfilled') {
          setResources(r.value);
          anySuccess = true;
        }
        if (g.status === 'fulfilled') {
          setGuardian(g.value);
          anySuccess = true;
        }
        if (dq.status === 'fulfilled') {
          setDataQuality(dq.value);
          anySuccess = true;
        }

        setApiConnected(anySuccess);
        if (anySuccess) {
          setLastTopSyncUtc(new Date().toISOString());
        }
      } finally {
        inFlightRef.current = false;
      }
    };

    fetchTopBar();
    const interval = setInterval(fetchTopBar, 5000);
    return () => {
      active = false;
      if (activeController) activeController.abort();
      clearInterval(interval);
    };
  }, [authState]);

  const handleLogout = async () => {
    await api.logout();
    clearInMemorySession();
    setHealth(null);
    setSysState(null);
    setResources(null);
    setGuardian(null);
    setDataQuality(null);
    setApiConnected(null);
    setAuthState('unauthenticated');
    setAuthNotice('You have signed out.');
  };

  if (authState === 'checking') {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-gray-300 flex items-center justify-center text-sm font-mono">
        Checking operator session...
      </div>
    );
  }

  if (authState === 'unauthenticated') {
    return (
      <LoginScreen
        notice={authNotice}
        onAuthenticated={() => {
          setAuthNotice(null);
          setAuthState('authenticated');
        }}
      />
    );
  }

  const navigation: Array<{ id: Tab; name: string }> = [
    { id: 'overview', name: 'Overview' },
    { id: 'market', name: 'Market Data' },
    { id: 'market-news', name: 'Market Wire & SEC' },
    { id: 'specialists', name: '100 Specialists' },
    { id: 'strategy-lab', name: 'Strategy Lab' },
    { id: 'paper-trading', name: 'Paper Trading' },
    { id: 'guardian', name: 'Sukoon Guardian' },
    { id: 'live-readiness', name: 'Live Readiness' },
    { id: 'events-audit', name: 'Events & Audit' },
    { id: 'settings', name: 'Settings' },
    { id: 'resources', name: 'Resources' },
    { id: 'evolution', name: 'Evolution Sandbox' },
  ];

  const cortexLabel = resources?.cortex
    ? `${resources.cortex.status} (${resources.cortex.model_id})`
    : resources?.active_model_id
    ? `${resources.llama_server_status || 'UNKNOWN'} (${resources.active_model_id})`
    : 'UNAVAILABLE';

  const feedLabel = dataQuality?.active_feed
    ? dataQuality.active_feed.toUpperCase()
    : 'UNAVAILABLE';

  const lrsLabel = guardian
    ? guardian.cash_only_enforced
      ? 'CASH ONLY (Zero Margin)'
      : 'MARGIN CHECK FAILED'
    : 'UNAVAILABLE';

  const memorySummary = resources
    ? `${resources.memory_used_mb} MB / ${resources.cloud_ceiling_mb} MB ceiling`
    : 'UNAVAILABLE';

  const guardianBadge = guardian
    ? guardian.kill_switch_active
      ? { text: 'Kill-Switch Engaged', danger: true }
      : sysState?.safe_mode
      ? { text: 'Safe Mode Active', danger: true }
      : { text: 'Guardian Active', danger: false }
    : { text: 'Guardian Unavailable', danger: true };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div>
        <div className="h-16 flex items-center justify-between px-6 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/20">
              S
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-white block">Project Sukoon</span>
              <span className="text-[10px] text-gray-400 font-mono block">Control Plane</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Primary navigation">
          {navigation.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/60'
                }`}
              >
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-gray-800 space-y-2.5">
        <div className="bg-gray-900/80 rounded-lg p-3 border border-gray-800">
          <div
            className={`flex items-center gap-2 text-xs font-semibold ${
              guardianBadge.danger ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {guardianBadge.danger ? (
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{guardianBadge.text}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1 font-mono">
            Mode: <span className="text-amber-400">{health?.environment || 'UNKNOWN'}</span>
            {guardian ? (guardian.cash_only_enforced ? ' (Cash Only)' : '') : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-gray-900 hover:bg-gray-800 text-gray-300 border border-gray-800 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-[#0B0F19] text-gray-100 antialiased font-sans overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 border-r border-gray-800 bg-[#0E1322] flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#0E1322] border-r border-gray-800 h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header Live Telemetry */}
        <header className="min-h-16 border-b border-gray-800 bg-[#0E1322]/50 backdrop-blur px-4 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 lg:gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-gray-900 border border-gray-800 text-gray-300 hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20 font-mono">
              CORTEX: {cortexLabel}
            </span>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">
              FEED: {feedLabel}
            </span>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono">
              LRS: {lrsLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:gap-4 text-xs font-mono text-gray-400">
            <div className="flex items-center gap-1.5" title={lastTopSyncUtc ? `Last sync: ${lastTopSyncUtc}` : 'Not synced yet'}>
              {apiConnected ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-rose-400" />
              )}
              <span>
                API: {apiConnected === null ? 'CONNECTING' : apiConnected ? 'CONNECTED' : 'UNAVAILABLE'} ({getApiBaseUrl()})
              </span>
            </div>
            <span>RAM: {memorySummary}</span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {activeTab === 'overview' && <OverviewPage />}
          {activeTab === 'market' && <MarketPage />}
          {activeTab === 'market-news' && <MarketNewsPage />}
          {activeTab === 'specialists' && <SpecialistsPage />}
          {activeTab === 'strategy-lab' && <StrategyLabPage />}
          {activeTab === 'paper-trading' && <PaperTradingPage />}
          {activeTab === 'guardian' && <GuardianPage />}
          {activeTab === 'live-readiness' && <LiveReadinessPage />}
          {activeTab === 'events-audit' && <EventsAuditPage />}
          {activeTab === 'settings' && <SettingsPage />}
          {activeTab === 'resources' && <ResourcesPage />}
          {activeTab === 'evolution' && <EvolutionPage />}
        </main>
      </div>
    </div>
  );
};

export default App;
