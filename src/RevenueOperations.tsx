import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { CalendarCheck2, Download, FileSpreadsheet, Plus, Radio, TriangleAlert } from "lucide-react"
import { Badge, Button, Field, Input, Overlay, Select, Textarea } from "./ui"
import { date, estates, fmt, normalize } from "./data"
import { allowedSites, displayTime, isDay, siteById, vnNow, vnToday } from "./parking-model"
import type { ParkingAccess, ParkingSettings, Trip } from "./parking-model"
import { allOption, ExportButton, ParkingPagination, ParkingTabs, pageNumber, pageSize, TextLink } from "./parking-ui"
import type { ExportParking, ExportRow, UpdateParams } from "./parking-ui"
import {
  auditRevenue, configAt, dateCell, revenueUnits, estateName, isPeriodClosed,
  revenueWrite, scopeRows, timestampCell, totals, unitTypes,
} from "./revenue-model"
import type { ExcessRecord, LedgerRow, Payment, RevenueFilter, RevenueState } from "./revenue-model"
import type { OperationState } from "./operations-model"
import { balances, debtRow, groupRows, money, voucherDebtMeasures, voucherDebtValue } from "./revenue-tables"
import type { VoucherDebtMeasure } from "./revenue-tables"
import type { Balance } from "./revenue-tables"
import { changeLedger, isPositiveMoney, referencePattern, validDayUntil } from "./revenue-operations"
import type { RevenueSave } from "./revenue-operations"
import { DataTable } from "./RevenueDashboard"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import RevenueSummaryFilters from "./RevenueSummaryFilters"
import { ExcessRecordDialog, RevenueAccountingTable } from "./RevenueAccountingTable"
import { RevenueZfi014Dialog } from "./RevenueZfi014Dialog"
import type { Zfi014DialogResult } from "./RevenueZfi014Dialog"
import {
  buildRevenueAccountingForm,
  defaultStartHourForEstates,
  excessRecordExportRow,
  filterLedgerByWindow,
  formatSummaryWindow,
  resolveSummaryWindow,
  shiftRunState,
  shiftsForWindow,
  windowIncludesRunningShift,
  windowRevenueDays,
} from "./revenue-accounting"
import { revenueHistoryParams } from "./revenue-entry"
import type { RevenueNavigate } from "./RevenueDashboard"
import {
  buildRevenueSummaryWorkbook,
  buildZfi014Workbook,
  cashAndQrTotal,
  isSapConfigComplete,
  sapDate,
  summaryShiftRow,
} from "./revenue-zfi014"

