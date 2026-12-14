import { date, estates } from "./data"
import { cardRegionOptions, demoRegionCodes, regionName, unclassifiedRegion } from "./card-regions"
import type { ParkingLotRecord } from "./infra-model"
import { siteById, vnNow } from "./parking-model"
import type { ExportRow, StyledCell, StyledCellStyle, StyledRow, StyledSheet, Workbook } from "./parking-ui"
import { REVENUE_LINE_TYPE, buildRevenueAccountingForm, formatSummaryWindow } from "./revenue-accounting"
import type { SummaryTimeWindow } from "./revenue-accounting"
import { dateCell, defaultSapConfigs, estateName, timestampCell } from "./revenue-model"
import type { LedgerRow, RevenueState } from "./revenue-model"
import { sapContractFields } from "./revenue-zfi014"

export const REVENUE_MALL_MODELS = ["VMM", "VCC", "VCP", "VC+", "HOChung"] as const
export type RevenueMallModel = (typeof REVENUE_MALL_MODELS)[number]
export type ConsolidatedGroupBy = "region" | "model" | "flat"

export interface ConsolidatedRevenueMetrics {
  transientRevenue: number
  vinpearlDeduction: number
  negativeTicket: number
  excessCash: number
  lostCardFee: number
  kioskTopup: number
  kioskRefund: number
  cashTotal: number
  qrTotal: number
  cashAndQr: number
  receivableExclNegative: number
  actualRevenueInclNegative: number
}

export interface ConsolidatedRevenueRow extends ConsolidatedRevenueMetrics {
  siteId: string
  siteName: string
  siteLabel: string
  estateId: string
  estateName: string
  regionCode: string
  regionName: string
  model: RevenueMallModel
  mallCode: string
  reportDateLabel: string
  reportExcelDate: string
  contractNumber: string
}

export interface ConsolidatedRevenueGroup {
  key: string
  label: string
  rows: ConsolidatedRevenueRow[]
  totals: ConsolidatedRevenueMetrics
}

const DEFAULT_SITE_VCR_META: Readonly<Record<string, { model: RevenueMallModel; mallCode: string }>> = {
  "A:0": { model: "VMM", mallCode: "421003" },
  "A:1": { model: "VCC", mallCode: "421001" },
  "A:2": { model: "VCP", mallCode: "421009" },
  "B:0": { model: "VMM", mallCode: "421020" },
  "B:1": { model: "VMM", mallCode: "421021" },
  "B:2": { model: "VCP", mallCode: "421004" },
  "C:0": { model: "VCP", mallCode: "421078" },
  "C:1": { model: "VC+", mallCode: "421084" },
  "C:2": { model: "HOChung", mallCode: "421082" },
}

const EXCEL_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const

export function emptyConsolidatedMetrics(): ConsolidatedRevenueMetrics {
  return {
    transientRevenue: 0,
    vinpearlDeduction: 0,
    negativeTicket: 0,
    excessCash: 0,
    lostCardFee: 0,
    kioskTopup: 0,
    kioskRefund: 0,
    cashTotal: 0,
    qrTotal: 0,
    cashAndQr: 0,
    receivableExclNegative: 0,
    actualRevenueInclNegative: 0,
  }
}

export function addConsolidatedMetrics(
  target: ConsolidatedRevenueMetrics,
  source: ConsolidatedRevenueMetrics,
): void {
  target.transientRevenue += source.transientRevenue
  target.vinpearlDeduction += source.vinpearlDeduction
  target.negativeTicket += source.negativeTicket
  target.excessCash += source.excessCash
  target.lostCardFee += source.lostCardFee
  target.kioskTopup += source.kioskTopup
  target.kioskRefund += source.kioskRefund
  target.cashTotal += source.cashTotal
  target.qrTotal += source.qrTotal
  target.cashAndQr += source.cashAndQr
  target.receivableExclNegative += source.receivableExclNegative
  target.actualRevenueInclNegative += source.actualRevenueInclNegative
}

export function resolveSiteRegionCode(
  siteId: string,
  parkingLots?: readonly Pick<ParkingLotRecord, "id" | "regionCode">[],
): string {
  return parkingLots?.find((lot) => lot.id === siteId)?.regionCode ?? demoRegionCodes[siteId] ?? unclassifiedRegion
}

