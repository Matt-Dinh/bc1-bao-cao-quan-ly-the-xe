import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Info, Search } from "lucide-react"
import { Button, Field, Heading, Input, Select } from "./ui"
import ReportPeriodFields from "./ReportPeriodFields"
import CardLookupMultiFilter from "./CardLookupMultiFilter"
import {
  VPActiveFilters,
  VPChipSingleSelect,
  VPFilterSheet,
  VPQuickRangeTabs,
  VPSearchInput,
  VPToolbar,
  matchStandardPreset,
  standardPeriodPresets,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"
import { tripLookupScope, tripLookupScopeKeys, tripLookupValue, tripLookupValues } from "./parking-lookup"
import { date, estates, fmt } from "./data"
import { cardRegionOptions, regionName, siteRegionCode } from "./card-regions"
import { allowedSites, defaultParkingFilters, expandTripVehicleSelection, hasLookupHours, parkingVehicles, periodError, tripLookupMode, tripVehicleTypeOptions } from "./parking-model"
import type { ParkingAccess, ParkingFilters } from "./parking-model"

export const numberText = (value: number | null | undefined, digits = 0) =>
  value == null
    ? "—"
    : value.toLocaleString("vi-VN", {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      })
export const pct = (value: number | null) =>
  value === null ? "—" : `${numberText(value * 100, 1)}%`
export const periodText = (filters: ParkingFilters) =>
  `${date(filters.start)} – ${date(filters.end)}`
export const undeclared = "Chưa khai báo"
export const allOption = (label: string) => ({ value: "", label })
export const parkingFilterKeys = [
  "estate",
  "region",
  "site",
  "vehicle",
  "start",
  "end",
] as const
export type UpdateParams = (patch: Record<string, string | null>) => void
export type ExportCell = string | number | boolean | Date | null | undefined
export type ExportRow = Record<string, ExportCell>
export type RawSheet = { aoa: ExportCell[][]; cols?: number[] }
export type StyledBorderSide = "thin" | "medium"
export type StyledCellStyle = {
  font?: {
    name?: string
    size?: number
    bold?: boolean
    italic?: boolean
    color?: string
  }
  fill?: string
  border?:
    | StyledBorderSide
    | {
        top?: StyledBorderSide
        bottom?: StyledBorderSide
        left?: StyledBorderSide
        right?: StyledBorderSide
      }
  align?: {
    h?: "left" | "center" | "right"
    v?: "top" | "center" | "bottom"
    wrap?: boolean
  }
  numFmt?: string
}
export type StyledCell = {
  v?: string | number | boolean | null
  f?: string
  t?: "s" | "n" | "b"
  s?: string
}
export type StyledRow = {
  height?: number
  cells: Record<number, StyledCell>
}
export type StyledCol = {
  min: number
  max: number
  width: number
  bestFit?: boolean
}
export type StyledSheet = {
  styled: true
  styles: Record<string, StyledCellStyle>
  rows: StyledRow[]
  cols?: StyledCol[]
  merges?: string[]
  autoFilter?: string
  freezePane?: { xSplit?: number; ySplit?: number }
  zoomScale?: number
  tabColor?: string
  defaultRowHeight?: number
  defaultColWidth?: number
  active?: boolean
}
export type WorkbookSheet = ExportRow[] | RawSheet | StyledSheet
export type Workbook = Record<string, WorkbookSheet>
export type ExportLimits = { rows: number; simultaneous: number; days: number }
export type ExportParking = (
  name: string,
  make: () => Workbook,
  count?: number,
  limits?: ExportLimits,
) => void
export const excelDate = (minute: number | null) =>
  minute == null ? null : new Date(minute * 60000)

export function ExportButton({ onClick }: { onClick: () => void }) {
  return (
    <Button onClick={onClick}>
      <Download size={15} /> Xuất dữ liệu
    </Button>
  )
}
export function ParkingHeading({
  title,
  group,
  cutoff,
  description,
  actions,
}: {
  title: string
  group: string
  cutoff: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <>
      <div className="breadcrumbs">
        <span>{group}</span>
        <ChevronRight size={12} />
        <span className="current-crumb">{title}</span>
      </div>
      <div className="page-heading parking-heading">
        <div>
          <Heading level={1}>{title}</Heading>
          <p className="page-description">
            {description ?? `Dữ liệu minh họa · Số liệu tính đến 23:59:59 ${date(cutoff)} · GMT+7`}
          </p>
        </div>
        {actions && <div className="parking-actions op-heading-actions">{actions}</div>}
      </div>
    </>
  )
}
export function ParkingFiltersBar({
  filters,
  cutoff,
  access,
  error,
  change,
  lookup,
  report = false,
  reportParams,
  parkingLots,
  loading = false,
  defaultOpen = false,
}: {
  filters: ParkingFilters
  cutoff: string
  access: ParkingAccess
  error: string
  change: UpdateParams
  lookup?: {
    params: URLSearchParams
    fields?: (params: URLSearchParams, change: UpdateParams, applyNow?: UpdateParams) => ReactNode
    beforeApply?: (params: URLSearchParams, change: UpdateParams, applyNow: UpdateParams) => ReactNode
    sheetFields?: (params: URLSearchParams, change: UpdateParams) => ReactNode
    activeChips?: VPActiveFilterChip[]
    onRemoveChip?: (key: string, applyNow: UpdateParams) => void
    contextBanner?: (params: URLSearchParams, applyNow: UpdateParams) => ReactNode
    error: (params: URLSearchParams, filters: ParkingFilters) => string
    services?: readonly { id: string; parkIds: readonly string[] }[]
  }
  report?: boolean
  reportParams?: URLSearchParams
  parkingLots?: readonly { id: string; name?: string; regionCode?: string }[]
  loading?: boolean
  defaultOpen?: boolean
}) {
  const [filterOpen, setFilterOpen] = useState(defaultOpen)
  const [draft, setDraft] = useState(filters)
  useEffect(() => setDraft(filters), [filters])
  const query = lookup?.params.toString() ?? ""
  const reportScopeInit = report && reportParams
    ? tripLookupScope(reportParams)
    : { estates: [] as string[], regions: [] as string[], sites: [] as string[], vehicles: [] as string[] }
  const reportScopeSig = JSON.stringify({
    estates: reportScopeInit.estates,
    regions: reportScopeInit.regions ?? [],
    sites: reportScopeInit.sites,
  })
  const [reportScopeDraft, setReportScopeDraft] = useState<{ estates: string[]; regions: string[]; sites: string[] }>(() => ({
    estates: [...reportScopeInit.estates],
    regions: [...(reportScopeInit.regions ?? [])],
    sites: [...reportScopeInit.sites],
  }))
  const [lookupDraft, setLookupDraft] = useState(() => new URLSearchParams(query))
  const [scopeNotice, setScopeNotice] = useState("")
  useEffect(() => { setLookupDraft(new URLSearchParams(query)); setScopeNotice("") }, [query])
  useEffect(() => {
    setReportScopeDraft(JSON.parse(reportScopeSig))
    setScopeNotice("")
  }, [reportScopeSig])
  const manual = report || !!lookup
  const datesError = manual ? periodError(draft, cutoff) : error
  const lookupError = lookup && !datesError ? lookup.error(lookupDraft, draft) : ""
  const lookupMode = tripLookupMode(lookupDraft)
  const isRevenueDate = lookupDraft.get("revView") === "1"
  const appliedRevenueDate = lookup?.params.get("revView") === "1"
  const supportsHours = !isRevenueDate && (!lookupMode || hasLookupHours(lookupMode))
  const update = (patch: Partial<ParkingFilters>) => {
    setDraft((current) => ({ ...current, ...patch }))
  }
  const patchParams = (base: URLSearchParams, patch: Record<string, string | null>) => {
    const next = new URLSearchParams(base)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    return next
  }
  const updateLookup: UpdateParams = (patch) => setLookupDraft((current) => patchParams(current, patch))
  function apply(next = draft, nextLookup = lookupDraft, nextReportScope = reportScopeDraft) {
    if (report && !lookup) {
      change({
        start: next.start,
        end: next.end,
        vehicle: next.vehicle,
        estate: tripLookupValue(nextReportScope.estates),
        region: tripLookupValue(nextReportScope.regions),
        site: tripLookupValue(nextReportScope.sites),
      })
      return
    }
    const keys = [...new Set([...(lookup ? tripLookupScopeKeys : []), ...(lookup?.params.keys() ?? []), ...nextLookup.keys()])]
    change({
      start: next.start,
      end: next.end,
      vehicle: next.vehicle,
      estate: next.estate,
      site: next.site,
      ...Object.fromEntries(keys.map((key) => [key, nextLookup.get(key)])),
    })
  }
  const applyLookupNow: UpdateParams = (patch) => {
    const nextLookup = patchParams(lookup?.params ?? lookupDraft, patch)
    setLookupDraft(nextLookup)
    apply(filters, nextLookup)
  }
  const sites = allowedSites(access).filter((site) => !draft.estate || site.estate === draft.estate)
  const lookupScope = tripLookupScope(lookupDraft)
  const appliedLookupScope = lookup ? tripLookupScope(lookup.params) : { estates: [] as string[], sites: [] as string[], vehicles: [] as string[] }
  const lookupSites = allowedSites(access).filter((site) => !lookupScope.estates.length || lookupScope.estates.includes(site.estate))
  const sitesForReportScope = (nextEstates: readonly string[], nextRegions: readonly string[]) =>
    allowedSites(access).filter(
      (site) =>
        (!nextEstates.length || nextEstates.includes(site.estate)) &&
        (!nextRegions.length || nextRegions.includes(siteRegionCode(site.id, parkingLots))),
    )
  const reportSites = sitesForReportScope(reportScopeDraft.estates, reportScopeDraft.regions)
  const estateOptions = estates.filter((estate) =>
    allowedSites(access).some((site) => site.estate === estate.id),
  )
  const estateNameOf = (id: string) => estateOptions.find((e) => e.id === id)?.name || id
  const siteNameOf = (id: string) => {
    const site = allowedSites(access).find((s) => s.id === id)
    const lotName = parkingLots?.find((lot) => lot.id === id)?.name?.trim()
    if (lotName && site) {
      const short = estates.find((e) => e.id === site.estate)?.short ?? site.estate
      return `${lotName} · ${short}`
    }
    return site?.label || id
  }
  const vehicleOptionLabel = (v: string) => tripVehicleTypeOptions.find((o) => o.value === v)?.label || v
  const presets = standardPeriodPresets(cutoff)

  if (lookup) {
    const baseLookupChips: VPActiveFilterChip[] = [
      ...(appliedLookupScope.estates.length
        ? [{ key: "estate", label: "Công ty PnL", values: appliedLookupScope.estates.map(estateNameOf) }]
        : []),
      ...(appliedLookupScope.sites.length
        ? [{ key: "site", label: "Bãi xe", values: appliedLookupScope.sites.map(siteNameOf) }]
        : []),
      ...(appliedLookupScope.vehicles.length
        ? [{ key: "vehicle", label: "Phương tiện", values: expandTripVehicleSelection(appliedLookupScope.vehicles).map(vehicleOptionLabel) }]
        : []),
    ]
    const allLookupChips = [...baseLookupChips, ...(lookup.activeChips ?? [])]
    const clearLookupAll = () => {
      const cleared = { ...defaultParkingFilters(cutoff), start: filters.start, end: filters.end }
      const clearedLookup = new URLSearchParams()
      setDraft(cleared)
      setLookupDraft(clearedLookup)
      setScopeNotice("")
      apply(cleared, clearedLookup)
    }

    return (
      <div className="parking-filter-bar" aria-label="Bộ lọc Tra cứu lượt xe">
        <VPToolbar
          left={
            <>
              <VPSearchInput
                value={lookup.params.get("q") ?? ""}
                ariaLabel="Tìm kiếm lượt xe"
                placeholder="Biển số, mã thẻ, vé, mã KH, mã GD, voucher"
                onSearch={(q) => applyLookupNow({ q: q || null })}
              />
              <span className="vp-period-text">
                {appliedRevenueDate ? "Ngày doanh thu: " : ""}
                {date(filters.start)} – {date(filters.end)}
              </span>
            </>
          }
          right={
            <VPFilterSheet
              open={filterOpen}
              onOpenChange={(next) => {
                if (next) {
                  setDraft(filters)
                  setLookupDraft(new URLSearchParams(query))
                  setScopeNotice("")
                }
                setFilterOpen(next)
              }}
              activeCount={allLookupChips.length}
              disabled={!!(datesError || lookupError)}
              busy={loading}
              onReset={() => {
                setDraft({ ...defaultParkingFilters(cutoff), start: filters.start, end: filters.end })
                const keptQ = lookup.params.get("q")
                setLookupDraft(keptQ ? new URLSearchParams({ q: keptQ }) : new URLSearchParams())
                setScopeNotice("")
              }}
              onApply={() => {
                const keptQ = lookup.params.get("q")
                const mergedLookup = new URLSearchParams(lookupDraft)
                if (keptQ) mergedLookup.set("q", keptQ)
                else mergedLookup.delete("q")
                apply(draft, mergedLookup)
              }}
            >
              <div>
                <ReportPeriodFields
                  period={draft}
                  max={cutoff}
                  error={datesError}
                  onChange={update}
                  label={isRevenueDate ? "Khoảng ngày doanh thu" : "Khoảng ngày tra cứu"}
                >
                  {!isRevenueDate ? (
                    <div className="parking-lookup-hours">
                      <Field
                        label="Từ giờ"
                        hint={supportsHours && lookupMode !== "closing" ? "Ngày đầu · trống: 00:00" : "Bỏ đối chiếu để chọn giờ."}
                      >
                        <Input
                          type="time"
                          aria-label="Từ giờ"
                          lang="vi-VN"
                          step={60}
                          disabled={!supportsHours || lookupMode === "closing"}
                          value={lookupDraft.get("hourStart") ?? ""}
                          onChange={(event) => updateLookup({ hourStart: event.target.value || null })}
                        />
                      </Field>
                      <span className="parking-hour-arrow" aria-hidden="true">→</span>
                      <Field
                        label="Đến giờ"
                        hint={supportsHours && lookupMode !== "opening" ? "Ngày cuối · trống: 24:00" : "Bỏ đối chiếu để chọn giờ."}
                      >
                        <Input
                          type="time"
                          aria-label="Đến giờ"
                          lang="vi-VN"
                          step={60}
                          disabled={!supportsHours || lookupMode === "opening"}
                          value={lookupDraft.get("hourEnd") ?? ""}
                          onChange={(event) => updateLookup({ hourEnd: event.target.value || null })}
                        />
                      </Field>
                    </div>
                  ) : null}
                </ReportPeriodFields>
                {isRevenueDate ? (
                  <p className="lookup-time-hint">
                    <Info size={13} />
                    <span>Đang lọc theo Ngày doanh thu của từng công ty PnL (mặc định 07:00 – 07:00 hôm sau).</span>
                  </p>
                ) : null}
                {lookupDraft.has("bContext") ? (
                  <p className="lookup-time-hint">
                    <Info size={13} />
                    <span>Lọc theo giờ vào và nhóm dữ liệu của báo cáo Phân tích hành vi.</span>
                  </p>
                ) : null}
              </div>
              <CardLookupMultiFilter
                label="Công ty PnL"
                value={lookupScope.estates}
                allLabel="Tất cả công ty PnL"
                options={estateOptions.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(estate) => {
                  const keptSites = lookupScope.sites.filter((id) =>
                    allowedSites(access).some((site) => site.id === id && (!estate.length || estate.includes(site.estate))),
                  )
                  const currentServices = tripLookupValues(lookupDraft, "service")
                  const nextServices = lookup.services?.length
                    ? currentServices.filter((id) => {
                        const svc = lookup.services!.find((row) => row.id === id)
                        return (
                          !svc ||
                          svc.parkIds.some((parkId) =>
                            allowedSites(access).some(
                              (site) =>
                                site.id === parkId &&
                                (!estate.length || estate.includes(site.estate)) &&
                                (!keptSites.length || keptSites.includes(site.id)),
                            ),
                          )
                        )
                      })
                    : currentServices
                  const notices: string[] = []
                  if (keptSites.length !== lookupScope.sites.length)
                    notices.push("Đã bỏ các bãi xe không thuộc công ty PnL vừa chọn.")
                  if (nextServices.length !== currentServices.length)
                    notices.push("Đã bỏ các gói dịch vụ không thuộc phạm vi vừa chọn.")
                  setScopeNotice(notices.join(" "))
                  updateLookup({
                    estate: tripLookupValue(estate),
                    site: tripLookupValue(keptSites),
                    ...(nextServices.length !== currentServices.length ? { service: tripLookupValue(nextServices) } : {}),
                  })
                }}
              />
              <CardLookupMultiFilter
                label="Bãi xe"
                value={lookupScope.sites}
                allLabel="Tất cả bãi xe"
                options={lookupSites.map((site) => ({ value: site.id, label: site.label }))}
                onChange={(values) => {
                  const currentServices = tripLookupValues(lookupDraft, "service")
                  const nextServices = lookup.services?.length
                    ? currentServices.filter((id) => {
                        const svc = lookup.services!.find((row) => row.id === id)
                        return (
                          !svc ||
                          svc.parkIds.some((parkId) =>
                            allowedSites(access).some(
                              (site) =>
                                site.id === parkId &&
                                (!lookupScope.estates.length || lookupScope.estates.includes(site.estate)) &&
                                (!values.length || values.includes(site.id)),
                            ),
                          )
                        )
                      })
                    : currentServices
                  setScopeNotice(
                    nextServices.length !== currentServices.length
                      ? "Đã bỏ các gói dịch vụ không thuộc bãi xe vừa chọn."
                      : "",
                  )
                  updateLookup({
                    site: tripLookupValue(values),
                    ...(nextServices.length !== currentServices.length ? { service: tripLookupValue(nextServices) } : {}),
                  })
                }}
              />
              {scopeNotice ? <p className="lookup-multi-notice" role="status">{scopeNotice}</p> : null}
              <CardLookupMultiFilter
                label="Phương tiện"
                value={expandTripVehicleSelection(lookupScope.vehicles)}
                allLabel="Tất cả phương tiện"
                options={tripVehicleTypeOptions}
                onChange={(values) => updateLookup({ vehicle: tripLookupValue(values) })}
              />
              {lookup.sheetFields
                ? lookup.sheetFields(lookupDraft, updateLookup)
                : lookup.fields?.(lookupDraft, updateLookup, applyLookupNow)}
              {lookupError ? <p className="lookup-filter-error" role="alert">{lookupError}</p> : null}
            </VPFilterSheet>
          }
        />
        <VPActiveFilters
          keyword={lookup.params.get("q") ?? undefined}
          chips={allLookupChips}
          onEditFilters={() => {
            setDraft(filters)
            setLookupDraft(new URLSearchParams(query))
            setScopeNotice("")
            setFilterOpen(true)
          }}
          onRemove={(key) => {
            if (key === "keyword") applyLookupNow({ q: null })
            else if (key === "estate") applyLookupNow({ estate: null, site: null })
            else if (key === "site") applyLookupNow({ site: null })
            else if (key === "vehicle") applyLookupNow({ vehicle: null })
            else if (lookup.onRemoveChip) lookup.onRemoveChip(key, applyLookupNow)
            else applyLookupNow({ [key]: null })
          }}
          onClearAll={clearLookupAll}
        />
        {lookup.contextBanner?.(lookup.params, applyLookupNow)}
      </div>
    )
  }

  const reportChips: VPActiveFilterChip[] = report
    ? [
        ...(reportScopeInit.estates.length
          ? [{ key: "estate", label: "Công ty", values: reportScopeInit.estates.map(estateNameOf) }]
          : []),
        ...(reportScopeInit.regions?.length
          ? [{ key: "region", label: "Vùng", values: reportScopeInit.regions.map(regionName) }]
          : []),
        ...(reportScopeInit.sites.length
          ? [{ key: "site", label: "TTTM/Bãi xe", values: reportScopeInit.sites.map(siteNameOf) }]
          : []),
        ...(filters.vehicle
          ? [{ key: "vehicle", label: `Phương tiện: ${filters.vehicle}`, editable: true }]
          : []),
      ]
    : [
        ...(filters.estate ? [{ key: "estate", label: `Công ty PnL: ${estateNameOf(filters.estate)}` }] : []),
        ...(filters.site ? [{ key: "site", label: `Bãi xe: ${siteNameOf(filters.site)}` }] : []),
        ...(filters.vehicle ? [{ key: "vehicle", label: `Phương tiện: ${filters.vehicle}` }] : []),
      ]

  const activeBadgeCount = report
    ? reportScopeInit.estates.length +
      (reportScopeInit.regions?.length ?? 0) +
      reportScopeInit.sites.length +
      (filters.vehicle !== parkingVehicles[0] ? 1 : 0)
    : (filters.estate ? 1 : 0) + (filters.site ? 1 : 0) + (filters.vehicle !== parkingVehicles[0] ? 1 : 0)

  return (
    <div className="parking-filter-bar" aria-label={report ? "Điều kiện báo cáo" : "Bộ lọc"}>
      <VPToolbar
        left={
          <>
            <VPQuickRangeTabs
              options={presets}
              value={matchStandardPreset(filters, cutoff)}
              onChange={(key) => {
                const found = presets.find((p) => p.key === key)
                if (!found) return
                const next = { ...filters, start: found.start, end: found.end }
                setDraft(next)
                if (report) {
                  apply(next, lookupDraft, {
                    estates: [...reportScopeInit.estates],
                    regions: [...(reportScopeInit.regions ?? [])],
                    sites: [...reportScopeInit.sites],
                  })
                } else {
                  change({ start: found.start, end: found.end })
                }
              }}
            />
            <span className="vp-period-text">
              {date(filters.start)} – {date(filters.end)}
            </span>
          </>
        }
        right={
          <VPFilterSheet
            open={filterOpen}
            onOpenChange={(next) => {
              if (next) {
                setDraft(filters)
                setReportScopeDraft(JSON.parse(reportScopeSig))
                setScopeNotice("")
              }
              setFilterOpen(next)
            }}
            activeCount={activeBadgeCount}
            disabled={!!datesError}
            busy={loading}
            onReset={() => {
              setDraft(defaultParkingFilters(cutoff))
              setReportScopeDraft({ estates: [], regions: [], sites: [] })
              setScopeNotice("")
            }}
            onApply={() => {
              if (report) apply(draft, lookupDraft, reportScopeDraft)
              else change({ start: draft.start, end: draft.end, vehicle: draft.vehicle, estate: draft.estate || null, site: draft.site || null })
            }}
          >
            <ReportPeriodFields
              period={draft}
              max={cutoff}
              error={datesError}
              label={report ? "Kỳ báo cáo" : "Khoảng ngày tra cứu"}
              onChange={update}
            />
            {report ? (
              <>
                <CardLookupMultiFilter
                  label="Công ty"
                  value={reportScopeDraft.estates}
                  allLabel="Tất cả công ty"
                  searchPlaceholder="Tìm công ty"
                  emptyMessage="Không tìm thấy công ty."
                  options={estateOptions.map(({ id, name }) => ({ value: id, label: name }))}
                  onChange={(nextEstates) => {
                    const allowed = new Set(sitesForReportScope(nextEstates, reportScopeDraft.regions).map((site) => site.id))
                    const keptSites = reportScopeDraft.sites.filter((id) => allowed.has(id))
                    const removed = reportScopeDraft.sites.length - keptSites.length
                    setScopeNotice(
                      removed > 0
                        ? `Đã bỏ ${removed} TTTM/bãi xe không thuộc phạm vi Công ty / Vùng vừa chọn.`
                        : "",
                    )
                    setReportScopeDraft({
                      estates: nextEstates,
                      regions: reportScopeDraft.regions,
                      sites: keptSites,
                    })
                  }}
                />
                <CardLookupMultiFilter
                  label="Vùng"
                  value={reportScopeDraft.regions}
                  allLabel="Tất cả vùng"
                  searchPlaceholder="Tìm vùng"
                  emptyMessage="Không tìm thấy vùng."
                  options={cardRegionOptions}
                  onChange={(nextRegions) => {
                    const allowed = new Set(sitesForReportScope(reportScopeDraft.estates, nextRegions).map((site) => site.id))
                    const keptSites = reportScopeDraft.sites.filter((id) => allowed.has(id))
                    const removed = reportScopeDraft.sites.length - keptSites.length
                    setScopeNotice(
                      removed > 0
                        ? `Đã bỏ ${removed} TTTM/bãi xe không thuộc phạm vi Công ty / Vùng vừa chọn.`
                        : "",
                    )
                    setReportScopeDraft({
                      estates: reportScopeDraft.estates,
                      regions: nextRegions,
                      sites: keptSites,
                    })
                  }}
                />
                <CardLookupMultiFilter
                  label="TTTM/Bãi xe"
                  value={reportScopeDraft.sites}
                  allLabel="Tất cả TTTM/bãi xe"
                  searchPlaceholder="Tìm TTTM/bãi xe"
                  emptyMessage="Không có TTTM/bãi xe trong phạm vi đã chọn."
                  options={reportSites.map((site) => ({ value: site.id, label: siteNameOf(site.id) }))}
                  onChange={(nextSites) => {
                    setScopeNotice("")
                    setReportScopeDraft((current) => ({ ...current, sites: nextSites }))
                  }}
                />
                {scopeNotice ? <p className="lookup-multi-notice" role="status">{scopeNotice}</p> : null}
                <VPChipSingleSelect
                  label="Phương tiện"
                  allowClear={false}
                  value={draft.vehicle}
                  options={parkingVehicles}
                  note="Chọn riêng từng loại xe để tính đúng sức chứa và tỷ lệ lấp đầy."
                  onChange={(vehicle) => update({ vehicle: vehicle as ParkingFilters["vehicle"] })}
                />
              </>
            ) : (
              <>
                <Field label="Công ty PnL">
                  <Select
                    aria-label="Công ty PnL"
                    value={draft.estate}
                    onChange={(e) => update({ estate: e.target.value, site: "" })}
                    options={[
                      allOption("Tất cả công ty PnL"),
                      ...estateOptions.map((estate) => ({ value: estate.id, label: estate.name })),
                    ]}
                  />
                </Field>
                <Field label="Bãi xe">
                  <Select
                    aria-label="Bãi xe"
                    value={draft.site}
                    onChange={(e) => update({ site: e.target.value })}
                    options={[
                      allOption("Tất cả bãi xe"),
                      ...sites.map((site) => ({ value: site.id, label: site.label })),
                    ]}
                  />
                </Field>
                <VPChipSingleSelect
                  label="Phương tiện"
                  allowClear={false}
                  value={draft.vehicle}
                  options={parkingVehicles}
                  onChange={(vehicle) => update({ vehicle: vehicle as ParkingFilters["vehicle"] })}
                />
              </>
            )}
          </VPFilterSheet>
        }
      />
      <VPActiveFilters
        chips={reportChips}
        onEditFilters={() => {
          setDraft(filters)
          setReportScopeDraft(JSON.parse(reportScopeSig))
          setScopeNotice("")
          setFilterOpen(true)
        }}
        onRemove={(key) => {
          if (key === "estate") change({ estate: null, site: null })
          else if (key === "region") change({ region: null })
          else if (key === "site") change({ site: null })
          else if (key === "vehicle") change({ vehicle: parkingVehicles[0] })
        }}
        onClearAll={() => {
          const resetFilters = defaultParkingFilters(cutoff)
          setDraft(resetFilters)
          setReportScopeDraft({ estates: [], regions: [], sites: [] })
          change({
            start: resetFilters.start,
            end: resetFilters.end,
            vehicle: resetFilters.vehicle,
            estate: null,
            region: null,
            site: null,
          })
        }}
      />
    </div>
  )
}
export function Segments({
  options,
  value,
  change,
}: {
  options: string[]
  value: string
  change: (value: string) => void
}) {
  return (
    <div className="parking-segments">
      {options.map((option) => (
        <Button
          variant="ghost"
          key={option}
          aria-pressed={value === option}
          onClick={() => change(option)}
        >
          {option}
        </Button>
      ))}
    </div>
  )
}
export function ParkingTabs({
  options,
  value,
  change,
  counts,
}: {
  options: string[]
  value: string
  change: (value: string) => void
  counts?: number[]
}) {
  return (
    <div className="parking-tabs" role="tablist">
      {options.map((option, index) => (
        <Button
          variant="ghost"
          role="tab"
          aria-selected={value === option}
          key={option}
          onClick={() => change(option)}
        >
          {option}
          {counts && <span className="tab-counter">{fmt(counts[index])}</span>}
        </Button>
      ))}
    </div>
  )
}
export function ParkingSearch({
  value,
  change,
  placeholder,
  minLength = 0,
}: {
  value: string
  change: (value: string) => void
  placeholder: string
  minLength?: number
}) {
  const [draft, setDraft] = useState(value)
  const tooShort = draft.trim().length > 0 && draft.trim().length < minLength
  useEffect(() => {
    setDraft(value)
  }, [value])
  useEffect(() => {
    if (value === draft) return
    const timer = window.setTimeout(() => change(draft), 400)
    return () => window.clearTimeout(timer)
  }, [draft, value, change])
  return (
    <div className="parking-search">
      <div className="search-box">
        <Search size={15} />
        <Input
          aria-label={placeholder}
          placeholder={placeholder}
          aria-invalid={tooShort || undefined}
          maxLength={100}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      {tooShort && (
        <span className="field-hint" role="status">
          Nhập ít nhất {minLength} ký tự để tìm.
        </span>
      )}
    </div>
  )
}
export interface TableColumn<T> {
  label: string
  cell: (row: T) => ReactNode
  numeric?: boolean
  sort?: { direction?: "ascending" | "descending"; change: () => void }
}
export function ParkingTable<T>({
  columns,
  rows,
  rowKey,
  rowClass,
  empty,
}: {
  columns: TableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  rowClass?: (row: T) => string
  empty?: ReactNode
}) {
  if (!rows.length)
    return <div className="parking-empty">{empty ?? "Chưa có dữ liệu"}</div>
  return (
    <div className="table-scroll parking-table-scroll">
      <table className="data-table parking-table">
        <thead>
          <tr>
            {columns.map(({ label, numeric, sort }) => (
              <th
                className={numeric ? "parking-number" : ""}
                key={label}
                scope="col"
                aria-sort={sort ? sort.direction ?? "none" : undefined}
              >
                {sort ? <Button variant="ghost" className="parking-column-sort"
                  aria-label={`Sắp xếp theo ${label}: ${sort.direction === "ascending" ? "giảm dần" : "tăng dần"}`}
                  onClick={sort.change}>
                  {label}
                  {sort.direction === "ascending" ? <ArrowUp size={13} /> : sort.direction === "descending" ? <ArrowDown size={13} /> : <ArrowUpDown size={13} />}
                </Button> : label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={rowClass?.(row)}>
              {columns.map(({ label, cell, numeric }) => (
                <td className={numeric ? "parking-number" : ""} key={label}>
                  {cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export const pageNumber = (value: string | null, count: number, size: number) =>
  Math.min(
    Math.max(1, Math.floor(Number(value) || 1)),
    Math.max(1, Math.ceil(count / size)),
  )
export const pageSize = (value: string | null) =>
  value === "100" ? 100 : value === "50" ? 50 : 20
export function ParkingPagination({
  count,
  size,
  page,
  change,
  changeSize,
}: {
  count: number
  size: number
  page: number
  change: (page: number) => void
  changeSize?: (size: number) => void
}) {
  return (
    <div className="pagination parking-pagination">
      <span className="muted">
        {count
          ? `${fmt((page - 1) * size + 1)}–${fmt(Math.min(page * size, count))} trên ${fmt(count)}`
          : "0 kết quả"}
      </span>
      <div className="pagination-controls">
        <Button
          variant="ghost"
          aria-label="Trang trước"
          disabled={page <= 1}
          onClick={() => change(page - 1)}
        >
          <ChevronLeft size={16} />
        </Button>
        <span className="parking-page-number">{page}</span>
        <Button
          variant="ghost"
          aria-label="Trang sau"
          disabled={page * size >= count}
          onClick={() => change(page + 1)}
        >
          <ChevronRight size={16} />
        </Button>
        {changeSize && <Select
          aria-label="Số dòng mỗi trang"
          options={[20, 50, 100].map((value) => ({
            value: String(value),
            label: `${value}/trang`,
          }))}
          value={size}
          onChange={(e) => changeSize(Number(e.target.value))}
        />}
      </div>
    </div>
  )
}
export function TextLink({
  children,
  onClick,
  label,
}: {
  children: ReactNode
  onClick: () => void
  label?: string
}) {
  return (
    <button
      type="button"
      className="parking-link"
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
export function NoMatches({ clear }: { clear: () => void }) {
  return (
    <>
      <p>Không có kết quả phù hợp</p>
      <Button onClick={clear}>Xóa bộ lọc</Button>
    </>
  )
}
