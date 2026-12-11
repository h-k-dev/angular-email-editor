import { separatesAt } from '@h-k-dev/angular-email-editor/address';
import type { AddressInputHost } from '../address-input.host';
import { acceptsAddress } from '../list/address-list.transform';

/**
 * Keyboard behaviour for the address input:
 * - Commits on `,`, `;`, `Enter`, `Tab` (when an address was typed).
 * - Takes the last chip back for editing on `Backspace` when empty.
 * - Walks chips with `←` / `→`, reorders with `Alt+←` / `Alt+→`, edits
 *   with `Enter` / `F2`, removes with `Backspace` / `Delete`, and drops
 *   the highlight on `Escape`.
 */
export function handleAddressInputKeydown(
  event: KeyboardEvent,
  input: HTMLInputElement,
  host: AddressInputHost,
): void {
  // An IME's own Enter picks its candidate; nothing here may act on it.
  if (event.isComposing) return;

  const active = host.active();
  if (active !== null && handleActiveChipKey(event, active, input, host)) return;

  switch (event.key) {
    case 'ArrowLeft': {
      // From the start of the typing, ← reaches the last chip — the
      // typing becoming chips first, when it holds an address.
      if (input.selectionStart !== 0 || input.selectionEnd !== 0 || host.locked()) return;
      const typed = host.rules.split(input.value).some((token) => acceptsAddress(token, host.rules));
      if (typed) host.settle(input, input.value);
      const last = host.value().length - 1;
      if (typed || last >= 0) event.preventDefault();
      if (last >= 0) host.setActive(last);
      return;
    }
    case ',':
    case ';':
      // Inside a quoted name or angle brackets the character is the
      // mailbox's own: `"Lovelace, Ada"`.
      if (!separatesAt(input.value, input.selectionStart ?? input.value.length)) return;
      event.preventDefault();
      host.settle(input, input.value);
      return;
    case 'Enter':
      // Swallowed even with nothing typed: Enter in an address row must
      // never submit the form around it. The subject line is where Enter
      // sends.
      event.preventDefault();
      host.settle(input, input.value);
      return;
    case 'Tab':
      // Tab on an address commits it and keeps the caret here, ready for
      // the next one — the list is not left until there is nothing more
      // to commit. Tab on nothing, on a typo, or backwards leaves the
      // field as ever, and leaving commits and flags what was typed.
      if (
        event.shiftKey ||
        !host.rules.split(input.value).some((token) => acceptsAddress(token, host.rules))
      ) {
        return;
      }
      event.preventDefault();
      host.settle(input, input.value);
      return;
    case 'Backspace': {
      // On nothing typed, the last chip comes back to be edited — the one
      // pending edit.
      if (input.value) return;
      const previous = host.value().at(-1);
      if (previous === undefined || host.locked()) return;
      event.preventDefault();
      host.edit(previous, input);
      return;
    }
  }
}

/** The keys that act on the highlighted chip. True when one did. The
    arrows walk the chips: ← stops at the first, → past the last returns
    to the caret. */
function handleActiveChipKey(
  event: KeyboardEvent,
  active: number,
  input: HTMLInputElement,
  host: AddressInputHost,
): boolean {
  const chips = host.value();
  if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    // Alt+← / Alt+→ move the chip a place — the drag's reorder, by key.
    // At either end there is nowhere to go, and the key is still the
    // chip's: it never walks the highlight instead.
    if (host.locked()) return false;

    const address = chips[active];
    if (host.reorder(address, event.key === 'ArrowLeft' ? active - 1 : active + 2)) {
      host.setActive(host.value().indexOf(address));
      host.touch();
    }

    event.preventDefault();

    return true;
  }

  switch (event.key) {
    case 'ArrowLeft':
      host.setActive(Math.max(0, active - 1));
      break;
    case 'ArrowRight':
      if (active + 1 < chips.length) {
        host.setActive(active + 1);
      } else {
        host.setActive(null);
        input.setSelectionRange(0, 0);
      }
      break;
    case 'Escape':
      host.setActive(null);
      break;
    case 'Enter':
    case 'F2':
      host.edit(chips[active], input);
      break;
    case 'Backspace':
    case 'Delete':
      if (host.locked()) return false;
      host.remove(chips[active]);
      break;
    default:
      return false;
  }

  event.preventDefault();

  return true;
}
