export function renderContextMixer(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const channels = toy.channels || [];
  let activeIdx = 0;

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

  function highlightReply(reply, word) {
    const clean = word.replace(/[!?.,]+$/, '');
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escaped})`, 'i');
    return reply.replace(re, '<mark>$1</mark>');
  }

  function render() {
    const ch = channels[activeIdx];
    const valA = meterPair.a_id && ch.meters && Number.isFinite(ch.meters[meterPair.a_id])
      ? ch.meters[meterPair.a_id]
      : (Number.isFinite(ch.warmth) ? ch.warmth : 75);
    const valB = meterPair.b_id && ch.meters && Number.isFinite(ch.meters[meterPair.b_id])
      ? ch.meters[meterPair.b_id]
      : (Number.isFinite(ch.formality) ? ch.formality : 70);
    const tipEn = ch.tip_en || ch.note_en || (ch.register ? ch.register.split('·')[0].trim() : '');
    const tipZh = ch.tip_zh || ch.note_zh || '';

    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Context Mixer · Tone & Register' : '语境调音台 · 切换场合听语气换挡'}</h3>
        <span class="badge badge-Others">${isEnOnly ? (toy.base_intent_en || 'Tone & Register') : (toy.base_intent_zh || '语境切换')}</span>
      </div>
      <p class="toy-prompt">${isEnOnly ? toy.prompt_en : toy.prompt_zh}</p>

      <div class="mixer-channels">
        ${channels
          .map(
            (c, idx) => `
          <button class="channel-btn ${idx === activeIdx ? 'active' : ''}" data-ch="${idx}">
            <span class="channel-word">${c.word}</span>
            <span class="channel-label">${isEnOnly ? c.label_en : c.label_zh}</span>
          </button>
        `
          )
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
          ${ch.prompt_q_en ? `<p class="dialogue-q">${ch.prompt_q_en}</p>` : ''}
          <p class="dialogue-a">${highlightReply(ch.reply_en, ch.word)}</p>
          ${isEnOnly ? '' : `<p class="zoom-sentence-zh" style="margin:0;">${ch.reply_zh}</p>`}
        </div>

        ${
          (isEnOnly ? tipEn : tipZh)
            ? `<div class="zoom-insight" style="border-left-color: var(--others);">${isEnOnly ? tipEn : tipZh}</div>`
            : ''
        }
      </div>
    `;

    container.querySelectorAll('.channel-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeIdx = Number(btn.dataset.ch);
        onWord(channels[activeIdx].reply_en);
        render();
      });
    });
  }

  render();
}
