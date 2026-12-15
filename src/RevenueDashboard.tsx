import { Component, useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import { ArrowUpRight, Building2, Car, CreditCard, Download, LoaderCircle, PieChart, Table2, TrendingUp, TriangleAlert } from "lucide-react"
import { Button, Field, Heading, Input, Overlay } from "./ui"
import { date, estates, fmt } from "./data"
import { allowedSites, siteById } from "./parking-model"
import type { ParkingAccess, ParkingSettings } from "./parking-model"
import { ExportButton, ParkingTable, ParkingTabs, TextLink } from "./parking-ui"
import type { ExportParking, ExportRow, TableColumn } from "./parking-ui"
import { accountingServiceName } from "./revenue-accounting"
import { dateCell, daysFor, estateName, estateStartHour, methodDisplayName, methods, monthEnd, revenueAccess, revenueShifts, scopeRows, sources, subscriptionGroups, subscriptionRevenue, totals } from "./revenue-model"
import type { AmountKey, LedgerRow, RevenueFilter, RevenueState } from "./revenue-model"
import { changeRow, dateSpan, dayRow, dayStatus, discountRows, formatCell, groupRows, ledgerRow, money, percentage, periodDelta, previousMonth, previousPeriodRange, serviceBreakdownRow, sourceRow, subscriptionRow, voucherBreakdown, voucherSummaryRow } from "./revenue-tables"
import type { RevenueDrill } from "./revenue-lookup"
import { revenueMatches, revenueSelectionLabel } from "./revenue-filter-values"
import { regionName, siteRegionCode } from "./card-regions"
import { discountChartGroups, topDiscountGroups } from "./revenue-charts"
import { RevenueDailyTrend, RevenueDonut, RevenueServiceBreakdown, RevenueShareSummary, RevenueSourceList, RevenueSubDumbbell, RevenueUnitRanking } from "./RevenueCharts"

export type RevenueNavigate = (patch: Record<string, string | null>, screen?: import("./revenue-model").RevenueScreen | import("./parking-model").ParkingScreen | import("./vehicle-history-model").VehicleHistoryScreen, preserve?: boolean) => void
export type Drill = RevenueDrill
const names = [
  "Tiền thu theo ngày và hình thức thanh toán",
  "Doanh thu theo đơn vị & nguồn thu",
  "Doanh thu theo loại xe & gói dịch vụ",
  "Miễn / giảm theo chính sách",
  "Doanh thu thuê bao",
]
const blue = "var(--chart-1)", orange = "var(--chart-2)", green = "var(--chart-3)", violet = "var(--chart-5)"
const paymentColors = [blue, orange, green, "var(--chart-4)", "var(--color-cyan-500)", violet]
const sourceColors: Record<string, string> = {
  VL: blue, VA: orange, VG: green, CT: violet, MT: "var(--chart-4)", DC: "var(--color-cyan-600)", APP: "var(--muted-foreground)",
}
const excludedReportSources = new Set(["VG", "CT", "APP"])

class RevenueChartBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <div className="parking-empty" role="alert"><TriangleAlert size={16} /> Không tải được dữ liệu
      <Button onClick={() => this.setState({ failed: false })}>Thử lại</Button></div> : this.props.children
  }
}
function CardChart({ index, description, detail, children, note, headerExtra }: {
  index: number; description: string; detail: () => void; children: ReactNode; note?: ReactNode; headerExtra?: ReactNode
}) {
  const Icon = index === 0 ? TrendingUp : index === 1 ? Building2 : index === 2 ? Car : index === 3 ? PieChart : CreditCard
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  return <section className={`panel parking-chart ${index === 0 ? "parking-chart-full" : ""}`}>
    <header className="parking-chart-header">
      <div><Heading>{names[index]}</Heading><p>{description}</p></div>
      <div className="revenue-chart-header-tools">
        {headerExtra}
        <span className="report-chart-icon"><Icon size={17} /></span>
      </div>
    </header>
    <div className="parking-chart-body"><RevenueChartBoundary key={description}>{ready ? children :
      <div className="parking-empty"><LoaderCircle size={17} className="animate-spin" />Đang tải biểu đồ…</div>}</RevenueChartBoundary></div>
    {note && <p className="parking-chart-note">{note}</p>}
    <Button variant="ghost" className="parking-chart-footer" onClick={detail}><Table2 size={15} />Xem số liệu chi tiết<ArrowUpRight size={15} /></Button>
  </section>
}
const dayOfWeekBadge = (day: string) => {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay()
  if (dow === 0) return { label: "CN", weekend: true }
  if (dow === 6) return { label: "T7", weekend: true }
  return { label: "", weekend: false }
}

export function DataTable<T>({ rows, data, rowKey, link, empty, columns, rowClass }: {
  rows: T[]; data: (row: T) => ExportRow; rowKey: (row: T, index: number) => string
  link?: (row: T, key: string, value: ExportRow[string]) => ReactNode | undefined
  empty?: ReactNode; columns?: string[]; rowClass?: (row: T) => string
}) {
  const entries = rows.map((row, index) => ({ row, data: data(row), id: rowKey(row, index) }))
  const keys = columns ?? [...new Set(entries.flatMap((row) => Object.keys(row.data)))]
  const table: TableColumn<typeof entries[number]>[] = keys.map((key) => ({
    label: key, numeric: key.includes("(₫)") || key.startsWith("Số "),
    cell: (item) => link?.(item.row, key, item.data[key]) ?? <span className="revenue-cell" title={formatCell(item.data[key])}>{formatCell(item.data[key])}</span>,
  }))
  return <ParkingTable columns={table} rows={entries} rowKey={(row) => row.id} rowClass={rowClass && ((row) => rowClass(row.row))} empty={empty} />
}

