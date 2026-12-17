import { date } from "./data"
import type { ParkingLotRecord } from "./infra-model"
import { displayTime, parkingVehicles, shiftDay, siteById, vnNow } from "./parking-model"
import type { ExportCell, ExportRow, Workbook } from "./parking-ui"
import {
  DEFAULT_REVENUE_VAT,
  dateCell,
  defaultSapConfigs,
  estateName,
  methods,
  timestampCell,
  totals,
} from "./revenue-model"
import type {
  ExcessRecord,
  LedgerRow,
  RevenueChange,
  RevenueShift,
  RevenueState,
  SapConfig,
} from "./revenue-model"
import { changeRow, groupRows, percentage, selectAmounts } from "./revenue-tables"
import {
  accountingFormExportRows,
  buildRevenueAccountingForm,
  excessRecordExportRow,
  formatSummaryWindow,
  shiftRunState,
} from "./revenue-accounting"
import type { ShiftRunState, SummaryTimeWindow } from "./revenue-accounting"
import { VCR_71_CATALOG } from "./zfi014-catalog"
import type { Zfi014MallEntry, Zfi014MallStatus } from "./zfi014-catalog"
import {
  ZFI014_SAP_HEADER_ROWS,
  buildZfi014AssignmentSheet,
  buildZfi014DataSheet,
  buildZfi014ReconciliationSheet,
  buildZfi014SoLieuSheet,
  buildZfi014TempDoSheet,
} from "./zfi014-sheet-builder"
import type {
  ResolvedZfi014Entry,
  Zfi014CompanySummary,
  Zfi014DocumentSpec,
} from "./zfi014-sheet-builder"

export type { Zfi014MallEntry, Zfi014MallStatus } from "./zfi014-catalog"
export type { ResolvedZfi014Entry, Zfi014CompanySummary, Zfi014DocumentSpec } from "./zfi014-sheet-builder"
export { VCR_71_CATALOG } from "./zfi014-catalog"

export const ZFI014_CONSTANTS = {
  currency: "VND",
  headerText: "Doanh thu TGX",
  customerAccount: "300001749",
  reconAccount: "1310900000",
  revenueAccount: "5117502702",
  vatAccount: "3331100000",
  taxCode: "O4",
  contractType: "9",
  columnCount: 65,
} as const

/** VCR KT-18: ROUNDUP(total / (1 + vatRate/100)) on TTTM total, integer-safe to avoid float drift. */
export function roundUpNet(total: number, vatRate = 10): number {
  const value = Math.round(total)
  if (value <= 0) return 0
  if (vatRate <= 0) return value
  const denom = Math.round((100 + vatRate) * 100)
  const numer = value * 10000
  return Math.floor((numer + denom - 1) / denom)
}

export function sapDate(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return ""
  return `${day.slice(8, 10)}${day.slice(5, 7)}${day.slice(0, 4)}`
}

export function sapContractFields(raw: string): { assignment: string; contract: string } {
  const value = raw.trim()
  if (!value) return { assignment: "", contract: "" }
  if (/^\d+$/.test(value)) {
    return {
      assignment: value.padStart(13, "0"),
      contract: value.replace(/^0+/, "") || "0",
    }
  }
  return { assignment: value, contract: value }
}

export type ParkingLotSapSource = Pick<
  ParkingLotRecord,
  "estateId" | "sapProfitCenter" | "sapBusinessPlace" | "sapContractNumber"
>

export function resolveEstateSap(estate: string, parkingLots?: readonly ParkingLotSapSource[]): SapConfig {
  const fallback = defaultSapConfigs[estate] ?? { mall: "", company: "", branch: "", customer: "" }
  const lot = parkingLots?.find(
    (item) =>
      item.estateId === estate &&
      Boolean(item.sapProfitCenter?.trim() || item.sapBusinessPlace?.trim() || item.sapContractNumber?.trim()),
  )
  return {
    mall: lot?.sapProfitCenter?.trim() || fallback.mall,
    company: fallback.company,
    branch: lot?.sapBusinessPlace?.trim() || fallback.branch,
    customer: lot?.sapContractNumber?.trim() || fallback.customer,
  }
}

