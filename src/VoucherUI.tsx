import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import QRCode from "react-qr-code"
import { ArrowRight, CalendarDays, Copy, QrCode, SlidersHorizontal } from "lucide-react"
import { date, estates, fmt } from "./data"
import { Badge, Button, Field, Input, Select } from "./ui"
import CardLookupMultiFilter from "./CardLookupMultiFilter"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import { allowedSites, displayTime, vnToday } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { ParkingPagination, ParkingTable, pageNumber, pageSize } from "./parking-ui"
import type { ExportRow, UpdateParams } from "./parking-ui"
import { formatCell } from "./revenue-tables"
import { benefitText, codeLabel, readVoucherScope, usageText, voucherFilterKeys, voucherKinds } from "./voucher-baseline"
import type { Benefit, BillVoucher, IssuedVoucher, VoucherBaseline, VoucherScope } from "./voucher-baseline"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPChipSingleSelect,
  VPFilterSheet,
  VPQuickRangeTabs,
  VPSearchInput,
  VPToolbar,
  matchStandardPreset,
  standardPeriodPresets,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"

const codeStatusLabels: Record<string, string> = {
  NEW: "Còn hiệu lực",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn",
}
const activeStatusLabels: Record<string, string> = {
  active: "Hoạt động",
  inactive: "Không hoạt động",
}
const applicationLabels: Record<string, string> = {
  APPLIED: "Đang sử dụng",
  USED: "Đã sử dụng",
  REJECTED: "Bị từ chối",
}

