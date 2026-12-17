import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { History, Info, Pencil, Plus } from "lucide-react"
import { Badge, Button, Field, Form, Heading, Input, Overlay, Select, Textarea } from "./ui"
import { date, estates, fmt, normalize } from "./data"
import { allowedSites, displayTime, isDay, parkingVehicles, siteById, vnToday } from "./parking-model"
import { allOption, ExportButton, NoMatches, TextLink } from "./parking-ui"
import { auditRevenue, dateCell, estateName, findPolicyOrderConflict, policyTypes, policyVehicles, revenueWrite } from "./revenue-model"
import type { Policy } from "./revenue-model"
import { isPositiveMoney, referencePattern } from "./revenue-operations"
import { PagedData } from "./RevenueOperations"
import type { RevenueOperationProps } from "./RevenueOperations"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"
import CardLookupMultiFilter from "./CardLookupMultiFilter"

type Draft = { value: Policy; original?: Policy }

const policyStatuses = ["Hoạt động", "Sắp áp dụng", "Hết hiệu lực", "Ngưng hoạt động"] as const
const splitParam = (value: string | null) => (value ? value.split("|").filter(Boolean) : [])

const statusOf = (policy: Policy, day = vnToday()) => {
  if (!policy.active) return "Ngưng hoạt động"
  if (policy.until && day > policy.until) return "Hết hiệu lực"
  if (policy.from > day) return "Sắp áp dụng"
  return "Hoạt động"
}

const formatPolicyValue = (policy: Policy) => {
  if (policy.kind === policyTypes[0]) return "—"
  if (policy.kind === policyTypes[1]) return `${fmt(policy.value)} phút`
  if (policy.kind === policyTypes[2]) return `${policy.value}%`
  return `${fmt(policy.value)} đ`
}

const auditFieldLabels: Record<string, string> = {
  code: "Mã chính sách",
  name: "Tên chính sách",
  kind: "Cách tính",
  value: "Giá trị",
  order: "Thứ tự",
  payer: "Bên chịu chi phí",
  vehicle: "Phương tiện",
  vehicles: "Phương tiện",
  from: "Áp dụng từ",
  until: "Đến ngày",
  active: "Trạng thái",
  sites: "Bãi áp dụng",
  note: "Mô tả",
}

function formatAuditField(key: string, value: unknown): string {
  if (value === undefined || value === null || value === "") {
    if (key === "vehicle" || key === "vehicles") return "Tất cả"
    if (key === "until") return "Vô thời hạn"
    return "Chưa khai báo"
  }
  if (key === "active") return value ? "Hoạt động" : "Ngưng hoạt động"
  if (key === "from" || key === "until") return date(String(value))
  if (key === "vehicles" && Array.isArray(value)) {
    return value.length ? value.join(", ") : "Tất cả"
  }
  if (key === "sites" && Array.isArray(value)) {
    return value.length ? value.map((id) => siteById(String(id))?.label ?? String(id)).join(", ") : "Tất cả bãi"
  }
  return String(value)
}

function renderAuditDetail(detail: string): ReactNode {
  try {
    const parsed = JSON.parse(detail) as {
      before?: Record<string, unknown>
      after?: Record<string, unknown>
      reason?: string
    }
    if (!parsed || typeof parsed !== "object" || (!parsed.before && !parsed.after)) {
      return <span className="muted">{detail}</span>
    }
    const keys = Object.keys(auditFieldLabels).filter(
      (key) => (parsed.before && key in parsed.before) || (parsed.after && key in parsed.after),
    )
    const changes = parsed.before && parsed.after
      ? keys.filter((key) => JSON.stringify(parsed.before?.[key]) !== JSON.stringify(parsed.after?.[key]))
      : keys.filter((key) => parsed.after?.[key] !== undefined && parsed.after?.[key] !== "")
    return (
      <>
        {changes.map((key) => (
          <div key={key}>
            <span className="muted">{auditFieldLabels[key]}:</span>{" "}
            {parsed.before ? (
              <>
                {formatAuditField(key, parsed.before[key])} → <strong>{formatAuditField(key, parsed.after?.[key])}</strong>
              </>
            ) : (
              <strong>{formatAuditField(key, parsed.after?.[key])}</strong>
            )}
          </div>
        ))}
        {parsed.reason && (
          <div>
            <span className="muted">Lý do:</span> {parsed.reason}
          </div>
        )}
      </>
    )
  } catch {
    return <span className="muted">{detail}</span>
  }
}

