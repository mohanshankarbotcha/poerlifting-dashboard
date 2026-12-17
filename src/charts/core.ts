import type { DashboardData } from '../utils/powerlifting';
import {
  REDUCED_MOTION,
  TooltipController,
  el,
  fmt,
  renderFigureCaption,
  scaleLinear,
  svg,
} from '../utils/dom';

const PALETTE = ['var(--violet)', 'var(--vermilion)', 'var(--magenta)', 'var(--ink)', 'var(--neutral-data)'];

export function renderMatrix(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const host = document.getElementById('chart01') as HTMLElement;
  let mode: 'all' | 'athlete' | 'category' | 'week' = 'all';
  let highlightAthlete: string | null = null;
  const total = data.heroMatrix.total;

  const svgEl = svg('svg', {
    class: 'matrix-svg',
    role: 'group',
    'aria-labelledby': 'matrixTitle matrixDesc',
  });
  svgEl.appendChild(svg('title', { id: 'matrixTitle', text: `Unit matrix chart, ${total} working sets, one square per set` }));
  svgEl.appendChild(svg('desc', { id: 'matrixDesc', text: `Interactive unit matrix chart of ${total} working sets across ${data.summary.activeDays} training days, switchable by athlete, category, and week.` }));

  const labelsLayer = svg('g', { class: 'matrix-labels' });
  const squaresLayer = svg('g', { class: 'matrix-squares' });
  const hitLayer = svg('g', { class: 'matrix-hits' });
  svgEl.appendChild(labelsLayer);
  svgEl.appendChild(squaresLayer);
  svgEl.appendChild(hitLayer);
  host.innerHTML = '';
  host.appendChild(svgEl);

  const rects: SVGElement[] = [];
  for (let i = 0; i < total; i++) {
    const r = svg('rect', { class: 'matrix-sq', width: 8, height: 8, 'aria-hidden': 'true' });
    squaresLayer.appendChild(r);
    rects.push(r);
  }

  const capApi = renderFigureCaption('cap01', {
    fig: 'FIG. 01',
    caption: `Unit matrix of ${total} working sets logged across ${data.summary.activeDays} training days; select a grouping above to animate and disaggregate.`,
    cols: [
      { label: 'Group', num: false },
      { label: 'Working sets', num: true },
      { label: 'Share (%)', num: true },
    ],
    getRows: () => {
      if (mode === 'all') return [['All working sets', String(total), '100.0 %']];
      return data.heroMatrix[mode].map((g) => [
        g.name,
        String(g.count),
        `${fmt((g.count / Math.max(1, total)) * 100, 1)} %`,
      ]);
    },
  });

  function layout() {
    const w = Math.max(260, host.clientWidth || 500);
    const gap = w < 440 ? 3 : 4;
    const allCols = w >= 520 ? 28 : w >= 380 ? 24 : 20;
    const sq = (w - (allCols - 1) * gap) / allCols;
    const step = sq + gap;

    labelsLayer.innerHTML = '';
    hitLayer.innerHTML = '';

    if (mode === 'all') {
      const cols = allCols;
      const rows = Math.ceil(total / cols);
      const h = Math.max(80, rows * step - gap);
      svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const maxDiag = cols + rows - 2 || 1;
      for (let i = 0; i < total; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const node = rects[i];
        node.setAttribute('width', sq.toFixed(2));
        node.setAttribute('height', sq.toFixed(2));
        node.setAttribute('fill', 'var(--ink-3)');
        node.style.transform = `translate3d(${(c * step).toFixed(2)}px, ${(r * step).toFixed(2)}px, 0)`;
        node.style.transitionDelay = REDUCED_MOTION ? '0ms' : `${Math.round(((c + r) / maxDiag) * 750)}ms`;
      }
      const hit = svg('rect', {
        x: 0,
        y: 0,
        width: w,
        height: h,
        fill: 'transparent',
        tabindex: 0,
        role: 'img',
        class: 'matrix-group-hit',
        'aria-label': `All working sets: ${total} sets, ${fmt(data.summary.totalVolumeKg)} kilograms total volume`,
      });
      const info = {
        cat: 'Training block',
        val: `${total} working sets`,
        sub: `${fmt(data.summary.totalVolumeKg)} kg across ${data.summary.exerciseCount} exercises`,
      };
      hit.addEventListener('pointerenter', (e) => tooltip.show(hit, info, e as PointerEvent));
      hit.addEventListener('pointermove', (e) => tooltip.show(hit, info, e as PointerEvent));
      hit.addEventListener('pointerleave', tooltip.hide);
      hit.addEventListener('focus', () => tooltip.show(hit, info));
      hit.addEventListener('blur', tooltip.hide);
      hitLayer.appendChild(hit);
      return;
    }

    const groups = data.heroMatrix[mode];
    const twoCol = w >= 520;
    const colGap = 24;
    const blockW = twoCol ? (w - colGap) / 2 : w;
    const blockCols = Math.max(8, Math.floor((blockW + gap) / step));
    const bSq = Math.min(18, (blockW - (blockCols - 1) * gap) / blockCols);
    const bStep = bSq + gap;

    let idxCursor = 0;
    let rowY = 0;
    const rowStride = twoCol ? 2 : 1;

    for (let rowIdx = 0; rowIdx < groups.length; rowIdx += rowStride) {
      const rowGroups = groups.slice(rowIdx, rowIdx + rowStride);
      let maxRowH = 0;

      rowGroups.forEach((grp, colPos) => {
        const gIdx = rowIdx + colPos;
        const color = PALETTE[gIdx % PALETTE.length];
        const baseX = twoCol ? colPos * (blockW + colGap) : 0;
        const share = fmt((grp.count / Math.max(1, total)) * 100, 1);

        const displayLabel = `${grp.name} · ${grp.count} (${share}%)`;
        const maxChars = twoCol && blockW < 280 ? 28 : 42;
        const safeLabel = displayLabel.length > maxChars
          ? `${displayLabel.slice(0, maxChars - 1)}…`
          : displayLabel;
        const lbl = svg('text', {
          x: baseX,
          y: rowY + 13,
          class: 'svg-label',
          style: twoCol && blockW < 270 ? 'font-size:12px;' : null,
          text: safeLabel,
        });
        labelsLayer.appendChild(lbl);

        const gridTop = rowY + 22;
        const rows = Math.max(1, Math.ceil(grp.count / blockCols));
        const blockH = rows * bStep - gap;
        if (blockH > maxRowH) maxRowH = blockH;
        const isDim = Boolean(highlightAthlete && mode === 'athlete' && highlightAthlete !== grp.name);

        for (let j = 0; j < grp.count; j++) {
          const node = rects[idxCursor + j];
          if (!node) continue;
          const c = j % blockCols;
          const r = Math.floor(j / blockCols);
          node.setAttribute('width', bSq.toFixed(2));
          node.setAttribute('height', bSq.toFixed(2));
          node.setAttribute('fill', isDim ? 'var(--neutral-data)' : color);
          node.style.transform = `translate3d(${(baseX + c * bStep).toFixed(2)}px, ${(gridTop + r * bStep).toFixed(2)}px, 0)`;
          const delay = REDUCED_MOTION ? 0 : Math.min(540, Math.round(((idxCursor + j) / Math.max(1, total)) * 480));
          node.style.transitionDelay = `${delay}ms`;
        }

        const hit = svg('rect', {
          x: baseX,
          y: gridTop,
          width: blockW,
          height: blockH,
          fill: 'transparent',
          tabindex: 0,
          role: 'img',
          class: 'matrix-group-hit',
          'aria-label': `${grp.name}: ${grp.count} working sets, ${share} percent of ${total}`,
        });
        const catLabel = mode === 'athlete' ? 'Athlete' : mode === 'category' ? 'Category' : 'Training week';
        const info = {
          cat: catLabel,
          val: `${grp.name}: ${grp.count} sets`,
          sub: `${share} % of ${total} working sets`,
        };
        hit.addEventListener('pointerenter', (e) => tooltip.show(hit, info, e as PointerEvent));
        hit.addEventListener('pointermove', (e) => tooltip.show(hit, info, e as PointerEvent));
        hit.addEventListener('pointerleave', tooltip.hide);
        hit.addEventListener('focus', () => tooltip.show(hit, info));
        hit.addEventListener('blur', tooltip.hide);
        hitLayer.appendChild(hit);

        idxCursor += grp.count;
      });

      rowY += 22 + maxRowH + 22;
    }

    svgEl.setAttribute('viewBox', `0 0 ${w} ${Math.max(100, rowY - 14)}`);
  }

  document.querySelectorAll('[data-matrix-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = (btn.getAttribute('data-matrix-mode') as typeof mode) || 'all';
      document.querySelectorAll('[data-matrix-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      layout();
      capApi.refreshTable();
    }, { signal });
  });

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  signal?.addEventListener('abort', () => ro.disconnect(), { once: true });
  layout();

  return {
    reveal: () => svgEl.classList.add('is-revealed'),
    highlightAthlete: (ath: string | null) => {
      highlightAthlete = ath;
      if (mode === 'athlete') layout();
    },
  };
}

