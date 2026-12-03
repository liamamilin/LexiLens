import { renderZoomLens } from './toys/zoomLens.js';
import { renderDirectionCompass } from './toys/directionCompass.js';
import { renderLogicSwitch } from './toys/logicSwitch.js';
import { renderContextMixer } from './toys/contextMixer.js';
import { renderToolkit } from './toys/toolkit.js';
import { renderArena } from './toys/arena.js';
import { getMasteredSet, toggleMastered, markMastered, getStarredSet, toggleStarred, getMistakeSet, addMistake, removeMistake, getDueReviewIds, getStreakInfo, getSoundEnabled, toggleSoundEnabled, playSfx, startVoiceShadowing, isSpeechRecSupported, speakEnglish, getSpeechRate, toggleSpeechRate, getSpeechAccent, toggleSpeechAccent, getTheme, applyTheme, toggleTheme, getLastClusterId, setLastClusterId, exportProgressJson, importProgressJson, burstConfetti } from './utils.js';

const state = {
  taxonomy: null,
  manifest: null,
  series: [],
  seriesMap: new Map(),
  toolkit: null,
  activeTool: 'dates',
  arenaInitialSource: null,
  arenaCustomPool: null,
  clusters: [],
  clusterMap: new Map(),
  ruMap: new Map(),
  mastered: getMasteredSet(),
  starred: getStarredSet(),
  onlyStarred: false,
  onlyUnmastered: false,
  clozeMode: false,
  clozeSelectedWord: null,
  clozeSolved: new Set(),
  clozeDiag: '',
  calib: { clusterId: null, explore: false, blindPass: false, producePass: false },
  rewriteIdx: 0,
  rewriteInput: '',
  rewriteFeedback: '',
  rewriteOk: false,
  rewriteMissCount: 0,
  autoSpeak: false,
  modelFirst: (() => { try { return localStorage.getItem('vocab_garden_model_first_v1') !== '0'; } catch { return true; } })(),
  microsRevealed: false,
  view: 'playground', // 'playground' | 'series' | 'series-detail' | 'map' | 'clusters' | 'cluster'
  activeClusterId: null,
  activeSeriesId: null,
  filterCategory: 'ALL',
  filterRu: 'ALL',
  search: '',
  langMode: 'bilingual', // 'bilingual' | 'en'
};

const STAGE_LABEL = {
  seed: { zh: '🌱 种子', en: '🌱 Seed' },
  sprout: { zh: '🌿 发芽', en: '🌿 Sprout' },
  evergreen: { zh: '🌲 常青', en: '🌲 Evergreen' },
};

const TOY_LABEL = {
  'zoom-lens': { zh: '语义缩放镜', en: 'Zoom Lens' },
  'direction-compass': { zh: '语义方向罗盘', en: '2D Compass' },
  'logic-switch': { zh: '句子骨架开关', en: 'Logic Switch' },
  'context-mixer': { zh: '语境调音台', en: 'Context Mixer' },
};

