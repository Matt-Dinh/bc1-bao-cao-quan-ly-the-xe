import { alertNames, cardAlertIds, estates, matchFilter, matchParkFilter, splitFilter } from "./data"
import type { Card, Filters } from "./data"
import type { CardGeography } from "./card-geography"
import { circulationStatus, circulationStatuses, stockMetrics } from "./report-model"

export type CardReportUnit = {
  id: string
  label: string
  estateId?: string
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
  const selectedEstates = splitFilter(filters.estate)
  const parkFilters = splitFilter(filters.park)
  const parks = geography.parks.filter((park) =>
    matchFilter(filters.estate, park.estate) &&
    matchParkFilter(filters.park, park.estate, park.park),
  )
  const children = estates.flatMap((estate) => {
    if (selectedEstates.length && !selectedEstates.includes(estate.id)) return []
    const estateParks = parks.filter((park) => park.estate === estate.id)
    const estateCards = closing.filter((card) => card.estate === estate.id)
    if (!estateParks.length && !estateCards.length) return []
    const estateFilters = { ...filters, estate: estate.id }
    const estateMetrics = stockMetrics(estateFilters, geography)
    if (!estateParks.length && !estateCards.length && !estateMetrics.some(Boolean)) return []
    const unit: CardReportUnit = {
      id: estate.id,
      label: estate.name,
      estateId: estate.id,
      filters: estateFilters,
      partial: false,
      metrics: estateMetrics,
      closing: estateCards,
      children: estateParks.map((park) => {
        const parkScope = { ...estateFilters, park: park.value }
        return {
          id: park.value,
          label: park.name,
          estateId: estate.id,
          park,
          filters: parkScope,
          partial: false,
          metrics: stockMetrics(parkScope, geography),
          closing: estateCards.filter((card) => card.park === park.park),
          children: [],
        }
      }),
    }
    return [unit]
  })
  const total: CardReportUnit = {
    id: "total",
    label: "Tổng cộng",
    partial: geography.isPartial(selectedEstates, parkFilters),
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
    "Dòng": unit.park ? "TTTM/Bãi xe" : unit.estateId ? "Công ty PnL" : "Tổng cộng",
    "Công ty PnL": unit.estateId ? estates.find((estate) => estate.id === unit.estateId)?.name ?? "" : "",
    "Kho bãi": unit.park?.name ?? "",
    "Phạm vi": unit.partial ? "Trong phạm vi quyền" : "",
  }
}
