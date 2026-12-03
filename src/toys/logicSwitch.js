import { speakEnglish } from '../utils.js';

export function renderLogicSwitch(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const scenarios = toy.scenarios || [];
  let scenarioIdx = 0;
  let switchIdx = 0;
  let testMode = false;
  let testTargetIdx = 0;
  let testPickedIdx = null;
  let testMissCount = 0;
  let testRevealed = false;

  const isEnOnly = langMode === 'en';
  const onWord = typeof opts.onSelectWord === 'function' ? opts.onSelectWord : () => {};
  const onExplore = typeof opts.onExplore === 'function' ? opts.onExplore : () => {};
  const onPass = typeof opts.onPassChallenge === 'function' ? opts.onPassChallenge : () => {};
  const onMiss = typeof opts.onMissChallenge === 'function' ? opts.onMissChallenge : () => {};

  function maskHinge(sentence, word) {
    const escaped = String(word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b(${escaped})\\b`, 'i');
    return re.test(sentence) ? sentence.replace(re, '<span class="scale-hinge">____</span>') : `<span class="scale-hinge">____</span> ${sentence}`;
  }

  function render() {
    const sc = scenarios[scenarioIdx];
    const targetPos = testTargetIdx % sc.switches.length;
    const targetSw = sc.switches[targetPos] || sc.switches[0];
    const isCorrect = testMode && testPickedIdx !== null && testPickedIdx === targetPos;
    const showFull = !testMode || isCorrect || testRevealed;
    const activeSwIdx = testMode ? (showFull ? targetPos : (testPickedIdx !== null ? testPickedIdx : targetPos)) : switchIdx;
    const sw = sc.switches[activeSwIdx] || sc.switches[0];

    const rawTilt = !showFull ? 0 : (Number.isFinite(sw.tilt) ? sw.tilt : (activeSwIdx % 2 === 0 ? -38 : 38));
    const angle = Math.max(-16, Math.min(16, (rawTilt / 100) * 18));
    const isStandalone = sc.clause_a_en.trim().endsWith(':');
    const joiner = sc.join !== undefined ? sc.join : cluster.id === 'but' ? ', ' : ' ';
    const fullSentenceEn = isStandalone ? sw.clause_b_en : `${sc.clause_a_en}${joiner}${sw.word} ${sw.clause_b_en}`;

    const highlightHinge = (sentence, word) => {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b(${escaped})\\b`, 'i');
      return re.test(sentence)
        ? sentence.replace(re, '<span class="scale-hinge">$1</span>')
        : `<span class="scale-hinge">${word}</span> ${sentence}`;
    };

    const showMasked = !showFull;
    const sentenceHtml = showMasked
      ? isStandalone
        ? `<p class="zoom-sentence-zh" style="margin:0 0 8px;">${isEnOnly ? sc.clause_a_en : sc.clause_a_zh}</p>
           <p class="scale-sentence">${maskHinge(targetSw.clause_b_en, targetSw.word)}</p>`
        : `<p class="scale-sentence">
             <span>${sc.clause_a_en}${joiner}</span><span class="scale-hinge">____</span> <span>${targetSw.clause_b_en}</span>
           </p>`
      : isStandalone
      ? `<p class="zoom-sentence-zh" style="margin:0 0 8px;">${isEnOnly ? sc.clause_a_en : sc.clause_a_zh}</p>
         <p class="scale-sentence">
           ${highlightHinge(sw.clause_b_en, sw.word)}
           <button class="speak-btn" data-logic-speak="${fullSentenceEn.replace(/"/g, '&quot;')}" title="${isEnOnly ? 'Speak sentence' : '朗读整句'}" style="margin-left:6px;">🔊</button>
         </p>`
      : `<p class="scale-sentence">
           <span>${sc.clause_a_en}${joiner}</span><span class="scale-hinge">${sw.word}</span> <span>${sw.clause_b_en}</span>
           <button class="speak-btn" data-logic-speak="${fullSentenceEn.replace(/"/g, '&quot;')}" title="${isEnOnly ? 'Speak sentence' : '朗读整句'}" style="margin-left:6px;">🔊</button>
         </p>`;

    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Logic Switch · Function Word Balance' : '句子骨架开关 · 拨动功能词看逻辑倾斜'}</h3>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button class="btn-ghost" id="toggle-logic-test-btn">
            ${testMode ? (isEnOnly ? '🧭 Explore Mode' : '🧭 返回自由拨动') : (isEnOnly ? '🎯 15s Predict Test' : '🎯 15 秒盲选检验')}
          </button>
          <span class="badge badge-FW">${isEnOnly ? 'Cross-RU projection' : '跨 RU 场景投影'}</span>
        </div>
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
        ${
          testMode
            ? `<div class="blind-banner" style="background:var(--fw-bg); border-color:var(--fw); margin-bottom:14px;">
                 <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                   <strong>${isEnOnly ? `Predict (${targetPos + 1}/${sc.switches.length}) — pick the matching switch:` : `🎯 15 秒盲选（${targetPos + 1}/${sc.switches.length}）：先判断逻辑关系，再看天平校准`}</strong>
                   <div style="display:flex; gap:6px; flex-wrap:wrap;">
                     ${testMissCount > 0 && !showFull ? `<button class="btn-ghost" id="reveal-logic-btn">${isEnOnly ? 'Reveal' : '揭晓答案'}</button>` : ''}
                     <button class="btn-ghost" id="next-logic-test-btn">${isEnOnly ? 'Next prompt' : '换一题'}</button>
                   </div>
                 </div>
                 ${!isEnOnly && targetSw.clause_b_zh ? `<div class="section-sub" style="margin-top:4px;">目标语义：${targetSw.clause_b_zh}</div>` : ''}
                 ${isEnOnly && (targetSw.relation_en || targetSw.tag) ? `<div class="section-sub" style="margin-top:4px;">Target cue: ${targetSw.relation_en || targetSw.tag}</div>` : ''}
               </div>`
            : ''
        }
        ${sentenceHtml}
        ${isEnOnly || showMasked ? '' : `<p class="scale-zh">${isStandalone ? sw.clause_b_zh : `${sc.clause_a_zh}${cluster.id === 'but' ? '，' : ''}${sw.clause_b_zh}`}</p>`}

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
              ${showMasked ? '???' : (isEnOnly ? (sw.relation_en || sw.word) : (sw.relation_zh ? `${sw.relation_zh} · ${sw.relation_en || ''}` : (sw.tag || sw.zh_word || sw.word)))}
            </text>
          </svg>
        </div>

        <div class="switch-buttons">
          ${sc.switches
            .map((item, idx) => {
              const isAct = testMode ? testPickedIdx === idx : idx === switchIdx;
              return `
                <button class="switch-btn ${isAct ? 'active' : ''}" data-sw="${idx}">
                  ${item.word}
                  <span style="font-size:11px; opacity:0.78; margin-left:4px;">${item.tier === 'macro' ? (isEnOnly ? 'Macro' : '大词') : (isEnOnly ? 'Micro' : '小词')}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        ${
          testMode
            ? testPickedIdx !== null || testRevealed
              ? `<div class="challenge-feedback ${isCorrect ? 'ok' : 'miss'}" style="margin-top:14px;">
                   ${
                     isCorrect
                       ? isEnOnly
                         ? `Spot on! "${targetSw.word}" — ${targetSw.nuance_en || targetSw.insight_en || ''}`
                         : `✓ 精准命中！用「${targetSw.word}」——${targetSw.nuance_zh || targetSw.insight_zh || ''}`
                       : testRevealed
                       ? isEnOnly
                         ? `Answer: "${targetSw.word}" — ${targetSw.nuance_en || targetSw.insight_en || ''}`
                         : `校准答案：「${targetSw.word}」——${targetSw.nuance_zh || targetSw.insight_zh || ''}`
                       : isEnOnly
                       ? `Not quite — "${sw.word}" signals: ${sw.nuance_en || sw.insight_en || 'a different logic'}. Try another switch!`
                       : `再校准一次：你选的「${sw.word}」表达的是「${sw.nuance_zh || sw.insight_zh || '另一种逻辑关系'}」，不符合目标语义，换一个开关试试！`
                   }
                 </div>`
              : `<div class="section-sub" style="margin-top:12px; text-align:center;">${isEnOnly ? 'Click one switch above to test your prediction.' : '点击上方任意一个开关，验证你的逻辑直觉。'}</div>`
            : `<div class="zoom-insight" style="border-left-color: var(--fw); margin-top: 16px;">
                 ${isEnOnly ? (sw.nuance_en || sw.insight_en || `Focus: ${sw.word}`) : (sw.nuance_zh || sw.insight_zh || '')}
               </div>`
        }
      </div>
    `;

    container.querySelectorAll('[data-logic-speak]').forEach((btn) => {
      btn.addEventListener('click', () => speakEnglish(btn.dataset.logicSpeak, btn));
    });

    container.querySelector('#toggle-logic-test-btn')?.addEventListener('click', () => {
      testMode = !testMode;
      testPickedIdx = null;
      testMissCount = 0;
      testRevealed = false;
      render();
    });

    container.querySelector('#reveal-logic-btn')?.addEventListener('click', () => {
      testRevealed = true;
      render();
    });

    container.querySelector('#next-logic-test-btn')?.addEventListener('click', () => {
      testPickedIdx = null;
      testMissCount = 0;
      testRevealed = false;
      if (testTargetIdx + 1 >= sc.switches.length && scenarios.length > 1) {
        scenarioIdx = (scenarioIdx + 1) % scenarios.length;
        testTargetIdx = 0;
      } else {
        testTargetIdx = (testTargetIdx + 1) % sc.switches.length;
      }
      render();
    });

    container.querySelectorAll('.scenario-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        scenarioIdx = Number(btn.dataset.sc);
        switchIdx = 0;
        testPickedIdx = null;
        testTargetIdx = 0;
        testMissCount = 0;
        testRevealed = false;
        render();
      });
    });

    container.querySelectorAll('.switch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.sw);
        if (testMode) {
          testPickedIdx = idx;
          onWord(sc.switches[idx].word);
          if (idx === targetPos) {
            testRevealed = true;
            onPass();
          } else {
            testMissCount += 1;
            onMiss();
          }
        } else {
          switchIdx = idx;
          onExplore();
          onWord(sc.switches[idx].word);
        }
        render();
      });
    });
  }

  render();
}
