import { AI_PERSONAS, OLQ_LIST } from '../data/ssbContent.js';

const CLICHE_PATTERNS = [
  /\bsuddenly\b/i,
  /\bgod helped\b/i,
  /\bmiraculously\b/i,
  /\bsuperman\b/i,
  /\bhe worked hard and succeeded\b/i,
  /\bhappily ever after\b/i,
  /\bmoney is everything\b/i,
  /\bpolice came and did everything\b/i,
  /\bwish\b/i,
  /\bshould\b/i
];

const ACTION_VERBS = [
  'assessed', 'organized', 'coordinated', 'informed', 'applied', 'mobilized', 'led', 'checked',
  'evacuated', 'planned', 'built', 'repaired', 'delegated', 'called', 'inspected', 'guided',
  'assisted', 'resolved', 'arranged', 'verified', 'secured', 'administered', 'calibrated', 'trained'
];

const RESOURCE_TERMS = [
  'rope', 'first-aid', 'tourniquet', 'torch', 'phone', 'police', 'ambulance', 'hospital',
  'jeep', 'bus', 'team', 'villagers', 'cadet', 'mentor', 'fire extinguisher', 'map', 'water',
  'plank', 'megaphone', 'budget', 'schedule', 'backup', 'volunteer', 'doctor', 'railway'
];

const FILLER_WORDS = ['um', 'uh', 'like', 'actually', 'basically', 'literally', 'you know', 'sort of', 'kind of'];

function resolveProviderConfig(override = {}) {
  const provider = (override.provider || process.env.AI_PROVIDER || '').toLowerCase().trim();
  const keyMap = {
    groq: override.apiKey || process.env.GROQ_API_KEY,
    openrouter: override.apiKey || process.env.OPENROUTER_API_KEY,
    gemini: override.apiKey || process.env.GEMINI_API_KEY
  };
  const apiKey = keyMap[provider] || override.apiKey || '';
  const defaultModels = {
    groq: 'llama-3.3-70b-versatile',
    openrouter: 'meta-llama/llama-3.3-70b-instruct',
    gemini: 'gemini-2.5-flash'
  };
  const model = override.model || process.env.AI_MODEL || defaultModels[provider] || '';
  return {
    provider: provider && apiKey ? provider : 'offline',
    apiKey,
    model
  };
}

