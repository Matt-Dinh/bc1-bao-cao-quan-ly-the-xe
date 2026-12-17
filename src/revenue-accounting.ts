import { allowedSites, dayAt, dayMinutes, dayStart, daysIn, displayTime, isDay, shiftDay, timeMinutes, vnNow } from "./parking-model"
import type { ParkingAccess, ParkingSettings } from "./parking-model"
import type { ExportRow } from "./parking-ui"
import { DEFAULT_REVENUE_START_HOUR, dateCell, estateName, estateStartHour, inputTime, methods, monthEnd, revenueShifts, siteStartHour, timeInput, timestampCell } from "./revenue-model"
import type { ExcessRecord, LedgerRow, RevenueShift, RevenueState } from "./revenue-model"
import { revenueMatches } from "./revenue-filter-values"
import { siteById } from "./parking-model"

export const REVENUE_DAY_START_HOUR = DEFAULT_REVENUE_START_HOUR
const SHIFT_BOUNDARY_HOURS = [7, 15, 23] as const

export const REVENUE_LINE_TYPE = {
  SERVICE: "SERVICE",
  SERVICE_TOTAL: "SERVICE_TOTAL",
  LOST_CARD: "LOST_CARD",
  RESERVATION: "RESERVATION",
  TOTAL: "TOTAL",
} as const

export type AccountingLineType = (typeof REVENUE_LINE_TYPE)[keyof typeof REVENUE_LINE_TYPE]

export interface AccountingFormLine {
  index: number
  lineType: AccountingLineType
  serviceId?: string
  serviceName: string
  quantity: number
  revenue: number
  cash: number
  vpoint: number
  payoo: number
  bank: number
  paymentCard: number
  usedChange: number
  vfDiscount: number
  voucherDiscount: number
  manualVoucherDiscount: number
  manualVoucherAmount: number
  totalPaid: number
  arisingChange: number
  accumulatedChange: number
}

export const ACCOUNTING_COLUMN_CODES = {
  quantity: "(A)",
  revenue: "(B)",
  cash: "(C)",
  vpoint: "(D)",
  payoo: "(E)",
  bank: "(F)",
  paymentCard: "(G)",
  usedChange: "(H)",
  vfDiscount: "(I)",
  voucherDiscount: "(M)",
  manualVoucherDiscount: "(O)",
  manualVoucherAmount: "(P)",
  totalPaid: "(J) = (C + D + E + F + G + H + I)",
  arisingChange: "(K) = (J - B - H)",
  accumulatedChange: "(L)",
} as const

export const accountingServiceOptions = [
  "Vãng lai ô tô",
  "Vãng lai xe máy",
  "Vãng lai xe đạp",
  "Ô tô thuê bao (phát sinh phí)",
  "Xe máy thuê bao (phát sinh phí)",
  "Xe đạp thuê bao (phát sinh phí)",
] as const

export function accountingServiceName(row: Pick<LedgerRow, "serviceName" | "source" | "vehicle" | "trip">): string {
  if (row.serviceName?.trim()) return row.serviceName.trim()
  if (row.source === "VG") return `Vé giấy (SOS App) – ${row.vehicle}`
  if (row.source === "APP") return `SOS App (mất điện) – ${row.vehicle}`
  if (row.trip?.group === "Thuê bao") return `${row.vehicle} thuê bao (phát sinh phí)`
  if (row.trip?.group === "VIP") return `Khách VIP – ${row.vehicle}`
  return `Vãng lai ${row.vehicle.toLowerCase()}`
}

const cashIdx = methods.indexOf("Tiền mặt")
const qrIdx = methods.indexOf("QR")
const walletIdx = methods.indexOf("Ví")
const vinclubIdx = methods.indexOf("VinClub")

function emptyLine(lineType: AccountingLineType, serviceName: string, serviceId?: string): AccountingFormLine {
  return {
    index: 0,
    lineType,
    ...(serviceId ? { serviceId } : {}),
    serviceName,
    quantity: 0,
    revenue: 0,
    cash: 0,
    vpoint: 0,
    payoo: 0,
    bank: 0,
    paymentCard: 0,
    usedChange: 0,
    vfDiscount: 0,
    voucherDiscount: 0,
    manualVoucherDiscount: 0,
    manualVoucherAmount: 0,
    totalPaid: 0,
    arisingChange: 0,
    accumulatedChange: 0,
  }
}

