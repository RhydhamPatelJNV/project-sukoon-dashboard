import React, { useEffect, useState } from 'react';
import { ShieldCheck, LogOut, Wifi } from 'lucide-react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { api, clearInMemorySession, setUnauthorizedHandler } from './api/client';
import { SystemHealth, SystemResources, GuardianStatus } from './types';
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
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [resources, setResources] = useState<SystemResources | null>(null);
  const [guardian, setGuardian] = useState<GuardianStatus | null>(null);

  useEffect(() => {
    setUnauthorizedHandler((reason) => {
      setAuthState('unauthenticated');
      setAuthNotice(reason);
    });
    api.getSession()
      .then((sess) => {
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
      .catch(() => {
        setAuthState('unauthenticated');
        setAuthNotice('Unable to verify session with backend.');
      });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (authState !== 'authenticated') return;
    let active = true;
    const fetchTopBar = async () => {
      try {
        const [h, r, g] = await Promise.all([
          api.getHealth(),
          api.getResources(),
          api.getGuardianStatus()
        ]);
        if (!active) return;
        setHealth(h);
        setResources(r);
        setGuardian(g);
      } catch (err) {
        // Handled by 401 handler if session expired
      }
    };
    fetchTopBar();
    const interval = setInterval(fetchTopBar, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [authState]);

  const handleLogout = async () => {
    await api.logout();
    clearInMemorySession();
    setGuardian(null);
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

  const navigation = [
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
    { id: 'resources', name: 'Resources (512MB)' },
    { id: 'evolution', name: 'Evolution Sandbox' },
  ];

  return (
    <>
      <SpeedInsights />
      <div className="flex h-screen bg-[#0B0F19] text-gray-100 antialiased font-sans">
      {/* Sidebar */}
      <aside className="w-64 border-r border-gray-800 bg-[#0E1322] flex flex-col justify-between">
        <div>
          <div className="h-16 flex items-center px-6 border-b border-gray-800 gap-3">
            <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/20">
              S
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-white block">Project Sukoon</span>
              <span className="text-[10px] text-gray-400 font-mono block">v0.1.0 • ARM64 / Win</span>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navigation.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as Tab)}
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
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>{guardian?.kill_switch_active ? 'Kill-Switch Engaged' : 'Guardian Active'}</span>
            </div>
            <p className="text-[11px] text-gray-400 mt-1 font-mono">
              Mode: <span className="text-amber-400">{health?.environment || 'PAPER'}</span> (Cash Only)
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-gray-900 hover:bg-gray-800 text-gray-300 border border-gray-800 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header Live Telemetry */}
        <header className="h-16 border-b border-gray-800 bg-[#0E1322]/50 backdrop-blur px-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-mono">
              CORTEX: 1 SLOT ({resources?.active_model_id || 'Qwen2.5-7B'})
            </span>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
              FEED: IEX (Alpaca Basic)
            </span>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
              LRS: CASH ONLY (Zero Margin)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-mono">
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span>API: 127.0.0.1:8000</span>
            </div>
            <span className="text-xs text-gray-400 font-mono">
              RAM: {resources ? `${(resources.memory_used_mb / 1024).toFixed(1)}` : '2.1'} / 12.0 GB
            </span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-8">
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
    </>
  );
};

export default App;