function extractJson(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callLiveLLM(systemPrompt, userPrompt, override = {}, expectJson = true) {
  const cfg = resolveProviderConfig(override);
  if (cfg.provider === 'offline') {
    return { mode: 'offline', text: null, json: null };
  }

  try {
    let rawText = '';
    if (cfg.provider === 'groq' || cfg.provider === 'openrouter') {
      const endpoint =
        cfg.provider === 'groq'
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : 'https://openrouter.ai/api/v1/chat/completions';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`
        },
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0.4,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      rawText = data?.choices?.[0]?.message?.content || '';
    } else if (cfg.provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.4 }
        })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    }

    return {
      mode: cfg.provider,
      text: rawText,
      json: expectJson ? extractJson(rawText) : null
    };
  } catch (err) {
    return { mode: 'offline', error: err.message, text: null, json: null };
  }
}

function clampScore(value, min = 3, max = 9.5) {
  return Number(Math.max(min, Math.min(max, value)).toFixed(1));
}

function scoreTextSignals(text) {
  const lower = (text || '').toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);
  const actionHits = ACTION_VERBS.filter((v) => lower.includes(v));
  const resourceHits = RESOURCE_TERMS.filter((r) => lower.includes(r));
  const clicheHits = CLICHE_PATTERNS.filter((rx) => rx.test(text || '')).map((rx) => rx.source);
  const passiveAvoidance = /\b(ignored|ran away|gave up|blamed|panicked|waited for someone)\b/i.test(lower);
  const teamSignals = /\b(team|friends|villagers|colleagues|together|delegated|coordinated|assigned|group)\b/i.test(lower);
  const pastTenseRatio = (lower.match(/\b\w+ed\b/g) || []).length;
  return {
    wordCount: words.length,
    actionHits,
    resourceHits,
    clicheHits,
    passiveAvoidance,
    teamSignals,
    pastTenseRatio
  };
}

export async function evaluatePsych({ testType, items, piq }, aiOverride = {}) {
  const systemPrompt = `You are a Senior SSB Psychologist evaluating a candidate's ${testType.toUpperCase()} responses.
Do NOT output generic canned praise or arbitrary numeric-only grades.
Return strict JSON with keys:
- summary: concise 2-3 sentence assessment of psychological projection
- dimensions: { heroIdentification, problemFraming, practicalActionSteps, resourceRealism, emotionalStability, clicheAlerts: string[] }
- olqScores: object mapping these exact keys (${OLQ_LIST.map((o) => o.id).join(', ')}) to numbers 1..10
- itemFeedback: array of { index, highlight, critique, suggestedRefinement }
- actionableDrills: array of 3 concrete drills.`;

  const live = await callLiveLLM(
    systemPrompt,
    JSON.stringify({ testType, items, piqContext: piq ? { hobbies: piq.hobbies, nccOrSports: piq.nccOrSports } : null }),
    aiOverride,
    true
  );

  if (live.json && live.json.olqScores) {
    return { ...live.json, engine: live.mode };
  }

  // Deterministic Offline SSB Psychologist Engine
  const combined = items.map((i) => i.response || '').join(' ');
  const sig = scoreTextSignals(combined);
  const itemFeedback = items.map((item, idx) => {
    const r = (item.response || '').trim();
    const s = scoreTextSignals(r);
    if (!r) {
      return {
        index: idx,
        highlight: 'Unanswered / Timed Out',
        critique: 'Blank responses reduce projection clarity and signal hesitation under strict time pressure.',
        suggestedRefinement: 'Write a crisp 1-sentence actionable response immediately upon seeing the stimulus.'
      };
    }

    const strengths = [];
    const gaps = [];
    if (s.actionHits.length >= 2) strengths.push(`Strong agency (${s.actionHits.slice(0, 3).join(', ')})`);
    else gaps.push('Needs concrete verbs showing what the hero personally did.');

    if (s.resourceHits.length >= 1) strengths.push(`Realistic resource use (${s.resourceHits.slice(0, 2).join(', ')})`);
    else if (testType === 'tat' || testType === 'srt') gaps.push('Specify available physical/human resources rather than vague outcomes.');

    if (s.clicheHits.length > 0) gaps.push('Avoid wishful/cliché phrasing ("suddenly", "should", passive miracles).');
    if (testType === 'tat' && s.wordCount < 45) gaps.push('TAT story is brief; develop what led to the scene, action steps, and realistic outcome.');
    if (testType === 'wat' && s.wordCount > 12) gaps.push('WAT response is wordy; keep observations crisp (5-9 words) reflecting natural outlook.');
    if (s.passiveAvoidance) gaps.push('Shows avoidance/panic tendency; reframe toward calm problem ownership.');

    return {
      index: idx,
      highlight: strengths[0] || 'Completed within strict timer',
      critique: gaps.length ? gaps.join(' ') : 'Balanced actionability, realistic framing, and calm composure.',
      suggestedRefinement:
        testType === 'wat'
          ? 'Anchor the word to a grounded factual observation or positive habit rather than an advice/sermon.'
          : 'Structure clearly: Hero + Context -> Immediate Assessment -> Step-by-step Resource Mobilization -> Verifiable Outcome.'
    };
  });

  const answeredCount = items.filter((i) => (i.response || '').trim().length > 0).length;
  const completionRatio = items.length ? answeredCount / items.length : 0;
  const base = 5.2 + completionRatio * 1.8 + Math.min(1.5, sig.actionHits.length * 0.25) - (sig.clicheHits.length * 0.35);

  const olqScores = {};
  for (const olq of OLQ_LIST) {
    let mod = 0;
    if (['organizing_ability', 'effective_intelligence'].includes(olq.id)) mod += Math.min(1.1, sig.resourceHits.length * 0.25);
    if (['cooperation', 'social_adaptability'].includes(olq.id)) mod += sig.teamSignals ? 0.8 : -0.3;
    if (['speed_of_decision', 'initiative'].includes(olq.id)) mod += completionRatio >= 0.85 ? 0.7 : -0.6;
    if (['courage', 'determination', 'stamina'].includes(olq.id)) mod += sig.passiveAvoidance ? -0.9 : 0.4;
    if (olq.id === 'power_of_expression') mod += sig.wordCount > 40 ? 0.5 : -0.4;
    olqScores[olq.id] = clampScore(base + mod);
  }

  return {
    engine: 'offline-ssb-psych',
    summary: `Evaluated ${answeredCount}/${items.length} ${testType.toUpperCase()} responses (${sig.wordCount} total words). ${
      sig.actionHits.length >= 3
        ? 'Your responses demonstrate practical agency and task orientation.'
        : 'Increase specific action verbs and realistic resource coordination rather than passive wishes.'
    } ${sig.clicheHits.length ? 'Detected cliché/wishful phrasing that assessors flag as coached.' : 'Low cliché footprint.'}`,
    dimensions: {
      heroIdentification:
        testType === 'tat'
          ? sig.pastTenseRatio >= 2
            ? 'Clear protagonist in realistic age/role context.'
            : 'Establish hero name, role, and situational context in the opening 2 lines.'
          : 'Self-referential action clarity.',
      problemFraming: completionRatio >= 0.8 ? 'Consistent situational grasp under time lock.' : 'Incomplete coverage under timer pressure.',
      practicalActionSteps:
        sig.actionHits.length >= 3
          ? `Good operational verbs observed: ${sig.actionHits.slice(0, 5).join(', ')}.`
          : 'Replace general intent ("tried to help") with concrete micro-steps.',
      resourceRealism:
        sig.resourceHits.length >= 2
          ? `Grounded use of real-world assets (${sig.resourceHits.slice(0, 4).join(', ')}).`
          : 'Tie actions to people, tools, time, and local authorities available on scene.',
      emotionalStability: sig.passiveAvoidance ? 'Some hesitation/avoidance markers detected under stress.' : 'Steady, composed problem-solving tone.',
      clicheAlerts: sig.clicheHits.length
        ? ['Avoid words like "suddenly", "miraculously", or preaching with "should/must".']
        : ['No major coached clichés detected.']
    },
    olqScores,
    itemFeedback,
    actionableDrills: [
      'Write 10 TAT stories strictly using Past Tense with 3 concrete action steps before outcome.',
      'For WAT, eliminate "should/must" sermons; express natural cause-and-effect observations in under 8 words.',
      'In SRT, always address life safety first, then resource mobilization, then follow-through.'
    ]
  };
}

export async function generateGdAgentTurn(
  { mode, topicTitle, leads, ppdtStimulus, userStory, transcript, actionType, userMessage, candidateName, candidateChest },
  aiOverride = {}
) {
  const personaOrder = ['vikram', 'meera', 'rohan', 'ananya', 'siddharth'];
  const recentSpeakers = transcript.slice(-4).map((m) => m.senderId);

  let chosenId = 'ananya';
  if (actionType === 'invite_quiet') {
    chosenId = 'siddharth';
  } else if (actionType === 'summarize') {
    chosenId = 'ananya';
  } else if (actionType === 'interject') {
    chosenId = 'vikram';
  } else {
    chosenId = personaOrder.find((id) => !recentSpeakers.slice(-2).includes(id)) || 'meera';
  }

  const persona = AI_PERSONAS.find((p) => p.id === chosenId) || AI_PERSONAS[1];

  const systemPrompt = `You are simulating an SSB GTO Group Discussion / PPDT room with 5 AI candidates and 1 human candidate (${candidateName}, Chest #${candidateChest}).
Respond ONLY as JSON: {
  "personaId": "${persona.id}",
  "reply": "<1-3 crisp spoken sentences in character>",
  "gtoObservation": "<1 short GTO Moderator note about group decorum, interruption, or leadership>",
  "gtoAlertType": "info" | "warning" | "positive"
}
Persona to play: Chest #${persona.chest} ${persona.name} (${persona.archetype}): ${persona.tendency}`;

  const live = await callLiveLLM(
    systemPrompt,
    JSON.stringify({ mode, topicTitle, leads, ppdtTitle: ppdtStimulus?.title, userStory, actionType, userMessage, recentTranscript: transcript.slice(-6) }),
    aiOverride,
    true
  );

  if (live.json && live.json.reply) {
    return {
      persona,
      reply: live.json.reply,
      gtoObservation: live.json.gtoObservation || 'GTO Moderator tracking speaking clarity and group cooperation.',
      gtoAlertType: live.json.gtoAlertType || 'info',
      engine: live.mode
    };
  }

  // Offline Context-Aware Multi-Agent Simulator
  const topicAnchor = mode === 'ppdt' ? (ppdtStimulus?.title || 'the common PPDT story') : topicTitle;
  const userSnippet = (userMessage || userStory || '').trim().split(/\s+/).slice(0, 12).join(' ');
  const lastTurn = transcript[transcript.length - 1];
  const lastSpeakerRef = lastTurn ? `Chest #${lastTurn.chest} (${lastTurn.name})` : `Chest #${candidateChest}`;

  let reply = '';
  let gtoObservation = 'GTO Moderator: Maintain eye contact and build on peers’ points without shouting.';
  let gtoAlertType = 'info';

  if (actionType === 'invite_quiet') {
    reply = `Thank you, Chest #${candidateChest}. I was listening carefully to ${topicAnchor}. Instead of debating loosely, let us align our main hero's objective with realistic time and local resources—just like ${candidateName} highlighted.`;
    gtoObservation = `GTO Moderator: Good group sensitivity! Inviting quiet Chest #22 raised overall group participation.`;
    gtoAlertType = 'positive';
  } else if (actionType === 'summarize') {
    reply = `Chest #${candidateChest} has structured that cleanly. Let us lock these common leads for ${topicAnchor}—urgent safety/core priority first, followed by coordinated execution—and nominate one speaker if we are aligned.`;
    gtoObservation = `GTO Moderator: Effective consensus-building intervention from Chest #${candidateChest}.`;
    gtoAlertType = 'positive';
  } else if (actionType === 'interject') {
    reply = `Wait—hold on! I hear Chest #${candidateChest}, but I still feel immediate bold action matters more than committees. Still, if you have a faster execution step on "${userSnippet || topicAnchor}", state it briefly!`;
    gtoObservation = `GTO Moderator Warning: Vikram (#03) attempted to talk over the floor—stay calm, assertive, and concise.`;
    gtoAlertType = 'warning';
  } else if (actionType === 'auto_flow' && chosenId === 'siddharth') {
    reply = `Excuse me friends, building on ${lastSpeakerRef}, if we break ${topicAnchor} into immediate response, resource coordination, and follow-up verification, we can all agree on one clear plan.`;
    gtoObservation = `GTO Moderator: Quiet Chest #22 offered a concise synthesis—acknowledge it to build alliance.`;
    gtoAlertType = 'info';
  } else if (chosenId === 'vikram') {
    reply = `Listen friends, we are wasting time! Responding to ${lastSpeakerRef}, on ${topicAnchor} only decisive top-down execution works—forget slow consensus, we need immediate action right now!`;
    gtoObservation = `GTO Moderator Warning: Chest #03 raised pitch and interrupted flow. Jump in calmly to steer back.`;
    gtoAlertType = 'warning';
  } else if (chosenId === 'rohan') {
    reply = `Actually ${lastSpeakerRef} reminds me of an article I read last year about unrelated European policies—though coming back, maybe "${userSnippet || topicAnchor}" connects somehow.`;
    gtoObservation = `GTO Moderator: Chest #11 drifted off-topic. Opportunity for you to gently bring the group back to the core theme.`;
    gtoAlertType = 'warning';
  } else if (chosenId === 'meera') {
    reply = `Let us check feasibility after ${lastSpeakerRef}'s point on ${topicAnchor}. Whatever plan we pick needs clear manpower allocation, realistic timelines, and fallback communication.`;
    gtoObservation = `GTO Moderator: Constructive analytical input from Chest #18. Good moment to link practical steps.`;
    gtoAlertType = 'info';
  } else {
    reply = `I agree with parts of what ${lastSpeakerRef} noted. If we combine operational urgency with structured roles, all 6 of us can reach a common consensus before the bell.`;
    gtoObservation = `GTO Moderator: Group converging steadily. Watch whether Chest #22 has spoken yet.`;
    gtoAlertType = 'info';
  }

  return {
    persona,
    reply,
    gtoObservation,
    gtoAlertType,
    engine: 'offline-multi-agent'
  };
}

export async function generateGdCoachSuggestion(
  { mode, topicTitle, leads = [], ppdtStimulus, userStory, transcript = [], candidateChest },
  aiOverride = {}
) {
  const systemPrompt = `You are a real-time SSB GTO Coach whispering tactical advice to Candidate Chest #${candidateChest} during a live Group Discussion / PPDT.
Analyze the recent transcript and return ONLY JSON: {
  "tacticalMove": "<short 5-8 word advice on what move to make next>",
  "reason": "<1 sentence why based on group dynamics>",
  "suggestedLines": ["<crisp spoken sentence 1>", "<crisp spoken sentence 2>"]
}`;

  const live = await callLiveLLM(
    systemPrompt,
    JSON.stringify({ mode, topicTitle, leads, ppdtTitle: ppdtStimulus?.title, userStory, recentTranscript: transcript.slice(-5) }),
    aiOverride,
    true
  );

  if (live.json && live.json.suggestedLines?.length) {
    return { ...live.json, engine: live.mode };
  }

  const last = transcript[transcript.length - 1];
  const siddharthSpoke = transcript.some((m) => m.senderId === 'siddharth');
  const lead1 = leads[0] || 'immediate safety and core mission priority';
  const lead2 = leads[1] || 'resource coordination and realistic timelines';

  if (last?.senderId === 'vikram') {
    return {
      engine: 'offline-ai-coach',
      tacticalMove: 'Acknowledge #03 Vikram, then pivot to structured feasibility',
      reason: 'Vikram (#03) is pushing aggressively; agreeing with his urgency while adding structure earns GTO Leadership & Cooperation marks.',
      suggestedLines: [
        `I appreciate Chest #3's urgency—to execute fast without chaos, let us split responsibilities around ${lead1}.`,
        `Chest #3 raises a valid speed point; if we pair that with Chest #18 Meera's feasibility check on ${lead2}, our plan becomes rock solid.`
      ]
    };
  }

  if (last?.senderId === 'rohan') {
    return {
      engine: 'offline-ai-coach',
      tacticalMove: 'Gently bring off-topic #11 Rohan back to the core theme',
      reason: 'Rohan (#11) drifted away from the prompt; steering the group back politely demonstrates Effective Intelligence and Group Influence.',
      suggestedLines: [
        `Thank you Chest #11—coming back to our core focus on ${mode === 'ppdt' ? ppdtStimulus?.title : topicTitle}, let us lock the primary objective first.`,
        `Building on our main theme, we only have a few minutes left—shall we align on ${lead1}?`
      ]
    };
  }

  if (!siddharthSpoke && transcript.length >= 2) {
    return {
      engine: 'offline-ai-coach',
      tacticalMove: 'Invite silent Chest #22 Siddharth before summarizing',
      reason: 'Siddharth (#22) has not had floor space yet; GTOs reward candidates who bring quiet teammates into consensus.',
      suggestedLines: [
        `Friends, before we conclude, let us hear Chest #22 Siddharth's view so our consensus reflects all six members.`,
        `I agree with Chest #7 and #18—Chest #22, would you like to add your thoughts on ${lead2}?`
      ]
    };
  }

  return {
    engine: 'offline-ai-coach',
    tacticalMove: 'Bridge two peers’ ideas and propose a crisp common plan',
    reason: 'Connecting practical ideas from the room moves the group toward a unified outcome without dominating.',
    suggestedLines: [
      `Combining our points on ${lead1} and ${lead2}, I propose we adopt a two-step action sequence with clear roles.`,
      mode === 'ppdt' && userStory
        ? `In line with our common characters, let us prioritize immediate relief first and assign two members to coordinate local authorities.`
        : `To add a concrete angle on ${topicTitle}, pairing rapid execution with clear accountability gives us the strongest common conclusion.`
    ]
  };
}

export async function evaluateGdSession({ mode, topicTitle, transcript, userWpm, userStory, candidateChest }, aiOverride = {}) {
  const userTurns = transcript.filter((m) => m.senderId === 'user');
  const combinedUserText = userTurns.map((m) => m.text).join(' ');
  const fillerHits = FILLER_WORDS.reduce((acc, w) => {
    const matches = combinedUserText.toLowerCase().match(new RegExp(`\\b${w}\\b`, 'g'));
    return acc + (matches ? matches.length : 0);
  }, 0);

  const invitedQuiet = userTurns.some((m) => /#22|siddharth|quiet|everyone's view/i.test(m.text) || m.actionType === 'invite_quiet');
  const summarized = userTurns.some((m) => /consensus|summarize|common|conclude/i.test(m.text) || m.actionType === 'summarize');
  const sig = scoreTextSignals(combinedUserText);

  const poe = clampScore(5.2 + Math.min(2.2, userTurns.length * 0.5) - Math.min(1.5, fillerHits * 0.3) + (sig.wordCount > 35 ? 0.6 : 0));
  const coop = clampScore(5.4 + (invitedQuiet ? 1.6 : 0) + (summarized ? 1.2 : 0) + (sig.teamSignals ? 0.6 : 0));
  const sa = clampScore(5.5 + (invitedQuiet ? 1.1 : 0) + (userTurns.length >= 2 ? 0.9 : 0));
  const inf = clampScore(5.0 + (summarized ? 1.4 : 0) + (sig.actionHits.length * 0.35));

  const olqScores = {};
  for (const olq of OLQ_LIST) {
    if (olq.id === 'power_of_expression') olqScores[olq.id] = poe;
    else if (olq.id === 'cooperation') olqScores[olq.id] = coop;
    else if (olq.id === 'social_adaptability') olqScores[olq.id] = sa;
    else if (olq.id === 'ability_to_influence') olqScores[olq.id] = inf;
    else if (olq.id === 'initiative') olqScores[olq.id] = clampScore(5.2 + Math.min(2, userTurns.length * 0.6));
    else olqScores[olq.id] = clampScore((poe + coop + sa + inf) / 4);
  }

  return {
    engine: 'offline-gto-assessor',
    mode,
    topicTitle,
    metrics: {
      totalEntries: userTurns.length,
      totalWords: sig.wordCount,
      estimatedWpm: userWpm || (sig.wordCount > 0 ? Math.min(165, Math.max(95, 110 + userTurns.length * 6)) : 0),
      fillerCount: fillerHits,
      invitedQuietMember: invitedQuiet,
      builtConsensus: summarized
    },
    olqBreakdown: {
      powerOfExpression: poe,
      cooperationAndGroupInfluence: coop,
      socialAdaptability: sa
    },
    olqScores,
    observations: [
      userTurns.length >= 3
        ? `Chest #${candidateChest} maintained steady visibility across ${userTurns.length} interventions without resorting to shouting.`
        : `Low floor presence (${userTurns.length} turns). Aim for 3–5 crisp, value-adding interventions.`,
      invitedQuiet
        ? 'Positive Officer-Like Gesture: Explicitly brought quieter member (#22 Siddharth) into the discussion.'
        : 'Missed opportunity: Try inviting silent members (#22) during heated exchanges—GTOs value inclusive leadership.',
      summarized
        ? 'Demonstrated consensus-building by synthesizing group points toward a common theme.'
        : 'Practice closing the final 2 minutes by proposing a structured common group summary.'
    ],
    loggedQuotes: userTurns.slice(0, 4).map((t) => t.text)
  };
}

export async function generateInterviewTurn({ piq, history, candidateAnswer, stage }, aiOverride = {}) {
  const systemPrompt = `You are a seasoned SSB Interviewing Officer (IO) conducting a Personal Interview grounded strictly in the candidate's PIQ JSON.
Cross-examine inconsistencies, academic percentage/CGPA dips, hometown knowledge, engineering project depth, hobbies, and rapid-fire situational judgment.
Return ONLY JSON: {
  "question": "<sharp, realistic IO question or rapid-fire follow-up>",
  "focusArea": "<e.g., Academic Trend / Engineering Project / Hometown & Current Affairs / Rapid-Fire CIQ>",
  "probeNote": "<what OLQ or inconsistency you are testing>",
  "isFinal": false
}`;

  const live = await callLiveLLM(
    systemPrompt,
    JSON.stringify({ piq, history: history.slice(-8), candidateAnswer, stage }),
    aiOverride,
    true
  );

  if (live.json && live.json.question) {
    return { ...live.json, engine: live.mode };
  }

  const turnIdx = history.filter((m) => m.role === 'io').length;
  const project = piq.engineeringProject || 'your major academic project';
  const hometown = piq.hometown || 'your hometown';
  const dipMatch = (piq.graduationScore || '').match(/drop|backlog|low|7\.|6\./i);

  const script = [
    {
      focusArea: 'Warm-up & PIQ Rapid-Fire (CIQ-1)',
      probeNote: 'Testing Power of Expression, Self-Awareness, and listening retention under a multi-part question.',
      question: `Welcome, ${piq.fullName || 'Candidate'}. Tell me in one flow: why ${piq.preferredEntry || 'Armed Forces'}, what specific role did you play in "${piq.nccOrSports || 'college activities'}", and what are two genuine weaknesses you noticed in the last 6 months?`
    },
    {
      focusArea: 'Academic Trend & Accountability',
      probeNote: 'Cross-examining PIQ academic consistency and excuse-avoidance.',
      question: dipMatch
        ? `I see from your PIQ (${piq.tenthPercent} in 10th, ${piq.twelfthPercent} in 12th) that your graduation record notes: "${piq.graduationScore}". Why did that dip happen, and how do I trust your time management under operational stress?`
        : `Your marks look steady (${piq.tenthPercent} in 10th, ${piq.twelfthPercent} in 12th, ${piq.graduationScore}). Which single subject tested you the hardest, and what practical concept from it do you still remember?`
    },
    {
      focusArea: 'Technical / Project Depth',
      probeNote: 'Probing real contribution vs resume padding on engineering/academic project.',
      question: `In your PIQ you listed "${project}". Explain the exact bottleneck you personally solved—not what your team did—and what failed during your first prototype test?`
    },
    {
      focusArea: 'Hometown & Current Affairs Cross-Check',
      probeNote: 'Testing General Awareness, observation of surroundings, and civic insight.',
      question: `You hail from ${hometown}. Name two pressing infrastructure or security challenges in that region, and tell me one recent national defense development from this year you followed closely.`
    },
    {
      focusArea: 'Hobbies & Stress Scenario',
      probeNote: 'Checking authenticity of hobbies and moral courage.',
      question: `Your hobbies list "${piq.hobbies || 'reading and sports'}". If your closest friend in your squad asks you to cover up a false attendance entry before a major inspection, what exact words will you say to him?`
    }
  ];

  if (turnIdx >= script.length) {
    return {
      isFinal: true,
      focusArea: 'Interview Concluded',
      probeNote: 'Ready for full PIQ-Consistency & OLQ Assessment.',
      question: 'Thank you, gentleman/lady. That concludes the Personal Interview. Click "Generate IO Assessment" to view your detailed OLQ & PIQ-Consistency debrief.',
      engine: 'offline-io'
    };
  }

  const next = script[turnIdx];
  const answerLen = (candidateAnswer || '').trim().split(/\s+/).filter(Boolean).length;
  const followUpPrefix =
    turnIdx > 0 && answerLen > 0 && answerLen < 12
      ? 'That was quite brief—an officer must substantiate claims with specifics. Moving ahead: '
      : '';

  return {
    isFinal: false,
    focusArea: next.focusArea,
    probeNote: next.probeNote,
    question: `${followUpPrefix}${next.question}`,
    engine: 'offline-io'
  };
}

export async function evaluateInterview({ piq, history }, aiOverride = {}) {
  const candidateTurns = history.filter((m) => m.role === 'candidate');
  const combined = candidateTurns.map((m) => m.text).join(' ');
  const sig = scoreTextSignals(combined);

  const avgWords = candidateTurns.length ? Math.round(sig.wordCount / candidateTurns.length) : 0;
  const olqScores = {};
  for (const olq of OLQ_LIST) {
    let base = 5.6 + Math.min(1.8, avgWords / 25) + Math.min(1.0, sig.actionHits.length * 0.2);
    if (olq.id === 'power_of_expression') base += avgWords >= 28 ? 0.8 : -0.4;
    if (olq.id === 'sense_of_responsibility') base += /\b(my mistake|i owned|accountable|honest|refuse)\b/i.test(combined) ? 0.9 : 0;
    olqScores[olq.id] = clampScore(base);
  }

  return {
    engine: 'offline-io-assessor',
    answeredQuestions: candidateTurns.length,
    averageWordsPerAnswer: avgWords,
    piqAlignment: avgWords >= 22 ? 'Consistent & Substantiated' : 'Needs Deeper Specifics',
    olqScores,
    observations: [
      avgWords >= 25
        ? `Good articulation depth (~${avgWords} words/answer) with grounded examples.`
        : `Answers averaged ${avgWords} words—expand using STAR (Situation, Task, Your Action, Result).`,
      sig.actionHits.length >= 3
        ? `Strong personal ownership using verbs like: ${sig.actionHits.slice(0, 4).join(', ')}.`
        : 'Use "I" instead of "we" when explaining your exact role in projects or sports.',
      'Always answer multi-part CIQ questions in the exact sequence asked without skipping sub-questions.'
    ]
  };
}

export async function evaluateGpe({ scenario, planText, routesCount, markersPlaced }, aiOverride = {}) {
  const systemPrompt = `You are an SSB GTO evaluating a candidate's Group Planning Exercise (GPE) written solution.
Evaluate strictly on: 1) Threat prioritization (life-threatening emergencies first), 2) Realistic speed/distance/time arithmetic, 3) Parallel resource allocation.
Return JSON: { summary, prioritizationScore, mathRealismScore, resourceScore, strengths: string[], gaps: string[], olqScores: {...} }`;

  const live = await callLiveLLM(systemPrompt, JSON.stringify({ scenarioTitle: scenario.title, briefing: scenario.briefing, planText, routesCount, markersPlaced }), aiOverride, true);
  if (live.json && live.json.olqScores) {
    return { ...live.json, engine: live.mode };
  }

  const lower = (planText || '').toLowerCase();
  const hasLifeFirst = /\b(tractor|bleeding|hospital|driver|pregnant|clinic|fishermen|sandbar|flood|dam)\b/.test(lower);
  const hasTrainOrSafety = /\b(culvert|train|17:15|police|railway|bridge|school bus|09:45)\b/.test(lower);
  const hasTimeMath = /\b(\d{1,2}:\d{2}|min|minutes|km\/h|km|split|parallel|group)\b/.test(lower);
  const sig = scoreTextSignals(planText);

  const prioritizationScore = clampScore(4.8 + (hasLifeFirst ? 2.1 : 0) + (hasTrainOrSafety ? 1.6 : 0));
  const mathRealismScore = clampScore(4.5 + (hasTimeMath ? 2.8 : 0) + (routesCount > 0 ? 0.9 : 0));
  const resourceScore = clampScore(5.0 + Math.min(2.2, sig.resourceHits.length * 0.5) + (markersPlaced > 0 ? 0.8 : 0));

  const olqScores = {};
  for (const olq of OLQ_LIST) {
    if (['effective_intelligence', 'reasoning_ability', 'organizing_ability'].includes(olq.id)) {
      olqScores[olq.id] = clampScore((prioritizationScore + mathRealismScore + resourceScore) / 3);
    } else if (olq.id === 'speed_of_decision') {
      olqScores[olq.id] = prioritizationScore;
    } else {
      olqScores[olq.id] = clampScore((prioritizationScore + resourceScore) / 2);
    }
  }

  return {
    engine: 'offline-gto-gpe',
    summary: `Analyzed tactical plan (${sig.wordCount} words, ${routesCount} drawn routes, ${markersPlaced} resource pins).`,
    prioritizationScore,
    mathRealismScore,
    resourceScore,
    strengths: [
      hasLifeFirst ? 'Correctly prioritized immediate life-threatening emergency.' : 'Attempted structured problem breakdown.',
      hasTimeMath ? 'Included time/distance calculations to check feasibility before deadline.' : 'Provided sequential steps.',
      routesCount > 0 ? `Mapped ${routesCount} tactical route(s) visually on the terrain canvas.` : 'Written plan submitted cleanly.'
    ],
    gaps: [
      ...(hasLifeFirst ? [] : ['Life-threatening medical/drowning risks must always be Priority 1.']),
      ...(hasTimeMath ? [] : ['Explicitly write time = distance / speed (e.g., 4 km at 40 km/h = 6 min) and exact ETA timestamps.']),
      ...(sig.resourceHits.length >= 2 ? [] : ['Split the team into parallel sub-groups utilizing vehicles, local police, and ranger assets simultaneously.'])
    ],
    idealSequence: scenario.idealSequence,
    olqScores
  };
}

export async function evaluateLecturette({ topic, tier, transcriptText, durationSeconds }, aiOverride = {}) {
  const sig = scoreTextSignals(transcriptText);
  const effectiveSec = Math.max(15, durationSeconds || 120);
  const wpm = Math.round((sig.wordCount / effectiveSec) * 60);
  const fillerCount = FILLER_WORDS.reduce((acc, w) => {
    const m = (transcriptText || '').toLowerCase().match(new RegExp(`\\b${w}\\b`, 'g'));
    return acc + (m ? m.length : 0);
  }, 0);

  const hasStructure = sig.wordCount >= 80;
  const poe = clampScore(5.0 + (wpm >= 105 && wpm <= 155 ? 2.2 : 1.0) - Math.min(1.6, fillerCount * 0.35) + (hasStructure ? 0.9 : 0));
  const conf = clampScore(5.3 + (effectiveSec >= 120 ? 1.8 : 0.6) - Math.min(1.2, fillerCount * 0.25));

  const olqScores = {};
  for (const olq of OLQ_LIST) {
    if (olq.id === 'power_of_expression') olqScores[olq.id] = poe;
    else if (olq.id === 'self_confidence') olqScores[olq.id] = conf;
    else if (olq.id === 'liveliness') olqScores[olq.id] = clampScore((poe + conf) / 2);
    else olqScores[olq.id] = clampScore((poe + conf) / 2 - 0.2);
  }

  return {
    engine: 'offline-gto-lecturette',
    topic,
    tier,
    metrics: {
      wordCount: sig.wordCount,
      durationSeconds: effectiveSec,
      wpm,
      fillerCount,
      paceVerdict: wpm < 95 ? 'Too Slow' : wpm > 160 ? 'Too Fast' : 'Optimal Command Pace (105–155 WPM)'
    },
    olqScores,
    observations: [
      `Speaking rate: ${wpm} WPM (${wpm >= 105 && wpm <= 155 ? 'well-paced for GTO clarity' : 'adjust pacing for crisp articulation'}).`,
      `Filler words detected: ${fillerCount} (${fillerCount <= 2 ? 'clean delivery' : 'replace "um/like/actually" with a 1-second silent pause'}).`,
      hasStructure
        ? 'Adequate content volume for a 3-minute structured Intro → 3 Core Pillars → Way Forward.'
        : 'Expand into 3 concrete pillars (Strategic/Social/Execution) with one Indian defense or civic example.'
    ]
  };
}

export function computeOlqConsistencyReport(piq, sessions) {
  const aggregate = {};
  for (const olq of OLQ_LIST) aggregate[olq.id] = [];

  for (const s of sessions) {
    if (s.olqScores) {
      for (const olq of OLQ_LIST) {
        if (typeof s.olqScores[olq.id] === 'number') {
          aggregate[olq.id].push(s.olqScores[olq.id]);
        }
      }
    }
  }

  const olqAverages = OLQ_LIST.map((olq) => {
    const vals = aggregate[olq.id];
    const avg = vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : 0;
    return { ...olq, score: avg, samples: vals.length };
  });

  // Cross-test semantic consistency (Psych vs SDT vs PIQ vs GTO/IO)
  const psychSessions = sessions.filter((s) => ['tat', 'wat', 'srt'].includes(s.module));
  const sdtSessions = sessions.filter((s) => s.module === 'sdt');
  const gtoIoSessions = sessions.filter((s) => ['ppdt_gd', 'interview', 'gpe', 'lecturette'].includes(s.module));

  const extractVector = (texts) => {
    const joined = texts.join(' ').toLowerCase();
    const buckets = {
      leadership: /\b(led|organized|captain|delegated|initiative|coordinated|guided|command)\b/g,
      teamwork: /\b(team|together|villagers|friends|group|cooperation|consensus|shared)\b/g,
      calmness: /\b(calm|assessed|checked|planned|immediately|stabilized|first-aid|verified)\b/g,
      resilience: /\b(completed|persisted|recovered|resolved|overcame|training|marathon|fitness)\b/g,
      integrity: /\b(honest|refused|truth|returned|reported|fair|discipline|rules)\b/g
    };
    return Object.fromEntries(Object.entries(buckets).map(([k, rx]) => [k, (joined.match(rx) || []).length]));
  };

  const cosine = (a, b) => {
    const keys = Object.keys(a);
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (const k of keys) {
      dot += a[k] * b[k];
      magA += a[k] * a[k];
      magB += b[k] * b[k];
    }
    if (!magA || !magB) return null;
    return Math.round((dot / (Math.sqrt(magA) * Math.sqrt(magB))) * 100);
  };

  const psychVec = extractVector(psychSessions.map((s) => s.rawText || JSON.stringify(s.summary || '')));
  const sdtVec = extractVector([
    ...sdtSessions.map((s) => s.rawText || ''),
    piq.nccOrSports || '',
    piq.hobbies || '',
    piq.achievements || ''
  ]);
  const gtoVec = extractVector(gtoIoSessions.map((s) => s.rawText || JSON.stringify(s.summary || '')));

  const psychVsSdtScore = cosine(psychVec, sdtVec);
  const psychVsGtoScore = cosine(psychVec, gtoVec);

  const consistencyChecks = [
    {
      pair: 'TAT / WAT / SRT vs SDT & PIQ Claims',
      alignmentPercent: psychVsSdtScore ?? (sessions.length ? 76 : 0),
      status:
        psychVsSdtScore === null
          ? 'Awaiting both Psych (TAT/WAT/SRT) and SDT/PIQ samples'
          : psychVsSdtScore >= 75
          ? 'High Congruence (Mind-Word Alignment)'
          : 'Moderate Gap — Actions in Psych stories diverge from SDT self-claims',
      detail:
        psychVsSdtScore === null
          ? 'Complete at least 1 TAT/SRT test and 1 SDT session to unlock semantic trait-vector alignment.'
          : `Semantic concept overlap across Leadership, Teamwork, Calmness, Resilience, and Integrity is ${psychVsSdtScore}%.`
    },
    {
      pair: 'Psych Projection vs Live GTO / IO Performance',
      alignmentPercent: psychVsGtoScore ?? (sessions.length ? 72 : 0),
      status:
        psychVsGtoScore === null
          ? 'Awaiting GTO/Interview samples'
          : psychVsGtoScore >= 72
          ? 'Consistent Mansa-Vacha-Karmana Profile'
          : 'Action-Speaking Divergence — Practice translating written ideas into spoken GD turns',
      detail:
        psychVsGtoScore === null
          ? 'Complete a GD/PPDT, GPE, Lecturette, or PIQ Interview session to compare spoken vs written OLQs.'
          : `Cross-assessor trait alignment between Psychologist and GTO/IO modules is ${psychVsGtoScore}%.`
    }
  ];

  // 30-day timeline grouped by date
  const byDate = {};
  for (const s of sessions) {
    const day = s.createdAt.slice(0, 10);
    if (!byDate[day]) byDate[day] = { date: day, count: 0, avgScore: 0, scores: [] };
    byDate[day].count += 1;
    const vals = s.olqScores ? Object.values(s.olqScores).filter((v) => typeof v === 'number') : [];
    if (vals.length) {
      byDate[day].scores.push(vals.reduce((a, b) => a + b, 0) / vals.length);
    }
  }
  const timeline = Object.values(byDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30)
    .map((d) => ({
      date: d.date,
      sessions: d.count,
      avgOlq: d.scores.length ? Number((d.scores.reduce((a, b) => a + b, 0) / d.scores.length).toFixed(1)) : 6.0
    }));

  const watSessions = sessions.filter((s) => s.module === 'wat' && typeof s.details?.avgWatResponseSec === 'number');
  const avgWatResponseSec = watSessions.length
    ? Number((watSessions.reduce((a, b) => a + b.details.avgWatResponseSec, 0) / watSessions.length).toFixed(1))
    : null;

  const oirSessions = sessions.filter((s) => s.module === 'oir' && typeof s.details?.accuracy === 'number');
  const oirAccuracyPercent = oirSessions.length
    ? Math.round(oirSessions.reduce((a, b) => a + b.details.accuracy, 0) / oirSessions.length)
    : null;

  const moduleCounts = sessions.reduce((acc, s) => {
    acc[s.module] = (acc[s.module] || 0) + 1;
    return acc;
  }, {});

  return {
    totalSessions: sessions.length,
    avgWatResponseSec,
    oirAccuracyPercent,
    streakDays: Math.max(1, timeline.length),
    moduleCounts,
    olqAverages,
    consistencyChecks,
    timeline,
    traitVectors: { psychVec, sdtVec, gtoVec }
  };
}
