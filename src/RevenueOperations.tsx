import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { ArrowLeft, Download, FileSpreadsheet, MapPin } from "lucide-react"
import { Button, Field, Overlay, Textarea } from "./ui"
import { estates } from "./data"
import type { ParkingLotRecord } from "./infra-model"
import { allowedSites, vnNow } from "./parking-model"
import type { ParkingAccess, ParkingSettings, Trip } from "./parking-model"
import { ParkingPagination, pageNumber, pageSize } from "./parking-ui"
import type { ExportParking, ExportRow, UpdateParams } from "./parking-ui"
import { scopeRows } from "./revenue-model"
import type { LedgerRow, RevenueFilter, RevenueState } from "./revenue-model"
import type { OperationState } from "./operations-model"
import type { RevenueSave } from "./revenue-operations"
import { DataTable } from "./RevenueDashboard"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import RevenueSummaryFilters from "./RevenueSummaryFilters"
import { RevenueAccountingTable } from "./RevenueAccountingTable"
import { RevenueConsolidatedTable } from "./RevenueConsolidatedTable"
import {
  buildConsolidatedExcelWorkbook,
  buildConsolidatedRevenueRows,
  emptyConsolidatedMetrics,
  resolveSiteMetadata,
} from "./revenue-consolidated"
import {
  buildRevenueAccountingForm,
  closedCutoffMinute,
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
  const selectedSiteIds = revenueValues(filter.site)
  const scopedSites = useMemo(
    () =>
      accessibleSites.filter(
        (site) =>
          selectedEstates.includes(site.estate) &&
          revenueMatches(site.id, filter.site),
      ),
    [accessibleSites, selectedEstates, filter.site],
  )
  const scopedSiteIdSet = useMemo(() => new Set(scopedSites.map((site) => site.id)), [scopedSites])
  const isSingleLotView = scopedSites.length === 1

  const startHour = defaultStartHourForEstates(
    parking,
    selectedEstates,
    cutoff,
    isSingleLotView ? (scopedSites[0]?.id ?? selectedSiteIds[0] ?? accessibleSites[0]?.id) : undefined,
  )
  const multiLotCutoffMinute = closedCutoffMinute(cutoff, startHour)
  const summaryWindow = useMemo(
    () => resolveSummaryWindow(params, cutoff, startHour, isSingleLotView ? undefined : multiLotCutoffMinute),
    [params, cutoff, startHour, isSingleLotView, multiLotCutoffMinute],
  )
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
        ? { rows: [], totals: emptyConsolidatedMetrics() }
        : buildConsolidatedRevenueRows({
            scopedLedger,
            priorLedger,
            sites: scopedSites,
            state,
            days: allDays,
            cutoff,
            parkingLots,
          }),
    [isSingleLotView, scopedLedger, priorLedger, scopedSites, state, allDays, cutoff, parkingLots],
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

  return (
    <>
      {headerActions ? (
        headerActions(actionsNode)
      ) : (
        <div className="panel parking-toolbar revenue-toolbar">
          <div className="parking-inline">{actionsNode}</div>
        </div>
      )}
      <div className="panel revenue-summary-panel">
        {isSingleLotView && accessibleSites.length > 1 && singleSiteMeta ? (
          <div className="revenue-single-lot-bar">
            <div className="revenue-single-lot-title">
              <MapPin size={14} aria-hidden="true" />
              <span>
                {singleSiteMeta.estateName} ›{" "}
                <strong>{singleSiteMeta.siteName}</strong>
              </span>
              <span className="revenue-scope-pill">Phiếu kế toán chi tiết</span>
            </div>
            <Button
              variant="ghost"
              onClick={() =>
                update({
                  site: null,
                  ...(summaryWindow.toMinute > multiLotCutoffMinute ? { fromTime: null, toTime: null } : {}),
                  page: null,
                })
              }
            >
              <ArrowLeft size={14} />
              Quay lại tổng hợp Công ty / Bãi xe
            </Button>
          </div>
        ) : null}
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
        {isSingleLotView ? (
          <RevenueAccountingTable lines={accountingLines} />
        ) : (
          <RevenueConsolidatedTable
            rows={consolidated.rows}
            totals={consolidated.totals}
            onSelectSite={(siteId) => update({ site: siteId, page: null })}
          />
        )}
      </div>
    </>
  )
}
