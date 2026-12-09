import { htmlExcerpt } from './html-excerpt';

describe('htmlExcerpt', () => {
  it('is empty for no HTML', () => {
    expect(htmlExcerpt(null)).toBe('');
    expect(htmlExcerpt('')).toBe('');
  });

  it('reads the text out of the tags, one space between two blocks', () => {
    expect(htmlExcerpt('<h1>Reminder</h1><p>Your appointment<br>is <b>tomorrow</b>.</p>')).toBe(
      'Reminder Your appointment is tomorrow.',
    );
  });

  it('keeps the words of two table cells apart', () => {
    expect(
      htmlExcerpt('<table><tr><td>Hours</td><td>12</td></tr><tr><td>Total</td></tr></table>'),
    ).toBe('Hours 12 Total');
  });

  it('leaves out what is never read: head, styles, scripts, comments', () => {
    const html = `<html><head><title>T</title><style>p { color: red }</style></head>
      <body><!-- hidden --><style>.a{}</style><script>alert(1)</script><p>Hello</p></body></html>`;

    expect(htmlExcerpt(html)).toBe('Hello');
  });

  it('reads entities and folds white space', () => {
    expect(htmlExcerpt('<p>M&uuml;ller&nbsp;&amp;   Partner\n\n</p>')).toBe('Müller & Partner');
  });

  it('keeps merge tags as written', () => {
    expect(htmlExcerpt('<p>Dear {{customer_name}},</p>')).toBe('Dear {{customer_name}},');
  });

  it('is cut at the length asked for', () => {
    expect(htmlExcerpt(`<p>${'a'.repeat(50)}</p>`, 10)).toBe('a'.repeat(10));
  });
});
