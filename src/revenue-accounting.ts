import { allowedSites, dayAt, dayMinutes, dayStart, daysIn, displayTime, isDay, shiftDay, timeMinutes, vnNow } from "./parking-model"
import type { ParkingAccess, ParkingSettings } from "./parking-model"
import type { ExportRow } from "./parking-ui"
import { configAt, dateCell, estateName, inputTime, methods, monthEnd, revenueShifts, timeInput, timestampCell } from "./revenue-model"
import type { ExcessRecord, LedgerRow, RevenueShift, RevenueState } from "./revenue-model"
import { revenueMatches } from "./revenue-filter-values"
import { siteById } from "./parking-model"

export const REVENUE_DAY_START_HOUR = "07:00"
const SHIFT_BOUNDARY_HOURS = [7, 15, 23] as const

export type AccountingLineType =
  | "SERVICE"
  | "SERVICE_TOTAL"
  | "LOST_CARD"
  | "RESERVATION"
  | "CARD_ISSUANCE"
  | "TOTAL"

export interface AccountingFormLine {
  index: number
  lineType: AccountingLineType
  serviceName: string
  quantity: number
  gross: number
  reduction: number
  revenue: number
  cash: number
  qr: number
  wallet: number
  vinclub: number
  voucher: number
  totalPaid: number
  excess: number
  lost: number
}

