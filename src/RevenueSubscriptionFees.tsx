import { useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import { History, Info, Pencil, Plus } from "lucide-react"
import { Badge, Button, Field, Form, Heading, Input, Overlay, Select, Textarea } from "./ui"
import { date, estates, fmt, normalize } from "./data"
import { allowedSites, displayTime, parkingSites, siteById, vnNow, vnToday } from "./parking-model"
import { ExportButton, NoMatches, TextLink } from "./parking-ui"
import { auditRevenue, dateCell, estateName, revenueWrite } from "./revenue-model"
import { PagedData } from "./RevenueOperations"
import type { RevenueOperationProps } from "./RevenueOperations"
import {
  findSubscriptionFeeConflicts,
  normalizeSubscriptionFees,
  subscriptionFeeGroups,
  subscriptionFeeStatuses,
  subscriptionFeeStatus,
  subscriptionFeeTaxSplit,
  subscriptionFeeVatOptions,
  subscriptionFeeVehicleLabel,
  subscriptionFeeVehicles,
  validateSubscriptionFeeRule,
} from "./revenue-subscription-fees"
import type {
  SubscriptionFeeGroup,
  SubscriptionFeeRule,
  SubscriptionFeeVehicleCode,
} from "./revenue-subscription-fees"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"
import CardLookupMultiFilter from "./CardLookupMultiFilter"

type Draft = { value: SubscriptionFeeRule; original?: SubscriptionFeeRule }

const splitParam = (value: string | null) => (value ? value.split("|").filter(Boolean) : [])

const statusOrder: Record<string, number> = {
  "Đang áp dụng": 0,
  "Sắp áp dụng": 1,
  "Hết hiệu lực": 2,
  "Ngưng hoạt động": 3,
}

const auditFieldLabels: Record<string, string> = {
  code: "Mã biểu phí",
  name: "Tên biểu phí",
  sites: "Bãi áp dụng",
  siteId: "Bãi xe",
  group: "Nhóm thuê bao",
  vehicleCode: "Loại phương tiện",
  monthlyFee: "Đơn giá / tháng",
  vatRate: "Thuế suất VAT",
  from: "Hiệu lực từ",
  until: "Đến ngày",
  active: "Trạng thái",
  note: "Ghi chú",
}

export function RevenueSubscriptionFees({
  state,
  access,
  params,
  update,
  actor,
  save,
  notify,
  exportFile,
  parkingLots,
  onDirty,
  headerActions,
}: RevenueOperationProps & {
  onDirty: (dirty: boolean) => void
  headerActions?: (actions: ReactNode) => ReactNode
}) {
  const sites = allowedSites(access)
  const permitted = estates.filter((item) => sites.some((site) => site.estate === item.id))
  const editable = revenueWrite(access, "subscriptionFee")
  const [draft, setDraft] = useState<Draft | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [error, setError] = useState("")
  const [siteSearch, setSiteSearch] = useState("")
  const [scopeNotice, setScopeNotice] = useState("")
  const [filterOpen, setFilterOpen] = useState(false)

  const today = vnToday()
  const rules = useMemo(
    () => normalizeSubscriptionFees(state.subscriptionFees),
    [state.subscriptionFees],
  )
  const siteIdSet = useMemo(() => new Set(sites.map((site) => site.id)), [sites])

  const siteLabelOf = (siteId: string) => {
    const customName = parkingLots?.find((lot) => lot.id === siteId)?.name?.trim()
    const info = siteById(siteId)
    if (customName && info) {
      const short = estates.find((item) => item.id === info.estate)?.short ?? info.estate
      return `${customName} · ${short}`
    }
    return info?.label ?? siteId
  }

  const formatAuditField = (key: string, value: unknown): string => {
    if (value === undefined || value === null || value === "") {
      if (key === "until") return "Vô thời hạn"
      return "Chưa khai báo"
    }
    if (key === "active") return value ? "Hoạt động" : "Ngưng hoạt động"
    if (key === "sites" && Array.isArray(value)) {
      return value.length ? value.map((id) => siteLabelOf(String(id))).join(", ") : "Chưa chọn bãi"
    }
    if (key === "siteId") return siteLabelOf(String(value))
    if (key === "vehicleCode") return subscriptionFeeVehicleLabel(String(value))
    if (key === "monthlyFee") {
      const amount = Number(value)
      return amount === 0 ? "Miễn phí (0 ₫)" : `${fmt(amount)} ₫`
    }
    if (key === "vatRate") return `${value}%`
    if (key === "from" || key === "until") return date(String(value))
    return String(value)
  }

  const renderAuditDetail = (detail: string): ReactNode => {
    try {
      const parsed = JSON.parse(detail) as {
        before?: Record<string, unknown>
        after?: Record<string, unknown>
      }
      if (!parsed || typeof parsed !== "object" || (!parsed.before && !parsed.after)) {
        return <span className="muted">{detail}</span>
      }
      const keys = Object.keys(auditFieldLabels).filter(
        (key) => (parsed.before && key in parsed.before) || (parsed.after && key in parsed.after),
      )
      const changes =
        parsed.before && parsed.after
          ? keys.filter((key) => JSON.stringify(parsed.before?.[key]) !== JSON.stringify(parsed.after?.[key]))
          : keys.filter((key) => parsed.after?.[key] !== undefined && parsed.after?.[key] !== "")
      return (
        <>
          {changes.map((key) => (
            <div key={key}>
              <span className="muted">{auditFieldLabels[key]}:</span>{" "}
              {parsed.before ? (
                <>
                  {formatAuditField(key, parsed.before[key])} →{" "}
                  <strong>{formatAuditField(key, parsed.after?.[key])}</strong>
                </>
              ) : (
                <strong>{formatAuditField(key, parsed.after?.[key])}</strong>
              )}
            </div>
          ))}
        </>
      )
    } catch {
      return <span className="muted">{detail}</span>
    }
  }

  const applied = {
    q: params.get("q")?.slice(0, 100) || "",
    estates: splitParam(params.get("estate")),
    sites: splitParam(params.get("site")),
    groups: splitParam(params.get("subGroup")),
    vehicles: splitParam(params.get("subVehicle")),
    statuses: splitParam(params.get("subStatus")),
  }
  const appliedSignature = JSON.stringify(applied)
  const [filterDraft, setFilterDraft] = useState(applied)
  useEffect(() => {
    setFilterDraft(JSON.parse(appliedSignature))
    setScopeNotice("")
  }, [appliedSignature])

  const applyFilters = (next = filterDraft) =>
    update({
      q: next.q || null,
      estate: next.estates.length ? next.estates.join("|") : null,
      site: next.sites.length ? next.sites.join("|") : null,
      subGroup: next.groups.length ? next.groups.join("|") : null,
      subVehicle: next.vehicles.length ? next.vehicles.join("|") : null,
      subStatus: next.statuses.length ? next.statuses.join("|") : null,
      page: null,
    })

  const clearFilters = () => {
    const empty = {
      q: "",
      estates: [] as string[],
      sites: [] as string[],
      groups: [] as string[],
      vehicles: [] as string[],
      statuses: [] as string[],
    }
    setFilterDraft(empty)
    setScopeNotice("")
    applyFilters(empty)
  }

  const ruleScopeOf = (siteIds: readonly string[]) => {
    const ruleEstates = [...new Set(siteIds.map((id) => siteById(id)?.estate).filter(Boolean))]
    return ruleEstates.length === 1 ? (ruleEstates[0] as string) : access.estate
  }

  const formatRuleSites = (siteIds: readonly string[]) => {
    if (!siteIds.length) return "Chưa chọn bãi"
    if (siteIds.length === parkingSites.length && parkingSites.length > 2) {
      return `Tất cả bãi (${siteIds.length})`
    }
    if (siteIds.length <= 2) return siteIds.map(siteLabelOf).join(", ")
    return `${siteIds.slice(0, 2).map(siteLabelOf).join(", ")} (+${siteIds.length - 2} bãi)`
  }

  const close = () => {
    setDraft(null)
    onDirty(false)
    setDiscard(false)
    setError("")
    setSiteSearch("")
  }

  const startRule = (value?: SubscriptionFeeRule) => {
    setError("")
    setSiteSearch("")
    const defaultSites = applied.sites.length
      ? sites.filter((site) => applied.sites.includes(site.id)).map((site) => site.id)
      : applied.estates.length
        ? sites.filter((site) => applied.estates.includes(site.estate)).map((site) => site.id)
        : []
    const original = value ? { ...value, sites: [...value.sites] } : undefined
    setDraft({
      value: original
        ? { ...original, sites: [...original.sites] }
        : {
            id: `subfee-${crypto.randomUUID()}`,
            code: "",
            name: "",
            sites: defaultSites,
            group: (applied.groups[0] as SubscriptionFeeGroup) || "Cư dân",
            vehicleCode: (applied.vehicles[0] as SubscriptionFeeVehicleCode) || "CAR",
            monthlyFee: 0,
            vatRate: 10,
            from: today,
            until: "",
            active: true,
            note: "",
            updatedAt: vnNow(),
            updatedBy: actor,
          },
      original,
    })
  }

  const updateDraft = (change: Partial<SubscriptionFeeRule>) => {
    if (!draft) return
    setDraft({ ...draft, value: { ...draft.value, ...change } })
    onDirty(true)
  }

  const dirty = !!draft && JSON.stringify(draft.value) !== JSON.stringify(draft.original)
  const closeEditor = () => {
    if (dirty) setDiscard(true)
    else close()
  }

  const ruleScoped = (row: SubscriptionFeeRule) => row.sites.some((id) => siteIdSet.has(id))
  const ruleEditable = (row: SubscriptionFeeRule) =>
    editable && row.sites.length > 0 && row.sites.every((id) => siteIdSet.has(id))

  const toggleRule = (row: SubscriptionFeeRule) => {
    if (!ruleEditable(row)) return
    const nextActive = !row.active
    if (
      save((latest) => {
        const list = normalizeSubscriptionFees(latest.subscriptionFees)
        const current = list.find((item) => item.id === row.id)
        if (!current || current.active !== row.active || !ruleEditable(current)) {
          throw new Error("Biểu phí đã thay đổi.")
        }
        const value: SubscriptionFeeRule = {
          ...current,
          active: nextActive,
          updatedAt: vnNow(),
          updatedBy: actor,
        }
        if (nextActive) {
          const conflicts = findSubscriptionFeeConflicts(value, list, current.id)
          if (conflicts.length) {
            const details = conflicts
              .map((item) => `${item.rule.code} (${item.siteIds.map(siteLabelOf).join(", ")})`)
              .join("; ")
            throw new Error(
              `Không thể bật lại: trùng thời gian hiệu lực với ${details} cho nhóm thuê bao "${value.group}" và phương tiện "${subscriptionFeeVehicleLabel(value.vehicleCode)}".`,
            )
          }
        }
        return auditRevenue(
          {
            ...latest,
            subscriptionFees: list.map((item) => (item.id === current.id ? value : item)),
          },
          actor,
          nextActive ? `Bật biểu phí thuê bao · ${current.code}` : `Ngưng biểu phí thuê bao · ${current.code}`,
          ruleScopeOf(current.sites),
          JSON.stringify({ before: current, after: value }),
        )
      })
    ) {
      notify(nextActive ? `Đã bật biểu phí ${row.code}.` : `Đã ngưng biểu phí ${row.code}.`)
    }
  }

  const saveRule = () => {
    if (!draft || !editable || (draft.original && !dirty)) return
    const original = draft.original
    const rawSites = [...new Set(draft.value.sites.map((id) => id.trim()).filter(Boolean))]
    const orderedKnown = sites.map((site) => site.id).filter((id) => rawSites.includes(id))
    const unknownSites = rawSites.filter((id) => !siteIdSet.has(id))
    const value: SubscriptionFeeRule = {
      ...draft.value,
      code: draft.value.code.trim().toUpperCase(),
      name: draft.value.name.trim(),
      sites: [...orderedKnown, ...unknownSites],
      note: draft.value.note.trim(),
      updatedAt: vnNow(),
      updatedBy: actor,
    }
    const localError = validateSubscriptionFeeRule(value, rules, siteIdSet, original?.id, siteLabelOf)
    if (localError) {
      setError(localError)
      return
    }
    if (
      save((latest) => {
        const list = normalizeSubscriptionFees(latest.subscriptionFees)
        if (original) {
          const current = list.find((item) => item.id === original.id)
          if (!current || JSON.stringify(current) !== JSON.stringify(original)) {
            throw new Error("Biểu phí đã được cập nhật.")
          }
        }
        const err = validateSubscriptionFeeRule(value, list, siteIdSet, original?.id, siteLabelOf)
        if (err) throw new Error(err)
        return auditRevenue(
          {
            ...latest,
            subscriptionFees: [value, ...list.filter((item) => item.id !== original?.id)],
          },
          actor,
          original ? "Sửa biểu phí thuê bao" : "Thêm biểu phí thuê bao",
          ruleScopeOf(value.sites),
          JSON.stringify({ before: original, after: value }),
        )
      })
    ) {
      close()
      notify("Đã lưu biểu phí thuê bao.")
    }
  }

  const filteredRules = useMemo(
    () =>
      rules
        .filter((row) => {
          if (!ruleScoped(row)) return false
          const q = normalize(applied.q)
          if (
            q &&
            !normalize(
              `${row.code} ${row.name} ${row.group} ${subscriptionFeeVehicleLabel(row.vehicleCode)} ${row.sites.map(siteLabelOf).join(" ")}`,
            ).includes(q)
          ) {
            return false
          }
          if (applied.estates.length) {
            if (!row.sites.some((id) => applied.estates.includes(siteById(id)?.estate ?? ""))) {
              return false
            }
          }
          if (applied.sites.length && !row.sites.some((id) => applied.sites.includes(id))) return false
          if (applied.groups.length && !applied.groups.includes(row.group)) return false
          if (applied.vehicles.length && !applied.vehicles.includes(row.vehicleCode)) return false
          if (applied.statuses.length && !applied.statuses.includes(subscriptionFeeStatus(row, today))) {
            return false
          }
          return true
        })
        .sort(
          (a, b) =>
            (statusOrder[subscriptionFeeStatus(a, today)] ?? 9) -
              (statusOrder[subscriptionFeeStatus(b, today)] ?? 9) ||
            (a.sites[0] ?? "").localeCompare(b.sites[0] ?? "") ||
            a.group.localeCompare(b.group, "vi") ||
            a.vehicleCode.localeCompare(b.vehicleCode) ||
            a.code.localeCompare(b.code),
        ),
    [rules, applied, today, siteIdSet, parkingLots],
  )

  const ruleData = (row: SubscriptionFeeRule) => {
    const split = subscriptionFeeTaxSplit(row.monthlyFee, row.vatRate)
    return {
      "Mã biểu phí": row.code,
      "Bãi áp dụng": formatRuleSites(row.sites),
      "Nhóm thuê bao": row.group,
      "Loại phương tiện": subscriptionFeeVehicleLabel(row.vehicleCode),
      "Đơn giá / tháng (₫)": row.monthlyFee === 0 ? "Miễn phí" : fmt(row.monthlyFee),
      "VAT": `${row.vatRate}%`,
      "Chưa VAT (₫)": split.net,
      "Từ ngày": dateCell(row.from),
      "Đến ngày": row.until ? dateCell(row.until) : "Vô thời hạn",
      "Trạng thái": subscriptionFeeStatus(row, today),
      "Thao tác": "",
    }
  }

  const ruleExportData = (row: SubscriptionFeeRule) => {
    const split = subscriptionFeeTaxSplit(row.monthlyFee, row.vatRate)
    const ruleEstates = [
      ...new Set(
        row.sites
          .map((id) => siteById(id)?.estate)
          .filter((id): id is string => Boolean(id)),
      ),
    ]
    return {
      "Mã biểu phí": row.code,
      "Tên biểu phí": row.name,
      "Công ty PnL": ruleEstates.map(estateName).join(", "),
      "Bãi áp dụng": row.sites.map(siteLabelOf).join(", "),
      "Số bãi áp dụng": row.sites.length,
      "Nhóm thuê bao": row.group,
      "Loại phương tiện": subscriptionFeeVehicleLabel(row.vehicleCode),
      "Đơn giá / tháng (₫)": row.monthlyFee,
      "VAT (%)": row.vatRate,
      "Chưa VAT (₫)": split.net,
      "Tiền VAT (₫)": split.vat,
      "Từ ngày": dateCell(row.from),
      "Đến ngày": row.until ? dateCell(row.until) : "Vô thời hạn",
      "Trạng thái": subscriptionFeeStatus(row, today),
      "Ghi chú": row.note,
    }
  }

  const historyRows = state.audit.filter(
    (row) =>
      (!access.estate || !row.scope || row.scope === access.estate) &&
      (!applied.estates.length || !row.scope || applied.estates.includes(row.scope)) &&
      row.action.toLowerCase().includes("biểu phí thuê bao"),
  )

  const hasActiveFilters = Boolean(
    applied.q ||
      applied.estates.length ||
      applied.sites.length ||
      applied.groups.length ||
      applied.vehicles.length ||
      applied.statuses.length,
  )

  const filteredSites = sites.filter(
    (site) => !filterDraft.estates.length || filterDraft.estates.includes(site.estate),
  )

  const actionsNode = (
    <>
      <ExportButton
        onClick={() =>
          exportFile("BieuPhiThueBao", () => ({
            "Biểu phí thuê bao": filteredRules.map(ruleExportData),
          }))
        }
      />
      {editable && (
        <Button variant="primary" onClick={() => startRule()}>
          <Plus size={15} /> Thêm biểu phí
        </Button>
      )}
    </>
  )

  const visibleModalSites = sites.filter((site) =>
    normalize(siteLabelOf(site.id)).includes(normalize(siteSearch)),
  )
  const allVisibleSelected =
    visibleModalSites.length > 0 &&
    visibleModalSites.every((site) => draft?.value.sites.includes(site.id))

  const liveConflicts =
    draft &&
    draft.value.active &&
    draft.value.sites.length > 0 &&
    isDayValue(draft.value.from) &&
    (!draft.value.until || (isDayValue(draft.value.until) && draft.value.until >= draft.value.from))
      ? findSubscriptionFeeConflicts(draft.value, rules, draft.original?.id)
      : []
  const conflictingSiteIds = new Set(liveConflicts.flatMap((item) => item.siteIds))

  const draftSplit = draft
    ? subscriptionFeeTaxSplit(Number(draft.value.monthlyFee) || 0, Number(draft.value.vatRate) || 0)
    : { net: 0, vat: 0 }

  return (
    <>
      {headerActions ? (
        headerActions(actionsNode)
      ) : (
        <div className="op-heading-actions">{actionsNode}</div>
      )}
      <div className="settings-info">
        <Info size={16} />
        <span>
          Biểu phí thuê bao là căn cứ tính phí thuê bao hàng tháng trên phần mềm TGX Parking trước khi đồng bộ lên SAP. Một biểu phí có thể áp dụng cho <strong>một hoặc nhiều bãi xe</strong>; trong cùng thời gian hiệu lực, mỗi tổ hợp <strong>Bãi xe · Nhóm thuê bao · Loại phương tiện</strong> chỉ có tối đa một biểu phí đang hoạt động.
        </span>
      </div>

      <section className="panel">
        {(() => {
          const chips: VPActiveFilterChip[] = [
            ...(applied.estates.length
              ? [{ key: "estate", label: "Công ty PnL", values: applied.estates.map(estateName) }]
              : []),
            ...(applied.sites.length
              ? [{ key: "site", label: "Bãi xe", values: applied.sites.map(siteLabelOf) }]
              : []),
            ...(applied.groups.length
              ? [{ key: "subGroup", label: "Nhóm thuê bao", values: applied.groups }]
              : []),
            ...(applied.vehicles.length
              ? [
                  {
                    key: "subVehicle",
                    label: "Loại phương tiện",
                    values: applied.vehicles.map(subscriptionFeeVehicleLabel),
                  },
                ]
              : []),
            ...(applied.statuses.length
              ? [{ key: "subStatus", label: "Trạng thái", values: applied.statuses }]
              : []),
          ]
          return (
            <>
              <VPToolbar
                left={
                  <VPSearchInput
                    value={applied.q}
                    ariaLabel="Tìm biểu phí thuê bao"
                    placeholder="Mã biểu phí, tên, nhóm thuê bao, bãi xe…"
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
                      activeCount={chips.length}
                      onReset={() => {
                        setFilterDraft({
                          q: applied.q,
                          estates: [],
                          sites: [],
                          groups: [],
                          vehicles: [],
                          statuses: [],
                        })
                        setScopeNotice("")
                      }}
                      onApply={() => applyFilters({ ...filterDraft, q: applied.q })}
                    >
                      <CardLookupMultiFilter
                        label="Công ty PnL"
                        value={filterDraft.estates}
                        allLabel="Tất cả công ty PnL"
                        options={permitted.map((item) => ({ value: item.id, label: item.name }))}
                        onChange={(nextEstates) => {
                          const keptSites = filterDraft.sites.filter((id) =>
                            sites.some(
                              (site) =>
                                site.id === id &&
                                (!nextEstates.length || nextEstates.includes(site.estate)),
                            ),
                          )
                          setScopeNotice(
                            keptSites.length !== filterDraft.sites.length
                              ? "Đã bỏ các bãi xe không thuộc công ty PnL vừa chọn."
                              : "",
                          )
                          setFilterDraft((prev) => ({
                            ...prev,
                            estates: nextEstates,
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
                          label: siteLabelOf(site.id),
                        }))}
                        onChange={(nextSites) =>
                          setFilterDraft((prev) => ({ ...prev, sites: nextSites }))
                        }
                      />
                      {scopeNotice ? (
                        <p className="lookup-multi-notice" role="status">
                          {scopeNotice}
                        </p>
                      ) : null}
                      <VPChipMultiSelect
                        label="Nhóm thuê bao"
                        value={filterDraft.groups}
                        options={subscriptionFeeGroups}
                        onChange={(groups) =>
                          setFilterDraft((prev) => ({ ...prev, groups }))
                        }
                      />
                      <VPChipMultiSelect
                        label="Loại phương tiện"
                        value={filterDraft.vehicles}
                        options={subscriptionFeeVehicles.map((item) => ({
                          value: item.code,
                          label: item.label,
                        }))}
                        onChange={(vehicles) =>
                          setFilterDraft((prev) => ({ ...prev, vehicles }))
                        }
                      />
                      <VPChipMultiSelect
                        label="Trạng thái"
                        value={filterDraft.statuses}
                        options={subscriptionFeeStatuses}
                        onChange={(statuses) =>
                          setFilterDraft((prev) => ({ ...prev, statuses }))
                        }
                      />
                    </VPFilterSheet>
                  </>
                }
              />
              <VPActiveFilters
                keyword={applied.q}
                chips={chips}
                onEditFilters={() => {
                  setFilterDraft(applied)
                  setScopeNotice("")
                  setFilterOpen(true)
                }}
                onRemove={(key) => {
                  if (key === "keyword") update({ q: null, page: null })
                  else if (key === "estate") update({ estate: null, site: null, page: null })
                  else update({ [key]: null, page: null })
                }}
                onClearAll={clearFilters}
              />
            </>
          )
        })()}

        <PagedData
          rows={filteredRules}
          id={(row) => row.id}
          data={ruleData}
          params={params}
          update={update}
          empty={
            hasActiveFilters ? (
              <NoMatches clear={clearFilters} />
            ) : (
              "Chưa có biểu phí thuê bao"
            )
          }
          link={(row, key) => {
            if (key === "Trạng thái") {
              const stateLabel = subscriptionFeeStatus(row, today)
              const canEdit = ruleEditable(row)
              const actionLabel = row.active ? "Ngưng hoạt động" : "Hoạt động lại"
              return (
                <div className="revenue-policy-status">
                  <button
                    type="button"
                    role="switch"
                    className="revenue-policy-switch"
                    aria-checked={row.active}
                    aria-label={`${actionLabel} biểu phí ${row.code}`}
                    title={
                      canEdit
                        ? `${actionLabel} ${row.code}`
                        : "Không có quyền thay đổi trạng thái biểu phí này"
                    }
                    disabled={!canEdit}
                    onClick={() => toggleRule(row)}
                  >
                    <span className="revenue-policy-switch-thumb" aria-hidden="true" />
                  </button>
                  <Badge
                    tone={
                      stateLabel === "Đang áp dụng"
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
            if (key === "Bãi áp dụng" && row.sites.length > 2) {
              return (
                <span title={row.sites.map(siteLabelOf).join(", ")}>
                  {formatRuleSites(row.sites)}
                </span>
              )
            }
            if (key === "Mã biểu phí" && ruleEditable(row)) {
              return <TextLink onClick={() => startRule(row)}>{row.code}</TextLink>
            }
            if (key === "Thao tác") {
              return ruleEditable(row) ? (
                <div className="op-row-actions">
                  <Button
                    variant="ghost"
                    title="Sửa biểu phí"
                    aria-label={`Sửa ${row.code}`}
                    onClick={() => startRule(row)}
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
          title={
            draft.original
              ? `Sửa biểu phí thuê bao · ${draft.original.code}`
              : "Thêm biểu phí thuê bao"
          }
          subtitle="Thiết lập đơn giá thuê bao tháng cho một hoặc nhiều bãi xe theo nhóm thuê bao và loại phương tiện."
          onClose={closeEditor}
          footer={
            <>
              <Button onClick={closeEditor}>Hủy</Button>
              <Button
                type="submit"
                form="subscription-fee-form"
                variant="primary"
                disabled={!!draft.original && !dirty}
              >
                {draft.original ? "Lưu thay đổi" : "Thêm mới"}
              </Button>
            </>
          }
        >
          <Form
            id="subscription-fee-form"
            onSubmit={(e) => {
              e.preventDefault()
              saveRule()
            }}
          >
            <div className="detail-section-heading">
              <Heading level={3}>Phạm vi áp dụng</Heading>
            </div>
            <div className="parking-form-grid">
              <Field label="Mã biểu phí" required>
                <Input
                  autoFocus
                  maxLength={50}
                  placeholder="VD: BPTB-VH-CD-OTO"
                  value={draft.value.code}
                  onChange={(e) => updateDraft({ code: e.target.value })}
                />
              </Field>
              <Field label="Tên biểu phí" required>
                <Input
                  maxLength={255}
                  placeholder="VD: Cư dân · Ô tô (xăng/dầu)"
                  value={draft.value.name}
                  onChange={(e) => updateDraft({ name: e.target.value })}
                />
              </Field>
              <Field label="Nhóm thuê bao" required>
                <Select
                  value={draft.value.group}
                  options={[...subscriptionFeeGroups]}
                  onChange={(e) =>
                    updateDraft({ group: e.target.value as SubscriptionFeeGroup })
                  }
                />
              </Field>
              <Field label="Loại phương tiện" required>
                <Select
                  value={draft.value.vehicleCode}
                  options={subscriptionFeeVehicles.map((item) => ({
                    value: item.code,
                    label: item.label,
                  }))}
                  onChange={(e) =>
                    updateDraft({
                      vehicleCode: e.target.value as SubscriptionFeeVehicleCode,
                    })
                  }
                />
              </Field>
              <div className="field">
                <span className="field-label">Trạng thái</span>
                <div className="revenue-policy-switch-row">
                  <button
                    type="button"
                    role="switch"
                    className="revenue-policy-switch"
                    aria-checked={draft.value.active}
                    aria-label="Trạng thái biểu phí"
                    onClick={() => updateDraft({ active: !draft.value.active })}
                  >
                    <span className="revenue-policy-switch-thumb" aria-hidden="true" />
                  </button>
                  <Badge tone={draft.value.active ? "green" : "neutral"}>
                    {draft.value.active ? "Đang hoạt động" : "Ngưng hoạt động"}
                  </Badge>
                </div>
              </div>
              <div className="op-full">
                <Field
                  label={`Bãi xe áp dụng (${draft.value.sites.length}/${sites.length})`}
                  required
                  hint="Chọn một hoặc nhiều bãi xe áp dụng chung biểu phí này."
                >
                  <Input
                    type="search"
                    placeholder="Tìm bãi xe…"
                    value={siteSearch}
                    onChange={(e) => setSiteSearch(e.target.value)}
                  />
                </Field>
                <div className="parking-inline mt-2">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      const visibleIds = visibleModalSites.map((site) => site.id)
                      updateDraft({
                        sites: allVisibleSelected
                          ? draft.value.sites.filter((id) => !visibleIds.includes(id))
                          : [...new Set([...draft.value.sites, ...visibleIds])],
                      })
                    }}
                  >
                    {allVisibleSelected
                      ? siteSearch
                        ? "Bỏ chọn kết quả tìm"
                        : "Bỏ chọn tất cả"
                      : siteSearch
                        ? `Chọn tất cả kết quả (${visibleModalSites.length})`
                        : `Chọn tất cả (${visibleModalSites.length})`}
                  </Button>
                  {draft.value.sites.length > 0 && !allVisibleSelected && (
                    <Button variant="ghost" onClick={() => updateDraft({ sites: [] })}>
                      Bỏ chọn hết
                    </Button>
                  )}
                </div>
                <div
                  className="parking-inline mt-2"
                  role="group"
                  aria-label="Bãi xe áp dụng"
                >
                  {visibleModalSites.length ? (
                    visibleModalSites.map((site) => {
                      const checked = draft.value.sites.includes(site.id)
                      const isConflicting = checked && conflictingSiteIds.has(site.id)
                      return (
                        <label key={site.id} className="revenue-toggle">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              updateDraft({
                                sites: e.target.checked
                                  ? [...new Set([...draft.value.sites, site.id])]
                                  : draft.value.sites.filter((id) => id !== site.id),
                              })
                            }
                          />
                          <span>{siteLabelOf(site.id)}</span>
                          {isConflicting && <Badge tone="red">Trùng hiệu lực</Badge>}
                        </label>
                      )
                    })
                  ) : (
                    <span className="muted">Không tìm thấy bãi xe phù hợp.</span>
                  )}
                </div>
              </div>
            </div>

            <div className="detail-section-heading mt-5">
              <Heading level={3}>Đơn giá, VAT và hiệu lực</Heading>
            </div>
            <div className="parking-form-grid">
              <Field
                label="Đơn giá / tháng (đã gồm VAT, ₫)"
                required
                hint={`Chưa VAT: ${fmt(draftSplit.net)} ₫ · Tiền VAT (${draft.value.vatRate}%): ${fmt(draftSplit.vat)} ₫`}
              >
                <Input
                  type="number"
                  min={0}
                  max={100000000}
                  step={1000}
                  value={draft.value.monthlyFee}
                  onChange={(e) =>
                    updateDraft({
                      monthlyFee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                />
              </Field>
              <Field label="Thuế suất VAT (%)" required>
                <Select
                  value={String(draft.value.vatRate)}
                  options={subscriptionFeeVatOptions.map((rate) => ({
                    value: String(rate),
                    label: `${rate}%`,
                  }))}
                  onChange={(e) => updateDraft({ vatRate: Number(e.target.value) })}
                />
              </Field>
              <Field label="Hiệu lực từ" required>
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
                <Field label="Ghi chú">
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

            {liveConflicts.length > 0 && (
              <div className="parking-banner error mt-4" role="alert">
                {liveConflicts.length === 1
                  ? `Trùng thời gian hiệu lực với biểu phí ${liveConflicts[0].rule.code} (${liveConflicts[0].rule.name}) tại bãi ${liveConflicts[0].siteIds.map(siteLabelOf).join(", ")} cho nhóm thuê bao "${draft.value.group}" và phương tiện "${subscriptionFeeVehicleLabel(draft.value.vehicleCode)}".`
                  : `Đang trùng thời gian hiệu lực với ${liveConflicts.length} biểu phí cho nhóm thuê bao "${draft.value.group}" và phương tiện "${subscriptionFeeVehicleLabel(draft.value.vehicleCode)}": ${liveConflicts.map((item) => `${item.rule.code} (${item.siteIds.map(siteLabelOf).join(", ")})`).join("; ")}.`}
              </div>
            )}
            {error && liveConflicts.length === 0 && (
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
          subtitle="Các thay đổi biểu phí thuê bao theo bãi xe."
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

function isDayValue(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}
