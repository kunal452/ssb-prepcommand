import React, { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

function renderSceneElements(scene) {
  switch (scene) {
    case 'flood_bridge':
    case 'ppdt_river':
      return (
        <>
          <path d="M0 175 Q140 160 280 180 T560 170 L560 320 L0 320 Z" fill="#1e293b" opacity="0.85" />
          <path d="M0 215 Q120 205 260 225 T560 215 L560 320 L0 320 Z" fill="#0f172a" opacity="0.7" />
          <rect x="40" y="150" width="170" height="16" fill="#475569" />
          <rect x="330" y="155" width="190" height="16" fill="#475569" />
          <line x1="210" y1="158" x2="330" y2="165" stroke="#64748b" strokeWidth="4" strokeDasharray="8 6" />
          <circle cx="155" cy="112" r="13" fill="#cbd5e1" />
          <path d="M140 150 L150 124 L164 124 L172 150 Z" fill="#cbd5e1" />
          <circle cx="380" cy="116" r="12" fill="#94a3b8" />
          <path d="M368 155 L376 128 L388 128 L394 155 Z" fill="#94a3b8" />
          <circle cx="415" cy="120" r="11" fill="#94a3b8" />
          <path d="M405 155 L412 132 L422 132 L428 155 Z" fill="#94a3b8" />
          <ellipse cx="275" cy="242" rx="48" ry="12" fill="#334155" />
        </>
      );
    case 'ppdt_outpost':
    case 'mountain_trail':
      return (
        <>
          <polygon points="0,240 140,95 290,220 420,85 560,235 560,320 0,320" fill="#1e293b" opacity="0.85" />
          <path d="M60 265 Q240 225 510 245" stroke="#475569" strokeWidth="26" fill="none" opacity="0.7" />
          <rect x="375" y="135" width="75" height="58" fill="#334155" />
          <polygon points="365,135 412,108 460,135" fill="#475569" />
          <rect x="135" y="182" width="88" height="44" rx="8" fill="#64748b" />
          <circle cx="155" cy="228" r="11" fill="#0f172a" />
          <circle cx="205" cy="228" r="11" fill="#0f172a" />
          <circle cx="255" cy="176" r="12" fill="#cbd5e1" />
          <path d="M244 224 L250 188 L262 188 L268 224 Z" fill="#cbd5e1" />
          <circle cx="290" cy="182" r="11" fill="#94a3b8" />
          <path d="M280 224 L286 194 L296 194 L302 224 Z" fill="#94a3b8" />
          <circle cx="322" cy="196" r="11" fill="#cbd5e1" />
          <path d="M312 226 L320 206 L334 214 L330 228 Z" fill="#cbd5e1" />
        </>
      );
    case 'study_desk':
    case 'ppdt_lab':
    case 'workshop_machine':
      return (
        <>
          <rect x="80" y="190" width="400" height="22" fill="#334155" />
          <rect x="110" y="212" width="18" height="90" fill="#1e293b" />
          <rect x="430" y="212" width="18" height="90" fill="#1e293b" />
          <rect x="210" y="128" width="110" height="62" rx="4" fill="#475569" />
          <circle cx="170" cy="130" r="14" fill="#cbd5e1" />
          <path d="M150 190 L162 145 L182 145 L192 190 Z" fill="#cbd5e1" />
          <circle cx="365" cy="118" r="14" fill="#94a3b8" />
          <path d="M348 190 L356 134 L376 134 L384 190 Z" fill="#94a3b8" />
          <circle cx="135" cy="162" r="18" fill="#e2e8f0" opacity="0.22" />
        </>
      );
    case 'road_accident':
    case 'hostel_corridor':
      return (
        <>
          <rect x="0" y="210" width="560" height="110" fill="#1e293b" />
          <line x1="20" y1="265" x2="540" y2="265" stroke="#64748b" strokeWidth="4" strokeDasharray="24 18" />
          <g transform="translate(215 208) rotate(-26)">
            <rect x="0" y="0" width="76" height="24" rx="6" fill="#64748b" />
            <circle cx="14" cy="26" r="12" fill="#0f172a" />
            <circle cx="64" cy="26" r="12" fill="#0f172a" />
          </g>
          <circle cx="145" cy="154" r="13" fill="#cbd5e1" />
          <path d="M132 212 L140 168 L154 168 L160 212 Z" fill="#cbd5e1" />
          <circle cx="350" cy="158" r="13" fill="#94a3b8" />
          <path d="M338 212 L344 172 L358 172 L366 212 Z" fill="#94a3b8" />
          <ellipse cx="265" cy="140" rx="52" ry="26" fill="#94a3b8" opacity="0.18" />
        </>
      );
    default:
      return (
        <>
          <rect x="45" y="195" width="470" height="90" fill="#1e293b" opacity="0.7" />
          <circle cx="190" cy="135" r="15" fill="#cbd5e1" />
          <path d="M174 205 L184 152 L200 152 L208 205 Z" fill="#cbd5e1" />
          <circle cx="275" cy="128" r="15" fill="#94a3b8" />
          <path d="M258 205 L268 144 L286 144 L294 205 Z" fill="#94a3b8" />
          <circle cx="355" cy="138" r="14" fill="#cbd5e1" />
          <path d="M342 205 L348 154 L364 154 L370 205 Z" fill="#cbd5e1" />
        </>
      );
  }
}

export default function HazyStimulus({ scene, title, hint, isBlank = false, showHint = false }) {
  const [hazePx, setHazePx] = useState(1.1);

  if (isBlank || scene === 'blank') {
    return (
      <div className="w-full h-72 rounded-2xl border-2 border-dashed border-slate-600 bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center text-slate-800 p-6 text-center shadow-inner">
        <span className="px-3 py-1 rounded-full bg-slate-900/10 text-[11px] font-mono font-bold uppercase tracking-widest mb-2">
          Projector Frame #12
        </span>
        <p className="text-lg font-extrabold tracking-wide uppercase">Blank Slide</p>
        <p className="text-sm text-slate-600 mt-2 max-w-md">
          Imagine any realistic situation of your choice and compose a complete, action-oriented story.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
      <div className="relative">
        <svg
          viewBox="0 0 560 300"
          className="w-full h-72 select-none transition-all duration-200"
          style={{ filter: `grayscale(100%) contrast(135%) brightness(92%) blur(${hazePx}px)` }}
        >
          <defs>
            <radialGradient id={`vignette-${scene}`} cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#64748b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0.95" />
            </radialGradient>
            <filter id={`noise-${scene}`}>
              <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="2" stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
              <feComponentTransfer>
                <feFuncA type="linear" slope="0.18" />
              </feComponentTransfer>
            </filter>
          </defs>
          <rect width="560" height="300" fill={`url(#vignette-${scene})`} />
          {renderSceneElements(scene)}
          <rect width="560" height="300" filter={`url(#noise-${scene})`} />
        </svg>

        {/* Projector corner crosshairs */}
        <div className="pointer-events-none absolute inset-3 border border-white/10 rounded-lg" />
        <div className="pointer-events-none absolute top-4 left-5 text-[10px] font-mono text-slate-400/80 uppercase tracking-widest">
          SSB OHP PROJECTOR • HAZY STIMULUS
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-950/90 border-t border-slate-800 text-xs text-slate-400">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-slate-200 truncate">{title}</span>
          {showHint && hint && <span className="hidden sm:inline truncate max-w-xs text-slate-400">• {hint}</span>}
        </div>
        <label className="flex items-center gap-2 text-[11px] font-mono text-slate-400 shrink-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
          Haze {hazePx.toFixed(1)}px
          <input
            type="range"
            min="0"
            max="2.5"
            step="0.2"
            value={hazePx}
            onChange={(e) => setHazePx(Number(e.target.value))}
            className="w-20 accent-emerald-500 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
}