export function VoucherDateRange({ label, from, to, change, required = false }: { label: string; from: string; to: string; change: (from: string, to: string) => void; required?: boolean }) {
  return <Field label={label} required={required}><div className="date-range"><CalendarDays size={15} />
    <Input type="date" aria-label={`${label} · Từ ngày`} value={from} onChange={(e) => change(e.target.value, to)} />
    <span className="date-arrow"><ArrowRight size={14} /></span><Input type="date" aria-label={`${label} · Đến ngày`} value={to} onChange={(e) => change(from, e.target.value)} />
  </div></Field>
}
export function VoucherFilters({
  state,
  page,
  access,
  params,
  update,
  defaultOpen = false,
}: {
  state: VoucherBaseline
  page: string
  access: ParkingAccess
  params: URLSearchParams
  update: UpdateParams
  defaultOpen?: boolean
}) {
  const initial = readVoucherScope(params, page), signature = JSON.stringify(initial)
  const [open, setOpen] = useState(defaultOpen)
  const [form, setForm] = useState<VoucherScope>(initial)
  useEffect(() => setForm(JSON.parse(signature)), [signature])
  const change = (patch: Partial<VoucherScope>) => setForm((old) => ({ ...old, ...patch }))
  const sites = allowedSites(access), report = page === "report", merchants = page === "units", history = page === "history"
  const companies = estates.filter((item) => sites.some((site) => site.estate === item.id))
  const effectiveEstate = access.estate || form.estate
  const scopedSites = effectiveEstate ? sites.filter((site) => site.estate === effectiveEstate) : sites
  const options = (map: Record<string, string>) => Object.entries(map).map(([value, label]) => ({ value, label }))
  const merchantOptions = state.merchants.filter((row) => row.sites.some((site) => scopedSites.some((allowed) => allowed.id === site)) && (!form.site || row.sites.includes(form.site))).map((row) => ({ value: row.id, label: row.name }))
  const error = form.from && form.to && form.from > form.to || form.validFrom && form.validTo && form.validFrom > form.validTo
    ? "Ngày kết thúc phải từ ngày bắt đầu trở đi" : report && (!form.from || !form.to) ? "Vui lòng chọn đủ từ ngày và đến ngày" : ""
  const apply = (next = form) => {
    const nextErr = next.from && next.to && next.from > next.to || next.validFrom && next.validTo && next.validFrom > next.validTo
      ? "Ngày kết thúc phải từ ngày bắt đầu trở đi" : report && (!next.from || !next.to) ? "Vui lòng chọn đủ từ ngày và đến ngày" : ""
    if (nextErr) return
    update({
      vbEstate: next.estate || null,
      vbSite: next.site || null,
      vbMerchant: next.merchants || null,
      vbType: next.kind || null,
      vbStatus: next.status || null,
      vbApplication: next.application || null,
      vbReference: next.reference || null,
      vbFrom: next.from || null,
      vbTo: next.to || null,
      vbValidFrom: next.validFrom || null,
      vbValidTo: next.validTo || null,
      q: next.query || null,
      sessionId: next.session || null,
      page: null,
    })
  }
  const clearAll = () => {
    const empty = readVoucherScope(new URLSearchParams(), page)
    setForm(empty)
    update({ ...Object.fromEntries(voucherFilterKeys.map((key) => [key, null])), page: null })
  }
  const maxDay = vnToday()
  const presets = standardPeriodPresets(maxDay)

  const chips: VPActiveFilterChip[] = [
    ...(!access.estate && initial.estate
      ? [{ key: "vbEstate", label: `Công ty PnL: ${companies.find((c) => c.id === initial.estate)?.name || initial.estate}` }]
      : []),
    ...(initial.site
      ? [{ key: "vbSite", label: `Bãi xe: ${sites.find((s) => s.id === initial.site)?.label || initial.site}` }]
      : []),
    ...(!merchants && initial.merchants
      ? [{
          key: "vbMerchant",
          label: report ? "Gian hàng" : "Gian hàng / Đơn vị",
          values: initial.merchants.split("|").filter(Boolean).map((id) => state.merchants.find((m) => m.id === id)?.name || id),
        }]
      : []),
    ...(!merchants && initial.kind
      ? [{
          key: "vbType",
          label: "Loại voucher",
          values: initial.kind.split("|").filter(Boolean).map((k) => voucherKinds[k as keyof typeof voucherKinds] || k),
        }]
      : []),
    ...(!report && initial.status
      ? [{
          key: "vbStatus",
          label: history ? "Trạng thái mã" : "Trạng thái",
          values: initial.status.split("|").filter(Boolean).map((s) => (history ? codeStatusLabels[s] : activeStatusLabels[s]) || s),
        }]
      : []),
    ...(history && initial.application
      ? [{
          key: "vbApplication",
          label: "Trạng thái sử dụng",
          values: initial.application.split("|").filter(Boolean).map((a) => applicationLabels[a] || a),
        }]
      : []),
    ...(!merchants && !report && initial.reference
      ? [{ key: "vbReference", label: `Bill ID: ${initial.reference}` }]
      : []),
    ...(!merchants && !report && (initial.from || initial.to)
      ? [{ key: "vbDate", label: `Ngày phát hành: ${initial.from ? date(initial.from) : "…"} – ${initial.to ? date(initial.to) : "…"}` }]
      : []),
    ...(!merchants && !report && (initial.validFrom || initial.validTo)
      ? [{ key: "vbValid", label: `Thời gian hiệu lực: ${initial.validFrom ? date(initial.validFrom) : "…"} – ${initial.validTo ? date(initial.validTo) : "…"}` }]
      : []),
    ...(initial.session
      ? [{ key: "sessionId", label: `ID lượt gửi: ${initial.session}`, editable: false }]
      : []),
  ]

  return (
    <div className="voucher-baseline-filters" aria-label="Bộ lọc Voucher">
      <VPToolbar
        left={
          report ? (
            <>
              <VPQuickRangeTabs
                options={presets}
                value={matchStandardPreset({ start: initial.from, end: initial.to }, maxDay)}
                onChange={(key) => {
                  const found = presets.find((p) => p.key === key)
                  if (found) update({ vbFrom: found.start, vbTo: found.end, page: null })
                }}
              />
              {initial.from && initial.to ? (
                <span className="vp-period-text">
                  {date(initial.from)} – {date(initial.to)}
                </span>
              ) : null}
            </>
          ) : (
            <VPSearchInput
              value={initial.query}
              maxLength={64}
              ariaLabel="Tìm kiếm voucher"
              placeholder={
                merchants
                  ? "Tìm mã hoặc tên gian hàng..."
                  : history
                    ? "Tìm mã voucher, biển số..."
                    : "Tìm bill ID, tên voucher..."
              }
              onSearch={(q) => update({ q: q || null, page: null })}
            />
          )
        }
        right={
          <VPFilterSheet
            open={open}
            onOpenChange={(next) => {
              if (next) setForm(initial)
              setOpen(next)
            }}
            activeCount={chips.length}
            disabled={!!error}
            onReset={() => setForm({ ...readVoucherScope(new URLSearchParams(), page), query: initial.query })}
            onApply={() => apply({ ...form, query: report ? "" : initial.query })}
          >
            {report ? (
              <div className="vp-sheet-period-block">
                <VoucherDateRange
                  label="Khoảng ngày"
                  from={form.from}
                  to={form.to}
                  required
                  change={(from, to) => change({ from, to })}
                />
                <VPQuickRangeTabs
                  options={presets}
                  value={matchStandardPreset({ start: form.from, end: form.to }, maxDay)}
                  onChange={(key) => {
                    const found = presets.find((p) => p.key === key)
                    if (found) change({ from: found.start, to: found.end })
                  }}
                />
              </div>
            ) : null}
            <Field label="Công ty PnL">
              <Select
                value={effectiveEstate}
                disabled={Boolean(access.estate)}
                options={
                  access.estate
                    ? companies.map((row) => ({ value: row.id, label: row.name }))
                    : [{ value: "", label: "Tất cả công ty PnL" }, ...companies.map((row) => ({ value: row.id, label: row.name }))]
                }
                onChange={(e) => change({ estate: e.target.value, site: "", merchants: "" })}
              />
            </Field>
            <Field label="Bãi xe">
              <Select
                value={form.site}
                options={[{ value: "", label: "Tất cả bãi xe" }, ...scopedSites.map((row) => ({ value: row.id, label: row.label }))]}
                onChange={(e) => change({ site: e.target.value, merchants: "" })}
              />
            </Field>
            {!merchants ? (
              <CardLookupMultiFilter
                label={report ? "Gian hàng" : "Gian hàng / Đơn vị"}
                allLabel={`Tất cả ${(report ? "Gian hàng" : "Gian hàng / Đơn vị").toLocaleLowerCase("vi")}`}
                value={form.merchants.split("|").filter(Boolean)}
                options={merchantOptions}
                note="Chọn tối đa 20 gian hàng."
                onChange={(values) => change({ merchants: values.slice(0, 20).join("|") })}
              />
            ) : null}
            {!merchants ? (
              history || report ? (
                <VPChipMultiSelect
                  label="Loại voucher"
                  value={form.kind.split("|").filter(Boolean)}
                  options={options(voucherKinds)}
                  onChange={(values) => change({ kind: values.join("|") })}
                />
              ) : (
                <VPChipSingleSelect
                  label="Loại voucher"
                  value={form.kind}
                  options={options(voucherKinds)}
                  onChange={(kind) => change({ kind })}
                />
              )
            ) : null}
            {!report ? (
              history ? (
                <VPChipMultiSelect
                  label="Trạng thái mã"
                  value={form.status.split("|").filter(Boolean)}
                  options={options(codeStatusLabels)}
                  onChange={(values) => change({ status: values.join("|") })}
                />
              ) : (
                <VPChipSingleSelect
                  label="Trạng thái"
                  value={form.status}
                  options={options(activeStatusLabels)}
                  onChange={(status) => change({ status })}
                />
              )
            ) : null}
            {history ? (
              <VPChipMultiSelect
                label="Trạng thái sử dụng"
                value={form.application.split("|").filter(Boolean)}
                options={options(applicationLabels)}
                onChange={(values) => change({ application: values.join("|") })}
              />
            ) : null}
            {!merchants && !report ? (
              <>
                <Field label="Bill ID">
                  <Input
                    maxLength={100}
                    placeholder="Nhập Bill ID"
                    value={form.reference}
                    onChange={(e) => change({ reference: e.target.value })}
                  />
                </Field>
                <VoucherDateRange
                  label="Ngày phát hành"
                  from={form.from}
                  to={form.to}
                  change={(from, to) => change({ from, to })}
                />
                <VoucherDateRange
                  label="Thời gian hiệu lực"
                  from={form.validFrom}
                  to={form.validTo}
                  change={(validFrom, validTo) => change({ validFrom, validTo })}
                />
              </>
            ) : null}
            {error ? <p className="field-message" role="alert">{error}</p> : null}
          </VPFilterSheet>
        }
      />
      <VPActiveFilters
        keyword={report ? undefined : initial.query}
        chips={chips}
        onEditFilters={() => {
          setForm(initial)
          setOpen(true)
        }}
        onRemove={(key) => {
          if (key === "keyword") update({ q: null, page: null })
          else if (key === "vbEstate") update({ vbEstate: null, vbSite: null, vbMerchant: null, page: null })
          else if (key === "vbSite") update({ vbSite: null, vbMerchant: null, page: null })
          else if (key === "vbDate") update({ vbFrom: null, vbTo: null, page: null })
          else if (key === "vbValid") update({ vbValidFrom: null, vbValidTo: null, page: null })
          else update({ [key]: null, page: null })
        }}
        onClearAll={clearAll}
      />
    </div>
  )
}

