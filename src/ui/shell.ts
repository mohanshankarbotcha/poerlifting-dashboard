import { REDUCED_MOTION, TooltipController, countUp, el } from '../utils/dom';

export interface SectionMeta {
  id: string;
  num: string;
  short: string;
  folioL: string;
  folioR: string;
}

export const SECTIONS: SectionMeta[] = [
  { id: 's01', num: '01', short: 'Overview', folioL: '002', folioR: '003' },
  { id: 's02', num: '02', short: 'Breakdown', folioL: '010', folioR: '011' },
  { id: 's03', num: '03', short: 'Progression', folioL: '018', folioR: '019' },
  { id: 's04', num: '04', short: 'Rep Zones', folioL: '026', folioR: '027' },
  { id: 's05', num: '05', short: 'Trajectory', folioL: '034', folioR: '035' },
  { id: 's06', num: '06', short: 'Session Load', folioL: '042', folioR: '043' },
  { id: 's07', num: '07', short: 'Heatmap', folioL: '050', folioR: '051' },
  { id: 's08', num: '08', short: 'Intensity', folioL: '058', folioR: '059' },
  { id: 's09', num: '09', short: '1RM Curve', folioL: '066', folioR: '067' },
  { id: 's10', num: '10', short: 'Exercise Log', folioL: '074', folioR: '075' },
];

export function initPager() {
  const links = Array.from(document.querySelectorAll('.pager-link'));
  const circle = document.getElementById('pagerCircle') as HTMLElement;
  const folioL = document.getElementById('bandFolioLeft') as HTMLElement;
  const folioR = document.getElementById('bandFolioRight') as HTMLElement;
  const bandTitle = document.getElementById('bandTitle') as HTMLElement;
  const mobileNum = document.getElementById('pagerMobileNum') as HTMLElement;
  const toggleBtn = document.getElementById('pagerToggle') as HTMLButtonElement;
  const dropdown = document.getElementById('pagerMenu') as HTMLElement;
  const dropdownList = document.getElementById('pagerDropdownList') as HTMLElement;
  const prevBtn = document.getElementById('pagerPrev') as HTMLButtonElement;
  const nextBtn = document.getElementById('pagerNext') as HTMLButtonElement;
  const sections = SECTIONS.map((s) => document.getElementById(s.id) as HTMLElement);
  let activeIdx = 0;

  dropdownList.innerHTML = '';
  SECTIONS.forEach((s, idx) => {
    const a = el('a', { href: `#${s.id}`, 'data-msec': idx }, [
      el('span', { class: 'num', text: s.num }),
      el('span', { text: s.short }),
    ]);
    a.addEventListener('click', (e) => {
      e.preventDefault();
      closeDropdown();
      jumpTo(idx);
    });
    dropdownList.appendChild(el('li', {}, a));
  });

  function updateCircle(idx: number) {
    const target = links[idx];
    if (!target || !circle) return;
    const x = idx * 24 + 2;
    circle.style.transform = `translate3d(${x}px, 0, 0)`;
  }

  function setActive(idx: number, updateHash = true) {
    if (idx < 0 || idx >= SECTIONS.length) return;
    const changed = idx !== activeIdx;
    activeIdx = idx;
    const sec = SECTIONS[idx];
    links.forEach((a, i) => {
      if (i === idx) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    dropdownList.querySelectorAll('a').forEach((a, i) => {
      if (i === idx) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    updateCircle(idx);
    folioL.textContent = sec.folioL;
    folioR.textContent = sec.folioR;
    mobileNum.textContent = sec.num;
    if (changed) {
      if (REDUCED_MOTION) {
        bandTitle.textContent = sec.short;
      } else {
        bandTitle.classList.add('is-fading');
        window.setTimeout(() => {
          bandTitle.textContent = sec.short;
          bandTitle.classList.remove('is-fading');
        }, 90);
      }
    }
    if (updateHash && window.location.hash !== `#${sec.id}`) {
      try {
        history.replaceState(null, '', `#${sec.id}`);
      } catch (_) {}
    }
  }

  function jumpTo(idx: number) {
    if (idx < 0 || idx >= sections.length) return;
    const secEl = sections[idx];
    const heading = secEl.querySelector('h1, h2') as HTMLElement | null;
    secEl.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
    if (heading) {
      window.setTimeout(() => {
        heading.focus({ preventScroll: true });
      }, REDUCED_MOTION ? 0 : 350);
    }
  }

  function openDropdown() {
    dropdown.hidden = false;
    toggleBtn.setAttribute('aria-expanded', 'true');
  }

  function closeDropdown(returnFocus = false) {
    if (dropdown.hidden) return;
    dropdown.hidden = true;
    toggleBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) toggleBtn.focus();
  }

  links.forEach((a, idx) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      jumpTo(idx);
    });
  });

  toggleBtn.addEventListener('click', () => {
    const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    if (expanded) closeDropdown();
    else openDropdown();
  });
  prevBtn.addEventListener('click', () => jumpTo(Math.max(0, activeIdx - 1)));
  nextBtn.addEventListener('click', () => jumpTo(Math.min(sections.length - 1, activeIdx + 1)));

  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const idx = parseInt(entry.target.getAttribute('data-sec-index') || '0', 10);
        if (!Number.isNaN(idx)) setActive(idx, true);
      }
    });
  }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
  sections.forEach((s) => io.observe(s));

  setActive(0, false);

  return {
    getActive: () => activeIdx,
    jumpTo,
    closeDropdown,
    isDropdownOpen: () => !dropdown.hidden,
  };
}

