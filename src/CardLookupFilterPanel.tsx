import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { ArrowLeft, Info } from "lucide-react"
import { cardTypes, customerGroups, date, estates, maxDate, today, vehicles } from "./data"
import ReportPeriodFields from "./ReportPeriodFields"
import CardLookupMultiFilter from "./CardLookupMultiFilter"
import CardGeographyFields from "./CardGeographyFields"
import { defaultCardGeography, regionName } from "./card-regions"
import type { CardGeography } from "./card-regions"
import { cardTechnologies, unknownTechnology } from "./vehicle-energy"
import {
  lookupAlerts,
  lookupStatuses,
  normalizeLookupStatuses,
  defaultCardLookupFilters,
  lookupDateError,
  lookupSelectionError,
  movementKinds,
  stockMetricLabels,
} from "./report-model"
import type { CardLookupFilters, LookupStatus } from "./report-model"
import { Button } from "./ui"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"

const firstReportDate = "2026-09-01"
const movementLabelMap = Object.fromEntries(
  movementKinds.map((value, index) => [value, stockMetricLabels[index + 2]]),
)

export default function CardLookupFilterPanel({
  filters,
  geography = defaultCardGeography,
  onApply,
  onBack,
  rightExtra,
}: {
  filters: CardLookupFilters
  geography?: CardGeography
  onApply: (filters: CardLookupFilters) => void
  onBack?: () => void
  rightExtra?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(filters)
  const [scopeNotice, setScopeNotice] = useState("")
  useEffect(() => {
    setDraft(filters)
    setScopeNotice("")
  }, [filters])

  const movements = draft.mode === "movement"
  const update = (patch: Partial<CardLookupFilters>) =>
    setDraft((current) => ({ ...current, ...patch }))
  const error = lookupDateError(draft)
  const selectionError = lookupSelectionError(draft)

  const estateLabel = (id: string) =>
    estates.find((e) => e.id === id)?.name || id
  const parkLabel = (key: string) =>
    geography.parks.find((option) => option.value === key)?.label || key

  const isDefaultPeriod =
    filters.mode === "current" &&
    filters.start === today &&
    filters.end === today
  const appliedMovements =
    filters.mode === "movement"
      ? (filters.movement.length ? filters.movement : [...movementKinds]).map(
          (k) => movementLabelMap[k] || k,
        )
      : []

  const chips: VPActiveFilterChip[] = [
    ...(!isDefaultPeriod
      ? [
          {
            key: "period",
            label:
              filters.start === filters.end
                ? `Ngày: ${date(filters.end)}`
                : `Kỳ: ${date(filters.start)} – ${date(filters.end)}`,
          },
        ]
      : []),
    ...(appliedMovements.length
      ? [{ key: "movement", label: "Biến động", values: appliedMovements }]
      : []),
    ...(filters.estate.length
      ? [
          {
            key: "estate",
            label: "Công ty PnL",
            values: filters.estate.map(estateLabel),
          },
        ]
      : []),
    ...(filters.regionCodes?.length
      ? [{ key: "regionCodes", label: "Vùng", values: filters.regionCodes.map(regionName) }]
      : []),
    ...(filters.park.length
      ? [
          {
            key: "park",
            label: "TTTM/Bãi xe",
            values: filters.park.map(parkLabel),
          },
        ]
      : []),
    ...(filters.type.length
      ? [{ key: "type", label: "Loại thẻ", values: filters.type }]
      : []),
    ...(filters.vehicle.length
      ? [{ key: "vehicle", label: "Phương tiện", values: filters.vehicle }]
      : []),
    ...(filters.statuses.length &&
    filters.statuses.length < lookupStatuses.length
      ? [{ key: "statuses", label: "Trạng thái", values: filters.statuses }]
      : []),
    ...((filters.technology || []).length
      ? [
          {
            key: "technology",
            label: "Kiểu thẻ",
            values: filters.technology || [],
          },
        ]
      : []),
    ...(filters.group.length
      ? [{ key: "group", label: "Nhóm thuê bao", values: filters.group }]
      : []),
    ...(filters.alert.length
      ? [{ key: "alert", label: "Cảnh báo", values: filters.alert }]
      : []),
  ]

  function clearAll() {
    const cleared: CardLookupFilters = {
      ...defaultCardLookupFilters,
      start: filters.start,
      end: filters.end,
      mode: filters.mode === "current" ? "current" : "snapshot",
    }
    setDraft(cleared)
    setScopeNotice("")
    onApply(cleared)
  }

  function resetDraft() {
    setDraft({
      ...defaultCardLookupFilters,
      keyword: filters.keyword,
      start: today,
      end: today,
      mode: "current",
    })
    setScopeNotice("")
  }

  function removeChip(key: string) {
    if (key === "keyword") {
      onApply({ ...filters, keyword: "" })
    } else if (key === "period") {
      onApply({
        ...filters,
        start: today,
        end: today,
        mode: filters.mode === "movement" ? "movement" : "current",
      })
    } else if (key === "movement") {
      onApply({
        ...filters,
        mode: filters.start === today && filters.end === today ? "current" : "snapshot",
        movement: [],
      })
    } else if (key === "estate") {
      onApply({ ...filters, estate: [], park: [] })
    } else if (key === "regionCodes") {
      onApply({ ...filters, regionCodes: [] })
    } else if (key === "park") {
      onApply({ ...filters, park: [] })
    } else if (key === "type") {
      onApply({ ...filters, type: [] })
    } else if (key === "vehicle") {
      onApply({ ...filters, vehicle: [] })
    } else if (key === "statuses") {
      onApply({ ...filters, statuses: [...lookupStatuses] })
    } else if (key === "technology") {
      onApply({ ...filters, technology: [] })
    } else if (key === "group") {
      onApply({ ...filters, group: [] })
    } else if (key === "alert") {
      onApply({ ...filters, alert: [] })
    }
  }

  return (
    <>
      <VPToolbar
        left={
          <>
            {onBack ? (
              <Button variant="ghost" onClick={onBack}>
                <ArrowLeft size={14} /> Quay lại báo cáo
              </Button>
            ) : null}
            <VPSearchInput
              value={filters.keyword}
              ariaLabel="Tìm thẻ"
              placeholder="Mã thẻ, mã hai mặt, chủ thẻ, biển số…"
              onSearch={(keyword) => onApply({ ...filters, keyword })}
            />
          </>
        }
        right={
          <>
            {rightExtra}
            <VPFilterSheet
              open={open}
              onOpenChange={(next) => {
                if (next) {
                  setDraft(filters)
                  setScopeNotice("")
                }
                setOpen(next)
              }}
              activeCount={chips.length}
              disabled={!!error || !!selectionError}
              onReset={resetDraft}
              onApply={() =>
                onApply(movements ? draft : { ...draft, movement: [] })
              }
            >
              <div>
                <ReportPeriodFields
                  period={draft}
                  min={firstReportDate}
                  max={maxDate}
                  inputMax={today}
                  error={error}
                  onChange={(period) =>
                    update({
                      ...period,
                      mode: movements
                        ? "movement"
                        : period.start === today && period.end === today
                          ? "current"
                          : "snapshot",
                    })
                  }
                />
                <p className="lookup-time-hint" id="lookup-time-hint">
                  <Info size={13} />
                  <span>
                    {movements
                      ? "Biến động tính trong kỳ; trạng thái, nhóm thuê bao và cảnh báo xét tại ngày Đến ngày."
                      : error
                        ? "Chọn kỳ báo cáo hợp lệ để xem trạng thái thẻ."
                        : draft.mode === "current"
                          ? "Hai ngày cùng là hôm nay: xem trạng thái hiện tại."
                          : `Trạng thái và cảnh báo xét tại hết ngày ${date(draft.end)}; mỗi thẻ một dòng.`}
                  </span>
                </p>
              </div>
              <CardGeographyFields
                geography={geography}
                value={{ ...draft, regionCodes: draft.regionCodes ?? [] }}
                onChange={(selection) => {
                  setScopeNotice(
                    selection.park.length < draft.park.length
                      ? "Đã bỏ các TTTM/bãi xe ngoài phạm vi vừa chọn."
                      : "",
                  )
                  update(selection)
                }}
              />
              {scopeNotice ? (
                <p className="lookup-multi-notice" role="status">
                  {scopeNotice}
                </p>
              ) : null}
              <VPChipMultiSelect
                label="Loại thẻ"
                value={draft.type}
                options={cardTypes}
                onChange={(type) => update({ type })}
              />
              <VPChipMultiSelect
                label="Loại phương tiện"
                value={draft.vehicle}
                options={vehicles}
                onChange={(vehicle) => update({ vehicle })}
              />
              <VPChipMultiSelect
                label="Trạng thái"
                value={draft.statuses}
                options={lookupStatuses}
                error={
                  !draft.statuses.length
                    ? "Chọn ít nhất một trạng thái."
                    : undefined
                }
                note="Đang hoạt động: còn hiệu lực. Thẻ Khóa vẫn thuộc nhóm Khóa dù đã quá hạn."
                onChange={(values) =>
                  update({
                    statuses: normalizeLookupStatuses(values as LookupStatus[]),
                  })
                }
              />
              <VPChipMultiSelect
                label="Kiểu thẻ"
                value={draft.technology || []}
                options={[...cardTechnologies, unknownTechnology]}
                onChange={(technology) => update({ technology })}
              />
              <VPChipMultiSelect
                label="Loại biến động"
                value={
                  movements
                    ? draft.movement.length
                      ? draft.movement
                      : [...movementKinds]
                    : []
                }
                options={movementKinds.map((value, index) => ({
                  value,
                  label: stockMetricLabels[index + 2],
                }))}
                note="Bỏ chọn hết để xem danh sách thẻ tại ngày đến."
                onChange={(values) =>
                  update(
                    values.length
                      ? {
                          mode: "movement",
                          movement: values as CardLookupFilters["movement"],
                        }
                      : {
                          mode:
                            draft.start === today && draft.end === today
                              ? "current"
                              : "snapshot",
                          movement: [],
                        },
                  )
                }
              />
              <CardLookupMultiFilter
                label="Nhóm thuê bao"
                value={draft.group}
                onChange={(group) => update({ group })}
                allLabel="Tất cả nhóm thuê bao"
                options={customerGroups.map((value) => ({
                  value,
                  label: value,
                }))}
                note="Áp dụng cho thẻ Thuê bao tháng."
              />
              <VPChipMultiSelect
                label="Cảnh báo"
                value={draft.alert}
                options={lookupAlerts}
                note="Bỏ chọn hết để không giới hạn."
                onChange={(alert) => update({ alert })}
              />
              {selectionError ? (
                <p className="field-message" role="alert">
                  {selectionError}
                </p>
              ) : null}
            </VPFilterSheet>
          </>
        }
      />
      <VPActiveFilters
        keyword={filters.keyword}
        chips={chips}
        onEditFilters={() => {
          setDraft(filters)
          setScopeNotice("")
          setOpen(true)
        }}
        onRemove={removeChip}
        onClearAll={clearAll}
      />
    </>
  )
}
