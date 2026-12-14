import type { VPActiveFilterChip } from "./FilterUI"
import type { InfraState, LaneRecord, ParkingLotRecord } from "./infra-model"
import { normalizeSearch } from "./infra-model"
import type { OperationState } from "./operations-model"
import { shiftDay, vnToday } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { directoryOf } from "./subscription-model"
import type { ManagedService } from "./subscription-model"

export const vehicleHistoryScreen = "vehicle-histories" as const
export type VehicleHistoryScreen = typeof vehicleHistoryScreen

export const isVehicleHistoryScreen = (
  value: string | null,
): value is VehicleHistoryScreen => value === vehicleHistoryScreen

export const vehicleHistoryMenu = {
  id: vehicleHistoryScreen,
  group: "Báo cáo",
  title: "Lịch sử vào ra",
} as const

// ── Enums & Vietnamese Labels (aligned with vparking-cms-frontend-develop) ──

export const VEHICLE_HISTORY_STATE_VALUES = [
  "PARKED",
  "EXITED",
  "MISSED_CHECKOUT",
] as const
export type VehicleHistoryState = (typeof VEHICLE_HISTORY_STATE_VALUES)[number]

export const vehicleHistoryStateLabels: Record<VehicleHistoryState, string> = {
  PARKED: "Đang trong bãi",
  EXITED: "Đã ra",
  MISSED_CHECKOUT: "Đóng tự động (không ghi nhận ra)",
}

export const vehicleHistoryStateBadgeTone: Record<
  VehicleHistoryState,
  "green" | "neutral" | "amber"
> = {
  PARKED: "green",
  EXITED: "neutral",
  MISSED_CHECKOUT: "amber",
}

export const VEHICLE_HISTORY_OPEN_MODE_VALUES = ["AUTO", "MANUAL"] as const
export type VehicleHistoryOpenMode =
  (typeof VEHICLE_HISTORY_OPEN_MODE_VALUES)[number]

export const vehicleHistoryOpenModeLabels: Record<
  VehicleHistoryOpenMode,
  string
> = {
  AUTO: "Tự động",
  MANUAL: "Thủ công",
}

export const VEHICLE_HISTORY_PAYMENT_TYPE_VALUES = [
  "CASH",
  "BANK",
  "WALLET",
  "SUBSCRIBER",
  "MANUAL_VOUCHER",
] as const
export type VehicleHistoryPaymentType =
  (typeof VEHICLE_HISTORY_PAYMENT_TYPE_VALUES)[number]

export const vehicleHistoryPaymentTypeLabels: Record<
  VehicleHistoryPaymentType,
  string
> = {
  CASH: "Tiền mặt",
  BANK: "Chuyển khoản",
  WALLET: "Ví",
  SUBSCRIBER: "Thuê bao",
  MANUAL_VOUCHER: "Vé âm",
}

export const VEHICLE_HISTORY_TIME_BY_VALUES = ["IN", "OUT"] as const
export type VehicleHistoryTimeBy = (typeof VEHICLE_HISTORY_TIME_BY_VALUES)[number]

export const vehicleHistoryTimeByLabels: Record<VehicleHistoryTimeBy, string> =
  {
    IN: "Giờ vào",
    OUT: "Giờ ra",
  }

export const VEHICLE_HISTORY_SERVICE_CATEGORIES = [
  "SUBSCRIBER",
  "HAUNT",
] as const
export type VehicleHistoryServiceCategory =
  (typeof VEHICLE_HISTORY_SERVICE_CATEGORIES)[number]

export const vehicleHistoryServiceCategoryLabels: Record<
  VehicleHistoryServiceCategory,
  string
> = {
  SUBSCRIBER: "Thuê bao",
  HAUNT: "Vãng lai",
}

export const VEHICLE_HISTORY_VEHICLE_TYPES = [
  "CAR",
  "ELECTRIC_CAR",
  "MOTORBIKE",
  "ELECTRIC_MOTORBIKE",
  "BICYCLE",
  "ELECTRIC_BICYCLE",
  "MIXED",
  "NO_PLATE",
  "OTHER",
] as const
export type VehicleHistoryVehicleType =
  (typeof VEHICLE_HISTORY_VEHICLE_TYPES)[number]

export const vehicleHistoryVehicleTypeLabels: Record<
  VehicleHistoryVehicleType,
  string
> = {
  CAR: "Ô tô",
  ELECTRIC_CAR: "Ô tô điện",
  MOTORBIKE: "Xe máy",
  ELECTRIC_MOTORBIKE: "Xe máy điện",
  BICYCLE: "Xe đạp",
  ELECTRIC_BICYCLE: "Xe đạp điện",
  MIXED: "Hỗn hợp",
  NO_PLATE: "Không biển số",
  OTHER: "Khác",
}

export const VEHICLE_HISTORY_SORTABLE_FIELDS = [
  "checkInAt",
  "checkOutAt",
] as const
export type VehicleHistorySortableField =
  (typeof VEHICLE_HISTORY_SORTABLE_FIELDS)[number]

// ── Record & Column Models ──

export interface VehicleHistoryRecord {
  id: string
  cardNumber: string
  lpn: string
  lpnCameraIn: string
  lpnCameraOut: string
  serviceId?: string
  serviceName: string
  serviceCategory?: VehicleHistoryServiceCategory
  credentialRuleName: string
  checkinCustomerCode: string
  parkingLotId: string
  parkingLotName: string
  laneInId?: string
  laneInName: string
  laneOutId?: string
  laneOutName: string
  checkInAt: string | null
  checkOutAt: string | null
  openModeIn?: VehicleHistoryOpenMode
  openModeOut?: VehicleHistoryOpenMode
  state?: VehicleHistoryState
  vehicleType?: VehicleHistoryVehicleType
  parkDurationMs?: number
  description: string
  paymentType?: VehicleHistoryPaymentType
  useVoucher?: boolean
  parkingFee?: number
  promotionAmount?: number
  promotionVinfastAmount?: number
  reservationAmount?: number
  manualVoucherAmount?: number
  manualVoucherApplied?: number
  lostCardFee?: number
  amountDue?: number
  bankTransfer?: number
  walletAmount?: number
  cashAmount?: number
  checkInImageId?: string
  checkOutImageId?: string
  isBlacklisted?: boolean
}

export const VEHICLE_HISTORY_COLUMN_ORDER = [
  "cardNumber",
  "lpn",
  "vehicleType",
  "service",
  "serviceCategory",
  "credentialRule",
  "customerCode",
  "laneIn",
  "laneOut",
  "checkInAt",
  "checkOutAt",
  "parkDuration",
  "lpnCameraIn",
  "lpnCameraOut",
  "openModeIn",
  "openModeOut",
  "paymentType",
  "parkingFee",
  "promotionVinfast",
  "promotion",
  "reservationAmount",
  "manualVoucher",
  "manualVoucherAmount",
  "lostCardFee",
  "amountDue",
  "bankTransfer",
  "wallet",
  "cash",
  "blacklisted",
  "state",
  "description",
] as const

export type VehicleHistoryColumnKey =
  (typeof VEHICLE_HISTORY_COLUMN_ORDER)[number]

