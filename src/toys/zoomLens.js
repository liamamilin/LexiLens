export function renderZoomLens(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const steps = toy.steps || [];
  let activeIdx = Math.min(1, steps.length - 1);
  let challengeIdx = 0;
  let challengeFeedback = null;

  const isEnOnly = langMode === 'en';
  const onWord = typeof opts.onSelectWord === 'function' ? opts.onSelectWord : () => {};

  function highlightWord(sentence, word) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escaped})`, 'i');
    return sentence.replace(re, '<mark>$1</mark>');
  }

  function render() {
    const step = steps[activeIdx];
    const scale = 0.84 + activeIdx * 0.1;
    const ringColor =
      step.naturalness === 'overkill'
        ? '#d97706'
        : step.naturalness === 'sharp'
        ? '#059669'
        : '#2563eb';

    const challenge = toy.challenges && toy.challenges[challengeIdx];

    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Zoom Lens · Macro ↔ Micro' : '语义缩放镜 · 玩懂大词 ↔ 小词'}</h3>
        <span class="badge badge-RU">${isEnOnly ? '2-min interactive toy' : '2 分钟交互原型'}</span>
      </div>
      <p class="toy-prompt">${isEnOnly ? toy.prompt_en : toy.prompt_zh}</p>

      <div class="zoom-stage">
        <div class="lens-visual">
          <div class="lens-ring" style="transform: scale(${scale}); border-color: ${ringColor};">
            <span class="lens-zoom-label" style="color: ${ringColor};">${step.zoom}</span>
            <span class="lens-tier-label">${step.tier.toUpperCase()}</span>
          </div>
        </div>
        <div>
          <div class="zoom-word">${step.word}</div>
          <div class="section-sub">${isEnOnly ? step.scene_en : `${step.zh} · 适用：${step.scene_zh}`}</div>
          <p class="zoom-sentence-en">${highlightWord(step.sentence_en, step.word)}</p>
          ${isEnOnly ? '' : `<p class="zoom-sentence-zh">${step.sentence_zh}</p>`}
          <div class="zoom-insight" style="border-left-color: ${ringColor};">
            ${isEnOnly ? step.insight_en : step.insight_zh}
          </div>
        </div>
      </div>

      <div class="zoom-controls">
        <input
          type="range"
          min="0"
          max="${steps.length - 1}"
          step="1"
          value="${activeIdx}"
          class="zoom-slider"
          id="zoom-slider-input"
          aria-label="语义缩放焦距"
        />
        <div class="zoom-stops">
          ${steps
            .map(
              (s, idx) => `
            <button class="zoom-stop-btn ${idx === activeIdx ? 'active' : ''}" data-step="${idx}">
              <span class="zoom-stop-word">${s.word}</span>
              <span class="zoom-stop-meta">${s.zoom}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>

      ${
        challenge
          ? `
        <div class="challenge-box">
          <div class="challenge-head">
            <span>${isEnOnly ? `Quick Check (${challengeIdx + 1}/${toy.challenges.length})` : `15 秒直觉检验（${challengeIdx + 1}/${toy.challenges.length}）`}</span>
            ${
              toy.challenges.length > 1
                ? `<button class="btn-ghost" id="next-challenge-btn">${isEnOnly ? 'Next scenario' : '换一题'}</button>`
                : ''
            }
          </div>
          <div>${isEnOnly ? challenge.scenario_en : challenge.scenario_zh}</div>
          <div class="challenge-actions">
            <button class="btn-primary" id="check-zoom-btn">
              ${isEnOnly ? `Lock in "${step.word}"` : `就用当前焦距「${step.word}」`}
            </button>
            ${
              challengeFeedback
                ? `<span class="challenge-feedback ${challengeFeedback.ok ? 'ok' : 'miss'}">${challengeFeedback.text}</span>`
                : ''
            }
          </div>
        </div>
      `
          : ''
      }
    `;

    const slider = container.querySelector('#zoom-slider-input');
    if (slider) {
      slider.addEventListener('input', (e) => {
        activeIdx = Number(e.target.value);
        challengeFeedback = null;
        onWord(steps[activeIdx].word);
        render();
      });
    }

    container.querySelectorAll('.zoom-stop-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeIdx = Number(btn.dataset.step);
        challengeFeedback = null;
        onWord(steps[activeIdx].word);
        render();
      });
    });

    const checkBtn = container.querySelector('#check-zoom-btn');
    if (checkBtn && challenge) {
      checkBtn.addEventListener('click', () => {
        const isCorrect = steps[activeIdx].level === challenge.target_level;
        challengeFeedback = {
          ok: isCorrect,
          text: isCorrect
            ? isEnOnly
              ? challenge.feedback_ok_en
              : challenge.feedback_ok_zh
            : isEnOnly
            ? challenge.feedback_miss_en || 'Close — try adjusting the lens for a better fit.'
            : challenge.feedback_miss_zh,
        };
        render();
      });
    }

    const nextBtn = container.querySelector('#next-challenge-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        challengeIdx = (challengeIdx + 1) % toy.challenges.length;
        challengeFeedback = null;
        render();
      });
    }
  }

  render();
}
