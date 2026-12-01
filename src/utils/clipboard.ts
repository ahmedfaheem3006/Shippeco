/**
 * Copies text to the clipboard. The text may still be loading (a Promise):
 * Safari only lets a page write to the clipboard during the click itself, so
 * the write is started at once with a ClipboardItem that resolves later.
 * A failure of the text itself (the Promise rejects) is re-thrown unchanged;
 * a clipboard that refuses every method throws ClipboardUnavailableError.
 */
export class ClipboardUnavailableError extends Error {
  constructor() {
    super('clipboard unavailable')
    this.name = 'ClipboardUnavailableError'
  }
}

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false
  const el = document.createElement('textarea')
  el.value = text
  el.setAttribute('readonly', '')
  el.style.position = 'fixed'
  el.style.left = '-9999px'
  document.body.appendChild(el)
  try {
    el.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(el)
  }
}

export async function copyText(text: string | Promise<string>): Promise<string> {
  const pending = Promise.resolve(text)
  pending.catch(() => undefined) // reported below, never as "unhandled"
  const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined

  if (typeof text !== 'string' && clip?.write && typeof ClipboardItem !== 'undefined') {
    try {
      await clip.write([new ClipboardItem({ 'text/plain': pending.then((t) => new Blob([t], { type: 'text/plain' })) })])
      return await pending
    } catch {
      await pending // the text failed → that error, not a clipboard one
    }
  }

  const value = await pending
  if (clip?.writeText) {
    try {
      await clip.writeText(value)
      return value
    } catch {
      /* fall back below */
    }
  }
  if (legacyCopy(value)) return value
  throw new ClipboardUnavailableError()
}
