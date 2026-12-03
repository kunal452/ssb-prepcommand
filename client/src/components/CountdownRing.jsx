import React from 'react';
import { formatTimer } from '../lib/api.js';

export default function CountdownRing({ seconds, totalSeconds, label = 'TIME', size = 76 }) {
  const safeTotal = Math.max(1, totalSeconds || 1);
  const progress = Math.max(0, Math.min(1, seconds / safeTotal));
  const stroke = 5;
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const urgent = seconds > 0 && seconds <= 15;
  const warn = seconds > 15 && progress <= 0.25;
  const strokeColor = urgent ? '#f43f5e' : warn ? '#f59e0b' : '#10b981';

  return (
    <div className="inline-flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-slate-950/80 px-3.5 py-2 shadow-inner">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#1e293b"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700 ease-linear"
          />
        </svg>
        <span
          className={`absolute font-mono text-xs font-bold ${
            urgent ? 'text-rose-400 animate-pulse' : warn ? 'text-amber-300' : 'text-emerald-300'
          }`}
        >
          {formatTimer(seconds)}
        </span>
      </div>
      <div className="pr-1">
        <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400">{label}</p>
        <p className="text-xs font-semibold text-slate-200 mt-0.5">
          {urgent ? 'Final Seconds' : warn ? 'Wrap Up' : 'Locked Timer'}
        </p>
      </div>
    </div>
  );
}
