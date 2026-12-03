import { speakEnglish } from '../utils.js';

export function renderZoomLens(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const steps = toy.steps || [];
  let activeIdx = Math.min(1, steps.length - 1);
  let challengeIdx = 0;
  let challengeFeedback = null;
  let missCount = 0;
  let revealed = false;

  const isEnOnly = langMode === 'en';
  const onWord = typeof opts.onSelectWord === 'function' ? opts.onSelectWord : () => {};
  const onExplore = typeof opts.onExplore === 'function' ? opts.onExplore : () => {};
  const onPass = typeof opts.onPassChallenge === 'function' ? opts.onPassChallenge : () => {};
  const onMiss = typeof opts.onMissChallenge === 'function' ? opts.onMissChallenge : () => {};

  function highlightWord(sentence, word) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(${escaped})`, 'i');
    return sentence.replace(re, '<mark>$1</mark>');
  }

  function renderStageAndChallenge() {
    const step = steps[activeIdx];
    const scale = 0.84 + activeIdx * 0.1;
    const ringColor =
      step.naturalness === 'overkill'
        ? '#d97706'
        : step.naturalness === 'sharp'
        ? '#059669'
        : '#2563eb';

    const stageEl = container.querySelector('#zoom-stage');
    if (stageEl) {
      stageEl.innerHTML = `
        <div class="lens-visual">
          <div class="lens-ring" style="transform: scale(${scale}); border-color: ${ringColor};">
            <span class="lens-zoom-label" style="color: ${ringColor};">${step.zoom}</span>
            <span class="lens-tier-label">${step.tier.toUpperCase()}</span>
          </div>
        </div>
        <div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <div class="zoom-word">${step.word}</div>
            <button class="speak-btn" data-toy-speak="${step.word.replace(/"/g, '&quot;')}" title="${isEnOnly ? 'Speak word' : '朗读单词'}">🔊</button>
          </div>
          <div class="section-sub">${isEnOnly ? step.scene_en : `${step.zh} · 适用：${step.scene_zh}`}</div>
          <p class="zoom-sentence-en">
            ${highlightWord(step.sentence_en, step.word)}
            <button class="speak-btn" data-toy-speak="${step.sentence_en.replace(/"/g, '&quot;')}" title="${isEnOnly ? 'Speak sentence' : '朗读例句'}" style="margin-left:6px;">🔊</button>
          </p>
          ${isEnOnly ? '' : `<p class="zoom-sentence-zh">${step.sentence_zh}</p>`}
          <div class="zoom-insight" style="border-left-color: ${ringColor};">
            ${isEnOnly ? step.insight_en : step.insight_zh}
          </div>
        </div>
      `;
      stageEl.querySelectorAll('[data-toy-speak]').forEach((btn) => {
        btn.addEventListener('click', () => speakEnglish(btn.dataset.toySpeak, btn));
      });
    }

    container.querySelectorAll('.zoom-stop-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.step) === activeIdx);
    });

    const slider = container.querySelector('#zoom-slider-input');
    if (slider && Number(slider.value) !== activeIdx) {
      slider.value = String(activeIdx);
    }

    const challengeMount = container.querySelector('#zoom-challenge-mount');
    const challenge = toy.challenges && toy.challenges[challengeIdx];
    const targetStep = challenge ? steps.find((s) => s.level === challenge.target_level) : null;
    if (challengeMount) {
      if (!challenge) {
        challengeMount.innerHTML = '';
        return;
      }
      challengeMount.innerHTML = `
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
              missCount > 0 && !revealed && (!challengeFeedback || !challengeFeedback.ok) && targetStep
                ? `<button class="btn-ghost" id="reveal-zoom-btn">${isEnOnly ? 'Reveal Answer' : '实在卡住 · 揭晓答案'}</button>`
                : ''
            }
            ${
              challengeFeedback
                ? `<span class="challenge-feedback ${challengeFeedback.ok ? 'ok' : 'miss'}">${challengeFeedback.text}</span>`
                : ''
            }
          </div>
        </div>
      `;

      challengeMount.querySelector('#check-zoom-btn')?.addEventListener('click', () => {
        const cur = steps[activeIdx];
        const isCorrect = cur.level === challenge.target_level;
        if (isCorrect) {
          revealed = true;
          onPass();
          challengeFeedback = {
            ok: true,
            text: isEnOnly ? challenge.feedback_ok_en : challenge.feedback_ok_zh,
          };
        } else {
          missCount += 1;
          onMiss();
          const dirHintZh = cur.level < challenge.target_level
            ? `「${cur.word}」焦距偏宽了，往右推近一点再试！`
            : `「${cur.word}」焦距偏窄/过细了，往左拉宽一点再试！`;
          const dirHintEn = cur.level < challenge.target_level
            ? `"${cur.word}" is too broad — zoom in to the right and try again.`
            : `"${cur.word}" is too narrow — zoom out to the left and try again.`;
          const baseMissZh = challenge.feedback_miss_zh || '';
          const baseMissEn = challenge.feedback_miss_en || '';
          challengeFeedback = {
            ok: false,
            text: isEnOnly
              ? `${dirHintEn}${baseMissEn ? ` (${baseMissEn})` : ''}`
              : `${dirHintZh}${baseMissZh ? `（提示：${baseMissZh}）` : ''}`,
          };
        }
        renderStageAndChallenge();
      });

      challengeMount.querySelector('#reveal-zoom-btn')?.addEventListener('click', () => {
        if (!targetStep) return;
        revealed = true;
        const tIdx = steps.findIndex((s) => s.level === challenge.target_level);
        if (tIdx >= 0) activeIdx = tIdx;
        challengeFeedback = {
          ok: false,
          text: isEnOnly
            ? `Target: "${targetStep.word}" — ${challenge.feedback_ok_en || targetStep.insight_en}`
            : `校准答案：「${targetStep.word}」——${challenge.feedback_ok_zh || targetStep.insight_zh}`,
        };
        renderStageAndChallenge();
      });

      challengeMount.querySelector('#next-challenge-btn')?.addEventListener('click', () => {
        challengeIdx = (challengeIdx + 1) % toy.challenges.length;
        challengeFeedback = null;
        missCount = 0;
        revealed = false;
        renderStageAndChallenge();
      });
    }
  }

  function renderShell() {
    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? 'Zoom Lens · Macro ↔ Micro' : '语义缩放镜 · 玩懂大词 ↔ 小词'}</h3>
        <span class="badge badge-RU">${isEnOnly ? '2-min interactive toy' : '2 分钟交互原型'}</span>
      </div>
      <p class="toy-prompt">${isEnOnly ? toy.prompt_en : toy.prompt_zh}</p>

      <div class="zoom-stage" id="zoom-stage"></div>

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

      <div id="zoom-challenge-mount"></div>
    `;

    const slider = container.querySelector('#zoom-slider-input');
    if (slider) {
      slider.addEventListener('input', (e) => {
        activeIdx = Number(e.target.value);
        challengeFeedback = null;
        onExplore();
        onWord(steps[activeIdx].word);
        renderStageAndChallenge();
      });
    }

    container.querySelectorAll('.zoom-stop-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeIdx = Number(btn.dataset.step);
        challengeFeedback = null;
        onExplore();
        onWord(steps[activeIdx].word);
        renderStageAndChallenge();
      });
    });

    renderStageAndChallenge();
  }

  renderShell();
}
