import { speakEnglish, getSpeechRate, toggleSpeechRate, getMistakeSet, addMistake, removeMistake, getDueReviewIds, recordReview, playSfx, burstConfetti } from '../utils.js';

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
  const first = clean.split(/[\s/]+/)[0];
  if (first && first.length >= 3) {
    const stem = first.slice(0, Math.max(3, first.length - 1));
    const rx2 = new RegExp(`\\b${escapeRegExp(stem)}\\w*`, 'i');
    if (rx2.test(sentence)) return sentence.replace(rx2, '________');
  }
  return `${sentence} (______)`;
}

function buildToolkitQuestions(toolkit, count, isEn) {
  if (!toolkit) return [];
  const bank = [];

  // 1. UK vs US Vocabulary Traps (32)
  const ukusAll = (toolkit.uk_us_pairs?.groups || []).flatMap((g) => g.items || []);
  ukusAll.forEach((it) => {
    const distractors = shuffle(ukusAll.filter((x) => x.us !== it.us)).slice(0, 3);
    const options = shuffle([
      { word: it.us, zh: it.zh },
      ...distractors.map((d) => ({ word: d.us, zh: d.zh })),
    ]);
    bank.push({
      type: 'toolkit-ukus',
      tool: 'ukus',
      badge: '🇬🇧🇺🇸 UK → US',
      promptEn: `What is the American English equivalent of British "${it.uk}"?`,
      promptZh: `英式英语里的「${it.uk}」（${it.zh}），在美式英语里通常怎么说？`,
      answer: it.us,
      speakText: it.us.split('/')[0].trim(),
      exampleEn: it.example_en,
      explainZh: it.trap_zh,
      explainEn: `UK "${it.uk}" ↔ US "${it.us}" (${it.zh}).`,
      options,
    });
  });

  // 2. 90 Irregular Verbs (Past + Past Participle)
  const irrAll = (toolkit.irregular_verbs?.families || []).flatMap((f) => f.verbs || []);
  irrAll.forEach((v) => {
    const ans = `${v.past} / ${v.pp}`;
    const distractors = shuffle(irrAll.filter((x) => x.base !== v.base))
      .slice(0, 3)
      .map((d) => ({ word: `${d.past} / ${d.pp}`, zh: `${d.base} · ${d.zh}` }));
    bank.push({
      type: 'toolkit-irr',
      tool: 'irregular',
      badge: '⚡ Irregular Verbs',
      promptEn: `Pick the exact Past / Past Participle pair for "${v.base}":`,
      promptZh: `动词「${v.base}」（${v.zh}）的「过去式 / 过去分词」组合是哪一个？`,
      answer: ans,
      speakText: `${v.base}, ${v.past}, ${v.pp}`,
      exampleEn: v.ex_past,
      explainZh: `${v.base} → ${v.past} → ${v.pp}（${v.phonetic}）`,
      explainEn: `${v.base} → ${v.past} → ${v.pp} (${v.phonetic})`,
      options: shuffle([{ word: ans, zh: v.zh }, ...distractors]),
    });
  });

  // 3. 24 Pronunciation Traps (Audio + Meaning Match)
  const pronAll = (toolkit.pronunciation_traps?.groups || []).flatMap((g) => g.items || []);
  pronAll.forEach((it) => {
    const distractors = shuffle(pronAll.filter((x) => x.word !== it.word)).slice(0, 3);
    const speakWord = it.word.includes('/') ? it.word.split('/')[0].trim().toLowerCase() : it.word;
    bank.push({
      type: 'toolkit-pron',
      tool: 'pronunciation',
      badge: '🔊 Pronunciation Trap',
      promptEn: `Listen closely — which tricky word matches this pronunciation?`,
      promptZh: `听正音排雷：你听到的是下面哪个容易读错的高频词？`,
      answer: it.word,
      speakText: speakWord,
      exampleEn: it.example_en,
      explainZh: `${it.phonetic} · ${it.trap_zh}`,
      explainEn: `Pronounced ${it.phonetic} — watch silent letters or stress shift.`,
      options: shuffle([
        { word: it.word, zh: it.zh },
        ...distractors.map((d) => ({ word: d.word, zh: d.zh })),
      ]),
    });
  });

  // 4. Dates & Time Preposition Traps
  (toolkit.dates_time?.quiz || []).forEach((q) => {
    const opts = (q.options || []).map((o) => ({ word: o, zh: '' }));
    bank.push({
      type: 'toolkit-date',
      tool: 'dates',
      badge: '📅 Dates & Time',
      promptEn: q.prompt_en || q.prompt_zh,
      promptZh: q.prompt_zh,
      answer: q.answer,
      speakText: q.answer,
      exampleEn: q.explain_en || q.prompt_en || '',
      explainZh: q.explain_zh || '',
      explainEn: q.explain_en || '',
      options: shuffle(opts),
    });
  });

  // 5. Spatial Prepositions (16)
  const prepAll = toolkit.prepositions_lab?.items || [];
  prepAll.forEach((p) => {
    const distractors = shuffle(prepAll.filter((x) => x.word !== p.word)).slice(0, 3);
    bank.push({
      type: 'toolkit-prep',
      tool: 'prepositions',
      badge: '📦 Spatial Preposition',
      promptEn: `Pick the spatial preposition that fits: "${p.quiz_en}"`,
      promptZh: `根据空间原型选介词：${p.quiz_en}（提示：${p.quiz_cue_zh}）`,
      answer: p.word,
      speakText: p.quiz_en.replace('____', p.word),
      exampleEn: p.quiz_en.replace('____', p.word),
      explainZh: `${p.core_zh} · ${p.trap_zh}`,
      explainEn: `Spatial core of "${p.word}": ${p.core_en}`,
      options: shuffle([
        { word: p.word, zh: p.core_zh },
        ...distractors.map((d) => ({ word: d.word, zh: d.core_zh })),
      ]),
    });
  });

  // 6. Unseen Metaphor Transfer Drills (8)
  (toolkit.prepositions_lab?.transfer_drills || []).forEach((tr) => {
    const opts = (isEn ? tr.options_en : tr.options_zh).map((txt) => ({ word: txt, zh: '' }));
    const ansText = (isEn ? tr.options_en : tr.options_zh)[tr.answer_idx];
    bank.push({
      type: 'toolkit-transfer',
      tool: 'prepositions',
      badge: '🚀 Unseen Transfer',
      promptEn: `Deduce "${tr.phrase}" from the spatial core of "${tr.prep}": ${tr.sentence_en}`,
      promptZh: `陌生短语推演：结合「${tr.prep}」的空间原型，推演「${tr.phrase}」在句中的意思：${tr.sentence_en}`,
      answer: ansText,
      speakText: tr.sentence_en,
      exampleEn: tr.sentence_en,
      explainZh: tr.chain_zh,
      explainEn: tr.chain_en,
      options: shuffle(opts),
    });
  });

  return shuffle(bank).slice(0, Math.min(count, bank.length));
}

