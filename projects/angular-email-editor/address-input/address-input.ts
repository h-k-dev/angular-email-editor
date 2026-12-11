import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  inject,

  // Signals
  booleanAttribute,
  computed,
  contentChild,
  input,
  model,
  numberAttribute,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { ADDRESS_RULES, addressKey } from '@h-k-dev/angular-email-editor/address';
import { EMAIL_ANNOUNCER } from '@h-k-dev/angular-email-editor/announcer';
import { AddressChip, AddressChipRemove } from '@h-k-dev/angular-email-editor/address-chip';
import {
  handleAddressClipboard,
  handleAddressPaste,
  recordCopiedAddress,
} from './clipboard/address-input.clipboard';
import { AddressDrop, AddressDropTarget } from './drop/address-input.drop';
import type { AddressInputHost } from './address-input.host';
import { handleAddressInputKeydown } from './keys/address-input.keys';
import { AddressInputLabel } from './address-input.slots';
import {
  acceptsAddress,
  draftStart,
  insertAddresses,
  partitionTokens,
  reorderAddress,
  sameList,
  settleAddresses,
  trailingMalformed,
} from './list/address-list.transform';

let nextId = 0;

/**
 * An address field the way Gmail's works: committed addresses as chips,
 * free typing after them. Enter, comma, semicolon or a paste commits what
 * was typed — a comma or semicolon inside a quoted name or angle brackets is
 * just typed, and no key commits while an IME is composing; Backspace on the empty input takes the chip before the caret
 * back for editing; `limit` caps the count (From takes one) — an address
 * past it is refused, left in the input like a typo.
 *
 * **Only an address becomes a chip while typing.** Enter, comma, semicolon,
 * Tab and a paste commit the addresses in what was typed and leave the rest —
 * what is not an address yet — in the input, flagged, for the user to
 * finish. Leaving the field commits everything, so the form sees the typo
 * and flags it; and focus coming back hands the malformed entries at the
 * end of the list straight back to the input, as plain typing again.
 *
 * **The input is always at the end, and editing happens there.** A chip
 * taken back for editing — a double click, Enter on a picked chip,
 * Backspace, `edit()` — leaves its place: its address goes into the input,
 * after the last chip, exactly like a typo the field handed back — and what
 * is committed from it joins the end of the list. There is one place where
 * text is typed, and it never moves.
 *
 * **One pending edit at a time.** There is only ever one thing being fixed,
 * and it is what the caret is on. Starting another edit — `edit()`, Enter
 * on a picked chip, Backspace taking the chip before the caret back — ends
 * the one pending: a typo left in the input and any chip that is not an
 * address go.
 *
 * **Chips while focused, a line of text otherwise.** With focus elsewhere
 * the addresses read as a comma-separated line — no surface, no buttons;
 * focus in the input turns them into chips.
 *
 * **The arrow keys rove the chips; the caret stays in the input.** With
 * the caret at the start of the typing, ← puts a highlight on the last chip
 * and walks back along the list; → walks forward, and past the last chip
 * returns to the caret. Enter or F2 — or a double click on
 * any chip — edits it, Alt+← and Alt+→ move it a place along the list,
 * Ctrl+C (Cmd+C) copies it, as a hold does, and Ctrl+X cuts it — unless
 * text is selected in the input, which copies as ever —
 * Backspace or Delete removes it, Escape drops the highlight, and so does
 * typing. A click on a chip highlights it. Reaching a chip either way is
 * being done with the typing: an address in the input becomes a chip first,
 * as Enter would make it. The highlight is
 * `aria-activedescendant` on the input and `aria-current` on the chip, and the
 * chips' remove buttons stay out of the tab order — Tab lands on the input,
 * a full field's too: past `limit` an address is refused, left in the input.
 *
 * A display name is kept — `Ada Lovelace <ada@example.com>` is one chip
 * that shows "Ada Lovelace" — and the value stays `string[]` in header
 * form, ready for a `To:` line. Typed bare, `Ada Lovelace ada@example.com`
 * becomes that same chip. An address is in the list once: another entry
 * with the same address — in any case, under any name — is dropped.
 *
 * **The control, not the row.** By default it owns no label and draws no row: the
 * template that holds the form puts it in a row of its own making, beside a
 * label of its own making, exactly as it does for a plain `<input>` — and
 * names the control through `aria-labelledby` (the label's id) or
 * `aria-label`, which land on the text input inside, the element assistive
 * tech reaches. Clicking anywhere on the control puts the caret in; a row
 * that wants its label to do the same calls `focus()`.
 *
 * **A signal-forms control, optionally.** It implements `FormValueControl`
 * for `string[]`: bind a field with `[formField]="envelope.to"` and the
 * directive drives `value` both ways, pushes `invalid`, `touched`,
 * `disabled`, `readonly`, `required` and `name` in, and hears `touch` when
 * focus leaves the input. Without a form, `[(value)]` alone is the whole
 * contract; the state inputs are optional and the chips still flag a
 * malformed address on their own. The rules that go with it — `addressList`
 * — live beside it, because the built-in `required` and `email` know
 * nothing of an array of mailboxes.
 *
 * **No messages of its own.** The control reflects the field's state —
 * invalid *and* touched, so nothing shouts before the user has left it —
 * and a malformed address is flagged on its chip; wording what is wrong is
 * the job of the component that owns the form, which has the errors.
 *
 * **Parts are `data-slot`s** — `chips`, `entry`, `input` — plus the chips'
 * own; that is how the control is styled from outside: theme it through
 * the `--email-*` tokens, and reach a part for a structural override with
 * two attributes.
 *
 * **The selection and its commands are public.** A host's own controls —
 * a bar over the writer, the way a phone's action bar sits over the app
 * bar — work the picked chip through `current()` and `select()` for the
 * state and `edit()`, `remove()` and `copy()` for the commands, each on the
 * current chip unless given another. Such a bar's buttons must decline
 * their mousedown (`(mousedown)="$event.preventDefault()"`): focus stays in
 * the input, and the selection with it — focus leaving the control clears
 * the selection.
 *
 * **Chips move between inputs by drag and drop.** A chip of an editable
 * input can be dragged to another — To into Cc, as Gmail and Outlook do —
 * and leaves its own list when the other takes it. The other commits it
 * as it was, flagged or pending alike. A chip whose address the other
 * already holds is absorbed, as Gmail does: it leaves its list and the
 * other keeps its own entry. A full list (From holds one) refuses the
 * drop, and the chip stays. Dropped in its own list, a chip is reordered:
 * it moves to the line; the line is not drawn where the chip already is. Alt (Option), or Ctrl, makes
 * it a copy — onto a duplicate, a copy is nothing, so refused. Nothing
 * moves while a drag is over a target: a thin line between its chips
 * (`drop-marker`) shows where the chip will land, before or after the chip
 * under the pointer, and the drop puts it there; the host carries
 * `data-dropping` meanwhile. Only chips are places: a draft — typed in the
 * input, or left at the end of the list when the row lost focus — is not,
 * and a drop lands before it.
 * A drop counts as working both fields: each is touched.
 * A chip lands in an address input or nowhere: it carries no plain text,
 * so a subject line or an editor can't take it. `emailAddressDragGroup` on
 * the element around a writer's rows keeps its chips among them. Plain text
 * dropped from elsewhere is a paste — the addresses become chips, the rest
 * is left typed.
 * `moveTo()` is the same move for the keyboard — a host's "Move to Cc" —
 * and the move is said (`movedLabel`). A touch is never a drag: on
 * a phone the press is the chip's hold-to-copy. `allowDrag` turns it off;
 * a disabled or read-only input is neither source nor target.
 *
 * **The chips' remove control is a template slot.** An
 * `ng-template[emailAddressChipRemove]` in the input's content is handed to
 * every chip it renders, in place of the default × button.
 *
 * **State on the host.** `aria-disabled` while disabled; `data-invalid`
 * while invalid and touched; `data-full` once `limit` is reached;
 * `data-focused` while focus is anywhere in the control; `data-flush` when
 * `flush`. The text input
 * carries `data-refused` while it holds text a commit left behind.
 *
 * No Material, no icon font, no headless library. It holds the list it
 * shows and nothing else: contacts, lookups and sending are the host's.
 */
