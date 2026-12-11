import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { LoaderCircle, Radio, Search, Settings2, X } from "lucide-react"
import { Badge, Button, Form, Input, Overlay } from "./ui"

export interface VPActiveFilterChip {
  key: string
  label: string
  values?: readonly string[]
  editable?: boolean
  tooltip?: string
}

export interface VPOptionItem {
  value: string
  label: string
}

function normalizeOptions(
  options: ReadonlyArray<string | VPOptionItem>,
): VPOptionItem[] {
  return options.map((item) =>
    typeof item === "string" ? { value: item, label: item } : item,
  )
}

function daysBeforeIso(day: string, count: number) {
  const value = new Date(`${day}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() - count)
  return value.toISOString().slice(0, 10)
}

export function standardPeriodPresets(max: string) {
  const monthStart = `${max.slice(0, 7)}-01`
  const lastMonthEnd = daysBeforeIso(monthStart, 1)
  return [
    { key: "this-month", label: "Tháng này", start: monthStart, end: max },
    {
      key: "last-month",
      label: "Tháng trước",
      start: `${lastMonthEnd.slice(0, 7)}-01`,
      end: lastMonthEnd,
    },
    {
      key: "last-7-days",
      label: "7 ngày trước",
      start: daysBeforeIso(max, 6),
      end: max,
    },
  ] as const
}

export function matchStandardPreset(
  period: { start: string; end: string },
  max: string,
): string | undefined {
  return standardPeriodPresets(max).find(
    (preset) => preset.start === period.start && preset.end === period.end,
  )?.key
}

export function VPToolbar({
  left,
  right,
  className = "",
}: {
  left?: ReactNode
  right?: ReactNode
  className?: string
}) {
  return (
    <div className={`vp-toolbar ${className}`.trim()}>
      <div className="vp-toolbar-left">{left}</div>
      {right ? <div className="vp-toolbar-right">{right}</div> : null}
    </div>
  )
}

export function VPSearchInput({
  value,
  onSearch,
  placeholder = "Tìm kiếm…",
  ariaLabel = "Tìm kiếm",
  maxLength = 100,
  debounceMs = 250,
  className = "",
}: {
  value: string
  onSearch: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  maxLength?: number
  debounceMs?: number
  className?: string
}) {
  const [input, setInput] = useState(value ?? "")
  const onSearchRef = useRef(onSearch)
  onSearchRef.current = onSearch
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setInput((current) =>
      current.trim() === (value ?? "") ? current : (value ?? ""),
    )
  }, [value])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const schedule = (next: string) => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      onSearchRef.current(next.trim())
    }, debounceMs)
  }

  const commitNow = (next: string) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    onSearchRef.current(next.trim())
  }

  return (
    <div className={`vp-search-wrap ${className}`.trim()}>
      <Search size={16} className="vp-search-icon" aria-hidden="true" />
      <Input
        type="search"
        aria-label={ariaLabel}
        maxLength={maxLength}
        placeholder={placeholder}
        className="vp-search-input"
        value={input}
        onChange={(event) => {
          const next = event.target.value
          setInput(next)
          schedule(next)
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault()
            commitNow(input)
          }
        }}
      />
      {input ? (
        <button
          type="button"
          className="vp-search-clear"
          aria-label="Xóa tìm kiếm"
          onClick={() => {
            setInput("")
            commitNow("")
          }}
        >
          <X size={14} />
        </button>
      ) : null}
    </div>
  )
}

export function VPFilterSheet({
  open,
  onOpenChange,
  activeCount = 0,
  title = "Bộ lọc",
  triggerLabel = "Bộ lọc",
  onApply,
  onReset,
  applyLabel = "Áp dụng",
  resetLabel = "Đặt lại",
  disabled = false,
  busy = false,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeCount?: number
  title?: string
  triggerLabel?: string
  onApply: () => void
  onReset: () => void
  applyLabel?: string
  resetLabel?: string
  disabled?: boolean
  busy?: boolean
  children: ReactNode
}) {
  const handleApply = () => {
    if (disabled || busy) return
    onApply()
    onOpenChange(false)
  }

  return (
    <>
      <Button
        variant="default"
        className="vp-filter-trigger"
        aria-label={
          activeCount > 0 ? `${triggerLabel} (${activeCount})` : triggerLabel
        }
        aria-expanded={open}
        onClick={() => onOpenChange(true)}
      >
        <Settings2 size={15} />
        <span>{triggerLabel}</span>
        {activeCount > 0 ? (
          <span className="vp-badge-number" aria-hidden="true">
            {activeCount}
          </span>
        ) : null}
      </Button>
      {open ? (
        <Overlay
          drawer
          title={title}
          onClose={() => onOpenChange(false)}
          footer={
            <>
              <Button onClick={onReset}>{resetLabel}</Button>
              <Button
                variant="primary"
                disabled={disabled || busy}
                onClick={handleApply}
              >
                {busy ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : null}
                {applyLabel}
              </Button>
            </>
          }
        >
          <Form
            className="vp-filter-sheet-fields"
            onSubmit={(event) => {
              event.preventDefault()
              handleApply()
            }}
          >
            {children}
          </Form>
        </Overlay>
      ) : null}
    </>
  )
}

export function VPActiveFilters({
  keyword,
  chips = [],
  onRemove,
  onEditFilters,
  onClearAll,
  className = "",
}: {
  keyword?: string
  chips?: VPActiveFilterChip[]
  onRemove: (key: string) => void
  onEditFilters?: () => void
  onClearAll: () => void
  className?: string
}) {
  const trimmedKeyword = keyword?.trim()
  const items = [
    ...(trimmedKeyword
      ? [
          {
            key: "keyword",
            label: `Từ khóa: ${trimmedKeyword}`,
            fullLabel: `Từ khóa: ${trimmedKeyword}`,
            tooltip: undefined as string | undefined,
            editable: false,
            extraCount: 0,
          },
        ]
      : []),
    ...chips.map((chip) => {
      const [first, ...rest] = chip.values ?? []
      return {
        key: chip.key,
        editable: chip.editable ?? Boolean(onEditFilters),
        label: first === undefined ? chip.label : `${chip.label}: ${first}`,
        fullLabel: chip.values?.length
          ? `${chip.label}: ${chip.values.join(", ")}`
          : chip.label,
        tooltip: chip.tooltip,
        extraCount: rest.length,
      }
    }),
  ]

  if (items.length === 0) return null

  return (
    <div
      className={`vp-active-filters ${className}`.trim()}
      aria-label="Bộ lọc đang áp dụng"
    >
      <span className="vp-active-filters-label">Đang lọc:</span>
      {items.map((chip) => {
        const tip = chip.tooltip ?? (chip.extraCount > 0 ? chip.fullLabel : undefined)
        return (
          <span
            className="vp-active-chip"
            key={chip.key}
            title={tip}
          >
            {chip.editable && onEditFilters ? (
              <button
                type="button"
                className="vp-active-chip-edit"
                onClick={onEditFilters}
              >
                <span className="vp-active-chip-text">{chip.label}</span>
                {chip.extraCount > 0 ? (
                  <span className="vp-badge-number vp-badge-number-sm">
                    +{chip.extraCount}
                  </span>
                ) : null}
              </button>
            ) : (
              <span className="vp-active-chip-static">
                <span className="vp-active-chip-text">{chip.label}</span>
                {chip.extraCount > 0 ? (
                  <span className="vp-badge-number vp-badge-number-sm">
                    +{chip.extraCount}
                  </span>
                ) : null}
              </span>
            )}
            <Button
              variant="ghost"
              className="vp-active-chip-remove"
              title={tip}
              aria-label={`Bỏ lọc ${chip.fullLabel}`}
              onClick={() => onRemove(chip.key)}
            >
              <X size={13} />
            </Button>
          </span>
        )
      })}
      <Button
        variant="link"
        className="vp-active-clear-all"
        onClick={onClearAll}
      >
        Xóa tất cả
      </Button>
    </div>
  )
}

export function VPChipMultiSelect({
  label,
  value,
  options,
  onChange,
  note,
  error,
  disabled = false,
  className = "",
}: {
  label: string
  value: readonly string[]
  options: ReadonlyArray<string | VPOptionItem>
  onChange: (next: string[]) => void
  note?: string
  error?: string
  disabled?: boolean
  className?: string
}) {
  const items = normalizeOptions(options)
  const toggle = (itemValue: string) => {
    if (disabled) return
    const next = value.includes(itemValue)
      ? value.filter((item) => item !== itemValue)
      : [...value, itemValue]
    onChange(next)
  }

  return (
    <div className={`field vp-chip-field ${error ? "field-error" : ""} ${className}`.trim()}>
      <span className="field-label">{label}</span>
      <div className="vp-chip-group" role="group" aria-label={label}>
        {items.map((option) => {
          const active = value.includes(option.value)
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              className={`vp-chip-pill ${active ? "is-active chip-gradient-active" : ""}`.trim()}
              onClick={() => toggle(option.value)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      {error ? (
        <span className="field-message">{error}</span>
      ) : note ? (
        <span className="field-hint">{note}</span>
      ) : null}
    </div>
  )
}

export function VPChipSingleSelect({
  label,
  value,
  options,
  onChange,
  allowClear = true,
  note,
  disabled = false,
  className = "",
}: {
  label: string
  value: string
  options: ReadonlyArray<string | VPOptionItem>
  onChange: (next: string) => void
  allowClear?: boolean
  note?: string
  disabled?: boolean
  className?: string
}) {
  const items = normalizeOptions(options)
  return (
    <div className={`field vp-chip-field ${className}`.trim()}>
      <span className="field-label">{label}</span>
      <div className="vp-chip-group" role="group" aria-label={label}>
        {items.map((option) => {
          const active = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              className={`vp-chip-pill ${active ? "is-active chip-gradient-active" : ""}`.trim()}
              onClick={() => {
                if (disabled) return
                onChange(active && allowClear ? "" : option.value)
              }}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      {note ? <span className="field-hint">{note}</span> : null}
    </div>
  )
}

export function VPQuickRangeTabs({
  options,
  value,
  onChange,
  ariaLabel = "Chọn nhanh kỳ báo cáo",
  className = "",
}: {
  options: ReadonlyArray<{ key: string; label: string; live?: boolean }>
  value?: string
  onChange: (key: string) => void
  ariaLabel?: string
  className?: string
}) {
  return (
    <div
      className={`vp-quick-tabs ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const active = value === option.key
        return (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={active}
            className={`vp-quick-tab ${active ? "is-active" : ""} ${option.live ? "is-live" : ""}`.trim()}
            onClick={() => onChange(option.key)}
          >
            {option.live ? <Radio size={13} aria-hidden="true" /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function VPStatusInline({
  label,
  tone,
  statusText,
}: {
  label: ReactNode
  tone: "green" | "amber" | "red" | "neutral"
  statusText: string
}) {
  return (
    <div className="vp-status-inline" role="status">
      <span className="vp-status-inline-text">{label}</span>
      <Badge tone={tone}>{statusText}</Badge>
    </div>
  )
}
