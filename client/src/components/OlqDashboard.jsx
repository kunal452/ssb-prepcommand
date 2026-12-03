import React from 'react';
import { BarChart3, ShieldCheck, Trash2, Activity, Compass } from 'lucide-react';
import OlqBadgeGrid from './OlqBadgeGrid.jsx';
import { api } from '../lib/api.js';

function FactorRadar({ olqAverages }) {
  const factors = ['Planning & Organizing', 'Social Adjustment', 'Social Effectiveness', 'Dynamic'];
  const factorScores = factors.map((f) => {
    const items = olqAverages.filter((o) => o.factor === f && o.score > 0);
    const avg = items.length ? items.reduce((a, b) => a + b.score, 0) / items.length : 0;
    return { name: f, score: Number(avg.toFixed(1)) };
  });

  const cx = 130;
  const cy = 120;
  const maxR = 82;
  const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

  const polygonPoints = factorScores
    .map((f, i) => {
      const r = (f.score / 10) * maxR;
      return `${cx + Math.cos(angles[i]) * r},${cy + Math.sin(angles[i]) * r}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <svg width="260" height="240" className="shrink-0">
        {[0.25, 0.5, 0.75, 1].map((scale) => (
          <polygon
            key={scale}
            points={angles
              .map((a) => `${cx + Math.cos(a) * maxR * scale},${cy + Math.sin(a) * maxR * scale}`)
              .join(' ')}
            fill="none"
            stroke="#1e293b"
            strokeWidth="1"
          />
        ))}
        {angles.map((a, i) => (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={cx + Math.cos(a) * maxR}
            y2={cy + Math.sin(a) * maxR}
            stroke="#334155"
            strokeWidth="1"
          />
        ))}
        <polygon points={polygonPoints} fill="rgba(16, 185, 129, 0.25)" stroke="#10b981" strokeWidth="2.5" />
        <text x={cx} y="24" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="bold">
          Factor I: Planning
        </text>
        <text x="242" y={cy + 4} textAnchor="end" fill="#cbd5e1" fontSize="10" fontWeight="bold">
          II: Social Adj.
        </text>
        <text x={cx} y="225" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="bold">
          III: Social Eff.
        </text>
        <text x="14" y={cy + 4} textAnchor="start" fill="#cbd5e1" fontSize="10" fontWeight="bold">
          IV: Dynamic
        </text>
      </svg>

      <div className="flex-1 w-full space-y-2.5">
        {factorScores.map((f) => (
          <div key={f.name} className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-slate-200">{f.name}</span>
              <span className="font-mono text-emerald-400">{f.score ? `${f.score}/10` : 'No data'}</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-emerald-500 to-sky-400 rounded-full" style={{ width: `${(f.score / 10) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GaugeBadge({ percent, label, color = '#10b981' }) {
  const r = 28;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.max(0, Math.min(100, percent)) / 100);
  return (
    <div className="flex items-center gap-3">
      <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
        <svg width="64" height="64" className="-rotate-90">
          <circle cx="32" cy="32" r={r} fill="none" stroke="#1e293b" strokeWidth="6" />
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute font-mono text-xs font-bold text-white">{percent}%</span>
      </div>
      <span className="text-xs text-slate-300 font-medium">{label}</span>
    </div>
  );
}

export default function OlqDashboard({ dashboard, content, onRefresh }) {
  const report = dashboard?.report;
  const sessions = dashboard?.sessions || [];

  const handleReset = async () => {
    await api.clearSessions();
    onRefresh?.();
  };

  if (!report) {
    return <p className="text-sm text-slate-400">Loading OLQ consistency telemetry...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-widest">
            <BarChart3 className="w-4 h-4" /> Module 5 • Mansa-Vacha-Karmana Congruence
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-1">OLQ Consistency Dashboard</h1>
          <p className="text-sm text-slate-400">
            30-day multi-board telemetry comparing Psych projection (TAT/WAT/SRT) against SDT, PIQ, and GTO performance.
          </p>
        </div>

        {sessions.length > 0 && (
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 hover:border-rose-500/50 px-3.5 py-2 text-xs text-slate-300 hover:text-rose-300 transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Reset Session History
          </button>
        )}
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-800 glass-panel p-5">
          <p className="text-xs text-slate-400">Completed Simulations</p>
          <p className="text-3xl font-black text-white mt-1">{report.totalSessions}</p>
          <p className="text-[11px] text-emerald-400 mt-1">Across Psych, GTO & IO boards</p>
        </div>
        <div className="rounded-2xl border border-slate-800 glass-panel p-5">
          <GaugeBadge
            percent={report.consistencyChecks?.[0]?.alignmentPercent || 0}
            label="Psych ↔ SDT/PIQ Semantic Alignment"
            color="#10b981"
          />
        </div>
        <div className="rounded-2xl border border-slate-800 glass-panel p-5">
          <GaugeBadge
            percent={report.consistencyChecks?.[1]?.alignmentPercent || 0}
            label="Psych ↔ GTO/IO Performance Alignment"
            color="#38bdf8"
          />
        </div>
      </div>

      {/* Radar + Semantic Consistency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-800 glass-panel p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-400" /> 4 SSB OLQ Factor Radar
          </h2>
          <FactorRadar olqAverages={report.olqAverages || []} />
        </div>

        <div className="rounded-2xl border border-slate-800 glass-panel p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400" /> Cross-Test Semantic Consistency Checks
          </h2>
          <div className="space-y-3">
            {report.consistencyChecks?.map((chk, idx) => (
              <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">{chk.pair}</span>
                  <span className="font-mono font-bold text-emerald-400">{chk.alignmentPercent}%</span>
                </div>
                <p className="text-xs font-semibold text-sky-300">{chk.status}</p>
                <p className="text-xs text-slate-400">{chk.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 15 OLQ Historical Grid */}
      <div className="rounded-2xl border border-slate-800 glass-panel p-5 space-y-4">
        <h2 className="text-sm font-bold text-white">Cumulative 15 Officer Like Qualities (OLQs)</h2>
        <OlqBadgeGrid
          olqScores={Object.fromEntries((report.olqAverages || []).map((o) => [o.id, o.score]))}
          olqList={content.olqList}
        />
      </div>

      {/* Recent Sessions */}
      <div className="rounded-2xl border border-slate-800 glass-panel p-5 space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" /> 30-Day Assessment Log
        </h2>
        {sessions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">
            No completed modules logged yet. Run a TAT/WAT/SRT/SDT drill, PPDT/GD Arena, PIQ Interview, or GPE/Lecturette to populate your 30-day dossier.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {sessions.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono uppercase text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 mr-2">
                    {s.module}
                  </span>
                  <span className="font-bold text-white">{s.title}</span>
                  <p className="text-slate-400 mt-1 line-clamp-1">{s.summary}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  {new Date(s.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
