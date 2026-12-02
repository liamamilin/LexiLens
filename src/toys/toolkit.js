import { speakEnglish } from '../utils.js';

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_ABBR = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];
const MONTHS_ZH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];

const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_ABBR = ['Sun.', 'Mon.', 'Tue.', 'Wed.', 'Thu.', 'Fri.', 'Sat.'];
const DAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ORDINALS_1_31 = [
  '', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth',
  'twenty-first', 'twenty-second', 'twenty-third', 'twenty-fourth', 'twenty-fifth', 'twenty-sixth', 'twenty-seventh', 'twenty-eighth', 'twenty-ninth', 'thirtieth', 'thirty-first',
];

function escAttr(s) {
  return String(s || '').replace(/"/g, '&quot;');
}

function under1000ToWords(n) {
  const parts = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} hundred`);
    n %= 100;
  }
  if (n >= 20) {
    const t = TENS[Math.floor(n / 10)];
    const o = n % 10;
    parts.push(o ? `${t}-${ONES[o]}` : t);
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(' ');
}

function intToEnglishWords(num) {
  if (!Number.isFinite(num) || num < 0) return 'zero';
  num = Math.floor(num);
  if (num === 0) return 'zero';
  if (num >= 1e15) return 'too large (try under 1 quadrillion)';
  const scales = ['', 'thousand', 'million', 'billion', 'trillion'];
  const chunks = [];
  let idx = 0;
  while (num > 0) {
    const rem = num % 1000;
    if (rem > 0) {
      const words = under1000ToWords(rem);
      chunks.unshift(scales[idx] ? `${words} ${scales[idx]}` : words);
    }
    num = Math.floor(num / 1000);
    idx += 1;
  }
  return chunks.join(', ');
}

function formatChineseScale(num) {
  if (!Number.isFinite(num) || num < 0) return '0';
  num = Math.floor(num);
  if (num === 0) return '0';
  const units = [
    { val: 1e12, label: '万亿' },
    { val: 1e8, label: '亿' },
    { val: 1e4, label: '万' },
  ];
  for (const u of units) {
    if (num >= u.val) {
      const q = num / u.val;
      const formatted = Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/\.?0+$/, '');
      return `${formatted} ${u.label}`;
    }
  }
  return num.toLocaleString('en-US');
}

function groupBy4(numStr) {
  const s = String(numStr).replace(/\D/g, '') || '0';
  return s.replace(/\B(?=(\d{4})+(?!\d))/g, ' , ');
}

function yearToSpoken(y) {
  if (y >= 2000 && y <= 2009) {
    return y === 2000 ? 'two thousand' : `two thousand and ${ONES[y - 2000]}`;
  }
  const hi = Math.floor(y / 100);
  const lo = y % 100;
  const hiWords = under1000ToWords(hi);
  if (lo === 0) return `${hiWords} hundred`;
  if (lo < 10) return `${hiWords} oh ${ONES[lo]}`;
  return `${hiWords} ${under1000ToWords(lo)}`;
}

function timeToSpoken(h24, m) {
  const period = h24 < 12 ? 'in the morning (AM)' : h24 < 18 ? 'in the afternoon (PM)' : 'in the evening (PM)';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const nextH12 = (h24 + 1) % 12 === 0 ? 12 : (h24 + 1) % 12;
  const digital =
    m === 0
      ? `${ONES[h12]} o'clock`
      : m < 10
      ? `${ONES[h12]} oh ${ONES[m]}`
      : `${ONES[h12]} ${under1000ToWords(m)}`;

  let natural = digital;
  if (m === 0) natural = `${ONES[h12]} o'clock`;
  else if (m === 15) natural = `a quarter past ${ONES[h12]}`;
  else if (m === 30) natural = `half past ${ONES[h12]}`;
  else if (m === 45) natural = `a quarter to ${ONES[nextH12]}`;
  else if (m < 30) natural = `${under1000ToWords(m)} past ${ONES[h12]}`;
  else natural = `${under1000ToWords(60 - m)} to ${ONES[nextH12]}`;

  return { digital, natural, period };
}

