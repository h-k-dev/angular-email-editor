import { DestroyRef, Directive, ElementRef, computed, inject, signal } from '@angular/core';
import { ADDRESS_DRAG_TYPE } from '@h-k-dev/angular-email-editor/address-chip';
import { AddressDragGroup } from './address-drag-group';
import { DropMarker, measureDropMarker } from './drop-marker.dom';

/** A drop the target took, for the list to carry out. */
export interface AddressDrop {
  /** The chip dropped, in header form — or `''` for plain text. */
  entry: string;
  /** The plain text dropped from elsewhere, when no chip was. */
  text: string;
  /** Where it lands: before the entry at this index. */
  index: number;
  /** The chip is the list's own: a reorder. */
  own: boolean;
  /** A move, not a copy: a chip the list holds already is absorbed. */
  move: boolean;
}

/** The list a drop target works for: what it asks before a drop, and what
    it hands the drop to. The address input is one. */
export interface AddressDropList {
  /** Chips can be dragged out of the list, and dropped into it. */
  canDrag(): boolean;
  /** The cap is reached: a further address is refused. */
  full(): boolean;
  /** The list has this address already — in any case, under any name. */
  holds(address: string): boolean;
  /** Where the entry stands in the list, or -1. */
  indexOf(address: string): number;
  /** How many chips, from the start, are places a drop can land among: a
      draft at the end of the list is not one. */
  places(): number;
  /** Carries the drop out. True when the list changed. */
  take(drop: AddressDrop): boolean;
  /** A chip moved in from another list — or the entry that absorbed it. */
  arrived(address: string): void;
}

/** The chip drag in flight from an address input on this page: where it
    came from, and whether an address input took it as a move. The drag
    data can't be read until the drop, and `dropEffect` at the drag's end is
    not to be trusted (WebKit reports `all`): this is how a target refuses
    a duplicate before the drop and how the source learns to let go. */
let drag: {
  source: AddressDropTarget;
  group: AddressDragGroup | null;
  address: string;
  moved: boolean;
} | null = null;

/**
 * Makes an address input a place chips are dragged to, and from: it judges
 * a drag over the control — a chip of the same group, or plain text from
 * elsewhere — says where the drop would land (`marker`, a line between two
 * chips; the host carries `data-dropping` meanwhile), and hands the drop
 * to the list it works for. Nothing moves while a drag is over it.
 *
 * It holds no list. The address input wears it through `hostDirectives`
 * and `connect()`s itself: the list answers what it holds and whether it
 * is full, and carries the drop out — the rules of the list stay the
 * list's. The chips' own `dragstart` and `dragend` are passed in through
 * `start()` and `end()`.
 */
@Directive({
  selector: '[emailAddressDropTarget]',
  host: {
    '[attr.data-dropping]': 'dropping() || null',
    '(dragenter)': 'onDragover($event)',
    '(dragover)': 'onDragover($event)',
    '(dragleave)': 'onDragleave($event)',
    '(drop)': 'onDrop($event)',
  },
})
export class AddressDropTarget {
  /** Where a drag over the control would land: the index in the list, and
      the line drawn there — in the chip list's own coordinates. Null while
      no drag the list would take is over it. Drawn on top, out of the
      flow, so nothing moves under the pointer. */
  readonly marker = signal<DropMarker | null>(null, {
    // A drag sends `dragover` every few dozen milliseconds, moving or not:
    // the same place again is no change, and renders nothing.
    equal: (a, b) =>
      a === b ||
      (!!a && !!b && a.index === b.index && a.x === b.x && a.y === b.y && a.height === b.height),
  });

  /** A drag the list would take is over it. */
  protected readonly dropping = computed(() => this.marker() !== null);

  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The chips this target trades with: those of the nearest
      `emailAddressDragGroup`, or of every input in none. */
  readonly #group = inject(AddressDragGroup, { optional: true });

