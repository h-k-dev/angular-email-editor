import type { AddressRules } from '@h-k-dev/angular-email-editor/address';

/** What the keyboard and clipboard behaviours read and ask of an address
    input: its list, its picked chip, and the commands that change them.
    The input hands over one, built from its own private members, so the
    rules of the list stay the list's. */
export interface AddressInputHost {
  /** The address rule in force. */
  readonly rules: AddressRules;
  /** The committed addresses, in header form. */
  value(): readonly string[];
  /** Nothing may change: disabled or read-only. */
  locked(): boolean;

  /** The picked chip, by index in the value, or null. */
  active(): number | null;
  setActive(index: number | null): void;
  /** The picked chip's address, or null. */
  current(): string | null;

  /** Where the draft starts in the list: nothing is placed past it. */
  draftStart(): number;
  /** Adds the new addresses — at the end, or before the entry at `at`.
      Returns what was added. */
  insert(incoming: readonly string[], at?: number): string[];
  /** Commits the addresses in a run and leaves the rest in the input. */
  settle(input: HTMLInputElement, raw: string): void;
  /** Moves a chip to stand before the entry at `at`. True when it moved. */
  reorder(address: string, at: number): boolean;
  /** Takes a chip back for editing. */
  edit(address: string, input: HTMLInputElement): void;
  remove(address: string): void;

  /** Puts text in the input. */
  write(input: HTMLInputElement, text: string): void;
  /** The input holds text a commit left behind. */
  setRefused(refused: boolean): void;
  /** Says the chip was copied. */
  showCopied(address: string): void;
  /** The field was worked: touched. */
  touch(): void;
}
