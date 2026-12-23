// Arabic / English copy of the landing-page shipping journey (the
// multi-step calculator). Arabic is the approved original text from
// landingPageContent.ts (JOURNEY / QUOTE_FORM); English is a direct
// translation of the same wording — nothing is promised in one language
// only. The journey is a quote REQUEST reviewed by the team, so neither
// language claims an instant price.
import { usePublicLang, type Lang } from '../i18n/publicLang'
import { COUNTRIES } from '../utils/countries'
import { JOURNEY, QUOTE_FORM } from './landingPageContent'

export type JourneyValidation = {
  numeric: (label: string) => string
  positive: (label: string) => string
  tooLarge: (label: string, max: number) => string
  weight: string
  length: string
  width: string
  height: string
  nameRequired: string
  phoneRequired: string
  phoneInvalid: string
  addressRequired: string
  cityRequired: string
  contentsRequired: string
  valueInvalid: string
}

export type JourneyCopy = {
  lang: Lang
  dir: 'rtl' | 'ltr'
  continueLabel: string
  backLabel: string
  submitting: string
  edit: string
  loading: string
  kg: string
  cm: string
  honeypotLabel: string
  privacyNote: string
  genericError: string
  fieldErrorsMessage: string
  /** Shown next to a field the server rejected when the server's own
   *  message is in the other language. */
  serverFieldError: string
  startOver: string
  serviceChip: string
  removeService: string
  presetsLabel: string
  presetFromSa: string
  presetToSa: string
  swapRoute: string
  contactShortcutRoute: string
  contactShortcutDetails: string
  route: {
    title: string
    description: string
    pickupLabel: string
    deliveryLabel: string
    originCityLabel: string
    destinationCityLabel: string
    cityPlaceholder: string
  }
  country: {
    placeholder: string
    searchPlaceholder: string
    searchAria: (label: string) => string
    clearAria: (label: string) => string
    noResults: string
  }
  phone: { searchPlaceholder: string; noResults: string }
  type: {
    title: string
    document: { title: string; description: string }
    package: { title: string; description: string }
  }
  details: {
    title: string
    note: string
    weightLabel: string
    lengthLabel: string
    widthLabel: string
    heightLabel: string
    addPackageLabel: string
    packageTitle: (n: number) => string
    removePackageLabel: string
  }
  path: {
    title: string
    waybill: { title: string; description: string }
    contact: { title: string; description: string }
  }
  contactForm: {
    title: string
    description: string
    nameLabel: string
    phoneLabel: string
    submitLabel: string
    successMessage: string
  }
  waybillForm: {
    title: string
    senderTitle: string
    receiverTitle: string
    nameLabel: string
    phoneLabel: string
    addressLabel: string
    cityLabel: string
    postalCodeLabel: string
    contentsLabel: string
    contentsPlaceholder: string
    internationalTitle: string
    declaredValueLabel: string
    declaredCurrencyLabel: string
    customsInfoLabel: string
    customsPlaceholder: string
    reviewCta: string
    reviewTitle: string
    reviewRoute: string
    reviewShipment: string
    reviewValue: string
    reviewService: string
    packageCount: (n: number) => string
    currencies: Record<string, string>
    submitLabel: string
    pendingReviewNote: string
    successMessage: string
  }
  validation: JourneyValidation
}