export const ACCOUNTING_COLUMN_CODES = {
  quantity: "(A)",
  revenue: "(B)",
  reduction: "(C)",
  cash: "(D)",
  qr: "(E)",
  wallet: "(F)",
  vinclub: "(G)",
  voucher: "(H)",
  totalPaid: "(I) = (D + E + F + G + H)",
  excess: "(J)",
  lost: "(K)",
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

function emptyLine(lineType: AccountingLineType, serviceName: string): AccountingFormLine {
  return {
    index: 0,
    lineType,
    serviceName,
    quantity: 0,
    gross: 0,
    reduction: 0,
    revenue: 0,
    cash: 0,
    qr: 0,
    wallet: 0,
    vinclub: 0,
    voucher: 0,
    totalPaid: 0,
    excess: 0,
    lost: 0,
  }
}

function addLedgerRow(target: AccountingFormLine, row: LedgerRow, countFallback = false) {
  const cash = row.moneyByMethod[cashIdx] ?? 0
  const qr = row.moneyByMethod[qrIdx] ?? 0
  const wallet = row.moneyByMethod[walletIdx] ?? 0
  const vinclub = row.moneyByMethod[vinclubIdx] ?? 0
  const voucher = row.debt
  target.quantity += countFallback ? row.count || 1 : row.count
  target.gross += row.gross
  target.reduction += row.reduction
  target.revenue += row.revenue
  target.cash += cash
  target.qr += qr
  target.wallet += wallet
  target.vinclub += vinclub
  target.voucher += voucher
  target.totalPaid += cash + qr + wallet + vinclub + voucher
  target.excess += row.excess
  target.lost += row.lost
}

function addLine(target: AccountingFormLine, other: AccountingFormLine) {
  target.quantity += other.quantity
  target.gross += other.gross
  target.reduction += other.reduction
  target.revenue += other.revenue
  target.cash += other.cash
  target.qr += other.qr
  target.wallet += other.wallet
  target.vinclub += other.vinclub
  target.voucher += other.voucher
  target.totalPaid += other.totalPaid
  target.excess += other.excess
  target.lost += other.lost
}

/**
 * Dựng Phiếu kế toán doanh thu theo gói dịch vụ (theo thứ tự chuẩn CMS:
 * các gói dịch vụ -> Tổng dịch vụ -> Mất vé -> Đặt chỗ trước [-> Cấp thẻ thuê bao] -> Tổng).
 * Giữ phương thức thanh toán & giảm giá của Báo cáo 1, bổ sung Đặt chỗ trước và Tiền thừa (bàn thẻ / SOS App).
 */
export function buildRevenueAccountingForm(rows: LedgerRow[]): AccountingFormLine[] {
  const services = new Map<string, AccountingFormLine>()
  const lostCard = emptyLine("LOST_CARD", "Mất vé")
  const reservation = emptyLine("RESERVATION", "Đặt chỗ trước")
  const cardIssuance = emptyLine("CARD_ISSUANCE", "Cấp thẻ thuê bao")
  let hasCardIssuance = false

  for (const row of rows) {
    if (row.source === "FREE" || row.source === "SUB") continue
    if (row.source === "MT") {
      addLedgerRow(lostCard, row, true)
      continue
    }
    if (row.source === "DC") {
      addLedgerRow(reservation, row, true)
      continue
    }
    if (row.source === "CT") {
      hasCardIssuance = true
      addLedgerRow(cardIssuance, row, true)
      continue
    }
    const name = accountingServiceName(row)
    let line = services.get(name)
    if (!line) {
      line = emptyLine("SERVICE", name)
      services.set(name, line)
    }
    addLedgerRow(line, row, false)
  }

  const serviceLines = [...services.values()].sort(
    (a, b) => b.revenue - a.revenue || b.totalPaid - a.totalPaid || a.serviceName.localeCompare(b.serviceName, "vi"),
  )
  serviceLines.forEach((line, idx) => {
    line.index = idx + 1
  })

  const serviceTotal = emptyLine("SERVICE_TOTAL", "Tổng dịch vụ")
  serviceLines.forEach((line) => addLine(serviceTotal, line))

  lostCard.index = serviceLines.length + 1
  reservation.index = serviceLines.length + 2
  if (hasCardIssuance) cardIssuance.index = serviceLines.length + 3

  const total = emptyLine("TOTAL", "Tổng")
  addLine(total, serviceTotal)
  addLine(total, lostCard)
  addLine(total, reservation)
  if (hasCardIssuance) addLine(total, cardIssuance)

  return [
    ...serviceLines,
    serviceTotal,
    lostCard,
    reservation,
    ...(hasCardIssuance ? [cardIssuance] : []),
    total,
  ]
}

export function isAccountingSummaryLine(line: Pick<AccountingFormLine, "lineType">): boolean {
  return line.lineType === "SERVICE_TOTAL" || line.lineType === "TOTAL"
}

export function accountingFormExportRows(lines: AccountingFormLine[]): ExportRow[] {
  return lines.map((line) => ({
    "STT": line.index > 0 ? line.index : "",
    "Dịch vụ": line.serviceName,
    "Số lượng (A)": line.lineType === "TOTAL" ? "" : line.quantity,
    "Doanh thu (B) (₫)": line.revenue,
    "Miễn / giảm (C) (₫)": line.reduction,
    "Tiền mặt (D) (₫)": line.cash,
    "QR (E) (₫)": line.qr,
    "VSmartPay (F) (₫)": line.wallet,
    "VinClub (G) (₫)": line.vinclub,
    "Voucher (H) (₫)": line.voucher,
    "Tổng thanh toán (I) (₫)": line.totalPaid,
    "Tiền thừa (J) (₫)": line.excess,
    "Thất thu (K) (₫)": line.lost,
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

export function summaryWindowError(from: string, to: string): string {
  if (!from) return "Vui lòng chọn thời điểm bắt đầu."
  if (!to) return "Vui lòng chọn thời điểm kết thúc."
  if (!isValidSummaryDateTime(from) || !isValidSummaryDateTime(to)) return "Thời điểm không hợp lệ."
  if (timeInput(from) >= timeInput(to)) return "Thời điểm kết thúc phải sau thời điểm bắt đầu."
  return ""
}

export function resolveSummaryWindow(
  params: URLSearchParams,
  cutoff: string,
  startHour = REVENUE_DAY_START_HOUR,
): SummaryTimeWindow {
  const fromParam = params.get("fromTime") ?? ""
  const toParam = params.get("toTime") ?? ""
  if (fromParam && toParam && !summaryWindowError(fromParam, toParam)) {
    return summaryDateTimeWindow(fromParam, toParam)
  }
  const startParam = params.get("start") ?? ""
  const endParam = params.get("end") ?? ""
  if (isDay(startParam) && isDay(endParam) && startParam <= endParam) {
    return summaryDateTimeWindow(`${startParam}T${startHour}`, `${shiftDay(endParam, 1)}T${startHour}`)
  }
  const monthParam = params.get("month") ?? ""
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) && monthParam <= cutoff.slice(0, 7)) {
    const endDay = monthEnd(monthParam) < cutoff ? monthEnd(monthParam) : cutoff
    return summaryDateTimeWindow(`${monthParam}-01T${startHour}`, `${shiftDay(endDay, 1)}T${startHour}`)
  }
  return defaultSummaryWindow(cutoff, startHour)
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

export function defaultStartHourForEstates(state: RevenueState, estates: string[], day: string): string {
  if (estates.length === 1) return configAt(state, estates[0], day).hour || REVENUE_DAY_START_HOUR
  return REVENUE_DAY_START_HOUR
}

export const SUMMARY_MAX_QUICK_DAYS = 31
export const minuteSpanDays = (window: SummaryTimeWindow) =>
  Math.max(1, Math.ceil((window.toMinute - window.fromMinute) / dayMinutes))
