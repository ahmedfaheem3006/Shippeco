// Arabic / English copy of the public homepage.
//
// Arabic is the default and the prerendered (SEO) version; English is shown
// after the visitor switches language (stored per browser, see
// i18n/publicLang.ts). The Arabic texts are the existing approved ones from
// landingPageContent.ts plus the new hero / navbar copy; English is a direct
// translation of the same claims — nothing is added in one language only.
import { usePublicLang, type Lang } from '../i18n/publicLang'
import {
  ABOUT, COMPANY, CONTACT, CUSTOMER_EXPERIENCE_SECTION, FAQ, FEATURES, FINAL_CTA, HOW_IT_WORKS, SERVICES,
  SHIPMENT_DETAILS_SECTION, VISIT_SECTION, type ServiceItem,
} from './landingPageContent'

export type LandingCopy = {
  lang: Lang
  dir: 'rtl' | 'ltr'
  nav: { href: string; label: string }[]
  menuOpen: string
  menuClose: string
  langSwitch: string
  langSwitchAria: string
  hero: {
    badge: string
    titleLine1: string
    titleLine2: string
    description: string
    primaryCta: string
    secondaryCta: string
    trust: string[]
    imageAlt: string
  }
  /** The floating quick-contact bar (WhatsApp · call · calculate). */
  fab: { region: string; whatsapp: string; whatsappAria: string; call: string; callAria: string; calculate: string }
  calc: {
    steps: string[]
    title: string
    description: string
    presetsLabel: string
    presetFromSa: string
    presetToSa: string
    sideTitle: string
    sideBody: string
    sidePoints: string[]
    regionLabel: string
  }
  tracking: { title: string; description: string; label: string; placeholder: string; submit: string; invalid: string; note: string }
  features: { title: string; description: string }[]
  whyTitle: string
  servicesTitle: string
  servicesSubtitle: string
  services: ServiceItem[]
  serviceDetails: string
  serviceRequest: string
  about: { title: string; paragraph: string }
  howTitle: string
  howStep: (n: number) => string
  how: { step: number; title: string; description: string }[]
  shipmentDetails: { title: string; description: string }
  customerExperience: { title: string; description: string }
  visit: { title: string; hoursNote: string; companyName: string; address: string; whatsapp: string; call: string }
  faqTitle: string
  faq: { q: string; a: string }[]
  finalCta: { title: string; buttonLabel: string }
  footer: { blurb: string; links: { label: string; href: string }[]; crLabel: string; contactTitle: string; linksTitle: string; followTitle: string; rights: string }
}