export function RevenueConfiguration({
  state,
  ledger,
  access,
  params,
  update,
  actor,
  save,
  notify,
  exportFile,
  onDirty,
  headerActions,
}: RevenueOperationProps & {
  onDirty: (dirty: boolean) => void
  headerActions?: (actions: ReactNode) => ReactNode
}) {
  const sites = allowedSites(access)
  const permitted = estates.filter((item) => sites.some((site) => site.estate === item.id))
  const editable = revenueWrite(access, "policy")
  const [draft, setDraft] = useState<Draft | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [error, setError] = useState("")
  const [siteSearch, setSiteSearch] = useState("")
  const [scopeNotice, setScopeNotice] = useState("")
  const [filterOpen, setFilterOpen] = useState(false)

  const today = vnToday()

  const applied = {
    q: params.get("q")?.slice(0, 100) || "",
    estates: splitParam(params.get("estate")),
    sites: splitParam(params.get("site")),
    vehicles: splitParam(params.get("vehicle")),
    statuses: splitParam(params.get("policyStatus")),
    kinds: splitParam(params.get("policyKind")),
  }
  const appliedSignature = JSON.stringify(applied)
  const [filterDraft, setFilterDraft] = useState(applied)
  useEffect(() => {
    setFilterDraft(JSON.parse(appliedSignature))
    setScopeNotice("")
  }, [appliedSignature])

  const pendingFilters = JSON.stringify(filterDraft) !== appliedSignature

  const applyFilters = (next = filterDraft) =>
    update({
      q: next.q || null,
      estate: next.estates.length ? next.estates.join("|") : null,
      site: next.sites.length ? next.sites.join("|") : null,
      vehicle: next.vehicles.length ? next.vehicles.join("|") : null,
      policyStatus: next.statuses.length ? next.statuses.join("|") : null,
      policyKind: next.kinds.length ? next.kinds.join("|") : null,
      page: null,
    })

  const clearFilters = () => {
    const empty = {
      q: "",
      estates: [] as string[],
      sites: [] as string[],
      vehicles: [] as string[],
      statuses: [] as string[],
      kinds: [] as string[],
    }
    setFilterDraft(empty)
    setScopeNotice("")
    applyFilters(empty)
  }

  const close = () => {
    setDraft(null)
    onDirty(false)
    setDiscard(false)
    setError("")
  }

  const startPolicy = (value?: Policy) => {
    setError("")
    setSiteSearch("")
    const normalizedOriginal = value
      ? {
          ...value,
          sites: [...value.sites],
          vehicles: policyVehicles(value),
        }
      : undefined
    const nextOrder = Math.max(0, ...state.policies.map((item) => item.order)) + 1
    setDraft({
      value: normalizedOriginal
        ? {
            ...normalizedOriginal,
            sites: [...normalizedOriginal.sites],
            vehicles: [...normalizedOriginal.vehicles],
          }
        : {
            code: "",
            name: "",
            kind: policyTypes[0],
            value: 0,
            order: nextOrder,
            from: today,
            until: "",
            sites: [],
            vehicles: [],
            payer: "VCR",
            note: "",
            active: true,
          },
      original: normalizedOriginal,
    })
  }

  const updateDraft = (change: Partial<Policy>) => {
    if (!draft) return
    setDraft({ ...draft, value: { ...draft.value, ...change } })
    onDirty(true)
  }

  const dirty = !!draft && JSON.stringify(draft.value) !== JSON.stringify(draft.original)
  const closeEditor = () => {
    if (dirty) setDiscard(true)
    else close()
  }

  const policyScoped = (row: Policy) =>
    !access.estate || !row.sites.length || row.sites.some((id) => sites.some((site) => site.id === id))

  const policyEditable = (row: Policy) =>
    editable && (!access.estate || (row.sites.length > 0 && row.sites.every((id) => sites.some((site) => site.id === id))))

  const togglePolicy = (row: Policy) => {
    if (!policyEditable(row)) return
    const nextActive = !row.active
    if (
      save((latest) => {
        const current = latest.policies.find((item) => item.code === row.code)
        if (!current || current.active !== row.active || !policyEditable(current))
          throw new Error("Chính sách đã thay đổi.")
        const value = { ...current, active: nextActive }
        if (nextActive) {
          const conflict = findPolicyOrderConflict(value, latest.policies, current.code)
          if (conflict) {
            throw new Error(
              `Thứ tự áp dụng ${value.order} bị trùng với chính sách ${conflict.policy.code} (${conflict.policy.name}) đang trùng thời gian hiệu lực cho phương tiện: ${conflict.vehicles.join(", ")}.`,
            )
          }
        }
        return auditRevenue(
          { ...latest, policies: latest.policies.map((item) => (item.code === current.code ? value : item)) },
          actor,
          nextActive ? `Bật chính sách · ${current.code}` : `Ngưng chính sách · ${current.code}`,
          access.estate,
          JSON.stringify({ before: current, after: value }),
        )
      })
    ) {
      notify(nextActive ? `Đã bật chính sách ${row.code}.` : `Đã ngưng chính sách ${row.code}.`)
    }
  }

  const saveConfig = () => {
    if (!draft || !editable || (draft.original && !dirty)) return
    const original = draft.original
    const selectedVehicles = parkingVehicles.filter((item) => draft.value.vehicles.includes(item))
    const value: Policy = {
      ...draft.value,
      code: draft.value.code.trim().toUpperCase(),
      name: draft.value.name.trim(),
      value: draft.value.kind === policyTypes[0] ? 0 : draft.value.value,
      vehicles: selectedVehicles,
      note: draft.value.note.trim(),
    }
    const validAmount =
      value.kind === policyTypes[0] ||
      (isPositiveMoney(value.value) &&
        (value.kind !== policyTypes[1] || value.value <= 59999) &&
        (value.kind !== policyTypes[2] || value.value <= 100))
    if (
      !referencePattern.test(value.code) ||
      !value.name ||
      !validAmount ||
      !isPositiveMoney(value.order) ||
      !isDay(value.from) ||
      (value.until && (!isDay(value.until) || value.until < value.from)) ||
      (value.payer !== "VCR" && !value.payer.trim()) ||
      (access.estate && !value.sites.length) ||
      value.sites.some((id) => !sites.some((site) => site.id === id))
    ) {
      setError("Kiểm tra mã, tên, giá trị, thứ tự, phạm vi và ngày hiệu lực của chính sách.")
      return
    }
    const localConflict = findPolicyOrderConflict(value, state.policies, original?.code)
    if (localConflict) {
      setError(
        `Thứ tự áp dụng ${value.order} bị trùng với chính sách ${localConflict.policy.code} (${localConflict.policy.name}) đang trùng thời gian hiệu lực cho phương tiện: ${localConflict.vehicles.join(", ")}. Vui lòng chọn số thứ tự khác hoặc điều chỉnh thời gian / phương tiện.`,
      )
      return
    }
    if (
      save((latest) => {
        if (latest.policies.some((row) => row.code === value.code && row.code !== original?.code))
          throw new Error("Mã chính sách đã tồn tại.")
        if (original) {
          const latestOriginal = latest.policies.find((row) => row.code === original.code)
          if (!latestOriginal || JSON.stringify({ ...latestOriginal, vehicles: policyVehicles(latestOriginal) }) !== JSON.stringify(original))
            throw new Error("Chính sách đã được cập nhật.")
        }
        const conflict = findPolicyOrderConflict(value, latest.policies, original?.code)
        if (conflict) {
          throw new Error(
            `Thứ tự áp dụng ${value.order} bị trùng với chính sách ${conflict.policy.code} (${conflict.policy.name}) đang trùng thời gian hiệu lực cho phương tiện: ${conflict.vehicles.join(", ")}.`,
          )
        }
        return auditRevenue(
          { ...latest, policies: [value, ...latest.policies.filter((row) => row.code !== original?.code)] },
          actor,
          original ? "Sửa chính sách" : "Thêm chính sách",
          access.estate,
          JSON.stringify({ before: original, after: value }),
        )
      })
    ) {
      close()
      notify("Đã lưu chính sách.")
    }
  }

  const policyData = (row: Policy) => {
    const vehicles = policyVehicles(row)
    return {
      "Mã chính sách": row.code,
      "Tên chính sách": row.name,
      "Cách tính": row.kind,
      "Giá trị": formatPolicyValue(row),
      "Thứ tự": row.order,
      "Bên chịu chi phí": row.payer,
      "Bãi áp dụng": row.sites.length ? row.sites.map((id) => siteById(id)?.label).join(", ") : "Tất cả bãi",
      "Phương tiện": vehicles.length ? vehicles.join(", ") : "Tất cả",
      "Từ ngày": dateCell(row.from),
      "Đến ngày": row.until ? dateCell(row.until) : "Vô thời hạn",
      "Trạng thái": statusOf(row, today),
      "Thao tác": "",
    }
  }

  const policyRows = state.policies
    .filter((row) => {
      if (!policyScoped(row)) return false
      const q = normalize(applied.q)
      if (q && !normalize(`${row.code} ${row.name} ${row.payer}`).includes(q)) return false
      if (applied.statuses.length && !applied.statuses.includes(statusOf(row, today))) return false
      if (applied.kinds.length && !applied.kinds.includes(row.kind)) return false
      if (applied.estates.length && row.sites.length && !row.sites.some((id) => applied.estates.includes(siteById(id)?.estate ?? "")))
        return false
      if (applied.sites.length && row.sites.length && !row.sites.some((id) => applied.sites.includes(id))) return false
      const rowVehicles = policyVehicles(row)
      if (applied.vehicles.length && rowVehicles.length && !rowVehicles.some((v) => applied.vehicles.includes(v))) return false
      return true
    })
    .sort((a, b) => a.order - b.order)

  const historyRows = state.audit.filter(
    (row) =>
      (!access.estate || !row.scope || row.scope === access.estate) &&
      (!applied.estates.length || !row.scope || applied.estates.includes(row.scope)) &&
      row.action.includes("chính sách"),
  )

  const hasActiveFilters = Boolean(
    applied.q ||
      applied.estates.length ||
      applied.sites.length ||
      applied.vehicles.length ||
      applied.statuses.length ||
      applied.kinds.length,
  )

  const filteredSites = sites.filter(
    (site) => !filterDraft.estates.length || filterDraft.estates.includes(site.estate),
  )

  const actionsNode = (
    <>
      <ExportButton
        onClick={() =>
          exportFile("ChinhSachMienGiam", () => ({
            "Chính sách": policyRows.map(policyData),
          }))
        }
      />
      {editable && (
        <Button variant="primary" onClick={() => startPolicy()}>
          <Plus size={15} /> Thêm mới
        </Button>
      )}
    </>
  )

  const valueLabel =
    draft?.value.kind === policyTypes[1]
      ? "Số phút miễn (phút)"
      : draft?.value.kind === policyTypes[2]
        ? "Tỷ lệ giảm (1–100%)"
        : "Số tiền giảm (đ)"

  const valueMax =
    draft?.value.kind === policyTypes[1]
      ? 59999
      : draft?.value.kind === policyTypes[2]
        ? 100
        : undefined

  const orderConflict =
    draft &&
    isPositiveMoney(draft.value.order) &&
    isDay(draft.value.from) &&
    (!draft.value.until || (isDay(draft.value.until) && draft.value.until >= draft.value.from))
      ? findPolicyOrderConflict(draft.value, state.policies, draft.original?.code)
      : null

  return (
    <>
      {headerActions?.(actionsNode)}
      <div className="settings-info">
        <Info size={16} />
        <span>
          Chính sách miễn / giảm áp dụng theo thứ tự ưu tiên từ nhỏ đến lớn. Khi không chọn bãi cụ thể, chính sách áp dụng cho tất cả bãi trong phạm vi.
        </span>
      </div>

      <section className="panel">
        {(() => {
          const configChips: VPActiveFilterChip[] = [
            ...(applied.estates.length
              ? [
                  {
                    key: "estate",
                    label: "Công ty PnL",
                    values: applied.estates.map(estateName),
                  },
                ]
              : []),
            ...(applied.sites.length
              ? [
                  {
                    key: "site",
                    label: "Bãi xe",
                    values: applied.sites.map(
                      (id) => sites.find((s) => s.id === id)?.label || id,
                    ),
                  },
                ]
              : []),
            ...(applied.vehicles.length
              ? [
                  {
                    key: "vehicle",
                    label: "Phương tiện",
                    values: applied.vehicles,
                  },
                ]
              : []),
            ...(applied.kinds.length
              ? [
                  {
                    key: "policyKind",
                    label: "Cách tính",
                    values: applied.kinds,
                  },
                ]
              : []),
            ...(applied.statuses.length
              ? [
                  {
                    key: "policyStatus",
                    label: "Trạng thái",
                    values: applied.statuses,
                  },
                ]
              : []),
          ]
          return (
            <>
              <VPToolbar
                left={
                  <VPSearchInput
                    value={applied.q}
                    ariaLabel="Tìm chính sách"
                    placeholder="Mã chính sách, tên chính sách, bên chịu chi phí…"
                    onSearch={(q) => update({ q: q || null, page: null })}
                  />
                }
                right={
                  <>
                    <Button onClick={() => setShowHistory(true)}>
                      <History size={15} /> Lịch sử thay đổi
                      {historyRows.length > 0 && (
                        <span className="tab-counter">{historyRows.length}</span>
                      )}
                    </Button>
                    <VPFilterSheet
                      open={filterOpen}
                      onOpenChange={(next) => {
                        if (next) {
                          setFilterDraft(applied)
                          setScopeNotice("")
                        }
                        setFilterOpen(next)
                      }}
                      activeCount={configChips.length}
                      onReset={() => {
                        setFilterDraft({
                          q: applied.q,
                          estates: [],
                          sites: [],
                          vehicles: [],
                          statuses: [],
                          kinds: [],
                        })
                        setScopeNotice("")
                      }}
                      onApply={() =>
                        applyFilters({ ...filterDraft, q: applied.q })
                      }
                    >
                      <CardLookupMultiFilter
                        label="Công ty PnL"
                        value={filterDraft.estates}
                        allLabel="Tất cả công ty PnL"
                        options={permitted.map((item) => ({
                          value: item.id,
                          label: item.name,
                        }))}
                        onChange={(estates) => {
                          const keptSites = filterDraft.sites.filter((id) =>
                            sites.some(
                              (site) =>
                                site.id === id &&
                                (!estates.length || estates.includes(site.estate)),
                            ),
                          )
                          setScopeNotice(
                            keptSites.length !== filterDraft.sites.length
                              ? "Đã bỏ các bãi xe không thuộc công ty PnL vừa chọn."
                              : "",
                          )
                          setFilterDraft((prev) => ({
                            ...prev,
                            estates,
                            sites: keptSites,
                          }))
                        }}
                      />
                      <CardLookupMultiFilter
                        label="Bãi xe"
                        value={filterDraft.sites}
                        allLabel="Tất cả bãi xe"
                        options={filteredSites.map((site) => ({
                          value: site.id,
                          label: site.label,
                        }))}
                        onChange={(sites) =>
                          setFilterDraft((prev) => ({ ...prev, sites }))
                        }
                      />
                      {scopeNotice ? (
                        <p className="lookup-multi-notice" role="status">
                          {scopeNotice}
                        </p>
                      ) : null}
                      <VPChipMultiSelect
                        label="Trạng thái"
                        value={filterDraft.statuses}
                        options={policyStatuses}
                        onChange={(statuses) =>
                          setFilterDraft((prev) => ({ ...prev, statuses }))
                        }
                      />
                      <VPChipMultiSelect
                        label="Phương tiện"
                        value={filterDraft.vehicles}
                        options={parkingVehicles}
                        onChange={(vehicles) =>
                          setFilterDraft((prev) => ({ ...prev, vehicles }))
                        }
                      />
                      <VPChipMultiSelect
                        label="Cách tính"
                        value={filterDraft.kinds}
                        options={policyTypes}
                        onChange={(kinds) =>
                          setFilterDraft((prev) => ({ ...prev, kinds }))
                        }
                      />
                    </VPFilterSheet>
                  </>
                }
              />
              <VPActiveFilters
                keyword={applied.q}
                chips={configChips}
                onEditFilters={() => {
                  setFilterDraft(applied)
                  setScopeNotice("")
                  setFilterOpen(true)
                }}
                onRemove={(key) => {
                  if (key === "keyword") update({ q: null, page: null })
                  else if (key === "estate")
                    update({ estate: null, site: null, page: null })
                  else update({ [key]: null, page: null })
                }}
                onClearAll={clearFilters}
              />
            </>
          )
        })()}
        <PagedData
          rows={policyRows}
          id={(row) => row.code}
          data={policyData}
          params={params}
          update={update}
          empty={hasActiveFilters ? <NoMatches clear={clearFilters} /> : "Chưa có chính sách miễn / giảm"}
          link={(row, key) => {
            if (key === "Trạng thái") {
              const stateLabel = statusOf(row, today)
              const canEdit = policyEditable(row)
              const actionLabel = row.active ? "Ngưng hoạt động" : "Hoạt động lại"
              return (
                <div className="revenue-policy-status">
                  <button
                    type="button"
                    role="switch"
                    className="revenue-policy-switch"
                    aria-checked={row.active}
                    aria-label={`${actionLabel} chính sách ${row.code}`}
                    title={
                      canEdit
                        ? `${actionLabel} ${row.code}`
                        : "Không có quyền thay đổi trạng thái chính sách này"
                    }
                    disabled={!canEdit}
                    onClick={() => togglePolicy(row)}
                  >
                    <span className="revenue-policy-switch-thumb" aria-hidden="true" />
                  </button>
                  <Badge
                    tone={
                      stateLabel === "Hoạt động"
                        ? "green"
                        : stateLabel === "Sắp áp dụng"
                          ? "amber"
                          : "neutral"
                    }
                  >
                    {stateLabel}
                  </Badge>
                </div>
              )
            }
            if (key === "Mã chính sách" && policyEditable(row)) {
              return <TextLink onClick={() => startPolicy(row)}>{row.code}</TextLink>
            }
            if (key === "Thao tác") {
              return policyEditable(row) ? (
                <div className="op-row-actions">
                  <Button
                    variant="ghost"
                    title="Sửa chính sách"
                    aria-label={`Sửa ${row.code}`}
                    onClick={() => startPolicy(row)}
                  >
                    <Pencil size={14} />
                  </Button>
                </div>
              ) : (
                "—"
              )
            }
            return undefined
          }}
        />
      </section>

      {draft && (
        <Overlay
          wide
          title={draft.original ? `Sửa chính sách · ${draft.original.code}` : "Thêm chính sách miễn / giảm"}
          subtitle="Thiết lập điều kiện áp dụng, cách tính và thời gian hiệu lực của chính sách."
          onClose={closeEditor}
          footer={
            <>
              <Button onClick={closeEditor}>Hủy</Button>
              <Button
                type="submit"
                form="revenue-config-form"
                variant="primary"
                disabled={!!draft.original && !dirty}
              >
                {draft.original ? "Lưu thay đổi" : "Thêm mới"}
              </Button>
            </>
          }
        >
          <Form
            id="revenue-config-form"
            onSubmit={(e) => {
              e.preventDefault()
              saveConfig()
            }}
          >
            <div className="detail-section-heading">
              <Heading level={3}>Thông tin và cách tính</Heading>
            </div>
            <div className="parking-form-grid">
                  <Field label="Mã chính sách" required>
                    <Input
                      autoFocus
                      maxLength={255}
                      value={draft.value.code}
                      disabled={
                        !!draft.original &&
                        ledger.some((row) => row.discounts.some((item) => item.code === draft.original?.code))
                      }
                      onChange={(e) => updateDraft({ code: e.target.value })}
                    />
                  </Field>
                  <Field label="Tên chính sách" required>
                    <Input
                      maxLength={255}
                      value={draft.value.name}
                      onChange={(e) => updateDraft({ name: e.target.value })}
                    />
                  </Field>
                  <Field label="Cách tính" required>
                    <Select
                      value={draft.value.kind}
                      options={[...policyTypes]}
                      onChange={(e) =>
                        updateDraft({
                          kind: e.target.value,
                          value: e.target.value === policyTypes[0] ? 0 : draft.value.value,
                        })
                      }
                    />
                  </Field>
                  {draft.value.kind !== policyTypes[0] && (
                    <Field label={valueLabel} required>
                      <Input
                        type="number"
                        min={1}
                        max={valueMax}
                        value={draft.value.value || ""}
                        onChange={(e) => updateDraft({ value: Number(e.target.value) })}
                      />
                    </Field>
                  )}
                  <Field
                    label="Thứ tự áp dụng"
                    required
                    error={
                      orderConflict
                        ? `Trùng thứ tự ${draft.value.order} với ${orderConflict.policy.code} (${orderConflict.vehicles.join(", ")}) trong khoảng thời gian này`
                        : undefined
                    }
                  >
                    <Input
                      type="number"
                      min={1}
                      value={draft.value.order || ""}
                      onChange={(e) => updateDraft({ order: Number(e.target.value) })}
                    />
                  </Field>
                  <Field label="Bên chịu chi phí" required>
                    <Input
                      maxLength={255}
                      value={draft.value.payer}
                      onChange={(e) => updateDraft({ payer: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="detail-section-heading mt-5">
                  <Heading level={3}>Phạm vi và hiệu lực</Heading>
                </div>
                <div className="parking-form-grid">
                  <Field label="Phương tiện" hint="Không chọn để áp dụng tất cả phương tiện.">
                    <div className="parking-inline mt-1" role="group" aria-label="Phương tiện áp dụng">
                      {parkingVehicles.map((vehicle) => (
                        <label key={vehicle} className="revenue-toggle">
                          <input
                            type="checkbox"
                            checked={draft.value.vehicles.includes(vehicle)}
                            onChange={(e) =>
                              updateDraft({
                                vehicles: e.target.checked
                                  ? [...draft.value.vehicles, vehicle]
                                  : draft.value.vehicles.filter((item) => item !== vehicle),
                              })
                            }
                          />
                          {vehicle}
                        </label>
                      ))}
                    </div>
                  </Field>
                  <div className="field">
                    <span className="field-label">Trạng thái</span>
                    <div className="revenue-policy-switch-row">
                      <button
                        type="button"
                        role="switch"
                        className="revenue-policy-switch"
                        aria-checked={draft.value.active}
                        aria-label="Trạng thái chính sách"
                        onClick={() => updateDraft({ active: !draft.value.active })}
                      >
                        <span className="revenue-policy-switch-thumb" aria-hidden="true" />
                      </button>
                      <Badge tone={draft.value.active ? "green" : "neutral"}>
                        {draft.value.active ? "Hoạt động" : "Ngưng hoạt động"}
                      </Badge>
                    </div>
                  </div>
                  <Field label="Từ ngày" required>
                    <Input
                      type="date"
                      value={draft.value.from}
                      onChange={(e) => updateDraft({ from: e.target.value })}
                    />
                  </Field>
                  <Field label="Đến ngày" hint="Để trống nếu vô thời hạn.">
                    <Input
                      type="date"
                      min={draft.value.from}
                      value={draft.value.until}
                      onChange={(e) => updateDraft({ until: e.target.value })}
                    />
                  </Field>
                  <div className="op-full">
                    <Field
                      label="Bãi áp dụng"
                      hint={access.estate ? "Chọn các bãi được phân quyền." : "Để trống để áp dụng tất cả bãi."}
                    >
                      <Input
                        type="search"
                        placeholder="Tìm bãi xe…"
                        value={siteSearch}
                        onChange={(e) => setSiteSearch(e.target.value)}
                      />
                    </Field>
                    <div className="parking-inline mt-2">
                      {sites
                        .filter((site) => normalize(site.label).includes(normalize(siteSearch)))
                        .map((site) => (
                          <label key={site.id} className="revenue-toggle">
                            <input
                              type="checkbox"
                              checked={draft.value.sites.includes(site.id)}
                              onChange={(e) =>
                                updateDraft({
                                  sites: e.target.checked
                                    ? [...draft.value.sites, site.id]
                                    : draft.value.sites.filter((id) => id !== site.id),
                                })
                              }
                            />
                            {site.label}
                          </label>
                        ))}
                    </div>
                  </div>
                  <div className="op-full">
                    <Field label="Mô tả">
                      <Textarea
                        rows={3}
                        maxLength={500}
                        value={draft.value.note}
                        onChange={(e) => updateDraft({ note: e.target.value })}
                      />
                      <span className="character-count">{draft.value.note.length}/500</span>
                    </Field>
                  </div>
                </div>
            {error && (
              <div className="parking-banner error mt-4" role="alert">
                {error}
              </div>
            )}
          </Form>
        </Overlay>
      )}

      {discard && (
        <Overlay
          title="Bạn có thay đổi chưa lưu"
          onClose={() => setDiscard(false)}
          dismissOnBackdrop={false}
          footer={
            <>
              <Button autoFocus onClick={() => setDiscard(false)}>
                Ở lại
              </Button>
              <Button variant="primary" onClick={close}>
                Bỏ thay đổi
              </Button>
            </>
          }
        >
          Rời đi sẽ mất các thay đổi này.
        </Overlay>
      )}

      {showHistory && (
        <Overlay
          drawer
          title="Lịch sử thay đổi"
          subtitle="Các thay đổi chính sách miễn / giảm."
          onClose={() => setShowHistory(false)}
          footer={<Button onClick={() => setShowHistory(false)}>Đóng</Button>}
        >
          {historyRows.length ? (
            historyRows.map((row, index) => (
              <div className="parking-history-entry" key={index}>
                <strong>
                  {row.action}
                  {row.scope ? ` · ${estateName(row.scope)}` : ""}
                </strong>
                <span>
                  {row.actor} · {displayTime(row.at)}
                </span>
                {renderAuditDetail(row.detail)}
              </div>
            ))
          ) : (
            <div className="parking-empty">Chưa có thay đổi</div>
          )}
        </Overlay>
      )}
    </>
  )
}
