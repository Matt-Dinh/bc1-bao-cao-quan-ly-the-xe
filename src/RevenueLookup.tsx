import { useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import { ArrowLeft, Info, SlidersHorizontal } from "lucide-react"
import { Badge, Button, Heading } from "./ui"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import { fmt } from "./data"
import { allowedSites, displayTime, siteById } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { ExportButton, NoMatches, ParkingPagination, TextLink, pageNumber, pageSize } from "./parking-ui"
import type { ExportParking, UpdateParams } from "./parking-ui"
import { amountKeys, amountLabels, isPeriodClosed, revenueAccess, revenueUnits, estateName, methodDisplayName, methods, sources, timestampCell, totals } from "./revenue-model"
import type { AmountKey, LedgerRow, RevenueFilter, RevenueState } from "./revenue-model"
import { changeRow, formatCell, ledgerRow, money } from "./revenue-tables"
import { DataTable } from "./RevenueDashboard"
import { nonTripRevenueSources, selectRevenueLookup, revenueLookupReset } from "./revenue-lookup"
import type { RevenueEntryKind } from "./revenue-entry"

const columns = [
  "Mã lượt / khoản thu",
  "Ngày doanh thu",
  "Ca",
  "Bãi xe",
  "Nguồn thu",
  "Giá niêm yết (₫)",
  "Miễn / giảm (₫)",
  "Doanh thu (₫)",
  "Đã thu (₫)",
  "Công nợ (₫)",
  "Thất thu (₫)",
  "Trạng thái chốt",
]
const moreColumns = [
  "Giờ ra / lập",
  "Công ty",
  "Khu đô thị (metadata)",
  "Làn ra",
  "Loại xe",
  "Biển số",
  "Số lượt",
  "Giờ vào",
  "Nhóm khách",
  "Mã thẻ / vé",
  "Nguồn ghi nhận",
  "Chưa VAT (₫)",
  "VAT (₫)",
  ...methods.map((method) => `${methodDisplayName(method)} (₫)`),
  "Tiền thực nhận (₫)",
  "Còn phải thu (₫)",
  "Tiền thừa phát sinh (₫)",
  "Loại / lý do",
  "Mã voucher",
  "Mã giao dịch",
  "Cờ",
]
interface Props {
  ledger: LedgerRow[]; state: RevenueState; access: ParkingAccess; filter: RevenueFilter; cutoff: string;
  params: URLSearchParams; update: UpdateParams; exportFile: ExportParking; openParking: (trip: string, day: string) => void
  openTrip?: (tripId: string) => void
  openSource?: (kind: RevenueEntryKind, reference: string) => void
  headerActions?: (actions: ReactNode) => ReactNode
  mode?: "trips" | "non-trip"
}
export default function RevenueLookup({ ledger, state, access, filter, cutoff, params, update, exportFile, openParking, openTrip, openSource, headerActions, mode = "trips" }: Props) {
  const key = `vparking:revenue:columns:v2:${mode}:${access.role}/${access.estate}`
  const [shown, setShown] = useState<string[]>(() => {
    const saved = readColumnSelection(key)
    const selected = (saved ?? columns).filter((label) => [...columns, ...moreColumns].includes(label))
    if (!selected.includes(columns[0])) selected.unshift(columns[0])
    return selected
  })
  const [columnsOpen, setColumnsOpen] = useState(false)
  const scrollBeforeDetail = useRef(0)
  const sites = allowedSites(access)
  const effectiveLedger = useMemo(
    () => (mode === "non-trip" ? ledger.filter((row) => !row.trip || nonTripRevenueSources.has(row.source)) : ledger),
    [ledger, mode],
  )
  const { scope, measure, list, subscriptions, valueFor, subscriptionValue } = useMemo(
    () => selectRevenueLookup(effectiveLedger, state, filter, access, cutoff, params),
    [effectiveLedger, state, filter, access, cutoff, params],
  )
  const id = params.get("detail")
  const detail = id ? ledger.find((row) => row.id === id && sites.some((site) => site.id === row.site)) : undefined
  const sum = totals(list, true)
  const matchCount = subscriptions?.length ?? list.length
  const size = pageSize(params.get("size")), page = pageNumber(params.get("page"), matchCount, size)
  const slice = <T,>(rows: T[]) => rows.slice((page - 1) * size, page * size)
  const clear = () => update({ ...scope, ...revenueLookupReset, q: null, drill: null, page: null })
  const titleMeasure = amountLabels[measure as AmountKey] ?? ({ receivable: "Còn phải thu", debtPaid: "Đã trả", debtRemaining: "Còn nợ", subPaid: "Đã thu", subUnpaid: "Chưa thu", receivedOrVoucher: "Tiền thực nhận và voucher" }[measure]) ?? measure
  const drillColumn = titleMeasure ? `${titleMeasure.replace(" (₫)", "")} đối chiếu (₫)` : ""
  const exportDetails = (row: LedgerRow) => ({ ...ledgerRow(row, state), ...(measure ? { [drillColumn]: valueFor(row) } : {}) })
  const subscriptionData = (row: NonNullable<typeof subscriptions>[number]) => ({
    "Số hợp đồng": row.id, "Khách thuê bao": row.customer, "Công ty PnL": estateName(row.estate), "Nhóm": row.group, "Tháng": row.month,
    "Doanh thu (₫)": row.gross, "Đã thu (₫)": row.paid ? row.gross : 0, "Chưa thu (₫)": row.paid ? 0 : row.gross,
  })
  const exportList = () => exportFile("TraCuuGiaoDich", () => ({
    [subscriptions ? "Thuê bao" : "Chi tiết"]:
      subscriptions ? subscriptions.map((row) => ({ ...subscriptionData(row), ...(measure ? { [drillColumn]: subscriptionValue(row) } : {}) })) : list.map(exportDetails),
  }), matchCount)
  const openDetail = (id: string) => {
    scrollBeforeDetail.current = window.scrollY
    update({ detail: id })
    window.scrollTo(0, 0)
  }
  const back = () => {
    update({ detail: null })
    window.requestAnimationFrame(() => window.scrollTo(0, scrollBeforeDetail.current))
  }
  if (id && !detail) return <div className="panel parking-empty">Không tìm thấy khoản thu trong phạm vi quyền.<Button onClick={back}>Quay lại</Button></div>
  if (detail) return <>
    <div className="page-heading"><div><Heading level={1}>Chi tiết giao dịch · {detail.id}</Heading><p className="muted">{sources[detail.source]} · {siteById(detail.site)?.label}</p></div>
      <div className="parking-actions"><Button onClick={back}><ArrowLeft size={15} /> Quay lại</Button>
        {detail.trip && !detail.id.startsWith("DEMO-") && <Button onClick={() => openParking(detail.trip!.id, detail.revenueDay)}>Mở ở Lịch sử vào ra</Button>}
        {openSource && revenueAccess(access, "revenue-receipt") && detail.source === "CT" && <Button onClick={() => openSource("receipt", detail.id)}>Xem phiếu thu gốc</Button>}
        <ExportButton onClick={() => exportFile("ChiTietDoanhThu", () => ({ "Chi tiết": [ledgerRow(detail, state)] }), 1)} /></div></div>
    <section className="panel parking-detail-panel"><Heading>Các lớp tiền</Heading><dl className="parking-detail-grid">
      {amountKeys.map((key) => <div key={key}><dt>{amountLabels[key]}</dt><dd>{money(detail[key])}</dd></div>)}
    </dl></section>
    <section className="panel parking-detail-panel"><Heading>Thông tin {detail.trip ? "lượt xe" : "khoản thu"}</Heading><dl className="parking-detail-grid">
      {Object.entries(ledgerRow(detail, state)).filter(([key]) => !key.endsWith("(₫)")).map(([key, value]) =>
        <div key={key}><dt>{key}</dt><dd>{formatCell(value)}</dd></div>)}
      {detail.description && <div><dt>Diễn giải</dt><dd>{detail.description}</dd></div>}
    </dl></section>
    <section className="panel parking-detail-panel"><Heading>Chính sách miễn / giảm</Heading>
      <DataTable rows={detail.discounts} rowKey={(row, index) => `${row.code}/${index}`} data={(row) => ({
        "Chính sách": state.policies.find((policy) => policy.code === row.code)?.name ?? row.code,
        "Giá trị (₫)": row.amount, "Cần kiểm tra": row.review ? "Có" : "—",
      })} />
    </section>
    <section className="panel parking-detail-panel"><Heading>Giao dịch thu tiền và voucher</Heading>
      <DataTable rows={[...detail.payments.map((row) => ({ id: row.id, at: row.at, method: row.method, amount: row.amount, status: row.status, original: row.original })),
        ...(detail.voucher ? [{ id: detail.voucher.code, at: detail.at, method: "Voucher", amount: detail.debt,
          status: detail.voucher?.recipient?.name ?? revenueUnits(state).find((row) => row.id === detail.voucher?.unit)?.name ?? "Công nợ", original: undefined }] : [])]}
        rowKey={(row) => row.id} data={(row) => ({ "Mã giao dịch": row.id, "Thời điểm": timestampCell(row.at), "Phương thức": row.method,
          "Số tiền (₫)": row.amount, "Trạng thái / đơn vị": row.status, "Giao dịch gốc": row.original })} />
    </section>
    <section className="panel parking-detail-panel"><Heading>Lịch sử tính số liệu và chốt</Heading>
      <p>{state.closes[detail.shiftId] ? `Đã chốt · ${state.closes[detail.shiftId].actor} · ${displayTime(state.closes[detail.shiftId].at)}` : "Tạm tính"}</p>
      <DataTable rows={state.changes.filter((row) => row.reference === detail.id)} rowKey={(row) => row.id} data={changeRow} />
    </section>
  </>
  const empty = <NoMatches clear={clear} />
  return <>
    {headerActions ? headerActions(<ExportButton onClick={exportList} />) : <div className="op-heading-actions"><ExportButton onClick={exportList} /></div>}
    <div className="settings-info">
      <Info size={16} />
      <span>
        {mode === "non-trip" ? (
          <>
            Các khoản thu <strong>không đi theo lượt xe ra vào</strong> (doanh thu thuê bao tháng tính phí trên TGX và đồng bộ lên SAP, đặt chỗ trước, biên bản tiền thừa, vé giấy SOS App, biên bản mất / hỏng thẻ và phiếu thu cấp thẻ).
          </>
        ) : (
          <>
            Đối soát chi tiết giao dịch theo <strong>Ngày doanh thu</strong> và <strong>Trạng thái chốt ca/kỳ</strong> ngay trên <strong>Tra cứu lượt xe</strong>. Bấm mã lượt để xem đầy đủ thông tin vào-ra, ảnh tại làn và 10 lớp tiền.
          </>
        )}
      </span>
    </div>
    {mode === "non-trip" && (
      <div className="parking-inline mb-3">
        <Button
          variant={!subscriptions ? "primary" : "ghost"}
          onClick={() => update({ month: null, group: null, amount: null, page: null })}
        >
          Đặt chỗ · Tiền thừa · Vé giấy · Mất / cấp thẻ
        </Button>
        <Button
          variant={subscriptions ? "primary" : "ghost"}
          onClick={() => update({ month: filter.end.slice(0, 7), source: null, balance: null, amount: null, page: null })}
        >
          Doanh thu thuê bao tháng (TGX → SAP)
        </Button>
      </div>
    )}
    <div className="panel">
    <div className="op-table-toolbar lookup-table-toolbar">
      <div className="lookup-result-summary"><span className="count-text" aria-live="polite"><strong>{fmt(matchCount)}</strong> {subscriptions ? "thuê bao" : "khoản thu"}</span></div>
      {!subscriptions && <Button onClick={() => setColumnsOpen(true)}><SlidersHorizontal size={15} />Tùy chỉnh cột</Button>}
    </div>
    {subscriptions ? <>
      <div className="parking-banner revenue-list-total">{measure ? `Tổng ${titleMeasure} đối chiếu` : "Tổng doanh thu thuê bao"} · {fmt(subscriptions.length)} thuê bao · {money(subscriptions.reduce((sum, row) => sum + subscriptionValue(row), 0))}</div>
      <DataTable rows={slice(subscriptions)} rowKey={(row) => row.id} data={(row) => ({ ...subscriptionData(row), ...(measure ? { [drillColumn]: subscriptionValue(row) } : {}) })} empty={empty} />
    </> : <>
      <div className="parking-banner revenue-list-total">
        <strong>{measure ? `Tổng ${titleMeasure} đối chiếu` : "Tổng danh sách"}</strong>
        {measure ? money(list.reduce((total, row) => total + valueFor(row), 0)) : `${money(sum.revenue)} doanh thu · ${money(sum.paid)} đã thu · ${money(sum.debt)} công nợ · ${money(sum.lost)} thất thu`}
      </div>
      <DataTable rows={slice(list)} rowKey={(row) => row.id} data={exportDetails} empty={empty} columns={[...shown, ...(measure ? [drillColumn] : [])]}
        link={(row, key) => {
          if (key === columns[0]) {
            return (
              <TextLink
                onClick={() => {
                  if (mode === "trips" && row.trip && openTrip) openTrip(row.trip.id)
                  else openDetail(row.id)
                }}
              >
                {row.id}
              </TextLink>
            )
          }
          if (key === "Trạng thái chốt") {
            const status = isPeriodClosed(state, row.estate, row.revenueDay.slice(0, 7), cutoff)
              ? "Đã chốt kỳ"
              : state.closes[row.shiftId]
                ? "Đã chốt"
                : "Tạm tính"
            return <Badge tone={status === "Tạm tính" ? "amber" : "green"}>{status}</Badge>
          }
          return undefined
        }} />
    </>}
    <ParkingPagination count={matchCount} page={page} size={size} change={(value) => update({ page: String(value) })}
      changeSize={(value) => update({ size: String(value), page: null })} />
    {columnsOpen && <ColumnSettingsDrawer columns={Object.fromEntries([...columns, ...moreColumns].map((label) => [label, label]))}
      selected={shown} defaults={columns} required={columns[0]} onClose={() => setColumnsOpen(false)} onSave={(selection) => {
        setShown(selection); setColumnsOpen(false)
        try { localStorage.setItem(key, JSON.stringify(selection)) } catch {}
      }} />}
  </div>
  </>
}