export function renderStackBar(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const host = document.getElementById('chart02a') as HTMLElement;
  const items = data.movementGroups;

  const svgEl = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'stackTitle stackDesc',
  });
  svgEl.appendChild(svg('title', { id: 'stackTitle', text: 'Volume share by movement group' }));
  svgEl.appendChild(svg('desc', { id: 'stackDesc', text: 'Horizontal 100% stacked bar breaking down total tonnage across main compound lifts and accessory muscle groups.' }));
  const gBars = svg('g');
  svgEl.appendChild(gBars);
  const legendDiv = el('div', { class: 'hm-ramp', style: 'margin-top:var(--s-3);', hidden: '' });
  host.innerHTML = '';
  host.appendChild(svgEl);
  host.appendChild(legendDiv);

  renderFigureCaption('cap02a', {
    fig: 'FIG. 02A',
    caption: `Proportional volume breakdown across ${fmt(data.summary.totalVolumeKg)} kg total tonnage rendered as a 100% stacked bar.`,
    cols: [
      { label: 'Movement group', num: false },
      { label: 'Volume (kg)', num: true },
      { label: 'Share (%)', num: true },
    ],
    rows: items.map((i) => [i.name, fmt(i.volumeKg, 1), `${fmt(i.pct, 1)} %`]),
  });

  let revealed = REDUCED_MOTION;

  function layout() {
    const w = Math.max(260, host.clientWidth || 500);
    const compact = w < 480;
    const h = compact ? 48 : 118;
    const barTop = compact ? 0 : 56;
    const barH = 48;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    gBars.innerHTML = '';

    const innerG = svg('g', {
      style: `transform-origin:0 ${barTop + barH / 2}px;transform:scaleX(${revealed ? 1 : 0});transition:transform var(--d-3) var(--ease-out);`,
    });

    const totalPct = items.reduce((s, i) => s + i.pct, 0) || 100;
    let x = 0;
    items.forEach((seg, idx) => {
      const segW = (seg.pct / totalPct) * w;
      const r = svg('rect', {
        x,
        y: barTop,
        width: segW,
        height: barH,
        fill: seg.color,
        tabindex: 0,
        role: 'img',
        'aria-label': `${seg.name}: ${fmt(seg.pct, 1)} percent, ${fmt(seg.volumeKg)} kilograms`,
        style: 'cursor:pointer;',
      });
      const info = {
        cat: seg.name,
        val: `${fmt(seg.pct, 1)} %`,
        sub: `${fmt(seg.volumeKg, 1)} kg of ${fmt(data.summary.totalVolumeKg)} kg`,
      };
      r.addEventListener('pointerenter', (e) => tooltip.show(r, info, e as PointerEvent));
      r.addEventListener('pointermove', (e) => tooltip.show(r, info, e as PointerEvent));
      r.addEventListener('pointerleave', tooltip.hide);
      r.addEventListener('focus', () => tooltip.show(r, info));
      r.addEventListener('blur', tooltip.hide);
      innerG.appendChild(r);

      if (segW >= (compact ? 36 : 54)) {
        const tIn = svg('text', {
          x: x + (compact ? 5 : 8),
          y: barTop + 30,
          style: `fill:${seg.text};font-size:${compact ? 11.5 : 13}px;font-weight:500;pointer-events:none;`,
          text: `${fmt(seg.pct, 1)}%`,
        });
        innerG.appendChild(tIn);
      }

      if (!compact) {
        const cx = x + segW / 2;
        const stagger = idx % 2 === 1 ? 15 : 32;
        const anchor = idx >= items.length - 1 ? 'end' : idx === 0 ? 'start' : 'middle';
        const lx = idx === 0 ? x : idx >= items.length - 1 ? Math.min(w, x + segW) : cx;
        const shortName = seg.name.split(' ')[0] + (seg.name.includes('SBD') ? ' SBD' : seg.name.includes('Lower') ? ' Body' : seg.name.includes('Back') ? ' & Rear' : '');
        innerG.appendChild(svg('line', {
          x1: cx,
          y1: barTop,
          x2: cx,
          y2: stagger + 4,
          stroke: 'var(--ink-3)',
          'stroke-width': 1,
        }));
        innerG.appendChild(svg('text', {
          x: lx,
          y: stagger,
          'text-anchor': anchor,
          class: 'svg-micro',
          text: shortName,
        }));
      }

      x += segW;
    });

    gBars.appendChild(innerG);

    if (compact) {
      legendDiv.hidden = false;
      legendDiv.innerHTML = '';
      items.forEach((seg) => {
        legendDiv.appendChild(el('span', { class: 'hm-ramp-item' }, [
          el('span', { class: 'hm-ramp-box', style: `background:${seg.color};width:10px;height:10px;` }),
          document.createTextNode(`${seg.name} ${fmt(seg.pct, 1)}%`),
        ]));
      });
    } else {
      legendDiv.hidden = true;
      legendDiv.innerHTML = '';
    }
  }

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  signal?.addEventListener('abort', () => ro.disconnect(), { once: true });
  layout();

  return {
    reveal: () => {
      revealed = true;
      const g = gBars.firstChild as SVGElement | null;
      if (g) g.style.transform = 'scaleX(1)';
    },
  };
}

