import { useEffect, useState } from "react"
import { ArrowRight, CalendarClock, ListFilter, Radio, Search } from "lucide-react"
import { Button, Field, Form, Input } from "./ui"
import { estates } from "./data"
import { allowedSites, shiftDay, vnNow } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import type { UpdateParams } from "./parking-ui"
import RevenueMultiFilter from "./RevenueMultiFilter"
import { revenueMatches, revenueValues } from "./revenue-filter-values"
import {
  REVENUE_DAY_START_HOUR,
  defaultSummaryWindow,
  runningShiftWindow,
  summaryWindowError,
  todayToNowWindow,
} from "./revenue-accounting"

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
  const [draft, setDraft] = useState({ estate, site, from, to })
  useEffect(() => setDraft({ estate, site, from, to }), [estate, site, from, to])
  const sites = allowedSites(access)
  const permittedEstates = estates.filter((item) => sites.some((s) => s.estate === item.id))
  const filteredSites = sites.filter((item) => revenueMatches(item.estate, draft.estate))
  const pending = draft.estate !== estate || draft.site !== site || draft.from !== from || draft.to !== to
  const error = summaryWindowError(draft.from, draft.to)

  const defaultWin = defaultSummaryWindow(cutoff, startHour)
  const nextAfterCutoff = shiftDay(cutoff, 1)
  const monthStart = `${cutoff.slice(0, 7)}-01`
  const lastMonthEnd = shiftDay(monthStart, -1)
  const lastMonthStart = `${lastMonthEnd.slice(0, 7)}-01`

  const presets = [
    {
      key: "running-shift",
      label: "Ca đang chạy",
      live: true,
      resolve: () => runningShiftWindow(vnNow()),
    },
    {
      key: "today-now",
      label: "Hôm nay đến hiện tại",
      live: true,
      resolve: () => todayToNowWindow(vnNow(), startHour),
    },
    {
      key: "default-t1",
      label: `Ngày gần nhất (${startHour} T-1 – ${startHour} hôm nay)`,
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
    {
      key: "last-month",
      label: "Tháng trước",
      live: false,
      from: `${lastMonthStart}T${startHour}`,
      to: `${monthStart}T${startHour}`,
    },
  ]

  const apply = () => {
    if (error) return
    update({
      estate: draft.estate || null,
      site: draft.site || null,
      fromTime: draft.from,
      toTime: draft.to,
      start: null,
      end: null,
      month: null,
      closeStatus: null,
      page: null,
    })
  }

  const reset = () => {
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
      closeStatus: null,
      page: null,
    })
  }

  return (
    <Form
      className="panel filter-panel lookup-filter-panel revenue-filter-panel"
      aria-label="Bộ lọc Doanh thu tổng hợp"
      onSubmit={(event) => {
        event.preventDefault()
        apply()
      }}
    >
      <div className="filter-heading">
        <span>
          <ListFilter size={16} />
          <strong>Bộ lọc tra cứu</strong>
          {pending && <span className="filter-pending">Chưa áp dụng</span>}
        </span>
        <Button variant="ghost" onClick={reset}>
          Xóa bộ lọc
        </Button>
      </div>
      <div className="filter-grid lookup-filter-row">
        <RevenueMultiFilter
          label="Công ty PnL"
          value={draft.estate}
          allLabel="Tất cả công ty PnL"
          options={permittedEstates.map((item) => ({ value: item.id, label: item.name }))}
          change={(value) => {
            const keptSites = revenueValues(draft.site).filter((id) =>
              sites.some((item) => item.id === id && revenueMatches(item.estate, value)),
            )
            setDraft({ ...draft, estate: value, site: keptSites.join("|") })
          }}
        />
        <RevenueMultiFilter
          label="Bãi xe"
          value={draft.site}
          allLabel="Tất cả bãi xe"
          options={filteredSites.map((item) => ({ value: item.id, label: item.label }))}
          change={(value) => setDraft({ ...draft, site: value })}
        />
      </div>
      <p className="lookup-multi-hint">
        Mặc định hôm qua {startHour} – hôm nay {startHour} (giờ chốt ca). Hỗ trợ chọn đến thời điểm hiện tại để xem ca đang chạy; chọn nhiều công ty PnL hoặc bãi xe để đối chiếu tổng hợp hoặc xuất gộp 1 file ZFI014 lên SAP.
      </p>
      <div className="lookup-time-section">
        <div className="lookup-time-fields">
          <div className="date-field">
            <Field label="Khoảng thời gian (GMT+7)" required error={error || undefined}>
              <div className="date-range revenue-datetime-range">
                <CalendarClock size={15} />
                <Input
                  type="datetime-local"
                  aria-label="Từ thời điểm"
                  value={draft.from}
                  onChange={(event) => setDraft({ ...draft, from: event.target.value })}
                />
                <span className="date-arrow">
                  <ArrowRight size={14} />
                </span>
                <Input
                  type="datetime-local"
                  aria-label="Đến thời điểm"
                  value={draft.to}
                  onChange={(event) => setDraft({ ...draft, to: event.target.value })}
                />
              </div>
            </Field>
          </div>
          <div className="quick-dates">
            {presets.map((preset) => {
              const selected = !preset.live && draft.from === preset.from && draft.to === preset.to
              return (
                <Button
                  key={preset.key}
                  variant="ghost"
                  aria-pressed={selected}
                  className={`${selected ? "quick-selected" : ""}${preset.live ? " revenue-quick-live" : ""}`.trim()}
                  onClick={() => {
                    const resolved = preset.resolve ? preset.resolve() : { from: preset.from!, to: preset.to! }
                    setDraft({ ...draft, from: resolved.from, to: resolved.to })
                  }}
                >
                  {preset.live && <Radio size={13} />}
                  {preset.label}
                </Button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="lookup-filter-footer">
        <Button variant="primary" type="submit" disabled={!!error}>
          <Search size={14} />
          Áp dụng
        </Button>
      </div>
    </Form>
  )
}
