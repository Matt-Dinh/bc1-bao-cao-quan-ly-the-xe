import { useEffect, useState } from "react"
import { Field, Input } from "./ui"
import { estates } from "./data"
import { allowedSites } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import type { UpdateParams } from "./parking-ui"
import RevenueMultiFilter from "./RevenueMultiFilter"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import { inputTime, timeInput } from "./revenue-model"
import {
  REVENUE_DAY_START_HOUR,
  closedCutoffMinute,
  defaultSummaryWindow,
  isValidSummaryDateTime,
  singleLotMaxMinute,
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
  const [timeClampedNotice, setTimeClampedNotice] = useState(false)
  useEffect(() => {
    setDraft({ estate, site, from, to })
    setRemovedLotCount(0)
    setTimeClampedNotice(false)
  }, [estate, site, from, to])

  const sites = allowedSites(access)
  const permittedEstates = estates.filter((item) => sites.some((s) => s.estate === item.id))
  const sitesForScope = (nextEstate: string, nextSite = "") =>
    sites.filter((item) => revenueMatches(item.estate, nextEstate) && revenueMatches(item.id, nextSite))
  const filteredSites = sitesForScope(draft.estate)
  const draftScopedSites = sitesForScope(draft.estate, draft.site)
  const isSingleLotDraft = draftScopedSites.length === 1

  const multiLotMaxMinute = closedCutoffMinute(cutoff, startHour)
  const multiLotMaxTo = inputTime(multiLotMaxMinute)
  const singleLotMaxToMin = singleLotMaxMinute(cutoff)
  const singleLotMaxTo = inputTime(singleLotMaxToMin)
  const activeMaxTo = isSingleLotDraft ? singleLotMaxTo : multiLotMaxTo

  const fromError = !draft.from
    ? "Vui lòng chọn thời điểm bắt đầu"
    : !isValidSummaryDateTime(draft.from)
      ? "Thời điểm không hợp lệ."
      : !isSingleLotDraft && timeInput(draft.from) >= multiLotMaxMinute
        ? `Chế độ nhiều bãi chỉ xem số liệu đến hết ngày T-1 (${formatDateTimeLabel(multiLotMaxTo)}).`
        : isSingleLotDraft && timeInput(draft.from) > singleLotMaxToMin
          ? `Không được chọn thời điểm sau hôm nay (${formatDateTimeLabel(singleLotMaxTo)}).`
          : ""
  const toError = !draft.to
    ? "Vui lòng chọn thời điểm kết thúc"
    : !isValidSummaryDateTime(draft.to)
      ? "Thời điểm không hợp lệ."
      : draft.from && isValidSummaryDateTime(draft.from) && timeInput(draft.from) >= timeInput(draft.to)
        ? "Thời điểm kết thúc phải sau thời điểm bắt đầu"
        : !isSingleLotDraft && timeInput(draft.to) > multiLotMaxMinute
          ? `Chế độ nhiều bãi chỉ xem số liệu đến hết ngày doanh thu T-1 (${formatDateTimeLabel(multiLotMaxTo)}). Chọn 1 bãi xe để xem thời gian trong hôm nay.`
          : isSingleLotDraft && timeInput(draft.to) > singleLotMaxToMin
            ? `Thời điểm kết thúc không được vượt quá hôm nay (${formatDateTimeLabel(singleLotMaxTo)}).`
            : ""
  const hasError = Boolean(fromError || toError)

  const defaultWin = defaultSummaryWindow(cutoff, startHour)

  const commit = (next: { estate: string; site: string; from: string; to: string }) => {
    const nextSingle = sitesForScope(next.estate, next.site).length === 1
    const maxMin = nextSingle ? singleLotMaxToMin : multiLotMaxMinute
    if (summaryWindowError(next.from, next.to, maxMin)) return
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

  const exceedsMultiLotMax = isValidSummaryDateTime(to) && timeInput(to) > multiLotMaxMinute

  const clearScopeOnly = () => {
    setRemovedLotCount(0)
    setTimeClampedNotice(false)
    update({
      ...(access.estate ? {} : { estate: null }),
      site: null,
      ...(sites.length > 1 && exceedsMultiLotMax ? { fromTime: null, toTime: null } : {}),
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

  const clampForMultiLot = (nextEstate: string, nextSite: string, curFrom: string, curTo: string) => {
    const nextSingle = sitesForScope(nextEstate, nextSite).length === 1
    if (nextSingle) {
      setTimeClampedNotice(false)
      return { from: curFrom, to: curTo }
    }
    const overTo = isValidSummaryDateTime(curTo) && timeInput(curTo) > multiLotMaxMinute
    const overFrom = isValidSummaryDateTime(curFrom) && timeInput(curFrom) >= multiLotMaxMinute
    if (!overTo && !overFrom) return { from: curFrom, to: curTo }
    setTimeClampedNotice(true)
    if (!overFrom) return { from: curFrom, to: multiLotMaxTo }
    return { from: defaultWin.from, to: defaultWin.to }
  }

  const updateParentScope = (nextEstate: string) => {
    const allowed = new Set(sitesForScope(nextEstate).map((item) => item.id))
    const currentSites = revenueValues(draft.site)
    const keptSites = nextEstate
      ? currentSites.filter((id) => allowed.has(id))
      : currentSites
    const nextSite = keptSites.join("|")
    setRemovedLotCount(currentSites.length - keptSites.length)
    const clamped = clampForMultiLot(nextEstate, nextSite, draft.from, draft.to)
    setDraft({
      ...draft,
      estate: nextEstate,
      site: nextSite,
      from: clamped.from,
      to: clamped.to,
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
                  setTimeClampedNotice(false)
                }
                setOpen(next)
              }}
              activeCount={chips.length}
              disabled={hasError}
              onReset={() => {
                setRemovedLotCount(0)
                setTimeClampedNotice(false)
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
                    const clamped = clampForMultiLot(draft.estate, value, draft.from, draft.to)
                    setDraft({ ...draft, site: value, from: clamped.from, to: clamped.to })
                  }}
                />
                <p className="revenue-filter-hint">
                  Chọn 1 bãi xe để xem chi tiết theo từng gói dịch vụ và lọc thời gian trong hôm nay; để trống hoặc chọn nhiều bãi để xem tổng hợp Công ty / Bãi xe (chỉ xem đến T-1).
                </p>
              </div>
              {removedLotCount > 0 ? (
                <p role="status" className="revenue-summary-removed-notice">
                  Đã bỏ {removedLotCount} bãi xe không thuộc phạm vi Công ty đã chọn. Kiểm tra lại ô Bãi xe trước khi áp dụng.
                </p>
              ) : null}
              {timeClampedNotice ? (
                <p role="status" className="revenue-summary-removed-notice">
                  Chuyển sang chế độ nhiều bãi: đã điều chỉnh khoảng thời gian về mốc chốt T-1 ({formatDateTimeLabel(multiLotMaxTo)}).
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
                  max={activeMaxTo}
                  value={draft.from}
                  onChange={(event) => {
                    setTimeClampedNotice(false)
                    setDraft({ ...draft, from: event.target.value })
                  }}
                />
              </Field>
              <div>
                <Field
                  label="Đến thời điểm"
                  required
                  error={toError || undefined}
                >
                  <Input
                    type="datetime-local"
                    aria-label="Đến thời điểm"
                    max={activeMaxTo}
                    value={draft.to}
                    onChange={(event) => {
                      setTimeClampedNotice(false)
                      setDraft({ ...draft, to: event.target.value })
                    }}
                  />
                </Field>
                <p className="revenue-filter-hint">
                  {isSingleLotDraft
                    ? `Đang chọn 1 bãi xe: có thể lọc thời gian trong hôm nay (tối đa ${formatDateTimeLabel(singleLotMaxTo)}, gồm ca đang chạy).`
                    : `Chế độ nhiều bãi: chỉ xem số liệu đến hết ngày doanh thu T-1 (${formatDateTimeLabel(multiLotMaxTo)}).`}
                </p>
              </div>
            </VPFilterSheet>
        }
      />
      <VPActiveFilters
        chips={chips}
        onEditFilters={() => {
          setDraft({ estate, site, from, to })
          setRemovedLotCount(0)
          setTimeClampedNotice(false)
          setOpen(true)
        }}
        onRemove={(key) => {
          if (key === "estate") {
            const nextScoped = sitesForScope("", site)
            const needResetTime = nextScoped.length !== 1 && exceedsMultiLotMax
            update({ estate: null, ...(needResetTime ? { fromTime: null, toTime: null } : {}), page: null })
          } else if (key === "site") {
            const nextScoped = sitesForScope(estate, "")
            const needResetTime = nextScoped.length !== 1 && exceedsMultiLotMax
            update({ site: null, ...(needResetTime ? { fromTime: null, toTime: null } : {}), page: null })
          }
        }}
        onClearAll={clearScopeOnly}
      />
    </>
  )
}