export function isSapConfigComplete(config: SapConfig): boolean {
  return Boolean(
    config.mall.trim() &&
      config.company.trim() &&
      config.branch.trim() &&
      config.customer.trim(),
  )
}

function emptyRow(): ExportCell[] {
  return Array.from({ length: ZFI014_CONSTANTS.columnCount }, () => "")
}

export function zfi014HeaderRows(): ExportCell[][] {
  return ZFI014_SAP_HEADER_ROWS.map((row) => [...row])
}

export function buildZfi014DocumentLines(params: {
  day: string
  reference: number
  config: SapConfig & { vat: number }
  totalAmount: number
  docType?: "X1" | "X2"
  text?: string
  allowZero?: boolean
}): ExportCell[][] {
  const { day, reference, config, totalAmount, docType = "X1", allowZero = false } = params
  const amount = Math.abs(Math.round(totalAmount))
  if (amount <= 0 && !allowZero) return []
  const formattedDate = sapDate(day)
  const net = roundUpNet(amount, config.vat)
  const vat = amount - net
  const { assignment, contract } = sapContractFields(config.customer)
  const mall = config.mall.trim()
  const company = config.company.trim()
  const branch = config.branch.trim()
  const itemText = params.text ?? `Doanh Thu TGX ${formattedDate}`
  const customerKey = docType === "X2" ? "11" : "01"
  const glKey = docType === "X2" ? "40" : "50"

  const baseLine = () => {
    const line = emptyRow()
    line[0] = formattedDate
    line[1] = formattedDate
    line[2] = docType
    line[3] = company
    line[4] = ZFI014_CONSTANTS.currency
    line[5] = branch
    line[6] = String(reference)
    line[7] = ZFI014_CONSTANTS.headerText
    line[26] = formattedDate
    line[28] = formattedDate
    line[37] = mall
    line[48] = mall
    line[53] = assignment
    line[54] = itemText
    line[56] = mall
    line[58] = contract
    line[59] = ZFI014_CONSTANTS.contractType
    return line
  }

  const lineCustomer = baseLine()
  lineCustomer[14] = customerKey
  lineCustomer[15] = ZFI014_CONSTANTS.customerAccount
  lineCustomer[17] = ZFI014_CONSTANTS.reconAccount
  lineCustomer[19] = amount

  const lineRevenue = baseLine()
  lineRevenue[14] = glKey
  lineRevenue[15] = ZFI014_CONSTANTS.revenueAccount
  lineRevenue[19] = net
  lineRevenue[20] = ZFI014_CONSTANTS.taxCode

  const lineVat = baseLine()
  lineVat[14] = glKey
  lineVat[15] = ZFI014_CONSTANTS.vatAccount
  lineVat[19] = vat
  lineVat[20] = ZFI014_CONSTANTS.taxCode
  lineVat[22] = net

  return [lineCustomer, lineRevenue, lineVat]
}

const cashIndex = methods.indexOf("Tiền mặt")
const qrIndex = methods.indexOf("QR")

export function cashAndQrTotal(values: ReturnType<typeof totals>): number {
  return (values.moneyByMethod[cashIndex] ?? 0) + (values.moneyByMethod[qrIndex] ?? 0)
}