function serviceAmounts(row: LedgerRow) {
  const cash = row.moneyByMethod[cashIdx] ?? 0
  const vpoint = row.moneyByMethod[vinclubIdx] ?? 0
  const payoo = row.moneyByMethod[walletIdx] ?? 0
  const bank = row.moneyByMethod[qrIdx] ?? 0
  const paymentCard = 0
  const usedChange = 0
  const vfDiscount = row.discounts
    .filter((item) => item.code === "CS-01")
    .reduce((sum, item) => sum + item.amount, 0)
  const voucherDiscount =
    row.discounts
      .filter((item) => item.code !== "CS-01")
      .reduce((sum, item) => sum + item.amount, 0) +
    (row.voucher && !row.voucher.negative ? row.voucher.amount : 0)
  const manualVoucherDiscount = row.voucher && row.voucher.negative ? row.voucher.amount : 0
  const manualVoucherAmount =
    manualVoucherDiscount > 0 ? Math.ceil(manualVoucherDiscount / 50000) * 50000 : 0
  const revenue = Math.max(0, row.gross - row.lost)
  const totalPaid =
    cash +
    vpoint +
    payoo +
    bank +
    paymentCard +
    usedChange +
    vfDiscount +
    voucherDiscount +
    manualVoucherDiscount
  const arisingChange = totalPaid - revenue - usedChange
  return {
    quantity: row.count,
    revenue,
    cash,
    vpoint,
    payoo,
    bank,
    paymentCard,
    usedChange,
    vfDiscount,
    voucherDiscount,
    manualVoucherDiscount,
    manualVoucherAmount,
    totalPaid,
    arisingChange,
  }
}

function addServiceRow(target: AccountingFormLine, row: LedgerRow) {
  const amounts = serviceAmounts(row)
  target.quantity += amounts.quantity
  target.revenue += amounts.revenue
  target.cash += amounts.cash
  target.vpoint += amounts.vpoint
  target.payoo += amounts.payoo
  target.bank += amounts.bank
  target.paymentCard += amounts.paymentCard
  target.usedChange += amounts.usedChange
  target.vfDiscount += amounts.vfDiscount
  target.voucherDiscount += amounts.voucherDiscount
  target.manualVoucherDiscount += amounts.manualVoucherDiscount
  target.manualVoucherAmount += amounts.manualVoucherAmount
  target.totalPaid += amounts.totalPaid
  target.arisingChange += amounts.arisingChange
}

function addLostCardRow(target: AccountingFormLine, row: LedgerRow) {
  const cash = row.moneyByMethod[cashIdx] ?? 0
  const vpoint = row.moneyByMethod[vinclubIdx] ?? 0
  const payoo = row.moneyByMethod[walletIdx] ?? 0
  const bank = row.moneyByMethod[qrIdx] ?? 0
  const paymentCard = 0
  const usedChange = 0
  target.quantity += row.count || 1
  target.cash += cash
  target.vpoint += vpoint
  target.payoo += payoo
  target.bank += bank
  target.paymentCard += paymentCard
  target.usedChange += usedChange
  target.totalPaid += cash + vpoint + payoo + bank + paymentCard + usedChange
}

function addReservationRow(target: AccountingFormLine, row: LedgerRow) {
  target.quantity += row.count || 1
  target.revenue += row.revenue
  target.bank += row.revenue
  target.totalPaid += row.revenue
}

function addLine(target: AccountingFormLine, other: AccountingFormLine) {
  target.quantity += other.quantity
  target.revenue += other.revenue
  target.cash += other.cash
  target.vpoint += other.vpoint
  target.payoo += other.payoo
  target.bank += other.bank
  target.paymentCard += other.paymentCard
  target.usedChange += other.usedChange
  target.vfDiscount += other.vfDiscount
  target.voucherDiscount += other.voucherDiscount
  target.manualVoucherDiscount += other.manualVoucherDiscount
  target.manualVoucherAmount += other.manualVoucherAmount
  target.totalPaid += other.totalPaid
  target.arisingChange += other.arisingChange
  target.accumulatedChange += other.accumulatedChange
}

