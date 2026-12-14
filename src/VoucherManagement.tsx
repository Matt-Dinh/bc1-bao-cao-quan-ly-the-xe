import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { Ban, CirclePause, Download, Eye, Pencil, Plus, Power, SlidersHorizontal, TriangleAlert } from "lucide-react"
import { Badge, Button, Overlay } from "./ui"
import { date, fmt } from "./data"
import { allowedSites, canOpen, dayAt, displayTime } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { TextLink } from "./parking-ui"
import type { ExportParking, ExportRow, UpdateParams } from "./parking-ui"
import VoucherBillForm from "./VoucherBillForm"
import VoucherMerchantForm from "./VoucherMerchantForm"
import VoucherReport from "./VoucherReport"
import { VoucherFilters, VoucherParkingLotList, VoucherTable } from "./VoucherUI"
import {
  benefitText,
  codeBadgeInfo,
  codeLabel,
  formatHistoryBenefit,
  parseLocalDateTime,
  readVoucherBaseline,
  readVoucherScope,
  saveMerchant,
  selectVoucherHistory,
  selectVoucherMerchants,
  selectVoucherSources,
  setBillActive,
  siteNames,
  sourceCodes,
  voucherKinds,
  voucherStorageKey,
} from "./voucher-baseline"
import type { BillVoucher, Merchant, VoucherBaseline } from "./voucher-baseline"
import "./voucher-baseline.css"

const twoLines = (primary: string, secondary?: string) => (
  <span className="voucher-two-lines">
    <span>{primary}</span>
    {secondary ? <span className="muted">{secondary}</span> : null}
  </span>
)

