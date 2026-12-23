import { create } from 'zustand'
import { useEffect } from 'react'

/**
 * Language of the PUBLIC site (landing page + customer account pages).
 * The ERP stays Arabic. Persisted per browser; <html lang/dir> follow it.
 */
export type Lang = 'ar' | 'en'
const KEY = 'shippec_lang'

function initial(): Lang {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    if (v === 'ar' || v === 'en') return v
  } catch { /* ignore */ }
  return 'ar'
}

type State = { lang: Lang; setLang: (l: Lang) => void; toggle: () => void }

export const usePublicLang = create<State>((set, get) => ({
  lang: initial(),
  setLang: (lang) => {
    try { localStorage.setItem(KEY, lang) } catch { /* ignore */ }
    set({ lang })
  },
  toggle: () => get().setLang(get().lang === 'ar' ? 'en' : 'ar'),
}))

/** Applies lang/dir to <html> while a public page is mounted (restores Arabic/RTL after). */
export function useDocumentLang(lang: Lang) {
  useEffect(() => {
    const el = document.documentElement
    const prev = { lang: el.lang, dir: el.dir }
    el.lang = lang
    el.dir = lang === 'ar' ? 'rtl' : 'ltr'
    return () => {
      el.lang = prev.lang || 'ar'
      el.dir = prev.dir || 'rtl'
    }
  }, [lang])
}

export type Dict = Record<string, { ar: string; en: string }>

export function makeT(dict: Dict, lang: Lang) {
  return (key: string, vars?: Record<string, string | number>) => {
    const entry = dict[key]
    let s = entry ? entry[lang] : key
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
    return s
  }
}