export const JOURNEY_AR: JourneyCopy = {
  lang: 'ar',
  dir: 'rtl',
  continueLabel: JOURNEY.continueLabel,
  backLabel: JOURNEY.backLabel,
  submitting: 'جارِ الإرسال...',
  edit: 'تعديل',
  loading: 'جارِ التحميل',
  kg: 'كجم',
  cm: 'سم',
  honeypotLabel: 'اتركه فارغًا',
  privacyNote: QUOTE_FORM.privacyNote,
  genericError: 'تعذر إرسال الطلب، حاول مرة أخرى.',
  fieldErrorsMessage: QUOTE_FORM.fieldErrorsMessage,
  serverFieldError: 'تحقق من هذا الحقل.',
  startOver: 'إرسال طلب آخر',
  serviceChip: 'الخدمة المطلوبة',
  removeService: 'إزالة الخدمة المختارة',
  presetsLabel: 'مسارات سريعة:',
  presetFromSa: 'من السعودية',
  presetToSa: 'إلى السعودية',
  swapRoute: 'تبديل الاستلام والتسليم',
  contactShortcutRoute: 'تفضّل أن يتواصل معك فريقنا مباشرة؟',
  contactShortcutDetails: 'لا تعرف الوزن أو الأبعاد بعد؟',
  route: {
    ...JOURNEY.route,
    originCityLabel: 'مدينة الاستلام (اختياري)',
    destinationCityLabel: 'مدينة التسليم (اختياري)',
    cityPlaceholder: 'مثال: الدمام',
  },
  country: {
    placeholder: 'ابحث عن دولة',
    searchPlaceholder: 'ابحث بالاسم العربي أو الإنجليزي',
    searchAria: (label) => `بحث: ${label}`,
    clearAria: (label) => `مسح ${label}`,
    noResults: 'لا توجد نتائج — يمكنك اختيار «تواصلوا معي» بالأسفل',
  },
  phone: { searchPlaceholder: 'ابحث بالاسم أو المفتاح...', noResults: 'لا توجد نتائج' },
  type: JOURNEY.type,
  details: JOURNEY.details,
  path: JOURNEY.path,
  contactForm: JOURNEY.contactForm,
  waybillForm: {
    ...JOURNEY.waybillForm,
    contentsPlaceholder: 'مثال: ملابس، مستندات رسمية، إكسسوارات...',
    internationalTitle: 'معلومات الشحن الدولي',
    customsPlaceholder: 'أي معلومات تساعد في إجراءات التخليص (اختياري)',
    reviewCta: 'مراجعة الطلب',
    reviewRoute: 'المسار',
    reviewShipment: 'الشحنة',
    reviewValue: 'القيمة التقريبية',
    reviewService: 'الخدمة المطلوبة',
    packageCount: (n) => `طرد × ${n}`,
    currencies: { SAR: 'ريال سعودي', EGP: 'جنيه مصري', USD: 'دولار أمريكي', EUR: 'يورو' },
  },
  validation: {
    numeric: (label) => `أدخل ${label} بالأرقام`,
    positive: (label) => `${label} يجب أن يكون أكبر من صفر`,
    tooLarge: (label, max) => `${label} أكبر من الحد المسموح (${max})`,
    weight: 'الوزن',
    length: 'الطول',
    width: 'العرض',
    height: 'الارتفاع',
    nameRequired: 'الاسم مطلوب',
    phoneRequired: 'رقم الجوال مطلوب',
    phoneInvalid: 'رقم الجوال غير صحيح للدولة المختارة',
    addressRequired: 'العنوان مطلوب',
    cityRequired: 'المدينة مطلوبة',
    contentsRequired: 'اذكر محتويات الشحنة',
    valueInvalid: 'أدخل قيمة صحيحة أكبر من صفر',
  },
}