export function renderToolkit(root, toolkitData, langMode, activeTool, onChangeTool) {
  const isEn = langMode === 'en';
  const tool = ['dates', 'numbers', 'irregular'].includes(activeTool) ? activeTool : 'dates';

  root.innerHTML = `
    <section class="hero" style="margin-bottom:20px;">
      <div class="hero-eyebrow">
        ${isEn ? 'Language Toolkit · Closed Systems · Interactive Drills' : '基础工具箱 · 封闭规则系统 · 2 分钟交互速查'}
      </div>
      <h1>${isEn ? 'Dates, Numbers & Irregular Verbs — learned by interaction, not rote tables.' : '日期、数字与不规则动词：别死背表格，直接上手玩熟'}</h1>
      <p>
        ${
          isEn
            ? 'Everyday building blocks that do not belong inside semantic Macro→Micro clusters: live date & clock speakers, Chinese-to-English big-number converter, and 60 irregular verbs grouped by sound pattern.'
            : '这里专门收纳不属于“大词→小词”的封闭基础系统：日期时刻实时播报、专治“万/亿”痛点的数字换算器，以及按音变家族分组的 60 个高频不规则动词。'
        }
      </p>
      <div class="toolkit-tabs">
        <button class="toolkit-tab ${tool === 'dates' ? 'active' : ''}" data-tool="dates">
          📅 ${isEn ? 'Dates & Time' : '日期与时间'}
        </button>
        <button class="toolkit-tab ${tool === 'numbers' ? 'active' : ''}" data-tool="numbers">
          🔢 ${isEn ? 'Numbers & Units' : '数字与换算'}
        </button>
        <button class="toolkit-tab ${tool === 'irregular' ? 'active' : ''}" data-tool="irregular">
          ⚡ ${isEn ? '60 Irregular Verbs' : '60 个不规则动词'}
        </button>
      </div>
    </section>

    <div id="toolkit-body"></div>
  `;

  root.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeTool(btn.dataset.tool));
  });

  const body = root.querySelector('#toolkit-body');
  if (tool === 'dates') renderDatesPanel(body, toolkitData?.dates_time, isEn);
  else if (tool === 'numbers') renderNumbersPanel(body, toolkitData?.numbers_units, isEn);
  else renderIrregularPanel(body, toolkitData?.irregular_verbs, isEn);
}