export function resolveSiteMetadata(
  site: { id: string; estate: string; name: string; label?: string },
  _state: RevenueState,
  _day: string,
  parkingLots?: readonly Pick<ParkingLotRecord, "id" | "name" | "regionCode" | "sapProfitCenter" | "sapContractNumber">[],
) {
  const lot = parkingLots?.find((item) => item.id === site.id)
  const config = defaultSapConfigs[site.estate] ?? { mall: "", company: "", branch: "", customer: "" }
  const defaultMeta = DEFAULT_SITE_VCR_META[site.id]
  const regionCode = resolveSiteRegionCode(site.id, parkingLots)
  const model: RevenueMallModel = defaultMeta?.model ?? "VCP"
  const mallCode = lot?.sapProfitCenter?.trim() || defaultMeta?.mallCode || config.mall || "—"
  const contractNumber = lot?.sapContractNumber?.trim() || sapContractFields(config.customer).contract || "0"
  const siteName = lot?.name?.trim() || site.name
  const company = estates.find((item) => item.id === site.estate)
  const siteLabel = site.label ?? `${siteName} · ${company?.short ?? site.estate}`
  return {
    siteName,
    siteLabel,
    estateName: company?.name ?? estateName(site.estate),
    regionCode,
    regionName: regionName(regionCode),
    model,
    mallCode,
    contractNumber,
  }
}

function formatExcelReportDateKey(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day
  const year = day.slice(0, 4)
  const monthIdx = Number(day.slice(5, 7)) - 1
  const dayNum = Number(day.slice(8, 10))
  const monthAbbr = EXCEL_MONTHS[monthIdx] ?? day.slice(5, 7)
  return `${monthAbbr} ${dayNum} ${year} 12:00AM`
}

export function buildConsolidatedRevenueRows(params: {
  scopedLedger: LedgerRow[]
  sites: ReadonlyArray<{ id: string; estate: string; name: string; label?: string }>
  state: RevenueState
  days: string[]
  cutoff: string
  parkingLots?: readonly Pick<ParkingLotRecord, "id" | "name" | "regionCode" | "sapProfitCenter" | "sapContractNumber">[]
}): { rows: ConsolidatedRevenueRow[]; totals: ConsolidatedRevenueMetrics } {
  const { scopedLedger, sites, state, days, cutoff, parkingLots } = params
  const sortedDays = [...days].sort()
  const primaryDay = sortedDays[sortedDays.length - 1] ?? cutoff
  const reportDateLabel =
    sortedDays.length <= 1
      ? date(primaryDay)
      : `${date(sortedDays[0]).slice(0, 5)} – ${date(primaryDay)}`
  const reportExcelDate = formatExcelReportDateKey(primaryDay)

  const ledgerBySite = new Map<string, LedgerRow[]>()
  for (const row of scopedLedger) {
    const list = ledgerBySite.get(row.site)
    if (list) list.push(row)
    else ledgerBySite.set(row.site, [row])
  }

  const rows: ConsolidatedRevenueRow[] = sites.map((site) => {
    const siteRows = ledgerBySite.get(site.id) ?? []
    const form = buildRevenueAccountingForm(siteRows)
    const serviceTotal = form.find((line) => line.lineType === REVENUE_LINE_TYPE.SERVICE_TOTAL)
    const lostCard = form.find((line) => line.lineType === REVENUE_LINE_TYPE.LOST_CARD)
    const reservation = form.find((line) => line.lineType === REVENUE_LINE_TYPE.RESERVATION)
    const total = form.find((line) => line.lineType === REVENUE_LINE_TYPE.TOTAL)

    const transientRevenue =
      ((serviceTotal?.revenue ?? 0) -
        (serviceTotal?.vfDiscount ?? 0) -
        (serviceTotal?.voucherDiscount ?? 0)) +
      (reservation?.revenue ?? 0)
    const vinpearlDeduction = 0
    const negativeTicket = serviceTotal?.manualVoucherDiscount ?? 0
    const excessCash = serviceTotal?.arisingChange ?? 0
    const lostCardFee = lostCard?.totalPaid ?? 0
    const kioskTopup = 0
    const kioskRefund = 0
    const cashTotal = total?.cash ?? 0
    const qrTotal =
      (total?.bank ?? 0) +
      (total?.vpoint ?? 0) +
      (total?.payoo ?? 0) +
      (total?.paymentCard ?? 0)
    const cashAndQr = cashTotal + qrTotal
    const receivableExclNegative =
      transientRevenue -
      vinpearlDeduction -
      negativeTicket +
      excessCash +
      lostCardFee +
      kioskTopup -
      kioskRefund
    const actualRevenueInclNegative = receivableExclNegative + negativeTicket

    const meta = resolveSiteMetadata(site, state, primaryDay, parkingLots)
    return {
      siteId: site.id,
      siteName: meta.siteName,
      siteLabel: meta.siteLabel,
      estateId: site.estate,
      estateName: meta.estateName,
      regionCode: meta.regionCode,
      regionName: meta.regionName,
      model: meta.model,
      mallCode: meta.mallCode,
      reportDateLabel,
      reportExcelDate,
      contractNumber: meta.contractNumber,
      transientRevenue,
      vinpearlDeduction,
      negativeTicket,
      excessCash,
      lostCardFee,
      kioskTopup,
      kioskRefund,
      cashTotal,
      qrTotal,
      cashAndQr,
      receivableExclNegative,
      actualRevenueInclNegative,
    }
  })

  rows.sort(
    (a, b) =>
      REVENUE_MALL_MODELS.indexOf(a.model) - REVENUE_MALL_MODELS.indexOf(b.model) ||
      a.mallCode.localeCompare(b.mallCode, "vi", { numeric: true }) ||
      a.siteName.localeCompare(b.siteName, "vi"),
  )

  const totals = emptyConsolidatedMetrics()
  for (const row of rows) addConsolidatedMetrics(totals, row)

  return { rows, totals }
}