export const VEHICLE_HISTORY_COLUMNS: Record<VehicleHistoryColumnKey, string> = {
  cardNumber: "Mã thẻ",
  lpn: "Biển số",
  vehicleType: "Loại xe",
  service: "Dịch vụ",
  serviceCategory: "Kiểu dịch vụ",
  credentialRule: "Chế độ kiểm soát",
  customerCode: "Mã khách hàng vào",
  laneIn: "Làn vào",
  laneOut: "Làn ra",
  checkInAt: "Thời gian vào",
  checkOutAt: "Thời gian ra",
  parkDuration: "Thời gian gửi",
  lpnCameraIn: "Biển số chiều vào",
  lpnCameraOut: "Biển số chiều ra",
  openModeIn: "Chế độ mở chiều vào",
  openModeOut: "Chế độ mở chiều ra",
  paymentType: "Hình thức thanh toán",
  parkingFee: "Phí gửi xe",
  promotionVinfast: "Miễn phí lượt đầu",
  promotion: "Voucher",
  reservationAmount: "Trả trước đặt chỗ",
  manualVoucher: "Vé âm (trừ phí)",
  manualVoucherAmount: "Vé âm (mệnh giá)",
  lostCardFee: "Phí mất thẻ",
  amountDue: "Phải trả khi ra",
  bankTransfer: "Chuyển khoản",
  wallet: "Ví",
  cash: "Tiền mặt",
  blacklisted: "Danh sách đen",
  state: "Trạng thái",
  description: "Ghi chú",
}

export const DEFAULT_HIDDEN_VEHICLE_HISTORY_COLUMNS: ReadonlySet<VehicleHistoryColumnKey> =
  new Set<VehicleHistoryColumnKey>([
    "serviceCategory",
    "credentialRule",
    "customerCode",
    "laneIn",
    "laneOut",
    "lpnCameraIn",
    "lpnCameraOut",
    "openModeIn",
    "openModeOut",
    "paymentType",
    "parkingFee",
    "lostCardFee",
    "promotion",
    "reservationAmount",
    "manualVoucher",
    "manualVoucherAmount",
    "bankTransfer",
    "wallet",
    "cash",
    "blacklisted",
    "description",
  ])

export const DEFAULT_VISIBLE_VEHICLE_HISTORY_COLUMNS: VehicleHistoryColumnKey[] =
  VEHICLE_HISTORY_COLUMN_ORDER.filter(
    (key) => !DEFAULT_HIDDEN_VEHICLE_HISTORY_COLUMNS.has(key),
  )

export const VEHICLE_HISTORY_CURRENCY_COLUMNS: ReadonlySet<VehicleHistoryColumnKey> =
  new Set<VehicleHistoryColumnKey>([
    "parkingFee",
    "promotionVinfast",
    "promotion",
    "reservationAmount",
    "manualVoucher",
    "manualVoucherAmount",
    "lostCardFee",
    "amountDue",
    "bankTransfer",
    "wallet",
    "cash",
  ])

export const manualVoucherDisplayValue = (
  row: Pick<VehicleHistoryRecord, "parkingFee">,
  value: number | undefined,
): number | undefined => value ?? (row.parkingFee === undefined ? undefined : 0)

export const reservationDisplayValue = (
  row: Pick<VehicleHistoryRecord, "parkingFee" | "reservationAmount">,
): number | undefined =>
  row.reservationAmount ?? (row.parkingFee === undefined ? undefined : 0)

// ── Formatters (exact CMS parity) ──

const LPN_MAX_LENGTH = 20
const NO_PLATE_PREFIX = "KB_"
const PLATE_INPUT_CHARS = /^[A-Za-z0-9Đđ .-]+$/
const PLATE_SEPARATORS = /[ .-]/g
const VN_PROVINCE = "(?:00|1[124-9]|[2-9]\\d)"

type PlateKind = "car" | "motorbike"
const PLATE_PATTERN: Record<PlateKind, RegExp> = {
  car: new RegExp(`^(${VN_PROVINCE})([A-Z]{1,2})(\\d{4,5})$`),
  motorbike: new RegExp(`^(${VN_PROVINCE})([A-ZĐ]\\d|[A-ZĐ]{2}\\d??)(\\d{4,5})$`),
}
const GUESS_ORDER: readonly PlateKind[] = ["car", "motorbike"]

const PLATE_KIND_BY_VEHICLE_TYPE: Partial<
  Record<VehicleHistoryVehicleType, PlateKind>
> = {
  CAR: "car",
  ELECTRIC_CAR: "car",
  MOTORBIKE: "motorbike",
  ELECTRIC_MOTORBIKE: "motorbike",
}

const formatSerialNumber = (number: string) =>
  number.length === 5 ? `${number.slice(0, 3)}.${number.slice(3)}` : number

export function formatVehicleLpn(
  raw: string,
  vehicleType?: VehicleHistoryVehicleType,
): string {
  if (!raw) return ""
  if (
    raw.length > LPN_MAX_LENGTH ||
    raw.startsWith(NO_PLATE_PREFIX) ||
    !PLATE_INPUT_CHARS.test(raw)
  ) {
    return raw
  }
  const kind = vehicleType ? PLATE_KIND_BY_VEHICLE_TYPE[vehicleType] : undefined
  const compact = raw.replace(PLATE_SEPARATORS, "").toUpperCase()
  for (const candidate of kind ? [kind] : GUESS_ORDER) {
    const match = PLATE_PATTERN[candidate].exec(compact)
    if (match) {
      const [, province, series, number] = match
      return `${province}${series}-${formatSerialNumber(number)}`
    }
  }
  return raw
}

const SECOND_MS = 1000
const MINUTE_S = 60
const HOUR_S = 60 * MINUTE_S
const DAY_S = 24 * HOUR_S

export function formatParkDuration(durationMs: number | undefined): string {
  if (durationMs === undefined || durationMs < 0) return ""
  const totalSeconds = Math.floor(durationMs / SECOND_MS)
  const days = Math.floor(totalSeconds / DAY_S)
  const hours = Math.floor((totalSeconds % DAY_S) / HOUR_S)
  const minutes = Math.floor((totalSeconds % HOUR_S) / MINUTE_S)
  const seconds = totalSeconds % MINUTE_S
  return [
    days > 0 ? `${days} ngày` : null,
    hours > 0 ? `${hours} giờ` : null,
    minutes > 0 ? `${minutes} phút` : null,
    seconds > 0 || totalSeconds === 0 ? `${seconds} giây` : null,
  ]
    .filter(Boolean)
    .join(" ")
}

const NUMBER_FORMAT = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 0,
})
const CURRENCY_SUFFIX = "\u00A0₫"

export function formatVnd(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return ""
  return `${NUMBER_FORMAT.format(value)}${CURRENCY_SUFFIX}`
}

const VN_OFFSET_MS = 7 * 3600_000

