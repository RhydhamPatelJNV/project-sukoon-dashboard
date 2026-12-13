import React, { useEffect, useState } from "react";
import {
  Search,
  Bell,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Minus,
  FileText,
  Send,
  CheckCircle2,
  AlertCircle,
  Building2,
  Newspaper,
  Radio,
  Clock
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { MarketNewsItem, SecFilingItem, TelegramStatus, TelegramAlertItem } from "../types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { Progress } from "../components/ui/progress";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "../components/ui/chart";

export const MarketNewsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"news" | "sec" | "telegram">("news");
  const [news, setNews] = useState<MarketNewsItem[]>([]);
  const [secFilings, setSecFilings] = useState<SecFilingItem[]>([]);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatus | null>(null);
  const [telegramAlerts, setTelegramAlerts] = useState<TelegramAlertItem[]>([]);
  const [selectedSecSymbol, setSelectedSecSymbol] = useState<string>("AAPL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [sentimentStats, setSentimentStats] = useState({
    bullish_pct: 0,
    bearish_pct: 0,
    neutral_pct: 100,
    total: 0
  });

  // Telegram test ping state
  const [testPingMsg, setTestPingMsg] = useState<string>("");
  const [pingStatus, setPingStatus] = useState<string | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchData = async (force: boolean = false) => {
    setIsRefreshing(true);
    setLoadError(null);
    try {
      const [newsRes, secRes, tgStat, tgAlerts] = await Promise.allSettled([
        api.getMarketNews("general", undefined, force),
        api.getSecFilings(selectedSecSymbol, force),
        api.getTelegramStatus(),
        api.getTelegramAlerts(20)
      ]);

      const errors: string[] = [];
      if (newsRes.status === "fulfilled") {
        setNews(newsRes.value.news || []);
        setSentimentStats({
          bullish_pct: newsRes.value.sentiment_breakdown?.bullish_pct || 0,
          bearish_pct: newsRes.value.sentiment_breakdown?.bearish_pct || 0,
          neutral_pct: newsRes.value.sentiment_breakdown?.neutral_pct || 0,
          total: newsRes.value.total_count || 0
        });
      } else {
        errors.push(`News: ${newsRes.reason?.message || "unavailable"}`);
      }

      if (secRes.status === "fulfilled") {
        setSecFilings(secRes.value.filings || []);
      } else {
        errors.push(`SEC: ${secRes.reason?.message || "unavailable"}`);
      }

      if (tgStat.status === "fulfilled") {
        setTelegramStatus(tgStat.value);
      } else {
        errors.push(`Telegram Status: ${tgStat.reason?.message || "unavailable"}`);
      }

      if (tgAlerts.status === "fulfilled") {
        setTelegramAlerts(tgAlerts.value || []);
      }

      if (errors.length > 0) {
        setLoadError(errors.join(" | "));
      }
    } catch (e: any) {
      setLoadError(e?.message || "Failed to load market intelligence feeds.");
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(false), 30000);
    return () => clearInterval(interval);
  }, [selectedSecSymbol]);

  const handleSendTestTelegram = async () => {
    try {
      setPingStatus("Sending...");
      const res = await api.sendTelegramTest(testPingMsg || "Manual test verification from Sukoon Intelligence Terminal");
      if (res.status === "SUCCESS") {
        setPingStatus("Dispatched to Telegram! Check your phone/app.");
        setTestPingMsg("");
        const alerts = await api.getTelegramAlerts(20);
        setTelegramAlerts(alerts);
      } else {
        setPingStatus("Dispatch failed: verify bot configuration.");
      }
    } catch (err: any) {
      setPingStatus(`Error: ${err.message}`);
    }
  };

  const filteredNews = news.filter((item) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.headline.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.source.toLowerCase().includes(q) ||
      item.related_symbols.some((s) => s.toLowerCase().includes(q))
    );
  });

  // Sentiment distribution area chart
  const sentimentChartData = [
    { metric: "Sentiment", bullish: sentimentStats.bullish_pct, neutral: sentimentStats.neutral_pct, bearish: sentimentStats.bearish_pct }
  ];

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* App1-Styled Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400 animate-pulse" />
            <h1 className="text-xl font-bold tracking-tight text-white">Live Market Intelligence & Operations</h1>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Real-time Finnhub news wire, SEC EDGAR regulatory filings, and instant Telegram trade dispatch.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search news, symbols, filings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-gray-800 bg-gray-900/80 pl-8 pr-3 py-1.5 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchData(true)}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Stats Metric Cards (App1 Style) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-gray-400">Total Live Headlines</CardTitle>
            <Newspaper className="h-4 w-4 text-blue-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-white">{sentimentStats.total}</p>
            <p className="text-xs text-muted-foreground mt-0.5 text-gray-400">Finnhub API Free Tier (3-min Cache)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-gray-400">Bullish Market Sentiment</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-emerald-400">{sentimentStats.bullish_pct}%</p>
            <div className="mt-1 flex items-center gap-2">
              <Progress value={sentimentStats.bullish_pct} className="h-1.5 bg-gray-800" />
              <span className="text-[10px] text-gray-400 tabular-nums">Ratio</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-gray-400">Bearish / Risk Sentiment</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-red-400">{sentimentStats.bearish_pct}%</p>
            <div className="mt-1 flex items-center gap-2">
              <Progress value={sentimentStats.bearish_pct} className="h-1.5 bg-gray-800" />
              <span className="text-[10px] text-gray-400 tabular-nums">Ratio</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-gray-400">Telegram Dispatcher</CardTitle>
            <Send className="h-4 w-4 text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${telegramStatus?.configured ? "bg-emerald-400 animate-pulse" : "bg-red-400"}`} />
              <p className="text-lg font-semibold text-white">
                {telegramStatus?.configured ? "Connected" : "Offline"}
              </p>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Chat ID: {telegramStatus?.chat_id || "Not configured"}</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs Row */}
      <div className="flex items-center gap-2 border-b border-gray-800 pb-2">
        <button
          onClick={() => setActiveTab("news")}
          className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition ${
            activeTab === "news" ? "bg-blue-600 text-white shadow-sm" : "text-gray-400 hover:text-gray-200 hover:bg-gray-800"
          }`}
        >
          <Newspaper className="h-3.5 w-3.5" />
          <span>Finnhub Wire ({filteredNews.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("sec")}
          className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition ${
            activeTab === "sec" ? "bg-blue-600 text-white shadow-sm" : "text-gray-400 hover:text-gray-200 hover:bg-gray-800"
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>SEC EDGAR Filings ({secFilings.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("telegram")}
          className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition ${
            activeTab === "telegram" ? "bg-blue-600 text-white shadow-sm" : "text-gray-400 hover:text-gray-200 hover:bg-gray-800"
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          <span>Telegram Alerts Console</span>
        </button>
      </div>

      {/* Tab 1: Finnhub Real-Time Wire */}
      {activeTab === "news" && (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredNews.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between hover:border-gray-700 transition">
              <CardHeader className="p-5 pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Avatar className="h-7 w-7">
                      <AvatarFallback className="text-[10px] bg-blue-950 text-blue-300 border border-blue-800/40">
                        {item.source.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <span className="text-xs font-semibold text-gray-200">{item.source}</span>
                      <span className="text-[10px] text-gray-500 block">{item.time_ago}</span>
                    </div>
                  </div>

                  <Badge
                    variant={
                      item.sentiment === "BULLISH"
                        ? "success"
                        : item.sentiment === "BEARISH"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {item.sentiment === "BULLISH" && <TrendingUp className="h-3 w-3 mr-1 inline" />}
                    {item.sentiment === "BEARISH" && <TrendingDown className="h-3 w-3 mr-1 inline" />}
                    {item.sentiment === "NEUTRAL" && <Minus className="h-3 w-3 mr-1 inline" />}
                    {item.sentiment} ({Math.round(item.sentiment_confidence * 100)}%)
                  </Badge>
                </div>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group mt-2 block"
                >
                  <h3 className="text-sm font-semibold text-white group-hover:text-blue-400 transition line-clamp-2">
                    {item.headline}
                  </h3>
                </a>
              </CardHeader>

              <CardContent className="p-5 pt-0">
                <p className="text-xs text-gray-400 line-clamp-3 leading-relaxed">
                  {item.summary || "No extended abstract provided by publisher."}
                </p>

                <div className="mt-4 flex items-center justify-between border-t border-gray-800/60 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.related_symbols.slice(0, 4).map((sym) => (
                      <span
                        key={sym}
                        className="rounded bg-gray-800 px-1.5 py-0.5 text-[10px] font-mono text-blue-300"
                      >
                        ${sym}
                      </span>
                    ))}
                    <span className="text-[10px] text-gray-500 font-mono">
                      Category: {item.category}
                    </span>
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300 transition"
                  >
                    <span>Read Article</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </CardContent>
            </Card>
          ))}

          {filteredNews.length === 0 && (
            <div className="col-span-2 rounded-xl border border-gray-800 bg-[#0E1322] p-12 text-center">
              <Newspaper className="mx-auto h-8 w-8 text-gray-500 mb-2" />
              <p className="text-sm text-gray-300">No news articles match your filter criteria.</p>
              <Button variant="outline" size="sm" onClick={() => setSearchQuery("")} className="mt-3">
                Clear Filters
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: SEC EDGAR Regulatory Filings */}
      {activeTab === "sec" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#0E1322] border border-gray-800 rounded-xl p-4">
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-blue-400" />
              <div>
                <h3 className="text-sm font-semibold text-white">SEC EDGAR Submissions Stream</h3>
                <p className="text-xs text-gray-400">
                  Official regulatory filings (Form 8-K, 10-Q, 10-K, Form 4) fetched live from data.sec.gov.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400 font-mono">Target CIK:</span>
              {["AAPL", "MSFT", "NVDA", "SPY"].map((sym) => (
                <button
                  key={sym}
                  onClick={() => setSelectedSecSymbol(sym)}
                  className={`px-3 py-1 rounded text-xs font-mono font-medium transition ${
                    selectedSecSymbol === sym
                      ? "bg-blue-600 text-white"
                      : "bg-gray-800 text-gray-400 hover:text-white"
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3">
            {secFilings.map((filing) => (
              <Card key={filing.id} className="p-4 hover:border-gray-700 transition">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          filing.form_type === "8-K"
                            ? "destructive"
                            : filing.form_type === "10-K" || filing.form_type === "10-Q"
                            ? "default"
                            : "outline"
                        }
                      >
                        Form {filing.form_type}
                      </Badge>
                      <h4 className="text-sm font-semibold text-white">{filing.headline}</h4>
                    </div>
                    <p className="text-xs text-gray-400">{filing.summary}</p>
                    <div className="flex items-center gap-3 text-[11px] text-gray-500 font-mono pt-1">
                      <span>Source: {filing.source}</span>
                      <span>•</span>
                      <span>{filing.time_ago}</span>
                      <span>•</span>
                      <span>SEC Fair Access: Compliant</span>
                    </div>
                  </div>

                  <a
                    href={filing.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-800 bg-gray-900 px-3 py-1.5 text-xs text-blue-400 hover:bg-gray-800 transition"
                  >
                    <span>View Filing</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Telegram Alert Operations Console */}
      {activeTab === "telegram" && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Dispatch Tester */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="text-sm">Manual Operational Dispatch</CardTitle>
              <CardDescription>Send test telemetry to your verified Telegram channel</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-300 block mb-1">
                  Message Payload
                </label>
                <textarea
                  value={testPingMsg}
                  onChange={(e) => setTestPingMsg(e.target.value)}
                  placeholder="Enter custom telemetry message or alert to dispatch to chat ID 1990332422..."
                  rows={4}
                  className="w-full rounded-lg border border-gray-800 bg-gray-900 p-2.5 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>

              <Button
                onClick={handleSendTestTelegram}
                className="w-full flex items-center justify-center gap-2"
              >
                <Send className="h-4 w-4" />
                <span>Send Alert via Telegram</span>
              </Button>

              {pingStatus && (
                <div
                  className={`p-3 rounded-lg text-xs font-mono border ${
                    pingStatus.includes("Dispatched")
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                      : "bg-blue-500/10 border-blue-500/20 text-blue-400"
                  }`}
                >
                  {pingStatus}
                </div>
              )}

              <div className="rounded-lg border border-gray-800 bg-gray-900/60 p-3 space-y-2 text-xs">
                <div className="flex justify-between text-gray-400">
                  <span>Chat ID:</span>
                  <span className="font-mono text-white">{telegramStatus?.chat_id}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Bot Token:</span>
                  <span className="font-mono text-white">
                    {telegramStatus?.has_token ? "Configured (Masked)" : "Missing"}
                  </span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Total Dispatched:</span>
                  <span className="font-mono text-emerald-400">{telegramAlerts.length} alerts</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Alert History Stream */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">Real-Time Dispatched Alerts Stream</CardTitle>
              <CardDescription>Live audit log of all trade, risk, and emergency dispatches</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {telegramAlerts.map((alert, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-gray-800 bg-gray-900/60 p-3.5 space-y-1.5 transition hover:border-gray-700"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            alert.severity.includes("TRADE")
                              ? "success"
                              : alert.severity.includes("GUARDIAN")
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {alert.severity}
                        </Badge>
                        <h4 className="text-xs font-semibold text-white">{alert.title}</h4>
                      </div>
                      <span className="text-[10px] text-gray-500 font-mono">
                        {new Date(alert.timestamp_utc).toLocaleTimeString()}
                      </span>
                    </div>

                    <pre className="text-[11px] text-gray-300 font-sans whitespace-pre-wrap leading-relaxed">
                      {alert.body}
                    </pre>

                    <div className="flex items-center gap-2 pt-1">
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                      <span className="text-[10px] text-emerald-400 font-mono">
                        Delivered to Telegram Chat {telegramStatus?.chat_id}
                      </span>
                    </div>
                  </div>
                ))}

                {telegramAlerts.length === 0 && (
                  <div className="p-8 text-center text-xs text-gray-500">
                    No dispatches recorded yet. Place an order or click "Send Alert via Telegram".
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
