import { type DashboardData, computeOLS } from '../utils/powerlifting';
import {
  REDUCED_MOTION,
  TooltipController,
  el,
  fmt,
  renderFigureCaption,
  scaleLinear,
  svg,
} from '../utils/dom';
import { renderRotatedBars } from './core';

export function renderVolumeColumns(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const host = document.getElementById('chart06') as HTMLElement;
  const legendHost = document.getElementById('volumeLegend') as HTMLElement;
  const series = data.volumeColumns.series;
  const days = data.volumeColumns.days;

  const activeKeys = new Set(series.map((s) => s.key));
  let mode: 'abs' | 'share' = 'abs';
  let stepHighlight = 0; // 0: mainDeadliftKg, 1: mainSquatKg & mainBenchKg, 2: all
  let revealed = REDUCED_MOTION;

  legendHost.innerHTML = '';
  series.forEach((s) => {
    const chip = el('button', {
      type: 'button',
      class: 'legend-chip',
      'aria-pressed': 'true',
      'data-series': s.key,
    }, [
      el('span', { class: 'legend-swatch', style: `background:${s.color};` }),
      el('span', { text: s.label }),
    ]);
    chip.addEventListener('click', () => {
      if (activeKeys.has(s.key) && activeKeys.size === 1) return;
      if (activeKeys.has(s.key)) activeKeys.delete(s.key);
      else activeKeys.add(s.key);
      chip.setAttribute('aria-pressed', String(activeKeys.has(s.key)));
      layout();
      capApi.refreshTable();
    });
    legendHost.appendChild(chip);
  });

  const svgEl = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'volTitle volDesc',
  });
  svgEl.appendChild(svg('title', { id: 'volTitle', text: 'Stacked daily training volume columns' }));
  svgEl.appendChild(svg('desc', { id: 'volDesc', text: 'Interactive stacked column chart tracking daily training tonnage across main lifts and accessory work.' }));

  const defs = svg('defs');
  series.forEach((s) => {
    const pat = svg('pattern', {
      id: `hatch-vol-${s.key}`,
      width: 6,
      height: 6,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    });
    pat.appendChild(svg('rect', { width: 6, height: 6, fill: 'var(--paper)' }));
    pat.appendChild(svg('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: s.color, 'stroke-width': 2 }));
    defs.appendChild(pat);
  });
  const patNeut = svg('pattern', {
    id: 'hatch-vol-neutral',
    width: 6,
    height: 6,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  });
  patNeut.appendChild(svg('rect', { width: 6, height: 6, fill: 'var(--paper)' }));
  patNeut.appendChild(svg('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'var(--neutral-data)', 'stroke-width': 2 }));
  defs.appendChild(patNeut);

  svgEl.appendChild(defs);
  const gridG = svg('g');
  const colsG = svg('g');
  const crosshair = svg('line', {
    y1: 24,
    y2: 316,
    stroke: 'var(--ink)',
    'stroke-width': 1,
    'stroke-dasharray': '3 3',
    style: 'opacity:0;pointer-events:none;',
  });
  svgEl.appendChild(gridG);
  svgEl.appendChild(colsG);
  svgEl.appendChild(crosshair);
  host.innerHTML = '';
  host.appendChild(svgEl);

  const capApi = renderFigureCaption('cap06', {
    fig: 'FIG. 06',
    caption: 'Scrollytelling stacked columns (kg) by session date with toggleable lift series, absolute/share modes, and hatched Week-2 bars.',
    cols: [
      { label: 'Session', num: false },
      ...series.map((s) => ({ label: `${s.label} (kg)`, num: true })),
      { label: 'Total (kg)', num: true },
    ],
    getRows: () => days.map((d) => {
      const sum = series.filter((s) => activeKeys.has(s.key)).reduce((a, s) => a + d[s.key], 0);
      return [
        `${d.shortDate} (${d.day.slice(0, 3)})`,
        ...series.map((s) => (activeKeys.has(s.key) ? fmt(d[s.key], 1) : '—')),
        fmt(sum, 1),
      ];
    }),
  });

  function isSeriesHighlighted(key: string): boolean {
    if (stepHighlight === 0) return key === 'mainDeadliftKg';
    if (stepHighlight === 1) return key === 'mainSquatKg' || key === 'mainBenchKg';
    return true;
  }

  let colHits: SVGElement[] = [];

  function layout() {
    const w = Math.max(280, host.clientWidth || 540);
    const h = 360;
    const padL = 52;
    const padR = w < 400 ? 18 : 12;
    const padT = 34;
    const padB = 46;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    gridG.innerHTML = '';
    colsG.innerHTML = '';
    colHits = [];
    crosshair.setAttribute('y1', String(padT));
    crosshair.setAttribute('y2', String(padT + plotH));

    const maxVal = mode === 'share'
      ? 100
      : Math.max(1000, ...days.map((d) => series.filter((s) => activeKeys.has(s.key)).reduce((a, s) => a + d[s.key], 0)));
    const yMax = mode === 'share' ? 100 : Math.ceil(maxVal / 5000) * 5000 || 5000;
    const yScale = scaleLinear(0, yMax, padT + plotH, padT);

    const ticks = mode === 'share'
      ? [0, 25, 50, 75, 100]
      : [0, 5000, 10000, 15000].filter((t) => t <= yMax + 100);
    ticks.forEach((t) => {
      const y = yScale(t);
      gridG.appendChild(svg('line', {
        x1: padL,
        y1: y,
        x2: w - padR,
        y2: y,
        stroke: t === 0 ? 'var(--ink)' : 'var(--rule)',
        'stroke-width': t === 0 ? 1.5 : 1,
      }));
      gridG.appendChild(svg('text', {
        x: padL - 8,
        y: y + 4,
        'text-anchor': 'end',
        class: 'svg-micro',
        text: mode === 'share' ? `${t}%` : (t === 0 ? '0' : `${t / 1000}t`),
      }));
    });

    const slotW = plotW / Math.max(1, days.length);
    const barW = Math.max(18, Math.min(48, slotW * 0.68));
    const compact = slotW < 42;

    days.forEach((d, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const x = cx - barW / 2;
      const activeSum = series.filter((s) => activeKeys.has(s.key)).reduce((a, s) => a + d[s.key], 0);
      const colGroup = svg('g', {
        style: `transform-origin:${cx}px ${padT + plotH}px;transform:scaleY(${revealed ? 1 : 0});transition:transform var(--d-3) var(--ease-out);transition-delay:${REDUCED_MOTION ? 0 : idx * 45}ms;`,
      });

      let acc = 0;
      series.forEach((s) => {
        if (!activeKeys.has(s.key)) return;
        const raw = d[s.key];
        if (raw <= 0) return;
        const val = mode === 'share' ? (activeSum > 0 ? (raw / activeSum) * 100 : 0) : raw;
        const yTop = yScale(acc + val);
        const yBot = yScale(acc);
        const segH = Math.max(0, yBot - yTop);
        const hi = isSeriesHighlighted(s.key);
        const fill = d.isWeek2
          ? (hi ? `url(#hatch-vol-${s.key})` : 'url(#hatch-vol-neutral)')
          : (hi ? s.color : 'var(--neutral-data)');
        colGroup.appendChild(svg('rect', {
          x,
          y: yTop,
          width: barW,
          height: segH,
          fill,
          stroke: d.isWeek2 ? (hi ? s.color : 'var(--neutral-data)') : 'none',
          'stroke-width': d.isWeek2 ? 1 : 0,
        }));
        acc += val;
      });

      colsG.appendChild(colGroup);

      const topY = yScale(mode === 'share' ? 100 : activeSum);
      colsG.appendChild(svg('text', {
        x: cx,
        y: topY - 7,
        'text-anchor': 'middle',
        class: 'svg-label',
        style: `font-size:${compact ? 10 : 11.5}px;`,
        text: mode === 'share' ? '100%' : `${fmt(activeSum / 1000, 1)}t`,
      }));

      colsG.appendChild(svg('text', {
        x: cx,
        y: padT + plotH + 18,
        'text-anchor': 'middle',
        class: 'svg-micro',
        style: compact ? 'font-size:10px;' : null,
        text: compact ? d.shortDate.replace('Dec ', 'D') : d.shortDate,
      }));
      if (d.isWeek2) {
        colsG.appendChild(svg('text', {
          x: cx,
          y: padT + plotH + 32,
          'text-anchor': 'middle',
          class: 'svg-micro',
          style: `fill:var(--violet-ink);${compact ? 'font-size:9.5px;' : ''}`,
          text: compact ? 'Wk2' : 'Week-2',
        }));
      }

      const breakdown = series.filter((s) => activeKeys.has(s.key) && d[s.key] > 0).map((s) => `${s.label} ${fmt(d[s.key])} kg`).join(' | ');
      const hit = svg('rect', {
        x: padL + slotW * idx,
        y: padT,
        width: slotW,
        height: plotH,
        fill: 'transparent',
        tabindex: 0,
        role: 'img',
        'aria-label': `${d.shortDate} (${d.week}): total ${fmt(activeSum)} kilograms. ${breakdown}`,
        style: 'cursor:pointer;',
      });
      const info = {
        cat: `${d.shortDate} · ${d.day} (${d.week})`,
        val: `${fmt(activeSum, 1)} kg`,
        sub: breakdown || 'No active series',
      };
      hit.addEventListener('pointerenter', (e) => {
        crosshair.setAttribute('x1', String(cx));
        crosshair.setAttribute('x2', String(cx));
        crosshair.style.opacity = '1';
        tooltip.show(hit, info, e as PointerEvent);
      });
      hit.addEventListener('pointermove', (e) => tooltip.show(hit, info, e as PointerEvent));
      hit.addEventListener('pointerleave', () => {
        crosshair.style.opacity = '0';
        tooltip.hide();
      });
      hit.addEventListener('focus', () => {
        crosshair.setAttribute('x1', String(cx));
        crosshair.setAttribute('x2', String(cx));
        crosshair.style.opacity = '1';
        tooltip.show(hit, info);
      });
      hit.addEventListener('blur', () => {
        crosshair.style.opacity = '0';
        tooltip.hide();
      });
      hit.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          colHits[(idx + 1) % colHits.length].focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          colHits[(idx - 1 + colHits.length) % colHits.length].focus();
        }
      });
      colsG.appendChild(hit);
      colHits.push(hit);
    });
  }

  document.querySelectorAll('[data-vol-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = (btn.getAttribute('data-vol-mode') as typeof mode) || 'abs';
      document.querySelectorAll('[data-vol-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      layout();
    }, { signal });
  });

  const stepBtns = Array.from(document.querySelectorAll('.scrolly-step'));
  const mobileTabs = Array.from(document.querySelectorAll('[data-step-tab]'));

  function setStep(idx: number) {
    stepHighlight = idx;
    stepBtns.forEach((b, i) => {
      b.classList.toggle('is-active', i === idx);
      b.setAttribute('aria-pressed', String(i === idx));
    });
    mobileTabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)));
    layout();
  }

  stepBtns.forEach((b, i) => {
    b.addEventListener('click', () => {
      setStep(i);
      if (window.innerWidth >= 1024) {
        b.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'center' });
      }
    }, { signal });
  });
  mobileTabs.forEach((b, i) => b.addEventListener('click', () => setStep(i), { signal }));

  const stepIO = new IntersectionObserver((entries) => {
    if (window.innerWidth < 768) return;
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const idx = parseInt(entry.target.getAttribute('data-step') || '0', 10);
        if (!Number.isNaN(idx)) setStep(idx);
      }
    });
  }, { rootMargin: '-50% 0px -50% 0px', threshold: 0 });
  stepBtns.forEach((b) => stepIO.observe(b));

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  signal?.addEventListener('abort', () => {
    ro.disconnect();
    stepIO.disconnect();
  }, { once: true });
  layout();

  return {
    reveal: () => {
      revealed = true;
      layout();
    },
  };
}

