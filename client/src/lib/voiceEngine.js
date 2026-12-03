// Multi-persona Web Speech API TTS Engine with Chrome/Edge reliability fixes

export const PERSONA_VOICE_PROFILES = {
  vikram: { label: 'Vikram (#03)', gender: 'male', pitch: 0.84, rate: 1.15 },
  ananya: { label: 'Ananya (#07)', gender: 'female', pitch: 1.14, rate: 1.01 },
  rohan: { label: 'Rohan (#11)', gender: 'male', pitch: 1.06, rate: 1.17 },
  meera: { label: 'Meera (#18)', gender: 'female', pitch: 1.1, rate: 1.04 },
  siddharth: { label: 'Siddharth (#22)', gender: 'male', pitch: 0.92, rate: 0.94 },
  gto: { label: 'GTO Moderator', gender: 'male', pitch: 0.88, rate: 1.0 },
  io: { label: 'Interviewing Officer', gender: 'male', pitch: 0.86, rate: 0.98 }
};

let cachedVoices = [];

function refreshVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  const list = window.speechSynthesis.getVoices();
  if (list && list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  refreshVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    refreshVoices();
  };
}

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getVoiceSummary() {
  const voices = refreshVoices();
  const enVoices = voices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  return {
    supported: isSpeechSupported(),
    totalVoices: voices.length,
    englishVoices: enVoices.length
  };
}

function pickVoiceForGender(gender) {
  const voices = refreshVoices();
  if (!voices.length) return null;

  const english = voices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  const pool = english.length ? english : voices;

  const femaleHints = /female|zira|heera|neerja|samantha|victoria|karen|hazel|susan|aria|jenny|natasha|google uk english female/i;
  const maleHints = /male|david|mark|ravi|prabhat|rishi|daniel|alex|george|guy|ryan|google uk english male/i;

  if (gender === 'female') {
    const match = pool.find((v) => femaleHints.test(v.name));
    if (match) return match;
    return pool[Math.min(1, pool.length - 1)];
  }

  const match = pool.find((v) => maleHints.test(v.name));
  if (match) return match;
  return pool[0];
}

export function stopSpeaking() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function unlockAudio(silentText = 'GTO Arena ready.') {
  if (!isSpeechSupported()) return false;
  try {
    refreshVoices();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(silentText);
    u.volume = 0.25;
    u.rate = 1.25;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export function speakPersona(personaId, text, { onStart, onEnd, onError } = {}) {
  if (!isSpeechSupported() || !text?.trim()) {
    onEnd?.();
    return false;
  }

  const profile = PERSONA_VOICE_PROFILES[personaId] || PERSONA_VOICE_PROFILES.ananya;

  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const utter = new SpeechSynthesisUtterance(text);
    const chosenVoice = pickVoiceForGender(profile.gender);
    if (chosenVoice) utter.voice = chosenVoice;
    utter.lang = chosenVoice?.lang || 'en-IN';
    utter.pitch = profile.pitch;
    utter.rate = profile.rate;
    utter.volume = 1.0;

    let settled = false;
    const finish = (cb) => {
      if (settled) return;
      settled = true;
      cb?.();
    };

    utter.onstart = () => onStart?.();
    utter.onend = () => finish(onEnd);
    utter.onerror = (e) => {
      finish(onError || onEnd);
      if (e?.error === 'not-allowed') {
        console.warn('SpeechSynthesis blocked until user interaction.');
      }
    };

    // Short delay avoids Chrome canceling the newly queued utterance
    setTimeout(() => {
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        finish(onEnd);
      }
    }, 60);

    // Safety fallback timer in case Chrome drops onend on long utterances
    setTimeout(() => finish(onEnd), Math.max(5000, text.length * 90));
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
