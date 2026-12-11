import { InjectionToken, Provider } from '@angular/core';

/**
 * How the library tells the user something happened that no control on the
 * page shows by itself — one place for the whole page, not one per
 * component: a chip that was copied does not change its look, and a chip
 * that moved to another row says so nowhere on itself.
 *
 * The library's own is a single live region (`liveRegionAnnouncer`). A
 * host with a toast of its own routes these there with
 * `provideEmailAnnouncer`.
 */
export interface Announcer {
  /** Something went to the clipboard: seen and said. `message` is the
      wording the component was given ("Copied ada@example.com"), `text`
      what was copied — for a host that words it itself. */
  copied(message: string, text: string): void;

  /** Said to assistive tech only: nothing to see ("Moved to Cc: …"). */
  say(message: string): void;
}

/** How long a message stands: a receipt, read at a glance. */
const SHOWN_MS = 3000;

/** Spoken, not shown — hidden the way a screen-reader-only label is. */
const SAID =
  'position: fixed; width: 1px; height: 1px; margin: -1px; overflow: hidden; ' +
  'clip-path: inset(50%); white-space: nowrap;';

/** Shown and spoken: a small receipt at the foot of the window, in the
    inverse surface — over the page, out of the way of what was copied. */
const SHOWN =
  'position: fixed; z-index: 2147483647; inset-block-end: 24px; inset-inline: 0; ' +
  'width: fit-content; max-width: min(480px, calc(100vw - 32px)); margin-inline: auto; ' +
  'box-sizing: border-box; padding: 8px 16px; overflow: hidden; ' +
  'text-overflow: ellipsis; white-space: nowrap; pointer-events: none; ' +
  'border-radius: var(--email-announcer-corner, var(--mat-sys-corner-small, 8px)); ' +
  'background-color: var(--email-announcer-background, var(--mat-sys-inverse-surface, light-dark(#303030, #e3e3e3))); ' +
  'color: var(--email-announcer-color, var(--mat-sys-inverse-on-surface, light-dark(#f2f2f2, #303030))); ' +
  'font-family: var(--email-announcer-font-family, var(--mat-sys-body-medium-font, system-ui, sans-serif)); ' +
  'font-size: var(--email-announcer-font-size, var(--mat-sys-body-medium-size, 0.875rem)); ' +
  'line-height: var(--email-announcer-line-height, var(--mat-sys-body-medium-line-height, 1.25rem));';

/**
 * The library's own announcer: one polite live region for the page, made
 * on the first message and kept — a region has to be in the document before
 * its text arrives, or the text is not announced. A copy is shown in it as
 * a small receipt at the foot of the window; everything else is only said.
 * Each message replaces the last and goes after a moment, so the same
 * thing done twice is said twice and nothing stale is left to be read.
 */
export function liveRegionAnnouncer(): Announcer {
  return {
    copied: (message) => tell(message, SHOWN),
    say: (message) => tell(message, SAID),
  };
}

/** The page's region and the timer that empties it: one of each, however
    many announcers are made — two applications on a page share it. */
let region: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function tell(message: string, style: string): void {
  if (!region?.isConnected) {
    region = document.createElement('div');
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    region.setAttribute('data-email-announcer', '');
    document.body.append(region);
  }

  const live = region;

  live.style.cssText = style;
  // A new text node each time: the same words again are still a change.
  live.replaceChildren(document.createTextNode(message));
  clearTimeout(timer);
  timer = setTimeout(() => {
    live.replaceChildren();
    live.style.cssText = SAID;
  }, SHOWN_MS);
}

/** The announcer in force — the library's live region, or the host's. */
export const EMAIL_ANNOUNCER = new InjectionToken<Announcer>('EMAIL_ANNOUNCER', {
  providedIn: 'root',
  factory: liveRegionAnnouncer,
});

/** Routes the library's announcements to the host's own — its toast, its
    live announcer:
 *
 *     provideEmailAnnouncer(() => {
 *       const toast = inject(Toast);
 *       return { copied: (message) => toast.show(message), say: (message) => live.announce(message) };
 *     })
 */
export function provideEmailAnnouncer(factory: () => Announcer): Provider {
  return { provide: EMAIL_ANNOUNCER, useFactory: factory };
}
