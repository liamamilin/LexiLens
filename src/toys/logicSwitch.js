export function renderLogicSwitch(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const scenarios = toy.scenarios || [];
  let scenarioIdx = 0;
  let switchIdx = 0;

  const isEnOnly = langMode === 'en';
  const onWord = typeof opts.onSelectWord === 'function' ? opts.onSelectWord : () => {};

  function render() {
    const sc = scenarios[scenarioIdx];
    const sw = sc.switches[switchIdx] || sc.switches[0];
    const rawTilt = Number.isFinite(sw.tilt) ? sw.tilt : (switchIdx % 2 === 0 ? -38 : 38);
    const angle = Math.max(-16, Math.min(16, (rawTilt / 100) * 18));
    const isStandalone = sc.clause_a_en.trim().endsWith(':');
    const joiner = sc.join !== undefined ? sc.join : cluster.id === 'but' ? ', ' : ' ';

    const highlightHinge = (sentence, word) => {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b(${escaped})\\b`, 'i');
      return re.test(sentence)
        ? sentence.replace(re, '<span class="scale-hinge">$1</span>')
        : `<span class="scale-hinge">${word}</span> ${sentence}`;
    };

    const sentenceHtml = isStandalone
      ? `<p class="zoom-sentence-zh" style="margin:0 0 8px;">${isEnOnly ? sc.clause_a_en : sc.clause_a_zh}</p>
         <p class="scale-sentence">${highlightHinge(sw.clause_b_en, sw.word)}</p>`
      : `<p class="scale-sentence">
           <span>${sc.clause_a_en}${joiner}</span><span class="scale-hinge">${sw.word}</span> <span>${sw.clause_b_en}</span>
         </p>`;

    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Logic Switch · Function Word Balance' : '句子骨架开关 · 拨动功能词看逻辑倾斜'}</h3>
        <span class="badge badge-FW">${isEnOnly ? 'Cross-RU projection' : '跨 RU 场景投影'}</span>
      </div>
      <p class="toy-prompt">${isEnOnly ? toy.prompt_en : toy.prompt_zh}</p>

      <div class="scenario-tabs">
        ${scenarios
          .map(
            (s, idx) => `
          <button class="scenario-tab ${idx === scenarioIdx ? 'active' : ''}" data-sc="${idx}">
            ${isEnOnly ? (s.ru_en || s.ru) : (s.ru_zh || s.ru)}
          </button>
        `
          )
          .join('')}
      </div>

      <div class="scale-stage">
        ${sentenceHtml}
        ${isEnOnly ? '' : `<p class="scale-zh">${isStandalone ? sw.clause_b_zh : `${sc.clause_a_zh}${cluster.id === 'but' ? '，' : ''}${sw.clause_b_zh}`}</p>`}

        <div class="scale-svg-wrap">
          <svg viewBox="0 0 360 110" width="320" height="98" aria-label="逻辑重心天平">
            <polygon points="180,58 164,96 196,96" fill="#e5e7eb" />
            <circle cx="180" cy="54" r="7" fill="#7c3aed" />
            <g transform="rotate(${angle} 180 54)" style="transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);">
              <line x1="48" y1="54" x2="312" y2="54" stroke="#7c3aed" stroke-width="4" stroke-linecap="round" />
              <circle cx="58" cy="40" r="14" fill="#eff6ff" stroke="#2563eb" stroke-width="2" />
              <text x="58" y="44" text-anchor="middle" font-size="11" font-weight="700" fill="#2563eb">A</text>
              <circle cx="302" cy="40" r="14" fill="#f5f3ff" stroke="#7c3aed" stroke-width="2" />
              <text x="302" y="44" text-anchor="middle" font-size="11" font-weight="700" fill="#7c3aed">B</text>
            </g>
            <text x="180" y="106" text-anchor="middle" font-size="11" fill="#6b7280">
              ${isEnOnly ? (sw.relation_en || sw.word) : (sw.relation_zh ? `${sw.relation_zh} · ${sw.relation_en || ''}` : (sw.tag || sw.zh_word || sw.word))}
            </text>
          </svg>
        </div>

        <div class="switch-buttons">
          ${sc.switches
            .map(
              (item, idx) => `
            <button class="switch-btn ${idx === switchIdx ? 'active' : ''}" data-sw="${idx}">
              ${item.word}
              <span style="font-size:11px; opacity:0.78; margin-left:4px;">${item.tier === 'macro' ? (isEnOnly ? 'Macro' : '大词') : (isEnOnly ? 'Micro' : '小词')}</span>
            </button>
          `
            )
            .join('')}
        </div>

        <div class="zoom-insight" style="border-left-color: var(--fw); margin-top: 16px;">
          ${isEnOnly ? (sw.nuance_en || sw.insight_en || `Focus: ${sw.word}`) : (sw.nuance_zh || sw.insight_zh || '')}
        </div>
      </div>
    `;

    container.querySelectorAll('.scenario-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        scenarioIdx = Number(btn.dataset.sc);
        switchIdx = 0;
        render();
      });
    });

    container.querySelectorAll('.switch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchIdx = Number(btn.dataset.sw);
        onWord(sc.switches[switchIdx].word);
        render();
      });
    });
  }

  render();
}