interface Props {
  ledger: LedgerRow[]; state: RevenueState; parking: ParkingSettings; filter: RevenueFilter; access: ParkingAccess
  cutoff: string; actor: string; exportFile: ExportParking; navigate: RevenueNavigate
  parkingLots?: readonly { id: string; name?: string; regionCode?: string }[]
}
export default function RevenueDashboard({ ledger, state, parking, filter, access, cutoff, actor, exportFile, navigate: _navigate, parkingLots, exportAction }: Props & {
  exportAction?: (action: ReactNode) => ReactNode
}) {
  const [popup, setPopup] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const [split, setSplit] = useState(false)
  const [month, setMonth] = useState(filter.end.slice(0, 7))
  const [unitView, setUnitView] = useState<"unit" | "source">("unit")
  const [sourceTab, setSourceTab] = useState<"Theo công ty" | "Theo nguồn thu">("Theo công ty")
  const [serviceView, setServiceView] = useState<"vehicle" | "service">("vehicle")
  const [serviceTab, setServiceTab] = useState<"Theo loại xe" | "Theo gói dịch vụ">("Theo loại xe")
  const [showCompare, setShowCompare] = useState(true)
  const siteNameOf = (id: string) => parkingLots?.find((lot) => lot.id === id)?.name?.trim() || siteById(id)?.name || siteById(id)?.label || id
  const siteLabelOf = (id: string) => {
    const info = siteById(id)
    const lotName = parkingLots?.find((lot) => lot.id === id)?.name?.trim()
    if (lotName && info) {
      const short = estates.find((item) => item.id === info.estate)?.short ?? info.estate
      return `${lotName} · ${short}`
    }
    return info?.label ?? id
  }
  const selected = useMemo(
    () => scopeRows(ledger, filter, access, true, parkingLots).filter((row) => !excludedReportSources.has(row.source)),
    [ledger, filter, access, parkingLots],
  )
  const allVehicles = useMemo(
    () => scopeRows(ledger, filter, access, false, parkingLots).filter((row) => !excludedReportSources.has(row.source)),
    [ledger, filter, access, parkingLots],
  )
  const sites = allowedSites(access).filter(
    (site) =>
      revenueMatches(site.estate, filter.estate) &&
      (!filter.region || revenueMatches(siteRegionCode(site.id, parkingLots), filter.region)),
  )
  const prevRange = useMemo(() => previousPeriodRange(filter.start, filter.end), [filter.start, filter.end])
  const prevFilter = useMemo(() => ({ ...filter, start: prevRange.start, end: prevRange.end }), [filter, prevRange])
  const prevSelected = useMemo(
    () => scopeRows(ledger, prevFilter, access, true, parkingLots).filter((row) => !excludedReportSources.has(row.source)),
    [ledger, prevFilter, access, parkingLots],
  )
  const prevAllVehicles = useMemo(
    () => scopeRows(ledger, prevFilter, access, false, parkingLots).filter((row) => !excludedReportSources.has(row.source)),
    [ledger, prevFilter, access, parkingLots],
  )
  const total = totals(selected)
  const prevTotal = totals(prevSelected)
  const mismatches = selected.filter((row) => row.revenue !== row.collected + row.debt + row.lost - row.excess ||
    row.revenue !== row.net + row.vat)
  const days = daysFor(filter.start, filter.end)
  const daily = groupRows(allVehicles, (row) => row.revenueDay)
  const day = (day: string) => daily.get(day) ?? []
  const dailyTotals = days.map((value) => {
    const amounts = totals(day(value))
    return amounts.collected + amounts.debt
  })
  const dailyAverage = days.length > 1 ? Math.round(dailyTotals.reduce((n, v) => n + v, 0) / days.length) : 0
  const status = (estate: string, day: string) => dayStatus(state, parking, estate, day, sites.filter((site) => site.estate === estate).map((site) => site.id))
  const discounts = discountRows(selected, state)
  const discountGroups = discountChartGroups(selected, state)
  const visibleDiscounts = topDiscountGroups(discountGroups, 4)
  const discountTotal = totals(selected, true).reduction
  const discountedCount = selected.filter((row) => row.discounts.length).length
  const reviews = selected.filter((row) => row.discounts.some((item) => item.review)).length
  const selectedVoucher = voucherBreakdown(selected)
  const prevVoucher = voucherBreakdown(prevSelected)
  const prevDiscountTotal = totals(prevSelected, true).reduction
  const reportMonth = filter.end.slice(0, 7)
  const prevReportMonth = previousMonth(reportMonth)
  const subs = subscriptionRevenue(reportMonth, filter, access, parkingLots)
  const prevSubs = subscriptionRevenue(prevReportMonth, filter, access, parkingLots)
  const subTotal = subscriptionRow("Tổng cộng", subs)
  const prevSubTotal = subscriptionRow("Tổng cộng", prevSubs)
  const prevSubAmount = prevSubs.length ? Number(prevSubTotal["Doanh thu (₫)"]) : null
  const subsDetail = popup === 4 && month !== reportMonth ? subscriptionRevenue(month, filter, access, parkingLots) : subs
  const adjustments = state.changes.filter(
    (row) =>
      sites.some((site) => site.estate === row.estate) &&
      (!row.site || sites.some((site) => site.id === row.site)) &&
      revenueMatches(row.site, filter.site) &&
      row.recorded >= filter.start &&
      row.recorded <= filter.end,
  )
  const go = (drill: Drill) => {
    if (drill.month) open(4)
  }
  const open = (index: number, focus?: string) => {
    setPopup(index); setExpanded(focus ? [focus] : []); setSplit(false); setMonth(reportMonth)
    setSourceTab(unitView === "source" ? "Theo nguồn thu" : "Theo công ty")
    setServiceTab(serviceView === "service" ? "Theo gói dịch vụ" : "Theo loại xe")
  }
  const toggle = (key: string) => setExpanded((old) => old.includes(key) ? old.filter((value) => value !== key) : [...old, key])
  const toggleLink = (key: string, label: string) => <TextLink onClick={() => toggle(key)}>{expanded.includes(key) ? "▾" : "▸"} {label}</TextLink>
  const totalName = access.estate ? "Tổng trong phạm vi quyền" : "Tổng cộng"
  const revenueSources = Object.entries(sources).filter(([source]) => !excludedReportSources.has(source))
  const estateGroups = groupRows(selected, (row) => row.estate)
  const activeEstates = [...new Set(sites.map((site) => site.estate))]
  const regularRows = selected.filter((row) => row.source !== "FREE" && row.source !== "SUB")
  const voucherEntries = [
    { label: totalName, rows: regularRows, estate: "", site: "" },
    ...[...estateGroups].flatMap(([estate, rows]) => {
      const estateRows = rows.filter((row) => row.source !== "FREE" && row.source !== "SUB")
      return [
        { label: estateName(estate), rows: estateRows, estate, site: "" },
        ...[...groupRows(estateRows, (row) => row.site)].map(([site, items]) => ({
          label: siteLabelOf(site),
          rows: items,
          estate,
          site,
        })),
      ]
    }),
  ]
  const subGroups = (rows: typeof subs) =>
    subscriptionGroups.map((group) => ({ group, items: rows.filter((row) => row.group === group) }))
  const monthlyOperating = (value: string) =>
    totals(
      scopeRows(ledger, { ...filter, start: `${value}-01`, end: monthEnd(value) < cutoff ? monthEnd(value) : cutoff }, access, true, parkingLots)
        .filter((row) => !excludedReportSources.has(row.source)),
    ).revenue
  const sourceLines = (includeVehicles: boolean) => [
    { name: totalName, rows: regularRows, source: "", vehicle: "" },
    ...revenueSources.flatMap(([source, label]) => {
      const rows = selected.filter((row) => row.source === source)
      const heading = { name: `${label} (${source})`, rows, source, vehicle: "" }
      return [heading, ...(includeVehicles && source !== "MT"
        ? [...groupRows(rows, (row) => row.vehicle)].map(([vehicle, items]) => ({ name: vehicle, rows: items, source, vehicle })) : [])]
    }),
  ]
  const sourceData = (row: ReturnType<typeof sourceLines>[number]) => sourceRow(row.name, row.rows, row.source)
  const dayEntries = days.slice().reverse().map((value) => ({ day: value, rows: day(value) }))
  const dayBreakdown = (includeShifts: boolean) => [
    { label: totalName, day: "", shift: "", estate: "", rows: allVehicles, status: "" },
    ...dayEntries.flatMap((entry) => [{
      label: date(entry.day), day: entry.day, shift: "", estate: "", rows: entry.rows,
      status: activeEstates.map((id) => `${activeEstates.length > 1 ? estateName(id) + ": " : ""}${status(id, entry.day)}`).join(" · "),
    }, ...(includeShifts ? sites.filter((site) => revenueMatches(site.id, filter.site)).flatMap((site) =>
      revenueShifts(site.id, entry.day, parking, state).map((shift) => ({
        label: `${siteLabelOf(site.id)} · ${shift.name}`, day: entry.day, shift: shift.id, estate: site.estate,
        rows: entry.rows.filter((row) => row.shiftId === shift.id),
        status: state.closes[shift.id] ? `Đã chốt · ${state.closes[shift.id].actor}` : "Chưa chốt",
      }))) : [])]),
  ]
  const serviceRows = regularRows.filter((row) => row.source !== "MT" && row.source !== "DC")
  const prevServiceRows = prevSelected.filter((row) => row.source !== "FREE" && row.source !== "SUB" && row.source !== "MT" && row.source !== "DC")
  const serviceTotal = totals(serviceRows)
  const prevServiceTotal = totals(prevServiceRows)
  const overallAvgPerTrip = serviceTotal.count > 0 ? Math.round(serviceTotal.revenue / serviceTotal.count) : 0
  const prevOverallAvgPerTrip = prevServiceTotal.count > 0 ? Math.round(prevServiceTotal.revenue / prevServiceTotal.count) : 0
  const vehicleGroupsMap = groupRows(serviceRows, (row) => row.vehicle)
  const prevVehicleGroupsMap = groupRows(prevServiceRows, (row) => row.vehicle)
  const packageGroupsMap = groupRows(serviceRows, (row) => accountingServiceName(row))
  const prevPackageGroupsMap = groupRows(prevServiceRows, (row) => accountingServiceName(row))
  const buildServiceItems = (currMap: Map<string, LedgerRow[]>, prevMap: Map<string, LedgerRow[]>) =>
    [...currMap]
      .map(([label, rows], index) => {
        const amounts = totals(rows)
        const prevAmounts = totals(prevMap.get(label) ?? [])
        return {
          id: label,
          label,
          count: amounts.count,
          revenue: amounts.revenue,
          avgPerTrip: amounts.count > 0 ? Math.round(amounts.revenue / amounts.count) : 0,
          prevRevenue: prevAmounts.revenue,
          color: paymentColors[index % paymentColors.length],
          rows,
          prevRows: prevMap.get(label) ?? [],
        }
      })
      .sort((a, b) => b.revenue - a.revenue)
  const vehicleServiceItems = buildServiceItems(vehicleGroupsMap, prevVehicleGroupsMap)
  const packageServiceItems = buildServiceItems(packageGroupsMap, prevPackageGroupsMap)
  const activeServiceItems = serviceView === "service" ? packageServiceItems : vehicleServiceItems
  const serviceExportRows = (mode: "vehicle" | "service") => [
    serviceBreakdownRow(totalName, serviceRows, prevServiceRows, serviceTotal.revenue, serviceTotal.count),
    ...(mode === "service" ? packageServiceItems : vehicleServiceItems).map((item) =>
      serviceBreakdownRow(item.label, item.rows, item.prevRows, serviceTotal.revenue, serviceTotal.count),
    ),
  ]
  const discountExport = (rows: ReturnType<typeof discountRows>) => [
    { "Chính sách": totalName, "Số lượt": discountedCount, "Giá niêm yết (₫)": totals(selected.filter((row) => row.discounts.length), true).gross,
      "Miễn / giảm (₫)": discountTotal, "Miễn toàn bộ": selected.filter((row) => row.source === "FREE").length, "Cần kiểm tra": reviews },
    ...rows.map((row) => row.data),
  ]
  const exportReport = () => exportFile("BaoCaoDoanhThu", () => ({
    "Thông tin": [{
      "Từ ngày": dateCell(filter.start), "Đến ngày": dateCell(filter.end), "Số liệu đến": dateCell(cutoff),
      "Công ty": filter.estate ? revenueSelectionLabel(filter.estate, estateName) : "Tất cả trong phạm vi quyền",
      "Vùng": filter.region ? revenueSelectionLabel(filter.region, regionName) : "Tất cả",
      "Bãi xe": filter.site ? revenueSelectionLabel(filter.site, siteLabelOf) : "Tất cả", "Loại xe": filter.vehicle.split("|").join(", ") || "Tất cả",
      "Người xuất": actor, "Giờ xuất": new Date(Date.now() + 7 * 3600000),
    }, ...activeEstates.flatMap((estate) => days.map((day) => ({ "Công ty": estateName(estate), "Ngày doanh thu": dateCell(day),
      "Trạng thái chốt": status(estate, day), "Giờ bắt đầu ngày doanh thu": estateStartHour(estate, day, parking) })))],
    "1-TongHop": sourceLines(true).map(sourceData),
    "2-ThuTienTheoNgay": dayBreakdown(true).map((row) => dayRow(row.label, row.rows, row.status)),
    "3-MienGiam": discountExport(discounts), "4-Voucher": voucherEntries.map((row) => voucherSummaryRow(row.label, row.rows)),
    "5-LoaiXeDichVu": serviceExportRows("service"),
    ...(filter.start === `${reportMonth}-01` && filter.end === monthEnd(reportMonth) ? {
      "6-ThueBao": [subTotal, ...subGroups(subs).map((row) => subscriptionRow(row.group, row.items)),
        { "Nhóm thuê bao": "Tổng doanh thu bãi xe", "Doanh thu (₫)": monthlyOperating(reportMonth) + Number(subTotal["Doanh thu (₫)"]) }],
    } : {}),
    ...(revenueAccess(access, "revenue-lookup") ? { "7-ChiTiet": selected.map((row) => ledgerRow(row, state)) } : {}),
    ...(adjustments.length ? { "Điều chỉnh sau chốt": adjustments.map(changeRow) } : {}),
  }), selected.length)

  let table: ReactNode
  let exportRows: () => ExportRow[] = () => []
  if (popup === 0) {
    const rows = dayBreakdown(true)
    exportRows = () => rows.map((row) => dayRow(row.label, row.rows, row.status))
    table = <><DataTable rows={rows.filter((row) => !row.shift || expanded.includes(row.day))} rowKey={(row) => row.shift || row.label}
      data={(row) => dayRow(row.label, row.rows, row.status)} link={(row, column) =>
        column === "Ngày doanh thu / ca" && row.day && !row.shift ? toggleLink(row.day, row.label) : undefined} />
      {adjustments.length > 0 && <div className="parking-banner">{fmt(adjustments.length)} khoản điều chỉnh sau chốt trong kỳ</div>}</>
  }
  if (popup === 1) {
    const srcRows = sourceLines(true)
    const pnlRows = [{ label: totalName, rows: regularRows, estate: "", site: "" }, ...[...estateGroups].flatMap(([estate, rows]) =>
      [{ label: estateName(estate), rows: rows.filter((row) => row.source !== "FREE" && row.source !== "SUB"), estate, site: "" },
        ...[...groupRows(rows, (row) => row.site)].map(([site, items]) => ({ label: siteLabelOf(site), rows: items.filter((row) => row.source !== "FREE" && row.source !== "SUB"), estate, site }))])]
    exportRows = () => sourceTab === "Theo nguồn thu" ? srcRows.map(sourceData) : pnlRows.map((row) => sourceRow(row.label, row.rows))
    table = <>
      <div className="revenue-popup-controls">
        <ParkingTabs options={["Theo công ty", "Theo nguồn thu"]} value={sourceTab} change={(value) => { setSourceTab(value as typeof sourceTab); setExpanded([]) }} />
      </div>
      {sourceTab === "Theo nguồn thu"
        ? <DataTable rows={srcRows.filter((row) => !row.vehicle || expanded.includes(row.source))} rowKey={(row) => `${row.source}/${row.vehicle}`}
            data={sourceData} link={(row, column) => column === "Đơn vị / nguồn thu" && row.source && !row.vehicle && srcRows.some((item) => item.source === row.source && item.vehicle)
              ? toggleLink(row.source, row.name) : undefined} />
        : <DataTable rows={pnlRows.filter((row) => !row.site || expanded.includes(row.estate))} rowKey={(row) => row.label}
            data={(row) => sourceRow(row.label, row.rows)} link={(row, column) => column === "Đơn vị / nguồn thu" && row.estate && !row.site
              ? toggleLink(row.estate, row.label) : undefined} />}
    </>
  }
  if (popup === 2) {
    const mode = serviceTab === "Theo gói dịch vụ" ? "service" : "vehicle"
    exportRows = () => serviceExportRows(mode)
    table = <>
      <div className="revenue-popup-controls">
        <ParkingTabs options={["Theo loại xe", "Theo gói dịch vụ"]} value={serviceTab} change={(value) => setServiceTab(value as typeof serviceTab)} />
      </div>
      <DataTable
        rows={serviceExportRows(mode)}
        rowKey={(row) => String(row["Loại xe / Gói dịch vụ"])}
        data={(row) => row}
      />
    </>
  }
  if (popup === 3) {
    const rows = discountRows(selected, state, split)
    const items = [{ code: "", estate: "", label: totalName, data: discountExport([])[0] }, ...rows]
    exportRows = () => discountExport(rows)
    table = <><label className="revenue-toggle"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />Tách theo công ty</label>
      <DataTable rows={items} rowKey={(row) => `${row.code}/${row.estate}`} data={(row) => row.data} /></>
  }
  if (popup === 4) {
    const monthTotal = subscriptionRow(totalName, subsDetail)
    const rows = [{ group: totalName, items: subsDetail }, ...subGroups(subsDetail)]
    exportRows = () => rows.map((row) => subscriptionRow(row.group, row.items))
    table = <><div className="revenue-popup-controls">
      <Field label="Tháng dịch vụ"><Input type="month" max={cutoff.slice(0, 7)} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Field>
      {month === cutoff.slice(0, 7) && <span className="revenue-popup-warn-pill">Tháng chưa kết thúc</span>}
    </div>
      <div className="parking-banner revenue-popup-banner">Nguồn dữ liệu: Tích hợp từ SAP về hệ thống TGX (không phải dữ liệu hiện có của TGX Parking).</div>
      {subsDetail.length ? <DataTable rows={rows} rowKey={(row) => row.group}
        data={(row) => subscriptionRow(row.group, row.items)} /> : <div className="parking-empty">Chưa có dữ liệu SAP của tháng</div>}
      <div className="parking-banner revenue-popup-summary">Tổng doanh thu bãi xe {money(monthlyOperating(month) + Number(monthTotal["Doanh thu (₫)"]))}{!subsDetail.length ? " · chưa gồm thuê bao" : " (gồm doanh thu thuê bao tích hợp từ SAP)"}</div></>
  }

  const mtRows = selected.filter((row) => row.source === "MT")
  const mtTotal = totals(mtRows)
  const prevMtTotal = totals(prevSelected.filter((row) => row.source === "MT"))
  const dcRows = selected.filter((row) => row.source === "DC")
  const dcTotal = totals(dcRows)
  const prevDcTotal = totals(prevSelected.filter((row) => row.source === "DC"))
  const subCurrentAmount = subs.length ? Number(subTotal["Doanh thu (₫)"]) : null
  const kpis = [
    { label: "Doanh thu", amount: total.revenue, delta: periodDelta(total.revenue, prevTotal.revenue, "revenue"), deltaTitle: `Kỳ trước (${prevRange.label}): ${money(prevTotal.revenue)}`, compareRef: "kỳ trước", hint: `${fmt(total.count)} lượt tính phí`, target: "trips" as const, drill: { source: "included", amount: "revenue" } },
    { label: "Phí cấp phát thẻ", amount: mtTotal.revenue, delta: periodDelta(mtTotal.revenue, prevMtTotal.revenue, "neutral"), deltaTitle: `Kỳ trước (${prevRange.label}): ${money(prevMtTotal.revenue)}`, compareRef: "kỳ trước", hint: mtRows.length > 0 ? `${fmt(mtRows.length)} biên bản · ${percentage(mtTotal.revenue, total.revenue)} doanh thu` : "Chưa phát sinh phí cấp phát thẻ", target: "trips" as const, drill: { source: "MT", amount: "revenue" } },
    { label: "Đặt chỗ trước", amount: dcTotal.revenue, delta: periodDelta(dcTotal.revenue, prevDcTotal.revenue, "revenue"), deltaTitle: `Kỳ trước (${prevRange.label}): ${money(prevDcTotal.revenue)}`, compareRef: "kỳ trước", hint: dcRows.length > 0 ? `${fmt(dcTotal.count || dcRows.length)} lượt đặt chỗ · ${percentage(dcTotal.revenue, total.revenue)} doanh thu` : "Chưa phát sinh đặt chỗ", target: "trips" as const, drill: { source: "DC", amount: "revenue" } },
    { label: "Voucher", amount: selectedVoucher.voucher, delta: periodDelta(selectedVoucher.voucher, prevVoucher.voucher, "neutral"), deltaTitle: `Kỳ trước (${prevRange.label}): ${money(prevVoucher.voucher)}`, compareRef: "kỳ trước", hint: selectedVoucher.voucher > 0 ? `${fmt(selectedVoucher.voucherCount)} lượt · ${percentage(selectedVoucher.voucher, total.revenue)} doanh thu` : "Chưa phát sinh voucher", target: "trips" as const, drill: { source: "included", amount: "revenue" } },
    { label: "Vé âm", amount: selectedVoucher.negativeVoucher, delta: periodDelta(selectedVoucher.negativeVoucher, prevVoucher.negativeVoucher, "neutral"), deltaTitle: `Kỳ trước (${prevRange.label}): ${money(prevVoucher.negativeVoucher)}`, compareRef: "kỳ trước", hint: selectedVoucher.negativeVoucher > 0 ? `${fmt(selectedVoucher.negativeVoucherCount)} lượt · mệnh giá ${money(selectedVoucher.negativeVoucherFace)}` : "Chưa phát sinh vé âm", target: "trips" as const, drill: { source: "VA", amount: "revenue" } },
    { label: "Miễn / giảm", amount: discountTotal, delta: periodDelta(discountTotal, prevDiscountTotal, "neutral"), deltaTitle: `Kỳ trước (${prevRange.label}): ${money(prevDiscountTotal)}`, compareRef: "kỳ trước", hint: `${fmt(discountedCount)} lượt · ${discountGroups.length} nhóm chính sách`, target: "trips" as const, drill: { policy: "*", amount: "reduction" } },
    { label: "Doanh thu thuê bao", amount: subCurrentAmount, delta: periodDelta(subCurrentAmount, prevSubAmount, "revenue"), deltaTitle: prevSubAmount !== null ? `Tháng ${prevReportMonth.split("-").reverse().join("/")}: ${money(prevSubAmount)}` : undefined, compareRef: `T${Number(prevReportMonth.slice(5))}`, hint: `Tích hợp SAP → TGX · T${Number(reportMonth.slice(5))}/${reportMonth.slice(0, 4)} (${fmt(subs.length)} HĐ)`, target: "close" as const, drill: { month: reportMonth, amount: "revenue" } },
  ]

  const singleEstateScope = activeEstates.length === 1
  const unitTabLabel = singleEstateScope ? "Theo bãi xe" : "Theo công ty"
  const unitRankingItems = singleEstateScope
    ? [...groupRows(regularRows, (row) => row.site)]
        .map(([site, rows]) => {
          const amounts = totals(rows)
          const vb = voucherBreakdown(rows)
          const label = siteLabelOf(site)
          return {
            id: site,
            label,
            subLabel: `${fmt(amounts.count)} lượt tính phí`,
            revenue: amounts.revenue,
            paid: amounts.paid,
            voucher: vb.voucher,
            manualVoucher: vb.negativeVoucher,
          }
        })
        .sort((a, b) => b.revenue - a.revenue)
    : [...groupRows(regularRows, (row) => row.estate)]
        .map(([estate, rows]) => {
          const amounts = totals(rows)
          const vb = voucherBreakdown(rows)
          const siteCount = new Set(rows.map((row) => row.site)).size
          const label = estateName(estate)
          return {
            id: estate,
            label,
            subLabel: `${siteCount} bãi · ${fmt(amounts.count)} lượt tính phí`,
            revenue: amounts.revenue,
            paid: amounts.paid,
            voucher: vb.voucher,
            manualVoucher: vb.negativeVoucher,
          }
        })
        .sort((a, b) => b.revenue - a.revenue)
  const topRevenueSites = !singleEstateScope
    ? [...groupRows(regularRows, (row) => row.site)]
        .map(([site, rows]) => {
          const amounts = totals(rows)
          const info = siteById(site)
          const label = siteNameOf(site)
          return {
            id: site,
            label,
            parent: estateName(info?.estate ?? rows[0]?.estate ?? ""),
            revenue: amounts.revenue,
          }
        })
        .filter((item) => item.revenue > 0)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 3)
    : []

  const sourceCardItems = sourceLines(false)
    .filter((row) => row.source && row.source !== "FREE" && row.source !== "SUB")
    .map((row) => {
      const amounts = totals(row.rows)
      const countText = row.source === "MT" ? `${fmt(row.rows.length)} biên bản` : row.source === "DC" ? `${fmt(amounts.count)} lượt đặt chỗ` : `${fmt(amounts.count)} lượt`
      return {
        code: row.source,
        label: row.name,
        revenue: amounts.revenue,
        countText,
        color: sourceColors[row.source] ?? blue,
      }
    })
    .sort((a, b) => b.revenue - a.revenue)

  const sortedSubItems = subs.length
    ? subGroups(subs)
        .map(({ group, items }) => {
          const data = subscriptionRow(group, items)
          const gross = Number(data["Doanh thu (₫)"])
          const paidVal = Number(data["Đã thu (₫)"])
          const unpaidVal = Number(data["Chưa thu (₫)"])
          return {
            group,
            count: items.length,
            gross,
            paid: paidVal,
            unpaid: unpaidVal,
            onDrill: (amount?: string) => go({ label: group, group, month: reportMonth, amount }),
          }
        })
        .sort((a, b) => b.gross - a.gross)
    : []

  const reportMonthOperating = monthlyOperating(reportMonth)
  const reportMonthSub = Number(subTotal["Doanh thu (₫)"])
  const reportMonthSubPaid = Number(subTotal["Đã thu (₫)"])

  const allVehiclesTotal = totals(allVehicles)
  const allVehiclesVoucher = voucherBreakdown(allVehicles)
  const dailyMethods = [
    ...methods.map((method, i) => ({
      key: method,
      label: methodDisplayName(method),
      color: paymentColors[i],
      total: allVehiclesTotal.moneyByMethod[i] ?? 0,
      cashless: i > 0,
    })),
    {
      key: "Voucher",
      label: "Voucher",
      color: paymentColors[4],
      total: allVehiclesVoucher.voucher,
      cashless: false,
    },
    {
      key: "VeAm",
      label: "Vé âm",
      color: violet,
      total: allVehiclesVoucher.negativeVoucher,
      cashless: false,
    },
  ]
  const prevDaily = groupRows(prevAllVehicles, (row) => row.revenueDay)
  const toDailyPoints = (pointDays: string[], sourceMap: Map<string, LedgerRow[]>) => pointDays.map((value) => {
    const dayRows = sourceMap.get(value) ?? []
    const amounts = totals(dayRows)
    const dayVoucher = voucherBreakdown(dayRows)
    const dow = dayOfWeekBadge(value)
    const values: Record<string, number> = { Voucher: dayVoucher.voucher, VeAm: dayVoucher.negativeVoucher }
    methods.forEach((method, i) => { values[method] = amounts.moneyByMethod[i] ?? 0 })
    return {
      day: value,
      label: date(value).slice(0, 5),
      subLabel: dow.label,
      weekend: dow.weekend,
      total: amounts.collected + dayVoucher.voucher + dayVoucher.negativeVoucher,
      values,
    }
  })
  const dailyPoints = toDailyPoints(days, daily)
  const compareDailyPoints = toDailyPoints(prevRange.days, prevDaily)

  return <>
    {exportAction?.(<Button onClick={exportReport}><Download size={15} /> Xuất báo cáo (mẫu 4.3)</Button>)}
    {!!mismatches.length && <div className="parking-banner error" role="alert"><TriangleAlert size={16} />
      {fmt(mismatches.length)} lượt không cân bằng · {[...new Set(mismatches.map((row) => estateName(row.estate)))].join(", ")}
    </div>}
    <div className="parking-kpis revenue-kpis">{kpis.map((item) => {
      const clickable = item.target === "close"
      const cls = "summary-card"
      const inner = <>
        <div className="summary-top">{item.label} (₫)</div>
        <div className="summary-value">{item.amount === null ? "—" : fmt(item.amount)}</div>
        {item.delta && <div className={`revenue-kpi-delta is-${item.delta.tone}`} title={item.deltaTitle}>
          {item.delta.direction === "up" ? "▲ " : item.delta.direction === "down" ? "▼ " : ""}{item.delta.label} <span>vs {item.compareRef}</span>
        </div>}
        <div className="summary-sub">{item.hint}</div>
      </>
      return clickable ? <button type="button" key={item.label}
        className={cls}
        disabled={item.amount === null}
        title="Dữ liệu tích hợp từ SAP về hệ thống TGX · bấm để xem chi tiết thuê bao tháng"
        onClick={() => go({ label: item.label, ...item.drill })}>
        {inner}
      </button> : <div key={item.label} className={cls}>{inner}</div>
    })}</div>

    <div className="parking-chart-layout revenue-chart-layout">
      <CardChart index={0} description={`${dateSpan(filter.start, filter.end)} · tất cả loại xe${dailyAverage > 0 ? ` · trung bình ${money(dailyAverage)}/ngày` : ""}`}
        note="Chọn hình thức thanh toán ở bảng bên phải để xem xu hướng ngày riêng hoặc bật/tắt đường kỳ liền trước; mở số liệu chi tiết để xem từng ngày và từng ca."
        detail={() => open(0)}>
        <RevenueDailyTrend
          days={dailyPoints}
          methods={dailyMethods}
          compareDays={compareDailyPoints}
          compareLabel={`${date(prevRange.start).slice(0, 5)}–${date(prevRange.end).slice(0, 5)}`}
          showCompare={showCompare}
          onToggleCompare={() => setShowCompare((old) => !old)}
        />
      </CardChart>

      <CardChart index={1}
        description={unitView === "unit"
          ? `${singleEstateScope ? `${unitRankingItems.length} bãi xe` : `${unitRankingItems.length} công ty`} · ${fmt(total.count)} lượt tính phí · tổng ${money(total.revenue)}`
          : `${sourceCardItems.length} nguồn thu · ${fmt(total.count)} lượt tính phí · tổng ${money(total.revenue)}`}
        headerExtra={<div className="revenue-mode-toggle" role="group" aria-label="Chế độ xem doanh thu">
          <button type="button" aria-pressed={unitView === "unit"} className={unitView === "unit" ? "is-active" : ""} onClick={() => setUnitView("unit")}>{unitTabLabel}</button>
          <button type="button" aria-pressed={unitView === "source"} className={unitView === "source" ? "is-active" : ""} onClick={() => setUnitView("source")}>Theo nguồn thu</button>
        </div>}
        note={unitView === "unit"
          ? `Tiền thừa phát sinh ${money(total.excess)} được theo dõi riêng. Chuyển tab để xem theo nguồn thu hoặc mở số liệu chi tiết.`
          : `Sắp giảm dần theo doanh thu của ${sourceCardItems.length} nguồn thu; mở số liệu chi tiết để xem tách theo loại xe.`}
        detail={() => open(1)}>
        {unitView === "unit"
          ? <RevenueUnitRanking items={unitRankingItems} totalRevenue={total.revenue} topSites={topRevenueSites} />
          : <RevenueSourceList items={sourceCardItems} totalRevenue={total.revenue} />}
      </CardChart>

      <CardChart index={2}
        description={`${fmt(serviceTotal.count)} lượt dịch vụ · ${money(serviceTotal.revenue)} · bình quân ${money(overallAvgPerTrip)}/lượt`}
        headerExtra={<div className="revenue-mode-toggle" role="group" aria-label="Chế độ xem loại xe và gói dịch vụ">
          <button type="button" aria-pressed={serviceView === "vehicle"} className={serviceView === "vehicle" ? "is-active" : ""} onClick={() => setServiceView("vehicle")}>Theo loại xe</button>
          <button type="button" aria-pressed={serviceView === "service"} className={serviceView === "service" ? "is-active" : ""} onClick={() => setServiceView("service")}>Theo gói dịch vụ</button>
        </div>}
        note={`Cột dọc so sánh tỷ trọng doanh thu và lượt tính phí; đường cam là phí TB/lượt (kỳ trước: ${prevRange.label}). Không gồm Phí cấp phát thẻ và Đặt chỗ trước.`}
        detail={() => open(2)}>
        <RevenueServiceBreakdown
          items={activeServiceItems}
          totalRevenue={serviceTotal.revenue}
          totalCount={serviceTotal.count}
          overallAvg={overallAvgPerTrip}
          prevOverallAvg={prevOverallAvgPerTrip}
          prevLabel={prevRange.label}
        />
      </CardChart>

      <CardChart index={3} description={`${fmt(discountedCount)} lượt · ${discountGroups.length} nhóm chính sách / nguồn voucher`} detail={() => open(3)}
        note={<>Gộp theo nhóm chính sách / đợt phát hành voucher (Top 4 + Khác); xem chi tiết để đối chiếu đủ từng mã.
          {reviews > 0 && <> {reviews} lượt VinFast cần kiểm tra.</>}</>}>
        <RevenueDonut label="Miễn / giảm"
          items={visibleDiscounts.map((row, index) => ({ id: row.key, label: row.label, value: row.value,
            color: row.key === "other" ? "var(--muted-foreground)" : paymentColors[index % paymentColors.length],
            detail: row.key === "other" ? `${row.codes.length} mã chính sách / voucher` : `${fmt(row.count)} lượt${row.codes.length > 1 ? ` · ${row.codes.length} mã` : ""}` }))} />
      </CardChart>

      <CardChart index={4}
        description={`Tháng ${reportMonth.split("-").reverse().join("/")} · ${subs.length ? `${fmt(subs.length)} hợp đồng tích hợp từ SAP về TGX` : "Chưa có dữ liệu tích hợp từ SAP"}`}
        headerExtra={<span className="revenue-source-badge" title="Dữ liệu đồng bộ ngược từ SAP về hệ thống TGX, không phải dữ liệu hiện có của TGX Parking">Tích hợp SAP → TGX</span>}
        note={subs.length
          ? "Dữ liệu tích hợp từ SAP về hệ thống TGX (không phải dữ liệu hiện có của TGX Parking). Mỗi dòng nối từ Đã thu (chấm xanh) đến Doanh thu (vòng cam); đoạn cam thể hiện khoản còn chưa thu."
          : `Dữ liệu tích hợp từ SAP về hệ thống TGX. Tổng doanh thu bãi xe tháng ${reportMonth.split("-").reverse().join("/")}: ${money(reportMonthOperating)} (chưa gồm thuê bao).`}
        detail={() => open(4)}>
        <RevenueShareSummary
          title={`Tổng doanh thu bãi xe tháng ${reportMonth.split("-").reverse().join("/")}`}
          badge={reportMonthSub > 0 ? `Đã thu TB ${percentage(reportMonthSubPaid, reportMonthSub)}` : undefined}
          parts={[
            { label: "Theo lượt & khoản thu", value: reportMonthOperating, color: "var(--muted-foreground)" },
            { label: "Thuê bao (SAP → TGX)", value: reportMonthSub, color: blue, action: subs.length ? () => go({ label: "Thuê bao", month: reportMonth, amount: "revenue" }) : undefined },
          ]}
        />
        <RevenueSubDumbbell items={sortedSubItems} />
      </CardChart>
    </div>

    {popup !== null && <Overlay wide className={popup >= 2 ? "revenue-dialog-medium" : ""} title={`${names[popup]} · Số liệu chi tiết`} subtitle={`${dateSpan(filter.start, filter.end)} · ${filter.estate ? revenueSelectionLabel(filter.estate, estateName) : "Tất cả công ty"}${filter.region ? " · " + revenueSelectionLabel(filter.region, regionName) : ""}${filter.vehicle && popup !== 0 ? " · " + filter.vehicle.split("|").join(", ") : ""}`}
      onClose={() => setPopup(null)} footer={<><ExportButton onClick={() => exportFile("SoLieuDoanhThu", () => ({ "Số liệu": exportRows() }))} />
        <Button onClick={() => setPopup(null)}>Đóng</Button></>}>{table}</Overlay>}
  </>
}