export function resolveZfi014Entry(entry: Zfi014MallEntry): ResolvedZfi014Entry {
  const mall = entry.mall.trim()
  const company = entry.company.trim()
  const branch = entry.branch.trim()
  const { assignment: assignmentFormatted, contract: contractFormatted } = sapContractFields(entry.assignment)
  const complete = Boolean(mall && company && branch && assignmentFormatted)

  const effectiveTotal =
    entry.status === "free"
      ? 0
      : entry.status === "missing_bcqt"
        ? Math.max(0, Math.round(entry.t2Amount))
        : Math.max(0, Math.round(entry.t1Amount ?? 0))

  const vatRate = entry.vat > 0 ? entry.vat : 10
  const net = roundUpNet(effectiveTotal, vatRate)
  const vatAmount = effectiveTotal - net
  const diffPct =
    entry.t2Amount > 0 && effectiveTotal > 0 && entry.status === "uploaded"
      ? (Math.abs(effectiveTotal - entry.t2Amount) / entry.t2Amount) * 100
      : null

  const warnings: string[] = []
  if (!complete) warnings.push("Chưa khai báo đủ mã SAP")
  if (entry.status === "free") {
    warnings.push("Đang miễn phí · doanh thu = 0, không lập chứng từ")
  } else if (entry.status === "missing_bcqt") {
    warnings.push(
      effectiveTotal > 0
        ? "Chưa upload BCQT · tạm lấy số ngày T-2"
        : "Chưa upload BCQT và T-2 = 0 · bỏ qua khi upload",
    )
  } else if (effectiveTotal === 0) {
    warnings.push("Doanh thu = 0 · lọc bỏ khỏi 3.TEMP DO")
  } else if (diffPct !== null && diffPct > 30) {
    warnings.push("Chênh lệch > 30% so với T-2 · cần BQL rà soát")
  }

  return {
    ...entry,
    mall,
    company,
    branch,
    effectiveTotal,
    net,
    vatAmount,
    assignmentFormatted,
    contractFormatted,
    complete,
    willPost: complete && effectiveTotal > 0,
    diffPct,
    warnings,
  }
}

export function summarizeZfi014Entries(resolved: ResolvedZfi014Entry[]): {
  companies: Zfi014CompanySummary[]
  grand: Zfi014CompanySummary
} {
  const empty = (company: string): Zfi014CompanySummary => ({
    company,
    mallCount: 0,
    uploadedCount: 0,
    fallbackT2Count: 0,
    freeCount: 0,
    incompleteCount: 0,
    docCount: 0,
    lineCount: 0,
    totalCashQr: 0,
    totalNet: 0,
    totalVat: 0,
  })
  const map = new Map<string, Zfi014CompanySummary>()
  const grand = empty("TỔNG CỘNG")

  for (const row of resolved) {
    const key = row.company || "Chưa khai báo"
    const bucket = map.get(key) ?? empty(key)
    map.set(key, bucket)
    for (const target of [bucket, grand]) {
      target.mallCount += 1
      if (row.status === "uploaded") target.uploadedCount += 1
      else if (row.status === "missing_bcqt") target.fallbackT2Count += 1
      else target.freeCount += 1
      if (!row.complete) target.incompleteCount += 1
      if (row.willPost) {
        target.docCount += 1
        target.lineCount += 3
        target.totalCashQr += row.effectiveTotal
        target.totalNet += row.net
        target.totalVat += row.vatAmount
      }
    }
  }

  const companies = [...map.values()].sort((a, b) => a.company.localeCompare(b.company))
  return { companies, grand }
}

