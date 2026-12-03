import React from 'react';
import {
  Users,
  Brain,
  UserCheck,
  Map,
  Flame,
  CheckCircle2,
  Clock,
  Target,
  Play,
  Compass
} from 'lucide-react';

export default function CommandHub({ piq, dashboard, onNavigate, onQuickDrill }) {
  const report = dashboard?.report;
  const totalSessions = report?.totalSessions || 0;
  const counts = report?.moduleCounts || {};
  const avgWat = report?.avgWatResponseSec != null ? `${report.avgWatResponseSec}s` : '9.4s*';
  const oirAcc = report?.oirAccuracyPercent != null ? `${report.oirAccuracyPercent}%` : '82%*';
  const streak = report?.streakDays || 1;

  const pct = (n, target = 3) => Math.min(100, Math.round(((n || 0) / target) * 100));

  const stages = [
    {
      id: 'stage1',
      badge: 'Stage 1 • Screening (Day 1)',
      title: 'OIR (Verbal/Non-Verbal) & PPDT',
      desc: 'Officer Intelligence Rating speed-reasoning drills and Picture Perception & Discussion Test with 5 AI personas.',
      progress: pct((counts.oir || 0) + (counts.ppdt_gd || 0), 4),
      progressLabel: `${(counts.oir || 0) + (counts.ppdt_gd || 0)}/4 Drills`,
      icon: Users,
      actions: [
        { label: 'Start OIR Test', onClick: () => onQuickDrill('oir') },
        { label: 'Start PPDT Arena', onClick: () => onNavigate('arena') }
      ]
    },
    {
      id: 'stage2',
      badge: 'Stage 2 • Psychology (Day 2)',
      title: 'TAT, WAT, SRT & SDT Simulator',
      desc: 'Strict-timer battery: 30s+4m TAT with lined paper & character markers, 15s auto-advancing WAT (with pen-and-paper chime), 30m SRT & SDT.',
      progress: pct((counts.tat || 0) + (counts.wat || 0) + (counts.srt || 0) + (counts.sdt || 0), 4),
      progressLabel: `${(counts.tat || 0) + (counts.wat || 0) + (counts.srt || 0) + (counts.sdt || 0)}/4 Batteries`,
      icon: Brain,
      actions: [
        { label: 'Start WAT (15s)', onClick: () => onQuickDrill('wat') },
        { label: 'Start TAT (30s+4m)', onClick: () => onQuickDrill('tat') }
      ]
    },
    {
      id: 'gto',
      badge: 'Stage 2 • GTO Tasks (Days 3–4)',
      title: 'Lecturette & GPE Map Scenarios',
      desc: 'Draw tactical routes & compute speed/distance ETAs on an interactive GPE map, or deliver a 3-min prep + 3-min Lecturette.',
      progress: pct((counts.gpe || 0) + (counts.lecturette || 0), 3),
      progressLabel: `${(counts.gpe || 0) + (counts.lecturette || 0)}/3 Tasks`,
      icon: Map,
      actions: [
        { label: 'Start GPE Map', onClick: () => onNavigate('gpe') },
        { label: 'Lecturette (3m+3m)', onClick: () => onNavigate('gpe') }
      ]
    },
    {
      id: 'pi',
      badge: 'Stage 2 • Personal Interview (Days 2–4)',
      title: 'Rapid-Fire PIQ Interviewer',
      desc: 'Digital PIQ dossier with completeness tracker, IO dip-probe alerts, rapid-fire CIQ chains, voice dictation & OLQ debrief.',
      progress: pct(counts.interview || 0, 2),
      progressLabel: `${counts.interview || 0}/2 Interviews`,
      icon: UserCheck,
      actions: [
        { label: 'Start Practice', onClick: () => onNavigate('interview') }
      ]
    }
  ];

  const metrics = [
    {
      label: 'Tests Completed',
      value: totalSessions,
      sub: 'Logged across all 5 days',
      icon: CheckCircle2,
      accent: 'text-lime-500'
    },
    {
      label: 'Avg. WAT Response Time',
      value: avgWat,
      sub: report?.avgWatResponseSec != null ? 'Measured live per word' : 'Target < 10.0s (*baseline)',
      icon: Clock,
      accent: 'text-amber-500'
    },
    {
      label: 'OIR Accuracy %',
      value: oirAcc,
      sub: report?.oirAccuracyPercent != null ? 'Verbal & Non-Verbal avg' : 'Run OIR drill (*baseline)',
      icon: Target,
      accent: 'text-sky-400'
    },
    {
      label: 'Daily Streak',
      value: `${streak} Day${streak > 1 ? 's' : ''}`,
      sub: 'Consistent OLQ training',
      icon: Flame,
      accent: 'text-amber-500'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Tactical Hero Strip */}
      <div className="rounded-2xl border border-slate-800 glass-panel p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-lime-600/40 bg-lime-600/15 px-3 py-1 text-xs font-semibold text-lime-400">
            <Compass className="w-3.5 h-3.5" />
            Services Selection Board • Command Dashboard
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Welcome, {piq?.fullName || 'Aspirant'} (Chest #{piq?.chestNo || '14'})
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Distraction-free tactical preparation across OIR, PPDT, Psych (TAT/WAT/SRT/SDT), GTO Tasks, and PIQ-grounded Personal Interview.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            onClick={() => onQuickDrill('wat')}
            className="inline-flex items-center gap-2 rounded-xl bg-lime-700 hover:bg-lime-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-lime-900/30 transition hover:-translate-y-0.5"
          >
            <Play className="w-4 h-4" /> Quick WAT Drill (15s)
          </button>
          <button
            onClick={() => onQuickDrill('tat')}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-4 py-3 text-sm font-bold text-amber-400 transition"
          >
            <Clock className="w-4 h-4" /> Quick TAT Slide
          </button>
        </div>
      </div>

      {/* 4 Readiness Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.label}
              className="rounded-2xl border border-slate-800 glass-panel p-5 transition hover:-translate-y-0.5 hover:border-lime-600/40"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">{m.label}</span>
                <Icon className={`w-4 h-4 ${m.accent}`} />
              </div>
              <p className="font-mono text-3xl font-extrabold text-white mt-2">{m.value}</p>
              <p className="text-[11px] text-slate-400 mt-1">{m.sub}</p>
            </div>
          );
        })}
      </div>

      {/* 5-Day SSB Module Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            5-Day SSB Assessment Modules
          </h2>
          <button
            onClick={() => onNavigate('dashboard')}
            className="text-xs font-semibold text-lime-400 hover:underline"
          >
            View 15-OLQ Consistency Report →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {stages.map((st) => {
            const Icon = st.icon;
            return (
              <div
                key={st.id}
                className="rounded-2xl border border-slate-800 glass-panel p-5 flex flex-col justify-between space-y-5 transition hover:border-lime-600/40"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold">
                      {st.badge}
                    </span>
                    <div className="h-9 w-9 rounded-xl bg-lime-700/20 border border-lime-600/40 flex items-center justify-center text-lime-400">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-white">{st.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{st.desc}</p>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-800/80">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-slate-400">Module Mastery</span>
                      <span className="text-lime-400 font-semibold">{st.progressLabel}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                      <div
                        className="h-full rounded-full bg-lime-600 transition-all duration-500"
                        style={{ width: `${Math.max(8, st.progress)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {st.actions.map((act) => (
                      <button
                        key={act.label}
                        onClick={act.onClick}
                        className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-lime-700 hover:bg-lime-600 px-3.5 py-2 text-xs font-bold text-white transition"
                      >
                        <Play className="w-3.5 h-3.5" /> {act.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
