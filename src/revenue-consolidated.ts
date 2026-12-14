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

export interface ConsolidatedRevenueMetrics {
  quantity: number
  revenue: number
  lostCardFee: number
  reservationFee: number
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

export interface ConsolidatedRevenueRow extends ConsolidatedRevenueMetrics {
  siteId: string
  siteName: string
  siteLabel: string
  estateId: string
  estateName: string
  regionCode: string
  regionName: string
  mallCode: string
  reportDateLabel: string
  contractNumber: string
}

const DEFAULT_SITE_MALL_CODE: Readonly<Record<string, string>> = {
  "A:0": "421003",
  "A:1": "421001",
  "A:2": "421009",
  "B:0": "421020",
  "B:1": "421021",
  "B:2": "421004",
  "C:0": "421078",
  "C:1": "421084",
  "C:2": "421082",
}

const EXCEL_NUM_FMT = "#,##0;(#,##0);-"

export function emptyConsolidatedMetrics(): ConsolidatedRevenueMetrics {
  return {
    quantity: 0,
    revenue: 0,
    lostCardFee: 0,
    reservationFee: 0,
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

export function addConsolidatedMetrics(
  target: ConsolidatedRevenueMetrics,
  source: ConsolidatedRevenueMetrics,
): void {
  target.quantity += source.quantity
  target.revenue += source.revenue
  target.lostCardFee += source.lostCardFee
  target.reservationFee += source.reservationFee
  target.cash += source.cash
  target.vpoint += source.vpoint
  target.payoo += source.payoo
  target.bank += source.bank
  target.paymentCard += source.paymentCard
  target.usedChange += source.usedChange
  target.vfDiscount += source.vfDiscount
  target.voucherDiscount += source.voucherDiscount
  target.manualVoucherDiscount += source.manualVoucherDiscount
  target.manualVoucherAmount += source.manualVoucherAmount
  target.totalPaid += source.totalPaid
  target.arisingChange += source.arisingChange
  target.accumulatedChange += source.accumulatedChange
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
  const regionCode = resolveSiteRegionCode(site.id, parkingLots)
  const mallCode = lot?.sapProfitCenter?.trim() || DEFAULT_SITE_MALL_CODE[site.id] || config.mall || "—"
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
    mallCode,
    contractNumber,
  }
}

function groupBySiteId(rows: readonly LedgerRow[]): Map<string, LedgerRow[]> {
  const map = new Map<string, LedgerRow[]>()
  for (const row of rows) {
    const list = map.get(row.site)
    if (list) list.push(row)
    else map.set(row.site, [row])
  }
  return map
}

export function buildConsolidatedRevenueRows(params: {
  scopedLedger: LedgerRow[]
  priorLedger?: LedgerRow[]
  sites: ReadonlyArray<{ id: string; estate: string; name: string; label?: string }>
  state: RevenueState
  days: string[]
  cutoff: string
  parkingLots?: readonly Pick<ParkingLotRecord, "id" | "name" | "regionCode" | "sapProfitCenter" | "sapContractNumber">[]
}): { rows: ConsolidatedRevenueRow[]; totals: ConsolidatedRevenueMetrics } {
  const { scopedLedger, priorLedger = [], sites, state, days, cutoff, parkingLots } = params
  const sortedDays = [...days].sort()
  const primaryDay = sortedDays[sortedDays.length - 1] ?? cutoff
  const reportDateLabel =
    sortedDays.length <= 1
      ? date(primaryDay)
      : `${date(sortedDays[0]).slice(0, 5)} – ${date(primaryDay)}`

  const ledgerBySite = groupBySiteId(scopedLedger)
  const priorBySite = groupBySiteId(priorLedger)

  const rows: ConsolidatedRevenueRow[] = sites.map((site) => {
    const siteRows = ledgerBySite.get(site.id) ?? []
    const sitePriorRows = priorBySite.get(site.id) ?? []
    const form = buildRevenueAccountingForm(siteRows, sitePriorRows)
    const serviceTotal = form.find((line) => line.lineType === REVENUE_LINE_TYPE.SERVICE_TOTAL)
    const lostCard = form.find((line) => line.lineType === REVENUE_LINE_TYPE.LOST_CARD)
    const reservation = form.find((line) => line.lineType === REVENUE_LINE_TYPE.RESERVATION)
    const total = form.find((line) => line.lineType === REVENUE_LINE_TYPE.TOTAL)

    const metrics: ConsolidatedRevenueMetrics = {
      quantity: total?.quantity ?? 0,
      revenue: serviceTotal?.revenue ?? 0,
      lostCardFee: lostCard?.totalPaid ?? 0,
      reservationFee: reservation?.revenue ?? 0,
      cash: total?.cash ?? 0,
      vpoint: total?.vpoint ?? 0,
      payoo: total?.payoo ?? 0,
      bank: total?.bank ?? 0,
      paymentCard: total?.paymentCard ?? 0,
      usedChange: total?.usedChange ?? 0,
      vfDiscount: total?.vfDiscount ?? 0,
      voucherDiscount: total?.voucherDiscount ?? 0,
      manualVoucherDiscount: total?.manualVoucherDiscount ?? 0,
      manualVoucherAmount: total?.manualVoucherAmount ?? 0,
      totalPaid: total?.totalPaid ?? 0,
      arisingChange: total?.arisingChange ?? 0,
      accumulatedChange: total?.accumulatedChange ?? 0,
    }

    const meta = resolveSiteMetadata(site, state, primaryDay, parkingLots)
    return {
      siteId: site.id,
      siteName: meta.siteName,
      siteLabel: meta.siteLabel,
      estateId: site.estate,
      estateName: meta.estateName,
      regionCode: meta.regionCode,
      regionName: meta.regionName,
      mallCode: meta.mallCode,
      reportDateLabel,
      contractNumber: meta.contractNumber,
      ...metrics,
    }
  })

  const regionOrder = (code: string) => {
    const idx = cardRegionOptions.findIndex((opt) => opt.value === code)
    return idx === -1 ? cardRegionOptions.length : idx
  }

  rows.sort(
    (a, b) =>
      regionOrder(a.regionCode) - regionOrder(b.regionCode) ||
      a.mallCode.localeCompare(b.mallCode, "vi", { numeric: true }) ||
      a.siteName.localeCompare(b.siteName, "vi"),
  )

  const totals = emptyConsolidatedMetrics()
  for (const row of rows) addConsolidatedMetrics(totals, row)

  return { rows, totals }
}

export const CONSOLIDATED_EXCEL_HEADERS = [
  "STT",
  "Công ty",
  "Vùng",
  "Mã TTTM/Bãi xe",
  "Tên TTTM/Bãi xe",
  "Ngày báo cáo",
  "Số HĐ",
  "Số lượt tính phí (A)",
  "Doanh thu dịch vụ (B1)",
  "Phí mất thẻ (B2)",
  "Đặt chỗ trước (B3)",
  "Tiền mặt (C)",
  "Vpoint (D)",
  "Payoo (E)",
  "Chuyển khoản (F)",
  "Thẻ thanh toán (G)",
  "Tiền thừa sử dụng (H)",
  "Miễn / giảm theo chính sách (I)",
  "Giảm giá voucher (M)",
  "Vé âm (trừ phí) (O)",
  "Vé âm (mệnh giá) (P)",
  "Tổng tiền thanh toán (J)",
  "Tiền thừa phát sinh (K)",
  "Tiền thừa luỹ kế (L)",
] as const

const METRIC_KEYS: ReadonlyArray<keyof ConsolidatedRevenueMetrics> = [
  "quantity",
  "revenue",
  "lostCardFee",
  "reservationFee",
  "cash",
  "vpoint",
  "payoo",
  "bank",
  "paymentCard",
  "usedChange",
  "vfDiscount",
  "voucherDiscount",
  "manualVoucherDiscount",
  "manualVoucherAmount",
  "totalPaid",
  "arisingChange",
  "accumulatedChange",
]

const METRIC_COL_LETTERS = [
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
] as const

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
      font: { name: "Arial", size: 10, bold: true, color: "111827" },
      fill: "E5E7EB",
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

  // Row 1 & Row 2: 2-row grouped header (A..H rowSpan 2, I..K Doanh thu & Khoản thu, L..U Hình thức thanh toán, V..X Tồn)
  const headerRow1: Record<number, StyledCell> = {}
  const headerRow2: Record<number, StyledCell> = {}
  for (let col = 0; col < CONSOLIDATED_EXCEL_HEADERS.length; col++) {
    headerRow1[col] = { v: col <= 7 ? CONSOLIDATED_EXCEL_HEADERS[col] : "", t: "s", s: "header" }
    headerRow2[col] = { v: col <= 7 ? "" : CONSOLIDATED_EXCEL_HEADERS[col], t: "s", s: "header" }
  }
  headerRow1[8] = { v: "Doanh thu & Khoản thu", t: "s", s: "header" }
  headerRow1[11] = { v: "Hình thức thanh toán", t: "s", s: "header" }
  headerRow1[21] = { v: "Tồn", t: "s", s: "header" }
  sheetRows.push({ height: 26, cells: headerRow1 })
  sheetRows.push({ height: 34, cells: headerRow2 })

  const merges: string[] = [
    "A1:A2",
    "B1:B2",
    "C1:C2",
    "D1:D2",
    "E1:E2",
    "F1:F2",
    "G1:G2",
    "H1:H2",
    "I1:K1",
    "L1:U1",
    "V1:X1",
  ]

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const excelRow = i + 3
    const contractVal = /^\d+$/.test(row.contractNumber) ? Number(row.contractNumber) : row.contractNumber

    const cells: Record<number, StyledCell> = {
      0: { v: i + 1, s: "center" },
      1: { v: row.estateName, t: "s", s: "text" },
      2: { v: row.regionName, t: "s", s: "text" },
      3: { v: /^\d+$/.test(row.mallCode) ? Number(row.mallCode) : row.mallCode, s: "center" },
      4: { v: row.siteName, t: "s", s: "text" },
      5: { v: row.reportDateLabel, t: "s", s: "center" },
      6: { v: contractVal, s: typeof contractVal === "number" ? "center" : "text" },
      7: { v: row.quantity, s: "num" },
      8: { v: row.revenue, s: "num" },
      9: { v: row.lostCardFee, s: "num" },
      10: { v: row.reservationFee, s: "num" },
      11: { v: row.cash, s: "num" },
      12: { v: row.vpoint, s: "num" },
      13: { v: row.payoo, s: "num" },
      14: { v: row.bank, s: "num" },
      15: { v: row.paymentCard, s: "num" },
      16: { v: row.usedChange, s: "num" },
      17: { v: row.vfDiscount, s: "num" },
      18: { v: row.voucherDiscount, s: "num" },
      19: { v: row.manualVoucherDiscount, s: "num" },
      20: { v: row.manualVoucherAmount, s: "num" },
      21: { v: row.totalPaid, f: `SUM(L${excelRow}:T${excelRow})`, s: "num" },
      22: { v: row.arisingChange, s: "num" },
      23: { v: row.accumulatedChange, s: "num" },
    }
    sheetRows.push({ height: 20, cells })
  }