export function renderHeatmap(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const host = document.getElementById('chart07') as HTMLElement;
  const slider = document.getElementById('hmThreshold') as HTMLInputElement;
  const threshValEl = document.getElementById('hmThresholdVal') as HTMLElement;
  const liveCount = document.getElementById('hmLiveCount') as HTMLElement;

  let sortCol: number | null = null;
  let sortDir: 'asc' | 'desc' = 'desc';
  let threshold = 0;

  function binStyle(v: number) {
    if (v >= 80) return { bg: 'var(--violet-600)', fg: 'var(--white)' };
    if (v >= 65) return { bg: 'var(--violet-500)', fg: 'var(--white)' };
    if (v >= 45) return { bg: 'var(--violet-400)', fg: 'var(--ink)' };
    if (v >= 25) return { bg: 'var(--violet-300)', fg: 'var(--ink)' };
    if (v >= 10) return { bg: 'var(--violet-200)', fg: 'var(--ink)' };
    return { bg: 'var(--violet-100)', fg: 'var(--ink)' };
  }

  function getRows() {
    const rows = [...data.heatmap.rows];
    if (sortCol !== null) {
      const col = sortCol;
      rows.sort((a, b) => (sortDir === 'desc' ? b.vals[col] - a.vals[col] : a.vals[col] - b.vals[col]));
    }
    return rows;
  }

  const capApi = renderFigureCaption('cap07', {
    fig: 'FIG. 07',
    caption: '10×5 set-progression intensity heatmap (% of exercise peak weight) with column sorting and threshold slider.',
    cols: [
      { label: 'Exercise', num: false },
      ...data.heatmap.cols.map((c) => ({ label: c, num: true })),
    ],
    getRows: () => getRows().map((r) => [r.exercise, ...r.vals.map((v) => `${v} %`)]),
  });

  function draw() {
    const rows = getRows();
    const cols = data.heatmap.cols;
    const scrollWrap = el('div', { class: 'heatmap-scroll' });
    const table = el('table', { class: 'heatmap-table', role: 'grid', 'aria-label': 'Set-progression load heatmap across top 10 exercises' });

    const thead = el('thead', {}, el('tr', {}, [
      el('th', { class: 'hm-sector-col', scope: 'col', text: 'Exercise (top 10 by volume)' }),
      ...cols.map((c, cIdx) => {
        const sorted = sortCol === cIdx;
        const ariaSort = sorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
        const btn = el('button', {
          type: 'button',
          class: 'sort-btn',
          html: `${c} <span aria-hidden="true">${sorted ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>`,
        });
        btn.addEventListener('click', () => {
          if (sortCol === cIdx) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
          else {
            sortCol = cIdx;
            sortDir = 'desc';
          }
          draw();
          capApi.refreshTable();
        });
        return el('th', {
          scope: 'col',
          'aria-sort': ariaSort,
          class: cIdx === 4 ? 'hm-global-col' : '',
        }, btn);
      }),
    ]));

    const cellMatrix: HTMLButtonElement[][] = [];
    const tbody = el('tbody', {}, rows.map((r, rIdx) => {
      const rowBtns: HTMLButtonElement[] = [];
      const tr = el('tr', {}, [
        el('th', { scope: 'row', class: 'hm-row-label', text: r.exercise }),
        ...r.vals.map((v, cIdx) => {
          const st = binStyle(v);
          const diff = v - r.vals[4];
          const isAvg = cIdx === 4;
          const btn = el('button', {
            type: 'button',
            class: `hm-cell-btn${v < threshold ? ' is-below' : ''}`,
            style: `background:${st.bg};color:${st.fg};`,
            tabindex: rIdx === 0 && cIdx === 0 ? '0' : '-1',
            'aria-label': `${r.exercise}, ${cols[cIdx]}: ${v} percent of ${r.maxWeightKg} kg peak`,
            text: `${v}`,
          });
          const info = {
            cat: `${r.exercise} · ${cols[cIdx]}`,
            val: `${v} % of peak (${r.maxWeightKg} kg)`,
            sub: isAvg
              ? `${fmt(r.totalVolKg)} kg total block volume`
              : `${diff >= 0 ? '+' : '−'}${Math.abs(diff)} pp vs All-Set Avg (${r.vals[4]} %)`,
          };
          btn.addEventListener('pointerenter', (e) => {
            highlightCrosshair(rIdx, cIdx);
            tooltip.show(btn, info, e as PointerEvent);
          });
          btn.addEventListener('pointermove', (e) => tooltip.show(btn, info, e as PointerEvent));
          btn.addEventListener('pointerleave', () => {
            clearCrosshair();
            tooltip.hide();
          });
          btn.addEventListener('focus', () => {
            highlightCrosshair(rIdx, cIdx);
            tooltip.show(btn, info);
          });
          btn.addEventListener('blur', () => {
            clearCrosshair();
            tooltip.hide();
          });
          btn.addEventListener('keydown', (e) => {
            let nr = rIdx;
            let nc = cIdx;
            if (e.key === 'ArrowRight') nc = Math.min(cols.length - 1, cIdx + 1);
            else if (e.key === 'ArrowLeft') nc = Math.max(0, cIdx - 1);
            else if (e.key === 'ArrowDown') nr = Math.min(rows.length - 1, rIdx + 1);
            else if (e.key === 'ArrowUp') nr = Math.max(0, rIdx - 1);
            else if (e.key === 'Home') nc = 0;
            else if (e.key === 'End') nc = cols.length - 1;
            else return;
            e.preventDefault();
            btn.setAttribute('tabindex', '-1');
            const nextBtn = cellMatrix[nr][nc];
            nextBtn.setAttribute('tabindex', '0');
            nextBtn.focus();
          });
          rowBtns.push(btn);
          return el('td', { class: isAvg ? 'hm-global-col' : '' }, btn);
        }),
      ]);
      cellMatrix.push(rowBtns);
      return tr;
    }));

    function highlightCrosshair(tr: number, tc: number) {
      cellMatrix.forEach((row, rIdx) => row.forEach((b, cIdx) => {
        b.classList.toggle('is-dim', rIdx !== tr && cIdx !== tc);
      }));
    }
    function clearCrosshair() {
      cellMatrix.forEach((row) => row.forEach((b) => b.classList.remove('is-dim')));
    }

    table.appendChild(thead);
    table.appendChild(tbody);
    scrollWrap.appendChild(table);
    host.innerHTML = '';
    host.appendChild(scrollWrap);
    host.appendChild(el('p', { class: 'mono-meta hm-mobile-cue', text: 'Swipe table horizontally to compare all set columns →' }));
    updateThresholdCount();
  }

  function updateThresholdCount() {
    let count = 0;
    const btns = host.querySelectorAll('.hm-cell-btn');
    btns.forEach((b) => {
      const val = parseInt(b.textContent || '0', 10);
      const pass = val >= threshold;
      b.classList.toggle('is-below', !pass);
      if (pass) count++;
    });
    liveCount.textContent = `${count} of ${btns.length} cells`;
  }

  slider.addEventListener('input', () => {
    threshold = parseInt(slider.value, 10);
    threshValEl.textContent = String(threshold);
    updateThresholdCount();
  }, { signal });

  draw();
}