export function formatHistoryDateTime(value: string | null | undefined): string {
  if (!value) return "—"
  const ms = Date.parse(value)
  if (!Number.isFinite(ms)) return "—"
  const vn = new Date(ms + VN_OFFSET_MS)
  const dd = String(vn.getUTCDate()).padStart(2, "0")
  const mm = String(vn.getUTCMonth() + 1).padStart(2, "0")
  const yyyy = vn.getUTCFullYear()
  const hh = String(vn.getUTCHours()).padStart(2, "0")
  const min = String(vn.getUTCMinutes()).padStart(2, "0")
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`
}

export function formatYesNo(value: boolean | undefined): string {
  if (value === undefined) return ""
  return value ? "Có" : "Không"
}

const LOCAL_DATETIME_PARAM_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const LOCAL_DATE_PARAM_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function parseVnPeriodParamMs(
  value: string | undefined,
  edge: "from" | "to",
): number | undefined {
  if (!value) return undefined
  if (LOCAL_DATETIME_PARAM_PATTERN.test(value)) {
    const ms = Date.parse(
      `${value}:${edge === "to" ? "59.999" : "00.000"}+07:00`,
    )
    if (!Number.isFinite(ms)) return undefined
    const check = new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 16)
    return check === value ? ms : undefined
  }
  if (LOCAL_DATE_PARAM_PATTERN.test(value)) {
    const time = edge === "to" ? "23:59:59.999" : "00:00:00.000"
    const ms = Date.parse(`${value}T${time}+07:00`)
    if (!Number.isFinite(ms)) return undefined
    const check = new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10)
    return check === value ? ms : undefined
  }
  return undefined
}

function formatPeriodParamDisplay(
  value: string | undefined,
  edge: "from" | "to",
): string | undefined {
  const ms = parseVnPeriodParamMs(value, edge)
  return ms === undefined
    ? undefined
    : formatHistoryDateTime(new Date(ms).toISOString())
}

export function formatPeriodLabel(
  fromDate?: string,
  toDate?: string,
): string | undefined {
  const from = formatPeriodParamDisplay(fromDate, "from")
  const to = formatPeriodParamDisplay(toDate, "to")
  if (from && to) return `${from} – ${to}`
  if (from) return `Từ ${from}`
  if (to) return `Đến ${to}`
  return undefined
}

export function normalizePeriodParamInput(
  value: string | undefined,
  edge: "from" | "to",
): string {
  if (!value) return ""
  if (LOCAL_DATETIME_PARAM_PATTERN.test(value)) {
    return parseVnPeriodParamMs(value, edge) === undefined ? "" : value
  }
  if (LOCAL_DATE_PARAM_PATTERN.test(value)) {
    return parseVnPeriodParamMs(value, edge) === undefined
      ? ""
      : `${value}T${edge === "to" ? "23:59" : "00:00"}`
  }
  return ""
}

// ── Filters, URL Params, Chips & Sorting ──

export type VehicleHistoryBooleanFilter = "" | "true" | "false"

export interface VehicleHistoryFilterValues {
  parkingLotId: string
  keyword: string
  laneInId: string
  laneOutId: string
  timeBy: "" | VehicleHistoryTimeBy
  fromDate: string
  toDate: string
  parkedOnly: VehicleHistoryBooleanFilter
  state: "" | VehicleHistoryState
  vehicleType: "" | VehicleHistoryVehicleType
  openModeIn: "" | VehicleHistoryOpenMode
  openModeOut: "" | VehicleHistoryOpenMode
  serviceId: string
  isBlacklisted: VehicleHistoryBooleanFilter
}

export interface VehicleHistoryFilterDraft extends VehicleHistoryFilterValues {
  companyId: string
}

export interface VehicleHistorySort {
  field: VehicleHistorySortableField
  dir: "asc" | "desc"
}

export const emptyVehicleHistoryFilters = (
  parkingLotId = "",
): VehicleHistoryFilterValues => ({
  parkingLotId,
  keyword: "",
  laneInId: "",
  laneOutId: "",
  timeBy: "",
  fromDate: "",
  toDate: "",
  parkedOnly: "",
  state: "",
  vehicleType: "",
  openModeIn: "",
  openModeOut: "",
  serviceId: "",
  isBlacklisted: "",
})

export function readVehicleHistoryParams(
  params: URLSearchParams,
): {
  filters: VehicleHistoryFilterValues
  sort: VehicleHistorySort
  page: number
  pageSize: number
  historyId: string
} {
  const rawTimeBy = params.get("timeBy")
  const rawState = params.get("state")
  const rawVehicleType = params.get("vehicleType")
  const rawOpenModeIn = params.get("openModeIn")
  const rawOpenModeOut = params.get("openModeOut")
  const rawParkedOnly = params.get("parkedOnly")
  const rawBlacklisted = params.get("isBlacklisted")
  const rawSort = params.get("sort") ?? ""
  const [rawField, rawDir] = rawSort.split(",")
  const field: VehicleHistorySortableField =
    VEHICLE_HISTORY_SORTABLE_FIELDS.includes(
      rawField as VehicleHistorySortableField,
    )
      ? (rawField as VehicleHistorySortableField)
      : "checkInAt"
  const dir: "asc" | "desc" = rawDir === "asc" ? "asc" : "desc"
  const parsedPage = Number(params.get("page"))
  const parsedPageSize = Number(params.get("pageSize"))
  return {
    filters: {
      parkingLotId: params.get("parkingLotId") ?? "",
      keyword: params.get("keyword") ?? "",
      laneInId: params.get("laneInId") ?? "",
      laneOutId: params.get("laneOutId") ?? "",
      timeBy: VEHICLE_HISTORY_TIME_BY_VALUES.includes(
        rawTimeBy as VehicleHistoryTimeBy,
      )
        ? (rawTimeBy as VehicleHistoryTimeBy)
        : "",
      fromDate: normalizePeriodParamInput(
        params.get("fromDate") ?? undefined,
        "from",
      ),
      toDate: normalizePeriodParamInput(
        params.get("toDate") ?? undefined,
        "to",
      ),
      parkedOnly:
        rawParkedOnly === "true" || rawParkedOnly === "false"
          ? rawParkedOnly
          : "",
      state: VEHICLE_HISTORY_STATE_VALUES.includes(
        rawState as VehicleHistoryState,
      )
        ? (rawState as VehicleHistoryState)
        : "",
      vehicleType: VEHICLE_HISTORY_VEHICLE_TYPES.includes(
        rawVehicleType as VehicleHistoryVehicleType,
      )
        ? (rawVehicleType as VehicleHistoryVehicleType)
        : "",
      openModeIn: VEHICLE_HISTORY_OPEN_MODE_VALUES.includes(
        rawOpenModeIn as VehicleHistoryOpenMode,
      )
        ? (rawOpenModeIn as VehicleHistoryOpenMode)
        : "",
      openModeOut: VEHICLE_HISTORY_OPEN_MODE_VALUES.includes(
        rawOpenModeOut as VehicleHistoryOpenMode,
      )
        ? (rawOpenModeOut as VehicleHistoryOpenMode)
        : "",
      serviceId: params.get("serviceId") ?? "",
      isBlacklisted:
        rawBlacklisted === "true" || rawBlacklisted === "false"
          ? rawBlacklisted
          : "",
    },
    sort: { field, dir },
    page: Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1,
    pageSize: [10, 20, 50, 100].includes(parsedPageSize)
      ? parsedPageSize
      : 20,
    historyId: params.get("historyId") ?? "",
  }
}

export function toVehicleHistoryParamPatch(
  filters: VehicleHistoryFilterValues,
): Record<string, string | null> {
  return {
    parkingLotId: filters.parkingLotId || null,
    keyword: filters.keyword.trim() || null,
    laneInId: filters.laneInId || null,
    laneOutId: filters.laneOutId || null,
    timeBy: filters.timeBy || null,
    fromDate: filters.fromDate || null,
    toDate: filters.toDate || null,
    parkedOnly: filters.parkedOnly || null,
    state: filters.state || null,
    vehicleType: filters.vehicleType || null,
    openModeIn: filters.openModeIn || null,
    openModeOut: filters.openModeOut || null,
    serviceId: filters.serviceId || null,
    isBlacklisted: filters.isBlacklisted || null,
  }
}

export interface VehicleHistoryDraftErrors {
  companyId?: string
  parkingLotId?: string
  toDate?: string
}

export function validateVehicleHistoryDraft(
  draft: VehicleHistoryFilterDraft,
): VehicleHistoryDraftErrors {
  const errors: VehicleHistoryDraftErrors = {}
  if (!draft.companyId) {
    errors.companyId = "Vui lòng chọn công ty"
  }
  if (!draft.parkingLotId) {
    errors.parkingLotId = "Vui lòng chọn bãi xe"
  }
  if (draft.parkedOnly !== "true") {
    const fromMs = parseVnPeriodParamMs(draft.fromDate, "from")
    const toMs = parseVnPeriodParamMs(draft.toDate, "to")
    if (fromMs !== undefined && toMs !== undefined && toMs < fromMs) {
      errors.toDate = "Thời điểm kết thúc không được trước thời điểm bắt đầu"
    }
  }
  return errors
}

export function buildVehicleHistoryFilterChips(
  filters: VehicleHistoryFilterValues,
  names: {
    service?: string
    laneIn?: string
    laneOut?: string
  },
): VPActiveFilterChip[] {
  const chips: VPActiveFilterChip[] = []
  const yesNo = (v: VehicleHistoryBooleanFilter) =>
    v === "true" ? "Có" : "Không"

  if (filters.laneInId) {
    chips.push({
      key: "laneInId",
      label: "Làn vào",
      values: [names.laneIn ?? filters.laneInId],
    })
  }
  if (filters.laneOutId) {
    chips.push({
      key: "laneOutId",
      label: "Làn ra",
      values: [names.laneOut ?? filters.laneOutId],
    })
  }
  if (filters.timeBy) {
    chips.push({
      key: "timeBy",
      label: "Lọc thời gian theo",
      values: [vehicleHistoryTimeByLabels[filters.timeBy]],
    })
  }
  const period = formatPeriodLabel(filters.fromDate, filters.toDate)
  if (period) {
    chips.push({
      key: "period",
      label: `Khoảng thời gian: ${period}`,
    })
  }
  if (filters.parkedOnly) {
    chips.push({
      key: "parkedOnly",
      label: "Chỉ xe đang trong bãi",
      values: [yesNo(filters.parkedOnly)],
    })
  }
  if (filters.state) {
    chips.push({
      key: "state",
      label: "Trạng thái",
      values: [vehicleHistoryStateLabels[filters.state]],
    })
  }
  if (filters.vehicleType) {
    chips.push({
      key: "vehicleType",
      label: "Loại xe",
      values: [vehicleHistoryVehicleTypeLabels[filters.vehicleType]],
    })
  }
  if (filters.openModeIn) {
    chips.push({
      key: "openModeIn",
      label: "Chế độ mở chiều vào",
      values: [vehicleHistoryOpenModeLabels[filters.openModeIn]],
    })
  }
  if (filters.openModeOut) {
    chips.push({
      key: "openModeOut",
      label: "Chế độ mở chiều ra",
      values: [vehicleHistoryOpenModeLabels[filters.openModeOut]],
    })
  }
  if (filters.serviceId) {
    chips.push({
      key: "serviceId",
      label: "Dịch vụ",
      values: [names.service ?? filters.serviceId],
    })
  }
  if (filters.isBlacklisted) {
    chips.push({
      key: "isBlacklisted",
      label: "Danh sách đen",
      values: [yesNo(filters.isBlacklisted)],
    })
  }
  return chips
}

const plateCompareKey = (raw: string) =>
  raw.toUpperCase().replace(/[^A-Z0-9]/g, "")

const DEFAULT_EDGE_WINDOW_DAYS = 31

export function filterVehicleHistories(
  records: readonly VehicleHistoryRecord[],
  filters: VehicleHistoryFilterValues,
  nowMs = Date.now(),
): VehicleHistoryRecord[] {
  if (!filters.parkingLotId) return []

  const keywordRaw = filters.keyword.trim()
  const keywordNorm = normalizeSearch(keywordRaw)
  const keywordPlate = plateCompareKey(keywordRaw)

  const fromMs = parseVnPeriodParamMs(filters.fromDate, "from")
  const toMs = parseVnPeriodParamMs(filters.toDate, "to")
  const hasExplicitRange =
    (fromMs !== undefined || toMs !== undefined) &&
    (fromMs === undefined || toMs === undefined || fromMs <= toMs)

  const skipPeriod = filters.parkedOnly === "true"
  const windowFrom = hasExplicitRange
    ? fromMs
    : nowMs - DEFAULT_EDGE_WINDOW_DAYS * 86_400_000
  const windowTo = hasExplicitRange ? toMs : nowMs

  return records.filter((row) => {
    if (row.parkingLotId !== filters.parkingLotId) return false

    if (keywordNorm) {
      const textHit = [
        row.lpn,
        formatVehicleLpn(row.lpn, row.vehicleType),
        row.lpnCameraIn,
        row.lpnCameraOut,
        row.cardNumber,
        row.checkinCustomerCode,
      ].some((field) => normalizeSearch(field).includes(keywordNorm))
      const plateHit =
        keywordPlate.length > 0 &&
        [row.lpn, row.lpnCameraIn, row.lpnCameraOut].some((field) =>
          plateCompareKey(field).includes(keywordPlate),
        )
      if (!textHit && !plateHit) return false
    }

    if (filters.laneInId && row.laneInId !== filters.laneInId) return false
    if (filters.laneOutId && row.laneOutId !== filters.laneOutId) return false
    if (filters.parkedOnly === "true" && row.state !== "PARKED") return false
    if (filters.parkedOnly === "false" && row.state === "PARKED") return false
    if (filters.state && row.state !== filters.state) return false
    if (filters.vehicleType && row.vehicleType !== filters.vehicleType)
      return false
    if (filters.openModeIn && row.openModeIn !== filters.openModeIn)
      return false
    if (filters.openModeOut && row.openModeOut !== filters.openModeOut)
      return false
    if (filters.serviceId && row.serviceId !== filters.serviceId) return false
    if (filters.isBlacklisted === "true" && !row.isBlacklisted) return false
    if (filters.isBlacklisted === "false" && row.isBlacklisted !== false)
      return false

    if (!skipPeriod) {
      const targetIso =
        filters.timeBy === "OUT" ? row.checkOutAt : row.checkInAt
      if (!targetIso) return false
      const targetMs = Date.parse(targetIso)
      if (!Number.isFinite(targetMs)) return false
      if (windowFrom !== undefined && targetMs < windowFrom) return false
      if (windowTo !== undefined && targetMs > windowTo) return false
    }

    return true
  })
}

export function sortVehicleHistories(
  records: readonly VehicleHistoryRecord[],
  sort: VehicleHistorySort,
): VehicleHistoryRecord[] {
  const factor = sort.dir === "asc" ? 1 : -1
  return [...records].sort((a, b) => {
    const aRaw = a[sort.field]
    const bRaw = b[sort.field]
    if (!aRaw && !bRaw) return 0
    if (!aRaw) return 1
    if (!bRaw) return -1
    const aMs = Date.parse(aRaw)
    const bMs = Date.parse(bRaw)
    if (aMs !== bMs) return (aMs - bMs) * factor
    return a.id.localeCompare(b.id)
  })
}

export interface VehicleHistoryPaymentItem {
  key: string
  label: string
  value: string
}

export function buildVehicleHistoryPaymentItems(
  history: VehicleHistoryRecord,
): VehicleHistoryPaymentItem[] {
  const show = (val: number | undefined) => formatVnd(val) || "—"
  return [
    {
      key: "paymentType",
      label: "Hình thức thanh toán",
      value: history.paymentType
        ? vehicleHistoryPaymentTypeLabels[history.paymentType]
        : "—",
    },
    {
      key: "parkingFee",
      label: "Phí gửi xe",
      value: show(history.parkingFee),
    },
    {
      key: "promotionVinfast",
      label: "Miễn phí lượt đầu",
      value: show(history.promotionVinfastAmount),
    },
    {
      key: "promotion",
      label: "Voucher",
      value: show(history.promotionAmount),
    },
    {
      key: "reservationAmount",
      label: "Trả trước đặt chỗ",
      value: show(reservationDisplayValue(history)),
    },
    {
      key: "manualVoucher",
      label: "Vé âm (trừ phí)",
      value: show(manualVoucherDisplayValue(history, history.manualVoucherApplied)),
    },
    {
      key: "manualVoucherAmount",
      label: "Vé âm (mệnh giá)",
      value: show(manualVoucherDisplayValue(history, history.manualVoucherAmount)),
    },
    {
      key: "lostCardFee",
      label: "Phí mất thẻ",
      value: show(history.lostCardFee),
    },
    {
      key: "amountDue",
      label: "Phải trả khi ra",
      value: show(history.amountDue),
    },
    {
      key: "bankTransfer",
      label: "Chuyển khoản",
      value: show(history.bankTransfer),
    },
    {
      key: "wallet",
      label: "Ví",
      value: show(history.walletAmount),
    },
    {
      key: "cash",
      label: "Tiền mặt",
      value: show(history.cashAmount),
    },
  ]
}

// ── Scope & Lot Helpers ──

export function permittedHistoryLots(
  infraState: InfraState,
  access: ParkingAccess,
): ParkingLotRecord[] {
  return [...infraState.parkingLots]
    .filter(
      (lot) =>
        (!access.estate || lot.estateId === access.estate) &&
        (access.role !== "security" ||
          lot.id === `${access.estate || "A"}:0`),
    )
    .sort((a, b) => a.code.localeCompare(b.code, "vi"))
}

// ── Realistic Vertical Stitched Lane Image Generator (SVG Data URL) ──

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function createLaneImageSvgDataUrl({
  direction,
  lotName,
  laneName,
  plate,
  timestamp,
  vehicleType,
  openMode,
}: {
  direction: "IN" | "OUT"
  lotName: string
  laneName: string
  plate: string
  timestamp: string
  vehicleType: VehicleHistoryVehicleType
  openMode: VehicleHistoryOpenMode
}): string {
  const dirLabel = direction === "IN" ? "CHIỀU VÀO" : "CHIỀU RA"
  const dirColor = direction === "IN" ? "#16a34a" : "#2563eb"
  const isCar = vehicleType === "CAR" || vehicleType === "ELECTRIC_CAR"
  const bodyColor = isCar ? "#334155" : "#475569"
  const displayPlate = formatVehicleLpn(plate, vehicleType) || "KHÔNG BIỂN SỐ"
  const modeText = vehicleHistoryOpenModeLabels[openMode]

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="720" viewBox="0 0 640 720">
  <rect width="640" height="720" fill="#0f172a"/>
  <!-- Top frame: Overview lane camera -->
  <g>
    <rect x="16" y="16" width="608" height="332" rx="10" fill="#1e293b" stroke="#334155" stroke-width="2"/>
    <rect x="16" y="16" width="608" height="36" rx="10" fill="#020617" opacity="0.72"/>
    <text x="32" y="39" font-family="monospace,Arial,sans-serif" font-size="13" font-weight="700" fill="#f8fafc">${escapeXml(timestamp)} · ${escapeXml(laneName)}</text>
    <rect x="504" y="22" width="108" height="24" rx="4" fill="${dirColor}"/>
    <text x="558" y="38" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#ffffff">${dirLabel}</text>
    <!-- Lane ground & markings -->
    <polygon points="90,348 210,120 430,120 550,348" fill="#334155"/>
    <line x1="320" y1="130" x2="320" y2="340" stroke="#94a3b8" stroke-width="3" stroke-dasharray="14 10"/>
    <!-- Barrier arm -->
    <rect x="88" y="160" width="22" height="128" rx="4" fill="#f59e0b"/>
    <rect x="108" y="168" width="260" height="10" rx="4" fill="#ef4444" transform="rotate(-14 108 173)"/>
    <!-- Vehicle silhouette -->
    ${
      isCar
        ? `<rect x="210" y="176" width="220" height="118" rx="22" fill="${bodyColor}" stroke="#94a3b8" stroke-width="2"/>
           <rect x="234" y="188" width="172" height="46" rx="10" fill="#0f172a" opacity="0.85"/>
           <circle cx="242" cy="264" r="14" fill="#fde047"/>
           <circle cx="398" cy="264" r="14" fill="#fde047"/>`
        : `<rect x="278" y="166" width="84" height="126" rx="18" fill="${bodyColor}" stroke="#94a3b8" stroke-width="2"/>
           <circle cx="320" cy="196" r="18" fill="#0f172a"/>
           <circle cx="320" cy="256" r="14" fill="#fde047"/>`
    }
    <rect x="262" y="256" width="116" height="28" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
    <text x="320" y="275" text-anchor="middle" font-family="monospace,Arial,sans-serif" font-size="13" font-weight="700" fill="#0f172a">${escapeXml(displayPlate)}</text>
    <text x="32" y="334" font-family="Arial,sans-serif" font-size="12" fill="#cbd5e1">${escapeXml(lotName)} · Mở barrier: ${escapeXml(modeText)}</text>
  </g>
  <!-- Bottom frame: ANPR license plate camera crop -->
  <g>
    <rect x="16" y="368" width="608" height="336" rx="10" fill="#111827" stroke="#334155" stroke-width="2"/>
    <rect x="16" y="368" width="608" height="34" rx="10" fill="#020617" opacity="0.72"/>
    <text x="32" y="390" font-family="monospace,Arial,sans-serif" font-size="13" font-weight="700" fill="#93c5fd">CAMERA ANPR · NHẬN DIỆN BIỂN SỐ</text>
    <rect x="150" y="468" width="340" height="116" rx="10" fill="#f8fafc" stroke="#0f172a" stroke-width="6"/>
    <rect x="160" y="478" width="320" height="96" rx="6" fill="none" stroke="#1e293b" stroke-width="2"/>
    <text x="320" y="540" text-anchor="middle" font-family="monospace,Arial,sans-serif" font-size="40" font-weight="700" fill="#0f172a">${escapeXml(displayPlate)}</text>
    <text x="32" y="684" font-family="monospace,Arial,sans-serif" font-size="12" fill="#94a3b8">CAM-${direction === "IN" ? "IN" : "OUT"}-01 · Độ tin cậy OCR: 99.2%</text>
  </g>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// ── Deterministic Seed Data Builder ──

function vnIsoAt(day: string, hour: number, minute: number): string {
  const hh = String(hour).padStart(2, "0")
  const mm = String(minute).padStart(2, "0")
  return new Date(`${day}T${hh}:${mm}:00+07:00`).toISOString()
}

interface ScenarioTemplate {
  dayOffset: number
  /** Minutes before reference `now` for `dayOffset === 0` entries so they never fall in the future. */
  minutesAgo?: number
  hourIn: number
  minIn: number
  durationMin: number | null
  state: VehicleHistoryState
  vehicleType: VehicleHistoryVehicleType
  cardNumber: string
  lpn: string
  lpnCameraIn?: string
  lpnCameraOut?: string
  openModeIn: VehicleHistoryOpenMode
  openModeOut?: VehicleHistoryOpenMode
  paymentType?: VehicleHistoryPaymentType
  parkingFee?: number
  promotionVinfastAmount?: number
  promotionAmount?: number
  reservationAmount?: number
  manualVoucherAmount?: number
  manualVoucherApplied?: number
  lostCardFee?: number
  isBlacklisted?: boolean
  checkinCustomerCode?: string
  preferSubscriber?: boolean
  hasInImage?: boolean
  hasOutImage?: boolean
  description?: string
}

const DEFAULT_LOT_SCENARIOS: ScenarioTemplate[] = [
  {
    dayOffset: 0,
    minutesAgo: 45,
    hourIn: 14,
    minIn: 15,
    durationMin: null,
    state: "PARKED",
    vehicleType: "ELECTRIC_CAR",
    cardNumber: "THE-VH01-001",
    lpn: "30K55890",
    openModeIn: "AUTO",
    hasInImage: true,
    description: "Xe đang gửi trong hầm B1",
  },
  {
    dayOffset: 0,
    minutesAgo: 25,
    hourIn: 13,
    minIn: 20,
    durationMin: 135,
    state: "EXITED",
    vehicleType: "ELECTRIC_CAR",
    cardNumber: "THE-VH01-002",
    lpn: "30K88123",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "BANK",
    parkingFee: 45000,
    promotionVinfastAmount: 15000,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Áp dụng ưu đãi miễn phí lượt đầu VinFast",
  },
  {
    dayOffset: 0,
    minutesAgo: 90,
    hourIn: 11,
    minIn: 5,
    durationMin: 190,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-003",
    lpn: "30G12345",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "WALLET",
    parkingFee: 60000,
    promotionVinfastAmount: 0,
    promotionAmount: 20000,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Áp mã voucher trung tâm thương mại",
  },
  {
    dayOffset: 0,
    minutesAgo: 150,
    hourIn: 9,
    minIn: 30,
    durationMin: 240,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-004",
    lpn: "30H44219",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "BANK",
    parkingFee: 80000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 80000,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Đặt chỗ trả trước qua cổng portal",
  },
  {
    dayOffset: 0,
    minutesAgo: 210,
    hourIn: 8,
    minIn: 10,
    durationMin: 95,
    state: "EXITED",
    vehicleType: "MOTORBIKE",
    cardNumber: "THE-VH01-005",
    lpn: "29B167890",
    openModeIn: "AUTO",
    openModeOut: "MANUAL",
    paymentType: "MANUAL_VOUCHER",
    parkingFee: 15000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 50000,
    manualVoucherApplied: 15000,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Vé âm mệnh giá 50.000 đ trừ hết phí 15.000 đ",
  },
  {
    dayOffset: -1,
    hourIn: 18,
    minIn: 45,
    durationMin: 165,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-006",
    lpn: "30A99871",
    openModeIn: "AUTO",
    openModeOut: "MANUAL",
    paymentType: "CASH",
    parkingFee: 50000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 20000,
    manualVoucherApplied: 20000,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Vé âm trả một phần, thu tiền mặt phần còn lại",
  },
  {
    dayOffset: -1,
    hourIn: 15,
    minIn: 10,
    durationMin: 210,
    state: "EXITED",
    vehicleType: "MOTORBIKE",
    cardNumber: "THE-VH01-007",
    lpn: "29D234512",
    openModeIn: "AUTO",
    openModeOut: "MANUAL",
    paymentType: "CASH",
    parkingFee: 10000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 50000,
    hasInImage: true,
    hasOutImage: true,
    description: "Mất thẻ tại làn ra, phụ thu phí mất thẻ 50.000 đ",
  },
  {
    dayOffset: -1,
    hourIn: 7,
    minIn: 55,
    durationMin: 560,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-008",
    lpn: "30E61204",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "SUBSCRIBER",
    parkingFee: 0,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    checkinCustomerCode: "KH-CD-1205",
    preferSubscriber: true,
    hasInImage: true,
    hasOutImage: true,
    description: "Thuê bao tháng cư dân S1.01",
  },
  {
    dayOffset: -2,
    hourIn: 20,
    minIn: 30,
    durationMin: null,
    state: "MISSED_CHECKOUT",
    vehicleType: "MOTORBIKE",
    cardNumber: "THE-VH01-009",
    lpn: "29H188210",
    openModeIn: "AUTO",
    hasInImage: true,
    description: "Đóng tự động cuối ca do không ghi nhận chiều ra",
  },
  {
    dayOffset: -2,
    hourIn: 16,
    minIn: 5,
    durationMin: 75,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-010",
    lpn: "30F77120",
    lpnCameraIn: "30F77128",
    lpnCameraOut: "30F77120",
    openModeIn: "MANUAL",
    openModeOut: "MANUAL",
    paymentType: "CASH",
    parkingFee: 30000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    isBlacklisted: true,
    hasInImage: true,
    hasOutImage: false,
    description: "Biển số nằm trong danh sách đen, bảo vệ xác nhận mở tay",
  },
  {
    dayOffset: -2,
    hourIn: 10,
    minIn: 0,
    durationMin: 110,
    state: "EXITED",
    vehicleType: "NO_PLATE",
    cardNumber: "THE-VH01-011",
    lpn: "KB_S1_1205_001",
    lpnCameraIn: "",
    lpnCameraOut: "",
    openModeIn: "MANUAL",
    openModeOut: "MANUAL",
    paymentType: "SUBSCRIBER",
    parkingFee: 0,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    checkinCustomerCode: "KH-CD-0802",
    preferSubscriber: true,
    hasInImage: false,
    hasOutImage: false,
    description: "Xe không biển số đăng ký mã định danh nội khu",
  },
  {
    dayOffset: -3,
    hourIn: 14,
    minIn: 40,
    durationMin: 45,
    state: "EXITED",
    vehicleType: "ELECTRIC_MOTORBIKE",
    cardNumber: "THE-VH01-012",
    lpn: "29MĐ112345",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "WALLET",
    parkingFee: 5000,
    promotionVinfastAmount: 5000,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -3,
    hourIn: 9,
    minIn: 15,
    durationMin: 180,
    state: "EXITED",
    vehicleType: "ELECTRIC_BICYCLE",
    cardNumber: "THE-VH01-013",
    lpn: "XD-E-0018",
    openModeIn: "MANUAL",
    openModeOut: "MANUAL",
    paymentType: "CASH",
    parkingFee: 6000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -4,
    hourIn: 12,
    minIn: 0,
    durationMin: null,
    state: "PARKED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-014",
    lpn: "30K22109",
    openModeIn: "AUTO",
    hasInImage: true,
  },
  {
    dayOffset: -4,
    hourIn: 8,
    minIn: 30,
    durationMin: 615,
    state: "EXITED",
    vehicleType: "MOTORBIKE",
    cardNumber: "THE-VH01-015",
    lpn: "29E154321",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "SUBSCRIBER",
    parkingFee: 0,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    checkinCustomerCode: "KH-VP-0311",
    preferSubscriber: true,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -5,
    hourIn: 17,
    minIn: 10,
    durationMin: 120,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-016",
    lpn: "30G90876",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "BANK",
    parkingFee: 40000,
    promotionVinfastAmount: 0,
    promotionAmount: 10000,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -6,
    hourIn: 10,
    minIn: 25,
    durationMin: 260,
    state: "EXITED",
    vehicleType: "ELECTRIC_CAR",
    cardNumber: "THE-VH01-017",
    lpn: "30K70112",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "WALLET",
    parkingFee: 90000,
    promotionVinfastAmount: 30000,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -7,
    hourIn: 13,
    minIn: 50,
    durationMin: 80,
    state: "EXITED",
    vehicleType: "BICYCLE",
    cardNumber: "THE-VH01-018",
    lpn: "XD-0042",
    openModeIn: "MANUAL",
    openModeOut: "MANUAL",
    paymentType: "CASH",
    parkingFee: 4000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: false,
    hasOutImage: false,
  },
  {
    dayOffset: -8,
    hourIn: 19,
    minIn: 5,
    durationMin: 150,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-019",
    lpn: "30L11223",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "BANK",
    parkingFee: 55000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -9,
    hourIn: 7,
    minIn: 40,
    durationMin: 1500,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-020",
    lpn: "30A33445",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "BANK",
    parkingFee: 180000,
    promotionVinfastAmount: 0,
    promotionAmount: 30000,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Gửi qua đêm nhiều ngày",
  },
  {
    dayOffset: -10,
    hourIn: 11,
    minIn: 20,
    durationMin: null,
    state: "PARKED",
    vehicleType: "MOTORBIKE",
    cardNumber: "THE-VH01-021",
    lpn: "29C177889",
    openModeIn: "AUTO",
    hasInImage: true,
  },
  {
    dayOffset: -12,
    hourIn: 15,
    minIn: 0,
    durationMin: 60,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-022",
    lpn: "30H55667",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "CASH",
    parkingFee: 25000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -14,
    hourIn: 8,
    minIn: 5,
    durationMin: 480,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-023",
    lpn: "30E44556",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "SUBSCRIBER",
    parkingFee: 0,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    checkinCustomerCode: "KH-CD-0912",
    preferSubscriber: true,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -18,
    hourIn: 16,
    minIn: 30,
    durationMin: 0,
    state: "EXITED",
    vehicleType: "MOTORBIKE",
    cardNumber: "THE-VH01-024",
    lpn: "29F123456",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "CASH",
    parkingFee: 0,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Quay đầu ra ngay trong thời gian miễn phí",
  },
  {
    dayOffset: -40,
    hourIn: 10,
    minIn: 15,
    durationMin: 90,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "THE-VH01-025",
    lpn: "30G20201",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "BANK",
    parkingFee: 35000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Lượt cũ hơn 1 tháng (hiện khi lọc khoảng thời gian)",
  },
  {
    dayOffset: -45,
    hourIn: 14,
    minIn: 10,
    durationMin: 120,
    state: "EXITED",
    vehicleType: "MOTORBIKE",
    cardNumber: "THE-VH01-026",
    lpn: "29B190012",
    openModeIn: "AUTO",
    openModeOut: "MANUAL",
    paymentType: "CASH",
    parkingFee: 10000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
    description: "Lượt cũ hơn 1 tháng (hiện khi lọc khoảng thời gian)",
  },
]

const OTHER_LOT_SCENARIOS: ScenarioTemplate[] = [
  {
    dayOffset: 0,
    minutesAgo: 40,
    hourIn: 11,
    minIn: 30,
    durationMin: null,
    state: "PARKED",
    vehicleType: "CAR",
    cardNumber: "CARD-LOT-01",
    lpn: "30K11882",
    openModeIn: "AUTO",
    hasInImage: true,
  },
  {
    dayOffset: 0,
    minutesAgo: 60,
    hourIn: 9,
    minIn: 15,
    durationMin: 120,
    state: "EXITED",
    vehicleType: "ELECTRIC_CAR",
    cardNumber: "CARD-LOT-02",
    lpn: "30K99102",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "BANK",
    parkingFee: 40000,
    promotionVinfastAmount: 15000,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -1,
    hourIn: 14,
    minIn: 20,
    durationMin: 150,
    state: "EXITED",
    vehicleType: "MOTORBIKE",
    cardNumber: "CARD-LOT-03",
    lpn: "29E133445",
    openModeIn: "AUTO",
    openModeOut: "MANUAL",
    paymentType: "CASH",
    parkingFee: 10000,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -2,
    hourIn: 8,
    minIn: 10,
    durationMin: 520,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "CARD-LOT-04",
    lpn: "30G77651",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "SUBSCRIBER",
    parkingFee: 0,
    promotionVinfastAmount: 0,
    promotionAmount: 0,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    checkinCustomerCode: "KH-LOT-102",
    preferSubscriber: true,
    hasInImage: true,
    hasOutImage: true,
  },
  {
    dayOffset: -3,
    hourIn: 17,
    minIn: 40,
    durationMin: null,
    state: "MISSED_CHECKOUT",
    vehicleType: "CAR",
    cardNumber: "CARD-LOT-05",
    lpn: "30A66231",
    openModeIn: "MANUAL",
    isBlacklisted: true,
    hasInImage: true,
  },
  {
    dayOffset: -5,
    hourIn: 13,
    minIn: 5,
    durationMin: 180,
    state: "EXITED",
    vehicleType: "CAR",
    cardNumber: "CARD-LOT-06",
    lpn: "30H12904",
    openModeIn: "AUTO",
    openModeOut: "AUTO",
    paymentType: "WALLET",
    parkingFee: 50000,
    promotionVinfastAmount: 0,
    promotionAmount: 20000,
    reservationAmount: 0,
    manualVoucherAmount: 0,
    manualVoucherApplied: 0,
    lostCardFee: 0,
    hasInImage: true,
    hasOutImage: true,
  },
]

function pickLotService(
  services: readonly ManagedService[],
  lotId: string,
  vehicleType: VehicleHistoryVehicleType,
  preferSubscriber?: boolean,
): ManagedService | undefined {
  const lotServices = services.filter((svc) => svc.parkIds.includes(lotId))
  const vehicleGroup =
    vehicleType === "CAR" || vehicleType === "ELECTRIC_CAR"
      ? "Ô tô"
      : vehicleType === "MOTORBIKE" || vehicleType === "ELECTRIC_MOTORBIKE"
        ? "Xe máy"
        : vehicleType === "BICYCLE" || vehicleType === "ELECTRIC_BICYCLE"
          ? "Xe đạp"
          : undefined
  const targetCategory = preferSubscriber ? "Thuê bao" : "Vãng lai"
  return (
    lotServices.find(
      (s) =>
        s.category === targetCategory &&
        (!vehicleGroup || s.vehicle === vehicleGroup),
    ) ??
    lotServices.find((s) => !vehicleGroup || s.vehicle === vehicleGroup) ??
    lotServices[0]
  )
}

function pickLotLanes(lanes: readonly LaneRecord[], lotId: string) {
  const lotLanes = lanes.filter((lane) => lane.parkingLotId === lotId)
  const inLanes = lotLanes.filter(
    (lane) => lane.direction === "IN" || lane.direction === "IN_OUT",
  )
  const outLanes = lotLanes.filter(
    (lane) => lane.direction === "OUT" || lane.direction === "IN_OUT",
  )
  return { inLanes, outLanes }
}

function buildRecordFromTemplate({
  id,
  lot,
  lotIndex,
  tpl,
  tplIndex,
  lanes,
  services,
  referenceDay,
  referenceNowMs,
}: {
  id: string
  lot: ParkingLotRecord
  lotIndex: number
  tpl: ScenarioTemplate
  tplIndex: number
  lanes: readonly LaneRecord[]
  services: readonly ManagedService[]
  referenceDay: string
  referenceNowMs: number
}): VehicleHistoryRecord {
  const { inLanes, outLanes } = pickLotLanes(lanes, lot.id)
  const laneIn = inLanes.length
    ? inLanes[tplIndex % inLanes.length]
    : undefined
  const laneOut =
    tpl.state === "EXITED" && outLanes.length
      ? outLanes[tplIndex % outLanes.length]
      : undefined
  const svc = pickLotService(
    services,
    lot.id,
    tpl.vehicleType,
    tpl.preferSubscriber,
  )

  let checkInMs: number
  let checkOutMs: number | null = null
  if (tpl.minutesAgo !== undefined) {
    if (tpl.state === "EXITED" && tpl.durationMin !== null) {
      checkOutMs = referenceNowMs - tpl.minutesAgo * 60_000
      checkInMs = checkOutMs - tpl.durationMin * 60_000
    } else {
      checkInMs = referenceNowMs - tpl.minutesAgo * 60_000
    }
  } else {
    const checkInDay = shiftDay(referenceDay, tpl.dayOffset)
    checkInMs = Date.parse(vnIsoAt(checkInDay, tpl.hourIn, tpl.minIn))
    if (tpl.state === "EXITED" && tpl.durationMin !== null) {
      checkOutMs = checkInMs + tpl.durationMin * 60_000
    }
  }
  const checkInIso = new Date(checkInMs).toISOString()
  const checkOutIso =
    checkOutMs !== null ? new Date(checkOutMs).toISOString() : null
  const parkDurationMs =
    tpl.state === "EXITED" && tpl.durationMin !== null
      ? tpl.durationMin * 60_000
      : tpl.state === "PARKED"
        ? Math.max(15 * 60_000, referenceNowMs - checkInMs)
        : undefined

  const isExited = tpl.state === "EXITED"
  const parkingFee = isExited ? (tpl.parkingFee ?? 0) : undefined
  const promotionVinfastAmount = isExited
    ? (tpl.promotionVinfastAmount ?? 0)
    : undefined
  const promotionAmount = isExited ? (tpl.promotionAmount ?? 0) : undefined
  const reservationAmount = isExited ? (tpl.reservationAmount ?? 0) : undefined
  const manualVoucherAmount = isExited
    ? (tpl.manualVoucherAmount ?? 0)
    : undefined
  const manualVoucherApplied = isExited
    ? (tpl.manualVoucherApplied ?? 0)
    : undefined
  const lostCardFee = isExited ? (tpl.lostCardFee ?? 0) : undefined

  const amountDue = isExited
    ? Math.max(
        0,
        (parkingFee ?? 0) -
          (promotionVinfastAmount ?? 0) -
          (promotionAmount ?? 0) -
          (reservationAmount ?? 0) -
          (manualVoucherApplied ?? 0) +
          (lostCardFee ?? 0),
      )
    : undefined

  const paymentType = isExited ? tpl.paymentType : undefined
  const bankTransfer = isExited
    ? paymentType === "BANK"
      ? amountDue
      : 0
    : undefined
  const walletAmount = isExited
    ? paymentType === "WALLET"
      ? amountDue
      : 0
    : undefined
  const cashAmount = isExited
    ? paymentType === "CASH"
      ? amountDue
      : 0
    : undefined

  const cardNumber =
    lotIndex === 0
      ? tpl.cardNumber
      : `${tpl.cardNumber.replace("CARD-LOT", lot.code.replace(/[^A-Z0-9]/gi, "").slice(0, 6))}`

  const laneInName = laneIn?.name ?? "Làn vào 1"
  const laneOutName = isExited ? (laneOut?.name ?? "Làn ra 1") : ""

  return {
    id,
    cardNumber,
    lpn: tpl.lpn,
    lpnCameraIn: tpl.lpnCameraIn !== undefined ? tpl.lpnCameraIn : tpl.lpn,
    lpnCameraOut: isExited
      ? tpl.lpnCameraOut !== undefined
        ? tpl.lpnCameraOut
        : tpl.lpn
      : "",
    serviceId: svc?.id,
    serviceName:
      svc?.name ??
      `${tpl.preferSubscriber ? "Thuê bao" : "Vãng lai"} ${vehicleHistoryVehicleTypeLabels[tpl.vehicleType].toLowerCase()}`,
    serviceCategory: svc
      ? svc.category === "Thuê bao"
        ? "SUBSCRIBER"
        : "HAUNT"
      : tpl.preferSubscriber
        ? "SUBSCRIBER"
        : "HAUNT",
    credentialRuleName: svc?.control ?? "Thẻ + Biển số",
    checkinCustomerCode: tpl.checkinCustomerCode ?? "",
    parkingLotId: lot.id,
    parkingLotName: lot.name,
    laneInId: laneIn?.id,
    laneInName,
    laneOutId: laneOut?.id,
    laneOutName,
    checkInAt: checkInIso,
    checkOutAt: checkOutIso,
    openModeIn: tpl.openModeIn,
    openModeOut: isExited ? tpl.openModeOut : undefined,
    state: tpl.state,
    vehicleType: tpl.vehicleType,
    parkDurationMs,
    description: tpl.description ?? "",
    paymentType,
    useVoucher: isExited ? (promotionAmount ?? 0) > 0 : undefined,
    parkingFee,
    promotionAmount,
    promotionVinfastAmount,
    reservationAmount,
    manualVoucherAmount,
    manualVoucherApplied,
    lostCardFee,
    amountDue,
    bankTransfer,
    walletAmount,
    cashAmount,
    checkInImageId:
      tpl.hasInImage !== false
        ? createLaneImageSvgDataUrl({
            direction: "IN",
            lotName: lot.name,
            laneName: laneInName,
            plate: tpl.lpnCameraIn !== undefined ? tpl.lpnCameraIn : tpl.lpn,
            timestamp: formatHistoryDateTime(checkInIso),
            vehicleType: tpl.vehicleType,
            openMode: tpl.openModeIn,
          })
        : undefined,
    checkOutImageId:
      isExited && tpl.hasOutImage !== false
        ? createLaneImageSvgDataUrl({
            direction: "OUT",
            lotName: lot.name,
            laneName: laneOutName,
            plate: tpl.lpnCameraOut !== undefined ? tpl.lpnCameraOut : tpl.lpn,
            timestamp: formatHistoryDateTime(checkOutIso),
            vehicleType: tpl.vehicleType,
            openMode: tpl.openModeOut ?? "AUTO",
          })
        : undefined,
    isBlacklisted: Boolean(tpl.isBlacklisted),
  }
}

export function seedVehicleHistories(
  infraState: InfraState,
  operations: OperationState,
  referenceDay?: string,
): VehicleHistoryRecord[] {
  const resolvedDay = referenceDay ?? vnToday()
  const referenceNowMs = referenceDay
    ? Date.parse(`${referenceDay}T16:00:00+07:00`)
    : Date.now()
  const services = directoryOf(operations).services
  const rows: VehicleHistoryRecord[] = []
  const sortedLots = [...infraState.parkingLots].sort((a, b) =>
    a.code.localeCompare(b.code, "vi"),
  )

  sortedLots.forEach((lot, lotIndex) => {
    // Keep C:2 (inactive reserve lot) empty to showcase the unfiltered empty state.
    if (lot.id === "C:2") return
    const templates =
      lot.id === "A:0" ? DEFAULT_LOT_SCENARIOS : OTHER_LOT_SCENARIOS
    templates.forEach((tpl, tplIndex) => {
      rows.push(
        buildRecordFromTemplate({
          id: `vh-${lot.id.replace(":", "-")}-${String(tplIndex + 1).padStart(3, "0")}`,
          lot,
          lotIndex,
          tpl,
          tplIndex,
          lanes: infraState.lanes,
          services,
          referenceDay: resolvedDay,
          referenceNowMs,
        }),
      )
    })
  })

  return rows
}
