import React, { useEffect, useRef, useState } from 'react';
import {
  Map,
  Mic,
  MicOff,
  Eraser,
  MapPin,
  PenTool,
  Calculator,
  Sparkles,
  RefreshCw,
  Ruler,
  Undo2
} from 'lucide-react';
import OlqBadgeGrid from './OlqBadgeGrid.jsx';
import CountdownRing from './CountdownRing.jsx';
import { api } from '../lib/api.js';

export default function GpeLecturetteStudio({ content, onSessionSaved }) {
  const [studioTab, setStudioTab] = useState('gpe'); // gpe | lecturette

  // --- GPE STATE ---
  const [scenarioId, setScenarioId] = useState(content.gpeScenarios[0]?.id || 'gpe_1');
  const [tool, setTool] = useState('route'); // route | pin | ruler
  const [routeColor, setRouteColor] = useState('#10b981');
  const [routes, setRoutes] = useState([]);
  const [activeRoute, setActiveRoute] = useState(null);
  const [pins, setPins] = useState([]);
  const [rulerLine, setRulerLine] = useState(null);
  const [planText, setPlanText] = useState('');
  const [calcDist, setCalcDist] = useState('4');
  const [calcSpeed, setCalcSpeed] = useState('40');
  const [gpeReport, setGpeReport] = useState(null);
  const [gpeBusy, setGpeBusy] = useState(false);

  // --- LECTURETTE STATE ---
  const [drawnCards, setDrawnCards] = useState([]);
  const [selectedCard, setSelectedCard] = useState(null);
  const [lecPhase, setLecPhase] = useState('draw'); // draw | prep (180s) | speak (180s) | report
  const [lecTimer, setLecTimer] = useState(180);
  const [prepNotes, setPrepNotes] = useState('');
  const [speechTranscript, setSpeechTranscript] = useState('');
  const [audioBars, setAudioBars] = useState([12, 18, 25, 16, 22, 14, 20, 15]);
  const [micActive, setMicActive] = useState(false);
  const [lecReport, setLecReport] = useState(null);

  const canvasRef = useRef(null);
  const speechRecRef = useRef(null);
  const audioCtxRef = useRef(null);
  const speakStartRef = useRef(null);

  const scenario = content.gpeScenarios.find((s) => s.id === scenarioId) || content.gpeScenarios[0];

  // Draw GPE Tactical Map on HTML5 Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || studioTab !== 'gpe') return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, W, H);

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Forest / contour zone
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.beginPath();
    ctx.ellipse(410, 360, 150, 75, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.font = '10px monospace';
    ctx.fillText('FOREST / SCRUB TERRAIN', 345, 420);

    // River / Canal
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(0, 315);
    ctx.quadraticCurveTo(260, 290, 640, 335);
    ctx.stroke();

    // East-West Main Highway
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(20, 240);
    ctx.lineTo(620, 240);
    ctx.stroke();

    // North-South Track
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(340, 40);
    ctx.lineTo(340, 420);
    ctx.stroke();
    ctx.setLineDash([]);

    // Railway Line
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(490, 40);
    ctx.lineTo(570, 430);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('RAILWAY TRACK', 505, 58);

    // Compass Rose (Top-Left)
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(36, 36, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('N', 32, 16);

    // Map Scale Bar (Bottom-Left: 100px = 2km)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 418);
    ctx.lineTo(124, 418);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px monospace';
    ctx.fillText('0     1     2 km', 24, 410);

    // User-drawn routes
    const allRoutes = activeRoute ? [...routes, activeRoute] : routes;
    for (const r of allRoutes) {
      if (r.points.length < 2) continue;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(r.points[0].x, r.points[0].y);
      for (let i = 1; i < r.points.length; i++) {
        ctx.lineTo(r.points[i].x, r.points[i].y);
      }
      ctx.stroke();
    }

    // Distance Ruler Overlay
    if (rulerLine) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(rulerLine.start.x, rulerLine.start.y);
      ctx.lineTo(rulerLine.end.x, rulerLine.end.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const px = Math.hypot(rulerLine.end.x - rulerLine.start.x, rulerLine.end.y - rulerLine.start.y);
      const km = ((px / 100) * 2).toFixed(2);
      const mx = (rulerLine.start.x + rulerLine.end.x) / 2;
      const my = (rulerLine.start.y + rulerLine.end.y) / 2;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(mx - 28, my - 18, 56, 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`${km} km`, mx - 22, my - 6);
    }

    // Scenario Markers
    for (const m of scenario.markers) {
      if (m.type === 'threat_p1') {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle =
        m.type === 'threat_p1'
          ? '#f43f5e'
          : m.type === 'threat_p2'
          ? '#f59e0b'
          : m.type === 'base'
          ? '#10b981'
          : '#38bdf8';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(m.label, Math.max(8, Math.min(W - 210, m.x - 40)), m.y - 16);
    }

    // User Placed Priority Pins
    pins.forEach((p, idx) => {
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(`P${idx + 1}`, p.x - 7, p.y + 4);
    });
  }, [scenario, routes, activeRoute, pins, rulerLine, studioTab]);

  const getCanvasCoords = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handleCanvasDown = (e) => {
    const pt = getCanvasCoords(e);
    if (tool === 'pin') {
      setPins((prev) => [...prev, pt]);
    } else if (tool === 'ruler') {
      setRulerLine({ start: pt, end: pt, dragging: true });
    } else {
      setActiveRoute({ color: routeColor, points: [pt] });
    }
  };

  const handleCanvasMove = (e) => {
    const pt = getCanvasCoords(e);
    if (tool === 'ruler' && rulerLine?.dragging) {
      setRulerLine((prev) => ({ ...prev, end: pt }));
      const px = Math.hypot(pt.x - rulerLine.start.x, pt.y - rulerLine.start.y);
      setCalcDist(((px / 100) * 2).toFixed(1));
      return;
    }
    if (tool !== 'route' || !activeRoute) return;
    setActiveRoute((prev) => ({ ...prev, points: [...prev.points, pt] }));
  };

  const handleCanvasUp = () => {
    if (tool === 'ruler' && rulerLine?.dragging) {
      setRulerLine((prev) => ({ ...prev, dragging: false }));
      return;
    }
    if (activeRoute && activeRoute.points.length > 1) {
      setRoutes((prev) => [...prev, activeRoute]);
    }
    setActiveRoute(null);
  };

  const submitGpe = async () => {
    setGpeBusy(true);
    try {
      const res = await api.evaluateGpe({
        scenarioId: scenario.id,
        planText,
        routesCount: routes.length,
        markersPlaced: pins.length
      });
      setGpeReport(res.evaluation);
      onSessionSaved?.();
    } finally {
      setGpeBusy(false);
    }
  };

  // --- LECTURETTE LOGIC ---
  const drawFourCards = () => {
    const tiers = ['High (Strategic)', 'Medium (National)', 'Common (Social)', 'Abstract / Values'];
    const picks = tiers.map((tier) => {
      const pool = content.lecturetteCards.filter((c) => c.tier === tier);
      return pool[Math.floor(Math.random() * pool.length)];
    });
    setDrawnCards(picks);
    setSelectedCard(null);
    setLecPhase('draw');
    setLecReport(null);
    setPrepNotes('');
    setSpeechTranscript('');
  };

  useEffect(() => {
    if (drawnCards.length === 0) drawFourCards();
  }, []);

  useEffect(() => {
    if (lecPhase !== 'prep' && lecPhase !== 'speak') return undefined;
    const id = setInterval(() => {
      setLecTimer((prev) => {
        if (prev > 1) return prev - 1;
        if (lecPhase === 'prep') {
          startSpeakingPhase();
          return 180;
        }
        finishLecturette();
        return 0;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [lecPhase]);

  const startSpeakingPhase = async () => {
    setLecPhase('speak');
    setLecTimer(180);
    speakStartRef.current = Date.now();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      audioCtxRef.current = { ctx, stream };
      setMicActive(true);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!audioCtxRef.current) return;
        analyser.getByteFrequencyData(data);
        setAudioBars(Array.from(data.slice(0, 10)).map((v) => Math.max(12, Math.min(100, Math.round(v * 0.8)))));
        requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMicActive(false);
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const last = e.results[e.results.length - 1]?.[0]?.transcript || '';
        if (last) setSpeechTranscript((prev) => `${prev} ${last}`.trim());
      };
      speechRecRef.current = rec;
      rec.start();
    }
  };

  const stopAudioCapture = () => {
    speechRecRef.current?.stop();
    if (audioCtxRef.current) {
      audioCtxRef.current.stream.getTracks().forEach((t) => t.stop());
      audioCtxRef.current.ctx.close();
      audioCtxRef.current = null;
    }
    setMicActive(false);
  };

  const finishLecturette = async () => {
    stopAudioCapture();
    const elapsedSec = speakStartRef.current
      ? Math.max(15, Math.round((Date.now() - speakStartRef.current) / 1000))
      : 120;
    const res = await api.evaluateLecturette({
      topic: selectedCard?.topic || 'General SSB Topic',
      tier: selectedCard?.tier || 'Common',
      transcriptText: speechTranscript || prepNotes,
      durationSeconds: elapsedSec
    });
    setLecReport(res.evaluation);
    setLecPhase('report');
    onSessionSaved?.();
  };

  const etaMinutes =
    Number(calcSpeed) > 0 ? Math.round((Number(calcDist) / Number(calcSpeed)) * 60) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-widest">
            <Map className="w-4 h-4" /> Module 4 • GTO Command Tasks
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-1">Interactive GPE & Lecturette Studio</h1>
          <p className="text-sm text-slate-400">
            Draw tactical routes & measure distances on the GPE sand-model canvas, or run a 3m+3m timed Lecturette.
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-800 bg-slate-900/90 p-1">
          <button
            onClick={() => setStudioTab('gpe')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
              studioTab === 'gpe' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Interactive GPE Map
          </button>
          <button
            onClick={() => setStudioTab('lecturette')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
              studioTab === 'lecturette' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            3m + 3m Lecturette Studio
          </button>
        </div>
      </div>

      {/* ================= GPE STUDIO ================= */}
      {studioTab === 'gpe' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {content.gpeScenarios.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setScenarioId(s.id);
                    setRoutes([]);
                    setPins([]);
                    setRulerLine(null);
                    setGpeReport(null);
                  }}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    scenarioId === s.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {s.title}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono text-amber-300">
              Time: {scenario.timeNow} • Deadline: {scenario.deadline}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 glass-panel px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setTool('route')}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      tool === 'route' ? 'bg-emerald-600 text-white' : 'text-slate-300 bg-slate-800'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" /> Draw Route
                  </button>
                  <button
                    onClick={() => setTool('pin')}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      tool === 'pin' ? 'bg-violet-600 text-white' : 'text-slate-300 bg-slate-800'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" /> Priority Pin
                  </button>
                  <button
                    onClick={() => setTool('ruler')}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      tool === 'ruler' ? 'bg-sky-600 text-white' : 'text-slate-300 bg-slate-800'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5" /> Distance Ruler
                  </button>
                  {['#10b981', '#f43f5e', '#38bdf8', '#f59e0b'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setRouteColor(c)}
                      className={`w-5 h-5 rounded-full border-2 ${routeColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setRoutes((prev) => prev.slice(0, -1))}
                    className="flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Undo
                  </button>
                  <button
                    onClick={() => {
                      setRoutes([]);
                      setPins([]);
                      setRulerLine(null);
                    }}
                    className="flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                  >
                    <Eraser className="w-3.5 h-3.5" /> Clear
                  </button>
                </div>
              </div>

              <canvas
                ref={canvasRef}
                width={640}
                height={440}
                onMouseDown={handleCanvasDown}
                onMouseMove={handleCanvasMove}
                onMouseUp={handleCanvasUp}
                onMouseLeave={handleCanvasUp}
                className="w-full rounded-2xl border border-slate-700 cursor-crosshair bg-slate-950 shadow-2xl"
              />
              <p className="text-[11px] font-mono text-slate-400">
                Scale: {scenario.scaleText} • Routes: {routes.length} • Pins: {pins.length} • Tip: Drag with Distance Ruler to auto-fill km!
              </p>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">Tactical Narrative</h3>
                <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">{scenario.briefing}</p>
              </div>

              <div className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5" /> Time-Distance-Speed Check
                </h3>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400">Distance (km)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={calcDist}
                      onChange={(e) => setCalcDist(e.target.value)}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">Speed (km/h)</label>
                    <input
                      type="number"
                      value={calcSpeed}
                      onChange={(e) => setCalcSpeed(e.target.value)}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                    />
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 flex flex-col justify-center">
                    <span className="text-[10px] text-slate-400">Travel Time</span>
                    <span className="font-mono font-bold text-emerald-400">{etaMinutes} min</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">Your Written GPE Plan</h3>
                <textarea
                  rows={5}
                  value={planText}
                  onChange={(e) => setPlanText(e.target.value)}
                  placeholder="List Priority 1, 2, 3, sub-group splits, exact distances/speeds/ETAs, and regroup point..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
                <button
                  onClick={submitGpe}
                  disabled={gpeBusy}
                  className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/20"
                >
                  {gpeBusy ? 'Scoring Tactical Math & Priorities...' : 'Submit GPE Solution for GTO Scoring'}
                </button>
              </div>
            </div>
          </div>

          {gpeReport && (
            <div className="rounded-2xl border border-emerald-500/30 glass-panel p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                  <p className="text-xs text-slate-400">Threat Prioritization</p>
                  <p className="text-2xl font-black text-emerald-400">{gpeReport.prioritizationScore}/10</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                  <p className="text-xs text-slate-400">Speed/Distance Realism</p>
                  <p className="text-2xl font-black text-sky-400">{gpeReport.mathRealismScore}/10</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                  <p className="text-xs text-slate-400">Resource Allocation</p>
                  <p className="text-2xl font-black text-violet-400">{gpeReport.resourceScore}/10</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-1.5">
                  <p className="font-bold text-emerald-400 uppercase">Strengths & Gaps</p>
                  {gpeReport.strengths?.map((s, i) => <p key={i} className="text-slate-200">+ {s}</p>)}
                  {gpeReport.gaps?.map((g, i) => <p key={i} className="text-amber-300">! {g}</p>)}
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-1.5">
                  <p className="font-bold text-sky-400 uppercase">Reference GTO Solution Sequence</p>
                  {gpeReport.idealSequence?.map((seq, i) => <p key={i} className="text-slate-300">• {seq}</p>)}
                </div>
              </div>
              <OlqBadgeGrid olqScores={gpeReport.olqScores} olqList={content.olqList} />
            </div>
          )}
        </div>
      )}

      {/* ================= LECTURETTE STUDIO ================= */}
      {studioTab === 'lecturette' && (
        <div className="space-y-6">
          {lecPhase === 'draw' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-300">Pick 1 of the 4 randomly drawn SSB Lecturette cards:</p>
                <button
                  onClick={drawFourCards}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-emerald-500/40"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Re-draw 4 Cards
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {drawnCards.map((c, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setSelectedCard(c);
                      setLecTimer(180);
                      setLecPhase('prep');
                    }}
                    className="group text-left rounded-2xl border border-slate-800 glass-panel hover:border-emerald-500 hover:-translate-y-0.5 p-5 transition-all"
                  >
                    <span className="text-[11px] font-mono uppercase text-emerald-400">{c.tier}</span>
                    <h3 className="text-base font-bold text-white mt-1 group-hover:text-emerald-300 transition-colors">
                      {c.topic}
                    </h3>
                    <p className="text-xs text-slate-400 mt-2">Select card to begin 3:00 preparation →</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(lecPhase === 'prep' || lecPhase === 'speak') && selectedCard && (
            <div className="rounded-2xl border border-slate-800 glass-panel p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-mono text-emerald-400 uppercase">
                    {lecPhase === 'prep' ? 'PHASE 1: PREPARATION (3:00)' : 'PHASE 2: SPEAKING (3:00)'}
                  </span>
                  <h2 className="text-xl font-bold text-white mt-0.5">{selectedCard.topic}</h2>
                </div>
                <CountdownRing
                  seconds={lecTimer}
                  totalSeconds={180}
                  label={lecPhase === 'prep' ? 'PREP' : 'SPEAK'}
                  size={68}
                />
              </div>

              {lecPhase === 'prep' ? (
                <div className="space-y-3">
                  <textarea
                    rows={6}
                    value={prepNotes}
                    onChange={(e) => setPrepNotes(e.target.value)}
                    placeholder="Jot down your 3-minute structure: Hook/Definition -> 3 Core Pillars -> Indian Defense/Social Example -> Way Forward..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    onClick={startSpeakingPhase}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20"
                  >
                    Start 3-Minute Speech Now →
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
                    <div className={`p-3 rounded-full ${micActive ? 'bg-rose-500/20 text-rose-400 animate-pulse' : 'bg-slate-800 text-slate-400'}`}>
                      {micActive ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                    </div>
                    <div className="flex-1">
                      <p className="text-xs text-slate-300 font-semibold">
                        {micActive ? 'Live Microphone Spectrum & Transcription Active' : 'Mic unavailable — type or paste your spoken transcript below'}
                      </p>
                      <div className="flex items-end gap-1.5 h-8 mt-2">
                        {audioBars.map((h, i) => (
                          <div
                            key={i}
                            className="flex-1 rounded-full bg-gradient-to-t from-emerald-600 to-sky-400 transition-all duration-75"
                            style={{ height: `${micActive ? h : 12}%` }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <textarea
                    rows={6}
                    value={speechTranscript}
                    onChange={(e) => setSpeechTranscript(e.target.value)}
                    placeholder="Your spoken speech appears here automatically (or type your speech delivery)..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm text-white"
                  />
                  <button
                    onClick={finishLecturette}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white flex items-center gap-2 shadow-lg shadow-emerald-600/20"
                  >
                    <Sparkles className="w-4 h-4" /> Finish & Analyze WPM / Fillers / OLQs
                  </button>
                </div>
              )}
            </div>
          )}

          {lecPhase === 'report' && lecReport && (
            <div className="rounded-2xl border border-emerald-500/30 glass-panel p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-mono text-emerald-400 uppercase">{lecReport.tier}</span>
                  <h2 className="text-xl font-bold text-white">{lecReport.topic}</h2>
                </div>
                <button
                  onClick={drawFourCards}
                  className="rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  Draw New Cards
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                  <p className="text-xs text-slate-400">Speaking Pace</p>
                  <p className="text-2xl font-black text-emerald-400">{lecReport.metrics?.wpm} WPM</p>
                  <p className="text-[11px] text-slate-400">{lecReport.metrics?.paceVerdict}</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                  <p className="text-xs text-slate-400">Filler Words</p>
                  <p className="text-2xl font-black text-amber-400">{lecReport.metrics?.fillerCount}</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                  <p className="text-xs text-slate-400">Total Words</p>
                  <p className="text-2xl font-black text-sky-400">{lecReport.metrics?.wordCount}</p>
                </div>
              </div>
              <div className="space-y-1 text-xs text-slate-300">
                {lecReport.observations?.map((o, i) => <p key={i}>• {o}</p>)}
              </div>
              <OlqBadgeGrid olqScores={lecReport.olqScores} olqList={content.olqList} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
