import {
  type DashboardData,
  buildDashboardData,
  parsePowerliftingCsv,
} from './utils/powerlifting';
import { REDUCED_MOTION, countUp, fmt, initTooltip } from './utils/dom';
import {
  initRepZones,
  renderAthleteTable,
  renderDumbbell,
  renderMatrix,
  renderStackBar,
  renderTrajectoryAndTimeline,
} from './charts/core';
import {
  initAthleteShareBars,
  renderExerciseIndexTable,
  renderHeatmap,
  renderIntensityDiverging,
  renderScatter,
  renderVolumeColumns,
  renderWaffle,
} from './charts/advanced';
import {
  initPager,
  initReveal,
  initScrollLoop,
  initShortcuts,
  initThemePanel,
} from './ui/shell';

const DEFAULT_CSV_URL = './assets/aistudio/Powerlifting_Session_Records_BMS_Sai_Sasi-v12_cff36540.csv';

function updateHeroSummary(data: DashboardData, animateNumbers: boolean) {
  const s = data.summary;
  const mastheadMeta = document.getElementById('heroMastheadMeta');
  if (mastheadMeta) {
    mastheadMeta.textContent = `Powerlifting Block (${s.dateRangeLabel}) · ${s.athletes.join(', ')} · ${fmt(s.totalWorkingSets)} working sets · 7 WCAG AA Themes`;
  }

  const kpiSets = document.getElementById('kpiSets');
  const kpiVolume = document.getElementById('kpiVolume');
  const kpiReps = document.getElementById('kpiReps');
  const kpiPeak = document.getElementById('kpiPeak');
  const kpiPeakDelta = document.getElementById('kpiPeakDelta');

  const setNum = (node: HTMLElement | null, val: number, decimals = 0, labelSuffix = '') => {
    if (!node) return;
    node.setAttribute('data-countup', String(val));
    node.setAttribute('data-decimals', String(decimals));
    node.textContent = fmt(val, decimals);
    const parent = node.closest('.kpi-num');
    if (parent) parent.setAttribute('aria-label', `${fmt(val, decimals)}${labelSuffix}`);
    if (animateNumbers && !REDUCED_MOTION) countUp(node);
  };

  setNum(kpiSets, s.totalWorkingSets, 0);
  setNum(kpiVolume, Math.round(s.totalVolumeKg), 0, ' kg');
  setNum(kpiReps, s.totalReps, 0);
  setNum(kpiPeak, s.peakWeightKg, s.peakWeightKg % 1 ? 1 : 0, ' kg');
  if (kpiPeakDelta) {
    kpiPeakDelta.textContent = s.peakPct1rm > 0
      ? `Peak ${fmt(s.peakPct1rm, 1)}% 1RM`
      : `${fmt(s.avgRepsPerSet, 1)} reps/set`;
  }

  const s08Heavy = document.getElementById('s08StatHeavy');
  const s08Mod = document.getElementById('s08StatMod');
  const s08Warm = document.getElementById('s08StatWarm');
  const wAll = data.waffle.All;
  if (s08Heavy) s08Heavy.textContent = `${wAll.heavy} %`;
  if (s08Mod) s08Mod.textContent = `${wAll.moderate} %`;
  if (s08Warm) s08Warm.textContent = `${wAll.warm} %`;

  const wStatCap = document.getElementById('waffleStatCap');
  if (wStatCap) {
    wStatCap.textContent = `in 100 main-lift sets reach ≥70% 1RM working intensity`;
  }
}

function resetInteractiveControls() {
  document.querySelectorAll('[data-matrix-mode]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-matrix-mode') === 'all'));
  });
  document.querySelectorAll('[data-dumb-sort]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-dumb-sort') === 'w2'));
  });
  document.querySelectorAll('[data-vol-mode]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-vol-mode') === 'abs'));
  });
  document.querySelectorAll('[data-likert-sort]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-likert-sort') === 'original'));
  });

  const hmSlider = document.getElementById('hmThreshold') as HTMLInputElement | null;
  const hmVal = document.getElementById('hmThresholdVal');
  if (hmSlider) hmSlider.value = '0';
  if (hmVal) hmVal.textContent = '0';

  const scSlider = document.getElementById('scatterMinScore') as HTMLInputElement | null;
  const scVal = document.getElementById('scatterMinVal');
  const scToggle = document.getElementById('scatterTrendToggle') as HTMLInputElement | null;
  if (scSlider) scSlider.value = '0';
  if (scVal) scVal.textContent = '0';
  if (scToggle) scToggle.checked = true;

  const marketSearch = document.getElementById('marketSearch') as HTMLInputElement | null;
  if (marketSearch) marketSearch.value = '';
}

