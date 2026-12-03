import React, { useEffect, useRef, useState } from 'react';
import {
  Users,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  ShieldAlert,
  Radio,
  ThumbsUp,
  RotateCcw,
  MessageSquarePlus,
  Sparkles,
  Play,
  Pause
} from 'lucide-react';
import HazyStimulus from './HazyStimulus.jsx';
import OlqBadgeGrid from './OlqBadgeGrid.jsx';
import CountdownRing from './CountdownRing.jsx';
import { api, createArenaSocket, formatTimer } from '../lib/api.js';
import {
  speakPersona,
  stopSpeaking,
  unlockAudio,
  getVoiceSummary
} from '../lib/voiceEngine.js';

const COLOR_STYLES = {
  emerald: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  rose: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  amber: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  sky: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  violet: 'border-violet-500/40 bg-violet-500/15 text-violet-300'
};

export default function PpdtGdArena({ content, piq, onSessionSaved }) {
  const [arenaTab, setArenaTab] = useState('ai'); // ai | multiplayer

  // --- MULTI-AGENT AI ARENA STATE ---
  const [stage, setStage] = useState('setup'); // setup | prep | live | report
  const [mode, setMode] = useState('ppdt'); // ppdt | gd
  const [selectedTopicId, setSelectedTopicId] = useState(content.gdTopics[0]?.id || '');
  const [selectedStimulusId, setSelectedStimulusId] = useState(content.ppdtStimuli[0]?.id || '');
  const [candidateName, setCandidateName] = useState(piq?.fullName || 'Aarav');
  const [candidateChest, setCandidateChest] = useState(piq?.chestNo || '14');
  const [userStory, setUserStory] = useState('');
  const [prepTimeLeft, setPrepTimeLeft] = useState(240);
  const [gdPhase, setGdPhase] = useState('narration'); // narration | gd
  const [gdTimeLeft, setGdTimeLeft] = useState(600);
  const [narrationTimeLeft, setNarrationTimeLeft] = useState(60);
  const [transcript, setTranscript] = useState([]);
  const [gtoBanner, setGtoBanner] = useState({
    type: 'info',
    text: 'GTO Moderator: Phase 1 Individual Narration active. Present your story crisply within 60 seconds.'
  });
  const [activeSpeakerId, setActiveSpeakerId] = useState(null);
  const [isSpeakingAudio, setIsSpeakingAudio] = useState(false);
  const [inputMsg, setInputMsg] = useState('');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [autoFlowEnabled, setAutoFlowEnabled] = useState(true);
  const [micListening, setMicListening] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [coachTip, setCoachTip] = useState(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [gdReport, setGdReport] = useState(null);
  const [voiceInfo, setVoiceInfo] = useState(() => getVoiceSummary());

  // --- LIVE MULTIPLAYER SOCKET.IO STATE ---
  const [roomCode, setRoomCode] = useState('ALPHA1');
  const [mpRoom, setMpRoom] = useState(null);
  const [mpMessage, setMpMessage] = useState('');
  const [mpStory, setMpStory] = useState('');
  const [mpError, setMpError] = useState('');
  const [webrtcAudioOn, setWebrtcAudioOn] = useState(false);
  const [mpTtsOn, setMpTtsOn] = useState(true);

  const socketRef = useRef(null);
  const recognitionRef = useRef(null);
  const localStreamRef = useRef(null);
  const peersRef = useRef({});
  const transcriptEndRef = useRef(null);
  const lastSpokenMpMsgIdRef = useRef(null);
  const stateRef = useRef({});

  const selectedTopic = content.gdTopics.find((t) => t.id === selectedTopicId) || content.gdTopics[0];
  const selectedStimulus = content.ppdtStimuli.find((s) => s.id === selectedStimulusId) || content.ppdtStimuli[0];

  stateRef.current = {
    stage,
    gdPhase,
    autoFlowEnabled,
    aiBusy,
    isSpeakingAudio,
    transcript,
    mode,
    selectedTopic,
    selectedStimulus,
    userStory,
    candidateName,
    candidateChest,
    ttsEnabled
  };

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, mpRoom?.transcript]);

  useEffect(() => {
    const t = setTimeout(() => setVoiceInfo(getVoiceSummary()), 500);
    return () => {
      clearTimeout(t);
      stopSpeaking();
    };
  }, []);

  const playPersonaVoice = (personaId, text, force = false) => {
    if (!force && !stateRef.current.ttsEnabled) return;
    speakPersona(personaId, text, {
      onStart: () => {
        setActiveSpeakerId(personaId);
        setIsSpeakingAudio(true);
      },
      onEnd: () => {
        setIsSpeakingAudio(false);
        setActiveSpeakerId(null);
      }
    });
  };

  // Prep timer (4:00 PPDT)
  useEffect(() => {
    if (stage !== 'prep') return undefined;
    const id = setInterval(() => {
      setPrepTimeLeft((prev) => {
        if (prev <= 1) {
          enterLiveArena();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [stage]);

  // Live Arena countdown timers
  useEffect(() => {
    if (stage !== 'live') return undefined;
    const id = setInterval(() => {
      setGdTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
      if (gdPhase === 'narration') {
        setNarrationTimeLeft((prev) => {
          if (prev <= 1) {
            setGdPhase('gd');
            const bannerTxt = 'GTO Moderator: 1-minute narration complete. Open Group Discussion begins now!';
            setGtoBanner({ type: 'positive', text: bannerTxt });
            if (stateRef.current.ttsEnabled) {
              playPersonaVoice('gto', 'One minute narration complete. Gentlemen and ladies, open group discussion begins now.');
            }
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [stage, gdPhase]);

  // Autonomous Multi-Agent GD Flow: AI members discuss naturally every ~10s during Open GD
  useEffect(() => {
    if (stage !== 'live' || gdPhase !== 'gd' || !autoFlowEnabled) return undefined;
    const id = setInterval(async () => {
      const s = stateRef.current;
      if (s.aiBusy || s.isSpeakingAudio || s.transcript.length >= 24) return;
      setAiBusy(true);
      try {
        const resp = await api.gdAgentTurn({
          mode: s.mode,
          topicTitle: s.selectedTopic.title,
          leads: s.selectedTopic.leads,
          ppdtStimulus: s.selectedStimulus,
          userStory: s.userStory,
          transcript: s.transcript,
          actionType: 'auto_flow',
          userMessage: '',
          candidateName: s.candidateName,
          candidateChest: s.candidateChest
        });

        const agentEntry = {
          id: `a-${Date.now()}`,
          senderId: resp.persona.id,
          chest: resp.persona.chest,
          name: resp.persona.name,
          archetype: resp.persona.archetype,
          text: resp.reply
        };
        setTranscript((prev) => [...prev, agentEntry]);
        setGtoBanner({ type: resp.gtoAlertType || 'info', text: resp.gtoObservation });
        playPersonaVoice(resp.persona.id, resp.reply);
      } catch {
        // silent retry next interval
      } finally {
        setAiBusy(false);
      }
    }, 10000);
    return () => clearInterval(id);
  }, [stage, gdPhase, autoFlowEnabled]);

  const enterLiveArena = () => {
    unlockAudio();
    setStage('live');
    setCoachTip(null);
    const initialPhase = mode === 'ppdt' ? 'narration' : 'gd';
    setGdPhase(initialPhase);
    setGdTimeLeft(600);
    setNarrationTimeLeft(60);

    const openerText =
      mode === 'ppdt'
        ? `Friends, I perceived 3 characters in ${selectedStimulus.title}. Once Chest ${candidateChest} narrates, let us quickly align on a common hero and objective.`
        : `Friends, let us structure our discussion on ${selectedTopic.title} around practical feasibility and national capability.`;

    const introBanner =
      mode === 'ppdt'
        ? `GTO Moderator: Individual 1-minute narration started. Chest #${candidateChest} (${candidateName}), present your theme and action plan.`
        : `GTO Moderator: Direct GD opened on "${selectedTopic.title}". AI group members are live and audible.`;
    setGtoBanner({ type: 'info', text: introBanner });

    setTranscript([
      {
        id: 'sys-1',
        senderId: 'ananya',
        chest: 7,
        name: 'Ananya',
        archetype: 'Consensus-Builder',
        text: openerText
      }
    ]);

    setTimeout(() => {
      playPersonaVoice('ananya', openerText);
    }, 150);
  };

  const startAiArena = () => {
    unlockAudio();
    setGdReport(null);
    setTranscript([]);
    if (mode === 'ppdt') {
      setPrepTimeLeft(240);
      setStage('prep');
    } else {
      enterLiveArena();
    }
  };

  const sendUserTurn = async (textOverride = null, actionType = 'normal') => {
    const text = (textOverride ?? inputMsg).trim();
    if (!text || aiBusy) return;

    stopSpeaking();
    const userEntry = {
      id: `u-${Date.now()}`,
      senderId: 'user',
      chest: Number(candidateChest) || 14,
      name: candidateName || 'You',
      archetype: 'Candidate',
      actionType,
      text
    };
    const nextTranscript = [...transcript, userEntry];
    setTranscript(nextTranscript);
    if (!textOverride) setInputMsg('');
    setActiveSpeakerId('user');
    setAiBusy(true);

    try {
      const resp = await api.gdAgentTurn({
        mode,
        topicTitle: selectedTopic.title,
        leads: selectedTopic.leads,
        ppdtStimulus: selectedStimulus,
        userStory,
        transcript: nextTranscript,
        actionType,
        userMessage: text,
        candidateName,
        candidateChest
      });

      const agentEntry = {
        id: `a-${Date.now()}`,
        senderId: resp.persona.id,
        chest: resp.persona.chest,
        name: resp.persona.name,
        archetype: resp.persona.archetype,
        text: resp.reply
      };
      setTranscript((prev) => [...prev, agentEntry]);
      setGtoBanner({ type: resp.gtoAlertType || 'info', text: resp.gtoObservation });
      playPersonaVoice(resp.persona.id, resp.reply);
    } catch (err) {
      setGtoBanner({ type: 'warning', text: `Arena error: ${err.message}` });
    } finally {
      setAiBusy(false);
    }
  };

  const askAiCoach = async () => {
    setCoachLoading(true);
    try {
      const tip = await api.gdCoachTip({
        mode,
        topicTitle: selectedTopic.title,
        leads: selectedTopic.leads,
        ppdtStimulus: selectedStimulus,
        userStory,
        transcript,
        candidateChest
      });
      setCoachTip(tip);
    } catch (err) {
      setGtoBanner({ type: 'warning', text: `AI Coach error: ${err.message}` });
    } finally {
      setCoachLoading(false);
    }
  };

  const finishArenaSession = async () => {
    stopSpeaking();
    setAiBusy(true);
    try {
      const res = await api.evaluateGd({
        mode,
        topicTitle: mode === 'ppdt' ? selectedStimulus.title : selectedTopic.title,
        transcript,
        userStory,
        candidateChest
      });
      setGdReport(res.evaluation);
      setStage('report');
      onSessionSaved?.();
    } catch (err) {
      setGtoBanner({ type: 'warning', text: err.message });
    } finally {
      setAiBusy(false);
    }
  };

  const toggleVoiceDictation = (onResult) => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setGtoBanner({ type: 'warning', text: 'SpeechRecognition API not supported in this browser; please type your turn.' });
      return;
    }
    if (micListening) {
      recognitionRef.current?.stop();
      setMicListening(false);
      return;
    }
    stopSpeaking();
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const spoken = e.results[0]?.[0]?.transcript || '';
      if (spoken) onResult(spoken);
    };
    rec.onend = () => setMicListening(false);
    recognitionRef.current = rec;
    setMicListening(true);
    rec.start();
  };

  // --- LIVE MULTIPLAYER SOCKET.IO HANDLERS ---
  const joinMultiplayerRoom = () => {
    unlockAudio();
    setMpError('');
    if (socketRef.current) socketRef.current.disconnect();
    const sock = createArenaSocket();
    socketRef.current = sock;

    sock.on('connect', () => {
      sock.emit('room:join', {
        code: roomCode,
        name: candidateName,
        chest: Number(candidateChest) || 14,
        mode: 'ppdt'
      });
    });

    sock.on('room:state', (state) => {
      setMpRoom(state);
      const last = state.transcript?.[state.transcript.length - 1];
      if (
        last &&
        last.id !== lastSpokenMpMsgIdRef.current &&
        last.senderId !== sock.id &&
        mpTtsOn
      ) {
        lastSpokenMpMsgIdRef.current = last.id;
        speakPersona('meera', `Chest ${last.chest} says: ${last.text}`);
      }
    });

    sock.on('room:error', (msg) => setMpError(msg));

    sock.on('webrtc:signal', async ({ from, signal }) => {
      try {
        let pc = peersRef.current[from];
        if (!pc) {
          pc = createPeerConnection(from, sock);
        }
        if (signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (signal.sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sock.emit('webrtc:signal', { to: from, signal: { sdp: pc.localDescription } });
          }
        } else if (signal.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        }
      } catch {
        // Ignore transient ICE errors
      }
    });
  };

  const createPeerConnection = (targetId, sock) => {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => pc.addTrack(t, localStreamRef.current));
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sock.emit('webrtc:signal', { to: targetId, signal: { candidate: e.candidate } });
      }
    };
    pc.ontrack = (e) => {
      const audio = document.createElement('audio');
      audio.srcObject = e.streams[0];
      audio.autoplay = true;
    };
    peersRef.current[targetId] = pc;
    return pc;
  };

  const toggleWebRtcAudio = async () => {
    if (webrtcAudioOn) {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setWebrtcAudioOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      setWebrtcAudioOn(true);
      const sock = socketRef.current;
      if (sock && mpRoom) {
        for (const p of mpRoom.participants) {
          if (p.id !== sock.id) {
            const pc = createPeerConnection(p.id, sock);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sock.emit('webrtc:signal', { to: p.id, signal: { sdp: pc.localDescription } });
          }
        }
      }
    } catch (err) {
      setMpError(`Microphone access denied: ${err.message}`);
    }
  };

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      stopSpeaking();
    };
  }, []);

  const allMembers = [
    {
      id: 'user',
      chest: Number(candidateChest) || 14,
      name: candidateName || 'You',
      archetype: 'You (Candidate)',
      badgeColor: 'emerald'
    },
    ...content.aiPersonas
  ];

  const turnCountById = transcript.reduce((acc, m) => {
    acc[m.senderId] = (acc[m.senderId] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-lime-400 text-xs font-semibold uppercase tracking-widest">
            <Users className="w-4 h-4" /> Module 2 • Stage I & II Group Testing
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-1">SSB Multi-Agent & Live PPDT / GD Arena</h1>
          <p className="text-sm text-slate-400">
            Practice with audible AI SSB group members (distinct voices + real-time AI Coach) or join a live 6–10 peer room.
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-800 bg-slate-900/90 p-1">
          <button
            onClick={() => setArenaTab('ai')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              arenaTab === 'ai' ? 'bg-lime-700 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Solo Multi-Agent AI Room
          </button>
          <button
            onClick={() => setArenaTab('multiplayer')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 ${
              arenaTab === 'multiplayer' ? 'bg-lime-700 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" /> Live Peer Room (Socket.io)
          </button>
        </div>
      </div>

      {/* ================= MULTI-AGENT AI ARENA ================= */}
      {arenaTab === 'ai' && stage === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={() => setMode('ppdt')}
                className={`text-left rounded-2xl border p-5 transition-all ${
                  mode === 'ppdt'
                    ? 'border-lime-600 bg-lime-700/10 shadow-lg'
                    : 'border-slate-800 glass-panel hover:border-slate-700'
                }`}
              >
                <p className="font-bold text-white">PPDT Picture & Consensus</p>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Observe hazy tactical illustration → 4-min story prep → 1-min narration → reach a common group story.
                </p>
              </button>
              <button
                onClick={() => setMode('gd')}
                className={`text-left rounded-2xl border p-5 transition-all ${
                  mode === 'gd'
                    ? 'border-lime-600 bg-lime-700/10 shadow-lg'
                    : 'border-slate-800 glass-panel hover:border-slate-700'
                }`}
              >
                <p className="font-bold text-white">Direct GTO Group Discussion</p>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Jump directly into a 10-minute high-tempo audible GD with 5 AI voices, auto-flow debate, and AI GTO Coach.
                </p>
              </button>
            </div>

            {mode === 'ppdt' ? (
              <div className="rounded-2xl border border-slate-800 glass-panel p-5 space-y-3">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Select PPDT Stimulus
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {content.ppdtStimuli.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setSelectedStimulusId(s.id)}
                      className={`text-left rounded-xl border p-3 text-xs transition ${
                        selectedStimulusId === s.id
                          ? 'border-lime-600 bg-lime-700/15 text-white'
                          : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <p className="font-bold">{s.title}</p>
                      <p className="text-[11px] opacity-80 mt-1">{s.defaultCharacters}</p>
                    </button>
                  ))}
                </div>
                <HazyStimulus scene={selectedStimulus.scene} title={selectedStimulus.title} />
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 glass-panel p-5 space-y-3">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Choose Curated GTO Discussion Topic
                </label>
                <div className="space-y-2.5">
                  {content.gdTopics.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSelectedTopicId(t.id)}
                      className={`w-full text-left rounded-xl border p-4 transition ${
                        selectedTopicId === t.id
                          ? 'border-lime-600 bg-lime-700/10'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <p className="text-sm font-bold text-white">{t.title}</p>
                      <p className="text-xs text-slate-400 mt-1">Leads: {t.leads.join(' • ')}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 glass-panel p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <h2 className="text-base font-bold text-white">Candidate Identity & AI Group</h2>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-[11px] text-slate-400">Your Name</label>
                  <input
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    className="w-full mt-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-lime-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Chest #</label>
                  <input
                    value={candidateChest}
                    onChange={(e) => setCandidateChest(e.target.value)}
                    className="w-full mt-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white font-mono focus:border-lime-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  5 Audible AI Group Archetypes
                </p>
                {content.aiPersonas.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-100">
                        Chest #{String(p.chest).padStart(2, '0')} • {p.name}
                      </span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${COLOR_STYLES[p.badgeColor] || COLOR_STYLES.emerald}`}>
                        {p.archetype}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{p.bio}</p>
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={startAiArena}
              className="w-full rounded-xl bg-lime-700 hover:bg-lime-600 py-3 font-bold text-white shadow-lg transition hover:-translate-y-0.5"
            >
              Enter {mode === 'ppdt' ? 'PPDT Briefing & Prep' : 'Live Audible GD Arena'}
            </button>
          </div>
        </div>
      )}

      {arenaTab === 'ai' && stage === 'prep' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-amber-400 uppercase">PPDT Story Preparation</span>
              <CountdownRing seconds={prepTimeLeft} totalSeconds={240} label="PREP" size={64} />
            </div>
            <HazyStimulus scene={selectedStimulus.scene} title={selectedStimulus.title} hint={selectedStimulus.description} showHint />
          </div>
          <div className="rounded-2xl border border-slate-800 glass-panel p-5 flex flex-col space-y-3">
            <h3 className="font-bold text-white">Write Your PPDT Story & Action Box</h3>
            <p className="text-xs text-slate-400">Note Age, Sex, Mood of characters + What led to scene, Action, and Outcome.</p>
            <textarea
              value={userStory}
              onChange={(e) => setUserStory(e.target.value)}
              placeholder="E.g., 3 young NCC cadets (21M, Positive) noticed..."
              className="lined-paper flex-1 min-h-60 rounded-xl border border-slate-700 px-4 text-sm focus:border-lime-500 focus:outline-none"
            />
            <button
              onClick={enterLiveArena}
              className="rounded-xl bg-lime-700 hover:bg-lime-600 py-2.5 text-sm font-bold text-white shadow-lg"
            >
              Proceed to Live 6-Member Audible Arena →
            </button>
          </div>
        </div>
      )}

      {arenaTab === 'ai' && stage === 'live' && (
        <div className="space-y-4">
          {/* Status, Voice & Auto-Flow Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 glass-panel p-4">
            <div className="flex flex-wrap items-center gap-3">
              <CountdownRing seconds={gdTimeLeft} totalSeconds={600} label="GD ARENA" size={64} />
              <div className="flex rounded-xl border border-slate-700 bg-slate-950 p-1 text-xs">
                <button
                  onClick={() => setGdPhase('narration')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    gdPhase === 'narration' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Phase 1: Narration ({formatTimer(narrationTimeLeft)})
                </button>
                <button
                  onClick={() => setGdPhase('gd')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    gdPhase === 'gd' ? 'bg-lime-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Phase 2: Open GD
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  const next = !ttsEnabled;
                  setTtsEnabled(next);
                  if (!next) stopSpeaking();
                  else unlockAudio('Voices enabled.');
                }}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  ttsEnabled ? 'border-lime-600 bg-lime-700/20 text-lime-300' : 'border-slate-700 text-slate-400'
                }`}
              >
                {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                AI Voices {ttsEnabled ? 'ON' : 'OFF'}
              </button>

              <button
                onClick={() => {
                  unlockAudio();
                  playPersonaVoice(
                    'vikram',
                    'Vikram here! Checking speaker audio—we are ready for group discussion.',
                    true
                  );
                }}
                className="rounded-xl border border-slate-700 bg-slate-950 hover:border-lime-600/50 px-3 py-2 text-xs font-semibold text-slate-200"
                title={`Browser voices detected: ${voiceInfo.englishVoices}`}
              >
                🔊 Test Voice
              </button>

              <button
                onClick={() => setAutoFlowEnabled((v) => !v)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  autoFlowEnabled
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-slate-700 text-slate-400'
                }`}
              >
                {autoFlowEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                Auto-Debate {autoFlowEnabled ? 'LIVE' : 'PAUSED'}
              </button>

              <button
                onClick={finishArenaSession}
                disabled={aiBusy}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white"
              >
                End & Get OLQ Report
              </button>
            </div>
          </div>

          {/* GTO Moderator Banner */}
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-2.5 transition-colors ${
              gtoBanner.type === 'warning'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : gtoBanner.type === 'positive'
                ? 'border-lime-500/40 bg-lime-500/10 text-lime-200'
                : 'border-sky-500/40 bg-sky-500/10 text-sky-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{gtoBanner.text}</span>
            </div>
            {isSpeakingAudio && (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-lime-700/30 text-lime-300 shrink-0 animate-pulse">
                SPEAKING AUDIO...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Semi-Circular GTO Seating Ring + Quick Actions + AI Coach */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    SSB Semi-Circular Group Seating
                  </h3>
                  <span className="text-[10px] font-mono text-lime-400">
                    {voiceInfo.supported ? `${voiceInfo.englishVoices} VOICES READY` : 'TEXT MODE'}
                  </span>
                </div>

                <div className="mx-auto w-36 rounded-b-2xl border border-t-0 border-slate-700 bg-slate-950 py-1.5 text-center text-[10px] font-mono text-slate-400">
                  GTO ASSESSOR DESK
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  {allMembers.map((m) => {
                    const speaking = activeSpeakerId === m.id;
                    const badgeStyle = COLOR_STYLES[m.badgeColor] || COLOR_STYLES.emerald;
                    const turns = turnCountById[m.id] || 0;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-2xl border p-3 transition-all duration-300 ${
                          speaking
                            ? 'border-lime-400 bg-lime-700/20 shadow-lg scale-[1.02]'
                            : 'border-slate-800 bg-slate-950/75'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle}`}>
                            #{String(m.chest).padStart(2, '0')}
                          </span>
                          {speaking ? (
                            <div className="flex items-end gap-0.5 h-4">
                              <span className="w-1 h-4 bg-lime-400 rounded-full animate-voice-bar-1 origin-bottom" />
                              <span className="w-1 h-4 bg-lime-400 rounded-full animate-voice-bar-2 origin-bottom" />
                              <span className="w-1 h-4 bg-lime-400 rounded-full animate-voice-bar-3 origin-bottom" />
                            </div>
                          ) : (
                            <span className="text-[10px] font-mono text-slate-500">{turns} turns</span>
                          )}
                        </div>
                        <p className="font-bold text-sm text-white mt-2">{m.name}</p>
                        <p className="text-[11px] text-slate-400 truncate">{m.archetype}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* AI Coach Helper */}
              <div className="rounded-2xl border border-lime-600/30 glass-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-lime-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> AI GD Coach
                  </p>
                  <button
                    onClick={askAiCoach}
                    disabled={coachLoading}
                    className="rounded-lg bg-lime-700 hover:bg-lime-600 px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    {coachLoading ? 'Analyzing...' : 'Suggest My Next Point'}
                  </button>
                </div>

                {coachTip ? (
                  <div className="space-y-2 text-xs">
                    <p className="font-bold text-white">{coachTip.tacticalMove}</p>
                    <p className="text-slate-400">{coachTip.reason}</p>
                    <div className="space-y-1.5 pt-1">
                      {coachTip.suggestedLines?.map((line, i) => (
                        <button
                          key={i}
                          onClick={() => setInputMsg(line)}
                          className="w-full text-left rounded-xl border border-slate-700 bg-slate-950 hover:border-lime-500/60 p-2.5 text-[11px] text-slate-200 transition"
                        >
                          💬 "{line}" <span className="text-lime-400 font-semibold ml-1">(Click to use)</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Need help breaking into a noisy exchange? Click "Suggest My Next Point" for real-time AI coaching tailored to the room.
                  </p>
                )}
              </div>

              {/* Tactical Leadership Quick Actions */}
              <div className="rounded-2xl border border-slate-800 glass-panel p-4 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Quick Leadership Interventions
                </p>
                <button
                  disabled={aiBusy}
                  onClick={() =>
                    sendUserTurn(
                      'Friends, excuse me for a moment—let us hear each viewpoint calmly and stick to our core objective.',
                      'interject'
                    )
                  }
                  className="w-full text-left rounded-xl border border-slate-700 bg-slate-950/80 hover:border-amber-500/60 px-3.5 py-2 text-xs text-slate-200 transition"
                >
                  ⚡ Politely Interject Fish Market
                </button>
                <button
                  disabled={aiBusy}
                  onClick={() =>
                    sendUserTurn(
                      'Chest #22 Siddharth, you have been observing closely—we would love to hear your perspective before we finalize.',
                      'invite_quiet'
                    )
                  }
                  className="w-full text-left rounded-xl border border-slate-700 bg-slate-950/80 hover:border-violet-500/60 px-3.5 py-2 text-xs text-slate-200 transition"
                >
                  🤝 Invite Quiet Chest #22 (Siddharth)
                </button>
                <button
                  disabled={aiBusy}
                  onClick={() =>
                    sendUserTurn(
                      'Let us summarize our common consensus: prioritize life safety and immediate practical resources, then assign clear group roles.',
                      'summarize'
                    )
                  }
                  className="w-full text-left rounded-xl border border-slate-700 bg-slate-950/80 hover:border-lime-500/60 px-3.5 py-2 text-xs text-slate-200 transition"
                >
                  🧭 Summarize & Build Consensus
                </button>
              </div>
            </div>

            {/* Live Transcript & Input */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-800 glass-panel flex flex-col h-[620px]">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-white truncate pr-2">
                  {mode === 'ppdt' ? `PPDT Consensus: ${selectedStimulus.title}` : selectedTopic.title}
                </span>
                <span className="font-mono text-slate-400 shrink-0">{transcript.length} turns</span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {transcript.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl p-3.5 text-sm border transition ${
                      m.senderId === 'user'
                        ? 'border-lime-600/40 bg-lime-700/10 ml-6'
                        : 'border-slate-800 bg-slate-950/80 mr-6'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1 gap-2">
                      <span className="font-bold text-slate-100">
                        Chest #{String(m.chest).padStart(2, '0')} • {m.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-400">{m.archetype}</span>
                        {m.senderId !== 'user' && (
                          <button
                            type="button"
                            onClick={() => playPersonaVoice(m.senderId, m.text, true)}
                            title="Play voice aloud"
                            className="p-1 rounded-lg border border-slate-700 hover:border-lime-500 text-lime-400"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-200 text-xs sm:text-sm leading-relaxed">{m.text}</p>
                  </div>
                ))}
                {aiBusy && (
                  <p className="text-xs font-mono text-lime-400 animate-pulse">
                    AI group member formulating response...
                  </p>
                )}
                <div ref={transcriptEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendUserTurn();
                }}
                className="p-3 border-t border-slate-800 flex gap-2"
              >
                <button
                  type="button"
                  onClick={() => toggleVoiceDictation((spoken) => setInputMsg((prev) => `${prev} ${spoken}`.trim()))}
                  className={`rounded-xl border px-3 py-2.5 transition ${
                    micListening
                      ? 'border-rose-500 bg-rose-500/20 text-rose-300 animate-pulse'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
                  }`}
                  title="Dictate via microphone"
                >
                  {micListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  value={inputMsg}
                  onChange={(e) => setInputMsg(e.target.value)}
                  placeholder="Speak / type your GD point or PPDT narration..."
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-lime-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={aiBusy}
                  className="rounded-xl bg-lime-700 hover:bg-lime-600 px-4 py-2 text-sm font-semibold text-white flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" /> Speak
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {arenaTab === 'ai' && stage === 'report' && gdReport && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-lime-600/30 glass-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-mono text-lime-400 uppercase">GTO Arena Debrief</span>
                <h2 className="text-xl font-bold text-white">End-of-Session OLQ Assessment Report</h2>
              </div>
              <button
                onClick={() => setStage('setup')}
                className="flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" /> New Arena Session
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                <p className="text-xs text-slate-400">Power of Expression</p>
                <p className="text-2xl font-black text-lime-400 mt-1">
                  {gdReport.olqBreakdown?.powerOfExpression}/10
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                <p className="text-xs text-slate-400">Cooperation & Group Influence</p>
                <p className="text-2xl font-black text-sky-400 mt-1">
                  {gdReport.olqBreakdown?.cooperationAndGroupInfluence}/10
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                <p className="text-xs text-slate-400">Social Adaptability</p>
                <p className="text-2xl font-black text-violet-400 mt-1">
                  {gdReport.olqBreakdown?.socialAdaptability}/10
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2">
                <p className="text-xs font-bold uppercase text-lime-400">GTO Observations</p>
                {gdReport.observations?.map((obs, idx) => (
                  <p key={idx} className="text-xs text-slate-300">• {obs}</p>
                ))}
                <p className="text-[11px] text-slate-400 pt-1">
                  Speaking Pace: {gdReport.metrics?.estimatedWpm} WPM • Fillers: {gdReport.metrics?.fillerCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2">
                <p className="text-xs font-bold uppercase text-sky-400">Logged Candidate Quotes</p>
                {gdReport.loggedQuotes?.length ? (
                  gdReport.loggedQuotes.map((q, idx) => (
                    <p key={idx} className="text-xs text-slate-300 italic">"{q}"</p>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">No spoken quotes logged.</p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 glass-panel p-6">
            <h3 className="text-base font-bold text-white mb-4">15 OLQ Projection</h3>
            <OlqBadgeGrid olqScores={gdReport.olqScores} olqList={content.olqList} />
          </div>
        </div>
      )}

      {/* ================= LIVE MULTIPLAYER SOCKET.IO ROOM ================= */}
      {arenaTab === 'multiplayer' && (
        <div className="space-y-5">
          {!mpRoom ? (
            <div className="max-w-xl rounded-2xl border border-slate-800 glass-panel p-6 space-y-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Radio className="w-5 h-5 text-lime-400" /> Join or Create Live 6–10 Candidate Room
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Open another browser tab with the same Room Code to test real-time Socket.io turn timers, AI GTO interruption alerts, consensus voting, and WebRTC + TTS voice.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Room Code</label>
                  <input
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    className="w-full mt-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Your Name</label>
                  <input
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    className="w-full mt-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Chest #</label>
                  <input
                    value={candidateChest}
                    onChange={(e) => setCandidateChest(e.target.value)}
                    className="w-full mt-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
              </div>
              {mpError && <p className="text-xs text-rose-400">{mpError}</p>}
              <button
                onClick={joinMultiplayerRoom}
                className="rounded-xl bg-lime-700 hover:bg-lime-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg"
              >
                Connect to Live Room
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 glass-panel p-4">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-lime-400">ROOM {mpRoom.code}</span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-800 text-xs font-semibold uppercase text-slate-200">
                    Phase: {mpRoom.phase}
                  </span>
                  <span className="font-mono text-base font-bold text-amber-400">
                    {formatTimer(mpRoom.timeLeft)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setMpTtsOn((v) => !v)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 ${
                      mpTtsOn ? 'border-lime-600 bg-lime-700/15 text-lime-300' : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Read Peers Aloud
                  </button>
                  <button
                    onClick={toggleWebRtcAudio}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 ${
                      webrtcAudioOn
                        ? 'border-lime-500 bg-lime-500/15 text-lime-300'
                        : 'border-slate-700 text-slate-300'
                    }`}
                  >
                    {webrtcAudioOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                    WebRTC Mic {webrtcAudioOn ? 'Live' : 'Off'}
                  </button>
                  {mpRoom.phase === 'lobby' && (
                    <button
                      onClick={() => socketRef.current.emit('room:start', { code: mpRoom.code, mode: 'ppdt' })}
                      className="rounded-xl bg-lime-700 hover:bg-lime-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Start PPDT Session
                    </button>
                  )}
                  <button
                    onClick={() => socketRef.current.emit('room:advance_phase', { code: mpRoom.code, phase: 'gd' })}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200"
                  >
                    Jump to GD
                  </button>
                  <button
                    onClick={() => socketRef.current.emit('room:advance_phase', { code: mpRoom.code, phase: 'voting' })}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200"
                  >
                    Open Consensus Vote
                  </button>
                </div>
              </div>

              <div
                className={`rounded-xl border px-4 py-2.5 text-xs ${
                  mpRoom.gtoBanner?.type === 'warning'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    : 'border-sky-500/40 bg-sky-500/10 text-sky-200'
                }`}
              >
                {mpRoom.gtoBanner?.text}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase text-slate-400">
                    Live Candidates ({mpRoom.participants.length}/10)
                  </h3>
                  {mpRoom.participants.map((p) => (
                    <div
                      key={p.id}
                      className={`rounded-xl border p-3 flex items-center justify-between text-xs ${
                        mpRoom.currentNarratorId === p.id
                          ? 'border-lime-400 bg-lime-500/10'
                          : 'border-slate-800 bg-slate-900/80'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-white">
                          Chest #{p.chest} • {p.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {p.hasStory ? 'Story submitted' : 'Pending story'} • Votes: {p.votes}
                        </p>
                      </div>
                      {mpRoom.phase === 'voting' && (
                        <button
                          onClick={() =>
                            socketRef.current.emit('room:vote', {
                              code: mpRoom.code,
                              targetParticipantId: p.id
                            })
                          }
                          className="rounded-lg bg-lime-700/20 border border-lime-600/40 px-2.5 py-1 text-lime-300 flex items-center gap-1"
                        >
                          <ThumbsUp className="w-3 h-3" /> Vote
                        </button>
                      )}
                    </div>
                  ))}

                  {(mpRoom.phase === 'viewing' || mpRoom.phase === 'writing') && mpRoom.stimulus && (
                    <div className="space-y-2">
                      <HazyStimulus scene={mpRoom.stimulus.scene} title={mpRoom.stimulus.title} />
                      <textarea
                        rows={4}
                        value={mpStory}
                        onChange={(e) => setMpStory(e.target.value)}
                        placeholder="Write your PPDT story..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white"
                      />
                      <button
                        onClick={() => socketRef.current.emit('room:submit_story', { code: mpRoom.code, story: mpStory })}
                        className="w-full rounded-xl bg-sky-600 hover:bg-sky-500 py-2 text-xs font-bold text-white"
                      >
                        Lock PPDT Story
                      </button>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-2 rounded-2xl border border-slate-800 glass-panel flex flex-col h-[460px]">
                  <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-white flex items-center gap-2">
                    <MessageSquarePlus className="w-4 h-4 text-lime-400" /> Live Peer Transcript
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                    {mpRoom.transcript.map((m) => (
                      <div key={m.id} className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs">
                        <span className="font-bold text-lime-400">
                          Chest #{m.chest} ({m.name}):
                        </span>{' '}
                        <span className="text-slate-200">{m.text}</span>
                      </div>
                    ))}
                    <div ref={transcriptEndRef} />
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!mpMessage.trim()) return;
                      socketRef.current.emit('room:speak', { code: mpRoom.code, text: mpMessage });
                      setMpMessage('');
                    }}
                    className="p-3 border-t border-slate-800 flex gap-2"
                  >
                    <input
                      value={mpMessage}
                      onChange={(e) => setMpMessage(e.target.value)}
                      placeholder="Speak in live peer room..."
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                    <button type="submit" className="rounded-xl bg-lime-700 px-4 py-2 text-sm font-semibold text-white">
                      Send
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
