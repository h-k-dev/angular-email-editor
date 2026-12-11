import { ADDRESS_DRAG_TYPE } from '@h-k-dev/angular-email-editor/address-chip';
import type { AddressInputHost } from '../address-input.host';
import { partitionTokens } from '../list/address-list.transform';

/** The entry a chip on this page last put on the clipboard — by a hold, by
    Ctrl+C or by Ctrl+X. A hold writes plain text only (the async clipboard
    takes no type of ours), so a paste of exactly this text is known to be a
    chip's, and comes back as one. */
let clipboardEntry: string | null = null;

/** Records an address a chip just copied (via hold, Ctrl+C or Ctrl+X) so a
    subsequent paste of the same plain text is recognized as a chip. */
export function recordCopiedAddress(address: string): void {
  clipboardEntry = address;
}

/**
 * Paste behaviour: several addresses become chips and the rest joins what
 * the input already holds. A single token is left to the input so a name
 * with spaces can still be edited before it commits — except a chip's own
 * copy, which comes back as a chip as it was. With a chip picked, what is
 * pasted goes right after it.
 */
export function handleAddressPaste(
  event: ClipboardEvent,
  input: HTMLInputElement,
  host: AddressInputHost,
): void {
  if (host.locked()) return;

  const data = event.clipboardData;
  const text = data?.getData('text') ?? '';
  const chip = [...(data?.types ?? [])].includes(ADDRESS_DRAG_TYPE);
  const entry =
    (chip && data!.getData(ADDRESS_DRAG_TYPE)) || (text === clipboardEntry ? text : '');
  const active = host.active();
  const at = active === null ? host.draftStart() : active + 1;
  if (entry) {
    event.preventDefault();
    host.insert([entry], at);
    host.setActive(null);

    return;
  }

  const tokens = host.rules.split(text);
  if (tokens.length < 2 && active === null) return;

  event.preventDefault();

  if (active === null) {
    host.settle(input, `${input.value}, ${text}`);
    return;
  }

  const { accepted, rejected } = partitionTokens(text, host.rules);

  host.insert(accepted, at);

  if (rejected.length) {
    host.write(input, [input.value, ...rejected].filter(Boolean).join(', '));
    host.setRefused(true);
  }

  host.setActive(null);
}

/**
 * Copy / cut behaviour (Ctrl+C, Ctrl+X, Cmd on a Mac, or the Edit menu)
 * with a chip picked and no text selected: puts the chip on the clipboard
 * as plain text and as `ADDRESS_DRAG_TYPE`, and either cuts it or says
 * the copy, as a hold on the chip does.
 */
export function handleAddressClipboard(
  event: ClipboardEvent,
  input: HTMLInputElement,
  cut: boolean,
  host: AddressInputHost,
): void {
  const address = host.current();
  const data = event.clipboardData;
  if (address === null || !data || input.selectionStart !== input.selectionEnd) return;
  if (cut && host.locked()) return;

  event.preventDefault();
  data.setData('text/plain', address);
  data.setData(ADDRESS_DRAG_TYPE, address);
  recordCopiedAddress(address);

  if (cut) {
    host.remove(address);
    return;
  }

  host.showCopied(address);
}
