import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { ArrowLeft, ChevronsUpDown, Download, FileSpreadsheet, MapPin, Plus } from "lucide-react"
import { Badge, Button, Field, Input, Overlay, Select, Textarea } from "./ui"
import { date, estates, fmt, normalize } from "./data"
import type { ParkingLotRecord } from "./infra-model"
import { allowedSites, isDay, vnNow, vnToday } from "./parking-model"
import type { ParkingAccess, ParkingSettings, Trip } from "./parking-model"
import { allOption, ExportButton, ParkingPagination, ParkingTabs, pageNumber, pageSize } from "./parking-ui"
import type { ExportParking, ExportRow, UpdateParams } from "./parking-ui"
import {
  auditRevenue, dateCell, revenueUnits,
  revenueWrite, scopeRows, timestampCell, unitTypes,
} from "./revenue-model"
import type { LedgerRow, Payment, RevenueFilter, RevenueState } from "./revenue-model"
import type { OperationState } from "./operations-model"
import { balances, debtRow, money, voucherDebtMeasures, voucherDebtValue } from "./revenue-tables"
import type { VoucherDebtMeasure } from "./revenue-tables"
import type { Balance } from "./revenue-tables"
import { isPositiveMoney, referencePattern, validDayUntil } from "./revenue-operations"
import type { RevenueSave } from "./revenue-operations"
import { DataTable } from "./RevenueDashboard"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import RevenueSummaryFilters from "./RevenueSummaryFilters"
import { RevenueAccountingTable } from "./RevenueAccountingTable"
import { RevenueConsolidatedSummaryCards, RevenueConsolidatedTable } from "./RevenueConsolidatedTable"
import {
  buildConsolidatedExcelWorkbook,
  buildConsolidatedRevenueRows,
  groupConsolidatedRows,
  resolveSiteMetadata,
  resolveSiteRegionCode,
} from "./revenue-consolidated"
import type { ConsolidatedGroupBy } from "./revenue-consolidated"
import {
  buildRevenueAccountingForm,
  defaultStartHourForEstates,
  filterLedgerBeforeWindow,
  filterLedgerByWindow,
  resolveSummaryWindow,
  shiftsForWindow,
  windowIncludesRunningShift,
  windowRevenueDays,
} from "./revenue-accounting"
import type { RevenueNavigate } from "./RevenueDashboard"
import {
  buildRevenueSummaryWorkbook,
  buildZfi014Workbook,
  sapDate,
} from "./revenue-zfi014"

