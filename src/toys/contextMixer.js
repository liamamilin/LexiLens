import { speakEnglish } from '../utils.js';

export function renderContextMixer(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const channels = toy.channels || [];
  let activeIdx = 0;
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

  const meterPair = Array.isArray(toy.meters) && toy.meters.length >= 2
    ? {
        a_id: toy.meters[0].id,
        a_zh: toy.meters[0].label_zh || '语气温度',
        a_en: toy.meters[0].label_en || 'Warmth',
        b_id: toy.meters[1].id,
        b_zh: toy.meters[1].label_zh || '正式程度',
        b_en: toy.meters[1].label_en || 'Formality',
      }
    : {
        a_id: null,
        a_zh: toy.meters?.a_zh || '语气温度 Warmth',
        a_en: toy.meters?.a_en || 'Warmth',
        b_id: null,
        b_zh: toy.meters?.b_zh || '正式程度 Formality',
        b_en: toy.meters?.b_en || 'Formality',
      };

  function getMeterVals(ch) {
    const a = meterPair.a_id && ch?.meters && Number.isFinite(ch.meters[meterPair.a_id])
      ? ch.meters[meterPair.a_id]
      : (Number.isFinite(ch?.warmth) ? ch.warmth : 75);
    const b = meterPair.b_id && ch?.meters && Number.isFinite(ch.meters[meterPair.b_id])
      ? ch.meters[meterPair.b_id]
      : (Number.isFinite(ch?.formality) ? ch.formality : 70);
    return { a, b };
  }

  function findNearestChannel(targetA, targetB) {
    let best = 0;
    let bestDist = Infinity;
    channels.forEach((ch, idx) => {
      const v = getMeterVals(ch);
      const d = Math.hypot(v.a - targetA, v.b - targetB);
      if (d < bestDist) {
        bestDist = d;
        best = idx;
      }
    });
    return best;
  }

  let dialA = getMeterVals(channels[0]).a;
  let dialB = getMeterVals(channels[0]).b;

  function highlightReply(reply, word, mask = false) {
    const clean = word.replace(/[!?.,]+$/, '');
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escaped})`, 'i');
    if (mask) {
      return re.test(reply) ? reply.replace(re, '<mark>____</mark>') : `<mark>____</mark> · ${reply}`;
    }
    return reply.replace(re, '<mark>$1</mark>');
  }

  function updateConsole() {
    const targetPos = testTargetIdx % Math.max(1, channels.length);
    const targetCh = channels[targetPos] || channels[0];
    const isCorrect = testMode && testPickedIdx !== null && testPickedIdx === targetPos;
    const showFull = !testMode || isCorrect || testRevealed;
    const pickedCh = testPickedIdx !== null ? channels[testPickedIdx] : null;
    const ch = testMode ? (showFull ? targetCh : (pickedCh || targetCh)) : channels[activeIdx];

    const targetMeters = getMeterVals(targetCh);
    const valA = testMode ? targetMeters.a : dialA;
    const valB = testMode ? targetMeters.b : dialB;

    const tipEn = ch.tip_en || ch.note_en || (ch.register ? ch.register.split('·')[0].trim() : '');
    const tipZh = ch.tip_zh || ch.note_zh || '';
    const targetTipEn = targetCh.tip_en || targetCh.note_en || '';
    const targetTipZh = targetCh.tip_zh || targetCh.note_zh || '';
    const showMasked = !showFull;

    let missDiagZh = '';
    let missDiagEn = '';
    if (testMode && pickedCh && !isCorrect && !testRevealed) {
      const pv = getMeterVals(pickedCh);
      const hintsZh = [];
      const hintsEn = [];
      if (Math.abs(targetMeters.a - pv.a) >= 15) {
        hintsZh.push(targetMeters.a > pv.a ? `「${meterPair.a_zh}」还偏低` : `「${meterPair.a_zh}」太高了`);
        hintsEn.push(targetMeters.a > pv.a ? `${meterPair.a_en} is too low` : `${meterPair.a_en} is too high`);
      }
      if (Math.abs(targetMeters.b - pv.b) >= 15) {
        hintsZh.push(targetMeters.b > pv.b ? `「${meterPair.b_zh}」不够正式` : `「${meterPair.b_zh}」过于正式`);
        hintsEn.push(targetMeters.b > pv.b ? `${meterPair.b_en} is too casual` : `${meterPair.b_en} is too formal`);
      }
      missDiagZh = hintsZh.length ? `（${hintsZh.join('、')}）` : '';
      missDiagEn = hintsEn.length ? ` (${hintsEn.join(', ')})` : '';
    }

    container.querySelectorAll('.channel-btn').forEach((btn) => {
      const idx = Number(btn.dataset.ch);
      btn.classList.toggle('active', testMode ? testPickedIdx === idx : idx === activeIdx);
    });

    const valAEl = container.querySelector('#mixer-val-a');
    const valBEl = container.querySelector('#mixer-val-b');
    if (valAEl) valAEl.textContent = `${valA}%`;
    if (valBEl) valBEl.textContent = `${valB}%`;

    const sA = container.querySelector('#mixer-slider-a');
    const sB = container.querySelector('#mixer-slider-b');
    if (sA && Number(sA.value) !== valA) sA.value = String(valA);
    if (sB && Number(sB.value) !== valB) sB.value = String(valB);

    const outEl = container.querySelector('#mixer-output-slot');
    if (!outEl) return;
    const shownCh = testMode ? targetCh : ch;
    outEl.innerHTML = `
      <div class="dialogue-box">
        ${shownCh.prompt_q_en ? `<p class="dialogue-q">${shownCh.prompt_q_en}</p>` : ''}
        <p class="dialogue-a">
          ${highlightReply(shownCh.reply_en, shownCh.word, showMasked)}
          ${!showMasked ? `<button class="speak-btn" data-mixer-speak="${shownCh.reply_en.replace(/"/g, '&quot;')}" title="${isEnOnly ? 'Speak reply' : '朗读表达'}" style="margin-left:6px;">🔊</button>` : ''}
        </p>
        ${isEnOnly || showMasked ? '' : `<p class="zoom-sentence-zh" style="margin:0;">${shownCh.reply_zh}</p>`}
      </div>

      ${
        testMode
          ? testPickedIdx !== null || testRevealed
            ? `<div class="challenge-feedback ${isCorrect ? 'ok' : 'miss'}">
                 ${
                   isCorrect
                     ? isEnOnly
                       ? `Spot on! "${targetCh.word}" (${targetCh.label_en || ''}) — ${targetTipEn}`
                       : `✓ 拿捏到位！「${targetCh.word}」正是「${targetCh.label_zh || ''}」的理想说法——${targetTipZh}`
                     : testRevealed
                     ? isEnOnly
                       ? `Answer: "${targetCh.word}" (${targetCh.label_en || ''}) — ${targetTipEn}`
                       : `校准答案：「${targetCh.word}」（${targetCh.label_zh || ''}）——${targetTipZh}`
                     : isEnOnly
                     ? `Not quite — "${ch.word}" fits "${ch.label_en || ''}"${missDiagEn}. Try another channel!`
                     : `再调一格：你选的「${ch.word}」偏「${ch.label_zh || ''}」${missDiagZh}，换一个频道再试！`
                 }
               </div>`
            : `<div class="section-sub">${isEnOnly ? 'Pick a channel above to match the target meters and reply.' : '观察上方双仪表盘和对话语境，点击最匹配的表达频道。'}</div>`
          : (isEnOnly ? tipEn : tipZh)
          ? `<div class="zoom-insight" style="border-left-color: var(--others);">${isEnOnly ? tipEn : tipZh}</div>`
          : ''
      }
    `;
    outEl.querySelectorAll('[data-mixer-speak]').forEach((btn) => {
      btn.addEventListener('click', () => speakEnglish(btn.dataset.mixerSpeak, btn));
    });
  }

  function render() {
    const targetPos = testTargetIdx % Math.max(1, channels.length);
    const targetCh = channels[targetPos] || channels[0];
    const isCorrect = testMode && testPickedIdx !== null && testPickedIdx === targetPos;
    const showFull = !testMode || isCorrect || testRevealed;
    const targetMeters = getMeterVals(targetCh);
    const valA = testMode ? targetMeters.a : dialA;
    const valB = testMode ? targetMeters.b : dialB;

    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Context Mixer · Tone & Register' : '语境调音台 · 拖动双滑块或切频道听语气换挡'}</h3>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button class="btn-ghost" id="toggle-mixer-test-btn">
            ${testMode ? (isEnOnly ? '🎛️ Explore Mode' : '🎛️ 返回自由调音') : (isEnOnly ? '🎯 15s Tone Test' : '🎯 15 秒语境盲选')}
          </button>
          <span class="badge badge-Others">${isEnOnly ? (toy.base_intent_en || 'Tone & Register') : (toy.base_intent_zh || '语境切换')}</span>
        </div>
      </div>
      <p class="toy-prompt">${isEnOnly ? toy.prompt_en : toy.prompt_zh}</p>

      ${
        testMode
          ? `<div class="blind-banner" style="background:var(--others-bg); border-color:var(--others);">
               <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                 <strong>${isEnOnly ? `Tone Check (${targetPos + 1}/${channels.length}) — match: ${targetCh.label_en || ''}` : `🎯 语境盲选（${targetPos + 1}/${channels.length}）· 目标场合：「${targetCh.label_zh || ''}」`}</strong>
                 <div style="display:flex; gap:6px; flex-wrap:wrap;">
                   ${testMissCount > 0 && !showFull ? `<button class="btn-ghost" id="reveal-mixer-btn">${isEnOnly ? 'Reveal' : '揭晓答案'}</button>` : ''}
                   <button class="btn-ghost" id="next-mixer-test-btn">${isEnOnly ? 'Next tone' : '换一题'}</button>
                 </div>
               </div>
             </div>`
          : ''
      }

      <div class="mixer-channels">
        ${channels
          .map((c, idx) => {
            const isAct = testMode ? testPickedIdx === idx : idx === activeIdx;
            return `
              <button class="channel-btn ${isAct ? 'active' : ''}" data-ch="${idx}">
                <span class="channel-word">${c.word}</span>
                <span class="channel-label">${testMode ? (isEnOnly ? 'Click to test' : '点击匹配') : (isEnOnly ? c.label_en : c.label_zh)}</span>
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="mixer-console">
        <div class="meter-row">
          <div>
            <div class="meter-label">
              <span>${isEnOnly ? meterPair.a_en : meterPair.a_zh}${!testMode ? (isEnOnly ? ' (drag)' : '（可拖动调音）') : ''}</span>
              <span id="mixer-val-a">${valA}%</span>
            </div>
            ${
              !testMode
                ? `<input type="range" id="mixer-slider-a" class="meter-slider" min="0" max="100" step="5" value="${valA}" style="accent-color:#d97706;" />`
                : `<div class="meter-track"><div class="meter-fill" style="width:${valA}%; background:#d97706;"></div></div>`
            }
          </div>
          <div>
            <div class="meter-label">
              <span>${isEnOnly ? meterPair.b_en : meterPair.b_zh}${!testMode ? (isEnOnly ? ' (drag)' : '（可拖动调音）') : ''}</span>
              <span id="mixer-val-b">${valB}%</span>
            </div>
            ${
              !testMode
                ? `<input type="range" id="mixer-slider-b" class="meter-slider" min="0" max="100" step="5" value="${valB}" style="accent-color:#2563eb;" />`
                : `<div class="meter-track"><div class="meter-fill" style="width:${valB}%; background:#2563eb;"></div></div>`
            }
          </div>
        </div>

        <div id="mixer-output-slot"></div>
      </div>
    `;

    container.querySelector('#toggle-mixer-test-btn')?.addEventListener('click', () => {
      testMode = !testMode;
      testPickedIdx = null;
      testMissCount = 0;
      testRevealed = false;
      render();
    });

    container.querySelector('#reveal-mixer-btn')?.addEventListener('click', () => {
      testRevealed = true;
      render();
    });

    container.querySelector('#next-mixer-test-btn')?.addEventListener('click', () => {
      testPickedIdx = null;
      testMissCount = 0;
      testRevealed = false;
      testTargetIdx = (testTargetIdx + 1) % Math.max(1, channels.length);
      render();
    });

    container.querySelector('#mixer-slider-a')?.addEventListener('input', (e) => {
      dialA = Number(e.target.value);
      const nearest = findNearestChannel(dialA, dialB);
      if (nearest !== activeIdx) {
        activeIdx = nearest;
        onExplore();
        onWord(channels[activeIdx].word);
      }
      updateConsole();
    });

    container.querySelector('#mixer-slider-b')?.addEventListener('input', (e) => {
      dialB = Number(e.target.value);
      const nearest = findNearestChannel(dialA, dialB);
      if (nearest !== activeIdx) {
        activeIdx = nearest;
        onExplore();
        onWord(channels[activeIdx].word);
      }
      updateConsole();
    });

    container.querySelectorAll('.channel-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.ch);
        if (testMode) {
          testPickedIdx = idx;
          onWord(channels[idx].reply_en);
          if (idx === targetPos) {
            testRevealed = true;
            onPass();
          } else {
            testMissCount += 1;
            onMiss();
          }
          render();
        } else {
          activeIdx = idx;
          const mv = getMeterVals(channels[idx]);
          dialA = mv.a;
          dialB = mv.b;
          onExplore();
          onWord(channels[idx].reply_en);
          updateConsole();
        }
      });
    });

    updateConsole();
  }

  render();
}
