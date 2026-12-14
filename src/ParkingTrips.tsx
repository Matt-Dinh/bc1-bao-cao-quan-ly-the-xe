import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import type { ReactNode } from "react"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import {
  ArrowLeft,
  Banknote,
  Camera,
  History,
  ListFilter,
  Moon,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react"
import {
  Badge,
  Button,
  Field,
  Heading,
  Input,
  Overlay,
  Select,
} from "./ui"
import { date, estates, fmt } from "./data"
import {
  alertTabs,
  canExport,
  clearTripLookup,
  dayAt,
  dayMinutes,
  dayStart,
  daysIn,
  dayTypes,
  deficit,
  displayTime,
  drillTrips,
  durationGroups,
  durationHours,
  exceededHoursBySite,
  goLive,
  hasLookupHours,
  isLocked,
  nightsFor,
  overCapacityTripAlert,
  parkedDuringExceededHour,
  parkingGroups,
  searchTrips,
  siteById,
  statusAt,
  touches,
  tripAlerts,
  tripAlertLabel,
  tripAlertOptions,
  tripBaseVehicles,
  tripLookupDrill,
  tripLookupKeys,
  tripLookupMode,
  tripLookupModes,
  tripLookupTimeError,
  tripLookupWindow,
  tripOpenModeLabels,
  tripOpenModes,
  tripVehicleDisplay,
  vnNow,
} from "./parking-model"
import type {
  Adjustment,
  ParkingAccess,
  ParkingFilters,
  ParkingReportData,
  ParkingSettings,
  Trip,
  TripDrill,
  TripOpenMode,
} from "./parking-model"
import type { ManagedService } from "./subscription-model"
import {
  allOption,
  excelDate,
  ExportButton,
  NoMatches,
  numberText,
  pageNumber,
  pageSize,
  ParkingHeading,
  ParkingPagination,
  ParkingSearch,
  ParkingTable,
  TextLink,
} from "./parking-ui"
import type {
  ExportParking,
  ExportRow,
  TableColumn,
  UpdateParams,
} from "./parking-ui"
import { adjustmentExport, tripExport } from "./parking-export"
import CardLookupMultiFilter from "./CardLookupMultiFilter"
import { VPChipMultiSelect, VPChipSingleSelect } from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"
import { prepareTripDayFilter, tripIsBlacklisted, tripLookupOptionKeys, tripLookupScopeKeys, tripLookupValue, tripLookupValues, tripMatchesLookup, tripMatchesScope, tripLookupScope } from "./parking-lookup"
import { behaviorLookupKeys, clearBehaviorLookup, lookupBandOptions, lookupCutoff, lookupEventOptions, prepareBehaviorLookup } from "./behavior-lookup"
import { dwellMinutes, fineBandIndex, hourLabel, tripEvents, tripGuest, tripVehicle } from "./behavior-model"
import type { BehaviorEvent, EventIndex } from "./behavior-model"
import { amountLabels, chargeMatches, isPeriodClosed, lossReasons, methods, revenueUnits, sources, totals } from "./revenue-model"
import type { AmountKey, LedgerRow, RevenueState } from "./revenue-model"
import { changeRow } from "./revenue-tables"
import { isTripRevenueView, measureOptions, revenueLookupReset, revenueTripViewKeys, selectRevenueLookup } from "./revenue-lookup"
import { revenueMatches, revenueSelectionLabel, revenueValues } from "./revenue-filter-values"
import { allowedSites } from "./parking-model"

export const tripLabel = (trip: Trip) => trip.plate || trip.id
const money = (value: number | null) =>
  value === null ? "—" : `${fmt(value)} đ`
const estateLabel = (trip: Trip) =>
  estates.find((estate) => estate.id === siteById(trip.site)?.estate)?.name ??
  "—"
const tripSearchPlaceholder = "Biển số, mã thẻ, vé, mã KH, mã GD, voucher"
const advancedKeys = [
  "state",
  "alert",
  "group",
  "lane",
  "laneIn",
  "laneOut",
  "openModeIn",
  "openModeOut",
  "service",
  "blacklisted",
  "night",
  "adjustment",
] as const
const baseColumns = [
  "Biển số",
  "Bãi xe",
  "Loại xe",
  "Mã thẻ / vé",
  "Loại khách",
  "Vào",
  "Ra",
  "Thời gian đỗ",
  "Trạng thái",
  "Cảnh báo",
]
const extraColumns = [
  "Nhóm khách",
  "Dịch vụ",
  "Chế độ kiểm soát",
  "Mã khách hàng vào",
  "Sự kiện",
  "Nhóm thời gian lưu trú",
  "Công ty PnL",
  "Khu đô thị (metadata)",
  "Làn vào",
  "Làn ra",
  "Chế độ mở chiều vào",
  "Chế độ mở chiều ra",
  "Nguồn vào",
  "Nguồn ra",
  "Danh sách đen",
  "Số đêm",
  "Chính sách",
  "Phải thu",
  "Voucher",
  "Thực thu",
  "Nguồn thu",
  "Ngày doanh thu",
  "Ca doanh thu",
  "Giá niêm yết (₫)",
  "Miễn / giảm (₫)",
  "Doanh thu (₫)",
  "Đã thu (₫)",
  "Chưa VAT (₫)",
  "VAT (₫)",
  "Tiền mặt (₫)",
  "QR (₫)",
  "Công nợ voucher (₫)",
  "Thất thu (₫)",
  "Lý do thất thu",
  "Mã voucher",
  "Trạng thái chốt",
  "Chủ xe",
  "Số điện thoại",
]
const revenuePresetColumns = [
  "Biển số",
  "Bãi xe",
  "Loại xe",
  "Vào",
  "Ra",
  "Ngày doanh thu",
  "Ca doanh thu",
  "Nguồn thu",
  "Giá niêm yết (₫)",
  "Miễn / giảm (₫)",
  "Doanh thu (₫)",
  "Đã thu (₫)",
  "Công nợ voucher (₫)",
  "Thất thu (₫)",
  "Trạng thái chốt",
]
type TripRow = {
  trip: Trip
  ledger?: LedgerRow
  night?: string
  index?: number
  afterLock?: boolean
}
const clearAdvanced = Object.fromEntries(advancedKeys.map((key) => [key, null]))
const clearRevenueParams = Object.fromEntries(["revView", "detail", ...revenueTripViewKeys].map((key) => [key, null]))
const columnsKey = "vparking:parking:trip-columns"
const tripColumnNames = Object.fromEntries([...baseColumns, ...extraColumns].map((label) => [label, label]))
export function readTripLookupParams(params: URLSearchParams) {
  const values = new URLSearchParams()
  for (const key of ["q", ...tripLookupScopeKeys, ...advancedKeys, ...tripLookupKeys, ...behaviorLookupKeys, "revView", ...revenueTripViewKeys]) {
    for (const value of params.getAll(key)) if (value) values.append(key, value)
  }
  for (const key of tripLookupOptionKeys) {
    const value = tripLookupValue(tripLookupValues(values, key))
    if (value) values.set(key, value)
    else values.delete(key)
  }
  return values
}
export function tripLookupFilterError(params: URLSearchParams, filters: ParkingFilters) {
  return tripLookupTimeError(params, filters)
}
function readColumns(actor: string) {
  return readColumnSelection(`${columnsKey}:${actor}`)
    ?.filter((key) => Object.prototype.hasOwnProperty.call(tripColumnNames, key)) ?? null
}
export function parseDrill(param: string | null): TripDrill | null {
  if (!param) return null
  try {
    const value = JSON.parse(param) as TripDrill
    if (
      !Object.prototype.hasOwnProperty.call(tripLookupModes, value.metric) ||
      typeof value.label !== "string" ||
      !Number.isFinite(value.start) ||
      !Number.isFinite(value.end) ||
      value.end <= value.start ||
      value.end - value.start > 32 * dayMinutes ||
      Math.abs(value.end) > 1e9 ||
      Math.abs(value.start) > 1e9 ||
      (value.sites && !Array.isArray(value.sites)) ||
      (value.days && !Array.isArray(value.days))
    )
      return null
    return value
  } catch {
    return null
  }
}
const revenueSourceChoices = [
  { value: "", label: "Tất cả nguồn thu" },
  { value: "included", label: "Tính vào doanh thu (trừ Miễn phí & Thuê bao)" },
  { value: "VL", label: sources.VL },
  { value: "APP", label: sources.APP },
  { value: "VA", label: sources.VA },
  { value: "FREE", label: sources.FREE },
  { value: "SUB", label: sources.SUB },
]
const revenueBalanceChoices = [
  { value: "", label: "Tất cả tình trạng" },
  { value: "paid", label: "Đã thu đủ" },
  { value: "unpaid", label: "Chưa thu đủ" },
  { value: "debt", label: "Có công nợ voucher" },
  { value: "lost", label: "Có thất thu" },
  { value: "excess", label: "Có thu thừa" },
  { value: "free", label: "Miễn phí toàn bộ" },
]
const revenueCloseChoices = [
  { value: "", label: "Tất cả trạng thái chốt" },
  { value: "open", label: "Tạm tính" },
  { value: "shift", label: "Đã chốt ca" },
  { value: "period", label: "Đã chốt kỳ" },
]
const revenueChipLabels: Record<string, string> = {
  source: "Nguồn thu",
  amount: "Chỉ tiêu đối chiếu",
  balance: "Tình trạng thu tiền",
  shift: "Ca trực",
  policy: "Chính sách miễn / giảm",
  review: "Kiểm tra miễn / giảm",
  reason: "Lý do thất thu",
  unit: "Đơn vị nhận voucher",
  unitType: "Loại đơn vị",
  countOnly: "Phạm vi",
  freeOnly: "Miễn phí",
  closeStatus: "Trạng thái chốt",
}
const paymentMethodValues = methods.map((method) => `${method} (₫)`)
const paymentMethodChoices = [
  allOption("Tất cả phương thức"),
  ...methods.map((method) => ({ value: `${method} (₫)`, label: method })),
]
const openModeChoices = [
  allOption("Tất cả"),
  ...tripOpenModes.map((value) => ({ value, label: tripOpenModeLabels[value] })),
]
const blacklistChoices = [
  { value: "", label: "Tất cả" },
  { value: "yes", label: "Có" },
  { value: "no", label: "Không" },
]
function serviceInTripScope(service: Pick<ManagedService, "parkIds">, scope: { estates: readonly string[]; sites: readonly string[] }) {
  return service.parkIds.some((parkId) => {
    const site = siteById(parkId)
    return !!site && (!scope.estates.length || scope.estates.includes(site.estate)) && (!scope.sites.length || scope.sites.includes(parkId))
  })
}
export function TripAdvancedFilterButton({
  params,
  applyNow,
  data,
  services = [],
  events = [],
  revenueState,
}: {
  params: URLSearchParams
  applyNow: UpdateParams
  data?: ParkingReportData | null
  services?: readonly ManagedService[]
  events?: BehaviorEvent[]
  revenueState?: RevenueState
}) {
  const [open, setOpen] = useState(false)
  const [alerts, setAlerts] = useState<string[]>([])
  const [selectedLanesIn, setSelectedLanesIn] = useState<string[]>([])
  const [selectedLanesOut, setSelectedLanesOut] = useState<string[]>([])
  const [openModeIn, setOpenModeIn] = useState("")
  const [openModeOut, setOpenModeOut] = useState("")
  const [selectedServices, setSelectedServices] = useState<string[]>([])
  const [blacklisted, setBlacklisted] = useState("")
  const [dayKinds, setDayKinds] = useState<string[]>([])
  const [selectedEvents, setSelectedEvents] = useState<string[]>([])
  const [revDate, setRevDate] = useState(false)
  const [source, setSource] = useState("")
  const [balance, setBalance] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("")
  const [reason, setReason] = useState("")
  const [resetExtraRev, setResetExtraRev] = useState(false)

  const activeCount =
    (tripLookupValues(params, "alert").length > 0 ? 1 : 0) +
    (tripLookupValues(params, "lane").length > 0 ? 1 : 0) +
    (tripLookupValues(params, "laneIn").length > 0 ? 1 : 0) +
    (tripLookupValues(params, "laneOut").length > 0 ? 1 : 0) +
    (tripLookupValues(params, "openModeIn").length > 0 ? 1 : 0) +
    (tripLookupValues(params, "openModeOut").length > 0 ? 1 : 0) +
    (tripLookupValues(params, "service").length > 0 ? 1 : 0) +
    (params.get("blacklisted") ? 1 : 0) +
    (tripLookupValues(params, "dayKind").length > 0 ? 1 : 0) +
    (params.get("bEvent") ? 1 : 0) +
    (params.get("bDuration") ? 1 : 0) +
    (revenueState
      ? (params.get("revView") === "1" ? 1 : 0) +
        revenueTripViewKeys.filter((key) => Boolean(params.get(key))).length
      : 0)

  const openDrawer = () => {
    setAlerts(tripLookupValues(params, "alert"))
    setSelectedLanesIn(tripLookupValues(params, "laneIn"))
    setSelectedLanesOut(tripLookupValues(params, "laneOut"))
    setOpenModeIn(tripLookupValues(params, "openModeIn")[0] ?? "")
    setOpenModeOut(tripLookupValues(params, "openModeOut")[0] ?? "")
    setSelectedServices(tripLookupValues(params, "service"))
    setBlacklisted(params.get("blacklisted") ?? "")
    setDayKinds(tripLookupValues(params, "dayKind"))
    setSelectedEvents(params.get("bEvent")?.split(",").filter(Boolean) ?? [])
    setRevDate(params.get("revView") === "1")
    setSource(params.get("source") ?? "")
    setBalance(params.get("balance") ?? "")
    const currentAmount = params.get("amount") ?? ""
    setPaymentMethod(paymentMethodValues.includes(currentAmount) ? currentAmount : "")
    setReason(params.get("reason") ?? "")
    setResetExtraRev(false)
    setOpen(true)
  }

  const scope = tripLookupScope(params)
  const scopedTrips = (data?.periodTrips ?? []).filter((trip) =>
    (!scope.estates.length || scope.estates.includes(siteById(trip.site)?.estate ?? "")) &&
    (!scope.sites.length || scope.sites.includes(trip.site)),
  )
  const lanesIn = [...new Set([
    "Làn vào 1", "Làn vào 2",
    ...tripLookupValues(params, "laneIn"),
    ...selectedLanesIn,
    ...scopedTrips.map((trip) => trip.laneIn),
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
  const lanesOut = [...new Set([
    "Làn ra 1", "Làn ra 2",
    ...tripLookupValues(params, "laneOut"),
    ...selectedLanesOut,
    ...scopedTrips.filter((trip) => trip.exited != null).map((trip) => trip.laneOut),
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
  const serviceMap = new Map<string, string>()
  for (const svc of services) {
    if (serviceInTripScope(svc, scope) || selectedServices.includes(svc.id)) {
      serviceMap.set(svc.id, svc.name)
    }
  }
  for (const trip of scopedTrips) {
    if (trip.serviceId && !serviceMap.has(trip.serviceId)) {
      serviceMap.set(trip.serviceId, trip.serviceName || trip.serviceId)
    }
  }
  for (const id of selectedServices) {
    if (!serviceMap.has(id)) serviceMap.set(id, id)
  }
  const serviceChoices = [...serviceMap.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "vi", { numeric: true }))
  const alertChoices = [
    ...tripAlertOptions,
    ...(alerts.includes(overCapacityTripAlert.value)
      ? [{ value: overCapacityTripAlert.value, label: tripAlertLabel(overCapacityTripAlert.value) }]
      : []),
  ]
  const eventChoices = lookupEventOptions(events)
  const showLossReason = balance === "lost" || Boolean(reason)

  return (
    <>
      <Button onClick={openDrawer}>
        <ListFilter size={15} />
        Bộ lọc nâng cao{activeCount > 0 ? ` (${activeCount})` : ""}
      </Button>
      {open && (
        <Overlay
          drawer
          title="Bộ lọc nâng cao"
          subtitle="Lọc bổ sung theo làn vào/ra, chế độ mở, gói dịch vụ, danh sách đen, cảnh báo và thanh toán."
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button
                onClick={() => {
                  setAlerts([])
                  setSelectedLanesIn([])
                  setSelectedLanesOut([])
                  setOpenModeIn("")
                  setOpenModeOut("")
                  setSelectedServices([])
                  setBlacklisted("")
                  setDayKinds([])
                  setSelectedEvents([])
                  setRevDate(false)
                  setSource("")
                  setBalance("")
                  setPaymentMethod("")
                  setReason("")
                  setResetExtraRev(true)
                }}
              >
                Đặt lại
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const currentAmount = params.get("amount") ?? ""
                  const preservedReportMeasure =
                    !resetExtraRev && currentAmount && !paymentMethodValues.includes(currentAmount)
                      ? currentAmount
                      : null
                  const nextAmount = paymentMethod || preservedReportMeasure
                  const nextReason = balance === "lost" || (!resetExtraRev && reason) ? reason || null : null
                  const hasExtraRev =
                    !resetExtraRev &&
                    ["shift", "policy", "review", "unit", "unitType", "countOnly", "freeOnly", "closeStatus"].some(
                      (key) => Boolean(params.get(key)),
                    )
                  const hasRevenueCondition = Boolean(
                    revenueState && (revDate || source || balance || nextAmount || nextReason || hasExtraRev),
                  )
                  applyNow({
                    alert: tripLookupValue(alerts),
                    laneIn: tripLookupValue(selectedLanesIn),
                    laneOut: tripLookupValue(selectedLanesOut),
                    ...(resetExtraRev || selectedLanesIn.length || selectedLanesOut.length ? { lane: null } : {}),
                    openModeIn: openModeIn || null,
                    openModeOut: openModeOut || null,
                    service: tripLookupValue(selectedServices),
                    blacklisted: blacklisted || null,
                    dayKind: tripLookupValue(dayKinds),
                    bEvent: selectedEvents.join(",") || null,
                    ...(resetExtraRev ? { bDuration: null, bFrom: null, bTo: null, bExact: null } : {}),
                    ...(revenueState
                      ? {
                          ...(resetExtraRev ? clearRevenueParams : {}),
                          source: source || null,
                          balance: balance || null,
                          amount: nextAmount,
                          reason: nextReason,
                          revView: hasRevenueCondition ? "1" : null,
                          ...(hasRevenueCondition
                            ? { hourStart: null, hourEnd: null, tripMode: null, reportMetric: null }
                            : {}),
                        }
                      : {}),
                  })
                  setOpen(false)
                }}
              >
                Áp dụng
              </Button>
            </>
          }
        >
          <div className="parking-drawer-fields">
            <div className="trip-advanced-section">
              <p className="trip-advanced-section-title">Vận hành & kiểm soát làn</p>
              <CardLookupMultiFilter
                label="Làn vào"
                allLabel="Tất cả làn vào"
                value={selectedLanesIn}
                options={lanesIn.map((value) => ({ value, label: value }))}
                searchPlaceholder={lanesIn.length > 6 ? "Tìm theo tên làn vào" : undefined}
                onChange={setSelectedLanesIn}
              />
              <CardLookupMultiFilter
                label="Làn ra"
                allLabel="Tất cả làn ra"
                value={selectedLanesOut}
                options={lanesOut.map((value) => ({ value, label: value }))}
                searchPlaceholder={lanesOut.length > 6 ? "Tìm theo tên làn ra" : undefined}
                onChange={setSelectedLanesOut}
              />
              <div className="trip-advanced-pair">
                <Field label="Chế độ mở chiều vào">
                  <Select
                    aria-label="Chế độ mở chiều vào"
                    value={openModeIn}
                    options={openModeChoices}
                    onChange={(e) => setOpenModeIn(e.target.value)}
                  />
                </Field>
                <Field label="Chế độ mở chiều ra">
                  <Select
                    aria-label="Chế độ mở chiều ra"
                    value={openModeOut}
                    options={openModeChoices}
                    onChange={(e) => setOpenModeOut(e.target.value)}
                  />
                </Field>
              </div>
              <CardLookupMultiFilter
                label="Gói dịch vụ"
                allLabel="Tất cả gói dịch vụ"
                value={selectedServices}
                options={serviceChoices}
                searchPlaceholder="Tìm theo tên dịch vụ"
                emptyMessage="Không có dịch vụ phù hợp."
                onChange={setSelectedServices}
              />
              <Field label="Danh sách đen">
                <Select
                  aria-label="Danh sách đen"
                  value={blacklisted}
                  options={blacklistChoices}
                  onChange={(e) => setBlacklisted(e.target.value)}
                />
              </Field>
              <CardLookupMultiFilter
                label="Cảnh báo"
                allLabel="Tất cả cảnh báo"
                value={alerts}
                options={alertChoices}
                onChange={setAlerts}
              />
              <CardLookupMultiFilter
                label="Loại ngày"
                allLabel="Tất cả loại ngày"
                value={dayKinds}
                options={dayTypes.map((value) => ({ value, label: value }))}
                onChange={setDayKinds}
              />
              <CardLookupMultiFilter
                label="Sự kiện"
                allLabel="Tất cả sự kiện"
                value={selectedEvents}
                options={eventChoices}
                onChange={setSelectedEvents}
              />
            </div>

            {revenueState && (
              <div className="trip-advanced-section">
                <p className="trip-advanced-section-title">Doanh thu & thanh toán</p>
                <Field label="Mốc ngày lọc" hint="Ngày doanh thu tính theo giờ chốt của công ty PnL (mặc định 07:00 – 07:00).">
                  <Select
                    value={revDate ? "revenue" : "operation"}
                    options={[
                      { value: "operation", label: "Theo xe có mặt (Vận hành)" },
                      { value: "revenue", label: "Theo ngày doanh thu" },
                    ]}
                    onChange={(e) => setRevDate(e.target.value === "revenue")}
                  />
                </Field>
                <Field label="Nguồn thu">
                  <Select
                    value={source}
                    options={revenueSourceChoices}
                    onChange={(e) => setSource(e.target.value)}
                  />
                </Field>
                <Field label="Tình trạng thu tiền">
                  <Select
                    value={balance}
                    options={revenueBalanceChoices}
                    onChange={(e) => {
                      setBalance(e.target.value)
                      if (e.target.value !== "lost") setReason("")
                    }}
                  />
                </Field>
                {showLossReason && (
                  <Field label="Lý do thất thu">
                    <Select
                      value={reason}
                      options={[allOption("Tất cả lý do"), ...lossReasons.map((value) => ({ value, label: value }))]}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </Field>
                )}
                <Field label="Phương thức thanh toán">
                  <Select
                    value={paymentMethod}
                    options={paymentMethodChoices}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  />
                </Field>
              </div>
            )}
          </div>
        </Overlay>
      )}
    </>
  )
}
const tripStateOptions = [
  { value: "missing-exit", label: "Chưa ghi nhận giờ ra" },
  { value: "Đang trong bãi", label: "Đang trong bãi tại mốc tra cứu" },
  { value: "Đã ra", label: "Đã ra tại mốc tra cứu" },
] as const

export function buildTripLookupMeta({
  params,
  data,
  services = [],
  events = [],
  revenueState,
}: {
  params: URLSearchParams
  data?: ParkingReportData | null
  services?: readonly ManagedService[]
  events?: BehaviorEvent[]
  revenueState?: RevenueState
}) {
  const mode = tripLookupMode(params)
  const metric = params.get("reportMetric") || mode
  const contextLabels: Record<string, string> = {
    incoming: "Xe vào bãi trong khoảng ngày đã chọn",
    outgoing: "Xe ra khỏi bãi trong khoảng ngày đã chọn",
    opening: "Xe có mặt tại thời điểm đầu kỳ",
    closing: "Xe có mặt tại thời điểm chốt",
    parked: "Lượt xe dùng tính tỷ lệ lấp đầy",
    planned: "Lượt xe dùng tính tỷ lệ đạt kế hoạch",
    nightly: "Lượt qua đêm · khung giờ 02:00–05:00",
    unusual: "Xe vãng lai đỗ vượt ngưỡng cảnh báo",
    duration: "Xe đã ra dùng tính thời gian đỗ",
    issue: "Lượt xe cần kiểm tra tại làn",
    deficit: "Xe ra chưa thu đủ phí",
    exceeded: "Xe có mặt khi bãi vượt sức chứa",
  }
  const behaviorContext = params.get("bContext")
  const revenueActive = isTripRevenueView(params)
  const context =
    behaviorContext ||
    (metric && contextLabels[metric]) ||
    (params.get("night") === "1" ? "Xe có qua đêm" : "") ||
    (revenueActive && params.get("amount")
      ? `Đối chiếu doanh thu · ${measureOptions.find((o) => o.value === params.get("amount"))?.label ?? params.get("amount")}`
      : "")
  const bucket = Number(params.get("durationGroup"))
  const details = [
    ...(!behaviorContext && !revenueActive && hasLookupHours(mode)
      ? [
          mode !== "closing" ? `Từ ${params.get("hourStart") || "00:00"} ngày đầu kỳ` : "",
          mode !== "opening"
            ? params.get("hourEnd")
              ? `Đến ${params.get("hourEnd")} ngày cuối kỳ`
              : "Đến hết ngày cuối kỳ"
            : "",
        ]
      : []),
    Number.isInteger(bucket) &&
    bucket >= 1 &&
    bucket <= durationGroups.length &&
    (mode === "outgoing" || mode === "duration")
      ? durationGroups[bucket - 1]
      : "",
    mode === "nightly" ? "Mỗi dòng là một xe trong một đêm; một xe có thể có nhiều dòng." : "",
    params.has("bExact") ? `Lưu trú ${params.get("bExact")} phút` : "",
    params.has("bFrom") || params.has("bTo")
      ? `Lưu trú ${params.get("bFrom") ?? "0"}–${params.get("bTo") ? `${params.get("bTo")} phút` : "trở lên"}`
      : "",
    params.has("bHour") ? `Giờ vào ${hourLabel(Number(params.get("bHour")))}` : "",
    params.has("bExitHour") ? `Giờ ra ${hourLabel(Number(params.get("bExitHour")))}` : "",
    params.has("bDays") ? `${params.get("bDays")!.split(",").length} ngày được đối chiếu` : "",
    params.has("bPlate") ? `Biển số ${params.get("bPlate")}` : "",
    params.has("bValidPlate") ? "Chỉ lượt có biển số hợp lệ" : "",
  ].filter(Boolean)

  const eventChoices = lookupEventOptions(events)
  const selectedStates = tripLookupValues(params, "state")
  const selectedGroups = tripLookupValues(params, "group")
  const selectedAlerts = tripLookupValues(params, "alert")
  const selectedLanes = tripLookupValues(params, "lane")
  const selectedLanesIn = tripLookupValues(params, "laneIn")
  const selectedLanesOut = tripLookupValues(params, "laneOut")
  const selectedOpenModesIn = tripLookupValues(params, "openModeIn")
  const selectedOpenModesOut = tripLookupValues(params, "openModeOut")
  const selectedServices = tripLookupValues(params, "service")
  const blacklisted = params.get("blacklisted") ?? ""
  const selectedDayKinds = tripLookupValues(params, "dayKind")
  const selectedEvents = params.get("bEvent")?.split(",").filter(Boolean) ?? []
  const selectedDurations = params.get("bDuration")?.split(",").filter(Boolean) ?? []
  const serviceNameById = new Map<string, string>(services.map((svc) => [svc.id, svc.name]))
  for (const trip of data?.periodTrips ?? []) {
    if (trip.serviceId && !serviceNameById.has(trip.serviceId)) {
      serviceNameById.set(trip.serviceId, trip.serviceName || trip.serviceId)
    }
  }
  const openModeChipText = (values: string[]) =>
    values.map((value) => tripOpenModeLabels[value as TripOpenMode] ?? value).join(", ")

  const chips: VPActiveFilterChip[] = [
    ...(selectedStates.length
      ? [{
          key: "state",
          label: "Trạng thái lượt xe",
          values: selectedStates.map(
            (v) => tripStateOptions.find((o) => o.value === v)?.label ?? v,
          ),
        }]
      : []),
    ...(selectedGroups.length
      ? [{ key: "group", label: "Loại khách", values: selectedGroups }]
      : []),
    ...(selectedLanesIn.length
      ? [{ key: "laneIn", label: `Làn vào: ${selectedLanesIn.join(", ")}` }]
      : []),
    ...(selectedLanesOut.length
      ? [{ key: "laneOut", label: `Làn ra: ${selectedLanesOut.join(", ")}` }]
      : []),
    ...(selectedLanes.length
      ? [{ key: "lane", label: `Làn xe: ${selectedLanes.join(", ")}` }]
      : []),
    ...(selectedOpenModesIn.length
      ? [{ key: "openModeIn", label: `Chế độ mở chiều vào: ${openModeChipText(selectedOpenModesIn)}` }]
      : []),
    ...(selectedOpenModesOut.length
      ? [{ key: "openModeOut", label: `Chế độ mở chiều ra: ${openModeChipText(selectedOpenModesOut)}` }]
      : []),
    ...(selectedServices.length
      ? [{
          key: "service",
          label: `Gói dịch vụ: ${selectedServices.map((id) => serviceNameById.get(id) ?? id).join(", ")}`,
        }]
      : []),
    ...(blacklisted
      ? [{
          key: "blacklisted",
          label: `Danh sách đen: ${blacklisted === "yes" ? "Có" : blacklisted === "no" ? "Không" : blacklisted}`,
        }]
      : []),
    ...(selectedAlerts.length
      ? [{ key: "alert", label: `Cảnh báo: ${selectedAlerts.map(tripAlertLabel).join(", ")}` }]
      : []),
    ...(selectedDayKinds.length
      ? [{ key: "dayKind", label: `Loại ngày: ${selectedDayKinds.join(", ")}` }]
      : []),
    ...(selectedEvents.length
      ? [{
          key: "bEvent",
          label: `Sự kiện: ${selectedEvents.map((id) => eventChoices.find((o) => o.value === id)?.label ?? id).join(", ")}`,
        }]
      : []),
    ...(selectedDurations.length
      ? [{
          key: "bDuration",
          label: `Lưu trú: ${selectedDurations.map((id) => lookupBandOptions.find((o) => o.value === id)?.label ?? id).join(", ")}`,
        }]
      : []),
    ...(revenueActive
      ? [
          { key: "revView", label: "Mốc ngày: Ngày doanh thu" },
          ...revenueTripViewKeys
            .filter((key) => Boolean(params.get(key)))
            .map((key) => {
              const raw = params.get(key)!
              const labelText =
                key === "source"
                  ? revenueSelectionLabel(
                      raw,
                      (v) =>
                        revenueSourceChoices.find((o) => o.value === v)?.label ??
                        sources[v as keyof typeof sources] ??
                        v,
                    )
                  : key === "balance"
                    ? revenueBalanceChoices.find((o) => o.value === raw)?.label ?? raw
                    : key === "amount"
                      ? measureOptions.find((o) => o.value === raw)?.label ?? raw
                      : key === "closeStatus"
                        ? revenueCloseChoices.find((o) => o.value === raw)?.label ?? raw
                        : key === "policy"
                          ? raw === "*"
                            ? "Có áp dụng miễn / giảm"
                            : revenueValues(raw).length > 2
                              ? `${revenueValues(raw).length} mã chính sách / voucher`
                              : revenueSelectionLabel(
                                  raw,
                                  (v) => revenueState?.policies.find((p) => p.code === v)?.name ?? v,
                                )
                          : key === "unit"
                            ? revenueSelectionLabel(
                                raw,
                                (v) =>
                                  (revenueState
                                    ? revenueUnits(revenueState).find((u) => u.id === v)?.name
                                    : undefined) ?? v,
                              )
                            : key === "review"
                              ? "Cần kiểm tra miễn / giảm"
                              : key === "countOnly"
                                ? "Chỉ lượt gửi xe"
                                : key === "freeOnly"
                                  ? "Chỉ lượt miễn toàn bộ"
                                  : raw
              return { key, label: `${revenueChipLabels[key]}: ${labelText}` }
            }),
        ]
      : []),
  ]

  const removePatchFor = (key: string): Record<string, string | null> => {
    if (key === "bDuration") return { bDuration: null, bFrom: null, bTo: null, bExact: null }
    if (key === "revView") return { ...clearRevenueParams }
    return { [key]: null }
  }

  return { chips, context, details, revenueActive, removePatchFor }
}

export function TripLookupContextBanner({
  params,
  applyChip,
  data,
  services = [],
  events = [],
  revenueState,
}: {
  params: URLSearchParams
  applyChip: UpdateParams
  data?: ParkingReportData | null
  services?: readonly ManagedService[]
  events?: BehaviorEvent[]
  revenueState?: RevenueState
}) {
  const { context, details, revenueActive } = buildTripLookupMeta({
    params,
    data,
    services,
    events,
    revenueState,
  })
  if (!context && params.get("adjustment") !== "1") return null
  return (
    <div className="parking-lookup-context" role="status">
      <div>
        <strong>
          Đang xem:{" "}
          {params.get("adjustment") === "1"
            ? "Bản cập nhật sau khi chốt số liệu"
            : context}
        </strong>
        {!!details.length && <p>{details.join(" · ")}</p>}
      </div>
      <Button
        variant="link"
        onClick={() =>
          applyChip({
            ...clearTripLookup,
            ...clearBehaviorLookup,
            ...(revenueActive ? clearRevenueParams : {}),
            night: null,
            adjustment: null,
            ...(params.has("reportMetric")
              ? { state: null, alert: null, group: null }
              : {}),
          })
        }
      >
        Bỏ điều kiện đối chiếu
      </Button>
    </div>
  )
}

export function TripSheetFields({
  params,
  update,
  data,
  services = [],
  events = [],
  revenueState,
}: {
  params: URLSearchParams
  update: UpdateParams
  data?: ParkingReportData | null
  services?: readonly ManagedService[]
  events?: BehaviorEvent[]
  revenueState?: RevenueState
}) {
  const scope = tripLookupScope(params)
  const scopedTrips = (data?.periodTrips ?? []).filter(
    (trip) =>
      (!scope.estates.length || scope.estates.includes(siteById(trip.site)?.estate ?? "")) &&
      (!scope.sites.length || scope.sites.includes(trip.site)),
  )
  const selectedStates = tripLookupValues(params, "state")
  const selectedGroups = tripLookupValues(params, "group")
  const selectedLanesIn = tripLookupValues(params, "laneIn")
  const selectedLanesOut = tripLookupValues(params, "laneOut")
  const openModeIn = tripLookupValues(params, "openModeIn")[0] ?? ""
  const openModeOut = tripLookupValues(params, "openModeOut")[0] ?? ""
  const selectedServices = tripLookupValues(params, "service")
  const blacklisted = params.get("blacklisted") ?? ""
  const alerts = tripLookupValues(params, "alert")
  const dayKinds = tripLookupValues(params, "dayKind")
  const selectedEvents = params.get("bEvent")?.split(",").filter(Boolean) ?? []
  const revDate = params.get("revView") === "1"
  const source = params.get("source") ?? ""
  const balance = params.get("balance") ?? ""
  const currentAmount = params.get("amount") ?? ""
  const paymentMethod = paymentMethodValues.includes(currentAmount) ? currentAmount : ""
  const reason = params.get("reason") ?? ""
  const showLossReason = balance === "lost" || Boolean(reason)

  const lanesIn = [
    ...new Set(
      ["Làn vào 1", "Làn vào 2", ...selectedLanesIn, ...scopedTrips.map((trip) => trip.laneIn)].filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
  const lanesOut = [
    ...new Set(
      [
        "Làn ra 1",
        "Làn ra 2",
        ...selectedLanesOut,
        ...scopedTrips.filter((trip) => trip.exited != null).map((trip) => trip.laneOut),
      ].filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
  const serviceMap = new Map<string, string>()
  for (const svc of services) {
    if (serviceInTripScope(svc, scope) || selectedServices.includes(svc.id)) {
      serviceMap.set(svc.id, svc.name)
    }
  }
  for (const trip of scopedTrips) {
    if (trip.serviceId && !serviceMap.has(trip.serviceId)) {
      serviceMap.set(trip.serviceId, trip.serviceName || trip.serviceId)
    }
  }
  for (const id of selectedServices) {
    if (!serviceMap.has(id)) serviceMap.set(id, id)
  }
  const serviceChoices = [...serviceMap.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "vi", { numeric: true }))
  const alertChoices = [
    ...tripAlertOptions,
    ...(alerts.includes(overCapacityTripAlert.value)
      ? [{ value: overCapacityTripAlert.value, label: tripAlertLabel(overCapacityTripAlert.value) }]
      : []),
  ]
  const eventChoices = lookupEventOptions(events)

  const updateRevenue = (patch: Record<string, string | null>) => {
    const nextRevView = patch.revView !== undefined ? patch.revView : params.get("revView")
    const nextSource = patch.source !== undefined ? patch.source : source
    const nextBalance = patch.balance !== undefined ? patch.balance : balance
    const nextAmount = patch.amount !== undefined ? patch.amount : currentAmount
    const nextReason = patch.reason !== undefined ? patch.reason : reason
    const hasExtraRev = ["shift", "policy", "review", "unit", "unitType", "countOnly", "freeOnly", "closeStatus"].some(
      (k) => Boolean(params.get(k)),
    )
    const hasRev = Boolean(
      revenueState && (nextRevView === "1" || nextSource || nextBalance || nextAmount || nextReason || hasExtraRev),
    )
    update({
      ...patch,
      revView: hasRev ? "1" : null,
      ...(hasRev ? { hourStart: null, hourEnd: null, tripMode: null, reportMetric: null } : {}),
    })
  }

  return (
    <>
      <VPChipMultiSelect
        label="Trạng thái lượt xe"
        value={selectedStates}
        options={tripStateOptions}
        note={
          selectedStates.includes("missing-exit")
            ? "Chưa ghi nhận giờ ra: lượt đã vào và hiện chưa có giờ ra."
            : undefined
        }
        onChange={(values) => update({ state: tripLookupValue(values) })}
      />
      <VPChipMultiSelect
        label="Loại khách"
        value={selectedGroups}
        options={parkingGroups}
        onChange={(values) => update({ group: tripLookupValue(values) })}
      />
      <div className="vp-sheet-section-title">Vận hành &amp; kiểm soát làn</div>
      <CardLookupMultiFilter
        label="Làn vào"
        allLabel="Tất cả làn vào"
        value={selectedLanesIn}
        options={lanesIn.map((value) => ({ value, label: value }))}
        searchPlaceholder={lanesIn.length > 6 ? "Tìm theo tên làn vào" : undefined}
        onChange={(values) => update({ laneIn: tripLookupValue(values), ...(values.length ? { lane: null } : {}) })}
      />
      <CardLookupMultiFilter
        label="Làn ra"
        allLabel="Tất cả làn ra"
        value={selectedLanesOut}
        options={lanesOut.map((value) => ({ value, label: value }))}
        searchPlaceholder={lanesOut.length > 6 ? "Tìm theo tên làn ra" : undefined}
        onChange={(values) => update({ laneOut: tripLookupValue(values), ...(values.length ? { lane: null } : {}) })}
      />
      <VPChipSingleSelect
        label="Chế độ mở chiều vào"
        value={openModeIn}
        options={tripOpenModes.map((value) => ({ value, label: tripOpenModeLabels[value] }))}
        onChange={(value) => update({ openModeIn: value || null })}
      />
      <VPChipSingleSelect
        label="Chế độ mở chiều ra"
        value={openModeOut}
        options={tripOpenModes.map((value) => ({ value, label: tripOpenModeLabels[value] }))}
        onChange={(value) => update({ openModeOut: value || null })}
      />
      <CardLookupMultiFilter
        label="Gói dịch vụ"
        allLabel="Tất cả gói dịch vụ"
        value={selectedServices}
        options={serviceChoices}
        searchPlaceholder="Tìm theo tên dịch vụ"
        emptyMessage="Không có dịch vụ phù hợp."
        onChange={(values) => update({ service: tripLookupValue(values) })}
      />
      <VPChipSingleSelect
        label="Danh sách đen"
        value={blacklisted}
        options={[
          { value: "yes", label: "Có" },
          { value: "no", label: "Không" },
        ]}
        onChange={(value) => update({ blacklisted: value || null })}
      />
      <CardLookupMultiFilter
        label="Cảnh báo"
        allLabel="Tất cả cảnh báo"
        value={alerts}
        options={alertChoices}
        onChange={(values) => update({ alert: tripLookupValue(values) })}
      />
      <VPChipMultiSelect
        label="Loại ngày"
        value={dayKinds}
        options={dayTypes}
        onChange={(values) => update({ dayKind: tripLookupValue(values) })}
      />
      <CardLookupMultiFilter
        label="Sự kiện"
        allLabel="Tất cả sự kiện"
        value={selectedEvents}
        options={eventChoices}
        onChange={(values) => update({ bEvent: values.join(",") || null })}
      />
      {revenueState ? (
        <>
          <div className="vp-sheet-section-title">Doanh thu &amp; thanh toán</div>
          <Field
            label="Mốc ngày lọc"
            hint="Ngày doanh thu tính theo giờ chốt của công ty PnL (mặc định 07:00 – 07:00)."
          >
            <Select
              value={revDate ? "revenue" : "operation"}
              options={[
                { value: "operation", label: "Theo xe có mặt (Vận hành)" },
                { value: "revenue", label: "Theo ngày doanh thu" },
              ]}
              onChange={(e) =>
                updateRevenue({ revView: e.target.value === "revenue" ? "1" : null })
              }
            />
          </Field>
          <Field label="Nguồn thu">
            <Select
              value={source}
              options={revenueSourceChoices}
              onChange={(e) => updateRevenue({ source: e.target.value || null })}
            />
          </Field>
          <Field label="Tình trạng thu tiền">
            <Select
              value={balance}
              options={revenueBalanceChoices}
              onChange={(e) =>
                updateRevenue({
                  balance: e.target.value || null,
                  ...(e.target.value !== "lost" ? { reason: null } : {}),
                })
              }
            />
          </Field>
          {showLossReason ? (
            <Field label="Lý do thất thu">
              <Select
                value={reason}
                options={[
                  allOption("Tất cả lý do"),
                  ...lossReasons.map((value) => ({ value, label: value })),
                ]}
                onChange={(e) => updateRevenue({ reason: e.target.value || null })}
              />
            </Field>
          ) : null}
          <Field label="Phương thức thanh toán">
            <Select
              value={paymentMethod}
              options={paymentMethodChoices}
              onChange={(e) => updateRevenue({ amount: e.target.value || null })}
            />
          </Field>
        </>
      ) : null}
    </>
  )
}

export function TripLookupFields({
  params,
  update,
  applyNow,
  data,
  services = [],
  events = [],
  revenueState,
}: {
  params: URLSearchParams
  update: UpdateParams
  applyNow?: UpdateParams
  data?: ParkingReportData | null
  services?: readonly ManagedService[]
  events?: BehaviorEvent[]
  revenueState?: RevenueState
}) {
  const applyChip = applyNow ?? update
  const mode = tripLookupMode(params)
  const metric = params.get("reportMetric") || mode
  const contextLabels: Record<string, string> = {
    incoming: "Xe vào bãi trong khoảng ngày đã chọn",
    outgoing: "Xe ra khỏi bãi trong khoảng ngày đã chọn",
    opening: "Xe có mặt tại thời điểm đầu kỳ",
    closing: "Xe có mặt tại thời điểm chốt",
    parked: "Lượt xe dùng tính tỷ lệ lấp đầy",
    planned: "Lượt xe dùng tính tỷ lệ đạt kế hoạch",
    nightly: "Lượt qua đêm · khung giờ 02:00–05:00",
    unusual: "Xe vãng lai đỗ vượt ngưỡng cảnh báo",
    duration: "Xe đã ra dùng tính thời gian đỗ",
    issue: "Lượt xe cần kiểm tra tại làn",
    deficit: "Xe ra chưa thu đủ phí",
    exceeded: "Xe có mặt khi bãi vượt sức chứa",
  }
  const behaviorContext = params.get("bContext")
  const revenueActive = isTripRevenueView(params)
  const context =
    behaviorContext ||
    (metric && contextLabels[metric]) ||
    (params.get("night") === "1" ? "Xe có qua đêm" : "") ||
    (revenueActive && params.get("amount")
      ? `Đối chiếu doanh thu · ${measureOptions.find((o) => o.value === params.get("amount"))?.label ?? params.get("amount")}`
      : "")
  const bucket = Number(params.get("durationGroup"))
  const details = [
    ...(!behaviorContext && !revenueActive && hasLookupHours(mode) ? [
      mode !== "closing" ? `Từ ${params.get("hourStart") || "00:00"} ngày đầu kỳ` : "",
      mode !== "opening" ? (params.get("hourEnd") ? `Đến ${params.get("hourEnd")} ngày cuối kỳ` : "Đến hết ngày cuối kỳ") : "",
    ] : []),
    Number.isInteger(bucket) && bucket >= 1 && bucket <= durationGroups.length && (mode === "outgoing" || mode === "duration")
      ? durationGroups[bucket - 1] : "",
    mode === "nightly" ? "Mỗi dòng là một xe trong một đêm; một xe có thể có nhiều dòng." : "",
    params.has("bExact") ? `Lưu trú ${params.get("bExact")} phút` : "",
    params.has("bFrom") || params.has("bTo")
      ? `Lưu trú ${params.get("bFrom") ?? "0"}–${params.get("bTo") ? `${params.get("bTo")} phút` : "trở lên"}`
      : "",
    params.has("bHour") ? `Giờ vào ${hourLabel(Number(params.get("bHour")))}` : "",
    params.has("bExitHour") ? `Giờ ra ${hourLabel(Number(params.get("bExitHour")))}` : "",
    params.has("bDays") ? `${params.get("bDays")!.split(",").length} ngày được đối chiếu` : "",
    params.has("bPlate") ? `Biển số ${params.get("bPlate")}` : "",
    params.has("bValidPlate") ? "Chỉ lượt có biển số hợp lệ" : "",
  ].filter(Boolean)
  const eventChoices = lookupEventOptions(events)
  const selectedAlerts = tripLookupValues(params, "alert")
  const selectedLanes = tripLookupValues(params, "lane")
  const selectedLanesIn = tripLookupValues(params, "laneIn")
  const selectedLanesOut = tripLookupValues(params, "laneOut")
  const selectedOpenModesIn = tripLookupValues(params, "openModeIn")
  const selectedOpenModesOut = tripLookupValues(params, "openModeOut")
  const selectedServices = tripLookupValues(params, "service")
  const blacklisted = params.get("blacklisted") ?? ""
  const selectedDayKinds = tripLookupValues(params, "dayKind")
  const selectedEvents = params.get("bEvent")?.split(",").filter(Boolean) ?? []
  const selectedDurations = params.get("bDuration")?.split(",").filter(Boolean) ?? []
  const serviceNameById = new Map<string, string>(services.map((svc) => [svc.id, svc.name]))
  for (const trip of data?.periodTrips ?? []) {
    if (trip.serviceId && !serviceNameById.has(trip.serviceId)) {
      serviceNameById.set(trip.serviceId, trip.serviceName || trip.serviceId)
    }
  }
  const openModeChipText = (values: string[]) =>
    values.map((value) => tripOpenModeLabels[value as TripOpenMode] ?? value).join(", ")

  const advancedChips: { key: string; label: string; clear: () => void }[] = [
    ...(selectedLanesIn.length
      ? [{
          key: "laneIn",
          label: `Làn vào: ${selectedLanesIn.join(", ")}`,
          clear: () => applyChip({ laneIn: null }),
        }]
      : []),
    ...(selectedLanesOut.length
      ? [{
          key: "laneOut",
          label: `Làn ra: ${selectedLanesOut.join(", ")}`,
          clear: () => applyChip({ laneOut: null }),
        }]
      : []),
    ...(selectedLanes.length
      ? [{
          key: "lane",
          label: `Làn xe: ${selectedLanes.join(", ")}`,
          clear: () => applyChip({ lane: null }),
        }]
      : []),
    ...(selectedOpenModesIn.length
      ? [{
          key: "openModeIn",
          label: `Chế độ mở chiều vào: ${openModeChipText(selectedOpenModesIn)}`,
          clear: () => applyChip({ openModeIn: null }),
        }]
      : []),
    ...(selectedOpenModesOut.length
      ? [{
          key: "openModeOut",
          label: `Chế độ mở chiều ra: ${openModeChipText(selectedOpenModesOut)}`,
          clear: () => applyChip({ openModeOut: null }),
        }]
      : []),
    ...(selectedServices.length
      ? [{
          key: "service",
          label: `Gói dịch vụ: ${selectedServices.map((id) => serviceNameById.get(id) ?? id).join(", ")}`,
          clear: () => applyChip({ service: null }),
        }]
      : []),
    ...(blacklisted
      ? [{
          key: "blacklisted",
          label: `Danh sách đen: ${blacklisted === "yes" ? "Có" : blacklisted === "no" ? "Không" : blacklisted}`,
          clear: () => applyChip({ blacklisted: null }),
        }]
      : []),
    ...(selectedAlerts.length
      ? [{
          key: "alert",
          label: `Cảnh báo: ${selectedAlerts.map(tripAlertLabel).join(", ")}`,
          clear: () => applyChip({ alert: null }),
        }]
      : []),
    ...(selectedDayKinds.length
      ? [{
          key: "dayKind",
          label: `Loại ngày: ${selectedDayKinds.join(", ")}`,
          clear: () => applyChip({ dayKind: null }),
        }]
      : []),
    ...(selectedEvents.length
      ? [{
          key: "bEvent",
          label: `Sự kiện: ${selectedEvents.map((id) => eventChoices.find((o) => o.value === id)?.label ?? id).join(", ")}`,
          clear: () => applyChip({ bEvent: null }),
        }]
      : []),
    ...(selectedDurations.length
      ? [{
          key: "bDuration",
          label: `Lưu trú: ${selectedDurations.map((id) => lookupBandOptions.find((o) => o.value === id)?.label ?? id).join(", ")}`,
          clear: () => applyChip({ bDuration: null, bFrom: null, bTo: null, bExact: null }),
        }]
      : []),
    ...(revenueActive
      ? [
          {
            key: "revView",
            label: "Mốc ngày: Ngày doanh thu",
            clear: () => applyChip({ ...clearRevenueParams }),
          },
          ...revenueTripViewKeys
            .filter((key) => Boolean(params.get(key)))
            .map((key) => {
              const raw = params.get(key)!
              const labelText =
                key === "source"
                  ? revenueSelectionLabel(raw, (v) => revenueSourceChoices.find((o) => o.value === v)?.label ?? sources[v as keyof typeof sources] ?? v)
                  : key === "balance"
                    ? revenueBalanceChoices.find((o) => o.value === raw)?.label ?? raw
                    : key === "amount"
                      ? measureOptions.find((o) => o.value === raw)?.label ?? raw
                      : key === "closeStatus"
                        ? revenueCloseChoices.find((o) => o.value === raw)?.label ?? raw
                        : key === "policy"
                          ? raw === "*"
                            ? "Có áp dụng miễn / giảm"
                            : revenueValues(raw).length > 2
                              ? `${revenueValues(raw).length} mã chính sách / voucher`
                              : revenueSelectionLabel(raw, (v) => revenueState?.policies.find((p) => p.code === v)?.name ?? v)
                          : key === "unit"
                            ? revenueSelectionLabel(raw, (v) => (revenueState ? revenueUnits(revenueState).find((u) => u.id === v)?.name : undefined) ?? v)
                            : key === "review"
                              ? "Cần kiểm tra miễn / giảm"
                              : key === "countOnly"
                                ? "Chỉ lượt gửi xe"
                                : key === "freeOnly"
                                  ? "Chỉ lượt miễn toàn bộ"
                                  : raw
              return {
                key,
                label: `${revenueChipLabels[key]}: ${labelText}`,
                clear: () => applyChip({ [key]: null }),
              }
            }),
        ]
      : []),
  ]

  return <>
    <div className="filter-grid parking-lookup-grid">
      <Field label="Tìm kiếm">
        <Input type="search" aria-label="Tìm kiếm lượt xe" placeholder={tripSearchPlaceholder} maxLength={100}
          value={params.get("q") ?? ""} onChange={(e) => update({ q: e.target.value || null })} />
      </Field>
      {([
        ["state", "Trạng thái lượt xe", "Tất cả trạng thái", [
          { value: "missing-exit", label: "Chưa ghi nhận giờ ra" },
          { value: "Đang trong bãi", label: "Đang trong bãi tại mốc tra cứu" },
          { value: "Đã ra", label: "Đã ra tại mốc tra cứu" },
        ]],
        ["group", "Loại khách", "Tất cả loại khách", [...parkingGroups]],
      ] as const).map(([key, label, all, options]) => (
        <CardLookupMultiFilter key={key} label={label} allLabel={all} value={tripLookupValues(params, key)}
          options={options.map((option) => typeof option === "string" ? { value: option, label: option } : option)}
          onChange={(values) => update({ [key]: tripLookupValue(values) })}
          note={key === "state" && tripLookupValues(params, key).includes("missing-exit")
            ? "Chưa ghi nhận giờ ra: lượt đã vào và hiện chưa có giờ ra. Nếu chọn thêm trạng thái, kết quả gồm cả các trạng thái đã chọn."
            : undefined} />
      ))}
    </div>
    {advancedChips.length > 0 && (
      <div className="trip-active-chips" aria-label="Điều kiện lọc nâng cao đang áp dụng">
        {advancedChips.map((chip) => (
          <Button key={chip.key} variant="ghost" onClick={chip.clear}>
            {chip.label} ×
          </Button>
        ))}
      </div>
    )}
    {context || params.get("adjustment") === "1" ? <div className="parking-lookup-context" role="status">
      <div>
        <strong>Đang xem: {params.get("adjustment") === "1" ? "Bản cập nhật sau khi chốt số liệu" : context}</strong>
        {!!details.length && <p>{details.join(" · ")}</p>}
      </div>
      <Button variant="link" onClick={() => applyChip({
        ...clearTripLookup,
        ...clearBehaviorLookup,
        ...(revenueActive ? clearRevenueParams : {}),
        night: null,
        adjustment: null,
        ...(params.has("reportMetric") ? { state: null, alert: null, group: null } : {}),
      })}>Bỏ điều kiện đối chiếu</Button>
    </div> : !revenueActive && <p className="lookup-time-hint">Tra cứu các xe có mặt trong bãi trong khoảng thời gian đã chọn, kể cả xe vào từ trước.</p>}
  </>
}
interface TripProps {
  data: ParkingReportData
  settings: ParkingSettings
  filters: ParkingFilters
  params: URLSearchParams
  update: UpdateParams
  access: ParkingAccess
  exportFile: ExportParking
  changes: Adjustment[]
  openTrip: (id: string) => void
}
export function ParkingTripList({
  data,
  settings,
  filters,
  params,
  update,
  access,
  exportFile,
  changes,
  openTrip,
  revenueActions,
  headingActions,
  behaviorEvents = new Map(),
  behaviorCutoff = Infinity,
  behaviorTrips,
  ledgerByTripId,
  revenueLedger,
  revenueState,
  revenueCutoff,
  parkingLots,
  openNonTrip,
}: TripProps & {
  revenueActions?: ReactNode
  headingActions: HTMLDivElement | null
  behaviorEvents?: EventIndex
  behaviorCutoff?: number
  behaviorTrips?: Trip[]
  ledgerByTripId?: Map<string, LedgerRow>
  revenueLedger?: LedgerRow[]
  revenueState?: RevenueState
  revenueCutoff?: string
  parkingLots?: readonly { id: string; regionCode?: string }[]
  openNonTrip?: (patch: Record<string, string | null>) => void
}) {
  const [showColumns, setShowColumns] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const revenueActive = Boolean(revenueState && revenueLedger && isTripRevenueView(params))
  const [showRevenueCols, setShowRevenueCols] = useState(revenueActive)
  useEffect(() => {
    if (revenueActive) setShowRevenueCols(true)
  }, [revenueActive])
  const multiEstate = new Set(data.bySite.map((site) => site.estate)).size > 1
  const defaultColumns = [...baseColumns]
  if (multiEstate) defaultColumns.splice(1, 0, "Công ty PnL")
  const activeRevenuePreset = [...revenuePresetColumns]
  if (multiEstate) activeRevenuePreset.splice(1, 0, "Công ty PnL")
  const showBehavior = params.has("bContext") || params.has("bEvent") || params.has("bDuration")
  const behaviorColumns = ["Loại khách", "Sự kiện", "Nhóm thời gian lưu trú"]
  const actor = `${access.role}/${access.estate}`
  const [savedColumns, setSavedColumns] = useState(() => readColumns(actor))
  const baseShown = showRevenueCols ? activeRevenuePreset : savedColumns ?? defaultColumns
  const shownColumns = showBehavior ? [...new Set([...baseShown, ...behaviorColumns])] : baseShown
  useEffect(() => setSavedColumns(readColumns(actor)), [actor])
  const drill = tripLookupDrill(params, filters, data)
  const lookupWindow = tripLookupWindow(params, filters)
  const q = params.get("q")?.slice(0, 100) ?? ""
  const behaviorEnd = lookupCutoff(params, behaviorCutoff)
  const end = behaviorTrips ? behaviorEnd : drill?.metric === "opening" ? drill.start : lookupWindow.end
  const behaviorMatches = prepareBehaviorLookup(params, behaviorEnd, behaviorEvents)
  const durationLabel = (trip: Trip) => {
    const bucket = fineBandIndex(dwellMinutes(trip, behaviorEnd))
    return bucket < 0 ? "" : lookupBandOptions[bucket + 1].label
  }
  const eventCodes = (trip: Trip) => tripEvents(trip, behaviorEvents).join(", ")
  const adjustmentOnly = params.get("adjustment") === "1"
  const now = vnNow()
  const exceededHours = useMemo(() => exceededHoursBySite(data.total.exceeded), [data.total.exceeded])
  const matchesDay = prepareTripDayFilter(params, filters, settings)
  const alertLabels = (trip: Trip) => {
    const labels = tripAlerts(trip, filters, settings)
    if (parkedDuringExceededHour(trip, exceededHours)) labels.push(overCapacityTripAlert.label)
    return labels.map(tripAlertLabel)
  }
  const matchesOperational = (trip: Trip, checkSearch = true) =>
    (!checkSearch || searchTrips(trip, q)) &&
    tripMatchesLookup(trip, params, end, filters, settings, exceededHours, now) &&
    matchesDay(trip) &&
    behaviorMatches(trip) &&
    (params.get("night") !== "1" || nightsFor(trip, data.days).length > 0)
  const uniqueChanges = [
    ...new Map(changes.map((change) => [change.trip.id, change.trip])).values(),
  ]
  const historyChanges = changes.filter(({ trip }) => matchesOperational(trip) &&
    (!(params.get("hourStart") || params.get("hourEnd")) || touches(trip, lookupWindow.start, lookupWindow.end)))

  const revenueSelection = useMemo(() => {
    if (!revenueActive || !revenueState || !revenueLedger) return null
    const scope = tripLookupScope(params)
    const revScope = {
      estate: scope.estates.join("|"),
      region: params.get("region") ?? "",
      site: scope.sites.join("|"),
      vehicle: scope.vehicles.length ? tripBaseVehicles(scope.vehicles).join("|") : "",
      start: filters.start,
      end: filters.end,
    }
    const revParams = new URLSearchParams(params)
    revParams.delete("estate")
    revParams.delete("region")
    revParams.delete("site")
    revParams.delete("vehicle")
    revParams.delete("group")
    revParams.delete("month")
    return selectRevenueLookup(revenueLedger, revenueState, revScope, access, revenueCutoff ?? filters.end, revParams, parkingLots)
  }, [revenueActive, revenueState, revenueLedger, params, filters.start, filters.end, access, revenueCutoff, parkingLots])

  const filteredSites = (trip: Trip) => tripMatchesScope(trip, tripLookupScope(params))
  const scopedTrips = behaviorTrips ?? (drill
    ? data.bySite.flatMap((site) => site.trips)
    : data.periodTrips)
  const nonTripRows = revenueSelection ? revenueSelection.list.filter((row) => !row.trip) : []
  const filtered: TripRow[] = revenueSelection
    ? revenueSelection.list
        .filter((row) => row.trip && (searchTrips(row.trip, q) || chargeMatches(row, q)) && matchesOperational(row.trip, false))
        .map((row) => ({ trip: row.trip!, ledger: row, afterLock: adjustmentOnly }))
    : (drill && !behaviorTrips
        ? drillTrips(
            (adjustmentOnly ? uniqueChanges.filter(filteredSites) : scopedTrips)
              .filter((trip) => matchesOperational(trip))
              .filter((trip) => drill || touches(trip, lookupWindow.start, lookupWindow.end)),
            drill,
            settings,
            data.total.exceeded,
          )
        : (adjustmentOnly ? uniqueChanges.filter(filteredSites) : scopedTrips)
            .filter((trip) => matchesOperational(trip))
            .filter((trip) => touches(trip, lookupWindow.start, lookupWindow.end))
            .map((trip) => ({ trip }))
      ).map((row) => ({ ...row, ledger: ledgerByTripId?.get(row.trip.id), afterLock: adjustmentOnly }))

  const sort = params.get("sort") || "new"
  filtered.sort((a, b) =>
    sort === "old"
      ? a.trip.entered - b.trip.entered
      : sort === "amount"
        ? (b.ledger?.revenue ?? b.trip.due ?? 0) - (a.ledger?.revenue ?? a.trip.due ?? 0)
        : sort === "plate" || sort === "plate-desc"
          ? tripLabel(a.trip).localeCompare(tripLabel(b.trip), "vi", {
              numeric: true,
            }) * (sort === "plate-desc" ? -1 : 1)
          : b.trip.entered - a.trip.entered,
  )
  const measure = revenueSelection?.measure ?? ""
  const titleMeasure =
    amountLabels[measure as AmountKey] ??
    ({
      receivable: "Còn phải thu",
      debtPaid: "Đã trả",
      debtRemaining: "Còn nợ",
      receivedOrVoucher: "Tiền thực nhận và voucher",
    }[measure]) ??
    measure
  const drillColumn = measure ? `${titleMeasure.replace(" (₫)", "")} đối chiếu (₫)` : ""
  const matchedLedgerRows = filtered.flatMap((row) => (row.ledger ? [row.ledger] : []))
  const tripSum = totals(matchedLedgerRows, true)
  const tripMeasureSum =
    revenueSelection && measure
      ? matchedLedgerRows.reduce((sum, row) => sum + revenueSelection.valueFor(row), 0)
      : 0
  const nonTripMeasureSum =
    revenueSelection && measure
      ? nonTripRows.reduce((sum, row) => sum + revenueSelection.valueFor(row), 0)
      : totals(nonTripRows, true).revenue
  const size = pageSize(params.get("size")),
    page = pageNumber(params.get("page"), filtered.length, size)
  const rowList = filtered
    .slice((page - 1) * size, page * size)
    .map((row, index) => ({ ...row, index: (page - 1) * size + index + 1 }))
  const ledgerOf = (row: TripRow) => row.ledger ?? ledgerByTripId?.get(row.trip.id)
  const tableColumns: Record<string, TableColumn<TripRow>["cell"]> = {
    "Biển số": ({ trip }) => (
      <TextLink onClick={() => openTrip(trip.id)}>{tripLabel(trip)}</TextLink>
    ),
    "Công ty PnL": ({ trip }) => estateLabel(trip),
    "Khu đô thị (metadata)": ({ trip }) => siteById(trip.site)?.urbanArea || "—",
    "Bãi xe": ({ trip }) => siteById(trip.site)?.name,
    "Loại xe": ({ trip }) => behaviorTrips ? tripVehicle(trip) : tripVehicleDisplay(trip),
    "Mã thẻ / vé": ({ trip }) => trip.ticket,
    "Nhóm khách": ({ trip }) => trip.group,
    "Dịch vụ": ({ trip }) => trip.serviceName || `${trip.group} - ${trip.vehicle}`,
    "Chế độ kiểm soát": ({ trip }) => trip.credentialRuleName || "—",
    "Mã khách hàng vào": ({ trip }) => trip.checkinCustomerCode || "—",
    "Loại khách": ({ trip }) => tripGuest(trip),
    "Sự kiện": ({ trip }) => eventCodes(trip) || "—",
    "Nhóm thời gian lưu trú": ({ trip }) => durationLabel(trip) || "—",
    Vào: ({ trip }) => displayTime(trip.entered),
    Ra: ({ trip }) => <>
      {displayTime(trip.exited)}
      {!revenueActive && trip.exited != null && trip.exited >= end && <span className="parking-trip-reference">Ra sau mốc tra cứu</span>}
    </>,
    "Thời gian đỗ": ({ trip }) =>
      `${numberText(durationHours(trip, end), 2)} giờ`,
    "Trạng thái": ({ trip }) => (
      <Badge tone={statusAt(trip, end) === "Đã ra" ? "green" : "blue"}>
        {statusAt(trip, end)}
      </Badge>
    ),
    "Cảnh báo": ({ trip, afterLock }) =>
      [
        ...alertLabels(trip),
        ...(afterLock ? ["Sau khóa"] : []),
      ].join(" · ") || "—",
    "Làn vào": ({ trip }) => trip.laneIn,
    "Làn ra": ({ trip }) => trip.exited != null ? trip.laneOut : "—",
    "Chế độ mở chiều vào": ({ trip }) => tripOpenModeLabels[trip.openModeIn ?? "AUTO"],
    "Chế độ mở chiều ra": ({ trip }) => trip.exited != null ? tripOpenModeLabels[trip.openModeOut ?? "AUTO"] : "—",
    "Nguồn vào": ({ trip }) => trip.sourceIn,
    "Nguồn ra": ({ trip }) => trip.exited != null ? trip.sourceOut : "—",
    "Danh sách đen": ({ trip }) => tripIsBlacklisted(trip) ? "Có" : "Không",
    "Số đêm": ({ trip }) => fmt(nightsFor(trip, data.days).length),
    "Chính sách": ({ trip }) => trip.policy ?? "—",
    "Phải thu": ({ trip }) => money(trip.due),
    Voucher: ({ trip }) => money(trip.voucher),
    "Thực thu": ({ trip }) => money(trip.paid),
    "Nguồn thu": (entry) => {
      const row = ledgerOf(entry)
      return row ? sources[row.source] : "—"
    },
    "Ngày doanh thu": (entry) => {
      const row = ledgerOf(entry)
      return row ? date(row.revenueDay) : "—"
    },
    "Ca doanh thu": (entry) => ledgerOf(entry)?.shiftName ?? "—",
    "Giá niêm yết (₫)": (entry) => money(ledgerOf(entry)?.gross ?? null),
    "Miễn / giảm (₫)": (entry) => money(ledgerOf(entry)?.reduction ?? null),
    "Doanh thu (₫)": (entry) => money(ledgerOf(entry)?.revenue ?? null),
    "Đã thu (₫)": (entry) => money(ledgerOf(entry)?.paid ?? null),
    "Chưa VAT (₫)": (entry) => money(ledgerOf(entry)?.net ?? null),
    "VAT (₫)": (entry) => money(ledgerOf(entry)?.vat ?? null),
    "Tiền mặt (₫)": (entry) => money(ledgerOf(entry)?.moneyByMethod[0] ?? null),
    "QR (₫)": (entry) => money(ledgerOf(entry)?.moneyByMethod[1] ?? null),
    "Công nợ voucher (₫)": (entry) => money(ledgerOf(entry)?.debt ?? null),
    "Thất thu (₫)": (entry) => money(ledgerOf(entry)?.lost ?? null),
    "Lý do thất thu": (entry) => {
      const row = ledgerOf(entry)
      return row && row.lost > 0 ? row.reason ?? "—" : "—"
    },
    "Mã voucher": (entry) => ledgerOf(entry)?.voucher?.code ?? "—",
    "Trạng thái chốt": (entry) => {
      const row = ledgerOf(entry)
      if (!row || !revenueState) return "—"
      const status = isPeriodClosed(revenueState, row.estate, row.revenueDay.slice(0, 7), revenueCutoff)
        ? "Đã chốt kỳ"
        : revenueState.closes[row.shiftId]
          ? "Đã chốt"
          : "Tạm tính"
      return <Badge tone={status === "Tạm tính" ? "amber" : "green"}>{status}</Badge>
    },
    "Chủ xe": ({ trip }) => trip.owner,
    "Số điện thoại": ({ trip }) => trip.phone,
  }
  const reset = () =>
    update({ ...clearAdvanced, ...clearTripLookup, ...clearBehaviorLookup, ...clearRevenueParams, ...revenueLookupReset, estate: null, site: null, q: null, drill: null, page: null })
  const exportRows = () =>
    exportFile(
      "TraCuuLuotXe",
      () => ({
        "Lượt xe": filtered.map((entry) => {
          const ledgerRow = ledgerOf(entry)
          return {
            ...tripExport(entry.trip, filters, settings, data.days, entry.night, end, true, ledgerRow),
            ...(revenueSelection && measure && ledgerRow ? { [drillColumn]: revenueSelection.valueFor(ledgerRow) } : {}),
            "Cảnh báo": alertLabels(entry.trip).join(", "),
            "Loại khách": tripGuest(entry.trip),
            "Sự kiện": eventCodes(entry.trip),
            "Nhóm thời gian lưu trú": durationLabel(entry.trip),
            "Sau khóa": entry.afterLock ? "Có" : "",
          }
        }),
        ...(changes.length
          ? {
              "Điều chỉnh sau khóa": adjustmentExport(
                changes.filter((change) =>
                  filtered.some(({ trip }) => trip.id === change.trip.id),
                ),
              ),
            }
          : {}),
      }),
      filtered.length,
    )
  return (
    <>
      {headingActions && createPortal(<>
        {revenueActions}
        {canExport(access) && <ExportButton onClick={exportRows} />}
      </>, headingActions)}
      <div className="panel">
        <div className="op-table-toolbar lookup-table-toolbar">
          <div className="lookup-result-summary">
            <span className="count-text" aria-live="polite">
              <strong>{fmt(filtered.length)}</strong> {drill?.metric === "nightly" ? "lượt qua đêm" : "lượt xe"}
            </span>
          </div>
          <div className="parking-inline">
            {revenueState && (
              <Button
                aria-pressed={showRevenueCols}
                onClick={() => setShowRevenueCols((value) => !value)}
              >
                <Banknote size={15} /> Cột doanh thu
              </Button>
            )}
            <Button aria-pressed={drill?.metric === "nightly"} onClick={() => update({
              ...clearTripLookup, ...clearBehaviorLookup, ...clearRevenueParams, tripMode: drill?.metric === "nightly" ? null : "nightly",
              night: null, adjustment: null, page: null,
            })}><Moon size={15} /> Lượt qua đêm</Button>
            <Button onClick={() => setShowHistory(true)}>
              <History size={15} /> Lịch sử cập nhật{historyChanges.length ? ` (${fmt(historyChanges.length)})` : ""}
            </Button>
            <Button onClick={() => setShowColumns(true)}>
              <SlidersHorizontal size={15} /> Tùy chỉnh cột
            </Button>
          </div>
        </div>
        {(revenueActive || showRevenueCols) && revenueState && (
          <div className="parking-banner revenue-list-total">
            {measure ? (
              <>
                <strong>Tổng {titleMeasure} đối chiếu:</strong>{" "}
                {money(tripMeasureSum + nonTripMeasureSum)}
                {nonTripRows.length > 0 && (
                  <>
                    {" "}({money(tripMeasureSum)} từ {fmt(filtered.length)} lượt xe + {money(nonTripMeasureSum)} từ {fmt(nonTripRows.length)} khoản thu ngoài lượt
                    {openNonTrip && (
                      <>
                        {" · "}
                        <TextLink
                          onClick={() =>
                            openNonTrip({
                              estate: tripLookupScope(params).estates.join("|") || null,
                              site: tripLookupScope(params).sites.join("|") || null,
                              vehicle: tripLookupScope(params).vehicles.length
                                ? tripBaseVehicles(tripLookupScope(params).vehicles).join("|")
                                : null,
                              start: filters.start,
                              end: filters.end,
                              amount: measure || null,
                            })
                          }
                        >
                          Xem Doanh thu tổng hợp
                        </TextLink>
                      </>
                    )}
                    )
                  </>
                )}
              </>
            ) : (
              <>
                <strong>Tổng doanh thu lượt xe đang xem:</strong>{" "}
                {`${money(tripSum.revenue)} doanh thu · ${money(tripSum.paid)} đã thu · ${money(tripSum.debt)} công nợ voucher · ${money(tripSum.lost)} thất thu`}
                {nonTripRows.length > 0 && openNonTrip && (
                  <>
                    {" · "}
                    <TextLink
                      onClick={() =>
                        openNonTrip({
                          estate: tripLookupScope(params).estates.join("|") || null,
                          site: tripLookupScope(params).sites.join("|") || null,
                          vehicle: tripLookupScope(params).vehicles.length
                            ? tripBaseVehicles(tripLookupScope(params).vehicles).join("|")
                            : null,
                          start: filters.start,
                          end: filters.end,
                        })
                      }
                    >
                      +{fmt(nonTripRows.length)} khoản thu ngoài lượt ({money(nonTripMeasureSum)})
                    </TextLink>
                  </>
                )}
              </>
            )}
          </div>
        )}
        {adjustmentOnly && (
          <div className="parking-inline parking-list-chips">
            <Badge tone="amber">Điều chỉnh sau khóa</Badge>
          </div>
        )}
        <p className="parking-history-note">
          {revenueActive
            ? `Đang đối soát theo Ngày doanh thu (${date(filters.start)} – ${date(filters.end)}). Bấm vào Biển số để xem ảnh làn và chi tiết doanh thu đầy đủ.`
            : `Trạng thái và thời gian đỗ tính đến hết ${displayTime(end - 1)}. Cột Ra hiển thị giờ ra đã ghi nhận, kể cả khi ra sau mốc tra cứu; “—” nghĩa là chưa ghi nhận giờ ra.`}
        </p>
        <ParkingTable
          rows={rowList}
          rowKey={({ trip, night }) => `${trip.id}/${night ?? ""}`}
          empty={
            filters.end < goLive ? (
              `Chưa có dữ liệu trước ngày ${date(goLive)}.`
            ) : (
              <NoMatches clear={reset} />
            )
          }
          columns={[
            { label: "STT", numeric: true, cell: (row) => row.index },
            ...shownColumns
              .filter((label) => tableColumns[label])
              .map((label): TableColumn<TripRow> => ({
                label: label === "Trạng thái" ? "Trạng thái tại mốc tra cứu" : label,
                numeric: label.endsWith("(₫)") || ["Phải thu", "Voucher", "Thực thu", "Số đêm"].includes(label),
                cell: tableColumns[label],
                ...(label === "Vào" ? { sort: {
                  direction: sort === "old" ? "ascending" : sort === "new" ? "descending" : undefined,
                  change: () => update({ sort: sort === "old" ? null : "old", page: null }),
                } } : label === "Biển số" ? { sort: {
                  direction: sort === "plate" ? "ascending" : sort === "plate-desc" ? "descending" : undefined,
                  change: () => update({ sort: sort === "plate" ? "plate-desc" : "plate", page: null }),
                } } : label === "Doanh thu (₫)" ? { sort: {
                  direction: sort === "amount" ? "descending" : undefined,
                  change: () => update({ sort: sort === "amount" ? null : "amount", page: null }),
                } } : {}),
              })),
            ...(revenueSelection && measure
              ? [
                  {
                    label: drillColumn,
                    numeric: true,
                    cell: (entry: TripRow) => {
                      const row = ledgerOf(entry)
                      return row ? money(revenueSelection.valueFor(row)) : "—"
                    },
                  },
                ]
              : []),
            ...(drill?.metric === "nightly"
              ? [
                  {
                    label: "Đêm",
                    cell: ({ night }: TripRow) => date(night ?? ""),
                  },
                ]
              : []),
            ...(!shownColumns.includes("Biển số")
              ? [
                  {
                    label: "Chi tiết",
                    cell: ({ trip }: TripRow) => (
                      <TextLink onClick={() => openTrip(trip.id)}>
                        Xem lượt
                      </TextLink>
                    ),
                  },
                ]
              : []),
          ]}
        />
        <ParkingPagination
          count={filtered.length}
          page={page}
          size={size}
          change={(next) => update({ page: String(next) })}
          changeSize={(next) => update({ size: String(next), page: null })}
        />
      </div>
      {showHistory && <Overlay title="Lịch sử cập nhật sau khi chốt" wide
        subtitle="Các bổ sung hoặc sửa thông tin lượt xe sau khi kỳ báo cáo đã khóa. Số liệu đã chốt được giữ nguyên."
        onClose={() => setShowHistory(false)} footer={<>
          {canExport(access) && <ExportButton onClick={() => exportFile("LichSuCapNhatLuotXe",
            () => ({ "Lịch sử cập nhật": adjustmentExport(historyChanges) }), historyChanges.length)} />}
          <Button onClick={() => setShowHistory(false)}>Đóng</Button>
        </>}>
        <p className="parking-history-note">Theo địa điểm, phương tiện, bộ lọc và ngày phát sinh lượt xe đang chọn.</p>
        <ParkingTable rows={historyChanges} rowKey={(row) => `${row.trip.id}/${row.day}/${row.at}/${row.title}`}
          empty="Không có cập nhật sau chốt phù hợp với bộ lọc."
          columns={[
            { label: "Lượt xe", cell: ({ trip }) => <TextLink onClick={() => { setShowHistory(false); openTrip(trip.id) }}>{tripLabel(trip)}</TextLink> },
            { label: "Ngày phát sinh lượt xe", cell: (row) => date(row.day) },
            { label: "Thời điểm cập nhật", cell: (row) => displayTime(row.at) },
            { label: "Người cập nhật", cell: (row) => row.actor },
            { label: "Nội dung", cell: (row) => row.title },
          ]} />
      </Overlay>}
      {showColumns && (
        <ColumnSettingsDrawer
          key={actor}
          columns={tripColumnNames}
          selected={shownColumns}
          defaults={showRevenueCols ? activeRevenuePreset : defaultColumns}
          onClose={() => setShowColumns(false)}
          onSave={(selection) => {
            setSavedColumns(selection)
            setShowRevenueCols(false)
            try { localStorage.setItem(`${columnsKey}:${actor}`, JSON.stringify(selection)) } catch {}
            setShowColumns(false)
          }}
        />
      )}
    </>
  )
}

type AlertRow = {
  id: string
  trip?: Trip
  site: string
  day?: string
  design?: number
  peak?: number
  hours?: number
}
export function ParkingAlerts({
  data,
  settings,
  filters,
  params,
  update,
  access,
  exportFile,
  openTrip,
  showFlow,
  drill,
}: TripProps & {
  showFlow: (site: string, day: string) => void
  drill?: (drill: TripDrill) => void
}) {
  const q = params.get("q")?.slice(0, 100) ?? ""
  const tab = Math.min(
    3,
    Math.max(0, Math.floor(Number(params.get("tab")) || 0)),
  )
  const end = dayStart(filters.end) + dayMinutes
  const options = useMemo<AlertRow[][]>(() => {
    const over = data.total.exceeded
      .filter(
        (row) =>
          !q ||
          data.bySite
            .find((site) => site.id === row.site)
            ?.trips.some(
              (trip) =>
                searchTrips(trip, q, 3) &&
                touches(
                  trip,
                  dayStart(row.day),
                  dayStart(row.day) + dayMinutes,
                ),
            ),
      )
      .map((row) => ({
        id: `${row.site}/${row.day}`,
        site: row.site,
        day: row.day,
        design: row.capacity?.design,
        peak: row.peak.closing,
        hours: row.exceeded,
      }))
      .sort((a, b) => b.day.localeCompare(a.day))
    const trips = data.periodTrips
      .filter((trip) => searchTrips(trip, q, 3))
      .map((trip) => ({
        trip,
        flags: tripAlerts(trip, filters, settings),
      }))
    const rows = (index: number, sort: (a: Trip, b: Trip) => number) =>
      trips
        .filter(({ flags }) => flags.includes(alertTabs[index]))
        .map(({ trip }) => ({ id: trip.id, site: trip.site, trip }))
        .sort((a, b) => sort(a.trip, b.trip))
    return [
      over,
      rows(1, (a, b) => a.entered - b.entered),
      rows(2, (a, b) => deficit(b) - deficit(a)),
      rows(3, (a, b) => b.issue!.at - a.issue!.at),
    ]
  }, [data, filters, settings, q])
  const rows = options[tab]
  const size = pageSize(params.get("size")),
    page = pageNumber(params.get("page"), rows.length, size)
  const columns: TableColumn<AlertRow>[][] = [
    [
      {
        label: "Ngày",
        cell: (row) => (
          <TextLink onClick={() => showFlow(row.site, row.day!)}>
            {date(row.day!)}
          </TextLink>
        ),
      },
      { label: "Bãi xe", cell: (row) => siteById(row.site)?.label },
      { label: "Loại xe", cell: () => filters.vehicle },
      {
        label: "Chỗ quy hoạch",
        numeric: true,
        cell: (row) => fmt(row.design!),
      },
      {
        label: "Tồn cao nhất",
        numeric: true,
        cell: (row) => {
          const peak = data.bySite
            .find((site) => site.id === row.site)
            ?.daily.find((day) => day.day === row.day)?.peak
          return peak ? (
            <TextLink
              onClick={() =>
                drill
                  ? drill({
                      metric: "closing",
                      label: alertTabs[0],
                      start: peak.start,
                      end: peak.end,
                      sites: [row.site],
                    })
                  : showFlow(row.site, row.day!)
              }
            >
              ▲ {fmt(row.peak!)}
            </TextLink>
          ) : (
            "—"
          )
        },
      },
      {
        label: "Số xe vượt",
        numeric: true,
        cell: (row) => fmt(row.peak! - row.design!),
      },
      {
        label: "Số khung vượt",
        numeric: true,
        cell: (row) => (
          <TextLink onClick={() => showFlow(row.site, row.day!)}>
            {fmt(row.hours!)}
          </TextLink>
        ),
      },
    ],
    [
      {
        label: "Biển số",
        cell: ({ trip }) => (
          <TextLink onClick={() => openTrip(trip!.id)}>
            {tripLabel(trip!)}
          </TextLink>
        ),
      },
      { label: "Bãi xe", cell: (row) => siteById(row.site)?.label },
      { label: "Loại xe", cell: ({ trip }) => trip!.vehicle },
      { label: "Nhóm khách", cell: ({ trip }) => trip!.group },
      { label: "Vào lúc", cell: ({ trip }) => displayTime(trip!.entered) },
      {
        label: "Đã đỗ (giờ)",
        numeric: true,
        cell: ({ trip }) => numberText(durationHours(trip!, end), 2),
      },
    ],
    [
      {
        label: "Biển số",
        cell: ({ trip }) => (
          <TextLink onClick={() => openTrip(trip!.id)}>
            {tripLabel(trip!)}
          </TextLink>
        ),
      },
      { label: "Bãi xe", cell: (row) => siteById(row.site)?.label },
      { label: "Ra lúc", cell: ({ trip }) => displayTime(trip!.exited) },
      { label: "Làn ra", cell: ({ trip }) => trip!.laneOut },
      {
        label: "Phải thu",
        numeric: true,
        cell: ({ trip }) => money(trip!.due! - trip!.voucher),
      },
      {
        label: "Thực thu",
        numeric: true,
        cell: ({ trip }) => money(trip!.paid),
      },
      {
        label: "Thiếu",
        numeric: true,
        cell: ({ trip }) => money(deficit(trip!)),
      },
    ],
    [
      { label: "Thời điểm", cell: ({ trip }) => displayTime(trip!.issue!.at) },
      { label: "Bãi xe", cell: (row) => siteById(row.site)?.label },
      { label: "Làn", cell: ({ trip }) => trip!.issue!.lane },
      {
        label: "Biển số / mã thẻ / vé",
        cell: ({ trip }) => (
          <TextLink onClick={() => openTrip(trip!.id)}>
            {trip!.plate || trip!.ticket}
          </TextLink>
        ),
      },
      {
        label: "Loại bất thường",
        cell: ({ trip }) => <Badge tone="amber">{trip!.issue!.kind}</Badge>,
      },
      { label: "Diễn giải", cell: ({ trip }) => trip!.issue!.note },
    ],
  ]
  const exportRows = () =>
    exportFile(
      "CanhBaoXeRaVao",
      () => {
        const sheets: Record<string, ExportRow[]> = Object.fromEntries(
          options.map((items, index) => [
            alertTabs[index],
            items.map((row) => {
              const trip = row.trip
              if (!trip)
                return {
                  Ngày: excelDate(dayStart(row.day!)),
                  "Bãi xe": siteById(row.site)?.label,
                  "Loại xe": filters.vehicle,
                  "Chỗ quy hoạch": row.design,
                  "Tồn cao nhất": row.peak,
                  "Số xe vượt": row.peak! - row.design!,
                  "Số khung vượt": row.hours,
                }
              const common = {
                "Biển số": trip.plate,
                "Bãi xe": siteById(row.site)?.label,
                "Mã lượt": trip.id,
              }
              if (index === 1)
                return {
                  ...common,
                  "Loại xe": trip.vehicle,
                  "Nhóm khách": trip.group,
                  "Vào lúc": excelDate(trip.entered),
                  "Đã đỗ (giờ)": durationHours(trip, end),
                }
              if (index === 2)
                return {
                  ...common,
                  "Ra lúc": excelDate(trip.exited),
                  "Làn ra": trip.laneOut,
                  "Phải thu": trip.due! - trip.voucher,
                  "Thực thu": trip.paid,
                  Thiếu: deficit(trip),
                }
              return {
                ...common,
                "Thời điểm": excelDate(trip.issue!.at),
                Làn: trip.issue!.lane,
                "Mã thẻ / vé": trip.ticket,
                "Loại bất thường": trip.issue!.kind,
                "Diễn giải": trip.issue!.note,
              }
            }),
          ]),
        )
        sheets["Tổng hợp"] = [
          {
            "Tổng số lượt có cảnh báo": new Set(
              options
                .slice(1)
                .flat()
                .map((row) => row.id),
            ).size,
          },
        ]
        return sheets
      },
      options.reduce((count, items) => count + items.length, 0),
    )
  return (
    <div className="panel">
      <div className="parking-toolbar">
        <ParkingSearch
          value={q}
          change={(value) => update({ q: value, page: null })}
          placeholder={tripSearchPlaceholder}
          minLength={3}
        />
        {canExport(access) && <ExportButton onClick={exportRows} />}
      </div>
      <div className="parking-tabs" role="tablist">
        {alertTabs.map((label, index) => (
          <Button
            variant="ghost"
            role="tab"
            aria-selected={tab === index}
            onClick={() => update({ tab: String(index), page: null })}
            key={label}
          >
            {label}{" "}
            <span className="tab-counter">{fmt(options[index].length)}</span>
          </Button>
        ))}
      </div>
      <ParkingTable
        rows={rows.slice((page - 1) * size, page * size)}
        rowKey={(row) => row.id}
        columns={columns[tab]}
        empty={
          q ? (
            <NoMatches clear={() => update({ q: null })} />
          ) : filters.end < goLive ? (
            `Chưa có dữ liệu trước ngày ${date(goLive)}.`
          ) : (
            "Chưa có cảnh báo trong kỳ"
          )
        }
      />
      <ParkingPagination
        count={rows.length}
        page={page}
        size={size}
        change={(next) => update({ page: String(next) })}
        changeSize={(next) => update({ size: String(next), page: null })}
      />
    </div>
  )
}

export function ParkingTripDetail({
  trip,
  settings,
  filters,
  cutoff,
  changes,
  back,
  exportFile,
  access,
  revenueActions,
  ledgerRow,
  revenueState,
}: {
  trip: Trip
  settings: ParkingSettings
  filters: ParkingFilters
  cutoff: string
  changes: Adjustment[]
  back: () => void
  exportFile: ExportParking
  access: ParkingAccess
  revenueActions?: React.ReactNode
  ledgerRow?: LedgerRow
  revenueState?: RevenueState
}) {
  const end = dayStart(filters.end) + dayMinutes
  const closed = trip.exited != null
  const days = daysIn(dayAt(trip.entered), filters.end)
  const flags = tripAlerts(trip, filters, settings).map(tripAlertLabel)
  const actions = [
    ...(trip.actions ?? []),
    ...changes
      .filter(
        (change) => !trip.actions?.some((action) => action.at === change.at),
      )
      .map((change) => ({
        at: change.at,
        actor: change.actor,
        title: change.title,
        reason: `Ngày bị ảnh hưởng ${date(change.day)}`,
        afterLock: true,
      })),
  ].sort((a, b) => b.at - a.at)
  const vinfastDiscount = ledgerRow
    ? ledgerRow.discounts.filter((item) => item.code === "CS-01").reduce((sum, item) => sum + item.amount, 0)
    : 0
  const otherDiscount = ledgerRow ? Math.max(0, ledgerRow.reduction - vinfastDiscount) : 0
  const lostCardFee = ledgerRow && ledgerRow.source === "MT" ? ledgerRow.gross : 0
  const parkingFee = ledgerRow ? (ledgerRow.source === "MT" ? 0 : ledgerRow.gross) : trip.due
  const paymentMethodsLabel = (() => {
    if (ledgerRow) {
      const paidMethods: string[] = [...new Set(ledgerRow.payments.filter((p) => p.status === "Thành công").map((p) => p.method))]
      if (ledgerRow.voucher) paidMethods.push("Voucher")
      if (paidMethods.length) return paidMethods.join(" + ")
      if (ledgerRow.source === "FREE" || ledgerRow.source === "SUB" || ledgerRow.revenue === 0) return "Miễn phí / Thuê bao"
      return "Chưa thu"
    }
    return trip.supplementalExit?.method ?? (closed ? "—" : "Chưa thanh toán")
  })()
  const closeStatusLabel = ledgerRow
    ? `${date(ledgerRow.revenueDay)} · ${ledgerRow.shiftName} · ${
        revenueState
          ? isPeriodClosed(revenueState, ledgerRow.estate, ledgerRow.revenueDay.slice(0, 7))
            ? "Đã chốt kỳ"
            : revenueState.closes[ledgerRow.shiftId]
              ? "Đã chốt ca"
              : "Tạm tính"
          : "Tạm tính"
      }`
    : isLocked(dayAt(trip.entered))
      ? "Đã khóa ngày vào"
      : "Chưa khóa"
  return (
    <>
      <ParkingHeading
        title={`Chi tiết lượt xe · ${tripLabel(trip)}`}
        group="Quản lý chỗ đỗ / Tra cứu lượt xe"
        cutoff={cutoff}
        actions={
          <>
            <Button onClick={back}>
              <ArrowLeft size={15} /> Quay lại
            </Button>
            {revenueActions}
            {canExport(access) && (
              <ExportButton
                onClick={() =>
                  exportFile(
                    "ChiTietLuotXe",
                    () => ({
                      "Lượt xe": [tripExport(trip, filters, settings, days, undefined, end, true, ledgerRow)],
                      "Điều chỉnh sau khóa": adjustmentExport(changes),
                    }),
                    1,
                  )
                }
              />
            )}
          </>
        }
      />
      {(flags.length > 0 || changes.length > 0) && (
        <div className="parking-banner warning">
          <TriangleAlert size={17} />
          {[
            ...flags,
            ...(changes.length ? ["Có điều chỉnh sau khóa"] : []),
          ].join(" · ")}
        </div>
      )}
      <div className="trip-photo-strip" aria-label="Ảnh phương tiện và khuôn mặt vào ra">
        {[
          { label: "Ảnh phương tiện chiều vào", src: trip.photoIn, empty: "Không có ảnh" },
          { label: "Ảnh khuôn mặt chiều vào", src: undefined, empty: "Không có ảnh" },
          { label: "Ảnh phương tiện chiều ra", src: closed ? trip.photoOut : undefined, empty: closed ? "Không có ảnh" : "Chưa ghi nhận giờ ra" },
          { label: "Ảnh khuôn mặt chiều ra", src: undefined, empty: "Không có ảnh" },
        ].map((item) => (
          <div className="trip-photo-card" key={item.label}>
            <strong>{item.label}</strong>
            <div className="trip-photo-frame">
              {item.src ? (
                <img src={item.src} alt={item.label} />
              ) : (
                <>
                  <Camera size={18} />
                  <span>{item.empty}</span>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <section className="trip-info-card">
        <Heading>Thông tin chung</Heading>
        <dl className="trip-info-grid">
          {[
            ["Mã lượt gửi", trip.id],
            ["Mã thẻ / vé", trip.ticket || "—"],
            ["Biển số", trip.plate || "—"],
            ["Loại xe", tripVehicleDisplay(trip)],
            ["Dịch vụ", trip.serviceName || `${trip.group} - ${trip.vehicle}${trip.policy ? ` (${trip.policy})` : ""}`],
            ["Chế độ kiểm soát", trip.credentialRuleName || "—"],
            ["Mã khách hàng vào", trip.checkinCustomerCode || "—"],
            ["Chủ sở hữu", trip.owner || "—"],
            ["SĐT", trip.phone || "—"],
            ["Bãi xe", siteById(trip.site)?.name ?? "—"],
            ["Làn vào", trip.laneIn || "—"],
            ["Thời gian vào", displayTime(trip.entered)],
            ["Làn ra", closed ? trip.laneOut || "—" : "—"],
            ["Thời gian ra", closed ? displayTime(trip.exited) : "—"],
            ["Chế độ mở (Vào / Ra)", `${tripOpenModeLabels[trip.openModeIn ?? "AUTO"]} / ${closed ? tripOpenModeLabels[trip.openModeOut ?? "AUTO"] : "—"}`],
            ["Trạng thái tại mốc tra cứu", `${statusAt(trip, end)}${trip.exited != null && trip.exited >= end ? " (xe đã ra sau mốc tra cứu)" : ""}`],
            ["Danh sách đen", tripIsBlacklisted(trip) ? "Có" : "Không"],
            ["Công ty PnL", estateLabel(trip)],
            ["Khu đô thị (metadata)", siteById(trip.site)?.urbanArea || "—"],
            ["Thời gian đỗ", `${numberText(durationHours(trip, end), 2)} giờ (${nightsFor(trip, days).length} đêm)`],
            ["Nguồn vào / ra", `${trip.sourceIn} / ${closed ? trip.sourceOut : "—"}`],
            ...(trip.cameraIn || trip.cameraOut
              ? [["Biển camera đọc (Vào / Ra)", `${trip.cameraIn || "—"} / ${closed ? trip.cameraOut || "—" : "—"}`]]
              : []),
            ...(closed && trip.supplementalExit
              ? [["Số biên bản bổ sung", trip.supplementalExit.reference]]
              : []),
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="trip-revenue-card">
        <Heading>Thông tin doanh thu</Heading>
        <dl className="trip-info-grid">
          {[
            ["Phí gửi xe (Giá niêm yết)", `${money(parkingFee)}${closed || parkingFee === null ? "" : " (tạm tính)"}`],
            ["Phí mất thẻ", money(lostCardFee)],
            ["Giảm giá", money(otherDiscount)],
            ["Giảm giá VinFast", money(vinfastDiscount)],
            ["Tiền phải trả (Doanh thu)", money(ledgerRow?.revenue ?? trip.due)],
            ["Chưa VAT", money(ledgerRow?.net ?? null)],
            ["VAT", money(ledgerRow?.vat ?? null)],
            ["Tiền mặt", money(ledgerRow ? ledgerRow.moneyByMethod[0] ?? 0 : 0)],
            ["QR", money(ledgerRow ? ledgerRow.moneyByMethod[1] ?? 0 : 0)],
            ["Ví / VinClub", money(ledgerRow ? (ledgerRow.moneyByMethod[2] ?? 0) + (ledgerRow.moneyByMethod[3] ?? 0) : 0)],
            ["Tiền thực nhận (Đã thu)", money(ledgerRow?.collected ?? (closed ? trip.paid : null))],
            ["Tiền thừa (Thu thừa)", money(ledgerRow?.excess ?? 0)],
            [
              "Voucher",
              ledgerRow?.voucher
                ? `${ledgerRow.voucher.code} (${money(ledgerRow.debt)})`
                : trip.voucher > 0
                  ? money(trip.voucher)
                  : "Không",
            ],
            [
              "Thất thu",
              ledgerRow
                ? `${money(ledgerRow.lost)}${ledgerRow.lost > 0 && ledgerRow.reason ? ` · ${ledgerRow.reason}` : ""}`
                : "0 đ",
            ],
            ["Hình thức thanh toán", paymentMethodsLabel],
            ["Nguồn thu · Trạng thái chốt", `${ledgerRow ? `${sources[ledgerRow.source]} · ` : ""}${closeStatusLabel}`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
        {ledgerRow?.description && (
          <p className="parking-history-note">Diễn giải: {ledgerRow.description}</p>
        )}
        {ledgerRow && ledgerRow.discounts.length > 0 && (
          <div className="trip-revenue-sub">
            <Heading level={3}>Chính sách miễn / giảm</Heading>
            <ParkingTable
              rows={ledgerRow.discounts.map((row, index) => ({ ...row, key: `${row.code}/${index}` }))}
              rowKey={(row) => row.key}
              empty="Không áp dụng"
              columns={[
                {
                  label: "Chính sách",
                  cell: (row) => revenueState?.policies.find((policy) => policy.code === row.code)?.name ?? row.code,
                },
                { label: "Giá trị (₫)", numeric: true, cell: (row) => fmt(row.amount) },
                { label: "Cần kiểm tra", cell: (row) => (row.review ? "Có" : "—") },
              ]}
            />
          </div>
        )}
        {ledgerRow && (ledgerRow.payments.length > 0 || ledgerRow.voucher) && (
          <div className="trip-revenue-sub">
            <Heading level={3}>Giao dịch thu tiền và voucher</Heading>
            <ParkingTable
              rows={[
                ...ledgerRow.payments.map((row) => ({
                  id: row.id,
                  at: row.at,
                  method: row.method,
                  amount: row.amount,
                  status: row.status,
                  original: row.original ?? "—",
                })),
                ...(ledgerRow.voucher
                  ? [
                      {
                        id: ledgerRow.voucher.code,
                        at: ledgerRow.at,
                        method: "Voucher",
                        amount: ledgerRow.debt,
                        status:
                          ledgerRow.voucher.recipient?.name ??
                          (revenueState ? revenueUnits(revenueState).find((row) => row.id === ledgerRow.voucher?.unit)?.name : undefined) ??
                          "Công nợ",
                        original: "—",
                      },
                    ]
                  : []),
              ]}
              rowKey={(row) => row.id}
              empty="Chưa có giao dịch thu tiền"
              columns={[
                { label: "Mã giao dịch", cell: (row) => row.id },
                { label: "Thời điểm", cell: (row) => displayTime(row.at) },
                { label: "Phương thức", cell: (row) => row.method },
                { label: "Số tiền (₫)", numeric: true, cell: (row) => fmt(row.amount) },
                { label: "Trạng thái / đơn vị", cell: (row) => row.status },
                { label: "Giao dịch gốc", cell: (row) => row.original },
              ]}
            />
          </div>
        )}
        {ledgerRow && revenueState && revenueState.changes.some((row) => row.reference === ledgerRow.id) && (
          <div className="trip-revenue-sub">
            <Heading level={3}>Điều chỉnh sau chốt</Heading>
            <ParkingTable
              rows={revenueState.changes.filter((row) => row.reference === ledgerRow.id)}
              rowKey={(row) => row.id}
              empty="Không có điều chỉnh sau chốt"
              columns={[
                { label: "Ngày ghi nhận", cell: (row) => date(row.recorded) },
                { label: "Ngày gốc", cell: (row) => date(row.origin) },
                { label: "Người thực hiện", cell: (row) => row.actor },
                { label: "Lý do", cell: (row) => row.reason },
                { label: "Chênh lệch doanh thu (₫)", numeric: true, cell: (row) => fmt(Number(changeRow(row)["Chênh lệch doanh thu (₫)"] ?? 0)) },
              ]}
            />
          </div>
        )}
      </section>
      <section className="panel parking-detail-panel">
        <Heading>Lịch sử thao tác</Heading>
        <ParkingTable
          rows={actions}
          rowKey={(row) => `${row.at}/${row.title}`}
          empty="Chưa có thao tác bổ sung hoặc điều chỉnh"
          columns={[
            { label: "Thời điểm", cell: (row) => displayTime(row.at) },
            { label: "Người thực hiện", cell: (row) => row.actor },
            {
              label: "Thao tác",
              cell: (row) => (
                <>
                  {row.title}{" "}
                  {row.afterLock && <Badge tone="amber">Sau khóa</Badge>}
                </>
              ),
            },
            { label: "Lý do", cell: (row) => row.reason },
          ]}
        />
      </section>
    </>
  )
}