function buildClusterQuestions(poolClusters, count) {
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
      answer: target.word,
      options: shuffle([...optionPool.values()]).slice(0, 4),
      maskedEn: maskWordInSentence(target.example?.en || '', target.word),
    });
  });

  questions.forEach((q) => {
    if (!q.options.some((o) => o.word === q.target.word)) {
      q.options[0] = { word: q.target.word, zh: q.target.zh, phonetic: q.target.phonetic || '' };
      q.options = shuffle(q.options);
    }
  });

  return questions;
}

function buildDiagnosticQuestions(state, isEn) {
  const pickCat = (cat, n) => {
    const sub = state.clusters.filter((c) => c.category === cat);
    return buildClusterQuestions(sub, n).map((q) => ({ ...q, diagDim: cat }));
  };
  const tk = buildToolkitQuestions(state.toolkit, 1, isEn).map((q) => ({ ...q, diagDim: 'Toolkit' }));
  return [
    ...pickCat('RU', 1),
    ...pickCat('SD', 1),
    ...pickCat('FW', 2),
    ...pickCat('Others', 1),
    ...tk,
  ];
}

const DIAG_META = {
  RU: {
    zh: 'RU 语义颗粒度',
    en: 'RU Precision',
    seriesId: 'core-essentials',
    seriesZh: '必会底座：30 关核心骨架',
    seriesEn: 'Core Essentials',
  },
  SD: {
    zh: 'SD 动作与情绪微差',
    en: 'SD Nuance & Upgrades',
    seriesId: 'high-freq-upgrades',
    seriesZh: '高频升级：告别平庸大词',
    seriesEn: 'High-Frequency Upgrades',
  },
  FW: {
    zh: 'FW 介词与语法骨架',
    en: 'FW Grammar Spine',
    seriesId: 'prepositions-logic',
    seriesZh: '介词与逻辑骨架专训',
    seriesEn: 'Prepositions & Logic Gym',
  },
  Others: {
    zh: 'Others 社交语用分寸',
    en: 'Others Pragmatics',
    seriesId: 'pragmatics-idioms',
    seriesZh: '地道口语与社交语用全集',
    seriesEn: 'Pragmatics & Idioms',
  },
  Toolkit: {
    zh: 'Toolkit 习惯约定与排雷',
    en: 'Toolkit Conventions',
    tool: 'dates',
    seriesZh: '基础工具箱（时间 / 不规则动词 / 英美对照）',
    seriesEn: 'Language Toolkit',
  },
};

