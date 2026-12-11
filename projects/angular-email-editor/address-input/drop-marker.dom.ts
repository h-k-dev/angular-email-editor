/** Where a drag over an input would land — the index in its list — and the
    line drawn there, in the chip list's own coordinates. */
export interface DropMarker {
  index: number;
  x: number;
  y: number;
  height: number;
}

/**
 * Measures where a drop at `pointer` lands inside an address input's chip
 * list, in reading order: before the first entry that starts after the
 * pointer — on a later line, or on its line past the pointer's side of the
 * entry's middle — else at the end. Computes the line coordinates midway
 * between two entries on one line, or just outside the entry at a line's
 * start or end.
 *
 * Returns `null` if the expected chip-list DOM slots are absent.
 */
export function measureDropMarker(
  host: HTMLElement,
  pointer: { readonly x: number; readonly y: number },
  places: number,
): DropMarker | null {
  const list = host.querySelector<HTMLElement>('[data-slot=chips]');
  if (!list) return null;

  const box = list.getBoundingClientRect();
  const rtl = getComputedStyle(list).direction === 'rtl';
  const { x, y } = pointer;
  const chips = [...list.querySelectorAll(':scope > [email-address-chip]')];
  // Only the chips before the draft are places; the draft is not.
  const rects = chips.slice(0, places).map((chip) => chip.getBoundingClientRect());
  let index = rects.findIndex(
    (r) =>
      y < r.top || (y <= r.bottom && (rtl ? x > r.left + r.width / 2 : x < r.left + r.width / 2)),
  );

  if (index < 0) index = rects.length;

  // A flush chip's surface starts before its box (`flush`): the places
  // are measured off what is seen.
  const hang = chips[0]
    ? Math.max(0, -parseFloat(getComputedStyle(chips[0], '::before').insetInlineStart) || 0)
    : 0;
  const start = (r: DOMRect) => (rtl ? r.right + hang : r.left - hang);
  const end = (r: DOMRect) => (rtl ? r.left : r.right);
  // At a line's start or end the line stands a gap off the entry, as Gmail's does.
  const out = rtl ? 4 : -4;
  const at = rects[index];
  const before = rects[index - 1];
  let line: { x: number; top: number; height: number };

  if (at && before && Math.abs(before.top - at.top) < 1) {
    line = { x: (end(before) + start(at)) / 2, top: at.top, height: at.height };
  } else if (at) {
    line = { x: start(at) + out, top: at.top, height: at.height };
  } else if (before) {
    line = { x: end(before) - out, top: before.top, height: before.height };
  } else {
    // No chip yet: at the start — of the draft, if the row was left with one.
    const anchor = chips[0] ?? list.querySelector('[data-slot=entry]');
    if (!anchor) return null;

    const first = anchor.getBoundingClientRect();

    line = { x: start(first) + (chips[0] ? out : 0), top: first.top, height: first.height };
  }

  return { index, x: line.x - box.left, y: line.top - box.top, height: line.height };
}