export function VoucherTable<T>({ rows, data, rowKey, renderCell, params, update, tableKey, required, columns, controls = true, empty = "Không tìm thấy dữ liệu phù hợp" }: {
  rows: T[]; data: (row: T) => ExportRow; rowKey: (row: T) => string; renderCell?: (row: T, key: string) => ReactNode | undefined
  params: URLSearchParams; update: UpdateParams; tableKey: string; required?: string; columns?: string[]; controls?: boolean; empty?: string
}) {
  const entries = rows.map((row) => ({ row, data: data(row) }))
  const keys = columns ?? (entries.length ? Object.keys(entries[0].data) : [])
  const [legacyHidden] = useState(() => readColumnSelection(`voucher-columns/${tableKey}`) ?? [])
  const [selection, setSelection] = useState(() => readColumnSelection(`voucher-column-selection/${tableKey}`))
  const visible = (selection ?? keys.filter((key) => !legacyHidden.includes(key))).filter((key) => keys.includes(key))
  if (required && keys.includes(required) && !visible.includes(required)) visible.unshift(required)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const sort = params.get("vbSort"), desc = params.get("vbDir") !== "asc"
  const size = pageSize(params.get("size")), page = pageNumber(params.get("page"), entries.length, size)
  const sorted = [...entries].sort((a, b) => {
    if (!sort || !(sort in a.data)) return 0
    const left = a.data[sort], right = b.data[sort]
    const compare = typeof left === "number" && typeof right === "number" ? left - right : left instanceof Date && right instanceof Date ? left.getTime() - right.getTime() : String(left ?? "").localeCompare(String(right ?? ""), "vi")
    return compare * (desc ? -1 : 1)
  })
  const saveColumns = (value: string[]) => {
    setSelection(value); setColumnsOpen(false)
    try { localStorage.setItem(`voucher-column-selection/${tableKey}`, JSON.stringify(value)) } catch { /* Optional view preference. */ }
  }
  return <>
    {controls && <div className="op-table-toolbar lookup-table-toolbar"><div className="lookup-result-summary"><span className="count-text" aria-live="polite"><strong>{fmt(rows.length)}</strong> kết quả</span></div>
      <Button onClick={() => setColumnsOpen(true)}><SlidersHorizontal size={15} />Tùy chỉnh cột</Button></div>}
    <ParkingTable rows={sorted.slice((page - 1) * size, page * size)} rowKey={(entry) => rowKey(entry.row)} empty={empty}
      columns={[{ label: "STT", cell: (entry) => sorted.indexOf(entry) + 1, numeric: true }, ...visible.map((key) => ({ label: key,
        numeric: typeof entries[0]?.data[key] === "number", cell: (entry: typeof entries[number]) => renderCell?.(entry.row, key) ?? <span className="revenue-cell" title={formatCell(entry.data[key])}>{formatCell(entry.data[key])}</span>,
        ...(key === "Thao tác" || !controls ? {} : { sort: { direction: sort === key ? desc ? "descending" as const : "ascending" as const : undefined,
          change: () => update({ vbSort: key, vbDir: sort === key && desc ? "asc" : "desc", page: null }) } }),
      }))]} />
    <ParkingPagination count={rows.length} page={page} size={size} change={(value) => update({ page: String(value) })} changeSize={(value) => update({ size: String(value), page: null })} />
    {columnsOpen && <ColumnSettingsDrawer columns={Object.fromEntries(keys.map((key) => [key, key]))} selected={visible} defaults={keys} required={required}
      onClose={() => setColumnsOpen(false)} onSave={saveColumns} />}
  </>
}
export function VoucherBenefitFields({ value, change, template = false, locked = false, hideType = false }: { value: Benefit; change: (patch: Partial<Benefit>) => void; template?: boolean; locked?: boolean; hideType?: boolean }) {
  return <>
    {!hideType && <Field label="Loại voucher" required><Select disabled={locked} value={value.kind} options={Object.entries(voucherKinds).map(([value, label]) => ({ value, label }))}
      onChange={(e) => change({ kind: e.target.value as Benefit["kind"], amount: 0, hours: 0, minutes: 0 })} /></Field>}
    {value.kind === "AMOUNT" && <Field label={template ? "Số tiền giảm" : "Số tiền khấu trừ (₫)"} required><Input type="number" min={1} step={1} value={value.amount || ""} onChange={(e) => change({ amount: Number(e.target.value) })} /></Field>}
    {value.kind === "DURATION" && <><Field label="Số giờ miễn" required><Input type="number" min={template ? 1 : 0} step={1} value={value.hours} onChange={(e) => change({ hours: Number(e.target.value) })} /></Field>
      <Field label="Số phút miễn thêm" required><Input type="number" min={0} max={59} step={1} value={value.minutes} onChange={(e) => change({ minutes: Number(e.target.value) })} /></Field></>}
    {value.kind === "TIME_WINDOW" && <><Field label={template ? "Từ giờ" : "Giờ bắt đầu"} required><Input type={template ? "time" : "datetime-local"} value={value.windowStart} onChange={(e) => change({ windowStart: e.target.value })} /></Field>
      <Field label={template ? "Đến giờ" : "Giờ kết thúc"} required><Input type={template ? "time" : "datetime-local"} value={value.windowEnd} onChange={(e) => change({ windowEnd: e.target.value })} /></Field></>}
    <Field label="Chế độ sử dụng"><Input value={usageText(value.kind)} readOnly /></Field>
  </>
}
export function VoucherSites({ sites, value, change, disabled = false }: { sites: ReturnType<typeof allowedSites>; value: string[]; change: (value: string[]) => void; disabled?: boolean }) {
  return <fieldset className="voucher-baseline-sites" disabled={disabled}><legend>Bãi xe áp dụng <span className="required">*</span></legend>
    {sites.map((site) => <label key={site.id}><input type="checkbox" checked={value.includes(site.id)} onChange={(e) => change(e.target.checked ? [...value, site.id] : value.filter((id) => id !== site.id))} />{site.label}</label>)}
  </fieldset>
}
const strip = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
export function VoucherTicket({ source, code, state, pending = false, preview = false, notify, cancel }: { source: BillVoucher; code?: IssuedVoucher; state: VoucherBaseline; pending?: boolean; preview?: boolean; notify: (message: string) => void; cancel?: () => void }) {
  const benefit = preview ? source : code?.benefit ?? source
  return <div className={`voucher-baseline-ticket ${code?.canceled ? "voucher-ticket-canceled" : ""}`}>
    {pending && <Badge>Chờ tạo</Badge>}
    <strong className="voucher-ticket-name">{strip(source.name || "Tên voucher")}</strong>
    {code ? <QRCode value={code.value} size={90} role="img" aria-label={`Mã QR của voucher ${code.value}`} /> : <div className="voucher-qr-placeholder"><QrCode size={50} /><small>Chưa có mã</small></div>}
    <b className="voucher-ticket-code">{code?.value ?? "Chua co ma"}</b><span>MA GIAM GIA GUI XE</span><strong>{strip(voucherKinds[benefit.kind])}</strong>
    <dl><div><dt>Bill ID</dt><dd>{source.reference || "—"}</dd></div><div><dt>Gia tri</dt><dd>{strip(benefitText(benefit))}</dd></div>
      <div><dt>Phat hanh</dt><dd>{displayTime(preview ? source.from : code?.created ?? source.from)}</dd></div><div><dt>Hieu luc</dt><dd>{displayTime(preview ? source.until : code?.until ?? source.until)}</dd></div></dl>
    {code && <div className="voucher-ticket-actions"><Badge tone={code.canceled ? "red" : "blue"}>{codeLabel(state, code)}</Badge>
      <Button variant="ghost" aria-label={`Sao chép mã voucher ${code.value}`} onClick={() => navigator.clipboard.writeText(code.value).then(() => notify("Đã sao chép mã voucher"), () => notify("Không thể sao chép mã voucher"))}><Copy size={14} /></Button>
      {cancel && <Button variant="ghost" onClick={cancel}>Hủy</Button>}</div>}
    {code?.canceled && <small>Hủy lúc {displayTime(code.canceled.at)} bởi {code.canceled.by} · {code.canceled.reason}</small>}
  </div>
}
