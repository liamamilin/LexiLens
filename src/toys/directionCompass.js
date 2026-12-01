export function renderDirectionCompass(container, cluster, langMode) {
  const toy = cluster.toy;
  const points = toy.points || [];
  const defaultIdx = Math.max(
    0,
    points.findIndex((p) => p.tier === 'macro')
  );
  let activeIdx = defaultIdx;
  let puckX = points[activeIdx]?.x ?? 50;
  let puckY = points[activeIdx]?.y ?? 50;
  let dragging = false;

  const isEnOnly = langMode === 'en';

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

  function renderReadout() {
    const p = points[activeIdx];
    const sentenceEn = toy.template_en.replace('{verb}', `<mark>${p.past || p.word}</mark>`);
    const sentenceZh = toy.template_zh.replace('{zh_verb}', `<strong>${p.zh_verb}</strong>`);

    const readout = container.querySelector('#compass-readout');
    if (!readout) return;
    readout.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
        <span class="zoom-word" style="margin:0;">${p.word}</span>
        <span class="badge ${p.tier === 'macro' ? 'badge-macro' : 'badge-SD'}">
          ${p.tier === 'macro' ? (isEnOnly ? 'Macro Origin' : '原点大词') : (isEnOnly ? 'Micro Direction' : '精准小词')}
        </span>
      </div>
      <p class="zoom-sentence-en" style="margin-top:12px;">${sentenceEn}</p>
      ${isEnOnly ? '' : `<p class="zoom-sentence-zh">${sentenceZh}</p>`}
      <div class="zoom-insight" style="border-left-color: var(--sd);">
        ${isEnOnly ? p.note_en : p.note_zh}
      </div>
      <div class="section-sub" style="margin-top:12px;">
        ${isEnOnly ? 'Tip: Drag anywhere on the pad or click any word dot.' : '提示：在左侧平面任意拖动，或直接点击词点，感受位置与语气的对应关系。'}
      </div>
    `;
  }

  function updateVisuals() {
    const puck = container.querySelector('#compass-puck');
    if (puck) {
      puck.style.left = `${puckX}%`;
      puck.style.top = `${100 - puckY}%`;
    }
    container.querySelectorAll('.compass-dot').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.idx) === activeIdx);
    });
    renderReadout();
  }

  const axisLabel = (raw) => {
    if (!isEnOnly) return raw;
    const parts = String(raw || '').split('·');
    return parts.length > 1 ? parts[parts.length - 1].trim() : raw;
  };

  container.innerHTML = `
    <div class="toy-panel-head">
      <h3 class="toy-panel-title">${isEnOnly ? '2D Semantic Compass' : '语义方向罗盘 · 2D 平面找词'}</h3>
      <span class="badge badge-SD">${isEnOnly ? 'Drag to explore' : '拖拽探索微差'}</span>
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
              class="compass-dot ${p.tier === 'macro' ? 'macro' : ''} ${idx === activeIdx ? 'active' : ''}"
              data-idx="${idx}"
              style="left:${p.x}%; top:${100 - p.y}%;"
            >${p.word}</button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="compass-readout" id="compass-readout"></div>
    </div>
  `;

  const pad = container.querySelector('#compass-pad');

  function moveFromEvent(e) {
    const rect = pad.getBoundingClientRect();
    const x = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(4, Math.min(96, 100 - ((e.clientY - rect.top) / rect.height) * 100));
    puckX = x;
    puckY = y;
    activeIdx = findNearest(x, y);
    updateVisuals();
  }

  pad.addEventListener('pointerdown', (e) => {
    if (e.target.classList.contains('compass-dot')) {
      const idx = Number(e.target.dataset.idx);
      activeIdx = idx;
      puckX = points[idx].x;
      puckY = points[idx].y;
      updateVisuals();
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

  updateVisuals();
}
