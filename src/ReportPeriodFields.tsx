import { ArrowRight, CalendarDays } from "lucide-react"
import type { ReactNode } from "react"
import { Field, Input } from "./ui"
import {
  VPQuickRangeTabs,
  matchStandardPreset,
  standardPeriodPresets,
} from "./FilterUI"

type Period = { start: string; end: string }

export default function ReportPeriodFields({
  period,
  min,
  max,
  inputMax = max,
  error,
  label = "Kỳ báo cáo",
  onChange,
  children,
}: {
  period: Period
  min?: string
  max: string
  inputMax?: string
  error?: string
  label?: string
  onChange: (period: Period) => void
  children?: ReactNode
}) {
  const presets = standardPeriodPresets(max)
  return (
    <div className="vp-sheet-period-block">
      <div className="date-field">
        <Field label={label} required error={error || undefined}>
          <div className="date-range">
            <CalendarDays size={15} />
            <Input type="date" aria-label="Từ ngày" min={min} max={inputMax} value={period.start}
              onChange={(event) => onChange({ start: event.target.value, end: period.end })} />
            <span className="date-arrow"><ArrowRight size={14} /></span>
            <Input type="date" aria-label="Đến ngày" min={min} max={inputMax} value={period.end}
              onChange={(event) => onChange({ start: period.start, end: event.target.value })} />
          </div>
        </Field>
      </div>
      {children}
      <VPQuickRangeTabs
        options={presets}
        value={matchStandardPreset(period, max)}
        onChange={(key) => {
          const found = presets.find((item) => item.key === key)
          if (found) onChange({ start: found.start, end: found.end })
        }}
      />
    </div>
  )
}