export function renderWaffle(data: DashboardData, tooltip: TooltipController) {
  const host = document.getElementById('chart08a') as HTMLElement;
  const statHost = document.getElementById('waffleRotStat') as HTMLElement;
  const segHost = document.getElementById('waffleSegGroup') as HTMLElement;
  let segment = 'All';
  let statControl: { anchor: HTMLElement; numText: HTMLElement } | null = null;

  segHost.innerHTML = '';
  ['All', ...data.summary.athletes].forEach((k) => {
    segHost.appendChild(el('button', {
      type: 'button',
      class: 'seg-btn',
      'data-waffle-seg': k,
      'aria-pressed': String(k === segment),
      text: k === 'All' ? 'All Main Sets' : k,
    }));
  });

  function renderStat(val: number) {
    if (!statControl) {
      const anchor = el('div', { class: 'rot-num-anchor' });
      const numText = el('span', { class: 'rot-num-text is-active', text: String(val) });
      anchor.appendChild(numText);
      statHost.innerHTML = '';
      statHost.appendChild(anchor);
      statControl = { anchor, numText };
    } else {
      const newStr = String(val);
      if (statControl.numText.textContent === newStr) return;
      if (REDUCED_MOTION) {
        statControl.numText.textContent = newStr;
        return;
      }
      const oldEl = statControl.numText;
      oldEl.classList.remove('is-active');
      oldEl.classList.add('is-exiting');
      const fresh = el('span', { class: 'rot-num-text is-entering', text: newStr });
      statControl.anchor.appendChild(fresh);
      void fresh.offsetWidth;
      fresh.classList.remove('is-entering');
      fresh.classList.add('is-active');
      statControl.numText = fresh;
      const anchorRef = statControl.anchor;
      window.setTimeout(() => {
        if (oldEl.parentNode === anchorRef) oldEl.remove();
      }, 620);
    }
  }

  const svgEl = svg('svg', {
    style: 'width:100%;max-width:260px;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'waffleTitle waffleDesc',
  });
  svgEl.appendChild(svg('title', { id: 'waffleTitle', text: '10x10 main-lift intensity waffle chart' }));
  svgEl.appendChild(svg('desc', { id: 'waffleDesc', text: '10 by 10 waffle chart per 100 main-lift sets split into heavy (70%+ 1RM), moderate (50–69%), and warm-up (<50%).' }));

  const defs = svg('defs');
  const pat = svg('pattern', {
    id: 'waffle-hatch',
    width: 5,
    height: 5,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  });
  pat.appendChild(svg('rect', { width: 5, height: 5, fill: 'var(--paper)' }));
  pat.appendChild(svg('line', { x1: 0, y1: 0, x2: 0, y2: 5, stroke: 'var(--violet)', 'stroke-width': 2 }));
  defs.appendChild(pat);
  svgEl.appendChild(defs);

  const cellsG = svg('g');
  const hitG = svg('g');
  svgEl.appendChild(cellsG);
  svgEl.appendChild(hitG);
  const legendDiv = el('div', { class: 'hm-ramp' });
  host.innerHTML = '';
  host.appendChild(svgEl);
  host.appendChild(legendDiv);

  const cellSize = 20;
  const gap = 4;
  const step = cellSize + gap;
  const gridSize = 10 * step - gap;
  svgEl.setAttribute('viewBox', `0 0 ${gridSize} ${gridSize}`);

  const cells: SVGElement[] = [];
  for (let c = 0; c < 10; c++) {
    for (let r = 0; r < 10; r++) {
      const yRow = 9 - r;
      const rect = svg('rect', {
        x: c * step,
        y: yRow * step,
        width: cellSize,
        height: cellSize,
        fill: 'none',
        stroke: 'var(--ink-3)',
        'stroke-width': 1,
        style: 'transition:fill 120ms linear, stroke 120ms linear;',
      });
      cellsG.appendChild(rect);
      cells.push(rect);
    }
  }

  const capApi = renderFigureCaption('cap08a', {
    fig: 'FIG. 08A',
    caption: '10×10 waffle lattice showing heavy (≥70% 1RM), moderate (50–69%), and warm-up (<50%) ratios across main lifts.',
    cols: [
      { label: 'Cohort', num: false },
      { label: 'Heavy ≥70% (%)', num: true },
      { label: 'Moderate 50–69% (%)', num: true },
      { label: 'Warm-up <50% (%)', num: true },
    ],
    rows: Object.entries(data.waffle).map(([k, v]) => [
      k === 'All' ? 'All Main Sets' : k,
      `${v.heavy} %`,
      `${v.moderate} %`,
      `${v.warm} %`,
    ]),
  });

  function applySegment(animateSeq = false) {
    const d = data.waffle[segment] || data.waffle.All;
    renderStat(d.heavy);

    cells.forEach((rect, idx) => {
      const delay = animateSeq && !REDUCED_MOTION ? idx * 6 : 0;
      const run = () => {
        if (idx < d.heavy) {
          rect.setAttribute('fill', 'var(--violet)');
          rect.setAttribute('stroke', 'var(--violet)');
        } else if (idx < d.heavy + d.moderate) {
          rect.setAttribute('fill', 'url(#waffle-hatch)');
          rect.setAttribute('stroke', 'var(--violet)');
        } else {
          rect.setAttribute('fill', 'var(--paper)');
          rect.setAttribute('stroke', 'var(--ink-3)');
        }
      };
      if (delay > 0) window.setTimeout(run, delay);
      else run();
    });

    hitG.innerHTML = '';
    const cats = [
      { label: 'Heavy ≥70%', val: d.heavy },
      { label: 'Moderate 50–69%', val: d.moderate },
      { label: 'Warm-up <50%', val: d.warm },
    ];
    const summaryHit = svg('rect', {
      x: 0,
      y: 0,
      width: gridSize,
      height: gridSize,
      fill: 'transparent',
      tabindex: 0,
      role: 'img',
      'aria-label': `${segment}: ${d.heavy}% heavy, ${d.moderate}% moderate, ${d.warm}% warm-up across ${d.n} main-lift sets`,
      style: 'cursor:pointer;',
    });
    const info = {
      cat: `${segment === 'All' ? 'All Main Sets' : segment} (n = ${d.n})`,
      val: `${d.heavy} / 100 heavy sets`,
      sub: `${d.moderate}% moderate (50–69%) · ${d.warm}% warm-up (<50%)`,
    };
    summaryHit.addEventListener('pointerenter', (e) => tooltip.show(summaryHit, info, e as PointerEvent));
    summaryHit.addEventListener('pointermove', (e) => tooltip.show(summaryHit, info, e as PointerEvent));
    summaryHit.addEventListener('pointerleave', tooltip.hide);
    summaryHit.addEventListener('focus', () => tooltip.show(summaryHit, info));
    summaryHit.addEventListener('blur', tooltip.hide);
    hitG.appendChild(summaryHit);

    legendDiv.innerHTML = '';
    cats.forEach((c) => {
      let box: Node;
      if (c.label.startsWith('Moderate')) {
        box = svg('svg', { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': 'true' }, [
          svg('rect', { x: 0.5, y: 0.5, width: 11, height: 11, fill: 'var(--paper)', stroke: 'var(--violet)', 'stroke-width': 1 }),
          svg('line', { x1: 0, y1: 6, x2: 6, y2: 0, stroke: 'var(--violet)', 'stroke-width': 1.5 }),
          svg('line', { x1: 0, y1: 12, x2: 12, y2: 0, stroke: 'var(--violet)', 'stroke-width': 1.5 }),
          svg('line', { x1: 6, y1: 12, x2: 12, y2: 6, stroke: 'var(--violet)', 'stroke-width': 1.5 }),
        ]);
      } else {
        box = el('span', {
          class: 'hm-ramp-box',
          style: c.label.startsWith('Heavy')
            ? 'background:var(--violet);border:1px solid var(--violet);width:12px;height:12px;'
            : 'background:var(--paper);border:1px solid var(--ink-3);width:12px;height:12px;',
        });
      }
      legendDiv.appendChild(el('span', { class: 'hm-ramp-item' }, [box, document.createTextNode(`${c.label} ${c.val}%`)]));
    });
  }

  segHost.querySelectorAll('[data-waffle-seg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      segment = btn.getAttribute('data-waffle-seg') || 'All';
      segHost.querySelectorAll('[data-waffle-seg]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      applySegment(true);
      capApi.refreshTable();
    });
  });

  applySegment(false);
}