type AthleteSortKey = 'athlete' | 'sets' | 'sharePct' | 'totalVolKg' | 'peakWeightKg';

export function renderAthleteTable(data: DashboardData, onRowHover?: (athlete: string | null) => void) {
  const host = document.getElementById('chart02b') as HTMLElement;
  let sortCol: AthleteSortKey = 'totalVolKg';
  let sortDir: 'asc' | 'desc' = 'desc';

  const cols: Array<{ key: AthleteSortKey; label: string; num: boolean }> = [
    { key: 'athlete', label: 'Athlete', num: false },
    { key: 'sets', label: 'Sets', num: true },
    { key: 'sharePct', label: 'Share of sets', num: true },
    { key: 'totalVolKg', label: 'Volume (kg)', num: true },
    { key: 'peakWeightKg', label: 'Peak (kg)', num: true },
  ];

  function draw() {
    const sorted = [...data.athleteTable].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      const cmp = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv) : Number(av) - Number(bv);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    const thead = el('thead', {}, el('tr', {}, cols.map((c) => {
      const isSorted = sortCol === c.key;
      const ariaSort = isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
      const btn = el('button', {
        type: 'button',
        class: 'sort-btn',
        html: `${c.label} <span aria-hidden="true">${isSorted ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>`,
      });
      btn.addEventListener('click', () => {
        if (sortCol === c.key) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
        else {
          sortCol = c.key;
          sortDir = c.key === 'athlete' ? 'asc' : 'desc';
        }
        draw();
      });
      return el('th', { class: c.num ? 'is-num' : '', scope: 'col', 'aria-sort': ariaSort }, btn);
    })));

    const tbody = el('tbody', {}, sorted.map((r) => {
      const tr = el('tr', { tabindex: 0 }, [
        el('td', { style: 'font-weight:500;', text: r.athlete }),
        el('td', { class: 'is-num', text: fmt(r.sets) }),
        el('td', { class: 'is-num' }, el('span', { class: 'inline-bar-cell' }, [
          el('span', { class: 'inline-bar-track', 'aria-hidden': 'true' },
            el('span', { class: 'inline-bar-fill', style: `width:${Math.min(100, r.sharePct)}%` })
          ),
          el('span', { text: `${fmt(r.sharePct, 1)} %` }),
        ])),
        el('td', { class: 'is-num', text: fmt(r.totalVolKg, 1) }),
        el('td', { class: 'is-num', text: fmt(r.peakWeightKg) }),
      ]);
      if (onRowHover) {
        tr.addEventListener('pointerenter', () => onRowHover(r.athlete));
        tr.addEventListener('pointerleave', () => onRowHover(null));
        tr.addEventListener('focus', () => onRowHover(r.athlete));
        tr.addEventListener('blur', () => onRowHover(null));
      }
      return tr;
    }));

    const tfoot = el('tfoot', {}, el('tr', {}, [
      el('td', { text: 'Total / Peak' }),
      el('td', { class: 'is-num', text: fmt(data.summary.totalWorkingSets) }),
      el('td', { class: 'is-num', text: '100.0 %' }),
      el('td', { class: 'is-num', text: fmt(data.summary.totalVolumeKg, 1) }),
      el('td', { class: 'is-num', text: fmt(data.summary.peakWeightKg) }),
    ]));

    host.innerHTML = '';
    host.appendChild(el('div', { class: 'table-scroll' }, el('table', { class: 'data-table' }, [thead, tbody, tfoot])));
  }

  draw();
  const fig = el('div', { class: 'fig-caption' }, el('div', { class: 'fig-meta' }, [
    el('span', { class: 'micro-upper', text: 'FIG. 02B' }),
    el('span', { class: 'fig-text', text: 'Athlete volume, working sets, and peak single loads; hover rows to highlight Section 01 when grouped by Athlete.' }),
    el('span', { class: 'mono-meta', text: `Source: Powerlifting Session Records, n = ${data.summary.totalWorkingSets} sets` }),
  ]));
  const capHost = document.getElementById('cap02b');
  if (capHost) {
    capHost.innerHTML = '';
    capHost.appendChild(fig);
  }
}

