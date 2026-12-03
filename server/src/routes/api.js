import express from 'express';
import {
  TAT_SLIDES,
  WAT_WORDS,
  SRT_SITUATIONS,
  SDT_PROMPTS,
  PPDT_STIMULI,
  GD_TOPICS,
  AI_PERSONAS,
  LECTURETTE_CARDS,
  GPE_SCENARIOS,
  OLQ_LIST,
  OIR_QUESTIONS,
  SAMPLE_WAT_RESPONSES
} from '../data/ssbContent.js';
import { getPiq, savePiq, listSessions, addSession, clearSessions } from '../db/store.js';
import {
  evaluatePsych,
  generateGdAgentTurn,
  generateGdCoachSuggestion,
  evaluateGdSession,
  generateInterviewTurn,
  evaluateInterview,
  evaluateGpe,
  evaluateLecturette,
  computeOlqConsistencyReport
} from '../services/aiEngine.js';

const router = express.Router();

function getAiOverride(req) {
  return {
    provider: req.headers['x-ai-provider'] || '',
    apiKey: req.headers['x-ai-key'] || '',
    model: req.headers['x-ai-model'] || ''
  };
}

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ssb-practice-server',
    envProvider: process.env.AI_PROVIDER || 'offline'
  });
});

router.get('/content', (_req, res) => {
  res.json({
    olqList: OLQ_LIST,
    tatSlides: TAT_SLIDES,
    watWords: WAT_WORDS,
    srtSituations: SRT_SITUATIONS,
    sdtPrompts: SDT_PROMPTS,
    ppdtStimuli: PPDT_STIMULI,
    gdTopics: GD_TOPICS,
    aiPersonas: AI_PERSONAS,
    lecturetteCards: LECTURETTE_CARDS,
    gpeScenarios: GPE_SCENARIOS,
    oirQuestions: OIR_QUESTIONS,
    sampleWatResponses: SAMPLE_WAT_RESPONSES
  });
});

// PIQ Endpoints
router.get('/piq', (_req, res) => {
  res.json({ piq: getPiq() });
});

router.put('/piq', (req, res) => {
  const updated = savePiq(req.body || {});
  res.json({ piq: updated });
});

