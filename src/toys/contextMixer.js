export function renderContextMixer(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const channels = toy.channels || [];
  let activeIdx = 0;
  let testMode = false;
  let testTargetIdx = 0;
  let testPickedIdx = null;

  const isEnOnly = langMode === 'en';
  const onWord = typeof opts.onSelectWord === 'function' ? opts.onSelectWord : () => {};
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

  function highlightReply(reply, word, mask = false) {
    const clean = word.replace(/[!?.,]+$/, '');
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escaped})`, 'i');
    if (mask) {
      return re.test(reply) ? reply.replace(re, '<mark>____</mark>') : `<mark>____</mark> · ${reply}`;
    }
    return reply.replace(re, '<mark>$1</mark>');
  }

  function render() {
    const targetCh = channels[testTargetIdx % Math.max(1, channels.length)] || channels[0];
    const displayCh = testMode ? (testPickedIdx !== null ? channels[testPickedIdx] : targetCh) : channels[activeIdx];
    const ch = displayCh;

    const meterSource = testMode ? targetCh : ch;
    const valA = meterPair.a_id && meterSource.meters && Number.isFinite(meterSource.meters[meterPair.a_id])
      ? meterSource.meters[meterPair.a_id]
      : (Number.isFinite(meterSource.warmth) ? meterSource.warmth : 75);
    const valB = meterPair.b_id && meterSource.meters && Number.isFinite(meterSource.meters[meterPair.b_id])
      ? meterSource.meters[meterPair.b_id]
      : (Number.isFinite(meterSource.formality) ? meterSource.formality : 70);

    const tipEn = ch.tip_en || ch.note_en || (ch.register ? ch.register.split('·')[0].trim() : '');
    const tipZh = ch.tip_zh || ch.note_zh || '';
    const targetTipEn = targetCh.tip_en || targetCh.note_en || '';
    const targetTipZh = targetCh.tip_zh || targetCh.note_zh || '';
    const showMasked = testMode && testPickedIdx === null;
    const isCorrect = testMode && testPickedIdx !== null && testPickedIdx === (testTargetIdx % channels.length);

    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Context Mixer · Tone & Register' : '语境调音台 · 切换场合听语气换挡'}</h3>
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
                 <strong>${isEnOnly ? `Match the tone: ${targetCh.label_en || ''}` : `🎯 目标场合：「${targetCh.label_zh || ''}」——选出最贴合下方温度与正式度的表达：`}</strong>
                 <button class="btn-ghost" id="next-mixer-test-btn">${isEnOnly ? 'Next tone' : '换一题'}</button>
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
              <span>${isEnOnly ? meterPair.a_en : meterPair.a_zh}</span>
              <span>${valA}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" style="width:${valA}%; background:#d97706;"></div>
            </div>
          </div>
          <div>
            <div class="meter-label">
              <span>${isEnOnly ? meterPair.b_en : meterPair.b_zh}</span>
              <span>${valB}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" style="width:${valB}%; background:#2563eb;"></div>
            </div>
          </div>
        </div>

        <div class="dialogue-box">
          ${targetCh.prompt_q_en ? `<p class="dialogue-q">${targetCh.prompt_q_en}</p>` : ''}
          <p class="dialogue-a">${highlightReply(targetCh.reply_en, targetCh.word, showMasked)}</p>
          ${isEnOnly || showMasked ? '' : `<p class="zoom-sentence-zh" style="margin:0;">${targetCh.reply_zh}</p>`}
        </div>

        ${
          testMode
            ? testPickedIdx !== null
              ? `<div class="challenge-feedback ${isCorrect ? 'ok' : 'miss'}">
                   ${
                     isCorrect
                       ? isEnOnly
                         ? `Spot on! "${targetCh.word}" (${targetCh.label_en || ''}) — ${targetTipEn}`
                         : `✓ 拿捏到位！「${targetCh.word}」正是「${targetCh.label_zh || ''}」的理想说法——${targetTipZh}`
                       : isEnOnly
                       ? `Not quite — "${ch.word}" fits "${ch.label_en || ''}". Here you want "${targetCh.word}": ${targetTipEn}`
                       : `再调一格：你选的「${ch.word}」更偏「${ch.label_zh || ''}」；这里匹配「${targetCh.label_zh || ''}」的是「${targetCh.word}」——${targetTipZh}`
                   }
                 </div>`
              : `<div class="section-sub">${isEnOnly ? 'Pick a channel above to match the target meters and reply.' : '观察上方双仪表盘和对话语境，点击最匹配的表达频道。'}</div>`
            : (isEnOnly ? tipEn : tipZh)
            ? `<div class="zoom-insight" style="border-left-color: var(--others);">${isEnOnly ? tipEn : tipZh}</div>`
            : ''
        }
      </div>
    `;

    container.querySelector('#toggle-mixer-test-btn')?.addEventListener('click', () => {
      testMode = !testMode;
      testPickedIdx = null;
      render();
    });

    container.querySelector('#next-mixer-test-btn')?.addEventListener('click', () => {
      testPickedIdx = null;
      testTargetIdx = (testTargetIdx + 1) % Math.max(1, channels.length);
      render();
    });

    container.querySelectorAll('.channel-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.ch);
        if (testMode) {
          testPickedIdx = idx;
          onWord(channels[idx].reply_en);
        } else {
          activeIdx = idx;
          onWord(channels[idx].reply_en);
        }
        render();
      });
    });
  }

  render();
}
