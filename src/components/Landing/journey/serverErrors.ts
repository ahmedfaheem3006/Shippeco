import { isArabicText, type JourneyCopy } from '../../../content/journeyI18n'

/** The Backend's validation messages are Arabic. In the English journey a
 *  rejected field keeps its highlight, but shows a neutral English message
 *  instead of the Arabic one. */
export function localizeServerErrors(errors: Record<string, string>, t: JourneyCopy): Record<string, string> {
  if (t.lang === 'ar') return errors
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(errors)) out[k] = isArabicText(v) ? t.serverFieldError : v
  return out
}

/** Same idea for the banner message of a failed submission. */
export function localizeServerMessage(message: string | undefined, t: JourneyCopy): string | undefined {
  if (!message || t.lang === 'ar') return message
  return isArabicText(message) ? t.genericError : message
}