export interface RevenueOperationProps {
  state: RevenueState; ledger: LedgerRow[]; parking: ParkingSettings; trips: Trip[]; access: ParkingAccess;
  filter: RevenueFilter; cutoff: string; actor: string; params: URLSearchParams; update: UpdateParams;
  navigate: RevenueNavigate; exportFile: ExportParking; save: RevenueSave; notify: (message: string) => void;
  operations: OperationState;
  parkingLots?: readonly ParkingLotRecord[];
}
export function ReasonDialog({ title, description, action, close, submit }: {
  title: string; description: string; action: string; close: () => void; submit: (reason: string) => void
}) {
  const [reason, setReason] = useState("")
  return <Overlay title={title} subtitle={description} onClose={close} dismissOnBackdrop={false}
    footer={<><Button onClick={close}>Hủy</Button><Button variant="primary" disabled={!reason.trim()} onClick={() => submit(reason.trim())}>{action}</Button></>}>
    <Field label="Lý do" required><Textarea autoFocus maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      <span className="character-count">{reason.length}/500</span></Field>
  </Overlay>
}
export function PagedData<T>({ rows, data, id, params, update, link, empty, columns }: {
  rows: T[]; data: (row: T) => ExportRow; id: (row: T) => string; params: URLSearchParams; update: UpdateParams
  link?: Parameters<typeof DataTable<T>>[0]["link"]; empty?: React.ReactNode; columns?: string[]
}) {
  const size = pageSize(params.get("size")), page = pageNumber(params.get("page"), rows.length, size)
  return <><DataTable rows={rows.slice((page - 1) * size, page * size)} data={data} rowKey={id} link={link} empty={empty} columns={columns} />
    <ParkingPagination count={rows.length} size={size} page={page} change={(value) => update({ page: String(value) })}
      changeSize={(value) => update({ size: String(value), page: null })} /></>
}
export function RevenueClose({
  state,
  ledger,
  parking,
  access,
  filter,
  cutoff,
  actor,
  params,
  update,
  exportFile,
  parkingLots,
  headerActions,
}: RevenueOperationProps & { headerActions?: (actions: ReactNode) => ReactNode }) {
  const nowMinute = vnNow()
  const accessibleSites = allowedSites(access)
  const permittedEstates = estates.filter((item) => accessibleSites.some((site) => site.estate === item.id)).map((item) => item.id)
  const estateFilter = filter.estate || access.estate || ""
  const selectedEstates = estateFilter
    ? revenueValues(estateFilter).filter((id) => permittedEstates.includes(id))
    : permittedEstates
  const regionFilter = params.get("region") ?? ""
  const selectedRegions = revenueValues(regionFilter)
  const selectedSiteIds = revenueValues(filter.site)
  const isSingleLotView = selectedSiteIds.length === 1 || accessibleSites.length === 1

  const groupByParam = params.get("groupBy")
  const groupBy: ConsolidatedGroupBy =
    groupByParam === "model" || groupByParam === "flat" ? groupByParam : "region"

  const scopedSites = useMemo(
    () =>
      accessibleSites.filter(
        (site) =>
          selectedEstates.includes(site.estate) &&
          (!selectedRegions.length || selectedRegions.includes(resolveSiteRegionCode(site.id, parkingLots))) &&
          revenueMatches(site.id, filter.site),
      ),
    [accessibleSites, selectedEstates, selectedRegions, parkingLots, filter.site],
  )
  const scopedSiteIdSet = useMemo(() => new Set(scopedSites.map((site) => site.id)), [scopedSites])

  const startHour = defaultStartHourForEstates(
    parking,
    selectedEstates,
    cutoff,
    isSingleLotView ? (selectedSiteIds[0] ?? accessibleSites[0]?.id) : undefined,
  )
  const summaryWindow = useMemo(() => resolveSummaryWindow(params, cutoff, startHour), [params, cutoff, startHour])
  const includesRunningShift = windowIncludesRunningShift(summaryWindow, cutoff, startHour)
  const { allDays, closedDays } = useMemo(
    () => windowRevenueDays(summaryWindow, cutoff, startHour),
    [summaryWindow, cutoff, startHour],
  )
  const start = allDays[0] ?? cutoff
  const end = allDays[allDays.length - 1] ?? cutoff

  const scopedLedger = useMemo(
    () =>
      filterLedgerByWindow(ledger, selectedEstates, filter.site, summaryWindow, access, nowMinute).filter((row) =>
        scopedSiteIdSet.has(row.site),
      ),
    [ledger, selectedEstates, filter.site, summaryWindow, access, nowMinute, scopedSiteIdSet],
  )
  const priorLedger = useMemo(
    () =>
      filterLedgerBeforeWindow(ledger, selectedEstates, filter.site, summaryWindow, access).filter((row) =>
        scopedSiteIdSet.has(row.site),
      ),
    [ledger, selectedEstates, filter.site, summaryWindow, access, scopedSiteIdSet],
  )

  const singleSite = isSingleLotView ? scopedSites[0] : undefined
  const singleSiteMeta = useMemo(() => {
    const refSite = singleSite ?? accessibleSites.find((item) => item.id === selectedSiteIds[0])
    return refSite ? resolveSiteMetadata(refSite, state, end, parkingLots) : null
  }, [singleSite, accessibleSites, selectedSiteIds, state, end, parkingLots])

  const singleSiteLedger = useMemo(
    () => (singleSite ? scopedLedger.filter((row) => row.site === singleSite.id) : []),
    [singleSite, scopedLedger],
  )
  const singleSitePriorLedger = useMemo(
    () => (singleSite ? priorLedger.filter((row) => row.site === singleSite.id) : []),
    [singleSite, priorLedger],
  )
  const accountingLines = useMemo(
    () => (isSingleLotView ? buildRevenueAccountingForm(singleSiteLedger, singleSitePriorLedger) : []),
    [isSingleLotView, singleSiteLedger, singleSitePriorLedger],
  )

  const consolidated = useMemo(
    () =>
      isSingleLotView
        ? { rows: [], totals: { transientRevenue: 0, vinpearlDeduction: 0, negativeTicket: 0, excessCash: 0, lostCardFee: 0, kioskTopup: 0, kioskRefund: 0, cashTotal: 0, qrTotal: 0, cashAndQr: 0, receivableExclNegative: 0, actualRevenueInclNegative: 0 } }
        : buildConsolidatedRevenueRows({
            scopedLedger,
            sites: scopedSites,
            state,
            days: allDays,
            cutoff,
            parkingLots,
          }),
    [isSingleLotView, scopedLedger, scopedSites, state, allDays, cutoff, parkingLots],
  )
  const consolidatedGroups = useMemo(
    () => groupConsolidatedRows(consolidated.rows, groupBy),
    [consolidated.rows, groupBy],
  )
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set())
  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const allCollapsed =
    consolidatedGroups.length > 0 && consolidatedGroups.every((group) => collapsedGroups.has(group.key))
  const toggleAllGroups = () =>
    setCollapsedGroups(
      allCollapsed ? new Set() : new Set(consolidatedGroups.map((group) => group.key)),
    )

  const allShifts = useMemo(
    () => shiftsForWindow(allDays, scopedSites.map((site) => site.id), parking, state, summaryWindow, nowMinute),
    [allDays, scopedSites, parking, state, summaryWindow, nowMinute],
  )
  const adjustments = useMemo(
    () =>
      state.changes.filter(
        (item) =>
          selectedEstates.includes(item.estate) &&
          revenueMatches(item.site, filter.site) &&
          (!item.site || scopedSiteIdSet.has(item.site)) &&
          item.recorded >= start &&
          item.recorded <= end,
      ),
    [state.changes, selectedEstates, filter.site, scopedSiteIdSet, start, end],
  )

  const downloadSingleLotReport = () => {
    const primaryDay = allDays[allDays.length - 1] ?? cutoff
    exportFile(`revenue-accounting-${primaryDay.replace(/-/g, "")}`, () =>
      buildRevenueSummaryWorkbook({
        state,
        scopedLedger: singleSiteLedger,
        shifts: allShifts,
        estates: singleSite ? [singleSite.estate] : selectedEstates,
        siteFilter: singleSite?.id ?? filter.site,
        days: allDays,
        cutoff,
        adjustments,
        actor,
        window: summaryWindow,
        includesRunningShift,
        parkingLots,
      }),
    )
  }

  const downloadConsolidatedExcel = () => {
    const primaryDay = allDays[allDays.length - 1] ?? cutoff
    exportFile(`BaoCaoDoanhThuTongHop_${sapDate(primaryDay)}`, () =>
      buildConsolidatedExcelWorkbook({
        rows: consolidated.rows,
        totals: consolidated.totals,
        estates: selectedEstates,
        regions: selectedRegions,
        sites: selectedSiteIds,
        window: summaryWindow,
        actor,
      }),
    )
  }

  const closedLedger = useMemo(() => {
    if (!closedDays.length) return []
    return scopeRows(
      ledger,
      {
        estate: selectedEstates.join("|"),
        site: filter.site,
        vehicle: "",
        start: closedDays[0],
        end: closedDays[closedDays.length - 1],
      },
      access,
      false,
    ).filter((row) => scopedSiteIdSet.has(row.site))
  }, [ledger, selectedEstates, filter.site, closedDays, access, scopedSiteIdSet])

  const exportZfi014 = () => {
    const sapDays = closedDays.length ? closedDays : allDays
    const sapLedger = closedDays.length ? closedLedger : scopedLedger
    const sapEstates = [...new Set(scopedSites.map((site) => site.estate))]
    const primaryDay = sapDays[sapDays.length - 1] ?? cutoff
    exportFile(`ZFI014_TEMP_DO_${sapDate(primaryDay)}`, () =>
      buildZfi014Workbook({
        state,
        ledger,
        scopedLedger: sapLedger,
        estates: sapEstates,
        days: sapDays,
        adjustments: adjustments.filter((item) => item.recorded <= cutoff),
        actor,
        mode: "cms",
        parkingLots,
      }),
    )
  }

  const actionsNode = isSingleLotView ? (
    <Button onClick={downloadSingleLotReport}>
      <Download size={15} />
      Tải xuống
    </Button>
  ) : (
    <>
      <Button onClick={exportZfi014}>
        <Download size={15} />
        Xuất SAP TEMP DO
      </Button>
      <Button onClick={downloadConsolidatedExcel}>
        <FileSpreadsheet size={15} />
        Tải xuống Excel
      </Button>
    </>
  )

  const groupByControl = !isSingleLotView ? (
    <div className="revenue-mode-toggle" role="group" aria-label="Nhóm hiển thị">
      {(
        [
          { value: "region", label: "Theo Vùng" },
          { value: "model", label: "Theo Mô hình" },
          { value: "flat", label: "Phẳng" },
        ] as const
      ).map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={groupBy === opt.value ? "is-active" : undefined}
          aria-pressed={groupBy === opt.value}
          onClick={() => update({ groupBy: opt.value === "region" ? null : opt.value })}
        >
          {opt.label}
        </button>
      ))}
    </div>
  ) : null

  const expandToggle =
    !isSingleLotView && groupBy !== "flat" && consolidatedGroups.length > 0 ? (
      <Button variant="ghost" onClick={toggleAllGroups}>
        <ChevronsUpDown size={14} />
        {allCollapsed ? "Mở rộng" : "Thu gọn"}
      </Button>
    ) : null

  return (
    <>
      {headerActions ? (
        headerActions(actionsNode)
      ) : (
        <div className="panel parking-toolbar revenue-toolbar">
          <div className="parking-inline">{actionsNode}</div>
        </div>
      )}
      {!isSingleLotView ? (
        <RevenueConsolidatedSummaryCards
          totals={consolidated.totals}
          rowCount={consolidated.rows.length}
          regionCount={new Set(consolidated.rows.map((row) => row.regionCode)).size}
        />
      ) : null}
      <div className="panel revenue-summary-panel">
        {isSingleLotView && accessibleSites.length > 1 && singleSiteMeta ? (
          <div className="revenue-single-lot-bar">
            <div className="revenue-single-lot-title">
              <MapPin size={14} aria-hidden="true" />
              <span>
                {singleSiteMeta.estateName} › {singleSiteMeta.regionName} ›{" "}
                <strong>{singleSiteMeta.siteName}</strong>
              </span>
              <span className="revenue-scope-pill">Phiếu kế toán chi tiết</span>
            </div>
            <Button variant="ghost" onClick={() => update({ site: null, page: null })}>
              <ArrowLeft size={14} />
              Quay lại tổng hợp Vùng / Công ty
            </Button>
          </div>
        ) : null}
        <RevenueSummaryFilters
          estate={estateFilter}
          region={regionFilter}
          site={filter.site}
          from={summaryWindow.from}
          to={summaryWindow.to}
          cutoff={cutoff}
          startHour={startHour}
          access={access}
          parkingLots={parkingLots}
          toolbarExtra={groupByControl}
          toolbarRightExtra={expandToggle}
          update={update}
        />
        {isSingleLotView ? (
          <RevenueAccountingTable lines={accountingLines} />
        ) : (
          <RevenueConsolidatedTable
            rows={consolidated.rows}
            groups={consolidatedGroups}
            totals={consolidated.totals}
            groupBy={groupBy}
            collapsedGroups={collapsedGroups}
            onToggleGroup={toggleGroup}
            onSelectSite={(siteId) => update({ site: siteId, page: null })}
          />
        )}
      </div>
    </>
  )
}

