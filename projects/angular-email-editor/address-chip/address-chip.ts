import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChild,
  inject,
  input,
  output,
} from '@angular/core';
import { ADDRESS_RULES, nameRuns } from '@h-k-dev/angular-email-editor/address';
import { EMAIL_ANNOUNCER } from '@h-k-dev/angular-email-editor/announcer';
import { AddressChipDrag } from './drag/address-chip.drag';
import { AddressChipRemove, AddressChipRemoveContext } from './address-chip.slots';
import { HOLD_TO_COPY_EXCEPT, HoldToCopy } from './hold-to-copy/hold-to-copy';

/**
 * One address as a chip, the way Gmail draws it: the display name when the
 * mailbox has one, the address otherwise, and the whole header form in the
 * title. An address that is not one is flagged, not refused — the user
 * sees the typo, the host decides what to do about it.
 *
 * **Parts are `data-slot`s** — `name`, `space`, `note`, `trailing`, `remove` — and
 * that is how it is styled from outside: theme it through the `--email-*` tokens, and reach
 * a part for a structural override with two attributes
 * (`[email-address-chip] [data-slot='name'][data-slot]`).
 *
 * **State on the host.** `data-invalid` marks a malformed address (a list
 * item may not carry `aria-invalid`; the flag is spoken through the `note`
 * slot instead). `data-pending` marks a placeholder a template fills in
 * later (`{{contact.email}}`) — no mistake, so never flagged as one; the
 * note says what it is. `aria-disabled` takes the remove button out of play, and
 * `aria-current` marks the chip a list's keys act on; each is an input under
 * its ARIA name, reflected back, and a styling hook too.
 *
 * **The remove control is a template slot.** The chip draws its own ×
 * button by default; an `ng-template[emailAddressChipRemove]` in the chip's
 * content — or handed down as `removeTemplate` by the address input —
 * replaces it, rendered in the `trailing` box with the address, the
 * accessible name, the disabled state and a `remove()` to call.
 *
 * **Hold to copy** is `HoldToCopy`, worn on the address: a press held for
 * `holdDelay` copies it, in header form, and emits `copied`. The chip
 * keeps its look: the copy is shown and said once for the page, through
 * the library's announcer (`EMAIL_ANNOUNCER` — a host routes it to its own
 * toast). A list that copies the chip itself — the address input on Ctrl+C
 * or Cmd+C — says the same through `showCopied()`.
 *
 * **Drag, when asked,** is `AddressChipDrag`: marked `draggable`, the chip
 * can be dragged by a mouse or a pen, carrying its address as
 * `ADDRESS_DRAG_TYPE`. Where the drag lands, and whether the chip leaves
 * its list, is the list's business — the address input does both.
 *
 * **It asks, it does not do.** The chip holds no list: `removed` is a
 * request the host answers by dropping the address. The address input
 * renders these for its value; a host can render them on its own for a
 * read-only header (a sent copy, a preview).
 *
 * Meant for an `<li>`. No Material, no icon font, no headless library.
 */
@Component({
  selector: '[email-address-chip]',
  imports: [NgTemplateOutlet],
  templateUrl: './address-chip.html',
  styleUrl: './address-chip.scss',
  providers: [{ provide: HOLD_TO_COPY_EXCEPT, useValue: '[data-slot=trailing]' }],
  hostDirectives: [
    {
      directive: HoldToCopy,
      inputs: ['emailHoldToCopy: address', 'holdDelay'],
      outputs: ['copied'],
    },
    { directive: AddressChipDrag, inputs: ['emailAddressChipDrag: address', 'draggable'] },
  ],
  host: {
    '[attr.data-invalid]': 'valid() || pending() ? null : true',
    '[attr.data-pending]': 'pending() || null',
    '[attr.aria-disabled]': 'ariaDisabled() || null',
    '[attr.data-inline]': 'inline() || null',
    '[attr.data-flush]': 'flush() || null',
    '[attr.aria-current]': 'ariaCurrent() || null',
    '[title]': 'title()',
  },
})
export class AddressChip {
  /** The mailbox in header form: `Ada <ada@example.com>` or `ada@example.com`. */
  readonly address = input.required<string>();

  /** Set false for a read-only list: the chip stays, the remove button goes. */
  readonly removable = input(true, { transform: booleanAttribute });

  /** Draw the address as text in a line, not as a chip: no surface, no
      room after the address, and the remove control out of the flow and out
      of sight — still focusable, so the keyboard reaches it and a list can
      turn back into chips when it does. The address input sets it while it
      is not focused. Reflected as `data-inline`. */
  readonly inline = input(false, { transform: booleanAttribute });

  /** Hang the pill's start padding outside the chip: no start padding of
      its own, the surface reaching that far out before its box — so the
      address starts where the box does, where its line of text stood, and
      nothing laid out moves between text and pill. The list keeps the room
      (the address input's `flush`). Reflected as `data-flush`. */
  readonly flush = input(false, { transform: booleanAttribute });

