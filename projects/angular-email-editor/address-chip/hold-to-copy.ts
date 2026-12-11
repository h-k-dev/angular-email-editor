import {
  DestroyRef,
  Directive,
  InjectionToken,
  inject,
  input,
  numberAttribute,
  output,
} from '@angular/core';
import { writeClipboardText } from './clipboard.dom';

/** Default `holdExcept` selector provided by a host component that wears
    `HoldToCopy` through `hostDirectives` — e.g. `AddressChip` excludes its
    `[data-slot=trailing]` remove control without coupling `HoldToCopy` to
    chip markup. */
export const HOLD_TO_COPY_EXCEPT = new InjectionToken<string>('HOLD_TO_COPY_EXCEPT');

/**
 * A press held on this element copies a text to the clipboard — for the
 * length of a phone's touch-and-hold, 500ms (`holdDelay`), mouse or touch
 * alike. A release, or a press that moves (a drag, a scroll), before that
 * does not, and the browser's own context menu stays away while the hold
 * is the element's. A press inside `holdExcept` is no hold.
 *
 * Behaviour only: it renders nothing and marks nothing — the element looks
 * the same after a copy. `copied` says what went to the clipboard; showing
 * or saying so is the host's, in one place for the page (the library's
 * `EMAIL_ANNOUNCER`), not on each element.
 *
 *     <span [emailHoldToCopy]="iban">…</span>
 *
 *     @Component({ …, hostDirectives: [{ directive: HoldToCopy, inputs: ['emailHoldToCopy: text'] }] })
 *
 * The address chip wears it, on its address.
 */
@Directive({
  selector: '[emailHoldToCopy]',
  host: {
    '(pointerdown)': 'onPointerdown($event)',
    '(pointermove)': 'onPointermove($event)',
    '(pointerup)': 'cancel()',
    '(pointercancel)': 'cancel()',
    '(pointerleave)': 'cancel()',
    '(contextmenu)': 'onContextmenu($event)',
  },
})
export class HoldToCopy {
  /** What a hold copies. */
  readonly text = input.required<string>({ alias: 'emailHoldToCopy' });

  /** How long a press must be held to copy, in milliseconds: the length of
      a phone's touch-and-hold, 500ms, so the gesture is the one a thumb
      already knows. 0 turns the hold off. */
  readonly holdDelay = input(500, { transform: numberAttribute });

  /** Where a press is no hold — a selector, inside this element. `''` by
      default, or the host's `HOLD_TO_COPY_EXCEPT` token. */
  readonly except = input(inject(HOLD_TO_COPY_EXCEPT, { optional: true }) ?? '', {
    alias: 'holdExcept',
  });

  /** The text went to the clipboard. */
  readonly copied = output<string>();

  #hold: {
    id: number | undefined;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  /** The press under way already copied: its context menu — a phone's
      long-press menu, which may come after the copy, or after the release
      — is still the hold's. The next press starts clean. */
  #copiedInPress = false;
  #destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#destroyed = true;
      this.cancel();
    });
  }

  /** A press begins a hold — a primary pointer, mouse or touch alike, and
      not inside the exception. */
  protected onPointerdown(event: PointerEvent): void {
    this.#copiedInPress = false;

    if (event.button !== 0 || event.isPrimary === false || !this.holdDelay()) return;

    const except = this.except();
    if (except && (event.target as Element | null)?.closest(except)) return;

    this.cancel();
    this.#hold = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => void this.copy(), this.holdDelay()),
    };
  }

  /** A hold that moves is a drag or a scroll, not a hold. */
  protected onPointermove(event: PointerEvent): void {
    const hold = this.#hold;
    if (!hold || (event.pointerId ?? hold.id) !== hold.id) return;
    if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 10) this.cancel();
  }

  /** The hold is the element's, not the browser's: no context menu on it,
      on a phone or under a right button. */
  protected onContextmenu(event: Event): void {
    if (this.#hold || this.#copiedInPress) event.preventDefault();
  }

  /** Released, cancelled or gone before the time — or a drag began: no
      copy. */
  cancel(): void {
    if (!this.#hold) return;

    clearTimeout(this.#hold.timer);
    this.#hold = null;
  }

  /** Copies the text to the clipboard — what a hold does, and what a
      host's own control may ask for — and says so. Resolves to whether
      the copy went. */
  async copy(): Promise<boolean> {
    const held = this.#hold !== null;

    this.cancel();

    const done = await writeClipboardText(this.text());
    if (!done || this.#destroyed) return done;

    this.#copiedInPress = held;
    this.showCopied();

    return true;
  }

  /** Emits `copied` — what a copy does once the clipboard has the text.
      For a host that put it there itself, synchronously, in a copy event. */
  showCopied(): void {
    this.copied.emit(this.text());
  }
}
