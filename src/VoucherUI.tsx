import { useEffect, useId, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import QRCode from "react-qr-code"
import { ArrowRight, CalendarDays, Check, ChevronDown, Copy, Eye, History, QrCode, Search, SlidersHorizontal, X } from "lucide-react"
import { date, estates, fmt, normalize } from "./data"
import { Badge, Button, Field, Input, Overlay, Select } from "./ui"
import CardLookupMultiFilter from "./CardLookupMultiFilter"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import { allowedSites, displayTime, siteById, vnNow, vnToday } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { ParkingPagination, ParkingTable, pageNumber, pageSize } from "./parking-ui"
import type { ExportRow, UpdateParams } from "./parking-ui"
import { formatCell } from "./revenue-tables"
import {
  buildTicketPrintMeta,
  codeBadgeInfo,
  codeUnused,
  localDateTime,
  parseLocalDateTime,
  readVoucherScope,
  stripDiacritics,
  usageText,
  voucherApplicationStatusLabels,
  voucherCodeStatusLabels,
  voucherFilterKeys,
  voucherKinds,
} from "./voucher-baseline"
import type {
  Benefit,
  BillVoucher,
  IssuedVoucher,
  VoucherAuditAction,
  VoucherAuditEntityType,
  VoucherAuditEntry,
  VoucherBaseline,
  VoucherScope,
  VoucherUse,
} from "./voucher-baseline"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPFilterSheet,
  VPQuickRangeTabs,
  VPSearchInput,
  VPToolbar,
  matchStandardPreset,
  standardPeriodPresets,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"

const activeStatusLabels: Record<string, string> = {
  active: "Hoạt động",
  inactive: "Không hoạt động",
}

const auditActionLabels: Record<VoucherAuditAction, { label: string; tone: "green" | "blue" | "amber" | "red" }> = {
  CREATE: { label: "Tạo mới", tone: "green" },
  UPDATE: { label: "Cập nhật", tone: "blue" },
  ACTIVE: { label: "Kích hoạt", tone: "green" },
  DEACTIVATE: { label: "Ngưng hoạt động", tone: "amber" },
  DELETE: { label: "Xóa", tone: "red" },
}

const auditFieldLabels: Record<string, string> = {
  parkingLotIds: "Bãi xe áp dụng",
  voucherMerchantId: "Gian hàng",
  code: "Mã gian hàng",
  name: "Tên",
  status: "Trạng thái",
  description: "Ghi chú",
  sourceReference: "Mã hoá đơn",
  voucherName: "Tên voucher",
  benefit: "Quyền ưu đãi",
  approvedQuota: "Số lượng voucher phát hành",
  validFrom: "Giờ bắt đầu hiệu lực",
  durationValidTime: "Khoảng thời gian kết thúc hiệu lực",
  defaultTemplate: "Thiết lập mặc định",
}

const formatDisplayDateTime = (value: string) => {
  if (!value) return "…"
  const [day, time] = value.split("T")
  return `${date(day)}${time ? ` ${time}` : ""}`
}

export function VoucherParkingLotList({ siteIds }: { siteIds: readonly string[] }) {
  if (!siteIds.length) return <>—</>
  const labels = siteIds.map((id) => siteById(id)?.label ?? id)
  const [first, ...rest] = labels
  if (!rest.length) return <span className="revenue-cell" title={first}>{first}</span>
  return (
    <span className="voucher-lot-list" title={labels.join(", ")}>
      <span className="voucher-lot-first">{first}</span>
      <span className="voucher-lot-more">+{rest.length}</span>
    </span>
  )
}

export function VoucherAuditButton({
  audits = [],
  entityType,
  entityId,
  subtitle,
}: {
  audits?: readonly VoucherAuditEntry[]
  entityType: VoucherAuditEntityType
  entityId: string
  subtitle?: string
}) {
  const [open, setOpen] = useState(false)
  const items = audits.filter((entry) => entry.entityType === entityType && entry.entityId === entityId)
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <History size={15} />Lịch sử thay đổi
      </Button>
      {open && (
        <Overlay drawer title="Lịch sử thay đổi" subtitle={subtitle} onClose={() => setOpen(false)}>
          {!items.length ? (
            <div className="parking-empty">Chưa có lịch sử thay đổi</div>
          ) : (
            <ul className="voucher-audit-list">
              {items.map((entry) => {
                const badge = auditActionLabels[entry.action]
                return (
                  <li key={entry.id} className="voucher-audit-item">
                    <div className="voucher-audit-head">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      <span className="muted">{displayTime(entry.at)} · {entry.actor}</span>
                    </div>
                    {entry.changes.length > 0 && (
                      <dl className="voucher-audit-changes">
                        {entry.changes.map((chg, idx) => (
                          <div key={idx}>
                            <dt>{auditFieldLabels[chg.field] ?? chg.field}</dt>
                            <dd>
                              {chg.before !== undefined && <span className="voucher-audit-before">{chg.before}</span>}
                              {chg.before !== undefined && chg.after !== undefined && " → "}
                              {chg.after !== undefined && <span className="voucher-audit-after">{chg.after}</span>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Overlay>
      )}
    </>
  )
}

export function VoucherMerchantCombobox({
  value,
  options,
  disabled = false,
  placeholder = "Chọn gian hàng",
  onChange,
}: {
  value: string
  options: readonly { id: string; code: string; name: string }[]
  disabled?: boolean
  placeholder?: string
  onChange: (merchantId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const popupId = useId()
  const selected = options.find((item) => item.id === value)

  useEffect(() => {
    if (!open) setSearch("")
  }, [open])

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [open])

  const filtered = useMemo(() => {
    const query = normalize(search)
    if (!query) return options
    return options.filter((item) => normalize(`${item.code} ${item.name}`).includes(query))
  }, [options, search])

  return (
    <div
      className="voucher-combobox"
      ref={root}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
        }
      }}
    >
      <button
        type="button"
        disabled={disabled}
        className="input voucher-combobox-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        onClick={() => !disabled && setOpen((prev) => !prev)}
      >
        <span className={selected ? "voucher-combobox-value" : "voucher-combobox-placeholder"}>
          {selected ? `${selected.name} (${selected.code})` : placeholder}
        </span>
        <ChevronDown size={14} />
      </button>
      {open && !disabled && (
        <div id={popupId} className="voucher-combobox-popup" role="dialog" aria-label={placeholder}>
          <div className="voucher-combobox-search-wrap">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              autoFocus
              className="input voucher-combobox-search"
              placeholder="Tìm theo mã, tên gian hàng"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="voucher-combobox-list" role="listbox">
            {filtered.length ? (
              filtered.map((item) => {
                const isSelected = item.id === value
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`voucher-combobox-option ${isSelected ? "is-selected" : ""}`}
                    onClick={() => {
                      onChange(item.id)
                      setOpen(false)
                    }}
                  >
                    <span className="voucher-combobox-option-text">
                      <strong>{item.name}</strong>
                      <small>{item.code}</small>
                    </span>
                    {isSelected && <Check size={14} />}
                  </button>
                )
              })
            ) : (
              <p className="voucher-combobox-empty">Không có gian hàng phù hợp</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function VoucherSites({
  sites,
  value,
  change,
  disabled = false,
  placeholder = "Chọn bãi xe áp dụng",
}: {
  sites: ReturnType<typeof allowedSites>
  value: string[]
  change: (value: string[]) => void
  disabled?: boolean
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const firstKnownCompany = value.map((id) => siteById(id)?.estate).find(Boolean)
  const visibleSites = useMemo(() => {
    const query = normalize(search)
    return query ? sites.filter((site) => normalize(`${site.label} ${site.estateName}`).includes(query)) : sites
  }, [sites, search])

  useEffect(() => {
    if (!open) setSearch("")
  }, [open])

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [open])

  const selectedSites = value.map((id) => ({ id, label: siteById(id)?.label ?? id }))

  return (
    <div className="field voucher-lot-picker" ref={root}>
      <span className="field-label">
        Bãi xe áp dụng <span className="required">*</span>
      </span>
      <div
        className={`input voucher-lot-trigger ${disabled ? "is-disabled" : ""}`}
        tabIndex={disabled ? -1 : 0}
        role="button"
        aria-expanded={open}
        aria-disabled={disabled || undefined}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (!disabled && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault()
            setOpen((prev) => !prev)
          } else if (event.key === "Escape" && open) {
            event.preventDefault()
            setOpen(false)
          }
        }}
      >
        <div className="voucher-lot-chips">
          {!selectedSites.length ? (
            <span className="voucher-combobox-placeholder">{placeholder}</span>
          ) : selectedSites.length > 6 ? (
            <span className="voucher-lot-chip">Đã chọn {selectedSites.length} bãi xe</span>
          ) : (
            selectedSites.map((site) => (
              <span key={site.id} className="voucher-lot-chip">
                <span>{site.label}</span>
                {!disabled && (
                  <button
                    type="button"
                    aria-label={`Bỏ chọn ${site.label}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      change(value.filter((id) => id !== site.id))
                    }}
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            ))
          )}
        </div>
        <ChevronDown size={14} />
      </div>
      {open && !disabled && (
        <div className="voucher-lot-popup" role="dialog" aria-label="Bãi xe áp dụng">
          <div className="voucher-combobox-search-wrap">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              autoFocus
              className="input voucher-combobox-search"
              placeholder="Tìm bãi xe"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="voucher-lot-options">
            {visibleSites.length ? (
              visibleSites.map((site) => {
                const checked = value.includes(site.id)
                const otherCompany = Boolean(firstKnownCompany && site.estate !== firstKnownCompany)
                return (
                  <label key={site.id} className={`voucher-lot-option ${otherCompany ? "is-locked" : ""}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && otherCompany}
                      onChange={(event) =>
                        change(event.target.checked ? [...value, site.id] : value.filter((id) => id !== site.id))
                      }
                    />
                    <span>{otherCompany ? `${site.label} (khác công ty)` : site.label}</span>
                  </label>
                )
              })
            ) : (
              <p className="voucher-combobox-empty">Không tìm thấy bãi xe</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function VoucherDateRange({
  label,
  from,
  to,
  change,
  required = false,
}: {
  label: string
  from: string
  to: string
  change: (from: string, to: string) => void
  required?: boolean
}) {
  return (
    <Field label={label} required={required}>
      <div className="date-range">
        <CalendarDays size={15} />
        <Input type="date" aria-label={`${label} · Từ ngày`} value={from} onChange={(e) => change(e.target.value, to)} />
        <span className="date-arrow"><ArrowRight size={14} /></span>
        <Input type="date" aria-label={`${label} · Đến ngày`} value={to} onChange={(e) => change(from, e.target.value)} />
      </div>
    </Field>
  )
}

export function VoucherFilters({
  state,
  page,
  access,
  params,
  update,
  defaultOpen = false,
  leftToolbar,
  extraRight,
}: {
  state: VoucherBaseline
  page: string
  access: ParkingAccess
  params: URLSearchParams
  update: UpdateParams
  defaultOpen?: boolean
  leftToolbar?: ReactNode
  extraRight?: ReactNode
}) {
  const initial = readVoucherScope(params, page)
  const signature = JSON.stringify(initial)
  const [open, setOpen] = useState(defaultOpen)
  const [form, setForm] = useState<VoucherScope>(initial)
  const [removedLotCount, setRemovedLotCount] = useState(0)
  useEffect(() => {
    setForm(JSON.parse(signature))
    setRemovedLotCount(0)
  }, [signature])

  const change = (patch: Partial<VoucherScope>) => setForm((old) => ({ ...old, ...patch }))
  const sites = allowedSites(access)
  const report = page === "report"
  const merchants = page === "units"
  const history = page === "history"
  const companies = estates.filter((item) => sites.some((site) => site.estate === item.id))

  const selectedEstates = access.estate
    ? [access.estate]
    : form.estate.split("|").filter(Boolean)
  const scopedSites = selectedEstates.length
    ? sites.filter((site) => selectedEstates.includes(site.estate))
    : sites
  const selectedSiteIds = form.site.split("|").filter(Boolean)
  const merchantOptions = state.merchants
    .filter(
      (row) =>
        row.sites.some((site) => scopedSites.some((allowed) => allowed.id === site)) &&
        (!selectedSiteIds.length || row.sites.some((site) => selectedSiteIds.includes(site))),
    )
    .map((row) => ({ value: row.id, label: row.name }))

  const options = (map: Record<string, string>) => Object.entries(map).map(([value, label]) => ({ value, label }))

  const fromMin = parseLocalDateTime(form.from.length === 10 ? `${form.from}T00:00` : form.from)
  const toMin = parseLocalDateTime(form.to.length === 10 ? `${form.to}T23:59` : form.to)
  const periodInvalid =
    (form.from && form.to && (report ? form.from > form.to : Number.isFinite(fromMin) && Number.isFinite(toMin) && fromMin > toMin)) ||
    (form.validFrom && form.validTo && form.validFrom > form.validTo)
  const error = periodInvalid
    ? "Ngày kết thúc phải từ ngày bắt đầu trở đi"
    : report && (!form.from || !form.to)
      ? "Vui lòng chọn đủ từ ngày và đến ngày"
      : ""

  const apply = (next = form) => {
    const fMin = parseLocalDateTime(next.from.length === 10 ? `${next.from}T00:00` : next.from)
    const tMin = parseLocalDateTime(next.to.length === 10 ? `${next.to}T23:59` : next.to)
    const nextErr =
      (next.from && next.to && (report ? next.from > next.to : Number.isFinite(fMin) && Number.isFinite(tMin) && fMin > tMin)) ||
      (next.validFrom && next.validTo && next.validFrom > next.validTo) ||
      (report && (!next.from || !next.to))
    if (nextErr) return
    update({
      vbEstate: access.estate ? null : next.estate || null,
      vbSite: next.site || null,
      vbMerchant: next.merchants || null,
      vbType: next.kind || null,
      vbStatus: next.status || null,
      vbApplication: next.application || null,
      vbReference: next.reference || null,
      vbFrom: report ? next.from || null : next.from === "" ? "" : next.from,
      vbTo: report ? next.to || null : next.to === "" ? "" : next.to,
      vbValidFrom: next.validFrom || null,
      vbValidTo: next.validTo || null,
      q: next.query || null,
      sessionId: next.session || null,
      page: null,
    })
  }

  const clearAll = () => {
    if (report) {
      update({ vbEstate: null, vbSite: null, vbMerchant: null, vbType: null, page: null })
      return
    }
    const emptyPatch: Record<string, string | null> = Object.fromEntries(voucherFilterKeys.map((key) => [key, null]))
    if (page === "sources" || history) {
      emptyPatch.vbFrom = ""
      emptyPatch.vbTo = ""
    }
    setForm(readVoucherScope(new URLSearchParams(Object.entries(emptyPatch).flatMap(([k, v]) => (v === null ? [] : [[k, v]]))), page))
    update({ ...emptyPatch, page: null })
  }

  const resetSheet = () => {
    setRemovedLotCount(0)
    const defaults = readVoucherScope(new URLSearchParams(), page)
    setForm({ ...defaults, query: initial.query, session: initial.session })
  }

  const maxDay = vnToday()
  const presets = standardPeriodPresets(maxDay)

  const initialEstates = initial.estate.split("|").filter(Boolean)
  const initialSites = initial.site.split("|").filter(Boolean)
  const chips: VPActiveFilterChip[] = [
    ...(!access.estate && initialEstates.length
      ? [{
          key: "vbEstate",
          label: "Công ty",
          values: initialEstates.map((id) => companies.find((c) => c.id === id)?.name || id),
        }]
      : []),
    ...(initialSites.length
      ? [{
          key: "vbSite",
          label: "Bãi xe",
          values: initialSites.map((id) => sites.find((s) => s.id === id)?.label || id),
        }]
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
          values: initial.status
            .split("|")
            .filter(Boolean)
            .map((s) => (history ? voucherCodeStatusLabels[s as keyof typeof voucherCodeStatusLabels] : activeStatusLabels[s]) || s),
        }]
      : []),
    ...(history && initial.application
      ? [{
          key: "vbApplication",
          label: "Trạng thái sử dụng",
          values: initial.application
            .split("|")
            .filter(Boolean)
            .map((a) => voucherApplicationStatusLabels[a as keyof typeof voucherApplicationStatusLabels] || a),
        }]
      : []),
    ...(!merchants && !report && initial.reference
      ? [{ key: "vbReference", label: `Bill ID: ${initial.reference}` }]
      : []),
    ...(history && initial.session
      ? [{ key: "sessionId", label: `ID lượt gửi: ${initial.session}`, editable: false }]
      : []),
    ...(!merchants && !report && (initial.from || initial.to)
      ? [{
          key: "vbDate",
          label: `Ngày phát hành: ${formatDisplayDateTime(initial.from)} – ${formatDisplayDateTime(initial.to)}`,
        }]
      : []),
    ...(!merchants && !report && (initial.validFrom || initial.validTo)
      ? [{
          key: "vbValid",
          label: `Thời gian hiệu lực: ${initial.validFrom ? date(initial.validFrom) : "…"} – ${initial.validTo ? date(initial.validTo) : "…"}`,
        }]
      : []),
  ]

  const toDateTimeInput = (value: string, edge: "from" | "to") => {
    if (!value) return ""
    if (value.length === 10) return `${value}T${edge === "from" ? "00:00" : "23:59"}`
    return value.slice(0, 16)
  }

  return (
    <div className="voucher-baseline-filters" aria-label="Bộ lọc Voucher">
      <VPToolbar
        left={
          leftToolbar ?? (
            <VPSearchInput
              value={initial.query}
              maxLength={history ? 255 : 64}
              ariaLabel="Tìm kiếm voucher"
              placeholder={
                merchants
                  ? "Tìm kiếm mã, tên gian hàng"
                  : history
                    ? "Tìm kiếm mã voucher, biển số"
                    : "Tìm kiếm Bill ID, tên voucher"
              }
              onSearch={(q) => update({ q: q || null, page: null })}
            />
          )
        }
        right={
          <>
            {extraRight}
            <VPFilterSheet
              open={open}
              onOpenChange={(next) => {
                if (next) {
                  setForm(initial)
                  setRemovedLotCount(0)
                }
                setOpen(next)
              }}
              activeCount={chips.length}
              disabled={!!error}
              onReset={resetSheet}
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

              {access.estate ? (
                <div className="field">
                  <span className="field-label">Công ty</span>
                  <div className="voucher-locked-chip-row">
                    <Badge tone="neutral">{companies.find((c) => c.id === access.estate)?.name ?? access.estate}</Badge>
                  </div>
                </div>
              ) : (
                <CardLookupMultiFilter
                  label="Công ty"
                  allLabel="Tất cả"
                  searchPlaceholder="Tìm công ty"
                  emptyMessage="Không tìm thấy công ty"
                  value={selectedEstates}
                  options={companies.map((row) => ({ value: row.id, label: row.name }))}
                  onChange={(nextEstates) => {
                    const currentLots = form.site.split("|").filter(Boolean)
                    const keptLots = !nextEstates.length
                      ? currentLots
                      : currentLots.filter((lotId) => {
                          const estate = siteById(lotId)?.estate
                          return estate && nextEstates.includes(estate)
                        })
                    const pruned = currentLots.length - keptLots.length
                    const keptMerchants = !nextEstates.length
                      ? form.merchants
                      : form.merchants
                          .split("|")
                          .filter(Boolean)
                          .filter((mId) => {
                            const m = state.merchants.find((item) => item.id === mId)
                            return m?.sites.some((s) => {
                              const e = siteById(s)?.estate
                              return e && nextEstates.includes(e)
                            })
                          })
                          .join("|")
                    setRemovedLotCount(pruned)
                    change({ estate: nextEstates.join("|"), site: keptLots.join("|"), merchants: keptMerchants })
                  }}
                />
              )}

              {sites.length === 1 ? (
                <div className="field">
                  <span className="field-label">Bãi xe</span>
                  <div className="voucher-locked-chip-row">
                    <Badge tone="neutral">{sites[0].label}</Badge>
                  </div>
                </div>
              ) : (
                <CardLookupMultiFilter
                  label="Bãi xe"
                  allLabel="Tất cả"
                  searchPlaceholder="Tìm bãi xe"
                  emptyMessage="Không tìm thấy bãi xe"
                  value={selectedSiteIds}
                  options={scopedSites.map((row) => ({ value: row.id, label: row.label }))}
                  onChange={(nextLots) => {
                    setRemovedLotCount(0)
                    change({ site: nextLots.join("|"), merchants: "" })
                  }}
                />
              )}
              {removedLotCount > 0 && (
                <p role="status" className="voucher-inline-attention">
                  Đã bỏ {removedLotCount} bãi xe không thuộc công ty đã chọn. Kiểm tra lại ô Bãi xe trước khi áp dụng.
                </p>
              )}

              {!merchants ? (
                <CardLookupMultiFilter
                  label={report ? "Gian hàng" : "Gian hàng / Đơn vị"}
                  allLabel="Tất cả"
                  searchPlaceholder="Tìm theo mã, tên gian hàng"
                  emptyMessage="Không có gian hàng phù hợp"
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
                  <Field label="Loại voucher">
                    <Select
                      value={form.kind}
                      options={[{ value: "", label: "Tất cả" }, ...options(voucherKinds)]}
                      onChange={(e) => change({ kind: e.target.value })}
                    />
                  </Field>
                )
              ) : null}

              {!report ? (
                history ? (
                  <VPChipMultiSelect
                    label="Trạng thái mã"
                    value={form.status.split("|").filter(Boolean)}
                    options={options(voucherCodeStatusLabels)}
                    onChange={(values) => change({ status: values.join("|") })}
                  />
                ) : (
                  <Field label="Trạng thái">
                    <Select
                      value={form.status}
                      options={[{ value: "", label: "Tất cả" }, ...options(activeStatusLabels)]}
                      onChange={(e) => change({ status: e.target.value })}
                    />
                  </Field>
                )
              ) : null}

              {history ? (
                <VPChipMultiSelect
                  label="Trạng thái sử dụng"
                  value={form.application.split("|").filter(Boolean)}
                  options={options(voucherApplicationStatusLabels)}
                  onChange={(values) => change({ application: values.join("|") })}
                />
              ) : null}

              {!merchants && !report ? (
                <>
                  <Field label="Bill ID">
                    <Input
                      maxLength={100}
                      placeholder="VD: HD-000123"
                      value={form.reference}
                      onChange={(e) => change({ reference: e.target.value })}
                    />
                  </Field>
                  <Field label="Ngày phát hành từ">
                    <Input
                      type="datetime-local"
                      placeholder="Từ ngày giờ"
                      value={toDateTimeInput(form.from, "from")}
                      onChange={(e) => change({ from: e.target.value })}
                    />
                  </Field>
                  <Field label="Ngày phát hành đến">
                    <Input
                      type="datetime-local"
                      placeholder="Đến ngày giờ"
                      value={toDateTimeInput(form.to, "to")}
                      onChange={(e) => change({ to: e.target.value })}
                    />
                  </Field>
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
          </>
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
          else if (key === "vbDate") update({ vbFrom: "", vbTo: "", page: null })
          else if (key === "vbValid") update({ vbValidFrom: null, vbValidTo: null, page: null })
          else update({ [key]: null, page: null })
        }}
        onClearAll={clearAll}
      />
    </div>
  )
}

export function VoucherTable<T>({
  rows,
  data,
  rowKey,
  renderCell,
  params,
  update,
  tableKey,
  required,
  columns,
  defaultHidden = [],
  sortableColumns,
  controls = true,
  showIndex = true,
  rowClass,
  columnsOpen: controlledOpen,
  onColumnsOpenChange,
  empty = "Không tìm thấy dữ liệu phù hợp",
}: {
  rows: T[]
  data: (row: T) => ExportRow
  rowKey: (row: T) => string
  renderCell?: (row: T, key: string) => ReactNode | undefined
  params: URLSearchParams
  update: UpdateParams
  tableKey: string
  required?: string
  columns?: string[]
  defaultHidden?: string[]
  sortableColumns?: string[]
  controls?: boolean
  showIndex?: boolean
  rowClass?: (row: T) => string
  columnsOpen?: boolean
  onColumnsOpenChange?: (open: boolean) => void
  empty?: string
}) {
  const entries = rows.map((row) => ({ row, data: data(row) }))
  const allKeys = columns ?? (entries.length ? Object.keys(entries[0].data) : [])
  const configurableKeys = allKeys.filter((key) => key !== "Thao tác")
  const defaultVisibleKeys = configurableKeys.filter((key) => !defaultHidden.includes(key))
  const [legacyHidden] = useState(() => readColumnSelection(`voucher-columns/${tableKey}`) ?? [])
  const [selection, setSelection] = useState(() => readColumnSelection(`voucher-column-selection/${tableKey}`))
  const baseVisible = selection
    ? selection.filter((key) => configurableKeys.includes(key))
    : defaultVisibleKeys.filter((key) => !legacyHidden.includes(key))
  const visible = [...baseVisible]
  if (required && configurableKeys.includes(required) && !visible.includes(required)) visible.unshift(required)
  if (allKeys.includes("Thao tác")) visible.push("Thao tác")

  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined && onColumnsOpenChange !== undefined
  const drawerOpen = isControlled ? controlledOpen : internalOpen
  const setDrawerOpen = isControlled ? onColumnsOpenChange : setInternalOpen

  const sort = params.get("vbSort")
  const desc = params.get("vbDir") !== "asc"
  const size = pageSize(params.get("size"))
  const page = pageNumber(params.get("page"), entries.length, size)
  const sorted = [...entries].sort((a, b) => {
    if (!sort || !(sort in a.data)) return 0
    const left = a.data[sort], right = b.data[sort]
    const compare =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : left instanceof Date && right instanceof Date
          ? left.getTime() - right.getTime()
          : String(left ?? "").localeCompare(String(right ?? ""), "vi")
    return compare * (desc ? -1 : 1)
  })
  const saveColumns = (value: string[]) => {
    setSelection(value)
    setDrawerOpen(false)
    try { localStorage.setItem(`voucher-column-selection/${tableKey}`, JSON.stringify(value)) } catch { /* Optional view preference. */ }
  }
  const canSortColumn = (key: string) => {
    if (!controls || key === "Thao tác") return false
    return sortableColumns ? sortableColumns.includes(key) : true
  }

  return (
    <>
      {controls && !isControlled && (
        <div className="op-table-toolbar lookup-table-toolbar">
          <div className="lookup-result-summary">
            <span className="count-text" aria-live="polite"><strong>{fmt(rows.length)}</strong> kết quả</span>
          </div>
          <Button onClick={() => setDrawerOpen(true)}><SlidersHorizontal size={15} />Tùy chỉnh cột</Button>
        </div>
      )}
      <ParkingTable
        rows={sorted.slice((page - 1) * size, page * size)}
        rowKey={(entry) => rowKey(entry.row)}
        rowClass={rowClass ? (entry) => rowClass(entry.row) : undefined}
        empty={empty}
        columns={[
          ...(showIndex ? [{ label: "STT", cell: (entry: typeof entries[number]) => sorted.indexOf(entry) + 1, numeric: true }] : []),
          ...visible.map((key) => ({
            label: key === "Thao tác" ? "" : key,
            numeric: typeof entries[0]?.data[key] === "number" || key === "Khấu trừ",
            cell: (entry: typeof entries[number]) =>
              renderCell?.(entry.row, key) ?? <span className="revenue-cell" title={formatCell(entry.data[key])}>{formatCell(entry.data[key])}</span>,
            ...(canSortColumn(key)
              ? {
                  sort: {
                    direction: sort === key ? (desc ? ("descending" as const) : ("ascending" as const)) : undefined,
                    change: () => update({ vbSort: key, vbDir: sort === key && desc ? "asc" : "desc", page: null }),
                  },
                }
              : {}),
          })),
        ]}
      />
      {controls && (
        <ParkingPagination
          count={rows.length}
          page={page}
          size={size}
          change={(value) => update({ page: String(value) })}
          changeSize={(value) => update({ size: String(value), page: null })}
        />
      )}
      {drawerOpen && (
        <ColumnSettingsDrawer
          columns={Object.fromEntries(configurableKeys.map((key) => [key, key]))}
          selected={visible.filter((key) => key !== "Thao tác")}
          defaults={defaultVisibleKeys}
          required={required}
          onClose={() => setDrawerOpen(false)}
          onSave={saveColumns}
        />
      )}
    </>
  )
}

export function VoucherBenefitFields({
  value,
  change,
  template = false,
  locked = false,
  part = "all",
  onTypeChange,
}: {
  value: Benefit
  change: (patch: Partial<Benefit>) => void
  template?: boolean
  locked?: boolean
  part?: "all" | "type" | "benefit" | "usage"
  onTypeChange?: (kind: Benefit["kind"]) => void
}) {
  const typeField = (
    <Field label="Loại voucher" required>
      <Select
        disabled={locked}
        value={value.kind}
        options={Object.entries(voucherKinds).map(([val, label]) => ({ value: val, label }))}
        onChange={(e) => {
          const nextKind = e.target.value as Benefit["kind"]
          if (onTypeChange) {
            onTypeChange(nextKind)
          } else {
            change({ kind: nextKind, amount: null, hours: null, minutes: template ? 0 : null, windowStart: "", windowEnd: "" })
          }
        }}
      />
    </Field>
  )
  const usageField = (
    <Field label="Chế độ sử dụng">
      <Input value={usageText(value.kind)} readOnly disabled />
    </Field>
  )
  if (part === "type") return typeField
  if (part === "usage") return usageField

  return (
    <>
      {part === "all" && (
        <>
          {typeField}
          {usageField}
        </>
      )}
      {value.kind === "AMOUNT" && (
        <Field label={template ? "Số tiền giảm" : "Số tiền khấu trừ (₫)"} required>
          <Input
            type="number"
            min={1}
            max={99999999}
            step={1}
            placeholder="VD: 20.000"
            value={value.amount ?? ""}
            onChange={(e) => change({ amount: e.target.value === "" ? null : Number(e.target.value) })}
          />
        </Field>
      )}
      {value.kind === "DURATION" && (
        <>
          <Field label="Số giờ miễn" required>
            <Input
              type="number"
              min={template ? 1 : 0}
              max={999}
              step={1}
              placeholder="VD: 2"
              value={value.hours ?? ""}
              onChange={(e) => change({ hours: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </Field>
          <Field label="Số phút miễn thêm" required>
            <Input
              type="number"
              min={0}
              max={59}
              step={1}
              placeholder="VD: 30"
              value={value.minutes ?? ""}
              onChange={(e) => change({ minutes: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </Field>
        </>
      )}
      {value.kind === "TIME_WINDOW" && (
        <>
          <Field label={template ? "Từ giờ" : "Giờ bắt đầu"} required>
            <Input
              type={template ? "time" : "datetime-local"}
              value={value.windowStart}
              onChange={(e) => change({ windowStart: e.target.value })}
            />
          </Field>
          <Field
            label={template ? "Đến giờ" : "Giờ kết thúc"}
            hint={template ? "Khung giờ trong ngày, áp vào ngày tạo voucher." : undefined}
            required
          >
            <Input
              type={template ? "time" : "datetime-local"}
              value={value.windowEnd}
              onChange={(e) => change({ windowEnd: e.target.value })}
            />
          </Field>
        </>
      )}
    </>
  )
}

export function VoucherPreviewTicket({
  source,
  previewCode,
}: {
  source: BillVoucher
  previewCode?: string
}) {
  const meta = buildTicketPrintMeta(source)
  const typeLabel = source.kind ? meta.voucherTypeLabel : "—"
  return (
    <div className="voucher-preview-card">
      <span className="voucher-preview-pill">
        <Eye size={14} aria-hidden="true" />
        Chế độ xem trước
      </span>
      <p className="voucher-preview-name">{stripDiacritics(source.name.trim() || "Tên voucher")}</p>
      <div className="voucher-preview-divider" />
      {previewCode ? (
        <div className="voucher-qr-box">
          <QRCode value={previewCode} size={76} role="img" aria-label="Mã QR của voucher xem trước" />
        </div>
      ) : (
        <div className="voucher-qr-placeholder" aria-hidden="true">
          <QrCode size={48} />
        </div>
      )}
      <div className="voucher-preview-code-block">
        <p className="voucher-preview-code">{previewCode ?? stripDiacritics("Chưa có mã")}</p>
        <p className="voucher-preview-caption">{stripDiacritics("Mã giảm giá gửi xe")}</p>
        <p className="voucher-preview-type">{stripDiacritics(typeLabel)}</p>
      </div>
      <div className="voucher-preview-divider" />
      <dl className="voucher-preview-meta">
        <div>
          <dt>Bill ID: </dt>
          <dd>{stripDiacritics(source.reference.trim() || "-")}</dd>
        </div>
        <div>
          <dt>Loai voucher: </dt>
          <dd>{stripDiacritics(typeLabel)}</dd>
        </div>
        <div>
          <dt>{stripDiacritics(meta.valueLabel)}: </dt>
          <dd>{stripDiacritics(meta.valueText)}</dd>
        </div>
        <div>
          <dt>Phat hanh: </dt>
          <dd>{displayTime(source.from)}</dd>
        </div>
        <div>
          <dt>Hieu luc: </dt>
          <dd>{displayTime(source.until)}</dd>
        </div>
      </dl>
    </div>
  )
}

export function VoucherCodeTicket({
  code,
  index,
  state,
  canCancel = true,
  notify,
  onCancel,
}: {
  code: IssuedVoucher
  index: number
  state: VoucherBaseline
  canCancel?: boolean
  notify: (message: string) => void
  onCancel?: () => void
}) {
  const badge = codeBadgeInfo(state, code)
  const uses = state.uses.filter((use) => use.code === code.id)
  const lastUse: VoucherUse | undefined = uses.slice(-1)[0]
  const usageParts =
    uses.length > 0
      ? [
          lastUse?.plate,
          `Áp ${uses.length} lần`,
          lastUse?.discount !== undefined ? `Giảm ${lastUse.discount.toLocaleString("vi-VN")} ₫` : undefined,
        ].filter(Boolean)
      : []

  return (
    <li className="voucher-code-ticket">
      <div className="voucher-code-ticket-top">
        <span className="voucher-ticket-index">{String(index).padStart(2, "0")}</span>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>
      <div className="voucher-qr-box">
        <QRCode value={code.value} size={76} role="img" aria-label={`Mã QR của voucher ${code.value}`} />
      </div>
      <div className="voucher-code-line">
        <span>{code.value}</span>
        <Button
          variant="ghost"
          aria-label="Sao chép mã voucher"
          onClick={() =>
            navigator.clipboard
              .writeText(code.value)
              .then(() => notify("Đã sao chép mã voucher"), () => notify("Không thể sao chép mã voucher"))
          }
        >
          <Copy size={14} />
        </Button>
      </div>
      {usageParts.length > 0 && <p className="voucher-code-usage">{usageParts.join(" · ")}</p>}
      {canCancel && codeUnused(state, code) && onCancel && (
        <>
          <div className="voucher-preview-divider" />
          <Button variant="primary" className="voucher-btn-destructive voucher-ticket-cancel-btn" onClick={onCancel}>
            Hủy
          </Button>
        </>
      )}
    </li>
  )
}

export function VoucherPendingTicket({ index }: { index: number }) {
  return (
    <li className="voucher-code-ticket voucher-code-ticket-pending" data-pending="true">
      <div className="voucher-code-ticket-top">
        <span className="voucher-ticket-index">{String(index).padStart(2, "0")}</span>
        <span className="voucher-pending-label">Chờ tạo</span>
      </div>
      <div className="voucher-qr-placeholder voucher-pending-box">Chờ tạo</div>
      <span className="voucher-pending-code">—</span>
    </li>
  )
}

export function VoucherTicket({
  source,
  code,
  state,
  pending = false,
  preview = false,
  notify,
  cancel,
}: {
  source: BillVoucher
  code?: IssuedVoucher
  state: VoucherBaseline
  pending?: boolean
  preview?: boolean
  notify: (message: string) => void
  cancel?: () => void
}) {
  if (preview) return <VoucherPreviewTicket source={source} previewCode={code?.value} />
  const meta = buildTicketPrintMeta(source)
  const s = stripDiacritics
  return (
    <div className={`voucher-preview-card ${code?.canceled ? "voucher-ticket-canceled" : ""}`}>
      {pending && <Badge>Chờ tạo</Badge>}
      <p className="voucher-preview-name">{s(source.name || "Tên voucher")}</p>
      <div className="voucher-preview-divider" />
      {code ? (
        <div className="voucher-qr-box">
          <QRCode value={code.value} size={76} role="img" aria-label={`Mã QR của voucher ${code.value}`} />
        </div>
      ) : (
        <div className="voucher-qr-placeholder">
          <QrCode size={48} />
        </div>
      )}
      <div className="voucher-preview-code-block">
        <p className="voucher-preview-code">{code?.value ?? s("Chưa có mã")}</p>
        <p className="voucher-preview-caption">{s("Mã giảm giá gửi xe")}</p>
        <p className="voucher-preview-type">{s(meta.voucherTypeLabel)}</p>
      </div>
      <div className="voucher-preview-divider" />
      <dl className="voucher-preview-meta">
        <div><dt>Bill ID: </dt><dd>{s(source.reference || "-")}</dd></div>
        <div><dt>Loai voucher: </dt><dd>{s(meta.voucherTypeLabel)}</dd></div>
        <div><dt>{s(meta.valueLabel)}: </dt><dd>{s(meta.valueText)}</dd></div>
        <div><dt>Phat hanh: </dt><dd>{displayTime(code?.created ?? source.from)}</dd></div>
        <div><dt>Hieu luc: </dt><dd>{displayTime(code?.until ?? source.until)}</dd></div>
      </dl>
      {code && (
        <div className="voucher-ticket-actions">
          <Badge tone={codeBadgeInfo(state, code).tone}>{codeBadgeInfo(state, code).label}</Badge>
          <Button
            variant="ghost"
            aria-label={`Sao chép mã voucher ${code.value}`}
            onClick={() =>
              navigator.clipboard
                .writeText(code.value)
                .then(() => notify("Đã sao chép mã voucher"), () => notify("Không thể sao chép mã voucher"))
            }
          >
            <Copy size={14} />
          </Button>
          {cancel && <Button variant="ghost" onClick={cancel}>Hủy</Button>}
        </div>
      )}
    </div>
  )
}
