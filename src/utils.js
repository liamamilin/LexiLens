const STORAGE_KEY = 'vocab_garden_mastered_v1';
const RATE_KEY = 'vocab_garden_speech_rate_v1';

export function getMasteredSet() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function toggleMastered(clusterId) {
  const set = getMasteredSet();
  if (set.has(clusterId)) set.delete(clusterId);
  else set.add(clusterId);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage errors in restricted environments
  }
  return set.has(clusterId);
}

export function markMastered(clusterId) {
  const set = getMasteredSet();
  if (!set.has(clusterId)) {
    set.add(clusterId);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
    } catch {
      // ignore
    }
  }
  return set;
}

export function getSpeechRate() {
  try {
    const v = Number(localStorage.getItem(RATE_KEY));
    if (v === 0.72 || v === 0.95) return v;
  } catch {
    // ignore
  }
  return 0.95;
}

export function toggleSpeechRate() {
  const next = getSpeechRate() < 0.85 ? 0.95 : 0.72;
  try {
    localStorage.setItem(RATE_KEY, String(next));
  } catch {
    // ignore
  }
  return next;
}

export function speakEnglish(text) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = getSpeechRate();
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech errors
  }
}