const AR: LandingCopy = {
  lang: 'ar',
  dir: 'rtl',
  nav: [
    { href: '#quote', label: 'سعر الشحن' },
    { href: '#why', label: 'لماذا شيب بيك' },
    { href: '#services', label: 'الخدمات' },
    { href: '#tracking', label: 'التتبع' },
    { href: '#faq', label: 'الأسئلة' },
  ],
  menuOpen: 'فتح القائمة',
  menuClose: 'إغلاق القائمة',
  langSwitch: 'EN',
  langSwitchAria: 'Switch to English',
  hero: {
    badge: 'شحن سريع وموثوق • DHL Express',
    titleLine1: 'اشحن من السعودية وإليها',
    titleLine2: 'بأسعار الشركات',
    description: 'استفد من أسعار DHL Express التجارية عبر شيب بيك، دون الحاجة إلى حساب تجاري، مع تتبع شحنتك ودعم فريقنا حتى الوصول.',
    primaryCta: 'احسب سعر شحنتك',
    secondaryCta: 'كلّمنا على واتساب',
    trust: [`شركة سعودية مسجلة · س.ت. ${COMPANY.commercialRegister}`, 'مكتبنا في الدمام', 'بدون حساب تجاري'],
    imageAlt: 'شاحنة شيب بيك وصناديق شحن تحمل شعار شيب بيك أمام مستودع وطائرة شحن',
  },
  fab: {
    region: 'تواصل سريع',
    whatsapp: 'واتساب',
    whatsappAria: 'تواصل معنا على واتساب (يفتح في نافذة جديدة)',
    call: 'اتصال',
    callAria: `اتصل بنا على ${CONTACT.phoneDisplay}`,
    calculate: 'احسب السعر',
  },
  calc: {
    steps: ['المسار', 'الشحنة', 'المحتوى', 'السعر'],
    title: 'من أين وإلى أين؟',
    description: 'اختر الدولة والمدينة. لا نحتاج عنوانًا كاملًا الآن.',
    presetsLabel: 'مسارات سريعة:',
    presetFromSa: 'من السعودية',
    presetToSa: 'إلى السعودية',
    sideTitle: 'اطلب سعر شحنتك بسهولة',
    sideBody: 'بدون حساب وبدون عنوان كامل. أرسل تفاصيل شحنتك، ويراجعها فريقنا ويتواصل معك بالسعر. نطلب العنوان الكامل فقط عندما تقرر الشحن.',
    sidePoints: ['أسعار DHL Express التجارية', 'فريقنا يراجع طلبك ويتواصل معك', 'تتبع الشحنة حتى التسليم'],
    regionLabel: 'حاسبة سعر الشحن',
  },
  tracking: {
    title: 'تتبع شحنتك',
    description: 'أدخل رقم البوليصة (AWB) لعرض حالة شحنتك على موقع DHL Express الرسمي.',
    label: 'رقم البوليصة',
    placeholder: 'مثال: 1234567890',
    submit: 'تتبع',
    invalid: 'أدخل رقم بوليصة صحيحًا (أرقام فقط، 10 خانات على الأقل).',
    note: 'يفتح التتبع في نافذة جديدة على موقع DHL.',
  },
  features: FEATURES,
  whyTitle: 'لماذا شيب بيك؟',
  servicesTitle: 'خدماتنا',
  servicesSubtitle: 'حلول شحن ولوجستيات للأفراد والشركات.',
  services: SERVICES,
  serviceDetails: 'تفاصيل الخدمة',
  serviceRequest: 'اطلب هذه الخدمة',
  about: ABOUT,
  howTitle: 'ثلاث خطوات لبدء طلبك',
  howStep: (n) => `الخطوة ${n}`,
  how: HOW_IT_WORKS,
  shipmentDetails: SHIPMENT_DETAILS_SECTION,
  customerExperience: CUSTOMER_EXPERIENCE_SECTION,
  visit: { title: VISIT_SECTION.title, hoursNote: VISIT_SECTION.hoursNote, companyName: COMPANY.nameAr, address: COMPANY.addressAr, whatsapp: 'واتساب', call: 'اتصل بنا' },
  faqTitle: 'الأسئلة الشائعة',
  faq: FAQ,
  finalCta: { title: FINAL_CTA.title, buttonLabel: 'احسب سعر شحنتك' },
  footer: {
    blurb: 'شيب بيك للخدمات اللوجستية — حلول الشحن المحلي والدولي، والتغليف والتخزين والتوزيع للأفراد والشركات.',
    links: [
      { label: 'سعر الشحن', href: '#quote' },
      { label: 'الخدمات', href: '#services' },
      { label: 'التتبع', href: '#tracking' },
      { label: 'الأسئلة الشائعة', href: '#faq' },
      { label: 'تسجيل الدخول', href: '/login' },
      { label: 'إنشاء حساب', href: '/register' },
    ],
    crLabel: 'السجل التجاري',
    contactTitle: 'تواصل معنا',
    linksTitle: 'روابط',
    followTitle: 'تابعنا',
    rights: 'جميع الحقوق محفوظة',
  },
}

