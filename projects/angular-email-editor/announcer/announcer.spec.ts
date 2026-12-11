import { liveRegionAnnouncer } from './announcer';

describe('liveRegionAnnouncer', () => {
  const region = () => document.querySelector<HTMLElement>('[data-email-announcer]');

  // The region is the page's, and the page may be shared with the spec
  // files that ran before this one: start each test without one.
  beforeEach(() => {
    vi.useFakeTimers();
    region()?.remove();
  });

  afterEach(() => {
    vi.useRealTimers();
    region()?.remove();
  });

  it('makes one polite live region for the page, on the first message', () => {
    expect(region()).toBeNull();

    const announcer = liveRegionAnnouncer();

    announcer.say('Moved to Cc: ada@example.com');
    announcer.say('Moved to Bcc: ada@example.com');

    expect(document.querySelectorAll('[data-email-announcer]').length).toBe(1);
    expect(region()!.getAttribute('role')).toBe('status');
    expect(region()!.getAttribute('aria-live')).toBe('polite');
    expect(region()!.textContent).toBe('Moved to Bcc: ada@example.com');
  });

  it('shows a copy and only says the rest', () => {
    const announcer = liveRegionAnnouncer();

    announcer.copied('Copied ada@example.com', 'ada@example.com');

    expect(region()!.textContent).toBe('Copied ada@example.com');
    expect(region()!.style.clipPath).toBe('');

    announcer.say('Moved to Cc: ada@example.com');

    expect(region()!.style.clipPath).toBe('inset(50%)');
  });

  it('says the same thing twice as two changes, and leaves nothing stale', () => {
    const announcer = liveRegionAnnouncer();

    announcer.copied('Copied ada@example.com', 'ada@example.com');

    const first = region()!.firstChild;

    announcer.copied('Copied ada@example.com', 'ada@example.com');

    expect(region()!.firstChild).not.toBe(first);

    vi.advanceTimersByTime(3000);

    expect(region()!.textContent).toBe('');
    expect(region()!.style.clipPath).toBe('inset(50%)');
  });
});
