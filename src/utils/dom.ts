export const REDUCED_MOTION = typeof window !== 'undefined'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function fmt(val: number, dec = 0): string {
  return new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  }).format(val);
}

export function scaleLinear(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  const span = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / span) * (r1 - r0);
}

export type ChildInput = string | Node | null | undefined | Array<string | Node | null | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | null | undefined> = {},
  children: ChildInput = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') node.textContent = String(v);
    else if (k === 'html') node.innerHTML = String(v);
    else if (k === 'class') node.className = String(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child !== null && child !== undefined) {
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

export function svg(
  tag: string,
  attrs: Record<string, string | number | null | undefined> = {},
  children: ChildInput = []
): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'text') node.textContent = String(v);
    else node.setAttribute(k, String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child !== null && child !== undefined) {
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

export interface TooltipInfo {
  cat?: string;
  val?: string;
  sub?: string;
}

export interface TooltipController {
  show: (owner: Element | null, data: TooltipInfo, pointerEvent?: PointerEvent) => void;
  hide: () => void;
}

export function initTooltip(): TooltipController {
  const tt = document.getElementById('tt') as HTMLElement;
  const ttCat = document.getElementById('ttCat') as HTMLElement;
  const ttVal = document.getElementById('ttVal') as HTMLElement;
  const ttSub = document.getElementById('ttSub') as HTMLElement;
  const live = document.getElementById('liveRegion') as HTMLElement;
  let activeOwner: Element | null = null;

  function clampPosition(x: number, y: number) {
    const pad = 12;
    const rect = tt.getBoundingClientRect();
    const maxX = window.innerWidth - rect.width - pad;
    const maxY = window.innerHeight - rect.height - pad;
    return {
      x: Math.max(pad, Math.min(x, maxX)),
      y: Math.max(48, Math.min(y, maxY)),
    };
  }

  function show(owner: Element | null, data: TooltipInfo, pointerEvent?: PointerEvent) {
    if (activeOwner && activeOwner !== owner) {
      activeOwner.removeAttribute('aria-describedby');
    }
    activeOwner = owner;
    ttCat.textContent = data.cat || '';
    ttVal.textContent = data.val || '';
    ttSub.textContent = data.sub || '';
    tt.hidden = false;
    tt.classList.add('is-visible');
    if (owner) owner.setAttribute('aria-describedby', 'tt');
    live.textContent = [data.cat, data.val, data.sub].filter(Boolean).join('. ');

    let x: number;
    let y: number;
    if (pointerEvent && typeof pointerEvent.clientX === 'number') {
      const rect = tt.getBoundingClientRect();
      if (pointerEvent.pointerType === 'touch') {
        x = pointerEvent.clientX - rect.width / 2;
        y = pointerEvent.clientY - rect.height - 24;
        if (y < 48) {
          y = pointerEvent.clientY + 24;
        }
      } else {
        x = pointerEvent.clientX + 16;
        y = pointerEvent.clientY + 16;
        if (x + rect.width > window.innerWidth - 12) {
          x = pointerEvent.clientX - rect.width - 16;
        }
        if (y + rect.height > window.innerHeight - 12) {
          y = pointerEvent.clientY - rect.height - 16;
        }
      }
    } else if (owner) {
      const or = owner.getBoundingClientRect();
      const tr = tt.getBoundingClientRect();
      x = or.left + or.width / 2 - tr.width / 2;
      y = or.top - tr.height - 10;
      if (y < 48) y = or.bottom + 10;
    } else {
      x = 16;
      y = 56;
    }
    const pos = clampPosition(x, y);
    tt.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`;
  }

  function hide() {
    if (activeOwner) {
      activeOwner.removeAttribute('aria-describedby');
      activeOwner = null;
    }
    tt.classList.remove('is-visible');
    tt.hidden = true;
  }

  window.addEventListener('scroll', hide, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (activeOwner && e.target instanceof Node && !activeOwner.contains(e.target) && !tt.contains(e.target)) {
      hide();
    }
  });

  return { show, hide };
}

export interface FigureColumn {
  label: string;
  num?: boolean;
}

export interface FigureCaptionOptions {
  fig: string;
  caption: string;
  source?: string;
  cols: FigureColumn[];
  rows?: Array<Array<string | number>>;
  getRows?: () => Array<Array<string | number>>;
}

export function renderFigureCaption(targetId: string, opts: FigureCaptionOptions) {
  const host = document.getElementById(targetId);
  if (!host) return { refreshTable: () => {} };
  const tblId = `${targetId}-tbl`;
  const btn = el('button', {
    type: 'button',
    class: 'fig-table-btn',
    'aria-expanded': 'false',
    'aria-controls': tblId,
    text: 'Show data table ↓',
  });
  const wrap = el('div', { class: 'fig-table-wrap', id: tblId, hidden: '' });

  function buildTable() {
    wrap.innerHTML = '';
    const rows = typeof opts.getRows === 'function' ? opts.getRows() : (opts.rows ?? []);
    const thead = el('thead', {}, el('tr', {}, opts.cols.map((c) =>
      el('th', { class: c.num ? 'is-num' : '', scope: 'col', text: c.label })
    )));
    const tbody = el('tbody', {}, rows.map((r) =>
      el('tr', {}, r.map((cell, idx) =>
        el('td', { class: opts.cols[idx] && opts.cols[idx].num ? 'is-num' : '', text: String(cell) })
      ))
    ));
    wrap.appendChild(el('table', { class: 'data-table' }, [thead, tbody]));
  }

  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') === 'true';
    if (!open) buildTable();
    btn.setAttribute('aria-expanded', String(!open));
    btn.textContent = open ? 'Show data table ↓' : 'Hide data table ↑';
    wrap.hidden = open;
  });

  const cap = el('div', { class: 'fig-caption' }, [
    el('div', { class: 'fig-meta' }, [
      el('span', { class: 'micro-upper', text: opts.fig }),
      el('span', { class: 'fig-text', text: opts.caption }),
      el('span', { class: 'mono-meta', text: opts.source || 'Source: Powerlifting Session Records (BMS, Sai & Sasi)' }),
    ]),
    btn,
  ]);
  host.innerHTML = '';
  host.appendChild(cap);
  host.appendChild(wrap);
  return {
    refreshTable: () => {
      if (btn.getAttribute('aria-expanded') === 'true') buildTable();
    },
  };
}

export function countUp(node: Element) {
  const raw = node.getAttribute('data-countup');
  if (!raw) return;
  const target = parseFloat(raw);
  const decimals = parseInt(node.getAttribute('data-decimals') || '0', 10);
  if (Number.isNaN(target)) return;
  if (REDUCED_MOTION) {
    node.textContent = fmt(target, decimals);
    return;
  }
  const dur = 1100;
  const start = performance.now();
  function tick(now: number) {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = fmt(target * eased, decimals);
    if (t < 1) requestAnimationFrame(tick);
    else node.textContent = fmt(target, decimals);
  }
  requestAnimationFrame(tick);
}
