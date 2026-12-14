import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { ArrowLeft, LayoutTemplate, Pencil, Plus, Star, Store, Trash2 } from "lucide-react"
import { Badge, Button, Field, Form, Heading, Input, Overlay, Select, Textarea } from "./ui"
import { date, normalize } from "./data"
import { allowedSites, dayAt, dayStart, displayTime, timeMinutes, vnNow } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { VPSearchInput } from "./FilterUI"
import {
  VOUCHER_MERCHANT_LIMIT,
  VOUCHER_TEMPLATE_LIMIT,
  benefitText,
  removeTemplate,
  saveMerchant,
  saveTemplate,
  siteNames,
  templateBenefitDefaults,
  usageText,
  voucherKinds,
} from "./voucher-baseline"
import type { Merchant, Template, VoucherBaseline } from "./voucher-baseline"
import type { VoucherCommit } from "./VoucherBillForm"
import {
  VoucherAuditButton,
  VoucherBenefitFields,
  VoucherParkingLotList,
  VoucherSites,
  VoucherTable,
} from "./VoucherUI"

function ValidityExample({ start, duration }: { start: string; duration: number }) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !Number.isFinite(duration)) return null
  const now = Math.floor(vnNow())
  const today = dayAt(now)
  const from = dayStart(today) + timeMinutes(start)
  const to = from + duration * 60
  const dayOffset = Math.floor((dayStart(dayAt(to)) - dayStart(dayAt(from))) / 1440)
  return (
    <p className="field-hint voucher-validity-example">
      Nếu ngày hiện tại là {date(today)}, thời gian hiệu lực áp dụng khi dùng mẫu voucher này: {displayTime(from)} ≤ Thời gian hiệu lực &lt; {displayTime(to)}
      {dayOffset > 0 ? ` (+${dayOffset} ngày)` : ""}
    </p>
  )
}

