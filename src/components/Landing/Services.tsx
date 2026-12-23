import { Globe, Truck, Route, FileCheck, Warehouse, PackageCheck, Droplet, Building, ShoppingBag, ChevronDown } from 'lucide-react'
import { SERVICES, type ServiceItem } from '../../content/landingPageContent'
import { requestService } from './journey/journeyBus'
import { useLanding } from '../../content/landingI18n'

const ICONS: Record<ServiceItem['icon'], typeof Globe> = {
  globe: Globe,
  truck: Truck,
  route: Route,
  'file-check': FileCheck,
  warehouse: Warehouse,
  'package-check': PackageCheck,
  droplet: Droplet,
  building: Building,
  'shopping-bag': ShoppingBag,
}

const BEST_PATH_HINT: Record<'ar' | 'en', Record<ServiceItem['bestPath'], string>> = {
  ar: {
    waybill: 'الأنسب لهذه الخدمة: استكمال بيانات البوليصة مباشرة من "احسب سعر شحنتك".',
    contact: 'الأنسب لهذه الخدمة: اترك بياناتك عبر "تواصلوا معي" ليتولى فريقنا التفاصيل معك.',
  },
  en: {
    waybill: 'Best for this service: complete the waybill details directly from “Calculate your shipping price”.',
    contact: 'Best for this service: leave your details via “Contact me” and our team will handle the rest with you.',
  },
}

export function LandingServices() {
  const copy = useLanding()
  return (
    <section id="services" className="scroll-mt-20 bg-gray-50 border-y border-gray-100">
      <div className="max-w-6xl mx-auto px-5 py-16 md:py-20">
        <div className="text-center max-w-2xl mx-auto shp-reveal">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900">{copy.servicesTitle}</h2>
          <p className="mt-2 text-gray-500">{copy.servicesSubtitle}</p>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 shp-reveal">
          {copy.services.map((service, idx) => {
            const Icon = ICONS[service.icon]
            return (
              <article
                key={service.title}
                className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col gap-3"
              >
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Icon size={22} aria-hidden="true" />
                </div>
                <h3 className="font-bold text-gray-900">{service.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed flex-1">{service.description}</p>
                <details className="group">
                  <summary className="cursor-pointer list-none inline-flex items-center gap-1 text-sm font-bold text-indigo-600 select-none">
                    {copy.serviceDetails}
                    <ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="mt-2 text-xs text-gray-500 leading-relaxed">{BEST_PATH_HINT[copy.lang][service.bestPath]}</p>
                  <button
                    type="button"
                    // The quote request always carries the Arabic service name the team uses.
                    onClick={() => requestService({ serviceName: SERVICES[idx]?.title ?? service.title, path: service.bestPath })}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 active:scale-[0.98] transition-all"
                  >
                    {copy.serviceRequest}
                  </button>
                </details>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
