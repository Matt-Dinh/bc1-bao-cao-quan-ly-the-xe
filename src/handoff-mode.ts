import { behaviorReport, behaviorTitle, isBehaviorScreen, migrateBehaviorLocation } from "./behavior-routes"

export const handoffModes = [
  { id: "all", label: "Tất cả màn hình", title: "Tất cả màn hình" },
  { id: "cards", label: "Quản lý thẻ", title: "Báo cáo quản lý thẻ" },
  { id: "parking", label: "Chỗ đỗ", title: "Báo cáo chỗ đỗ" },
  { id: "revenue", label: "Doanh thu", title: "Báo cáo doanh thu" },
  { id: "behavior", label: "Hành vi gửi xe", title: behaviorTitle },
] as const
export type HandoffMode = typeof handoffModes[number]["id"]
export const handoffModeStorageKey = "vparking:handoff-mode"
export const isHandoffMode = (value: unknown): value is HandoffMode =>
  handoffModes.some(mode => mode.id === value)

const cardScreens = new Set([
  "stock", "circulation", "alerts", "cards", "settings", "inventory", "imports",
  "subscriptions", "customers", "vehicles", "services", "handoffs", "lookup", "incidents",
])
const infraScreens = new Set([
  "infra-parking-lots", "infra-lanes", "infra-locations",
])
const sharedReportScreens = new Set([
  "vehicle-histories",
])
const parkingScreens = new Set([
  "parking-report", "parking-alerts", "parking-capacity",
  "infra-parking-lots",
])
const revenueScreens = new Set([
  "revenue-report", "revenue-lookup", "revenue-close", "revenue-paper",
  "revenue-receipt", "revenue-voucher", "revenue-policies", "revenue-subscription-fees",
])
export function modeAllowsScreen(mode: HandoffMode, screen: string, revenueAvailable = true) {
  if (!revenueAvailable && mode === "revenue") return screen === "revenue-report"
  if (!revenueAvailable && screen.startsWith("revenue-")) return mode === "all" && screen === "revenue-report"
  if (sharedReportScreens.has(screen)) return true
  if (mode === "all") return cardScreens.has(screen) || parkingScreens.has(screen) ||
    revenueScreens.has(screen) || isBehaviorScreen(screen) || infraScreens.has(screen)
  if (mode === "cards") return cardScreens.has(screen) || infraScreens.has(screen)
  if (mode === "parking") return parkingScreens.has(screen)
  if (mode === "revenue") return revenueScreens.has(screen)
  return isBehaviorScreen(screen)
}
export const modeHome = (mode: HandoffMode) =>
  mode === "parking" ? "parking-report" : mode === "revenue" ? "revenue-report" :
    mode === "behavior" ? behaviorReport : "stock"

/** A shared URL wins over a saved preference; old deep links retain their filters. */
export function initialHandoffLocation(search: string, saved?: string | null, revenueAvailable = true) {
  let params = migrateBehaviorLocation(new URLSearchParams(search))
  if (params.get("module") === "parking-capacity") {
    params.set("module", "infra-parking-lots")
    const legacySite = params.get("configSite")
    const legacyTab = params.get("configTab")
    if (legacySite) params.set("lotId", legacySite)
    if (legacyTab === "capacities" || legacyTab === "plans" || legacyTab === "schedules") {
      params.set("lotSection", legacyTab)
    }
    params.delete("configSite")
    params.delete("configTab")
  }
  if (params.get("module") === "parking-settings") {
    params.set("module", "infra-parking-lots")
    const legacySite = params.get("configSite")
    if (legacySite) {
      params.set("lotId", legacySite)
      params.set("lotSection", "thresholds")
    }
    params.delete("configSite")
    params.delete("configEstate")
    params.delete("configTab")
  }
  if (params.get("module") === "parking-trips") {
    params.set("module", "vehicle-histories")
    const legacySite = params.get("site")
    if (legacySite && !legacySite.includes("|")) {
      params.set("parkingLotId", legacySite)
    }
    const legacyQ = params.get("q")
    if (legacyQ) params.set("keyword", legacyQ)
    for (const key of [
      "site", "q", "trip", "revView", "tripMode", "detailFrom", "origin", "originScreen",
      "bContext", "bCutoff", "drill", "reportMetric", "hourStart", "hourEnd", "dayKind",
      "durationGroup", "amount", "source", "balance", "shift", "policy", "review",
      "reason", "unit", "unitType", "countOnly", "freeOnly", "closeStatus",
    ]) {
      params.delete(key)
    }
  }
  if (params.get("module") === "revenue-debt") {
    params.set("module", "revenue-report")
    for (const key of ["debtMeasure", "debtPeriod", "debtAsOf", "voucherKind", "unit", "unitType", "condition", "origin", "tab"]) {
      params.delete(key)
    }
  }
  const requested = params.get("mode")
  const route = params.get("module") || params.get("screen") || "stock"
  const explicitRoute = params.has("module") || params.has("screen")
  let mode: HandoffMode = isHandoffMode(requested) ? requested :
    isHandoffMode(saved) ? saved : "all"
  if (!isHandoffMode(requested) && explicitRoute && !modeAllowsScreen(mode, route, revenueAvailable)) mode = "all"
  if (!modeAllowsScreen(mode, route, revenueAvailable) || !explicitRoute && mode !== "all") {
    const home = modeHome(mode)
    params = new URLSearchParams(home === "stock" ? { screen: home } : { module: home })
  }
  params.set("mode", mode)
  return { mode, params }
}