export const JOURNEY_EN: JourneyCopy = {
  lang: 'en',
  dir: 'ltr',
  continueLabel: 'Continue',
  backLabel: 'Back',
  submitting: 'Sending...',
  edit: 'Edit',
  loading: 'Loading',
  kg: 'kg',
  cm: 'cm',
  honeypotLabel: 'Leave this empty',
  privacyNote: 'We will use your details to contact you about your shipping request.',
  genericError: 'We couldn’t send your request. Please try again.',
  fieldErrorsMessage: 'Please check the highlighted fields below.',
  serverFieldError: 'Please check this field.',
  startOver: 'Send another request',
  serviceChip: 'Requested service',
  removeService: 'Remove the selected service',
  presetsLabel: 'Quick routes:',
  presetFromSa: 'From Saudi Arabia',
  presetToSa: 'To Saudi Arabia',
  swapRoute: 'Swap pickup and delivery',
  contactShortcutRoute: 'Would you rather our team contacted you directly?',
  contactShortcutDetails: 'Don’t know the weight or dimensions yet?',
  route: {
    title: 'Where from, and where to?',
    description: 'Choose the country and city. We don’t need a full address yet.',
    pickupLabel: 'Pickup from',
    deliveryLabel: 'Deliver to',
    originCityLabel: 'Pickup city (optional)',
    destinationCityLabel: 'Delivery city (optional)',
    cityPlaceholder: 'e.g. Dammam',
  },
  country: {
    placeholder: 'Search for a country',
    searchPlaceholder: 'Search by English or Arabic name',
    searchAria: (label) => `Search: ${label}`,
    clearAria: (label) => `Clear ${label}`,
    noResults: 'No results — you can choose “Contact me” below',
  },
  phone: { searchPlaceholder: 'Search by name or code...', noResults: 'No results' },
  type: {
    title: 'What are you shipping?',
    document: { title: 'Documents', description: 'Documents and papers' },
    package: { title: 'Parcel', description: 'Products or items in a parcel' },
  },
  details: {
    title: 'Shipment weight and dimensions',
    note: 'Enter the weight and dimensions after packing so we can review your shipment details accurately.',
    weightLabel: 'Weight (kg)',
    lengthLabel: 'Length (cm)',
    widthLabel: 'Width (cm)',
    heightLabel: 'Height (cm)',
    addPackageLabel: 'Add another parcel',
    packageTitle: (n) => `Parcel ${n}`,
    removePackageLabel: 'Remove',
  },
  path: {
    title: 'How would you like to continue?',
    waybill: {
      title: 'Complete the waybill details',
      description: 'Enter the sender and receiver details to complete your shipping request.',
    },
    contact: {
      title: 'Contact me',
      description: 'Leave your name and mobile number, and our team will contact you about your shipment.',
    },
  },
  contactForm: {
    title: 'Contact me',
    description: 'Leave your name and mobile number and our team will contact you about your shipment — no need to complete the rest of the details now.',
    nameLabel: 'Name',
    phoneLabel: 'Mobile number',
    submitLabel: 'Send contact request',
    successMessage: 'We’ve received your request. The SHIPPEC team will contact you about your shipment.',
  },
  waybillForm: {
    title: 'Complete the waybill details',
    senderTitle: 'Sender details',
    receiverTitle: 'Receiver details',
    nameLabel: 'Name',
    phoneLabel: 'Mobile number',
    addressLabel: 'Address',
    cityLabel: 'City',
    postalCodeLabel: 'Postal code (optional)',
    contentsLabel: 'Shipment contents',
    contentsPlaceholder: 'e.g. clothes, official documents, accessories...',
    internationalTitle: 'International shipping details',
    declaredValueLabel: 'Approximate value (optional)',
    declaredCurrencyLabel: 'Currency',
    customsInfoLabel: 'Additional customs information (optional)',
    customsPlaceholder: 'Anything that helps with customs clearance (optional)',
    reviewCta: 'Review request',
    reviewTitle: 'Review your request',
    reviewRoute: 'Route',
    reviewShipment: 'Shipment',
    reviewValue: 'Approximate value',
    reviewService: 'Requested service',
    packageCount: (n) => `Parcel × ${n}`,
    currencies: { SAR: 'Saudi riyal', EGP: 'Egyptian pound', USD: 'US dollar', EUR: 'Euro' },
    submitLabel: 'Send waybill request',
    pendingReviewNote: 'The waybill is not issued automatically — your request reaches our team as “pending review”, and we will contact you to confirm the details.',
    successMessage: 'We’ve received your waybill request; it is now pending review by our team. We will contact you soon.',
  },
  validation: {
    numeric: (label) => `Enter the ${label} as a number`,
    positive: (label) => `The ${label} must be greater than zero`,
    tooLarge: (label, max) => `The ${label} is above the allowed limit (${max})`,
    weight: 'weight',
    length: 'length',
    width: 'width',
    height: 'height',
    nameRequired: 'Name is required',
    phoneRequired: 'Mobile number is required',
    phoneInvalid: 'This mobile number isn’t valid for the selected country',
    addressRequired: 'Address is required',
    cityRequired: 'City is required',
    contentsRequired: 'Describe the shipment contents',
    valueInvalid: 'Enter a valid value greater than zero',
  },
}

export const JOURNEY_COPY: Record<Lang, JourneyCopy> = { ar: JOURNEY_AR, en: JOURNEY_EN }

/** Current journey copy (Arabic on the server / prerender). */
export function useJourney(): JourneyCopy {
  const lang = usePublicLang((s) => s.lang)
  return JOURNEY_COPY[lang] ?? JOURNEY_AR
}

/** Country name in the journey's language (curated list, then Intl, else ISO). */
const regionNames: Partial<Record<Lang, Intl.DisplayNames | null>> = {}
export function countryLabel(iso: string, lang: Lang): string {
  if (!iso) return ''
  const known = COUNTRIES.find((c) => c.iso === iso)
  if (known) return lang === 'en' ? known.nameEn : known.nameAr
  if (regionNames[lang] === undefined) {
    try { regionNames[lang] = new Intl.DisplayNames([lang], { type: 'region' }) } catch { regionNames[lang] = null }
  }
  try {
    const name = /^[A-Z]{2}$/.test(iso) ? regionNames[lang]?.of(iso) : undefined
    return name && name !== iso ? name : iso
  } catch {
    return iso
  }
}

/** True when a message contains Arabic letters — used to swap a server
 *  message for the English generic one in the English journey. */
export function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text)
}
