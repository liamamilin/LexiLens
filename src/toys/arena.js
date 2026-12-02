import { speakEnglish, getSpeechRate, toggleSpeechRate, burstConfetti } from '../utils.js';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskWordInSentence(sentence, word) {
  if (!sentence || !word) return sentence || '';
  const clean = word.replace(/\s*\(.*?\)/g, '').trim();
  if (!clean) return sentence;
  const rx = new RegExp(`\\b${escapeRegExp(clean)}\\w*`, 'i');
  if (rx.test(sentence)) return sentence.replace(rx, '________');
  // Fallback for irregular inflections or multi-word phrases
  const first = clean.split(/[\s/]+/)[0];
  if (first && first.length >= 3) {
    const stem = first.slice(0, Math.max(3, first.length - 1));
    const rx2 = new RegExp(`\\b${escapeRegExp(stem)}\\w*`, 'i');
    if (rx2.test(sentence)) return sentence.replace(rx2, '________');
  }
  return `${sentence} (______)`;
}

function buildQuestions(poolClusters, count) {
  const usable = poolClusters.filter((c) => Array.isArray(c.micros) && c.micros.length >= 2);
  if (usable.length === 0) return [];

  const pickedClusters = shuffle(usable).slice(0, Math.min(count, usable.length));
  const types = ['scene', 'audio', 'pitfall'];
  const questions = [];

  pickedClusters.forEach((c, idx) => {
    const micros = c.micros;
    const target = micros[Math.floor(Math.random() * micros.length)];
    let qType = types[idx % types.length];
    if (qType === 'pitfall' && !target.when_awkward) qType = 'scene';

    // Build 4 options (micros from same cluster + macro or cross-cluster distractors if < 4)
    const optionPool = new Map();
    micros.forEach((m) => optionPool.set(m.word, { word: m.word, zh: m.zh, phonetic: m.phonetic || '' }));
    if (optionPool.size < 4 && c.macro?.word && !optionPool.has(c.macro.word)) {
      optionPool.set(c.macro.word, { word: c.macro.word, zh: c.macro.zh, phonetic: c.macro.phonetic || '' });
    }
    let guard = 0;
    while (optionPool.size < 4 && guard < 30) {
      guard += 1;
      const randC = usable[Math.floor(Math.random() * usable.length)];
      const randM = randC.micros[Math.floor(Math.random() * randC.micros.length)];
      if (randM && !optionPool.has(randM.word)) {
        optionPool.set(randM.word, { word: randM.word, zh: randM.zh, phonetic: randM.phonetic || '' });
      }
    }

    questions.push({
      type: qType,
      cluster: c,
      target,
      options: shuffle([...optionPool.values()]).slice(0, 4),
      maskedEn: maskWordInSentence(target.example?.en || '', target.word),
    });
  });

  // Ensure target is always inside options
  questions.forEach((q) => {
    if (!q.options.some((o) => o.word === q.target.word)) {
      q.options[0] = { word: q.target.word, zh: q.target.zh, phonetic: q.target.phonetic || '' };
      q.options = shuffle(q.options);
    }
  });

  return questions;
}