function TemplateForm({
  original,
  merchant,
  commit,
  close,
  state,
  access,
  actor,
  notify,
  onDirty,
  parentDirty,
}: {
  original?: Template
  merchant: Merchant
  commit: VoucherCommit
  close: () => void
  state: VoucherBaseline
  access: ParkingAccess
  actor: string
  notify: (message: string) => void
  onDirty: (dirty: boolean) => void
  parentDirty: boolean
}) {
  const [initial] = useState<Template>(() =>
    original
      ? { ...original, sites: [...original.sites] }
      : {
          ...templateBenefitDefaults,
          id: "",
          merchant: merchant.id,
          name: "",
          sites: [...merchant.sites],
          start: "00:00",
          duration: 24,
          active: true,
          isDefault: false,
          updated: vnNow(),
        },
  )
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState("")
  const [discard, setDiscard] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)

  useEffect(() => {
    onDirty(dirty || parentDirty)
    return () => onDirty(parentDirty)
  }, [dirty, parentDirty, onDirty])

  const submit = () => {
    try {
      saveTemplate(state, draft, access, vnNow(), actor)
      if (commit((latest) => saveTemplate(latest, draft, access, vnNow(), actor))) {
        notify(original ? `Đã lưu mẫu voucher ${draft.name.trim()}` : `Đã thêm mẫu voucher ${draft.name.trim()}`)
        close()
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kiểm tra mẫu voucher")
    }
  }

  const subtitle = original
    ? `Tạo lúc ${displayTime(original.created ?? original.updated)} · Cập nhật lần cuối lúc ${displayTime(original.updated)}`
    : undefined

  return (
    <>
      <Overlay
        wide
        title={original ? "Sửa mẫu voucher" : "Thêm mẫu voucher"}
        subtitle={subtitle}
        onClose={() => (dirty ? setDiscard(true) : close())}
        footer={
          <div className="voucher-modal-footer-split">
            <div>
              {original && (
                <VoucherAuditButton
                  audits={state.audits}
                  entityType="VOUCHER_TEMPLATE"
                  entityId={original.id}
                  subtitle={original.name}
                />
              )}
            </div>
            <div className="parking-inline">
              <Button onClick={() => (dirty ? setDiscard(true) : close())}>Hủy</Button>
              <Button variant="primary" disabled={!!original && !dirty} onClick={submit}>
                {original ? "Lưu" : "Tạo mới"}
              </Button>
            </div>
          </div>
        }
      >
        {error && <div className="parking-banner error" role="alert">{error}</div>}
        <Form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div className="parking-form-grid">
            <Field label="Tên voucher" required>
              <Input
                autoFocus
                maxLength={VOUCHER_TEMPLATE_LIMIT.name}
                placeholder="VD: Miễn phí gửi xe"
                value={draft.name}
                onChange={(e) => {
                  setDraft({ ...draft, name: e.target.value })
                  setError("")
                }}
              />
            </Field>
            <VoucherBenefitFields
              value={draft}
              template
              onTypeChange={(nextKind) => {
                setDraft({
                  ...draft,
                  kind: nextKind,
                  amount: null,
                  hours: null,
                  minutes: 0,
                  windowStart: "",
                  windowEnd: "",
                })
                setError("")
              }}
              change={(patch) => {
                setDraft({ ...draft, ...patch })
                setError("")
              }}
            />
          </div>

          <div className="voucher-full-field">
            <VoucherSites
              sites={allowedSites(access)}
              value={draft.sites}
              placeholder="Chọn bãi xe áp dụng"
              change={(sites) => {
                setDraft({ ...draft, sites })
                setError("")
              }}
            />
          </div>

          <div className="parking-form-grid voucher-template-validity-row">
            <Field label="Giờ bắt đầu hiệu lực" required>
              <Input
                type="time"
                value={draft.start}
                onChange={(e) => setDraft({ ...draft, start: e.target.value })}
              />
            </Field>
            <Field label="Khoảng thời gian kết thúc hiệu lực" required>
              <div className="voucher-suffix-input">
                <Input
                  type="number"
                  min={0}
                  max={VOUCHER_TEMPLATE_LIMIT.durationValidTime}
                  step={1}
                  placeholder="VD: 24"
                  value={draft.duration}
                  onChange={(e) => setDraft({ ...draft, duration: e.target.value === "" ? 0 : Number(e.target.value) })}
                />
                <span>giờ</span>
              </div>
            </Field>
          </div>
          <ValidityExample start={draft.start} duration={draft.duration} />

          <div className="parking-form-grid voucher-template-status-row">
            <Field label="Trạng thái" required>
              <Select
                value={draft.active ? "active" : "inactive"}
                options={[
                  { value: "active", label: "Hoạt động" },
                  { value: "inactive", label: "Không hoạt động" },
                ]}
                onChange={(e) => setDraft({ ...draft, active: e.target.value === "active" })}
              />
            </Field>
            <div className="field">
              <span className="field-label">Thiết lập mặc định</span>
              <div className="voucher-switch-row">
                <button
                  type="button"
                  role="switch"
                  className="voucher-status-switch"
                  aria-checked={draft.isDefault}
                  aria-label="Thiết lập mặc định"
                  onClick={() => setDraft({ ...draft, isDefault: !draft.isDefault })}
                >
                  <span />
                </button>
                <span>{draft.isDefault ? "Mặc định" : "Không mặc định"}</span>
              </div>
            </div>
          </div>
        </Form>
      </Overlay>

      {discard && (
        <Overlay
          title="Bỏ thay đổi mẫu voucher?"
          onClose={() => setDiscard(false)}
          footer={
            <>
              <Button onClick={() => setDiscard(false)}>Tiếp tục chỉnh sửa</Button>
              <Button variant="primary" onClick={close}>Bỏ thay đổi</Button>
            </>
          }
        >
          Các thay đổi chưa lưu sẽ mất.
        </Overlay>
      )}
    </>
  )
}

