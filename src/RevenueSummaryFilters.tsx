import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { Field, Input } from "./ui"
import { estates } from "./data"
import { cardRegionOptions, regionName } from "./card-regions"
import type { ParkingLotRecord } from "./infra-model"
import { allowedSites } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import type { UpdateParams } from "./parking-ui"
import RevenueMultiFilter from "./RevenueMultiFilter"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import { resolveSiteRegionCode } from "./revenue-consolidated"
import { timeInput } from "./revenue-model"
import {
  REVENUE_DAY_START_HOUR,
  defaultSummaryWindow,
  isValidSummaryDateTime,
  summaryWindowError,
} from "./revenue-accounting"
import {
  VPActiveFilters,
  VPFilterSheet,
  VPToolbar,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"

function formatDateTimeLabel(value: string) {
  if (!value) return "—"
  const [day, time] = value.split("T")
  const formattedDay = day ? day.split("-").reverse().join("/") : value
  return time ? `${formattedDay} ${time}` : formattedDay
}

export default function RevenueSummaryFilters({
  estate,
  region,
  site,
  from,
  to,
  cutoff,
  startHour = REVENUE_DAY_START_HOUR,
  access,
  parkingLots,
  toolbarExtra,
  toolbarRightExtra,
  update,
}: {
  estate: string
  region: string
  site: string
  from: string
  to: string
  cutoff: string
  startHour?: string
  access: ParkingAccess
  parkingLots?: readonly ParkingLotRecord[]
  toolbarExtra?: ReactNode
  toolbarRightExtra?: ReactNode
  update: UpdateParams
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({ estate, region, site, from, to })
  const [removedLotCount, setRemovedLotCount] = useState(0)
  useEffect(() => {
    setDraft({ estate, region, site, from, to })
    setRemovedLotCount(0)
  }, [estate, region, site, from, to])

  const sites = allowedSites(access)
  const permittedEstates = estates.filter((item) => sites.some((s) => s.estate === item.id))
  const siteRegion = (siteId: string) => resolveSiteRegionCode(siteId, parkingLots)
  const sitesForScope = (nextEstate: string, nextRegion: string) =>
    sites.filter(
      (item) =>
        revenueMatches(item.estate, nextEstate) &&
        revenueMatches(siteRegion(item.id), nextRegion),
    )
  const filteredSites = sitesForScope(draft.estate, draft.region)

  const fromError = !draft.from
    ? "Vui lòng chọn thời điểm bắt đầu"
    : !isValidSummaryDateTime(draft.from)
      ? "Thời điểm không hợp lệ."
      : ""
  const toError = !draft.to
    ? "Vui lòng chọn thời điểm kết thúc"
    : !isValidSummaryDateTime(draft.to)
      ? "Thời điểm không hợp lệ."
      : draft.from && isValidSummaryDateTime(draft.from) && timeInput(draft.from) >= timeInput(draft.to)
        ? "Thời điểm kết thúc phải sau thời điểm bắt đầu"
        : ""
  const hasError = Boolean(fromError || toError)

  const defaultWin = defaultSummaryWindow(cutoff, startHour)

  const commit = (next: { estate: string; region: string; site: string; from: string; to: string }) => {
    if (summaryWindowError(next.from, next.to)) return
    update({
      estate: next.estate || null,
      region: next.region || null,
      site: next.site || null,
      fromTime: next.from,
      toTime: next.to,
      start: null,
      end: null,
      month: null,
      page: null,
    })
  }

  const clearScopeOnly = () => {
    setRemovedLotCount(0)
    update({
      ...(access.estate ? {} : { estate: null }),
      region: null,
      site: null,
      page: null,
    })
  }

  const estateValues = revenueValues(estate)
  const regionValues = revenueValues(region)
  const siteValues = revenueValues(site)
  const chips: VPActiveFilterChip[] = [
    ...(!access.estate && estateValues.length
      ? [
          {
            key: "estate",
            label: "Công ty",
            values: estateValues.map(
              (id) => permittedEstates.find((e) => e.id === id)?.name || id,
            ),
          },
        ]
      : []),
    ...(regionValues.length
      ? [
          {
            key: "region",
            label: "Vùng",
            values: regionValues.map((code) => regionName(code)),
          },
        ]
      : []),
    ...(siteValues.length
      ? [
          {
            key: "site",
            label: "Bãi xe",
            values: siteValues.map(
              (id) => sites.find((s) => s.id === id)?.label || id,
            ),
          },
        ]
      : []),
  ]

  const lockedEstateName = access.estate
    ? permittedEstates.find((item) => item.id === access.estate)?.name ?? access.estate
    : ""

  const updateParentScope = (nextEstate: string, nextRegion: string) => {
    const allowed = new Set(sitesForScope(nextEstate, nextRegion).map((item) => item.id))
    const currentSites = revenueValues(draft.site)
    const keptSites =
      nextEstate || nextRegion
        ? currentSites.filter((id) => allowed.has(id))
        : currentSites
    setRemovedLotCount(currentSites.length - keptSites.length)
    setDraft({
      ...draft,
      estate: nextEstate,
      region: nextRegion,
      site: keptSites.join("|"),
    })
  }

  return (
    <>
      <VPToolbar
        left={
          <div className="revenue-summary-toolbar-left">
            <p className="revenue-summary-period">
              Thời gian: {formatDateTimeLabel(from)} – {formatDateTimeLabel(to)}
            </p>
            {toolbarExtra}
          </div>
        }
        right={
          <div className="revenue-summary-toolbar-right">
            {toolbarRightExtra}
            <VPFilterSheet
              open={open}
              onOpenChange={(next) => {
                if (next) {
                  setDraft({ estate, region, site, from, to })
                  setRemovedLotCount(0)
                }
                setOpen(next)
              }}
              activeCount={chips.length}
              disabled={hasError}
              onReset={() => {
                setRemovedLotCount(0)
                setDraft({
                  estate: access.estate || "",
                  region: "",
                  site: "",
                  from: defaultWin.from,
                  to: defaultWin.to,
                })
              }}
              onApply={() => commit(draft)}
            >
              {access.estate ? (
                <Field label="Công ty">
                  <span className="revenue-summary-locked-badge">{lockedEstateName}</span>
                </Field>
              ) : (
                <RevenueMultiFilter
                  label="Công ty"
                  value={draft.estate}
                  allLabel="Tất cả"
                  searchPlaceholder="Tìm công ty"
                  emptyMessage="Không tìm thấy công ty"
                  options={permittedEstates.map((item) => ({
                    value: item.id,
                    label: item.name,
                  }))}
                  change={(value) => updateParentScope(value, draft.region)}
                />
              )}
              <RevenueMultiFilter
                label="Vùng"
                value={draft.region}
                allLabel="Tất cả"
                searchPlaceholder="Tìm vùng"
                emptyMessage="Không tìm thấy vùng"
                options={cardRegionOptions}
                change={(value) => updateParentScope(draft.estate, value)}
              />
              <div>
                <RevenueMultiFilter
                  label="Bãi xe"
                  value={draft.site}
                  allLabel="Tất cả"
                  searchPlaceholder="Tìm bãi xe"
                  emptyMessage="Không tìm thấy bãi xe"
                  options={filteredSites.map((item) => ({
                    value: item.id,
                    label: item.label,
                  }))}
                  change={(value) => {
                    setRemovedLotCount(0)
                    setDraft({ ...draft, site: value })
                  }}
                />
                <p className="revenue-filter-hint">
                  Chọn 1 bãi xe để xem Phiếu kế toán chi tiết (17 cột); để trống hoặc chọn nhiều bãi để xem Báo cáo tổng hợp theo Công ty / Vùng.
                </p>
              </div>
              {removedLotCount > 0 ? (
                <p role="status" className="revenue-summary-removed-notice">
                  Đã bỏ {removedLotCount} bãi xe không thuộc phạm vi Công ty / Vùng đã chọn. Kiểm tra lại ô Bãi xe trước khi áp dụng.
                </p>
              ) : null}
              <Field
                label="Từ thời điểm"
                required
                error={fromError || undefined}
              >
                <Input
                  type="datetime-local"
                  aria-label="Từ thời điểm"
                  value={draft.from}
                  onChange={(event) =>
                    setDraft({ ...draft, from: event.target.value })
                  }
                />
              </Field>
              <Field
                label="Đến thời điểm"
                required
                error={toError || undefined}
              >
                <Input
                  type="datetime-local"
                  aria-label="Đến thời điểm"
                  value={draft.to}
                  onChange={(event) =>
                    setDraft({ ...draft, to: event.target.value })
                  }
                />
              </Field>
            </VPFilterSheet>
          </div>
        }
      />
      <VPActiveFilters
        chips={chips}
        onEditFilters={() => {
          setDraft({ estate, region, site, from, to })
          setRemovedLotCount(0)
          setOpen(true)
        }}
        onRemove={(key) => {
          if (key === "estate") {
            update({ estate: null, page: null })
          } else if (key === "region") {
            update({ region: null, page: null })
          } else if (key === "site") {
            update({ site: null, page: null })
          }
        }}
        onClearAll={clearScopeOnly}
      />
    </>
  )
}