export interface RevenueOperationProps {
  state: RevenueState; ledger: LedgerRow[]; parking: ParkingSettings; trips: Trip[]; access: ParkingAccess;
  filter: RevenueFilter; cutoff: string; actor: string; params: URLSearchParams; update: UpdateParams;
  navigate: RevenueNavigate; exportFile: ExportParking; save: RevenueSave; notify: (message: string) => void;
  operations: OperationState;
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
  trips,
  access,
  filter,
  cutoff,
  actor,
  params,
  update,
  exportFile,
  save,
  notify,
  headerActions,
}: RevenueOperationProps & { headerActions?: (actions: ReactNode) => ReactNode }) {
  const [excessOpen, setExcessOpen] = useState(false)
  const [cancelExcess, setCancelExcess] = useState<ExcessRecord | null>(null)
  const [zfiOpen, setZfiOpen] = useState(false)
  const nowMinute = vnNow()
  const accessibleSites = allowedSites(access)
  const permittedEstates = estates.filter((item) => accessibleSites.some((site) => site.estate === item.id)).map((item) => item.id)
  const estateFilter = filter.estate || access.estate || ""
  const selectedEstates = estateFilter
    ? revenueValues(estateFilter).filter((id) => permittedEstates.includes(id))
    : permittedEstates
  const sites = accessibleSites.filter((site) => selectedEstates.includes(site.estate) && revenueMatches(site.id, filter.site))
  const startHour = defaultStartHourForEstates(state, selectedEstates, cutoff)
  const summaryWindow = useMemo(() => resolveSummaryWindow(params, cutoff, startHour), [params, cutoff, startHour])
  const includesRunningShift = windowIncludesRunningShift(summaryWindow, cutoff, startHour)
  const effectiveToMinute = Math.min(summaryWindow.toMinute, Math.ceil(nowMinute))
  const { allDays, closedDays } = useMemo(
    () => windowRevenueDays(summaryWindow, cutoff, startHour),
    [summaryWindow, cutoff, startHour],
  )
  const start = allDays[0] ?? cutoff
  const end = allDays[allDays.length - 1] ?? cutoff

  const scopedLedger = useMemo(
    () => filterLedgerByWindow(ledger, selectedEstates, filter.site, summaryWindow, access, nowMinute),
    [ledger, selectedEstates, filter.site, summaryWindow, access, nowMinute],
  )
  const accountingLines = useMemo(() => buildRevenueAccountingForm(scopedLedger), [scopedLedger])
  const allShifts = useMemo(
    () => shiftsForWindow(allDays, sites.map((site) => site.id), parking, state, summaryWindow, nowMinute),
    [allDays, sites, parking, state, summaryWindow, nowMinute],
  )
  const byShift = useMemo(() => groupRows(scopedLedger, (row) => row.shiftId), [scopedLedger])
  const grandTotal = useMemo(() => totals(scopedLedger), [scopedLedger])
  const grandCashQr = cashAndQrTotal(grandTotal)
  const grandReservation = useMemo(
    () => scopedLedger.filter((row) => row.source === "DC").reduce((sum, row) => sum + row.revenue, 0),
    [scopedLedger],
  )
  const grandLostCard = useMemo(
    () => scopedLedger.filter((row) => row.source === "MT").reduce((sum, row) => sum + row.revenue, 0),
    [scopedLedger],
  )
  const scopedExcessRecords = useMemo(() => {
    const allowedSet = new Set(sites.map((site) => site.id))
    return (state.excessRecords ?? [])
      .filter((row) => allowedSet.has(row.site) && row.at >= summaryWindow.fromMinute && row.at < effectiveToMinute)
      .sort((a, b) => b.at - a.at)
  }, [state.excessRecords, sites, summaryWindow.fromMinute, effectiveToMinute])
  const activeExcessCount = scopedExcessRecords.filter((row) => !row.canceled).length
  const adjustments = useMemo(
    () =>
      state.changes.filter(
        (item) =>
          selectedEstates.includes(item.estate) &&
          revenueMatches(item.site, filter.site) &&
          item.recorded >= start &&
          item.recorded <= end,
      ),
    [state.changes, selectedEstates, filter.site, start, end],
  )
  const missingSapEstates = selectedEstates.filter((id) => !isSapConfigComplete(configAt(state, id, closedDays[closedDays.length - 1] ?? cutoff)))
  const startMonth = start.slice(0, 7)
  const endMonth = end.slice(0, 7)
  const allAutoClosedPeriod =
    !includesRunningShift &&
    selectedEstates.length > 0 &&
    selectedEstates.every((id) => isPeriodClosed(state, id, endMonth, cutoff))
  const showEstateColumn = selectedEstates.length > 1
  const sortedShifts = useMemo(
    () =>
      [...allShifts].sort(
        (a, b) =>
          b.day.localeCompare(a.day) ||
          b.from - a.from ||
          a.estate.localeCompare(b.estate) ||
          a.site.localeCompare(b.site) ||
          a.name.localeCompare(b.name),
      ),
    [allShifts],
  )

  const summaryView =
    params.get("summaryView") === "shifts"
      ? "shifts"
      : params.get("summaryView") === "excess"
        ? "excess"
        : "accounting"

  const downloadReport = () =>
    exportFile("BaoCaoDoanhThuTongHop", () =>
      buildRevenueSummaryWorkbook({
        state,
        scopedLedger,
        shifts: allShifts,
        estates: selectedEstates,
        siteFilter: filter.site,
        days: allDays,
        cutoff,
        adjustments,
        actor,
        window: summaryWindow,
        includesRunningShift,
        excessRecords: scopedExcessRecords,
      }),
    )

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
    )
  }, [ledger, selectedEstates, filter.site, closedDays, access])

  const openZfi014 = () => {
    if (!closedDays.length) {
      notify("Khoảng đang chọn chỉ gồm ca đang chạy chưa chốt; chọn ít nhất 1 ngày doanh thu đã chốt (đến T-1) để xuất ZFI014.")
      return
    }
    setZfiOpen(true)
  }

  const exportZfi014 = (result: Zfi014DialogResult) => {
    const primaryDay = result.days[result.days.length - 1] ?? cutoff
    exportFile(`ZFI014_${sapDate(primaryDay)}`, () =>
      buildZfi014Workbook({
        state,
        ledger,
        scopedLedger: closedLedger,
        estates: selectedEstates,
        days: result.days,
        adjustments: adjustments.filter((item) => item.recorded <= cutoff),
        actor,
        mode: result.mode,
        entries: result.entries,
      }),
    )
    setZfiOpen(false)
  }

  const handleSaveExcess = (record: ExcessRecord) => {
    if (
      save((latest) => {
        const next: RevenueState = {
          ...latest,
          excessRecords: [record, ...(latest.excessRecords ?? [])],
        }
        const changed = changeLedger(
          latest,
          next,
          trips,
          parking,
          [record.id],
          "Ghi nhận biên bản tiền thừa sau chốt",
          actor,
          revenueWrite(access, "adjust"),
        )
        return auditRevenue(
          changed,
          actor,
          "Ghi nhận biên bản tiền thừa",
          siteById(record.site)?.estate ?? "",
          JSON.stringify(record),
        )
      })
    ) {
      setExcessOpen(false)
      notify(`Đã ghi nhận biên bản tiền thừa ${record.id} (${money(record.excessAmount)}).`)
    }
  }

  const handleCancelExcess = (record: ExcessRecord, reason: string) => {
    if (
      save((latest) => {
        const current = (latest.excessRecords ?? []).find((item) => item.id === record.id && !item.canceled)
        if (!current) throw new Error("Biên bản tiền thừa đã được cập nhật.")
        const next: RevenueState = {
          ...latest,
          excessRecords: (latest.excessRecords ?? []).map((item) =>
            item.id === record.id ? { ...item, canceled: reason } : item,
          ),
        }
        const changed = changeLedger(
          latest,
          next,
          trips,
          parking,
          [record.id],
          `Hủy biên bản tiền thừa · ${reason}`,
          actor,
          revenueWrite(access, "adjust"),
        )
        return auditRevenue(
          changed,
          actor,
          "Hủy biên bản tiền thừa",
          siteById(record.site)?.estate ?? "",
          `${record.id} · ${reason}`,
        )
      })
    ) {
      setCancelExcess(null)
      notify(`Đã hủy biên bản tiền thừa ${record.id}.`)
    }
  }

  const actionsNode = (
    <>
      {revenueWrite(access, "excess") && (
        <Button onClick={() => setExcessOpen(true)}>
          <Plus size={15} />
          Ghi nhận tiền thừa
        </Button>
      )}
      <Button onClick={downloadReport}>
        <FileSpreadsheet size={15} />
        Tải báo cáo doanh thu
      </Button>
      {revenueWrite(access, "period") && (
        <Button variant="primary" onClick={openZfi014}>
          <Download size={15} />
          Xuất dữ liệu SAP
        </Button>
      )}
    </>
  )

  return (
    <>
      {headerActions ? (
        headerActions(actionsNode)
      ) : (
        <div className="panel parking-toolbar revenue-toolbar">
          <div className="parking-inline">{actionsNode}</div>
        </div>
      )}
      <RevenueSummaryFilters
        estate={estateFilter}
        site={filter.site}
        from={summaryWindow.from}
        to={summaryWindow.to}
        cutoff={cutoff}
        startHour={startHour}
        access={access}
        update={update}
      />
      <div className="parking-banner">
        <CalendarCheck2 size={16} />
        <span>
          <strong>Thời gian: {formatSummaryWindow(summaryWindow)}</strong>
          {" · "}
          {allAutoClosedPeriod && startMonth === endMonth
            ? `Kỳ ${endMonth.split("-").reverse().join("/")} · Đã tự động chốt kỳ`
            : `Tự động chốt theo ngày doanh thu đến hết ${date(cutoff)} · Kỳ kế toán tự động khóa sổ khi kết thúc tháng`}
        </span>
        {adjustments.length > 0 && (
          <TextLink
            onClick={() => {
              const period = { estate: estateFilter, site: filter.site, vehicle: "", start, end: end > cutoff ? cutoff : end }
              update({ ...period, ...revenueHistoryParams(period), closeTab: null })
            }}
          >
            {adjustments.length} khoản điều chỉnh sau chốt
          </TextLink>
        )}
      </div>
      {includesRunningShift && (
        <div className="parking-banner revenue-live-banner">
          <Radio size={16} />
          <span>
            <strong>Đang gồm ca đang chạy</strong> (tính đến {displayTime(effectiveToMinute)}). Bãi không kết nối được máy chủ bãi chỉ có các ca đã đóng; nút <strong>Xuất dữ liệu SAP</strong> chỉ xuất các ngày doanh thu đã tự động chốt đến hết {date(cutoff)}.
          </span>
        </div>
      )}
      {missingSapEstates.length > 0 && (
        <div className="parking-banner warning">
          <TriangleAlert size={16} />
          Chưa khai báo đủ mã SAP cho ZFI014: {missingSapEstates.map(estateName).join(", ")}.
        </div>
      )}
      <div className="panel">
        <div className="revenue-summary-view-bar">
          <div className="revenue-mode-toggle" role="tablist" aria-label="Góc nhìn Doanh thu tổng hợp">
            <button
              type="button"
              role="tab"
              aria-selected={summaryView === "accounting"}
              className={summaryView === "accounting" ? "is-active" : ""}
              onClick={() => update({ summaryView: null, page: null })}
            >
              Phiếu kế toán (theo gói dịch vụ)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={summaryView === "shifts"}
              className={summaryView === "shifts" ? "is-active" : ""}
              onClick={() => update({ summaryView: "shifts", page: null })}
            >
              Chi tiết theo ca / ngày ({fmt(sortedShifts.length)})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={summaryView === "excess"}
              className={summaryView === "excess" ? "is-active" : ""}
              onClick={() => update({ summaryView: "excess", page: null })}
            >
              Biên bản tiền thừa ({fmt(activeExcessCount)})
            </button>
          </div>
          {summaryView === "excess" && revenueWrite(access, "excess") && (
            <Button onClick={() => setExcessOpen(true)}>
              <Plus size={14} />
              Ghi nhận biên bản
            </Button>
          )}
        </div>
        <div className="parking-banner revenue-list-total">
          <strong>Tổng hợp phạm vi đang xem</strong>
          {`${money(grandTotal.revenue)} doanh thu · ${money(grandLostCard)} mất thẻ · ${money(grandTotal.moneyByMethod[0] ?? 0)} tiền mặt · ${money(grandTotal.moneyByMethod[1] ?? 0)} QR · ${money(grandCashQr)} tiền mặt + QR (ZFI014) · ${money(grandTotal.moneyByMethod[2] ?? 0)} VSmartPay (gồm ${money(grandReservation)} đặt chỗ trước) · ${money(grandTotal.debt)} voucher · ${money(grandTotal.excess)} tiền thừa · ${money(grandTotal.lost)} thất thu`}
        </div>
        {summaryView === "accounting" ? (
          <RevenueAccountingTable lines={accountingLines} />
        ) : summaryView === "shifts" ? (
          <PagedData
            rows={sortedShifts}
            id={(row) => row.id}
            params={params}
            update={update}
            data={(shift) =>
              summaryShiftRow(shift, byShift.get(shift.id) ?? [], showEstateColumn, shiftRunState(shift, cutoff, nowMinute))
            }
            link={(shift, column) => {
              if (column !== "Trạng thái ca") return undefined
              const status = shiftRunState(shift, cutoff, nowMinute)
              return <Badge tone={status === "Đang chạy" ? "amber" : "green"}>{status}</Badge>
            }}
          />
        ) : (
          <PagedData
            rows={scopedExcessRecords}
            id={(row) => row.id}
            params={params}
            update={update}
            empty="Chưa có biên bản tiền thừa nào trong khoảng thời gian đã chọn."
            data={(row) => ({ ...excessRecordExportRow(row), "Thao tác": "" })}
            link={(row, column) => {
              if (column === "Nguồn ghi nhận") {
                return <Badge tone={row.origin === "SOS App" ? "blue" : "neutral"}>{row.origin}</Badge>
              }
              if (column === "Trạng thái") {
                return <Badge tone={row.canceled ? "neutral" : "green"}>{row.canceled ? "Đã hủy" : "Hiệu lực"}</Badge>
              }
              if (column === "Thao tác" && !row.canceled && revenueWrite(access, "excess")) {
                return <Button onClick={() => setCancelExcess(row)}>Hủy biên bản</Button>
              }
              return undefined
            }}
          />
        )}
      </div>
      {excessOpen && (
        <ExcessRecordDialog
          access={access}
          defaultSite={sites[0]?.id}
          actor={actor}
          onClose={() => setExcessOpen(false)}
          onSubmit={handleSaveExcess}
        />
      )}
      {cancelExcess && (
        <ReasonDialog
          title="Hủy biên bản tiền thừa"
          description={`${cancelExcess.id} · ${money(cancelExcess.excessAmount)} (${cancelExcess.origin})`}
          action="Hủy biên bản"
          close={() => setCancelExcess(null)}
          submit={(reason) => handleCancelExcess(cancelExcess, reason)}
        />
      )}
      {zfiOpen && (
        <RevenueZfi014Dialog
          state={state}
          ledger={ledger}
          closedLedger={closedLedger}
          estates={selectedEstates}
          closedDays={closedDays}
          cutoff={cutoff}
          onClose={() => setZfiOpen(false)}
          onExport={exportZfi014}
        />
      )}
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
    (!condition || revenueValues(condition).some((value) => value === "Còn nợ" && row.remaining > 0 || value === "Quá hạn" && row.overdue > 0 || value === "Đã trả hết" && row.remaining === 0)) &&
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
      Thanh toán và tuổi nợ tính đến {date(asOf)}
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