export default function VoucherMerchantForm({
  original,
  state,
  access,
  actor,
  commit,
  close,
  openMerchant,
  notify,
  onDirty,
  headerActions,
  headerBack,
  headerMeta,
}: {
  original?: Merchant
  state: VoucherBaseline
  access: ParkingAccess
  actor: string
  commit: VoucherCommit
  close: () => void
  openMerchant?: (id: string) => void
  notify: (message: string) => void
  onDirty: (dirty: boolean) => void
  headerActions?: (actions: ReactNode) => ReactNode
  headerBack?: (back: ReactNode) => ReactNode
  headerMeta?: (meta: ReactNode) => ReactNode
}) {
  const [initial] = useState<Merchant>(() =>
    original
      ? { ...original, sites: [...original.sites] }
      : { id: "", code: "", name: "", sites: [], active: true, description: "", created: vnNow(), updated: vnNow() },
  )
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState("")
  const [discard, setDiscard] = useState(false)
  const [template, setTemplate] = useState<Template | null | undefined>(undefined)
  const [remove, setRemove] = useState<Template | null>(null)
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState("")
  const [tableParams, setTableParams] = useState(new URLSearchParams())

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const editable = ["admin", "manager"].includes(access.role)
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  const latestMerchant = state.merchants.find((row) => row.id === original?.id)
  const templates = state.templates
    .filter(
      (row) =>
        row.merchant === original?.id &&
        (!query || normalize(row.name).includes(normalize(query))) &&
        (!kind || row.kind === kind),
    )
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))

  const submit = () => {
    try {
      saveMerchant(state, draft, access, actor)
      setError("")
      let savedId = original?.id
      if (
        commit((latest) => {
          const next = saveMerchant(latest, draft, access, actor)
          savedId = next.merchants.find((m) => m.code.toUpperCase() === draft.code.trim().toUpperCase())?.id
          return next
        })
      ) {
        onDirty(false)
        notify(original ? `Đã lưu gian hàng ${draft.name.trim()}` : `Đã thêm gian hàng ${draft.name.trim()}`)
        if (!original && savedId && openMerchant) openMerchant(savedId)
        else close()
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kiểm tra thông tin gian hàng")
    }
  }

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
      Tạo lúc {displayTime(original.created)} · Cập nhật lần cuối lúc {displayTime(original.updated)}
    </span>
  ) : null

  const actions = (
    <>
      {original && (
        <VoucherAuditButton
          audits={state.audits}
          entityType="VOUCHER_MERCHANT"
          entityId={original.id}
          subtitle={original.name}
        />
      )}
      <Button onClick={() => (dirty ? setDiscard(true) : close())}>
        {editable ? "Hủy" : "Quay lại"}
      </Button>
      {editable && (
        <Button variant="primary" disabled={!!original && !dirty} onClick={submit}>
          {original ? "Lưu" : "Tạo mới"}
        </Button>
      )}
    </>
  )

  return (
    <div className="voucher-baseline-editor">
      {headerBack ? headerBack(backButton) : null}
      {headerMeta && metaLine ? headerMeta(metaLine) : metaLine}
      {headerActions ? headerActions(actions) : <div className="parking-actions voucher-editor-actions">{actions}</div>}
      {error && <div className="parking-banner error" role="alert">{error}</div>}

      <Form
        onSubmit={(e) => {
          e.preventDefault()
          if (editable) submit()
        }}
      >
        <fieldset disabled={!editable} className="panel parking-detail-panel voucher-baseline-section">
          <div className="voucher-section-header">
            <span className="voucher-step" aria-hidden="true"><Store size={16} /></span>
            <div>
              <Heading>Thông tin gian hàng</Heading>
              <p className="parking-chart-note">
                Bãi xe, mã, tên và trạng thái của gian hàng phát voucher. Gian hàng thuộc 1 bãi, không đổi bãi sau khi tạo.
              </p>
            </div>
          </div>

          <div className="voucher-full-field">
            <VoucherSites
              sites={allowedSites(access)}
              value={draft.sites}
              disabled={!editable}
              placeholder="Chọn bãi xe áp dụng"
              change={(sites) => setDraft({ ...draft, sites })}
            />
          </div>

          <div className="parking-form-grid">
            <Field label="Mã gian hàng" required>
              <Input
                maxLength={VOUCHER_MERCHANT_LIMIT.code}
                disabled={!!original}
                placeholder="VD: GH-004"
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })}
              />
            </Field>
            <Field label="Tên gian hàng" required>
              <Input
                maxLength={VOUCHER_MERCHANT_LIMIT.name}
                placeholder="VD: Nhà hàng Hoa Sen"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <div className="voucher-status-col">
              <Field label="Trạng thái gian hàng" required>
                <Select
                  value={draft.active ? "active" : "inactive"}
                  options={[
                    { value: "active", label: "Hoạt động" },
                    { value: "inactive", label: "Không hoạt động" },
                  ]}
                  onChange={(e) => setDraft({ ...draft, active: e.target.value === "active" })}
                />
              </Field>
              {original?.active && !draft.active && (
                <p className="voucher-inline-attention">
                  Lưu ở trạng thái Không hoạt động sẽ hủy mọi mã voucher chưa dùng của gian hàng, không khôi phục được. Gian hàng không hoạt động không tạo / sửa được mẫu và voucher hoá đơn.
                </p>
              )}
            </div>
            <Field label="Ghi chú">
              <Textarea
                maxLength={VOUCHER_MERCHANT_LIMIT.description}
                placeholder="Ghi chú thêm về gian hàng (nếu có)"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </Field>
          </div>
        </fieldset>
      </Form>

      {original && (
        <section className="panel parking-detail-panel voucher-baseline-template-section">
          <div className="voucher-section-header">
            <span className="voucher-step" aria-hidden="true"><LayoutTemplate size={16} /></span>
            <div>
              <Heading>Danh sách mẫu voucher</Heading>
              <p className="parking-chart-note">
                Mẫu điền sẵn quyền lợi và hiệu lực khi tạo voucher hoá đơn của gian hàng. Mẫu mặc định được áp dụng ngay khi chọn gian hàng.
              </p>
            </div>
          </div>

          <div className="parking-toolbar voucher-template-toolbar">
            <div className="parking-inline">
              <VPSearchInput
                value={query}
                maxLength={64}
                placeholder="Tìm kiếm tên voucher"
                onSearch={(value) => {
                  setQuery(value)
                  setTableParams(new URLSearchParams())
                }}
              />
              <Select
                aria-label="Loại voucher"
                value={kind}
                options={[
                  { value: "", label: "Tất cả loại voucher" },
                  ...Object.entries(voucherKinds).map(([value, label]) => ({ value, label })),
                ]}
                onChange={(e) => {
                  setKind(e.target.value)
                  setTableParams(new URLSearchParams())
                }}
              />
            </div>
            {editable && (
              <Button
                disabled={!latestMerchant?.active}
                title={!latestMerchant?.active ? "Gian hàng đang không hoạt động" : undefined}
                onClick={() => setTemplate(null)}
              >
                <Plus size={15} />Thêm mẫu voucher
              </Button>
            )}
          </div>

          <VoucherTable
            rows={templates}
            rowKey={(row) => row.id}
            tableKey={`templates/${original.id}`}
            controls={false}
            params={tableParams}
            update={(patch) =>
              setTableParams((old) => {
                const next = new URLSearchParams(old)
                Object.entries(patch).forEach(([key, value]) => (value == null ? next.delete(key) : next.set(key, value)))
                return next
              })
            }
            data={(row) => ({
              "Tên voucher": row.name,
              "Loại voucher": voucherKinds[row.kind],
              "Chế độ sử dụng": usageText(row.kind),
              "Quyền ưu đãi": benefitText(row, { timeOfDay: true }),
              "Bãi xe áp dụng": siteNames(row.sites),
              "Hiệu lực": `Từ ${row.start}, trong ${row.duration} giờ`,
              "Trạng thái": row.active ? "Hoạt động" : "Không hoạt động",
              "Mặc định": row.isDefault ? "Mặc định" : "—",
              "Cập nhật cuối": new Date(row.updated * 60000),
              "Thao tác": "",
            })}
            renderCell={(row, column) => {
              if (column === "Bãi xe áp dụng") return <VoucherParkingLotList siteIds={row.sites} />
              if (column === "Trạng thái") return <Badge tone={row.active ? "green" : "neutral"}>{row.active ? "Hoạt động" : "Không hoạt động"}</Badge>
              if (column === "Mặc định") return row.isDefault ? <Badge tone="blue">Mặc định</Badge> : "—"
              if (column === "Thao tác" && editable) {
                const defaultDisabledReason = !latestMerchant?.active
                  ? "Gian hàng đang không hoạt động"
                  : row.isDefault
                    ? "Mẫu đang là mặc định"
                    : !row.active
                      ? "Mẫu không hoạt động không đặt làm mặc định được"
                      : undefined
                return (
                  <div className="voucher-row-actions">
                    <Button
                      variant="ghost"
                      className="voucher-icon-btn"
                      disabled={!latestMerchant?.active}
                      aria-label="Sửa mẫu voucher"
                      title={!latestMerchant?.active ? "Gian hàng đang không hoạt động" : "Sửa mẫu voucher"}
                      onClick={() => setTemplate(row)}
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      className="voucher-icon-btn"
                      disabled={Boolean(defaultDisabledReason)}
                      aria-label="Đặt làm mặc định"
                      title={defaultDisabledReason ?? "Đặt làm mặc định"}
                      onClick={() => {
                        if (commit((latest) => saveTemplate(latest, { ...row, isDefault: true }, access, vnNow(), actor))) {
                          notify(`Đã đặt mẫu ${row.name} làm mặc định`)
                        }
                      }}
                    >
                      <Star size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      className="voucher-icon-btn voucher-icon-danger"
                      aria-label="Xoá mẫu voucher"
                      title="Xoá mẫu voucher"
                      onClick={() => setRemove(row)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                )
              }
            }}
            empty={query || kind ? "Không tìm thấy mẫu voucher phù hợp" : "Gian hàng chưa có mẫu voucher nào"}
          />
        </section>
      )}

      {template !== undefined && latestMerchant && (
        <TemplateForm
          key={template?.id ?? "new"}
          original={template ?? undefined}
          merchant={latestMerchant}
          state={state}
          access={access}
          actor={actor}
          notify={notify}
          commit={commit}
          close={() => setTemplate(undefined)}
          onDirty={onDirty}
          parentDirty={dirty}
        />
      )}

      {remove && (
        <Overlay
          title={`Xoá mẫu voucher ${remove.name}?`}
          onClose={() => setRemove(null)}
          footer={
            <>
              <Button onClick={() => setRemove(null)}>Hủy</Button>
              <Button
                variant="primary"
                className="voucher-btn-destructive"
                onClick={() => {
                  if (commit((latest) => removeTemplate(latest, remove, access, vnNow(), actor))) {
                    const name = remove.name
                    setRemove(null)
                    notify(`Đã xoá mẫu voucher ${name}`)
                  }
                }}
              >
                Xóa
              </Button>
            </>
          }
        >
          {remove.isDefault
            ? "Đây là mẫu mặc định của gian hàng — voucher hoá đơn mới sẽ không còn được điền sẵn theo mẫu này. Thao tác này không thể hoàn tác."
            : "Mẫu voucher sẽ bị xoá khỏi gian hàng. Thao tác này không thể hoàn tác."}
        </Overlay>
      )}

      {discard && (
        <Overlay
          title="Bỏ thay đổi chưa lưu?"
          onClose={() => setDiscard(false)}
          footer={
            <>
              <Button onClick={() => setDiscard(false)}>Tiếp tục chỉnh sửa</Button>
              <Button
                variant="primary"
                onClick={() => {
                  onDirty(false)
                  close()
                }}
              >
                Bỏ thay đổi
              </Button>
            </>
          }
        >
          Các thay đổi chưa lưu sẽ mất.
        </Overlay>
      )}
    </div>
  )
}