const paymentData = (row: Payment, state: RevenueState): ExportRow => ({
  "Ngày thanh toán": dateCell(row.day), "Đơn vị": revenueUnits(state).find((unit) => unit.id === row.unit)?.name ?? row.unit, "Số tiền (₫)": row.amount,
  "Số chứng từ": row.document, "Kỳ được trả": row.month || "Kỳ cũ nhất còn nợ", "Người ghi nhận": row.actor,
  "Thời điểm": timestampCell(row.at), "Trạng thái": row.canceled ? "Đã hủy" : "Hiệu lực", "Lý do hủy": row.canceled, "Thao tác": "",
})
export function RevenueDebt({ state, ledger, access, filter, cutoff, actor, params, update, exportFile, save, notify }: RevenueOperationProps) {
  const scoped = useMemo(() => scopeRows(ledger, { ...filter, start: "2026-01-01", end: cutoff }, access), [ledger, filter.estate, filter.site, filter.vehicle, cutoff, access])
  const selected = params.get("debtPeriod") === "1" ? scoped.filter((row) => row.revenueDay >= filter.start && row.revenueDay <= filter.end) : scoped
  const allBalances = balances(ledger, scoped, state, vnToday())
  const asOfParam = params.get("debtAsOf") || ""
  const asOf = isDay(asOfParam) && asOfParam <= cutoff ? asOfParam : params.get("debtPeriod") === "1" ? cutoff : vnToday()
  const historical = asOf < vnToday()
  const measure = Object.prototype.hasOwnProperty.call(voucherDebtMeasures, params.get("debtMeasure") || "") ? params.get("debtMeasure") as VoucherDebtMeasure : null
  const results = balances(ledger, selected, state, asOf)
  const tab = params.get("tab") === "history" ? "Lịch sử thanh toán" : "Công nợ theo đơn vị"
  const query = params.get("q") || "", type = params.get("unitType") || "", condition = params.get("condition") || ""
  const rows = results.filter((row) => revenueMatches(row.id, params.get("unit")) && revenueMatches(row.type, type) &&
    (!measure || voucherDebtValue(row, measure) > 0) &&
    (!condition || revenueValues(condition).some((value) => value === "Còn nợ" && row.remaining > 0 || value === "Đã trả hết" && row.remaining === 0)) &&
    (!query || normalize(`${row.name} ${row.contract}`).includes(normalize(query))))
  const units = revenueUnits(state).filter((unit) => allowedSites(access).some((site) => site.estate === unit.estate) && revenueMatches(unit.estate, filter.estate))
  const unitIds = new Set(units.map((unit) => unit.id))
  const history = state.payments.filter((row) => unitIds.has(row.unit) && row.day <= asOf && revenueMatches(row.unit, params.get("unit")) && revenueMatches(units.find((unit) => unit.id === row.unit)?.type, type) &&
    (!query || normalize(`${row.document} ${units.find((unit) => unit.id === row.unit)?.name ?? ""}`).includes(normalize(query))))
  const [draft, setDraft] = useState<{ unit: string; amount: string; day: string; document: string; month: string; note: string } | null>(null)
  const [error, setError] = useState("")
  const [cancel, setCancel] = useState<Payment | null>(null)
  const start = (unit = "") => { setError(""); setDraft({ unit, amount: "", day: vnToday(), document: "", month: "", note: "" }) }
  const savePayment = () => {
    if (!draft) return
    const amount = Number(draft.amount), remaining = allBalances.find((row) => row.id === draft.unit)?.amounts
      .filter((item) => !draft.month || item.row.revenueDay.startsWith(draft.month)).reduce((n, item) => n + item.remaining, 0) ?? 0
    if (!unitIds.has(draft.unit) || !isPositiveMoney(amount) || amount > remaining || !validDayUntil(draft.day) || !referencePattern.test(draft.document.trim())) {
      setError(amount > remaining ? `Không được lớn hơn số còn nợ ${fmt(remaining)}.` : "Kiểm tra đơn vị, số tiền, ngày và số chứng từ.")
      return
    }
    if (save((latest) => {
      const current = balances(ledger, scoped, latest, vnToday()).find((row) => row.id === draft.unit)
      const available = current?.amounts.filter((item) => !draft.month || item.row.revenueDay.startsWith(draft.month)).reduce((n, item) => n + item.remaining, 0) ?? 0
      if (amount > available) throw new Error("Công nợ đã thay đổi. Vui lòng kiểm tra lại số còn nợ.")
      if (latest.payments.some((row) => !row.canceled && row.unit === draft.unit && row.document.toLowerCase() === draft.document.trim().toLowerCase()))
        throw new Error("Số chứng từ đã tồn tại.")
      const row: Payment = { ...draft, amount, document: draft.document.trim(), note: draft.note.trim(), id: crypto.randomUUID(), actor, at: vnNow() }
      return auditRevenue({ ...latest, payments: [row, ...latest.payments] }, actor, "Ghi nhận thanh toán", units.find((unit) => unit.id === row.unit)?.estate ?? "", JSON.stringify(row))
    })) { setDraft(null); notify("Ghi nhận thanh toán thành công.") }
  }
  const exportUnit = (row: Balance) => exportFile("DoiSoatVoucher", () => ({ "Lượt dùng voucher": row.amounts.map(({ row, paid, remaining }) => ({
    "Mã voucher": row.voucher?.code, "Mã lượt": row.id, "Ngày doanh thu": dateCell(row.revenueDay), "Số tiền (₫)": row.debt,
    "Đã trả (₫)": paid, "Còn nợ (₫)": remaining,
  })) }), row.rows.length)
  return <div className="panel">
    <ParkingTabs options={["Công nợ theo đơn vị", "Lịch sử thanh toán"]} value={tab}
      change={(value) => update({ tab: value === "Lịch sử thanh toán" ? "history" : null, page: null })} />
    {(measure || historical) && <div className="parking-banner revenue-list-total">
      {measure && tab === "Công nợ theo đơn vị" && <strong>{voucherDebtMeasures[measure]} đối chiếu: {money(rows.reduce((sum, row) => sum + voucherDebtValue(row, measure), 0))} · </strong>}
      Thanh toán tính đến {date(asOf)}
      <Button variant="ghost" onClick={() => update({ debtMeasure: null, debtAsOf: null, debtPeriod: null, page: null })}>Xem công nợ hiện tại</Button>
    </div>}
    <div className="parking-toolbar">
      <div className="parking-inline">
        {tab === "Công nợ theo đơn vị" && <>
          <label className="revenue-toggle"><input type="checkbox" checked={params.get("debtPeriod") === "1"}
            onChange={(e) => update({ debtPeriod: e.target.checked ? "1" : null, page: null })} />Theo kỳ phát sinh</label>
        </>}
        {params.get("unit") && <Button onClick={() => update({ unit: null, page: null })}>Tất cả đơn vị</Button>}
      </div>
      <div className="parking-inline"><ExportButton onClick={() => exportFile("ThanhToanCongNo", () =>
        ({ [tab === "Công nợ theo đơn vị" ? "Công nợ" : "Thanh toán"]: tab === "Công nợ theo đơn vị" ? rows.map(debtRow) : history.map((row) => paymentData(row, state)) }))} />
        {!historical && revenueWrite(access, "payment") && <Button variant="primary" onClick={() => start()}><Plus size={15} />Ghi nhận thanh toán</Button>}</div>
    </div>
    {tab === "Công nợ theo đơn vị" ? <PagedData rows={rows} id={(row) => row.id} params={params} update={update} data={(row) => ({ ...debtRow(row), "Thao tác": "" })}
      link={(row, column) => column === "Thao tác" ? <div className="parking-inline">
        <Button aria-label={`Tải đối soát ${row.name}`} onClick={() => exportUnit(row)}><Download size={14} /></Button>
        <Button onClick={() => update({ tab: "history", unit: row.id, page: null })}>Lịch sử</Button>
        {!historical && unitIds.has(row.id) && row.remaining > 0 && revenueWrite(access, "payment") && <Button onClick={() => start(row.id)}>Ghi nhận</Button>}</div> : undefined} />
      : <PagedData rows={history} id={(row) => row.id} data={(row) => paymentData(row, state)} params={params} update={update}
        link={(row, column) => column === "Trạng thái" ? <Badge tone={row.canceled ? "neutral" : "green"}>{row.canceled ? "Đã hủy" : "Hiệu lực"}</Badge> :
          column === "Thao tác" && !historical && !row.canceled && revenueWrite(access, "payment") ? <Button onClick={() => setCancel(row)}>Hủy thanh toán</Button> : undefined} />}
    {draft && <Overlay title="Ghi nhận thanh toán công nợ" onClose={() => setDraft(null)} footer={<>
      <Button onClick={() => setDraft(null)}>Hủy</Button><Button variant="primary" onClick={savePayment}>Lưu</Button></>}>
      <div className="parking-form-grid">
        <Field label="Đơn vị" required><Select options={[allOption("Chọn đơn vị"), ...allBalances.filter((row) => row.remaining > 0 && unitIds.has(row.id)).map((row) => ({ value: row.id, label: row.name }))]}
          value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} /></Field>
        <Field label="Số tiền (₫)" required error={error || undefined} hint={draft.unit ? `Còn nợ ${money(allBalances.find((row) => row.id === draft.unit)?.remaining ?? 0)}` : undefined}>
          <Input type="number" min={1} value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} /></Field>
        <Field label="Ngày thanh toán" required><Input type="date" max={vnToday()} value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })} /></Field>
        <Field label="Số chứng từ" required><Input maxLength={255} value={draft.document} onChange={(e) => setDraft({ ...draft, document: e.target.value })} /></Field>
        <Field label="Kỳ công nợ được trả" hint="Bỏ trống để trừ vào kỳ cũ nhất còn nợ."><Input type="month" value={draft.month} onChange={(e) => setDraft({ ...draft, month: e.target.value })} /></Field>
        <Field label="Ghi chú"><Textarea maxLength={500} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          <span className="character-count">{draft.note.length}/500</span></Field>
      </div>
    </Overlay>}
    {cancel && <ReasonDialog title="Hủy thanh toán" description={cancel.document} action="Hủy thanh toán" close={() => setCancel(null)} submit={(reason) => {
      if (save((latest) => {
        if (!latest.payments.some((row) => row.id === cancel.id && !row.canceled)) throw new Error("Thanh toán đã được cập nhật.")
        return auditRevenue({ ...latest, payments: latest.payments.map((row) => row.id === cancel.id ? { ...row, canceled: reason } : row) },
          actor, "Hủy thanh toán", cancel.unit.split("-")[0], `${cancel.document} · ${reason}`)
      })) { setCancel(null); notify("Đã hủy thanh toán.") }
    }} />}
  </div>
}