  #list: AddressDropList | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (drag?.source === this) drag = null;
    });
  }

  /** Names the list this target works for. Once, by the component that
      wears it. */
  connect(list: AddressDropList): this {
    this.#list = list;
    return this;
  }

  /** A chip of the list started a drag: remember it, so a target on the
      page can judge the drop before it happens and tell the source to let
      go after. */
  start(address: string): void {
    drag = this.#list?.canDrag()
      ? { source: this, group: this.#group, address, moved: false }
      : null;
  }

  /** The drag ended. The address to let go — an address input took this
      list's chip as a move — or null. */
  end(): string | null {
    const ended = drag;

    drag = null;

    return ended?.source === this && ended.moved ? ended.address : null;
  }

  /** What a drop here would be: `move` or `copy` for a drag the list
      takes, `none` for one it refuses — said, so the text input inside
      can't take the text in its place — and null for a drag that isn't an
      address (files: the page's drop zone's), left to the page. A chip is
      taken only from another input of the same group, while this page's
      drag is in flight — a chip from anywhere else is refused. */
  #effect(event: DragEvent): 'move' | 'copy' | 'none' | null {
    const list = this.#list;
    if (!list) return null;

    const types = event.dataTransfer?.types ?? [];
    const chip = types.includes(ADDRESS_DRAG_TYPE);
    if (!chip && !types.includes('text/plain')) return null;
    if (!list.canDrag()) return chip ? 'none' : null;
    if (!chip) return list.full() ? 'none' : 'copy';

    const from = drag;
    if (!from || from.group !== this.#group) return 'none';

    const copy = event.altKey || event.ctrlKey;
    // Its own list: a move is a reorder; a copy would add nothing.
    if (from.source === this) return copy ? 'none' : 'move';
    // Held already: a move is absorbed, even into a full list; a copy is
    // nothing.
    if (list.holds(from.address)) return copy ? 'none' : 'move';
    if (list.full()) return 'none';

    return copy ? 'copy' : 'move';
  }

  protected onDragover(event: DragEvent): void {
    const effect = this.#effect(event);
    if (effect === null) return;

    event.preventDefault();
    event.dataTransfer!.dropEffect = effect;

    const marker = effect === 'none' ? null : this.#dropAt(event);

    this.marker.set(marker && this.#inPlace(marker.index) ? null : marker);
  }

  /** A drop at this index would leave the dragged chip where it is: right
      before or right after itself, in its own list. No line there. */
  #inPlace(index: number): boolean {
    if (!this.#list || drag?.source !== this) return false;

    const at = this.#list.indexOf(drag.address);

    return index === at || index === at + 1;
  }

  /** Leaving for somewhere outside the control: the drag is no longer over
      it. (A leave with nowhere named — some engines — ends it too; the
      next `dragover` inside brings it back.) */
  protected onDragleave(event: DragEvent): void {
    const to = event.relatedTarget as Node | null;
    if (!to || !this.#host.contains(to)) this.marker.set(null);
  }

  /** The drop: judged once more, placed, and handed to the list. A chip
      the list holds already is absorbed by a move: nothing is added, and
      the source lets it go. Nothing changed otherwise (the limit) is no
      drop: the source keeps its chip. */
  protected onDrop(event: DragEvent): void {
    const effect = this.#effect(event);

    this.marker.set(null);

    if (effect === null || !this.#list) return;

    event.preventDefault();

    const transfer = event.dataTransfer!;
    const marker = effect === 'none' ? null : this.#dropAt(event);
    if (effect === 'none' || !marker) {
      transfer.dropEffect = 'none';
      return;
    }

    const entry = transfer.getData(ADDRESS_DRAG_TYPE);
    const own = !!entry && drag?.source === this;
    const changed = this.#list.take({
      entry,
      text: entry ? '' : transfer.getData('text/plain'),
      index: marker.index,
      own,
      move: effect === 'move',
    });
    if (!changed) {
      transfer.dropEffect = 'none';
      return;
    }

    if (entry && !own && drag?.address === entry) {
      drag.moved = effect === 'move';
      if (drag.moved) this.#list.arrived(entry);
    }
  }

  #dropAt(event: DragEvent): DropMarker | null {
    if (!this.#list) return null;

    return measureDropMarker(
      this.#host,
      { x: event.clientX ?? 0, y: event.clientY ?? 0 },
      this.#list.places(),
    );
  }
}