export function buildCmsZfi014Entries(params: {
  state: RevenueState
  ledger: LedgerRow[]
  scopedLedger: LedgerRow[]
  estates: string[]
  days: string[]
  statusOverrides?: Record<string, Zfi014MallStatus>
  parkingLots?: readonly ParkingLotSapSource[]
}): Zfi014MallEntry[] {
  const { state, ledger, scopedLedger, estates: estateIds, days, statusOverrides, parkingLots } = params
  const byEstateDay = groupRows(scopedLedger, (row) => `${row.estate}/${row.revenueDay}`)
  const allByEstateDay = groupRows(ledger, (row) => `${row.estate}/${row.revenueDay}`)
  const sortedDays = [...days].sort()
  const entries: Zfi014MallEntry[] = []
  let stt = 0

  for (const day of sortedDays) {
    const prevDay = shiftDay(day, -1)
    for (const estate of estateIds) {
      stt += 1
      const sap = resolveEstateSap(estate, parkingLots)
      const dayRows = byEstateDay.get(`${estate}/${day}`) ?? []
      const sum = totals(dayRows)
      const cash = sum.moneyByMethod[cashIndex] ?? 0
      const qr = sum.moneyByMethod[qrIndex] ?? 0
      const hasT1Data = dayRows.length > 0
      const t1Amount = hasT1Data ? cash + qr : null
      const prevSum = totals(allByEstateDay.get(`${estate}/${prevDay}`) ?? [])
      const t2Amount = cashAndQrTotal(prevSum)

      const override =
        statusOverrides?.[`${sap.mall}/${day}`] ??
        statusOverrides?.[sap.mall] ??
        statusOverrides?.[`${estate}/${day}`] ??
        statusOverrides?.[estate]

      const status: Zfi014MallStatus =
        override ?? (!hasT1Data && t2Amount > 0 ? "missing_bcqt" : "uploaded")

      entries.push({
        stt,
        day,
        mall: sap.mall,
        name: estateName(estate),
        company: sap.company,
        branch: sap.branch,
        assignment: sap.customer,
        vat: DEFAULT_REVENUE_VAT,
        t1Cash: cash,
        t1Qr: qr,
        t1Amount,
        t2Amount,
        status,
        estateId: estate,
        fromCms: true,
      })
    }
  }
  return entries
}

export function buildVcr71Zfi014Entries(params: {
  day: string
  cmsEntries?: Zfi014MallEntry[]
  mergeCms?: boolean
  statusOverrides?: Record<string, Zfi014MallStatus>
}): Zfi014MallEntry[] {
  const { day, cmsEntries = [], mergeCms = false, statusOverrides } = params
  const cmsByMall = new Map(
    cmsEntries.filter((item) => item.day === day && item.mall).map((item) => [item.mall, item]),
  )

  return VCR_71_CATALOG.map((item) => {
    const cms = mergeCms ? cmsByMall.get(item.mall) : undefined
    const t1Amount = cms ? cms.t1Amount : item.sampleT1
    const t2Amount = cms ? cms.t2Amount : item.sampleT2
    const override = statusOverrides?.[`${item.mall}/${day}`] ?? statusOverrides?.[item.mall]
    const defaultStatus: Zfi014MallStatus =
      t1Amount === null ? "missing_bcqt" : t1Amount === 0 && t2Amount === 0 ? "free" : "uploaded"

    return {
      stt: item.stt,
      day,
      mall: item.mall,
      name: item.name,
      company: item.company,
      branch: item.branch,
      assignment: item.assignment,
      vat: item.vat,
      t1Cash: cms?.t1Cash,
      t1Qr: cms?.t1Qr,
      t1Amount,
      t2Amount,
      status: override ?? defaultStatus,
      estateId: cms?.estateId,
      fromCms: Boolean(cms),
    }
  })
}

export type Zfi014ExportMode = "cms" | "vcr71"

export interface Zfi014ExportInput {
  state: RevenueState
  ledger: LedgerRow[]
  scopedLedger: LedgerRow[]
  estates: string[]
  days: string[]
  adjustments: RevenueChange[]
  actor: string
  exportedAt?: number
  mode?: Zfi014ExportMode
  entries?: Zfi014MallEntry[]
  statusOverrides?: Record<string, Zfi014MallStatus>
  mergeCmsIntoVcr71?: boolean
  parkingLots?: readonly ParkingLotSapSource[]
}