export function groupConsolidatedRows(
  rows: readonly ConsolidatedRevenueRow[],
  groupBy: ConsolidatedGroupBy,
): ConsolidatedRevenueGroup[] {
  if (groupBy === "flat") {
    const totals = emptyConsolidatedMetrics()
    rows.forEach((row) => addConsolidatedMetrics(totals, row))
    return rows.length ? [{ key: "all", label: "Tất cả TTTM / Bãi xe", rows: [...rows], totals }] : []
  }

  if (groupBy === "model") {
    const groups: ConsolidatedRevenueGroup[] = []
    for (const model of REVENUE_MALL_MODELS) {
      const groupRows = rows.filter((row) => row.model === model)
      if (!groupRows.length) continue
      const totals = emptyConsolidatedMetrics()
      groupRows.forEach((row) => addConsolidatedMetrics(totals, row))
      groups.push({ key: model, label: model, rows: groupRows, totals })
    }
    return groups
  }

  const groups: ConsolidatedRevenueGroup[] = []
  for (const option of cardRegionOptions) {
    const groupRows = rows.filter((row) => row.regionCode === option.value)
    if (!groupRows.length) continue
    const totals = emptyConsolidatedMetrics()
    groupRows.forEach((row) => addConsolidatedMetrics(totals, row))
    groups.push({ key: option.value, label: option.label, rows: groupRows, totals })
  }
  return groups
}

export const CONSOLIDATED_EXCEL_HEADERS = [
  "Mo Hinh",
  "Thông tin",
  "Mô hình",
  "Mã TTTM",
  "Tên TTTM",
  "Ngày báo cáo",
  "Số HĐ",
  "Color",
  "Tổng doanh thu (vãng lai) thẻ từ và vé giấy",
  "Số tiền giảm trừ do không thu được của khách hàng Vinpearl",
  "Vé âm ",
  "Tiền thừa",
  "Mất gãy",
  "Số tiền nạp cây TGX thông minh RC",
  "Số tiền cây trả lại trong ngày của xe thông minh (Áp dụng RC)",
  "Tổng tiền mặt",
  "Tổng tiền QR code",
  "Tổng tiền mặt + Tổng QR Code",
  "Tổng tiền doanh thu phải thu không bao gồm Vé âm",
  "Doanh thu thực tế ghi nhận gồm cả Vé âm",
] as const

const EXCEL_NUM_FMT = "#,##0;(#,##0);-"

