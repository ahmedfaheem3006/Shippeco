import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import type { Invoice, InvoiceTemplate } from '../utils/models'
import { downloadInvoicePDF, prefetchInvoicePdfLibs } from '../utils/pdfGenerator'

export const PDF_PREPARING = 'جاري تجهيز PDF...'
/** Shown only when the PDF is not ready almost at once (a cache hit never flashes it). */
const PREPARING_TOAST_DELAY_MS = 250

/**
 * «تحميل PDF» with feedback: the button shows a spinner and is disabled while
 * that invoice's PDF is being prepared; a second click is ignored.
 */
export function useInvoicePdfDownload() {
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set())
  const busyRef = useRef(new Set<string>())

  useEffect(() => { prefetchInvoicePdfLibs() }, [])

  const download = useCallback(async (inv: Invoice, tmpl: InvoiceTemplate) => {
    const id = String(inv.id)
    if (busyRef.current.has(id)) return
    busyRef.current.add(id)
    setBusy(new Set(busyRef.current))
    const toastId = `pdf-${id}`
    const timer = setTimeout(() => toast.loading(PDF_PREPARING, { id: toastId }), PREPARING_TOAST_DELAY_MS)
    try {
      await downloadInvoicePDF(inv, tmpl)
    } finally {
      clearTimeout(timer)
      toast.dismiss(toastId)
      busyRef.current.delete(id)
      setBusy(new Set(busyRef.current))
    }
  }, [])

  const isBusy = useCallback((id: string | number) => busy.has(String(id)), [busy])
  return { download, isBusy }
}
