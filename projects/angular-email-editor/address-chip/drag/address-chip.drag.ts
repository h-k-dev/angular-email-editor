import { Directive, ElementRef, booleanAttribute, inject, input, signal } from '@angular/core';
import { setChipDragImage } from './drag-image.dom';
import { HoldToCopy } from '../hold-to-copy/hold-to-copy';

/** The drag data type that carries a chip's address between address
    inputs — one entry, in header form, exactly as the list holds it. It is
    the only thing a chip's drag carries: no plain text, so no text field,
    editor or page drop zone can take it — a chip lands in an address input
    or nowhere. */
export const ADDRESS_DRAG_TYPE = 'application/x-email-address';

/**
 * Makes an address chip something to drag, when asked: by a mouse or a pen;
 * a touch keeps the press for the hold, so a phone's long-press never lifts
 * the chip instead of copying it. The drag carries the header form as
 * `ADDRESS_DRAG_TYPE` and nothing else — no text for another field to take
 * — allows copy and move, and cancels a hold in progress: the browser
 * starts a drag only once the press has moved, so the two gestures never
 * both happen. A drag from the remove control is no drag.
 *
 * What travels under the pointer is the chip as a pill, whole — a copy
 * with room around it, so no engine clips its edge or a ring it wears.
 * `data-dragging` marks the chip while it is in flight. Where the drag
 * lands, and whether the chip leaves its list, is the list's business.
 *
 * Behaviour only; the address chip wears it through `hostDirectives`.
 */
@Directive({
  selector: '[emailAddressChipDrag]',
  host: {
    '[attr.draggable]': 'draggable() && !touching() ? "true" : null',
    '[attr.data-dragging]': 'dragging() || null',
    '(pointerdown)': 'touching.set($event.pointerType === "touch")',
    '(dragstart)': 'onDragstart($event)',
    '(dragend)': 'dragging.set(false)',
  },
})
export class AddressChipDrag {
  /** The mailbox the drag carries, in header form. */
  readonly address = input.required<string>({ alias: 'emailAddressChipDrag' });

  /** The chip may be dragged. Off by default: a chip on its own has no
      list to leave; the address input turns it on for an editable list.
      Reflected as `draggable` for a mouse or pen, never for a touch. */
  readonly draggable = input(false, { transform: booleanAttribute });

  /** The last press was a touch: no drag, so the press stays the hold's. */
  protected readonly touching = signal(false);

  /** The chip is being dragged. Reflected as `data-dragging`. */
  protected readonly dragging = signal(false);

  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The hold on the same chip, when it has one: a drag ends it. */
  readonly #hold = inject(HoldToCopy, { self: true, optional: true });

  /** A drag begins: the address goes along in header form, as the
      library's own type only, and a hold in progress is over.
      Not from the remove control. */
  protected onDragstart(event: DragEvent): void {
    if ((event.target as Element | null)?.closest('[data-slot=trailing]')) {
      event.preventDefault();
      return;
    }

    this.#hold?.cancel();

    const transfer = event.dataTransfer;
    if (transfer) {
      transfer.setData(ADDRESS_DRAG_TYPE, this.address());
      transfer.effectAllowed = 'copyMove';
      setChipDragImage(this.#host, transfer, event);
    }

    this.dragging.set(true);
  }
}