/**
 * Dựng Phiếu kế toán doanh thu theo thứ tự Central `/statistics/revenue/all-accounting-form`:
 * các gói dịch vụ -> Tổng dịch vụ -> Phí cấp phát thẻ -> Đặt chỗ trước -> Tổng.
 */
export function buildRevenueAccountingForm(
  rows: LedgerRow[],
  priorRows: LedgerRow[] = [],
): AccountingFormLine[] {
  const services = new Map<string, AccountingFormLine>()
  const lostCard = emptyLine(REVENUE_LINE_TYPE.LOST_CARD, "Phí cấp phát thẻ")
  const reservation = emptyLine(REVENUE_LINE_TYPE.RESERVATION, "Đặt chỗ trước")
  let hasQualifying = false

  for (const row of rows) {
    if (row.source === "FREE" || row.source === "SUB" || row.source === "CT" || row.source === "VG" || row.source === "APP") continue
    hasQualifying = true
    if (row.source === "MT") {
      addLostCardRow(lostCard, row)
      continue
    }
    if (row.source === "DC") {
      addReservationRow(reservation, row)
      continue
    }
    const name = accountingServiceName(row)
    let line = services.get(name)
    if (!line) {
      line = emptyLine(REVENUE_LINE_TYPE.SERVICE, name, name)
      services.set(name, line)
    }
    addServiceRow(line, row)
  }

  if (!hasQualifying) return []

  const previousAccumulated = new Map<string, number>()
  for (const row of priorRows) {
    if (
      row.source === "FREE" ||
      row.source === "SUB" ||
      row.source === "CT" ||
      row.source === "VG" ||
      row.source === "APP" ||
      row.source === "MT" ||
      row.source === "DC"
    ) {
      continue
    }
    const name = accountingServiceName(row)
    const { arisingChange } = serviceAmounts(row)
    previousAccumulated.set(name, (previousAccumulated.get(name) ?? 0) + arisingChange)
  }

  const serviceLines = [...services.values()].sort(
    (a, b) => b.revenue - a.revenue || b.totalPaid - a.totalPaid || a.serviceName.localeCompare(b.serviceName, "vi"),
  )
  serviceLines.forEach((line, idx) => {
    line.index = idx + 1
    line.accumulatedChange = (previousAccumulated.get(line.serviceName) ?? 0) + line.arisingChange
  })

  const serviceTotal = emptyLine(REVENUE_LINE_TYPE.SERVICE_TOTAL, "Tổng dịch vụ")
  serviceLines.forEach((line) => addLine(serviceTotal, line))

  lostCard.index = serviceLines.length + 1
  reservation.index = serviceLines.length + 2

  const total = emptyLine(REVENUE_LINE_TYPE.TOTAL, "Tổng")
  addLine(total, serviceTotal)
  addLine(total, lostCard)
  addLine(total, reservation)

  return [
    ...serviceLines,
    serviceTotal,
    lostCard,
    reservation,
    total,
  ]
}

export function isAccountingSummaryLine(line: Pick<AccountingFormLine, "lineType">): boolean {
  return line.lineType === REVENUE_LINE_TYPE.SERVICE_TOTAL || line.lineType === REVENUE_LINE_TYPE.TOTAL
}

