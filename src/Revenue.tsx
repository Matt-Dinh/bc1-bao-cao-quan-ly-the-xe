import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowLeft, ChevronRight, LoaderCircle, ShieldAlert, TriangleAlert } from "lucide-react"
import { Button, Heading } from "./ui"
import { date, estates } from "./data"
import { allowedSites, parkingRoles, shiftDay, vnToday } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import type { ExportParking, UpdateParams } from "./parking-ui"
import { auditRevenue, buildLedger, incidentCharges, isPeriodClosed, isRevenueScreen, revenueAccess, revenueCutoff, revenueMenus, revenuePeriodError } from "./revenue-model"
import type { RevenueFilter, RevenueScreen, RevenueState } from "./revenue-model"
import RevenueDashboard from "./RevenueDashboard"
import type { RevenueNavigate } from "./RevenueDashboard"
import RevenueFilters from "./RevenueFilters"
import { isNonTripSourceFilter } from "./revenue-lookup"
import { RevenueClose, RevenueDebt } from "./RevenueOperations"
import VoucherManagement from "./VoucherManagement"
import { voucherPage } from "./voucher-navigation"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import { RevenueConfiguration } from "./RevenueConfiguration"
import type useParking from "./useParking"
import type { RevenueSave } from "./revenue-operations"
import type { OperationState } from "./operations-model"
import type { ParkingLotRecord } from "./infra-model"

