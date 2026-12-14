import { useState } from "react"
import {
  Ban,
  CalendarClock,
  Clock,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react"
import {
  Badge,
  Button,
  Field,
  Form,
  Heading,
  Input,
  Overlay,
  Select,
  Textarea,
} from "./ui"
import { date, fmt } from "./data"
import {
  DEFAULT_OVERSTAY_THRESHOLD_HOURS,
  canDeclare,
  canManageLotThreshold,
  declarationStatus,
  effectiveEnd,
  effectiveRecord,
  isDay,
  minuteIso,
  parkingVehicles,
  shiftDay,
  supportsCharging,
  thresholdAt,
  timeSpan,
  vnNow,
  vnToday,
} from "./parking-model"
import type {
  Audit,
  Capacity,
  Declaration,
  ParkingAccess,
  ParkingSettings,
  Plan,
  Schedule,
  Shift,
  Threshold,
  Vehicle,
} from "./parking-model"
import { planWarning } from "./parking-declarations"

export type LotDeclTab = "capacities" | "plans" | "schedules" | "thresholds"

export interface CreateLotCapacityRow {
  design: string
  planned: string
  actual: string
  charging: string
}

export interface CreateLotPlanRow {
  id: string
  vehicle: Vehicle
  month: string
  hours: string
}

export interface CreateLotDeclarationsDraft {
  capacities: Record<Vehicle, CreateLotCapacityRow>
  scheduleFrom: string
  scheduleTo: string
  shifts: Shift[]
  plans: CreateLotPlanRow[]
  thresholdHours: string
  thresholdNote: string
}

export interface CreateLotDeclarationsErrors {
  capacities: Partial<
    Record<Vehicle, Partial<Record<keyof CreateLotCapacityRow, string>>>
  >
  scheduleFrom?: string
  scheduleTo?: string
  shifts?: string
  plans: Record<string, Partial<Record<"month" | "hours", string>>>
  thresholdHours?: string
  thresholdNote?: string
}

const allowedTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const whole = (value: string) =>
  /^\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value))

export function emptyCreateLotDeclarations(): CreateLotDeclarationsDraft {
  return {
    capacities: {
      "Ô tô": { design: "", planned: "", actual: "", charging: "0" },
      "Xe máy": { design: "", planned: "", actual: "", charging: "0" },
      "Xe đạp": { design: "", planned: "", actual: "", charging: "0" },
    },
    scheduleFrom: "00:00",
    scheduleTo: "00:00",
    shifts: [
      { name: "Ca 1", from: "07:00", to: "15:00" },
      { name: "Ca 2", from: "15:00", to: "23:00" },
      { name: "Ca 3", from: "23:00", to: "07:00" },
    ],
    plans: [],
    thresholdHours: String(DEFAULT_OVERSTAY_THRESHOLD_HOURS),
    thresholdNote: "",
  }
}

export function validateShiftsList(shifts: Shift[]): string | undefined {
  if (
    shifts.length < 1 ||
    shifts.length > 4 ||
    shifts.some(
      (shift) =>
        !shift.name.trim() || !allowedTime(shift.from) || !allowedTime(shift.to),
    )
  ) {
    return "Nhập đủ tên và giờ cho 1 đến 4 ca trực."
  }
  const names = new Set(shifts.map((s) => s.name.trim().toLowerCase()))
  if (names.size !== shifts.length) {
    return "Tên các ca trực không được trùng nhau."
  }
  if (
    shifts.some(
      (shift, index) => shift.to !== shifts[(index + 1) % shifts.length].from,
    ) ||
    shifts.reduce((total, shift) => total + timeSpan(shift.from, shift.to), 0) !==
      1440
  ) {
    return "Các ca phải nối tiếp, phủ đủ 24 giờ và không chồng nhau."
  }
  return undefined
}

export function validateCreateLotDeclarations(
  draft: CreateLotDeclarationsDraft,
): CreateLotDeclarationsErrors {
  const errors: CreateLotDeclarationsErrors = { capacities: {}, plans: {} }

  for (const vehicle of parkingVehicles) {
    const row = draft.capacities[vehicle]
    const hasCharging = supportsCharging(vehicle)
    const hasAny =
      row.design.trim() !== "" ||
      row.planned.trim() !== "" ||
      row.actual.trim() !== "" ||
      (hasCharging &&
        row.charging.trim() !== "" &&
        row.charging.trim() !== "0")
    if (!hasAny) continue

    const rowErrors: Partial<Record<keyof CreateLotCapacityRow, string>> = {}
    const fields =
      hasCharging
        ? (["design", "planned", "actual", "charging"] as const)
        : (["design", "planned", "actual"] as const)
    for (const key of fields) {
      if (!whole(row[key])) rowErrors[key] = "Nhập số nguyên ≥ 0."
    }
    if (
      !rowErrors.design &&
      !rowErrors.planned &&
      Number(row.planned) > Number(row.design)
    ) {
      rowErrors.planned = "Không vượt quy hoạch."
    }
    if (
      !rowErrors.design &&
      !rowErrors.actual &&
      Number(row.actual) > Number(row.design)
    ) {
      rowErrors.actual = "Không vượt quy hoạch."
    }
    if (
      hasCharging &&
      !rowErrors.actual &&
      !rowErrors.charging &&
      Number(row.charging) > Number(row.actual)
    ) {
      rowErrors.charging = "Không vượt thực tế."
    }
    if (Object.keys(rowErrors).length) errors.capacities[vehicle] = rowErrors
  }

  if (!allowedTime(draft.scheduleFrom)) {
    errors.scheduleFrom = "Vui lòng nhập giờ bắt đầu."
  }
  if (!allowedTime(draft.scheduleTo)) {
    errors.scheduleTo = "Vui lòng nhập giờ kết thúc."
  }
  if (
    !errors.scheduleFrom &&
    !errors.scheduleTo &&
    timeSpan(draft.scheduleFrom, draft.scheduleTo) < 60
  ) {
    errors.scheduleTo = "Giờ khai thác phải từ 1 đến 24 giờ."
  }
  const shiftError = validateShiftsList(draft.shifts)
  if (shiftError) errors.shifts = shiftError

  const seenPlans = new Set<string>()
  for (const plan of draft.plans) {
    const rowErr: Partial<Record<"month" | "hours", string>> = {}
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(plan.month)) {
      rowErr.month = "Chọn tháng hợp lệ."
    } else {
      const key = `${plan.vehicle}/${plan.month}`
      if (seenPlans.has(key)) rowErr.month = "Trùng loại xe và tháng."
      seenPlans.add(key)
    }
    if (!whole(plan.hours)) rowErr.hours = "Nhập số giờ ≥ 0."
    if (Object.keys(rowErr).length) errors.plans[plan.id] = rowErr
  }

  if (draft.thresholdHours.trim() !== "") {
    if (
      !whole(draft.thresholdHours) ||
      Number(draft.thresholdHours) < 1 ||
      Number(draft.thresholdHours) > 720
    ) {
      errors.thresholdHours = "Ngưỡng phải từ 1 đến 720 giờ."
    }
  }
  if (draft.thresholdNote.length > 500) {
    errors.thresholdNote = "Ghi chú tối đa 500 ký tự."
  }

  return errors
}

