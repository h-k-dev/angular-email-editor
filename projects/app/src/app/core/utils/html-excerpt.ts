/** The tags that end a line of text: a space stands where they close, so two paragraphs do not run into one word. */
const LINE_END =
  /<(?:br|\/(?:p|div|td|th|tr|li|h[1-6]|blockquote|section|article|header|footer))\b[^>]*>/gi;

/** What an email carries that is never read: its styles, scripts and head. */
const UNREAD = 'head, style, script, template, title';

/**
 * The opening words of an HTML document as plain text — a search result's snippet,
 * a row's preview: tags gone, entities read, every run of white space one space, cut
 * at `length` characters. Merge tags (`{{ … }}`) stay as written.
 *
 * Read by the browser's own parser (`DOMParser`: an inert document — no script runs,
 * no image loads), so `&nbsp;`, comments and broken markup come out as a mail client
 * would show them. The cut is by characters, not words: whoever shows it fades or
 * clamps it anyway.
 */
export function htmlExcerpt(html: string | null | undefined, length = 320): string {
  if (!html) return '';

  const document = new DOMParser().parseFromString(html.replace(LINE_END, '$& '), 'text/html');
  for (const unread of document.querySelectorAll(UNREAD)) unread.remove();

  return (document.body?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, length);
}