export function initReveal(callbacks: Record<string, () => void>) {
  const revealEls = Array.from(document.querySelectorAll('[data-reveal]'));
  const countEls = Array.from(document.querySelectorAll('[data-countup]'));

  if (REDUCED_MOTION) {
    revealEls.forEach((sec) => sec.classList.add('is-in'));
    Object.values(callbacks).forEach((fn) => {
      if (typeof fn === 'function') fn();
    });
    countEls.forEach(countUp);
    return;
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const sec = entry.target;
      sec.classList.add('is-in');
      io.unobserve(sec);
      const id = sec.id;
      if (callbacks[id]) callbacks[id]();
      sec.querySelectorAll('[data-countup]').forEach(countUp);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });

  revealEls.forEach((s) => io.observe(s));
}

export function initScrollLoop(getScrollHandler: () => ((secEl: HTMLElement) => void) | null) {
  const progressBar = document.getElementById('scrollProgress') as HTMLElement;
  const sec05 = document.getElementById('s05') as HTMLElement;
  let ticking = false;

  function frame() {
    ticking = false;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    progressBar.style.transform = `scaleX(${p.toFixed(4)})`;
    const fn = getScrollHandler();
    if (fn && sec05) fn(sec05);
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(frame);
    }
  }, { passive: true });
  frame();
}

export const THEMES = [
  { id: 'lavender-press', name: 'Lavender Press', desc: 'The house edition: violet masthead, lilac stock, vermilion signal.' },
  { id: 'newsprint', name: 'Newsprint', desc: 'Warm uncoated stock, black masthead, cobalt and brick inks.' },
  { id: 'night-edition', name: 'Night Edition', desc: 'Charcoal pages and an amber masthead for after-hours reading.' },
  { id: 'gazette-mono', name: 'Gazette Mono', desc: 'Black on white; greys carry the data, labels carry the meaning.' },
  { id: 'swiss-poster', name: 'Swiss Poster', desc: 'International Style red and black with one cobalt counterpoint.' },
  { id: 'forest-ochre', name: 'Forest & Ochre', desc: 'Field-guide greens, ochre and rust on oat-coloured paper.' },
  { id: 'riso-pastel', name: 'Riso Pastel', desc: 'Two-drum risograph: fluoro pink and medium blue on cream.' },
];