export function renderIntensityDiverging(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const host = document.getElementById('chart08b') as HTMLElement;
  let sortMode: 'original' | 'heavy' = 'original';
  let revealed = REDUCED_MOTION;

  const cats = [
    { label: '<30% 1RM', color: 'var(--vermilion)' },
    { label: '30–49% 1RM', color: 'var(--vermilion-tint)' },
    { label: '50–69% 1RM', color: 'var(--neutral-data)' },
    { label: '70–84% 1RM', color: 'var(--violet-tint)' },
    { label: '85%+ 1RM', color: 'var(--violet)' },
  ];

  const svgEl = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'likertTitle likertDesc',
  });
  svgEl.appendChild(svg('title', { id: 'likertTitle', text: 'Diverging main-lift intensity distribution' }));
  svgEl.appendChild(svg('desc', { id: 'likertDesc', text: 'Diverging stacked bar chart of 5 main-lift cohorts centred on moderate 50–69% 1RM sets.' }));

  const rowsG = svg('g');
  svgEl.appendChild(rowsG);
  const legendDiv = el('div', { class: 'hm-ramp', style: 'margin-top:0;margin-bottom:var(--s-3);' });
  cats.forEach((c) => {
    legendDiv.appendChild(el('span', { class: 'hm-ramp-item' }, [
      el('span', { class: 'hm-ramp-box', style: `background:${c.color};` }),
      document.createTextNode(c.label),
    ]));
  });
  host.innerHTML = '';
  host.appendChild(legendDiv);
  host.appendChild(svgEl);

  function getSorted() {
    const list = [...data.intensityCohorts];
    if (sortMode === 'heavy') {
      list.sort((a, b) => (b.vals[3] + b.vals[4]) - (a.vals[3] + a.vals[4]));
    }
    return list;
  }

  const capApi = renderFigureCaption('cap08b', {
    fig: 'FIG. 08B',
    caption: 'Diverging 5-zone % 1RM distribution bars centred on the moderate 50–69% 1RM midpoint.',
    cols: [
      { label: 'Cohort', num: false },
      { label: '<30%', num: true },
      { label: '30–49%', num: true },
      { label: '50–69%', num: true },
      { label: '70–84%', num: true },
      { label: '85%+', num: true },
    ],
    getRows: () => getSorted().map((d) => [d.text, ...d.vals.map((v) => `${v} %`)]),
  });

  function layout() {
    const w = Math.max(260, host.clientWidth || 540);
    const isCompact = w < 460;
    const topPad = 8;
    const sidePad = isCompact ? 38 : 44;
    const chartW = w - sidePad * 2;
    const cx = w / 2;
    const rows = getSorted();
    const maxLeftSpan = Math.max(80, ...rows.map((r) => r.vals[0] + r.vals[1] + r.vals[2] / 2));
    const maxRightSpan = Math.max(80, ...rows.map((r) => r.vals[3] + r.vals[4] + r.vals[2] / 2));
    const spanPct = Math.max(160, 2 * Math.max(maxLeftSpan, maxRightSpan));
    const pxPerPct = chartW / spanPct;
    const rH = 60;

    const totalH = topPad + rows.length * rH + 8;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${totalH}`);
    rowsG.innerHTML = '';

    rows.forEach((row, rIdx) => {
      const yTop = topPad + rIdx * rH;
      const barY = yTop + 22;
      const barH = 22;
      const [z0, z1, z2, z3, z4] = row.vals;
      const lightNet = z0 + z1;
      const heavyNet = z3 + z4;
      const leftStart = cx - (lightNet + z2 / 2) * pxPerPct;

      rowsG.appendChild(svg('text', {
        x: 0,
        y: yTop + 14,
        class: 'svg-label',
        style: `font-size:${isCompact ? 12 : 12.5}px;`,
        text: `${row.text} (n=${row.n})`,
      }));

      const barGroup = svg('g', {
        style: `transform-origin:${cx}px ${barY + barH / 2}px;transform:scaleX(${revealed ? 1 : 0});transition:transform var(--d-3) var(--ease-out);transition-delay:${REDUCED_MOTION ? 0 : rIdx * 60}ms;`,
      });

      let xCur = leftStart;
      row.vals.forEach((val, cIdx) => {
        const segW = val * pxPerPct;
        const rect = svg('rect', {
          x: xCur,
          y: barY,
          width: segW,
          height: barH,
          fill: cats[cIdx].color,
          tabindex: 0,
          role: 'img',
          'aria-label': `${row.text}: ${cats[cIdx].label} ${val} percent`,
          style: 'cursor:pointer;',
        });
        const info = {
          cat: `${row.text} · ${cats[cIdx].label}`,
          val: `${val} %`,
          sub: `Heavy ≥70%: ${heavyNet} % · Light <50%: ${lightNet} %`,
        };
        rect.addEventListener('pointerenter', (e) => tooltip.show(rect, info, e as PointerEvent));
        rect.addEventListener('pointermove', (e) => tooltip.show(rect, info, e as PointerEvent));
        rect.addEventListener('pointerleave', tooltip.hide);
        rect.addEventListener('focus', () => tooltip.show(rect, info));
        rect.addEventListener('blur', tooltip.hide);
        barGroup.appendChild(rect);
        xCur += segW;
      });
      rowsG.appendChild(barGroup);
      rowsG.appendChild(svg('line', {
        x1: cx,
        x2: cx,
        y1: barY - 3,
        y2: barY + barH + 3,
        stroke: 'var(--ink)',
        'stroke-width': 1.5,
        style: 'pointer-events:none;',
      }));

      rowsG.appendChild(svg('text', {
        x: leftStart - 6,
        y: barY + 15,
        'text-anchor': 'end',
        class: 'svg-micro',
        style: 'fill:var(--vermilion-ink);font-weight:500;',
        text: `${lightNet}%`,
      }));
      rowsG.appendChild(svg('text', {
        x: xCur + 6,
        y: barY + 15,
        'text-anchor': 'start',
        class: 'svg-micro',
        style: 'fill:var(--violet-ink);font-weight:500;',
        text: `${heavyNet}%`,
      }));
    });
  }

  document.querySelectorAll('[data-likert-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sortMode = (btn.getAttribute('data-likert-sort') as typeof sortMode) || 'original';
      document.querySelectorAll('[data-likert-sort]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      layout();
      capApi.refreshTable();
    }, { signal });
  });

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  signal?.addEventListener('abort', () => ro.disconnect(), { once: true });
  layout();

  return {
    reveal: () => {
      revealed = true;
      layout();
    },
  };
}

export function renderScatter(data: DashboardData, tooltip: TooltipController, signal?: AbortSignal) {
  const host = document.getElementById('chart09') as HTMLElement;
  const chipsHost = document.getElementById('scatterSectors') as HTMLElement;
  const minSlider = document.getElementById('scatterMinScore') as HTMLInputElement;
  const minValEl = document.getElementById('scatterMinVal') as HTMLElement;
  const trendToggle = document.getElementById('scatterTrendToggle') as HTMLInputElement;
  const slopeReadout = document.getElementById('scatterSlopeReadout') as HTMLElement;
  const r2Readout = document.getElementById('scatterR2Readout') as HTMLElement;
  const dynamicSlopeSpan = document.querySelector('[data-slope]');

  const lifts = data.scatter.lifts;
  const points = data.scatter.points;
  const activeLifts = new Set(lifts.map((l) => l.name));
  let minPct = 0;
  let showTrend = true;

  const liftMap = Object.fromEntries(lifts.map((l) => [l.name, l]));

  chipsHost.innerHTML = '';
  lifts.forEach((l) => {
    const chip = el('button', {
      type: 'button',
      class: 'seg-btn',
      'aria-pressed': 'true',
    }, [
      el('span', {
        class: 'legend-swatch',
        style: `background:${l.color};border-radius:${l.shape === 'circle' ? '50%' : '0'};`,
      }),
      el('span', { text: l.name.replace(' (Main)', '') }),
    ]);
    chip.addEventListener('click', () => {
      if (activeLifts.has(l.name) && activeLifts.size === 1) return;
      if (activeLifts.has(l.name)) activeLifts.delete(l.name);
      else activeLifts.add(l.name);
      chip.setAttribute('aria-pressed', String(activeLifts.has(l.name)));
      layout();
      capApi.refreshTable();
    });
    chipsHost.appendChild(chip);
  });

  const svgEl = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'scatTitle scatDesc',
  });
  svgEl.appendChild(svg('title', { id: 'scatTitle', text: 'Reps vs Load % 1RM scatter plot' }));
  svgEl.appendChild(svg('desc', { id: 'scatDesc', text: 'Interactive scatter plot of main-lift sets across Squat, Bench, and Deadlift with live OLS linear regression line.' }));

  const gridG = svg('g');
  const trendLine = svg('line', {
    stroke: 'var(--ink)',
    'stroke-width': 1.5,
    'stroke-dasharray': '5 4',
    style: 'transition:opacity 180ms var(--ease-std);',
  });
  const ptsG = svg('g');
  svgEl.appendChild(gridG);
  svgEl.appendChild(trendLine);
  svgEl.appendChild(ptsG);
  host.innerHTML = '';
  host.appendChild(svgEl);

  function isVisible(p: typeof points[number]) {
    return activeLifts.has(p.exercise) && p.pct1rm >= minPct;
  }

  const capApi = renderFigureCaption('cap09', {
    fig: 'FIG. 09',
    caption: 'Repetitions (y) plotted against relative intensity % 1RM (x) across 91 main-lift sets with live OLS trend line.',
    cols: [
      { label: 'Athlete', num: false },
      { label: 'Lift', num: false },
      { label: 'Weight (kg)', num: true },
      { label: '% 1RM', num: true },
      { label: 'Reps', num: true },
    ],
    getRows: () => points.filter(isVisible).map((p) => [
      p.athlete,
      p.exercise.replace(' (Main)', ''),
      String(p.weightKg),
      `${fmt(p.pct1rm, 1)} %`,
      String(p.reps),
    ]),
  });

  function shapeNode(shape: 'circle' | 'square' | 'triangle', cx: number, cy: number, color: string, active: boolean) {
    const fill = active ? color : 'var(--neutral-data)';
    if (shape === 'circle') {
      return svg('circle', { cx, cy, r: 5, fill });
    }
    if (shape === 'square') {
      return svg('rect', { x: cx - 4.5, y: cy - 4.5, width: 9, height: 9, fill });
    }
    return svg('polygon', { points: `${cx},${cy - 5.5} ${cx + 5},${cy + 4} ${cx - 5},${cy + 4}`, fill });
  }

  const maxReps = Math.max(10, Math.ceil(Math.max(10, ...points.map((p) => p.reps)) / 2) * 2);

  function layout() {
    const w = Math.max(280, host.clientWidth || 540);
    const h = 360;
    const padL = 44;
    const padR = 18;
    const padT = 22;
    const padB = 40;
    const xScale = scaleLinear(0, 100, padL, w - padR);
    const yScale = scaleLinear(0, maxReps, h - padB, padT);

    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    gridG.innerHTML = '';
    ptsG.innerHTML = '';

    for (let tick = 0; tick <= maxReps; tick += 2) {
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
        text: `${tick}`,
      }));
    }

    [0, 20, 40, 60, 80, 100].forEach((tick) => {
      const x = xScale(tick);
      gridG.appendChild(svg('line', {
        x1: x,
        y1: padT,
        x2: x,
        y2: h - padB,
        stroke: tick === 0 ? 'var(--ink)' : 'var(--rule)',
        'stroke-width': tick === 0 ? 1.5 : 1,
      }));
      gridG.appendChild(svg('text', {
        x,
        y: h - 22,
        'text-anchor': 'middle',
        class: 'svg-micro',
        text: `${tick}%`,
      }));
    });
    gridG.appendChild(svg('text', { x: padL, y: 12, class: 'svg-micro', text: 'Reps per set' }));
    gridG.appendChild(svg('text', { x: w - padR, y: h - 4, 'text-anchor': 'end', class: 'svg-micro', text: 'Intensity (% 1RM) →' }));

    const visiblePoints = points.filter(isVisible);
    const ols = computeOLS(visiblePoints.map((p) => ({ x: p.pct1rm, y: p.reps })));

    if (ols && showTrend) {
      const xs = visiblePoints.map((d) => d.pct1rm);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      trendLine.setAttribute('x1', String(xScale(x0)));
      trendLine.setAttribute('y1', String(yScale(Math.max(0, Math.min(maxReps, ols.slope * x0 + ols.intercept)))));
      trendLine.setAttribute('x2', String(xScale(x1)));
      trendLine.setAttribute('y2', String(yScale(Math.max(0, Math.min(maxReps, ols.slope * x1 + ols.intercept)))));
      trendLine.style.opacity = '1';
    } else {
      trendLine.style.opacity = '0';
    }

    if (ols) {
      const per10 = Math.abs(ols.slope * 10);
      const sign = ols.slope <= 0 ? '−' : '+';
      slopeReadout.textContent = `${sign}${fmt(per10, 2)} reps per +10% 1RM`;
      r2Readout.textContent = `R² ${fmt(ols.r2, 2)}`;
      if (dynamicSlopeSpan) dynamicSlopeSpan.textContent = `${fmt(per10, 2)} reps`;
    } else {
      slopeReadout.textContent = 'Insufficient points';
      r2Readout.textContent = 'R² —';
    }

    const activeNodes: Array<{ g: SVGElement; cx: number; cy: number }> = [];

    points.forEach((p) => {
      const cx = xScale(p.pct1rm);
      const cy = yScale(p.reps);
      const active = isVisible(p);
      const spec = liftMap[p.exercise] || lifts[0];

      const g = svg('g', {
        style: `opacity:${active ? 0.9 : 0.25};cursor:pointer;`,
        tabindex: active ? 0 : -1,
        role: 'img',
        'aria-label': `${p.athlete} ${p.exercise}: ${p.weightKg} kg × ${p.reps} reps at ${p.pct1rm}% 1RM`,
      });
      g.appendChild(svg('circle', { cx, cy, r: 10, fill: 'transparent' }));
      g.appendChild(shapeNode(spec.shape, cx, cy, spec.color, active));

      const info = {
        cat: `${p.athlete} · ${p.exercise.replace(' (Main)', '')} (${p.week})`,
        val: `${p.weightKg} kg × ${p.reps} reps`,
        sub: `${fmt(p.pct1rm, 1)}% 1RM · Set ${p.setNumber}${active ? '' : ' (filtered out)'}`,
      };
      g.addEventListener('pointerenter', (e) => tooltip.show(g, info, e as PointerEvent));
      g.addEventListener('pointermove', (e) => tooltip.show(g, info, e as PointerEvent));
      g.addEventListener('pointerleave', tooltip.hide);
      g.addEventListener('focus', () => tooltip.show(g, info));
      g.addEventListener('blur', tooltip.hide);

      if (active) {
        const entry = { g, cx, cy };
        activeNodes.push(entry);
        g.addEventListener('keydown', (e) => {
          let dirX = 0;
          let dirY = 0;
          if (e.key === 'ArrowRight') dirX = 1;
          else if (e.key === 'ArrowLeft') dirX = -1;
          else if (e.key === 'ArrowDown') dirY = 1;
          else if (e.key === 'ArrowUp') dirY = -1;
          else return;
          e.preventDefault();
          let best: typeof entry | null = null;
          let bestScore = Infinity;
          activeNodes.forEach((cand) => {
            if (cand === entry) return;
            const dx = cand.cx - entry.cx;
            const dy = cand.cy - entry.cy;
            const proj = dx * dirX + dy * dirY;
            if (proj <= 1) return;
            const perp = Math.abs(dx * dirY - dy * dirX);
            const dist = proj + perp * 1.8;
            if (dist < bestScore) {
              bestScore = dist;
              best = cand;
            }
          });
          if (best) (best as typeof entry).g.focus();
        });
      }

      ptsG.appendChild(g);
    });
  }

  minSlider.addEventListener('input', () => {
    minPct = parseInt(minSlider.value, 10);
    minValEl.textContent = String(minPct);
    layout();
    capApi.refreshTable();
  }, { signal });
  trendToggle.addEventListener('change', () => {
    showTrend = trendToggle.checked;
    layout();
  }, { signal });

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  signal?.addEventListener('abort', () => ro.disconnect(), { once: true });
  layout();
}

export function initAthleteShareBars(data: DashboardData, tooltip: TooltipController) {
  const host = document.getElementById('chart10a') as HTMLElement;
  const ob = data.athleteShareBars;
  const bars = renderRotatedBars(host, {
    labels: ob.labels,
    colors: ob.colors,
    onColors: ['var(--on-violet)', 'var(--on-vermilion)', 'var(--on-magenta)'],
    values: ob.values,
  }, tooltip, {
    maxVal: ob.maxAll,
    compact: true,
    ariaLabel: 'Athlete tonnage share distribution',
    getTooltip: (idx, val) => ({
      cat: `${ob.labels[idx]} · Volume Share`,
      val: `${val} %`,
      sub: `${fmt(ob.tonnages[idx], 1)} kg of ${fmt(data.summary.totalVolumeKg, 1)} kg`,
    }),
  });

  renderFigureCaption('cap10a', {
    fig: 'FIG. 10A',
    caption: 'Compact three-bar comparison of cumulative block tonnage across BMS, Sai, and Sasi.',
    cols: [
      { label: 'Athlete', num: false },
      { label: 'Volume (kg)', num: true },
      { label: 'Share (%)', num: true },
    ],
    rows: ob.labels.map((l, i) => [l, fmt(ob.tonnages[i], 1), `${ob.values[i]} %`]),
  });

  return bars;
}

type ExerciseSortKey = 'exercise' | 'athlete' | 'category' | 'sets' | 'reps' | 'peakWeightKg' | 'totalVolKg' | 'deltaKg';

export function renderExerciseIndexTable(data: DashboardData, signal?: AbortSignal) {
  const host = document.getElementById('chart10b') as HTMLElement;
  const searchInput = document.getElementById('marketSearch') as HTMLInputElement;
  const countEl = document.getElementById('marketCount') as HTMLElement;
  const csvBtn = document.getElementById('downloadCsvBtn') as HTMLButtonElement;
  const filterBar = document.getElementById('marketRegionFilters') as HTMLElement;

  let searchQuery = '';
  let scopeFilter = 'All';
  let sortCol: ExerciseSortKey = 'totalVolKg';
  let sortDir: 'asc' | 'desc' = 'desc';
  let debounceTimer: number | null = null;

  filterBar.innerHTML = '';
  ['All', ...data.summary.athletes, 'Main'].forEach((f) => {
    filterBar.appendChild(el('button', {
      type: 'button',
      class: 'seg-btn',
      'data-mregion': f,
      'aria-pressed': String(f === 'All'),
      text: f === 'Main' ? 'Main Only' : f,
    }));
  });

  const cols: Array<{ key: ExerciseSortKey | 'spark'; label: string; num: boolean; nosort?: boolean }> = [
    { key: 'exercise', label: 'Exercise', num: false },
    { key: 'athlete', label: 'Athlete', num: false },
    { key: 'category', label: 'Category', num: false },
    { key: 'sets', label: 'Sets', num: true },
    { key: 'reps', label: 'Reps', num: true },
    { key: 'peakWeightKg', label: 'Peak (kg)', num: true },
    { key: 'totalVolKg', label: 'Volume (kg)', num: true },
    { key: 'deltaKg', label: 'Wk1→Wk2', num: true },
    { key: 'spark', label: 'Set load curve', num: false, nosort: true },
  ];

  const maxVol = Math.max(100, ...data.exerciseIndex.map((r) => r.totalVolKg));

  function getFilteredSorted() {
    const q = searchQuery.trim().toLowerCase();
    return data.exerciseIndex
      .filter((r) => {
        if (scopeFilter === 'All') return true;
        if (scopeFilter === 'Main') return r.category === 'Main';
        return r.athlete === scopeFilter;
      })
      .filter((r) => !q || r.exercise.toLowerCase().includes(q) || r.athlete.toLowerCase().includes(q))
      .sort((a, b) => {
        const av = a[sortCol as Exclude<typeof sortCol, 'spark'>];
        const bv = b[sortCol as Exclude<typeof sortCol, 'spark'>];
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        const cmp = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv) : Number(av) - Number(bv);
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }

  function makeSparkline(vals: number[]) {
    const w = 96;
    const h = 24;
    const pad = 3;
    const maxV = Math.max(...vals, 10);
    const minV = 0;
    const xS = scaleLinear(0, Math.max(1, vals.length - 1), pad, w - pad - 3);
    const yS = scaleLinear(minV, maxV, h - pad, pad);
    const pts = vals.map((v, i) => `${xS(i).toFixed(1)},${yS(v).toFixed(1)}`).join(' ');
    const lx = xS(Math.max(0, vals.length - 1));
    const ly = yS(vals[vals.length - 1] ?? 0);
    return svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true', style: 'display:block;' }, [
      svg('polyline', { fill: 'none', stroke: 'var(--violet)', 'stroke-width': 1.5, points: pts }),
      svg('circle', { cx: lx, cy: ly, r: 2.5, fill: 'var(--violet)' }),
    ]);
  }

  function draw() {
    const rows = getFilteredSorted();
    countEl.textContent = `Showing ${rows.length} of ${data.exerciseIndex.length} exercise logs`;

    if (rows.length === 0) {
      const empty = el('div', { class: 'empty-state' }, [
        el('span', { text: `No exercises match "${searchQuery.trim() || scopeFilter}".` }),
        el('button', { type: 'button', class: 'fig-table-btn', text: 'Clear filters' }),
      ]);
      empty.querySelector('button')?.addEventListener('click', () => {
        searchQuery = '';
        searchInput.value = '';
        scopeFilter = 'All';
        filterBar.querySelectorAll('[data-mregion]').forEach((b) =>
          b.setAttribute('aria-pressed', String(b.getAttribute('data-mregion') === 'All'))
        );
        draw();
      });
      host.innerHTML = '';
      host.appendChild(empty);
      return;
    }

    const scrollRegion = el('div', {
      class: 'market-table-scroll',
      tabindex: 0,
      role: 'region',
      'aria-label': 'Interactive Exercise Index table',
    });

    const thead = el('thead', {}, el('tr', {}, cols.map((c) => {
      if (c.nosort) return el('th', { scope: 'col', text: c.label });
      const sorted = sortCol === c.key;
      const ariaSort = sorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
      const btn = el('button', {
        type: 'button',
        class: 'sort-btn',
        html: `${c.label} <span aria-hidden="true">${sorted ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>`,
      });
      btn.addEventListener('click', () => {
        if (sortCol === c.key) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
        else {
          sortCol = c.key as typeof sortCol;
          sortDir = c.key === 'exercise' || c.key === 'athlete' || c.key === 'category' ? 'asc' : 'desc';
        }
        draw();
      });
      return el('th', { class: c.num ? 'is-num' : '', scope: 'col', 'aria-sort': ariaSort }, btn);
    })));

    const tbody = el('tbody', {}, rows.map((r) => {
      const deltaStr = r.deltaKg === null
        ? '—'
        : r.deltaKg > 0
          ? `+${fmt(r.deltaKg, r.deltaKg % 1 ? 1 : 0)} kg`
          : r.deltaKg < 0
            ? `−${fmt(Math.abs(r.deltaKg), Math.abs(r.deltaKg) % 1 ? 1 : 0)} kg`
            : '0 kg';
      const deltaColor = r.deltaKg === null
        ? 'var(--ink-3)'
        : r.deltaKg > 0
          ? 'var(--violet-ink)'
          : r.deltaKg < 0
            ? 'var(--vermilion-ink)'
            : 'var(--ink-2)';

      return el('tr', {}, [
        el('td', { style: 'font-weight:500;', text: r.exercise }),
        el('td', { style: 'color:var(--ink-2);', text: r.athlete }),
        el('td', { style: 'color:var(--ink-2);', text: r.category }),
        el('td', { class: 'is-num', text: String(r.sets) }),
        el('td', { class: 'is-num', text: fmt(r.reps) }),
        el('td', { class: 'is-num', text: r.peakWeightKg > 0 ? fmt(r.peakWeightKg, r.peakWeightKg % 1 ? 1 : 0) : 'BW' }),
        el('td', { class: 'is-num' }, el('span', { class: 'inline-bar-cell' }, [
          el('span', { class: 'inline-bar-track', 'aria-hidden': 'true' },
            el('span', { class: 'inline-bar-fill', style: `width:${(r.totalVolKg / maxVol) * 100}%` })
          ),
          el('span', { text: fmt(r.totalVolKg, 1) }),
        ])),
        el('td', { class: 'is-num', style: `color:${deltaColor};font-weight:500;`, text: deltaStr }),
        el('td', {}, makeSparkline(r.setWeights)),
      ]);
    }));

    scrollRegion.appendChild(el('table', { class: 'data-table' }, [thead, tbody]));
    host.innerHTML = '';
    host.appendChild(scrollRegion);
    host.appendChild(el('p', { class: 'mono-meta hm-mobile-cue', text: 'Swipe table horizontally to compare metrics & sparklines →' }));
  }

  searchInput.addEventListener('input', () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      searchQuery = searchInput.value;
      draw();
    }, 120);
  }, { signal });

  filterBar.querySelectorAll('[data-mregion]').forEach((btn) => {
    btn.addEventListener('click', () => {
      scopeFilter = btn.getAttribute('data-mregion') || 'All';
      filterBar.querySelectorAll('[data-mregion]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      draw();
    });
  });

  csvBtn.onclick = () => {
    const rows = getFilteredSorted();
    const header = ['Exercise', 'Athlete', 'Category', 'Sets', 'Reps', 'Peak Weight (kg)', 'Total Volume (kg)', 'Wk1 Peak (kg)', 'Wk2 Peak (kg)', 'Wk1->Wk2 Delta (kg)'];
    const lines = [header.join(',')].concat(rows.map((r) => [
      `"${r.exercise}"`,
      `"${r.athlete}"`,
      `"${r.category}"`,
      r.sets,
      r.reps,
      r.peakWeightKg,
      r.totalVolKg.toFixed(1),
      r.w1PeakKg ?? '',
      r.w2PeakKg ?? '',
      r.deltaKg ?? '',
    ].join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'powerlifting-exercise-index.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  draw();
}
