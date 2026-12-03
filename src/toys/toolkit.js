import { speakEnglish, getSpeechRate, toggleSpeechRate, playSfx, startVoiceShadowing, isSpeechRecSupported, burstConfetti } from '../utils.js';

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
  const tool = ['dates', 'prepositions', 'numbers', 'units', 'colors', 'irregular', 'pronunciation', 'ukus'].includes(activeTool) ? activeTool : 'dates';

  root.innerHTML = `
    <section class="hero" style="margin-bottom:20px;">
      <div class="hero-eyebrow">
        ${isEn ? 'Language Toolkit · 8 Interactive Everyday Labs' : '基础工具箱 · 8 大高频认知实验室与速查'}
      </div>
      <h1>${isEn ? 'Dates, Numbers, Units, Colors & Irregular Verbs — interactive, not rote tables.' : '日期、数字、度量衡、颜色指路与不规则动词：直接上手玩熟'}</h1>
      <p>
        ${
          isEn
            ? 'Everyday building blocks outside Macro→Micro clusters: live date & clock speaker, big-number converter, US/metric unit converter, color palette & street directions, and 120 irregular verbs + Past Participle mastery.'
            : '专门收纳日常高频封闭基础系统：日期时刻实时播报、专治“万/亿”的数字换算、英美度量衡实时换算、真实色板与指路方位，以及按 8 大音变家族梳理的 120 个不规则动词与过去分词用法。'
        }
      </p>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-top:18px;">
      <div class="toolkit-tabs" style="margin-top:0;">
        <button class="toolkit-tab ${tool === 'dates' ? 'active' : ''}" data-tool="dates">
          📅 ${isEn ? 'Dates & Time' : '日期与时间'}
        </button>
        <button class="toolkit-tab ${tool === 'prepositions' ? 'active' : ''}" data-tool="prepositions">
          📦 ${isEn ? 'Preposition Lab (16)' : '空间介词实验室 (16)'}
        </button>
        <button class="toolkit-tab ${tool === 'numbers' ? 'active' : ''}" data-tool="numbers">
          🔢 ${isEn ? 'Numbers' : '数字与换算'}
        </button>
        <button class="toolkit-tab ${tool === 'units' ? 'active' : ''}" data-tool="units">
          📏 ${isEn ? 'US ↔ Metric' : '英美度量衡'}
        </button>
        <button class="toolkit-tab ${tool === 'colors' ? 'active' : ''}" data-tool="colors">
          🎨 ${isEn ? 'Colors & Directions' : '颜色与指路'}
        </button>
        <button class="toolkit-tab ${tool === 'irregular' ? 'active' : ''}" data-tool="irregular">
          ⚡ ${isEn ? '120 Irregular Verbs & PP' : '120 不规则动词 & PP'}
        </button>
        <button class="toolkit-tab ${tool === 'pronunciation' ? 'active' : ''}" data-tool="pronunciation">
          🔊 ${isEn ? 'Pronunciation Traps' : '发音排雷 (24)'}
        </button>
        <button class="toolkit-tab ${tool === 'ukus' ? 'active' : ''}" data-tool="ukus">
          🇬🇧🇺🇸 ${isEn ? 'UK vs US (32)' : '英美对照 (32)'}
        </button>
      </div>
      <button class="btn-ghost ${getSpeechRate() < 0.85 ? 'auto-speak-btn active' : ''}" id="tk-rate-btn">
        ${getSpeechRate() < 0.85 ? (isEn ? '🐢 0.7× Slow' : '🐢 0.7× 慢速') : (isEn ? '🐇 Normal' : '🐇 正常语速')}
      </button>
      </div>
    </section>

    <div id="toolkit-body"></div>
  `;

  root.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeTool(btn.dataset.tool));
  });
  root.querySelector('#tk-rate-btn')?.addEventListener('click', () => {
    toggleSpeechRate();
    renderToolkit(root, toolkitData, langMode, tool, onChangeTool);
  });

  const body = root.querySelector('#toolkit-body');
  if (tool === 'dates') renderDatesPanel(body, toolkitData?.dates_time, isEn);
  else if (tool === 'prepositions') renderPrepositionsLab(body, toolkitData?.prepositions_lab, isEn);
  else if (tool === 'numbers') renderNumbersPanel(body, toolkitData?.numbers_units, isEn);
  else if (tool === 'units') renderUnitsPanel(body, toolkitData?.units_measures, isEn);
  else if (tool === 'colors') renderColorsPanel(body, toolkitData?.colors_directions, isEn);
  else if (tool === 'pronunciation') renderPronunciationPanel(body, toolkitData?.pronunciation_traps, isEn);
  else if (tool === 'ukus') renderUkUsPanel(body, toolkitData?.uk_us_pairs, isEn);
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
    const maxDay = new Date(year, month, 0).getDate();
    if (day > maxDay) day = maxDay;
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
                  ${Array.from({ length: maxDay }, (_, i) => `<option value="${i + 1}" ${day === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}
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
          <h2 class="toy-panel-title">🧭 ${isEn ? 'in / on / at Time Preposition Switch' : '时间介词 in / on / at 防错开关'} <span class="badge badge-SD">🧠 ${isEn ? 'Derivable Rule' : '规律可推'}</span></h2>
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

      ${
        (data?.relative_expressions || []).length
          ? `
        <section class="toy-panel">
          <div class="toy-panel-head">
            <h2 class="toy-panel-title">⏳ ${isEn ? 'Relative Time, Punctuality & Decades' : '相对时间、准点赶上与年代读法速查'} <span class="badge badge-Others">📌 ${isEn ? 'Convention · Memorize' : '习惯约定 · 直接记'}</span></h2>
          </div>
          ${(data.relative_expressions || [])
            .map(
              (grp) => `
            <section class="domain-group-section">
              <div class="domain-group-head">
                <h3 class="domain-group-title"><span>${isEn ? grp.title_en : grp.title_zh}</span></h3>
              </div>
              <div class="micro-grid">
                ${(grp.items || [])
                  .map(
                    (it) => `
                  <div class="micro-card">
                    <div class="micro-head">
                      <span class="micro-word" style="font-size:17px;">${it.phrase}</span>
                      <button class="speak-btn" data-speak="${escAttr(it.phrase.split('/')[0].split('vs.')[0].trim())}">🔊</button>
                    </div>
                    ${isEn ? '' : `<div class="micro-meta"><strong>${it.zh}</strong></div>`}
                    ${isEn ? '' : `<div class="micro-rule">${it.note_zh}</div>`}
                    <div class="micro-example">
                      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span>${it.example_en}</span>
                        <button class="speak-btn" data-speak="${escAttr(it.example_en)}">🔊</button>
                      </div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </section>
          `
            )
            .join('')}
        </section>
      `
          : ''
      }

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
          playSfx('hit', 2);
          burstConfetti(btn);
          quizFeedback = `✓ ${isEn ? (q.explain_en || 'Correct!') : `答对了！${q.explain_zh}`}`;
        } else {
          playSfx('miss');
          quizFeedback = `✕ ${isEn ? `Try again (${q.explain_en || `answer is ${q.answer}`})` : `再想想：${q.explain_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-prep-quiz')?.addEventListener('click', () => {
      quizIdx = (quizIdx + 1) % quizzes.length;
      quizFeedback = '';
      paint();
    });
    bindSpeakButtons(container, isEn);
  }

  paint();
}

