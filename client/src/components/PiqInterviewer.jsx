import React, { useEffect, useState } from 'react';
import {
  UserCheck,
  Save,
  Play,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  FileText,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import OlqBadgeGrid from './OlqBadgeGrid.jsx';
import { api, formatTimer } from '../lib/api.js';
import { speakPersona, stopSpeaking, unlockAudio } from '../lib/voiceEngine.js';

const PIQ_TABS = [
  {
    id: 'personal',
    label: 'Personal',
    fields: [
      ['fullName', 'Full Name'],
      ['chestNo', 'Chest Number'],
      ['age', 'Age'],
      ['hometown', 'Hometown & State'],
      ['preferredEntry', 'Preferred Entry & Service'],
      ['fatherOccupation', 'Father’s Occupation'],
      ['motherOccupation', 'Mother’s Occupation'],
      ['siblings', 'Siblings']
    ]
  },
  {
    id: 'academics',
    label: 'Academics',
    fields: [
      ['tenthPercent', '10th % / Board'],
      ['twelfthPercent', '12th % / Stream'],
      ['graduationDegree', 'Graduation Degree / Branch'],
      ['graduationScore', 'Grad CGPA / Academic Dips (if any)'],
      ['gapYears', 'Gap Years / Attempts']
    ]
  },
  {
    id: 'activities',
    label: 'Projects & OLQs',
    fields: [
      ['nccOrSports', 'NCC / Sports / Positions of Responsibility'],
      ['hobbies', 'Hobbies & Extra-Curriculars'],
      ['engineeringProject', 'Final-Year / Technical Project'],
      ['achievements', 'Key Achievements'],
      ['weakness', 'Honest Self-Identified Weakness']
    ]
  }
];

export default function PiqInterviewer({ content, piq, onPiqSaved, onSessionSaved }) {
  const [form, setForm] = useState(piq || {});
  const [piqTab, setPiqTab] = useState('personal');
  const [savedNotice, setSavedNotice] = useState('');
  const [interviewStarted, setInterviewStarted] = useState(false);
  const [history, setHistory] = useState([]);
  const [probeNote, setProbeNote] = useState('');
  const [focusArea, setFocusArea] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [ttsOn, setTtsOn] = useState(true);
  const [micOn, setMicOn] = useState(false);
  const [isFinal, setIsFinal] = useState(false);
  const [report, setReport] = useState(null);
  const [answerElapsed, setAnswerElapsed] = useState(0);

  useEffect(() => {
    if (!interviewStarted || isFinal) return undefined;
    const id = setInterval(() => setAnswerElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [interviewStarted, isFinal]);

  const allKeys = PIQ_TABS.flatMap((t) => t.fields.map(([k]) => k));
  const filledCount = allKeys.filter((k) => Boolean((form[k] || '').trim())).length;
  const completeness = Math.round((filledCount / allKeys.length) * 100);
  const hasDipTrigger = /drop|backlog|low|7\.|6\./i.test(form.graduationScore || '');

  const handleSavePiq = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.savePiq(form);
      onPiqSaved?.(res.piq);
      setSavedNotice('PIQ saved & synced into Interviewing Officer prompt context.');
      setTimeout(() => setSavedNotice(''), 3500);
    } finally {
      setBusy(false);
    }
  };

  const speakIo = (text) => {
    if (!ttsOn) return;
    speakPersona('io', text);
  };

  const startInterview = async () => {
    unlockAudio('Interviewing Officer ready.');
    setBusy(true);
    setReport(null);
    setIsFinal(false);
    setAnswerElapsed(0);
    try {
      await api.savePiq(form);
      onPiqSaved?.(form);
      const turn = await api.interviewTurn({ history: [], candidateAnswer: '' });
      setHistory([{ role: 'io', text: turn.question }]);
      setFocusArea(turn.focusArea);
      setProbeNote(turn.probeNote);
      setInterviewStarted(true);
      speakIo(turn.question);
    } finally {
      setBusy(false);
    }
  };

  const sendAnswer = async (e) => {
    e?.preventDefault();
    if (!answer.trim() || busy) return;
    const nextHist = [...history, { role: 'candidate', text: answer.trim() }];
    setHistory(nextHist);
    const sent = answer.trim();
    setAnswer('');
    setBusy(true);
    setAnswerElapsed(0);
    try {
      const turn = await api.interviewTurn({ history: nextHist, candidateAnswer: sent });
      setHistory((prev) => [...prev, { role: 'io', text: turn.question }]);
      setFocusArea(turn.focusArea);
      setProbeNote(turn.probeNote);
      setIsFinal(Boolean(turn.isFinal));
      speakIo(turn.question);
    } finally {
      setBusy(false);
    }
  };

  const finishInterview = async () => {
    setBusy(true);
    try {
      const res = await api.evaluateInterview({ history });
      setReport(res.evaluation);
      onSessionSaved?.();
    } finally {
      setBusy(false);
    }
  };

  const dictateAnswer = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.onresult = (e) => {
      const txt = e.results[0]?.[0]?.transcript || '';
      if (txt) setAnswer((prev) => `${prev} ${txt}`.trim());
    };
    rec.onend = () => setMicOn(false);
    setMicOn(true);
    rec.start();
  };

  const activeTabDef = PIQ_TABS.find((t) => t.id === piqTab) || PIQ_TABS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-widest">
            <UserCheck className="w-4 h-4" /> Module 3 • Personal Interview (IO)
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-1">PIQ-Grounded AI Interviewer</h1>
          <p className="text-sm text-slate-400">
            Your exact PIQ JSON is injected into the Interviewing Officer’s prompt to cross-examine dips, projects, and hometown depth.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Tabbed Digital PIQ Form */}
        <form
          onSubmit={handleSavePiq}
          className="lg:col-span-5 rounded-2xl border border-slate-800 glass-panel p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="font-bold text-white flex items-center gap-2 text-sm">
                <FileText className="w-4 h-4 text-emerald-400" /> Digital PIQ Dossier
              </h2>
              <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                Completeness: <strong className="text-emerald-400">{completeness}%</strong>
              </p>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-emerald-300"
            >
              <Save className="w-3.5 h-3.5" /> Save PIQ
            </button>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${completeness}%` }} />
          </div>

          <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-1 gap-1">
            {PIQ_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPiqTab(tab.id)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  piqTab === tab.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hasDipTrigger && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              IO Probe Trigger Detected: Academic dip noted in Grad CGPA—prepare an honest, non-defensive reason.
            </div>
          )}

          {savedNotice && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {savedNotice}
            </div>
          )}

          <div className="space-y-3">
            {activeTabDef.fields.map(([key, label]) => (
              <div key={key}>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">{label}</label>
                <input
                  value={form[key] || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </form>

        {/* AI Interviewer Panel */}
        <div className="lg:col-span-7 space-y-4">
          {!interviewStarted ? (
            <div className="rounded-3xl border border-slate-800 glass-panel p-10 text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <Sparkles className="w-8 h-8 text-emerald-400" />
              </div>
              <h2 className="text-xl font-bold text-white">Ready for Personal Interview Simulation</h2>
              <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                Review your PIQ tabs on the left. The Interviewing Officer will fire sequential CIQ chains tailored to your exact entries.
              </p>
              <button
                onClick={startInterview}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-3 font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:-translate-y-0.5"
              >
                <Play className="w-4 h-4" /> Start PIQ Interview
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-800 glass-panel flex flex-col h-[580px]">
              <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase text-emerald-400">{focusArea || 'IO Board'}</span>
                  <p className="text-xs text-slate-400">{probeNote}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
                    {formatTimer(answerElapsed)}
                  </span>
                  <button
                    onClick={() => setTtsOn((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs flex items-center gap-1 ${
                      ttsOn ? 'border-emerald-500 text-emerald-300 bg-emerald-500/10' : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    {ttsOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />} Voice
                  </button>
                  <button
                    onClick={finishInterview}
                    disabled={busy}
                    className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Generate IO Assessment
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {history.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl p-3.5 text-sm border ${
                      m.role === 'io'
                        ? 'border-sky-500/30 bg-sky-500/10 mr-8'
                        : 'border-emerald-500/30 bg-emerald-500/10 ml-8'
                    }`}
                  >
                    <p className="text-[11px] font-mono font-bold uppercase mb-1 text-slate-300">
                      {m.role === 'io' ? 'Interviewing Officer (IO)' : `${form.fullName || 'Candidate'}`}
                    </p>
                    <p className="text-slate-100 leading-relaxed">{m.text}</p>
                  </div>
                ))}
                {busy && <p className="text-xs font-mono text-sky-400 animate-pulse">IO evaluating PIQ response...</p>}
              </div>

              {!isFinal && (
                <form onSubmit={sendAnswer} className="p-3 border-t border-slate-800 flex gap-2">
                  <button
                    type="button"
                    onClick={dictateAnswer}
                    className={`rounded-xl border px-3 ${
                      micOn ? 'border-rose-500 bg-rose-500/20 text-rose-300' : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    {micOn ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <input
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder="Answer calmly, sequentially, and honestly..."
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white flex items-center gap-1"
                  >
                    <Send className="w-4 h-4" /> Reply
                  </button>
                </form>
              )}
            </div>
          )}

          {report && (
            <div className="rounded-2xl border border-emerald-500/30 glass-panel p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">IO Interview Debrief ({report.piqAlignment})</h3>
                <span className="text-xs font-mono text-emerald-400">
                  Avg {report.averageWordsPerAnswer} words/answer
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-300">
                {report.observations?.map((o, i) => (
                  <p key={i}>• {o}</p>
                ))}
              </div>
              <OlqBadgeGrid olqScores={report.olqScores} olqList={content.olqList} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