export function renderDumbbell(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const host = document.getElementById('chart03') as HTMLElement;
  let sortBy: 'w2' | 'delta' | 'w1' = 'w2';
  let revealed = REDUCED_MOTION;

  const svgEl = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'dumbTitle dumbDesc',
  });
  svgEl.appendChild(svg('title', { id: 'dumbTitle', text: 'Week-1 to Week-2 peak load progression' }));
  svgEl.appendChild(svg('desc', { id: 'dumbDesc', text: 'Animated dumbbell chart comparing Week-1 vs Week-2 top working weights in kilograms across 8 tracked movements.' }));
  const gridG = svg('g');
  const rowsG = svg('g');
  svgEl.appendChild(gridG);
  svgEl.appendChild(rowsG);
  host.innerHTML = '';
  host.appendChild(svgEl);

  const items = data.weekComparison;
  const maxWeight = Math.max(100, Math.ceil(Math.max(...items.flatMap((d) => [d.w1, d.w2])) / 20) * 20);

  function getSorted() {
    return [...items].sort((a, b) => {
      if (sortBy === 'w2') return b.w2 - a.w2;
      if (sortBy === 'w1') return b.w1 - a.w1;
      return (b.w2 - b.w1) - (a.w2 - a.w1);
    });
  }

  const capApi = renderFigureCaption('cap03', {
    fig: 'FIG. 03',
    caption: 'Animated dumbbell range chart comparing Week-1 vs Week-2 top weights (kg) with live reordering.',
    cols: [
      { label: 'Athlete & Exercise', num: false },
      { label: 'Week-1 (kg)', num: true },
      { label: 'Week-2 (kg)', num: true },
      { label: 'Shift (kg)', num: true },
    ],
    getRows: () => getSorted().map((d) => {
      const diff = Number((d.w2 - d.w1).toFixed(1));
      return [d.item, fmt(d.w1, d.w1 % 1 ? 1 : 0), fmt(d.w2, d.w2 % 1 ? 1 : 0), `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmt(Math.abs(diff), Math.abs(diff) % 1 ? 1 : 0)} kg`];
    }),
  });

  const rowEls = new Map<string, {
    g: SVGElement;
    hit: SVGElement;
    label: SVGElement;
    line: SVGElement;
    dot1: SVGElement;
    dot2: SVGElement;
    deltaTxt: SVGElement;
  }>();
  const rowH = 44;
  const topPad = 30;

  function buildOnce() {
    rowsG.innerHTML = '';
    rowEls.clear();
    items.forEach((d, idx) => {
      const diff = Number((d.w2 - d.w1).toFixed(1));
      const g = svg('g', {
        tabindex: 0,
        role: 'img',
        'aria-label': `${d.item}: Week 1 ${d.w1} kg, Week 2 ${d.w2} kg, shift ${diff >= 0 ? '+' : '−'}${Math.abs(diff)} kg`,
        style: 'cursor:pointer;transition:transform var(--d-3) var(--ease-in-out);',
      });
      const hit = svg('rect', { x: 0, y: 0, height: rowH, fill: 'transparent' });
      const label = svg('text', { x: 0, y: 26, class: 'svg-label', text: d.item });
      const line = svg('line', {
        y1: 22,
        y2: 22,
        stroke: diff >= 0 ? 'var(--violet)' : 'var(--vermilion)',
        'stroke-width': 2,
        style: `transition:transform var(--d-3) var(--ease-out);transition-delay:${REDUCED_MOTION ? 0 : idx * 60 + 120}ms;`,
      });
      const dot1 = svg('circle', {
        cy: 22,
        r: 5,
        fill: 'var(--paper)',
        stroke: 'var(--ink)',
        'stroke-width': 2,
        style: `transition:opacity var(--d-2) var(--ease-out);transition-delay:${REDUCED_MOTION ? 0 : idx * 60}ms;`,
      });
      const dot2 = svg('circle', {
        cy: 22,
        r: 6,
        fill: diff >= 0 ? 'var(--violet)' : 'var(--vermilion)',
        style: `transition:opacity var(--d-2) var(--ease-out);transition-delay:${REDUCED_MOTION ? 0 : idx * 60 + 300}ms;`,
      });
      const deltaTxt = svg('text', {
        y: 26,
        'text-anchor': 'end',
        style: `font-size:13px;font-weight:500;fill:${diff >= 0 ? 'var(--violet-ink)' : 'var(--vermilion-ink)'};`,
        text: `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmt(Math.abs(diff), Math.abs(diff) % 1 ? 1 : 0)} kg`,
      });

      const info = {
        cat: d.item,
        val: `${d.w1} kg → ${d.w2} kg`,
        sub: `Week-1 to Week-2: ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff)} kg`,
      };
      g.addEventListener('pointerenter', (e) => tooltip.show(g, info, e as PointerEvent));
      g.addEventListener('pointermove', (e) => tooltip.show(g, info, e as PointerEvent));
      g.addEventListener('pointerleave', tooltip.hide);
      g.addEventListener('focus', () => tooltip.show(g, info));
      g.addEventListener('blur', tooltip.hide);

      g.appendChild(hit);
      g.appendChild(label);
      g.appendChild(line);
      g.appendChild(dot1);
      g.appendChild(dot2);
      g.appendChild(deltaTxt);
      rowsG.appendChild(g);
      rowEls.set(d.id, { g, hit, label, line, dot1, dot2, deltaTxt });
    });
  }

  function layout() {
    const w = Math.max(260, host.clientWidth || 540);
    const stacked = w < 460;
    const rH = stacked ? 56 : rowH;
    const tPad = stacked ? 28 : topPad;
    const labelW = stacked ? 0 : 210;
    const deltaW = stacked ? 0 : 62;
    const plotL = stacked ? 10 : labelW;
    const plotR = stacked ? w - 14 : w - deltaW;
    const narrow = w < 380;
    const xScale = scaleLinear(0, maxWeight, plotL, plotR);
    const h = tPad + items.length * rH + 34;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

    gridG.innerHTML = '';
    gridG.appendChild(svg('circle', { cx: plotL + 5, cy: 10, r: 4.5, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 2 }));
    gridG.appendChild(svg('text', { x: plotL + 14, y: 14, class: 'svg-micro', text: 'Week-1' }));
    gridG.appendChild(svg('circle', { cx: plotL + 74, cy: 10, r: 5, fill: 'var(--violet)' }));
    gridG.appendChild(svg('text', { x: plotL + 84, y: 14, class: 'svg-micro', text: 'Week-2' }));

    const stepTick = (plotR - plotL) < 240 ? 60 : 30;
    for (let tick = 0; tick <= maxWeight; tick += 30) {
      const x = xScale(tick);
      gridG.appendChild(svg('line', {
        x1: x,
        y1: tPad,
        x2: x,
        y2: h - 24,
        stroke: tick === 0 ? 'var(--ink)' : 'var(--rule)',
        'stroke-width': tick === 0 ? 1.5 : 1,
      }));
      if (tick % stepTick === 0 || tick === maxWeight) {
        gridG.appendChild(svg('text', {
          x,
          y: h - 6,
          'text-anchor': 'middle',
          class: 'svg-micro',
          text: `${tick}kg`,
        }));
      }
    }

    const sorted = getSorted();
    sorted.forEach((d, rank) => {
      const refs = rowEls.get(d.id);
      if (!refs) return;
      const y = tPad + rank * rH;
      const trackY = stacked ? 36 : 22;
      const textY = stacked ? 15 : 26;
      refs.g.style.transform = `translate3d(0, ${y}px, 0)`;
      refs.hit.setAttribute('width', String(w));
      refs.hit.setAttribute('height', String(rH));
      refs.label.setAttribute('y', String(textY));
      refs.label.textContent = d.item;
      if (narrow) {
        refs.label.setAttribute('style', 'font-size:12px;');
        refs.deltaTxt.setAttribute('style', `font-size:12px;font-weight:500;fill:${d.w2 - d.w1 >= 0 ? 'var(--violet-ink)' : 'var(--vermilion-ink)'};`);
      } else {
        refs.label.removeAttribute('style');
        refs.deltaTxt.setAttribute('style', `font-size:13px;font-weight:500;fill:${d.w2 - d.w1 >= 0 ? 'var(--violet-ink)' : 'var(--vermilion-ink)'};`);
      }

      const x1 = xScale(d.w1);
      const x2 = xScale(d.w2);
      refs.line.setAttribute('x1', String(x1));
      refs.line.setAttribute('x2', String(x2));
      refs.line.setAttribute('y1', String(trackY));
      refs.line.setAttribute('y2', String(trackY));
      refs.line.style.transformOrigin = `${x1}px ${trackY}px`;
      refs.line.style.transform = revealed ? 'scaleX(1)' : 'scaleX(0)';
      refs.dot1.setAttribute('cx', String(x1));
      refs.dot1.setAttribute('cy', String(trackY));
      refs.dot1.style.opacity = revealed ? '1' : '0';
      refs.dot2.setAttribute('cx', String(x2));
      refs.dot2.setAttribute('cy', String(trackY));
      refs.dot2.style.opacity = revealed ? '1' : '0';
      refs.deltaTxt.setAttribute('x', String(w));
      refs.deltaTxt.setAttribute('y', String(textY));
    });
  }

  buildOnce();
  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  signal?.addEventListener('abort', () => ro.disconnect(), { once: true });
  layout();

  document.querySelectorAll('[data-dumb-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sortBy = (btn.getAttribute('data-dumb-sort') as typeof sortBy) || 'w2';
      document.querySelectorAll('[data-dumb-sort]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      layout();
      capApi.refreshTable();
    }, { signal });
  });

  return {
    reveal: () => {
      revealed = true;
      layout();
    },
  };
}

