import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { ArrowLeft, Check, ChevronDown, Minus, Plus, Printer, RotateCcw, TriangleAlert } from "lucide-react"
import { Button, Field, Form, Heading, Input, Overlay, Select } from "./ui"
import { allowedSites, dayAt, dayStart, displayTime, vnNow } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { ParkingPagination } from "./parking-ui"
import { ReasonDialog } from "./RevenueOperations"
import {
  VOUCHER_SOURCE_LIMIT,
  applyTemplate,
  benefitDefaults,
  buildVoucherIssueResultMessage,
  buildVoucherIssueSummary,
  cancelCode,
  codeUnused,
  localDateTime,
  parseLocalDateTime,
  saveBill,
  sourceCodes,
  voucherKinds,
} from "./voucher-baseline"
import type { BillVoucher, IssuedVoucher, VoucherBaseline } from "./voucher-baseline"
import {
  VoucherAuditButton,
  VoucherBenefitFields,
  VoucherCodeTicket,
  VoucherMerchantCombobox,
  VoucherPendingTicket,
  VoucherPreviewTicket,
  VoucherSites,
  VoucherTicket,
} from "./VoucherUI"

export type VoucherCommit = (change: (state: VoucherBaseline) => VoucherBaseline) => boolean

function DetailAccordion({
  open,
  onToggle,
  children,
}: {
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <div className="voucher-accordion">
      <button
        type="button"
        className="voucher-accordion-trigger"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className={`voucher-accordion-icon ${open ? "is-open" : ""}`} aria-hidden="true">
          <ChevronDown size={13} />
        </span>
        <span>Thông tin chi tiết</span>
      </button>
      {open && <div className="parking-form-grid voucher-accordion-body">{children}</div>}
    </div>
  )
}

const isOnlyReferenceEntered = (draft: BillVoucher, initial: BillVoucher) =>
  JSON.stringify({ ...draft, reference: "" }) === JSON.stringify({ ...initial, reference: "" })

