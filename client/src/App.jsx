import React, { useEffect, useState } from 'react';
import {
  Shield,
  LayoutDashboard,
  Brain,
  Users,
  UserCheck,
  Map,
  BarChart3,
  Settings,
  Cpu,
  Flame,
  Sun,
  Moon,
  Zap
} from 'lucide-react';
import CommandHub from './components/CommandHub.jsx';
import PsychSimulator from './components/PsychSimulator.jsx';
import PpdtGdArena from './components/PpdtGdArena.jsx';
import PiqInterviewer from './components/PiqInterviewer.jsx';
import GpeLecturetteStudio from './components/GpeLecturetteStudio.jsx';
import OlqDashboard from './components/OlqDashboard.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import { api, getAiSettings } from './lib/api.js';

const NAV_ITEMS = [
  { id: 'hub', label: 'Dashboard', sub: 'Overview', icon: LayoutDashboard },
  { id: 'psych', label: 'Psych & OIR', sub: 'TAT • WAT • SRT • OIR', icon: Brain },
  { id: 'arena', label: 'PPDT & GD Arena', sub: 'Multi-Agent & Live', icon: Users },
  { id: 'interview', label: 'PIQ Interviewer', sub: 'Rapid-Fire IO', icon: UserCheck },
  { id: 'gpe', label: 'GPE & Lecturette', sub: 'Map & 3m+3m Mic', icon: Map },
  { id: 'dashboard', label: 'OLQ Consistency', sub: '30-Day Report', icon: BarChart3 }
];

const ENTRY_OPTIONS = ['CDS', 'AFCAT', 'NDA', 'TGC / TES'];

export default function App() {
  const [activeTab, setActiveTab] = useState('hub');
  const [quickLaunchRequest, setQuickLaunchRequest] = useState(null);
  const [targetEntry, setTargetEntry] = useState(() => localStorage.getItem('ssb_target_entry') || 'CDS');
  const [theme, setTheme] = useState(() => localStorage.getItem('ssb_theme') || 'dark');
  const [content, setContent] = useState(null);
  const [piq, setPiq] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [aiCfg, setAiCfg] = useState(getAiSettings());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ssb_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('ssb_target_entry', targetEntry);
  }, [targetEntry]);

  const loadAll = async () => {
    try {
      const [c, p, d] = await Promise.all([api.getContent(), api.getPiq(), api.getDashboard()]);
      setContent(c);
      setPiq(p.piq);
      setDashboard(d);
    } catch (err) {
      setLoadError(err.message);
    }
  };

  const refreshDashboard = async () => {
    try {
      const d = await api.getDashboard();
      setDashboard(d);
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleQuickDrill = (drillType = 'wat') => {
    setQuickLaunchRequest({ testType: drillType, nonce: Date.now() });
    setActiveTab('psych');
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/40 glass-panel p-6 space-y-3">
          <p className="text-lg font-bold text-rose-400">Backend Connection Error</p>
          <p className="text-sm text-slate-300">{loadError}</p>
          <button
            onClick={() => {
              setLoadError('');
              loadAll();
            }}
            className="rounded-xl bg-lime-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!content) {
    return (
      <div className="min-h-screen tactical-grid flex items-center justify-center text-lime-400 font-mono text-sm">
        Initializing SSB PrepCommand Platform...
      </div>
    );
  }

  const streakDays = dashboard?.report?.streakDays || 1;

  return (
    <div className="min-h-screen tactical-grid flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => setActiveTab('hub')}
            className="flex items-center gap-3 text-left group"
          >
            <div className="h-10 w-10 rounded-xl bg-lime-700/20 border border-lime-600/50 flex items-center justify-center">
              <Shield className="w-5 h-5 text-lime-500" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black tracking-tight text-white text-lg group-hover:text-lime-400 transition">
                  SSB PrepCommand
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {piq?.fullName || 'Aspirant'} • Chest #{piq?.chestNo || '14'}
              </p>
            </div>
          </button>

          {/* Header Controls: Streak, Target Entry Badge, Quick Drill CTA, Light/Dark Toggle, AI Settings */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-400">
              <Flame className="w-3.5 h-3.5" />
              <span className="font-mono">{streakDays}d Streak</span>
            </div>

            <select
              aria-label="Target Entry"
              value={targetEntry}
              onChange={(e) => setTargetEntry(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-lime-400 focus:outline-none cursor-pointer"
            >
              {ENTRY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  Entry: {opt}
                </option>
              ))}
            </select>

            <button
              onClick={() => handleQuickDrill('wat')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-lime-700 hover:bg-lime-600 px-3.5 py-1.5 text-xs font-bold text-white shadow transition"
            >
              <Zap className="w-3.5 h-3.5" /> Quick Timed Drill
            </button>

            <button
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? 'Switch to Clean Light Mode' : 'Switch to Tactical Dark Mode'}
              className="rounded-xl border border-slate-700 bg-slate-900 hover:border-lime-600/50 p-2 text-slate-300 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:border-lime-600/50 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              <Cpu className="w-3.5 h-3.5 text-lime-400" />
              <span className="hidden sm:inline uppercase">
                {aiCfg.provider !== 'offline' && aiCfg.apiKey ? aiCfg.provider : 'Offline AI'}
              </span>
              <Settings className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Module Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-2.5 flex gap-2 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition shrink-0 ${
                  active
                    ? 'border-lime-600 bg-lime-700/15 text-white'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-100 hover:border-slate-700'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-lime-400' : 'text-slate-500'}`} />
                <div>
                  <p className="text-xs font-bold leading-tight">{item.label}</p>
                  <p className="text-[10px] opacity-75 leading-tight">{item.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Module Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'hub' && (
          <CommandHub
            piq={piq}
            dashboard={dashboard}
            onNavigate={setActiveTab}
            onQuickDrill={handleQuickDrill}
          />
        )}
        {activeTab === 'psych' && (
          <PsychSimulator
            content={content}
            quickLaunchRequest={quickLaunchRequest}
            onSessionSaved={refreshDashboard}
            onExit={() => setActiveTab('hub')}
          />
        )}
        {activeTab === 'arena' && (
          <PpdtGdArena content={content} piq={piq} onSessionSaved={refreshDashboard} />
        )}
        {activeTab === 'interview' && (
          <PiqInterviewer
            content={content}
            piq={piq}
            onPiqSaved={(updated) => setPiq(updated)}
            onSessionSaved={refreshDashboard}
          />
        )}
        {activeTab === 'gpe' && (
          <GpeLecturetteStudio content={content} onSessionSaved={refreshDashboard} />
        )}
        {activeTab === 'dashboard' && (
          <OlqDashboard dashboard={dashboard} content={content} onRefresh={refreshDashboard} />
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setAiCfg(getAiSettings());
        }}
      />
    </div>
  );
}