function renderNumbersPanel(container, data, isEn) {
  let rawNum = 1000000;
  let activeCatIdx = 0;
  let numQuizIdx = 0;
  let numQuizFb = '';
  const REV_POOL = [
    { n: 350000, zh: '35 万', en: 'three hundred fifty thousand' },
    { n: 2800000, zh: '280 万', en: 'two million, eight hundred thousand' },
    { n: 15000000, zh: '1,500 万', en: 'fifteen million' },
    { n: 100000000, zh: '1 亿', en: 'one hundred million' },
    { n: 450000000, zh: '4.5 亿', en: 'four hundred fifty million' },
    { n: 2000000000, zh: '20 亿', en: 'two billion' },
  ];
  let revIdx = 0;
  let revInput = '';
  let revFb = '';
  let revOk = false;

  const NUM_QUIZ = [
    {
      q_zh: '中文说“100 万”，英文对应哪一个数量级？',
      q_en: 'Which English number equals 1,000,000?',
      opts: ['one hundred thousand', 'one million', 'ten million'],
      ans: 'one million',
      tip_zh: '1,000,000 有 6 个零，英文是 one million（10 万才是 one hundred thousand）。',
      tip_en: '1,000,000 has six zeros: one million (100,000 is one hundred thousand).',
    },
    {
      q_zh: '中文说“1 亿”，英文对应哪一个说法？',
      q_en: 'How is 100,000,000 spoken in English?',
      opts: ['one billion', 'ten million', 'one hundred million'],
      ans: 'one hundred million',
      tip_zh: '1 亿 = 100,000,000 = one hundred million（one billion 是 10 亿）。',
      tip_en: '100,000,000 is one hundred million (one billion is 1,000,000,000).',
    },
    {
      q_zh: '口头报邮箱 alex_lin@studio.com 时，下划线 _ 和 @ 怎么读？',
      q_en: 'When reading "alex_lin@studio.com" aloud, how are "_" and "@" spoken?',
      opts: ['dash / at', 'underscore / at', 'slash / dot'],
      ans: 'underscore / at',
      tip_zh: '下划线读 underscore，@ 读 at，小数/网址里的点读 dot。',
      tip_en: '"_" is underscore, "@" is at, and "." in emails/URLs is dot.',
    },
  ];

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
          <h2 class="toy-panel-title">🔢 ${isEn ? 'Big Number Converter (3-Digit vs 4-Digit Grouping)' : '中英大数进位转换器（专治“万 / 亿”算不过来）'} <span class="badge badge-SD">🧠 ${isEn ? 'Derivable Rule' : '规律可推'}</span></h2>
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

        <div class="challenge-box">
          <div class="challenge-head">
            <span>🎯 ${isEn ? `Reverse Production Drill (${revIdx + 1}/${REV_POOL.length})` : `反向产出训练：把中文大数写出英文或阿拉伯数字 (${revIdx + 1}/${REV_POOL.length})`}</span>
            <button class="btn-ghost" id="next-rev-num">${isEn ? 'Next Number →' : '换一个数 →'}</button>
          </div>
          <div style="font-size:16px; font-weight:700; margin-bottom:6px;">
            ${isEn ? `Write ${REV_POOL[revIdx].n.toLocaleString('en-US')} in English words:` : `请把「${REV_POOL[revIdx].zh}」写成英文读法或带 0 数字（如 350000 / one hundred million）：`}
          </div>
          <div class="rewrite-row" style="margin-top:4px;">
            <input type="text" id="rev-num-input" class="rewrite-input" value="${escAttr(revInput)}" placeholder="${isEn ? 'e.g. one hundred million' : '输入英文读法或纯数字，回车校验…'}" autocomplete="off" spellcheck="false" />
            <button class="btn-primary" id="check-rev-num">${isEn ? 'Check (Enter)' : '校验 (Enter)'}</button>
          </div>
          ${revFb ? `<div class="challenge-feedback ${revOk ? 'ok' : 'miss'}" style="margin-top:8px;">${revFb}</div>` : ''}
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

        <div class="challenge-box">
          <div class="challenge-head">
            <span>⚡ ${isEn ? `Quick Check (${numQuizIdx + 1}/${NUM_QUIZ.length})` : `数字与符号快测 (${numQuizIdx + 1}/${NUM_QUIZ.length})`}</span>
            <button class="btn-ghost" id="next-num-quiz">${isEn ? 'Next →' : '换一题 →'}</button>
          </div>
          <div style="font-size:15.5px; font-weight:700; margin-bottom:8px;">${isEn ? NUM_QUIZ[numQuizIdx].q_en : NUM_QUIZ[numQuizIdx].q_zh}</div>
          <div class="challenge-actions">
            ${NUM_QUIZ[numQuizIdx].opts.map((o) => `<button class="btn-ghost" data-nquiz="${escAttr(o)}">${o}</button>`).join('')}
            ${numQuizFb ? `<span class="challenge-feedback ${numQuizFb.startsWith('✓') ? 'ok' : 'miss'}">${numQuizFb}</span>` : ''}
          </div>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-nquiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = NUM_QUIZ[numQuizIdx];
        if (btn.dataset.nquiz === q.ans) {
          playSfx('hit', 2);
          burstConfetti(btn);
          numQuizFb = `✓ ${isEn ? q.tip_en : `答对了！${q.tip_zh}`}`;
        } else {
          playSfx('miss');
          numQuizFb = `✕ ${isEn ? `Answer: ${q.ans} — ${q.tip_en}` : `再想想：${q.tip_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-num-quiz')?.addEventListener('click', () => {
      numQuizIdx = (numQuizIdx + 1) % NUM_QUIZ.length;
      numQuizFb = '';
      paint();
    });
    const checkRevNum = () => {
      const item = REV_POOL[revIdx];
      const raw = (container.querySelector('#rev-num-input')?.value || '').trim();
      revInput = raw;
      const digitsOnly = raw.replace(/[,_\s]/g, '');
      const normWords = raw.toLowerCase().replace(/[-,]/g, ' ').replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
      const targetWords = item.en.toLowerCase().replace(/[-,]/g, ' ').replace(/\s+/g, ' ').trim();
      const hitDigits = /^\d+$/.test(digitsOnly) && Number(digitsOnly) === item.n;
      const hitWords = normWords === targetWords;
      if (hitDigits || hitWords) {
        revOk = true;
        revFb = isEn
          ? `✓ Spot on! ${item.n.toLocaleString('en-US')} = "${item.en}".`
          : `✓ 精准换算！「${item.zh}」= ${item.n.toLocaleString('en-US')} = ${item.en}！`;
        playSfx('hit', 2);
        speakEnglish(item.en);
      } else {
        revOk = false;
        playSfx('miss');
        const zeros = String(item.n).length - 1;
        revFb = isEn
          ? `Not quite — hint: ${item.n.toLocaleString('en-US')} has ${zeros} digits after the lead figure. Check 3-digit grouping!`
          : `再对齐一下位数：「${item.zh}」共有 ${String(item.n).length} 位数，按英文 3 位一撇拆成 ${item.n.toLocaleString('en-US').split(',').length} 节（thousand / million / billion），再试一次！`;
      }
      paint();
      if (!revOk) {
        const el = container.querySelector('#rev-num-input');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      }
    };
    container.querySelector('#check-rev-num')?.addEventListener('click', checkRevNum);
    container.querySelector('#rev-num-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); checkRevNum(); }
    });
    container.querySelector('#next-rev-num')?.addEventListener('click', () => {
      revIdx = (revIdx + 1) % REV_POOL.length;
      revInput = '';
      revFb = '';
      revOk = false;
      paint();
    });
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
    bindSpeakButtons(container, isEn);
  }

  paint();
}

