import { useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  History,
  Pencil,
  Plus,
  Signpost,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react"
import {
  Badge,
  Button,
  Field,
  Form,
  Heading,
  Input,
  Label,
  Overlay,
  Select,
  Textarea,
} from "./ui"
import {
  VPActiveFilters,
  VPChipSingleSelect,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
} from "./FilterUI"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import { estates, fmt } from "./data"
import type { ParkingAccess } from "./parking-model"
import {
  INFRA_FIELD_LIMITS,
  LANE_DIRECTIONS,
  LANE_OPEN_MODES,
  LANE_STATUSES,
  LANE_VEHICLE_TYPES,
  canDeleteInfra,
  canEditInfra,
  deleteLane,
  estateNameOf,
  formatInfraDateTime,
  gateById,
  gatesOfLot,
  infraActor,
  laneDirectionLabels,
  laneOpenModeLabels,
  laneStatusLabels,
  laneVehicleTypeLabels,
  normalizeSearch,
  parkingGateLabel,
  parkingLotLabel,
  saveLane,
  scopedLanes,
  scopedParkingLots,
  validateLaneInput,
} from "./infra-model"
import type {
  InfraState,
  LaneDirection,
  LaneInput,
  LaneOpenMode,
  LaneRecord,
  LaneStatus,
  LaneVehicleType,
} from "./infra-model"

type SortField = "code" | "name" | "createdAt" | "updatedAt"

type ViewMode =
  | { kind: "list" }
  | { kind: "create" }
  | { kind: "edit"; laneId: string }

interface LaneFilters {
  keyword: string
  estateId: string
  parkingLotId: string
  gateId: string
  direction: string
  vehicleType: string
  openMode: string
  status: string
}

const emptyFilters: LaneFilters = {
  keyword: "",
  estateId: "",
  parkingLotId: "",
  gateId: "",
  direction: "",
  vehicleType: "",
  openMode: "",
  status: "",
}

const laneColumns: Record<string, string> = {
  code: "Mã làn xe",
  name: "Tên làn xe",
  parkingLot: "Bãi xe",
  gate: "Cổng",
  estate: "Công ty PnL",
  direction: "Chiều",
  vehicleType: "Loại xe",
  openMode: "Chế độ mở",
  status: "Trạng thái",
  ip: "IP máy trạm",
  hauntFace: "Khuôn mặt vãng lai",
  description: "Mô tả",
  createdAt: "Ngày tạo",
  updatedAt: "Cập nhật cuối",
}

const defaultLaneColumns = [
  "code",
  "name",
  "parkingLot",
  "gate",
  "direction",
  "vehicleType",
  "openMode",
  "status",
  "ip",
  "hauntFace",
  "updatedAt",
]

const columnsStorageKey = "vparking:infra-lanes:columns:v2"

function emptyLaneInput(): LaneInput {
  return {
    parkingLotId: "",
    gateId: "",
    name: "",
    direction: "",
    vehicleType: "",
    openMode: "",
    status: "ACTIVE",
    ip: "",
    hauntFace: false,
    description: "",
  }
}

function laneToInput(lane: LaneRecord): LaneInput {
  return {
    id: lane.id,
    parkingLotId: lane.parkingLotId,
    gateId: lane.gateId ?? "",
    name: lane.name,
    direction: lane.direction,
    vehicleType: lane.vehicleType ?? "",
    openMode: lane.openMode,
    status: lane.status,
    ip: lane.ip,
    hauntFace: lane.hauntFace,
    description: lane.description,
  }
}

export default function InfraLanes({
  state,
  onChange,
  access,
  notify,
  onDirty,
}: {
  state: InfraState
  onChange: (next: InfraState) => void
  access: ParkingAccess
  notify: (message: string) => void
  onDirty: (dirty: boolean) => void
}) {
  const actor = infraActor(access)
  const canEdit = canEditInfra(access)
  const canDelete = canDeleteInfra(access)

  const [view, setView] = useState<ViewMode>({ kind: "list" })
  const [filters, setFilters] = useState<LaneFilters>(emptyFilters)
  const [draftFilters, setDraftFilters] = useState<LaneFilters>(emptyFilters)
  const [filterOpen, setFilterOpen] = useState(false)
  const [sort, setSort] = useState<{ field: SortField; dir: "asc" | "desc" }>({
    field: "updatedAt",
    dir: "desc",
  })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [showColumns, setShowColumns] = useState(false)
  const [shownColumns, setShownColumns] = useState<string[]>(() => {
    const saved = readColumnSelection(columnsStorageKey)
    const valid = saved?.filter((k) => Object.keys(laneColumns).includes(k))
    return valid?.length
      ? [...new Set(["code", ...valid])]
      : defaultLaneColumns
  })

  const [laneForm, setLaneForm] = useState<LaneInput>(emptyLaneInput)
  const [laneInitial, setLaneInitial] = useState("")
  const [laneSubmitted, setLaneSubmitted] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<LaneRecord | null>(null)
  const [discardTarget, setDiscardTarget] = useState<ViewMode | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)

  const formDirty =
    (view.kind === "create" || view.kind === "edit") &&
    JSON.stringify(laneForm) !== laneInitial

  useEffect(() => {
    onDirty(formDirty)
    return () => onDirty(false)
  }, [formDirty, onDirty])

  const permittedEstates = useMemo(
    () => estates.filter((e) => !access.estate || e.id === access.estate),
    [access.estate],
  )
  const lots = useMemo(
    () => scopedParkingLots(state, access),
    [state, access],
  )
  const lotMap = useMemo(
    () => new Map(state.parkingLots.map((lot) => [lot.id, lot])),
    [state.parkingLots],
  )
  const activeLots = useMemo(
    () => lots.filter((lot) => lot.state === "ACTIVE"),
    [lots],
  )
  const draftFilterLots = useMemo(
    () =>
      draftFilters.estateId
        ? lots.filter((lot) => lot.estateId === draftFilters.estateId)
        : lots,
    [lots, draftFilters.estateId],
  )
  const draftFilterGates = useMemo(
    () =>
      draftFilters.parkingLotId
        ? gatesOfLot(state, draftFilters.parkingLotId)
        : [],
    [state, draftFilters.parkingLotId],
  )

  const allScopedLanes = useMemo(
    () => scopedLanes(state, access),
    [state, access],
  )

  const filteredLanes = useMemo(() => {
    const q = normalizeSearch(filters.keyword)
    const rows = allScopedLanes.filter((lane) => {
      if (q && !normalizeSearch(`${lane.code} ${lane.name}`).includes(q)) {
        return false
      }
      const lot = lotMap.get(lane.parkingLotId)
      if (filters.estateId && lot?.estateId !== filters.estateId) return false
      if (filters.parkingLotId && lane.parkingLotId !== filters.parkingLotId) {
        return false
      }
      if (filters.gateId && lane.gateId !== filters.gateId) return false
      if (filters.direction && lane.direction !== filters.direction) return false
      if (filters.vehicleType && lane.vehicleType !== filters.vehicleType) {
        return false
      }
      if (filters.openMode && lane.openMode !== filters.openMode) return false
      if (filters.status && lane.status !== filters.status) return false
      return true
    })
    const factor = sort.dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      switch (sort.field) {
        case "code":
          return a.code.localeCompare(b.code, "vi") * factor
        case "name":
          return a.name.localeCompare(b.name, "vi") * factor
        case "createdAt":
          return a.createdAt.localeCompare(b.createdAt) * factor
        case "updatedAt":
        default:
          return a.updatedAt.localeCompare(b.updatedAt) * factor
      }
    })
  }, [allScopedLanes, filters, lotMap, sort])

  const totalPages = Math.max(1, Math.ceil(filteredLanes.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRows = filteredLanes.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )

  const activeFilterChips = useMemo(() => {
    const chips: { key: keyof LaneFilters; label: string }[] = []
    if (filters.keyword) {
      chips.push({ key: "keyword", label: `Từ khóa: "${filters.keyword}"` })
    }
    if (filters.estateId) {
      chips.push({
        key: "estateId",
        label: `Công ty PnL: ${estateNameOf(filters.estateId)}`,
      })
    }
    if (filters.parkingLotId) {
      const lot = lotMap.get(filters.parkingLotId)
      chips.push({
        key: "parkingLotId",
        label: `Bãi xe: ${lot ? parkingLotLabel(lot) : filters.parkingLotId}`,
      })
    }
    if (filters.gateId) {
      const gate = gateById(state, filters.gateId)
      chips.push({
        key: "gateId",
        label: `Cổng: ${gate ? parkingGateLabel(gate) : filters.gateId}`,
      })
    }
    if (filters.direction) {
      chips.push({
        key: "direction",
        label: `Chiều: ${laneDirectionLabels[filters.direction as LaneDirection] ?? filters.direction}`,
      })
    }
    if (filters.vehicleType) {
      chips.push({
        key: "vehicleType",
        label: `Loại xe: ${laneVehicleTypeLabels[filters.vehicleType as LaneVehicleType] ?? filters.vehicleType}`,
      })
    }
    if (filters.openMode) {
      chips.push({
        key: "openMode",
        label: `Chế độ mở: ${laneOpenModeLabels[filters.openMode as LaneOpenMode] ?? filters.openMode}`,
      })
    }
    if (filters.status) {
      chips.push({
        key: "status",
        label: `Trạng thái: ${laneStatusLabels[filters.status as LaneStatus] ?? filters.status}`,
      })
    }
    return chips
  }, [filters, lotMap])

  const laneErrors = useMemo(
    () => validateLaneInput(state, laneForm),
    [state, laneForm],
  )

  function applyFilters(next = draftFilters) {
    setFilters(next)
    setPage(1)
  }

  function clearFilters() {
    setDraftFilters(emptyFilters)
    setFilters(emptyFilters)
    setPage(1)
  }

  function removeFilterChip(key: keyof LaneFilters) {
    const next = { ...filters, [key]: "" }
    if (key === "estateId") {
      next.parkingLotId = ""
      next.gateId = ""
    } else if (key === "parkingLotId") {
      next.gateId = ""
    }
    setFilters(next)
    setDraftFilters(next)
    setPage(1)
  }

  function toggleSort(field: SortField) {
    setSort((prev) =>
      prev.field === field
        ? { field, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { field, dir: "asc" },
    )
  }

  function navigateView(next: ViewMode, force = false) {
    if (!force && formDirty) {
      setDiscardTarget(next)
      return
    }
    if (next.kind === "create") {
      const init = emptyLaneInput()
      setLaneForm(init)
      setLaneInitial(JSON.stringify(init))
      setLaneSubmitted(false)
    } else if (next.kind === "edit") {
      const found = state.lanes.find((l) => l.id === next.laneId)
      if (found) {
        const init = laneToInput(found)
        setLaneForm(init)
        setLaneInitial(JSON.stringify(init))
        setLaneSubmitted(false)
      }
    }
    setView(next)
  }

  function handleSaveLane(e: React.FormEvent) {
    e.preventDefault()
    setLaneSubmitted(true)
    if (Object.values(laneErrors).some(Boolean)) return
    try {
      const res = saveLane(state, laneForm, actor)
      onChange(res.state)
      const nextInput = laneToInput(res.record)
      setLaneForm(nextInput)
      setLaneInitial(JSON.stringify(nextInput))
      setLaneSubmitted(false)
      notify(
        res.created
          ? `Đã thêm làn xe ${res.record.name}.`
          : `Đã lưu làn xe ${res.record.name}.`,
      )
      setView({ kind: "list" })
    } catch (err) {
      notify(
        `Không thể lưu làn xe: ${err instanceof Error ? err.message : "Vui lòng kiểm tra lại."}`,
      )
    }
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return
    onChange(deleteLane(state, deleteTarget.id))
    notify(`Đã xoá làn xe ${deleteTarget.name}.`)
    setDeleteTarget(null)
  }

  function renderSortButton(field: SortField, label: string) {
    const active = sort.field === field
    return (
      <Button
        variant="ghost"
        className="parking-column-sort"
        onClick={() => toggleSort(field)}
      >
        {label}
        {active ? (
          sort.dir === "asc" ? (
            <ArrowUp size={12} />
          ) : (
            <ArrowDown size={12} />
          )
        ) : (
          <ArrowUpDown size={12} />
        )}
      </Button>
    )
  }

  // ── CREATE / EDIT VIEW ──
  if (view.kind === "create" || view.kind === "edit") {
    const isEdit = view.kind === "edit"
    const currentLane = isEdit
      ? state.lanes.find((l) => l.id === view.laneId)
      : undefined
    if (isEdit && !currentLane) {
      return (
        <div className="infra-module">
          <div className="panel empty-state">
            <Heading level={3}>
              Không tìm thấy làn xe hoặc làn xe đã bị xoá
            </Heading>
            <Button onClick={() => setView({ kind: "list" })}>
              <ArrowLeft size={14} /> Về danh sách làn xe
            </Button>
          </div>
        </div>
      )
    }

    const readOnly = !canEdit
    const laneLotChoices = isEdit
      ? lots
      : activeLots
    const gateChoices = gatesOfLot(state, laneForm.parkingLotId)
    const laneAudits = currentLane
      ? state.audits.filter(
          (a) => a.entityType === "lane" && a.entityId === currentLane.id,
        )
      : []

    return (
      <div className="infra-module">
        <div className="breadcrumbs">
          <span>Cấu hình</span>
          <ChevronRight size={12} />
          <Button
            variant="link"
            onClick={() => navigateView({ kind: "list" })}
          >
            Làn xe
          </Button>
          <ChevronRight size={12} />
          <span className="current-crumb">
            {isEdit ? "Chi tiết làn xe" : "Thêm làn xe"}
          </span>
        </div>

        <div className="infra-back-row">
          <Button
            variant="ghost"
            onClick={() => navigateView({ kind: "list" })}
          >
            <ArrowLeft size={14} /> Về danh sách làn xe
          </Button>
        </div>

        <div className="page-heading">
          <div>
            <Heading level={1}>
              {isEdit ? "Chi tiết làn xe" : "Thêm làn xe"}
            </Heading>
            {isEdit && currentLane ? (
              <div className="infra-heading-meta">
                <span>
                  Mã làn xe: <strong>{currentLane.code}</strong>
                </span>
                <span>·</span>
                <span>
                  Tạo lúc {formatInfraDateTime(currentLane.createdAt)}
                </span>
                <span>·</span>
                <span>
                  Cập nhật cuối {formatInfraDateTime(currentLane.updatedAt)}
                </span>
              </div>
            ) : (
              <p className="page-description">
                Mã làn xe do hệ thống tự sinh. Bãi xe của làn không đổi được sau
                khi tạo.
              </p>
            )}
          </div>
          {isEdit && currentLane && (
            <div className="op-heading-actions">
              <Button onClick={() => setHistoryOpen(true)}>
                <History size={15} /> Lịch sử thay đổi
                {laneAudits.length > 0 && (
                  <span className="tab-counter">{laneAudits.length}</span>
                )}
              </Button>
            </div>
          )}
        </div>

        <Form onSubmit={handleSaveLane}>
          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <Signpost size={16} />
              </span>
              <Heading level={3}>Thông tin làn</Heading>
              <p>
                Bãi xe, cổng, tên, chiều kiểm soát, loại xe, chế độ mở barrier
                và trạng thái của làn.
              </p>
            </div>
            <div className="op-field-grid">
              <Field
                label="Bãi xe"
                required
                error={laneSubmitted ? laneErrors.parkingLotId : undefined}
                hint={
                  isEdit
                    ? "Không đổi được bãi xe của làn sau khi tạo."
                    : "Chỉ hiển thị các bãi xe đang hoạt động."
                }
              >
                <Select
                  value={laneForm.parkingLotId}
                  disabled={readOnly || isEdit}
                  options={[
                    { value: "", label: "Chọn bãi xe" },
                    ...laneLotChoices.map((lot) => ({
                      value: lot.id,
                      label: parkingLotLabel(lot),
                    })),
                  ]}
                  onChange={(e) =>
                    setLaneForm({
                      ...laneForm,
                      parkingLotId: e.target.value,
                      gateId: "",
                    })
                  }
                />
              </Field>
              <Field
                label="Cổng"
                error={laneSubmitted ? laneErrors.gateId : undefined}
                hint={
                  !laneForm.parkingLotId
                    ? "Chọn bãi xe để hiển thị danh sách cổng tương ứng."
                    : gateChoices.length
                      ? "Chỉ hiển thị các cổng thuộc bãi xe đã chọn."
                      : "Bãi xe này chưa khai báo cổng — có thể bổ sung tại màn Chỉnh sửa bãi xe."
                }
              >
                <Select
                  value={laneForm.gateId ?? ""}
                  disabled={readOnly || !laneForm.parkingLotId}
                  options={[
                    {
                      value: "",
                      label: !laneForm.parkingLotId
                        ? "Chọn bãi xe trước"
                        : gateChoices.length
                          ? "Chọn cổng (không bắt buộc)"
                          : "Bãi xe chưa có cổng",
                    },
                    ...gateChoices.map((gate) => ({
                      value: gate.id,
                      label: parkingGateLabel(gate),
                    })),
                  ]}
                  onChange={(e) =>
                    setLaneForm({ ...laneForm, gateId: e.target.value })
                  }
                />
              </Field>
              <Field
                label="Tên làn xe"
                required
                error={laneSubmitted ? laneErrors.name : undefined}
              >
                <Input
                  value={laneForm.name}
                  disabled={readOnly}
                  maxLength={INFRA_FIELD_LIMITS.name}
                  placeholder="VD: Làn vào ô tô 1"
                  onChange={(e) =>
                    setLaneForm({ ...laneForm, name: e.target.value })
                  }
                />
              </Field>
              <Field
                label="Chiều kiểm soát"
                required
                error={laneSubmitted ? laneErrors.direction : undefined}
              >
                <Select
                  value={laneForm.direction}
                  disabled={readOnly}
                  options={[
                    { value: "", label: "Chọn chiều kiểm soát" },
                    ...LANE_DIRECTIONS.map((d) => ({
                      value: d,
                      label: laneDirectionLabels[d],
                    })),
                  ]}
                  onChange={(e) =>
                    setLaneForm({
                      ...laneForm,
                      direction: e.target.value as LaneDirection | "",
                    })
                  }
                />
              </Field>
              <Field label="Loại xe">
                <Select
                  value={laneForm.vehicleType}
                  disabled={readOnly}
                  options={[
                    { value: "", label: "Chưa khai báo" },
                    ...LANE_VEHICLE_TYPES.map((vt) => ({
                      value: vt,
                      label: laneVehicleTypeLabels[vt],
                    })),
                  ]}
                  onChange={(e) =>
                    setLaneForm({
                      ...laneForm,
                      vehicleType: e.target.value as LaneVehicleType | "",
                    })
                  }
                />
              </Field>
              <Field
                label="Chế độ mở"
                required
                error={laneSubmitted ? laneErrors.openMode : undefined}
              >
                <Select
                  value={laneForm.openMode}
                  disabled={readOnly}
                  options={[
                    { value: "", label: "Chọn chế độ mở" },
                    ...LANE_OPEN_MODES.map((m) => ({
                      value: m,
                      label: laneOpenModeLabels[m],
                    })),
                  ]}
                  onChange={(e) =>
                    setLaneForm({
                      ...laneForm,
                      openMode: e.target.value as LaneOpenMode | "",
                    })
                  }
                />
              </Field>
              <Field label="Trạng thái" required>
                <Select
                  value={laneForm.status}
                  disabled={readOnly}
                  options={LANE_STATUSES.map((s) => ({
                    value: s,
                    label: laneStatusLabels[s],
                  }))}
                  onChange={(e) =>
                    setLaneForm({
                      ...laneForm,
                      status: e.target.value as LaneStatus,
                    })
                  }
                />
              </Field>
            </div>
          </section>

          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <FileText size={16} />
              </span>
              <Heading level={3}>Máy trạm và mô tả</Heading>
              <p>
                IP máy trạm tại làn, nhận diện khuôn mặt cho khách vãng lai và
                ghi chú thêm.
              </p>
            </div>
            <div className="op-field-grid">
              <Field
                label="IP máy trạm"
                error={laneSubmitted ? laneErrors.ip : undefined}
              >
                <Input
                  value={laneForm.ip}
                  disabled={readOnly}
                  maxLength={INFRA_FIELD_LIMITS.ip}
                  placeholder="VD: 192.168.1.20"
                  onChange={(e) =>
                    setLaneForm({ ...laneForm, ip: e.target.value })
                  }
                />
              </Field>
              <div className="infra-switch-field">
                <span className="field-label">Vãng lai dùng khuôn mặt</span>
                <div className="infra-switch-row">
                  <Label
                    className={`switch-label ${readOnly ? "is-disabled" : ""}`}
                  >
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={laneForm.hauntFace}
                      onChange={(e) =>
                        setLaneForm({
                          ...laneForm,
                          hauntFace: e.target.checked,
                        })
                      }
                    />
                    <span className="switch-track" />
                    <span>
                      {laneForm.hauntFace
                        ? "Có nhận diện khuôn mặt vãng lai"
                        : "Không áp dụng"}
                    </span>
                  </Label>
                </div>
              </div>
              <div className="op-full">
                <Field
                  label="Mô tả"
                  error={laneSubmitted ? laneErrors.description : undefined}
                >
                  <Textarea
                    value={laneForm.description}
                    disabled={readOnly}
                    maxLength={INFRA_FIELD_LIMITS.description}
                    placeholder="Ghi chú thêm về làn xe (nếu có)"
                    onChange={(e) =>
                      setLaneForm({ ...laneForm, description: e.target.value })
                    }
                  />
                  <span className="character-count">
                    {laneForm.description.length}/
                    {INFRA_FIELD_LIMITS.description} ký tự
                  </span>
                </Field>
              </div>
            </div>
          </section>

          {!readOnly && (
            <div className="op-editor-footer">
              <span>
                {formDirty
                  ? "Có thay đổi chưa lưu"
                  : isEdit
                    ? "Chỉnh sửa thông tin để kích hoạt nút lưu"
                    : "Điền đầy đủ trường bắt buộc (*)"}
              </span>
              <div>
                <Button onClick={() => navigateView({ kind: "list" })}>
                  Hủy
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isEdit && !formDirty}
                >
                  <Check size={15} /> {isEdit ? "Lưu" : "Thêm làn xe"}
                </Button>
              </div>
            </div>
          )}
        </Form>

        {historyOpen && currentLane && (
          <Overlay
            drawer
            title="Lịch sử thay đổi"
            subtitle={currentLane.name}
            onClose={() => setHistoryOpen(false)}
            footer={
              <Button onClick={() => setHistoryOpen(false)}>Đóng</Button>
            }
          >
            {laneAudits.length ? (
              laneAudits.map((entry) => (
                <div className="parking-history-entry" key={entry.id}>
                  <strong>{entry.action}</strong>
                  <span>
                    {entry.actor} · {formatInfraDateTime(entry.at)}
                  </span>
                  {entry.changes.map((c, idx) => (
                    <div key={idx}>
                      <span className="muted">{c.field}:</span> {c.before} →{" "}
                      <strong>{c.after}</strong>
                    </div>
                  ))}
                </div>
              ))
            ) : (
              <div className="parking-empty">Chưa có lịch sử thay đổi</div>
            )}
          </Overlay>
        )}

        {discardTarget && (
          <Overlay
            title="Hủy các thay đổi chưa lưu?"
            dismissOnBackdrop={false}
            onClose={() => setDiscardTarget(null)}
            footer={
              <>
                <Button onClick={() => setDiscardTarget(null)}>Ở lại</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const next = discardTarget
                    setDiscardTarget(null)
                    navigateView(next, true)
                  }}
                >
                  Rời trang
                </Button>
              </>
            }
          >
            <p className="muted">
              Dữ liệu bạn vừa nhập sẽ không được lưu lại. Bạn có chắc chắn muốn
              hủy không?
            </p>
          </Overlay>
        )}
      </div>
    )
  }

  // ── MAIN LIST VIEW ──
  function renderLaneCell(lane: LaneRecord, key: string): ReactNode {
    const lot = lotMap.get(lane.parkingLotId)
    switch (key) {
      case "code":
        return <span className="op-code">{lane.code}</span>
      case "name":
        return (
          <Button
            variant="link"
            className="infra-link-btn"
            onClick={() => navigateView({ kind: "edit", laneId: lane.id })}
          >
            {lane.name}
          </Button>
        )
      case "parkingLot":
        return lot?.name ?? "—"
      case "gate":
        return gateById(state, lane.gateId)?.name ?? "—"
      case "estate":
        return lot ? estateNameOf(lot.estateId) : "—"
      case "direction":
        return (
          <Badge
            tone={
              lane.direction === "IN"
                ? "blue"
                : lane.direction === "OUT"
                  ? "amber"
                  : "neutral"
            }
          >
            {laneDirectionLabels[lane.direction]}
          </Badge>
        )
      case "vehicleType":
        return lane.vehicleType
          ? laneVehicleTypeLabels[lane.vehicleType]
          : "—"
      case "openMode":
        return laneOpenModeLabels[lane.openMode]
      case "status":
        return (
          <Badge tone={lane.status === "ACTIVE" ? "green" : "neutral"}>
            {laneStatusLabels[lane.status]}
          </Badge>
        )
      case "ip":
        return lane.ip || "—"
      case "hauntFace":
        return lane.hauntFace ? "Có" : "Không"
      case "description":
        return lane.description || "—"
      case "createdAt":
        return formatInfraDateTime(lane.createdAt)
      case "updatedAt":
        return formatInfraDateTime(lane.updatedAt)
      default:
        return "—"
    }
  }

  const sortableHeaders: Partial<Record<string, SortField>> = {
    code: "code",
    name: "name",
    createdAt: "createdAt",
    updatedAt: "updatedAt",
  }

  return (
    <div className="infra-module">
      <div className="breadcrumbs">
        <span>Cấu hình</span>
        <ChevronRight size={12} />
        <span className="current-crumb">Làn xe</span>
      </div>
      <div className="page-heading">
        <div>
          <Heading level={1}>Làn xe</Heading>
          <p className="page-description">
            Quản lý cấu hình làn xe vào / ra tại từng bãi xe, chế độ mở barrier,
            IP máy trạm và nhận diện khuôn mặt vãng lai.
          </p>
        </div>
        {canEdit && (
          <div className="op-heading-actions">
            <Button
              variant="primary"
              onClick={() => navigateView({ kind: "create" })}
            >
              <Plus size={15} /> Thêm mới
            </Button>
          </div>
        )}
      </div>

      <section className="panel">
        <VPToolbar
          left={
            <VPSearchInput
              value={filters.keyword}
              placeholder="Tìm kiếm mã, tên làn xe"
              ariaLabel="Tìm kiếm làn xe"
              onSearch={(keyword) => {
                setFilters((prev) => ({ ...prev, keyword }))
                setDraftFilters((prev) => ({ ...prev, keyword }))
                setPage(1)
              }}
            />
          }
          right={
            <>
              <Button onClick={() => setShowColumns(true)}>
                <SlidersHorizontal size={14} /> Tùy chỉnh cột
              </Button>
              <VPFilterSheet
                open={filterOpen}
                onOpenChange={(next) => {
                  if (next) setDraftFilters(filters)
                  setFilterOpen(next)
                }}
                activeCount={
                  activeFilterChips.filter((c) => c.key !== "keyword").length
                }
                onReset={() =>
                  setDraftFilters({ ...emptyFilters, keyword: filters.keyword })
                }
                onApply={() =>
                  applyFilters({ ...draftFilters, keyword: filters.keyword })
                }
              >
                <Field label="Công ty PnL">
                  <Select
                    value={draftFilters.estateId}
                    options={[
                      { value: "", label: "Tất cả" },
                      ...permittedEstates.map((e) => ({
                        value: e.id,
                        label: e.name,
                      })),
                    ]}
                    onChange={(e) =>
                      setDraftFilters({
                        ...draftFilters,
                        estateId: e.target.value,
                        parkingLotId: "",
                        gateId: "",
                      })
                    }
                  />
                </Field>
                <Field label="Bãi xe">
                  <Select
                    value={draftFilters.parkingLotId}
                    options={[
                      { value: "", label: "Tất cả" },
                      ...draftFilterLots.map((lot) => ({
                        value: lot.id,
                        label: parkingLotLabel(lot),
                      })),
                    ]}
                    onChange={(e) =>
                      setDraftFilters({
                        ...draftFilters,
                        parkingLotId: e.target.value,
                        gateId: "",
                      })
                    }
                  />
                </Field>
                <Field label="Cổng">
                  <Select
                    value={draftFilters.gateId}
                    disabled={!draftFilters.parkingLotId}
                    options={[
                      {
                        value: "",
                        label: draftFilters.parkingLotId
                          ? "Tất cả"
                          : "Chọn bãi xe trước",
                      },
                      ...draftFilterGates.map((gate) => ({
                        value: gate.id,
                        label: parkingGateLabel(gate),
                      })),
                    ]}
                    onChange={(e) =>
                      setDraftFilters({
                        ...draftFilters,
                        gateId: e.target.value,
                      })
                    }
                  />
                </Field>
                <VPChipSingleSelect
                  label="Chiều kiểm soát"
                  value={draftFilters.direction}
                  options={LANE_DIRECTIONS.map((d) => ({
                    value: d,
                    label: laneDirectionLabels[d],
                  }))}
                  onChange={(direction) =>
                    setDraftFilters({ ...draftFilters, direction })
                  }
                />
                <VPChipSingleSelect
                  label="Loại xe"
                  value={draftFilters.vehicleType}
                  options={LANE_VEHICLE_TYPES.map((vt) => ({
                    value: vt,
                    label: laneVehicleTypeLabels[vt],
                  }))}
                  onChange={(vehicleType) =>
                    setDraftFilters({ ...draftFilters, vehicleType })
                  }
                />
                <VPChipSingleSelect
                  label="Chế độ mở"
                  value={draftFilters.openMode}
                  options={LANE_OPEN_MODES.map((m) => ({
                    value: m,
                    label: laneOpenModeLabels[m],
                  }))}
                  onChange={(openMode) =>
                    setDraftFilters({ ...draftFilters, openMode })
                  }
                />
                <VPChipSingleSelect
                  label="Trạng thái"
                  value={draftFilters.status}
                  options={LANE_STATUSES.map((s) => ({
                    value: s,
                    label: laneStatusLabels[s],
                  }))}
                  onChange={(status) =>
                    setDraftFilters({ ...draftFilters, status })
                  }
                />
              </VPFilterSheet>
            </>
          }
        />
        <VPActiveFilters
          keyword={filters.keyword}
          chips={activeFilterChips.filter((c) => c.key !== "keyword")}
          onEditFilters={() => {
            setDraftFilters(filters)
            setFilterOpen(true)
          }}
          onRemove={(key) => removeFilterChip(key as keyof LaneFilters)}
          onClearAll={clearFilters}
        />

        <div className="table-scroll">
          <table className="data-table op-table parking-table">
            <thead>
              <tr>
                <th>STT</th>
                {shownColumns.map((key) => {
                  const sortField = sortableHeaders[key]
                  return (
                    <th
                      key={key}
                      aria-sort={
                        sortField && sort.field === sortField
                          ? sort.dir === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      {sortField
                        ? renderSortButton(sortField, laneColumns[key])
                        : laneColumns[key]}
                    </th>
                  )
                })}
                <th className="parking-number">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((lane, idx) => (
                <tr key={lane.id}>
                  <td>{(safePage - 1) * pageSize + idx + 1}</td>
                  {shownColumns.map((key) => (
                    <td
                      key={key}
                      className={
                        key === "description" ? "sm-cell-wrap" : undefined
                      }
                    >
                      {renderLaneCell(lane, key)}
                    </td>
                  ))}
                  <td>
                    <div className="op-row-actions">
                      <Button
                        variant="ghost"
                        title={canEdit ? "Sửa làn xe" : "Xem chi tiết"}
                        aria-label={`Sửa làn xe ${lane.name}`}
                        onClick={() =>
                          navigateView({ kind: "edit", laneId: lane.id })
                        }
                      >
                        <Pencil size={14} />
                      </Button>
                      {canDelete && (
                        <Button
                          variant="ghost"
                          title="Xoá làn xe"
                          aria-label={`Xoá làn xe ${lane.name}`}
                          onClick={() => setDeleteTarget(lane)}
                        >
                          <Trash2 size={14} />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!pageRows.length && (
                <tr>
                  <td colSpan={shownColumns.length + 2}>
                    <div className="parking-empty">
                      <span>
                        {activeFilterChips.length
                          ? "Không tìm thấy làn xe phù hợp"
                          : "Chưa có làn xe nào"}
                      </span>
                      {activeFilterChips.length > 0 && (
                        <Button onClick={clearFilters}>Xóa bộ lọc</Button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <span className="count-text">
            {filteredLanes.length
              ? `${(safePage - 1) * pageSize + 1}–${Math.min(safePage * pageSize, filteredLanes.length)} trên ${fmt(filteredLanes.length)} làn xe`
              : "0 làn xe"}
          </span>
          <div className="pagination-controls">
            <Button
              variant="ghost"
              disabled={safePage <= 1}
              aria-label="Trang trước"
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft size={14} />
            </Button>
            <span className="parking-page-number">{safePage}</span>
            <span className="muted">/ {totalPages}</span>
            <Button
              variant="ghost"
              disabled={safePage >= totalPages}
              aria-label="Trang sau"
              onClick={() => setPage(safePage + 1)}
            >
              <ChevronRight size={14} />
            </Button>
            <Select
              aria-label="Số dòng mỗi trang"
              value={String(pageSize)}
              options={[
                { value: "10", label: "10 / trang" },
                { value: "20", label: "20 / trang" },
                { value: "50", label: "50 / trang" },
              ]}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
            />
          </div>
        </div>
      </section>

      {showColumns && (
        <ColumnSettingsDrawer
          columns={laneColumns}
          selected={shownColumns}
          defaults={defaultLaneColumns}
          required="code"
          onClose={() => setShowColumns(false)}
          onSave={(selection) => {
            setShownColumns(selection)
            try {
              localStorage.setItem(columnsStorageKey, JSON.stringify(selection))
            } catch {}
            setShowColumns(false)
          }}
        />
      )}

      {deleteTarget && (
        <Overlay
          title={`Xoá làn xe ${deleteTarget.name}?`}
          onClose={() => setDeleteTarget(null)}
          footer={
            <>
              <Button onClick={() => setDeleteTarget(null)}>Hủy</Button>
              <Button variant="primary" onClick={handleConfirmDelete}>
                Xoá làn xe
              </Button>
            </>
          }
        >
          <p className="muted">
            Làn xe <strong>{deleteTarget.code}</strong> bị xoá, gỡ khỏi máy chủ
            tại bãi và không thể hoàn tác.
          </p>
        </Overlay>
      )}
    </div>
  )
}
