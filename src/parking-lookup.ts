import { allowedSites, dayAt, dayMinutes, dayStart, dayType, daysIn, overCapacityTripAlert, parkedDuringExceededHour, siteById, statusAt, touches, tripAlerts, tripLookupMode, tripLookupWindow, tripMatchesVehicleSelection } from "./parking-model"
import type { ParkingAccess, ParkingFilters, ParkingSettings, ParkingTripScope, Trip } from "./parking-model"
import { tripGuest, tripVehicle } from "./behavior-model"
import { siteRegionCode } from "./card-regions"

import { tripLookupValues } from "./parking-filter-values"
export { tripLookupScopeKeys, tripLookupOptionKeys, tripLookupValues, tripLookupValue } from "./parking-filter-values"

/** Ordinary lookup matches presence on a selected date; report links retain their metric's own semantics. */
export function prepareTripDayFilter(params: URLSearchParams, filters: ParkingFilters, settings: ParkingSettings) {
  const kinds = tripLookupValues(params, "dayKind")
  if (!kinds.length || tripLookupMode(params)) return () => true
  const { start, end } = tripLookupWindow(params, filters)
  const windows = daysIn(dayAt(start), dayAt(end - 1)).filter((day) => kinds.includes(dayType(day, settings.holidays)))
    .map((day) => [Math.max(start, dayStart(day)), Math.min(end, dayStart(day) + dayMinutes)])
  return (trip: Trip) => windows.some(([from, until]) => from < until && touches(trip, from, until))
}
export function tripLookupScope(params: URLSearchParams): ParkingTripScope {
  return {
    estates: tripLookupValues(params, "estate"),
    regions: tripLookupValues(params, "region"),
    sites: tripLookupValues(params, "site"),
    vehicles: tripLookupValues(params, "vehicle"),
  }
}
export function tripMatchesScope(
  trip: Trip,
  scope: ParkingTripScope,
  behavior = false,
  parkingLots?: readonly { id: string; regionCode?: string }[],
) {
  const regions = scope.regions ?? []
  return (!scope.estates.length || scope.estates.includes(siteById(trip.site)?.estate ?? "")) &&
    (!regions.length || regions.includes(siteRegionCode(trip.site, parkingLots))) &&
    (!scope.sites.length || scope.sites.includes(trip.site)) &&
    tripMatchesVehicleSelection(trip, scope.vehicles, behavior ? tripVehicle(trip) : undefined)
}
export function tripLookupScopeDenied(scope: ParkingTripScope, access: ParkingAccess) {
  const allowed = allowedSites(access)
  return scope.estates.some((estate) => !allowed.some((site) => site.estate === estate)) ||
    scope.sites.some((id) => !allowed.some((site) => site.id === id && (!scope.estates.length || scope.estates.includes(site.estate))))
}
export const tripIsBlacklisted = (trip: Pick<Trip, "isBlacklisted" | "issue">) =>
  Boolean(trip.isBlacklisted || trip.issue?.kind === "Xe trong danh sách đen")
export function tripMatchesLookup(trip: Trip, params: URLSearchParams, end: number, filters: ParkingFilters,
  settings: ParkingSettings, exceeded: Map<string, number[]>, now: number) {
  const states = tripLookupValues(params, "state"), groups = tripLookupValues(params, "group")
  const lanes = tripLookupValues(params, "lane")
  const lanesIn = tripLookupValues(params, "laneIn"), lanesOut = tripLookupValues(params, "laneOut")
  const openModesIn = tripLookupValues(params, "openModeIn"), openModesOut = tripLookupValues(params, "openModeOut")
  const services = tripLookupValues(params, "service")
  const blacklisted = params.get("blacklisted")
  const alerts = tripLookupValues(params, "alert")
  return tripMatchesScope(trip, tripLookupScope(params), params.has("bContext")) &&
    (!states.length || states.some((state) => state === "missing-exit"
      ? trip.exited == null && trip.entered <= now : state === statusAt(trip, end))) &&
    (!groups.length || groups.includes(tripGuest(trip))) &&
    (!lanes.length || lanes.some((lane) => lane === trip.laneIn || lane === trip.laneOut)) &&
    (!lanesIn.length || lanesIn.includes(trip.laneIn)) &&
    (!lanesOut.length || (trip.exited != null && lanesOut.includes(trip.laneOut))) &&
    (!openModesIn.length || openModesIn.includes(trip.openModeIn ?? "AUTO")) &&
    (!openModesOut.length || (trip.exited != null && openModesOut.includes(trip.openModeOut ?? "AUTO"))) &&
    (!services.length || (Boolean(trip.serviceId) && services.includes(trip.serviceId!))) &&
    (!blacklisted || (blacklisted === "yes" ? tripIsBlacklisted(trip) : blacklisted === "no" ? !tripIsBlacklisted(trip) : true)) &&
    (!alerts.length || alerts.some((alert) => alert === overCapacityTripAlert.value
      ? parkedDuringExceededHour(trip, exceeded) : tripAlerts(trip, filters, settings).includes(alert)))
}
