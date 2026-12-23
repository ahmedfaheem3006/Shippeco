// Validation + payload building for the two submission paths. Kept apart
// from journeyState.ts because it needs libphonenumber-js — this module
// (and the stages that use it) is lazily loaded, so the phone metadata is
// never part of the landing page's initial bundle.
import { parseNationalInput } from '../../../utils/phone'
import type { ContactRequestInput, WaybillRequestInput } from '../../../services/quoteRequestService'
import { JOURNEY_AR, type JourneyValidation } from '../../../content/journeyI18n'
import { buildShipmentPayload, isInternational, parseDecimal, type JourneyState, type PartyState, type PhoneState } from './journeyState'

export function validatePhone(phone: PhoneState, v: JourneyValidation = JOURNEY_AR.validation): { e164?: string; error?: string } {
  if (!phone.raw.trim()) return { error: v.phoneRequired }
  const result = parseNationalInput(phone.raw, phone.country)
  if (!result.isValid || !result.e164) return { error: v.phoneInvalid }
  return { e164: result.e164 }
}

export type ContactErrors = { name?: string; phone?: string }

export function validateContact(state: JourneyState, v: JourneyValidation = JOURNEY_AR.validation): ContactErrors {
  const errors: ContactErrors = {}
  if (state.contact.name.trim().length < 2) errors.name = v.nameRequired
  const phone = validatePhone(state.contact.phone, v)
  if (phone.error) errors.phone = phone.error
  return errors
}

export function buildContactPayload(state: JourneyState, clientRequestId: string): ContactRequestInput {
  const phone = validatePhone(state.contact.phone).e164 ?? ''
  return {
    request_type: 'contact',
    name: state.contact.name.trim(),
    phone,
    origin_country: state.origin || undefined,
    origin_city: state.originCity.trim() || undefined,
    destination_country: state.destination || undefined,
    destination_city: state.destinationCity.trim() || undefined,
    service_name: state.serviceName || undefined,
    client_request_id: clientRequestId,
    ...buildShipmentPayload(state),
  }
}

export type PartyErrors = Partial<Record<'name' | 'phone' | 'address_line' | 'city', string>>
export type WaybillErrors = { sender: PartyErrors; receiver: PartyErrors; contents?: string; declaredValue?: string }

function validateParty(p: PartyState, v: JourneyValidation): PartyErrors {
  const e: PartyErrors = {}
  if (p.name.trim().length < 2) e.name = v.nameRequired
  const phone = validatePhone(p.phone, v)
  if (phone.error) e.phone = phone.error
  if (p.address_line.trim().length < 3) e.address_line = v.addressRequired
  if (!p.city.trim()) e.city = v.cityRequired
  return e
}

export function validateWaybill(state: JourneyState, v: JourneyValidation = JOURNEY_AR.validation): WaybillErrors {
  const errors: WaybillErrors = {
    sender: validateParty(state.waybill.sender, v),
    receiver: validateParty(state.waybill.receiver, v),
  }
  if (state.waybill.contents.trim().length < 2) errors.contents = v.contentsRequired
  if (state.waybill.declaredValue.trim()) {
    const value = parseDecimal(state.waybill.declaredValue)
    if (value === null || value <= 0) errors.declaredValue = v.valueInvalid
  }
  return errors
}

export function hasWaybillErrors(e: WaybillErrors): boolean {
  return Object.keys(e.sender).length > 0 || Object.keys(e.receiver).length > 0 || !!e.contents || !!e.declaredValue
}

function partyPayload(p: PartyState) {
  return {
    name: p.name.trim(),
    phone: validatePhone(p.phone).e164 ?? '',
    address_line: p.address_line.trim(),
    city: p.city.trim(),
    postal_code: p.postal_code.trim() || undefined,
  }
}

export function buildWaybillPayload(state: JourneyState, clientRequestId: string): WaybillRequestInput {
  const international = isInternational(state)
  const value = parseDecimal(state.waybill.declaredValue)
  return {
    request_type: 'waybill',
    origin_country: state.origin,
    origin_city: state.originCity.trim() || state.waybill.sender.city.trim() || undefined,
    destination_country: state.destination,
    destination_city: state.destinationCity.trim() || state.waybill.receiver.city.trim() || undefined,
    shipment_type: state.shipmentType ?? 'package',
    ...buildShipmentPayload(state),
    contents: state.waybill.contents.trim(),
    sender: partyPayload(state.waybill.sender),
    receiver: partyPayload(state.waybill.receiver),
    // Customs/value details only apply to international shipments.
    declared_value: international && value ? value : undefined,
    declared_currency: international && value ? state.waybill.declaredCurrency : undefined,
    customs_info: international ? state.waybill.customsInfo.trim() || undefined : undefined,
    service_name: state.serviceName || undefined,
    client_request_id: clientRequestId,
  }
}