function escAttr(s) {
  return String(s || '').replace(/"/g, '&quot;');
}

function setActiveSeries(sid) {
  state.activeSeriesId = sid || null;
  try {
    if (state.activeSeriesId) sessionStorage.setItem('lexilens_active_series', state.activeSeriesId);
    else sessionStorage.removeItem('lexilens_active_series');
  } catch (_) {}
}

function getSavedSeriesForCluster(clusterId) {
  try {
    const sid = sessionStorage.getItem('lexilens_active_series');
    if (sid && state.seriesMap.has(sid)) {
      const ids = getSeriesClusterIds(state.seriesMap.get(sid));
      if (ids.includes(clusterId)) return sid;
    }
  } catch (_) {}
  return null;
}

function updateTopStats() {
  const statsEl = document.getElementById('garden-stats');
  if (statsEl) {
    const isEn = state.langMode === 'en';
    const done = state.mastered.size;
    statsEl.textContent =
      done > 0
        ? isEn
          ? `${state.clusters.length} Clusters · ${done}/${state.clusters.length} Played`
          : `${state.clusters.length} 词簇 · 已玩懂 ${done}/${state.clusters.length}`
        : isEn
        ? `${state.clusters.length} Clusters · ${state.ruMap.size} RUs`
        : `${state.clusters.length} 词簇 · ${state.ruMap.size} RU`;
  }
}

async function loadData() {
  const [taxRes, manRes, serRes, tkRes] = await Promise.all([
    fetch('./content/taxonomy.json'),
    fetch('./content/manifest.json'),
    fetch('./content/series.json').catch(() => null),
    fetch('./content/toolkit.json').catch(() => null),
  ]);
  if (!taxRes.ok || !manRes.ok) {
    throw new Error('Failed to load taxonomy.json or manifest.json');
  }
  state.taxonomy = await taxRes.json();
  state.manifest = await manRes.json();
  if (serRes && serRes.ok) {
    const serData = await serRes.json();
    state.series = serData.series || [];
    state.series.forEach((s) => state.seriesMap.set(s.id, s));
  }
  if (tkRes && tkRes.ok) {
    state.toolkit = await tkRes.json();
  }

  state.taxonomy.domains.forEach((domain) => {
    domain.rus.forEach((ru) => {
      state.ruMap.set(ru.slug, { ...ru, domain });
    });
  });

  let loadedFromBundle = false;
  try {
    const bundleRes = await fetch('./content/bundle.json');
    if (bundleRes.ok) {
      const bundle = await bundleRes.json();
      if (Array.isArray(bundle.clusters) && bundle.clusters.length > 0) {
        state.clusters = bundle.clusters;
        loadedFromBundle = true;
      }
    }
  } catch (_) {}

  if (!loadedFromBundle) {
    const clusterPromises = state.manifest.clusters.map(async (item) => {
      const res = await fetch(`./content/clusters/${item.file}`);
      if (!res.ok) throw new Error(`Failed to load cluster ${item.file}`);
      return res.json();
    });
    state.clusters = await Promise.all(clusterPromises);
  }
  state.clusters.forEach((c) => state.clusterMap.set(c.id, c));
  updateTopStats();
}

function getRuClusters(ruSlug) {
  return state.clusters.filter(
    (c) => c.ru === ruSlug || (Array.isArray(c.related_rus) && c.related_rus.includes(ruSlug))
  );
}

function getToolkitMatches(query) {
  const q = query.trim().toLowerCase();
  if (!q || !state.toolkit) return [];
  const hits = [];

  for (const fam of state.toolkit.irregular_verbs?.families || []) {
    for (const v of fam.verbs || []) {
      if (`${v.base} ${v.past} ${v.pp} ${v.zh}`.toLowerCase().includes(q)) {
        hits.push({
          tool: 'irregular',
          badge: '⚡ Irregular',
          title: `${v.base} → ${v.past} → ${v.pp}`,
          sub: `${v.phonetic} · ${v.zh}`,
        });
      }
    }
  }
  for (const c of state.toolkit.colors_directions?.colors || []) {
    if (`${c.word} ${c.family} ${c.zh}`.toLowerCase().includes(q)) {
      hits.push({
        tool: 'colors',
        badge: '🎨 Color',
        title: c.word,
        sub: `${c.zh} · ${c.tag}`,
      });
    }
  }
  for (const d of state.toolkit.colors_directions?.directions || []) {
    if (`${d.phrase} ${d.zh}`.toLowerCase().includes(q)) {
      hits.push({
        tool: 'colors',
        badge: '🗺️ Direction',
        title: d.phrase,
        sub: d.zh,
      });
    }
  }
  for (const g of state.toolkit.pronunciation_traps?.groups || []) {
    for (const it of g.items || []) {
      if (`${it.word} ${it.zh} ${it.trap_zh}`.toLowerCase().includes(q)) {
        hits.push({
          tool: 'pronunciation',
          badge: '🔊 Pronunciation',
          title: `${it.word} ${it.phonetic}`,
          sub: it.trap_zh,
        });
      }
    }
  }
  for (const g of state.toolkit.uk_us_pairs?.groups || []) {
    for (const it of g.items || []) {
      if (`${it.uk} ${it.us} ${it.zh} ${it.trap_zh}`.toLowerCase().includes(q)) {
        hits.push({
          tool: 'ukus',
          badge: '🇬🇧🇺🇸 UK vs US',
          title: `${it.uk} ↔ ${it.us}`,
          sub: `${it.zh} · ${it.trap_zh}`,
        });
      }
    }
  }
  for (const b of state.toolkit.units_measures?.benchmarks || []) {
    if (`${b.imperial} ${b.metric} ${b.spoken} ${b.anchor_zh}`.toLowerCase().includes(q)) {
      hits.push({
        tool: 'units',
        badge: '📏 Units',
        title: `${b.imperial} ≈ ${b.metric}`,
        sub: b.spoken,
      });
    }
  }
  for (const grp of state.toolkit.dates_time?.relative_expressions || []) {
    for (const it of grp.items || []) {
      if (`${it.phrase} ${it.zh} ${it.note_zh} ${it.example_en || ''}`.toLowerCase().includes(q)) {
        hits.push({
          tool: 'dates',
          badge: '📅 Dates & Time',
          title: it.phrase,
          sub: it.zh,
        });
      }
    }
  }
  for (const u of state.toolkit.irregular_verbs?.pp_uses || []) {
    const exText = (u.examples || []).map((e) => `${e.en} ${e.zh}`).join(' ');
    if (`${u.title_zh} ${u.title_en} ${u.rule_zh} ${u.rule_en || ''} ${exText}`.toLowerCase().includes(q)) {
      hits.push({
        tool: 'irregular',
        badge: '⚡ Past Participle',
        title: u.title_en || u.title_zh,
        sub: u.title_zh,
      });
    }
  }
  for (const tw of state.toolkit.irregular_verbs?.tricky_twins || []) {
    if (`${tw.pair} ${tw.zh} ${tw.trap_zh}`.toLowerCase().includes(q)) {
      hits.push({
        tool: 'irregular',
        badge: '⚡ Verb Trap',
        title: tw.pair,
        sub: `${tw.zh} · ${tw.trap_zh}`,
      });
    }
  }
  for (const p of state.toolkit.prepositions_lab?.items || []) {
    if (`${p.word} ${p.core_zh} ${p.core_en} ${p.metaphor_en} ${p.trap_zh} 介词 空间`.toLowerCase().includes(q)) {
      hits.push({
        tool: 'prepositions',
        badge: '📦 Preposition Lab',
        title: p.word,
        sub: p.core_zh,
      });
    }
  }
  const dateHints = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', '日期', '时间', '星期', '月份'];
  if (dateHints.some((k) => k.includes(q) || q.includes(k))) {
    hits.push({
      tool: 'dates',
      badge: '📅 Dates & Time',
      title: 'Live Date & Clock Speaker + in/on/at',
      sub: '日期、星期、月份与时间介词速查',
    });
  }
  const numHints = ['thousand', 'million', 'billion', 'percent', 'quarter', '数字', '万', '亿', '分数', '序数', '@', '#', '_', '-', '/', 'dot', 'slash', 'hyphen', 'underscore', '符号', '邮箱', '标点'];
  if (numHints.some((k) => k.includes(q) || q.includes(k))) {
    hits.push({
      tool: 'numbers',
      badge: '🔢 Numbers',
      title: 'Big Number Converter & Everyday Formats',
      sub: '中英大数换算、序数词、分数与价格读法',
    });
  }
  return hits.slice(0, 8);
}

function getFilteredClusters() {
  const q = state.search.trim().toLowerCase();
  return state.clusters.filter((c) => {
    if (state.onlyStarred && !state.starred.has(c.id)) return false;
    if (state.onlyUnmastered && state.mastered.has(c.id)) return false;
    if (state.filterCategory !== 'ALL' && c.category !== state.filterCategory) return false;
    if (state.filterRu !== 'ALL') {
      const inRu = c.ru === state.filterRu || (c.related_rus || []).includes(state.filterRu);
      if (!inRu) return false;
    }
    if (!q) return true;
    const ruInfo = state.ruMap.get(c.ru);
    const haystack = [
      c.id,
      c.category,
      c.ru,
      ruInfo?.zh || '',
      ruInfo?.en || '',
      c.macro.word,
      c.macro.zh,
      ...(c.micros || []).flatMap((m) => [m.word, m.zh, m.tag || '']),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function renderClusterCard(c) {
  const isEn = state.langMode === 'en';
  const stage = STAGE_LABEL[c.status] || STAGE_LABEL.seed;
  const toyMeta = c.toy ? TOY_LABEL[c.toy.type] : null;
  const ruInfo = state.ruMap.get(c.ru);
  const ruBadge =
    c.ru === 'cross-ru'
      ? isEn
        ? 'Cross-RU Spine'
        : '跨 RU 通用骨架'
      : ruInfo
      ? isEn
        ? ruInfo.en
        : `${ruInfo.zh} · ${ruInfo.slug}`
      : c.ru;

  const q = state.search.trim();
  const hl = (txt) => {
    if (!q || !txt) return txt;
    const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return String(txt).replace(new RegExp(`(${esc})`, 'gi'), '<mark class="search-hit">$1</mark>');
  };
  const allMicros = (c.micros || []).map((m) => m.word);
  const matchedMicro = q ? allMicros.find((w) => w.toLowerCase().includes(q.toLowerCase())) : null;
  const previewList = matchedMicro && !allMicros.slice(0, 3).includes(matchedMicro)
    ? [...allMicros.slice(0, 2), matchedMicro]
    : allMicros.slice(0, 3);
  const microPreview = previewList.join(' / ');

  const isDone = state.mastered.has(c.id);
  const isStar = state.starred.has(c.id);

  return `
    <article class="cluster-card" data-open-cluster="${c.id}">
      <div class="cluster-card-top">
        <span class="badge badge-${c.category}">${c.category}</span>
        <div style="display:flex; gap:6px; align-items:center;">
          ${isDone ? `<span class="badge badge-done">✓ ${isEn ? 'Played' : '已玩懂'}</span>` : ''}
          <button class="star-btn ${isStar ? 'active' : ''}" data-star-id="${c.id}" title="${isEn ? 'Star / Bookmark' : '收藏词簇'}">${isStar ? '★' : '☆'}</button>
          <span class="badge badge-stage">${isEn ? stage.en : stage.zh}</span>
        </div>
      </div>
      <div class="cluster-word-line">
        <span class="cluster-macro-word">${hl(c.macro.word)}</span>
        <span class="cluster-arrow">→</span>
        <span class="cluster-micro-preview">${hl(microPreview)}</span>
      </div>
      <p class="cluster-gloss">${isEn ? c.macro.en_gloss : c.macro.zh_gloss}</p>
      <div class="cluster-card-foot">
        <span>${ruBadge}</span>
        ${toyMeta ? `<span class="toy-tag">▶ ${isEn ? toyMeta.en : toyMeta.zh}</span>` : ''}
      </div>
    </article>
  `;
}

function renderPlayground(root) {
  const isEn = state.langMode === 'en';
  const featuredIds = ['fish', 'english-subjects', 'light-verbs', 'walk', 'causative-passive', 'but', 'apologize', 'yes'];
  const featured = featuredIds.map((id) => state.clusterMap.get(id)).filter(Boolean);
  const done = state.mastered.size;
  const total = state.clusters.length || 1;
  const pct = Math.round((done / total) * 100);
  const lastId = getLastClusterId();
  const lastCluster = lastId ? state.clusterMap.get(lastId) : null;
  const weakCount = getMistakeSet().size;
  const dueCount = getDueReviewIds(new Set(state.clusters.map((c) => c.id))).length;
  const streak = getStreakInfo();
  const isNewUser = done === 0 && !lastCluster && weakCount === 0 && dueCount === 0;

  const actionBarHtml = isNewUser
    ? `
      <div class="progress-backup-bar">
        <div class="progress-backup-track">
          <strong style="font-size:14.5px;">${isEn ? 'Not sure where to start?' : '第一次来？2 分钟定位你的认知起点'}</strong>
          <span class="section-sub">${isEn ? 'Take a 6-question diagnostic across all 5 dimensions, or jump straight into your first interactive toy.' : '6 道跨维度诊断题自动推荐最适合你的切入系列，或者直接点开第 1 个玩具体验。'}</span>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button class="btn-primary" id="hero-diag-btn">🧭 ${isEn ? '2-Min Diagnostic' : '先做 2 分钟认知诊断'}</button>
          <button class="btn-ghost" id="hero-first-toy-btn">▶ ${isEn ? 'Try 1st Toy (fish)' : '立刻体验第 1 关 (fish)'}</button>
        </div>
      </div>
    `
    : `
      <div class="progress-backup-bar">
        <div class="progress-backup-track">
          <div class="series-progress-meta">
            <span style="display:inline-flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>${isEn ? `Garden Progress: ${done}/${total} mastered` : `全站进度：已玩懂 ${done} / ${total} 词簇`}</span>
              ${streak.count > 0 ? `<span class="streak-pill">🔥 ${isEn ? `${streak.count}-Day Streak` : `连续 ${streak.count} 天`}</span>` : ''}
            </span>
            <strong>${pct}%</strong>
          </div>
          <div class="series-progress-track">
            <div class="series-progress-fill" style="width:${pct}%; background:var(--sd);"></div>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          ${dueCount > 0 ? `<button class="btn-primary" id="jump-due-btn" style="background:var(--fw);">⏰ ${isEn ? `Due Review (${dueCount})` : `今日到期复习 (${dueCount}) →`}</button>` : ''}
          ${weakCount > 0 ? `<button class="btn-primary" id="jump-weakspots-btn" style="background:#dc2626;">🔥 ${isEn ? `Clear ${weakCount} Weak Spots` : `清零 ${weakCount} 个弱项 →`}</button>` : ''}
          ${lastCluster ? `<button class="btn-primary" id="resume-last-btn">▶ ${isEn ? `Resume: ${lastCluster.macro.word}` : `继续上次：「${lastCluster.macro.word}」`}</button>` : ''}
        </div>
      </div>
    `;

  root.innerHTML = `
    <section class="hero">
      <div class="hero-eyebrow">
        ${isEn ? `${state.clusters.length} Clusters · 8 Interactive Labs · Cognitive-First` : `${state.clusters.length} 词簇 · 8 大工具箱实验室 · 认知优先模型`}
      </div>
      <h1>${isEn ? 'Learn English words by playing with their exact boundaries.' : '别再死背词表：先玩模型建直觉，再用小词精准校准'}</h1>
      <p>
        ${
          isEn
            ? 'Anchored to 5×25 Referable Units (Subjects), every cluster pairs a fallback Macro word with sharp Micro words across RU, SD, FW, and Others — built around 2-minute interactive toys.'
            : '按 5 大认知圈层 × 25 个「可讨论对象 RU」组织真实世界，把每个词簇拆成兜底大词与精准小词，搭配 4 套 2 分钟交互玩具与 8 大基础实验室，直接玩懂语义边界与母语骨架。'
        }
      </p>

      <div class="category-strip">
        ${state.taxonomy.categories
          .map(
            (cat) => `
          <button class="cat-pill-card" data-jump-cat="${cat.id}">
            <div class="cat-pill-head">
              <span class="badge badge-${cat.id}">${cat.id} · ${isEn ? cat.en : cat.zh}</span>
            </div>
            <div class="cat-pill-desc">${isEn ? cat.desc_en : cat.desc_zh}</div>
          </button>
        `
          )
          .join('')}
      </div>

      ${actionBarHtml}
    </section>

    <div class="section-head">
      <h2>${isEn ? 'Featured 2-Minute Playgrounds' : '精选 2 分钟交互入口（覆盖四大类与母语骨架）'}</h2>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn-primary" id="jump-diag-btn">🧭 ${isEn ? '2-Min Diagnostic' : '2 分钟起点诊断'}</button>
        <button class="btn-ghost" id="random-play-btn">🎲 ${isEn ? 'Play 1 Random' : '随机玩 1 个'}</button>
      </div>
    </div>

    <div class="cluster-grid">
      ${featured.map(renderClusterCard).join('')}
    </div>

    <section class="prep-spotlight-card" id="open-prep-lab-card">
      <div>
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px; flex-wrap:wrap;">
          <span class="badge badge-FW">📦 ${isEn ? 'Interactive Lab' : '核心工具箱实验室'}</span>
          <strong style="font-size:16px;">${isEn ? 'Spatial & Metaphor Preposition Lab' : '空间介词与隐喻推演实验室'}</strong>
        </div>
        <p class="section-sub" style="margin:0;">
          ${isEn ? '16 core prepositions on a live SVG spatial map: derive Space → Time → Metaphor + test 8 unseen idioms.' : '用一张可点击的 SVG 空间模型打通 16 个核心介词（in/on/at/over/under/through…），从空间原型一路推演到时间与陌生隐喻。'}
        </p>
      </div>
      <button class="btn-primary" type="button">${isEn ? 'Open Lab →' : '进入实验室 →'}</button>
    </section>
  `;

  const launchDiagnostic = () => {
    state.arenaInitialSource = 'diagnostic';
    navigate('arena');
  };
  root.querySelector('#hero-diag-btn')?.addEventListener('click', launchDiagnostic);
  root.querySelector('#jump-diag-btn')?.addEventListener('click', launchDiagnostic);
  root.querySelector('#hero-first-toy-btn')?.addEventListener('click', () => navigate('cluster', 'fish'));
  root.querySelector('#open-prep-lab-card')?.addEventListener('click', () => navigate('toolkit', 'prepositions'));
  root.querySelector('#jump-due-btn')?.addEventListener('click', () => {
    state.arenaInitialSource = 'due';
    navigate('arena');
  });
  root.querySelector('#jump-weakspots-btn')?.addEventListener('click', () => {
    state.arenaInitialSource = 'mistakes';
    navigate('arena');
  });
  root.querySelector('#resume-last-btn')?.addEventListener('click', () => {
    const lid = getLastClusterId();
    if (lid && state.clusterMap.has(lid)) navigate('cluster', lid);
  });
  root.querySelector('#random-play-btn')?.addEventListener('click', () => {
    const pool = state.clusters.filter((c) => !state.mastered.has(c.id));
    const list = pool.length > 0 ? pool : state.clusters;
    const pick = list[Math.floor(Math.random() * list.length)];
    if (pick) {
      state.activeSeriesId = null;
      navigate('cluster', pick.id);
    }
  });

  root.querySelectorAll('[data-jump-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filterCategory = btn.dataset.jumpCat;
      state.filterRu = 'ALL';
      navigate('clusters');
    });
  });

  bindClusterOpeners(root);
}

function getSeriesClusterIds(seriesObj) {
  if (!seriesObj) return [];
  return (seriesObj.sections || []).flatMap((sec) => sec.cluster_ids || []).filter((id) => state.clusterMap.has(id));
}

function renderSeriesList(root) {
  const isEn = state.langMode === 'en';
  if (!state.series.length) {
    root.innerHTML = `
      <div class="hero" style="text-align:center;">
        <h2 style="margin-top:0;">${isEn ? 'No curated series available yet' : '暂无精选系列数据'}</h2>
        <p style="margin:0 auto 14px;">${isEn ? 'Explore the 5×25 RU Map or All Clusters directly.' : '你可以先直接浏览 5×25 RU 地图或全部词簇。'}</p>
        <button class="btn-primary" id="fallback-map-btn">${isEn ? 'Open 5×25 RU Map' : '打开 5×25 RU 地图'}</button>
      </div>
    `;
    root.querySelector('#fallback-map-btn')?.addEventListener('click', () => navigate('map'));
    return;
  }
  root.innerHTML = `
    <section class="hero" style="margin-bottom:22px;">
      <div class="hero-eyebrow">
        ${isEn ? `${state.series.length} Curated Tracks · Zero Redundancy` : `${state.series.length} 条精选学习路线 · 跨圈层零冗余策展`}
      </div>
      <h1>${isEn ? 'Follow a curated track instead of guessing where to start.' : `不知道从 ${state.clusters.length} 个词簇哪一关开始？直接挑一条精选系列开刷`}</h1>
      <p>
        ${
          isEn
            ? 'Each series slices across the 5×25 RU map for a concrete goal — everyday survival, core essentials, high-frequency upgrades, prepositions, native idioms, or cross-domain polysemy.'
            : '每个系列都直接串联 5×25 地图里的原生词簇：想先聊生活和天气就刷「日常生存」，想补语法短板就刷「介词与逻辑」，玩懂进度全站自动同步。'
        }
      </p>
    </section>

    <div class="series-grid">
      ${state.series
        .map((s) => {
          const ids = getSeriesClusterIds(s);
          const done = ids.filter((id) => state.mastered.has(id)).length;
          const pct = ids.length ? Math.round((done / ids.length) * 100) : 0;
          const previewWords = ids
            .slice(0, 5)
            .map((id) => state.clusterMap.get(id)?.macro?.word)
            .filter(Boolean)
            .join(' · ');
          return `
            <article class="series-card" data-open-series="${s.id}" style="--series-accent:${s.accent || '#2563eb'};">
              <div class="series-card-top">
                <span class="series-icon">${s.icon || '📚'}</span>
                <span class="series-badge">${isEn ? s.badge_en : s.badge_zh}</span>
              </div>
              <h3 class="series-title">${isEn ? s.title_en : s.title_zh}</h3>
              <p class="series-desc">${isEn ? s.desc_en : s.desc_zh}</p>
              <div class="series-preview">${previewWords}…</div>
              <div class="series-progress-wrap">
                <div class="series-progress-meta">
                  <span>${ids.length} ${isEn ? 'clusters' : '个词簇'} · ${(s.sections || []).length} ${isEn ? 'stages' : '个阶段'}</span>
                  <strong>${done > 0 ? (isEn ? `${done}/${ids.length} (${pct}%)` : `已玩懂 ${done}/${ids.length} (${pct}%)`) : (isEn ? 'Start →' : '开始闯关 →')}</strong>
                </div>
                <div class="series-progress-track">
                  <div class="series-progress-fill" style="width:${pct}%;"></div>
                </div>
              </div>
            </article>
          `;
        })
        .join('')}
    </div>
  `;

  root.querySelectorAll('[data-open-series]').forEach((card) => {
    card.addEventListener('click', () => {
      state.activeSeriesId = card.dataset.openSeries;
      navigate('series-detail', state.activeSeriesId);
    });
  });
}

function renderSeriesDetail(root) {
  const s = state.seriesMap.get(state.activeSeriesId);
  if (!s) {
    navigate('series');
    return;
  }
  const isEn = state.langMode === 'en';
  const allIds = getSeriesClusterIds(s);
  const doneCount = allIds.filter((id) => state.mastered.has(id)).length;
  const pct = allIds.length ? Math.round((doneCount / allIds.length) * 100) : 0;
  const nextUnplayedId = allIds.find((id) => !state.mastered.has(id)) || allIds[0];

  root.innerHTML = `
    <section class="domain-hero series-hero" style="--series-accent:${s.accent || '#2563eb'};">
      <div class="domain-hero-top">
        <button class="back-btn" id="back-to-series-btn">← ${isEn ? 'Back to All Series' : '返回全部精选系列'}</button>
        <span class="series-badge">${isEn ? s.badge_en : s.badge_zh}</span>
      </div>
      <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
        <span style="font-size:30px;">${s.icon || '📚'}</span>
        <h2 style="margin:0;">${isEn ? s.title_en : s.title_zh}</h2>
      </div>
      <p class="domain-hero-desc" style="margin-top:8px;">${isEn ? s.desc_en : s.desc_zh}</p>
      <div class="series-hero-foot">
        <div class="series-progress-wrap" style="flex:1; min-width:220px;">
          <div class="series-progress-meta">
            <span>${isEn ? `Track Progress: ${doneCount}/${allIds.length} mastered` : `闯关进度：已玩懂 ${doneCount} / ${allIds.length} 关`}</span>
            <strong>${pct}%</strong>
          </div>
          <div class="series-progress-track">
            <div class="series-progress-fill" style="width:${pct}%;"></div>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button class="btn-ghost" id="series-arena-btn">⚡ ${isEn ? 'Quiz This Track' : '竞技场专刷本系列'}</button>
        ${
          nextUnplayedId
            ? `<button class="btn-primary" id="continue-series-btn">${
                doneCount === 0
                  ? isEn
                    ? '▶ Start First Cluster'
                    : '▶ 开始第 1 关'
                  : doneCount === allIds.length
                  ? isEn
                    ? '🎉 Replay From Start'
                    : '🎉 已全通 · 重温第 1 关'
                  : isEn
                  ? '▶ Continue Next Cluster'
                  : '▶ 继续下一关'
              }</button>`
            : ''
        }
        </div>
      </div>
    </section>

    ${(s.sections || [])
      .map((sec) => {
        const list = (sec.cluster_ids || []).map((id) => state.clusterMap.get(id)).filter(Boolean);
        if (list.length === 0) return '';
        const secDone = list.filter((c) => state.mastered.has(c.id)).length;
        return `
          <section class="domain-group-section">
            <div class="domain-group-head">
              <h3 class="domain-group-title">
                <span>${isEn ? sec.title_en : sec.title_zh}</span>
                <span class="badge badge-stage">${secDone}/${list.length}</span>
              </h3>
              <span class="section-sub">${isEn ? sec.desc_en || '' : sec.desc_zh || ''}</span>
            </div>
            <div class="cluster-grid">${list.map(renderClusterCard).join('')}</div>
          </section>
        `;
      })
      .join('')}
  `;

  root.querySelector('#back-to-series-btn')?.addEventListener('click', () => navigate('series'));
  root.querySelector('#series-arena-btn')?.addEventListener('click', () => {
    state.arenaInitialSource = s.id;
    navigate('arena');
  });
  root.querySelector('#continue-series-btn')?.addEventListener('click', () => {
    if (nextUnplayedId) navigate('cluster', nextUnplayedId);
  });
  bindClusterOpeners(root, s.id);
}

function renderRuMap(root) {
  const isEn = state.langMode === 'en';
  root.innerHTML = `
    <div class="section-head" style="margin-top:0;">
      <h2>${isEn ? '5 Cognitive Rings × 25 Referable Units (RU)' : '5 大认知圈层 × 25 个 RU 体系地图'}</h2>
      <span class="section-sub">${isEn ? 'All 25 RUs are active — click any tile to play its clusters' : '全部 25 个 RU 已点亮，点击任意卡片进入对应词簇'}</span>
    </div>

    ${state.taxonomy.domains
      .map(
        (domain) => `
      <section class="ring-section">
        <div class="ring-header">
          <div class="ring-title-wrap">
            <span class="ring-num" style="background:${domain.accent};">${domain.ring}</span>
            <h3 class="ring-title">${isEn ? domain.en : `${domain.zh} · ${domain.en}`}</h3>
          </div>
          <span class="ring-desc">${isEn ? domain.desc_en : domain.desc_zh}</span>
        </div>
        <div class="ru-grid">
          ${domain.rus
            .map((ru) => {
              const linked = getRuClusters(ru.slug);
              const subjCount = linked.filter((c) => c.category === 'RU').length;
              const doneCount = linked.filter((c) => state.mastered.has(c.id)).length;
              return `
              <button class="ru-tile ${linked.length > 0 ? 'has-content' : ''}" data-open-ru="${ru.slug}">
                <div class="ru-tile-top">
                  <span class="ru-tile-zh">${isEn ? ru.en : ru.zh}</span>
                  <span class="ru-count ${linked.length === 0 ? 'empty' : ''}">
                    ${linked.length > 0 ? (doneCount > 0 ? `✓ ${doneCount}/${linked.length}` : isEn ? `${linked.length} clusters` : `${linked.length} 词簇`) : isEn ? 'Upcoming' : '待生长'}
                  </span>
                </div>
                <span class="ru-tile-en">${ru.slug}${subjCount > 0 ? ` · ${subjCount} ${isEn ? 'Subjects' : '实体锚点'}` : ''}</span>
                <span class="ru-tile-hint">${ru.hint}</span>
                <div class="ru-mini-bar"><div class="ru-mini-bar-fill" style="width:${linked.length ? Math.round((doneCount / linked.length) * 100) : 0}%; background:${domain.accent};"></div></div>
              </button>
            `;
            })
            .join('')}
        </div>
      </section>
    `
      )
      .join('')}
  `;

  const crossRuClusters = state.clusters.filter((c) => c.ru === 'cross-ru');
  if (crossRuClusters.length > 0) {
    const crossSec = document.createElement('section');
    crossSec.className = 'ring-section';
    crossSec.innerHTML = `
      <div class="ring-header">
        <div class="ring-title-wrap">
          <span class="ring-num" style="background:#111827;">∞</span>
          <h3 class="ring-title">${isEn ? 'Cross-RU Universal Hubs & Phrasal Verbs' : '跨领域通用枢纽与万能动词短语（Cross-RU）'}</h3>
        </div>
        <span class="ring-desc">${isEn ? `${crossRuClusters.length} clusters used across all 5 rings` : `贯穿全部 5 大圈层的 ${crossRuClusters.length} 个高频骨架与动词短语`}</span>
      </div>
      <div class="ru-grid">
        ${crossRuClusters
          .map((c) => {
            const done = state.mastered.has(c.id);
            return `
            <button class="ru-tile has-content" data-open-cluster="${c.id}">
              <div class="ru-tile-top">
                <span class="ru-tile-zh">${c.macro.word}</span>
                <span class="ru-count">${done ? '✓' : c.category}</span>
              </div>
              <span class="ru-tile-en">${c.id}</span>
              <span class="ru-tile-hint">${(c.micros || []).slice(0, 3).map((m) => m.word).join(' / ')}</span>
              <div class="ru-mini-bar"><div class="ru-mini-bar-fill" style="width:${done ? 100 : 0}%; background:var(--sd);"></div></div>
            </button>
          `;
          })
          .join('')}
      </div>
    `;
    root.appendChild(crossSec);
    bindClusterOpeners(crossSec, null);
  }

  // Live cross-ring relationship hover highlight on 5x25 RU map
  const relatedMap = new Map();
  state.clusters.forEach((c) => {
    if (c.ru && c.ru !== 'cross-ru') {
      if (!relatedMap.has(c.ru)) relatedMap.set(c.ru, new Set());
      (c.related_rus || []).forEach((r) => {
        if (r !== c.ru && r !== 'cross-ru') {
          relatedMap.get(c.ru).add(r);
          if (!relatedMap.has(r)) relatedMap.set(r, new Set());
          relatedMap.get(r).add(c.ru);
        }
      });
    }
  });
  const ruTiles = [...root.querySelectorAll('[data-open-ru]')];
  ruTiles.forEach((btn) => {
    const slug = btn.dataset.openRu;
    btn.addEventListener('mouseenter', () => {
      const rels = relatedMap.get(slug) || new Set();
      ruTiles.forEach((t) => {
        const ts = t.dataset.openRu;
        if (ts === slug) {
          t.classList.remove('is-dimmed');
        } else if (rels.has(ts)) {
          t.classList.add('is-related');
          t.classList.remove('is-dimmed');
        } else {
          t.classList.add('is-dimmed');
          t.classList.remove('is-related');
        }
      });
    });
    btn.addEventListener('mouseleave', () => {
      ruTiles.forEach((t) => {
        t.classList.remove('is-related', 'is-dimmed');
      });
    });
    btn.addEventListener('click', () => {
      state.filterRu = slug;
      state.filterCategory = 'ALL';
      navigate('clusters', slug);
    });
  });
}

function renderClustersList(root) {
  const isEn = state.langMode === 'en';
  const filtered = getFilteredClusters();
  const toolkitHits = state.search.trim() ? getToolkitMatches(state.search) : [];
  const activeRuInfo = state.filterRu !== 'ALL' ? state.ruMap.get(state.filterRu) : null;
  const useGuidedSections = Boolean(activeRuInfo && state.filterCategory === 'ALL' && !state.search.trim());

  const catOrder = ['RU', 'SD', 'FW', 'Others'];
  const catMetaMap = new Map(state.taxonomy.categories.map((c) => [c.id, c]));
  const grouped = new Map(catOrder.map((id) => [id, []]));
  filtered.forEach((c) => {
    if (grouped.has(c.category)) grouped.get(c.category).push(c);
  });

  const domainHeroHtml = activeRuInfo
    ? `
    <section class="domain-hero">
      <div class="domain-hero-top">
        <button class="back-btn" id="back-to-map-btn">← ${isEn ? 'Back to 5×25 RU Map' : '返回 5×25 RU 地图'}</button>
        <span class="badge badge-stage">${isEn ? `Ring ${activeRuInfo.domain.ring} · ${activeRuInfo.domain.en}` : `圈层 ${activeRuInfo.domain.ring} · ${activeRuInfo.domain.zh}`}</span>
      </div>
      <h2>${isEn ? `${activeRuInfo.en} (${activeRuInfo.slug})` : `${activeRuInfo.zh} · ${activeRuInfo.en}`}</h2>
      <p class="domain-hero-desc">${isEn ? `Seed anchor: ${activeRuInfo.hint}` : `${activeRuInfo.desc_zh} · 示范线索：${activeRuInfo.hint}`}</p>
      ${(() => {
        const ruEntities = grouped.get('RU') || [];
        if (ruEntities.length === 0) return '';
        return `
          <div style="margin:0 0 12px; padding:10px 14px; background:var(--bg); border:1px solid var(--border); border-radius:12px;">
            <div class="section-sub" style="font-weight:700; margin-bottom:6px;">🌳 ${isEn ? `Core Subjects / Entities in ${activeRuInfo.en} (${ruEntities.length})` : `本域核心 Subject（可讨论对象实体树 · ${ruEntities.length} 个锚点）`}</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${ruEntities
                .map((ec) => `<button class="colloc-chip" data-open-cluster="${ec.id}"><strong>${ec.macro.word}</strong>${isEn ? '' : ` · ${ec.macro.zh.split('（')[0]}`}</button>`)
                .join('')}
            </div>
          </div>
        `;
      })()}
      <div class="domain-jump-row">
        ${catOrder
          .map((catId) => {
            const list = grouped.get(catId) || [];
            const meta = catMetaMap.get(catId);
            return `
              <button class="domain-jump-pill" data-cat="${catId}">
                <span class="badge badge-${catId}">${catId}</span>
                <span>${isEn ? meta.en : meta.zh} (${list.length})</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </section>
  `
    : `
    <div class="section-head" style="margin-top:0;">
      <h2>${isEn ? 'All Growing Clusters' : '全部词簇目录'}</h2>
      <span class="section-sub">${filtered.length} ${isEn ? 'clusters matched' : '个匹配词簇'}</span>
    </div>
  `;

  const toolkitHitsHtml = toolkitHits.length
    ? `
      <section class="links-panel" style="margin-top:0; margin-bottom:18px;">
        <h3 style="margin:0 0 8px; font-size:15px;">🧰 ${isEn ? 'Matches from Language Toolkit' : '来自「基础工具箱」的匹配（点击直达）'}</h3>
        <div class="link-chips" style="margin-top:0;">
          ${toolkitHits
            .map(
              (h) => `
            <button class="link-chip" data-open-toolkit="${h.tool}">
              <span class="badge badge-FW">${h.badge}</span>
              <span><strong>${h.title}</strong> · ${h.sub}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  let contentHtml = '';
  if (filtered.length === 0 && toolkitHits.length === 0) {
    contentHtml = `
      <div class="hero" style="text-align:center;">
        <h3 style="margin-top:0;">${isEn ? 'No matching clusters' : '未找到匹配的词簇'}</h3>
        <p style="margin:0 auto 14px;">${isEn ? 'Try another keyword or clear filters to browse all clusters.' : '试试换个关键词，或者清空筛选条件查看全部已有词簇。'}</p>
        <button class="btn-primary" id="reset-filters-btn">${isEn ? 'Show all clusters' : '查看全部已有词簇'}</button>
      </div>
    `;
  } else if (useGuidedSections) {
    contentHtml = catOrder
      .map((catId, idx) => {
        const list = grouped.get(catId) || [];
        if (list.length === 0) return '';
        const meta = catMetaMap.get(catId);
        return `
          <section class="domain-group-section">
            <div class="domain-group-head">
              <h3 class="domain-group-title">
                <span class="badge badge-${catId}">${idx + 1}. ${catId}</span>
                <span>${isEn ? meta.en : meta.zh}</span>
              </h3>
              <span class="section-sub">${list.length} ${isEn ? 'clusters' : '个词簇'} · ${isEn ? meta.desc_en : meta.desc_zh}</span>
            </div>
            <div class="cluster-grid">${list.map(renderClusterCard).join('')}</div>
          </section>
        `;
      })
      .join('');
  } else {
    contentHtml = `<div class="cluster-grid">${filtered.map(renderClusterCard).join('')}</div>`;
  }

  root.innerHTML = `
    ${domainHeroHtml}
    <div class="filter-bar">
      ${['ALL', 'RU', 'SD', 'FW', 'Others']
        .map(
          (cat) => `
        <button class="filter-chip ${state.filterCategory === cat ? 'active' : ''}" data-cat="${cat}">
          ${cat === 'ALL' ? (isEn ? 'All Categories (Guided)' : '全部四类（分区导览）') : cat}
        </button>
      `
        )
        .join('')}
      <button class="filter-chip ${state.onlyStarred ? 'active' : ''}" id="toggle-starred-filter">
        ★ ${isEn ? `Starred (${state.starred.size})` : `仅看收藏 (${state.starred.size})`}
      </button>
      <button class="filter-chip ${state.onlyUnmastered ? 'active' : ''}" id="toggle-unmastered-filter">
        🌱 ${isEn ? `Todo (${Math.max(0, state.clusters.length - state.mastered.size)})` : `仅看未玩懂 (${Math.max(0, state.clusters.length - state.mastered.size)})`}
      </button>
      ${
        state.filterRu !== 'ALL'
          ? `<button class="filter-chip" id="clear-ru-filter">✕ ${isEn ? 'Show all RUs' : `查看全站词簇`}</button>`
          : ''
      }
    </div>
    ${toolkitHitsHtml}
    ${contentHtml}
  `;

  root.querySelector('#back-to-map-btn')?.addEventListener('click', () => navigate('map'));
  root.querySelectorAll('[data-open-toolkit]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('toolkit', btn.dataset.openToolkit));
  });

  root.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filterCategory = btn.dataset.cat;
      render();
    });
  });

  root.querySelector('#toggle-starred-filter')?.addEventListener('click', () => {
    state.onlyStarred = !state.onlyStarred;
    render();
  });
  root.querySelector('#toggle-unmastered-filter')?.addEventListener('click', () => {
    state.onlyUnmastered = !state.onlyUnmastered;
    render();
  });

  const clearRuBtn = root.querySelector('#clear-ru-filter');
  if (clearRuBtn) {
    clearRuBtn.addEventListener('click', () => {
      state.filterRu = 'ALL';
      navigate('clusters');
    });
  }

  const resetBtn = root.querySelector('#reset-filters-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.filterRu = 'ALL';
      state.filterCategory = 'ALL';
      state.onlyStarred = false;
      state.onlyUnmastered = false;
      state.search = '';
      document.getElementById('search-input').value = '';
      navigate('clusters');
    });
  }

  bindClusterOpeners(root);
}

function renderClusterStudio(root) {
  const c = state.clusterMap.get(state.activeClusterId);
  if (!c) {
    navigate('playground');
    return;
  }

  setLastClusterId(c.id);
  if (state.calib.clusterId !== c.id) {
    state.calib = { clusterId: c.id, explore: false, blindPass: false, producePass: false };
    state.rewriteIdx = 0;
    state.rewriteInput = '';
    state.rewriteFeedback = '';
    state.rewriteOk = false;
    state.rewriteMissCount = 0;
    state.clozeDiag = '';
  }
  const isEn = state.langMode === 'en';
  const stage = STAGE_LABEL[c.status] || STAGE_LABEL.seed;
  const ruInfo = state.ruMap.get(c.ru);
  const ruLabel =
    c.ru === 'cross-ru'
      ? isEn
        ? 'Cross-RU Spine'
        : '跨 RU 通用骨架'
      : ruInfo
      ? `${ruInfo.zh} (${ruInfo.slug})`
      : c.ru;

  const linkedIds = [];
  if (c.links) {
    ['RU', 'SD', 'FW', 'Others'].forEach((cat) => {
      (c.links[cat] || []).forEach((id) => {
        if (state.clusterMap.has(id) && id !== c.id) {
          linkedIds.push({ cat, cluster: state.clusterMap.get(id) });
        }
      });
    });
  }

  const isMastered = state.mastered.has(c.id);
  const activeSeries = state.activeSeriesId ? state.seriesMap.get(state.activeSeriesId) : null;
  const seriesIds = activeSeries ? getSeriesClusterIds(activeSeries) : [];
  const idxInSeries = activeSeries ? seriesIds.indexOf(c.id) : -1;
  const nextInSeriesId = idxInSeries >= 0 && idxInSeries + 1 < seriesIds.length ? seriesIds[idxInSeries + 1] : null;
  const backLabel = activeSeries
    ? isEn
      ? `← Back to ${activeSeries.title_en}`
      : `← 返回「${activeSeries.title_zh}」`
    : isEn
    ? '← Back'
    : '← 返回广场';

  root.innerHTML = `
    <div class="back-bar">
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <button class="back-btn" id="back-to-prev">${backLabel}</button>
        ${
          nextInSeriesId
            ? `<button class="btn-primary" id="next-in-series-btn">${isEn ? `Next (${idxInSeries + 2}/${seriesIds.length}) →` : `下一关 (${idxInSeries + 2}/${seriesIds.length}) →`}</button>`
            : activeSeries && idxInSeries === seriesIds.length - 1
            ? `<button class="btn-primary" id="finish-series-btn">${isEn ? '🎉 Finish Track · View Progress' : '🎉 本系列最后一关 · 查看进度'}</button>`
            : ''
        }
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <span class="badge badge-${c.category}">${c.category}</span>
        <span class="badge badge-stage">${isEn ? stage.en : stage.zh}</span>
        <span class="badge badge-micro">RU: ${ruLabel}</span>
        <button class="btn-ghost ${getSpeechRate() < 0.85 ? 'auto-speak-btn active' : ''}" id="toggle-rate-btn">
          ${getSpeechRate() < 0.85 ? (isEn ? '🐢 0.7× Slow' : '🐢 0.7× 慢速') : (isEn ? '🐇 Normal' : '🐇 正常语速')}
        </button>
        <button class="btn-ghost auto-speak-btn ${state.autoSpeak ? 'active' : ''}" id="toggle-autospeak-btn">
          ${state.autoSpeak ? (isEn ? '🔊 Auto-Speak: ON' : '🔊 切换即读：开') : (isEn ? '🔇 Auto-Speak: OFF' : '🔇 切换即读：关')}
        </button>
        <button class="btn-ghost star-btn-lg ${state.starred.has(c.id) ? 'active' : ''}" id="toggle-star-btn">
          ${state.starred.has(c.id) ? (isEn ? '★ Starred' : '★ 已收藏') : (isEn ? '☆ Star' : '☆ 收藏')}
        </button>
        <button class="mastery-btn ${isMastered ? 'done' : ''}" id="toggle-mastery-btn">
          ${isMastered ? (isEn ? '✓ Mastered' : '✓ 已玩懂') : (isEn ? 'Mark as Mastered' : '标记为已玩懂')}
        </button>
      </div>
    </div>

    <section class="studio-header">
      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <span class="badge badge-macro">${isEn ? 'Fallback Anchor' : '兜底大词 · 原始起点'}</span>
        ${(() => {
          const isConv = c.category === 'Others' || c.id.endsWith('-phrasal') || c.id === 'false-friends' || c.id === 'make-do';
          return isConv
            ? `<span class="badge badge-Others">📌 ${isEn ? 'Convention · Learn in Context' : '习惯约定 · 绑定语境直接记'}</span>`
            : `<span class="badge badge-SD">🧠 ${isEn ? 'Derivable Boundary Model' : '边界规律可推演'}</span>`;
        })()}
      </div>
      <div class="studio-title-row">
        <h1 class="studio-word">${c.macro.word}</h1>
        <button class="speak-btn" data-speak="${escAttr(c.macro.word)}" title="朗读单词">🔊</button>
        <span class="studio-phonetic">${c.macro.phonetic || ''}</span>
        ${isEn ? '' : `<span class="studio-zh">${c.macro.zh}</span>`}
      </div>
      <p style="margin:10px 0 6px; color:var(--ink-muted);">${isEn ? c.macro.en_gloss : c.macro.zh_gloss}</p>
      <div style="font-size:14px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <strong>${c.macro.example.en}</strong>
        <button class="speak-btn" data-speak="${escAttr(c.macro.example.en)}" title="${isEn ? 'Speak example' : '朗读例句'}">🔊 ${isEn ? 'Example' : '例句'}</button>
        <button class="mic-btn" id="macro-shadow-btn" title="${isEn ? 'Read this sentence aloud to check pronunciation' : '点击开口跟读整句，实时逐词比对'}">🎙️ ${isEn ? 'Shadow' : '开口跟读'}</button>
        ${isEn ? '' : `<span style="color:var(--ink-subtle);">${c.macro.example.zh}</span>`}
      </div>
      <div id="macro-shadow-slot"></div>
    </section>

    <div class="calib-bar" id="calib-bar">
      <span class="section-sub" style="font-weight:700;">${isEn ? 'Mastery Loop:' : '3 步自动打卡闭环：'}</span>
      <span class="calib-step ${state.calib.explore || isMastered ? 'done' : ''}" id="calib-step-1">${state.calib.explore || isMastered ? '✓' : '①'} ${isEn ? 'Explore Model' : '探索交互模型'}</span>
      <span class="calib-step ${state.calib.blindPass || isMastered ? 'done' : ''}" id="calib-step-2">${state.calib.blindPass || isMastered ? '✓' : '②'} ${isEn ? 'Pass 15s Check' : '通过 15 秒盲测'}</span>
      <span class="calib-step ${state.calib.producePass || isMastered ? 'done' : ''}" id="calib-step-3">${state.calib.producePass || isMastered ? '✓' : '③'} ${isEn ? 'Cloze or Rewrite' : '完成挖空/一句升级'}</span>
    </div>

    <section class="toy-panel" id="toy-mount"></section>
    <div id="rewrite-mount"></div>

    <div id="micros-mount"></div>

    ${
      linkedIds.length > 0
        ? `
      <section class="links-panel">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:6px;">
          <h3 style="margin:0; font-size:16px;">${isEn ? 'Explore Linked Categories Around This RU' : '围绕同一语义网络的四类联动'}</h3>
          <button class="btn-primary" id="start-transfer-duel-btn">⚔️ ${isEn ? 'Cross-Cluster Transfer Duel' : '跨簇迁移混考（本簇 + 关联簇）'}</button>
        </div>
        ${!isEn && c.links?.notes_zh ? `<p class="section-sub" style="margin:0;">${c.links.notes_zh}</p>` : ''}
        <div class="link-chips">
          ${linkedIds
            .map(
              ({ cat, cluster }) => `
            <button class="link-chip" data-open-cluster="${cluster.id}">
              <span class="badge badge-${cat}">${cat}</span>
              <span>${cluster.macro.word}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </section>
    `
        : ''
    }

    <section class="studio-footer-bar">
      <div class="section-sub">
        ${
          isMastered
            ? isEn
              ? '✓ You have mastered this cluster.'
              : '✓ 本关已标记为玩懂，随时可重温。'
            : isEn
            ? 'Finished playing this toy? Mark it done and keep going.'
            : '玩透这一关了？直接打卡并继续下一关，不用滚回顶部。'
        }
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${
          nextInSeriesId
            ? `<button class="btn-primary" id="footer-done-next-btn">${isEn ? `✓ Mark Done & Next (${idxInSeries + 2}/${seriesIds.length}) →` : `✓ 玩懂了 · 下一关 (${idxInSeries + 2}/${seriesIds.length}) →`}</button>`
            : activeSeries && idxInSeries === seriesIds.length - 1
            ? `<button class="btn-primary" id="footer-done-finish-btn">${isEn ? '🎉 Mark Done & Finish Track' : '🎉 打卡通关 · 查看系列进度'}</button>`
            : `<button class="btn-ghost" id="footer-done-btn">${isMastered ? (isEn ? '✓ Mastered' : '✓ 已玩懂') : (isEn ? '✓ Mark as Mastered' : '✓ 标记为已玩懂')}</button>
               <button class="btn-primary" id="footer-random-next-btn">${isEn ? '🎲 Next Random Cluster →' : '🎲 随机下一关 →'}</button>`
        }
      </div>
    </section>
  `;

  const syncCalibUi = (triggerEl = null) => {
    const s1 = root.querySelector('#calib-step-1');
    const s2 = root.querySelector('#calib-step-2');
    const s3 = root.querySelector('#calib-step-3');
    if (s1 && state.calib.explore) { s1.classList.add('done'); s1.textContent = isEn ? '✓ Explore Model' : '✓ 探索交互模型'; }
    if (s2 && state.calib.blindPass) { s2.classList.add('done'); s2.textContent = isEn ? '✓ Pass 15s Check' : '✓ 通过 15 秒盲测'; }
    if (s3 && state.calib.producePass) { s3.classList.add('done'); s3.textContent = isEn ? '✓ Cloze or Rewrite' : '✓ 完成挖空/一句升级'; }
    if (state.calib.blindPass && state.calib.producePass && !state.mastered.has(c.id)) {
      markMastered(c.id);
      removeMistake(c.id);
      state.mastered.add(c.id);
      updateTopStats();
      playSfx('fanfare');
      burstConfetti(triggerEl || root.querySelector('#calib-bar'));
      const mBtn = root.querySelector('#toggle-mastery-btn');
      if (mBtn) {
        mBtn.classList.add('done');
        mBtn.textContent = isEn ? '✓ Mastered' : '✓ 已玩懂';
      }
    }
  };

  const toyOpts = {
    onSelectWord: (text) => {
      if (state.autoSpeak) speakEnglish(text);
    },
    onExplore: () => {
      if (!state.calib.explore) {
        state.calib.explore = true;
        syncCalibUi();
      }
    },
    onPassChallenge: () => {
      state.calib.explore = true;
      state.calib.blindPass = true;
      removeMistake(c.id);
      playSfx('hit', 2);
      if (state.modelFirst && !state.microsRevealed) {
        state.microsRevealed = true;
        renderMicrosSection();
      }
      syncCalibUi();
    },
    onMissChallenge: () => {
      state.calib.explore = true;
      addMistake(c.id);
      playSfx('miss');
      syncCalibUi();
    },
  };

  const toyMount = root.querySelector('#toy-mount');
  if (c.toy && toyMount) {
    if (c.toy.type === 'zoom-lens') renderZoomLens(toyMount, c, state.langMode, toyOpts);
    else if (c.toy.type === 'direction-compass') renderDirectionCompass(toyMount, c, state.langMode, toyOpts);
    else if (c.toy.type === 'logic-switch') renderLogicSwitch(toyMount, c, state.langMode, toyOpts);
    else if (c.toy.type === 'context-mixer') renderContextMixer(toyMount, c, state.langMode, toyOpts);
  } else if (toyMount) {
    toyMount.innerHTML = `<p class="section-sub">该词簇仍处于种子阶段（seed），尚未挂载交互玩具。</p>`;
  }

  root.querySelector('#back-to-prev').addEventListener('click', () => {
    if (activeSeries) navigate('series-detail', activeSeries.id);
    else navigate('playground');
  });
  root.querySelector('#next-in-series-btn')?.addEventListener('click', () => {
    if (nextInSeriesId) navigate('cluster', nextInSeriesId);
  });
  root.querySelector('#finish-series-btn')?.addEventListener('click', () => {
    if (activeSeries) navigate('series-detail', activeSeries.id);
  });
  const syncMasteryUi = () => {
    const done = state.mastered.has(c.id);
    const mBtn = root.querySelector('#toggle-mastery-btn');
    if (mBtn) {
      mBtn.classList.toggle('done', done);
      mBtn.textContent = done ? (isEn ? '✓ Mastered' : '✓ 已玩懂') : (isEn ? 'Mark as Mastered' : '标记为已玩懂');
    }
    const fBtn = root.querySelector('#footer-done-btn');
    if (fBtn) {
      fBtn.textContent = done ? (isEn ? '✓ Mastered' : '✓ 已玩懂') : (isEn ? '✓ Mark as Mastered' : '✓ 标记为已玩懂');
    }
  };

  const renderRewriteSandbox = () => {
    const rwMount = root.querySelector('#rewrite-mount');
    if (!rwMount || !Array.isArray(c.micros) || c.micros.length === 0) return;
    const targetM = c.micros[state.rewriteIdx % c.micros.length];
    const cleanTarget = targetM.word.replace(/\s*\(.*?\)/g, '').trim();
    const maskedEx = targetM.example?.en
      ? targetM.example.en.replace(new RegExp(`\\b${cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'i'), '________')
      : '________';

    rwMount.innerHTML = `
      <section class="rewrite-panel">
        <div class="toy-panel-head">
          <h3 class="toy-panel-title">✍️ ${isEn ? '30-Second Upgrade Sandbox' : '30 秒一句升级沙盒（主动产出）'}</h3>
          <div style="display:flex; gap:8px; align-items:center;">
            <span class="badge badge-stage">${(state.rewriteIdx % c.micros.length) + 1} / ${c.micros.length}</span>
            <button class="btn-ghost" id="rw-next-btn">${isEn ? 'Switch Prompt' : '换一句'}</button>
          </div>
        </div>
        <p class="section-sub" style="margin:4px 0 8px;">
          ${isEn ? `Upgrade fallback "${c.macro.word}" for: ${targetM.when_to_use_en || targetM.en_gloss}` : `别只用大词「${c.macro.word}」兜底——针对「${targetM.when_to_use || targetM.zh}」填入更精准的小词：`}
        </p>
        <div style="font-size:15.5px; font-weight:600; margin-bottom:4px;">${maskedEx}</div>
        ${isEn ? '' : `<div class="section-sub">${targetM.example?.zh || ''}</div>`}
        <div class="rewrite-row">
          <input type="text" id="rw-input" class="rewrite-input" value="${escAttr(state.rewriteInput)}" placeholder="${isEn ? 'Type the sharper micro word…' : '输入精准小词，回车校验…'}" autocomplete="off" spellcheck="false" />
          <button class="btn-primary" id="rw-check-btn">${isEn ? 'Check (Enter)' : '校验 (Enter)'}</button>
          ${state.rewriteMissCount > 0 && !state.rewriteOk ? `<button class="btn-ghost" id="rw-reveal-btn">${isEn ? 'Reveal' : '揭晓答案'}</button>` : ''}
        </div>
        ${state.rewriteFeedback ? `<div class="challenge-feedback ${state.rewriteOk ? 'ok' : 'miss'}" style="margin-top:8px;">${state.rewriteFeedback}</div>` : ''}
      </section>
    `;

    const checkRewrite = () => {
      const raw = (rwMount.querySelector('#rw-input')?.value || '').trim();
      state.rewriteInput = raw;
      const norm = (s) => s.toLowerCase().replace(/[^a-z0-9'\s-]/g, '').replace(/\s+/g, ' ').trim();
      const expected = norm(cleanTarget);
      const got = norm(raw);
      if (got && (got === expected || expected.split('/').map((x) => x.trim()).includes(got))) {
        state.rewriteOk = true;
        state.rewriteFeedback = isEn ? `✓ Sharp upgrade! "${targetM.word}" — ${targetM.example?.en || ''}` : `✓ 升级成功！「${targetM.word}」精准贴合语境。`;
        state.calib.producePass = true;
        playSfx('hit', 2);
        speakEnglish(targetM.example?.en || targetM.word);
        syncCalibUi(rwMount.querySelector('#rw-check-btn'));
        renderRewriteSandbox();
      } else {
        state.rewriteMissCount += 1;
        playSfx('miss');
        const cue = cleanTarget.slice(0, 2);
        state.rewriteFeedback = isEn
          ? `Not quite — starts with "${cue}…" (${targetM.en_gloss}). Try again!`
          : `还没命中——提示：以「${cue}…」开头（${targetM.zh}），再试一次！`;
        renderRewriteSandbox();
        const inp = rwMount.querySelector('#rw-input');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }
    };

    rwMount.querySelector('#rw-check-btn')?.addEventListener('click', checkRewrite);
    rwMount.querySelector('#rw-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); checkRewrite(); }
    });
    rwMount.querySelector('#rw-reveal-btn')?.addEventListener('click', () => {
      state.rewriteInput = cleanTarget;
      state.rewriteOk = false;
      state.rewriteFeedback = isEn ? `Answer: "${targetM.word}" — ${targetM.en_gloss}` : `参考答案：「${targetM.word}」（${targetM.zh}）`;
      renderRewriteSandbox();
    });
    rwMount.querySelector('#rw-next-btn')?.addEventListener('click', () => {
      state.rewriteIdx = (state.rewriteIdx + 1) % c.micros.length;
      state.rewriteInput = '';
      state.rewriteFeedback = '';
      state.rewriteOk = false;
      state.rewriteMissCount = 0;
      renderRewriteSandbox();
    });
  };
  renderRewriteSandbox();

  root.querySelector('#toggle-rate-btn')?.addEventListener('click', (e) => {
    const nextRate = toggleSpeechRate();
    const btn = e.currentTarget;
    btn.classList.toggle('active', nextRate < 0.85);
    btn.textContent = nextRate < 0.85 ? (isEn ? '🐢 0.7× Slow' : '🐢 0.7× 慢速') : (isEn ? '🐇 Normal' : '🐇 正常语速');
  });
  root.querySelector('#toggle-autospeak-btn')?.addEventListener('click', (e) => {
    state.autoSpeak = !state.autoSpeak;
    const btn = e.currentTarget;
    btn.classList.toggle('active', state.autoSpeak);
    btn.textContent = state.autoSpeak ? (isEn ? '🔊 Auto-Speak: ON' : '🔊 切换即读：开') : (isEn ? '🔇 Auto-Speak: OFF' : '🔇 切换即读：关');
  });
  root.querySelector('#footer-done-next-btn')?.addEventListener('click', () => {
    markMastered(c.id);
    state.mastered.add(c.id);
    updateTopStats();
    if (nextInSeriesId) navigate('cluster', nextInSeriesId);
  });
  root.querySelector('#footer-done-finish-btn')?.addEventListener('click', () => {
    markMastered(c.id);
    state.mastered.add(c.id);
    updateTopStats();
    if (activeSeries) navigate('series-detail', activeSeries.id);
  });
  root.querySelector('#footer-done-btn')?.addEventListener('click', (e) => {
    const nowDone = toggleMastered(c.id);
    if (nowDone) { state.mastered.add(c.id); burstConfetti(e.currentTarget); }
    else state.mastered.delete(c.id);
    updateTopStats();
    syncMasteryUi();
  });
  root.querySelector('#footer-random-next-btn')?.addEventListener('click', () => {
    markMastered(c.id);
    state.mastered.add(c.id);
    updateTopStats();
    const pool = state.clusters.filter((item) => !state.mastered.has(item.id));
    const list = pool.length > 0 ? pool : state.clusters;
    const pick = list[Math.floor(Math.random() * list.length)];
    if (pick) navigate('cluster', pick.id);
  });
  root.querySelector('#toggle-star-btn')?.addEventListener('click', (e) => {
    const nowStar = toggleStarred(c.id);
    if (nowStar) state.starred.add(c.id);
    else state.starred.delete(c.id);
    const btn = e.currentTarget;
    btn.classList.toggle('active', nowStar);
    btn.textContent = nowStar ? (isEn ? '★ Starred' : '★ 已收藏') : (isEn ? '☆ Star' : '☆ 收藏');
  });
  const renderMicrosSection = () => {
    const mMount = root.querySelector('#micros-mount');
    if (!mMount) return;
    mMount.innerHTML = `
    <div class="section-head">
      <h2>${isEn ? `Micro Words under "${c.macro.word}"` : `挂靠在「${c.macro.word}」下的精准小词（${c.micros.length}）`}</h2>
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <span class="section-sub">${isEn ? 'Keys: ←/→ toy · Space speak · M done · S star' : '快捷键：←/→ 切玩具 · Space 朗读 · M 打卡 · S 收藏'}</span>
        <button class="btn-ghost ${state.modelFirst ? 'auto-speak-btn active' : ''}" id="toggle-modelfirst-btn" title="${isEn ? 'Hide micro answers until you finish playing the toy' : '默认先隐藏下方微词结论，玩完上方玩具再点开校准'}">
          ${state.modelFirst ? (isEn ? '🔒 Model-First: ON' : '🔒 先玩后看：开') : (isEn ? '👁️ Model-First: OFF' : '👁️ 先玩后看：关')}
        </button>
        <button class="btn-ghost ${state.clozeMode ? 'auto-speak-btn active' : ''}" id="toggle-cloze-btn">
          ${state.clozeMode ? (isEn ? '🧠 Exit Cloze Drill' : '🧠 退出挖空自测') : (isEn ? '🧠 Cloze Active Recall' : '🧠 开启挖空自测')}
        </button>
      </div>
    </div>

    ${
      state.clozeMode
        ? `
      <div class="cloze-bank">
        <span class="section-sub">${isEn ? 'Step 1: Pick a word pill, then click the matching blank below:' : '第 1 步：点选下面一个词胶囊，再点下方对应的例句空格填入：'}</span>
        <div class="cloze-pills">
          ${[...c.micros]
            .sort((a, b) => a.word.localeCompare(b.word))
            .map((m) => {
              const solved = state.clozeSolved.has(m.word);
              const selected = state.clozeSelectedWord === m.word;
              return `<button class="cloze-pill ${solved ? 'solved' : ''} ${selected ? 'selected' : ''}" data-cloze-pick="${escAttr(m.word)}" ${solved ? 'disabled' : ''}>${solved ? '✓ ' : ''}${m.word}</button>`;
            })
            .join('')}
        </div>
        ${state.clozeDiag ? `<div class="cloze-diag">${state.clozeDiag}</div>` : ''}
      </div>
    `
        : ''
    }

    ${
      state.modelFirst && !state.microsRevealed && !state.clozeMode
        ? `<div class="blind-banner" style="text-align:center; padding:22px; background:var(--surface); border-color:var(--border-strong); margin-bottom:18px;">
             <p style="margin:0 0 12px; font-weight:600;">${isEn ? 'Play with the interactive model above first — passing the 15s check auto-unlocks these formal micro cards for calibration, or reveal anytime:' : '先玩透上方的交互模型建立直觉——通过上方 15 秒盲测后会自动展开微词表征供压缩校准，也可随时手动展开：'}</p>
             <button class="btn-primary" id="reveal-micros-btn">👁️ ${isEn ? `Reveal ${c.micros.length} Micro Cards to Calibrate` : `我已玩完玩具 · 展开 ${c.micros.length} 张微词校准`}</button>
           </div>`
        : ''
    }
    <div class="micro-grid" ${state.modelFirst && !state.microsRevealed && !state.clozeMode ? 'hidden' : ''}>
      ${c.micros
        .map((m, idx) => {
          const isHidden = state.clozeMode && !state.clozeSolved.has(m.word);
          const cleanW = m.word.replace(/\s*\(.*?\)/g, '').trim();
          const escW = cleanW.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const masked = isHidden
            ? m.example.en.replace(new RegExp(`\\b${escW}\\w*`, 'i'), '________')
            : m.example.en;
          const displayEx = isHidden && masked === m.example.en ? `${m.example.en.replace(/\S+/, '________')}` : masked;
          return `
        <div class="micro-card ${state.clozeMode && !isHidden ? 'cloze-card-done' : ''}">
          <div class="micro-head">
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="micro-word">${isHidden ? '???' : m.word}</span>
              ${isHidden ? '' : `<button class="speak-btn" data-speak="${escAttr(m.word)}" title="${isEn ? 'Speak' : '朗读'}">🔊</button>`}
            </div>
            <span class="badge badge-micro">L${m.level || 2} · ${m.tag || ''}</span>
          </div>
          <div class="micro-meta">${isHidden ? (isEn ? 'Pick matching word from bank above' : '请从上方词胶囊选词填入') : `${m.phonetic || ''} ${isEn ? '' : `· ${m.zh}`}`}</div>
          <p style="margin:2px 0; font-size:14px;">${isEn ? m.en_gloss : m.zh_gloss}</p>
          ${
            !isHidden && Array.isArray(m.collocations) && m.collocations.length
              ? `
            <div class="colloc-row">
              <span class="colloc-label">${isEn ? 'Collocations:' : '黄金搭配:'}</span>
              ${m.collocations
                .map((col) => `<button class="colloc-chip" data-speak="${escAttr(col)}" title="${isEn ? 'Speak phrase' : '点击朗读搭配'}">🔊 ${col}</button>`)
                .join('')}
            </div>
          `
              : ''
          }
          ${
            isEn
              ? (m.when_to_use_en || m.when_awkward_en
                  ? `<div class="micro-rule">
                       ${m.when_to_use_en ? `<div><strong>Use when:</strong> ${m.when_to_use_en}</div>` : ''}
                       ${m.when_awkward_en ? `<div style="margin-top:4px;"><strong>Avoid:</strong> ${m.when_awkward_en}</div>` : ''}
                     </div>`
                  : '')
              : (m.when_to_use || m.when_awkward
                  ? `<div class="micro-rule">
                       ${m.when_to_use ? `<div><strong>适用：</strong>${m.when_to_use}</div>` : ''}
                       ${m.when_awkward ? `<div style="margin-top:4px;"><strong>避坑：</strong>${m.when_awkward}</div>` : ''}
                     </div>`
                  : '')
          }
          <div class="micro-example">
            ${
              isHidden
                ? `
              <button class="cloze-blank-btn" data-cloze-slot="${escAttr(m.word)}">${displayEx}</button>
              ${isEn ? '' : `<div style="color:var(--ink-subtle); font-size:12.5px; margin-top:4px;">${m.example.zh}</div>`}
            `
                : `
              <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span>${m.example.en}</span>
                  <button class="speak-btn" data-speak="${escAttr(m.example.en)}" title="${isEn ? 'Speak example' : '朗读例句'}">🔊</button>
                </div>
                <button class="compare-toggle-btn" data-compare-idx="${idx}">${isEn ? 'vs Macro' : '🔄 对比大词'}</button>
              </div>
              ${isEn ? '' : `<div style="color:var(--ink-subtle); font-size:12.5px; margin-top:2px;">${m.example.zh}</div>`}
              <div class="compare-macro-box" id="compare-box-${idx}" hidden>
                <div><strong>${isEn ? 'Macro fallback' : '大词兜底说法'} (${c.macro.word}):</strong> ${c.macro.example.en}</div>
                ${isEn ? '' : `<div style="color:var(--ink-subtle); margin-top:2px;">${c.macro.example.zh}</div>`}
              </div>
            `
            }
          </div>
        </div>
      `;
        })
        .join('')}
    </div>

    `;

    mMount.querySelector('#toggle-modelfirst-btn')?.addEventListener('click', () => {
      state.modelFirst = !state.modelFirst;
      state.microsRevealed = false;
      try { localStorage.setItem('vocab_garden_model_first_v1', state.modelFirst ? '1' : '0'); } catch (_) {}
      renderMicrosSection();
    });
    mMount.querySelector('#reveal-micros-btn')?.addEventListener('click', () => {
      state.microsRevealed = true;
      playSfx('pop');
      renderMicrosSection();
    });
    mMount.querySelector('#toggle-cloze-btn')?.addEventListener('click', () => {
      state.clozeMode = !state.clozeMode;
      state.clozeSelectedWord = null;
      state.clozeSolved = new Set();
      state.clozeDiag = '';
      renderMicrosSection();
    });
    mMount.querySelectorAll('[data-cloze-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.clozeSelectedWord = btn.dataset.clozePick;
        renderMicrosSection();
      });
    });
    mMount.querySelectorAll('[data-cloze-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state.clozeSelectedWord) {
          btn.classList.add('shake');
          setTimeout(() => btn.classList.remove('shake'), 350);
          return;
        }
        const targetWord = btn.dataset.clozeSlot;
        if (state.clozeSelectedWord === targetWord) {
          state.clozeSolved.add(targetWord);
          state.clozeSelectedWord = null;
          state.clozeDiag = '';
          playSfx('hit', state.clozeSolved.size);
          const mObj = c.micros.find((x) => x.word === targetWord);
          if (mObj?.example?.en) speakEnglish(mObj.example.en);
          if (state.clozeSolved.size >= c.micros.length) {
            state.calib.producePass = true;
            syncCalibUi(btn);
          }
          burstConfetti(btn);
          renderMicrosSection();
        } else {
          playSfx('miss');
          const pickedM = c.micros.find((x) => x.word === state.clozeSelectedWord);
          const targetM = c.micros.find((x) => x.word === targetWord);
          state.clozeDiag = isEn
            ? `Why not "${pickedM?.word}" here? "${pickedM?.word}" means: ${pickedM?.en_gloss || ''}. Look for a word fitting: ${targetM?.en_gloss || ''}`
            : `为什么不填「${pickedM?.word}」？它指「${pickedM?.zh}」（适用：${pickedM?.when_to_use || pickedM?.zh_gloss}），而这句语境需要的是「${targetM?.when_to_use || targetM?.zh}」。再换一个空格试试！`;
          btn.classList.add('shake');
          setTimeout(() => {
            btn.classList.remove('shake');
            renderMicrosSection();
          }, 320);
        }
      });
    });
    mMount.querySelectorAll('[data-compare-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const box = mMount.querySelector(`#compare-box-${btn.dataset.compareIdx}`);
        if (!box) return;
        box.hidden = !box.hidden;
        btn.classList.toggle('active', !box.hidden);
      });
    });
    mMount.querySelectorAll('[data-speak]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        speakEnglish(btn.dataset.speak, btn);
      });
    });
  };
  renderMicrosSection();

  root.querySelector('#macro-shadow-btn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const slot = root.querySelector('#macro-shadow-slot');
    if (!isSpeechRecSupported()) {
      if (slot) slot.innerHTML = `<div class="shadow-result">⚠️ ${isEn ? 'Voice recognition requires Chrome, Safari, or Edge.' : '当前浏览器暂不支持语音识别（建议使用 Chrome / Safari / Edge）。'}</div>`;
      return;
    }
    startVoiceShadowing(
      c.macro.example.en,
      (res) => {
        btn.classList.remove('listening');
        if (res.ok) burstConfetti(btn);
        if (slot) {
          const wordsHtml = res.wordResults
            .map((w) => `<span class="${w.ok ? 'shadow-w-ok' : 'shadow-w-miss'}">${w.word}</span>`)
            .join(' ');
          slot.innerHTML = `<div class="shadow-result"><span>${res.ok ? (isEn ? '✓ Crisp!' : '✓ 读得很准！') : (isEn ? 'Try again:' : '再跟读一次：')}</span> ${wordsHtml} <span class="section-sub">("${res.heard}")</span></div>`;
        }
      },
      (st) => {
        btn.classList.toggle('listening', st === 'listening');
        if (st === 'listening' && slot) slot.innerHTML = `<div class="shadow-result">🎙️ ${isEn ? 'Listening… read the sentence aloud.' : '正在聆听，请读出上方英文例句…'}</div>`;
        else if (st === 'error' && slot) slot.innerHTML = `<div class="shadow-result">⚠️ ${isEn ? 'Could not catch speech — please try again.' : '未识别到清晰语音，请靠近麦克风重试。'}</div>`;
      }
    );
  });

  root.querySelector('#start-transfer-duel-btn')?.addEventListener('click', () => {
    state.arenaCustomPool = [c.id, ...linkedIds.map((x) => x.cluster.id)];
    navigate('arena');
  });

  root.querySelector('#toggle-mastery-btn')?.addEventListener('click', (e) => {
    const nowDone = toggleMastered(c.id);
    if (nowDone) {
      state.mastered.add(c.id);
      burstConfetti(e.currentTarget);
    } else {
      state.mastered.delete(c.id);
    }
    updateTopStats();
    syncMasteryUi();
  });
  root.querySelectorAll('[data-compare-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const box = root.querySelector(`#compare-box-${btn.dataset.compareIdx}`);
      if (!box) return;
      box.hidden = !box.hidden;
      btn.classList.toggle('active', !box.hidden);
    });
  });
  root.querySelectorAll('[data-speak]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      speakEnglish(btn.dataset.speak, btn);
    });
  });
  bindClusterOpeners(root);
}

