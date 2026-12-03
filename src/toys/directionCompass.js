import { speakEnglish } from '../utils.js';

export function renderDirectionCompass(container, cluster, langMode, opts = {}) {
  const toy = cluster.toy;
  const points = toy.points || [];
  const microIndices = points
    .map((p, i) => (p.tier !== 'macro' ? i : -1))
    .filter((i) => i >= 0);

  const defaultIdx = Math.max(
    0,
    points.findIndex((p) => p.tier === 'macro')
  );
  let activeIdx = defaultIdx;
  let puckX = points[activeIdx]?.x ?? 50;
  let puckY = points[activeIdx]?.y ?? 50;
  let dragging = false;

  let blindMode = false;
  let blindPoolIdx = 0;
  let blindRevealed = false;
  let blindMissCount = 0;
  let blindFeedback = null;

  const isEnOnly = langMode === 'en';
  const onWord = typeof opts.onSelectWord === 'function' ? opts.onSelectWord : () => {};
  const onExplore = typeof opts.onExplore === 'function' ? opts.onExplore : () => {};
  const onPass = typeof opts.onPassChallenge === 'function' ? opts.onPassChallenge : () => {};
  const onMiss = typeof opts.onMissChallenge === 'function' ? opts.onMissChallenge : () => {};

  const axisLabel = (raw) => {
    if (!isEnOnly) return raw;
    const parts = String(raw || '').split('·');
    return parts.length > 1 ? parts[parts.length - 1].trim() : raw;
  };

  function findNearest(x, y) {
    let bestIdx = 0;
    let bestDist = Infinity;
    points.forEach((p, idx) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  function getTargetIdx() {
    if (microIndices.length === 0) return 0;
    return microIndices[blindPoolIdx % microIndices.length];
  }

  function renderReadout() {
    const readout = container.querySelector('#compass-readout');
    if (!readout) return;

    if (blindMode) {
      const target = points[getTargetIdx()];
      const blankSentence = toy.template_en.replace('{verb}', '<mark>____</mark>');
      const targetZh = toy.template_zh.replace('{zh_verb}', `<strong>${target.zh_verb}</strong>`);

      readout.innerHTML = `
        <div class="blind-banner">
          <div style="font-weight:700; margin-bottom:4px;">
            ${isEnOnly ? `Blind Test (${(blindPoolIdx % Math.max(1, microIndices.length)) + 1}/${microIndices.length})` : `🎯 15 秒盲测找词（${(blindPoolIdx % Math.max(1, microIndices.length)) + 1}/${microIndices.length}）`}
          </div>
          <p class="zoom-sentence-en" style="margin:6px 0 4px;">${blankSentence}</p>
          ${isEnOnly ? '' : `<p class="zoom-sentence-zh" style="margin:0 0 6px;">目标语境：${targetZh}</p>`}
          <div class="section-sub">${isEnOnly ? `Hint: ${target.note_en}` : `提示：${target.note_zh}`}</div>
        </div>

        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <button class="btn-primary" id="lock-blind-btn">
            ${isEnOnly ? 'Lock In Position' : '锁定当前位置'}
          </button>
          ${
            blindMissCount > 0 && !blindRevealed
              ? `<button class="btn-ghost" id="reveal-blind-btn">${isEnOnly ? 'Reveal Answer' : '实在卡住 · 揭晓答案'}</button>`
              : ''
          }
          <button class="btn-ghost" id="next-blind-btn">
            ${isEnOnly ? 'Next Prompt' : '换一题'}
          </button>
        </div>

        ${
          blindFeedback
            ? `<div class="challenge-feedback ${blindFeedback.ok ? 'ok' : 'miss'}" style="margin-top:12px;">
                 ${blindFeedback.text}
                 ${blindRevealed ? `<div style="margin-top:6px; color:var(--ink); font-weight:500;">${toy.template_en.replace('{verb}', `<mark>${target.past || target.word}</mark>`)} <button class="speak-btn" data-compass-speak="${toy.template_en.replace('{verb}', target.past || target.word).replace(/"/g, '&quot;')}" style="margin-left:4px;">🔊</button></div>` : ''}
               </div>`
            : `<div class="section-sub" style="margin-top:12px;">${isEnOnly ? 'Drag the puck to the ? dot matching the prompt, then click Lock In.' : '把圆点拖到符合该语气的「?」位置上，点击锁定检验直觉。'}</div>`
        }
      `;

      readout.querySelectorAll('[data-compass-speak]').forEach((btn) => {
        btn.addEventListener('click', () => speakEnglish(btn.dataset.compassSpeak, btn));
      });

      readout.querySelector('#lock-blind-btn')?.addEventListener('click', () => {
        const targetIdx = getTargetIdx();
        const t = points[targetIdx];
        const c = points[activeIdx];
        const ok = activeIdx === targetIdx;
        if (ok) {
          blindRevealed = true;
          onPass();
          onWord(t.word);
          blindFeedback = {
            ok: true,
            text: isEnOnly
              ? `Spot on! "${t.word}" fits that exact spot.`
              : `精准命中！就是「${t.word}」——位置和语气完全吻合！`,
          };
        } else {
          blindMissCount += 1;
          onMiss();
          const dx = t.x - c.x;
          const dy = t.y - c.y;
          const axisHintsZh = [];
          const axisHintsEn = [];
          if (Math.abs(dx) >= 12) {
            const dirZh = dx > 0 ? axisLabel(toy.axes.x_high_zh) : axisLabel(toy.axes.x_low_zh);
            axisHintsZh.push(`横轴往「${dirZh}」方向收一收`);
            axisHintsEn.push(`shift horizontally toward "${dirZh}"`);
          }
          if (Math.abs(dy) >= 12) {
            const dirZh = dy > 0 ? axisLabel(toy.axes.y_high_zh) : axisLabel(toy.axes.y_low_zh);
            axisHintsZh.push(`纵轴往「${dirZh}」方向调一调`);
            axisHintsEn.push(`shift vertically toward "${dirZh}"`);
          }
          const diagZh = axisHintsZh.length ? axisHintsZh.join('，') : '离目标很近了，换隔壁那个点试试';
          const diagEn = axisHintsEn.length ? axisHintsEn.join(' and ') : 'very close — try an adjacent dot';
          blindFeedback = {
            ok: false,
            text: isEnOnly
              ? `That spot is "${c.word}" (${c.note_en}). Keep adjusting: ${diagEn}, then lock in again!`
              : `这个点是「${c.word}」（${c.note_zh}）。还没命中——${diagZh}，再拖一次试试！`,
          };
        }
        renderFull();
      });

      readout.querySelector('#reveal-blind-btn')?.addEventListener('click', () => {
        const targetIdx = getTargetIdx();
        const t = points[targetIdx];
        activeIdx = targetIdx;
        puckX = t.x;
        puckY = t.y;
        blindRevealed = true;
        blindFeedback = {
          ok: false,
          text: isEnOnly
            ? `Answer: "${t.word}" — ${t.note_en}`
            : `校准答案：「${t.word}」——${t.note_zh}`,
        };
        renderFull();
      });

      readout.querySelector('#next-blind-btn')?.addEventListener('click', () => {
        blindPoolIdx += 1;
        blindRevealed = false;
        blindMissCount = 0;
        blindFeedback = null;
        renderFull();
      });
      return;
    }

    const p = points[activeIdx];
    const sentenceEn = toy.template_en.replace('{verb}', `<mark>${p.past || p.word}</mark>`);
    const rawSentenceEn = toy.template_en.replace('{verb}', p.past || p.word);
    const sentenceZh = toy.template_zh.replace('{zh_verb}', `<strong>${p.zh_verb}</strong>`);

    readout.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="zoom-word" style="margin:0;">${p.word}</span>
          <button class="speak-btn" data-compass-speak="${p.word.replace(/"/g, '&quot;')}" title="${isEnOnly ? 'Speak word' : '朗读单词'}">🔊</button>
        </div>
        <span class="badge ${p.tier === 'macro' ? 'badge-macro' : 'badge-SD'}">
          ${p.tier === 'macro' ? (isEnOnly ? 'Macro Origin' : '原点大词') : (isEnOnly ? 'Micro Direction' : '精准小词')}
        </span>
      </div>
      <p class="zoom-sentence-en" style="margin-top:12px;">
        ${sentenceEn}
        <button class="speak-btn" data-compass-speak="${rawSentenceEn.replace(/"/g, '&quot;')}" title="${isEnOnly ? 'Speak sentence' : '朗读例句'}" style="margin-left:6px;">🔊</button>
      </p>
      ${isEnOnly ? '' : `<p class="zoom-sentence-zh">${sentenceZh}</p>`}
      <div class="zoom-insight" style="border-left-color: var(--sd);">
        ${isEnOnly ? p.note_en : p.note_zh}
      </div>
      <div class="section-sub" style="margin-top:12px;">
        ${isEnOnly ? 'Tip: Drag anywhere on the pad, click dots, or press ←/→.' : '提示：在左侧平面任意拖动、点击词点，或按 ←/→ 方向键切换。'}
      </div>
    `;
    readout.querySelectorAll('[data-compass-speak]').forEach((btn) => {
      btn.addEventListener('click', () => speakEnglish(btn.dataset.compassSpeak, btn));
    });
  }

  function updateVisuals(triggerSpeak = false) {
    const puck = container.querySelector('#compass-puck');
    if (puck) {
      puck.style.left = `${puckX}%`;
      puck.style.top = `${100 - puckY}%`;
    }
    container.querySelectorAll('.compass-dot').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.idx) === activeIdx);
    });
    if (triggerSpeak && !blindMode) {
      onExplore();
      onWord(points[activeIdx].word);
    }
    renderReadout();
  }

  function renderFull() {
    container.innerHTML = `
      <div class="toy-panel-head">
        <h3 class="toy-panel-title">${isEnOnly ? '2D Semantic Compass' : '语义方向罗盘 · 2D 平面找词'}</h3>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button class="btn-ghost" id="toggle-blind-btn">
            ${blindMode ? (isEnOnly ? '🧭 Explore Mode' : '🧭 返回自由探索') : (isEnOnly ? '🎯 15s Blind Test' : '🎯 15 秒盲测挑战')}
          </button>
          <span class="badge badge-SD">${isEnOnly ? 'Drag to explore' : '拖拽探索微差'}</span>
        </div>
      </div>
      <p class="toy-prompt">${isEnOnly ? toy.prompt_en : toy.prompt_zh}</p>

      <div class="compass-layout">
        <div class="compass-pad-wrap">
          <span class="compass-axis-label axis-top">${axisLabel(toy.axes.y_high_zh)}</span>
          <span class="compass-axis-label axis-bottom">${axisLabel(toy.axes.y_low_zh)}</span>
          <span class="compass-axis-label axis-left">${axisLabel(toy.axes.x_low_zh)}</span>
          <span class="compass-axis-label axis-right">${axisLabel(toy.axes.x_high_zh)}</span>
          <div class="compass-pad" id="compass-pad">
            <div class="compass-puck" id="compass-puck"></div>
            ${points
              .map(
                (p, idx) => `
              <button
                class="compass-dot ${p.tier === 'macro' ? 'macro' : ''} ${blindMode && !blindRevealed ? 'blind' : ''} ${idx === activeIdx ? 'active' : ''}"
                data-idx="${idx}"
                style="left:${p.x}%; top:${100 - p.y}%;"
              >${blindMode && !blindRevealed ? '?' : p.word}</button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="compass-readout" id="compass-readout"></div>
      </div>
    `;

    container.querySelector('#toggle-blind-btn')?.addEventListener('click', () => {
      blindMode = !blindMode;
      blindRevealed = false;
      blindMissCount = 0;
      blindFeedback = null;
      renderFull();
    });

    const pad = container.querySelector('#compass-pad');

    function moveFromEvent(e) {
      const rect = pad.getBoundingClientRect();
      const x = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(4, Math.min(96, 100 - ((e.clientY - rect.top) / rect.height) * 100));
      const prevIdx = activeIdx;
      puckX = x;
      puckY = y;
      activeIdx = findNearest(x, y);
      updateVisuals(activeIdx !== prevIdx);
    }

    pad.addEventListener('pointerdown', (e) => {
      if (e.target.classList.contains('compass-dot')) {
        const idx = Number(e.target.dataset.idx);
        const changed = idx !== activeIdx;
        activeIdx = idx;
        puckX = points[idx].x;
        puckY = points[idx].y;
        updateVisuals(changed);
        return;
      }
      dragging = true;
      pad.setPointerCapture(e.pointerId);
      moveFromEvent(e);
    });

    pad.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      moveFromEvent(e);
    });

    pad.addEventListener('pointerup', () => {
      dragging = false;
    });

    updateVisuals(false);
  }

  renderFull();
}
