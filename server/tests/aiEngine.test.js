import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePsych,
  generateGdAgentTurn,
  generateGdCoachSuggestion,
  evaluateGdSession,
  generateInterviewTurn,
  evaluateGpe,
  evaluateLecturette,
  computeOlqConsistencyReport
} from '../src/services/aiEngine.js';
import { GPE_SCENARIOS, OLQ_LIST, PPDT_STIMULI } from '../src/data/ssbContent.js';

test('evaluatePsych detects actionability, clichés, and maps all 15 OLQs', async () => {
  const result = await evaluatePsych({
    testType: 'tat',
    items: [
      {
        prompt: 'Flooded Village Bridge',
        response:
          'Rohan, a civil engineering student, assessed the rising water level, coordinated with local villagers, organized ropes and wooden planks, informed the district disaster team, and safely evacuated elderly residents across.'
      },
      {
        prompt: 'Highway Accident Dusk',
        response: 'Suddenly God helped and the man miraculously became fine.'
      }
    ]
  });

  assert.equal(result.engine, 'offline-ssb-psych');
  assert.equal(result.itemFeedback.length, 2);
  assert.ok(result.dimensions.clicheAlerts.length > 0);
  for (const olq of OLQ_LIST) {
    assert.equal(typeof result.olqScores[olq.id], 'number');
  }
});

test('generateGdAgentTurn triggers Siddharth (#22) on invite_quiet and evaluates session', async () => {
  const turn = await generateGdAgentTurn({
    mode: 'ppdt',
    topicTitle: 'PPDT Consensus',
    ppdtStimulus: PPDT_STIMULI[0],
    transcript: [],
    actionType: 'invite_quiet',
    userMessage: 'Let us hear Chest #22 Siddharth as well.',
    candidateName: 'Aarav',
    candidateChest: 14
  });

  assert.equal(turn.persona.id, 'siddharth');
  assert.equal(turn.gtoAlertType, 'positive');

  const evalReport = await evaluateGdSession({
    mode: 'ppdt',
    topicTitle: 'PPDT Consensus',
    candidateChest: 14,
    transcript: [
      { senderId: 'user', text: 'I propose we prioritize safety first and hear #22 Siddharth.', actionType: 'invite_quiet' },
      { senderId: 'user', text: 'Let us summarize our common consensus now.', actionType: 'summarize' }
    ]
  });

  assert.equal(evalReport.metrics.invitedQuietMember, true);
  assert.equal(evalReport.metrics.builtConsensus, true);
  assert.ok(evalReport.olqBreakdown.cooperationAndGroupInfluence >= 7);

  const coachTip = await generateGdCoachSuggestion({
    mode: 'gd',
    topicTitle: 'Autonomous Drone Warfare',
    leads: ['Swarm drones', 'Human-in-the-loop'],
    transcript: [{ senderId: 'vikram', chest: 3, name: 'Vikram', text: 'Act now!' }],
    candidateChest: 14
  });
  assert.ok(coachTip.tacticalMove.length > 0);
  assert.ok(coachTip.suggestedLines.length >= 2);
});

test('generateInterviewTurn injects PIQ context into IO questions', async () => {
  const piq = {
    fullName: 'Vikramaditya',
    preferredEntry: 'CDS IMA',
    nccOrSports: 'NCC C-Certificate',
    graduationScore: '7.1 CGPA with drop in 4th sem',
    engineeringProject: 'LoRa Mesh Tactical Comms'
  };

  const t1 = await generateInterviewTurn({ piq, history: [], candidateAnswer: '' });
  assert.match(t1.question, /Vikramaditya/);
  assert.match(t1.question, /CDS IMA/);

  const t2 = await generateInterviewTurn({
    piq,
    history: [{ role: 'io', text: t1.question }, { role: 'candidate', text: 'I prepared well and led my platoon.' }],
    candidateAnswer: 'I prepared well and led my platoon.'
  });
  assert.match(t2.question, /7\.1 CGPA/);
});

test('evaluateGpe & evaluateLecturette & computeOlqConsistencyReport produce valid outputs', async () => {
  const gpe = await evaluateGpe({
    scenario: GPE_SCENARIOS[0],
    planText: 'First save bleeding tractor driver (3 km at 35 km/h ~ 6 min) to hospital. Simultaneously alert police by mobile and dispatch mini-bus 4 km East (6 min) to halt 17:15 train at culvert.',
    routesCount: 2,
    markersPlaced: 3
  });
  assert.ok(gpe.prioritizationScore >= 7);
  assert.ok(gpe.mathRealismScore >= 7);

  const lec = await evaluateLecturette({
    topic: 'Hybrid Warfare',
    tier: 'High (Strategic)',
    transcriptText: 'Good morning gentlemen. Today I will speak on hybrid warfare covering cyber defense, cognitive resilience, and economic security across three actionable pillars for India.',
    durationSeconds: 15
  });
  assert.ok(lec.metrics.wpm > 0);

  const report = computeOlqConsistencyReport(
    { nccOrSports: 'team captain organized camp', hobbies: 'running' },
    [
      { module: 'tat', createdAt: new Date().toISOString(), olqScores: gpe.olqScores, rawText: 'organized team villagers calmly assessed' },
      { module: 'sdt', createdAt: new Date().toISOString(), olqScores: gpe.olqScores, rawText: 'team captain organized camp calmly' }
    ]
  );
  assert.equal(report.olqAverages.length, 15);
  assert.equal(report.consistencyChecks.length, 2);
});