export function buildZfi014Workbook(input: Zfi014ExportInput): Workbook {
  const {
    state,
    ledger,
    scopedLedger,
    estates: estateIds,
    days,
    adjustments,
    actor,
    exportedAt = vnNow(),
    mode = "cms",
    entries: explicitEntries,
    statusOverrides,
    mergeCmsIntoVcr71 = false,
    parkingLots,
  } = input

  const sortedDays = [...days].sort()
  const primaryDay = sortedDays[sortedDays.length - 1] ?? ""

  const rawEntries: Zfi014MallEntry[] =
    explicitEntries ??
    (mode === "vcr71"
      ? buildVcr71Zfi014Entries({
          day: primaryDay,
          cmsEntries: mergeCmsIntoVcr71
            ? buildCmsZfi014Entries({
                state,
                ledger,
                scopedLedger,
                estates: estateIds,
                days: primaryDay ? [primaryDay] : [],
                parkingLots,
              })
            : [],
          mergeCms: mergeCmsIntoVcr71,
          statusOverrides,
        })
      : buildCmsZfi014Entries({
          state,
          ledger,
          scopedLedger,
          estates: estateIds,
          days: sortedDays,
          statusOverrides,
          parkingLots,
        }))

  const resolved = rawEntries.map(resolveZfi014Entry)
  const { companies, grand } = summarizeZfi014Entries(resolved)

  const data2Docs: Zfi014DocumentSpec[] = []
  const tempDoDocs: Zfi014DocumentSpec[] = []
  let data2Ref = 0
  let tempDoRef = 0

  for (const entry of resolved) {
    const formattedDate = sapDate(entry.day)
    const itemText = `Doanh Thu TGX ${formattedDate}`
    if (entry.complete) {
      data2Ref += 1
      data2Docs.push({
        day: entry.day,
        formattedDate,
        reference: data2Ref,
        docType: "X1",
        company: entry.company,
        branch: entry.branch,
        mall: entry.mall,
        assignment: entry.assignmentFormatted,
        contract: entry.contractFormatted,
        totalAmount: entry.effectiveTotal,
        netAmount: entry.net,
        vatAmount: entry.vatAmount,
        itemText,
      })
    }
    if (entry.willPost) {
      tempDoRef += 1
      tempDoDocs.push({
        day: entry.day,
        formattedDate,
        reference: tempDoRef,
        docType: "X1",
        company: entry.company,
        branch: entry.branch,
        mall: entry.mall,
        assignment: entry.assignmentFormatted,
        contract: entry.contractFormatted,
        totalAmount: entry.effectiveTotal,
        netAmount: entry.net,
        vatAmount: entry.vatAmount,
        itemText,
      })
    }
  }

  const effectiveDays = [...new Set(resolved.map((row) => row.day).filter(Boolean))].sort()
  const data2DateText = sapDate(effectiveDays[effectiveDays.length - 1] ?? primaryDay)
  const modeLabel =
    mode === "vcr71" || (explicitEntries && explicitEntries.length >= 71)
      ? `Đủ 71 TTTM Vincom Retail (Công ty 1141 & 1142)`
      : `Theo phạm vi CMS đang lọc (${resolved.length} bản ghi)`

  const workbook: Workbook = {
    "3.TEMP DO": buildZfi014TempDoSheet(tempDoDocs, { active: true, tabColor: "92D050" }),
    "2.data": buildZfi014DataSheet(data2Docs, data2DateText),
    "1.so lieu": buildZfi014SoLieuSheet(resolved),
    "DS assignment": buildZfi014AssignmentSheet(resolved),
    "DoiChieu_SAP": buildZfi014ReconciliationSheet({
      days: effectiveDays.length ? effectiveDays : sortedDays,
      modeLabel,
      actor,
      exportedAtText: displayTime(exportedAt),
      companies,
      grand,
    }),
  }

  const x2Docs: Zfi014DocumentSpec[] = []
  let x2Ref = 0
  for (const item of adjustments) {
    const deltaCashQr =
      (item.delta.moneyByMethod[cashIndex] ?? 0) + (item.delta.moneyByMethod[qrIndex] ?? 0)
    if (!deltaCashQr) continue
    const sap = resolveEstateSap(item.estate, parkingLots)
    if (!isSapConfigComplete(sap)) continue
    x2Ref += 1
    const absAmount = Math.abs(Math.round(deltaCashQr))
    const net = roundUpNet(absAmount, DEFAULT_REVENUE_VAT)
    const vat = absAmount - net
    const { assignment, contract } = sapContractFields(sap.customer)
    x2Docs.push({
      day: item.recorded,
      formattedDate: sapDate(item.recorded),
      reference: x2Ref,
      docType: deltaCashQr < 0 ? "X2" : "X1",
      company: sap.company.trim(),
      branch: sap.branch.trim(),
      mall: sap.mall.trim(),
      assignment,
      contract,
      totalAmount: absAmount,
      netAmount: net,
      vatAmount: vat,
      itemText: `Dieu chinh TGX ${sapDate(item.origin)}`,
    })
  }
  if (x2Docs.length > 0) {
    workbook["DieuChinh_X2"] = buildZfi014TempDoSheet(x2Docs, { tabColor: "FFC000" })
  }

  return workbook
}