export function hasCreateLotDeclarationErrors(
  errors: CreateLotDeclarationsErrors,
): boolean {
  return Boolean(
    errors.scheduleFrom ||
      errors.scheduleTo ||
      errors.shifts ||
      errors.thresholdHours ||
      errors.thresholdNote ||
      Object.keys(errors.capacities).length > 0 ||
      Object.keys(errors.plans).length > 0,
  )
}

export function commitCreateLotDeclarations(
  latest: ParkingSettings,
  lotId: string,
  lotLabel: string,
  estateId: string,
  draft: CreateLotDeclarationsDraft,
  actor: string,
  today = vnToday(),
): ParkingSettings {
  const updated = minuteIso(vnNow())
  const newCaps: Capacity[] = []
  const newPlans: Plan[] = []
  const newThresholds: Threshold[] = []
  const audits: Audit[] = []

  for (const vehicle of parkingVehicles) {
    const row = draft.capacities[vehicle]
    if (
      row.design.trim() === "" &&
      row.planned.trim() === "" &&
      row.actual.trim() === ""
    ) {
      continue
    }
    const record: Capacity = {
      id: `cap-${crypto.randomUUID()}`,
      site: lotId,
      vehicle,
      design: Number(row.design),
      planned: Number(row.planned),
      actual: Number(row.actual),
      charging: supportsCharging(vehicle) ? Number(row.charging || "0") : 0,
      effective: today,
      actor,
      updated,
    }
    newCaps.push(record)
    audits.push({
      id: crypto.randomUUID(),
      at: updated,
      actor,
      action: "Khai báo sức chứa khi tạo bãi",
      scope: estateId,
      detail: lotLabel,
      kind: "capacities",
      after: record,
    })
  }

  const schedule: Schedule = {
    id: `sch-${crypto.randomUUID()}`,
    site: lotId,
    from: draft.scheduleFrom,
    to: draft.scheduleTo,
    shifts: draft.shifts.map((s) => ({ ...s, name: s.name.trim() })),
    effective: today,
    actor,
    updated,
  }
  audits.push({
    id: crypto.randomUUID(),
    at: updated,
    actor,
    action: "Khai báo giờ khai thác và ca trực khi tạo bãi",
    scope: estateId,
    detail: lotLabel,
    kind: "schedules",
    after: schedule,
  })

  for (const plan of draft.plans) {
    const record: Plan = {
      id: `plan-${crypto.randomUUID()}`,
      site: lotId,
      vehicle: plan.vehicle,
      month: plan.month,
      hours: Number(plan.hours),
      effective: `${plan.month}-01` < today ? today : `${plan.month}-01`,
      actor,
      updated,
    }
    newPlans.push(record)
    audits.push({
      id: crypto.randomUUID(),
      at: updated,
      actor,
      action: "Khai báo kế hoạch giờ đỗ khi tạo bãi",
      scope: estateId,
      detail: lotLabel,
      kind: "plans",
      after: record,
    })
  }

  if (draft.thresholdHours.trim() !== "") {
    const thresholdRecord: Threshold = {
      id: `thr-${crypto.randomUUID()}`,
      site: lotId,
      estate: estateId,
      hours: Number(draft.thresholdHours),
      note: draft.thresholdNote.trim(),
      effective: today,
      actor,
      updated,
    }
    newThresholds.push(thresholdRecord)
    audits.push({
      id: crypto.randomUUID(),
      at: updated,
      actor,
      action: "Khai báo ngưỡng tồn bất thường khi tạo bãi",
      scope: estateId,
      detail: lotLabel,
      kind: "thresholds",
      after: thresholdRecord,
    })
  }

  return {
    ...latest,
    capacities: [...latest.capacities, ...newCaps],
    schedules: [...latest.schedules, schedule],
    plans: [...latest.plans, ...newPlans],
    thresholds: [...latest.thresholds, ...newThresholds],
    history: [...audits, ...latest.history],
  }
}

export function lotThresholdSummary(
  settings: ParkingSettings | undefined,
  lotId: string,
  today = vnToday(),
): { hours: number; custom: boolean } {
  if (!settings?.thresholds) {
    return { hours: DEFAULT_OVERSTAY_THRESHOLD_HOURS, custom: false }
  }
  const lotRec = effectiveRecord(settings.thresholds, lotId, today)
  if (lotRec) return { hours: lotRec.hours, custom: true }
  return { hours: thresholdAt(settings, lotId, today), custom: false }
}

export function lotShiftSummary(
  settings: ParkingSettings | undefined,
  lotId: string,
  today = vnToday(),
) {
  if (!settings?.schedules) return null
  return effectiveRecord(settings.schedules, lotId, today) ?? null
}

/**
 * Derives active actual slot totals for Car ("Ô tô") and Other ("Xe máy" + "Xe đạp")
 * from the lot's effective capacity declarations, falling back to stored lot totals.
 */
export function effectiveLotTotals(
  settings: ParkingSettings | undefined,
  lotId: string,
  fallbackCar: number,
  fallbackOther: number,
  today = vnToday(),
): { car: number; other: number } {
  if (!settings?.capacities) {
    return { car: fallbackCar, other: fallbackOther }
  }
  const carRec = effectiveRecord(settings.capacities, `${lotId}/Ô tô`, today)
  const motoRec = effectiveRecord(settings.capacities, `${lotId}/Xe máy`, today)
  const bikeRec = effectiveRecord(settings.capacities, `${lotId}/Xe đạp`, today)
  return {
    car: carRec ? carRec.actual : fallbackCar,
    other:
      motoRec || bikeRec
        ? (motoRec?.actual ?? 0) + (bikeRec?.actual ?? 0)
        : fallbackOther,
  }
}

// ── CREATE PARKING LOT: INLINE BLOCKS & SECTIONS ──

