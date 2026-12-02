import { Component, useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import { ArrowUpRight, Building2, CreditCard, Download, LoaderCircle, PieChart, Table2, TrendingUp, TriangleAlert } from "lucide-react"
import { Button, Field, Heading, Input, Overlay, Select } from "./ui"
import { date, fmt } from "./data"
import { allowedSites, siteById } from "./parking-model"
import type { ParkingAccess, ParkingSettings } from "./parking-model"
import { ExportButton, ParkingTable, ParkingTabs, TextLink, allOption } from "./parking-ui"
import type { ExportParking, ExportRow, TableColumn } from "./parking-ui"
import { amountKeys, amountLabels, dateCell, daysFor, estateName, methods, monthEnd, revenueAccess, revenueShifts, scopeRows, sources, subscriptionGroups, subscriptionRevenue, totals } from "./revenue-model"
import type { AmountKey, LedgerRow, RevenueFilter, RevenueState } from "./revenue-model"
import { balances, changeRow, dateSpan, dayRow, dayStatus, debtRow, discountRows, formatCell, groupRows, ledgerRow, lossRow, money, percentage, sourceRow, subscriptionRow } from "./revenue-tables"
import { revenueDebtPatch, revenueDrillTarget, revenueLookupPatch } from "./revenue-lookup"
import type { RevenueDrill } from "./revenue-lookup"
import { revenueMatches, revenueSelectionLabel } from "./revenue-filter-values"
import { discountChartGroups, topDiscountGroups } from "./revenue-charts"
import { RevenueDailyTrend, RevenueDebtDonut, RevenueDonut, RevenueShareSummary, RevenueSourceList, RevenueSubDumbbell, RevenueUnitRanking } from "./RevenueCharts"
import { revenueHistoryParams } from "./revenue-entry"

export type RevenueNavigate = (patch: Record<string, string | null>, screen?: import("./revenue-model").RevenueScreen | import("./parking-model").ParkingScreen, preserve?: boolean) => void
export type Drill = RevenueDrill
const names = [
  "Tiền thu theo ngày và phương thức",
  "Doanh thu theo đơn vị & nguồn thu",
  "Miễn / giảm theo chính sách",
  "Công nợ voucher theo loại đơn vị",
  "Doanh thu thuê bao",
]
const blue = "#397ac5", orange = "#e68446", green = "#34a283", violet = "#8468be"
const paymentColors = [blue, orange, green, "#ca729b", "#6478bd", violet]
const debtTypeColors = [blue, orange, violet, green, "#6478bd"]
const sourceColors: Record<string, string> = {
  VL: blue, VA: orange, VG: "#34a283", CT: "#6478bd", MT: "#ca729b", DC: "#2f8f83", APP: "#8c9bb0",
}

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
  const Icon = index === 0 ? TrendingUp : index === 1 ? Building2 : index === 2 || index === 3 ? PieChart : CreditCard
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
const compactMoney = (amount: number) => Math.abs(amount) >= 1e6
  ? `${(amount / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr` : fmt(amount)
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
}
export default function RevenueDashboard({ ledger, state, parking, filter, access, cutoff, actor, exportFile, navigate, exportAction }: Props & {
  exportAction?: (action: ReactNode) => ReactNode
}) {
  const [popup, setPopup] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const [split, setSplit] = useState(false)
  const [unitFilter, setUnitFilter] = useState("")
  const [month, setMonth] = useState(filter.end.slice(0, 7))
  const [unitView, setUnitView] = useState<"unit" | "source">("unit")
  const [sourceTab, setSourceTab] = useState<"Theo công ty PnL" | "Theo nguồn thu">("Theo công ty PnL")
  const selected = useMemo(() => scopeRows(ledger, filter, access), [ledger, filter, access])
  const allVehicles = useMemo(() => scopeRows(ledger, filter, access, false), [ledger, filter, access])
  const sites = allowedSites(access).filter((site) => revenueMatches(site.estate, filter.estate))
  const total = totals(selected)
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
  const debt = balances(ledger, selected, state, cutoff)
  const owed = debt.reduce((n, row) => n + row.remaining, 0)
  const overdue = debt.reduce((n, row) => n + row.overdue, 0)
  const reportMonth = filter.end.slice(0, 7)
  const subs = subscriptionRevenue(reportMonth, filter, access)
  const subTotal = subscriptionRow("Tổng cộng", subs)
  const subsDetail = popup === 4 && month !== reportMonth ? subscriptionRevenue(month, filter, access) : subs
  const adjustments = state.changes.filter((row) => sites.some((site) => site.estate === row.estate) && revenueMatches(row.site, filter.site) && row.recorded >= filter.start && row.recorded <= filter.end)
  const go = (drill: Drill) => {
    if (!revenueAccess(access, "revenue-lookup")) return
    const current = window.location.search
    setPopup(null)
    const debtPatch = revenueAccess(access, "revenue-debt") ? revenueDebtPatch(filter, drill, cutoff) : null
    if (debtPatch) {
      navigate({ ...debtPatch, origin: current }, "revenue-debt", false)
      return
    }
    const target = revenueDrillTarget(drill)
    const patch = revenueLookupPatch(filter, drill)
    if (target === "revenue-close") {
      navigate({ ...patch, closeTab: "non-trip", origin: current }, "revenue-close", false)
      return
    }
    navigate({ ...patch, revView: "1", origin: current, originScreen: "revenue-report" }, "parking-trips", false)
  }
  const open = (index: number, focus?: string) => {
    setPopup(index); setExpanded(focus ? [focus] : []); setSplit(false); setUnitFilter(""); setMonth(reportMonth)
    setSourceTab(unitView === "source" ? "Theo nguồn thu" : "Theo công ty PnL")
  }
  const toggle = (key: string) => setExpanded((old) => old.includes(key) ? old.filter((value) => value !== key) : [...old, key])
  const toggleLink = (key: string, label: string) => <TextLink onClick={() => toggle(key)}>{expanded.includes(key) ? "▾" : "▸"} {label}</TextLink>
  const link = (value: ExportRow[string], drill: Drill) => typeof value === "number" && value !== 0 && !["gross", "net", "vat"].includes(drill.amount || "")
    ? <TextLink onClick={() => go(drill)}>{fmt(value)}</TextLink> : undefined
  const moneyKey = (column: string) => amountKeys.find((key) => `${amountLabels[key]} (₫)` === column)
  const context = (label: string, column: string, extra: Omit<Drill, "label"> = {}): Drill => ({
    ...extra, label: `${label} · ${column.replace(" (₫)", "")}`,
    amount: column === "Còn phải thu (₫)" ? "receivable" : column === "Voucher (₫)" ? "debt"
      : methods.some((method) => `${method} (₫)` === column) ? column : moneyKey(column),
  })
  const totalName = access.estate ? "Tổng trong phạm vi quyền" : "Tổng cộng"
  const revenueSources = Object.entries(sources)
  const estateGroups = groupRows(selected, (row) => row.estate)
  const activeEstates = [...new Set(sites.map((site) => site.estate))]
  const regularRows = selected.filter((row) => row.source !== "FREE" && row.source !== "SUB")
  const subGroups = (rows: typeof subs, separated = false) =>
    (separated ? [...groupRows(rows, (row) => row.estate)] : [["", rows] as const]).flatMap(([estate, items]) =>
      subscriptionGroups.map((group) => ({ estate, group, items: items.filter((row) => row.group === group) })))
  const monthlyOperating = (value: string) => totals(scopeRows(ledger, { ...filter, start: `${value}-01`, end: monthEnd(value) < cutoff ? monthEnd(value) : cutoff }, access)).revenue
  const sourceLines = (includeVehicles: boolean) => [
    { name: totalName, rows: regularRows, source: "", vehicle: "" },
    ...revenueSources.flatMap(([source, label]) => {
      const rows = selected.filter((row) => row.source === source)
      const heading = { name: `${label} (${source})`, rows, source, vehicle: "" }
      return [heading, ...(includeVehicles && source !== "MT" && source !== "CT"
        ? [...groupRows(rows, (row) => row.vehicle)].map(([vehicle, items]) => ({ name: vehicle, rows: items, source, vehicle })) : [])]
    }),
  ]
  const sourceData = (row: ReturnType<typeof sourceLines>[number]) => row.source === "APP" && filter.end < "2027-03-01" && !row.rows.length
    ? { "Đơn vị / nguồn thu": row.name, "Doanh thu (₫)": "Chưa có dữ liệu" } : sourceRow(row.name, row.rows, row.source)
  const dayEntries = days.slice().reverse().map((value) => ({ day: value, rows: day(value) }))
  const dayBreakdown = (includeShifts: boolean) => [
    { label: totalName, day: "", shift: "", estate: "", rows: allVehicles, status: "" },
    ...dayEntries.flatMap((entry) => [{
      label: date(entry.day), day: entry.day, shift: "", estate: "", rows: entry.rows,
      status: activeEstates.map((id) => `${activeEstates.length > 1 ? estateName(id) + ": " : ""}${status(id, entry.day)}`).join(" · "),
    }, ...(includeShifts ? sites.filter((site) => revenueMatches(site.id, filter.site)).flatMap((site) =>
      revenueShifts(site.id, entry.day, parking, state).map((shift) => ({
        label: `${site.label} · ${shift.name}`, day: entry.day, shift: shift.id, estate: site.estate,
        rows: entry.rows.filter((row) => row.shiftId === shift.id),
        status: state.closes[shift.id] ? `Đã chốt · ${state.closes[shift.id].actor}` : "Chưa chốt",
      }))) : [])]),
  ]
  const lossEntries = [
    { label: totalName, rows: selected, estate: "", site: "" },
    ...[...estateGroups].flatMap(([estate, rows]) => [
      { label: estateName(estate), rows, estate, site: "" },
      ...[...groupRows(rows, (row) => row.site)].map(([site, items]) => ({ label: siteById(site)?.label ?? site, rows: items, estate, site })),
    ]),
  ]
  const discountExport = (rows: ReturnType<typeof discountRows>) => [
    { "Chính sách": totalName, "Số lượt": discountedCount, "Giá niêm yết (₫)": totals(selected.filter((row) => row.discounts.length), true).gross,
      "Miễn / giảm (₫)": discountTotal, "Miễn toàn bộ": selected.filter((row) => row.source === "FREE").length, "Cần kiểm tra": reviews },
    ...rows.map((row) => row.data),
  ]
  const exportReport = () => exportFile("BaoCaoDoanhThu", () => ({
    "Thông tin": [{
      "Từ ngày": dateCell(filter.start), "Đến ngày": dateCell(filter.end), "Số liệu đến": dateCell(cutoff),
      "Công ty PnL": filter.estate ? revenueSelectionLabel(filter.estate, estateName) : "Tất cả trong phạm vi quyền",
      "Bãi xe": filter.site ? revenueSelectionLabel(filter.site, (id) => siteById(id)?.label ?? id) : "Tất cả", "Loại xe": filter.vehicle.split("|").join(", ") || "Tất cả",
      "Người xuất": actor, "Giờ xuất": new Date(Date.now() + 7 * 3600000),
    }, ...activeEstates.flatMap((estate) => days.map((day) => ({ "Công ty PnL": estateName(estate), "Ngày doanh thu": dateCell(day),
      "Trạng thái chốt": status(estate, day), "Giờ bắt đầu ngày doanh thu": state.configs.find((row) => row.estate === estate && row.from <= day)?.hour ?? "07:00" })))],
    "1-TongHop": sourceLines(true).map(sourceData),
    "2-ThuTienTheoNgay": dayBreakdown(true).map((row) => dayRow(row.label, row.rows, row.status)),
    "3-MienGiam": discountExport(discounts), "4-CongNo": debt.map(debtRow), "5-ThatThu": lossEntries.map((row) => lossRow(row.label, row.rows)),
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
      data={(row) => dayRow(row.label, row.rows, row.status)} link={(row, column, value) =>
        column === "Ngày doanh thu / ca" && row.day && !row.shift ? toggleLink(row.day, row.label)
          : link(value, context(row.label, column, { day: row.day, shift: row.shift, source: "included", vehicle: "*" }))} />
      {adjustments.length > 0 && <div className="parking-banner">{fmt(adjustments.length)} khoản điều chỉnh sau chốt
        <TextLink onClick={() => { setPopup(null); navigate({ ...filter, ...revenueHistoryParams(filter), origin: window.location.search }, "revenue-close", false) }}>Xem lịch sử ghi nhận</TextLink></div>}</>
  }
  if (popup === 1) {
    const srcRows = sourceLines(true)
    const pnlRows = [{ label: totalName, rows: regularRows, estate: "", site: "" }, ...[...estateGroups].flatMap(([estate, rows]) =>
      [{ label: estateName(estate), rows: rows.filter((row) => row.source !== "FREE" && row.source !== "SUB"), estate, site: "" },
        ...[...groupRows(rows, (row) => row.site)].map(([site, items]) => ({ label: siteById(site)?.label ?? site, rows: items.filter((row) => row.source !== "FREE" && row.source !== "SUB"), estate, site }))])]
    exportRows = () => sourceTab === "Theo nguồn thu" ? srcRows.map(sourceData) : pnlRows.map((row) => sourceRow(row.label, row.rows))
    table = <>
      <div className="revenue-popup-controls">
        <ParkingTabs options={["Theo công ty PnL", "Theo nguồn thu"]} value={sourceTab} change={(value) => { setSourceTab(value as typeof sourceTab); setExpanded([]) }} />
      </div>
      {sourceTab === "Theo nguồn thu"
        ? <DataTable rows={srcRows.filter((row) => !row.vehicle || expanded.includes(row.source))} rowKey={(row) => `${row.source}/${row.vehicle}`}
            data={sourceData} link={(row, column, value) => column === "Đơn vị / nguồn thu" && row.source && !row.vehicle && srcRows.some((item) => item.source === row.source && item.vehicle)
              ? toggleLink(row.source, row.name) : link(value, context(row.name, column, { source: row.source || "included", vehicle: row.vehicle }))} />
        : <DataTable rows={pnlRows.filter((row) => !row.site || expanded.includes(row.estate))} rowKey={(row) => row.label}
            data={(row) => sourceRow(row.label, row.rows)} link={(row, column, value) => column === "Đơn vị / nguồn thu" && row.estate && !row.site
              ? toggleLink(row.estate, row.label) : link(value, context(row.label, column, { estate: row.estate, site: row.site, source: "included" }))} />}
    </>
  }
  if (popup === 2) {
    const rows = discountRows(selected, state, split)
    const items = [{ code: "", estate: "", label: totalName, data: discountExport([])[0] }, ...rows]
    exportRows = () => discountExport(rows)
    table = <><label className="revenue-toggle"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />Tách theo công ty PnL</label>
      <DataTable rows={items} rowKey={(row) => `${row.code}/${row.estate}`} data={(row) => row.data}
        link={(row, column, value) => link(value, context(row.label, column, { estate: row.estate, policy: row.code || "*", review: column === "Cần kiểm tra" ? "1" : undefined }))} /></>
  }
  if (popup === 3) {
    const rows = debt.filter((row) => !unitFilter || row.type === unitFilter)
    exportRows = () => rows.map(debtRow)
    table = <><div className="revenue-popup-controls"><Field label="Loại đơn vị"><Select value={unitFilter} options={[allOption("Tất cả loại đơn vị"), ...new Set(debt.map((row) => row.type))]}
      onChange={(e) => setUnitFilter(e.target.value)} /></Field></div>
      <DataTable rows={rows} rowKey={(row) => row.id} data={debtRow}
        link={(row, column, value) => link(value, { label: `${row.name} · ${column}`, unit: row.id,
          amount: column === "Đã trả (₫)" ? "debtPaid" : column === "Còn nợ (₫)" ? "debtRemaining" : column === "Quá hạn (₫)" ? "overdue" : "debt" })} /></>
  }
  if (popup === 4) {
    const monthTotal = subscriptionRow(totalName, subsDetail)
    const rows = [{ estate: "", group: totalName, items: subsDetail }, ...subGroups(subsDetail, split)]
    exportRows = () => rows.map((row) => ({ ...subscriptionRow(row.group, row.items), ...(split ? { "Công ty PnL": estateName(row.estate) } : {}) }))
    table = <><div className="revenue-popup-controls">
      <Field label="Tháng dịch vụ"><Input type="month" max={cutoff.slice(0, 7)} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Field>
      <label className="revenue-toggle"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />Tách theo công ty PnL</label>
    </div>
      {month === cutoff.slice(0, 7) && <div className="parking-banner warning">Tháng chưa kết thúc</div>}
      {subsDetail.length ? <DataTable rows={rows} rowKey={(row) => `${row.group}/${row.estate}`}
        data={(row) => ({ ...subscriptionRow(row.group, row.items), ...(split ? { "Công ty PnL": estateName(row.estate) } : {}) })}
        link={(row, column, value) => link(value, { label: `${row.group} · ${column}`, month, group: row.group === totalName ? "" : row.group, estate: row.estate,
          amount: column === "Đã thu (₫)" ? "subPaid" : column === "Chưa thu (₫)" ? "subUnpaid" : moneyKey(column) })} /> : <div className="parking-empty">Chưa có dữ liệu SAP của tháng</div>}
      <div className="parking-banner">Tổng doanh thu bãi xe {money(monthlyOperating(month) + Number(monthTotal["Doanh thu (₫)"]))}{!subsDetail.length && " · chưa gồm thuê bao"}</div></>
  }

  const kpis = [
    { label: "Doanh thu", amount: total.revenue, hint: `${fmt(total.count)} lượt tính doanh thu`, target: "trips" as const, drill: { source: "included", amount: "revenue" } },
    { label: "Đã thu", amount: total.paid, hint: `${percentage(total.paid, total.revenue)} doanh thu`, target: "trips" as const, drill: { source: "included", amount: "paid" } },
    { label: "Còn nợ voucher", amount: owed, hint: `Quá hạn ${money(overdue)}`, target: "debt" as const, drill: { amount: "debtRemaining" } },
    { label: "Thất thu", amount: total.lost, hint: `${percentage(total.lost, total.revenue)} doanh thu`, target: "trips" as const, warning: true, drill: { source: "included", amount: "lost" } },
    { label: "Miễn / giảm", amount: discountTotal, hint: `${fmt(discountedCount)} lượt · ${discountGroups.length} nhóm chính sách`, target: "trips" as const, drill: { policy: "*", amount: "reduction" } },
    { label: "Doanh thu thuê bao", amount: subs.length ? Number(subTotal["Doanh thu (₫)"]) : null, hint: `Tháng ${reportMonth.split("-").reverse().join("/")} · ${fmt(subs.length)} thuê bao`, target: "close" as const, drill: { month: reportMonth, amount: "revenue" } },
  ]

  const singleEstateScope = activeEstates.length === 1
  const unitTabLabel = singleEstateScope ? "Theo bãi xe" : "Theo công ty PnL"
  const unitRankingItems = singleEstateScope
    ? [...groupRows(regularRows, (row) => row.site)]
        .map(([site, rows]) => {
          const amounts = totals(rows)
          const label = siteById(site)?.label ?? site
          return {
            id: site,
            label,
            subLabel: `${fmt(amounts.count)} lượt · đã thu ${percentage(amounts.paid, amounts.revenue)}`,
            revenue: amounts.revenue,
            paid: amounts.paid,
            debt: amounts.debt,
            lost: amounts.lost,
            onDrill: (amount: "revenue" | "paid" | "debt" | "lost") => go({ label: `${label} · ${amountLabels[amount]}`, site, source: "included", amount }),
          }
        })
        .sort((a, b) => b.revenue - a.revenue)
    : [...groupRows(regularRows, (row) => row.estate)]
        .map(([estate, rows]) => {
          const amounts = totals(rows)
          const siteCount = new Set(rows.map((row) => row.site)).size
          const label = estateName(estate)
          return {
            id: estate,
            label,
            subLabel: `${siteCount} bãi · ${fmt(amounts.count)} lượt · đã thu ${percentage(amounts.paid, amounts.revenue)}`,
            revenue: amounts.revenue,
            paid: amounts.paid,
            debt: amounts.debt,
            lost: amounts.lost,
            onDrill: (amount: "revenue" | "paid" | "debt" | "lost") => go({ label: `${label} · ${amountLabels[amount]}`, estate, source: "included", amount }),
          }
        })
        .sort((a, b) => b.revenue - a.revenue)
  const topRevenueSites = !singleEstateScope
    ? [...groupRows(regularRows, (row) => row.site)]
        .map(([site, rows]) => {
          const amounts = totals(rows)
          const info = siteById(site)
          const label = info?.name ?? info?.label ?? site
          return {
            id: site,
            label,
            parent: estateName(info?.estate ?? rows[0]?.estate ?? ""),
            revenue: amounts.revenue,
            onDrill: () => go({ label: `${info?.label ?? label} · Doanh thu`, site, source: "included", amount: "revenue" }),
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
      const missing = row.source === "APP" && filter.end < "2027-03-01" && !row.rows.length ? "Chưa có dữ liệu · dự kiến 03/2027" : undefined
      const countText = row.source === "MT" ? `${fmt(row.rows.length)} biên bản` : row.source === "CT" ? `${fmt(row.rows.length)} phiếu thu` : row.source === "DC" ? `${fmt(amounts.count)} lượt đặt chỗ` : `${fmt(amounts.count)} lượt`
      return {
        code: row.source,
        label: row.name,
        revenue: amounts.revenue,
        countText,
        color: sourceColors[row.source] ?? blue,
        missing,
        action: () => go({ label: `${row.name} · Doanh thu`, source: row.source, amount: "revenue" }),
      }
    })
    .sort((a, b) => (a.missing ? 1 : 0) - (b.missing ? 1 : 0) || b.revenue - a.revenue)

  const debtByType = [...groupRows(debt, (row) => row.type)]
    .map(([label, rows]) => {
      const sum = (key: "paid" | "remaining" | "overdue") => rows.reduce((n, row) => n + row[key], 0)
      return { label, rows, incurred: rows.reduce((n, row) => n + row.incurred, 0), paid: sum("paid"), remaining: sum("remaining"), inTerm: sum("remaining") - sum("overdue"), overdue: sum("overdue") }
    })
  const knownDebtTypes = debtByType.filter((item) => item.label !== "Chưa xác định").sort((a, b) => b.incurred - a.incurred)
  const unknownDebt = debtByType.find((item) => item.label === "Chưa xác định")
  const totalDebtPaid = debt.reduce((n, row) => n + row.paid, 0)
  const totalDebtInTerm = Math.max(0, owed - overdue)
  const debtDonutItems = (knownDebtTypes.length ? knownDebtTypes : debtByType).map((item, index) => ({
    label: item.label,
    incurred: item.incurred,
    paid: item.paid,
    remaining: item.remaining,
    overdue: item.overdue,
    color: debtTypeColors[index % debtTypeColors.length],
    onDrill: (amount: "debt" | "debtPaid" | "debtRemaining" | "overdue") => go({ label: item.label, unitType: item.label, amount }),
  }))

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
  const dailyMethods = [
    ...methods.map((method, i) => ({
      key: method,
      label: method,
      color: paymentColors[i],
      total: allVehiclesTotal.moneyByMethod[i] ?? 0,
      cashless: i > 0,
      onDrill: () => go({ label: `${method} · kỳ báo cáo`, vehicle: "*", source: "included", amount: `${method} (₫)` }),
    })),
    {
      key: "Voucher",
      label: "Voucher",
      color: violet,
      total: allVehiclesTotal.debt,
      cashless: false,
      onDrill: () => go({ label: "Voucher · kỳ báo cáo", vehicle: "*", source: "included", amount: "debt" }),
    },
  ]
  const dailyPoints = days.map((value) => {
    const amounts = totals(day(value))
    const dow = dayOfWeekBadge(value)
    const values: Record<string, number> = { Voucher: amounts.debt }
    methods.forEach((method, i) => { values[method] = amounts.moneyByMethod[i] ?? 0 })
    return {
      day: value,
      label: date(value).slice(0, 5),
      subLabel: dow.label,
      weekend: dow.weekend,
      total: amounts.collected + amounts.debt,
      values,
      onSelectDay: (methodKey?: string) => {
        const amount = !methodKey ? "receivedOrVoucher" : methodKey === "Voucher" ? "debt" : `${methodKey} (₫)`
        go({ label: `${date(value)} · ${methodKey ?? "Tổng thu"}`, day: value, vehicle: "*", source: "included", amount })
      },
    }
  })

  return <>
    {exportAction?.(<Button onClick={exportReport}><Download size={15} /> Xuất báo cáo (mẫu 4.3)</Button>)}
    {!!mismatches.length && <div className="parking-banner error" role="alert"><TriangleAlert size={16} />
      {fmt(mismatches.length)} lượt không cân bằng · {[...new Set(mismatches.map((row) => estateName(row.estate)))].join(", ")}
    </div>}
    <div className="parking-kpis revenue-kpis">{kpis.map((item) => <button type="button" key={item.label}
      className={`summary-card ${item.warning && total.lost ? "parking-kpi-warning" : ""}`}
      disabled={!revenueAccess(access, "revenue-lookup") || item.amount === null}
      title={item.target === "debt" ? "Xem tại Công nợ voucher" : item.target === "close" ? "Xem tại Doanh thu tổng hợp" : "Xem tại Tra cứu lượt xe"}
      onClick={() => go({ label: item.label, ...item.drill })}>
      <div className="summary-top">{item.label} (₫)</div><div className="summary-value">{item.amount === null ? "—" : fmt(item.amount)}</div><div className="summary-sub">{item.hint}</div>
    </button>)}</div>

    <div className="parking-chart-layout revenue-chart-layout">
      <CardChart index={0} description={`${dateSpan(filter.start, filter.end)} · tất cả loại xe${dailyAverage > 0 ? ` · trung bình ${money(dailyAverage)}/ngày` : ""}`}
        note="Chọn tên phương thức ở bảng bên phải để xem xu hướng ngày riêng; nhấn ngày trên trục hoặc số tiền để tra cứu chi tiết."
        detail={() => open(0)}>
        <RevenueDailyTrend days={dailyPoints} methods={dailyMethods} />
      </CardChart>

      <CardChart index={1}
        description={unitView === "unit"
          ? `${singleEstateScope ? `${unitRankingItems.length} bãi xe` : `${unitRankingItems.length} công ty PnL`} · doanh thu ${money(total.revenue)} · đã thu ${percentage(total.paid, total.revenue)}`
          : `${sourceCardItems.length} nguồn tính doanh thu · ${fmt(total.count)} lượt · tổng ${money(total.revenue)}`}
        headerExtra={<div className="revenue-mode-toggle" role="group" aria-label="Chế độ xem doanh thu">
          <button type="button" aria-pressed={unitView === "unit"} className={unitView === "unit" ? "is-active" : ""} onClick={() => setUnitView("unit")}>{unitTabLabel}</button>
          <button type="button" aria-pressed={unitView === "source"} className={unitView === "source" ? "is-active" : ""} onClick={() => setUnitView("source")}>Theo nguồn thu</button>
        </div>}
        note={unitView === "unit"
          ? `Thu thừa ${money(total.excess)} được theo dõi riêng. Chọn tên đơn vị hoặc đoạn màu để tra cứu giao dịch; chuyển tab để xem theo nguồn thu.`
          : "Sắp giảm dần theo doanh thu của 6 nguồn nghiệp vụ; bấm từng nguồn để tra cứu chi tiết hoặc mở popup để xem tách theo loại xe."}
        detail={() => open(1)}>
        {unitView === "unit"
          ? <RevenueUnitRanking items={unitRankingItems} totalRevenue={total.revenue} topSites={topRevenueSites} />
          : <RevenueSourceList items={sourceCardItems} totalRevenue={total.revenue} />}
      </CardChart>

      <CardChart index={2} description={`${fmt(discountedCount)} lượt · ${discountGroups.length} nhóm chính sách / nguồn voucher`} detail={() => open(2)}
        note={<>Gộp theo nhóm chính sách / đợt phát hành voucher (Top 4 + Khác); xem chi tiết để đối chiếu đủ từng mã.
          {reviews > 0 && <> <TextLink onClick={() => go({ label: "VinFast cần kiểm tra", policy: "CS-01", review: "1", amount: "reduction" })}>{reviews} lượt VinFast cần kiểm tra</TextLink></>}</>}>
        <RevenueDonut label="Miễn / giảm" action={() => go({ label: "Miễn / giảm", policy: "*", amount: "reduction" })}
          items={visibleDiscounts.map((row, index) => ({ id: row.key, label: row.label, value: row.value,
            color: row.key === "other" ? "#9ba8b9" : paymentColors[index % paymentColors.length],
            detail: row.key === "other" ? `${row.codes.length} mã chính sách / voucher` : `${fmt(row.count)} lượt${row.codes.length > 1 ? ` · ${row.codes.length} mã` : ""}`,
            action: () => go({ label: row.label, policy: row.codes.join("|"), amount: "reduction" }) }))} />
      </CardChart>

      <CardChart index={3} description={`Phát sinh ${money(total.debt)} · còn nợ ${money(owed)}${overdue > 0 ? ` · quá hạn ${money(overdue)}` : ""}`}
        note={unknownDebt ? <>Có <TextLink onClick={() => go({ label: "Chưa xác định đơn vị", unitType: "Chưa xác định", amount: "debt" })}>{money(unknownDebt.incurred)}</TextLink> công nợ voucher chưa xác định đơn vị nhận.</> : undefined}
        detail={() => open(3)}>
        <RevenueDebtDonut
          items={debtDonutItems}
          totalPaid={totalDebtPaid}
          totalInTerm={totalDebtInTerm}
          totalOverdue={overdue}
          onSelectTotal={(amount) => go({ label: `Công nợ voucher · ${amount}`, amount })}
        />
        {debt.some((row) => row.remaining > 0) && <div className="revenue-top-debt">
          <div className="revenue-top-debt-head"><span>ĐƠN VỊ CÒN NỢ NHIỀU NHẤT</span><span>CÒN NỢ / QUÁ HẠN</span></div>
          {debt.filter((row) => row.remaining > 0).slice(0, 3).map((row) => <div key={row.id}>
            <TextLink onClick={() => go({ label: row.name, unit: row.id, amount: "debtRemaining" })}>{row.name}</TextLink>
            <span className="revenue-top-debt-amounts">
              <TextLink onClick={() => go({ label: row.name, unit: row.id, amount: "debtRemaining" })}>{money(row.remaining)}</TextLink>
              {row.overdue > 0 && <button type="button" className="revenue-overdue-pill" onClick={() => go({ label: `${row.name} · Quá hạn`, unit: row.id, amount: "overdue" })}>QH {compactMoney(row.overdue)}</button>}
            </span>
          </div>)}
        </div>}
      </CardChart>

      <CardChart index={4} description={`Tháng ${reportMonth.split("-").reverse().join("/")} · ${subs.length ? fmt(subs.length) + " hợp đồng từ SAP" : "Chưa có dữ liệu SAP"}`}
        note={subs.length ? "Mỗi dòng nối từ Đã thu (chấm xanh) đến Doanh thu (vòng cam); đoạn cam thể hiện khoản còn chưa thu." : `Tổng doanh thu bãi xe tháng ${reportMonth.split("-").reverse().join("/")}: ${money(reportMonthOperating)} (chưa gồm thuê bao).`}
        detail={() => open(4)}>
        <RevenueShareSummary
          title={`Tổng doanh thu bãi xe tháng ${reportMonth.split("-").reverse().join("/")}`}
          badge={reportMonthSub > 0 ? `Đã thu TB ${percentage(reportMonthSubPaid, reportMonthSub)}` : undefined}
          parts={[
            { label: "Theo lượt & khoản thu", value: reportMonthOperating, color: "#586a82" },
            { label: "Thuê bao (SAP)", value: reportMonthSub, color: blue, action: subs.length ? () => go({ label: "Thuê bao", month: reportMonth, amount: "revenue" }) : undefined },
          ]}
        />
        <RevenueSubDumbbell items={sortedSubItems} />
      </CardChart>
    </div>

    {popup !== null && <Overlay wide title={`${names[popup]} · Số liệu chi tiết`} subtitle={`${dateSpan(filter.start, filter.end)} · ${filter.estate ? revenueSelectionLabel(filter.estate, estateName) : "Tất cả công ty PnL"}${filter.vehicle && popup !== 0 ? " · " + filter.vehicle.split("|").join(", ") : ""}`}
      onClose={() => setPopup(null)} footer={<><ExportButton onClick={() => exportFile("SoLieuDoanhThu", () => ({ "Số liệu": exportRows() }))} />
        <Button onClick={() => setPopup(null)}>Đóng</Button></>}>{table}</Overlay>}
  </>
}
