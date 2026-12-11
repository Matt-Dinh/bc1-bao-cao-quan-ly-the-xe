import { alertNames, cardAlertIds, estates, matchFilter, matchParkFilter, splitFilter } from "./data"
import type { Card, Filters } from "./data"
import { cardRegionOptions, regionName, unclassifiedRegion } from "./card-regions"
import type { CardGeography } from "./card-regions"
import { circulationStatus, circulationStatuses, stockMetrics } from "./report-model"

export type CardReportUnit = {
  id: string
  label: string
  regionCode?: string
  park?: CardGeography["parks"][number]
  filters: Filters
  partial: boolean
  metrics: number[]
  closing: Card[]
  children: CardReportUnit[]
}

export function createCardReportTree(
  filters: Filters,
  geography: CardGeography,
  closing: Card[],
  metrics: number[],
) {
  const regions = splitFilter(filters.regionCodes ?? "")
  const estates = splitFilter(filters.estate)
  const parkFilters = splitFilter(filters.park)
  const parks = geography.parks.filter((park) =>
    matchFilter(filters.estate, park.estate) &&
    matchParkFilter(filters.park, park.estate, park.park),
  )
  const children = cardRegionOptions.flatMap(({ value, label }) => {
    if (regions.length && !regions.includes(value)) return []
    const regionParks = parks.filter((park) => park.region === value)
    const regionCards = closing.filter((card) => geography.regionOf(card.estate, card.park) === value)
    if (!regionParks.length && value !== unclassifiedRegion) return []
    const regionFilters = { ...filters, regionCodes: value }
    const regionMetrics = stockMetrics(regionFilters, geography)
    if (!regionParks.length && !regionCards.length && !regionMetrics.some(Boolean)) return []
    const unit: CardReportUnit = {
      id: value,
      label,
      regionCode: value,
      filters: regionFilters,
      partial: geography.isPartial(estates, [value], []),
      metrics: regionMetrics,
      closing: regionCards,
      children: value === unclassifiedRegion ? [] : regionParks.map((park) => {
        const parkScope = { ...regionFilters, park: park.value }
        return {
          id: park.value,
          label: park.name,
          regionCode: value,
          park,
          filters: parkScope,
          partial: false,
          metrics: stockMetrics(parkScope, geography),
          closing: regionCards.filter((card) => card.estate === park.estate && card.park === park.park),
          children: [],
        }
      }),
    }
    return [unit]
  })
  const total: CardReportUnit = {
    id: "total",
    label: "Tổng cộng",
    partial: geography.isPartial(estates, regions, parkFilters),
    filters,
    metrics,
    closing,
    children,
  }
  return total
}

export function circulationCounts(cards: Card[], day: string) {
  const counts = [0, 0, 0, 0]
  for (const card of cards) {
    if (card.status !== "Đang hoạt động" && card.status !== "Khóa") continue
    counts[0]++
    counts[1 + circulationStatuses.indexOf(circulationStatus(card, day))]++
  }
  return counts
}

export function warningCounts(cards: Card[]) {
  return [
    ...cardAlertIds.map((id) => cards.filter((card) => card.alerts.includes(id)).length),
    cards.filter((card) => card.alerts.length).length,
  ]
}

export const warningHeaders = [...cardAlertIds.map((id) => alertNames[id]), "Tổng số thẻ có cảnh báo"]

export function unitExportFields(unit: CardReportUnit) {
  return {
    "Dòng": unit.park ? "TTTM/Bãi xe" : unit.regionCode ? "Cộng Vùng" : "Tổng cộng",
    "Công ty PnL": unit.park ? estates.find((estate) => estate.id === unit.park?.estate)?.name ?? "" : "",
    "Vùng": unit.regionCode ? regionName(unit.regionCode) : "",
    "Kho bãi": unit.park?.name ?? "",
    "Phạm vi": unit.partial ? "Trong phạm vi quyền" : "",
  }
}
