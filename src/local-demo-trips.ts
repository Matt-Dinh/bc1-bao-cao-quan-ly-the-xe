import type { OperationState } from "./operations-model"
import {
  dayStart, parkingSites, parkingVehicles, shiftDay, tripDefaultEnergy,
} from "./parking-model"
import type { Trip, TripEnergy } from "./parking-model"
import { recentTrips } from "./report-model"
import { directoryOf } from "./subscription-model"
import type { VoucherUse } from "./voucher-baseline"

type DemoTrip = Pick<Trip, "id" | "site" | "vehicle" | "group" | "plate" | "ticket" | "entered" | "exited"> &
  Partial<Trip>

function demoTrip(trip: DemoTrip): Trip {
  return {
    owner: "", phone: "", laneIn: "Làn vào 1", laneOut: "Làn ra 1",
    openModeIn: "AUTO", openModeOut: trip.exited === null ? undefined : "AUTO",
    sourceIn: "Làn tự động", sourceOut: "Làn tự động",
    cameraIn: trip.plate, cameraOut: trip.exited === null ? undefined : trip.plate,
    due: 0, paid: trip.exited === null ? null : 0, voucher: 0, demoBilling: {},
    ...trip,
  }
}

export function localCardTrips(operations: OperationState, cutoff: string): Trip[] {
  const directory = directoryOf(operations)
  const sites = new Map(parkingSites.map((site) => [`${site.estate}/${site.name}`, site.id]))
  const profiles = new Map(directory.profiles.map((profile) => [profile.id, profile]))
  const customers = new Map(directory.customers.map((customer) => [customer.id, customer]))
  const services = new Map(directory.services.map((service) => [service.id, service]))
  const vehicles = new Map(directory.vehicles.map((vehicle) => [vehicle.id, vehicle]))
  const rows: Trip[] = []

  for (const card of operations.cards) {
    const site = sites.get(`${card.estate}/${card.park}`)
    const vehicle = parkingVehicles.find((kind) => kind === card.vehicle)
    if (!site || !vehicle || !card.issued || !card.lastTrip || card.lastTrip > cutoff) continue
    const visits = recentTrips(card).filter((_, index) => index % 2 === 0)
    const profile = profiles.get(card.subscription)
    const registered = profile && vehicles.get(profile.vehicleIds[0])
    const lot = profile?.lots.find((item) => item.parkId === site)
    const service = lot && services.get(lot.serviceId)
    for (const [index, visit] of visits.entries()) {
      const start = dayStart(visit.day)
      const plate = card.plate === "—" ? "" : card.plate
      const fee = card.type === "Vãng lai" ? 30000 : 0
      rows.push(demoTrip({
        id: `LX-THE-${card.id}-${index + 1}`, site, vehicle, plate,
        ticket: card.id, group: card.type === "VIP" ? "VIP" : fee ? "Vãng lai" : "Thuê bao",
        owner: card.owner === "—" ? "" : card.owner, phone: card.phone === "—" ? "" : card.phone,
        checkinCustomerCode: profile?.customerId || undefined,
        energy: (registered?.energy || profile?.energy || tripDefaultEnergy(vehicle)) as TripEnergy,
        noPlate: profile?.noPlate || undefined,
        serviceId: service?.id, serviceName: service?.name, serviceCategory: service?.category,
        credentialRuleName: service?.control,
        entered: start + 495, exited: start + 1062, due: fee, paid: fee,
        ...(plate && card.alerts.includes(2) ? { cameraOut: "30A-999.99" } : {}),
      }))
    }
  }

  for (const subscription of operations.subscriptions) {
    const profile = profiles.get(subscription.id)
    const customer = profile && customers.get(profile.customerId)
    const lot = profile?.lots.find((item) => item.active)
    const service = lot && services.get(lot.serviceId)
    const vehicle = parkingVehicles.find((kind) => kind === profile?.vehicle)
    if (!profile?.note || profile.status !== "Đang hoạt động" ||
        !customer || !lot || !service || !vehicle || subscription.ended) continue
    const end = subscription.expiry && subscription.expiry < cutoff ? subscription.expiry : cutoff
    const first = shiftDay(end, -6)
    for (const [visitIndex, offset] of [1, 3, 5].entries()) {
      const day = shiftDay(first, offset)
      if (day < subscription.effectiveFrom) continue
      const registered = profile.vehicleIds.length
        ? vehicles.get(profile.vehicleIds[visitIndex % profile.vehicleIds.length]) : undefined
      const plate = registered?.plate ?? (profile.anyPlate ? "30K-684.72" : "")
      const energy = registered?.energy || profile.energy || tripDefaultEnergy(vehicle)
      const entered = dayStart(day) + 435 + (subscription.id.length + visitIndex * 13) % 90
      rows.push(demoTrip({
        id: `LX-TB-${subscription.id}-${visitIndex + 1}`, site: lot.parkId, vehicle,
        energy: energy as TripEnergy, noPlate: profile.noPlate || undefined,
        plate, ticket: subscription.cardId || registered?.rfid || subscription.id,
        group: subscription.type === "VIP" ? "VIP" : "Thuê bao",
        owner: customer.name, phone: customer.phone, checkinCustomerCode: customer.id,
        serviceId: service.id, serviceName: service.name, serviceCategory: service.category,
        credentialRuleName: service.control, entered, exited: entered + 465,
      }))
    }
  }
  return rows
}

export function localVoucherTrips(
  uses: readonly VoucherUse[], codeValues: ReadonlyMap<string, string>,
): Trip[] {
  return uses.flatMap((use) => {
    const code = codeValues.get(use.code)
    if (!code || !use.session.startsWith("LX-BA-")) return []
    const fee = 30000
    const discount = use.status === "USED" ? (use.discount ?? 0) : 0
    const exited = use.status === "APPLIED" ? null : use.at
    return [demoTrip({
      id: use.session, site: use.site, vehicle: "Ô tô", group: "Vãng lai", plate: use.plate,
      ticket: `QR-${use.session}`, entered: use.at - 120, exited,
      due: exited === null ? null : fee, paid: exited === null ? null : fee - discount,
      voucher: discount, demoBilling: { voucherCode: discount ? code : undefined },
    })]
  })
}
