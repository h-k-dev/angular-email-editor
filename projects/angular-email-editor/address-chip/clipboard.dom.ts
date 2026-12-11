/** The copy command, on a throwaway selection: the fallback for a clipboard
    API that refuses. True when the browser reports the copy done. */
function copyWithCommand(text: string): boolean {
  const scratch = document.createElement('textarea');

  scratch.value = text;
  scratch.setAttribute('readonly', '');
  scratch.style.position = 'fixed';
  scratch.style.top = '-1000px';
  document.body.append(scratch);
  scratch.select();

  let done = false;

  try {
    done = document.execCommand('copy');
  } catch {
    done = false;
  }

  scratch.remove();

  return done;
}

/** Writes plain text to the clipboard: the async Clipboard API first,
    falling back to `document.execCommand('copy')` on a throwaway textarea
    when the API is absent or refuses (an unfocused document, an insecure
    context). Resolves to whether the copy went through. */
export async function writeClipboardText(text: string): Promise<boolean> {
  if (!document.hasFocus()) window.focus();

  const modern = navigator.clipboard
    ? navigator.clipboard.writeText(text).then(() => true)
    : Promise.resolve(false);

  return (await modern.catch(() => false)) || copyWithCommand(text);
}