@Component({
  selector: '[email-address-input]',
  imports: [AddressChip, NgTemplateOutlet],
  templateUrl: './address-input.html',
  styleUrl: './address-input.scss',
  hostDirectives: [AddressDropTarget],
  host: {
    '[attr.aria-disabled]': 'disabled() || null',
    '[attr.data-invalid]': 'flagged() || null',
    '[attr.data-full]': 'full() || null',
    '[attr.data-focused]': 'focused() || null',
    '[attr.data-flush]': 'flush() || null',
    '(pointerdown)': 'onPointerdown($event)',
    '(mousedown)': 'keepCaret($event)',
    '(click)': 'focus()',
    '(focusin)': 'onFocusin()',
    '(focusout)': 'onFocusout($event)',
  },
})
export class AddressInput implements FormValueControl<string[]> {
  /** The committed addresses, in header form. Two-way; the form's value. */
  readonly value = model<string[]>([]);

  readonly placeholder = input('');

  /** The id of the row's label, passed through to the text input — the
      host's label, wherever the host put it. */
  readonly ariaLabelledby = input<string | null>(null, { alias: 'aria-labelledby' });

  /** A name for the text input when there is no visible label. */
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });

  /** The ids of whatever describes the field — a hint, an error line —
      passed through to the text input, where assistive tech reads them. */
  readonly ariaDescribedby = input<string | null>(null, { alias: 'aria-describedby' });

  readonly #frameIds = signal<readonly string[]>([]);

  /** What the text input's `aria-describedby` says: the host's own ids and a
      frame's, each once. */
  protected readonly describedBy = computed(() => {
    const ids = new Set([...(this.ariaDescribedby()?.split(/\s+/) ?? []), ...this.#frameIds()]);
    ids.delete('');
    return ids.size ? [...ids].join(' ') : null;
  });

  /** Adds the ids of a frame's own lines — a form field's hint and error —
      to what describes the text input, beside the host's `aria-describedby`;
      each call replaces the frame's previous ids. */
  describe(ids: readonly string[]): void {
    this.#frameIds.set(ids);
  }

  /** Most addresses the field takes; past it an address is refused, left in
      the input. Named `limit`, not `max`: the form contract keeps that name
      for the `max` rule. */
  readonly limit = input(Infinity, { transform: numberAttribute });

  /** Prefix for each chip's remove button — "Remove ada@example.com". */
  readonly removeLabel = input('Remove');

  /** What a malformed address is flagged as. */
  readonly invalidLabel = input('not an email address');

  /** The chips' note on a placeholder a template fills in later. */
  readonly pendingLabel = input('filled in when sent');

  /** What a chip moved into this input says, before its address — a host
      with labelled rows says where: "Moved to Cc:". */
  readonly movedLabel = input('Moved');

  /** Chips may be dragged out of this input and dropped into it. Set false
      for a row that only shows; a disabled or read-only input never takes
      part either way. */
  readonly allowDrag = input(true, { transform: booleanAttribute });

  /** The addresses keep one start edge, text or chips: each pill hangs its
      start padding outside its box (the chip's `flush`). Reflected as
      `data-flush` on the host. */
  readonly flush = input(false, { transform: booleanAttribute });

  // ── the form contract: pushed in by the field directive ───────────────

  /** The input's `name` attribute; the directive derives one from the path. */
  readonly name = input('');

  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readonly = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly touched = input(false, { transform: booleanAttribute });

  /** Focus left the input. The directive marks the field touched on it. */
  readonly touch = output<void>();

  /** The user is done with the list: focus left the input and the list is
      not what it was when focus came in, or a drag moved a chip in or out
      while focus was elsewhere. Carries the list. */
  readonly savedModelChange = output<string[]>();

  /** The list as it was when focus came in — what a leave compares with. */
  #enteredWith: string[] | null = null;

  /** The text input's id, for a host label's `for`. */
  readonly id = `email-address-input-${nextId++}`;

  /** The host's label template, if it opted into one — rendered first in
      the row; the text input is named by it. */
  protected readonly labelSlot = contentChild(AddressInputLabel);

  /** The label box's id, for the text input's `aria-labelledby`. */
  protected readonly labelId = `${this.id}-label`;

  /** What names the text input: the host's own `aria-labelledby`; else the
      label slot — unless the host gave an `aria-label` instead. */
  protected readonly labelledBy = computed(
    () => this.ariaLabelledby() ?? (this.labelSlot() && !this.ariaLabel() ? this.labelId : null),
  );

  /** The host's remove template, passed on to every chip. */
  protected readonly removeSlot = contentChild(AddressChipRemove);

  protected readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  /** The list of chips, where a press on a draggable chip parks focus. */
  protected readonly chipList = viewChild.required<ElementRef<HTMLElement>>('chipList');

  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The address rule in force — ours, or the host's (`provideAddressRules`):
      how typing splits, what is an address, what is one recipient. */
  readonly #rules = inject(ADDRESS_RULES);

  /** Where a move is said: one place for the page. */
  readonly #announcer = inject(EMAIL_ANNOUNCER);
  readonly #key = (raw: string) => addressKey(raw, this.#rules);
  /** The list's addresses by key, parsed once a change — not on every
      `dragover`. */
  readonly #keys = computed(() => new Set(this.value().map(this.#key)));
  /** The list has this address already — in any case, under any name. */
  readonly #holds = (raw: string) => this.#keys().has(this.#key(raw));

  readonly #focused = signal(false);

  /** Focus is somewhere in the control — the input or a chip's remove
      button. The chips are chips only then. Read-only; for a host's own
      frame (a form field whose label floats on it). */
  readonly focused = this.#focused.asReadonly();

  readonly #text = signal('');

  /** What is typed in the input and not committed yet — for a host's own
      frame, where a field with typing in it is not empty. */
  readonly text = this.#text.asReadonly();

  /** The input holds text a commit left behind: not an address yet. */
  protected readonly refused = signal(false);

  /** The chip the arrow keys or a click picked, by index in the value — the
      one Enter, Backspace and Delete act on while the caret stays in the
      input. */
  protected readonly active = signal<number | null>(null);

  /** The picked chip's address — the one the arrow keys or a click reached
      and the commands act on — or null. Public, for a host's own controls. */
  readonly current = computed<string | null>(() => {
    const index = this.active();
    return index === null ? null : (this.value()[index] ?? null);
  });

  /** Picks a chip by address, or none. */
  select(address: string | null): void {
    const index = address === null ? -1 : this.value().indexOf(address);
    this.active.set(index < 0 ? null : index);
  }

  /** The chips as rendered, for the commands that are the chip's own. */
  protected readonly chips = viewChildren(AddressChip);

  /** What a chip's id starts with; its index ends it. */
  protected readonly chipIdPrefix = `${this.id}-chip-`;

  /** The active chip's id, for the input's `aria-activedescendant`. */
  protected readonly activeId = computed(() => {
    const index = this.active();
    return index !== null && index < this.value().length ? this.chipIdPrefix + index : null;
  });

  /** The cap is reached: a further address is refused. */
  readonly full = computed(() => this.value().length >= this.limit());

  /** The malformed addresses at the end of the list — what focus hands back
      to the input. */
  readonly #trailingMalformed = computed(() => trailingMalformed(this.value(), this.#rules));

  /** Where the draft starts in the list: the trailing malformed entries are
      the typing the row was left with — what focus hands back to the input
      — and no chip is placed among or after them. A drop, or `moveTo()`,
      lands before. */
  readonly #draftStart = computed(() => draftStart(this.value(), this.#rules));

  /** Nothing may change: disabled or read-only. Chips lose their remove
      button, the input is out of play. */
  protected readonly locked = computed(() => this.disabled() || this.readonly());

  /** Chips can be dragged out of the list, and dropped into it. */
  protected readonly canDrag = computed(() => this.allowDrag() && !this.locked());

  /** The press under way is a mouse's (or a pen's) on a draggable chip:
      its default has to stay, or the browser never starts the drag. */
  #dragPress = false;

  /** Invalid *and* touched — the moment the state becomes the user's business. */
  protected readonly flagged = computed(() => this.invalid() && this.touched());

  // ── public commands ───────────────────────────────────────────────────

  /** Splits a run into addresses and adds the new ones to the end of the
      list, up to `limit`. Duplicates — by address, case-insensitively —
      are dropped; a malformed one is kept and
      flagged — this is the host's way in, and the host decides what it
      holds. */
  commit(raw: string): void {
    this.#insert(this.#rules.split(raw));
  }

  /** Drops one address — the picked chip's by default. Identity by string:
      the list never holds the same header form twice, so this takes exactly
      the chip that asked. */
  remove(address: string | null = this.current()): void {
    if (this.locked() || address === null) return;
    this.active.set(null);

    if (!this.value().includes(address)) return;

    this.value.update((current) => current.filter((a) => a !== address));
  }

  /** A chip's remove control was used: the address goes, and the caret
      comes back to the input — the focused button went with its chip, and
      focus left on nothing would strand a keyboard user and read to a host
      as the field being left. */
  protected removeChip(address: string): void {
    this.remove(address);
    this.focus();
  }

  /** Takes a chip — the picked one by default — back for editing: it
      leaves the list and the input, at the end, holds its address, caret at
      the end. The edit pending until now ends first. A locked list edits
      nothing. */
  edit(
    address: string | null = this.current(),
    input: HTMLInputElement = this.field().nativeElement,
  ): void {
    if (this.locked() || address === null) return;
    this.active.set(null);
    this.#endPending(input, address);
    if (!this.value().includes(address)) return;
    this.remove(address);
    this.#write(input, address);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  /** Ends the pending edit so another can start: the addresses typed so far
      become chips, the rest of the typing goes, and so
      does every chip that is not an address — but `keep`, the one about to
      be edited. */
  #endPending(input: HTMLInputElement, keep?: string): void {
    this.#insert(partitionTokens(input.value, this.#rules).accepted);
    this.#write(input, '');
    this.refused.set(false);
    const value = this.value();
    const kept = value.filter(
      (address) => acceptsAddress(address, this.#rules) || address === keep,
    );
    if (kept.length !== value.length) this.value.set(kept);
  }

  /** Puts the caret in the input — the whole control is the field, and a
      host's label row may forward its own clicks here. A full field too:
      its input stays, the caret's place as in any other. */
  focus(): void {
    if (this.locked()) return;
    this.field().nativeElement.focus();
  }

  /** Copies a chip's address — the picked one by default — to the
      clipboard, as a hold on the chip does; the copy is shown and said.
      Resolves to whether the copy went. */
  async copy(address: string | null = this.current()): Promise<boolean> {
    const chip = this.chips().find((candidate) => candidate.address() === address);
    return chip ? chip.copy() : false;
  }

  /** Moves a chip — the picked one by default — to another address input:
      the keyboard's way to do what a drag does, for a host's own "Move to
      Cc". The target takes it as it is, to the end of its list — before
      a draft the row was left with — and it
      leaves this one; both are touched, and the move is said
      (`movedLabel`). One the target already holds is absorbed: it leaves
      here, and the target keeps its own entry. A full target, or either
      input locked, moves nothing. Returns whether it moved. */
  moveTo(target: AddressInput, address: string | null = this.current()): boolean {
    if (address === null || target === this || this.locked() || target.locked()) return false;
    if (!this.value().includes(address)) return false;

    if (!target.#holds(address) && !target.#insert([address], target.#draftStart()).length) {
      return false;
    }

    this.remove(address);
    this.touch.emit();
    target.touch.emit();
    this.#changedAway();
    target.#changedAway();
    target.#announceMoved(address);

    return true;
  }

  /** A chip arrived by a move — or an entry absorbed it: said, once for
      the page, through the library's announcer. Nothing to see: the chip
      is where it was put. */
  #announceMoved(address: string): void {
    this.#announcer.say(`${this.movedLabel()} ${address}`);
  }

  // ── pointer & chip selection ──────────────────────────────────────────

  /** A press anywhere on the control is the input's from that moment: it
      takes focus at the press, not at the click after the release — so a
      chip pressed in a line of text turns the line to chips at once, and a
      hold on a chip runs with the document focused, which the clipboard
      insists on. `keepCaret` then declines the press's own default, which
      would move focus off again. */
  protected onPointerdown(event: PointerEvent): void {
    const input = this.field().nativeElement;
    const target = event.target as Element;
    this.#dragPress =
      event.pointerType !== 'touch' &&
      this.canDrag() &&
      !!target.closest?.('[email-address-chip]') &&
      !target.closest('[data-slot=trailing]');
    if (target === input || this.locked()) return;
    input.focus();
  }

  /** A press anywhere on the control but the text input itself — a chip,
      its button, the gap between — leaves the caret where it is. The
      browser would otherwise move focus to the body for the press and back
      on the click, and in that instant the row would drop to text and
      reflow: a flash, and a blur that commits and touches for nothing.
      Except a mouse's press on a draggable chip: no engine starts a drag
      from a press whose default was declined, so it keeps it, and the
      press's focus lands on the chip list instead (`tabindex="-1"`) —
      still inside the control, so nothing commits; the click or the drag's
      end brings the caret back. */
  protected keepCaret(event: MouseEvent): void {
    if (event.target === this.field().nativeElement || this.#dragPress) return;
    event.preventDefault();
  }

  /** A click on a chip — not on its remove control — picks it, and only
      that: a click on the picked chip picks it again. The caret is in the
      input either way. */
  protected onChipClick(event: MouseEvent, index: number, input: HTMLInputElement): void {
    if ((event.target as Element).closest('[data-slot=trailing]') || this.locked()) return;
    this.#pick(index, input);
    input.focus();
  }

  /** A double click on a chip — not on its remove control — takes it back
      for editing. */
  protected onChipDblclick(event: MouseEvent, address: string, input: HTMLInputElement): void {
    if ((event.target as Element).closest('[data-slot=trailing]')) return;
    this.edit(address, input);
  }

  /** Picking a chip is being done with the typing: the addresses in it
      become chips first, as Enter would make them, and what is not an
      address stays behind, flagged. */
  #pick(index: number, input: HTMLInputElement): void {
    const address = this.value()[index];

    this.#settle(input, input.value);
    this.active.set(address === undefined ? null : this.value().indexOf(address));
  }

  // ── drag and drop ─────────────────────────────────────────────────────

  /** The drop target the control wears: it judges a drag over the control,
      says where the drop would land, and hands the drop to this list. */
  protected readonly drop = inject(AddressDropTarget).connect({
    canDrag: this.canDrag,
    full: this.full,
    holds: this.#holds,
    indexOf: (address) => this.value().indexOf(address),
    places: this.#draftStart,
    take: (drop) => this.#takeDrop(drop),
    arrived: (address) => this.#announceMoved(address),
  });

  /** The drag ended: if an address input took the chip as a move, it
      leaves — through `remove()`, as the × takes it — and the field is
      touched. The press parked focus on the list; the caret comes back. */
  protected onChipDragend(): void {
    const moved = this.drop.end();
    if (moved !== null) {
      this.remove(moved);
      this.touch.emit();
      this.#changedAway();
    }

    if (document.activeElement === this.chipList().nativeElement) this.focus();
  }

  /** Carries a drop out: a chip is committed as it was — its own, moved
      to its new place; plain text from elsewhere is a paste — its
      addresses become chips, the rest joins the typing. What was typed
      stays. A chip the list holds already is absorbed by a move: nothing
      is added. True when the list changed. */
  #takeDrop({ entry, text, index, own, move }: AddressDrop): boolean {
    const before = this.value();
    const wasFocused = this.#focused();
    let changed: boolean;
    if (entry && own) {
      // Its own chip: a reorder. The source is this list; nothing leaves.
      changed = this.#reorder(entry, index);
      if (changed) this.active.set(null);
    } else if (entry) {
      changed = (move && this.#holds(entry)) || this.#insert([entry], index).length > 0;
    } else {
      const { accepted, rejected } = partitionTokens(text, this.#rules);

      changed = this.#insert(accepted, index).length > 0;

      if (rejected.length) {
        const input = this.field().nativeElement;

        this.#write(input, [input.value, ...rejected].filter(Boolean).join(', '));
        this.refused.set(true);
        input.focus();
        changed = true;
      }
    }

    if (!changed) return false;

    this.touch.emit();
    // A drop that hands words back to the typing takes focus: the leave
    // says it then, measured from before the drop.
    if (!wasFocused && this.#focused()) this.#enteredWith = before;
    this.#changedAway();

    return true;
  }

  // ── keyboard & clipboard ──────────────────────────────────────────────

  /** What the keyboard and clipboard behaviours work on: this list,
      through its own private members. */
  readonly #behaviourHost: AddressInputHost = {
    rules: this.#rules,
    value: this.value,
    locked: this.locked,
    active: this.active,
    setActive: (index) => this.active.set(index),
    current: this.current,
    draftStart: this.#draftStart,
    insert: (incoming, at) => this.#insert(incoming, at),
    settle: (input, raw) => this.#settle(input, raw),
    reorder: (address, at) => this.#reorder(address, at),
    edit: (address, input) => this.edit(address, input),
    remove: (address) => this.remove(address),
    write: (input, text) => this.#write(input, text),
    setRefused: (refused) => this.refused.set(refused),
    showCopied: (address) =>
      this.chips()
        .find((chip) => chip.address() === address)
        ?.showCopied(),
    touch: () => this.touch.emit(),
  };

  protected onInput(input: HTMLInputElement): void {
    this.#text.set(input.value);
    this.refused.set(false);
    this.active.set(null);
  }

  protected onKeydown(event: KeyboardEvent, input: HTMLInputElement): void {
    handleAddressInputKeydown(event, input, this.#behaviourHost);
  }

  protected onPaste(event: ClipboardEvent, input: HTMLInputElement): void {
    handleAddressPaste(event, input, this.#behaviourHost);
  }

  protected onClipboard(event: ClipboardEvent, input: HTMLInputElement, cut: boolean): void {
    handleAddressClipboard(event, input, cut, this.#behaviourHost);
  }

  /** A chip's hold copied it: remembered, so a paste of it is a chip. */
  protected onChipCopied(address: string): void {
    recordCopiedAddress(address);
  }

  // ── focus lifecycle ───────────────────────────────────────────────────

  protected onFocusin(): void {
    if (!this.#focused()) this.#enteredWith = this.value();

    this.#focused.set(true);
  }

  /** Focus arrived in the input: the typos at the end of the list come back
      into it, to be fixed — unless the user is already typing there. They
      come back as plain typing, not flagged: the caret is on them, and the
      next commit judges them again. */
  protected onFocus(input: HTMLInputElement): void {
    // `focus` comes before the host's `focusin`: the list is measured here
    // first, typos and all — a typo cleared is a change to say on leaving.
    this.onFocusin();
    const typos = this.#trailingMalformed();
    if (input.value || !typos.length || this.locked()) return;
    this.value.update((current) => current.slice(0, current.length - typos.length));
    this.#write(input, typos.join(', '));
    input.setSelectionRange(input.value.length, input.value.length);
    this.refused.set(false);
  }

  /** Leaving the field commits everything typed — the addresses, then a
      typo at the end of the list, so the form sees it and the next focus
      hands it back — and is the touch. Moving to a chip's remove button is
      not leaving. */
  protected onBlur(event: FocusEvent, input: HTMLInputElement): void {
    if (this.#within(event)) return;
    this.#leave(input);
  }

  #leave(input: HTMLInputElement): void {
    const { accepted, rejected } = partitionTokens(input.value, this.#rules);

    this.#insert(accepted);
    this.#insert(rejected);
    this.#write(input, '');
    this.refused.set(false);
    this.touch.emit();
  }

  protected onFocusout(event: FocusEvent): void {
    if (this.#within(event)) return;
    // Focus parked on the chip list by a press that came to nothing leaves
    // from there: leaving is leaving, wherever the caret had got to.
    if (event.target === this.chipList().nativeElement) this.#leave(this.field().nativeElement);
    this.#focused.set(false);
    this.active.set(null);
    // What was typed is committed by now: the list as the user left it.
    const entered = this.#enteredWith;
    this.#enteredWith = null;

    if (entered !== null && !sameList(entered, this.value())) {
      this.savedModelChange.emit(this.value());
    }
  }

  /** A change made while focus is elsewhere — a chip dragged in or out, a
      move — is done the moment it lands: said at once. In the row, the
      leave says it. */
  #changedAway(): void {
    if (!this.#focused()) this.savedModelChange.emit(this.value());
  }

  // ── list transforms & DOM helpers ─────────────────────────────────────

  /** Commits the addresses in a run and leaves the rest in the input: a
      typo, and an address the cap turned away (`limit`) — refused, as a
      typo is. A duplicate is dropped. */
  #settle(input: HTMLInputElement, raw: string): void {
    const { next, added, leftover } = settleAddresses(this.value(), raw, {
      rules: this.#rules,
      limit: this.limit(),
    });
    if (added.length) this.value.set(next);

    this.#write(input, leftover);
    this.refused.set(!!input.value);
  }

  /** Adds the new addresses to the list — at the end, or before the entry
      at `at` (a drop) — up to `limit`, each only if its address is not in
      the list yet; the entry already there keeps its name. Returns what
      was added. */
  #insert(incoming: readonly string[], at = Infinity): string[] {
    const { next, added } = insertAddresses(this.value(), incoming, {
      rules: this.#rules,
      limit: this.limit(),
      at,
    });
    if (added.length) this.value.set(next);

    return added;
  }

  /** Moves a chip of the list to stand before the entry at `at` (the end,
      past the last). True when it moved — not when it would stay put. */
  #reorder(address: string, at: number): boolean {
    const { next, moved } = reorderAddress(this.value(), address, at);
    if (moved) this.value.set(next);

    return moved;
  }

  /** Puts text in the input — the one way it is written, so `text` follows. */
  #write(input: HTMLInputElement, text: string): void {
    input.value = text;
    this.#text.set(text);
  }

  /** Whether focus is moving to somewhere else inside the control. */
  #within(event: FocusEvent): boolean {
    const destination = event.relatedTarget as Node | null;
    return !!destination && this.#host.nativeElement.contains(destination);
  }
}