const EN: LandingCopy = {
  lang: 'en',
  dir: 'ltr',
  nav: [
    { href: '#quote', label: 'Shipping price' },
    { href: '#why', label: 'Why SHIPPEC' },
    { href: '#services', label: 'Services' },
    { href: '#tracking', label: 'Tracking' },
    { href: '#faq', label: 'FAQ' },
  ],
  menuOpen: 'Open menu',
  menuClose: 'Close menu',
  langSwitch: 'عربي',
  langSwitchAria: 'التبديل إلى العربية',
  hero: {
    badge: 'Fast & reliable shipping • DHL Express',
    titleLine1: 'Ship from and to Saudi Arabia',
    titleLine2: 'at business rates',
    description: 'Get DHL Express business rates through SHIPPEC — no business account needed — with shipment tracking and our team’s support all the way to delivery.',
    primaryCta: 'Calculate your shipping price',
    secondaryCta: 'Chat with us on WhatsApp',
    trust: [`Registered Saudi company · CR ${COMPANY.commercialRegister}`, 'Our office is in Dammam', 'No business account needed'],
    imageAlt: 'A SHIPPEC van and SHIPPEC-branded boxes in front of a warehouse and a cargo plane',
  },
  fab: {
    region: 'Quick contact',
    whatsapp: 'WhatsApp',
    whatsappAria: 'Chat with us on WhatsApp (opens in a new window)',
    call: 'Call',
    callAria: `Call us on ${CONTACT.phoneDisplay}`,
    calculate: 'Calculate price',
  },
  calc: {
    steps: ['Route', 'Shipment', 'Contents', 'Price'],
    title: 'Where from, and where to?',
    description: 'Choose the country and city. We don’t need a full address yet.',
    presetsLabel: 'Quick routes:',
    presetFromSa: 'From Saudi Arabia',
    presetToSa: 'To Saudi Arabia',
    sideTitle: 'Request your shipping quote',
    sideBody: 'No account and no full address needed. Send your shipment details, and our team reviews them and contacts you with the price. We only ask for the full address when you decide to ship.',
    sidePoints: ['DHL Express business rates', 'Our team reviews your request and contacts you', 'Tracking until delivery'],
    regionLabel: 'Shipping price calculator',
  },
  tracking: {
    title: 'Track your shipment',
    description: 'Enter your waybill number (AWB) to see your shipment’s status on the official DHL Express website.',
    label: 'Waybill number',
    placeholder: 'e.g. 1234567890',
    submit: 'Track',
    invalid: 'Enter a valid waybill number (digits only, at least 10).',
    note: 'Tracking opens in a new tab on dhl.com.',
  },
  features: [
    { title: 'Services that fit your shipment', description: 'Several options depending on the shipment type and destination.' },
    { title: 'Solutions that support your business', description: 'From packing and storage to shipping and distribution.' },
    { title: 'Direct contact with our team', description: 'By phone, WhatsApp and e-mail.' },
  ],
  whyTitle: 'Why SHIPPEC?',
  servicesTitle: 'Our services',
  servicesSubtitle: 'Shipping and logistics solutions for individuals and businesses.',
  services: [
    { icon: 'globe', title: 'International shipping', description: 'Sending and receiving parcels and goods between countries, with the right service for the destination and the shipment.', bestPath: 'waybill' },
    { icon: 'truck', title: 'Domestic shipping', description: 'Delivering parcels and products within the country for individuals, stores and companies.', bestPath: 'waybill' },
    { icon: 'route', title: 'Distribution services', description: 'Coordinating the transport and distribution of products from suppliers to customers to support your daily business.', bestPath: 'contact' },
    { icon: 'file-check', title: 'Customs clearance', description: 'Help completing customs documents and procedures for import and export shipments.', bestPath: 'contact' },
    { icon: 'warehouse', title: 'Storage services', description: 'Receiving, storing, organising and sorting goods according to your business needs.', bestPath: 'contact' },
    { icon: 'package-check', title: 'Packing solutions', description: 'Packing options suited to your products, with the right boxes and protective materials for shipping.', bestPath: 'contact' },
    { icon: 'droplet', title: 'Liquids and special-requirement items', description: 'Specialised arrangements for perfumes, liquids and accepted dangerous goods, according to carrier and destination requirements.', bestPath: 'contact' },
    { icon: 'building', title: 'For individuals and businesses', description: 'Tailored logistics combining shipping, packing, storage and distribution as you need.', bestPath: 'contact' },
    { icon: 'shopping-bag', title: 'Personal shopper', description: 'Help buying and preparing shipments from the United States, Turkey and Germany.', bestPath: 'contact' },
  ],
  serviceDetails: 'Service details',
  serviceRequest: 'Request this service',
  about: {
    title: 'About SHIPPEC',
    paragraph: 'SHIPPEC Logistics brings together domestic and international shipping with packing, storage and distribution for individuals and businesses — from receiving your shipment details to following it up with a dedicated team.',
  },
  howTitle: 'Three steps to start your request',
  howStep: (n) => `Step ${n}`,
  how: [
    { step: 1, title: 'Set your route', description: 'Choose the pickup and delivery countries and the shipment type (documents or parcel).' },
    { step: 2, title: 'Enter the shipment details', description: 'Weight and dimensions after packing, with more than one parcel if needed.' },
    { step: 3, title: 'Choose how to continue', description: 'Complete the waybill details directly, or leave your details for our team to contact you.' },
  ],
  shipmentDetails: {
    title: 'Describe your shipment accurately',
    description: 'Stating the contents, weight and dimensions after packing helps our team review your request correctly the first time and reduces later changes.',
  },
  customerExperience: {
    title: 'Our team is with you every step',
    description: 'After you send your request, the SHIPPEC team contacts you to review the shipment details, answer your questions and follow up on the next steps.',
  },
  visit: {
    title: 'Visit us in Dammam',
    hoursNote: 'Working hours are being confirmed — contact us to ask directly.',
    companyName: 'SHIPPEC Logistics',
    address: '7610 Prince Nayef bin Abdulaziz Road, Al Rawdah, Dammam 32256, Saudi Arabia',
    whatsapp: 'WhatsApp',
    call: 'Call us',
  },
  faqTitle: 'Frequently asked questions',
  faq: [
    { q: 'How do I start a new shipment?', a: 'Press “Calculate your shipping price”, choose the pickup and delivery countries and the shipment type, then either complete the waybill details directly or leave your details for our team to contact you.' },
    { q: 'What is the difference between “complete the waybill” and “contact me”?', a: 'The first collects the full sender and receiver details to send a waybill request for our team to review. The second is simpler: just your name and mobile number, if you prefer our team to contact you first or don’t know all the details yet.' },
    { q: 'Is the waybill issued automatically?', a: 'No — your request reaches our team as “pending review”, and the team contacts you to confirm the details and next steps.' },
    { q: 'What shipment details are needed?', a: 'The pickup and delivery countries, the shipment type (documents or parcel), and the weight and dimensions after packing — plus any extra details that help our team review it.' },
    { q: 'How are perfumes, liquids and special-requirement items shipped?', a: 'These shipments need special arrangements according to the carrier and destination requirements — mention their details in your request and our team will review them with you before confirming.' },
    { q: 'How do I contact you about my request?', a: 'By phone on +966 53 736 6522, WhatsApp, or e-mail info@shippec.com (after shipping: cs@shippec.com).' },
  ],
  finalCta: { title: 'Ready to start your shipment?', buttonLabel: 'Calculate your shipping price' },
  footer: {
    blurb: 'SHIPPEC Logistics — domestic and international shipping, packing, storage and distribution for individuals and businesses.',
    links: [
      { label: 'Shipping price', href: '#quote' },
      { label: 'Services', href: '#services' },
      { label: 'Tracking', href: '#tracking' },
      { label: 'FAQ', href: '#faq' },
      { label: 'Sign in', href: '/login' },
      { label: 'Create account', href: '/register' },
    ],
    crLabel: 'Commercial Register',
    contactTitle: 'Contact us',
    linksTitle: 'Links',
    followTitle: 'Follow us',
    rights: 'All rights reserved',
  },
}

export const LANDING_COPY: Record<Lang, LandingCopy> = { ar: AR, en: EN }

/** Current homepage copy (Arabic on the server / prerender). */
export function useLanding(): LandingCopy {
  const lang = usePublicLang((s) => s.lang)
  return LANDING_COPY[lang] ?? AR
}