function renderDatesPanel(container, data, isEn) {
  let year = 2026;
  let month = 5; // 1..12
  let day = 3;
  let hour = 8;
  let minute = 45;
  let activePrepIdx = 0;
  let quizIdx = 0;
  let quizFeedback = '';

  function paint() {
    const dt = new Date(year, month - 1, day);
    const weekdayIdx = dt.getDay();
    const usDate = `${DAYS_EN[weekdayIdx]}, ${MONTHS_EN[month - 1]} ${ORDINALS_1_31[day]}, ${yearToSpoken(year)}`;
    const ukDate = `${DAYS_EN[weekdayIdx]}, the ${ORDINALS_1_31[day]} of ${MONTHS_EN[month - 1]}, ${yearToSpoken(year)}`;
    const tInfo = timeToSpoken(hour, minute);
    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');

    const preps = data?.prepositions || [];
    const activePrep = preps[activePrepIdx] || preps[0];
    const quizzes = data?.quiz || [];
    const q = quizzes[quizIdx];

    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">📅 ${isEn ? 'Live Date & Clock Speaker' : '日期与时刻实时播报器'}</h2>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button class="btn-ghost" data-preset-date="1998-10-12">1998-10-12</button>
            <button class="btn-ghost" data-preset-date="2005-02-01">2005-02-01</button>
            <button class="btn-ghost" data-preset-date="2026-05-03">2026-05-03</button>
            <button class="btn-ghost" data-preset-time="08:15">08:15</button>
            <button class="btn-ghost" data-preset-time="08:30">08:30</button>
            <button class="btn-ghost" data-preset-time="08:45">08:45</button>
            <button class="btn-ghost" data-preset-time="14:05">14:05</button>
          </div>
        </div>
        <p class="toy-prompt">
          ${isEn ? 'Pick any date or time to hear natural US/UK date formats and clock expressions.' : '随意切换日期和时刻，对比美式/英式日期读法与地道时钟表达（quarter past / half past / to）。'}
        </p>

        <div class="toolkit-two-col">
          <div class="toolkit-box">
            <div class="toolkit-controls-row">
              <label>${isEn ? 'Year' : '年份'}
                <input type="number" id="tk-year" min="1900" max="2099" value="${year}" class="tk-input" />
              </label>
              <label>${isEn ? 'Month' : '月份'}
                <select id="tk-month" class="tk-input">
                  ${MONTHS_EN.map((m, i) => `<option value="${i + 1}" ${month === i + 1 ? 'selected' : ''}>${i + 1} · ${m}</option>`).join('')}
                </select>
              </label>
              <label>${isEn ? 'Day' : '日期'}
                <select id="tk-day" class="tk-input">
                  ${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${day === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="tk-readout">
              <div class="tk-readout-row">
                <span class="badge badge-RU">${isEn ? 'US Spoken' : '美式读法'}</span>
                <strong>${usDate}</strong>
                <button class="speak-btn" data-speak="${escAttr(usDate)}">🔊</button>
              </div>
              <div class="tk-readout-row">
                <span class="badge badge-SD">${isEn ? 'UK Spoken' : '英式读法'}</span>
                <strong>${ukDate}</strong>
                <button class="speak-btn" data-speak="${escAttr(ukDate)}">🔊</button>
              </div>
            </div>
          </div>

          <div class="toolkit-box">
            <div class="toolkit-controls-row">
              <label>${isEn ? 'Hour (0–23)' : '小时 (0–23)'}
                <input type="number" id="tk-hour" min="0" max="23" value="${hour}" class="tk-input" />
              </label>
              <label>${isEn ? 'Minute (0–59)' : '分钟 (0–59)'}
                <input type="number" id="tk-min" min="0" max="59" value="${minute}" class="tk-input" />
              </label>
              <div class="tk-digital-badge">${hh}:${mm}</div>
            </div>
            <div class="tk-readout">
              <div class="tk-readout-row">
                <span class="badge badge-FW">${isEn ? 'Natural' : '地道读法'}</span>
                <strong>${tInfo.natural}</strong>
                <button class="speak-btn" data-speak="${escAttr(tInfo.natural)}">🔊</button>
              </div>
              <div class="tk-readout-row">
                <span class="badge badge-Others">${isEn ? 'Digital' : '直报数字'}</span>
                <strong>${tInfo.digital}</strong>
                <button class="speak-btn" data-speak="${escAttr(tInfo.digital)}">🔊</button>
                <span class="section-sub">${tInfo.period}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🧭 ${isEn ? 'in / on / at Time Preposition Switch' : '时间介词 in / on / at 防错开关'}</h2>
          <div class="switch-buttons">
            ${preps
              .map(
                (p, idx) => `
              <button class="switch-btn ${idx === activePrepIdx ? 'active' : ''}" data-prep-idx="${idx}">${p.prep}</button>
            `
              )
              .join('')}
          </div>
        </div>
        ${
          activePrep
            ? `
          <div class="toolkit-box" style="margin-top:12px;">
            <h3 style="margin:0 0 6px; font-size:17px;">${isEn ? activePrep.title_en : activePrep.title_zh}</h3>
            <p style="margin:0 0 10px; color:var(--ink-muted); font-size:14px;">${isEn ? activePrep.rule_en : activePrep.rule_zh}</p>
            <div style="display:grid; gap:8px; margin-bottom:10px;">
              ${activePrep.examples
                .map(
                  (ex) => `
                <div class="tk-readout-row">
                  <strong>${ex.en}</strong>
                  <button class="speak-btn" data-speak="${escAttr(ex.en)}">🔊</button>
                  ${isEn ? '' : `<span class="section-sub">${ex.zh}</span>`}
                </div>
              `
                )
                .join('')}
            </div>
            ${!isEn && activePrep.pitfall_zh ? `<div class="zoom-insight">${activePrep.pitfall_zh}</div>` : ''}
          </div>
        `
            : ''
        }

        ${
          q
            ? `
          <div class="challenge-box">
            <div class="challenge-head">
              <span>⚡ ${isEn ? `Quick Check (${quizIdx + 1}/${quizzes.length})` : `一秒自测 (${quizIdx + 1}/${quizzes.length})`}</span>
              <button class="btn-ghost" id="next-prep-quiz">${isEn ? 'Next →' : '换一题 →'}</button>
            </div>
            <div style="font-size:16px; font-weight:700; margin-bottom:4px;">${q.sentence_en}</div>
            ${isEn ? '' : `<div class="section-sub" style="margin-bottom:8px;">${q.sentence_zh}</div>`}
            <div class="challenge-actions">
              ${['at', 'on', 'in', '∅ (不填)']
                .map((opt) => `<button class="btn-ghost" data-quiz-ans="${opt}">${opt}</button>`)
                .join('')}
              ${quizFeedback ? `<span class="challenge-feedback ${quizFeedback.startsWith('✓') ? 'ok' : 'miss'}">${quizFeedback}</span>` : ''}
            </div>
          </div>
        `
            : ''
        }
      </section>

      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🗓️ ${isEn ? 'Tap to Hear: Weekdays & Months' : '星期与月份速查（点击即读）'}</h2>
        </div>
        <div class="tk-chip-grid" style="margin-bottom:14px;">
          ${DAYS_EN.map(
            (d, i) => `
            <button class="tk-word-chip" data-speak="${d}">
              <strong>${d}</strong>
              <span>${DAYS_ABBR[i]}${isEn ? '' : ` · ${DAYS_ZH[i]}`}</span>
            </button>
          `
          ).join('')}
        </div>
        <div class="tk-chip-grid">
          ${MONTHS_EN.map(
            (m, i) => `
            <button class="tk-word-chip" data-speak="${m}">
              <strong>${m}</strong>
              <span>${MONTHS_ABBR[i]}${isEn ? '' : ` · ${MONTHS_ZH[i]}`}</span>
            </button>
          `
          ).join('')}
        </div>
      </section>
    `;

    container.querySelector('#tk-year')?.addEventListener('change', (e) => {
      year = Math.min(2099, Math.max(1900, Number(e.target.value) || 2026));
      paint();
    });
    container.querySelector('#tk-month')?.addEventListener('change', (e) => {
      month = Number(e.target.value) || 1;
      paint();
    });
    container.querySelector('#tk-day')?.addEventListener('change', (e) => {
      day = Number(e.target.value) || 1;
      paint();
    });
    container.querySelector('#tk-hour')?.addEventListener('change', (e) => {
      hour = Math.min(23, Math.max(0, Number(e.target.value) || 0));
      paint();
    });
    container.querySelector('#tk-min')?.addEventListener('change', (e) => {
      minute = Math.min(59, Math.max(0, Number(e.target.value) || 0));
      paint();
    });
    container.querySelectorAll('[data-preset-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [y, m, d] = btn.dataset.presetDate.split('-').map(Number);
        year = y; month = m; day = d;
        paint();
      });
    });
    container.querySelectorAll('[data-preset-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [h, m] = btn.dataset.presetTime.split(':').map(Number);
        hour = h; minute = m;
        paint();
      });
    });
    container.querySelectorAll('[data-prep-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePrepIdx = Number(btn.dataset.prepIdx);
        paint();
      });
    });
    container.querySelectorAll('[data-quiz-ans]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.quizAns === q.answer) {
          quizFeedback = `✓ ${isEn ? 'Correct!' : `答对了！${q.explain_zh}`}`;
        } else {
          quizFeedback = `✕ ${isEn ? `Try again — answer is ${q.answer}` : `再想想：${q.explain_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-prep-quiz')?.addEventListener('click', () => {
      quizIdx = (quizIdx + 1) % quizzes.length;
      quizFeedback = '';
      paint();
    });
    bindSpeakButtons(container);
  }

  paint();
}

function renderNumbersPanel(container, data, isEn) {
  let rawNum = 1000000;
  let activeCatIdx = 0;

  function paint() {
    const enWords = intToEnglishWords(rawNum);
    const enGrouped = rawNum.toLocaleString('en-US');
    const zhGrouped = groupBy4(rawNum);
    const zhScale = formatChineseScale(rawNum);
    const cats = data?.categories || [];
    const activeCat = cats[activeCatIdx] || cats[0];

    const presets = [
      { n: 10000, zh: '1 万' },
      { n: 100000, zh: '10 万' },
      { n: 1000000, zh: '100 万' },
      { n: 10000000, zh: '1 千万' },
      { n: 100000000, zh: '1 亿' },
      { n: 1000000000, zh: '10 亿' },
    ];

    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🔢 ${isEn ? 'Big Number Converter (3-Digit vs 4-Digit Grouping)' : '中英大数进位转换器（专治“万 / 亿”算不过来）'}</h2>
        </div>
        <p class="toy-prompt">
          ${isEn ? 'Type any number or tap a preset to compare English 3-digit (thousand/million/billion) vs Chinese 4-digit (万/亿) grouping.' : '英文按 3 位一撇（thousand / million / billion），中文按 4 位一节（万 / 亿）——输一个数，立刻看透对应关系。'}
        </p>

        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:14px;">
          <input type="number" id="tk-bignum" min="0" max="999999999999" value="${rawNum}" class="tk-input tk-input-lg" />
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${presets
              .map(
                (p) => `<button class="btn-ghost ${rawNum === p.n ? 'auto-speak-btn active' : ''}" data-preset-num="${p.n}">${isEn ? p.n.toLocaleString('en-US') : p.zh}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="toolkit-two-col">
          <div class="toolkit-box">
            <span class="badge badge-RU">${isEn ? 'English 3-Digit Grouping' : '英文 3 位分节'}</span>
            <div class="tk-big-figure">${enGrouped}</div>
            <div class="tk-readout-row" style="margin-top:8px;">
              <strong>${enWords}</strong>
              <button class="speak-btn" data-speak="${escAttr(enWords)}">🔊 ${isEn ? 'Speak' : '朗读'}</button>
            </div>
          </div>
          <div class="toolkit-box">
            <span class="badge badge-Others">${isEn ? 'Chinese 4-Digit Grouping' : '中文 4 位分节（万 / 亿）'}</span>
            <div class="tk-big-figure">${zhGrouped}</div>
            <div class="tk-readout-row" style="margin-top:8px;">
              <strong>≈ ${zhScale}</strong>
            </div>
          </div>
        </div>
      </section>

      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">📐 ${isEn ? 'Everyday Number Formats' : '日常高频数字表达切换台'}</h2>
        </div>
        <div class="scenario-tabs">
          ${cats
            .map(
              (cat, idx) => `
            <button class="scenario-tab ${idx === activeCatIdx ? 'active' : ''}" data-num-cat="${idx}">
              ${isEn ? cat.title_en : cat.title_zh}
            </button>
          `
            )
            .join('')}
        </div>
        ${
          activeCat
            ? `
          <div class="zoom-insight" style="margin-bottom:14px;">${isEn ? activeCat.note_en : activeCat.note_zh}</div>
          <div class="micro-grid">
            ${activeCat.items
              .map(
                (item) => `
              <div class="micro-card">
                <div class="micro-head">
                  <span class="micro-word">${item.symbol}</span>
                  <button class="speak-btn" data-speak="${escAttr(item.spoken)}">🔊 ${isEn ? 'Word' : '读法'}</button>
                </div>
                <div style="font-weight:700; color:var(--ru); font-size:15px;">${item.spoken}</div>
                <div class="micro-example">
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span>${item.example_en}</span>
                    <button class="speak-btn" data-speak="${escAttr(item.example_en)}">🔊</button>
                  </div>
                  ${isEn ? '' : `<div class="section-sub" style="margin-top:2px;">${item.example_zh}</div>`}
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
      </section>
    `;

    container.querySelector('#tk-bignum')?.addEventListener('change', (e) => {
      rawNum = Math.max(0, Math.min(999999999999, Math.floor(Number(e.target.value) || 0)));
      paint();
    });
    container.querySelectorAll('[data-preset-num]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rawNum = Number(btn.dataset.presetNum);
        paint();
      });
    });
    container.querySelectorAll('[data-num-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCatIdx = Number(btn.dataset.numCat);
        paint();
      });
    });
    bindSpeakButtons(container);
  }

  paint();
}

function renderIrregularPanel(container, data, isEn) {
  const families = data?.families || [];
  const allVerbs = families.flatMap((f) => f.verbs.map((v) => ({ ...v, familyId: f.id, familyTitle: isEn ? f.title_en : f.title_zh })));

  let activeFamily = 'ALL';
  let activeTense = 'past'; // 'base' | 'past' | 'pp'
  let searchQ = '';
  let drillMode = false;
  let drillIdx = 0;
  let drillRevealed = false;

  function getFiltered() {
    const q = searchQ.trim().toLowerCase();
    return allVerbs.filter((v) => {
      if (activeFamily !== 'ALL' && v.familyId !== activeFamily) return false;
      if (!q) return true;
      return `${v.base} ${v.past} ${v.pp} ${v.zh}`.toLowerCase().includes(q);
    });
  }

  function paint() {
    const filtered = getFiltered();
    const drillVerb = filtered[drillIdx % Math.max(1, filtered.length)];

    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">⚡ ${isEn ? `60 Irregular Verbs by Sound Pattern` : `60 个高频不规则动词（按 6 大音变家族记忆）`}</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <button class="btn-primary" id="toggle-drill-btn">
              ${drillMode ? (isEn ? '📋 Back to Full Grid' : '📋 返回家族词卡') : (isEn ? '🎯 Quick Blind Drill' : '🎯 开启盲测抽查')}
            </button>
          </div>
        </div>

        <div class="filter-bar" style="margin-top:12px;">
          <button class="filter-chip ${activeFamily === 'ALL' ? 'active' : ''}" data-fam="ALL">
            ${isEn ? `All 6 Families (${allVerbs.length})` : `全部 6 大家族 (${allVerbs.length})`}
          </button>
          ${families
            .map(
              (f) => `
            <button class="filter-chip ${activeFamily === f.id ? 'active' : ''}" data-fam="${f.id}">
              ${isEn ? f.title_en : f.title_zh} (${f.verbs.length})
            </button>
          `
            )
            .join('')}
        </div>

        ${
          !drillMode
            ? `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <span class="section-sub">${isEn ? 'Example Tense:' : '例句时态一键切换：'}</span>
              <button class="switch-btn ${activeTense === 'base' ? 'active' : ''}" data-tense="base">${isEn ? 'Base' : '原形'}</button>
              <button class="switch-btn ${activeTense === 'past' ? 'active' : ''}" data-tense="past">${isEn ? 'Past' : '过去式'}</button>
              <button class="switch-btn ${activeTense === 'pp' ? 'active' : ''}" data-tense="pp">${isEn ? 'Past Participle' : '过去分词'}</button>
            </div>
            <input type="search" id="irr-search" class="search-input" value="${escAttr(searchQ)}" placeholder="${isEn ? 'Filter verb…' : '搜动词或中文…'}" />
          </div>
        `
            : ''
        }

        ${
          drillMode && drillVerb
            ? `
          <div class="toolkit-box" style="text-align:center; padding:28px 20px;">
            <span class="badge badge-FW">${drillVerb.familyTitle}</span>
            <div style="font-size:36px; font-weight:800; margin:12px 0 4px;">${drillVerb.base}</div>
            <div class="section-sub" style="margin-bottom:16px;">${drillVerb.phonetic}${isEn ? '' : ` · ${drillVerb.zh}`}</div>
            ${
              drillRevealed
                ? `
              <div style="font-size:22px; font-weight:800; color:var(--sd); margin-bottom:10px;">
                ${drillVerb.base} → ${drillVerb.past} → ${drillVerb.pp}
                <button class="speak-btn" data-speak="${escAttr(`${drillVerb.base}, ${drillVerb.past}, ${drillVerb.pp}`)}">🔊</button>
              </div>
              <div style="font-size:14.5px; color:var(--ink-muted); margin-bottom:16px;">
                <div><strong>Past:</strong> ${drillVerb.ex_past}</div>
                <div style="margin-top:4px;"><strong>PP:</strong> ${drillVerb.ex_pp}</div>
              </div>
            `
                : `<p class="section-sub" style="margin-bottom:16px;">${isEn ? 'Say the Past & Past Participle aloud, then reveal!' : '先在心里说出它的过去式和过去分词，再翻牌核对！'}</p>`
            }
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              ${
                !drillRevealed
                  ? `<button class="btn-primary" id="reveal-drill-btn">${isEn ? 'Reveal Answer' : '翻牌看答案'}</button>`
                  : `<button class="btn-primary" id="next-drill-btn">${isEn ? 'Next Random Verb →' : '下一题（随机抽取）→'}</button>`
              }
            </div>
          </div>
        `
            : `
          ${families
            .filter((f) => activeFamily === 'ALL' || f.id === activeFamily)
            .map((f) => {
              const list = filtered.filter((v) => v.familyId === f.id);
              if (list.length === 0) return '';
              return `
                <section class="domain-group-section" style="margin-top:16px;">
                  <div class="domain-group-head">
                    <h3 class="domain-group-title">
                      <span>${isEn ? f.title_en : f.title_zh}</span>
                      <span class="badge badge-macro">${f.pattern}</span>
                    </h3>
                    <span class="section-sub">${isEn ? f.desc_en : f.desc_zh}</span>
                  </div>
                  <div class="micro-grid">
                    ${list
                      .map((v) => {
                        const ex = activeTense === 'base' ? v.ex_base : activeTense === 'past' ? v.ex_past : v.ex_pp;
                        const trioSpeak = `${v.base}, ${v.past}, ${v.pp}`;
                        return `
                          <div class="micro-card">
                            <div class="micro-head">
                              <div class="irr-trio">
                                <span class="${activeTense === 'base' ? 'irr-hi' : ''}">${v.base}</span>
                                <span class="cluster-arrow">→</span>
                                <span class="${activeTense === 'past' ? 'irr-hi' : ''}">${v.past}</span>
                                <span class="cluster-arrow">→</span>
                                <span class="${activeTense === 'pp' ? 'irr-hi' : ''}">${v.pp}</span>
                              </div>
                              <button class="speak-btn" data-speak="${escAttr(trioSpeak)}" title="${isEn ? 'Speak trio' : '三态连读'}">🔊</button>
                            </div>
                            <div class="micro-meta">${v.phonetic}${isEn ? '' : ` · ${v.zh}`}</div>
                            <div class="micro-example">
                              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                                <span>${ex}</span>
                                <button class="speak-btn" data-speak="${escAttr(ex)}">🔊</button>
                              </div>
                            </div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </section>
              `;
            })
            .join('')}
        `
        }
      </section>
    `;

    container.querySelector('#toggle-drill-btn')?.addEventListener('click', () => {
      drillMode = !drillMode;
      drillRevealed = false;
      drillIdx = Math.floor(Math.random() * Math.max(1, filtered.length));
      paint();
    });
    container.querySelectorAll('[data-fam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFamily = btn.dataset.fam;
        drillRevealed = false;
        drillIdx = 0;
        paint();
      });
    });
    container.querySelectorAll('[data-tense]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTense = btn.dataset.tense;
        paint();
      });
    });
    const searchEl = container.querySelector('#irr-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        searchQ = e.target.value;
        paint();
        const nextEl = container.querySelector('#irr-search');
        if (nextEl) {
          nextEl.focus();
          nextEl.setSelectionRange(searchQ.length, searchQ.length);
        }
      });
    }
    container.querySelector('#reveal-drill-btn')?.addEventListener('click', () => {
      drillRevealed = true;
      paint();
    });
    container.querySelector('#next-drill-btn')?.addEventListener('click', () => {
      drillIdx = Math.floor(Math.random() * Math.max(1, filtered.length));
      drillRevealed = false;
      paint();
    });
    bindSpeakButtons(container);
  }

  paint();
}

function bindSpeakButtons(root) {
  root.querySelectorAll('[data-speak]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      speakEnglish(btn.dataset.speak);
    });
  });
}