export function buildConsolidatedExcelWorkbook(input: {
  rows: readonly ConsolidatedRevenueRow[]
  totals: ConsolidatedRevenueMetrics
  estates: readonly string[]
  regions: readonly string[]
  sites: readonly string[]
  window: SummaryTimeWindow
  actor: string
  exportedAt?: number
}): Workbook {
  const {
    rows,
    totals,
    estates: selectedEstates,
    regions: selectedRegions,
    sites: selectedSites,
    window: summaryWindow,
    actor,
    exportedAt = vnNow(),
  } = input

  const styles: Record<string, StyledCellStyle> = {
    header: {
      font: { name: "Arial", size: 10, bold: true, color: "000000" },
      fill: "FFFF00",
      border: "thin",
      align: { h: "center", v: "center", wrap: true },
    },
    text: {
      font: { name: "Arial", size: 10 },
      border: "thin",
      align: { h: "left", v: "center" },
    },
    center: {
      font: { name: "Arial", size: 10 },
      border: "thin",
      align: { h: "center", v: "center" },
    },
    mergedModel: {
      font: { name: "Arial", size: 10, bold: true },
      border: "thin",
      align: { h: "center", v: "center" },
    },
    num: {
      font: { name: "Arial", size: 10 },
      border: "thin",
      align: { h: "right", v: "center" },
      numFmt: EXCEL_NUM_FMT,
    },
    totalLabel: {
      font: { name: "Arial", size: 10, bold: true },
      fill: "F3F4F6",
      border: { top: "medium", bottom: "thin", left: "thin", right: "thin" },
      align: { h: "left", v: "center" },
    },
    totalNum: {
      font: { name: "Arial", size: 10, bold: true },
      fill: "F3F4F6",
      border: { top: "medium", bottom: "thin", left: "thin", right: "thin" },
      align: { h: "right", v: "center" },
      numFmt: EXCEL_NUM_FMT,
    },
  }

  const sheetRows: StyledRow[] = []
  const headerCells: Record<number, StyledCell> = {}
  CONSOLIDATED_EXCEL_HEADERS.forEach((label, colIdx) => {
    headerCells[colIdx] = { v: label, t: "s", s: "header" }
  })
  sheetRows.push({ height: 42, cells: headerCells })

  const merges: string[] = []
  let runStart = 0
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const excelRow = i + 2
    const infoKey = `${row.model}${row.mallCode}${row.reportExcelDate}`
    const contractVal = /^\d+$/.test(row.contractNumber) ? Number(row.contractNumber) : row.contractNumber

    const cells: Record<number, StyledCell> = {
      0: { v: row.model, t: "s", s: "mergedModel" },
      1: { v: infoKey, t: "s", s: "text" },
      2: { v: row.model, t: "s", s: "center" },
      3: { v: /^\d+$/.test(row.mallCode) ? Number(row.mallCode) : row.mallCode, s: "center" },
      4: { v: row.siteName, t: "s", s: "text" },
      5: { v: row.reportDateLabel, t: "s", s: "center" },
      6: { v: contractVal, s: typeof contractVal === "number" ? "center" : "text" },
      7: { v: true, t: "b", s: "center" },
      8: { v: row.transientRevenue, s: "num" },
      9: { v: row.vinpearlDeduction, s: "num" },
      10: { v: row.negativeTicket, s: "num" },
      11: { v: row.excessCash, s: "num" },
      12: { v: row.lostCardFee, s: "num" },
      13: { v: row.kioskTopup, s: "num" },
      14: { v: row.kioskRefund, s: "num" },
      15: { v: row.cashTotal, s: "num" },
      16: { v: row.qrTotal, s: "num" },
      17: { v: row.cashAndQr, f: `P${excelRow}+Q${excelRow}`, s: "num" },
      18: {
        v: row.receivableExclNegative,
        f: `I${excelRow}-J${excelRow}-K${excelRow}+L${excelRow}+M${excelRow}+N${excelRow}-O${excelRow}`,
        s: "num",
      },
      19: { v: row.actualRevenueInclNegative, f: `S${excelRow}+K${excelRow}`, s: "num" },
    }
    sheetRows.push({ height: 20, cells })

    const isEndOfRun = i === rows.length - 1 || rows[i + 1].model !== row.model
    if (isEndOfRun) {
      if (i > runStart) {
        merges.push(`A${runStart + 2}:A${i + 2}`)
      }
      runStart = i + 1
    }
  }

  if (rows.length > 0) {
    const firstDataRow = 2
    const lastDataRow = rows.length + 1
    const totalExcelRow = lastDataRow + 1
    const totalCells: Record<number, StyledCell> = {}
    for (let col = 0; col <= 7; col++) {
      totalCells[col] = col === 4 ? { v: "Tổng cộng", t: "s", s: "totalLabel" } : { v: "", s: "totalLabel" }
    }
    const metricValues: number[] = [
      totals.transientRevenue,
      totals.vinpearlDeduction,
      totals.negativeTicket,
      totals.excessCash,
      totals.lostCardFee,
      totals.kioskTopup,
      totals.kioskRefund,
      totals.cashTotal,
      totals.qrTotal,
      totals.cashAndQr,
      totals.receivableExclNegative,
      totals.actualRevenueInclNegative,
    ]
    const colLetters = ["I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T"]
    metricValues.forEach((val, idx) => {
      const col = 8 + idx
      const letter = colLetters[idx]
      totalCells[col] = {
        v: val,
        f: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})`,
        s: "totalNum",
      }
    })
    sheetRows.push({ height: 22, cells: totalCells })
    merges.push(`A${totalExcelRow}:D${totalExcelRow}`)
  }

  const mainSheet: StyledSheet = {
    styled: true,
    styles,
    rows: sheetRows,
    merges,
    freezePane: { ySplit: 1 },
    active: true,
    cols: [
      { min: 1, max: 1, width: 11 },
      { min: 2, max: 2, width: 32 },
      { min: 3, max: 3, width: 10 },
      { min: 4, max: 4, width: 11 },
      { min: 5, max: 5, width: 38 },
      { min: 6, max: 6, width: 15 },
      { min: 7, max: 7, width: 14 },
      { min: 8, max: 8, width: 9 },
      { min: 9, max: 20, width: 18 },
    ],
  }

  const regionGroups = groupConsolidatedRows(rows, "region")
  const regionRows: ExportRow[] = [
    ...regionGroups.map((group) => ({
      "Vùng": group.label,
      "Số TTTM/bãi xe": group.rows.length,
      "DT vãng lai (thẻ từ & vé giấy) (₫)": group.totals.transientRevenue,
      "Giảm trừ Vinpearl (₫)": group.totals.vinpearlDeduction,
      "Vé âm (₫)": group.totals.negativeTicket,
      "Tiền thừa (₫)": group.totals.excessCash,
      "Mất gãy (₫)": group.totals.lostCardFee,
      "Nạp cây TGX (RC) (₫)": group.totals.kioskTopup,
      "Cây trả lại (RC) (₫)": group.totals.kioskRefund,
      "Tổng tiền mặt (₫)": group.totals.cashTotal,
      "Tổng tiền QR code (₫)": group.totals.qrTotal,
      "Tổng tiền mặt + Tổng QR Code (₫)": group.totals.cashAndQr,
      "Tổng tiền phải thu không Vé âm (₫)": group.totals.receivableExclNegative,
      "Doanh thu thực tế gồm cả Vé âm (₫)": group.totals.actualRevenueInclNegative,
    })),
    {
      "Vùng": "Tổng cộng",
      "Số TTTM/bãi xe": rows.length,
      "DT vãng lai (thẻ từ & vé giấy) (₫)": totals.transientRevenue,
      "Giảm trừ Vinpearl (₫)": totals.vinpearlDeduction,
      "Vé âm (₫)": totals.negativeTicket,
      "Tiền thừa (₫)": totals.excessCash,
      "Mất gãy (₫)": totals.lostCardFee,
      "Nạp cây TGX (RC) (₫)": totals.kioskTopup,
      "Cây trả lại (RC) (₫)": totals.kioskRefund,
      "Tổng tiền mặt (₫)": totals.cashTotal,
      "Tổng tiền QR code (₫)": totals.qrTotal,
      "Tổng tiền mặt + Tổng QR Code (₫)": totals.cashAndQr,
      "Tổng tiền phải thu không Vé âm (₫)": totals.receivableExclNegative,
      "Doanh thu thực tế gồm cả Vé âm (₫)": totals.actualRevenueInclNegative,
    },
  ]

  const infoRows: ExportRow[] = [
    {
      "Báo cáo": "Doanh thu tổng hợp theo Công ty / Vùng",
      "Khoảng thời gian": formatSummaryWindow(summaryWindow),
      "Từ ngày": dateCell(summaryWindow.from.slice(0, 10)),
      "Đến ngày": dateCell(summaryWindow.to.slice(0, 10)),
      "Công ty": selectedEstates.length ? selectedEstates.map(estateName).join(", ") : "Tất cả",
      "Vùng": selectedRegions.length ? selectedRegions.map(regionName).join(", ") : "Tất cả",
      "Bãi xe": selectedSites.length
        ? selectedSites.map((id) => siteById(id)?.label ?? id).join(", ")
        : "Tất cả",
      "Số TTTM/bãi xe": rows.length,
      "Người xuất": actor,
      "Thời điểm xuất": timestampCell(exportedAt),
    },
  ]

  return {
    BaoCaoDoanhThuTongHop: mainSheet,
    TongHopTheoVung: regionRows,
    ThongTin: infoRows,
  }
}
