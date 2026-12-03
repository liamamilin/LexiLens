const STORAGE_KEY = 'vocab_garden_mastered_v1';
const STAR_KEY = 'vocab_garden_starred_v1';
const MISTAKE_KEY = 'vocab_garden_mistakes_v1';
const SRS_KEY = 'vocab_garden_srs_v1';
const STREAK_KEY = 'vocab_garden_streak_v1';
const SFX_KEY = 'vocab_garden_sfx_v1';
const RATE_KEY = 'vocab_garden_speech_rate_v1';
const ACCENT_KEY = 'vocab_garden_speech_accent_v1';
const THEME_KEY = 'vocab_garden_theme_v1';
const LAST_CLUSTER_KEY = 'vocab_garden_last_cluster_v1';

const DAY_MS = 24 * 60 * 60 * 1000;
const SRS_INTERVALS_DAYS = [1, 3, 7, 14, 30];

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getStreakInfo() {
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    if (!raw) return { count: 0, lastDate: null };
    const parsed = JSON.parse(raw);
    const today = todayIso();
    if (!parsed?.lastDate) return { count: 0, lastDate: null };
    const diffDays = Math.round((new Date(`${today}T00:00:00`) - new Date(`${parsed.lastDate}T00:00:00`)) / DAY_MS);
    if (diffDays > 1) return { count: 0, lastDate: parsed.lastDate };
    return { count: Number(parsed.count) || 0, lastDate: parsed.lastDate };
  } catch {
    return { count: 0, lastDate: null };
  }
}

export function touchDailyStreak() {
  try {
    const today = todayIso();
    const cur = getStreakInfo();
    if (cur.lastDate === today && cur.count > 0) return cur;
    let nextCount = 1;
    if (cur.lastDate) {
      const diffDays = Math.round((new Date(`${today}T00:00:00`) - new Date(`${cur.lastDate}T00:00:00`)) / DAY_MS);
      if (diffDays === 1) nextCount = (cur.count || 0) + 1;
    }
    const next = { count: nextCount, lastDate: today };
    localStorage.setItem(STREAK_KEY, JSON.stringify(next));
    return next;
  } catch {
    return { count: 1, lastDate: todayIso() };
  }
}

export function getSrsMap() {
  try {
    const raw = localStorage.getItem(SRS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordReview(clusterId, ok = true) {
  if (!clusterId) return;
  touchDailyStreak();
  try {
    const map = getSrsMap();
    const prev = map[clusterId] || { stage: 0, nextDue: 0 };
    const nextStage = ok ? Math.min(SRS_INTERVALS_DAYS.length - 1, (prev.stage || 0) + 1) : 0;
    const days = SRS_INTERVALS_DAYS[nextStage];
    map[clusterId] = {
      stage: nextStage,
      lastReviewed: Date.now(),
      nextDue: Date.now() + days * DAY_MS,
    };
    localStorage.setItem(SRS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getDueReviewIds(validSet = null) {
  const map = getSrsMap();
  const now = Date.now();
  return Object.entries(map)
    .filter(([id, info]) => info && Number.isFinite(info.nextDue) && info.nextDue <= now && (!validSet || validSet.has(id)))
    .map(([id]) => id);
}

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
  else {
    set.add(clusterId);
    recordReview(clusterId, true);
  }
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
  recordReview(clusterId, true);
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

export function getSoundEnabled() {
  try {
    const v = localStorage.getItem(SFX_KEY);
    if (v === '0') return false;
  } catch {
    // ignore
  }
  return true;
}

export function toggleSoundEnabled() {
  const next = !getSoundEnabled();
  try {
    localStorage.setItem(SFX_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
  if (next) playSfx('pop');
  return next;
}

let audioCtx = null;

export function playSfx(type = 'hit', combo = 1) {
  if (!getSoundEnabled() || typeof window === 'undefined') return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;

    const tone = (freq, startOffset, dur, wave = 'sine', gainPeak = 0.08) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (type === 'hit') {
      const lift = Math.min(5, Math.max(0, combo - 1)) * 45;
      tone(523.25 + lift, 0, 0.11, 'sine', 0.07);
      tone(659.25 + lift, 0.06, 0.16, 'triangle', 0.08);
    } else if (type === 'fanfare') {
      tone(523.25, 0, 0.12, 'triangle', 0.07);
      tone(659.25, 0.08, 0.12, 'triangle', 0.07);
      tone(783.99, 0.16, 0.22, 'sine', 0.085);
    } else if (type === 'miss') {
      tone(210, 0, 0.13, 'triangle', 0.06);
      tone(175, 0.07, 0.14, 'sine', 0.05);
    } else {
      tone(440, 0, 0.07, 'sine', 0.04);
    }
  } catch {
    // ignore Web Audio errors
  }
}

export function isSpeechRecSupported() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startVoiceShadowing(expectedText, onDone, onState = () => {}) {
  if (!isSpeechRecSupported()) {
    onState('unsupported');
    return null;
  }
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  try {
    const rec = new Rec();
    rec.lang = getSpeechAccent();
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    onState('listening');

    const normWords = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9'\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);

    rec.onresult = (event) => {
      const transcripts = [];
      for (let i = 0; i < event.results[0].length; i += 1) {
        transcripts.push(event.results[0][i].transcript);
      }
      const targetTokens = normWords(expectedText);
      let best = { score: 0, heard: transcripts[0] || '', wordResults: [] };

      transcripts.forEach((tr) => {
        const heardSet = new Set(normWords(tr));
        const wordResults = targetTokens.map((w) => ({
          word: w,
          ok: heardSet.has(w) || [...heardSet].some((hw) => hw.length >= 4 && w.length >= 4 && (hw.startsWith(w.slice(0, 4)) || w.startsWith(hw.slice(0, 4)))),
        }));
        const hits = wordResults.filter((x) => x.ok).length;
        const score = targetTokens.length ? hits / targetTokens.length : 0;
        if (score >= best.score) {
          best = { score, heard: tr, wordResults };
        }
      });

      const ok = best.score >= 0.72;
      if (ok) playSfx('hit', 2);
      else playSfx('miss');
      onState('done');
      onDone({ ok, ...best });
    };

    rec.onerror = () => {
      onState('error');
    };
    rec.onend = () => {
      onState('idle');
    };
    rec.start();
    return rec;
  } catch {
    onState('error');
    return null;
  }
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
      version: 3,
      exportedAt: new Date().toISOString(),
      mastered: [...getMasteredSet()],
      starred: [...getStarredSet()],
      mistakes: [...getMistakeSet()],
      srs: getSrsMap(),
      streak: getStreakInfo(),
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
  if (parsed.srs && typeof parsed.srs === 'object') {
    localStorage.setItem(SRS_KEY, JSON.stringify(parsed.srs));
  }
  if (parsed.streak && typeof parsed.streak === 'object') {
    localStorage.setItem(STREAK_KEY, JSON.stringify(parsed.streak));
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