export function renderRotatedBars(
  container: HTMLElement,
  data: { labels: string[]; colors: string[]; onColors: string[]; values: number[] },
  tooltip: TooltipController,
  opts: {
    maxVal?: number;
    compact?: boolean;
    ariaLabel?: string;
    getTooltip?: (idx: number, val: number) => { cat: string; val: string; sub: string };
  } = {}
) {
  const maxVal = opts.maxVal || Math.max(...data.values, 1);
  let currentVals = [...data.values];
  let revealed = REDUCED_MOTION;

  const wrap = el('div', { class: 'rot-bars-wrap' });
  const stage = el('div', {
    class: `rot-bars-stage ${opts.compact ? 'rot-bars-stage--outlook' : ''}`,
    role: 'group',
    'aria-label': opts.ariaLabel || 'Bar chart with rotated percentage numerals',
  });
  const labelsRow = el('div', { class: 'rot-bars-labels' });

  const barRefs = data.labels.map((label, idx) => {
    const val = currentVals[idx];
    const delayMs = REDUCED_MOTION ? 0 : idx * 60;
    const fill = el('div', {
      class: 'rot-bar-fill',
      style: `background:${data.colors[idx]};transition-delay:${delayMs}ms;`,
    });
    const anchor = el('div', {
      class: 'rot-num-anchor',
      style: `transition-delay:${REDUCED_MOTION ? 0 : idx * 60 + 280}ms;`,
    });
    const numText = el('span', { class: 'rot-num-text is-active', text: `${val}%` });
    anchor.appendChild(numText);

    const onColor = (data.onColors && data.onColors[idx]) || 'var(--ink)';
    const anchorIn = el('div', {
      class: 'rot-num-anchor',
      style: `transition-delay:${REDUCED_MOTION ? 0 : idx * 60 + 280}ms;`,
    });
    const numTextIn = el('span', {
      class: 'rot-num-text is-active',
      style: `color:${onColor};`,
      text: `${val}%`,
    });
    anchorIn.appendChild(numTextIn);
    const clipLayer = el('div', {
      class: 'rot-bar-clip',
      'aria-hidden': 'true',
      style: `transition-delay:${delayMs}ms;`,
    }, anchorIn);

    const btn = el('button', {
      type: 'button',
      class: 'rot-bar-btn',
      'aria-label': `${label}: ${val} percent`,
    }, [fill, anchor, clipLayer]);

    btn.addEventListener('pointerenter', (e) => {
      const info = opts.getTooltip ? opts.getTooltip(idx, currentVals[idx]) : { cat: label, val: `${currentVals[idx]} %`, sub: '' };
      tooltip.show(btn, info, e as PointerEvent);
    });
    btn.addEventListener('pointermove', (e) => {
      const info = opts.getTooltip ? opts.getTooltip(idx, currentVals[idx]) : { cat: label, val: `${currentVals[idx]} %`, sub: '' };
      tooltip.show(btn, info, e as PointerEvent);
    });
    btn.addEventListener('pointerleave', tooltip.hide);
    btn.addEventListener('focus', () => {
      const info = opts.getTooltip ? opts.getTooltip(idx, currentVals[idx]) : { cat: label, val: `${currentVals[idx]} %`, sub: '' };
      tooltip.show(btn, info);
    });
    btn.addEventListener('blur', tooltip.hide);

    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        barRefs[(idx + 1) % barRefs.length].btn.focus();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        barRefs[(idx - 1 + barRefs.length) % barRefs.length].btn.focus();
      }
    });

    stage.appendChild(btn);
    labelsRow.appendChild(el('span', { class: 'rot-bar-label', text: label }));
    return { btn, fill, anchor, numText, anchorIn, numTextIn, onColor, label };
  });

  wrap.appendChild(stage);
  wrap.appendChild(labelsRow);
  container.innerHTML = '';
  container.appendChild(wrap);

  function applyHeights() {
    barRefs.forEach((ref, idx) => {
      const ratio = revealed ? (currentVals[idx] / maxVal) : 0;
      const rStr = ratio.toFixed(4);
      ref.fill.style.transform = `scaleY(${rStr})`;
      ref.btn.style.setProperty('--bar-ratio', rStr);
    });
  }

  function swapNum(anchor: HTMLElement, curEl: HTMLElement, newStr: string, extraStyle: string): HTMLElement {
    if (REDUCED_MOTION) {
      curEl.textContent = newStr;
      return curEl;
    }
    curEl.classList.remove('is-active');
    curEl.classList.add('is-exiting');
    const fresh = el('span', {
      class: 'rot-num-text is-entering',
      style: extraStyle || null,
      text: newStr,
    });
    anchor.appendChild(fresh);
    void fresh.offsetWidth;
    fresh.classList.remove('is-entering');
    fresh.classList.add('is-active');
    window.setTimeout(() => {
      if (curEl.parentNode === anchor) curEl.remove();
    }, 620);
    return fresh;
  }

  function update(newVals: number[]) {
    currentVals = [...newVals];
    applyHeights();
    barRefs.forEach((ref, idx) => {
      const newStr = `${currentVals[idx]}%`;
      ref.btn.setAttribute('aria-label', `${ref.label}: ${currentVals[idx]} percent`);
      if (ref.numText.textContent === newStr) return;
      ref.numText = swapNum(ref.anchor, ref.numText, newStr, '');
      ref.numTextIn = swapNum(ref.anchorIn, ref.numTextIn, newStr, `color:${ref.onColor};`);
    });
  }

  applyHeights();

  return {
    reveal: () => {
      revealed = true;
      applyHeights();
    },
    update,
  };
}