  /** The list's highlight is on this chip: the one the arrow keys reached,
      or a click picked, while the caret stays in the list's input. An input
      under its ARIA name, like `aria-disabled`, reflected back as
      `aria-current="true"` — the list names the same chip in its input's
      `aria-activedescendant` — and drawn as a focus ring. */
  readonly ariaCurrent = input(false, { transform: booleanAttribute, alias: 'aria-current' });

  /** Whether the remove button is in the tab order. A list that reaches
      its chips with the arrow keys sets false: Tab goes straight to its
      input, and the button stays clickable and focusable by script. */
  readonly removeTabbable = input(true, { transform: booleanAttribute });

  /** Prefix for the remove button's accessible name — "Remove ada@example.com". */
  readonly removeLabel = input('Remove');

  /** What the flag on a malformed address says, for the title and for
      assistive tech. */
  readonly invalidLabel = input('not an email address');

  /** What the note on a placeholder says, for the title and for assistive
      tech. */
  readonly pendingLabel = input('filled in when sent');

  /** The remove button is out of play — e.g. while the message sends. */
  readonly ariaDisabled = input(false, { alias: 'aria-disabled', transform: booleanAttribute });

  /** The remove button was pressed. The host drops the address; the chip
      goes when the host's list no longer has it. */
  readonly removed = output<void>();

  /** What is said once the address was copied — "Copied", followed by the
      address. */
  readonly copiedLabel = input('Copied');

  /** The hold the chip wears: what copies the address. */
  readonly #hold = inject(HoldToCopy);

  /** Where a copy is shown and said: one place for the page. */
  readonly #announcer = inject(EMAIL_ANNOUNCER);

  constructor() {
    this.#hold.copied.subscribe((text) =>
      this.#announcer.copied(`${this.copiedLabel()} ${text}`, text),
    );
  }

  /** Copies the address, in header form, to the clipboard — what a hold
      does, and what a host's own control may ask for — and says so.
      Resolves to whether the copy went. */
  copy(): Promise<boolean> {
    return this.#hold.copy();
  }

  /** Says that the address is on the clipboard, and emits `copied`. For a
      list that put it there itself: the address input's Ctrl+C, which
      writes the clipboard in the copy event, synchronously. */
  showCopied(): void {
    this.#hold.showCopied();
  }

  /** A remove template handed down by a list that renders the chip — the
      address input passes its own `emailAddressChipRemove` slot here. One
      in the chip's own content wins. */
  readonly removeTemplate = input<TemplateRef<AddressChipRemoveContext> | null>(null);

  protected readonly removeSlot = contentChild(AddressChipRemove);

  /** The template the trailing box renders, or null for the default button. */
  protected readonly removeOutlet = computed(
    () => this.removeSlot()?.template ?? this.removeTemplate(),
  );

  /** The address rule in force — ours, or the host's. */
  readonly #rules = inject(ADDRESS_RULES);

  protected readonly mailbox = computed(() => this.#rules.parse(this.address()));

  /** What the chip shows, in runs: the name when there is one — its stray
      whitespace set apart, to be drawn — the address otherwise. */
  protected readonly face = computed(() => {
    const { name, address } = this.mailbox();
    return name ? nameRuns(name) : [{ text: address, stray: false }];
  });

  /** Whether the address part is well-formed. Public so a list can count. */
  readonly valid = computed(() => this.#rules.isValid(this.mailbox().address));

  /** Whether the address is a placeholder a template fills in later —
      neither valid nor invalid yet. */
  readonly pending = computed(() => this.#rules.isPlaceholder(this.mailbox().address));

  /** The remove control's accessible name — "Remove ada@example.com". */
  protected readonly removeName = computed(() => `${this.removeLabel()} ${this.address()}`);

  protected readonly removeContext = computed<AddressChipRemoveContext>(() => ({
    $implicit: this.address(),
    mailbox: this.mailbox(),
    valid: this.valid(),
    pending: this.pending(),
    disabled: this.ariaDisabled(),
    tabbable: this.removeTabbable(),
    label: this.removeName(),
    remove: this.remove,
  }));

  /** Asks to be removed, unless the control is out of play. One function
      for the chip's life, so a template holding it never sees it change. */
  protected readonly remove = (): void => {
    if (!this.ariaDisabled()) this.removed.emit();
  };

  /** The note the chip carries, if any — said, and shown in the title. */
  protected readonly note = computed(() =>
    this.valid() ? null : this.pending() ? this.pendingLabel() : this.invalidLabel(),
  );

  protected readonly title = computed(() => {
    const note = this.note();
    return note ? `${this.address()} — ${note}` : this.address();
  });
}