export default function VoucherBillForm({
  original,
  state,
  access,
  actor,
  commit,
  close,
  openBill,
  notify,
  onDirty,
  headerActions,
  headerBack,
  headerMeta,
}: {
  original?: BillVoucher
  state: VoucherBaseline
  access: ParkingAccess
  actor: string
  commit: VoucherCommit
  close: () => void
  openBill: (id: string) => void
  notify: (message: string) => void
  onDirty: (dirty: boolean) => void
  headerActions?: (actions: ReactNode) => ReactNode
  headerBack?: (back: ReactNode) => ReactNode
  headerMeta?: (meta: ReactNode) => ReactNode
}) {
  const [initial] = useState<BillVoucher>(() =>
    original
      ? { ...original, sites: [...original.sites] }
      : {
          ...benefitDefaults,
          id: "",
          merchant: "",
          reference: "",
          name: "",
          sites: [],
          paid: Math.floor(vnNow()),
          bill: null,
          from: Math.floor(vnNow()),
          until: dayStart(dayAt(vnNow())) + 1439,
          quota: 1,
          active: true,
          created: vnNow(),
          updated: vnNow(),
        },
  )
  const [draft, setDraft] = useState(initial)
  const [templateId, setTemplateId] = useState("")
  const [billDetailsOpen, setBillDetailsOpen] = useState(false)
  const [issueDetailsOpen, setIssueDetailsOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [undo, setUndo] = useState(false)
  const [pendingOpenSource, setPendingOpenSource] = useState<BillVoucher | null>(null)
  const [cancelTarget, setCancelTarget] = useState<IssuedVoucher | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [error, setError] = useState("")
  const autoHandledRef = useRef<string>("")

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const editable = ["admin", "manager"].includes(access.role)
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  const change = (patch: Partial<BillVoucher>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setError("")
  }

  const sites = allowedSites(access)
  const siteIds = new Set(sites.map((site) => site.id))
  const merchants = state.merchants.filter(
    (row) => (row.active || row.id === original?.merchant) && row.sites.some((id) => siteIds.has(id)),
  )
  const templates = state.templates.filter((row) => row.merchant === draft.merchant && row.active)

  const codes = original ? sourceCodes(state, original.id) : []
  const live = codes.filter((row) => !row.canceled)
  const unused = codes.filter((row) => codeUnused(state, row))
  const lockedType = codes.some((row) => !codeUnused(state, row))

  const quotaValid = Number.isInteger(draft.quota) && draft.quota >= VOUCHER_SOURCE_LIMIT.quotaMin && draft.quota <= VOUCHER_SOURCE_LIMIT.quotaMax
  const createCount = quotaValid ? Math.max(0, draft.quota - live.length) : 0
  const cancelCount = quotaValid ? Math.max(0, live.length - draft.quota) : 0
  const pendingCount = Number.isInteger(createCount) ? Math.min(999, createCount) : 0
  const totalTicketCount = codes.length + pendingCount
  const pageCount = Math.max(1, Math.ceil(totalTicketCount / 24))
  const currentPage = Math.min(page, pageCount)
  const pageCodes = codes.slice((currentPage - 1) * 24, currentPage * 24)
  const visiblePending = currentPage === pageCount ? Math.min(pendingCount, Math.max(0, 24 - pageCodes.length)) : 0
  const pendingBefore = Math.max(0, (currentPage - 1) * 24 - codes.length)
  const remainingPendingOnPage = currentPage === pageCount ? Math.max(0, pendingCount - pendingBefore) : 0
  const pendingRenderCount = Math.min(visiblePending, remainingPendingOnPage)

  const duplicateSource =
    !original && draft.merchant && draft.reference.trim()
      ? state.sources.find(
          (row) => row.merchant === draft.merchant && row.reference.toUpperCase() === draft.reference.trim().toUpperCase(),
        )
      : undefined

  const selectMerchant = (merchantId: string, base: BillVoucher = draft) => {
    const merchant = merchants.find((row) => row.id === merchantId)
    const defaultTemplate = state.templates.find((row) => row.merchant === merchant?.id && row.active && row.isDefault)
    const now = Math.floor(vnNow())
    const nextBase: BillVoucher = {
      ...base,
      merchant: merchantId,
      sites: merchant ? [...merchant.sites] : [],
      name: merchant ? merchant.name.trim().slice(0, VOUCHER_SOURCE_LIMIT.voucherName) : "",
      kind: "AMOUNT",
      amount: null,
      hours: null,
      minutes: null,
      windowStart: "",
      windowEnd: "",
      from: now,
      until: dayStart(dayAt(now)) + 1439,
    }
    setDraft(defaultTemplate ? applyTemplate(nextBase, defaultTemplate) : nextBase)
    setTemplateId(defaultTemplate?.id ?? "")
    setError("")
  }

  const commitReference = () => {
    if (original) return
    const trimmed = draft.reference.trim()
    if (!trimmed || draft.merchant || autoHandledRef.current === trimmed) return
    const matches = state.sources.filter(
      (row) => row.sites.some((s) => siteIds.has(s)) && row.reference.toUpperCase() === trimmed.toUpperCase(),
    )
    if (matches.length !== 1) return
    autoHandledRef.current = trimmed
    const match = matches[0]
    if (isOnlyReferenceEntered(draft, initial)) {
      onDirty(false)
      notify(`Hoá đơn ${match.reference} đã có voucher — đã mở hoá đơn để cập nhật`)
      openBill(match.id)
      return
    }
    selectMerchant(match.merchant)
  }

  const openExistingSource = (source: BillVoucher) => {
    if (dirty) {
      setPendingOpenSource(source)
      return
    }
    onDirty(false)
    openBill(source.id)
  }

  const requestSave = () => {
    if (duplicateSource) return
    try {
      saveBill(state, draft, access, actor)
      setError("")
      setConfirm(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kiểm tra thông tin voucher")
      setBillDetailsOpen(true)
      setIssueDetailsOpen(true)
    }
  }

  const submitLabel = !original
    ? "Tạo voucher"
    : !quotaValid
      ? "Cập nhật cấu hình voucher"
      : cancelCount > 0
        ? `Hủy bớt voucher chưa dùng (còn ${draft.quota})`
        : createCount > 0
          ? "Tạo voucher"
          : "Cập nhật cấu hình voucher"

  const submitDisabledReason = duplicateSource
    ? "Hoá đơn đã có voucher tại gian hàng đã chọn. Đổi mã hoá đơn hoặc mở hoá đơn có sẵn để cập nhật."
    : original && !quotaValid
      ? "Số lượng voucher phát hành chưa hợp lệ — sửa lại ô Số lượng để lưu."
      : undefined

  const backButton = (
    <Button
      variant="ghost"
      className="voucher-back-btn"
      aria-label="Quay lại"
      onClick={() => (dirty ? setDiscard(true) : close())}
    >
      <ArrowLeft size={16} />
    </Button>
  )

  const metaLine = original ? (
    <span className="voucher-audit-meta">
      <span>Tạo lúc {displayTime(original.created)} · Cập nhật lần cuối lúc {displayTime(original.updated)}</span>
      {!original.active && (
        <>
          <span aria-hidden="true"> · </span>
          <span className="voucher-inline-attention">Hoá đơn đang Không hoạt động.</span>
        </>
      )}
    </span>
  ) : null

  const actions = (
    <>
      {original && (
        <VoucherAuditButton
          audits={state.audits}
          entityType="VOUCHER_SOURCE"
          entityId={original.id}
          subtitle={original.reference}
        />
      )}
      {editable && (
        <Button
          onClick={() => {
            if (dirty) setUndo(true)
            else {
              setDraft(initial)
              setTemplateId("")
              setError("")
            }
          }}
        >
          <RotateCcw size={15} />Hoàn tác
        </Button>
      )}
      <Button onClick={() => (dirty ? setDiscard(true) : close())}>
        {editable ? "Hủy" : "Quay lại"}
      </Button>
      {editable && (
        <Button
          variant="primary"
          disabled={(Boolean(original) && !dirty) || Boolean(submitDisabledReason)}
          title={submitDisabledReason}
          onClick={requestSave}
        >
          {submitLabel}
        </Button>
      )}
      <Button disabled={!original || !unused.length} onClick={() => setPrintOpen(true)}>
        <Printer size={15} />In voucher
      </Button>
    </>
  )

  const summary = confirm ? buildVoucherIssueSummary(state, draft, original) : null

  return (
    <div className="voucher-baseline-editor">
      {headerBack ? headerBack(backButton) : null}
      {headerMeta && metaLine ? headerMeta(metaLine) : metaLine}
      {headerActions ? headerActions(actions) : <div className="parking-actions voucher-editor-actions">{actions}</div>}

      {error && <div className="parking-banner error" role="alert">{error}</div>}

      <div className="voucher-baseline-form-layout">
        <Form
          onSubmit={(e) => {
            e.preventDefault()
            if (editable) requestSave()
          }}
        >
          <fieldset disabled={!editable} className="voucher-bill-fields">
            <section className="panel parking-detail-panel voucher-baseline-section">
              <Heading><span className="voucher-step">1</span>Thông tin hoá đơn</Heading>
              <p className="parking-chart-note">Nhập thông tin hoá đơn để tạo voucher</p>
              <div className="parking-form-grid">
                <div
                  className="voucher-ref-field"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
                      event.preventDefault()
                      commitReference()
                    }
                  }}
                >
                  <Field label="Mã hoá đơn" required>
                    <Input
                      autoFocus={!original}
                      disabled={!!original}
                      maxLength={VOUCHER_SOURCE_LIMIT.reference}
                      placeholder="VD: HD-000123"
                      value={draft.reference}
                      onBlur={commitReference}
                      onChange={(e) => change({ reference: e.target.value })}
                    />
                  </Field>
                  {duplicateSource ? (
                    <p role="alert" className="voucher-inline-error">
                      Hoá đơn {duplicateSource.reference} đã có voucher tại gian hàng này.{" "}
                      <button type="button" className="voucher-inline-link" onClick={() => openExistingSource(duplicateSource)}>
                        Mở hoá đơn để cập nhật
                      </button>
                    </p>
                  ) : (
                    <span className="field-hint">Mã hoá đơn từ hệ thống bán hàng (POS)</span>
                  )}
                </div>

                <Field label="Gian hàng" required>
                  <VoucherMerchantCombobox
                    disabled={!!original}
                    value={draft.merchant}
                    options={merchants}
                    placeholder="Chọn gian hàng"
                    onChange={(merchantId) => selectMerchant(merchantId)}
                  />
                </Field>

                <Field label="Mẫu voucher">
                  <Select
                    disabled={!draft.merchant || templates.length === 0}
                    value={templateId}
                    options={[
                      { value: "", label: "Chọn mẫu" },
                      ...templates.map((row) => ({
                        value: row.id,
                        label: row.isDefault ? `${row.name} (Mặc định)` : row.name,
                      })),
                    ]}
                    onChange={(e) => {
                      const id = e.target.value
                      setTemplateId(id)
                      const template = templates.find((row) => row.id === id)
                      if (template) setDraft((old) => applyTemplate(old, template))
                    }}
                  />
                </Field>
              </div>

              <DetailAccordion open={billDetailsOpen} onToggle={() => setBillDetailsOpen((prev) => !prev)}>
                <Field label="Tên voucher" required>
                  <Input
                    maxLength={VOUCHER_SOURCE_LIMIT.voucherName}
                    placeholder="VD: Miễn phí gửi xe"
                    value={draft.name}
                    onChange={(e) => change({ name: e.target.value })}
                  />
                </Field>
                <Field label="Ngày giờ thanh toán" required>
                  <Input
                    type="datetime-local"
                    max={localDateTime(vnNow())}
                    value={localDateTime(draft.paid)}
                    onChange={(e) => change({ paid: parseLocalDateTime(e.target.value) })}
                  />
                </Field>
                <Field label="Giá trị hoá đơn">
                  <div className="voucher-suffix-input">
                    <Input
                      type="number"
                      min={0}
                      max={VOUCHER_SOURCE_LIMIT.billAmount}
                      step={1}
                      placeholder="0"
                      value={draft.bill ?? ""}
                      onChange={(e) => change({ bill: e.target.value === "" ? null : Number(e.target.value) })}
                    />
                    <span>₫</span>
                  </div>
                </Field>
                <Field label="Trạng thái hoá đơn" required>
                  <Select
                    value={draft.active ? "active" : "inactive"}
                    options={[
                      { value: "active", label: "Hoạt động" },
                      { value: "inactive", label: "Không hoạt động" },
                    ]}
                    onChange={(e) => change({ active: e.target.value === "active" })}
                  />
                </Field>
              </DetailAccordion>
            </section>

            <section className="panel parking-detail-panel voucher-baseline-section">
              <Heading><span className="voucher-step">2</span>Cấu hình voucher</Heading>
              <p className="parking-chart-note">Chọn số lượng và phân loại cần phát hành</p>
              <div className="parking-form-grid">
                <div className="voucher-ref-field">
                  <Field label="Số lượng voucher phát hành" required>
                    <div className="voucher-quantity">
                      <Button
                        aria-label="Giảm Số lượng voucher phát hành"
                        disabled={draft.quota <= 1}
                        onClick={() => change({ quota: Math.max(1, (draft.quota || 1) - 1) })}
                      >
                        <Minus size={14} />
                      </Button>
                      <Input
                        type="number"
                        aria-label="Số lượng voucher phát hành"
                        min={1}
                        max={999}
                        step={1}
                        value={draft.quota || ""}
                        onChange={(e) => change({ quota: e.target.value === "" ? 0 : Number(e.target.value) })}
                      />
                      <Button
                        aria-label="Tăng Số lượng voucher phát hành"
                        disabled={draft.quota >= 999}
                        onClick={() => change({ quota: Math.min(999, (draft.quota || 0) + 1) })}
                      >
                        <Plus size={14} />
                      </Button>
                    </div>
                  </Field>
                  {original && quotaValid && cancelCount > 0 ? (
                    <span className="voucher-inline-error">Tối đa {cancelCount} voucher chưa sử dụng sẽ bị hủy</span>
                  ) : original && quotaValid && createCount > 0 ? (
                    <span className="voucher-inline-attention">+{createCount} voucher sẽ được tạo thêm</span>
                  ) : null}
                </div>

                <VoucherBenefitFields
                  value={draft}
                  change={change}
                  locked={lockedType}
                  part="type"
                  onTypeChange={(nextKind) => {
                    const now = Math.floor(vnNow())
                    change({
                      kind: nextKind,
                      amount: null,
                      hours: null,
                      minutes: null,
                      windowStart: nextKind === "TIME_WINDOW" ? localDateTime(now) : "",
                      windowEnd: nextKind === "TIME_WINDOW" ? `${dayAt(now)}T23:59` : "",
                    })
                  }}
                />
              </div>

              <div className="voucher-full-field">
                <VoucherSites
                  sites={sites}
                  value={draft.sites}
                  disabled={!editable}
                  placeholder={draft.merchant ? "Chọn bãi xe áp dụng" : "Chọn gian hàng để gợi ý bãi xe áp dụng"}
                  change={(value) => change({ sites: value })}
                />
              </div>

              <DetailAccordion open={issueDetailsOpen} onToggle={() => setIssueDetailsOpen((prev) => !prev)}>
                <VoucherBenefitFields value={draft} change={change} part="benefit" />
                <Field label="Hiệu lực từ" required>
                  <Input
                    type="datetime-local"
                    value={localDateTime(draft.from)}
                    onChange={(e) => change({ from: parseLocalDateTime(e.target.value) })}
                  />
                </Field>
                <Field label="Hiệu lực đến" required>
                  <Input
                    type="datetime-local"
                    value={localDateTime(draft.until)}
                    onChange={(e) => change({ until: parseLocalDateTime(e.target.value) })}
                  />
                </Field>
                <VoucherBenefitFields value={draft} change={change} part="usage" />
              </DetailAccordion>
            </section>
          </fieldset>
        </Form>

        <aside className="voucher-baseline-preview" aria-label="Chế độ xem trước">
          <VoucherPreviewTicket source={draft} previewCode={unused[0]?.value} />
          <div className="parking-banner warning voucher-notes-banner">
            <TriangleAlert size={16} />
            <div>
              <strong>Lưu ý</strong>
              <ul>
                <li>Các trường có dấu * là bắt buộc</li>
                <li>Mỗi mã hoá đơn chỉ được tạo voucher 1 lần</li>
                <li>Vui lòng kiểm tra kỹ thông tin trước khi phát hành</li>
              </ul>
            </div>
          </div>
        </aside>
      </div>

      <section className="panel parking-detail-panel voucher-baseline-section">
        <Heading><span className="voucher-step">3</span>Lịch sử phát hành</Heading>
        <p className="parking-chart-note">Số lượng và voucher đã tạo</p>
        {pageCodes.length > 0 || pendingRenderCount > 0 ? (
          <ul className="voucher-ticket-grid">
            {pageCodes.map((code, index) => (
              <VoucherCodeTicket
                key={code.id}
                code={code}
                index={(currentPage - 1) * 24 + index + 1}
                state={state}
                canCancel={editable}
                notify={notify}
                onCancel={() => setCancelTarget(code)}
              />
            ))}
            {Array.from({ length: pendingRenderCount }, (_, i) => (
              <VoucherPendingTicket key={`pending/${i}`} index={codes.length + pendingBefore + i + 1} />
            ))}
          </ul>
        ) : (
          <div className="parking-empty">Nhập số lượng voucher phát hành để xem trước voucher</div>
        )}
        {totalTicketCount > 24 && <ParkingPagination count={totalTicketCount} page={currentPage} size={24} change={setPage} />}
      </section>

      {confirm && summary && (
        <Overlay
          title={
            summary.toCancel > 0
              ? "Xác nhận hủy voucher chưa sử dụng"
              : summary.toCreate === 0 && summary.existingCount > 0
                ? "Xác nhận cập nhật cấu hình voucher"
                : summary.existingCount > 0
                  ? "Xác nhận tạo voucher vừa thêm"
                  : "Xác nhận tạo tất cả voucher"
          }
          onClose={() => setConfirm(false)}
          footer={
            <>
              <Button onClick={() => setConfirm(false)}>Hủy</Button>
              <Button
                variant="primary"
                className={summary.toCancel > 0 || summary.deactivating ? "voucher-btn-destructive" : undefined}
                onClick={() => {
                  let savedId = original?.id
                  if (
                    commit((latest) => {
                      const next = saveBill(latest, draft, access, actor)
                      savedId = next.sources.find(
                        (row) => row.merchant === draft.merchant && row.reference === draft.reference.trim(),
                      )?.id
                      return next
                    })
                  ) {
                    setConfirm(false)
                    onDirty(false)
                    notify(buildVoucherIssueResultMessage(summary))
                    if (!original && savedId) openBill(savedId)
                  }
                }}
              >
                <Check size={15} />
                {summary.toCancel > 0
                  ? `Xác nhận hủy ${summary.toCancel} voucher`
                  : summary.toCreate === 0 && summary.existingCount > 0
                    ? "Xác nhận cập nhật cấu hình"
                    : `Xác nhận tạo ${summary.existingCount > 0 ? summary.toCreate : summary.targetQuantity} voucher`}
              </Button>
            </>
          }
        >
          <dl className="parking-detail-grid">
            <div><dt>Bill ID/mã nguồn</dt><dd>{summary.reference || "—"}</dd></div>
            <div><dt>Số voucher đã có</dt><dd>{summary.existingCount}</dd></div>
            {summary.toCreate > 0 && <div><dt>Số voucher tạo thêm</dt><dd>{summary.toCreate}</dd></div>}
            {summary.toCancel > 0 && <div><dt>Số voucher hủy bớt (tối đa)</dt><dd>{summary.toCancel}</dd></div>}
            {summary.updatedNewCount > 0 && <div><dt>Số voucher cập nhật quyền lợi mới</dt><dd>{summary.updatedNewCount}</dd></div>}
            {summary.keptCount > 0 && <div><dt>Số voucher giữ nguyên (đã áp dụng/đã dùng)</dt><dd>{summary.keptCount}</dd></div>}
            <div><dt>Tổng sau khi lưu</dt><dd>{summary.targetQuantity}</dd></div>
            <div><dt>Loại voucher</dt><dd>{summary.voucherTypeLabel}</dd></div>
            <div><dt>Giá trị ưu đãi</dt><dd>{summary.benefitText || "—"}</dd></div>
          </dl>
          <div className="parking-banner warning">
            <TriangleAlert size={16} />
            <div>
              {summary.toCancel > 0
                ? `Chỉ hủy tối đa ${summary.toCancel} voucher chưa sử dụng (mới nhất trước). Nếu không đủ voucher chưa sử dụng để hủy, hệ thống sẽ báo lỗi và không lưu.`
                : "Voucher đã áp dụng/đã sử dụng luôn giữ nguyên, không bị ảnh hưởng bởi lần lưu này."}
              {summary.deactivating && (
                <p className="voucher-inline-error">
                  Trạng thái Không hoạt động: mọi voucher chưa sử dụng của hoá đơn sẽ bị hủy ngay khi lưu.
                </p>
              )}
            </div>
          </div>
        </Overlay>
      )}

      {cancelTarget && (
        <ReasonDialog
          title="Hủy voucher hoá đơn"
          description={`Voucher của hoá đơn ${original?.reference ?? cancelTarget.value} sẽ bị hủy và không thể hoàn tác.`}
          action="Xác nhận hủy"
          close={() => setCancelTarget(null)}
          submit={(reason) => {
            if (commit((latest) => cancelCode(latest, cancelTarget, reason, access, actor))) {
              const codeStr = cancelTarget.value
              setCancelTarget(null)
              notify(`Đã hủy voucher ${codeStr}`)
            }
          }}
        />
      )}

      {pendingOpenSource && (
        <Overlay
          title="Bỏ thay đổi chưa lưu?"
          onClose={() => setPendingOpenSource(null)}
          footer={
            <>
              <Button onClick={() => setPendingOpenSource(null)}>Tiếp tục chỉnh sửa</Button>
              <Button
                variant="primary"
                onClick={() => {
                  const target = pendingOpenSource
                  setPendingOpenSource(null)
                  onDirty(false)
                  openBill(target.id)
                }}
              >
                Mở hoá đơn để cập nhật
              </Button>
            </>
          }
        >
          Hoá đơn {pendingOpenSource.reference} đã có voucher tại gian hàng này. Các thay đổi chưa lưu sẽ mất.
        </Overlay>
      )}

      {(discard || undo) && (
        <Overlay
          title={undo ? "Hoàn tác các thay đổi?" : "Bỏ thay đổi chưa lưu?"}
          onClose={() => {
            setDiscard(false)
            setUndo(false)
          }}
          footer={
            <>
              <Button
                onClick={() => {
                  setDiscard(false)
                  setUndo(false)
                }}
              >
                Tiếp tục chỉnh sửa
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  onDirty(false)
                  if (undo) {
                    setDraft(initial)
                    setTemplateId("")
                    setError("")
                    setUndo(false)
                  } else {
                    close()
                  }
                }}
              >
                {undo ? "Hoàn tác" : "Bỏ thay đổi"}
              </Button>
            </>
          }
        >
          Các thay đổi chưa lưu sẽ mất.
        </Overlay>
      )}

      {printOpen && original && (
        <Overlay
          wide
          title="In voucher"
          subtitle={`${unused.length} voucher chưa sử dụng · Bill ID ${original.reference}`}
          onClose={() => setPrintOpen(false)}
          footer={
            <>
              <Button onClick={() => setPrintOpen(false)}>Đóng</Button>
              <Button variant="primary" onClick={() => window.print()}>
                <Printer size={15} />In bản xem trước
              </Button>
            </>
          }
        >
          <div className="voucher-print-sheet voucher-ticket-grid">
            {unused.map((code) => (
              <VoucherTicket key={code.id} source={original} code={code} state={state} notify={notify} />
            ))}
          </div>
        </Overlay>
      )}
    </div>
  )
}