export function initRepZones(data: DashboardData, tooltip: TooltipController) {
  const host = document.getElementById('chart04') as HTMLElement;
  const live = document.getElementById('limitsLive') as HTMLElement;
  const filterGroup = document.getElementById('repFilterGroup') as HTMLElement;
  const rz = data.repZoneBars;
  let activeKey = 'All';

  filterGroup.innerHTML = '';
  const keys = ['All', ...data.summary.athletes];
  keys.forEach((k) => {
    const b = el('button', {
      type: 'button',
      class: 'seg-btn',
      'data-rep-athlete': k,
      'aria-pressed': String(k === activeKey),
      text: k === 'All' ? 'All Athletes' : k,
    });
    filterGroup.appendChild(b);
  });

  const bars = renderRotatedBars(host, {
    labels: rz.labels,
    colors: rz.colors,
    onColors: ['var(--on-violet)', 'var(--on-vermilion)', 'var(--on-magenta)'],
    values: rz.athletes[activeKey].values,
  }, tooltip, {
    maxVal: rz.maxAll,
    ariaLabel: 'Repetition bracket distribution bars',
    getTooltip: (idx, val) => {
      const regObj = rz.athletes[activeKey];
      const nEst = Math.round((val / 100) * regObj.n);
      const baseVal = rz.athletes.All.values[idx];
      const diff = val - baseVal;
      const diffTxt = activeKey === 'All'
        ? 'Block average'
        : `${diff >= 0 ? '+' : '−'}${Math.abs(diff)} pp vs Block`;
      return {
        cat: `${activeKey === 'All' ? 'All Athletes' : activeKey} · ${rz.labels[idx]}`,
        val: `${val} %`,
        sub: `n ≈ ${nEst} sets (${diffTxt})`,
      };
    },
  });

  const capApi = renderFigureCaption('cap04', {
    fig: 'FIG. 04',
    caption: 'Animated vertical KPI bars splitting working sets into strength (1–5 reps), hypertrophy (6–10), and high-rep (11+) brackets.',
    cols: [
      { label: 'Cohort', num: false },
      { label: 'Heavy 1–5 (%)', num: true },
      { label: 'Moderate 6–10 (%)', num: true },
      { label: 'High-rep 11+ (%)', num: true },
      { label: 'Sets (n)', num: true },
    ],
    getRows: () => Object.entries(rz.athletes).map(([name, obj]) => [
      name === 'All' ? 'All Athletes' : name,
      `${obj.values[0]} %`,
      `${obj.values[1]} %`,
      `${obj.values[2]} %`,
      String(obj.n),
    ]),
  });

  const leadKicker = document.getElementById('limitsLeadKicker');
  const leadNum = document.getElementById('limitsLeadNum');
  const leadCap = document.getElementById('limitsLeadCap');

  function updateLead(key: string) {
    const regObj = rz.athletes[key];
    const vals = regObj.values;
    const labelName = key === 'All' ? 'All Athletes' : key;
    if (leadKicker && leadNum && leadCap) {
      leadKicker.textContent = `Repetition Zone · ${labelName} (n = ${regObj.n} sets)`;
      leadNum.textContent = `${vals[0]} %`;
      leadCap.textContent = `of working sets for ${labelName} fall in the heavy 1–5 rep strength zone, with ${vals[1]} % in 6–10 reps and ${vals[2]} % at 11+ reps.`;
    }
    live.textContent = `${labelName}: ${vals[0]} % heavy 1–5 reps, ${vals[1]} % moderate 6–10 reps, ${vals[2]} % high-rep 11+ reps.`;
  }

  updateLead(activeKey);

  filterGroup.querySelectorAll('[data-rep-athlete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeKey = btn.getAttribute('data-rep-athlete') || 'All';
      filterGroup.querySelectorAll('[data-rep-athlete]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      bars.update(rz.athletes[activeKey].values);
      updateLead(activeKey);
      capApi.refreshTable();
    });
  });

  return bars;
}