export function accountingFormExportRows(lines: AccountingFormLine[]): ExportRow[] {
  return lines.map((line) => ({
    "STT": line.index > 0 ? line.index : "",
    "Dịch vụ": line.serviceName,
    "Số lượt tính phí (A)": line.lineType === REVENUE_LINE_TYPE.TOTAL ? "" : line.quantity,
    "Doanh thu (B) (₫)": line.lineType === REVENUE_LINE_TYPE.TOTAL ? "" : line.revenue,
    "Tiền mặt (C) (₫)": line.cash,
    "Vpoint (D) (₫)": line.vpoint,
    "Payoo (E) (₫)": line.payoo,
    "Chuyển khoản (F) (₫)": line.bank,
    "Thẻ thanh toán (G) (₫)": line.paymentCard,
    "Tiền thừa sử dụng (H) (₫)": line.usedChange,
    "Miễn / giảm theo chính sách (I) (₫)": line.vfDiscount,
    "Giảm giá voucher (M) (₫)": line.voucherDiscount,
    "Vé âm (trừ phí) (O) (₫)": line.manualVoucherDiscount,
    "Vé âm (mệnh giá) (P) (₫)": line.manualVoucherAmount,
    "Tổng tiền thanh toán (J) (₫)": line.totalPaid,
    "Tiền thừa phát sinh (K) (₫)": line.arisingChange,
    "Tiền thừa luỹ kế (L) (₫)": line.accumulatedChange,
  }))
}

export interface SummaryTimeWindow {
  from: string       // YYYY-MM-DDTHH:mm (GMT+7)
  to: string         // YYYY-MM-DDTHH:mm (GMT+7)
  fromMinute: number
  toMinute: number
}

const DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/

export function isValidSummaryDateTime(value: string): boolean {
  if (!DATE_TIME_RE.test(value)) return false
  const minute = timeInput(value)
  return Number.isFinite(minute) && inputTime(minute) === value
}

export function summaryDateTimeWindow(from: string, to: string): SummaryTimeWindow {
  return { from, to, fromMinute: timeInput(from), toMinute: timeInput(to) }
}

/** Hôm qua 07:00 → hôm nay 07:00 (tính theo mốc cutoff T-1). */
export function defaultSummaryWindow(cutoff: string, startHour = REVENUE_DAY_START_HOUR): SummaryTimeWindow {
  return summaryDateTimeWindow(`${cutoff}T${startHour}`, `${shiftDay(cutoff, 1)}T${startHour}`)
}

/** Ca đang chạy hiện tại (khung 07-15, 15-23, 23-07 giờ VN) đến thời điểm hiện tại. */
export function runningShiftWindow(now = vnNow()): SummaryTimeWindow {
  const roundedNow = Math.floor(now)
  const today = dayAt(roundedNow)
  const minuteOfDay = roundedNow - dayStart(today)
  let startMinute: number
  if (minuteOfDay >= SHIFT_BOUNDARY_HOURS[2] * 60) {
    startMinute = dayStart(today) + SHIFT_BOUNDARY_HOURS[2] * 60
  } else if (minuteOfDay >= SHIFT_BOUNDARY_HOURS[1] * 60) {
    startMinute = dayStart(today) + SHIFT_BOUNDARY_HOURS[1] * 60
  } else if (minuteOfDay >= SHIFT_BOUNDARY_HOURS[0] * 60) {
    startMinute = dayStart(today) + SHIFT_BOUNDARY_HOURS[0] * 60
  } else {
    startMinute = dayStart(shiftDay(today, -1)) + SHIFT_BOUNDARY_HOURS[2] * 60
  }
  const endMinute = Math.max(roundedNow, startMinute + 1)
  return {
    from: inputTime(startMinute),
    to: inputTime(endMinute),
    fromMinute: startMinute,
    toMinute: endMinute,
  }
}

/** Từ đầu ngày doanh thu hiện tại (07:00) đến hiện tại. */
export function todayToNowWindow(now = vnNow(), startHour = REVENUE_DAY_START_HOUR): SummaryTimeWindow {
  const roundedNow = Math.floor(now)
  const today = dayAt(roundedNow)
  const startOffset = timeMinutes(startHour)
  const revDay = roundedNow - dayStart(today) < startOffset ? shiftDay(today, -1) : today
  const startMinute = dayStart(revDay) + startOffset
  const endMinute = Math.max(roundedNow, startMinute + 1)
  return {
    from: inputTime(startMinute),
    to: inputTime(endMinute),
    fromMinute: startMinute,
    toMinute: endMinute,
  }
}