function summaryMethodColumns(values: ReturnType<typeof totals>): ExportRow {
  return {
    "Tiền mặt (₫)": values.moneyByMethod[0] ?? 0,
    "QR (₫)": values.moneyByMethod[1] ?? 0,
    "VSmartPay (₫)": values.moneyByMethod[2] ?? 0,
    "VinClub (₫)": values.moneyByMethod[3] ?? 0,
  }
}

export function summaryShiftRow(
  shift: RevenueShift,
  rows: LedgerRow[],
  showEstate: boolean,
  runState?: ShiftRunState,
): ExportRow {
  const summary = totals(rows)
  const lostCard = rows.filter((row) => row.source === "MT").reduce((acc, row) => acc + row.revenue, 0)
  const cashQr = cashAndQrTotal(summary)
  return {
    "Ngày doanh thu": dateCell(shift.day),
    ...(showEstate ? { "Công ty PnL": estateName(shift.estate) } : {}),
    "Bãi xe": siteById(shift.site)?.label ?? shift.site,
    "Ca": shift.name,
    ...(runState ? { "Trạng thái ca": runState } : {}),
    "Số lượt": summary.count,
    "Doanh thu (₫)": summary.revenue,
    "Mất thẻ (₫)": lostCard,
    "Chưa VAT (₫)": summary.net,
    "VAT (₫)": summary.vat,
    ...summaryMethodColumns(summary),
    "Tiền mặt + QR (₫)": cashQr,
    "Voucher (₫)": summary.debt,
    "Thất thu (₫)": summary.lost,
    "Tiền thừa (₫)": summary.excess,
  }
}

export interface RevenueSummaryExportInput {
  state: RevenueState
  scopedLedger: LedgerRow[]
  shifts: RevenueShift[]
  estates: string[]
  siteFilter: string
  days: string[]
  cutoff: string
  adjustments: RevenueChange[]
  actor: string
  exportedAt?: number
  window?: SummaryTimeWindow
  includesRunningShift?: boolean
  excessRecords?: ExcessRecord[]
  parkingLots?: readonly ParkingLotSapSource[]
}

