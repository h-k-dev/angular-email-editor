/** Attributes stripped from the cloned chip so the drag image always
    renders as a plain pill, regardless of transient host state. */
const TRANSIENT_ATTRS = ['id', 'data-inline', 'aria-current', 'data-dragging'];

/**
 * Sets the drag image for a chip: an engine snapshots the chip's own box,
 * cutting off whatever it draws outside it — a picked chip's ring. So it
 * gets a copy, as a plain pill (not inline, not picked), inside a frame
 * with room around it, laid over the chip exactly for the snapshot and
 * gone on the next task. On screen, not off it: WebKit snapshots only what
 * it can paint.
 */
export function setChipDragImage(
  host: HTMLElement,
  transfer: DataTransfer,
  event: DragEvent,
): void {
  if (typeof transfer.setDragImage !== 'function') return;

  const box = host.getBoundingClientRect();
  const room = 4;
  const frame = document.createElement('div');

  frame.style.cssText =
    `position: fixed; left: ${box.left - room}px; top: ${box.top - room}px; ` +
    `padding: ${room}px; z-index: 2147483647; pointer-events: none;`;

  const copy = host.cloneNode(true) as HTMLElement;

  for (const name of TRANSIENT_ATTRS) copy.removeAttribute(name);
  copy.style.display = 'inline-flex';
  frame.append(copy);
  document.body.append(frame);
  transfer.setDragImage(frame, event.clientX - box.left + room, event.clientY - box.top + room);
  setTimeout(() => frame.remove());
}
