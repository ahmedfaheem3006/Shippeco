import { useState, type FormEvent } from 'react'
import { ExternalLink, PackageSearch } from 'lucide-react'
import { useLanding } from '../../content/landingI18n'
import { dhlTrackingUrl } from './dhlTracking'

/**
 * «التتبع»: hands the waybill number to DHL Express's own public tracking
 * page (opened in a new tab). Nothing is looked up or shown by SHIPPEC here,
 * so no shipment data is exposed and no status is invented.
 */
export function LandingTrackingSection() {
  const copy = useLanding()
  const [awb, setAwb] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = awb.replace(/[\s-]/g, '')
    if (!/^\d{10,11}$/.test(clean)) { setError(copy.tracking.invalid); return }
    setError(null)
    window.open(dhlTrackingUrl(clean, copy.lang), '_blank', 'noopener,noreferrer')
  }

  return (
    <section id="tracking" className="scroll-mt-24 px-5 pb-16 md:pb-20" data-testid="landing-tracking">
      <div className="shp-reveal mx-auto flex max-w-5xl flex-col gap-6 rounded-[28px] bg-gradient-to-br from-[#071a3d] to-[#0d3a7a] p-6 text-white shadow-xl md:flex-row md:items-center md:p-10">
        <div className="flex-1">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10"><PackageSearch size={24} aria-hidden="true" /></span>
          <h2 className="mt-4 text-2xl font-extrabold sm:text-3xl">{copy.tracking.title}</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-white/75">{copy.tracking.description}</p>
        </div>
        <form onSubmit={submit} className="w-full md:w-[420px]" noValidate data-fab-avoid>
          <label htmlFor="landing-awb" className="mb-2 block text-sm font-bold text-white/90">{copy.tracking.label}</label>
          <div className="flex gap-2">
            <input
              id="landing-awb"
              value={awb}
              onChange={(e) => { setAwb(e.target.value); if (error) setError(null) }}
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              maxLength={14}
              placeholder={copy.tracking.placeholder}
              aria-invalid={!!error || undefined}
              aria-describedby={error ? 'landing-awb-error' : 'landing-awb-note'}
              className="h-12 min-w-0 flex-1 rounded-xl border border-white/20 bg-white/10 px-4 text-[15px] font-semibold tracking-wider text-white placeholder:text-white/40 outline-none transition focus:border-[#4aa3ff] focus:bg-white/15 focus:ring-4 focus:ring-[#4aa3ff]/25"
              data-testid="landing-awb-input"
            />
            <button type="submit" className="shp-btn inline-flex h-12 items-center gap-1.5 rounded-xl bg-white px-5 text-sm font-extrabold text-[#071a3d] hover:bg-blue-50" data-testid="landing-awb-submit">
              {copy.tracking.submit}
              <ExternalLink size={15} aria-hidden="true" />
            </button>
          </div>
          {error ? (
            <p id="landing-awb-error" role="alert" className="mt-2 text-xs font-bold text-red-300">{error}</p>
          ) : (
            <p id="landing-awb-note" className="mt-2 text-xs text-white/55">{copy.tracking.note}</p>
          )}
        </form>
      </div>
    </section>
  )
}
