import Panzoom from '@panzoom/panzoom';
import type { Board, Boulder, Hold } from './types';
import { escapeHtml } from './utils';

/**
 * Holds closer than this (in image percent) are treated as the same physical
 * hold marked by several boulders. About a third of a marker's width.
 */
const SAME_HOLD_DISTANCE = 1.2;

type HoldType = Hold['type'];

/** Outermost ring first when one hold has several roles */
const TYPE_ORDER: HoldType[] = ['start', 'top', 'feet-only', 'middle'];

type Filter = HoldType | 'all';

/**
 * Filter buttons, colored like the hold type buttons in the Set boulders form
 * (selected one gets the same white ring), plus "All" in neutral gray
 */
const FILTERS: { filter: Filter; label: string; classes: string }[] = [
  { filter: 'all', label: 'All', classes: 'bg-gray-600 hover:bg-gray-500 active:bg-gray-700' },
  { filter: 'start', label: 'Start', classes: 'bg-green-600 hover:bg-green-700 active:bg-green-800' },
  { filter: 'feet-only', label: 'Feet Only', classes: 'bg-yellow-600 hover:bg-yellow-700 active:bg-yellow-800' },
  { filter: 'middle', label: 'Middle', classes: 'bg-white hover:bg-gray-200 active:bg-gray-300 text-gray-900' },
  { filter: 'top', label: 'Top', classes: 'bg-red-500 hover:bg-red-600 active:bg-red-700' },
];

/** Marker width in image percent (matches .hold-marker), and the step inward per extra role */
const MARKER_WIDTH = 3.8;
const RING_STEP = 0.8;

/** A physical hold on the wall and every role boulders use it in */
interface MarkedHold {
  x: number;
  y: number;
  types: Set<HoldType>;
}

/**
 * Every hold used by any of the given boulders. Holds that several boulders
 * marked on the same spot are merged into one, keeping all their roles.
 */
function getAllMarkedHolds(boulders: Boulder[]): MarkedHold[] {
  const result: MarkedHold[] = [];
  for (const boulder of boulders) {
    for (const hold of boulder.holds) {
      const same = result.find(
        (h) => Math.hypot(h.x - hold.x, h.y - hold.y) < SAME_HOLD_DISTANCE,
      );
      if (same) {
        same.types.add(hold.type);
      } else {
        result.push({ x: hold.x, y: hold.y, types: new Set([hold.type]) });
      }
    }
  }
  return result;
}

/**
 * Markers for one physical hold: a ring in its type color per role (or only
 * the filtered role), concentric and shrinking inward so no role hides another.
 */
function renderMarkers(hold: MarkedHold, filter: Filter): string {
  return TYPE_ORDER.filter((t) => hold.types.has(t) && (filter === 'all' || t === filter))
    .map((type, i) => `<div class="hold-marker ${type}" style="left: ${hold.x}%; top: ${hold.y}%; width: ${MARKER_WIDTH - i * RING_STEP}%;"></div>`)
    .join('');
}

/**
 * Open the admin window showing every hold marked by any boulder on the
 * board, in hold-type colors like the main board. A hold used in several
 * roles gets one concentric ring per role. Filter buttons narrow it down to
 * one hold type. Same on desktop and mobile: full-screen on phones, a large
 * window on desktop. Closed with ✕, Escape, a click outside, or Back.
 */