export function initThemePanel(
  pager: ReturnType<typeof initPager>,
  tooltip: TooltipController,
  onCsvUpload: (csvText: string, fileName: string) => void,
  onCsvReset: () => void
) {
  const STORAGE_KEY = 'folio.theme.v1';
  const DEFAULT_THEME = 'lavender-press';
  const panel = document.getElementById('themePanel') as HTMLDialogElement;
  const inner = document.getElementById('themePanelInner') as HTMLElement;
  const btn = document.getElementById('themePanelBtn') as HTMLButtonElement;
  const closeBtn = document.getElementById('themePanelClose') as HTMLButtonElement;
  const list = document.getElementById('themeList') as HTMLElement;
  const resetBtn = document.getElementById('themeReset') as HTMLButtonElement;
  const storageNote = document.getElementById('themeStorageNote') as HTMLElement;
  const statusEl = document.getElementById('themeStatus') as HTMLElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const csvInput = document.getElementById('csvUploadInput') as HTMLInputElement | null;
  const csvResetBtn = document.getElementById('csvResetBtn') as HTMLButtonElement | null;
  const csvStatusEl = document.getElementById('csvStatusNote') as HTMLElement | null;

  let storageOk = true;
  try {
    const testKey = 'folio.theme.test';
    localStorage.setItem(testKey, '1');
    localStorage.removeItem(testKey);
  } catch (_) {
    storageOk = false;
  }
  if (!storageOk && storageNote) {
    storageNote.textContent = 'Not saved: storage unavailable';
  }

  list.innerHTML = '<legend class="sr-only">Colour theme</legend>';
  THEMES.forEach((t) => {
    const radio = el('input', { type: 'radio', name: 'theme', value: t.id, class: 'theme-radio' });
    const swatch = el('span', { class: 'theme-swatch', 'data-swatch': t.id, 'aria-hidden': 'true' }, [
      el('span', { class: 'sw-band' }),
      el('span', { class: 'sw-mid' }, [
        el('span', { class: 'sw-line' }),
        el('span', { class: 'sw-bars' }, [el('i'), el('i'), el('i')]),
      ]),
      el('span', { class: 'sw-ramp' }, [el('i'), el('i'), el('i'), el('i'), el('i'), el('i')]),
    ]);
    const body = el('span', { class: 'theme-opt-body' }, [
      swatch,
      el('span', { class: 'theme-opt-text' }, [
        el('span', { class: 'theme-opt-name', text: t.name }),
        el('span', { class: 'theme-opt-desc', text: t.desc }),
      ]),
      el('span', { class: 'theme-opt-mark', 'aria-hidden': 'true' }),
    ]);
    const label = el('label', { class: 'theme-opt' }, [radio, body]);
    list.appendChild(label);
  });

  const radios = Array.from(list.querySelectorAll('.theme-radio')) as HTMLInputElement[];
  let persistTimer: number | null = null;
  let fadeTimer: number | null = null;
  let lastFocus: HTMLElement | null = null;
  let closing = false;

  function syncThemeColorMeta() {
    if (!themeMeta) return;
    const bandColor = getComputedStyle(document.documentElement).getPropertyValue('--band').trim();
    if (bandColor) themeMeta.setAttribute('content', bandColor);
  }

  function applyTheme(id: string, opts: { announce?: boolean; persist?: boolean; remove?: boolean; immediate?: boolean } = {}) {
    const themeObj = THEMES.find((t) => t.id === id) || THEMES[0];
    const safeId = themeObj.id;
    document.documentElement.dataset.theme = safeId;
    radios.forEach((r) => { r.checked = r.value === safeId; });
    const isDefault = safeId === DEFAULT_THEME;
    resetBtn.disabled = isDefault;
    resetBtn.setAttribute('aria-disabled', String(isDefault));
    syncThemeColorMeta();

    if (opts.announce !== false) {
      statusEl.textContent = `Theme: ${themeObj.name}`;
    }
    document.dispatchEvent(new CustomEvent('folio:themechange', { detail: { id: safeId } }));

    if (opts.persist !== false && storageOk) {
      if (persistTimer !== null) window.clearTimeout(persistTimer);
      persistTimer = window.setTimeout(() => {
        try {
          if (opts.remove) localStorage.removeItem(STORAGE_KEY);
          else localStorage.setItem(STORAGE_KEY, safeId);
        } catch (_) {
          storageOk = false;
          if (storageNote) storageNote.textContent = 'Not saved: storage unavailable';
        }
      }, opts.immediate ? 0 : 150);
    }
  }

  function switchTheme(id: string, opts: { persist?: boolean; announce?: boolean; remove?: boolean; immediate?: boolean; force?: boolean } = {}) {
    const current = document.documentElement.dataset.theme || DEFAULT_THEME;
    if (current === id && !opts.force) return;
    if (REDUCED_MOTION) {
      applyTheme(id, opts);
      return;
    }
    const docWithVt = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (typeof docWithVt.startViewTransition === 'function') {
      try {
        docWithVt.startViewTransition(() => applyTheme(id, opts));
        return;
      } catch (_) {}
    }
    if (fadeTimer !== null) window.clearTimeout(fadeTimer);
    document.documentElement.classList.add('theme-fading');
    applyTheme(id, opts);
    fadeTimer = window.setTimeout(() => {
      document.documentElement.classList.remove('theme-fading');
    }, 450);
  }

  radios.forEach((r) => {
    r.addEventListener('change', () => {
      if (r.checked) switchTheme(r.value, { persist: true, announce: true });
    });
  });

  resetBtn.addEventListener('click', () => {
    switchTheme(DEFAULT_THEME, { persist: true, remove: true, immediate: true, announce: true });
  });

  if (csvInput) {
    csvInput.addEventListener('change', () => {
      const file = csvInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          try {
            onCsvUpload(reader.result, file.name);
            if (csvStatusEl) csvStatusEl.textContent = `Loaded: ${file.name}`;
            if (csvResetBtn) csvResetBtn.disabled = false;
          } catch (err) {
            if (csvStatusEl) csvStatusEl.textContent = err instanceof Error ? err.message : 'Invalid CSV format';
          }
        }
      };
      reader.readAsText(file);
    });
  }

  if (csvResetBtn) {
    csvResetBtn.addEventListener('click', () => {
      onCsvReset();
      if (csvInput) csvInput.value = '';
      if (csvStatusEl) csvStatusEl.textContent = 'Dataset: Powerlifting_Session_Records (BMS, Sai & Sasi)';
      csvResetBtn.disabled = true;
    });
  }

  function openPanel() {
    if (panel.open) return;
    closing = false;
    if (pager && pager.isDropdownOpen()) pager.closeDropdown(false);
    tooltip.hide();
    const ae = document.activeElement;
    lastFocus = (ae && ae !== document.body && ae !== document.documentElement && ae instanceof HTMLElement) ? ae : btn;
    document.documentElement.classList.add('panel-open');
    panel.showModal();
    btn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      panel.classList.add('is-open');
      const checked = panel.querySelector('.theme-radio:checked') as HTMLElement | null;
      (checked || radios[0])?.focus({ preventScroll: true });
    });
  }

  function finishClose() {
    if (!panel.open) return;
    panel.close();
    btn.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('panel-open');
    closing = false;
    const target = (lastFocus && lastFocus !== document.body && document.contains(lastFocus)) ? lastFocus : btn;
    if (target && typeof target.focus === 'function') target.focus();
  }

  function closePanel() {
    if (!panel.open || closing) return;
    closing = true;
    panel.classList.remove('is-open');
    let done = false;
    const onDone = (e: Event) => {
      if (e && e.target !== panel) return;
      if (done) return;
      done = true;
      panel.removeEventListener('transitionend', onDone);
      finishClose();
    };
    panel.addEventListener('transitionend', onDone);
    window.setTimeout(() => {
      if (!done) {
        done = true;
        panel.removeEventListener('transitionend', onDone);
        finishClose();
      }
    }, REDUCED_MOTION ? 140 : 300);
  }

  btn.addEventListener('click', () => {
    if (panel.open) closePanel();
    else openPanel();
  });
  closeBtn.addEventListener('click', closePanel);
  panel.addEventListener('cancel', (e) => {
    e.preventDefault();
    closePanel();
  });
  panel.addEventListener('click', (e) => {
    if (e.target !== panel) return;
    const rect = inner.getBoundingClientRect();
    const outside = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
    if (outside) closePanel();
  });

  const initial = document.documentElement.getAttribute('data-theme') || DEFAULT_THEME;
  applyTheme(initial, { persist: false, announce: false });

  return {
    isOpen: () => panel.open,
    open: openPanel,
    close: closePanel,
  };
}

export function initShortcuts(
  pager: ReturnType<typeof initPager>,
  themePanel: ReturnType<typeof initThemePanel>,
  tooltip: TooltipController
) {
  const gridOverlay = document.getElementById('gridOverlay') as HTMLElement;

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      tooltip.hide();
      if (pager.isDropdownOpen()) pager.closeDropdown(true);
      return;
    }
    if (themePanel && themePanel.isOpen()) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const key = e.key.toLowerCase();
    if (key === 'j') {
      e.preventDefault();
      pager.jumpTo(Math.min(SECTIONS.length - 1, pager.getActive() + 1));
    } else if (key === 'k') {
      e.preventDefault();
      pager.jumpTo(Math.max(0, pager.getActive() - 1));
    } else if (key === 'g') {
      e.preventDefault();
      gridOverlay.classList.toggle('is-on');
    } else if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      const idx = e.key === '0' ? 9 : parseInt(e.key, 10) - 1;
      pager.jumpTo(idx);
    }
  });
}