export function renderArena(root, state, onOpenCluster) {
  const isEn = state.langMode === 'en';
  let sourceMode = 'all'; // 'all' | 'starred' | 'mastered' | seriesId
  let roundSize = 5;
  let phase = 'lobby'; // 'lobby' | 'playing' | 'summary'
  let questions = [];
  let qIdx = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let answeredWord = null;
  let history = [];
  let startedAt = 0;
  let elapsedSec = 0;

  function getPool() {
    if (sourceMode === 'starred') {
      return state.clusters.filter((c) => state.starred.has(c.id));
    }
    if (sourceMode === 'mastered') {
      return state.clusters.filter((c) => state.mastered.has(c.id));
    }
    if (sourceMode !== 'all' && state.seriesMap.has(sourceMode)) {
      const s = state.seriesMap.get(sourceMode);
      const ids = new Set((s.sections || []).flatMap((sec) => sec.cluster_ids || []));
      return state.clusters.filter((c) => ids.has(c.id));
    }
    return state.clusters;
  }

  function startRound() {
    const pool = getPool();
    questions = buildQuestions(pool, roundSize);
    if (questions.length === 0) return;
    phase = 'playing';
    qIdx = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    answeredWord = null;
    history = [];
    startedAt = Date.now();
    paint();
    if (questions[0]?.type === 'audio') {
      setTimeout(() => speakEnglish(questions[0].target.word), 200);
    }
  }

  function paint() {
    const pool = getPool();
    const starCount = state.starred.size;
    const doneCount = state.mastered.size;

    if (phase === 'lobby') {
      root.innerHTML = `
        <section class="hero" style="margin-bottom:20px;">
          <div class="hero-eyebrow">⚡ ${isEn ? '2-Minute Active Recall Sprint' : '2 分钟混合快刷竞技场 · 主动输出训练'}</div>
          <h1>${isEn ? 'Test your exact word instincts in 5 rapid rounds.' : '告别“看懂就会”：2 分钟 5 题混合实战，测出真实词感'}</h1>
          <p>
            ${
              isEn
                ? 'Mixes 3 live drills straight from all 263 clusters: Scene Cloze Sniper, Audio Blind Guess, and Awkward-Trap Detector.'
                : '直接从全站 263 个词簇实时出题，随机混合「🎯 场景狙击」「🎧 听音盲猜」「⚠️ 避坑排雷」三种高爽感题型，答错即刻弹出避坑解析并直达对应玩具。'
            }
          </p>
        </section>

        <section class="toy-panel">
          <div class="toy-panel-head">
            <h2 class="toy-panel-title">🎮 ${isEn ? 'Choose Your Deck & Length' : '选择出题范围与局数'}</h2>
            <button class="btn-ghost ${getSpeechRate() < 0.85 ? 'auto-speak-btn active' : ''}" id="arena-rate-btn">
              ${getSpeechRate() < 0.85 ? (isEn ? '🐢 0.7× Slow' : '🐢 0.7× 慢速') : (isEn ? '🐇 Normal' : '🐇 正常语速')}
            </button>
          </div>

          <div class="filter-bar" style="margin-top:12px;">
            <button class="filter-chip ${sourceMode === 'all' ? 'active' : ''}" data-src="all">
              🌐 ${isEn ? `All Clusters (${state.clusters.length})` : `全站随机 (${state.clusters.length})`}
            </button>
            <button class="filter-chip ${sourceMode === 'starred' ? 'active' : ''}" data-src="starred">
              ⭐ ${isEn ? `My Starred (${starCount})` : `我的收藏夹 (${starCount})`}
            </button>
            <button class="filter-chip ${sourceMode === 'mastered' ? 'active' : ''}" data-src="mastered">
              ✓ ${isEn ? `Review Mastered (${doneCount})` : `已玩懂复习 (${doneCount})`}
            </button>
            ${state.series
              .map(
                (s) => `
              <button class="filter-chip ${sourceMode === s.id ? 'active' : ''}" data-src="${s.id}">
                ${s.icon || '📚'} ${isEn ? s.title_en.split(':')[0] : s.title_zh.split('：')[0]}
              </button>
            `
              )
              .join('')}
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-top:14px; padding-top:14px; border-top:1px dashed var(--border);">
            <div style="display:flex; gap:8px; align-items:center;">
              <span class="section-sub">${isEn ? 'Questions:' : '单局题量：'}</span>
              <button class="switch-btn ${roundSize === 5 ? 'active' : ''}" data-size="5">5 ${isEn ? 'Q (~2m)' : '题快刷'}</button>
              <button class="switch-btn ${roundSize === 10 ? 'active' : ''}" data-size="10">10 ${isEn ? 'Q' : '题加练'}</button>
            </div>
            ${
              pool.length > 0
                ? `<button class="btn-primary" id="arena-start-btn" style="padding:10px 22px; font-size:15px;">▶ ${isEn ? `Start Sprint (${Math.min(roundSize, pool.length)} Q)` : `立即开刷（${Math.min(roundSize, pool.length)} 题）`}</button>`
                : `<span class="section-sub" style="color:var(--others);">${isEn ? 'This deck is empty — star or master a few clusters first!' : '当前词库为空——先去点亮几颗 ☆ 收藏或玩懂几关再来刷吧！'}</span>`
            }
          </div>
        </section>
      `;

      root.querySelector('#arena-rate-btn')?.addEventListener('click', () => {
        toggleSpeechRate();
        paint();
      });
      root.querySelectorAll('[data-src]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sourceMode = btn.dataset.src;
          paint();
        });
      });
      root.querySelectorAll('[data-size]').forEach((btn) => {
        btn.addEventListener('click', () => {
          roundSize = Number(btn.dataset.size);
          paint();
        });
      });
      root.querySelector('#arena-start-btn')?.addEventListener('click', startRound);
      return;
    }

    if (phase === 'summary') {
      const acc = questions.length ? Math.round((score / questions.length) * 100) : 0;
      root.innerHTML = `
        <section class="toy-panel" style="text-align:center;">
          <div class="hero-eyebrow">🏁 ${isEn ? 'Sprint Complete' : '本局挑战完成'}</div>
          <h1 style="margin:8px 0 6px; font-size:32px;">${score} / ${questions.length} (${acc}%)</h1>
          <p class="section-sub" style="margin:0 0 18px;">
            ${isEn ? `Best Combo: ${maxCombo}× · Time: ${elapsedSec}s` : `最高连击：${maxCombo} 连击 · 用时：${elapsedSec} 秒`}
          </p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin-bottom:22px;">
            <button class="btn-primary" id="arena-replay-btn">🔁 ${isEn ? 'Play Another Round' : '再来一局'}</button>
            <button class="btn-ghost" id="arena-lobby-btn">⚙️ ${isEn ? 'Change Deck' : '切换题库'}</button>
          </div>

          <div class="micro-grid" style="text-align:left;">
            ${history
              .map(
                (h) => `
              <div class="micro-card" style="border-left:4px solid ${h.ok ? 'var(--sd)' : 'var(--others)'};">
                <div class="micro-head">
                  <span class="micro-word">${h.q.target.word}</span>
                  <span class="badge ${h.ok ? 'badge-SD' : 'badge-Others'}">${h.ok ? (isEn ? '✓ Correct' : '✓ 答对') : (isEn ? '✕ Review' : '✕ 需复盘')}</span>
                </div>
                <div class="micro-meta">${h.q.target.phonetic || ''}${isEn ? '' : ` · ${h.q.target.zh}`}</div>
                <p style="margin:4px 0; font-size:13.5px; color:var(--ink-muted);">${h.q.target.example?.en || ''}</p>
                <div style="margin-top:auto; padding-top:8px;">
                  <button class="btn-ghost" data-jump-cluster="${h.q.cluster.id}">▶ ${isEn ? `Play "${h.q.cluster.macro.word}" Toy` : `去玩「${h.q.cluster.macro.word}」玩具`}</button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </section>
      `;

      root.querySelector('#arena-replay-btn')?.addEventListener('click', startRound);
      root.querySelector('#arena-lobby-btn')?.addEventListener('click', () => {
        phase = 'lobby';
        paint();
      });
      root.querySelectorAll('[data-jump-cluster]').forEach((btn) => {
        btn.addEventListener('click', () => onOpenCluster(btn.dataset.jumpCluster));
      });
      return;
    }

    // phase === 'playing'
    const q = questions[qIdx];
    const pct = Math.round(((qIdx + (answeredWord ? 1 : 0)) / questions.length) * 100);
    const typeMeta =
      q.type === 'audio'
        ? { badge: 'badge-RU', label: isEn ? '🎧 Audio Blind Guess' : '🎧 听音盲猜' }
        : q.type === 'pitfall'
        ? { badge: 'badge-Others', label: isEn ? '⚠️ Awkward-Trap Detector' : '⚠️ 避坑排雷' }
        : { badge: 'badge-SD', label: isEn ? '🎯 Scene Cloze Sniper' : '🎯 场景狙击' };

    const promptHtml =
      q.type === 'audio'
        ? `
          <div style="text-align:center; padding:12px 0;">
            <p class="section-sub" style="margin:0 0 12px;">${isEn ? 'Listen carefully and pick the exact word you hear:' : '点击播放语音，不看拼写选出你听到的精准词：'}</p>
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              <button class="btn-primary" id="arena-play-word">🔊 ${isEn ? 'Play Word' : '播放单词'}</button>
              <button class="btn-ghost" id="arena-play-ex">🔊 ${isEn ? 'Hint: Play Example' : '提示：听例句'}</button>
            </div>
          </div>
        `
        : q.type === 'pitfall'
        ? `
          <div>
            <p class="section-sub" style="margin:0 0 6px;">${isEn ? 'Which word below would sound AWKWARD or wrong in this situation?' : '下面哪个词用在这个场景里会「明显违和 / 踩坑」？'}</p>
            <div class="arena-prompt-card">⚠️ ${q.target.when_awkward}</div>
          </div>
        `
        : `
          <div>
            <p class="section-sub" style="margin:0 0 6px;">${isEn ? `Anchor Macro: "${q.cluster.macro.word}" — pick the sharper word for this sentence:` : `父级大词「${q.cluster.macro.word}」——结合场景把最精准的小词填进空格：`}</p>
            <div class="arena-prompt-card">
              <div style="font-size:18px; font-weight:700; margin-bottom:6px;">${q.maskedEn}</div>
              ${isEn ? '' : `<div class="section-sub">适用场景：${q.target.when_to_use}</div>`}
            </div>
          </div>
        `;

    const isCorrect = answeredWord === q.target.word;

    root.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="badge ${typeMeta.badge}">${typeMeta.label}</span>
            <span class="badge badge-stage">${qIdx + 1} / ${questions.length}</span>
            ${combo >= 2 ? `<span class="combo-pill">🔥 ${combo}× Combo</span>` : ''}
          </div>
          <button class="btn-ghost" id="arena-quit-btn">✕ ${isEn ? 'Exit' : '退出'}</button>
        </div>

        <div class="series-progress-track" style="margin:12px 0 18px;">
          <div class="series-progress-fill" style="width:${pct}%; background:var(--ru);"></div>
        </div>

        ${promptHtml}

        <div class="arena-options">
          ${q.options
            .map((opt) => {
              let cls = 'arena-opt';
              if (answeredWord) {
                if (opt.word === q.target.word) cls += ' correct';
                else if (opt.word === answeredWord) cls += ' wrong';
              }
              return `
                <button class="${cls}" data-ans="${opt.word.replace(/"/g, '&quot;')}" ${answeredWord ? 'disabled' : ''}>
                  <strong style="font-size:17px;">${opt.word}</strong>
                  ${answeredWord && !isEn ? `<span class="section-sub">${opt.zh}</span>` : ''}
                </button>
              `;
            })
            .join('')}
        </div>

        ${
          answeredWord
            ? `
          <div class="challenge-box" style="margin-top:16px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
              <strong class="challenge-feedback ${isCorrect ? 'ok' : 'miss'}">
                ${isCorrect ? (isEn ? '✓ Spot on!' : '✓ 精准命中！') : (isEn ? `✕ Answer: ${q.target.word}` : `✕ 正确答案是 ${q.target.word}`)}
              </strong>
              <button class="btn-primary" id="arena-next-btn">
                ${qIdx + 1 < questions.length ? (isEn ? 'Next Question →' : '下一题 →') : (isEn ? 'See Results 🏁' : '查看战绩 🏁')}
              </button>
            </div>
            <div style="margin-top:8px; font-size:14px;">
              <strong>${q.target.example?.en || ''}</strong>
              <button class="speak-btn" id="arena-speak-ans">🔊</button>
              ${isEn ? '' : `<div class="section-sub" style="margin-top:2px;">${q.target.example?.zh || ''}</div>`}
              ${!isEn && q.target.when_awkward ? `<div class="section-sub" style="margin-top:4px;"><strong>避坑：</strong>${q.target.when_awkward}</div>` : ''}
            </div>
          </div>
        `
            : ''
        }
      </section>
    `;

    root.querySelector('#arena-quit-btn')?.addEventListener('click', () => {
      phase = 'lobby';
      paint();
    });
    root.querySelector('#arena-play-word')?.addEventListener('click', () => speakEnglish(q.target.word));
    root.querySelector('#arena-play-ex')?.addEventListener('click', () => speakEnglish(q.target.example?.en || q.target.word));
    root.querySelector('#arena-speak-ans')?.addEventListener('click', () => speakEnglish(q.target.example?.en || q.target.word));

    root.querySelectorAll('[data-ans]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (answeredWord) return;
        answeredWord = btn.dataset.ans;
        const ok = answeredWord === q.target.word;
        if (ok) {
          score += 1;
          combo += 1;
          if (combo > maxCombo) maxCombo = combo;
          burstConfetti(btn);
          speakEnglish(q.target.example?.en || q.target.word);
        } else {
          combo = 0;
        }
        history.push({ q, ok });
        paint();
      });
    });

    root.querySelector('#arena-next-btn')?.addEventListener('click', () => {
      if (qIdx + 1 < questions.length) {
        qIdx += 1;
        answeredWord = null;
        paint();
        if (questions[qIdx]?.type === 'audio') {
          setTimeout(() => speakEnglish(questions[qIdx].target.word), 200);
        }
      } else {
        elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        phase = 'summary';
        paint();
        if (score === questions.length) burstConfetti(root);
      }
    });
  }

  paint();
}