export { useRevenueState } from "./useRevenueState"
interface Props {
  screen: RevenueScreen; params: URLSearchParams; access: ParkingAccess; model: ReturnType<typeof useParking>
  state: RevenueState; save: RevenueSave; update: UpdateParams; navigate: RevenueNavigate
  operations: OperationState
  parkingLots?: readonly ParkingLotRecord[]
  home: () => void; notify: (message: string) => void; onDirty: (dirty: boolean) => void
  openParking?: (trip: string, day: string) => void
}
export default function Revenue({ screen, params, access, model, state, save, update, navigate, home, notify, onDirty, operations, parkingLots, openParking }: Props) {
  const actor = parkingRoles[access.role]
  useEffect(() => {
    if (!revenueAccess(access, screen)) return
    if (screen === "revenue-paper" || screen === "revenue-receipt") {
      navigate(
        {
          estate: params.get("estate"),
          site: params.get("site"),
          start: params.get("start"),
          end: params.get("end"),
        },
        "revenue-close",
        false,
      )
      return
    }
    if (screen === "revenue-lookup") {
      const next: Record<string, string | null> = Object.fromEntries(params)
      delete next.module
      const detailId = params.get("detail")
      if (params.get("month") || isNonTripSourceFilter(params.get("source") ?? "")) {
        navigate(
          {
            estate: params.get("estate"),
            site: params.get("site"),
            start: params.get("start"),
            end: params.get("end"),
            month: params.get("month"),
            origin: params.get("origin"),
          },
          "revenue-close",
          false,
        )
      } else {
        navigate(
          {
            ...next,
            revView: "1",
            ...(detailId ? { trip: detailId, detail: null } : {}),
          },
          "parking-trips",
          false,
        )
      }
    }
  }, [screen, params, access, navigate])
  const estate = params.get("estate") ?? ""
  const site = params.get("site") ?? ""
  const cutoff = revenueCutoff(state, estate)
  const filterCutoff = screen === "revenue-voucher" && (!params.get("voucherTab") || params.get("voucherTab") === "sources") ? vnToday() : cutoff
  const filter = useMemo<RevenueFilter>(
    () => ({
      estate,
      site,
      vehicle: params.get("vehicle") ?? "",
      start: params.get("start") ?? shiftDay(filterCutoff, -6),
      end: params.get("end") ?? filterCutoff,
    }),
    [estate, site, filterCutoff, params],
  )
  const [reportActions, setReportActions] = useState<HTMLDivElement | null>(null)
  const [closeActions, setCloseActions] = useState<HTMLDivElement | null>(null)
  const [voucherActions, setVoucherActions] = useState<HTMLDivElement | null>(null)
  const [voucherBack, setVoucherBack] = useState<HTMLDivElement | null>(null)
  const [voucherDesc, setVoucherDesc] = useState<HTMLDivElement | null>(null)
  const [configActions, setConfigActions] = useState<HTMLDivElement | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{ state: RevenueState; trips: typeof model.trips; settings: typeof model.settings; rows: ReturnType<typeof buildLedger>; error?: boolean } | null>(null)
  const accessible = allowedSites(access)
  const denied = !revenueAccess(access, screen) || revenueValues(filter.estate).some((estate) => !accessible.some((item) => item.estate === estate)) ||
    revenueValues(filter.site).some((site) => !accessible.some((item) => item.id === site && revenueMatches(item.estate, filter.estate)))
  const needsLedger = screen !== "revenue-settings" && screen !== "revenue-voucher"
  const { trips, settings } = model
  const incidents = useMemo(() => incidentCharges(operations), [operations])
  useEffect(() => {
    if (!trips || denied || !needsLedger) return
    const timer = window.setTimeout(() => {
      try { setLoaded({ state, trips, settings, rows: buildLedger(trips, settings, state, incidents) }) }
      catch { setLoaded((old) => ({ state, trips, settings, rows: old?.rows ?? [], error: true })) }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [state, trips, settings, incidents, denied, needsLedger, attempt])
  const ledger = loaded?.rows ?? []
  const error = ["revenue-policies", "revenue-settings", "revenue-voucher", "revenue-close"].includes(screen) || (screen === "revenue-debt" && params.get("debtPeriod") !== "1") ? "" : revenuePeriodError(filter, filterCutoff)
  const limited = ["revenue-report", "revenue-debt"].includes(screen)
  const menu = revenueMenus.find((item) => item.id === screen)!
  const voucherEditId = screen === "revenue-voucher" ? params.get("voucherEdit") : null
  const merchantEditId = screen === "revenue-voucher" ? params.get("merchantEdit") : null
  const voucherSubpage = Boolean(voucherEditId || merchantEditId)
  const title = screen === "revenue-voucher"
    ? merchantEditId ? (merchantEditId === "new" ? "Thêm gian hàng" : "Chi tiết gian hàng")
      : voucherEditId ? (voucherEditId === "new" ? "Tạo voucher" : "Chi tiết voucher hoá đơn")
      : voucherPage(params).title
    : menu.title
  const exportFile: ExportParking = (name, make, count) => {
    save((latest) => auditRevenue(latest, actor, "Xuất dữ liệu", estate || access.estate, `${name} · ${params}`))
    model.exportFile(name, make, count, { rows: 1000000, simultaneous: 3, days: 7 })
  }
  const origin = params.get("origin")
  if (denied) return <div className="panel parking-forbidden"><ShieldAlert size={34} /><span>403</span>
    <Heading level={1}>Bạn không có quyền truy cập</Heading><Button variant="primary" onClick={home}>Về trang chủ</Button></div>
  const reportMonth = filter.end.slice(0, 7)
  const estateOptions = estates.filter((item) => accessible.some((site) => site.estate === item.id) && revenueMatches(item.id, estate))
  const closedEstatesCount = estateOptions.filter((item) => isPeriodClosed(state, item.id, reportMonth, cutoff)).length
  const ready = !needsLedger || loaded
  const isSingleLotSummary = screen === "revenue-close" && (revenueValues(filter.site).length === 1 || accessible.length === 1)
  const operationProps = { state, ledger, parking: settings, trips: trips ?? [], access, filter, cutoff, actor, params, update, navigate, exportFile, save, notify, operations, parkingLots }
  return <div className="parking-module revenue-module">
    <div className="breadcrumbs">
      <span>{menu.group}</span><ChevronRight size={12} />
      {screen === "revenue-voucher" && (merchantEditId || (voucherEditId && voucherEditId !== "new")) ? (
        <>
          <span>{voucherPage(params).title}</span><ChevronRight size={12} />
        </>
      ) : null}
      <span className="current-crumb">{title}</span>
    </div>
    <div className="page-heading parking-heading">
      <div className="voucher-heading-title-row">
        {screen === "revenue-voucher" && voucherSubpage && <div ref={setVoucherBack} className="voucher-heading-back" />}
        <div>
          <Heading level={1}>{title}</Heading>
          {screen === "revenue-voucher" && voucherSubpage ? (
            <div ref={setVoucherDesc} className="page-description" />
          ) : (
            <p className="page-description">{screen === "revenue-policies"
              ? "Thiết lập chính sách miễn, giảm phí gửi xe và thứ tự áp dụng theo bãi xe, phương tiện."
              : screen === "revenue-settings"
                ? "Thiết lập giờ bắt đầu ngày doanh thu, thuế suất VAT và mã SAP theo công ty PnL."
                : screen === "revenue-close"
                  ? isSingleLotSummary
                    ? "Phiếu kế toán doanh thu cộng các ca (07–15, 15–23, 23–07) nằm trọn trong khoảng thời gian. Gồm cả ca đang chạy, tính đến thời điểm xem; bãi không kết nối được máy chủ bãi chỉ có các ca đã đóng."
                    : "Tổng hợp doanh thu vãng lai theo phân cấp Công ty → Vùng → TTTM/Bãi xe. Chọn 1 bãi xe cụ thể (hoặc bấm vào tên bãi) để xem Phiếu kế toán chi tiết (17 cột)."
                  : screen === "revenue-voucher" ? "Dữ liệu minh họa · GMT+7"
                  : `Số liệu đến hết ngày doanh thu ${date(cutoff)} · GMT+7 · Dữ liệu minh họa`}</p>
          )}
        </div>
      </div>
      {screen === "revenue-report" && <div ref={setReportActions} className="parking-actions" />}
      {screen === "revenue-close" && <div ref={setCloseActions} className="parking-actions op-heading-actions" />}
      {screen === "revenue-voucher" && <div ref={setVoucherActions} className="op-heading-actions voucher-heading-actions" />}
      {(screen === "revenue-policies" || screen === "revenue-settings") && <div ref={setConfigActions} className="parking-actions op-heading-actions" />}
      {origin && ["revenue-close", "revenue-debt"].includes(screen) && <Button onClick={() => {
        const old = new URLSearchParams(origin)
        const target = old.get("module")
        old.delete("module")
        navigate(Object.fromEntries(old), isRevenueScreen(target) ? target : target === "parking-trips" ? "parking-trips" : "revenue-report", false)
      }}><ArrowLeft size={15} />{new URLSearchParams(origin).get("module") === "revenue-voucher" ? "Quay lại Voucher" : new URLSearchParams(origin).get("module") === "parking-trips" ? "Quay lại tra cứu" : "Quay lại báo cáo"}</Button>}
    </div>
    {limited && !params.get("voucherEdit") && <>
      <RevenueFilters key={screen} screen={screen} filter={filter} cutoff={filterCutoff} access={access} params={params} state={state} ledger={ledger} update={update} />
      {screen === "revenue-report" && <div className="revenue-period-status">Kỳ {reportMonth.split("-").reverse().join("/")} ·
        {estateOptions.length > 0 && closedEstatesCount === estateOptions.length ? " Đã tự động chốt kỳ" :
          closedEstatesCount > 0 ? ` ${closedEstatesCount}/${estateOptions.length} công ty PnL đã chốt kỳ` : " Đang mở"}</div>}
    </>}
    {needsLedger && loaded?.error && <div className="parking-banner error"><TriangleAlert size={16} />Không tải được dữ liệu <Button onClick={() => setAttempt((n) => n + 1)}>Thử lại</Button></div>}
    {!ready && (!limited || !error) && <div className="panel parking-empty" role="status"><LoaderCircle className="animate-spin" size={20} />Đang tải dữ liệu…</div>}
    {ready && (!limited || !error) && <>
      {screen === "revenue-report" && <RevenueDashboard {...operationProps}
        exportAction={(action) => reportActions ? createPortal(action, reportActions) : null} />}
      {screen === "revenue-close" && <RevenueClose {...operationProps}
        headerActions={(actions) => closeActions ? createPortal(actions, closeActions) : null} />}
      {screen === "revenue-debt" && <RevenueDebt {...operationProps} />}
      {screen === "revenue-voucher" && <VoucherManagement access={access} params={params} update={update} exportFile={exportFile} actor={actor} notify={notify} onDirty={onDirty}
        openParking={openParking}
        headerBack={(back) => voucherBack ? createPortal(back, voucherBack) : null}
        headerMeta={(meta) => voucherDesc ? createPortal(meta, voucherDesc) : null}
        headerActions={(actions) => voucherActions ? createPortal(actions, voucherActions) : null} />}
      {(screen === "revenue-policies" || screen === "revenue-settings") && <RevenueConfiguration key={screen} {...operationProps}
        policies={screen === "revenue-policies"} onDirty={onDirty}
        headerActions={(actions) => configActions ? createPortal(actions, configActions) : null} />}
    </>}
    <footer className="page-footer"><span>VParking CMS · {menu.title}</span><span>Dữ liệu minh họa · GMT+7</span></footer>
  </div>
}