export function renderTrajectoryAndTimeline(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const lineHost = document.getElementById('chart05a') as HTMLElement;
  const tlHost = document.getElementById('chart05b') as HTMLElement;
  const detailBox = document.getElementById('timelineDetail') as HTMLElement;
  const days = data.dailyTrajectory;
  const events = data.timelineEvents;
  let activeEventIdx = Math.min(1, Math.max(0, events.length - 1));

  const lineSvg = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'regTitle regDesc',
  });
  lineSvg.appendChild(svg('title', { id: 'regTitle', text: 'Daily session tonnage trajectory' }));
  lineSvg.appendChild(svg('desc', { id: 'regDesc', text: 'Scroll-drawn line chart tracking daily combined tonnage across the training block.' }));
  const gridG = svg('g');
  const pathG = svg('g');
  const marksG = svg('g');
  lineSvg.appendChild(gridG);
  lineSvg.appendChild(pathG);
  lineSvg.appendChild(marksG);
  lineHost.innerHTML = '';
  lineHost.appendChild(lineSvg);

  const tlSvg = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-label': 'Training block milestones',
  });
  const tlMobileList = el('div', {
    class: 'tl-mobile-list',
    role: 'group',
    'aria-label': 'Training block milestones',
    hidden: '',
  });
  tlHost.innerHTML = '';
  tlHost.appendChild(tlSvg);
  tlHost.appendChild(tlMobileList);

  let pathEl: SVGPathElement | null = null;
  let pathLen = 1;
  let markerEls: Array<{ sq: SVGElement; lbl: SVGElement | null; frac: number }> = [];
  let tlButtons: SVGElement[] = [];
  let tlMobileButtons: HTMLButtonElement[] = [];
  let scrollProgress = REDUCED_MOTION ? 1 : 0;

  const maxVol = Math.max(5000, Math.ceil(Math.max(...days.map((d) => d.volumeKg)) / 5000) * 5000);

  function updateDraw() {
    if (!pathEl) return;
    const p = REDUCED_MOTION ? 1 : scrollProgress;
    pathEl.style.strokeDashoffset = String(pathLen * (1 - p));
    markerEls.forEach(({ sq, lbl, frac }) => {
      const vis = p >= frac - 0.03 ? '1' : '0';
      sq.style.opacity = vis;
      if (lbl) lbl.style.opacity = vis;
    });
  }

  function renderDetail(idx: number) {
    if (events.length === 0) return;
    activeEventIdx = idx;
    const ev = events[idx];
    detailBox.innerHTML = '';
    detailBox.appendChild(el('div', { class: 'timeline-detail-date', text: ev.date }));
    detailBox.appendChild(el('h3', { class: 'timeline-detail-title', text: ev.title }));
    detailBox.appendChild(el('p', { class: 'timeline-detail-body', text: ev.summary }));
    detailBox.appendChild(el('p', { class: 'timeline-detail-why' }, [
      el('strong', { text: 'Block insight: ' }),
      document.createTextNode(ev.why),
    ]));

    tlButtons.forEach((btn, i) => {
      const isAct = i === idx;
      btn.setAttribute('tabindex', isAct ? '0' : '-1');
      btn.setAttribute('aria-pressed', String(isAct));
      const r = btn.querySelector('rect[fill]:not([fill="transparent"])');
      if (r) r.setAttribute('fill', isAct ? 'var(--vermilion)' : 'var(--ink)');
    });
    tlMobileButtons.forEach((btn, i) => {
      btn.setAttribute('aria-pressed', String(i === idx));
    });
  }

  function layout() {
    const w = Math.max(280, lineHost.clientWidth || 540);
    const h = 260;
    const padL = 48;
    const padR = w < 420 ? 52 : 60;
    const padT = 24;
    const padB = 30;
    const maxIdx = Math.max(1, days.length - 1);
    const xScale = scaleLinear(0, maxIdx, padL, w - padR);
    const yScale = scaleLinear(0, maxVol, h - padB, padT);

    lineSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    gridG.innerHTML = '';
    pathG.innerHTML = '';
    marksG.innerHTML = '';
    markerEls = [];

    const tickStep = maxVol <= 15000 ? 5000 : 5000;
    for (let tick = 0; tick <= maxVol; tick += tickStep) {
      const y = yScale(tick);
      gridG.appendChild(svg('line', {
        x1: padL,
        y1: y,
        x2: w - padR,
        y2: y,
        stroke: tick === 0 ? 'var(--ink)' : 'var(--rule)',
        'stroke-width': tick === 0 ? 1.5 : 1,
      }));
      gridG.appendChild(svg('text', {
        x: padL - 8,
        y: y + 4,
        'text-anchor': 'end',
        class: 'svg-micro',
        text: tick === 0 ? '0' : `${Math.round(tick / 1000)}t`,
      }));
    }

    const pts = days.map((d, i) => ({ x: xScale(i), y: yScale(d.volumeKg), d }));
    const dStr = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    pathEl = svg('path', {
      d: dStr,
      fill: 'none',
      stroke: 'var(--violet)',
      'stroke-width': 2,
    }) as SVGPathElement;
    pathG.appendChild(pathEl);
    pathLen = pathEl.getTotalLength() || 1;
    pathEl.style.strokeDasharray = String(pathLen);

    pts.forEach((p, idx) => {
      if (w >= 460 || idx % 2 === 0 || idx === pts.length - 1) {
        gridG.appendChild(svg('text', {
          x: p.x,
          y: h - 8,
          'text-anchor': 'middle',
          class: 'svg-micro',
          text: p.d.shortDate.replace('Dec ', 'D'),
        }));
      }
      const sq = svg('rect', {
        x: p.x - 3.5,
        y: p.y - 3.5,
        width: 7,
        height: 7,
        fill: p.d.isRestDay ? 'var(--vermilion)' : 'var(--violet)',
        tabindex: 0,
        role: 'img',
        'aria-label': `${p.d.shortDate} (${p.d.day}): ${fmt(p.d.volumeKg)} kg across ${p.d.sets} sets`,
        style: 'cursor:pointer;transition:opacity 180ms var(--ease-out);',
      });
      const info = {
        cat: `${p.d.shortDate} · ${p.d.day} (${p.d.week})`,
        val: p.d.isRestDay ? 'Rest Day' : `${fmt(p.d.volumeKg, 1)} kg`,
        sub: p.d.isRestDay
          ? `Recovery logged (${p.d.athletes.join(', ')})`
          : `${p.d.sets} sets · ${p.d.athletes.join(', ')}`,
      };
      sq.addEventListener('pointerenter', (e) => tooltip.show(sq, info, e as PointerEvent));
      sq.addEventListener('pointermove', (e) => tooltip.show(sq, info, e as PointerEvent));
      sq.addEventListener('pointerleave', tooltip.hide);
      sq.addEventListener('focus', () => tooltip.show(sq, info));
      sq.addEventListener('blur', tooltip.hide);
      marksG.appendChild(sq);

      let lbl: SVGElement | null = null;
      if (idx === pts.length - 1) {
        lbl = svg('text', {
          x: p.x + 8,
          y: p.y + 5,
          style: `font-size:${w < 400 ? 15 : 18}px;font-weight:500;letter-spacing:-0.015em;fill:var(--ink);transition:opacity 200ms;`,
          text: `${fmt(p.d.volumeKg / 1000, 1)}t`,
        });
        marksG.appendChild(lbl);
      }
      markerEls.push({ sq, lbl, frac: idx / Math.max(1, pts.length - 1) });
    });

    const compactTl = w < 560;
    tlSvg.innerHTML = '';
    tlButtons = [];
    tlMobileList.innerHTML = '';
    tlMobileButtons = [];

    if (compactTl) {
      const tlH = 34;
      tlSvg.setAttribute('viewBox', `0 0 ${w} ${tlH}`);
      tlSvg.appendChild(svg('line', {
        x1: padL,
        y1: 16,
        x2: w - padR,
        y2: 16,
        stroke: 'var(--ink)',
        'stroke-width': 1.5,
      }));
      events.forEach((ev, idx) => {
        const x = xScale(ev.pos);
        const gBtn = svg('g', {
          role: 'button',
          tabindex: idx === activeEventIdx ? 0 : -1,
          'aria-pressed': String(idx === activeEventIdx),
          'aria-label': `${ev.date}: ${ev.title}`,
          style: 'cursor:pointer;',
        });
        gBtn.appendChild(svg('rect', { x: x - 14, y: 0, width: 28, height: 32, fill: 'transparent' }));
        gBtn.appendChild(svg('rect', {
          x: x - 5,
          y: 11,
          width: 10,
          height: 10,
          fill: idx === activeEventIdx ? 'var(--vermilion)' : 'var(--ink)',
        }));
        gBtn.addEventListener('click', () => renderDetail(idx));
        gBtn.addEventListener('focus', () => renderDetail(idx));
        tlSvg.appendChild(gBtn);
        tlButtons.push(gBtn);

        const mBtn = el('button', {
          type: 'button',
          class: 'tl-mobile-btn',
          'aria-pressed': String(idx === activeEventIdx),
        }, [
          el('span', { class: 'tl-mobile-sq', 'aria-hidden': 'true' }),
          el('span', { class: 'tl-mobile-date', text: ev.date }),
          el('span', { class: 'tl-mobile-title', text: ev.short }),
        ]);
        mBtn.addEventListener('click', () => renderDetail(idx));
        mBtn.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            const next = (idx + 1) % tlMobileButtons.length;
            renderDetail(next);
            tlMobileButtons[next].focus();
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = (idx - 1 + tlMobileButtons.length) % tlMobileButtons.length;
            renderDetail(prev);
            tlMobileButtons[prev].focus();
          }
        });
        tlMobileList.appendChild(mBtn);
        tlMobileButtons.push(mBtn);
      });
      tlMobileList.hidden = false;
    } else {
      tlMobileList.hidden = true;
      const tlH = 166;
      tlSvg.setAttribute('viewBox', `0 0 ${w} ${tlH}`);
      tlSvg.appendChild(svg('line', {
        x1: padL,
        y1: 18,
        x2: w - padR,
        y2: 18,
        stroke: 'var(--ink)',
        'stroke-width': 1.5,
      }));

      const tierMap = [0, 1, 2, 0, 1, 2, 0];
      events.forEach((ev, idx) => {
        const x = xScale(ev.pos);
        const stack = tierMap[idx % tierMap.length] ?? 0;
        const tickY = 18 + stack * 46;
        if (stack > 0) {
          tlSvg.appendChild(svg('line', {
            x1: x,
            y1: 18,
            x2: x,
            y2: tickY,
            stroke: 'var(--rule)',
            'stroke-width': 1,
          }));
        }

        const gBtn = svg('g', {
          role: 'button',
          tabindex: idx === activeEventIdx ? 0 : -1,
          'aria-pressed': String(idx === activeEventIdx),
          'aria-label': `${ev.date}: ${ev.title}`,
          style: 'cursor:pointer;',
        });
        gBtn.appendChild(svg('rect', { x: x - 12, y: tickY - 12, width: 24, height: 24, fill: 'transparent' }));
        gBtn.appendChild(svg('rect', {
          x: x - 6,
          y: tickY - 6,
          width: 12,
          height: 12,
          fill: idx === activeEventIdx ? 'var(--vermilion)' : 'var(--ink)',
        }));

        const anchor = ev.pos >= maxIdx - 0.5 ? 'end' : ev.pos <= 0.5 ? 'start' : 'middle';
        const tx = anchor === 'start' ? x - 6 : anchor === 'end' ? x + 6 : x;
        gBtn.appendChild(svg('text', {
          x: tx,
          y: tickY + 20,
          'text-anchor': anchor,
          class: 'svg-micro',
          text: ev.date,
        }));
        gBtn.appendChild(svg('text', {
          x: tx,
          y: tickY + 34,
          'text-anchor': anchor,
          style: 'font-size:11px;font-weight:500;fill:var(--ink);',
          text: ev.short,
        }));

        gBtn.addEventListener('click', () => renderDetail(idx));
        gBtn.addEventListener('focus', () => renderDetail(idx));
        gBtn.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            const next = (idx + 1) % tlButtons.length;
            renderDetail(next);
            tlButtons[next].focus();
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            const prev = (idx - 1 + tlButtons.length) % tlButtons.length;
            renderDetail(prev);
            tlButtons[prev].focus();
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            renderDetail(idx);
          }
        });

        tlSvg.appendChild(gBtn);
        tlButtons.push(gBtn);
      });
    }

    updateDraw();
  }

  renderFigureCaption('cap05', {
    fig: 'FIG. 05',
    caption: 'Scroll-scrubbed daily tonnage trajectory paired with keyboard-accessible session milestones.',
    cols: [
      { label: 'Date', num: false },
      { label: 'Day', num: false },
      { label: 'Sets', num: true },
      { label: 'Volume (kg)', num: true },
    ],
    rows: days.map((d) => [d.shortDate, d.day, String(d.sets), fmt(d.volumeKg, 1)]),
  });

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(lineHost);
  signal?.addEventListener('abort', () => ro.disconnect(), { once: true });
  layout();
  renderDetail(activeEventIdx);

  return {
    onScroll: (secEl: HTMLElement) => {
      if (REDUCED_MOTION) return;
      const r = secEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.80;
      const end = vh * 0.40;
      const next = Math.max(0, Math.min(1, (start - r.top) / (start - end)));
      if (Math.abs(next - scrollProgress) > 0.004) {
        scrollProgress = next;
        updateDraw();
      }
    },
  };
}