export function buildRevenueSummaryWorkbook(input: RevenueSummaryExportInput): Workbook {
  const {
    state,
    scopedLedger,
    shifts,
    estates: estateIds,
    siteFilter,
    days,
    cutoff,
    adjustments,
    actor,
    exportedAt = vnNow(),
    window: summaryWindow,
    includesRunningShift = false,
    excessRecords = [],
    parkingLots,
  } = input
  const sortedDays = [...days].sort()
  const byEstateDay = groupRows(scopedLedger, (row) => `${row.estate}/${row.revenueDay}`)
  const byShift = groupRows(scopedLedger, (row) => row.shiftId)

  const accountingRows = accountingFormExportRows(buildRevenueAccountingForm(scopedLedger))

  const detailSummaryRows: ExportRow[] = []
  let totalNetZfi = 0
  let totalVatZfi = 0

  for (const day of [...sortedDays].reverse()) {
    for (const estate of estateIds) {
      const sap = resolveEstateSap(estate, parkingLots)
      const rows = byEstateDay.get(`${estate}/${day}`) ?? []
      const sum = totals(rows)
      const lostCard = rows.filter((row) => row.source === "MT").reduce((acc, row) => acc + row.revenue, 0)
      const reservation = rows.filter((row) => row.source === "DC").reduce((acc, row) => acc + row.revenue, 0)
      const cashQr = cashAndQrTotal(sum)
      const netZfi = roundUpNet(cashQr, DEFAULT_REVENUE_VAT)
      const vatZfi = cashQr - netZfi
      totalNetZfi += netZfi
      totalVatZfi += vatZfi
      detailSummaryRows.push({
        "Mã TTTM": sap.mall || "Chưa khai báo",
        "Công ty PnL / TTTM": estateName(estate),
        "Ngày doanh thu": dateCell(day),
        "Số hợp đồng": sapContractFields(sap.customer).contract || "Chưa khai báo",
        "Số lượt": sum.count,
        ...selectAmounts(sum, ["gross", "reduction", "revenue"]),
        "Chưa VAT (₫)": netZfi,
        "VAT (₫)": vatZfi,
        "Vé âm / Voucher (₫)": sum.debt,
        "Tiền thừa (₫)": sum.excess,
        "Mất / hỏng thẻ (₫)": lostCard,
        "Đặt chỗ trước (₫)": reservation,
        ...summaryMethodColumns(sum),
        "Tổng tiền mặt + QR (₫)": cashQr,
        "Tiền thực nhận (₫)": sum.collected,
        "Thất thu (₫)": sum.lost,
        "Tỷ lệ thất thu": percentage(sum.lost, sum.revenue),
      })
    }
  }

  const grandTotal = totals(scopedLedger)
  const grandLostCard = scopedLedger
    .filter((row) => row.source === "MT")
    .reduce((sum, row) => sum + row.revenue, 0)
  const grandReservation = scopedLedger
    .filter((row) => row.source === "DC")
    .reduce((sum, row) => sum + row.revenue, 0)
  const grandCashQr = cashAndQrTotal(grandTotal)

  const summaryRows: ExportRow[] = [
    {
      "Mã TTTM": "—",
      "Công ty PnL / TTTM": "Tổng cộng",
      "Ngày doanh thu": summaryWindow
        ? formatSummaryWindow(summaryWindow)
        : sortedDays.length
          ? `${date(sortedDays[0])} – ${date(sortedDays[sortedDays.length - 1])}`
          : "—",
      "Số hợp đồng": "—",
      "Số lượt": grandTotal.count,
      ...selectAmounts(grandTotal, ["gross", "reduction", "revenue"]),
      "Chưa VAT (₫)": totalNetZfi,
      "VAT (₫)": totalVatZfi,
      "Vé âm / Voucher (₫)": grandTotal.debt,
      "Tiền thừa (₫)": grandTotal.excess,
      "Mất / hỏng thẻ (₫)": grandLostCard,
      "Đặt chỗ trước (₫)": grandReservation,
      ...summaryMethodColumns(grandTotal),
      "Tổng tiền mặt + QR (₫)": grandCashQr,
      "Tiền thực nhận (₫)": grandTotal.collected,
      "Thất thu (₫)": grandTotal.lost,
      "Tỷ lệ thất thu": percentage(grandTotal.lost, grandTotal.revenue),
    },
    ...detailSummaryRows,
  ]

  const shiftRows = [...shifts]
    .sort((a, b) => b.day.localeCompare(a.day) || a.estate.localeCompare(b.estate) || a.site.localeCompare(b.site) || a.name.localeCompare(b.name))
    .map((shift) => summaryShiftRow(shift, byShift.get(shift.id) ?? [], true, shiftRunState(shift, cutoff, exportedAt)))

  const vehicleRows: ExportRow[] = estateIds.flatMap((estate) => {
    const sap = resolveEstateSap(estate, parkingLots)
    const estateRows = scopedLedger.filter((row) => row.estate === estate)
    return parkingVehicles.map((vehicle) => {
      const rows = estateRows.filter((row) => row.vehicle === vehicle)
      const sum = totals(rows)
      const lostCard = rows.filter((row) => row.source === "MT").reduce((acc, row) => acc + row.revenue, 0)
      const reservation = rows.filter((row) => row.source === "DC").reduce((acc, row) => acc + row.revenue, 0)
      return {
        "Mã TTTM": sap.mall || "Chưa khai báo",
        "Công ty PnL / TTTM": estateName(estate),
        "Loại phương tiện": vehicle,
        "Số lượt tính doanh thu": sum.count,
        "Doanh thu (₫)": sum.revenue,
        "Vé âm / Voucher (₫)": sum.debt,
        "Tiền thừa (₫)": sum.excess,
        "Mất / hỏng thẻ (₫)": lostCard,
        "Đặt chỗ trước (₫)": reservation,
        ...summaryMethodColumns(sum),
        "Tổng tiền mặt + QR (₫)": cashAndQrTotal(sum),
        "Thất thu (₫)": sum.lost,
      }
    })
  })

  const startDay = sortedDays[0] ?? cutoff
  const endDay = sortedDays[sortedDays.length - 1] ?? cutoff
  const debtRows: ExportRow[] = [
    ...scopedLedger.filter((row) => row.debt > 0).map((row) => ({
      "Loại": "Phát sinh",
      "Ngày": dateCell(row.revenueDay),
      "Công ty PnL": estateName(row.estate),
      "Đơn vị": row.voucher?.recipient?.name ?? row.voucher?.unit ?? "Chưa xác định",
      "Chứng từ": row.id,
      "Số tiền (₫)": row.debt,
    })),
    ...state.payments
      .filter((row) => !row.canceled && row.day >= startDay && row.day <= endDay && estateIds.some((id) => row.unit.startsWith(`${id}-`) || row.unit.startsWith(`DEMO-${id}-`)))
      .map((row) => ({
        "Loại": "Đã thanh toán",
        "Ngày": dateCell(row.day),
        "Công ty PnL": estateIds.find((id) => row.unit.startsWith(`${id}-`) || row.unit.startsWith(`DEMO-${id}-`))
          ? estateName(estateIds.find((id) => row.unit.startsWith(`${id}-`) || row.unit.startsWith(`DEMO-${id}-`))!)
          : "—",
        "Đơn vị": row.unit,
        "Chứng từ": row.document,
        "Số tiền (₫)": row.amount,
      })),
  ]

  const workbook: Workbook = {
    "ThongTin": [
      {
        "Báo cáo": "Báo cáo doanh thu tổng hợp vãng lai (Phiếu kế toán & Chi tiết ca)",
        "Khoảng thời gian": summaryWindow ? formatSummaryWindow(summaryWindow) : `${date(startDay)} – ${date(endDay)}`,
        "Từ ngày doanh thu": dateCell(startDay),
        "Đến ngày doanh thu": dateCell(endDay),
        "Số liệu tự động chốt đến": dateCell(cutoff),
        "Gồm ca đang chạy": includesRunningShift ? "Có (gần thời gian thực · bãi mất kết nối chỉ có ca đã đóng)" : "Không (chỉ ca đã chốt)",
        "Công ty PnL": estateIds.map(estateName).join(", "),
        "Bãi xe": siteFilter ? siteFilter.split("|").map((id) => siteById(id)?.label ?? id).join(", ") : "Tất cả bãi xe",
        "Người xuất": actor,
        "Thời điểm xuất": timestampCell(exportedAt),
      },
    ],
    "0-PhieuKeToan": accountingRows,
    "1-TongHopTTTM": summaryRows,
    "2-ChiTietTheoCa": shiftRows,
    "3-TheoLoaiXe": vehicleRows,
    "4-CongNoVoucher": debtRows,
    ...(adjustments.length ? { "5-DieuChinhSauChot": adjustments.map(changeRow) } : {}),
    ...(excessRecords.length ? { "6-BienBanTienThua": excessRecords.map(excessRecordExportRow) } : {}),
  }

  return workbook
}
