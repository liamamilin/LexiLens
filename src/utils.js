const STORAGE_KEY = 'vocab_garden_mastered_v1';
const STAR_KEY = 'vocab_garden_starred_v1';
const MISTAKE_KEY = 'vocab_garden_mistakes_v1';
const RATE_KEY = 'vocab_garden_speech_rate_v1';
const ACCENT_KEY = 'vocab_garden_speech_accent_v1';
const THEME_KEY = 'vocab_garden_theme_v1';
const LAST_CLUSTER_KEY = 'vocab_garden_last_cluster_v1';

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

export function getMistakeSet() {
  try {
    const raw = localStorage.getItem(MISTAKE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function addMistake(clusterId) {
  if (!clusterId) return getMistakeSet();
  const set = getMistakeSet();
  set.add(clusterId);
  try {
    localStorage.setItem(MISTAKE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore
  }
  return set;
}

export function removeMistake(clusterId) {
  if (!clusterId) return getMistakeSet();
  const set = getMistakeSet();
  if (set.delete(clusterId)) {
    try {
      localStorage.setItem(MISTAKE_KEY, JSON.stringify([...set]));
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

export function getSpeechAccent() {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    if (v === 'en-GB' || v === 'en-US') return v;
  } catch {
    // ignore
  }
  return 'en-US';
}

export function toggleSpeechAccent() {
  const next = getSpeechAccent() === 'en-US' ? 'en-GB' : 'en-US';
  try {
    localStorage.setItem(ACCENT_KEY, next);
  } catch {
    // ignore
  }
  return next;
}

export function getTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'dark' || v === 'light') return v;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
}

export function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignore
  }
  applyTheme(next);
  return next;
}

export function getLastClusterId() {
  try {
    return localStorage.getItem(LAST_CLUSTER_KEY) || null;
  } catch {
    return null;
  }
}

export function setLastClusterId(clusterId) {
  if (!clusterId) return;
  try {
    localStorage.setItem(LAST_CLUSTER_KEY, clusterId);
  } catch {
    // ignore
  }
}

export function exportProgressJson() {
  return JSON.stringify(
    {
      app: 'LexiLens',
      version: 2,
      exportedAt: new Date().toISOString(),
      mastered: [...getMasteredSet()],
      starred: [...getStarredSet()],
      mistakes: [...getMistakeSet()],
      speechRate: getSpeechRate(),
      speechAccent: getSpeechAccent(),
      lastClusterId: getLastClusterId(),
    },
    null,
    2
  );
}

export function importProgressJson(raw) {
  const parsed = JSON.parse(raw);
  if (!parsed || !Array.isArray(parsed.mastered) || !Array.isArray(parsed.starred)) {
    throw new Error('Invalid LexiLens backup format');
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...new Set(parsed.mastered)]));
  localStorage.setItem(STAR_KEY, JSON.stringify([...new Set(parsed.starred)]));
  if (Array.isArray(parsed.mistakes)) {
    localStorage.setItem(MISTAKE_KEY, JSON.stringify([...new Set(parsed.mistakes)]));
  }
  if (parsed.lastClusterId) localStorage.setItem(LAST_CLUSTER_KEY, String(parsed.lastClusterId));
  return {
    masteredCount: parsed.mastered.length,
    starredCount: parsed.starred.length,
  };
}

let activeSpeakBtn = null;

export function speakEnglish(text, triggerEl = null) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    if (activeSpeakBtn) {
      activeSpeakBtn.classList.remove('speaking-active');
      activeSpeakBtn = null;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const accent = getSpeechAccent();
    utter.lang = accent;
    utter.rate = getSpeechRate();
    const voices = window.speechSynthesis.getVoices?.() || [];
    const matchVoice = voices.find((v) => v.lang === accent) || voices.find((v) => v.lang?.startsWith(accent.split('-')[0]));
    if (matchVoice) utter.voice = matchVoice;

    const btn = triggerEl || (document.activeElement?.matches?.('.speak-btn, .colloc-chip') ? document.activeElement : null);
    if (btn) {
      activeSpeakBtn = btn;
      btn.classList.add('speaking-active');
      const clear = () => {
        btn.classList.remove('speaking-active');
        if (activeSpeakBtn === btn) activeSpeakBtn = null;
      };
      utter.onend = clear;
      utter.onerror = clear;
      setTimeout(clear, 4500);
    }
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