export function singleLotMaxMinute(cutoff: string, now = vnNow()): number {
  const todayEnd = timeInput(`${shiftDay(cutoff, 1)}T23:59`)
  return Math.max(todayEnd, Math.ceil(now))
}

export function summaryWindowError(from: string, to: string, maxToMinute?: number): string {
  if (!from) return "Vui lòng chọn thời điểm bắt đầu."
  if (!to) return "Vui lòng chọn thời điểm kết thúc."
  if (!isValidSummaryDateTime(from) || !isValidSummaryDateTime(to)) return "Thời điểm không hợp lệ."
  if (timeInput(from) >= timeInput(to)) return "Thời điểm kết thúc phải sau thời điểm bắt đầu."
  if (maxToMinute !== undefined && timeInput(to) > maxToMinute) {
    return `Thời điểm kết thúc vượt quá mốc cho phép (${inputTime(maxToMinute)}).`
  }
  return ""
}

export function resolveSummaryWindow(
  params: URLSearchParams,
  cutoff: string,
  startHour = REVENUE_DAY_START_HOUR,
  maxToMinute?: number,
): SummaryTimeWindow {
  let resolved: SummaryTimeWindow
  const fromParam = params.get("fromTime") ?? ""
  const toParam = params.get("toTime") ?? ""
  if (fromParam && toParam && !summaryWindowError(fromParam, toParam)) {
    resolved = summaryDateTimeWindow(fromParam, toParam)
  } else {
    const startParam = params.get("start") ?? ""
    const endParam = params.get("end") ?? ""
    if (isDay(startParam) && isDay(endParam) && startParam <= endParam) {
      resolved = summaryDateTimeWindow(`${startParam}T${startHour}`, `${shiftDay(endParam, 1)}T${startHour}`)
    } else {
      const monthParam = params.get("month") ?? ""
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) && monthParam <= cutoff.slice(0, 7)) {
        const endDay = monthEnd(monthParam) < cutoff ? monthEnd(monthParam) : cutoff
        resolved = summaryDateTimeWindow(`${monthParam}-01T${startHour}`, `${shiftDay(endDay, 1)}T${startHour}`)
      } else {
        resolved = defaultSummaryWindow(cutoff, startHour)
      }
    }
  }
  if (maxToMinute !== undefined && resolved.toMinute > maxToMinute) {
    if (resolved.fromMinute < maxToMinute) {
      return summaryDateTimeWindow(resolved.from, inputTime(maxToMinute))
    }
    return defaultSummaryWindow(cutoff, startHour)
  }
  return resolved
}

export function closedCutoffMinute(cutoff: string, startHour = REVENUE_DAY_START_HOUR): number {
  return dayStart(shiftDay(cutoff, 1)) + timeMinutes(startHour)
}

export function windowIncludesRunningShift(
  window: Pick<SummaryTimeWindow, "toMinute">,
  cutoff: string,
  startHour = REVENUE_DAY_START_HOUR,
): boolean {
  return window.toMinute > closedCutoffMinute(cutoff, startHour)
}

/** Danh sách ngày doanh thu giao với khoảng [fromMinute, toMinute). */
export function windowRevenueDays(
  window: SummaryTimeWindow,
  cutoff: string,
  startHour = REVENUE_DAY_START_HOUR,
): { allDays: string[]; closedDays: string[] } {
  const startOffset = timeMinutes(startHour)
  const dayForMinute = (minute: number) => {
    const calendarDay = dayAt(minute)
    return minute - dayStart(calendarDay) < startOffset ? shiftDay(calendarDay, -1) : calendarDay
  }
  const firstDay = dayForMinute(window.fromMinute)
  const lastDay = dayForMinute(Math.max(window.fromMinute, window.toMinute - 1))
  const allDays = firstDay <= lastDay ? daysIn(firstDay, lastDay) : []
  return {
    allDays,
    closedDays: allDays.filter((day) => day <= cutoff),
  }
}

