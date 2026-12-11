import { useEffect, useState } from "react"
import { ArrowRight, CalendarClock } from "lucide-react"
import { Field, Input } from "./ui"
import { estates } from "./data"
import { allowedSites, shiftDay, vnNow } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import type { UpdateParams } from "./parking-ui"
import RevenueMultiFilter from "./RevenueMultiFilter"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import {
  REVENUE_DAY_START_HOUR,
  defaultSummaryWindow,
  summaryWindowError,
  todayToNowWindow,
} from "./revenue-accounting"
import {
  VPActiveFilters,
  VPFilterSheet,
  VPQuickRangeTabs,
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
  useEffect(() => setDraft({ estate, site, from, to }), [estate, site, from, to])
  const sites = allowedSites(access)
  const permittedEstates = estates.filter((item) => sites.some((s) => s.estate === item.id))
  const filteredSites = sites.filter((item) => revenueMatches(item.estate, draft.estate))
  const error = summaryWindowError(draft.from, draft.to)

  const defaultWin = defaultSummaryWindow(cutoff, startHour)
  const nextAfterCutoff = shiftDay(cutoff, 1)
  const monthStart = `${cutoff.slice(0, 7)}-01`
  const todayWin = todayToNowWindow(vnNow(), startHour)

  const presets = [
    {
      key: "today-now",
      label: "Hôm nay",
      live: true,
      resolve: () => todayToNowWindow(vnNow(), startHour),
    },
    {
      key: "default-t1",
      label: "Ngày gần nhất",
      live: false,
      from: defaultWin.from,
      to: defaultWin.to,
    },
    {
      key: "last-7",
      label: "7 ngày trước",
      live: false,
      from: `${shiftDay(cutoff, -6)}T${startHour}`,
      to: `${nextAfterCutoff}T${startHour}`,
    },
    {
      key: "this-month",
      label: "Tháng này",
      live: false,
      from: `${monthStart}T${startHour}`,
      to: `${nextAfterCutoff}T${startHour}`,
    },
  ]

  const matchPreset = (f: string, t: string) => {
    const fixed = presets.find((p) => !p.live && p.from === f && p.to === t)
    if (fixed) return fixed.key
    if (f === todayWin.from && t > defaultWin.to) return "today-now"
    return undefined
  }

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

  const resetAll = () => {
    const next = { estate: access.estate || "", site: "", from: defaultWin.from, to: defaultWin.to }
    setDraft(next)
    update({
      estate: next.estate || null,
      site: null,
      fromTime: null,
      toTime: null,
      start: null,
      end: null,
      month: null,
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
            label: "Công ty PnL",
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

  return (
    <>
      <VPToolbar
        left={
          <>
            <VPQuickRangeTabs
              options={presets}
              value={matchPreset(from, to)}
              onChange={(key) => {
                const preset = presets.find((p) => p.key === key)
                if (!preset) return
                const resolved = preset.resolve
                  ? preset.resolve()
                  : { from: preset.from!, to: preset.to! }
                commit({ estate, site, from: resolved.from, to: resolved.to })
              }}
            />
            <span className="vp-period-text">
              {formatDateTimeLabel(from)} – {formatDateTimeLabel(to)}
            </span>
          </>
        }
        right={
          <VPFilterSheet
            open={open}
            onOpenChange={(next) => {
              if (next) setDraft({ estate, site, from, to })
              setOpen(next)
            }}
            activeCount={chips.length}
            disabled={!!error}
            onReset={() =>
              setDraft({
                estate: access.estate || "",
                site: "",
                from: defaultWin.from,
                to: defaultWin.to,
              })
            }
            onApply={() => commit(draft)}
          >
            <Field
              label="Khoảng thời gian (GMT+7)"
              required
              error={error || undefined}
              hint={`Mặc định hôm qua ${startHour} – hôm nay ${startHour} (giờ chốt ca).`}
            >
              <div className="date-range revenue-datetime-range">
                <CalendarClock size={15} />
                <Input
                  type="datetime-local"
                  aria-label="Từ thời điểm"
                  value={draft.from}
                  onChange={(event) =>
                    setDraft({ ...draft, from: event.target.value })
                  }
                />
                <span className="date-arrow">
                  <ArrowRight size={14} />
                </span>
                <Input
                  type="datetime-local"
                  aria-label="Đến thời điểm"
                  value={draft.to}
                  onChange={(event) =>
                    setDraft({ ...draft, to: event.target.value })
                  }
                />
              </div>
            </Field>
            <RevenueMultiFilter
              label="Công ty PnL"
              value={draft.estate}
              allLabel="Tất cả công ty PnL"
              options={permittedEstates.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
              change={(value) => {
                const keptSites = revenueValues(draft.site).filter((id) =>
                  sites.some(
                    (item) => item.id === id && revenueMatches(item.estate, value),
                  ),
                )
                setDraft({ ...draft, estate: value, site: keptSites.join("|") })
              }}
            />
            <RevenueMultiFilter
              label="Bãi xe"
              value={draft.site}
              allLabel="Tất cả bãi xe"
              options={filteredSites.map((item) => ({
                value: item.id,
                label: item.label,
              }))}
              change={(value) => setDraft({ ...draft, site: value })}
            />
          </VPFilterSheet>
        }
      />
      <VPActiveFilters
        chips={chips}
        onEditFilters={() => {
          setDraft({ estate, site, from, to })
          setOpen(true)
        }}
        onRemove={(key) => {
          if (key === "estate") {
            update({ estate: null, site: null, page: null })
          } else if (key === "site") {
            update({ site: null, page: null })
          }
        }}
        onClearAll={resetAll}
      />
    </>
  )
}