function renderIrregularPanel(container, data, isEn) {
  const families = data?.families || [];
  const allVerbs = families.flatMap((f) => f.verbs.map((v) => ({ ...v, familyId: f.id, familyTitle: isEn ? f.title_en : f.title_zh, familyPattern: f.pattern, familyDesc: isEn ? f.desc_en : f.desc_zh })));
  const ppUses = data?.pp_uses || [];
  const twins = data?.tricky_twins || [];

  let activePpUse = 0;
  let ppQuizIdx = 0;
  let ppQuizFb = '';
  const PP_QUIZ = [
    {
      q_zh: '想说“我以前从未吃过这么脆的披萨”（I have never ___），空格填哪个形式？',
      q_en: 'Complete: "I have never ___ such crispy pizza."',
      opts: ['eat', 'ate', 'eaten'],
      ans: 'eaten',
      tip_zh: '完成时 have + 过去分词（第 3 列），所以要用 eaten，不能用过去式 ate。',
      tip_en: 'Present perfect requires have + Past Participle (eaten), never the past simple ate.',
    },
    {
      q_zh: '想说“他昨天在沙发上躺了一下午”（过去式），lie 的正确变形是？',
      q_en: 'Past simple of "lie" (recline): "He ___ on the sofa all afternoon."',
      opts: ['lied', 'lay', 'laid'],
      ans: 'lay',
      tip_zh: '躺下是 lie → lay → lain（只有“撒谎”才变成 lied；“放置”才变成 laid）。',
      tip_en: 'Recline is lie → lay → lain ("lied" is for untruths; "laid" is past of lay/place).',
    },
    {
      q_zh: '“她留了一张手写便条”（a ___ note），这里用过去分词做形容词该选？',
      q_en: 'Pick the Past Participle used as an adjective: "a ___ note".',
      opts: ['handwrote', 'handwritten', 'handwriting'],
      ans: 'handwritten',
      tip_zh: '被手写完成的便条用过去分词 handwritten 做前置定语。',
      tip_en: 'A note written by hand takes the Past Participle handwritten as an adjective.',
    },
    {
      q_zh: '“墙上挂了一幅新画”（过去式），hang 应该用哪个词？',
      q_en: 'Past simple of "hang" (a picture): "We ___ a new print on the wall."',
      opts: ['hung', 'hanged', 'hang'],
      ans: 'hung',
      tip_zh: '挂画、挂衣服、闲逛一律用 hung（只有处以绞刑才用 hanged）。',
      tip_en: 'Pictures, clothes, and hanging out always use hung (hanged is only for execution).',
    },
  ];
  let activeFamily = 'ALL';
  let activeTense = 'past'; // 'base' | 'past' | 'pp'
  let searchQ = '';
  let drillMode = false;
  let drillIdx = 0;
  let drillRevealed = false;
  let drillPastIn = '';
  let drillPpIn = '';
  let drillPastState = '';
  let drillPpState = '';
  let drillFeedback = '';
  let drillMissCount = 0;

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
    const curPpUse = ppUses[activePpUse] || ppUses[0];
    const ppQ = PP_QUIZ[ppQuizIdx];

    container.innerHTML = `
      ${
        ppUses.length
          ? `
        <section class="toy-panel">
          <div class="toy-panel-head">
            <h2 class="toy-panel-title">🧩 ${isEn ? 'Past Participle (Column 3): 3 Core Uses' : 'Past Participle（过去分词 · 第 3 列）三大核心用法'}</h2>
            <div class="switch-buttons">
              ${ppUses.map((u, idx) => `<button class="switch-btn ${idx === activePpUse ? 'active' : ''}" data-pp-use="${idx}">${isEn ? u.title_en.split('(')[0].trim() : u.title_zh.split('（')[0]}</button>`).join('')}
            </div>
          </div>
          ${
            curPpUse
              ? `
            <div class="toolkit-box" style="margin-top:12px;">
              <h3 style="margin:0 0 6px; font-size:16.5px;">${isEn ? curPpUse.title_en : curPpUse.title_zh}</h3>
              <p style="margin:0 0 10px; color:var(--ink-muted); font-size:14px;">${isEn ? curPpUse.rule_en : curPpUse.rule_zh}</p>
              <div style="display:grid; gap:8px;">
                ${curPpUse.examples
                  .map(
                    (ex) => `
                  <div class="tk-readout-row">
                    <strong>${ex.en}</strong>
                    <button class="speak-btn" data-speak="${escAttr(ex.en.split('(')[0].trim())}">🔊</button>
                    ${isEn ? '' : `<span class="section-sub">${ex.zh}</span>`}
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
          <div class="challenge-box">
            <div class="challenge-head">
              <span>⚡ ${isEn ? `Past Participle Check (${ppQuizIdx + 1}/${PP_QUIZ.length})` : `过去分词与双胞胎快测 (${ppQuizIdx + 1}/${PP_QUIZ.length})`}</span>
              <button class="btn-ghost" id="next-pp-quiz">${isEn ? 'Next →' : '换一题 →'}</button>
            </div>
            <div style="font-size:15.5px; font-weight:700; margin-bottom:8px;">${isEn ? ppQ.q_en : ppQ.q_zh}</div>
            <div class="challenge-actions">
              ${ppQ.opts.map((o) => `<button class="btn-ghost" data-ppquiz="${escAttr(o)}">${o}</button>`).join('')}
              ${ppQuizFb ? `<span class="challenge-feedback ${ppQuizFb.startsWith('✓') ? 'ok' : 'miss'}">${ppQuizFb}</span>` : ''}
            </div>
          </div>
          ${
            !isEn && twins.length
              ? `
            <div class="micro-grid" style="margin-top:14px;">
              ${twins
                .map(
                  (tw) => `
                <div class="micro-card">
                  <div class="micro-head">
                    <span class="micro-word" style="font-size:15.5px;">${tw.pair}</span>
                  </div>
                  <div class="micro-meta"><strong>${tw.zh}</strong></div>
                  <div class="micro-rule">${tw.trap_zh}</div>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }
        </section>
      `
          : ''
      }

      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">⚡ ${isEn ? `${allVerbs.length} Irregular Verbs by Sound Pattern` : `${allVerbs.length} 个高频不规则动词（按 8 大音变家族记忆）`} <span class="badge badge-SD">🧠 ${isEn ? 'Sound Patterns' : '音变可推'}</span> <span class="badge badge-Others">📌 ${isEn ? 'Mixed Suppletion' : '异干直接记'}</span></h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <button class="btn-primary" id="toggle-drill-btn">
              ${drillMode ? (isEn ? '📋 Back to Full Grid' : '📋 返回家族词卡') : (isEn ? '🎯 Quick Blind Drill' : '🎯 开启盲测抽查')}
            </button>
          </div>
        </div>

        <div class="filter-bar" style="margin-top:12px;">
          <button class="filter-chip ${activeFamily === 'ALL' ? 'active' : ''}" data-fam="ALL">
            ${isEn ? `All 8 Families (${allVerbs.length})` : `全部 8 大家族 (${allVerbs.length})`}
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
            <span class="badge badge-FW">${drillVerb.familyTitle} · ${drillVerb.familyPattern}</span>
            <div style="font-size:36px; font-weight:800; margin:12px 0 4px;">${drillVerb.base}</div>
            <div class="section-sub" style="margin-bottom:12px;">${drillVerb.phonetic}${isEn ? '' : ` · ${drillVerb.zh}`}</div>
            ${
              drillRevealed
                ? `
              <div style="font-size:22px; font-weight:800; color:var(--sd); margin-bottom:10px;">
                ${drillVerb.base} → ${drillVerb.past} → ${drillVerb.pp}
                <button class="speak-btn" data-speak="${escAttr(`${drillVerb.base}, ${drillVerb.past}, ${drillVerb.pp}`)}">🔊</button>
              </div>
              <div style="font-size:14.5px; color:var(--ink-muted); margin-bottom:14px;">
                <div><strong>Past:</strong> ${drillVerb.ex_past}</div>
                <div style="margin-top:4px;"><strong>PP:</strong> ${drillVerb.ex_pp}</div>
              </div>
            `
                : `
              <div class="irr-drill-inputs">
                <input type="text" id="drill-past-input" class="irr-input ${drillPastState}" value="${escAttr(drillPastIn)}" placeholder="${isEn ? 'Past Simple (col 2)' : '输入过去式 (第2列)'}" autocomplete="off" spellcheck="false" />
                <input type="text" id="drill-pp-input" class="irr-input ${drillPpState}" value="${escAttr(drillPpIn)}" placeholder="${isEn ? 'Past Participle (col 3)' : '输入过去分词 (第3列)'}" autocomplete="off" spellcheck="false" />
              </div>
              ${drillFeedback ? `<div class="challenge-feedback ${drillPastState === 'ok' && drillPpState === 'ok' ? 'ok' : 'miss'}" style="margin-bottom:12px;">${drillFeedback}</div>` : `<p class="section-sub" style="margin:0 0 14px;">${isEn ? 'Type Past & Past Participle and press Enter to check!' : '亲手输入过去式与过去分词，按回车立刻校验音变规律！'}</p>`}
            `
            }
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              ${
                !drillRevealed
                  ? `<button class="btn-primary" id="check-drill-btn">${isEn ? 'Check Spelling (Enter)' : '校验拼写 (Enter)'}</button>
                     ${drillMissCount > 0 ? `<button class="btn-ghost" id="reveal-drill-btn">${isEn ? 'Reveal Answer' : '实在想不出 · 揭晓答案'}</button>` : ''}`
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

    container.querySelectorAll('[data-pp-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePpUse = Number(btn.dataset.ppUse);
        paint();
      });
    });
    container.querySelectorAll('[data-ppquiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = PP_QUIZ[ppQuizIdx];
        if (btn.dataset.ppquiz === q.ans) {
          playSfx('hit', 2);
          burstConfetti(btn);
          ppQuizFb = `✓ ${isEn ? q.tip_en : `答对了！${q.tip_zh}`}`;
        } else {
          playSfx('miss');
          ppQuizFb = `✕ ${isEn ? `Answer: ${q.ans} — ${q.tip_en}` : `再想想：${q.tip_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-pp-quiz')?.addEventListener('click', () => {
      ppQuizIdx = (ppQuizIdx + 1) % PP_QUIZ.length;
      ppQuizFb = '';
      paint();
    });
    container.querySelector('#toggle-drill-btn')?.addEventListener('click', () => {
      drillMode = !drillMode;
      drillRevealed = false;
      drillPastIn = ''; drillPpIn = ''; drillPastState = ''; drillPpState = ''; drillFeedback = ''; drillMissCount = 0;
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
    const checkIrrDrill = () => {
      if (!drillVerb) return;
      const pVal = (container.querySelector('#drill-past-input')?.value || '').trim().toLowerCase();
      const ppVal = (container.querySelector('#drill-pp-input')?.value || '').trim().toLowerCase();
      drillPastIn = pVal;
      drillPpIn = ppVal;
      const validPasts = drillVerb.past.toLowerCase().split('/').map((x) => x.trim());
      const validPps = drillVerb.pp.toLowerCase().split('/').map((x) => x.trim());
      const pOk = validPasts.includes(pVal);
      const ppOk = validPps.includes(ppVal);
      drillPastState = pOk ? 'ok' : 'miss';
      drillPpState = ppOk ? 'ok' : 'miss';
      if (pOk && ppOk) {
        drillRevealed = true;
        drillFeedback = '';
        playSfx('hit', 2);
        speakEnglish(`${drillVerb.base}, ${drillVerb.past}, ${drillVerb.pp}`);
      } else {
        drillMissCount += 1;
        playSfx('miss');
        const missed = !pOk && !ppOk ? (isEn ? 'Both Past and PP' : '过去式与过去分词') : !pOk ? (isEn ? 'Past Simple' : '过去式') : (isEn ? 'Past Participle' : '过去分词');
        drillFeedback = isEn
          ? `${missed} need adjustment — pattern cue: ${drillVerb.familyPattern} (${drillVerb.familyDesc}). Try again!`
          : `${missed}还没拼对——参考所属音变家族「${drillVerb.familyPattern}」（${drillVerb.familyDesc}），再试一次！`;
      }
      paint();
      if (!pOk || !ppOk) {
        const focusSel = !pOk ? '#drill-past-input' : '#drill-pp-input';
        const el = container.querySelector(focusSel);
        if (el) { el.focus(); el.select(); }
      }
    };
    container.querySelector('#check-drill-btn')?.addEventListener('click', checkIrrDrill);
    ['#drill-past-input', '#drill-pp-input'].forEach((sel) => {
      container.querySelector(sel)?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          checkIrrDrill();
        }
      });
    });
    container.querySelector('#reveal-drill-btn')?.addEventListener('click', () => {
      drillRevealed = true;
      paint();
    });
    container.querySelector('#next-drill-btn')?.addEventListener('click', () => {
      drillIdx = Math.floor(Math.random() * Math.max(1, filtered.length));
      drillRevealed = false;
      drillPastIn = '';
      drillPpIn = '';
      drillPastState = '';
      drillPpState = '';
      drillFeedback = '';
      drillMissCount = 0;
      paint();
    });
    bindSpeakButtons(container, isEn);
  }

  paint();
}

function renderUnitsPanel(container, data, isEn) {
  let mode = 'temp'; // 'temp' | 'dist' | 'weight' | 'vol' | 'height'
  let dir = 'us2m'; // 'us2m' | 'm2us'
  let val = 72;
  let quizIdx = 0;
  let quizFb = '';

  const UNIT_QUIZ = [
    {
      q_zh: '美国天气预报说今天 72°F，最接近哪种体感？',
      q_en: 'The forecast says 72°F today. What does it feel like?',
      opts: ['0°C 结冰', '22°C 舒适室温', '37°C 酷暑'],
      ans: '22°C 舒适室温',
      tip_zh: '32°F 是冰点 0°C，72°F 约等于 22°C 舒适室温。',
      tip_en: '32°F is freezing (0°C); 72°F is comfortable room temperature (~22°C).',
    },
    {
      q_zh: '在咖啡馆点了一杯 16 fl oz 的冰拿铁，大概是多少毫升？',
      q_en: 'A 16 fl oz iced latte is roughly how many milliliters?',
      opts: ['240 ml', '473 ml', '950 ml'],
      ans: '473 ml',
      tip_zh: '1 fl oz ≈ 29.6 ml，16 oz 正好是常见中杯 473 ml。',
      tip_en: '1 fl oz ≈ 29.6 ml, so 16 fl oz is a standard 473 ml Grande drink.',
    },
    {
      q_zh: '介绍朋友身高 6 feet tall (6\'0")，换算成公制大约多高？',
      q_en: 'Someone who is 6 feet tall (6\'0") is roughly how tall in cm?',
      opts: ['165 cm', '183 cm', '198 cm'],
      ans: '183 cm',
      tip_zh: '1 foot = 30.48 cm，6 feet ≈ 183 cm。',
      tip_en: '1 foot = 30.48 cm, so 6 feet is roughly 183 cm.',
    },
  ];

  const MODES = {
    temp: {
      label_zh: '🌡️ 温度 (°F ↔ °C)',
      label_en: '🌡️ Temp (°F ↔ °C)',
      us2m: { unitIn: '°F', unitOut: '°C', min: -20, max: 110, def: 72, presets: [32, 50, 72, 86, 98.6], convert: (v) => `${(((v - 32) * 5) / 9).toFixed(1).replace(/\.0$/, '')} °C`, speak: (v) => `${v} degrees Fahrenheit` },
      m2us: { unitIn: '°C', unitOut: '°F', min: -20, max: 45, def: 22, presets: [0, 10, 22, 30, 37], convert: (v) => `${((v * 9) / 5 + 32).toFixed(1).replace(/\.0$/, '')} °F`, speak: (v) => `${((v * 9) / 5 + 32).toFixed(0)} degrees Fahrenheit` },
    },
    dist: {
      label_zh: '🛣️ 距离 (miles ↔ km)',
      label_en: '🛣️ Distance (miles ↔ km)',
      us2m: { unitIn: 'miles', unitOut: 'km', min: 1, max: 100, def: 60, presets: [1, 5, 10, 30, 60], convert: (v) => `${(v * 1.60934).toFixed(1).replace(/\.0$/, '')} km`, speak: (v) => `${v} ${v === 1 ? 'mile' : 'miles'}` },
      m2us: { unitIn: 'km', unitOut: 'miles', min: 1, max: 150, def: 10, presets: [1, 5, 10, 50, 100], convert: (v) => `${(v / 1.60934).toFixed(1).replace(/\.0$/, '')} miles`, speak: (v) => `${(v / 1.60934).toFixed(1)} miles` },
    },
    weight: {
      label_zh: '⚖️ 重量 (lb ↔ kg)',
      label_en: '⚖️ Weight (lb ↔ kg)',
      us2m: { unitIn: 'lb', unitOut: 'kg', min: 1, max: 250, def: 10, presets: [1, 5, 10, 50, 150], convert: (v) => `${(v * 0.453592).toFixed(1).replace(/\.0$/, '')} kg`, speak: (v) => `${v} ${v === 1 ? 'pound' : 'pounds'}` },
      m2us: { unitIn: 'kg', unitOut: 'lb', min: 1, max: 120, def: 65, presets: [1, 5, 20, 65, 80], convert: (v) => `${(v / 0.453592).toFixed(1).replace(/\.0$/, '')} lb`, speak: (v) => `${(v / 0.453592).toFixed(0)} pounds` },
    },
    vol: {
      label_zh: '☕ 容量 (fl oz ↔ ml)',
      label_en: '☕ Volume (fl oz ↔ ml)',
      us2m: { unitIn: 'fl oz', unitOut: 'ml', min: 1, max: 64, def: 16, presets: [8, 12, 16, 20, 32], convert: (v) => `${Math.round(v * 29.5735)} ml`, speak: (v) => `${v} fluid ounces` },
      m2us: { unitIn: 'ml', unitOut: 'fl oz', min: 50, max: 1500, def: 500, presets: [250, 350, 500, 750, 1000], convert: (v) => `${(v / 29.5735).toFixed(1).replace(/\.0$/, '')} fl oz`, speak: (v) => `${(v / 29.5735).toFixed(0)} fluid ounces` },
    },
    height: {
      label_zh: '📏 身高/长度 (in ↔ cm)',
      label_en: '📏 Height/Length (in ↔ cm)',
      us2m: { unitIn: 'in', unitOut: 'cm', min: 1, max: 84, def: 70, presets: [1, 12, 14, 66, 72], convert: (v) => `${(v * 2.54).toFixed(1).replace(/\.0$/, '')} cm`, speak: (v) => `${v} ${v === 1 ? 'inch' : 'inches'}` },
      m2us: {
        unitIn: 'cm',
        unitOut: 'ft / in',
        min: 10,
        max: 210,
        def: 175,
        presets: [30, 100, 165, 175, 185],
        convert: (v) => {
          const totalIn = v / 2.54;
          const ft = Math.floor(totalIn / 12);
          const remIn = Math.round(totalIn % 12);
          const adjFt = remIn === 12 ? ft + 1 : ft;
          const adjIn = remIn === 12 ? 0 : remIn;
          return `${adjFt}'${adjIn}" (${totalIn.toFixed(1)} in)`;
        },
        speak: (v) => {
          const totalIn = Math.round(v / 2.54);
          const ft = Math.floor(totalIn / 12);
          const remIn = totalIn % 12;
          return ft > 0 ? `${ft} feet ${remIn}` : `${remIn} inches`;
        },
      },
    },
  };

  function paint() {
    const cfg = MODES[mode][dir];
    const outStr = cfg.convert(val);
    const spoken = cfg.speak(val);
    const benchmarks = data?.benchmarks || [];
    const q = UNIT_QUIZ[quizIdx];

    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">📏 ${isEn ? 'Bidirectional US ↔ Metric Converter' : '英美度量衡与温度双向实时换算器'}</h2>
          <button class="btn-primary" id="tk-swap-dir">
            ⇄ ${dir === 'us2m' ? (isEn ? 'Switch to Metric → US' : '切换为 公制 → 英美') : (isEn ? 'Switch to US → Metric' : '切换为 英美 → 公制')}
          </button>
        </div>
        <div class="scenario-tabs" style="margin-top:10px;">
          ${Object.entries(MODES)
            .map(
              ([k, m]) => `
            <button class="scenario-tab ${k === mode ? 'active' : ''}" data-umode="${k}">
              ${isEn ? m.label_en : m.label_zh}
            </button>
          `
            )
            .join('')}
        </div>

        <div class="toolkit-box">
          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:12px;">
            <input type="range" id="tk-unit-range" class="zoom-slider" style="flex:1; min-width:180px;" min="${cfg.min}" max="${cfg.max}" step="1" value="${val}" />
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${cfg.presets
                .map((p) => `<button class="btn-ghost ${val === p ? 'auto-speak-btn active' : ''}" data-upreset="${p}">${p} ${cfg.unitIn}</button>`)
                .join('')}
            </div>
          </div>

          <div class="toolkit-two-col">
            <div class="toolkit-box" style="background:var(--surface);">
              <span class="badge badge-RU">${dir === 'us2m' ? (isEn ? 'US / Imperial Input' : '英美输入值') : (isEn ? 'Metric Input' : '公制输入值')}</span>
              <div class="tk-big-figure" id="unit-in-fig">${val} ${cfg.unitIn}</div>
            </div>
            <div class="toolkit-box" style="background:var(--surface);">
              <span class="badge badge-SD">${dir === 'us2m' ? (isEn ? 'Metric Equivalent' : '公制换算结果') : (isEn ? 'US / Imperial Result' : '英美换算结果')}</span>
              <div class="tk-big-figure" id="unit-out-fig">${outStr}</div>
              <div class="tk-readout-row" id="unit-spoken-wrap" style="margin-top:6px;">
                <strong id="unit-spoken-txt">${spoken}</strong>
                <button class="speak-btn" id="unit-spoken-btn" data-speak="${escAttr(spoken)}">🔊</button>
              </div>
            </div>
          </div>
        </div>

        <div class="challenge-box">
          <div class="challenge-head">
            <span>⚡ ${isEn ? `Quick Check (${quizIdx + 1}/${UNIT_QUIZ.length})` : `生活体感快测 (${quizIdx + 1}/${UNIT_QUIZ.length})`}</span>
            <button class="btn-ghost" id="next-unit-quiz">${isEn ? 'Next →' : '换一题 →'}</button>
          </div>
          <div style="font-size:15.5px; font-weight:700; margin-bottom:8px;">${isEn ? q.q_en : q.q_zh}</div>
          <div class="challenge-actions">
            ${q.opts.map((o) => `<button class="btn-ghost" data-uquiz="${escAttr(o)}">${o}</button>`).join('')}
            ${quizFb ? `<span class="challenge-feedback ${quizFb.startsWith('✓') ? 'ok' : 'miss'}">${quizFb}</span>` : ''}
          </div>
        </div>
      </section>

      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🧭 ${isEn ? 'Everyday Life Benchmarks' : '6 个一秒记住的日常体感锚点'}</h2>
        </div>
        <div class="micro-grid">
          ${benchmarks
            .map(
              (b) => `
            <div class="micro-card">
              <div class="micro-head">
                <span class="micro-word" style="font-size:18px;">${b.imperial}</span>
                <span class="badge badge-SD">≈ ${b.metric}</span>
              </div>
              <div class="tk-readout-row">
                <span class="section-sub">${b.spoken}</span>
                <button class="speak-btn" data-speak="${escAttr(b.spoken)}">🔊</button>
              </div>
              <p style="margin:4px 0 0; font-size:13.5px; color:var(--ink-muted);">${isEn ? b.anchor_en : b.anchor_zh}</p>
            </div>
          `
            )
            .join('')}
        </div>
      </section>
    `;

    container.querySelector('#tk-swap-dir')?.addEventListener('click', () => {
      dir = dir === 'us2m' ? 'm2us' : 'us2m';
      val = MODES[mode][dir].def;
      paint();
    });
    container.querySelectorAll('[data-umode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.umode;
        val = MODES[mode][dir].def;
        paint();
      });
    });
    const syncUnitReadout = () => {
      const inEl = container.querySelector('#unit-in-fig');
      const outEl = container.querySelector('#unit-out-fig');
      const spTxt = container.querySelector('#unit-spoken-txt');
      const spBtn = container.querySelector('#unit-spoken-btn');
      const nextOut = cfg.convert(val);
      const nextSp = cfg.speak(val);
      if (inEl) inEl.textContent = `${val} ${cfg.unitIn}`;
      if (outEl) outEl.textContent = nextOut;
      if (spTxt) spTxt.textContent = nextSp;
      if (spBtn) spBtn.dataset.speak = nextSp;
      container.querySelectorAll('[data-upreset]').forEach((b) => {
        const active = Number(b.dataset.upreset) === val;
        b.classList.toggle('auto-speak-btn', active);
        b.classList.toggle('active', active);
      });
    };
    container.querySelector('#tk-unit-range')?.addEventListener('input', (e) => {
      val = Number(e.target.value);
      syncUnitReadout();
    });
    container.querySelectorAll('[data-upreset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        val = Number(btn.dataset.upreset);
        const rng = container.querySelector('#tk-unit-range');
        if (rng) rng.value = String(val);
        syncUnitReadout();
      });
    });
    container.querySelectorAll('[data-uquiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.uquiz === q.ans) {
          playSfx('hit', 2);
          burstConfetti(btn);
          quizFb = `✓ ${isEn ? q.tip_en : `答对了！${q.tip_zh}`}`;
        } else {
          playSfx('miss');
          quizFb = `✕ ${isEn ? `Answer: ${q.ans} — ${q.tip_en}` : `再想想：${q.tip_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-unit-quiz')?.addEventListener('click', () => {
      quizIdx = (quizIdx + 1) % UNIT_QUIZ.length;
      quizFb = '';
      paint();
    });
    bindSpeakButtons(container, isEn);
  }

  paint();
}

function renderColorsPanel(container, data, isEn) {
  const colors = data?.colors || [];
  const directions = data?.directions || [];
  let quizIdx = 0;
  let quizFb = '';

  const CD_QUIZ = [
    {
      q_zh: '你想夸一个网页配色“低饱和、柔和耐看、不刺眼”，选哪个词？',
      q_en: 'Which word describes soft, low-saturation, understated tones?',
      opts: ['vivid', 'muted', 'crimson'],
      ans: 'muted',
      tip_zh: 'muted 专指低饱和、克制柔和的高级色调。',
      tip_en: 'Muted describes soft, low-saturation, understated tones.',
    },
    {
      q_zh: '告诉朋友“书店就在邮局马路正对面”，选哪个指路短语？',
      q_en: 'How do you say the bookshop is directly facing the post office across the street?',
      opts: ['across from', 'just past', 'two blocks down'],
      ans: 'across from',
      tip_zh: 'across from 精准表示“隔街正对面”。',
      tip_en: 'Across from means directly facing on the opposite side of the street.',
    },
    {
      q_zh: '你想买一件“比纯黑柔和一点的深石墨灰”毛衣，英文怎么说？',
      q_en: 'Which color is a soft, deep dark gray gentler than pure black?',
      opts: ['beige', 'charcoal', 'ivory'],
      ans: 'charcoal',
      tip_zh: 'charcoal（炭灰）是穿搭与设计里最常用的柔和深灰。',
      tip_en: 'Charcoal is a soft, deep dark gray gentler than pure black.',
    },
    {
      q_zh: '给路人指路说“顺着往前走两个街区就在右手边”，用哪个短语？',
      q_en: 'How do you say "continue forward for two city blocks"?',
      opts: ['on the corner of', 'two blocks down', 'turn left'],
      ans: 'two blocks down',
      tip_zh: 'two blocks down 是北美街头指路超高频地道表达。',
      tip_en: 'Two blocks down is the standard everyday phrase for continuing two city blocks.',
    },
  ];

  function paint() {
    const q = CD_QUIZ[quizIdx];
    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🎨 ${isEn ? 'Color Palette & Tone Words (Tap to Hear)' : '高级色板与质感词（比 red / blue 更地道的 12 个词）'}</h2>
        </div>
        <div class="micro-grid">
          ${colors
            .map(
              (c) => `
            <div class="micro-card">
              <div class="micro-head">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="color-swatch" style="background:${c.hex};"></span>
                  <span class="micro-word">${c.word}</span>
                  <button class="speak-btn" data-speak="${escAttr(c.word)}">🔊</button>
                </div>
                <span class="badge badge-stage">${c.family}</span>
              </div>
              ${isEn ? '' : `<div class="micro-meta">${c.zh} · ${c.tag}</div>`}
              <div class="micro-example">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span>${c.example_en}</span>
                  <button class="speak-btn" data-speak="${escAttr(c.example_en)}">🔊</button>
                </div>
                ${isEn ? '' : `<div class="section-sub" style="margin-top:2px;">${c.example_zh}</div>`}
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </section>

      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🗺️ ${isEn ? 'Street Directions & Orientation' : '问路与方位核心短语（点击即读）'}</h2>
        </div>
        <div class="micro-grid">
          ${directions
            .map(
              (d) => `
            <div class="micro-card">
              <div class="micro-head">
                <span class="micro-word" style="font-size:17px;">${d.phrase}</span>
                <button class="speak-btn" data-speak="${escAttr(d.phrase)}">🔊</button>
              </div>
              ${isEn ? '' : `<div class="micro-meta">${d.zh}</div>`}
              <div class="micro-example">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span>${d.example_en}</span>
                  <button class="speak-btn" data-speak="${escAttr(d.example_en)}">🔊</button>
                </div>
                ${isEn ? '' : `<div class="section-sub" style="margin-top:2px;">${d.example_zh}</div>`}
              </div>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="challenge-box">
          <div class="challenge-head">
            <span>⚡ ${isEn ? `Quick Check (${quizIdx + 1}/${CD_QUIZ.length})` : `配色与指路快测 (${quizIdx + 1}/${CD_QUIZ.length})`}</span>
            <button class="btn-ghost" id="next-cd-quiz">${isEn ? 'Next →' : '换一题 →'}</button>
          </div>
          <div style="font-size:15.5px; font-weight:700; margin-bottom:8px;">${isEn ? q.q_en : q.q_zh}</div>
          <div class="challenge-actions">
            ${q.opts.map((o) => `<button class="btn-ghost" data-cdquiz="${escAttr(o)}">${o}</button>`).join('')}
            ${quizFb ? `<span class="challenge-feedback ${quizFb.startsWith('✓') ? 'ok' : 'miss'}">${quizFb}</span>` : ''}
          </div>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-cdquiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.cdquiz === q.ans) {
          playSfx('hit', 2);
          burstConfetti(btn);
          quizFb = `✓ ${isEn ? q.tip_en : `答对了！${q.tip_zh}`}`;
        } else {
          playSfx('miss');
          quizFb = `✕ ${isEn ? `Answer: ${q.ans} — ${q.tip_en}` : `再想想：${q.tip_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-cd-quiz')?.addEventListener('click', () => {
      quizIdx = (quizIdx + 1) % CD_QUIZ.length;
      quizFb = '';
      paint();
    });
    bindSpeakButtons(container, isEn);
  }

  paint();
}
function renderPronunciationPanel(container, data, isEn) {
  const groups = data?.groups || [];
  let quizIdx = 0;
  let quizFb = '';

  const P_QUIZ = [
    {
      q_zh: '酒店前台说为您升级了 corner suite，这个词应该怎么读？',
      q_en: 'How is "suite" (hotel room) pronounced?',
      opts: ['读同 suit（西装）', '读同 sweet（甜）', '读同 sweat（汗）'],
      ans: '读同 sweet（甜）',
      tip_zh: 'suite 读 /swiːt/（和 sweet 完全同音），千万别读成西装 suit！',
      tip_en: 'Suite is pronounced /swiːt/ (identical to sweet), never like suit.',
    },
    {
      q_zh: '以下哪个高频词里的字母 b 是「彻底静音」不发音的？',
      q_en: 'In which word is the letter "b" completely silent?',
      opts: ['subtle / debt', 'habit / cabin', 'public / club'],
      ans: 'subtle / debt',
      tip_zh: 'subtle (/ˈsʌtəl/)、debt (/det/)、plumber (/ˈplʌmər/) 的 b 全部静音！',
      tip_en: 'The "b" is completely silent in subtle (/ˈsʌtəl/), debt (/det/), and plumber.',
    },
    {
      q_zh: '坐飞机想选“靠过道座位（aisle seat）”，aisle 怎么读？',
      q_en: 'How is "aisle" (in aisle seat) pronounced?',
      opts: ['读同 I\'ll (/aɪl/)', '读同 easel', '读同 as-le'],
      ans: '读同 I\'ll (/aɪl/)',
      tip_zh: 'aisle 和 island 里的 s 都不发音，aisle 读起来和 I\'ll 一模一样！',
      tip_en: 'Like island, the "s" in aisle is silent — it sounds identical to I\'ll (/aɪl/).',
    },
    {
      q_zh: '想表达“我们来录一段音频（动词 record）”，重音应该落在哪个音节？',
      q_en: 'When "record" is used as a VERB (to capture audio), where is the stress?',
      opts: ['第一音节 REcord', '第二音节 reCORD', '两个音节一样重'],
      ans: '第二音节 reCORD',
      tip_zh: '记住前名后动口诀：名词唱片/记录读 REcord，动词录制读 reCORD。',
      tip_en: 'Noun = REcord (first syllable); Verb = reCORD (second syllable).',
    },
  ];

  function paint() {
    const q = P_QUIZ[quizIdx];
    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🔊 ${isEn ? '24 High-Frequency Pronunciation Traps' : '24 个最容易开口露怯的高频发音排雷'} <span class="badge badge-Others">📌 ${isEn ? 'Spelling Conventions' : '拼读约定 · 直接记'}</span></h2>
        </div>
        <p class="toy-prompt">
          ${isEn ? 'Tap any word or sentence to hear crisp pronunciation (use 🐢 0.7× Slow above to catch every silent letter).' : '点一下任意单词听正音（建议打开上方 🐢 0.7× 慢速听清静音字母与重音移位）。'}
        </p>

        <div class="challenge-box" style="margin-top:0; margin-bottom:18px;">
          <div class="challenge-head">
            <span>⚡ ${isEn ? `Quick Ear Check (${quizIdx + 1}/${P_QUIZ.length})` : `发音排雷快测 (${quizIdx + 1}/${P_QUIZ.length})`}</span>
            <button class="btn-ghost" id="next-pron-quiz">${isEn ? 'Next →' : '换一题 →'}</button>
          </div>
          <div style="font-size:15.5px; font-weight:700; margin-bottom:8px;">${isEn ? q.q_en : q.q_zh}</div>
          <div class="challenge-actions">
            ${q.opts.map((o) => `<button class="btn-ghost" data-pquiz="${escAttr(o)}">${o}</button>`).join('')}
            ${quizFb ? `<span class="challenge-feedback ${quizFb.startsWith('✓') ? 'ok' : 'miss'}">${quizFb}</span>` : ''}
          </div>
        </div>

        ${groups
          .map(
            (g) => `
          <section class="domain-group-section">
            <div class="domain-group-head">
              <h3 class="domain-group-title"><span>${isEn ? g.title_en : g.title_zh}</span></h3>
              <span class="section-sub">${isEn ? g.desc_en : g.desc_zh}</span>
            </div>
            <div class="micro-grid">
              ${g.items
                .map((it) => {
                  const speakWord = it.word.includes('/') ? it.word.split('/')[0].trim().toLowerCase() : it.word;
                  return `
                    <div class="micro-card">
                      <div class="micro-head">
                        <span class="micro-word">${it.word}</span>
                        <div style="display:flex; gap:5px; align-items:center;">
                          <button class="speak-btn" data-speak="${escAttr(speakWord)}">🔊 ${isEn ? 'Word' : '正音'}</button>
                          <button class="mic-btn" data-shadow="${escAttr(speakWord)}" title="${isEn ? 'Speak aloud to verify pronunciation' : '开口跟读检验发音'}">🎙️ ${isEn ? 'Say' : '跟读'}</button>
                        </div>
                      </div>
                      <div class="micro-meta">${it.phonetic}${isEn ? '' : ` · ${it.zh}`}</div>
                      ${isEn ? '' : `<div class="micro-rule"><strong>排雷：</strong>${it.trap_zh}</div>`}
                      <div class="micro-example">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                          <span>${it.example_en}</span>
                          <button class="speak-btn" data-speak="${escAttr(it.example_en)}">🔊</button>
                        </div>
                        <div class="shadow-slot"></div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </section>
        `
          )
          .join('')}
      </section>
    `;

    container.querySelectorAll('[data-pquiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.pquiz === q.ans) {
          playSfx('hit', 2);
          burstConfetti(btn);
          quizFb = `✓ ${isEn ? q.tip_en : `答对了！${q.tip_zh}`}`;
        } else {
          playSfx('miss');
          quizFb = `✕ ${isEn ? `Answer: ${q.ans} — ${q.tip_en}` : `再想想：${q.tip_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-pron-quiz')?.addEventListener('click', () => {
      quizIdx = (quizIdx + 1) % P_QUIZ.length;
      quizFb = '';
      paint();
    });
    bindSpeakButtons(container, isEn);
  }

  paint();
}

function renderUkUsPanel(container, data, isEn) {
  const groups = data?.groups || [];
  let activeGroup = 'ALL';
  let searchQ = '';
  let quizIdx = 0;
  let quizFb = '';

  const UKUS_QUIZ = [
    {
      q_zh: '在英国服装店夸朋友的“裤子很好看”，为什么千万别随便说 Nice pants!？',
      q_en: 'Why can complimenting someone\'s "pants" cause a laugh in the UK?',
      opts: ['英国 pants 指内裤，长裤要说 trousers', '英国 pants 指外套', '英国没有这个词'],
      ans: '英国 pants 指内裤，长裤要说 trousers',
      tip_zh: '在英国 pants = 内裤，长裤要说 trousers；美国则习惯说 pants。',
      tip_en: 'In the UK, "pants" means underwear — outer pants are called trousers.',
    },
    {
      q_zh: '在伦敦酒店坐电梯，前台说你的房间在 first floor，你实际要去几楼？',
      q_en: 'In a London hotel, which floor is the "first floor" in US/Chinese numbering?',
      opts: ['1 楼（地面层）', '2 楼（地面层上一层）', '地下 1 层'],
      ans: '2 楼（地面层上一层）',
      tip_zh: '英国地面层叫 ground floor (G)，first floor 是中国/美国的 2 楼！',
      tip_en: 'In the UK, street level is the ground floor, so the first floor is one level up.',
    },
    {
      q_zh: '在伦敦街头找地铁站，为什么看到写着 Subway 的牌子别直接往下冲？',
      q_en: 'What does a street sign saying "Subway" usually mean in the UK?',
      opts: ['地下人行过街通道', '高铁站', '快餐店专用入口'],
      ans: '地下人行过街通道',
      tip_zh: '英国地铁叫 Underground 或 the Tube，Subway 通常是过街地下通道。',
      tip_en: 'In the UK, trains are the Underground/Tube; "Subway" usually means a pedestrian underpass.',
    },
    {
      q_zh: '在英国小酒馆点一份 fish and chips，这里的 chips 端上来是什么？',
      q_en: 'When you order "chips" in a British pub, what arrives on your plate?',
      opts: ['袋装薄脆薯片', '热腾腾的粗炸薯条', '玉米片'],
      ans: '热腾腾的粗炸薯条',
      tip_zh: '英式 chips = 美式 fries（粗薯条）；袋装薯片在英国叫 crisps。',
      tip_en: 'UK chips = thick-cut fries; bagged potato chips are called crisps.',
    },
  ];

  function paint() {
    const q = UKUS_QUIZ[quizIdx];
    const kw = searchQ.trim().toLowerCase();

    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">🇬🇧🇺🇸 ${isEn ? '32 Everyday UK vs US Vocabulary Traps' : '32 组最高频英美生活词汇对照（防尴尬速查）'} <span class="badge badge-Others">📌 ${isEn ? 'Regional Convention' : '地域习惯 · 直接记'}</span></h2>
        </div>
        <p class="toy-prompt">
          ${isEn ? 'Compare British and American everyday words side by side — tap either badge to hear it spoken.' : '同一件日常东西，英美两地换词甚至意思反转（如 pants / chips / first floor）。点任意词签即可发音。'}
        </p>

        <div class="challenge-box" style="margin-top:0; margin-bottom:16px;">
          <div class="challenge-head">
            <span>⚡ ${isEn ? `UK ↔ US Survival Check (${quizIdx + 1}/${UKUS_QUIZ.length})` : `英美避坑快测 (${quizIdx + 1}/${UKUS_QUIZ.length})`}</span>
            <button class="btn-ghost" id="next-ukus-quiz">${isEn ? 'Next →' : '换一题 →'}</button>
          </div>
          <div style="font-size:15.5px; font-weight:700; margin-bottom:8px;">${isEn ? q.q_en : q.q_zh}</div>
          <div class="challenge-actions">
            ${q.opts.map((o) => `<button class="btn-ghost" data-ukusquiz="${escAttr(o)}">${o}</button>`).join('')}
            ${quizFb ? `<span class="challenge-feedback ${quizFb.startsWith('✓') ? 'ok' : 'miss'}">${quizFb}</span>` : ''}
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
          <div class="filter-bar" style="margin:0;">
            <button class="filter-chip ${activeGroup === 'ALL' ? 'active' : ''}" data-ukus-grp="ALL">
              ${isEn ? 'All 4 Themes (32)' : '全部 4 大场景 (32)'}
            </button>
            ${groups
              .map(
                (g) => `
              <button class="filter-chip ${activeGroup === g.id ? 'active' : ''}" data-ukus-grp="${g.id}">
                ${isEn ? g.title_en : g.title_zh}
              </button>
            `
              )
              .join('')}
          </div>
          <input type="search" id="ukus-search" class="search-input" value="${escAttr(searchQ)}" placeholder="${isEn ? 'Filter UK/US word…' : '搜英式/美式词或中文…'}" />
        </div>

        ${groups
          .filter((g) => activeGroup === 'ALL' || g.id === activeGroup)
          .map((g) => {
            const items = (g.items || []).filter((it) => !kw || `${it.uk} ${it.us} ${it.zh} ${it.trap_zh}`.toLowerCase().includes(kw));
            if (!items.length) return '';
            return `
              <section class="domain-group-section">
                <div class="domain-group-head">
                  <h3 class="domain-group-title"><span>${isEn ? g.title_en : g.title_zh}</span></h3>
                  <span class="section-sub">${isEn ? g.desc_en : g.desc_zh}</span>
                </div>
                <div class="micro-grid">
                  ${items
                    .map(
                      (it) => `
                    <div class="micro-card">
                      <div class="micro-head" style="gap:6px; flex-wrap:wrap;">
                        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                          <button class="colloc-chip" data-speak="${escAttr(it.uk.split('/')[0].trim())}" title="UK">🇬🇧 ${it.uk}</button>
                          <span class="cluster-arrow">↔</span>
                          <button class="colloc-chip" data-speak="${escAttr(it.us.split('/')[0].trim())}" title="US">🇺🇸 ${it.us}</button>
                        </div>
                      </div>
                      ${isEn ? '' : `<div class="micro-meta"><strong>${it.zh}</strong></div>`}
                      ${isEn ? '' : `<div class="micro-rule"><strong>避坑：</strong>${it.trap_zh}</div>`}
                      <div class="micro-example">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                          <span>${it.example_en}</span>
                          <button class="speak-btn" data-speak="${escAttr(it.example_en)}">🔊</button>
                        </div>
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </section>
            `;
          })
          .join('')}
      </section>
    `;

    container.querySelectorAll('[data-ukusquiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.ukusquiz === q.ans) {
          playSfx('hit', 2);
          burstConfetti(btn);
          quizFb = `✓ ${isEn ? q.tip_en : `答对了！${q.tip_zh}`}`;
        } else {
          playSfx('miss');
          quizFb = `✕ ${isEn ? `Answer: ${q.ans} — ${q.tip_en}` : `再想想：${q.tip_zh}`}`;
        }
        paint();
      });
    });
    container.querySelector('#next-ukus-quiz')?.addEventListener('click', () => {
      quizIdx = (quizIdx + 1) % UKUS_QUIZ.length;
      quizFb = '';
      paint();
    });
    container.querySelectorAll('[data-ukus-grp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGroup = btn.dataset.ukusGrp;
        paint();
      });
    });
    const sEl = container.querySelector('#ukus-search');
    if (sEl) {
      sEl.addEventListener('input', (e) => {
        searchQ = e.target.value;
        paint();
        const nextEl = container.querySelector('#ukus-search');
        if (nextEl) {
          nextEl.focus();
          nextEl.setSelectionRange(searchQ.length, searchQ.length);
        }
      });
    }
    bindSpeakButtons(container, isEn);
  }

  paint();
}


function renderPrepositionsLab(container, data, isEn) {
  const allItems = data?.items || [];
  const transferDrills = data?.transfer_drills || [];
  let activeGroup = 'static'; // 'static' | 'motion'
  let activeWord = 'in';
  let activeLayer = 'space'; // 'space' | 'time' | 'metaphor'
  let labMode = 'explore'; // 'explore' | 'blind' | 'transfer'
  let blindIdx = 0;
  let blindMissCount = 0;
  let blindRevealed = false;
  let blindFeedback = null;
  let trIdx = 0;
  let trMissCount = 0;
  let trSolved = false;
  let trFeedback = null;

  function getGroupItems() {
    return allItems.filter((it) => it.group === activeGroup);
  }

  function renderSvgBackdrop() {
    if (activeGroup === 'static') {
      return `
        <svg viewBox="0 0 400 300" aria-label="静态空间介词原型图">
          <defs>
            <marker id="arr-s" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c3aed" />
            </marker>
          </defs>
          <line x1="20" y1="90" x2="380" y2="90" stroke="var(--border-strong)" stroke-dasharray="5 5" stroke-width="1.5" />
          <path d="M 140 72 Q 200 22 260 72" fill="none" stroke="var(--fw)" stroke-width="2" stroke-dasharray="4 4" opacity="0.55" />
          <rect x="138" y="114" width="124" height="106" rx="12" fill="var(--ru-bg)" stroke="var(--ru)" stroke-width="2.5" />
          <line x1="138" y1="114" x2="262" y2="114" stroke="var(--sd)" stroke-width="4" />
          <text x="200" y="210" text-anchor="middle" font-size="11" fill="var(--ink-subtle)">3D Container Box</text>
          <circle cx="80" cy="198" r="7" fill="var(--others)" opacity="0.3" />
          <circle cx="80" cy="198" r="3" fill="var(--others)" />
          <rect x="292" y="106" width="10" height="44" rx="3" fill="var(--border-strong)" />
          <rect x="338" y="106" width="10" height="44" rx="3" fill="var(--border-strong)" />
          <circle cx="305" cy="182" r="5" fill="var(--border-strong)" />
          <circle cx="336" cy="180" r="5" fill="var(--border-strong)" />
          <circle cx="308" cy="206" r="5" fill="var(--border-strong)" />
          <circle cx="334" cy="206" r="5" fill="var(--border-strong)" />
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 400 300" aria-label="动态路径介词原型图">
        <defs>
          <marker id="arr-m" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c3aed" />
          </marker>
        </defs>
        <rect x="132" y="106" width="136" height="24" rx="6" fill="var(--sd-bg)" stroke="var(--sd)" stroke-width="2" />
        <path d="M 110 72 Q 145 72 162 104" fill="none" stroke="var(--fw)" stroke-width="2" marker-end="url(#arr-m)" opacity="0.7" />
        <path d="M 244 104 Q 262 72 292 72" fill="none" stroke="var(--others)" stroke-width="2" marker-end="url(#arr-m)" opacity="0.7" />
        <line x1="142" y1="118" x2="258" y2="118" stroke="var(--sd)" stroke-width="2" stroke-dasharray="4 3" marker-end="url(#arr-m)" />
        <rect x="132" y="148" width="136" height="68" rx="14" fill="var(--ru-bg)" stroke="var(--ru)" stroke-width="2.5" />
        <line x1="68" y1="158" x2="146" y2="158" stroke="var(--fw)" stroke-width="2" marker-end="url(#arr-m)" />
        <line x1="254" y1="158" x2="332" y2="158" stroke="var(--fw)" stroke-width="2" marker-end="url(#arr-m)" />
        <line x1="112" y1="192" x2="288" y2="192" stroke="var(--ru)" stroke-width="2.5" stroke-dasharray="5 3" marker-end="url(#arr-m)" />
        <line x1="56" y1="254" x2="344" y2="254" stroke="var(--border-strong)" stroke-width="5" stroke-linecap="round" />
        <line x1="120" y1="254" x2="280" y2="254" stroke="var(--sd)" stroke-width="2.5" marker-end="url(#arr-m)" />
        <text x="200" y="100" text-anchor="middle" font-size="10" fill="var(--ink-subtle)">Platform / Surface</text>
        <text x="200" y="176" text-anchor="middle" font-size="10.5" fill="var(--ink-subtle)">3D Tunnel / Box</text>
        <text x="200" y="272" text-anchor="middle" font-size="10" fill="var(--ink-subtle)">Street / Path</text>
      </svg>
    `;
  }

  function paint() {
    const items = getGroupItems();
    if (!items.some((it) => it.word === activeWord) && items.length > 0) {
      activeWord = items[0].word;
    }
    const cur = items.find((it) => it.word === activeWord) || items[0];
    const target = items[blindIdx % Math.max(1, items.length)] || items[0];
    const tr = transferDrills[trIdx % Math.max(1, transferDrills.length)];

    // Deterministic rotation of transfer options so correct answer isn't always first
    const trOpts = tr
      ? (isEn ? tr.options_en : tr.options_zh)
          .map((txt, origIdx) => ({ txt, origIdx }))
          .map((_, i, arr) => arr[(i + trIdx) % arr.length])
      : [];

    container.innerHTML = `
      <section class="toy-panel">
        <div class="toy-panel-head">
          <h2 class="toy-panel-title">📦 ${isEn ? 'Spatial & Metaphor Preposition Lab' : '空间原型 → 时间与隐喻介词实验室'} <span class="badge badge-SD">🧠 ${isEn ? 'Derivable Spatial Model' : '空间原型可推'}</span></h2>
          <div class="switch-buttons">
            <button class="switch-btn ${labMode === 'explore' ? 'active' : ''}" data-pmode="explore">🧭 ${isEn ? 'Explore' : '1. 冲突与模型'}</button>
            <button class="switch-btn ${labMode === 'blind' ? 'active' : ''}" data-pmode="blind">🎯 ${isEn ? 'Spatial Blind' : '2. 空间盲测'}</button>
            <button class="switch-btn ${labMode === 'transfer' ? 'active' : ''}" data-pmode="transfer">🚀 ${isEn ? 'Unseen Transfer' : '3. 陌生短语推演'}</button>
          </div>
        </div>
        <p class="toy-prompt">
          ${isEn ? 'Start from a concrete puzzle, build the physical spatial prototype, and test whether you can deduce brand-new unseen idioms.' : '沿着「原始问题张力 → 物理空间原型 → 推演陌生短语」三步走：先懂为什么，再迁移到没背过的新表达。'}
        </p>

        ${
          labMode === 'transfer' && tr
            ? `
          <div class="prep-layer-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                <span class="badge badge-FW">🚀 ${isEn ? `Unseen Metaphor Transfer (${trIdx + 1}/${transferDrills.length})` : `陌生迁移推演 (${trIdx + 1}/${transferDrills.length})`}</span>
                <span class="badge badge-SD">${isEn ? `Core prep: ${tr.prep}` : `核心介词：${tr.prep}`}</span>
              </div>
              <div style="display:flex; gap:6px;">
                ${trMissCount > 0 && !trSolved ? `<button class="btn-ghost" id="reveal-tr-btn">${isEn ? 'Reveal Chain' : '看生成链'}</button>` : ''}
                <button class="btn-ghost" id="next-tr-btn">${isEn ? 'Next Phrase →' : '下一条陌生短语 →'}</button>
              </div>
            </div>
            <p class="section-sub" style="margin:0 0 8px;">${isEn ? 'You have not memorized this phrase here — deduce its meaning purely from the spatial geometry of the preposition:' : '这条短语前面没有教过：请纯粹根据介词「' + tr.prep + '」的物理空间原型，推演它在句子里的意思：'}</p>
            <div class="dialogue-box" style="margin-bottom:12px;">
              <div class="tk-readout-row" style="font-size:17px;">
                <strong>${tr.sentence_en.replace(tr.phrase, `<mark>${tr.phrase}</mark>`)}</strong>
                <button class="speak-btn" data-speak="${escAttr(tr.sentence_en)}">🔊</button>
              </div>
              ${isEn ? '' : `<div class="section-sub" style="margin-top:4px;">${tr.sentence_zh}</div>`}
            </div>
            <div style="display:grid; gap:8px; margin-bottom:12px;">
              ${trOpts
                .map(
                  (o) => `
                <button class="arena-opt ${trSolved && o.origIdx === tr.answer_idx ? 'correct' : ''}" data-trpick="${o.origIdx}" ${trSolved ? 'disabled' : ''}>
                  <strong style="font-size:15px;">${o.txt}</strong>
                </button>
              `
                )
                .join('')}
            </div>
            ${
              trFeedback
                ? `<div class="challenge-feedback ${trFeedback.ok ? 'ok' : 'miss'}">${trFeedback.text}</div>`
                : ''
            }
          </div>
        `
            : `
          <div class="scenario-tabs" style="margin-bottom:16px;">
            <button class="scenario-tab ${activeGroup === 'static' ? 'active' : ''}" data-pgroup="static">
              📍 ${isEn ? 'Static Position (9: in/on/at/over/above/under/below/between/among)' : '静态位置 (9 个：in / on / at / over / above / under / below / between / among)'}
            </button>
            <button class="scenario-tab ${activeGroup === 'motion' ? 'active' : ''}" data-pgroup="motion">
              🏃 ${isEn ? 'Dynamic Motion (7: into/out of/onto/off/through/across/along)' : '动态路径 (7 个：into / out of / onto / off / through / across / along)'}
            </button>
          </div>

          <div class="prep-lab-layout">
            <div class="prep-svg-stage">
              ${renderSvgBackdrop()}
              ${items
                .map((it) => {
                  const isAct = labMode === 'blind' ? (blindRevealed && it.word === target.word) : it.word === cur.word;
                  const hideLabel = labMode === 'blind' && !blindRevealed;
                  return `
                    <button
                      class="prep-pin ${isAct ? 'active' : ''} ${hideLabel ? 'blind' : ''}"
                      data-pword="${escAttr(it.word)}"
                      style="left:${it.x}%; top:${it.y}%;"
                      title="${hideLabel ? '点击对应空间位置' : it.word}"
                    >${hideLabel ? '?' : it.word}</button>
                  `;
                })
                .join('')}
            </div>

            <div class="prep-layer-card">
              ${
                labMode === 'blind' && target
                  ? `
                <div class="blind-banner" style="background:var(--fw-bg); border-color:var(--fw);">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <strong>🎯 ${isEn ? `Spatial Blind Check (${(blindIdx % items.length) + 1}/${items.length})` : `空间盲测 (${(blindIdx % items.length) + 1}/${items.length})`}</strong>
                    <div style="display:flex; gap:6px;">
                      ${blindMissCount > 0 && !blindRevealed ? `<button class="btn-ghost" id="reveal-prep-blind">${isEn ? 'Reveal' : '揭晓答案'}</button>` : ''}
                      <button class="btn-ghost" id="next-prep-blind">${isEn ? 'Next →' : '换一题 →'}</button>
                    </div>
                  </div>
                  <div style="font-size:16.5px; font-weight:700; margin-bottom:4px;">${blindRevealed ? target.quiz_en.replace('____', `<mark>${target.word}</mark>`) : target.quiz_en}</div>
                  ${isEn ? '' : `<div class="section-sub">${target.quiz_zh}（空间提示：${target.quiz_cue_zh}）</div>`}
                </div>
                ${
                  blindFeedback
                    ? `<div class="challenge-feedback ${blindFeedback.ok ? 'ok' : 'miss'}" style="margin-bottom:10px;">${blindFeedback.text}</div>`
                    : `<p class="section-sub" style="margin:0;">${isEn ? 'Click the matching ? pin on the spatial diagram on the left!' : '根据空间意象，直接在左侧示意图里点选对应的「?」位置！'}</p>`
                }
              `
                  : cur
                  ? `
                ${
                  cur.puzzle_zh
                    ? `<div class="blind-banner" style="background:var(--others-bg); border-color:var(--others); margin-bottom:12px;">
                         <strong>❓ ${isEn ? 'Start from the puzzle:' : '先想这个认知冲突：'}</strong>
                         <div style="margin-top:4px; font-weight:600;">${isEn ? cur.puzzle_en : cur.puzzle_zh}</div>
                       </div>`
                    : ''
                }
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span class="zoom-word" style="margin:0;">${cur.word}</span>
                    <button class="speak-btn" data-speak="${escAttr(cur.word)}">🔊</button>
                  </div>
                  <span class="badge badge-FW">${isEn ? 'Spatial Core' : '空间原型'}</span>
                </div>
                <div style="font-weight:700; color:var(--ink); margin-bottom:12px;">${isEn ? cur.core_en : cur.core_zh}</div>

                <div class="switch-buttons" style="justify-content:flex-start; margin-bottom:12px;">
                  <button class="switch-btn ${activeLayer === 'space' ? 'active' : ''}" data-player="space">📦 ${isEn ? 'Space' : '物理空间'}</button>
                  <button class="switch-btn ${activeLayer === 'time' ? 'active' : ''}" data-player="time">⏳ ${isEn ? 'Time' : '时间投影'}</button>
                  <button class="switch-btn ${activeLayer === 'metaphor' ? 'active' : ''}" data-player="metaphor">💡 ${isEn ? 'Metaphor' : '抽象隐喻'}</button>
                </div>

                <div class="dialogue-box" style="margin-bottom:10px;">
                  ${
                    activeLayer === 'space'
                      ? `<div class="tk-readout-row"><strong>${cur.space_en}</strong> <button class="speak-btn" data-speak="${escAttr(cur.space_en)}">🔊</button></div>
                         ${isEn ? '' : `<div class="section-sub" style="margin-top:4px;">${cur.space_zh}</div>`}`
                      : activeLayer === 'time'
                      ? `<div class="tk-readout-row"><strong>${cur.time_en}</strong> ${cur.time_en.startsWith('—') ? '' : `<button class="speak-btn" data-speak="${escAttr(cur.time_en.split('(')[0].trim())}">🔊</button>`}</div>
                         ${isEn ? '' : `<div class="section-sub" style="margin-top:4px;">${cur.time_zh}</div>`}`
                      : `<div class="tk-readout-row"><strong>${cur.metaphor_en}</strong> <button class="speak-btn" data-speak="${escAttr(cur.metaphor_en.split('(')[0].trim())}">🔊</button></div>
                         ${isEn ? '' : `<div class="section-sub" style="margin-top:4px;">${cur.metaphor_zh}</div>`}`
                  }
                </div>
                ${!isEn && cur.trap_zh ? `<div class="zoom-insight" style="border-left-color:var(--fw);">${cur.trap_zh}</div>` : ''}
              `
                  : ''
              }
            </div>
          </div>
        `
        }
      </section>
    `;

    container.querySelectorAll('[data-pmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        labMode = btn.dataset.pmode;
        blindMissCount = 0;
        blindRevealed = false;
        blindFeedback = null;
        paint();
      });
    });
    container.querySelectorAll('[data-pgroup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGroup = btn.dataset.pgroup;
        blindIdx = 0;
        blindMissCount = 0;
        blindRevealed = false;
        blindFeedback = null;
        paint();
      });
    });
    container.querySelectorAll('[data-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLayer = btn.dataset.player;
        paint();
      });
    });
    container.querySelectorAll('[data-pword]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.dataset.pword;
        if (labMode !== 'blind') {
          activeWord = picked;
          speakEnglish(picked);
          paint();
          return;
        }
        if (blindRevealed) return;
        const pickedObj = items.find((x) => x.word === picked);
        if (picked === target.word) {
          blindRevealed = true;
          playSfx('hit', 2);
          burstConfetti(btn);
          speakEnglish(target.quiz_en.replace('____', target.word));
          blindFeedback = {
            ok: true,
            text: isEn
              ? `✓ Spot on! "${target.word}" — ${target.core_en}`
              : `✓ 精准命中！「${target.word}」（${target.core_zh}）——${target.trap_zh}`,
          };
        } else {
          blindMissCount += 1;
          playSfx('miss');
          blindFeedback = {
            ok: false,
            text: isEn
              ? `That pin is "${pickedObj?.word}" (${pickedObj?.core_en}). Not a match — re-check the spatial geometry and click another ? pin!`
              : `你点到的是「${pickedObj?.word}」（${pickedObj?.core_zh}），和这句的空间关系不太对——对照「${target.quiz_cue_zh}」再点一次！`,
          };
        }
        paint();
      });
    });
    container.querySelector('#reveal-prep-blind')?.addEventListener('click', () => {
      blindRevealed = true;
      blindFeedback = {
        ok: false,
        text: isEn
          ? `Answer: "${target.word}" — ${target.core_en}`
          : `校准答案：「${target.word}」（${target.core_zh}）——${target.trap_zh}`,
      };
      paint();
    });
    container.querySelector('#next-prep-blind')?.addEventListener('click', () => {
      blindIdx = (blindIdx + 1) % Math.max(1, items.length);
      blindMissCount = 0;
      blindRevealed = false;
      blindFeedback = null;
      paint();
    });

    // Transfer drill events
    container.querySelectorAll('[data-trpick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!tr || trSolved) return;
        const pickedIdx = Number(btn.dataset.trpick);
        if (pickedIdx === tr.answer_idx) {
          trSolved = true;
          playSfx('hit', 2);
          burstConfetti(btn);
          speakEnglish(tr.sentence_en);
          trFeedback = {
            ok: true,
            text: isEn
              ? `✓ Exact deduction! ${tr.chain_en}`
              : `✓ 推演成功！生成链：${tr.chain_zh}`,
          };
        } else {
          trMissCount += 1;
          playSfx('miss');
          trFeedback = {
            ok: false,
            text: isEn
              ? `Not quite — go back to the spatial core of "${tr.prep}" and deduce again!`
              : `再推演一次：${tr.cue_zh}`,
          };
        }
        paint();
      });
    });
    container.querySelector('#reveal-tr-btn')?.addEventListener('click', () => {
      if (!tr) return;
      trSolved = true;
      trFeedback = {
        ok: false,
        text: isEn ? `Generation chain: ${tr.chain_en}` : `生成链解析：${tr.chain_zh}`,
      };
      paint();
    });
    container.querySelector('#next-tr-btn')?.addEventListener('click', () => {
      trIdx = (trIdx + 1) % Math.max(1, transferDrills.length);
      trMissCount = 0;
      trSolved = false;
      trFeedback = null;
      paint();
    });

    bindSpeakButtons(container, isEn);
  }

  paint();
}

function bindSpeakButtons(root, isEn = false) {
  root.querySelectorAll('[data-speak]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      speakEnglish(btn.dataset.speak, btn);
    });
  });
  root.querySelectorAll('[data-shadow]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = btn.dataset.shadow;
      const card = btn.closest('.micro-card');
      const slot = card?.querySelector('.shadow-slot');
      if (!isSpeechRecSupported()) {
        if (slot) slot.innerHTML = `<div class="shadow-result">⚠️ ${isEn ? 'Speech recognition requires Chrome, Safari, or Edge.' : '当前浏览器暂不支持语音识别（建议使用 Chrome / Safari / Edge）。'}</div>`;
        return;
      }
      startVoiceShadowing(
        target,
        (res) => {
          btn.classList.remove('listening');
          if (res.ok) burstConfetti(btn);
          if (slot) {
            const wordsHtml = res.wordResults
              .map((w) => `<span class="${w.ok ? 'shadow-w-ok' : 'shadow-w-miss'}">${w.word}</span>`)
              .join(' ');
            slot.innerHTML = `<div class="shadow-result"><span>${res.ok ? (isEn ? '✓ Crisp!' : '✓ 读准了！') : (isEn ? 'Try again:' : '再试一次：')}</span> ${wordsHtml} <span class="section-sub">(${isEn ? 'heard' : '听到'}: "${res.heard}")</span></div>`;
          }
        },
        (st) => {
          btn.classList.toggle('listening', st === 'listening');
          if (st === 'listening' && slot) slot.innerHTML = `<div class="shadow-result">🎙️ ${isEn ? `Listening — say "${target}" aloud…` : `正在聆听，请清晰读出「${target}」…`}</div>`;
          else if (st === 'error' && slot) slot.innerHTML = `<div class="shadow-result">⚠️ ${isEn ? 'Could not catch speech — please try again.' : '未识别到清晰语音，请靠近麦克风重试。'}</div>`;
        }
      );
    });
  });
}