function bindClusterOpeners(root, seriesContextId = null) {
  root.querySelectorAll('[data-star-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.starId;
      const nowStar = toggleStarred(id);
      if (nowStar) state.starred.add(id);
      else state.starred.delete(id);
      render();
    });
  });
  root.querySelectorAll('[data-open-cluster]').forEach((el) => {
    el.addEventListener('click', () => {
      setActiveSeries(seriesContextId);
      state.clozeMode = false;
      state.clozeSelectedWord = null;
      state.clozeSolved = new Set();
      state.microsRevealed = false;
      state.activeClusterId = el.dataset.openCluster;
      navigate('cluster', state.activeClusterId);
    });
  });
}

function navigate(view, param = null) {
  state.view = view;
  if (view === 'cluster' && param) {
    state.activeClusterId = param;
    window.location.hash = `#/cluster/${param}`;
  } else if (view === 'series') {
    setActiveSeries(null);
    window.location.hash = '#/series';
  } else if (view === 'series-detail' && param) {
    setActiveSeries(param);
    window.location.hash = `#/series/${param}`;
  } else if (view === 'arena') {
    setActiveSeries(null);
    window.location.hash = '#/arena';
  } else if (view === 'toolkit') {
    setActiveSeries(null);
    if (param && ['dates', 'prepositions', 'numbers', 'units', 'colors', 'irregular', 'pronunciation', 'ukus'].includes(param)) {
      state.activeTool = param;
    }
    window.location.hash = `#/toolkit/${state.activeTool}`;
  } else if (view === 'map') {
    setActiveSeries(null);
    window.location.hash = '#/map';
  } else if (view === 'clusters') {
    setActiveSeries(null);
    if (param && state.ruMap.has(param)) {
      state.filterRu = param;
      window.location.hash = `#/ru/${param}`;
    } else if (state.filterRu !== 'ALL' && state.ruMap.has(state.filterRu)) {
      window.location.hash = `#/ru/${state.filterRu}`;
    } else {
      window.location.hash = '#/clusters';
    }
  } else {
    state.activeSeriesId = null;
    window.location.hash = '#/';
  }
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function syncFromHash() {
  const hash = window.location.hash || '#/';
  if (hash.startsWith('#/cluster/')) {
    const id = hash.replace('#/cluster/', '').trim();
    if (state.clusterMap.has(id)) {
      state.view = 'cluster';
      state.activeClusterId = id;
      if (!state.activeSeriesId) {
        state.activeSeriesId = getSavedSeriesForCluster(id);
      }
      return;
    }
  }
  if (hash.startsWith('#/series/')) {
    const sid = hash.replace('#/series/', '').trim();
    if (state.seriesMap.has(sid)) {
      state.view = 'series-detail';
      state.activeSeriesId = sid;
      return;
    }
  }
  if (hash === '#/series') {
    state.view = 'series';
    state.activeSeriesId = null;
    return;
  }
  if (hash === '#/arena') {
    state.view = 'arena';
    state.activeSeriesId = null;
    return;
  }
  if (hash.startsWith('#/toolkit')) {
    const sub = hash.replace('#/toolkit', '').replace(/^\//, '').trim();
    state.view = 'toolkit';
    state.activeSeriesId = null;
    state.activeTool = ['dates', 'prepositions', 'numbers', 'units', 'colors', 'irregular', 'pronunciation', 'ukus'].includes(sub) ? sub : 'dates';
    return;
  }
  if (hash.startsWith('#/ru/')) {
    const ruSlug = hash.replace('#/ru/', '').trim();
    if (state.ruMap.has(ruSlug)) {
      state.view = 'clusters';
      state.filterRu = ruSlug;
      state.filterCategory = 'ALL';
      return;
    }
  }
  if (hash === '#/map') {
    state.view = 'map';
  } else if (hash === '#/clusters') {
    state.view = 'clusters';
    state.filterRu = 'ALL';
  } else {
    state.view = 'playground';
  }
}

function updateChromeLanguage() {
  const isEn = state.langMode === 'en';
  const tPlay = document.getElementById('tab-playground');
  const tSeries = document.getElementById('tab-series');
  const tArena = document.getElementById('tab-arena');
  const tToolkit = document.getElementById('tab-toolkit');
  const tMap = document.getElementById('tab-map');
  const tClusters = document.getElementById('tab-clusters');
  const search = document.getElementById('search-input');
  const footerCopy = document.getElementById('footer-copy');
  const expBtn = document.getElementById('export-progress-btn');
  const impBtn = document.getElementById('import-progress-btn');
  if (tPlay) tPlay.textContent = isEn ? 'Play' : '玩具';
  if (tSeries) tSeries.textContent = isEn ? 'Series' : '系列';
  if (tArena) tArena.textContent = isEn ? '⚡ Arena' : '⚡ 竞技场';
  if (tToolkit) tToolkit.textContent = isEn ? 'Toolkit' : '工具箱';
  if (tMap) tMap.textContent = isEn ? 'RU Map' : 'RU 地图';
  if (tClusters) tClusters.textContent = isEn ? 'All' : '词库';
  if (search) search.placeholder = isEn ? 'Search words or RUs… (/)' : '搜大词、小词或 RU… (/)';
  if (footerCopy) {
    footerCopy.innerHTML = isEn
      ? 'LexiLens · Cognitive-first English lexicon · Press <code>/</code> to search · Progress saved locally'
      : 'LexiLens · 认知优先的英语交互词库 · 按 <code>/</code> 全局搜索 · 进度本地自动保存';
  }
  if (expBtn) expBtn.textContent = isEn ? '⬇ Backup' : '⬇ 导出进度';
  if (impBtn) impBtn.textContent = isEn ? '⬆ Restore' : '⬆ 导入恢复';
  updateTopStats();
}

function render() {
  const root = document.getElementById('app-root');
  if (!root || !state.taxonomy) return;

  updateChromeLanguage();
  const activeNav = state.view === 'series-detail' ? 'series' : state.view;
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.view === activeNav);
  });

  if (state.view === 'playground') renderPlayground(root);
  else if (state.view === 'series') renderSeriesList(root);
  else if (state.view === 'series-detail') renderSeriesDetail(root);
  else if (state.view === 'arena') {
    const initSrc = state.arenaInitialSource;
    const customPool = state.arenaCustomPool;
    state.arenaInitialSource = null;
    state.arenaCustomPool = null;
    renderArena(root, state, (cid) => navigate('cluster', cid), (tool) => navigate('toolkit', tool), (sid) => navigate('series-detail', sid), initSrc, customPool);
  }
  else if (state.view === 'toolkit') {
    renderToolkit(root, state.toolkit, state.langMode, state.activeTool, (nextTool) => {
      navigate('toolkit', nextTool);
    });
  }
  else if (state.view === 'map') renderRuMap(root);
  else if (state.view === 'clusters') renderClustersList(root);
  else if (state.view === 'cluster') renderClusterStudio(root);
}

