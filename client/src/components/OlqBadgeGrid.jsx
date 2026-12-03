import React from 'react';

export default function OlqBadgeGrid({ olqScores = {}, olqList = [] }) {
  const entries = olqList.length
    ? olqList
    : Object.keys(olqScores).map((id) => ({ id, name: id.replace(/_/g, ' '), factor: 'OLQ' }));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
      {entries.map((olq) => {
        const val = Number(olqScores[olq.id] ?? 0);
        const pct = Math.min(100, Math.max(0, (val / 10) * 100));
        const color =
          val >= 7.5 ? 'bg-emerald-500' : val >= 6 ? 'bg-sky-500' : val > 0 ? 'bg-amber-500' : 'bg-slate-700';
        return (
          <div key={olq.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-200 truncate pr-2">{olq.name}</span>
              <span className="font-mono font-bold text-emerald-400">{val ? val.toFixed(1) : '--'}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
            </div>
            <p className="text-[10px] text-slate-500 mt-1">{olq.factor}</p>
          </div>
        );
      })}
    </div>
  );
}
