import { defaultAddressRules } from '@h-k-dev/angular-email-editor/address';
import {
  acceptsAddress,
  draftStart,
  insertAddresses,
  partitionTokens,
  reorderAddress,
  sameList,
  settleAddresses,
  trailingMalformed,
} from './address-list.transform';

const rules = defaultAddressRules;

describe('address-list.transform', () => {
  describe('acceptsAddress & partitionTokens', () => {
    it('accepts valid mailboxes and placeholders, rejects typos', () => {
      expect(acceptsAddress('ada@example.com', rules)).toBe(true);
      expect(acceptsAddress('Ada Lovelace <ada@example.com>', rules)).toBe(true);
      expect(acceptsAddress('{{contact.email}}', rules)).toBe(true);
      expect(acceptsAddress('not-an-email', rules)).toBe(false);
    });

    it('partitions a mixed run preserving order', () => {
      const { accepted, rejected } = partitionTokens(
        'ada@example.com, typo, {{contact.email}}, oops',
        rules,
      );
      expect(accepted).toEqual(['ada@example.com', '{{contact.email}}']);
      expect(rejected).toEqual(['typo', 'oops']);
    });
  });

  describe('insertAddresses', () => {
    it('deduplicates by recipient key (case-insensitively, ignoring display name)', () => {
      const res = insertAddresses(
        ['Ada <ada@example.com>'],
        ['ADA@EXAMPLE.COM', 'bob@example.com', 'Bob <bob@example.com>'],
        { rules, limit: Infinity },
      );
      expect(res.added).toEqual(['bob@example.com']);
      expect(res.next).toEqual(['Ada <ada@example.com>', 'bob@example.com']);
    });

    it('respects limit and splices at a given index', () => {
      const res = insertAddresses(
        ['a@x.io', 'c@x.io'],
        ['b@x.io', 'd@x.io'],
        { rules, limit: 3, at: 1 },
      );
      expect(res.added).toEqual(['b@x.io']);
      expect(res.next).toEqual(['a@x.io', 'b@x.io', 'c@x.io']);
    });
  });

  describe('reorderAddress', () => {
    it('moves an entry forward or backward and reports no-op positions', () => {
      expect(reorderAddress(['a@x.io', 'b@x.io', 'c@x.io'], 'a@x.io', 3)).toEqual({
        next: ['b@x.io', 'c@x.io', 'a@x.io'],
        moved: true,
      });
      expect(reorderAddress(['a@x.io', 'b@x.io', 'c@x.io'], 'c@x.io', 0)).toEqual({
        next: ['c@x.io', 'a@x.io', 'b@x.io'],
        moved: true,
      });
      expect(reorderAddress(['a@x.io', 'b@x.io'], 'a@x.io', 0).moved).toBe(false);
      expect(reorderAddress(['a@x.io', 'b@x.io'], 'a@x.io', 1).moved).toBe(false);
    });
  });

  describe('settleAddresses', () => {
    it('commits accepted addresses, drops duplicates, and leaves typos + over-limit entries', () => {
      const res = settleAddresses(['a@x.io'], 'a@x.io, b@x.io, c@x.io, typo', {
        rules,
        limit: 2,
      });
      expect(res.next).toEqual(['a@x.io', 'b@x.io']);
      expect(res.added).toEqual(['b@x.io']);
      expect(res.leftover).toBe('c@x.io, typo');
    });
  });

  describe('trailingMalformed & draftStart', () => {
    it('returns only trailing malformed entries and the index before them', () => {
      const list = ['typo-middle', 'a@x.io', 'draft1', 'draft2'];
      expect(trailingMalformed(list, rules)).toEqual(['draft1', 'draft2']);
      expect(draftStart(list, rules)).toBe(2);
    });
  });

  describe('sameList', () => {
    it('checks shallow equality in order', () => {
      expect(sameList(['a', 'b'], ['a', 'b'])).toBe(true);
      expect(sameList(['a', 'b'], ['b', 'a'])).toBe(false);
      expect(sameList(['a'], ['a', 'b'])).toBe(false);
    });
  });
});