function fitBand() {
  const band = document.querySelector('.band') as HTMLElement | null;
  if (!band) return;
  band.classList.remove('band--hide-label', 'band--hide-folio');
  if (window.innerWidth >= 768 && window.innerWidth < 1024) {
    const inner = band.querySelector('.band-inner') as HTMLElement | null;
    if (inner && inner.scrollWidth > inner.clientWidth + 2) {
      band.classList.add('band--hide-label');
      if (inner.scrollWidth > inner.clientWidth + 2) {
        band.classList.add('band--hide-folio');
      }
    }
  }
}

async function boot() {
  const tooltip = initTooltip();
  const pager = initPager();

  let defaultCsvText = '';
  let currentAbort: AbortController | null = null;
  let currentRegOnScroll: ((secEl: HTMLElement) => void) | null = null;
  let revealCallbacks: Record<string, () => void> = {};

  function mountDashboard(data: DashboardData, isReload: boolean) {
    if (currentAbort) currentAbort.abort();
    currentAbort = new AbortController();
    const { signal } = currentAbort;

    resetInteractiveControls();
    updateHeroSummary(data, isReload);

    const matrix = renderMatrix(data, tooltip, signal);
    const stackBar = renderStackBar(data, tooltip, signal);
    renderAthleteTable(data, (ath) => matrix.highlightAthlete(ath));
    const dumbbell = renderDumbbell(data, tooltip, signal);
    const repBars = initRepZones(data, tooltip);
    const traj = renderTrajectoryAndTimeline(data, tooltip, signal);
    const volCols = renderVolumeColumns(data, tooltip, signal);
    renderHeatmap(data, tooltip, signal);
    renderWaffle(data, tooltip);
    const diverging = renderIntensityDiverging(data, tooltip, signal);
    renderScatter(data, tooltip, signal);
    const shareBars = initAthleteShareBars(data, tooltip);
    renderExerciseIndexTable(data, signal);

    currentRegOnScroll = traj.onScroll;
    revealCallbacks = {
      s01: () => matrix.reveal(),
      s02: () => stackBar.reveal(),
      s03: () => dumbbell.reveal(),
      s04: () => repBars.reveal(),
      s06: () => volCols.reveal(),
      s08: () => diverging.reveal(),
      s10: () => shareBars.reveal(),
    };

    if (isReload) {
      document.querySelectorAll('[data-reveal].is-in').forEach((sec) => {
        const cb = revealCallbacks[sec.id];
        if (cb) cb();
      });
    }
  }

  let initialData: DashboardData;
  try {
    const resp = await fetch(DEFAULT_CSV_URL);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    defaultCsvText = await resp.text();
    initialData = buildDashboardData(parsePowerliftingCsv(defaultCsvText));
  } catch (err) {
    const host = document.getElementById('chart01');
    if (host) {
      host.innerHTML = `<div class="empty-state"><span>Could not load session CSV records (${err instanceof Error ? err.message : 'Network error'}). Upload a CSV file in the Control panel.</span></div>`;
    }
    return;
  }

  mountDashboard(initialData, false);

  initReveal({
    s01: () => revealCallbacks.s01?.(),
    s02: () => revealCallbacks.s02?.(),
    s03: () => revealCallbacks.s03?.(),
    s04: () => revealCallbacks.s04?.(),
    s06: () => revealCallbacks.s06?.(),
    s08: () => revealCallbacks.s08?.(),
    s10: () => revealCallbacks.s10?.(),
  });

  // Trigger visible above-the-fold sections immediately on mount
  const hero = document.getElementById('s01');
  if (hero) {
    hero.classList.add('is-in');
    revealCallbacks.s01?.();
  }

  initScrollLoop(() => currentRegOnScroll);

  const themePanel = initThemePanel(
    pager,
    tooltip,
    (csvText) => {
      const parsed = parsePowerliftingCsv(csvText);
      const nextData = buildDashboardData(parsed);
      mountDashboard(nextData, true);
    },
    () => {
      if (!defaultCsvText) return;
      const nextData = buildDashboardData(parsePowerliftingCsv(defaultCsvText));
      mountDashboard(nextData, true);
    }
  );

  initShortcuts(pager, themePanel, tooltip);
  fitBand();
  window.addEventListener('resize', fitBand);
  document.fonts?.ready?.then(() => fitBand());
}

boot();
