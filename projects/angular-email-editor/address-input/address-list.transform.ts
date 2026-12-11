import {
  type AddressRules,
  addressKey,
  isMailbox,
  isPending,
} from '@h-k-dev/angular-email-editor/address';

/** Whether a raw header-form entry becomes a chip while typing: a
    well-formed mailbox, or a placeholder a template fills in later.
    Everything else is a typo to hand back. */
export function acceptsAddress(raw: string, rules: AddressRules): boolean {
  return isMailbox(raw, rules) || isPending(raw, rules);
}

/** Splits a raw run into accepted addresses (mailboxes + placeholders) and
    rejected tokens (typos). */
export function partitionTokens(
  raw: string,
  rules: AddressRules,
): { accepted: string[]; rejected: string[] } {
  const accepted: string[] = [];
  const rejected: string[] = [];

  for (const token of rules.split(raw)) {
    if (acceptsAddress(token, rules)) accepted.push(token);
    else rejected.push(token);
  }

  return { accepted, rejected };
}

/** Adds new addresses to `current` — at the end, or before the entry at
    `at` — up to `limit`, each only if its recipient key is not in the list
    yet; the entry already there keeps its name. Pure: returns the updated
    list and the entries actually added. */
export function insertAddresses(
  current: readonly string[],
  incoming: readonly string[],
  options: { readonly rules: AddressRules; readonly limit: number; readonly at?: number },
): { next: string[]; added: string[] } {
  const added: string[] = [];
  if (!incoming.length) return { next: [...current], added };

  const { rules, limit, at = Infinity } = options;
  const seen = new Set(current.map((entry) => addressKey(entry, rules)));

  for (const address of incoming) {
    if (current.length + added.length >= limit) break;

    const key = addressKey(address, rules);
    if (seen.has(key)) continue;

    seen.add(key);
    added.push(address);
  }

  if (!added.length) return { next: [...current], added };

  return {
    next: [...current.slice(0, at), ...added, ...current.slice(at)],
    added,
  };
}

/** Moves `address` within `current` to stand before the entry at `at` (the
    end, past the last). Pure: returns the updated list and whether it
    actually moved. */
export function reorderAddress(
  current: readonly string[],
  address: string,
  at: number,
): { next: string[]; moved: boolean } {
  const from = current.indexOf(address);
  if (from < 0 || at < 0 || at > current.length || at === from || at === from + 1) {
    return { next: [...current], moved: false };
  }

  const to = at > from ? at - 1 : at;
  const next = current.filter((held) => held !== address);

  next.splice(to, 0, address);

  return { next, moved: true };
}

/** Commits the accepted addresses in `raw` into `current` (up to `limit`)
    and computes what stays behind in the text input: typos, and addresses
    turned away by `limit`. Duplicates are dropped. */
export function settleAddresses(
  current: readonly string[],
  raw: string,
  options: { readonly rules: AddressRules; readonly limit: number },
): { next: string[]; added: string[]; leftover: string } {
  const { rules, limit } = options;
  const tokens = rules.split(raw);
  const { next, added } = insertAddresses(
    current,
    tokens.filter((token) => acceptsAddress(token, rules)),
    { rules, limit },
  );
  const listed = new Set(next.map((entry) => addressKey(entry, rules)));
  const left = tokens.filter(
    (token) =>
      !acceptsAddress(token, rules) ||
      (!added.includes(token) && !listed.has(addressKey(token, rules))),
  );

  return { next, added, leftover: left.join(', ') };
}

/** The malformed entries at the end of the list — what focus hands back to
    the input as plain typing. */
export function trailingMalformed(list: readonly string[], rules: AddressRules): string[] {
  let start = list.length;

  while (start > 0 && !acceptsAddress(list[start - 1], rules)) start--;

  return list.slice(start);
}

/** Where the draft starts in the list: trailing malformed entries are the
    typing the row was left with, and no chip is placed among or after them. */
export function draftStart(list: readonly string[], rules: AddressRules): number {
  return list.length - trailingMalformed(list, rules).length;
}

/** Whether two lists hold the exact same entries in the exact same order. */
export function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((entry, index) => entry === b[index]);
}
