export function renderContextMixer(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const channels = toy.channels || [];
  let activeIdx = 0;

  const isEnOnly = langMode === 'en';
  const onWord = typeof opts.onSelectWord === 'function' ? opts.onSelectWord : () => {};
  const meters = toy.meters || {
    a_zh: '语气温度 Warmth',
    a_en: 'Warmth',
    b_zh: '正式程度 Formality',
    b_en: 'Formality',
  };

  function highlightReply(reply, word) {
    const clean = word.replace(/[!?.,]+$/, '');
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escaped})`, 'i');
    return reply.replace(re, '<mark>$1</mark>');
  }

  function render() {
    const ch = channels[activeIdx];
    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Context Mixer · Tone & Register' : '语境调音台 · 切换场合听语气换挡'}</h3>
        <span class="badge badge-Others">${isEnOnly ? toy.base_intent_en : toy.base_intent_zh}</span>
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
              <span>${isEnOnly ? meters.a_en : meters.a_zh}</span>
              <span>${ch.warmth}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" style="width:${ch.warmth}%; background:#d97706;"></div>
            </div>
          </div>
          <div>
            <div class="meter-label">
              <span>${isEnOnly ? meters.b_en : meters.b_zh}</span>
              <span>${ch.formality}%</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" style="width:${ch.formality}%; background:#2563eb;"></div>
            </div>
          </div>
        </div>

        <div class="dialogue-box">
          <p class="dialogue-q">${ch.prompt_q_en}</p>
          <p class="dialogue-a">${highlightReply(ch.reply_en, ch.word)}</p>
          ${isEnOnly ? '' : `<p class="zoom-sentence-zh" style="margin:0;">${ch.reply_zh}</p>`}
        </div>

        <div class="zoom-insight" style="border-left-color: var(--others);">
          ${isEnOnly ? ch.tip_en : ch.tip_zh}
        </div>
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