// Psych Evaluation (TAT, WAT, SRT, SDT)
router.post('/psych/evaluate', async (req, res) => {
  try {
    const { testType, items, avgWatResponseSec } = req.body;
    const piq = getPiq();
    const evaluation = await evaluatePsych({ testType, items: items || [], piq }, getAiOverride(req));
    const rawText = (items || []).map((i) => i.response || '').join(' ');
    const session = addSession({
      module: testType,
      title: `${testType.toUpperCase()} Session (${(items || []).length} items)`,
      summary: evaluation.summary,
      olqScores: evaluation.olqScores,
      rawText,
      details: { ...evaluation, avgWatResponseSec: avgWatResponseSec ?? null }
    });
    res.json({ evaluation, session });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// OIR Accuracy Logging
router.post('/oir/evaluate', (req, res) => {
  try {
    const { total = 0, correct = 0 } = req.body || {};
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    const session = addSession({
      module: 'oir',
      title: `OIR Drill (${correct}/${total} Correct)`,
      summary: `Scored ${accuracy}% accuracy across ${total} Verbal & Non-Verbal reasoning items.`,
      olqScores: {
        effective_intelligence: Number((4.5 + (accuracy / 100) * 4.5).toFixed(1)),
        reasoning_ability: Number((4.5 + (accuracy / 100) * 4.5).toFixed(1)),
        speed_of_decision: Number((4.8 + (accuracy / 100) * 4.2).toFixed(1))
      },
      rawText: `OIR accuracy ${accuracy}%`,
      details: { total, correct, accuracy }
    });
    res.json({ accuracy, session });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Multi-Agent PPDT / GD Turn & Evaluation
router.post('/gd/agent-turn', async (req, res) => {
  try {
    const result = await generateGdAgentTurn(req.body, getAiOverride(req));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/gd/coach-tip', async (req, res) => {
  try {
    const tip = await generateGdCoachSuggestion(req.body, getAiOverride(req));
    res.json(tip);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/gd/evaluate', async (req, res) => {
  try {
    const evaluation = await evaluateGdSession(req.body, getAiOverride(req));
    const userText = (req.body.transcript || [])
      .filter((m) => m.senderId === 'user')
      .map((m) => m.text)
      .join(' ');
    const session = addSession({
      module: 'ppdt_gd',
      title: `${req.body.mode === 'ppdt' ? 'PPDT' : 'GTO GD'}: ${req.body.topicTitle || 'Arena'}`,
      summary: evaluation.observations?.[0] || 'Completed GD/PPDT Arena session',
      olqScores: evaluation.olqScores,
      rawText: `${req.body.userStory || ''} ${userText}`,
      details: evaluation
    });
    res.json({ evaluation, session });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PIQ-Grounded AI Interviewer
router.post('/interview/turn', async (req, res) => {
  try {
    const piq = getPiq();
    const turn = await generateInterviewTurn({ piq, ...req.body }, getAiOverride(req));
    res.json(turn);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/interview/evaluate', async (req, res) => {
  try {
    const piq = getPiq();
    const evaluation = await evaluateInterview({ piq, history: req.body.history || [] }, getAiOverride(req));
    const rawText = (req.body.history || [])
      .filter((m) => m.role === 'candidate')
      .map((m) => m.text)
      .join(' ');
    const session = addSession({
      module: 'interview',
      title: `PIQ Personal Interview (${evaluation.answeredQuestions} Qs)`,
      summary: evaluation.observations?.[0] || 'Completed Personal Interview',
      olqScores: evaluation.olqScores,
      rawText,
      details: evaluation
    });
    res.json({ evaluation, session });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GPE & Lecturette Studio
router.post('/gpe/evaluate', async (req, res) => {
  try {
    const { scenarioId, planText, routesCount, markersPlaced } = req.body;
    const scenario = GPE_SCENARIOS.find((s) => s.id === scenarioId) || GPE_SCENARIOS[0];
    const evaluation = await evaluateGpe({ scenario, planText, routesCount, markersPlaced }, getAiOverride(req));
    const session = addSession({
      module: 'gpe',
      title: `GPE: ${scenario.title}`,
      summary: evaluation.summary,
      olqScores: evaluation.olqScores,
      rawText: planText || '',
      details: evaluation
    });
    res.json({ evaluation, session });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/lecturette/evaluate', async (req, res) => {
  try {
    const evaluation = await evaluateLecturette(req.body, getAiOverride(req));
    const session = addSession({
      module: 'lecturette',
      title: `Lecturette: ${req.body.topic}`,
      summary: evaluation.observations?.[0] || 'Completed Lecturette',
      olqScores: evaluation.olqScores,
      rawText: req.body.transcriptText || '',
      details: evaluation
    });
    res.json({ evaluation, session });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Optional Whisper Transcription Proxy (via Groq)
router.post('/audio/transcribe', express.raw({ type: '*/*', limit: '15mb' }), async (req, res) => {
  const groqKey = req.headers['x-ai-key'] || process.env.GROQ_API_KEY;
  if (!groqKey) {
    return res.status(400).json({
      error: 'Groq API key not configured. Use built-in Web Speech browser dictation or add a Groq key in Settings.'
    });
  }
  try {
    const form = new FormData();
    const blob = new Blob([req.body], { type: 'audio/webm' });
    form.append('file', blob, 'speech.webm');
    form.append('model', 'whisper-large-v3-turbo');
    const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: form
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error?.message || 'Whisper API failed');
    res.json({ text: data.text || '' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// OLQ Consistency Dashboard & Session History
router.get('/dashboard', (_req, res) => {
  const piq = getPiq();
  const sessions = listSessions();
  const report = computeOlqConsistencyReport(piq, sessions);
  res.json({ report, sessions: sessions.slice(0, 30), piq });
});

router.delete('/sessions', (_req, res) => {
  clearSessions();
  res.json({ ok: true });
});

export default router;
