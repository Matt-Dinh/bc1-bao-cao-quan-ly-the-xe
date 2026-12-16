import { useEffect, useState } from "react"
import { Field, Input } from "./ui"
import { estates } from "./data"
import { allowedSites } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import type { UpdateParams } from "./parking-ui"
import RevenueMultiFilter from "./RevenueMultiFilter"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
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
  site,
  from,
  to,
  cutoff,
  startHour = REVENUE_DAY_START_HOUR,
  access,
  update,
}: {
  estate: string
  site: string
  from: string
  to: string
  cutoff: string
  startHour?: string
  access: ParkingAccess
  update: UpdateParams
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({ estate, site, from, to })
  const [removedLotCount, setRemovedLotCount] = useState(0)
  useEffect(() => {
    setDraft({ estate, site, from, to })
    setRemovedLotCount(0)
  }, [estate, site, from, to])

  const sites = allowedSites(access)
  const permittedEstates = estates.filter((item) => sites.some((s) => s.estate === item.id))
  const sitesForScope = (nextEstate: string) =>
    sites.filter((item) => revenueMatches(item.estate, nextEstate))
  const filteredSites = sitesForScope(draft.estate)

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

  const commit = (next: { estate: string; site: string; from: string; to: string }) => {
    if (summaryWindowError(next.from, next.to)) return
    update({
      estate: next.estate || null,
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
      site: null,
      page: null,
    })
  }

  const estateValues = revenueValues(estate)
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

  const updateParentScope = (nextEstate: string) => {
    const allowed = new Set(sitesForScope(nextEstate).map((item) => item.id))
    const currentSites = revenueValues(draft.site)
    const keptSites = nextEstate
      ? currentSites.filter((id) => allowed.has(id))
      : currentSites
    setRemovedLotCount(currentSites.length - keptSites.length)
    setDraft({
      ...draft,
      estate: nextEstate,
      site: keptSites.join("|"),
    })
  }

  return (
    <>
      <VPToolbar
        left={
          <p className="revenue-summary-period">
            Thời gian: {formatDateTimeLabel(from)} – {formatDateTimeLabel(to)}
          </p>
        }
        right={
          <VPFilterSheet
            open={open}
              onOpenChange={(next) => {
                if (next) {
                  setDraft({ estate, site, from, to })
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
                  change={(value) => updateParentScope(value)}
                />
              )}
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
                  Chọn 1 bãi xe để xem chi tiết theo từng gói dịch vụ; để trống hoặc chọn nhiều bãi để xem tổng hợp theo từng bãi trong Công ty.
                </p>
              </div>
              {removedLotCount > 0 ? (
                <p role="status" className="revenue-summary-removed-notice">
                  Đã bỏ {removedLotCount} bãi xe không thuộc phạm vi Công ty đã chọn. Kiểm tra lại ô Bãi xe trước khi áp dụng.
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
        }
      />
      <VPActiveFilters
        chips={chips}
        onEditFilters={() => {
          setDraft({ estate, site, from, to })
          setRemovedLotCount(0)
          setOpen(true)
        }}
        onRemove={(key) => {
          if (key === "estate") {
            update({ estate: null, page: null })
          } else if (key === "site") {
            update({ site: null, page: null })
          }
        }}
        onClearAll={clearScopeOnly}
      />
    </>
  )
}
