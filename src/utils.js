const STORAGE_KEY = 'vocab_garden_mastered_v1';
const STAR_KEY = 'vocab_garden_starred_v1';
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

export function getStarredSet() {
  try {
    const raw = localStorage.getItem(STAR_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function toggleStarred(clusterId) {
  const set = getStarredSet();
  if (set.has(clusterId)) set.delete(clusterId);
  else set.add(clusterId);
  try {
    localStorage.setItem(STAR_KEY, JSON.stringify([...set]));
  } catch {
    // ignore
  }
  return set.has(clusterId);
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

export function burstConfetti(anchorEl = null) {
  if (typeof document === 'undefined') return;
  const colors = ['#2563eb', '#059669', '#7c3aed', '#d97706', '#db2777'];
  let cx = window.innerWidth / 2;
  let cy = window.innerHeight / 3;
  if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
    const rect = anchorEl.getBoundingClientRect();
    cx = rect.left + rect.width / 2;
    cy = rect.top + rect.height / 2;
  }
  for (let i = 0; i < 14; i += 1) {
    const dot = document.createElement('span');
    dot.className = 'confetti-dot';
    const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.35;
    const dist = 42 + Math.random() * 58;
    dot.style.left = `${cx}px`;
    dot.style.top = `${cy}px`;
    dot.style.background = colors[i % colors.length];
    dot.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    dot.style.setProperty('--dy', `${Math.sin(angle) * dist - 18}px`);
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 750);
  }
}