  if (rows.length > 0) {
    const firstDataRow = 3
    const lastDataRow = rows.length + 2
    const totalExcelRow = lastDataRow + 1
    const totalCells: Record<number, StyledCell> = {}
    for (let col = 0; col <= 6; col++) {
      totalCells[col] = col === 0 ? { v: "Tổng cộng", t: "s", s: "totalLabel" } : { v: "", s: "totalLabel" }
    }
    METRIC_KEYS.forEach((key, idx) => {
      const col = 7 + idx
      const letter = METRIC_COL_LETTERS[idx]
      totalCells[col] = {
        v: totals[key],
        f: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})`,
        s: "totalNum",
      }
    })
    sheetRows.push({ height: 22, cells: totalCells })
    merges.push(`A${totalExcelRow}:G${totalExcelRow}`)
  }

  const mainSheet: StyledSheet = {
    styled: true,
    styles,
    rows: sheetRows,
    merges,
    freezePane: { ySplit: 2 },
    active: true,
    cols: [
      { min: 1, max: 1, width: 7 },
      { min: 2, max: 2, width: 18 },
      { min: 3, max: 3, width: 24 },
      { min: 4, max: 4, width: 14 },
      { min: 5, max: 5, width: 34 },
      { min: 6, max: 6, width: 15 },
      { min: 7, max: 7, width: 14 },
      { min: 8, max: 24, width: 17 },
    ],
  }

  const regionGroups = cardRegionOptions
    .map((opt) => {
      const groupRows = rows.filter((row) => row.regionCode === opt.value)
      if (!groupRows.length) return null
      const groupTotals = emptyConsolidatedMetrics()
      groupRows.forEach((row) => addConsolidatedMetrics(groupTotals, row))
      return { label: opt.label, count: groupRows.length, totals: groupTotals }
    })
    .filter((group): group is NonNullable<typeof group> => group !== null)

  const regionSummaryRow = (label: string, count: number, metrics: ConsolidatedRevenueMetrics): ExportRow => ({
    "Vùng": label,
    "Số TTTM/bãi xe": count,
    "Số lượt tính phí (A)": metrics.quantity,
    "Doanh thu dịch vụ (B1) (₫)": metrics.revenue,
    "Phí mất thẻ (B2) (₫)": metrics.lostCardFee,
    "Đặt chỗ trước (B3) (₫)": metrics.reservationFee,
    "Tiền mặt (C) (₫)": metrics.cash,
    "Vpoint (D) (₫)": metrics.vpoint,
    "Payoo (E) (₫)": metrics.payoo,
    "Chuyển khoản (F) (₫)": metrics.bank,
    "Thẻ thanh toán (G) (₫)": metrics.paymentCard,
    "Tiền thừa sử dụng (H) (₫)": metrics.usedChange,
    "Miễn / giảm theo chính sách (I) (₫)": metrics.vfDiscount,
    "Giảm giá voucher (M) (₫)": metrics.voucherDiscount,
    "Vé âm (trừ phí) (O) (₫)": metrics.manualVoucherDiscount,
    "Vé âm (mệnh giá) (P) (₫)": metrics.manualVoucherAmount,
    "Tổng tiền thanh toán (J) (₫)": metrics.totalPaid,
    "Tiền thừa phát sinh (K) (₫)": metrics.arisingChange,
    "Tiền thừa luỹ kế (L) (₫)": metrics.accumulatedChange,
  })

  const regionRows: ExportRow[] = [
    ...regionGroups.map((group) => regionSummaryRow(group.label, group.count, group.totals)),
    regionSummaryRow("Tổng cộng", rows.length, totals),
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
