/** Class names of the shared authentication design (components/Auth/AuthLayout). */

export type AuthDir = 'rtl' | 'ltr'

/** Small pill / link for the top bar: white over the phone header, grey on the desktop form column. */
export const authTopBarItemCls =
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors text-white/90 hover:bg-white/10 lg:text-gray-600 lg:hover:bg-gray-100 dark:lg:text-gray-300 dark:lg:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40'

const INPUT_BASE =
  'w-full bg-white dark:bg-slate-900 border-2 border-gray-200 dark:border-slate-700 rounded-xl py-3.5 text-gray-900 dark:text-white text-sm focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-600 aria-[invalid=true]:border-red-400 dark:aria-[invalid=true]:border-red-500/70'

/** Class of an auth input: icon padding on the start side, room for the eye button when `withToggle`. */
export function authInputClass(dir: AuthDir, opts: { withToggle?: boolean; ltrText?: boolean } = {}) {
  const pad = opts.withToggle ? 'pl-12 pr-12' : dir === 'rtl' ? 'pl-4 pr-12' : 'pl-12 pr-4'
  return `${INPUT_BASE} ${pad}${opts.ltrText ? ' font-inter' : ''}`
}

/** Link style inside the auth pages. */
export const authLinkCls = 'font-bold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40'