function bindGlobalControls() {
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      if (tab.dataset.view === 'clusters') {
        state.filterRu = 'ALL';
      }
      navigate(tab.dataset.view);
    });
  });

  const searchInput = document.getElementById('search-input');
  searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    if (state.search.trim() && state.view !== 'clusters') {
      state.view = 'clusters';
    }
    render();
  });

  const themeBtn = document.getElementById('theme-toggle');
  const syncThemeBtn = (t) => {
    if (themeBtn) themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
  };
  const initTheme = getTheme();
  applyTheme(initTheme);
  syncThemeBtn(initTheme);
  themeBtn?.addEventListener('click', () => {
    syncThemeBtn(toggleTheme());
  });

  const accentBtn = document.getElementById('accent-toggle');
  const syncAccentBtn = (acc) => {
    if (accentBtn) accentBtn.textContent = acc === 'en-GB' ? '🇬🇧' : '🇺🇸';
  };
  syncAccentBtn(getSpeechAccent());
  accentBtn?.addEventListener('click', () => {
    syncAccentBtn(toggleSpeechAccent());
  });

  const sfxBtn = document.getElementById('sfx-toggle');
  const syncSfxBtn = (on) => {
    if (sfxBtn) sfxBtn.textContent = on ? '🔔' : '🔇';
  };
  syncSfxBtn(getSoundEnabled());
  sfxBtn?.addEventListener('click', () => {
    syncSfxBtn(toggleSoundEnabled());
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      state.search = '';
      searchInput.value = '';
      searchInput.blur();
      render();
    }
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  });

  const langBtn = document.getElementById('lang-toggle');
  langBtn.addEventListener('click', () => {
    state.langMode = state.langMode === 'bilingual' ? 'en' : 'bilingual';
    langBtn.textContent = state.langMode === 'bilingual' ? '中/EN' : 'EN';
    render();
  });

  document.getElementById('export-progress-btn')?.addEventListener('click', () => {
    const blob = new Blob([exportProgressJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexilens-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  document.getElementById('import-progress-btn')?.addEventListener('click', () => {
    document.getElementById('import-progress-file')?.click();
  });
  document.getElementById('import-progress-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isEn = state.langMode === 'en';
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = importProgressJson(String(reader.result || ''));
        state.mastered = getMasteredSet();
        state.starred = getStarredSet();
        updateTopStats();
        render();
        alert(isEn ? `Restored ${res.masteredCount} mastered & ${res.starredCount} starred clusters.` : `已恢复 ${res.masteredCount} 个已玩懂词簇与 ${res.starredCount} 个收藏！`);
      } catch {
        alert(isEn ? 'Invalid backup JSON file.' : '备份文件格式无效，请选择 LexiLens 导出的 JSON。');
      }
    };
    reader.readAsText(file);
  });

  window.addEventListener('hashchange', () => {
    syncFromHash();
    render();
  });

  // Keyboard shortcuts inside Cluster Studio
  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (state.view !== 'cluster') return;
    const c = state.clusterMap.get(state.activeClusterId);
    if (!c) return;
    const key = e.key.toLowerCase();
    if (key === 'm') {
      document.getElementById('toggle-mastery-btn')?.click();
    } else if (key === 's') {
      document.getElementById('toggle-star-btn')?.click();
    } else if (key === 'r') {
      document.getElementById('toggle-rate-btn')?.click();
    } else if (e.code === 'Space') {
      e.preventDefault();
      speakEnglish(c.macro?.example?.en || c.macro?.word);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      const toyRoot = document.getElementById('toy-mount');
      if (!toyRoot) return;
      const slider = toyRoot.querySelector('.zoom-slider');
      if (slider) {
        const nextVal = Math.min(Number(slider.max), Math.max(Number(slider.min), Number(slider.value) + delta));
        slider.value = String(nextVal);
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      const btnGroups = ['.switch-btn', '.channel-btn', '.compass-dot'];
      for (const sel of btnGroups) {
        const btns = [...toyRoot.querySelectorAll(sel)];
        if (btns.length > 1) {
          const cur = btns.findIndex((b) => b.classList.contains('active'));
          const next = (cur + delta + btns.length) % btns.length;
          if (sel === '.compass-dot') {
            btns[next]?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          } else {
            btns[next]?.click();
          }
          return;
        }
      }
    }
  });
}

async function init() {
  try {
    await loadData();
    bindGlobalControls();
    syncFromHash();
    render();
  } catch (err) {
    const root = document.getElementById('app-root');
    root.innerHTML = `
      <div class="hero">
        <h2>无法加载本地数据</h2>
        <p>请通过本地 HTTP 服务打开（例如 <code>python3 -m http.server 8080</code>），或直接部署到 GitHub Pages 访问。</p>
        <p style="color:#b91c1c; font-family:var(--font-mono); font-size:12.5px; margin-top:10px;">${err.message}</p>
      </div>
    `;
  }
}

init();
