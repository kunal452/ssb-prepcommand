import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  Lock,
  AlertTriangle,
  Play,
  CheckCircle2,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  EyeOff,
  Eye,
  LogOut,
  Plus,
  Trash2,
  BookOpen,
  X
} from 'lucide-react';
import HazyStimulus from './HazyStimulus.jsx';
import OlqBadgeGrid from './OlqBadgeGrid.jsx';
import { api, formatTimer } from '../lib/api.js';

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(528, ctx.currentTime + 0.28);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    setTimeout(() => ctx.close(), 450);
  } catch {
    // Audio playback blocked by browser autoplay policy
  }
}

export default function PsychSimulator({ content, quickLaunchRequest, onSessionSaved, onExit }) {
  const [testType, setTestType] = useState('wat'); // wat | tat | srt | sdt | oir
  const [drillMode, setDrillMode] = useState('quick'); // quick | full
  const [stage, setStage] = useState('setup'); // setup | running | evaluating | report

  // TAT state
  const [tatIndex, setTatIndex] = useState(0);
  const [tatPhase, setTatPhase] = useState('view'); // view (30s) | write (240s)
  const [tatSlides, setTatSlides] = useState([]);
  const [characterMarkers, setCharacterMarkers] = useState({}); // { slideIdx: [{ age, sex, mood }] }
  const [newCharAge, setNewCharAge] = useState('22');
  const [newCharSex, setNewCharSex] = useState('M');
  const [newCharMood, setNewCharMood] = useState('+');

  // WAT state
  const [watIndex, setWatIndex] = useState(0);
  const [watWords, setWatWords] = useState([]);
  const [penPaperMode, setPenPaperMode] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [chimeFlash, setChimeFlash] = useState(false);
  const [watTimings, setWatTimings] = useState({}); // { idx: elapsedSec }

  // SRT state
  const [srtItems, setSrtItems] = useState([]);
  const [srtPage, setSrtPage] = useState(0);

  // OIR state
  const [oirIndex, setOirIndex] = useState(0);
  const [oirAnswers, setOirAnswers] = useState({});

  // Shared responses & timer
  const [responses, setResponses] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [totalTime, setTotalTime] = useState(15);
  const [pasteWarning, setPasteWarning] = useState('');
  const [report, setReport] = useState(null);
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false);
  const [error, setError] = useState('');

  const responsesRef = useRef(responses);
  responsesRef.current = responses;
  const wordStartRef = useRef(Date.now());

  const blockPaste = (e) => {
    e.preventDefault();
    setPasteWarning('Paste / Drop blocked: SSB Psych tests enforce original spontaneous typing.');
    setTimeout(() => setPasteWarning(''), 3500);
  };

  const blockShortcutPaste = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      setPasteWarning('Ctrl+V disabled during locked Psych Simulator.');
      setTimeout(() => setPasteWarning(''), 3500);
    }
  };

  const startTest = (forcedType = null) => {
    const activeType = forcedType || testType;
    if (forcedType) setTestType(forcedType);
    setError('');
    setReport(null);
    setReviewDrawerOpen(false);
    setResponses({});
    setCharacterMarkers({});
    setWatTimings({});
    setOirAnswers({});

    if (activeType === 'tat') {
      const slides =
        drillMode === 'quick'
          ? [...content.tatSlides.slice(0, 2), content.tatSlides[11]]
          : content.tatSlides;
      setTatSlides(slides);
      setTatIndex(0);
      setTatPhase('view');
      setTimeLeft(30);
      setTotalTime(30);
    } else if (activeType === 'wat') {
      const words = drillMode === 'quick' ? content.watWords.slice(0, 10) : content.watWords;
      setWatWords(words);
      setWatIndex(0);
      setTimeLeft(15);
      setTotalTime(15);
      wordStartRef.current = Date.now();
    } else if (activeType === 'srt') {
      const srts = drillMode === 'quick' ? content.srtSituations.slice(0, 10) : content.srtSituations;
      setSrtItems(srts);
      setSrtPage(0);
      const t = drillMode === 'quick' ? 300 : 1800;
      setTimeLeft(t);
      setTotalTime(t);
    } else if (activeType === 'sdt') {
      setTimeLeft(900);
      setTotalTime(900);
    } else if (activeType === 'oir') {
      setOirIndex(0);
      setTimeLeft(240);
      setTotalTime(240);
    }
    setStage('running');
  };

  useEffect(() => {
    if (quickLaunchRequest?.testType) {
      startTest(quickLaunchRequest.testType);
    }
  }, [quickLaunchRequest]);

  const recordWatTiming = (idx) => {
    const elapsed = Math.min(15, Math.max(1, Number(((Date.now() - wordStartRef.current) / 1000).toFixed(1))));
    setWatTimings((prev) => ({ ...prev, [idx]: elapsed }));
    wordStartRef.current = Date.now();
  };

  const triggerAdvanceChime = () => {
    setChimeFlash(true);
    setTimeout(() => setChimeFlash(false), 450);
    if (chimeEnabled) playChime();
  };

  const submitOir = async () => {
    setStage('evaluating');
    const qs = content.oirQuestions || [];
    let correct = 0;
    qs.forEach((q, idx) => {
      if (oirAnswers[idx] === q.answerIndex) correct += 1;
    });
    try {
      const res = await api.evaluateOir({ total: qs.length, correct });
      setReport({
        engine: 'oir-scoring-engine',
        isOir: true,
        correct,
        total: qs.length,
        accuracy: res.accuracy,
        questions: qs,
        answers: oirAnswers
      });
      setStage('report');
      onSessionSaved?.();
    } catch (err) {
      setError(err.message);
      setStage('running');
    }
  };

  const submitForEvaluation = async (overrideResponses = null) => {
    if (testType === 'oir') {
      return submitOir();
    }

    const respMap = overrideResponses || responsesRef.current;
    setStage('evaluating');
    setError('');

    let items = [];
    if (testType === 'tat') {
      items = tatSlides.map((s, idx) => ({
        prompt: `${s.title} (${s.hint})`,
        response: respMap[idx] || '',
        markers: characterMarkers[idx] || []
      }));
    } else if (testType === 'wat') {
      items = watWords.map((w, idx) => ({
        prompt: w,
        response: penPaperMode && !respMap[idx] ? '[Pen-and-Paper Drill]' : respMap[idx] || ''
      }));
    } else if (testType === 'srt') {
      items = srtItems.map((s, idx) => ({
        prompt: s.text,
        response: respMap[idx] || ''
      }));
    } else {
      items = content.sdtPrompts.map((p, idx) => ({
        prompt: `${p.label}: ${p.prompt}`,
        response: respMap[idx] || ''
      }));
    }

    const timingVals = Object.values(watTimings);
    const avgWatResponseSec =
      testType === 'wat' && timingVals.length
        ? Number((timingVals.reduce((a, b) => a + b, 0) / timingVals.length).toFixed(1))
        : null;

    try {
      const res = await api.evaluatePsych({ testType, items, avgWatResponseSec });
      setReport({ ...res.evaluation, submittedItems: items, avgWatResponseSec });
      setStage('report');
      setReviewDrawerOpen(true);
      onSessionSaved?.();
    } catch (err) {
      setError(err.message);
      setStage('running');
    }
  };

  // Hard-locked timer loop
  useEffect(() => {
    if (stage !== 'running') return undefined;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev > 1) return prev - 1;

        if (testType === 'tat') {
          if (tatPhase === 'view') {
            triggerAdvanceChime();
            setTatPhase('write');
            setTotalTime(240);
            return 240;
          }
          if (tatIndex + 1 < tatSlides.length) {
            triggerAdvanceChime();
            setTatIndex((i) => i + 1);
            setTatPhase('view');
            setTotalTime(30);
            return 30;
          }
          submitForEvaluation();
          return 0;
        }

        if (testType === 'wat') {
          recordWatTiming(watIndex);
          triggerAdvanceChime();
          if (watIndex + 1 < watWords.length) {
            setWatIndex((i) => i + 1);
            setTotalTime(15);
            return 15;
          }
          submitForEvaluation();
          return 0;
        }

        if (testType === 'oir') {
          submitOir();
          return 0;
        }

        submitForEvaluation();
        return 0;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [stage, testType, tatPhase, tatIndex, tatSlides.length, watIndex, watWords.length]);

  const addCharacterMarker = () => {
    const list = characterMarkers[tatIndex] || [];
    setCharacterMarkers((prev) => ({
      ...prev,
      [tatIndex]: [...list, { age: newCharAge || '22', sex: newCharSex, mood: newCharMood }]
    }));
  };

  const removeCharacterMarker = (markerIdx) => {
    const list = characterMarkers[tatIndex] || [];
    setCharacterMarkers((prev) => ({
      ...prev,
      [tatIndex]: list.filter((_, i) => i !== markerIdx)
    }));
  };

  const activeSlide = tatSlides[tatIndex];
  const srtSlice = srtItems.slice(srtPage * 5, srtPage * 5 + 5);
  const oirList = content.oirQuestions || [];
  const activeOir = oirList[oirIndex];

  const counterLabel =
    testType === 'wat'
      ? `Word ${watIndex + 1} / ${watWords.length}`
      : testType === 'tat'
      ? `Slide ${tatIndex + 1} / ${tatSlides.length}`
      : testType === 'oir'
      ? `Question ${oirIndex + 1} / ${oirList.length}`
      : testType === 'srt'
      ? `Situations ${srtItems.length}`
      : 'SDT 5 Paragraphs';

  const shrinkPct = Math.max(0, Math.min(100, (timeLeft / Math.max(1, totalTime)) * 100));

  const getSamplePositiveResponse = (promptText) => {
    const wordKey = (promptText || '').trim().toUpperCase();
    if (content.sampleWatResponses?.[wordKey]) {
      return content.sampleWatResponses[wordKey];
    }
    if (testType === 'wat') {
      return `Positive OLQ framing for "${wordKey}": anchor the concept in purposeful action, teamwork, or objective growth.`;
    }
    if (testType === 'tat') {
      return 'Sample Hero Structure: Identify a realistic protagonist, spot the root challenge, mobilize people/resources step-by-step, and conclude with a verifiable positive outcome.';
    }
    return 'Sample Positive Action: Assess safety first, organize available peers/resources, communicate clearly, and execute through completion.';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      {stage !== 'running' && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-lime-400 text-xs font-semibold uppercase tracking-widest">
              <Brain className="w-4 h-4" /> Stage 1 & 2 • Psych & OIR Simulator
            </div>
            <h1 className="text-2xl font-extrabold text-white mt-1">Interactive Test Simulator</h1>
            <p className="text-sm text-slate-400">
              Practice WAT (with Pen & Paper chime mode), TAT (30s hazy view + 4m lined paper & character markers), SRT, SDT, and OIR.
            </p>
          </div>
        </div>
      )}

      {/* TOP TEST BAR (During Active Simulation) */}
      {stage === 'running' && (
        <div className="rounded-2xl border border-slate-800 glass-panel overflow-hidden">
          <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-lg bg-lime-700/20 border border-lime-600/40 text-xs font-mono font-bold text-lime-400 uppercase">
                {testType}
              </span>
              <span className="font-mono text-sm font-bold text-white">{counterLabel}</span>
              {testType === 'tat' && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    tatPhase === 'view' ? 'bg-amber-500/20 text-amber-400' : 'bg-lime-600/20 text-lime-400'
                  }`}
                >
                  {tatPhase === 'view' ? '30s Picture View' : '4:00 Story Write'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-1.5 font-mono text-base font-extrabold ${
                  timeLeft <= 5
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-400 animate-pulse'
                    : 'border-amber-500/50 bg-amber-500/15 text-amber-400'
                }`}
              >
                {formatTimer(timeLeft)}
              </div>

              <button
                onClick={() => submitForEvaluation()}
                className="rounded-xl bg-lime-700 hover:bg-lime-600 px-3.5 py-2 text-xs font-bold text-white"
              >
                Submit Now
              </button>

              <button
                onClick={() => {
                  setStage('setup');
                  onExit?.();
                }}
                className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:border-rose-500/50 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-rose-300"
              >
                <LogOut className="w-3.5 h-3.5" /> Exit Simulation
              </button>
            </div>
          </div>

          {/* Visual Shrinking Progress Bar */}
          <div className="h-2 w-full bg-slate-950">
            <div
              className={`h-full transition-all duration-1000 ease-linear ${
                shrinkPct <= 25 ? 'bg-rose-500' : 'bg-amber-500'
              }`}
              style={{ width: `${shrinkPct}%` }}
            />
          </div>
        </div>
      )}

      {pasteWarning && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          {pasteWarning}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* SETUP VIEW */}
      {stage === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                id: 'wat',
                title: 'WAT (Word Association Test)',
                timing: '15s Auto-Advance • Pen & Paper Chime Option',
                desc: 'Bold centered trigger words with live shrinking bar, typing mode or pen-and-paper audio chime.'
              },
              {
                id: 'tat',
                title: 'TAT / PPDT Story Mode',
                timing: '30s Hazy Slide + 4:00 Lined Paper',
                desc: 'Hazy monochrome scene + Character Marker (Age, Sex, Mood +, -, 0) and lined-paper editor.'
              },
              {
                id: 'oir',
                title: 'OIR (Verbal & Non-Verbal)',
                timing: '4:00 Speed Reasoning • Accuracy %',
                desc: 'Officer Intelligence Rating drills measuring logical accuracy and speed for Stage 1 Screening.'
              },
              {
                id: 'srt',
                title: 'SRT (Situation Reaction Test)',
                timing: '30:00 Total Locked Timer • 60 Situations',
                desc: 'Real-life pressure and ethical dilemmas with quick question grid navigation.'
              },
              {
                id: 'sdt',
                title: 'SDT (Self-Description Test)',
                timing: '15:00 Locked Timer • 5 Paragraphs',
                desc: 'Parents, Teachers, Friends, Self & Weaknesses—fed into Module 5 semantic consistency.'
              }
            ].map((card) => (
              <button
                key={card.id}
                onClick={() => setTestType(card.id)}
                className={`text-left rounded-2xl border p-5 transition-all ${
                  testType === card.id
                    ? 'border-lime-600 bg-lime-700/10 shadow-lg'
                    : 'border-slate-800 glass-panel hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-white">{card.title}</span>
                  <Lock className={`w-4 h-4 ${testType === card.id ? 'text-lime-400' : 'text-slate-500'}`} />
                </div>
                <p className="text-xs font-mono text-amber-400 mt-1.5">{card.timing}</p>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{card.desc}</p>
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-800 glass-panel p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Simulation Setup</h2>
              {testType !== 'sdt' && testType !== 'oir' && (
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Session Length
                  </label>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => setDrillMode('quick')}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                        drillMode === 'quick'
                          ? 'border-lime-600 bg-lime-700/20 text-lime-300'
                          : 'border-slate-700 bg-slate-950 text-slate-400'
                      }`}
                    >
                      Quick Practice Drill
                      <span className="block text-[10px] font-normal opacity-80">
                        {testType === 'tat' ? '3 slides' : testType === 'wat' ? '10 words' : '10 situations (5m)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrillMode('full')}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                        drillMode === 'full'
                          ? 'border-lime-600 bg-lime-700/20 text-lime-300'
                          : 'border-slate-700 bg-slate-950 text-slate-400'
                      }`}
                    >
                      Full SSB Battery
                      <span className="block text-[10px] font-normal opacity-80">
                        {testType === 'tat' ? '11 + 1 blank' : testType === 'wat' ? '60 words (15m)' : '60 situations (30m)'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <ul className="space-y-2 text-xs text-slate-300 bg-slate-950/75 rounded-xl p-3.5 border border-slate-800">
                <li>• Top Test Bar shrinks live with exact seconds remaining.</li>
                <li>• WAT includes Pen-and-Paper mode with a 15s audio/visual chime.</li>
                <li>• TAT includes Lined-Paper editor & Character Marker (+, -, 0).</li>
                <li>• Post-Test Review Drawer pairs your answers with OLQ tips & sample positives.</li>
              </ul>
            </div>

            <button
              onClick={() => startTest()}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-lime-700 hover:bg-lime-600 py-3 font-bold text-white shadow-lg transition hover:-translate-y-0.5"
            >
              <Play className="w-4 h-4" /> Start {testType.toUpperCase()} Simulation
            </button>
          </div>
        </div>
      )}

      {/* WAT MODE */}
      {stage === 'running' && testType === 'wat' && (
        <div
          className={`max-w-2xl mx-auto rounded-3xl border glass-panel p-6 sm:p-8 text-center space-y-6 transition-all ${
            chimeFlash ? 'border-amber-400 ring-4 ring-amber-400/25' : 'border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setPenPaperMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition ${
                penPaperMode
                  ? 'border-amber-500 bg-amber-500/15 text-amber-400'
                  : 'border-slate-700 bg-slate-950 text-slate-300'
              }`}
            >
              {penPaperMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {penPaperMode ? 'Show Text Input' : 'Pen & Paper Mode'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !chimeEnabled;
                setChimeEnabled(next);
                if (next) playChime();
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition ${
                chimeEnabled
                  ? 'border-lime-600 bg-lime-700/15 text-lime-400'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              {chimeEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              15s Chime {chimeEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="py-12 sm:py-14 rounded-2xl border border-slate-800 bg-slate-950/90 shadow-inner">
            <p className="text-4xl sm:text-6xl font-black tracking-widest text-white uppercase">
              {watWords[watIndex]}
            </p>
          </div>

          {penPaperMode ? (
            <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
              Pen-and-Paper Mode active: write your sentence on your physical notebook. A chime & flash trigger automatically every 15 seconds.
            </div>
          ) : (
            <input
              autoFocus
              type="text"
              value={responses[watIndex] || ''}
              onChange={(e) => setResponses((prev) => ({ ...prev, [watIndex]: e.target.value }))}
              onPaste={blockPaste}
              onDrop={blockPaste}
              onKeyDown={(e) => {
                blockShortcutPaste(e);
                if (e.key === 'Enter') {
                  recordWatTiming(watIndex);
                  triggerAdvanceChime();
                  if (watIndex + 1 < watWords.length) {
                    setWatIndex((i) => i + 1);
                    setTimeLeft(15);
                    setTotalTime(15);
                  } else {
                    submitForEvaluation();
                  }
                }
              }}
              placeholder="Type spontaneous sentence & press Enter..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3.5 text-center text-base text-white focus:border-lime-500 focus:outline-none"
            />
          )}

          <div className="flex justify-between items-center text-xs text-slate-400">
            <span>Tip: Aim for crisp 5–9 word factual thoughts.</span>
            <button
              onClick={() => {
                recordWatTiming(watIndex);
                triggerAdvanceChime();
                if (watIndex + 1 < watWords.length) {
                  setWatIndex((i) => i + 1);
                  setTimeLeft(15);
                  setTotalTime(15);
                } else {
                  submitForEvaluation();
                }
              }}
              className="rounded-lg bg-lime-700 hover:bg-lime-600 px-3.5 py-1.5 text-white font-semibold"
            >
              {watIndex + 1 < watWords.length ? 'Next Word →' : 'Finish WAT'}
            </button>
          </div>
        </div>
      )}

      {/* TAT / PPDT MODE */}
      {stage === 'running' && testType === 'tat' && activeSlide && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <HazyStimulus
              scene={activeSlide.scene}
              title={activeSlide.title}
              hint={activeSlide.hint}
              isBlank={activeSlide.scene === 'blank'}
              showHint={tatPhase === 'write'}
            />

            {tatPhase === 'view' && (
              <button
                onClick={() => {
                  setTatPhase('write');
                  setTimeLeft(240);
                  setTotalTime(240);
                }}
                className="text-xs text-lime-400 hover:underline font-semibold"
              >
                Skip 30s observation early & start writing →
              </button>
            )}

            {/* Character Marker Widget */}
            <div className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Character Marker Box (Age • Sex • Mood)
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  {(characterMarkers[tatIndex] || []).length} marked
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-xs">
                <input
                  type="number"
                  min="5"
                  max="90"
                  value={newCharAge}
                  onChange={(e) => setNewCharAge(e.target.value)}
                  placeholder="Age"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white font-mono"
                />
                <select
                  value={newCharSex}
                  onChange={(e) => setNewCharSex(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-semibold"
                >
                  <option value="M">M</option>
                  <option value="F">F</option>
                  <option value="O">O</option>
                </select>
                <select
                  value={newCharMood}
                  onChange={(e) => setNewCharMood(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono font-bold"
                >
                  <option value="+">+ (Pos)</option>
                  <option value="0">0 (Neu)</option>
                  <option value="-">- (Neg)</option>
                </select>
                <button
                  type="button"
                  onClick={addCharacterMarker}
                  className="rounded-lg bg-lime-700 hover:bg-lime-600 text-white font-bold flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {(characterMarkers[tatIndex] || []).map((c, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-lime-600/40 bg-lime-700/15 px-2.5 py-1 text-xs font-mono text-lime-300"
                  >
                    #{idx + 1}: {c.age}y {c.sex} ({c.mood})
                    <button
                      type="button"
                      onClick={() => removeCharacterMarker(idx)}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Lined-Paper Story Area */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 glass-panel p-5 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-white">Lined Story Sheet (4:00 Writing Phase)</h3>
              <span className="text-xs font-mono text-lime-400">
                {(responses[tatIndex] || '').trim().split(/\s+/).filter(Boolean).length} words
              </span>
            </div>
            <textarea
              disabled={tatPhase === 'view'}
              value={responses[tatIndex] || ''}
              onChange={(e) => setResponses((prev) => ({ ...prev, [tatIndex]: e.target.value }))}
              onPaste={blockPaste}
              onDrop={blockPaste}
              onKeyDown={blockShortcutPaste}
              placeholder={
                tatPhase === 'view'
                  ? 'Observation lock active (30s) — note characters, age, sex, mood & setting first...'
                  : 'Write in past tense: 1) What led to the scene, 2) What is happening now, 3) Concrete hero actions, 4) Realistic outcome.'
              }
              className="lined-paper flex-1 min-h-80 w-full rounded-xl border border-slate-700 px-4 text-sm focus:border-lime-500 focus:outline-none disabled:opacity-50"
            />
            <div className="flex justify-end mt-4">
              {tatIndex + 1 < tatSlides.length ? (
                <button
                  onClick={() => {
                    setTatIndex((i) => i + 1);
                    setTatPhase('view');
                    setTimeLeft(30);
                    setTotalTime(30);
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  Next Slide <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => submitForEvaluation()}
                  className="flex items-center gap-1.5 rounded-xl bg-lime-700 hover:bg-lime-600 px-4 py-2 text-xs font-bold text-white"
                >
                  Submit TAT Battery <CheckCircle2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* OIR MODE */}
      {stage === 'running' && testType === 'oir' && activeOir && (
        <div className="max-w-2xl mx-auto rounded-2xl border border-slate-800 glass-panel p-6 space-y-5">
          <span className="text-xs font-mono uppercase text-amber-400">{activeOir.category}</span>
          <h3 className="text-lg font-bold text-white">{activeOir.question}</h3>
          <div className="space-y-2.5">
            {activeOir.options.map((opt, idx) => (
              <button
                key={idx}
                onClick={() => setOirAnswers((prev) => ({ ...prev, [oirIndex]: idx }))}
                className={`w-full text-left rounded-xl border px-4 py-3 text-sm font-medium transition ${
                  oirAnswers[oirIndex] === idx
                    ? 'border-lime-600 bg-lime-700/20 text-white'
                    : 'border-slate-700 bg-slate-950/75 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span className="font-mono text-lime-400 mr-2">{String.fromCharCode(65 + idx)}.</span>
                {opt}
              </button>
            ))}
          </div>
          <div className="flex justify-between pt-2">
            <button
              disabled={oirIndex === 0}
              onClick={() => setOirIndex((i) => i - 1)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 disabled:opacity-40"
            >
              Previous
            </button>
            {oirIndex + 1 < oirList.length ? (
              <button
                onClick={() => setOirIndex((i) => i + 1)}
                className="rounded-xl bg-lime-700 hover:bg-lime-600 px-4 py-2 text-xs font-bold text-white"
              >
                Next Question →
              </button>
            ) : (
              <button
                onClick={submitOir}
                className="rounded-xl bg-lime-700 hover:bg-lime-600 px-4 py-2 text-xs font-bold text-white"
              >
                Finish OIR Drill
              </button>
            )}
          </div>
        </div>
      )}

      {/* SRT MODE */}
      {stage === 'running' && testType === 'srt' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {srtItems.map((s, idx) => {
                const answered = Boolean((responses[idx] || '').trim());
                const inPage = Math.floor(idx / 5) === srtPage;
                return (
                  <button
                    key={s.id}
                    onClick={() => setSrtPage(Math.floor(idx / 5))}
                    className={`w-7 h-7 rounded-lg font-mono text-[11px] font-bold border transition ${
                      answered
                        ? 'border-lime-600/60 bg-lime-700/25 text-lime-300'
                        : 'border-slate-700 bg-slate-950 text-slate-400'
                    } ${inPage ? 'ring-2 ring-amber-400/70' : ''}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                disabled={srtPage === 0}
                onClick={() => setSrtPage((p) => p - 1)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40"
              >
                Prev 5
              </button>
              <button
                disabled={(srtPage + 1) * 5 >= srtItems.length}
                onClick={() => setSrtPage((p) => p + 1)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40"
              >
                Next 5
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {srtSlice.map((sit, offset) => {
              const globalIdx = srtPage * 5 + offset;
              return (
                <div key={sit.id} className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-2">
                  <p className="text-sm font-medium text-slate-100">
                    <span className="font-mono text-lime-400 mr-2">Q{globalIdx + 1}.</span>
                    {sit.text}
                  </p>
                  <input
                    type="text"
                    value={responses[globalIdx] || ''}
                    onChange={(e) => setResponses((prev) => ({ ...prev, [globalIdx]: e.target.value }))}
                    onPaste={blockPaste}
                    onDrop={blockPaste}
                    onKeyDown={blockShortcutPaste}
                    placeholder="Write your immediate, practical action reaction..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-lime-500 focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SDT MODE */}
      {stage === 'running' && testType === 'sdt' && (
        <div className="space-y-4">
          {content.sdtPrompts.map((p, idx) => (
            <div key={p.id} className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-lime-400">{p.label}</h3>
                <span className="text-xs font-mono text-slate-500">Paragraph {idx + 1}/5</span>
              </div>
              <p className="text-xs text-slate-400">{p.prompt}</p>
              <textarea
                rows={3}
                value={responses[idx] || ''}
                onChange={(e) => setResponses((prev) => ({ ...prev, [idx]: e.target.value }))}
                onPaste={blockPaste}
                onDrop={blockPaste}
                onKeyDown={blockShortcutPaste}
                placeholder="Write candidly and specifically..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-lime-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      )}

      {stage === 'evaluating' && (
        <div className="rounded-2xl border border-slate-800 glass-panel p-12 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-lime-400 mx-auto animate-pulse" />
          <p className="text-lg font-semibold text-white">Evaluating Responses & Mapping OLQs...</p>
        </div>
      )}

      {/* OIR REPORT */}
      {stage === 'report' && report?.isOir && (
        <div className="rounded-2xl border border-lime-600/40 glass-panel p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-mono uppercase text-lime-400">Stage 1 OIR Result</span>
              <h2 className="text-2xl font-extrabold text-white">
                {report.correct} / {report.total} Correct ({report.accuracy}%)
              </h2>
            </div>
            <button
              onClick={() => setStage('setup')}
              className="flex items-center gap-1.5 rounded-xl bg-lime-700 hover:bg-lime-600 px-4 py-2 text-xs font-bold text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" /> New Drill
            </button>
          </div>
          <div className="space-y-3">
            {report.questions.map((q, idx) => {
              const userAns = report.answers[idx];
              const isOk = userAns === q.answerIndex;
              return (
                <div key={q.id} className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span className="text-white">Q{idx + 1}. {q.question}</span>
                    <span className={isOk ? 'text-lime-400' : 'text-rose-400'}>
                      {isOk ? 'Correct' : `Ans: ${q.options[q.answerIndex]}`}
                    </span>
                  </div>
                  <p className="text-slate-400">{q.explanation}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PSYCH REPORT + POST-TEST REVIEW DRAWER */}
      {stage === 'report' && report && !report.isOir && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-lime-600/40 glass-panel p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-mono uppercase text-lime-400">
                  Psychologist Dossier • Engine: {report.engine}
                </span>
                <h2 className="text-xl font-bold text-white mt-0.5">
                  {testType.toUpperCase()} Psychological Assessment
                  {report.avgWatResponseSec ? ` • Avg ${report.avgWatResponseSec}s/word` : ''}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setReviewDrawerOpen(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-lime-700 hover:bg-lime-600 px-4 py-2 text-xs font-bold text-white"
                >
                  <BookOpen className="w-3.5 h-3.5" /> Open Post-Test Review Drawer
                </button>
                <button
                  onClick={() => setStage('setup')}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> New Psych Test
                </button>
              </div>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">{report.summary}</p>
          </div>

          <div className="rounded-2xl border border-slate-800 glass-panel p-6 space-y-4">
            <h3 className="text-base font-bold text-white">Projected 15 OLQ Profile</h3>
            <OlqBadgeGrid olqScores={report.olqScores} olqList={content.olqList} />
          </div>

          {/* Side-by-Side Post-Test Review Drawer */}
          {reviewDrawerOpen && (
            <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex justify-end">
              <div className="w-full max-w-3xl h-full bg-slate-900 border-l border-slate-800 flex flex-col shadow-2xl">
                <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-mono uppercase text-lime-400">
                      Side-by-Side OLQ Debrief
                    </span>
                    <h3 className="text-lg font-bold text-white">
                      Post-Test Review Drawer ({testType.toUpperCase()})
                    </h3>
                  </div>
                  <button
                    onClick={() => setReviewDrawerOpen(false)}
                    className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {(report.submittedItems || []).map((item, idx) => {
                    const fb = report.itemFeedback?.[idx];
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-amber-400">
                            #{idx + 1} • {item.prompt}
                          </span>
                          {fb?.highlight && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-lime-700/20 text-lime-300 font-semibold">
                              {fb.highlight}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-1">
                            <p className="font-mono uppercase text-[10px] text-slate-400">Your Response</p>
                            <p className="text-slate-100 leading-relaxed">
                              {item.response || '(No response recorded)'}
                            </p>
                            {item.markers?.length > 0 && (
                              <p className="text-[11px] font-mono text-lime-400 pt-1">
                                Characters: {item.markers.map((m) => `${m.age}${m.sex}(${m.mood})`).join(', ')}
                              </p>
                            )}
                          </div>

                          <div className="rounded-xl border border-lime-600/30 bg-lime-700/10 p-3 space-y-1.5">
                            <p className="font-mono uppercase text-[10px] text-lime-400">
                              OLQ Tip & Sample Positive Response
                            </p>
                            <p className="text-slate-200">{fb?.critique}</p>
                            <p className="text-lime-300 font-medium">
                              Sample: {getSamplePositiveResponse(item.prompt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