export function renderArena(root, state, onOpenCluster, onOpenToolkit = () => {}, onOpenSeries = () => {}, initialSource = null, customPoolIds = null) {
  const isEn = state.langMode === 'en';
  let sourceMode = initialSource || 'all';
  let answerMode = 'choice'; // 'choice' | 'typing'
  let typingVal = '';
  let typingMissCount = 0;
  let typingHint = ''; // 'all' | 'toolkit' | 'starred' | 'mastered' | seriesId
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
  let isDiagnostic = false;
  let isBlitz = false;
  let blitzLeft = 60;
  let qStartAt = 0;
  let isTransferDuel = false;
  const clearBlitzTimer = () => { if (window.__lexiBlitzTimer) { clearInterval(window.__lexiBlitzTimer); window.__lexiBlitzTimer = null; } };

  function getPool() {
    if (sourceMode === 'due') {
      const dueSet = new Set(getDueReviewIds(new Set(state.clusters.map((c) => c.id))));
      return state.clusters.filter((c) => dueSet.has(c.id));
    }
    if (sourceMode === 'mistakes') {
      const mSet = getMistakeSet();
      return state.clusters.filter((c) => mSet.has(c.id));
    }
    if (sourceMode === 'starred') {
      return state.clusters.filter((c) => state.starred.has(c.id));
    }
    if (sourceMode === 'mastered') {
      return state.clusters.filter((c) => state.mastered.has(c.id));
    }
    if (sourceMode !== 'all' && sourceMode !== 'toolkit' && state.seriesMap.has(sourceMode)) {
      const s = state.seriesMap.get(sourceMode);
      const ids = new Set((s.sections || []).flatMap((sec) => sec.cluster_ids || []));
      return state.clusters.filter((c) => ids.has(c.id));
    }
    return state.clusters;
  }

  function launchWithQuestions(qList, diag = false, blitz = false, transfer = false) {
    if (!qList || qList.length === 0) return;
    clearBlitzTimer();
    isDiagnostic = diag;
    isBlitz = blitz;
    isTransferDuel = transfer;
    blitzLeft = 60;
    questions = qList;
    phase = 'playing';
    qIdx = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    answeredWord = null;
    typingVal = '';
    typingMissCount = 0;
    typingHint = '';
    history = [];
    startedAt = Date.now();
    qStartAt = Date.now();
    if (isBlitz) {
      window.__lexiBlitzTimer = setInterval(() => {
        if (state.view !== 'arena' || phase !== 'playing') {
          clearBlitzTimer();
          return;
        }
        blitzLeft -= 1;
        const badge = root.querySelector('#blitz-timer-badge');
        if (badge) badge.textContent = `⏱️ ${blitzLeft}s`;
        if (blitzLeft <= 0) {
          clearBlitzTimer();
          elapsedSec = 60;
          phase = 'summary';
          playSfx('fanfare');
          paint();
        }
      }, 1000);
    }
    paint();
    const q0 = questions[0];
    if (q0?.type === 'audio') setTimeout(() => speakEnglish(q0.target.word), 200);
    else if (q0?.type === 'toolkit-pron') setTimeout(() => speakEnglish(q0.speakText), 200);
  }

  function startRound() {
    if (sourceMode === 'toolkit') {
      launchWithQuestions(buildToolkitQuestions(state.toolkit, roundSize, isEn), false);
    } else {
      const pool = getPool();
      launchWithQuestions(buildClusterQuestions(pool, roundSize), false);
    }
  }

  function startDiagnostic() {
    launchWithQuestions(buildDiagnosticQuestions(state, isEn), true, false, false);
  }

  function startBlitz() {
    const pool = sourceMode === 'toolkit' ? null : getPool();
    const qList = sourceMode === 'toolkit'
      ? buildToolkitQuestions(state.toolkit, 25, isEn)
      : buildClusterQuestions(pool.length >= 5 ? pool : state.clusters, 25);
    launchWithQuestions(qList, false, true, false);
  }

  function paint() {
    const pool = getPool();
    const starCount = state.starred.size;
    const doneCount = state.mastered.size;
    const mistakeCount = getMistakeSet().size;
    const dueCount = getDueReviewIds(new Set(state.clusters.map((c) => c.id))).length;
    const irrCount = (state.toolkit?.irregular_verbs?.families || []).reduce((s, f) => s + (f.verbs?.length || 0), 0);
    const tkCount =
      (state.toolkit?.uk_us_pairs?.groups || []).reduce((s, g) => s + (g.items?.length || 0), 0) +
      irrCount +
      (state.toolkit?.pronunciation_traps?.groups || []).reduce((s, g) => s + (g.items?.length || 0), 0) +
      (state.toolkit?.dates_time?.quiz?.length || 0) +
      (state.toolkit?.prepositions_lab?.items?.length || 0) +
      (state.toolkit?.prepositions_lab?.transfer_drills?.length || 0);
    const activeCount = sourceMode === 'toolkit' ? tkCount : pool.length;

    if (phase === 'lobby') {
      root.innerHTML = `
        <section class="hero" style="margin-bottom:20px;">
          <div class="hero-eyebrow">⚡ ${isEn ? '2-Minute Active Recall Sprint' : '2 分钟混合快刷竞技场 · 主动输出训练'}</div>
          <h1>${isEn ? 'Test your exact word instincts in 5 rapid rounds.' : '告别“看懂就会”：2 分钟 5 题混合实战，测出真实词感'}</h1>
          <p>
            ${
              isEn
                ? `Mixes live drills straight from all ${state.clusters.length} clusters plus ${tkCount} Language Toolkit traps (UK/US, Pronunciation, Dates, Spatial Prepositions & ${irrCount} Irregular Verbs).`
                : `直接从全站 ${state.clusters.length} 个词簇与 ${tkCount} 道工具箱排雷题（发音排雷 / 英美对照 / 空间介词与迁移 / ${irrCount} 个不规则动词）实时出题，答错即刻弹出解析并直达对应玩具。`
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

          <div style="margin-top:12px;">
            <div class="section-sub" style="font-weight:700; margin-bottom:6px;">🎯 ${isEn ? 'Smart Review Pools' : '智能复习池'}</div>
            <div class="filter-bar" style="margin-bottom:10px;">
              <button class="filter-chip ${sourceMode === 'all' ? 'active' : ''}" data-src="all">
                🌐 ${isEn ? `All Clusters (${state.clusters.length})` : `全站词簇 (${state.clusters.length})`}
              </button>
              <button class="filter-chip ${sourceMode === 'toolkit' ? 'active' : ''}" data-src="toolkit">
                🧰 ${isEn ? `Toolkit Traps (${tkCount})` : `工具箱排雷 (${tkCount})`}
              </button>
              <button class="filter-chip ${sourceMode === 'due' ? 'active' : ''}" data-src="due">
                ⏰ ${isEn ? `Due Review (${dueCount})` : `到期复习 (${dueCount})`}
              </button>
              <button class="filter-chip ${sourceMode === 'mistakes' ? 'active' : ''}" data-src="mistakes">
                🔥 ${isEn ? `Weak Spots (${mistakeCount})` : `弱项清零 (${mistakeCount})`}
              </button>
              <button class="filter-chip ${sourceMode === 'starred' ? 'active' : ''}" data-src="starred">
                ⭐ ${isEn ? `My Starred (${starCount})` : `我的收藏夹 (${starCount})`}
              </button>
              <button class="filter-chip ${sourceMode === 'mastered' ? 'active' : ''}" data-src="mastered">
                ✓ ${isEn ? `Review Mastered (${doneCount})` : `已玩懂复习 (${doneCount})`}
              </button>
            </div>

            <div class="section-sub" style="font-weight:700; margin-bottom:6px;">📚 ${isEn ? 'Curated Tracks' : '按精选系列专刷'}</div>
            <div class="filter-bar" style="margin-bottom:0;">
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
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-top:14px; padding-top:14px; border-top:1px dashed var(--border);">
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <span class="section-sub">${isEn ? 'Questions:' : '单局题量：'}</span>
              <button class="switch-btn ${roundSize === 5 ? 'active' : ''}" data-size="5">5 ${isEn ? 'Q (~2m)' : '题快刷'}</button>
              <button class="switch-btn ${roundSize === 10 ? 'active' : ''}" data-size="10">10 ${isEn ? 'Q' : '题加练'}</button>
              <span class="section-sub" style="margin-left:8px;">${isEn ? 'Mode:' : '作答方式：'}</span>
              <button class="switch-btn ${answerMode === 'choice' ? 'active' : ''}" data-amode="choice">⚡ ${isEn ? '4-Choice' : '4 选 1'}</button>
              <button class="switch-btn ${answerMode === 'typing' && sourceMode !== 'toolkit' ? 'active' : ''}" data-amode="typing" ${sourceMode === 'toolkit' ? 'disabled style="opacity:0.45; cursor:not-allowed;"' : ''}>✍️ ${isEn ? 'Active Typing' : '主动拼写'}</button>
              ${sourceMode === 'toolkit' ? `<span class="section-sub">${isEn ? '(Toolkit uses 4-Choice)' : '（工具箱固定 4 选 1）'}</span>` : ''}
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
              <button class="btn-ghost" id="arena-diag-btn" title="${isEn ? '6-question diagnostic across all 5 dimensions' : '横跨五大维度定位当前认知缺口，推荐最适合你的切入路线'}">
                🧭 ${isEn ? '2-Min Diagnostic (6 Q)' : '2 分钟起点诊断'}
              </button>
              <button class="btn-ghost" id="arena-blitz-btn" title="${isEn ? 'Answer as many as you can in 60 seconds!' : '60 秒限时冲刺：测出真实条件反射速度！'}">
                ⏱️ ${isEn ? '60s Blitz' : '60 秒限时冲刺'}
              </button>
              ${
                activeCount > 0
                  ? `<button class="btn-primary" id="arena-start-btn" style="padding:10px 22px; font-size:15px;">▶ ${isEn ? `Start Sprint (${Math.min(roundSize, activeCount)} Q)` : `立即开刷（${Math.min(roundSize, activeCount)} 题）`}</button>`
                  : `<span class="section-sub" style="color:var(--others);">${isEn ? 'This deck is empty — star or master a few clusters first!' : '当前词库为空——先去点亮几颗 ☆ 收藏或玩懂几关再来刷吧！'}</span>`
              }
            </div>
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
          if (sourceMode === 'toolkit') answerMode = 'choice';
          paint();
        });
      });
      root.querySelectorAll('[data-amode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          answerMode = btn.dataset.amode;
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
      root.querySelector('#arena-diag-btn')?.addEventListener('click', startDiagnostic);
      root.querySelector('#arena-blitz-btn')?.addEventListener('click', startBlitz);
      return;
    }

    if (phase === 'summary') {
      const denom = isBlitz ? history.length : questions.length;
      const acc = denom ? Math.round((score / denom) * 100) : 0;
      const wrongItems = history.filter((h) => !h.ok);
      const missedDims = isDiagnostic ? [...new Set(wrongItems.map((h) => h.q.diagDim).filter(Boolean))] : [];
      const diagBoxHtml = isDiagnostic
        ? `<div class="blind-banner" style="text-align:left; margin:0 auto 18px; max-width:680px; background:var(--ru-bg); border-color:var(--ru);">
             <strong>🧭 ${isEn ? 'Cognitive Starting Point Diagnosis' : '认知缺口定位与推荐切入路线'}</strong>
             ${
               missedDims.length === 0
                 ? `<div class="section-sub" style="margin-top:6px;">${isEn ? 'All 5 dimensions passed! Jump straight into "STEM & Society" or "Polysemy Bridges" for high-level nuance.' : '五大维度全过关！你的基础词感与骨架很稳，建议直接挑战「科普与思辨」或「一词多义与跨界隐喻网」。'}</div>`
                 : `<div class="section-sub" style="margin-top:6px;">${isEn ? 'Detected gaps in:' : '本轮暴露出的关键缺口：'} ${missedDims.map((d) => isEn ? DIAG_META[d]?.en : DIAG_META[d]?.zh).join('、')}</div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
                      ${missedDims
                        .map((d) => {
                          const m = DIAG_META[d];
                          if (!m) return '';
                          if (m.tool) return `<button class="btn-primary" data-jump-tool="${m.tool}">🧰 ${isEn ? m.seriesEn : `补强：${m.seriesZh}`}</button>`;
                          return `<button class="btn-primary" data-jump-series="${m.seriesId}">📚 ${isEn ? m.seriesEn : `直达：${m.seriesZh}`}</button>`;
                        })
                        .join('')}
                    </div>`
             }
           </div>`
        : '';

      root.innerHTML = `
        <section class="toy-panel" style="text-align:center;">
          <div class="hero-eyebrow">${isDiagnostic ? (isEn ? '🧭 Diagnostic Complete' : '🧭 认知起点诊断完成') : isBlitz ? (isEn ? '⏱️ 60s Blitz Complete' : '⏱️ 60 秒限时冲刺完成') : (isEn ? '🏁 Sprint Complete' : '🏁 本局挑战完成')}</div>
          <h1 style="margin:8px 0 6px; font-size:32px;">${score} / ${denom} (${acc}%)</h1>
          <p class="section-sub" style="margin:0 0 12px;">
            ${isEn ? `Best Combo: ${maxCombo}× · Time: ${elapsedSec}s` : `最高连击：${maxCombo} 连击 · 用时：${elapsedSec} 秒`}
          </p>
          ${(() => {
            const slow = [...history].filter((h) => h.ms).sort((a, b) => b.ms - a.ms).slice(0, 2);
            if (slow.length === 0) return '';
            const items = slow.map((h) => `<strong>${h.q.answer}</strong> (${(h.ms / 1000).toFixed(1)}s)`).join(' · ');
            return `<div class="section-sub" style="margin:0 0 16px;">${isEn ? 'Slowest hesitation:' : '本局犹豫最久：'} ${items}</div>`;
          })()}
          ${diagBoxHtml}
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin-bottom:22px;">
            ${wrongItems.length > 0 ? `<button class="btn-primary" id="arena-retry-wrong-btn">🎯 ${isEn ? `Retry ${wrongItems.length} Missed` : `只重刷这 ${wrongItems.length} 道错题`}</button>` : ''}
            <button class="${wrongItems.length > 0 ? 'btn-ghost' : 'btn-primary'}" id="arena-replay-btn">🔁 ${isDiagnostic ? (isEn ? 'Re-run Diagnostic' : '重测诊断') : (isEn ? 'Play Another Round' : '再来一局')}</button>
            <button class="btn-ghost" id="arena-lobby-btn">⚙️ ${isEn ? 'Change Deck' : '切换题库'}</button>
          </div>

          <div class="micro-grid" style="text-align:left;">
            ${history
              .map((h) => {
                const isTk = h.q.type.startsWith('toolkit-');
                const title = isTk ? h.q.answer : h.q.target.word;
                const sub = isTk ? (isEn ? h.q.badge : h.q.explainZh) : `${h.q.target.phonetic || ''}${isEn ? '' : ` · ${h.q.target.zh}`}`;
                const ex = isTk ? h.q.exampleEn : h.q.target.example?.en || '';
                const jumpBtn = isTk
                  ? `<button class="btn-ghost" data-jump-tool="${h.q.tool}">🧰 ${isEn ? 'Open in Toolkit' : '去工具箱复习'}</button>`
                  : `<button class="btn-ghost" data-jump-cluster="${h.q.cluster.id}">▶ ${isEn ? `Play "${h.q.cluster.macro.word}" Toy` : `去玩「${h.q.cluster.macro.word}」玩具`}</button>`;
                return `
                  <div class="micro-card" style="border-left:4px solid ${h.ok ? 'var(--sd)' : 'var(--others)'};">
                    <div class="micro-head">
                      <span class="micro-word">${title}</span>
                      <span class="badge ${h.ok ? 'badge-SD' : 'badge-Others'}">${h.ok ? (isEn ? '✓ Correct' : '✓ 答对') : (isEn ? '✕ Review' : '✕ 需复盘')}</span>
                    </div>
                    <div class="micro-meta">${sub}</div>
                    <p style="margin:4px 0; font-size:13.5px; color:var(--ink-muted);">${ex}</p>
                    <div style="margin-top:auto; padding-top:8px;">${jumpBtn}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>
      `;

      root.querySelector('#arena-replay-btn')?.addEventListener('click', () => (isDiagnostic ? startDiagnostic() : isBlitz ? startBlitz() : startRound()));
      root.querySelector('#arena-retry-wrong-btn')?.addEventListener('click', () => {
        const wrongQs = history.filter((h) => !h.ok).map((h) => h.q);
        if (wrongQs.length > 0) launchWithQuestions(wrongQs, false);
      });
      root.querySelectorAll('[data-jump-series]').forEach((btn) => {
        btn.addEventListener('click', () => onOpenSeries(btn.dataset.jumpSeries));
      });
      root.querySelector('#arena-lobby-btn')?.addEventListener('click', () => {
        phase = 'lobby';
        paint();
      });
      root.querySelectorAll('[data-jump-cluster]').forEach((btn) => {
        btn.addEventListener('click', () => onOpenCluster(btn.dataset.jumpCluster));
      });
      root.querySelectorAll('[data-jump-tool]').forEach((btn) => {
        btn.addEventListener('click', () => onOpenToolkit(btn.dataset.jumpTool));
      });
      return;
    }

    // phase === 'playing'
    const q = questions[qIdx];
    const isTk = q.type.startsWith('toolkit-');
    const pct = Math.round(((qIdx + (answeredWord ? 1 : 0)) / questions.length) * 100);
    const typeMeta = isTk
      ? { badge: 'badge-FW', label: q.badge }
      : q.type === 'audio'
      ? { badge: 'badge-RU', label: isEn ? '🎧 Audio Blind Guess' : '🎧 听音盲猜' }
      : q.type === 'pitfall'
      ? { badge: 'badge-Others', label: isEn ? '⚠️ Awkward-Trap Detector' : '⚠️ 避坑排雷' }
      : { badge: 'badge-SD', label: isEn ? '🎯 Scene Cloze Sniper' : '🎯 场景狙击' };

    let promptHtml = '';
    if (q.type === 'toolkit-pron') {
      promptHtml = `
        <div style="text-align:center; padding:12px 0;">
          <p class="section-sub" style="margin:0 0 12px;">${isEn ? q.promptEn : q.promptZh}</p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button class="btn-primary" id="arena-play-word">🔊 ${isEn ? 'Play Word' : '听正音'}</button>
            <button class="btn-ghost" id="arena-play-ex">🔊 ${isEn ? 'Hint: Play Sentence' : '提示：听例句'}</button>
          </div>
        </div>
      `;
    } else if (isTk) {
      promptHtml = `
        <div class="arena-prompt-card" style="font-size:17px; font-weight:700;">
          ${isEn ? q.promptEn : q.promptZh}
        </div>
      `;
    } else if (q.type === 'audio') {
      promptHtml = `
        <div style="text-align:center; padding:12px 0;">
          <p class="section-sub" style="margin:0 0 12px;">${isEn ? 'Listen carefully and pick the exact word you hear:' : '点击播放语音，不看拼写选出你听到的精准词：'}</p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button class="btn-primary" id="arena-play-word">🔊 ${isEn ? 'Play Word' : '播放单词'}</button>
            <button class="btn-ghost" id="arena-play-ex">🔊 ${isEn ? 'Hint: Play Example' : '提示：听例句'}</button>
          </div>
        </div>
      `;
    } else if (q.type === 'pitfall') {
      promptHtml = `
        <div>
          <p class="section-sub" style="margin:0 0 6px;">${isEn ? 'Which word below would sound AWKWARD or wrong in this situation?' : '下面哪个词用在这个场景里会「明显违和 / 踩坑」？'}</p>
          <div class="arena-prompt-card">⚠️ ${isEn ? (q.target.when_awkward_en || q.target.en_gloss || q.target.when_awkward) : q.target.when_awkward}</div>
        </div>
      `;
    } else {
      promptHtml = `
        <div>
          <p class="section-sub" style="margin:0 0 6px;">${isEn ? `Anchor Macro: "${q.cluster.macro.word}" — pick the sharper word for this sentence:` : `父级大词「${q.cluster.macro.word}」——结合场景把最精准的小词填进空格：`}</p>
          <div class="arena-prompt-card">
            <div style="font-size:18px; font-weight:700; margin-bottom:6px;">${q.maskedEn}</div>
            ${isEn ? '' : `<div class="section-sub">适用场景：${q.target.when_to_use}</div>`}
          </div>
        </div>
      `;
    }

    const isCorrect = answeredWord === q.answer;
    const ansExampleEn = isTk ? q.exampleEn : q.target.example?.en || '';
    const ansExampleZh = isTk ? '' : q.target.example?.zh || '';
    let contrastNote = '';
    if (answeredWord && !isCorrect && !isTk && q.cluster?.micros) {
      const pickedMicro = q.cluster.micros.find((m) => m.word === answeredWord);
      if (pickedMicro) {
        contrastNote = isEn
          ? `Why not "${pickedMicro.word}"? ${pickedMicro.en_gloss}`
          : `为什么不选「${pickedMicro.word}」？它适用于：${pickedMicro.when_to_use || pickedMicro.zh_gloss}`;
      }
    }
    const ansExplainZh = isTk ? q.explainZh : q.target.when_to_use || q.target.when_awkward || '';
    const ansExplainEn = isTk ? (q.explainEn || q.exampleEn || '') : (q.target.when_to_use_en || q.target.en_gloss || '');

    root.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="badge ${typeMeta.badge}">${typeMeta.label}</span>
            <span class="badge badge-stage">${qIdx + 1} / ${questions.length}</span>
            ${isBlitz ? `<span class="blitz-timer" id="blitz-timer-badge">⏱️ ${blitzLeft}s</span>` : ''}
            ${isTransferDuel ? `<span class="badge badge-FW">⚔️ ${isEn ? 'Transfer Duel' : '跨簇迁移混考'}</span>` : ''}
            ${combo >= 2 ? `<span class="combo-pill">🔥 ${combo}× Combo</span>` : ''}
          </div>
          <button class="btn-ghost" id="arena-quit-btn">✕ ${isEn ? 'Exit' : '退出'}</button>
        </div>

        <div class="series-progress-track" style="margin:12px 0 18px;">
          <div class="series-progress-fill" style="width:${pct}%; background:var(--ru);"></div>
        </div>

        ${promptHtml}

        ${
          answerMode === 'typing' && !isTk && !answeredWord
            ? `
          <div class="rewrite-row" style="margin-top:0;">
            <input type="text" id="arena-type-input" class="rewrite-input" value="${typingVal.replace(/"/g, '&quot;')}" placeholder="${isEn ? 'Type the exact word and press Enter…' : '输入精准小词，按回车提交…'}" autocomplete="off" spellcheck="false" />
            <button class="btn-primary" id="arena-type-check">${isEn ? 'Check (Enter)' : '校验 (Enter)'}</button>
            ${typingMissCount > 0 ? `<button class="btn-ghost" id="arena-type-giveup">${isEn ? 'Reveal Answer' : '揭晓答案'}</button>` : ''}
          </div>
          ${typingHint ? `<div class="challenge-feedback miss" style="margin-top:8px;">${typingHint}</div>` : ''}
          <div class="section-sub" style="margin-top:8px;">
            ${isEn ? 'Active recall mode: type from memory, press Enter to check.' : '主动产出模式：根据语境拼出精准词，回车校验（错一次给首字母线索，不直接剧透）。'}
          </div>
        `
            : `
          <div class="arena-options">
            ${q.options
              .map((opt, idx) => {
                let cls = 'arena-opt';
                if (answeredWord) {
                  if (opt.word === q.answer) cls += ' correct';
                  else if (opt.word === answeredWord) cls += ' wrong';
                }
                return `
                  <button class="${cls}" data-ans="${opt.word.replace(/"/g, '&quot;')}" ${answeredWord ? 'disabled' : ''}>
                    <div style="display:flex; align-items:center;">
                      <span class="arena-key-hint">${idx + 1}</span>
                      <strong style="font-size:17px;">${opt.word}</strong>
                    </div>
                    ${answeredWord && !isEn ? `<span class="section-sub">${opt.zh}</span>` : ''}
                  </button>
                `;
              })
              .join('')}
          </div>
          <div class="section-sub" style="margin-top:10px; text-align:right;">
            ${isEn ? 'Keys: 1–4 pick · Enter next · Space audio' : '快捷键：1–4 选答案 · Enter 下一题 · Space 听发音'}
          </div>
        `
        }

        ${
          answeredWord
            ? `
          <div class="challenge-box" style="margin-top:16px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
              <strong class="challenge-feedback ${isCorrect ? 'ok' : 'miss'}">
                ${isCorrect ? (isEn ? '✓ Spot on!' : '✓ 精准命中！') : (isEn ? `✕ Answer: ${q.answer}` : `✕ 正确答案是 ${q.answer}`)}
              </strong>
              <button class="btn-primary" id="arena-next-btn">
                ${qIdx + 1 < questions.length ? (isEn ? 'Next Question →' : '下一题 →') : (isEn ? 'See Results 🏁' : '查看战绩 🏁')}
              </button>
            </div>
            <div style="margin-top:8px; font-size:14px;">
              <strong>${ansExampleEn}</strong>
              <button class="speak-btn" id="arena-speak-ans">🔊</button>
              ${isEn || !ansExampleZh ? '' : `<div class="section-sub" style="margin-top:2px;">${ansExampleZh}</div>`}
              ${contrastNote ? `<div class="cloze-diag" style="margin-top:6px;">${contrastNote}</div>` : ''}
              ${isEn ? (ansExplainEn ? `<div class="section-sub" style="margin-top:4px;"><strong>Why it fits:</strong> ${ansExplainEn}</div>` : '') : (ansExplainZh ? `<div class="section-sub" style="margin-top:4px;"><strong>正解解析：</strong>${ansExplainZh}</div>` : '')}
            </div>
          </div>
        `
            : ''
        }
      </section>
    `;

    root.querySelector('#arena-quit-btn')?.addEventListener('click', () => {
      clearBlitzTimer();
      phase = 'lobby';
      paint();
    });
    root.querySelector('#arena-play-word')?.addEventListener('click', () => speakEnglish(isTk ? q.speakText : q.target.word));
    root.querySelector('#arena-play-ex')?.addEventListener('click', () => speakEnglish(ansExampleEn || q.answer));
    root.querySelector('#arena-speak-ans')?.addEventListener('click', () => speakEnglish(ansExampleEn || q.answer));

    root.querySelectorAll('[data-ans]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (answeredWord) return;
        answeredWord = btn.dataset.ans;
        const ok = answeredWord === q.answer;
        const ms = Math.max(200, Date.now() - qStartAt);
        if (ok) {
          score += 1;
          combo += 1;
          if (combo > maxCombo) maxCombo = combo;
          if (!isTk && q.cluster?.id) { removeMistake(q.cluster.id); recordReview(q.cluster.id, true); }
          playSfx('hit', combo);
          burstConfetti(btn);
          speakEnglish(ansExampleEn || q.answer);
        } else {
          combo = 0;
          if (!isTk && q.cluster?.id) { addMistake(q.cluster.id); recordReview(q.cluster.id, false); }
          playSfx('miss');
        }
        history.push({ q, ok, ms });
        paint();
      });
    });

    const submitTyping = () => {
      if (answeredWord) return;
      const rawIn = (root.querySelector('#arena-type-input')?.value || '').trim();
      typingVal = rawIn;
      const norm = (s) => s.toLowerCase().replace(/[^a-z0-9'\s-]/g, '').replace(/\s+/g, ' ').trim();
      const targetClean = norm(q.answer.replace(/\s*\(.*?\)/g, ''));
      const userClean = norm(rawIn);
      const isHit = userClean && (userClean === targetClean || targetClean.split('/').map((x) => x.trim()).includes(userClean));
      if (isHit) {
        answeredWord = q.answer;
        score += 1;
        combo += 1;
        if (combo > maxCombo) maxCombo = combo;
        const ms = Math.max(200, Date.now() - qStartAt);
        if (q.cluster?.id) { removeMistake(q.cluster.id); recordReview(q.cluster.id, true); }
        playSfx('hit', combo);
        burstConfetti(root.querySelector('#arena-type-check'));
        speakEnglish(ansExampleEn || q.answer);
        history.push({ q, ok: true, ms });
        paint();
      } else {
        typingMissCount += 1;
        const prefix = targetClean.slice(0, 2);
        typingHint = isEn
          ? `Close! Starts with "${prefix}…" (${q.target?.en_gloss || ''}). Try once more!`
          : `还没命中——提示：以「${prefix}…」开头（${q.target?.zh || ''}），再试一次！`;
        paint();
        const inp = root.querySelector('#arena-type-input');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }
    };
    root.querySelector('#arena-type-check')?.addEventListener('click', submitTyping);
    root.querySelector('#arena-type-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitTyping(); }
    });
    root.querySelector('#arena-type-giveup')?.addEventListener('click', () => {
      answeredWord = typingVal || '(skipped)';
      combo = 0;
      const ms = Math.max(200, Date.now() - qStartAt);
      if (q.cluster?.id) { addMistake(q.cluster.id); recordReview(q.cluster.id, false); }
      playSfx('miss');
      history.push({ q, ok: false, ms });
      paint();
    });
    if (answerMode === 'typing' && !isTk && !answeredWord && typingMissCount === 0) {
      setTimeout(() => root.querySelector('#arena-type-input')?.focus(), 50);
    }

    root.querySelector('#arena-next-btn')?.addEventListener('click', () => {
      if (qIdx + 1 < questions.length) {
        qIdx += 1;
        answeredWord = null;
        typingVal = '';
        typingMissCount = 0;
        typingHint = '';
        qStartAt = Date.now();
        paint();
        const nextQ = questions[qIdx];
        if (nextQ?.type === 'audio') setTimeout(() => speakEnglish(nextQ.target.word), 200);
        else if (nextQ?.type === 'toolkit-pron') setTimeout(() => speakEnglish(nextQ.speakText), 200);
      } else {
        clearBlitzTimer();
        elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        phase = 'summary';
        if (score === questions.length) { playSfx('fanfare'); burstConfetti(root); }
        paint();
      }
    });
  }

  if (window.__lexiArenaKeyHandler) {
    window.removeEventListener('keydown', window.__lexiArenaKeyHandler);
  }
  window.__lexiArenaKeyHandler = (e) => {
    if (state.view !== 'arena' || phase !== 'playing') return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (['1', '2', '3', '4'].includes(e.key) && !answeredWord) {
      const btn = root.querySelectorAll('[data-ans]')[Number(e.key) - 1];
      if (btn) btn.click();
    } else if ((e.key === 'Enter' || e.key.toLowerCase() === 'n') && answeredWord) {
      e.preventDefault();
      root.querySelector('#arena-next-btn')?.click();
    } else if (e.code === 'Space') {
      e.preventDefault();
      const q = questions[qIdx];
      if (q) speakEnglish(q.type.startsWith('toolkit-') ? q.speakText : q.target.word);
    }
  };
  window.addEventListener('keydown', window.__lexiArenaKeyHandler);

  if (initialSource === 'diagnostic') {
    startDiagnostic();
    return;
  }
  if (Array.isArray(customPoolIds) && customPoolIds.length > 0) {
    const idSet = new Set(customPoolIds);
    const sub = state.clusters.filter((c) => idSet.has(c.id));
    if (sub.length > 0) {
      launchWithQuestions(buildClusterQuestions(sub, Math.min(6, Math.max(4, sub.length * 2))), false, false, true);
      return;
    }
  }
  paint();
}