export function filterLedgerByWindow(
  ledger: LedgerRow[],
  selectedEstates: string[],
  siteFilter: string,
  window: SummaryTimeWindow,
  access: ParkingAccess,
  now = vnNow(),
): LedgerRow[] {
  const allowed = new Set(allowedSites(access).map((site) => site.id))
  const estateSet = new Set(selectedEstates)
  const effectiveTo = Math.min(window.toMinute, Math.ceil(now))
  return ledger.filter(
    (row) =>
      allowed.has(row.site) &&
      estateSet.has(row.estate) &&
      revenueMatches(row.site, siteFilter) &&
      row.at >= window.fromMinute &&
      row.at < effectiveTo,
  )
}

export function filterLedgerBeforeWindow(
  ledger: LedgerRow[],
  selectedEstates: string[],
  siteFilter: string,
  window: SummaryTimeWindow,
  access: ParkingAccess,
): LedgerRow[] {
  const allowed = new Set(allowedSites(access).map((site) => site.id))
  const estateSet = new Set(selectedEstates)
  return ledger.filter(
    (row) =>
      allowed.has(row.site) &&
      estateSet.has(row.estate) &&
      revenueMatches(row.site, siteFilter) &&
      row.at < window.fromMinute,
  )
}

export type ShiftRunState = "Đã đóng" | "Đang chạy"

export function shiftRunState(shift: Pick<RevenueShift, "day" | "from" | "until">, cutoff: string, now = vnNow()): ShiftRunState {
  if (shift.day <= cutoff || shift.until <= now) return "Đã đóng"
  return "Đang chạy"
}

export function shiftsForWindow(
  days: string[],
  siteIds: string[],
  parking: ParkingSettings,
  state: RevenueState,
  window: SummaryTimeWindow,
  now = vnNow(),
): RevenueShift[] {
  const effectiveTo = Math.min(window.toMinute, Math.ceil(now))
  const seen = new Set<string>()
  const result: RevenueShift[] = []
  for (const day of days) {
    for (const siteId of siteIds) {
      for (const shift of revenueShifts(siteId, day, parking, state)) {
        if (seen.has(shift.id)) continue
        const overlaps = shift.parts.some((part) => part.from < effectiveTo && part.until > window.fromMinute)
        if (!overlaps) continue
        seen.add(shift.id)
        result.push(shift)
      }
    }
  }
  return result
}

export function formatSummaryWindow(window: SummaryTimeWindow): string {
  return `${displayTime(window.fromMinute)} – ${displayTime(window.toMinute)}`
}

export function excessRecordExportRow(row: ExcessRecord): ExportRow {
  const site = siteById(row.site)
  const calendarDay = dayAt(row.at)
  const revDay = row.at - dayStart(calendarDay) < timeMinutes(REVENUE_DAY_START_HOUR) ? shiftDay(calendarDay, -1) : calendarDay
  return {
    "Mã biên bản": row.id,
    "Thời điểm": timestampCell(row.at),
    "Ngày doanh thu": dateCell(revDay),
    "Công ty PnL": site ? estateName(site.estate) : "—",
    "Bãi xe": site?.label ?? row.site,
    "Gói dịch vụ": row.serviceName,
    "Loại xe": row.vehicle,
    "Biển số": row.plate || "—",
    "Phí cần thu (₫)": row.feeAmount,
    "Khách đưa tiền mặt (₫)": row.cashReceived,
    "Tiền thừa (₫)": row.excessAmount,
    "Nguồn ghi nhận": row.origin,
    "Người lập / đồng bộ": row.actor,
    "Trạng thái": row.canceled ? "Đã hủy" : "Hiệu lực",
    "Ghi chú": row.canceled ? `${row.note ? `${row.note} · ` : ""}Hủy: ${row.canceled}` : row.note,
  }
}

export function defaultStartHourForEstates(
  parking: ParkingSettings,
  estates: string[],
  day: string,
  siteId?: string,
): string {
  if (siteId) return siteStartHour(siteId, day, parking)
  if (estates.length === 1) return estateStartHour(estates[0], day, parking)
  return REVENUE_DAY_START_HOUR
}

export const SUMMARY_MAX_QUICK_DAYS = 31
export const minuteSpanDays = (window: SummaryTimeWindow) =>
  Math.max(1, Math.ceil((window.toMinute - window.fromMinute) / dayMinutes))