/** Plugs directly inside the existing "Sức chứa" section on Thêm mới bãi xe. */
export function CreateLotCapacityBlock({
  draft,
  errors,
  submitted,
  readOnly,
  onChange,
}: {
  draft: CreateLotDeclarationsDraft
  errors: CreateLotDeclarationsErrors
  submitted: boolean
  readOnly: boolean
  onChange: (next: CreateLotDeclarationsDraft) => void
}) {
  const updateCapacity = (
    vehicle: Vehicle,
    key: keyof CreateLotCapacityRow,
    value: string,
  ) => {
    onChange({
      ...draft,
      capacities: {
        ...draft.capacities,
        [vehicle]: { ...draft.capacities[vehicle], [key]: value },
      },
    })
  }

  return (
    <div className="infra-capacity-main" id="lot-section-capacities">
      <div className="infra-table-box table-scroll">
        <table className="data-table infra-inline-edit-table">
          <thead>
            <tr>
              <th>Loại xe</th>
              <th>Quy hoạch</th>
              <th>Kế hoạch</th>
              <th>Thực tế</th>
              <th>Trong đó chỗ sạc</th>
            </tr>
          </thead>
          <tbody>
            {parkingVehicles.map((vehicle) => {
              const row = draft.capacities[vehicle]
              const rowErr = submitted ? errors.capacities[vehicle] : undefined
              return (
                <tr key={vehicle}>
                  <td>
                    <strong>{vehicle}</strong>
                  </td>
                  {(["design", "planned", "actual"] as const).map((field) => (
                    <td key={field}>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        disabled={readOnly}
                        placeholder="—"
                        aria-label={`${vehicle} ${field}`}
                        value={row[field]}
                        onChange={(e) =>
                          updateCapacity(vehicle, field, e.target.value)
                        }
                      />
                      {rowErr?.[field] && (
                        <span className="field-message">{rowErr[field]}</span>
                      )}
                    </td>
                  ))}
                  <td>
                    {supportsCharging(vehicle) ? (
                      <>
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          disabled={readOnly}
                          placeholder="0"
                          aria-label={`${vehicle} chỗ sạc`}
                          value={row.charging}
                          onChange={(e) =>
                            updateCapacity(vehicle, "charging", e.target.value)
                          }
                        />
                        {rowErr?.charging && (
                          <span className="field-message">
                            {rowErr.charging}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Standalone "Giờ khai thác & Ca trực" section on Thêm mới bãi xe. */
export function CreateLotScheduleSection({
  draft,
  errors,
  submitted,
  readOnly,
  onChange,
}: {
  draft: CreateLotDeclarationsDraft
  errors: CreateLotDeclarationsErrors
  submitted: boolean
  readOnly: boolean
  onChange: (next: CreateLotDeclarationsDraft) => void
}) {
  return (
    <section className="panel op-form-section">
      <div className="op-section-aside">
        <span className="op-section-icon">
          <Clock size={16} />
        </span>
        <Heading level={3}>Giờ khai thác &amp; Ca trực</Heading>
        <p>
          Khai báo khung giờ vận hành (mặc định 24/24: 00:00 – 00:00) và 1–4 ca
          trực nối tiếp phủ đủ 24 giờ (mặc định 3 ca chuẩn 07–15, 15–23, 23–07).
        </p>
      </div>
      <div className="infra-create-stack">
        <div className="op-field-grid">
          <Field
            label="Bắt đầu khai thác"
            required
            error={submitted ? errors.scheduleFrom : undefined}
          >
            <Input
              type="time"
              disabled={readOnly}
              value={draft.scheduleFrom}
              onChange={(e) =>
                onChange({ ...draft, scheduleFrom: e.target.value })
              }
            />
          </Field>
          <Field
            label="Kết thúc khai thác"
            required
            error={submitted ? errors.scheduleTo : undefined}
          >
            <Input
              type="time"
              disabled={readOnly}
              value={draft.scheduleTo}
              onChange={(e) =>
                onChange({ ...draft, scheduleTo: e.target.value })
              }
            />
          </Field>
        </div>

        <div className="infra-shifts-box">
          <div className="infra-shifts-head">
            <div>
              <strong>Danh sách ca trực ({draft.shifts.length}/4)</strong>
              <span className="muted">
                Các ca nối tiếp, phủ đủ 24 giờ; ca qua nửa đêm thuộc ngày bắt
                đầu ca.
              </span>
            </div>
            {!readOnly && (
              <Button
                disabled={draft.shifts.length >= 4}
                onClick={() =>
                  onChange({
                    ...draft,
                    shifts: [
                      ...draft.shifts,
                      {
                        name: `Ca ${draft.shifts.length + 1}`,
                        from: draft.shifts[draft.shifts.length - 1]?.to ?? "",
                        to: "",
                      },
                    ],
                  })
                }
              >
                <Plus size={14} /> Thêm ca
              </Button>
            )}
          </div>
          {draft.shifts.map((shift, index) => (
            <div className="parking-shift-fields" key={index}>
              <Field label="Tên ca" required>
                <Input
                  type="text"
                  maxLength={100}
                  disabled={readOnly}
                  value={shift.name}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      shifts: draft.shifts.map((item, row) =>
                        row === index ? { ...item, name: e.target.value } : item,
                      ),
                    })
                  }
                />
              </Field>
              <Field label="Bắt đầu" required>
                <Input
                  type="time"
                  disabled={readOnly}
                  value={shift.from}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      shifts: draft.shifts.map((item, row) =>
                        row === index ? { ...item, from: e.target.value } : item,
                      ),
                    })
                  }
                />
              </Field>
              <Field label="Kết thúc" required>
                <Input
                  type="time"
                  disabled={readOnly}
                  value={shift.to}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      shifts: draft.shifts.map((item, row) =>
                        row === index ? { ...item, to: e.target.value } : item,
                      ),
                    })
                  }
                />
              </Field>
              {!readOnly && (
                <Button
                  disabled={draft.shifts.length <= 1}
                  onClick={() =>
                    onChange({
                      ...draft,
                      shifts: draft.shifts.filter((_, row) => row !== index),
                    })
                  }
                >
                  Bỏ ca
                </Button>
              )}
            </div>
          ))}
          {submitted && errors.shifts && (
            <p className="field-message" role="alert">
              {errors.shifts}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

/** Standalone "Kế hoạch giờ đỗ" section on Thêm mới bãi xe. */
export function CreateLotPlansSection({
  draft,
  errors,
  submitted,
  readOnly,
  onChange,
}: {
  draft: CreateLotDeclarationsDraft
  errors: CreateLotDeclarationsErrors
  submitted: boolean
  readOnly: boolean
  onChange: (next: CreateLotDeclarationsDraft) => void
}) {
  const defaultMonth = shiftDay(vnToday(), 1).slice(0, 7)

  return (
    <section className="panel op-form-section">
      <div className="op-section-aside">
        <span className="op-section-icon">
          <CalendarClock size={16} />
        </span>
        <Heading level={3}>Kế hoạch giờ đỗ</Heading>
        <p>
          Đặt chỉ tiêu giờ đỗ theo tháng và loại xe cho bãi (không bắt buộc — có
          thể bổ sung sau khi tạo bãi).
        </p>
      </div>
      <div className="infra-create-stack">
        <div className="infra-shifts-head">
          <span className="muted">
            {draft.plans.length
              ? `Đã thêm ${draft.plans.length} dòng kế hoạch giờ đỗ.`
              : "Chưa khai báo kế hoạch giờ đỗ."}
          </span>
          {!readOnly && (
            <Button
              onClick={() =>
                onChange({
                  ...draft,
                  plans: [
                    ...draft.plans,
                    {
                      id: crypto.randomUUID(),
                      vehicle: "Ô tô",
                      month: defaultMonth,
                      hours: "",
                    },
                  ],
                })
              }
            >
              <Plus size={14} /> Thêm kế hoạch
            </Button>
          )}
        </div>
        {draft.plans.map((plan) => {
          const rowErr = submitted ? errors.plans[plan.id] : undefined
          return (
            <div className="parking-shift-fields" key={plan.id}>
              <Field label="Loại xe" required>
                <Select
                  value={plan.vehicle}
                  disabled={readOnly}
                  options={[...parkingVehicles]}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      plans: draft.plans.map((item) =>
                        item.id === plan.id
                          ? { ...item, vehicle: e.target.value as Vehicle }
                          : item,
                      ),
                    })
                  }
                />
              </Field>
              <Field label="Tháng kế hoạch" required error={rowErr?.month}>
                <Input
                  type="month"
                  disabled={readOnly}
                  value={plan.month}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      plans: draft.plans.map((item) =>
                        item.id === plan.id
                          ? { ...item, month: e.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </Field>
              <Field label="Giờ đỗ kế hoạch" required error={rowErr?.hours}>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  disabled={readOnly}
                  placeholder="VD: 120000"
                  value={plan.hours}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      plans: draft.plans.map((item) =>
                        item.id === plan.id
                          ? { ...item, hours: e.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </Field>
              {!readOnly && (
                <Button
                  variant="ghost"
                  title="Xoá dòng kế hoạch"
                  aria-label="Xoá dòng kế hoạch"
                  onClick={() =>
                    onChange({
                      ...draft,
                      plans: draft.plans.filter((item) => item.id !== plan.id),
                    })
                  }
                >
                  <Trash2 size={14} />
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** Standalone "Ngưỡng tồn bất thường" section on Thêm mới bãi xe. */
export function CreateLotThresholdSection({
  draft,
  errors,
  submitted,
  readOnly,
  onChange,
}: {
  draft: CreateLotDeclarationsDraft
  errors: CreateLotDeclarationsErrors
  submitted: boolean
  readOnly: boolean
  onChange: (next: CreateLotDeclarationsDraft) => void
}) {
  return (
    <section className="panel op-form-section">
      <div className="op-section-aside">
        <span className="op-section-icon">
          <TriangleAlert size={16} />
        </span>
        <Heading level={3}>Ngưỡng tồn bất thường</Heading>
        <p>
          Thời gian đỗ tối đa (giờ) trước khi cảnh báo xe vãng lai tồn bất
          thường trên báo cáo chỗ đỗ và tra cứu lượt xe (mặc định{" "}
          {DEFAULT_OVERSTAY_THRESHOLD_HOURS} giờ).
        </p>
      </div>
      <div className="infra-create-stack">
        <div className="op-field-grid">
          <Field
            label="Ngưỡng tồn bất thường (giờ)"
            error={submitted ? errors.thresholdHours : undefined}
          >
            <Input
              type="number"
              min={1}
              max={720}
              step={1}
              disabled={readOnly}
              placeholder={String(DEFAULT_OVERSTAY_THRESHOLD_HOURS)}
              value={draft.thresholdHours}
              onChange={(e) =>
                onChange({ ...draft, thresholdHours: e.target.value })
              }
            />
          </Field>
        </div>
        <div className="op-full">
          <Field
            label="Ghi chú"
            error={submitted ? errors.thresholdNote : undefined}
          >
            <Textarea
              rows={2}
              maxLength={500}
              disabled={readOnly}
              placeholder="Ghi chú lý do thiết lập ngưỡng cho bãi xe (nếu có)"
              value={draft.thresholdNote}
              onChange={(e) =>
                onChange({ ...draft, thresholdNote: e.target.value })
              }
            />
            <span className="character-count">
              {draft.thresholdNote.length}/500
            </span>
          </Field>
        </div>
      </div>
    </section>
  )
}

// ── EDIT PARKING LOT: REUSED SỨC CHỨA BLOCK + 2 SEPARATE SUB-SECTIONS ──

function renderStatusBadge(
  row: Declaration,
  list: Declaration[],
  today: string,
) {
  const status = declarationStatus(row, list, today)
  const tone =
    status === "Đang áp dụng"
      ? "green"
      : status === "Sắp áp dụng"
        ? "amber"
        : "neutral"
  return <Badge tone={tone}>{status}</Badge>
}

function renderVersionActions(
  row: Declaration,
  list: Declaration[],
  today: string,
  editable: boolean,
  onEdit: (row: Declaration) => void,
  onCancel: (row: Declaration) => void,
) {
  const canModify =
    editable &&
    !row.canceled &&
    declarationStatus(row, list, today) === "Sắp áp dụng"
  if (!canModify) return <span className="muted">—</span>
  return (
    <div className="op-row-actions">
      <Button
        variant="ghost"
        title="Sửa khai báo"
        aria-label="Sửa khai báo"
        onClick={() => onEdit(row)}
      >
        <Pencil size={14} />
      </Button>
      <Button
        variant="ghost"
        title="Hủy khai báo"
        aria-label="Hủy khai báo"
        onClick={() => onCancel(row)}
      >
        <Ban size={14} />
      </Button>
    </div>
  )
}

/**
 * Reuses the existing "Sức chứa" section on Chỉnh sửa bãi xe:
 * sits directly below Tổng chỗ & giới hạn xe vào, with no modal nested inside <Form>.
 */
export function LotCapacityVersionsBlock({
  lotId,
  settings,
  access,
  onAdd,
  onEdit,
  onCancel,
}: {
  lotId: string
  settings: ParkingSettings
  access: ParkingAccess
  onAdd: () => void
  onEdit: (row: Capacity) => void
  onCancel: (row: Capacity) => void
}) {
  const today = vnToday()
  const editable = canDeclare(access)
  const lotCapacities = settings.capacities
    .filter((row) => row.site === lotId)
    .sort(
      (a, b) =>
        a.vehicle.localeCompare(b.vehicle, "vi") ||
        b.effective.localeCompare(a.effective),
    )

  return (
    <div className="infra-capacity-main" id="lot-section-capacities">
      <div className="infra-shifts-head">
        <div>
          <strong>Sức chứa theo loại xe</strong>
          <span className="muted">
            Khai báo ban đầu hoặc điều chỉnh theo thực tế khi cần (áp dụng từ
            ngày mai trở đi); số liệu vào ra thực tế được hệ thống tự động tính
            toán.
          </span>
        </div>
        {editable && (
          <Button onClick={onAdd}>
            <Plus size={14} /> Khai báo sức chứa
          </Button>
        )}
      </div>

      {lotCapacities.length ? (
        <div className="infra-table-box table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Loại xe</th>
                <th className="infra-table-num">Quy hoạch</th>
                <th className="infra-table-num">Kế hoạch</th>
                <th className="infra-table-num">Thực tế</th>
                <th className="infra-table-num">Chỗ sạc</th>
                <th>Hiệu lực</th>
                <th>Trạng thái</th>
                <th className="infra-table-num">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {lotCapacities.map((row) => {
                const until = effectiveEnd(row, settings.capacities)
                return (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.vehicle}</strong>
                    </td>
                    <td className="infra-table-num">{fmt(row.design)}</td>
                    <td className="infra-table-num">{fmt(row.planned)}</td>
                    <td className="infra-table-num">{fmt(row.actual)}</td>
                    <td className="infra-table-num">
                      {supportsCharging(row.vehicle) ? fmt(row.charging) : "—"}
                    </td>
                    <td>
                      <div className="infra-date-cell">
                        <span>{date(row.effective)}</span>
                        {until && (
                          <span className="muted">→ {date(until)}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      {renderStatusBadge(row, settings.capacities, today)}
                    </td>
                    <td className="infra-table-num">
                      {renderVersionActions(
                        row,
                        settings.capacities,
                        today,
                        editable,
                        (item) => onEdit(item as Capacity),
                        (item) => onCancel(item as Capacity),
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="parking-empty">
          Bãi xe chưa có khai báo sức chứa chi tiết theo loại xe.
        </div>
      )}
    </div>
  )
}

/** Standalone "Giờ khai thác & Ca trực" section on Chỉnh sửa bãi xe. */
export function LotSchedulesSection({
  lotId,
  settings,
  access,
  onAdd,
  onEdit,
  onCancel,
}: {
  lotId: string
  settings: ParkingSettings
  access: ParkingAccess
  onAdd: () => void
  onEdit: (row: Schedule) => void
  onCancel: (row: Schedule) => void
}) {
  const today = vnToday()
  const editable = canDeclare(access)
  const lotSchedules = settings.schedules
    .filter((row) => row.site === lotId)
    .sort((a, b) => b.effective.localeCompare(a.effective))

  return (
    <section className="infra-sub-section" id="lot-section-schedules">
      <div className="infra-sub-header">
        <div className="infra-sub-title">
          <span className="infra-sub-icon">
            <Clock size={15} />
          </span>
          <div>
            <Heading>Giờ khai thác &amp; Ca trực</Heading>
            <p>
              Khung giờ vận hành và danh sách 1–4 ca trực phủ đủ 24 giờ theo
              ngày hiệu lực của bãi xe; bản mới áp dụng từ ngày mai trở đi.
            </p>
          </div>
        </div>
        {editable && (
          <div className="infra-sub-actions">
            <Button onClick={onAdd}>
              <Plus size={14} /> Cập nhật ca trực
            </Button>
          </div>
        )}
      </div>

      {lotSchedules.length ? (
        <div className="infra-table-box table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Giờ khai thác</th>
                <th>Ca trực</th>
                <th>Áp dụng từ</th>
                <th>Đến</th>
                <th>Trạng thái</th>
                <th>Người cập nhật</th>
                <th className="infra-table-num">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {lotSchedules.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>
                      {row.from} – {row.to}
                      {row.from === row.to ? " (24/24)" : ""}
                    </strong>
                  </td>
                  <td>
                    {row.shifts.length ? (
                      <div className="infra-chip-group">
                        {row.shifts.map((shift, idx) => (
                          <span className="infra-type-tag" key={idx}>
                            {shift.name} {shift.from}–{shift.to}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <Badge tone="amber">Chưa khai báo ca trực</Badge>
                    )}
                  </td>
                  <td>{date(row.effective)}</td>
                  <td>{date(effectiveEnd(row, settings.schedules))}</td>
                  <td>{renderStatusBadge(row, settings.schedules, today)}</td>
                  <td>{row.actor}</td>
                  <td className="infra-table-num">
                    {renderVersionActions(
                      row,
                      settings.schedules,
                      today,
                      editable,
                      (item) => onEdit(item as Schedule),
                      (item) => onCancel(item as Schedule),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="parking-empty">
          Bãi xe chưa có cấu hình giờ khai thác và ca trực (đang dùng mặc định 3
          ca 07–15, 15–23, 23–07).
        </div>
      )}
    </section>
  )
}

/** Standalone "Kế hoạch giờ đỗ" section on Chỉnh sửa bãi xe. */
export function LotPlansSection({
  lotId,
  settings,
  access,
  onAdd,
  onEdit,
  onCancel,
}: {
  lotId: string
  settings: ParkingSettings
  access: ParkingAccess
  onAdd: () => void
  onEdit: (row: Plan) => void
  onCancel: (row: Plan) => void
}) {
  const today = vnToday()
  const editable = canDeclare(access)
  const lotPlans = settings.plans
    .filter((row) => row.site === lotId)
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        a.vehicle.localeCompare(b.vehicle, "vi"),
    )

  return (
    <section className="infra-sub-section" id="lot-section-plans">
      <div className="infra-sub-header">
        <div className="infra-sub-title">
          <span className="infra-sub-icon">
            <CalendarClock size={15} />
          </span>
          <div>
            <Heading>Kế hoạch giờ đỗ</Heading>
            <p>
              Chỉ tiêu giờ đỗ theo tháng và loại xe để so sánh thực tế trên báo
              cáo chỗ đỗ của bãi xe này.
            </p>
          </div>
        </div>
        {editable && (
          <div className="infra-sub-actions">
            <Button onClick={onAdd}>
              <Plus size={14} /> Thêm kế hoạch
            </Button>
          </div>
        )}
      </div>

      {lotPlans.length ? (
        <div className="infra-table-box table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Loại xe</th>
                <th>Tháng</th>
                <th className="infra-table-num">Giờ đỗ kế hoạch</th>
                <th>Áp dụng từ</th>
                <th>Đến</th>
                <th>Trạng thái</th>
                <th>Người cập nhật</th>
                <th className="infra-table-num">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {lotPlans.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.vehicle}</strong>
                  </td>
                  <td>{row.month.split("-").reverse().join("/")}</td>
                  <td className="infra-table-num">
                    <strong>{fmt(row.hours)}</strong>
                  </td>
                  <td>{date(row.effective)}</td>
                  <td>{date(effectiveEnd(row, settings.plans))}</td>
                  <td>{renderStatusBadge(row, settings.plans, today)}</td>
                  <td>{row.actor}</td>
                  <td className="infra-table-num">
                    {renderVersionActions(
                      row,
                      settings.plans,
                      today,
                      editable,
                      (item) => onEdit(item as Plan),
                      (item) => onCancel(item as Plan),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="parking-empty">
          Bãi xe chưa có kế hoạch giờ đỗ theo tháng.
        </div>
      )}
    </section>
  )
}

/** Standalone "Ngưỡng tồn bất thường" section on Chỉnh sửa bãi xe. */
export function LotThresholdsSection({
  lotId,
  settings,
  access,
  onAdd,
  onEdit,
  onCancel,
}: {
  lotId: string
  settings: ParkingSettings
  access: ParkingAccess
  onAdd: () => void
  onEdit: (row: Threshold) => void
  onCancel: (row: Threshold) => void
}) {
  const today = vnToday()
  const editable = canManageLotThreshold(access)
  const lotThresholds = settings.thresholds
    .filter((row) => row.site === lotId)
    .sort((a, b) => b.effective.localeCompare(a.effective))

  return (
    <section className="infra-sub-section" id="lot-section-thresholds">
      <div className="infra-sub-header">
        <div className="infra-sub-title">
          <span className="infra-sub-icon">
            <TriangleAlert size={15} />
          </span>
          <div>
            <Heading>Ngưỡng tồn bất thường</Heading>
            <p>
              Thiết lập ngưỡng cảnh báo xe vãng lai đỗ quá thời gian quy định cho
              bãi xe (mặc định {DEFAULT_OVERSTAY_THRESHOLD_HOURS} giờ); bản mới
              áp dụng từ ngày mai để không làm thay đổi số liệu báo cáo cũ.
            </p>
          </div>
        </div>
        {editable && (
          <div className="infra-sub-actions">
            <Button onClick={onAdd}>
              <Plus size={14} /> Cập nhật ngưỡng
            </Button>
          </div>
        )}
      </div>

      {lotThresholds.length ? (
        <div className="infra-table-box table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="infra-table-num">Ngưỡng (giờ)</th>
                <th>Ghi chú</th>
                <th>Áp dụng từ</th>
                <th>Đến</th>
                <th>Trạng thái</th>
                <th>Người cập nhật</th>
                <th className="infra-table-num">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {lotThresholds.map((row) => (
                <tr key={row.id}>
                  <td className="infra-table-num">
                    <strong>{fmt(row.hours)} giờ</strong>
                  </td>
                  <td>
                    <span title={row.note} className="parking-truncate">
                      {row.note || "—"}
                    </span>
                  </td>
                  <td>{date(row.effective)}</td>
                  <td>{date(effectiveEnd(row, settings.thresholds))}</td>
                  <td>{renderStatusBadge(row, settings.thresholds, today)}</td>
                  <td>{row.actor}</td>
                  <td className="infra-table-num">
                    {renderVersionActions(
                      row,
                      settings.thresholds,
                      today,
                      editable,
                      (item) => onEdit(item as Threshold),
                      (item) => onCancel(item as Threshold),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="parking-empty">
          Bãi xe chưa khai báo ngưỡng tồn bất thường riêng (đang áp dụng mặc
          định {DEFAULT_OVERSTAY_THRESHOLD_HOURS} giờ).
        </div>
      )}
    </section>
  )
}

// ── SHARED MODAL CONTROLLER (MOUNTED OUTSIDE <Form> ON EDIT LOT) ──

export interface LotDeclModalState {
  kind: LotDeclTab
  id?: string
  vehicle: Vehicle
  effective: string
  month: string
  design: string
  planned: string
  actual: string
  charging: string
  hours: string
  note: string
  from: string
  to: string
  shifts: Shift[]
  editingRow: Declaration | null
}

const KIND_LABELS: Record<LotDeclTab, string> = {
  schedules: "giờ khai thác & ca trực",
  capacities: "sức chứa theo loại xe",
  plans: "kế hoạch giờ đỗ",
  thresholds: "ngưỡng tồn bất thường",
}

export function buildLotDeclModalState(
  kind: LotDeclTab,
  lotId: string,
  settings: ParkingSettings,
  row?: Declaration,
): LotDeclModalState {
  const today = vnToday()
  const tomorrow = shiftDay(today, 1)

  if (row && "shifts" in row) {
    return {
      kind: "schedules",
      id: row.id,
      vehicle: "Ô tô",
      effective: row.effective,
      month: tomorrow.slice(0, 7),
      design: "",
      planned: "",
      actual: "",
      charging: "0",
      hours: "",
      note: "",
      from: row.from,
      to: row.to,
      shifts: row.shifts.length
        ? row.shifts.map((s) => ({ ...s }))
        : [{ name: "Ca 1", from: "07:00", to: "15:00" }],
      editingRow: row,
    }
  }
  if (row && "design" in row) {
    return {
      kind: "capacities",
      id: row.id,
      vehicle: row.vehicle,
      effective: row.effective,
      month: tomorrow.slice(0, 7),
      design: String(row.design),
      planned: String(row.planned),
      actual: String(row.actual),
      charging: String(row.charging),
      hours: "",
      note: "",
      from: "00:00",
      to: "00:00",
      shifts: [],
      editingRow: row,
    }
  }
  if (row && "month" in row) {
    return {
      kind: "plans",
      id: row.id,
      vehicle: row.vehicle,
      effective: row.effective,
      month: row.month,
      design: "",
      planned: "",
      actual: "",
      charging: "0",
      hours: String(row.hours),
      note: "",
      from: "00:00",
      to: "00:00",
      shifts: [],
      editingRow: row,
    }
  }
  if (row && "note" in row && "hours" in row) {
    return {
      kind: "thresholds",
      id: row.id,
      vehicle: "Ô tô",
      effective: row.effective,
      month: tomorrow.slice(0, 7),
      design: "",
      planned: "",
      actual: "",
      charging: "0",
      hours: String(row.hours),
      note: row.note,
      from: "00:00",
      to: "00:00",
      shifts: [],
      editingRow: row,
    }
  }

  const activeSch = effectiveRecord(settings.schedules, lotId, today)
  return {
    kind,
    vehicle: "Ô tô",
    effective: tomorrow,
    month: tomorrow.slice(0, 7),
    design: "",
    planned: "",
    actual: "",
    charging: "0",
    hours:
      kind === "thresholds"
        ? String(thresholdAt(settings, lotId, today))
        : "",
    note: "",
    from: activeSch?.from ?? "00:00",
    to: activeSch?.to ?? "00:00",
    shifts: activeSch?.shifts.length
      ? activeSch.shifts.map((s) => ({ ...s }))
      : [
          { name: "Ca 1", from: "07:00", to: "15:00" },
          { name: "Ca 2", from: "15:00", to: "23:00" },
          { name: "Ca 3", from: "23:00", to: "07:00" },
        ],
    editingRow: null,
  }
}

export function LotDeclarationModals({
  lotId,
  lotLabel,
  estateId,
  settings,
  actor,
  modalDraft,
  onChangeModal,
  cancelTarget,
  onChangeCancel,
  save,
  notify,
}: {
  lotId: string
  lotLabel: string
  estateId: string
  settings: ParkingSettings
  actor: string
  modalDraft: LotDeclModalState | null
  onChangeModal: (next: LotDeclModalState | null) => void
  cancelTarget: Declaration | null
  onChangeCancel: (next: Declaration | null) => void
  save: (change: (latest: ParkingSettings) => ParkingSettings) => boolean
  notify: (message: string) => void
}) {
  const today = vnToday()
  const tomorrow = shiftDay(today, 1)
  const [submitted, setSubmitted] = useState(false)

  const validateModal = (d: LotDeclModalState) => {
    const errs: Record<string, string> = {}
    if (!isDay(d.effective)) errs.effective = "Vui lòng chọn ngày áp dụng."
    else if (d.effective <= today)
      errs.effective = `Ngày áp dụng phải từ ${date(tomorrow)} trở đi.`

    if (d.kind === "capacities") {
      const hasCharging = supportsCharging(d.vehicle)
      const fields =
        hasCharging
          ? (["design", "planned", "actual", "charging"] as const)
          : (["design", "planned", "actual"] as const)
      for (const k of fields)
        if (!whole(d[k])) errs[k] = "Nhập số nguyên không âm."
      if (!errs.design && !errs.planned && Number(d.planned) > Number(d.design))
        errs.planned = "Không được vượt số chỗ quy hoạch."
      if (!errs.design && !errs.actual && Number(d.actual) > Number(d.design))
        errs.actual = `Không được vượt số chỗ quy hoạch (${d.design}).`
      if (
        hasCharging &&
        !errs.actual &&
        !errs.charging &&
        Number(d.charging) > Number(d.actual)
      )
        errs.charging = "Không được vượt số chỗ thực tế."

      if (
        settings.capacities.some(
          (item) =>
            item.id !== d.id &&
            !item.canceled &&
            item.site === lotId &&
            item.vehicle === d.vehicle &&
            item.effective === d.effective,
        )
      ) {
        errs.duplicate =
          "Đã có khai báo sức chứa trùng loại xe và ngày áp dụng."
      }
    }

    if (d.kind === "plans") {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month))
        errs.month = "Vui lòng chọn tháng."
      else if (d.effective.slice(0, 7) !== d.month)
        errs.effective = "Ngày áp dụng phải nằm trong tháng kế hoạch."
      if (!whole(d.hours)) errs.hours = "Nhập số nguyên không âm."
      if (
        settings.plans.some(
          (item) =>
            item.id !== d.id &&
            !item.canceled &&
            item.site === lotId &&
            item.vehicle === d.vehicle &&
            item.month === d.month,
        )
      ) {
        errs.duplicate = "Đã có kế hoạch giờ đỗ cho loại xe và tháng này."
      }
    }

    if (d.kind === "schedules") {
      if (!allowedTime(d.from)) errs.from = "Vui lòng nhập giờ bắt đầu."
      if (!allowedTime(d.to)) errs.to = "Vui lòng nhập giờ kết thúc."
      if (!errs.from && !errs.to && timeSpan(d.from, d.to) < 60)
        errs.to = "Giờ khai thác phải từ 1 đến 24 giờ."
      const shiftErr = validateShiftsList(d.shifts)
      if (shiftErr) errs.shifts = shiftErr
      if (
        settings.schedules.some(
          (item) =>
            item.id !== d.id &&
            !item.canceled &&
            item.site === lotId &&
            item.effective === d.effective,
        )
      ) {
        errs.duplicate = "Đã có khai báo ca trực cho ngày áp dụng này."
      }
    }

    if (d.kind === "thresholds") {
      if (
        !whole(d.hours) ||
        Number(d.hours) < 1 ||
        Number(d.hours) > 720
      ) {
        errs.hours = "Ngưỡng phải từ 1 đến 720 giờ."
      }
      if (d.note.length > 500) {
        errs.note = "Ghi chú tối đa 500 ký tự."
      }
      if (
        settings.thresholds.some(
          (item) =>
            item.id !== d.id &&
            !item.canceled &&
            item.site === lotId &&
            item.effective === d.effective,
        )
      ) {
        errs.duplicate =
          "Đã có khai báo ngưỡng tồn bất thường cho ngày áp dụng này."
      }
    }
    return errs
  }

  const modalErrors = modalDraft ? validateModal(modalDraft) : {}
  const modalPlanWarn =
    modalDraft?.kind === "plans"
      ? planWarning(
          {
            site: lotId,
            vehicle: modalDraft.vehicle,
            estate: estateId,
            effective: modalDraft.effective,
            month: modalDraft.month,
            design: "",
            actual: "",
            planned: "",
            charging: "0",
            hours: modalDraft.hours,
            from: "",
            to: "",
            shifts: [],
            note: "",
            name: "",
            substitute: false,
          },
          settings,
        )
      : ""

  const closeModal = () => {
    setSubmitted(false)
    onChangeModal(null)
  }

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault()
    if (!modalDraft) return
    setSubmitted(true)
    if (Object.keys(modalErrors).length) return

    const updated = minuteIso(vnNow())
    const id = modalDraft.id ?? crypto.randomUUID()
    const kind = modalDraft.kind
    const ok = save((latest) => {
      let nextRecord: Declaration
      if (kind === "capacities") {
        nextRecord = {
          id,
          site: lotId,
          vehicle: modalDraft.vehicle,
          design: Number(modalDraft.design),
          planned: Number(modalDraft.planned),
          actual: Number(modalDraft.actual),
          charging: supportsCharging(modalDraft.vehicle)
            ? Number(modalDraft.charging)
            : 0,
          effective: modalDraft.effective,
          actor,
          updated,
        }
      } else if (kind === "plans") {
        nextRecord = {
          id,
          site: lotId,
          vehicle: modalDraft.vehicle,
          month: modalDraft.month,
          hours: Number(modalDraft.hours),
          effective: modalDraft.effective,
          actor,
          updated,
        }
      } else if (kind === "thresholds") {
        nextRecord = {
          id,
          site: lotId,
          estate: estateId,
          hours: Number(modalDraft.hours),
          note: modalDraft.note.trim(),
          effective: modalDraft.effective,
          actor,
          updated,
        }
      } else {
        nextRecord = {
          id,
          site: lotId,
          from: modalDraft.from,
          to: modalDraft.to,
          shifts: modalDraft.shifts.map((s) => ({ ...s, name: s.name.trim() })),
          effective: modalDraft.effective,
          actor,
          updated,
        }
      }
      const audit: Audit = {
        id: crypto.randomUUID(),
        at: updated,
        actor,
        action: modalDraft.editingRow ? "Sửa khai báo" : "Thêm khai báo",
        scope: estateId,
        detail: lotLabel,
        kind,
        before: modalDraft.editingRow ?? undefined,
        after: nextRecord,
      }
      return {
        ...latest,
        [kind]: [...latest[kind].filter((item) => item.id !== id), nextRecord],
        history: [audit, ...latest.history],
      }
    })
    if (ok) {
      notify(
        modalDraft.editingRow
          ? `Đã cập nhật ${KIND_LABELS[kind]}.`
          : `Đã thêm ${KIND_LABELS[kind]} cho bãi ${lotLabel}.`,
      )
      setSubmitted(false)
      onChangeModal(null)
    }
  }

  const handleConfirmCancel = () => {
    if (!cancelTarget) return
    const updated = minuteIso(vnNow())
    const kind: LotDeclTab =
      "shifts" in cancelTarget
        ? "schedules"
        : "design" in cancelTarget
          ? "capacities"
          : "month" in cancelTarget
            ? "plans"
            : "thresholds"
    const ok = save((latest) => {
      const canceledRow = {
        ...cancelTarget,
        actor,
        updated,
        canceled: true,
      }
      const audit: Audit = {
        id: crypto.randomUUID(),
        at: updated,
        actor,
        action: "Hủy khai báo",
        scope: estateId,
        detail: lotLabel,
        kind,
        before: cancelTarget,
        after: canceledRow,
      }
      return {
        ...latest,
        [kind]: [
          ...latest[kind].filter((item) => item.id !== cancelTarget.id),
          canceledRow,
        ],
        history: [audit, ...latest.history],
      }
    })
    if (ok) notify("Đã hủy khai báo sắp áp dụng.")
    onChangeCancel(null)
  }

  return (
    <>
      {modalDraft && (
        <Overlay
          wide={modalDraft.kind === "schedules"}
          title={`${modalDraft.editingRow ? "Sửa" : "Khai báo"} ${KIND_LABELS[modalDraft.kind]}`}
          subtitle={lotLabel}
          onClose={closeModal}
          footer={
            <>
              <Button onClick={closeModal}>Hủy</Button>
              <Button
                variant="primary"
                onClick={(e) =>
                  handleSaveModal(e as unknown as React.FormEvent)
                }
              >
                Lưu khai báo
              </Button>
            </>
          }
        >
          <Form onSubmit={handleSaveModal}>
            <div className="parking-form-grid">
              {(modalDraft.kind === "capacities" ||
                modalDraft.kind === "plans") && (
                <Field label="Loại xe" required>
                  <Select
                    value={modalDraft.vehicle}
                    options={[...parkingVehicles]}
                    onChange={(e) =>
                      onChangeModal({
                        ...modalDraft,
                        vehicle: e.target.value as Vehicle,
                      })
                    }
                  />
                </Field>
              )}
              {modalDraft.kind === "capacities" && (
                <>
                  <Field
                    label="Chỗ quy hoạch"
                    required
                    error={submitted ? modalErrors.design : undefined}
                  >
                    <Input
                      type="number"
                      min={0}
                      value={modalDraft.design}
                      onChange={(e) =>
                        onChangeModal({ ...modalDraft, design: e.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label="Chỗ kế hoạch"
                    required
                    error={submitted ? modalErrors.planned : undefined}
                  >
                    <Input
                      type="number"
                      min={0}
                      value={modalDraft.planned}
                      onChange={(e) =>
                        onChangeModal({
                          ...modalDraft,
                          planned: e.target.value,
                        })
                      }
                    />
                  </Field>
                  <Field
                    label="Chỗ thực tế"
                    required
                    error={submitted ? modalErrors.actual : undefined}
                  >
                    <Input
                      type="number"
                      min={0}
                      value={modalDraft.actual}
                      onChange={(e) =>
                        onChangeModal({ ...modalDraft, actual: e.target.value })
                      }
                    />
                  </Field>
                  {supportsCharging(modalDraft.vehicle) && (
                    <Field
                      label="Trong đó chỗ sạc"
                      required
                      error={submitted ? modalErrors.charging : undefined}
                    >
                      <Input
                        type="number"
                        min={0}
                        value={modalDraft.charging}
                        onChange={(e) =>
                          onChangeModal({
                            ...modalDraft,
                            charging: e.target.value,
                          })
                        }
                      />
                    </Field>
                  )}
                </>
              )}
              {modalDraft.kind === "plans" && (
                <>
                  <Field
                    label="Tháng kế hoạch"
                    required
                    error={submitted ? modalErrors.month : undefined}
                  >
                    <Input
                      type="month"
                      min={tomorrow.slice(0, 7)}
                      value={modalDraft.month}
                      onChange={(e) => {
                        const month = e.target.value
                        const eff = `${month}-01`
                        onChangeModal({
                          ...modalDraft,
                          month,
                          effective: eff < tomorrow ? tomorrow : eff,
                        })
                      }}
                    />
                  </Field>
                  <Field
                    label="Giờ đỗ kế hoạch"
                    required
                    error={submitted ? modalErrors.hours : undefined}
                  >
                    <Input
                      type="number"
                      min={0}
                      value={modalDraft.hours}
                      onChange={(e) =>
                        onChangeModal({ ...modalDraft, hours: e.target.value })
                      }
                    />
                  </Field>
                </>
              )}
              {modalDraft.kind === "schedules" && (
                <>
                  <Field
                    label="Bắt đầu khai thác"
                    required
                    error={submitted ? modalErrors.from : undefined}
                  >
                    <Input
                      type="time"
                      value={modalDraft.from}
                      onChange={(e) =>
                        onChangeModal({ ...modalDraft, from: e.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label="Kết thúc khai thác"
                    required
                    error={submitted ? modalErrors.to : undefined}
                  >
                    <Input
                      type="time"
                      value={modalDraft.to}
                      onChange={(e) =>
                        onChangeModal({ ...modalDraft, to: e.target.value })
                      }
                    />
                  </Field>
                </>
              )}
              {modalDraft.kind === "thresholds" && (
                <Field
                  label="Ngưỡng tồn bất thường (giờ)"
                  required
                  error={submitted ? modalErrors.hours : undefined}
                >
                  <Input
                    type="number"
                    min={1}
                    max={720}
                    step={1}
                    value={modalDraft.hours}
                    onChange={(e) =>
                      onChangeModal({ ...modalDraft, hours: e.target.value })
                    }
                  />
                </Field>
              )}
              <Field
                label="Áp dụng từ"
                required
                error={submitted ? modalErrors.effective : undefined}
              >
                <Input
                  type="date"
                  min={tomorrow}
                  value={modalDraft.effective}
                  onChange={(e) =>
                    onChangeModal({ ...modalDraft, effective: e.target.value })
                  }
                />
              </Field>
              {modalDraft.kind === "thresholds" && (
                <div className="op-full">
                  <Field
                    label="Ghi chú"
                    error={submitted ? modalErrors.note : undefined}
                  >
                    <Textarea
                      rows={3}
                      maxLength={500}
                      value={modalDraft.note}
                      onChange={(e) =>
                        onChangeModal({ ...modalDraft, note: e.target.value })
                      }
                    />
                    <span className="character-count">
                      {modalDraft.note.length}/500
                    </span>
                  </Field>
                </div>
              )}
            </div>

            {modalDraft.kind === "schedules" && (
              <div className="infra-shifts-box" style={{ marginTop: 14 }}>
                <div className="infra-shifts-head">
                  <div>
                    <strong>Ca trực ({modalDraft.shifts.length}/4)</strong>
                    <span className="muted">
                      Khai báo 1–4 ca nối tiếp, phủ đủ 24 giờ.
                    </span>
                  </div>
                  <Button
                    disabled={modalDraft.shifts.length >= 4}
                    onClick={() =>
                      onChangeModal({
                        ...modalDraft,
                        shifts: [
                          ...modalDraft.shifts,
                          {
                            name: `Ca ${modalDraft.shifts.length + 1}`,
                            from:
                              modalDraft.shifts[modalDraft.shifts.length - 1]
                                ?.to ?? "",
                            to: "",
                          },
                        ],
                      })
                    }
                  >
                    <Plus size={14} /> Thêm ca
                  </Button>
                </div>
                {modalDraft.shifts.map((shift, index) => (
                  <div className="parking-shift-fields" key={index}>
                    <Field label="Tên ca" required>
                      <Input
                        type="text"
                        maxLength={100}
                        value={shift.name}
                        onChange={(e) =>
                          onChangeModal({
                            ...modalDraft,
                            shifts: modalDraft.shifts.map((item, r) =>
                              r === index
                                ? { ...item, name: e.target.value }
                                : item,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label="Bắt đầu" required>
                      <Input
                        type="time"
                        value={shift.from}
                        onChange={(e) =>
                          onChangeModal({
                            ...modalDraft,
                            shifts: modalDraft.shifts.map((item, r) =>
                              r === index
                                ? { ...item, from: e.target.value }
                                : item,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label="Kết thúc" required>
                      <Input
                        type="time"
                        value={shift.to}
                        onChange={(e) =>
                          onChangeModal({
                            ...modalDraft,
                            shifts: modalDraft.shifts.map((item, r) =>
                              r === index
                                ? { ...item, to: e.target.value }
                                : item,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Button
                      disabled={modalDraft.shifts.length <= 1}
                      onClick={() =>
                        onChangeModal({
                          ...modalDraft,
                          shifts: modalDraft.shifts.filter(
                            (_, r) => r !== index,
                          ),
                        })
                      }
                    >
                      Bỏ ca
                    </Button>
                  </div>
                ))}
                {submitted && modalErrors.shifts && (
                  <p className="field-message" role="alert">
                    {modalErrors.shifts}
                  </p>
                )}
              </div>
            )}

            {submitted && modalErrors.duplicate && (
              <p
                className="field-message"
                role="alert"
                style={{ marginTop: 10 }}
              >
                {modalErrors.duplicate}
              </p>
            )}
            {modalPlanWarn && (
              <p className="parking-banner warning" style={{ marginTop: 10 }}>
                <TriangleAlert size={16} />
                {modalPlanWarn}
              </p>
            )}
          </Form>
        </Overlay>
      )}

      {cancelTarget && (
        <Overlay
          title="Hủy khai báo sắp áp dụng"
          onClose={() => onChangeCancel(null)}
          footer={
            <>
              <Button autoFocus onClick={() => onChangeCancel(null)}>
                Hủy
              </Button>
              <Button variant="primary" onClick={handleConfirmCancel}>
                Xác nhận hủy khai báo
              </Button>
            </>
          }
        >
          <p className="muted">
            Khai báo của <strong>{lotLabel}</strong> áp dụng từ{" "}
            <strong>{date(cancelTarget.effective)}</strong> sẽ bị hủy. Phiên bản
            hiệu lực trước đó sẽ tiếp tục áp dụng.
          </p>
        </Overlay>
      )}
    </>
  )
}