export default function VoucherManagement({
  access,
  params,
  update,
  exportFile,
  actor,
  notify,
  onDirty,
  headerActions,
  headerBack,
  headerMeta,
  openParking,
}: {
  access: ParkingAccess
  params: URLSearchParams
  update: UpdateParams
  exportFile: ExportParking
  actor: string
  notify: (message: string) => void
  onDirty: (dirty: boolean) => void
  headerActions?: (actions: ReactNode) => ReactNode
  headerBack?: (back: ReactNode) => ReactNode
  headerMeta?: (meta: ReactNode) => ReactNode
  openParking?: (trip: string, day: string) => void
}) {
  const [state, setState] = useState(readVoucherBaseline)
  const [cancelBill, setCancelBill] = useState<BillVoucher | null>(null)
  const [cancelMerchant, setCancelMerchant] = useState<Merchant | null>(null)
  const [columnsOpen, setColumnsOpen] = useState(false)

  const page = ["sources", "units", "history", "report"].includes(params.get("voucherTab") || "")
    ? params.get("voucherTab")!
    : "sources"
  useEffect(() => {
    setColumnsOpen(false)
  }, [page])

  const scope = readVoucherScope(params, page)
  const sites = allowedSites(access)
  const siteIds = new Set(sites.map((row) => row.id))
  const editable = ["admin", "manager"].includes(access.role)

  const commit = (change: (latest: VoucherBaseline) => VoucherBaseline) => {
    try {
      const raw = localStorage.getItem(voucherStorageKey)
      const latest = raw ? (JSON.parse(raw) as VoucherBaseline) : state
      const next = change(latest.version === 1 ? latest : state)
      localStorage.setItem(voucherStorageKey, JSON.stringify(next))
      setState(next)
      return true
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Không thể lưu dữ liệu voucher")
      return false
    }
  }

  const openBill = (id: string) => update({ voucherTab: "sources", voucherEdit: id, merchantEdit: null })
  const openMerchant = (id: string) => update({ voucherTab: "units", merchantEdit: id, voucherEdit: null })
  const closeBill = () => update({ voucherEdit: null, voucherTab: "sources" })
  const closeMerchant = () => update({ merchantEdit: null, voucherTab: "units" })

  const editId = params.get("voucherEdit")
  const merchantId = params.get("merchantEdit")
  if (editId) {
    const source = state.sources.find((row) => row.id === editId && row.sites.some((site) => siteIds.has(site)))
    if ((editId !== "new" && !source) || (editId === "new" && !editable)) {
      return (
        <div className="panel parking-empty">
          Không tìm thấy voucher hoá đơn hoặc bạn không có quyền truy cập.
          <Button onClick={closeBill}>Về danh sách voucher hoá đơn</Button>
        </div>
      )
    }
    return (
      <VoucherBillForm
        key={editId === "new" ? "new" : `${editId}:${source?.updated}`}
        original={source}
        state={state}
        access={access}
        actor={actor}
        commit={commit}
        close={closeBill}
        openBill={openBill}
        notify={notify}
        onDirty={onDirty}
        headerActions={headerActions}
        headerBack={headerBack}
        headerMeta={headerMeta}
      />
    )
  }
  if (merchantId) {
    const merchant = state.merchants.find((row) => row.id === merchantId && row.sites.some((site) => siteIds.has(site)))
    if ((merchantId !== "new" && !merchant) || (merchantId === "new" && !editable)) {
      return (
        <div className="panel parking-empty">
          Không tìm thấy gian hàng hoặc bạn không có quyền truy cập.
          <Button onClick={closeMerchant}>Về danh sách gian hàng</Button>
        </div>
      )
    }
    return (
      <VoucherMerchantForm
        key={merchantId === "new" ? "new" : `${merchantId}:${merchant?.updated}`}
        original={merchant}
        state={state}
        access={access}
        actor={actor}
        commit={commit}
        close={closeMerchant}
        openMerchant={openMerchant}
        notify={notify}
        onDirty={onDirty}
        headerActions={headerActions}
        headerBack={headerBack}
        headerMeta={headerMeta}
      />
    )
  }

  if (page === "report") {
    return (
      <div className="voucher-baseline">
        <VoucherReport
          state={state}
          scope={scope}
          access={access}
          params={params}
          update={update}
          exportFile={exportFile}
          headerActions={headerActions}
        />
      </div>
    )
  }

  const sources = selectVoucherSources(state, scope, access).sort((a, b) => b.created - a.created)
  const merchants = selectVoucherMerchants(state, scope, access).sort((a, b) => b.updated - a.updated)
  const history = selectVoucherHistory(state, scope, access).sort((a, b) => b.code.created - a.code.created)

  const sourceData = (row: BillVoucher): ExportRow => ({
    "Bill ID": row.reference,
    "Tên voucher": row.name,
    "Gian hàng": state.merchants.find((item) => item.id === row.merchant)?.name ?? "—",
    "Bãi xe": siteNames(row.sites),
    "Loại voucher": voucherKinds[row.kind],
    "Giá trị voucher": benefitText(row),
    "Hiệu lực từ": new Date(row.from * 60000),
    "Hiệu lực đến": new Date(row.until * 60000),
    "Số lượng phát hành": row.quota,
    "Mã hợp lệ": sourceCodes(state, row.id).filter((item) => !item.canceled).length,
    "Giá trị hoá đơn": row.bill ?? null,
    "Thời gian thanh toán": new Date(row.paid * 60000),
    "Trạng thái": row.active ? "Hoạt động" : "Không hoạt động",
    "Ngày tạo": new Date(row.created * 60000),
    "Cập nhật cuối": new Date(row.updated * 60000),
    "Thao tác": "",
  })

  const merchantData = (row: Merchant): ExportRow => ({
    "Mã gian hàng": row.code,
    "Tên gian hàng": row.name,
    "Bãi xe": siteNames(row.sites),
    "Trạng thái": row.active ? "Hoạt động" : "Không hoạt động",
    "Ghi chú": row.description,
    "Ngày tạo": new Date(row.created * 60000),
    "Cập nhật cuối": new Date(row.updated * 60000),
    "Thao tác": "",
  })

  const historyData = (row: typeof history[number]): ExportRow => {
    const winStartMin = parseLocalDateTime(row.code.benefit.windowStart)
    const winEndMin = parseLocalDateTime(row.code.benefit.windowEnd)
    return {
      "Thời gian": new Date(row.code.created * 60000),
      "Mã voucher": row.code.value,
      "Bill ID": row.source.reference,
      "Biển số": row.use?.plate,
      "ID lượt gửi": row.use?.session,
      "Gian hàng": row.merchant.name,
      "Trạng thái": codeLabel(state, row.code, row.use),
      "Quyền ưu đãi": formatHistoryBenefit(row.code.benefit),
      "Thời gian khung giờ":
        row.code.benefit.kind === "TIME_WINDOW" && Number.isFinite(winStartMin) && Number.isFinite(winEndMin)
          ? `${displayTime(winStartMin)} → ${displayTime(winEndMin)}`
          : null,
      "Hiệu lực": `${date(dayAt(row.code.from))} → ${date(dayAt(row.code.until))}`,
      "Khấu trừ": row.use?.discount ?? null,
      "Tên voucher": row.source.name,
      "Loại voucher": voucherKinds[row.code.benefit.kind],
      "Thời gian áp dụng": row.use ? new Date(row.use.at * 60000) : null,
    }
  }

  const activeCount = page === "units" ? merchants.length : page === "history" ? history.length : sources.length
  const actions = (
    <>
      <Button
        disabled={activeCount === 0}
        onClick={() =>
          exportFile(page === "units" ? "GianHang" : page === "history" ? "LichSuVoucher" : "VoucherHoaDon", () => ({
            "Dữ liệu": page === "units" ? merchants.map(merchantData) : page === "history" ? history.map(historyData) : sources.map(sourceData),
          }))
        }
      >
        <Download size={15} />Tải xuống
      </Button>
      {editable && page !== "history" && (
        <Button variant="primary" onClick={() => (page === "units" ? openMerchant("new") : openBill("new"))}>
          <Plus size={15} />Thêm mới
        </Button>
      )}
    </>
  )

  return (
    <div className="voucher-baseline">
      {headerActions ? headerActions(actions) : <div className="op-heading-actions voucher-heading-actions">{actions}</div>}
      <VoucherFilters
        state={state}
        page={page}
        access={access}
        params={params}
        update={update}
        extraRight={
          <Button onClick={() => setColumnsOpen(true)}>
            <SlidersHorizontal size={15} />Tùy chỉnh cột
          </Button>
        }
      />
      <section className="panel">
        {page === "sources" && (
          <VoucherTable
            key="sources"
            tableKey="sources"
            rows={sources}
            data={sourceData}
            columns={[
              "Bill ID",
              "Tên voucher",
              "Gian hàng",
              "Bãi xe",
              "Loại voucher",
              "Giá trị voucher",
              "Hiệu lực từ",
              "Hiệu lực đến",
              "Số lượng phát hành",
              "Mã hợp lệ",
              "Giá trị hoá đơn",
              "Thời gian thanh toán",
              "Trạng thái",
              "Ngày tạo",
              "Cập nhật cuối",
              "Thao tác",
            ]}
            sortableColumns={["Bill ID", "Tên voucher", "Hiệu lực từ", "Hiệu lực đến", "Số lượng phát hành", "Ngày tạo", "Cập nhật cuối"]}
            rowKey={(row) => row.id}
            params={params}
            update={update}
            required="Bill ID"
            columnsOpen={columnsOpen}
            onColumnsOpenChange={setColumnsOpen}
            empty="Không tìm thấy voucher hoá đơn phù hợp"
            renderCell={(row, column) => {
              if (column === "Bill ID") return <TextLink onClick={() => openBill(row.id)}>{row.reference}</TextLink>
              if (column === "Bãi xe") return <VoucherParkingLotList siteIds={row.sites} />
              if (column === "Giá trị hoá đơn") return row.bill !== null ? `${fmt(row.bill)} ₫` : "—"
              if (column === "Trạng thái") return <Badge tone={row.active ? "green" : "neutral"}>{row.active ? "Hoạt động" : "Không hoạt động"}</Badge>
              if (column === "Thao tác") {
                return (
                  <div className="voucher-row-actions">
                    {editable ? (
                      <>
                        <Button
                          variant="ghost"
                          className="voucher-icon-btn"
                          aria-label="Sửa voucher hoá đơn"
                          title="Sửa voucher hoá đơn"
                          onClick={() => openBill(row.id)}
                        >
                          <Pencil size={15} />
                        </Button>
                        {row.active ? (
                          <Button
                            variant="ghost"
                            className="voucher-icon-btn voucher-icon-danger"
                            aria-label={`Huỷ voucher của hoá đơn ${row.reference}`}
                            title={`Huỷ voucher của hoá đơn ${row.reference}`}
                            onClick={() => setCancelBill(row)}
                          >
                            <Ban size={15} />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            className="voucher-icon-btn"
                            aria-label={`Kích hoạt voucher của hoá đơn ${row.reference}`}
                            title={`Kích hoạt voucher của hoá đơn ${row.reference}`}
                            onClick={() => {
                              if (commit((latest) => setBillActive(latest, row, true, access, actor))) {
                                notify(`Đã bật voucher của hoá đơn ${row.reference}`)
                              }
                            }}
                          >
                            <Power size={15} />
                          </Button>
                        )}
                      </>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          className="voucher-icon-btn"
                          aria-label="Xem voucher hoá đơn"
                          title="Xem voucher hoá đơn"
                          onClick={() => openBill(row.id)}
                        >
                          <Eye size={15} />
                        </Button>
                        <Button
                          variant="ghost"
                          className="voucher-icon-btn"
                          disabled
                          aria-label={row.active ? `Huỷ voucher của hoá đơn ${row.reference}` : `Kích hoạt voucher của hoá đơn ${row.reference}`}
                          title="Cần quyền Sửa voucher hoá đơn để huỷ / kích hoạt"
                        >
                          {row.active ? <Ban size={15} /> : <Power size={15} />}
                        </Button>
                      </>
                    )}
                  </div>
                )
              }
            }}
          />
        )}

        {page === "units" && (
          <VoucherTable
            key="units"
            tableKey="merchants"
            rows={merchants}
            data={merchantData}
            columns={["Mã gian hàng", "Tên gian hàng", "Bãi xe", "Trạng thái", "Ghi chú", "Ngày tạo", "Cập nhật cuối", "Thao tác"]}
            sortableColumns={["Mã gian hàng", "Tên gian hàng", "Ngày tạo", "Cập nhật cuối"]}
            rowKey={(row) => row.id}
            params={params}
            update={update}
            required="Mã gian hàng"
            columnsOpen={columnsOpen}
            onColumnsOpenChange={setColumnsOpen}
            empty="Không tìm thấy gian hàng phù hợp"
            renderCell={(row, column) => {
              if (column === "Tên gian hàng") return <TextLink onClick={() => openMerchant(row.id)}>{row.name}</TextLink>
              if (column === "Bãi xe") return <VoucherParkingLotList siteIds={row.sites} />
              if (column === "Trạng thái") return <Badge tone={row.active ? "green" : "neutral"}>{row.active ? "Hoạt động" : "Không hoạt động"}</Badge>
              if (column === "Thao tác") {
                return (
                  <div className="voucher-row-actions">
                    {editable ? (
                      <>
                        <Button
                          variant="ghost"
                          className="voucher-icon-btn"
                          aria-label="Sửa gian hàng"
                          title="Sửa gian hàng"
                          onClick={() => openMerchant(row.id)}
                        >
                          <Pencil size={15} />
                        </Button>
                        <Button
                          variant="ghost"
                          className="voucher-icon-btn"
                          disabled={!row.active}
                          aria-label="Ngưng hoạt động"
                          title={!row.active ? "Gian hàng đã ngưng hoạt động (bật lại ở trang Sửa)" : "Ngưng hoạt động"}
                          onClick={() => setCancelMerchant(row)}
                        >
                          <CirclePause size={15} />
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        className="voucher-icon-btn"
                        aria-label="Xem gian hàng"
                        title="Xem gian hàng"
                        onClick={() => openMerchant(row.id)}
                      >
                        <Eye size={15} />
                      </Button>
                    )}
                  </div>
                )
              }
            }}
          />
        )}

        {page === "history" && (
          <VoucherTable
            key="history"
            tableKey="history"
            rows={history}
            data={historyData}
            columns={[
              "Thời gian",
              "Mã voucher",
              "Bill ID",
              "Biển số",
              "ID lượt gửi",
              "Gian hàng",
              "Trạng thái",
              "Quyền ưu đãi",
              "Thời gian khung giờ",
              "Hiệu lực",
              "Khấu trừ",
              "Tên voucher",
              "Loại voucher",
              "Thời gian áp dụng",
            ]}
            defaultHidden={["Tên voucher", "Loại voucher", "Thời gian áp dụng"]}
            sortableColumns={["Thời gian", "Mã voucher", "Bill ID", "Gian hàng", "Tên voucher", "Thời gian áp dụng", "Khấu trừ"]}
            rowKey={(row) => row.id}
            params={params}
            update={update}
            required="Mã voucher"
            columnsOpen={columnsOpen}
            onColumnsOpenChange={setColumnsOpen}
            empty="Không tìm thấy lịch sử voucher phù hợp"
            renderCell={(row, column) => {
              if (column === "Trạng thái") {
                const badge = codeBadgeInfo(state, row.code, row.use)
                return <Badge tone={badge.tone}>{badge.label}</Badge>
              }
              if (column === "Thời gian khung giờ") {
                if (row.code.benefit.kind !== "TIME_WINDOW") return "—"
                const sMin = parseLocalDateTime(row.code.benefit.windowStart)
                const eMin = parseLocalDateTime(row.code.benefit.windowEnd)
                if (!Number.isFinite(sMin) || !Number.isFinite(eMin)) return "—"
                return twoLines(displayTime(sMin), `→ ${displayTime(eMin)}`)
              }
              if (column === "Hiệu lực") {
                return twoLines(date(dayAt(row.code.from)), `→ ${date(dayAt(row.code.until))}`)
              }
              if (column === "Khấu trừ") {
                return row.use?.discount !== undefined
                  ? <span className="voucher-discount-text">{fmt(row.use.discount)} ₫</span>
                  : "—"
              }
              const usage = row.use
              if (column === "ID lượt gửi" && usage?.session.startsWith("LX-BA-") && openParking && canOpen(access, "parking-trips")) {
                return <TextLink onClick={() => openParking(usage.session, dayAt(usage.at))}>{usage.session}</TextLink>
              }
            }}
          />
        )}
      </section>

      {cancelBill && (
        <Overlay
          title={`Hủy voucher của hoá đơn ${cancelBill.reference}?`}
          onClose={() => setCancelBill(null)}
          footer={
            <>
              <Button onClick={() => setCancelBill(null)}>Hủy</Button>
              <Button
                variant="primary"
                className="voucher-btn-destructive"
                onClick={() => {
                  if (commit((latest) => setBillActive(latest, cancelBill, false, access, actor))) {
                    const ref = cancelBill.reference
                    setCancelBill(null)
                    notify(`Đã hủy voucher của hoá đơn ${ref}`)
                  }
                }}
              >
                Xác nhận hủy
              </Button>
            </>
          }
        >
          Voucher của hoá đơn {cancelBill.reference} và các mã voucher con còn hiệu lực sẽ bị hủy, không thể hoàn tác.
          <div className="parking-banner warning">
            <TriangleAlert size={16} />
            <span>Toàn bộ mã voucher chưa dùng (trạng thái Mới) của hoá đơn sẽ bị hủy ngay và không khôi phục được — bật lại hoá đơn không sinh lại các mã đã hủy.</span>
          </div>
        </Overlay>
      )}

      {cancelMerchant && (
        <Overlay
          title={`Ngưng hoạt động gian hàng ${cancelMerchant.name}?`}
          onClose={() => setCancelMerchant(null)}
          footer={
            <>
              <Button onClick={() => setCancelMerchant(null)}>Hủy</Button>
              <Button
                variant="primary"
                className="voucher-btn-destructive"
                onClick={() => {
                  if (commit((latest) => saveMerchant(latest, { ...cancelMerchant, active: false }, access, actor))) {
                    const name = cancelMerchant.name
                    setCancelMerchant(null)
                    notify(`Đã ngưng hoạt động gian hàng ${name}`)
                  }
                }}
              >
                Ngưng hoạt động
              </Button>
            </>
          }
        >
          Gian hàng "{cancelMerchant.name}" sẽ chuyển sang trạng thái Không hoạt động.
          <div className="parking-banner warning">
            <TriangleAlert size={16} />
            <span>Lưu ở trạng thái Không hoạt động sẽ hủy mọi mã voucher chưa dùng của gian hàng, không khôi phục được. Gian hàng không hoạt động không tạo / sửa được mẫu và voucher hoá đơn.</span>
          </div>
        </Overlay>
      )}
    </div>
  )
}