export function openAllHoldsModal(board: Board, boulders: Boulder[]): void {
  const holds = getAllMarkedHolds(boulders);
  let filter: Filter = 'all';

  const overlay = document.createElement('div');
  overlay.className = 'fixed inset-0 bg-black/80 z-50 flex items-center justify-center md:p-4';
  overlay.innerHTML = `
    <div data-panel class="bg-gray-900 text-white md:rounded-lg shadow-2xl w-full h-full md:max-w-6xl md:h-[90vh] flex flex-col p-2 md:p-3">
      <div class="flex items-center gap-3 pb-2">
        <div class="flex-1 min-w-0">
          <h2 class="font-bold text-base md:text-lg truncate">All marked holds</h2>
          <p class="text-sm text-gray-400"><span data-count></span> holds on ${boulders.length} boulders · board ${escapeHtml(board.version)}</p>
        </div>
        <button data-close class="p-2 -m-1 text-gray-300 hover:text-white active:text-gray-400" title="Close" aria-label="Close">
          <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div data-filters class="flex flex-wrap gap-2 pb-2">
        ${FILTERS.map((f) => `
          <button type="button" data-filter="${f.filter}" class="px-3 py-1 rounded font-medium text-xs md:text-sm ${f.classes}">${f.label}</button>
        `).join('')}
      </div>
      <div data-frame class="flex-1 min-h-0 border-4 border-gray-700 rounded-lg overflow-hidden relative bg-gray-950">
        <div data-pz class="spraywall-container h-full w-full flex items-center justify-center">
          <div style="position: relative; display: inline-block;">
            <img src="${escapeHtml(board.imageUrl)}" alt="Spraywall with all marked holds" class="spraywall-image" style="display: block;" />
            <div data-holds class="holds-overlay absolute top-0 left-0 pointer-events-none" style="width: 100%; height: 100%;"></div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const holdsEl = overlay.querySelector('[data-holds]') as HTMLElement;
  const countEl = overlay.querySelector('[data-count]') as HTMLElement;

  /** Draw the markers and count for the current filter, and mark the selected button */
  function render(): void {
    const shown = holds.filter((h) => filter === 'all' || h.types.has(filter));
    holdsEl.innerHTML = shown.map((h) => renderMarkers(h, filter)).join('');
    countEl.textContent = String(shown.length);
    overlay.querySelectorAll<HTMLElement>('[data-filter]').forEach((btn) => {
      const selected = btn.dataset.filter === filter;
      // Offset ring so the selection also shows on the white Middle button
      btn.classList.toggle('ring-2', selected);
      btn.classList.toggle('ring-white', selected);
      btn.classList.toggle('ring-offset-2', selected);
      btn.classList.toggle('ring-offset-gray-900', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
  }
  render();

  overlay.querySelector('[data-filters]')!.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('[data-filter]') as HTMLElement | null;
    if (!btn) return;
    filter = btn.dataset.filter as Filter;
    render();
  });

  const frame = overlay.querySelector('[data-frame]') as HTMLElement;
  const pzEl = overlay.querySelector('[data-pz]') as HTMLElement;
  const img = overlay.querySelector('img') as HTMLImageElement;
  let panzoom: ReturnType<typeof Panzoom> | null = null;
  let closed = false;

  // Zoom/pan like the main board; start with the whole wall in view
  const initPanzoom = () => {
    if (closed) return;
    panzoom = Panzoom(pzEl, { maxScale: 8, cursor: 'grab', canvas: true, step: 0.1 });
    const imgWidth = img.clientWidth || img.naturalWidth;
    const imgHeight = img.clientHeight || img.naturalHeight;
    if (frame.clientWidth && frame.clientHeight && imgWidth && imgHeight) {
      const fitScale = Math.min(frame.clientWidth / imgWidth, frame.clientHeight / imgHeight);
      panzoom.setOptions({ minScale: fitScale * 0.9 });
      panzoom.zoom(fitScale, { animate: false });
    }
  };
  if (img.complete && img.naturalWidth > 0) {
    initPanzoom();
  } else {
    img.addEventListener('load', initPanzoom, { once: true });
  }
  const onWheel = (e: WheelEvent) => panzoom?.zoomWithWheel(e, { step: 0.1 });
  frame.addEventListener('wheel', onWheel);

  // Back button / gesture closes the window (handy on phones)
  history.pushState({ spraywallAllHolds: true }, '');
  let historyEntry = true;

  function close(): void {
    if (closed) return;
    closed = true;
    panzoom?.destroy();
    overlay.remove();
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('popstate', onPopState);
    if (historyEntry) {
      historyEntry = false;
      history.back();
    }
  }
  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') close();
  }
  function onPopState(): void {
    historyEntry = false; // the entry is already gone
    close();
  }

  const closeBtn = overlay.querySelector('[data-close]') as HTMLButtonElement;
  closeBtn.addEventListener('click', close);
  // Move focus into the window, so Enter/Space can't re-trigger the button
  // that opened it (it keeps focus behind the overlay otherwise)
  closeBtn.focus();

  // Click on the dimmed area outside the window (desktop). Only when the press
  // also started there: a pan that starts on the wall and ends outside the
  // window is reported as a click on the overlay too.
  let pressedOnBackdrop = false;
  overlay.addEventListener('pointerdown', (e) => {
    pressedOnBackdrop = e.target === overlay;
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay && pressedOnBackdrop) close();
  });
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('popstate', onPopState);
}
