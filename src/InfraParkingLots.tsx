import { useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import QRCode from "react-qr-code"
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Banknote,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Gauge,
  History,
  ImagePlus,
  Layers,
  Link2Off,
  Map as MapIcon,
  ParkingSquare,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Server,
  SlidersHorizontal,
  Tags,
  Trash2,
  Wifi,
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
import { date, estates, fmt } from "./data"
import type { OperationState } from "./operations-model"
import { canOpen, supportsCharging, vnToday } from "./parking-model"
import type { Declaration, ParkingAccess } from "./parking-model"
import {
  subscriptionFeeAppliesToSite,
  subscriptionFeeStatus,
  subscriptionFeeVehicleLabel,
} from "./revenue-subscription-fees"
import type { SubscriptionFeeRule } from "./revenue-subscription-fees"
import {
  CreateLotCapacityBlock,
  CreateLotPlansSection,
  CreateLotScheduleSection,
  CreateLotThresholdSection,
  LotCapacityVersionsBlock,
  LotDeclarationCancelModal,
  LotPlansSection,
  LotSchedulesSection,
  LotThresholdsSection,
  commitCreateLotDeclarations,
  effectiveLotTotals,
  emptyCreateLotDeclarations,
  hasCreateLotDeclarationErrors,
  lotShiftSummary,
  lotThresholdSummary,
  validateCreateLotDeclarations,
} from "./ParkingLotDeclarations"
import type {
  CreateLotDeclarationsDraft,
  LotDeclTab,
} from "./ParkingLotDeclarations"
import type { UpdateParams } from "./parking-ui"
import type useParking from "./useParking"
import { directoryOf } from "./subscription-model"
import {
  INFRA_FIELD_LIMITS,
  INFRA_VEHICLE_LOCATOR_URL,
  INFRA_WEB_PORTAL_URL,
  PARKING_FLOOR_TYPES,
  PARKING_LOT_SAP_FIELDS,
  PARKING_LOT_STATES,
  areaByAreaId,
  assignParkingLotEdge,
  blockByKey,
  canDeleteInfra,
  canEditInfra,
  deleteParkingFloor,
  deleteParkingFloorMap,
  deleteParkingGate,
  deleteParkingLot,
  deriveParkingGateStatus,
  estateNameOf,
  floorByFloorId,
  formatInfraDateTime,
  gatesOfLot,
  infraActor,
  isInfraSystemAdmin,
  normalizeSearch,
  parkingFloorTypeLabels,
  parkingGateStatusLabels,
  parkingLotStateLabels,
  resyncParkingLotEdge,
  saveParkingFloor,
  saveParkingGate,
  saveParkingLot,
  scopedParkingLots,
  testEdgeConnection,
  unassignParkingLotEdge,
  validateCreateGateDrafts,
  validateParkingFloorInput,
  validateParkingGateInput,
  validateParkingLotInput,
} from "./infra-model"
import type {
  CreateGateDraft,
  CreateGateDraftErrors,
  InfraState,
  ParkingFloorInput,
  ParkingFloorRecord,
  ParkingFloorType,
  ParkingGateInput,
  ParkingGateRecord,
  ParkingLotInput,
  ParkingLotRecord,
  ParkingLotSapFieldKey,
  ParkingLotState,
  ParkingLotValidationErrors,
} from "./infra-model"

type SortField =
  | "code"
  | "name"
  | "totalSlots"
  | "totalOtherSlots"
  | "state"
  | "createdAt"
  | "updatedAt"

type ViewMode =
  | { kind: "list" }
  | { kind: "create" }
  | { kind: "edit"; lotId: string }
  | { kind: "floor-create"; lotId: string }
  | { kind: "floor-edit"; lotId: string; floorId: string }

interface LotFilters {
  keyword: string
  estateId: string
  state: string
  areaId: string
  blockCode: string
  floorId: string
}

const emptyFilters: LotFilters = {
  keyword: "",
  estateId: "",
  state: "",
  areaId: "",
  blockCode: "",
  floorId: "",
}

const lotColumns: Record<string, string> = {
  code: "Mã bãi xe",
  name: "Tên bãi xe",
  estate: "Công ty PnL",
  area: "Khu đô thị",
  block: "Phân khu/Toà",
  floor: "Tầng/Đường",
  location: "Vị trí (toạ độ trên map)",
  totalSlots: "Tổng chỗ đỗ ô tô",
  totalOtherSlots: "Tổng chỗ đỗ xe khác",
  gates: "Số cổng",
  shifts: "Ca trực",
  threshold: "Ngưỡng tồn bất thường",
  state: "Trạng thái",
  createdAt: "Ngày tạo",
  updatedAt: "Cập nhật cuối",
}

const defaultLotColumns = [
  "code",
  "name",
  "estate",
  "totalSlots",
  "totalOtherSlots",
  "shifts",
  "state",
  "updatedAt",
]

const columnsStorageKey = "vparking:infra-parking-lots:columns:v4"

function emptyLotInput(defaultEstate = ""): ParkingLotInput {
  return {
    name: "",
    estateId: defaultEstate,
    state: "ACTIVE",
    areaId: "",
    blockCode: "",
    floorId: "",
    totalSlots: "0",
    limitCarSlotEnabled: false,
    totalOtherSlots: "0",
    limitOtherSlotEnabled: false,
    latitude: "",
    longitude: "",
    description: "",
    sapProfitCenter: "",
    sapContractNumber: "",
    sapBusinessPlace: "",
    sapReference: "",
    sapPostingKey: "",
    sapAccount: "",
    sapAlternativeReconAccount: "",
  }
}

function lotToInput(lot: ParkingLotRecord): ParkingLotInput {
  return {
    id: lot.id,
    name: lot.name,
    estateId: lot.estateId,
    state: lot.state,
    areaId: lot.areaId ?? "",
    blockCode: lot.blockCode ?? "",
    floorId: lot.floorId ?? "",
    totalSlots: String(lot.totalSlots),
    limitCarSlotEnabled: lot.limitCarSlotEnabled,
    totalOtherSlots: String(lot.totalOtherSlots),
    limitOtherSlotEnabled: lot.limitOtherSlotEnabled,
    latitude: lot.latitude !== undefined ? String(lot.latitude) : "",
    longitude: lot.longitude !== undefined ? String(lot.longitude) : "",
    description: lot.description,
    sapProfitCenter: lot.sapProfitCenter ?? "",
    sapContractNumber: lot.sapContractNumber ?? "",
    sapBusinessPlace: lot.sapBusinessPlace ?? "",
    sapReference: lot.sapReference ?? "",
    sapPostingKey: lot.sapPostingKey ?? "",
    sapAccount: lot.sapAccount ?? "",
    sapAlternativeReconAccount: lot.sapAlternativeReconAccount ?? "",
  }
}

export function ParkingLotSapSection({
  lotForm,
  lotErrors,
  lotSubmitted,
  readOnly,
  onChange,
}: {
  lotForm: ParkingLotInput
  lotErrors: ParkingLotValidationErrors
  lotSubmitted: boolean
  readOnly: boolean
  onChange: (key: ParkingLotSapFieldKey, value: string) => void
}) {
  return (
    <section className="panel op-form-section">
      <div className="op-section-aside">
        <span className="op-section-icon">
          <FileSpreadsheet size={16} />
        </span>
        <Heading level={3}>Thông tin để tích hợp SAP</Heading>
        <p>
          Các mã và tài khoản phục vụ đối chiếu, hạch toán sang SAP — không bắt
          buộc.
        </p>
      </div>
      <div className="op-field-grid">
        {PARKING_LOT_SAP_FIELDS.map((field) => (
          <Field
            key={field.key}
            label={field.label}
            error={lotSubmitted ? lotErrors[field.key] : undefined}
          >
            <Input
              value={lotForm[field.key] ?? ""}
              disabled={readOnly}
              maxLength={INFRA_FIELD_LIMITS.sapField}
              placeholder={field.placeholder}
              onChange={(e) => onChange(field.key, e.target.value)}
            />
          </Field>
        ))}
      </div>
    </section>
  )
}

export function emptyCreateGateDraft(index: number): CreateGateDraft {
  return {
    id: `draft-gate-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
    code: "",
    name: "",
    description: "",
  }
}

export function ParkingLotGatesDraftSection({
  drafts,
  errors,
  submitted,
  readOnly,
  onChange,
}: {
  drafts: CreateGateDraft[]
  errors: CreateGateDraftErrors
  submitted: boolean
  readOnly: boolean
  onChange: (next: CreateGateDraft[]) => void
}) {
  const addDraft = () => {
    onChange([...drafts, emptyCreateGateDraft(drafts.length + 1)])
  }
  const updateDraft = (id: string, patch: Partial<CreateGateDraft>) => {
    onChange(drafts.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }
  const removeDraft = (id: string) => {
    onChange(drafts.filter((item) => item.id !== id))
  }

  return (
    <section className="panel op-form-section">
      <div className="op-section-aside">
        <span className="op-section-icon">
          <DoorOpen size={16} />
        </span>
        <Heading level={3}>Cổng bãi xe</Heading>
        <p>
          Khai báo các cổng ra/vào thuộc bãi xe để gán cho làn xe — không bắt
          buộc.
        </p>
      </div>
      <div className="infra-create-stack">
        <div className="infra-shifts-head">
          <div>
            <strong>Danh sách cổng khai báo</strong>
            <span className="muted">
              Mã cổng để trống sẽ tự sinh theo mã bãi và cố định sau khi tạo.
            </span>
          </div>
          {!readOnly && (
            <Button type="button" onClick={addDraft}>
              <Plus size={14} /> Thêm cổng
            </Button>
          )}
        </div>

        {drafts.length ? (
          <div className="infra-table-box table-scroll">
            <table className="data-table infra-inline-edit-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>
                    Tên cổng <span className="required">*</span>
                  </th>
                  <th>Mã cổng</th>
                  <th>Mô tả</th>
                  {!readOnly && <th className="infra-table-num">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {drafts.map((draft, idx) => {
                  const rowErrors = submitted ? errors[draft.id] : undefined
                  return (
                    <tr key={draft.id}>
                      <td>{idx + 1}</td>
                      <td>
                        <Input
                          aria-label={`Tên cổng ${idx + 1}`}
                          value={draft.name}
                          disabled={readOnly}
                          maxLength={INFRA_FIELD_LIMITS.name}
                          placeholder="VD: Cổng 1A"
                          onChange={(e) =>
                            updateDraft(draft.id, { name: e.target.value })
                          }
                        />
                        {rowErrors?.name && (
                          <span className="field-message">{rowErrors.name}</span>
                        )}
                      </td>
                      <td>
                        <Input
                          aria-label={`Mã cổng ${idx + 1}`}
                          value={draft.code}
                          disabled={readOnly}
                          maxLength={INFRA_FIELD_LIMITS.code}
                          placeholder="Tự sinh nếu để trống"
                          onChange={(e) =>
                            updateDraft(draft.id, { code: e.target.value })
                          }
                        />
                        {rowErrors?.code && (
                          <span className="field-message">{rowErrors.code}</span>
                        )}
                      </td>
                      <td>
                        <Input
                          aria-label={`Mô tả cổng ${idx + 1}`}
                          value={draft.description}
                          disabled={readOnly}
                          maxLength={INFRA_FIELD_LIMITS.description}
                          placeholder="Ghi chú (tuỳ chọn)"
                          onChange={(e) =>
                            updateDraft(draft.id, {
                              description: e.target.value,
                            })
                          }
                        />
                        {rowErrors?.description && (
                          <span className="field-message">
                            {rowErrors.description}
                          </span>
                        )}
                      </td>
                      {!readOnly && (
                        <td className="infra-table-num">
                          <Button
                            type="button"
                            variant="ghost"
                            title="Xoá dòng cổng"
                            aria-label={`Xoá cổng ${idx + 1}`}
                            onClick={() => removeDraft(draft.id)}
                          >
                            <Trash2 size={14} />
                          </Button>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="parking-empty">
            Chưa khai báo cổng nào. Bấm &quot;Thêm cổng&quot; để thêm ngay khi tạo
            bãi (tuỳ chọn).
          </div>
        )}
      </div>
    </section>
  )
}

function emptyGateInput(parkingLotId: string): ParkingGateInput {
  return {
    parkingLotId,
    code: "",
    name: "",
    description: "",
  }
}

function gateToInput(gate: ParkingGateRecord): ParkingGateInput {
  return {
    id: gate.id,
    parkingLotId: gate.parkingLotId,
    code: gate.code,
    name: gate.name,
    description: gate.description,
  }
}

function emptyFloorInput(parkingLotId: string): ParkingFloorInput {
  return {
    parkingLotId,
    name: "",
    parkingTypes: ["CAR"],
    orderInSite: "",
    active: true,
    description: "",
  }
}

function floorToInput(floor: ParkingFloorRecord): ParkingFloorInput {
  return {
    id: floor.id,
    parkingLotId: floor.parkingLotId,
    name: floor.name,
    parkingTypes: [...floor.parkingTypes],
    orderInSite: floor.orderInSite !== undefined ? String(floor.orderInSite) : "",
    active: floor.active,
    description: floor.description,
    mapFileName: floor.mapFileName,
    mapDataUrl: floor.mapDataUrl,
  }
}

function downloadQrSvgAsPng(svg: SVGSVGElement, fileName: string) {
  return new Promise<void>((resolve, reject) => {
    const serializer = new XMLSerializer()
    const svgString = serializer.serializeToString(svg)
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () => {
      try {
        const size = 512
        const padding = 40
        const canvas = document.createElement("canvas")
        canvas.width = size + padding * 2
        canvas.height = size + padding * 2
        const ctx = canvas.getContext("2d")
        if (!ctx) throw new Error("Canvas unavailable")
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(image, padding, padding, size, size)
        canvas.toBlob((png) => {
          URL.revokeObjectURL(url)
          if (!png) {
            reject(new Error("PNG failed"))
            return
          }
          const dlUrl = URL.createObjectURL(png)
          const link = document.createElement("a")
          link.href = dlUrl
          link.download = fileName
          document.body.appendChild(link)
          link.click()
          link.remove()
          setTimeout(() => URL.revokeObjectURL(dlUrl), 1000)
          resolve()
        }, "image/png")
      } catch (err) {
        URL.revokeObjectURL(url)
        reject(err)
      }
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("QR image load failed"))
    }
    image.src = url
  })
}

function parseLotSection(value: string | null | undefined): LotDeclTab | undefined {
  return value === "schedules" ||
    value === "capacities" ||
    value === "plans" ||
    value === "thresholds"
    ? value
    : undefined
}

function shortShiftTime(time: string) {
  return time.endsWith(":00") ? time.slice(0, 2) : time
}

function declarationHistorySummary(row: Declaration): string {
  if (row.canceled) return "Đã hủy"
  const eff = date(row.effective)
  if ("design" in row) {
    return `${row.vehicle} · QH ${fmt(row.design)} · KH ${fmt(row.planned)} · TT ${fmt(row.actual)}${supportsCharging(row.vehicle) ? ` · Sạc ${fmt(row.charging)}` : ""} · Từ ${eff}`
  }
  if ("month" in row) {
    return `${row.vehicle} · Tháng ${row.month.split("-").reverse().join("/")} · ${fmt(row.hours)} giờ · Từ ${eff}`
  }
  if ("shifts" in row) {
    return `${row.from}–${row.to} · ${row.shifts.map((s) => `${s.name} ${s.from}–${s.to}`).join(", ") || "Chưa khai báo"} · Từ ${eff}`
  }
  if ("hours" in row && "note" in row) {
    return `Ngưỡng tồn bất thường ${fmt(row.hours)} giờ${row.note ? ` · ${row.note}` : ""} · Từ ${eff}`
  }
  return eff
}

const LOT_PAGE_DESCRIPTION =
  "Quản lý danh mục bãi xe theo công ty PnL, sức chứa theo loại xe, giờ khai thác, ca trực, kế hoạch giờ đỗ, ngưỡng tồn bất thường, tầng/hầm và máy chủ tại biên."

export default function InfraParkingLots({
  state,
  onChange,
  access,
  operations,
  parkingModel,
  params,
  update,
  onNavigateServices,
  subscriptionFees,
  onNavigateSubscriptionFees,
  notify,
  onDirty,
}: {
  state: InfraState
  onChange: (next: InfraState) => void
  access: ParkingAccess
  operations: OperationState
  parkingModel?: ReturnType<typeof useParking>
  params?: URLSearchParams
  update?: UpdateParams
  onNavigateServices: (serviceId?: string) => void
  subscriptionFees?: readonly SubscriptionFeeRule[]
  onNavigateSubscriptionFees?: (lotId: string) => void
  notify: (message: string) => void
  onDirty: (dirty: boolean) => void
}) {
  const actor = infraActor(access)
  const isAdmin = isInfraSystemAdmin(access)
  const canEdit = canEditInfra(access)
  const canDelete = canDeleteInfra(access)
  const directory = useMemo(() => directoryOf(operations), [operations])
  const declarationsEnabled = Boolean(
    parkingModel &&
      parkingModel.settings &&
      Array.isArray(parkingModel.settings.capacities) &&
      canOpen(access, "parking-capacity"),
  )

  const deepLotId = params?.get("lotId") || params?.get("configSite") || ""
  const deepLotSection = parseLotSection(
    params?.get("lotSection") ?? params?.get("configTab"),
  )
  const initialDeepLot = deepLotId
    ? state.parkingLots.find((l) => l.id === deepLotId)
    : undefined

  const [view, setView] = useState<ViewMode>(() =>
    initialDeepLot ? { kind: "edit", lotId: initialDeepLot.id } : { kind: "list" },
  )
  const [initialLotSection, setInitialLotSection] = useState<
    LotDeclTab | undefined
  >(deepLotSection)
  const appliedDeepLink = useRef(
    initialDeepLot ? `${initialDeepLot.id}|${deepLotSection ?? ""}` : "",
  )
  const [filters, setFilters] = useState<LotFilters>(emptyFilters)
  const [draftFilters, setDraftFilters] = useState<LotFilters>(emptyFilters)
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
    const valid = saved?.filter((k) => Object.keys(lotColumns).includes(k))
    return valid?.length
      ? [...new Set(["code", ...valid])]
      : defaultLotColumns
  })

  // Form states for Create/Edit Lot & Create/Edit Floor
  const [lotForm, setLotForm] = useState<ParkingLotInput>(() =>
    initialDeepLot ? lotToInput(initialDeepLot) : emptyLotInput(access.estate || ""),
  )
  const [lotInitial, setLotInitial] = useState<string>(() =>
    initialDeepLot ? JSON.stringify(lotToInput(initialDeepLot)) : "",
  )
  const [lotSubmitted, setLotSubmitted] = useState(false)
  const [declDraft, setDeclDraft] = useState<CreateLotDeclarationsDraft>(
    emptyCreateLotDeclarations,
  )
  const [declInitial, setDeclInitial] = useState<string>(() =>
    JSON.stringify(emptyCreateLotDeclarations()),
  )
  const [gateDrafts, setGateDrafts] = useState<CreateGateDraft[]>([])
  const [gateDraftsInitial, setGateDraftsInitial] = useState<string>("[]")

  const [floorForm, setFloorForm] = useState<ParkingFloorInput>(() =>
    emptyFloorInput(""),
  )
  const [floorInitial, setFloorInitial] = useState<string>("")
  const [floorSubmitted, setFloorSubmitted] = useState(false)
  const [floorMapError, setFloorMapError] = useState("")
  const floorFileRef = useRef<HTMLInputElement>(null)

  // Modals & drawers
  const [deleteLotTarget, setDeleteLotTarget] = useState<ParkingLotRecord | null>(
    null,
  )
  const [deleteFloorTarget, setDeleteFloorTarget] =
    useState<ParkingFloorRecord | null>(null)
  const [deleteFloorMapConfirm, setDeleteFloorMapConfirm] = useState(false)
  const [gateSearch, setGateSearch] = useState("")
  const [inlineGate, setInlineGate] = useState<ParkingGateInput | null>(null)
  const [gateSubmitted, setGateSubmitted] = useState(false)
  const [deleteGateTarget, setDeleteGateTarget] =
    useState<ParkingGateRecord | null>(null)
  const [discardTarget, setDiscardTarget] = useState<ViewMode | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [qrLot, setQrLot] = useState<ParkingLotRecord | null>(null)
  const [qrDownloading, setQrDownloading] = useState(false)
  const qrContainerRef = useRef<HTMLDivElement>(null)
  const [mapPreviewFloor, setMapPreviewFloor] =
    useState<ParkingFloorRecord | null>(null)
  const [floorSearch, setFloorSearch] = useState("")

  // Edge assignment modals
  const [edgeModalOpen, setEdgeModalOpen] = useState(false)
  const [edgeFormPrimary, setEdgeFormPrimary] = useState("")
  const [edgeFormStatus, setEdgeFormStatus] = useState<"ACTIVE" | "INACTIVE">(
    "ACTIVE",
  )
  const [edgeFormError, setEdgeFormError] = useState("")
  const [edgeConfirm, setEdgeConfirm] = useState<"unassign" | "resync" | null>(
    null,
  )
  const [cancelDeclTarget, setCancelDeclTarget] = useState<Declaration | null>(
    null,
  )

  const isLotDirty =
    (view.kind === "create" || view.kind === "edit") &&
    (JSON.stringify(lotForm) !== lotInitial ||
      (view.kind === "create" && JSON.stringify(gateDrafts) !== gateDraftsInitial) ||
      (view.kind === "create" &&
        declarationsEnabled &&
        JSON.stringify(declDraft) !== declInitial))
  const isFloorDirty =
    (view.kind === "floor-create" || view.kind === "floor-edit") &&
    JSON.stringify(floorForm) !== floorInitial
  const formDirty = isLotDirty || isFloorDirty

  useEffect(() => {
    onDirty(formDirty)
    return () => onDirty(false)
  }, [formDirty, onDirty])

  useEffect(() => {
    if (!deepLotId) return
    const token = `${deepLotId}|${deepLotSection ?? ""}`
    if (appliedDeepLink.current === token) return
    const found = state.parkingLots.find((l) => l.id === deepLotId)
    if (!found) return
    appliedDeepLink.current = token
    const init = lotToInput(found)
    setLotForm(init)
    setLotInitial(JSON.stringify(init))
    setLotSubmitted(false)
    setFloorSearch("")
    setInitialLotSection(deepLotSection)
    setView({ kind: "edit", lotId: found.id })
  }, [deepLotId, deepLotSection, state.parkingLots])

  useEffect(() => {
    if (view.kind !== "edit" || !initialLotSection) return
    const timer = window.setTimeout(() => {
      document
        .getElementById(`lot-section-${initialLotSection}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" })
    }, 60)
    return () => window.clearTimeout(timer)
  }, [view.kind, initialLotSection])

  const permittedEstates = useMemo(
    () => estates.filter((e) => !access.estate || e.id === access.estate),
    [access.estate],
  )

  const allScopedLots = useMemo(
    () => scopedParkingLots(state, access),
    [state, access],
  )

  // Cascading location options for list filters
  const draftFilterBlocks = useMemo(
    () =>
      draftFilters.areaId
        ? state.blocks.filter((b) => b.areaId === draftFilters.areaId)
        : [],
    [state.blocks, draftFilters.areaId],
  )
  const draftFilterFloors = useMemo(
    () =>
      draftFilters.areaId && draftFilters.blockCode
        ? state.floors.filter(
            (f) =>
              f.areaId === draftFilters.areaId &&
              f.blockCode === draftFilters.blockCode,
          )
        : [],
    [state.floors, draftFilters.areaId, draftFilters.blockCode],
  )

  // Filtered + sorted rows
  const filteredLots = useMemo(() => {
    const q = normalizeSearch(filters.keyword)
    const rows = allScopedLots.filter((lot) => {
      if (
        q &&
        !normalizeSearch(`${lot.code} ${lot.name}`).includes(q)
      ) {
        return false
      }
      if (filters.estateId && lot.estateId !== filters.estateId) return false
      if (filters.state && lot.state !== filters.state) return false
      if (filters.areaId && lot.areaId !== filters.areaId) return false
      if (filters.blockCode && lot.blockCode !== filters.blockCode) return false
      if (filters.floorId && lot.floorId !== filters.floorId) return false
      return true
    })
    const factor = sort.dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      switch (sort.field) {
        case "code":
          return a.code.localeCompare(b.code, "vi") * factor
        case "name":
          return a.name.localeCompare(b.name, "vi") * factor
        case "totalSlots":
          return (
            (effectiveLotTotals(
              parkingModel?.settings,
              a.id,
              a.totalSlots,
              a.totalOtherSlots,
            ).car -
              effectiveLotTotals(
                parkingModel?.settings,
                b.id,
                b.totalSlots,
                b.totalOtherSlots,
              ).car) *
            factor
          )
        case "totalOtherSlots":
          return (
            (effectiveLotTotals(
              parkingModel?.settings,
              a.id,
              a.totalSlots,
              a.totalOtherSlots,
            ).other -
              effectiveLotTotals(
                parkingModel?.settings,
                b.id,
                b.totalSlots,
                b.totalOtherSlots,
              ).other) *
            factor
          )
        case "state":
          return a.state.localeCompare(b.state) * factor
        case "createdAt":
          return a.createdAt.localeCompare(b.createdAt) * factor
        case "updatedAt":
        default:
          return a.updatedAt.localeCompare(b.updatedAt) * factor
      }
    })
  }, [allScopedLots, filters, sort, parkingModel?.settings])

  const totalPages = Math.max(1, Math.ceil(filteredLots.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRows = filteredLots.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )

  const activeFilterChips = useMemo(() => {
    const chips: { key: keyof LotFilters; label: string }[] = []
    if (filters.keyword) {
      chips.push({ key: "keyword", label: `Từ khóa: "${filters.keyword}"` })
    }
    if (filters.estateId) {
      chips.push({
        key: "estateId",
        label: `Công ty PnL: ${estateNameOf(filters.estateId)}`,
      })
    }
    if (filters.state) {
      chips.push({
        key: "state",
        label: `Trạng thái: ${parkingLotStateLabels[filters.state as ParkingLotState] ?? filters.state}`,
      })
    }
    if (filters.areaId) {
      chips.push({
        key: "areaId",
        label: `Khu đô thị: ${areaByAreaId(state, filters.areaId)?.areaName ?? filters.areaId}`,
      })
    }
    if (filters.blockCode) {
      chips.push({
        key: "blockCode",
        label: `Phân khu/Toà: ${blockByKey(state, filters.areaId, filters.blockCode)?.blockName ?? filters.blockCode}`,
      })
    }
    if (filters.floorId) {
      chips.push({
        key: "floorId",
        label: `Tầng/Đường: ${floorByFloorId(state, filters.floorId)?.floorName ?? filters.floorId}`,
      })
    }
    return chips
  }, [filters, state])

  function applyFilters(next = draftFilters) {
    setFilters(next)
    setPage(1)
  }

  function clearFilters() {
    setDraftFilters(emptyFilters)
    setFilters(emptyFilters)
    setPage(1)
  }

  function removeFilterChip(key: keyof LotFilters) {
    const next = { ...filters, [key]: "" }
    if (key === "areaId") {
      next.blockCode = ""
      next.floorId = ""
    } else if (key === "blockCode") {
      next.floorId = ""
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
      const defaultEstate =
        access.estate || (!isAdmin ? permittedEstates[0]?.id ?? "" : "")
      const init = emptyLotInput(defaultEstate)
      const initDecl = emptyCreateLotDeclarations()
      setLotForm(init)
      setLotInitial(JSON.stringify(init))
      setDeclDraft(initDecl)
      setDeclInitial(JSON.stringify(initDecl))
      setGateDrafts([])
      setGateDraftsInitial("[]")
      setLotSubmitted(false)
    } else if (next.kind === "edit") {
      const found = state.parkingLots.find((l) => l.id === next.lotId)
      if (found) {
        const init = lotToInput(found)
        setLotForm(init)
        setLotInitial(JSON.stringify(init))
        setLotSubmitted(false)
        setFloorSearch("")
        setGateSearch("")
        setInlineGate(null)
        setGateSubmitted(false)
        setInitialLotSection(undefined)
      }
    } else if (next.kind === "list") {
      if (
        update &&
        (params?.get("lotId") ||
          params?.get("lotSection") ||
          params?.get("configSite") ||
          params?.get("configTab"))
      ) {
        update({
          lotId: null,
          lotSection: null,
          configSite: null,
          configTab: null,
        })
      }
    } else if (next.kind === "floor-create") {
      const init = emptyFloorInput(next.lotId)
      setFloorForm(init)
      setFloorInitial(JSON.stringify(init))
      setFloorSubmitted(false)
      setFloorMapError("")
    } else if (next.kind === "floor-edit") {
      const found = state.parkingFloors.find((f) => f.id === next.floorId)
      if (found) {
        const init = floorToInput(found)
        setFloorForm(init)
        setFloorInitial(JSON.stringify(init))
        setFloorSubmitted(false)
        setFloorMapError("")
      }
    }
    setView(next)
  }

  const lotErrors = useMemo(
    () => validateParkingLotInput(state, lotForm),
    [state, lotForm],
  )
  const gateDraftErrors = useMemo(
    () => validateCreateGateDrafts(state, gateDrafts),
    [state, gateDrafts],
  )
  const gateErrors = useMemo(
    () => (inlineGate ? validateParkingGateInput(state, inlineGate) : {}),
    [state, inlineGate],
  )
  const declErrors = useMemo(
    () => validateCreateLotDeclarations(declDraft),
    [declDraft],
  )
  const floorErrors = useMemo(
    () => validateParkingFloorInput(state, floorForm),
    [state, floorForm],
  )

  function handleSaveLot(e: React.FormEvent) {
    e.preventDefault()
    setLotSubmitted(true)
    if (Object.values(lotErrors).some(Boolean)) return
    if (view.kind === "create" && Object.keys(gateDraftErrors).length > 0) {
      return
    }
    if (
      view.kind === "create" &&
      declarationsEnabled &&
      hasCreateLotDeclarationErrors(declErrors)
    ) {
      return
    }
    try {
      const payload: ParkingLotInput =
        view.kind === "create" && declarationsEnabled
          ? {
              ...lotForm,
              totalSlots: String(
                Number(declDraft.capacities["Ô tô"].actual || "0") || 0,
              ),
              totalOtherSlots: String(
                (Number(declDraft.capacities["Xe máy"].actual || "0") || 0) +
                  (Number(declDraft.capacities["Xe đạp"].actual || "0") || 0),
              ),
            }
          : lotForm
      const res = saveParkingLot(
        state,
        payload,
        actor,
        view.kind === "create" ? gateDrafts : undefined,
      )
      onChange(res.state)
      if (res.created && declarationsEnabled && parkingModel) {
        const estateShort =
          estates.find((item) => item.id === res.record.estateId)?.short ??
          estateNameOf(res.record.estateId)
        parkingModel.save((latest) =>
          commitCreateLotDeclarations(
            latest,
            res.record.id,
            `${res.record.name} · ${estateShort}`,
            res.record.estateId,
            declDraft,
            actor,
          ),
        )
        const freshDecl = emptyCreateLotDeclarations()
        setDeclDraft(freshDecl)
        setDeclInitial(JSON.stringify(freshDecl))
      }
      if (res.created) {
        setGateDrafts([])
        setGateDraftsInitial("[]")
      }
      const nextInput = lotToInput(res.record)
      setLotForm(nextInput)
      setLotInitial(JSON.stringify(nextInput))
      setLotSubmitted(false)
      notify(
        res.created
          ? `Đã thêm bãi xe ${res.record.name} cùng cấu hình sức chứa và ca trực.`
          : `Đã cập nhật bãi xe ${res.record.name}.`,
      )
      setView({ kind: "list" })
    } catch (err) {
      notify(
        `Không thể lưu bãi xe: ${err instanceof Error ? err.message : "Vui lòng kiểm tra lại."}`,
      )
    }
  }

  function handleSaveGate() {
    if (!inlineGate) return
    setGateSubmitted(true)
    if (Object.values(gateErrors).some(Boolean)) return
    try {
      const res = saveParkingGate(state, inlineGate, actor)
      onChange(res.state)
      setInlineGate(null)
      setGateSubmitted(false)
      notify(
        res.created
          ? `Đã thêm cổng ${res.record.name}.`
          : `Đã cập nhật cổng ${res.record.name}.`,
      )
    } catch (err) {
      notify(
        `Không thể lưu cổng: ${err instanceof Error ? err.message : "Vui lòng kiểm tra lại."}`,
      )
    }
  }

  function handleConfirmDeleteGate() {
    if (!deleteGateTarget) return
    try {
      const next = deleteParkingGate(state, deleteGateTarget.id, actor)
      onChange(next)
      notify(`Đã xoá cổng ${deleteGateTarget.name}.`)
    } catch (err) {
      notify(
        `Không thể xoá cổng: ${err instanceof Error ? err.message : "Cổng đang có làn xe trực thuộc."}`,
      )
    } finally {
      setDeleteGateTarget(null)
    }
  }

  function handleConfirmDeleteLot() {
    if (!deleteLotTarget) return
    const linkedServices = directory.services.filter((svc) =>
      svc.parkIds.includes(deleteLotTarget.id),
    ).length
    try {
      const next = deleteParkingLot(state, deleteLotTarget.id, linkedServices)
      onChange(next)
      notify(`Đã xoá bãi xe ${deleteLotTarget.name}.`)
      setDeleteLotTarget(null)
      if (view.kind === "edit" && view.lotId === deleteLotTarget.id) {
        setView({ kind: "list" })
      }
    } catch (err) {
      notify(
        `Không thể xoá bãi xe: ${err instanceof Error ? err.message : "Bãi xe đang được sử dụng."}`,
      )
      setDeleteLotTarget(null)
    }
  }

  function handleSaveFloor(e: React.FormEvent) {
    e.preventDefault()
    setFloorSubmitted(true)
    if (Object.values(floorErrors).some(Boolean)) return
    try {
      const res = saveParkingFloor(state, floorForm, actor)
      onChange(res.state)
      notify(
        res.created
          ? `Đã thêm tầng ${res.record.name}.`
          : `Đã lưu tầng ${res.record.name}.`,
      )
      const lotId = res.record.parkingLotId
      const parentLot = res.state.parkingLots.find((l) => l.id === lotId)
      if (parentLot) {
        const init = lotToInput(parentLot)
        setLotForm(init)
        setLotInitial(JSON.stringify(init))
      }
      setView({ kind: "edit", lotId })
    } catch (err) {
      notify(
        `Không thể lưu tầng xe: ${err instanceof Error ? err.message : "Vui lòng kiểm tra lại."}`,
      )
    }
  }

  function handleConfirmDeleteFloor() {
    if (!deleteFloorTarget) return
    try {
      const next = deleteParkingFloor(state, deleteFloorTarget.id)
      onChange(next)
      notify(`Đã xoá tầng ${deleteFloorTarget.name}.`)
    } catch (err) {
      notify(
        `Không thể xoá tầng xe: ${err instanceof Error ? err.message : "Tầng còn bản đồ."}`,
      )
    } finally {
      setDeleteFloorTarget(null)
    }
  }

  function handleSelectFloorMap(file: File | undefined) {
    setFloorMapError("")
    if (!file) return
    const validType =
      file.type === "image/jpeg" ||
      file.type === "image/png" ||
      /\.(jpe?g|png)$/i.test(file.name)
    if (!validType) {
      setFloorMapError("Chỉ nhận ảnh JPG, PNG")
      return
    }
    if (file.size > INFRA_FIELD_LIMITS.mapMaxBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1)
      setFloorMapError(
        `Ảnh quá lớn (${sizeMb} MB). Dung lượng tối đa là 5 MB.`,
      )
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setFloorForm((prev) => ({
          ...prev,
          mapFileName: file.name,
          mapDataUrl: reader.result as string,
        }))
      }
    }
    reader.readAsDataURL(file)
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

  // ── SUB-VIEW: FLOOR CREATE / EDIT ──
  if (view.kind === "floor-create" || view.kind === "floor-edit") {
    const parentLot = state.parkingLots.find((l) => l.id === view.lotId)
    const editingFloor =
      view.kind === "floor-edit"
        ? state.parkingFloors.find((f) => f.id === view.floorId)
        : undefined
    const isEdit = view.kind === "floor-edit"
    const readOnly = !canEdit
    const toggleFloorType = (type: ParkingFloorType) => {
      if (readOnly) return
      setFloorForm((prev) => {
        const exists = prev.parkingTypes.includes(type)
        return {
          ...prev,
          parkingTypes: exists
            ? prev.parkingTypes.filter((item) => item !== type)
            : [...prev.parkingTypes, type],
        }
      })
    }

    return (
      <div className="infra-module">
        <div className="breadcrumbs">
          <span>Cấu hình</span>
          <ChevronRight size={12} />
          <Button
            variant="link"
            onClick={() => navigateView({ kind: "list" })}
          >
            Bãi xe
          </Button>
          <ChevronRight size={12} />
          <Button
            variant="link"
            onClick={() => navigateView({ kind: "edit", lotId: view.lotId })}
          >
            {parentLot?.name ?? "Bãi xe"}
          </Button>
          <ChevronRight size={12} />
          <span className="current-crumb">
            {isEdit ? "Chi tiết tầng" : "Thêm tầng"}
          </span>
        </div>

        <div className="infra-back-row">
          <Button
            variant="ghost"
            onClick={() => navigateView({ kind: "edit", lotId: view.lotId })}
          >
            <ArrowLeft size={14} /> Về bãi xe
          </Button>
        </div>

        <div className="page-heading">
          <div>
            <Heading level={1}>
              {isEdit ? "Chi tiết tầng" : "Thêm tầng"}
            </Heading>
            <div className="infra-heading-meta">
              <span>
                Bãi xe: <strong>{parentLot?.name ?? "—"}</strong>
              </span>
              {editingFloor && (
                <>
                  <span>·</span>
                  <span>
                    Mã tầng xe: <strong>{editingFloor.code}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Cập nhật cuối: {formatInfraDateTime(editingFloor.updatedAt)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <Form onSubmit={handleSaveFloor}>
          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <Layers size={16} />
              </span>
              <Heading level={3}>Thông tin tầng</Heading>
              <p>Tên tầng, nhóm xe đỗ ở tầng và thứ tự kể từ cổng vào.</p>
            </div>
            <div className="op-field-grid">
              <Field
                label="Tên tầng xe"
                required
                error={floorSubmitted ? floorErrors.name : undefined}
              >
                <Input
                  value={floorForm.name}
                  disabled={readOnly}
                  maxLength={INFRA_FIELD_LIMITS.name}
                  placeholder="VD: Hầm B1"
                  onChange={(e) =>
                    setFloorForm({ ...floorForm, name: e.target.value })
                  }
                />
              </Field>
              <Field label="Trạng thái" required>
                <Select
                  value={floorForm.active ? "ACTIVE" : "INACTIVE"}
                  disabled={readOnly}
                  options={[
                    { value: "ACTIVE", label: "Hoạt động" },
                    { value: "INACTIVE", label: "Không hoạt động" },
                  ]}
                  onChange={(e) =>
                    setFloorForm({
                      ...floorForm,
                      active: e.target.value === "ACTIVE",
                    })
                  }
                />
              </Field>
              <div className="field">
                <span className="field-label">
                  Kiểu bãi xe <span className="required">*</span>
                </span>
                <div className="infra-chip-group">
                  {PARKING_FLOOR_TYPES.map((type) => {
                    const selected = floorForm.parkingTypes.includes(type)
                    return (
                      <button
                        key={type}
                        type="button"
                        disabled={readOnly}
                        className={`infra-chip-toggle ${selected ? "is-selected" : ""}`}
                        aria-pressed={selected}
                        onClick={() => toggleFloorType(type)}
                      >
                        {selected && <Check size={13} />}
                        {parkingFloorTypeLabels[type]}
                      </button>
                    )
                  })}
                </div>
                {floorSubmitted && floorErrors.parkingTypes && (
                  <span className="field-message">{floorErrors.parkingTypes}</span>
                )}
              </div>
              <Field
                label="Thứ tự kể từ cổng vào"
                error={floorSubmitted ? floorErrors.orderInSite : undefined}
              >
                <Input
                  type="number"
                  min={1}
                  max={INFRA_FIELD_LIMITS.order}
                  step={1}
                  disabled={readOnly}
                  placeholder="VD: 1"
                  value={floorForm.orderInSite}
                  onChange={(e) =>
                    setFloorForm({ ...floorForm, orderInSite: e.target.value })
                  }
                />
              </Field>
            </div>
          </section>

          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <MapIcon size={16} />
              </span>
              <Heading level={3}>Bản đồ</Heading>
              <p>
                Ảnh mặt bằng của tầng dùng để vẽ ô đỗ và dẫn đường. Thay ảnh vẫn
                giữ các ô đỗ đã vẽ.
              </p>
            </div>
            <div className="op-field-grid">
              <div className="op-full">
                <input
                  ref={floorFileRef}
                  type="file"
                  accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                  className="op-file-input"
                  onChange={(e) => {
                    handleSelectFloorMap(e.target.files?.[0])
                    e.target.value = ""
                  }}
                />
                {floorForm.mapDataUrl ? (
                  <div className="infra-map-preview-frame">
                    <img
                      src={floorForm.mapDataUrl}
                      alt={`Bản đồ tầng ${floorForm.name || ""}`}
                    />
                    <div className="infra-map-toolbar">
                      <span className="muted">
                        {floorForm.mapFileName || "Ảnh bản đồ"}
                      </span>
                      {!readOnly && (
                        <>
                          <Button
                            onClick={() => floorFileRef.current?.click()}
                          >
                            <ImagePlus size={14} /> Đổi ảnh
                          </Button>
                          <Button
                            className="infra-danger-btn"
                            onClick={() => {
                              if (isEdit && editingFloor?.mapFileName) {
                                setDeleteFloorMapConfirm(true)
                              } else {
                                setFloorForm({
                                  ...floorForm,
                                  mapFileName: undefined,
                                  mapDataUrl: undefined,
                                })
                              }
                            }}
                          >
                            <Trash2 size={14} /> Xoá bản đồ
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="op-dropzone">
                    <span className="op-upload-icon">
                      <MapIcon size={22} />
                    </span>
                    <Heading level={3}>Chưa có ảnh bản đồ tầng</Heading>
                    <span className="muted">Ảnh JPG, PNG, tối đa 5 MB</span>
                    {!readOnly && (
                      <Button onClick={() => floorFileRef.current?.click()}>
                        <ImagePlus size={14} /> Chọn ảnh
                      </Button>
                    )}
                  </div>
                )}
                {floorMapError && (
                  <span className="op-error">{floorMapError}</span>
                )}
              </div>
            </div>
          </section>

          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <FileText size={16} />
              </span>
              <Heading level={3}>Thông tin thêm</Heading>
              <p>Ghi chú thêm về tầng.</p>
            </div>
            <div className="op-field-grid">
              <div className="op-full">
                <Field
                  label="Mô tả"
                  error={floorSubmitted ? floorErrors.description : undefined}
                >
                  <Textarea
                    value={floorForm.description}
                    disabled={readOnly}
                    maxLength={INFRA_FIELD_LIMITS.description}
                    placeholder="Ghi chú thêm về tầng xe (nếu có)"
                    onChange={(e) =>
                      setFloorForm({
                        ...floorForm,
                        description: e.target.value,
                      })
                    }
                  />
                  <span className="character-count">
                    {floorForm.description.length}/
                    {INFRA_FIELD_LIMITS.description} ký tự
                  </span>
                </Field>
              </div>
            </div>
          </section>

          {!readOnly && (
            <div className="op-editor-footer">
              <span>
                {isFloorDirty
                  ? "Có thay đổi chưa lưu"
                  : isEdit
                    ? "Chỉnh sửa thông tin để kích hoạt nút lưu"
                    : "Điền đầy đủ trường bắt buộc (*)"}
              </span>
              <div>
                <Button
                  onClick={() =>
                    navigateView({ kind: "edit", lotId: view.lotId })
                  }
                >
                  Hủy
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isEdit && !isFloorDirty}
                >
                  <Check size={15} /> {isEdit ? "Lưu" : "Thêm tầng"}
                </Button>
              </div>
            </div>
          )}
        </Form>

        {deleteFloorMapConfirm && editingFloor && (
          <Overlay
            title="Xoá bản đồ của tầng?"
            onClose={() => setDeleteFloorMapConfirm(false)}
            footer={
              <>
                <Button onClick={() => setDeleteFloorMapConfirm(false)}>
                  Hủy
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const nextState = deleteParkingFloorMap(
                      state,
                      editingFloor.id,
                    )
                    onChange(nextState)
                    const nextForm = {
                      ...floorForm,
                      mapFileName: undefined,
                      mapDataUrl: undefined,
                    }
                    setFloorForm(nextForm)
                    setFloorInitial(JSON.stringify(nextForm))
                    setDeleteFloorMapConfirm(false)
                    notify(`Đã xoá bản đồ của tầng ${editingFloor.name}.`)
                  }}
                >
                  Xoá bản đồ
                </Button>
              </>
            }
          >
            <p className="muted">
              Ảnh bản đồ của tầng <strong>{editingFloor.name}</strong> sẽ bị
              xoá. Sau khi xoá bản đồ, bạn có thể tải ảnh mới hoặc xoá tầng nếu
              không dùng nữa.
            </p>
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

  // ── SUB-VIEW: PARKING LOT CREATE / EDIT ──
  if (view.kind === "create" || view.kind === "edit") {
    const isEdit = view.kind === "edit"
    const currentLot = isEdit
      ? state.parkingLots.find((l) => l.id === view.lotId)
      : undefined

    if (isEdit && !currentLot) {
      return (
        <div className="infra-module">
          <div className="panel empty-state">
            <Heading level={3}>
              Không tìm thấy bãi xe hoặc bãi xe đã bị xoá
            </Heading>
            <Button onClick={() => setView({ kind: "list" })}>
              <ArrowLeft size={14} /> Về danh sách bãi xe
            </Button>
          </div>
        </div>
      )
    }

    const readOnly = !canEdit
    const companyLocked = isEdit || !isAdmin
    const formBlocks = lotForm.areaId
      ? state.blocks.filter((b) => b.areaId === lotForm.areaId)
      : []
    const formFloors =
      lotForm.areaId && lotForm.blockCode
        ? state.floors.filter(
            (f) =>
              f.areaId === lotForm.areaId &&
              f.blockCode === lotForm.blockCode,
          )
        : []

    const availability = currentLot
      ? state.availability.find((a) => a.parkingLotId === currentLot.id)
      : undefined
    const lotServices = currentLot
      ? directory.services.filter((svc) => svc.parkIds.includes(currentLot.id))
      : []
    const todayDay = vnToday()
    const lotSubStatusOrder: Record<string, number> = {
      "Đang áp dụng": 0,
      "Sắp áp dụng": 1,
      "Hết hiệu lực": 2,
      "Ngưng hoạt động": 3,
    }
    const lotSubFees = currentLot
      ? (subscriptionFees ?? [])
          .filter((row) => subscriptionFeeAppliesToSite(row, currentLot.id))
          .sort(
            (a, b) =>
              (lotSubStatusOrder[subscriptionFeeStatus(a, todayDay)] ?? 9) -
                (lotSubStatusOrder[subscriptionFeeStatus(b, todayDay)] ?? 9) ||
              a.group.localeCompare(b.group, "vi") ||
              a.vehicleCode.localeCompare(b.vehicleCode),
          )
      : []
    const lotFloors = currentLot
      ? state.parkingFloors.filter((f) => {
          if (f.parkingLotId !== currentLot.id) return false
          const q = normalizeSearch(floorSearch)
          return !q || normalizeSearch(`${f.code} ${f.name}`).includes(q)
        })
      : []
    const lotGates = currentLot
      ? gatesOfLot(state, currentLot.id).filter((g) => {
          const q = normalizeSearch(gateSearch)
          return !q || normalizeSearch(`${g.code} ${g.name}`).includes(q)
        })
      : []
    const assignment = currentLot
      ? state.edgeAssignments.find((a) => a.parkingLotId === currentLot.id)
      : undefined
    const primaryEdge = assignment
      ? state.edges.find((e) => e.id === assignment.primaryEdgeId)
      : undefined
    const standbyEdges = primaryEdge
      ? primaryEdge.standbyIds
          .map((id) => state.edges.find((e) => e.id === id))
          .filter((e): e is NonNullable<typeof e> => Boolean(e))
      : []
    const lotAudits = currentLot
      ? state.audits.filter(
          (a) => a.entityType === "parking-lot" && a.entityId === currentLot.id,
        )
      : []
    const lotDeclAudits =
      currentLot && parkingModel?.settings?.history
        ? parkingModel.settings.history.filter((entry) => {
            const rec = entry.after ?? entry.before
            return Boolean(rec && "site" in rec && rec.site === currentLot.id)
          })
        : []
    const totalHistoryCount = lotAudits.length + lotDeclAudits.length

    return (
      <div className="infra-module">
        <div className="breadcrumbs">
          <span>Cấu hình</span>
          <ChevronRight size={12} />
          <Button
            variant="link"
            onClick={() => navigateView({ kind: "list" })}
          >
            Bãi xe
          </Button>
          <ChevronRight size={12} />
          <span className="current-crumb">
            {isEdit ? "Chỉnh sửa" : "Thêm mới"}
          </span>
        </div>

        <div className="infra-back-row">
          <Button
            variant="ghost"
            onClick={() => navigateView({ kind: "list" })}
          >
            <ArrowLeft size={14} /> Về danh sách bãi xe
          </Button>
        </div>

        <div className="page-heading">
          <div>
            <Heading level={1}>
              {isEdit ? "Chỉnh sửa bãi xe" : "Thêm mới bãi xe"}
            </Heading>
            {isEdit && currentLot ? (
              <div className="infra-heading-meta">
                <span>
                  Mã bãi xe: <strong>{currentLot.code}</strong>
                </span>
                <span>·</span>
                <span>Tạo lúc {formatInfraDateTime(currentLot.createdAt)}</span>
                <span>·</span>
                <span>
                  Cập nhật cuối {formatInfraDateTime(currentLot.updatedAt)}
                </span>
              </div>
            ) : (
              <p className="page-description">
                Mã bãi xe do hệ thống tự sinh. Khai báo đồng thời thông tin bãi,
                sức chứa theo loại xe, giờ khai thác, ca trực và kế hoạch giờ đỗ
                (tuỳ chọn).
              </p>
            )}
          </div>
          {isEdit && currentLot && (
            <div className="op-heading-actions">
              <Button onClick={() => setHistoryOpen(true)}>
                <History size={15} /> Lịch sử thay đổi
                {totalHistoryCount > 0 && (
                  <span className="tab-counter">{totalHistoryCount}</span>
                )}
              </Button>
              {canDelete && (
                <Button
                  className="infra-danger-btn"
                  onClick={() => setDeleteLotTarget(currentLot)}
                >
                  <Trash2 size={15} /> Xoá bãi xe
                </Button>
              )}
            </div>
          )}
        </div>

        <Form onSubmit={handleSaveLot}>
          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <Building2 size={16} />
              </span>
              <Heading level={3}>Thông tin chung</Heading>
              <p>
                Tên, công ty PnL quản lý, trạng thái và vị trí hành chính (Khu
                đô thị tuỳ chọn) của bãi xe.
              </p>
            </div>
            <div className="op-field-grid">
              <Field
                label="Tên bãi xe"
                required
                error={lotSubmitted ? lotErrors.name : undefined}
              >
                <Input
                  value={lotForm.name}
                  disabled={readOnly}
                  maxLength={INFRA_FIELD_LIMITS.name}
                  placeholder="VD: Bãi xe B1 - Vinhomes Ocean Park"
                  onChange={(e) =>
                    setLotForm({ ...lotForm, name: e.target.value })
                  }
                />
              </Field>
              <Field
                label="Công ty PnL"
                required
                error={lotSubmitted ? lotErrors.estateId : undefined}
                hint={
                  isEdit
                    ? "Không đổi được công ty PnL của bãi xe sau khi tạo."
                    : undefined
                }
              >
                <Select
                  value={lotForm.estateId}
                  disabled={readOnly || companyLocked}
                  options={[
                    { value: "", label: "Chọn công ty PnL" },
                    ...permittedEstates.map((e) => ({
                      value: e.id,
                      label: e.name,
                    })),
                  ]}
                  onChange={(e) =>
                    setLotForm({ ...lotForm, estateId: e.target.value })
                  }
                />
              </Field>
              <Field label="Trạng thái" required>
                <Select
                  value={lotForm.state}
                  disabled={readOnly}
                  options={PARKING_LOT_STATES.map((s) => ({
                    value: s,
                    label: parkingLotStateLabels[s],
                  }))}
                  onChange={(e) =>
                    setLotForm({
                      ...lotForm,
                      state: e.target.value as ParkingLotState,
                    })
                  }
                />
              </Field>
              <Field
                label="Khu đô thị"
                hint="Metadata tuỳ chọn — lấy từ Quản lý khu vực."
              >
                <Select
                  value={lotForm.areaId}
                  disabled={readOnly}
                  options={[
                    { value: "", label: "Chưa gắn khu đô thị" },
                    ...state.areas.map((a) => ({
                      value: a.areaId,
                      label: `${a.areaName} (${a.areaId})`,
                    })),
                  ]}
                  onChange={(e) =>
                    setLotForm({
                      ...lotForm,
                      areaId: e.target.value,
                      blockCode: "",
                      floorId: "",
                    })
                  }
                />
              </Field>
              <Field label="Phân khu/Toà">
                <Select
                  value={lotForm.blockCode}
                  disabled={readOnly || !lotForm.areaId}
                  options={[
                    {
                      value: "",
                      label: lotForm.areaId
                        ? "Chọn phân khu/toà"
                        : "Chọn khu đô thị trước",
                    },
                    ...formBlocks.map((b) => ({
                      value: b.blockCode,
                      label: `${b.blockName} (${b.blockCode})`,
                    })),
                  ]}
                  onChange={(e) =>
                    setLotForm({
                      ...lotForm,
                      blockCode: e.target.value,
                      floorId: "",
                    })
                  }
                />
              </Field>
              <Field label="Tầng/Đường">
                <Select
                  value={lotForm.floorId}
                  disabled={readOnly || !lotForm.blockCode}
                  options={[
                    {
                      value: "",
                      label: lotForm.blockCode
                        ? "Chọn tầng/đường"
                        : "Chọn phân khu/toà trước",
                    },
                    ...formFloors.map((f) => ({
                      value: f.floorId,
                      label: f.floorName,
                    })),
                  ]}
                  onChange={(e) =>
                    setLotForm({ ...lotForm, floorId: e.target.value })
                  }
                />
              </Field>
            </div>
          </section>

          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <ParkingSquare size={16} />
              </span>
              <Heading level={3}>Sức chứa</Heading>
              <p>
                {declarationsEnabled
                  ? "Khai báo sức chứa quy hoạch, kế hoạch và thực tế theo loại xe, cùng số chỗ sạc cho ô tô và xe máy."
                  : "Tổng chỗ đỗ ô tô và xe khác của bãi xe."}
              </p>
            </div>
            <div className="infra-create-stack">
              {!isEdit && declarationsEnabled && (
                <CreateLotCapacityBlock
                  draft={declDraft}
                  errors={declErrors}
                  submitted={lotSubmitted}
                  readOnly={readOnly}
                  onChange={setDeclDraft}
                />
              )}

              {isEdit && currentLot && declarationsEnabled && parkingModel && (
                <LotCapacityVersionsBlock
                  lotId={currentLot.id}
                  lotLabel={`${currentLot.name} · ${estates.find((e) => e.id === currentLot.estateId)?.short ?? estateNameOf(currentLot.estateId)}`}
                  estateId={currentLot.estateId}
                  settings={parkingModel.settings}
                  access={access}
                  actor={parkingModel.actor}
                  save={parkingModel.save}
                  notify={notify}
                  onCancel={(row) => setCancelDeclTarget(row)}
                />
              )}

              {!declarationsEnabled && (
                <div className="op-field-grid">
                  <Field
                    label="Tổng chỗ đỗ ô tô"
                    error={lotSubmitted ? lotErrors.totalSlots : undefined}
                  >
                    <Input
                      type="number"
                      min={0}
                      max={INFRA_FIELD_LIMITS.slots}
                      step={1}
                      disabled={readOnly}
                      value={lotForm.totalSlots}
                      onChange={(e) =>
                        setLotForm({ ...lotForm, totalSlots: e.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label="Tổng chỗ đỗ xe khác"
                    error={lotSubmitted ? lotErrors.totalOtherSlots : undefined}
                  >
                    <Input
                      type="number"
                      min={0}
                      max={INFRA_FIELD_LIMITS.slots}
                      step={1}
                      disabled={readOnly}
                      value={lotForm.totalOtherSlots}
                      onChange={(e) =>
                        setLotForm({
                          ...lotForm,
                          totalOtherSlots: e.target.value,
                        })
                      }
                    />
                  </Field>
                </div>
              )}

              <div
                role="group"
                aria-labelledby="lot-entry-controls-title"
                aria-describedby="lot-entry-controls-help"
                className="grid gap-2 border-t border-[var(--border)] pt-3"
              >
                <div>
                  <h4
                    id="lot-entry-controls-title"
                    className="text-sm font-semibold"
                  >
                    Kiểm soát xe vào bãi
                  </h4>
                  <p id="lot-entry-controls-help" className="muted text-sm">
                    {declarationsEnabled
                      ? "Số chỗ thực tế của từng nhóm là căn cứ kiểm tra sức chứa khi xe vãng lai vào bãi."
                      : "Tổng số chỗ của từng nhóm là căn cứ kiểm tra sức chứa khi xe vãng lai vào bãi."}
                  </p>
                </div>
                <div className="op-field-grid">
                  {(
                    [
                      ["limitCarSlotEnabled", "Giới hạn số chỗ ô tô"],
                      ["limitOtherSlotEnabled", "Giới hạn số chỗ xe khác"],
                    ] as const
                  ).map(([field, label]) => (
                    <div className="infra-switch-row" key={field}>
                      <Label
                        className={`switch-label${readOnly ? " is-disabled" : ""}`}
                      >
                        <input
                          type="checkbox"
                          role="switch"
                          name={field}
                          checked={lotForm[field]}
                          disabled={readOnly}
                          onChange={(e) =>
                            setLotForm({ ...lotForm, [field]: e.target.checked })
                          }
                        />
                        <span className="switch-track" aria-hidden="true" />
                        <span>{label}</span>
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {!isEdit && declarationsEnabled && (
            <>
              <CreateLotScheduleSection
                draft={declDraft}
                errors={declErrors}
                submitted={lotSubmitted}
                readOnly={readOnly}
                onChange={setDeclDraft}
              />
              <CreateLotPlansSection
                draft={declDraft}
                errors={declErrors}
                submitted={lotSubmitted}
                readOnly={readOnly}
                onChange={setDeclDraft}
              />
              <CreateLotThresholdSection
                draft={declDraft}
                errors={declErrors}
                submitted={lotSubmitted}
                readOnly={readOnly}
                onChange={setDeclDraft}
              />
            </>
          )}

          <section className="panel op-form-section">
            <div className="op-section-aside">
              <span className="op-section-icon">
                <FileText size={16} />
              </span>
              <Heading level={3}>Vị trí và mô tả</Heading>
              <p>Toạ độ trên bản đồ và ghi chú thêm — không bắt buộc.</p>
            </div>
            <div className="op-field-grid">
              <Field
                label="Vĩ độ"
                error={lotSubmitted ? lotErrors.latitude : undefined}
              >
                <Input
                  value={lotForm.latitude}
                  disabled={readOnly}
                  maxLength={INFRA_FIELD_LIMITS.coordinate}
                  placeholder="VD: 20.9932"
                  onChange={(e) =>
                    setLotForm({ ...lotForm, latitude: e.target.value })
                  }
                />
              </Field>
              <Field
                label="Kinh độ"
                error={lotSubmitted ? lotErrors.longitude : undefined}
              >
                <Input
                  value={lotForm.longitude}
                  disabled={readOnly}
                  maxLength={INFRA_FIELD_LIMITS.coordinate}
                  placeholder="VD: 105.9447"
                  onChange={(e) =>
                    setLotForm({ ...lotForm, longitude: e.target.value })
                  }
                />
              </Field>
              <div className="op-full">
                <Field
                  label="Mô tả"
                  error={lotSubmitted ? lotErrors.description : undefined}
                >
                  <Textarea
                    value={lotForm.description}
                    disabled={readOnly}
                    maxLength={INFRA_FIELD_LIMITS.description}
                    placeholder="Ghi chú thêm về bãi xe (nếu có)"
                    onChange={(e) =>
                      setLotForm({ ...lotForm, description: e.target.value })
                    }
                  />
                  <span className="character-count">
                    {lotForm.description.length}/
                    {INFRA_FIELD_LIMITS.description} ký tự
                  </span>
                </Field>
              </div>
            </div>
          </section>

          {!isEdit && (
            <ParkingLotGatesDraftSection
              drafts={gateDrafts}
              errors={gateDraftErrors}
              submitted={lotSubmitted}
              readOnly={readOnly}
              onChange={setGateDrafts}
            />
          )}

          <ParkingLotSapSection
            lotForm={lotForm}
            lotErrors={lotErrors}
            lotSubmitted={lotSubmitted}
            readOnly={readOnly}
            onChange={(key, value) =>
              setLotForm({ ...lotForm, [key]: value })
            }
          />

          {!readOnly && (
            <div className="op-editor-footer">
              <span>
                {isLotDirty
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
                  disabled={isEdit && !isLotDirty}
                >
                  <Check size={15} /> {isEdit ? "Lưu" : "Thêm mới"}
                </Button>
              </div>
            </div>
          )}
        </Form>

        {/* Sub-sections below Edit form (matching ParkingLotEditContent.tsx) */}
        {isEdit && currentLot && (
          <div className="infra-sub-stack">
            {/* 0a. Giờ khai thác & Ca trực (tách riêng) */}
            {declarationsEnabled && parkingModel && (
              <>
                <LotSchedulesSection
                  lotId={currentLot.id}
                  lotLabel={`${currentLot.name} · ${estates.find((e) => e.id === currentLot.estateId)?.short ?? estateNameOf(currentLot.estateId)}`}
                  estateId={currentLot.estateId}
                  settings={parkingModel.settings}
                  access={access}
                  actor={parkingModel.actor}
                  save={parkingModel.save}
                  notify={notify}
                  onCancel={(row) => setCancelDeclTarget(row)}
                />
                {/* 0b. Kế hoạch giờ đỗ (tách riêng) */}
                <LotPlansSection
                  lotId={currentLot.id}
                  lotLabel={`${currentLot.name} · ${estates.find((e) => e.id === currentLot.estateId)?.short ?? estateNameOf(currentLot.estateId)}`}
                  estateId={currentLot.estateId}
                  settings={parkingModel.settings}
                  access={access}
                  actor={parkingModel.actor}
                  save={parkingModel.save}
                  notify={notify}
                  onCancel={(row) => setCancelDeclTarget(row)}
                />
                {/* 0c. Ngưỡng tồn bất thường (tách riêng) */}
                <LotThresholdsSection
                  lotId={currentLot.id}
                  lotLabel={`${currentLot.name} · ${estates.find((e) => e.id === currentLot.estateId)?.short ?? estateNameOf(currentLot.estateId)}`}
                  estateId={currentLot.estateId}
                  settings={parkingModel.settings}
                  access={access}
                  actor={parkingModel.actor}
                  save={parkingModel.save}
                  notify={notify}
                  onCancel={(row) => setCancelDeclTarget(row)}
                />
              </>
            )}

            {/* 1. Tình trạng chỗ đỗ */}
            <section className="infra-sub-section">
              <div className="infra-sub-header">
                <div className="infra-sub-title">
                  <span className="infra-sub-icon">
                    <Gauge size={15} />
                  </span>
                  <div>
                    <Heading>Tình trạng chỗ đỗ</Heading>
                    <p>
                      Số liệu chỗ đỗ thực tế do máy chủ tại biên đồng bộ về
                      trung tâm.
                    </p>
                  </div>
                </div>
                {availability && (
                  <span className="muted">
                    Cập nhật lúc {formatInfraDateTime(availability.syncedAt)}
                  </span>
                )}
              </div>
              {availability ? (
                <div className="infra-table-box table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Nhóm xe</th>
                        <th className="infra-table-num">Tổng chỗ</th>
                        <th className="infra-table-num">Đang đỗ</th>
                        <th className="infra-table-num">Vãng lai đang đỗ</th>
                        <th className="infra-table-num">Còn trống</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { label: "Ô tô", data: availability.car },
                        { label: "Xe máy / xe đạp", data: availability.other },
                      ].map((row) => (
                        <tr key={row.label}>
                          <td>
                            <strong>{row.label}</strong>
                          </td>
                          <td className="infra-table-num">
                            {fmt(row.data.totalSlots)}
                          </td>
                          <td className="infra-table-num">
                            {fmt(row.data.actualSlots)}
                          </td>
                          <td className="infra-table-num">
                            {fmt(row.data.huntSlots)}
                          </td>
                          <td className="infra-table-num">
                            <strong>{fmt(row.data.availableSlots)}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="parking-empty">
                  Chưa có số liệu từ máy chủ bãi
                </div>
              )}
            </section>

            {/* 2. Gói dịch vụ */}
            <section className="infra-sub-section">
              <div className="infra-sub-header">
                <div className="infra-sub-title">
                  <span className="infra-sub-icon">
                    <Tags size={15} />
                  </span>
                  <div>
                    <Heading>Gói dịch vụ</Heading>
                    <p>
                      Danh sách gói dịch vụ hiện đang áp dụng cho bãi xe này.
                    </p>
                  </div>
                </div>
                <div className="infra-sub-actions">
                  <Button onClick={() => onNavigateServices()}>
                    Xem tất cả <ArrowRight size={14} />
                  </Button>
                </div>
              </div>
              {lotServices.length ? (
                <div className="infra-table-box table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>STT</th>
                        <th>Mã dịch vụ</th>
                        <th>Tên dịch vụ</th>
                        <th>Loại phương tiện</th>
                        <th>Kiểu dịch vụ</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lotServices.slice(0, 10).map((svc, idx) => (
                        <tr key={svc.id}>
                          <td>{idx + 1}</td>
                          <td>{svc.id}</td>
                          <td>
                            <Button
                              variant="link"
                              className="infra-link-btn"
                              onClick={() => onNavigateServices(svc.id)}
                            >
                              {svc.name}
                            </Button>
                          </td>
                          <td>{svc.vehicle}</td>
                          <td>{svc.category}</td>
                          <td>
                            <Badge tone={svc.active ? "green" : "neutral"}>
                              {svc.active ? "Hoạt động" : "Không hoạt động"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="parking-empty">
                  Bãi xe chưa có gói dịch vụ nào
                </div>
              )}
            </section>

            {/* 2b. Biểu phí thuê bao */}
            <section className="infra-sub-section" id="lot-section-subscription-fees">
              <div className="infra-sub-header">
                <div className="infra-sub-title">
                  <span className="infra-sub-icon">
                    <Banknote size={15} />
                  </span>
                  <div>
                    <Heading>Biểu phí thuê bao</Heading>
                    <p>
                      Đơn giá thuê bao tháng của bãi xe làm căn cứ tính phí
                      trên TGX Parking và đồng bộ lên SAP.
                    </p>
                  </div>
                </div>
                {onNavigateSubscriptionFees && (
                  <div className="infra-sub-actions">
                    <Button onClick={() => onNavigateSubscriptionFees(currentLot.id)}>
                      Cấu hình biểu phí <ArrowRight size={14} />
                    </Button>
                  </div>
                )}
              </div>
              {lotSubFees.length ? (
                <div className="infra-table-box table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>STT</th>
                        <th>Mã biểu phí</th>
                        <th>Nhóm thuê bao</th>
                        <th>Loại phương tiện</th>
                        <th className="infra-table-num">Đơn giá / tháng</th>
                        <th className="infra-table-num">VAT</th>
                        <th>Hiệu lực</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lotSubFees.slice(0, 10).map((fee, idx) => {
                        const statusLabel = subscriptionFeeStatus(fee, todayDay)
                        return (
                          <tr key={fee.id}>
                            <td>{idx + 1}</td>
                            <td>
                              <span className="op-code">{fee.code}</span>
                              {fee.sites.length > 1 && (
                                <div className="muted">Áp dụng chung {fee.sites.length} bãi</div>
                              )}
                            </td>
                            <td>{fee.group}</td>
                            <td>{subscriptionFeeVehicleLabel(fee.vehicleCode)}</td>
                            <td className="infra-table-num">
                              <strong>
                                {fee.monthlyFee === 0
                                  ? "Miễn phí"
                                  : `${fmt(fee.monthlyFee)} ₫`}
                              </strong>
                            </td>
                            <td className="infra-table-num">{fee.vatRate}%</td>
                            <td>
                              {date(fee.from)}
                              {fee.until ? ` → ${date(fee.until)}` : " → Vô thời hạn"}
                            </td>
                            <td>
                              <Badge
                                tone={
                                  statusLabel === "Đang áp dụng"
                                    ? "green"
                                    : statusLabel === "Sắp áp dụng"
                                      ? "amber"
                                      : "neutral"
                                }
                              >
                                {statusLabel}
                              </Badge>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="parking-empty">
                  Bãi xe chưa có biểu phí thuê bao nào.
                </div>
              )}
            </section>

            {/* 3. QR thanh toán trước */}
            <section className="infra-sub-section">
              <div className="infra-sub-header">
                <div className="infra-sub-title">
                  <span className="infra-sub-icon">
                    <QrCode size={15} />
                  </span>
                  <div>
                    <Heading>QR thanh toán trước</Heading>
                    <p>
                      Ban quản lý tạo và in mã QR để khách hàng quét, thanh toán
                      phí gửi xe qua Web Portal.
                    </p>
                  </div>
                </div>
                <div className="infra-sub-actions">
                  <Button onClick={() => setQrLot(currentLot)}>
                    <QrCode size={14} /> Mã QR
                  </Button>
                </div>
              </div>
            </section>

            {/* 3b. Cấu hình cổng bãi xe */}
            <section className="infra-sub-section">
              <div className="infra-sub-header">
                <div className="infra-sub-title">
                  <span className="infra-sub-icon">
                    <DoorOpen size={15} />
                  </span>
                  <div>
                    <Heading>Cấu hình cổng bãi xe</Heading>
                    <p>
                      Quản lý các cổng ra/vào thuộc bãi xe để gán cho làn xe và
                      đồng bộ giám sát.
                    </p>
                  </div>
                </div>
                <div className="infra-sub-actions">
                  <div className="search-box">
                    <Search size={14} />
                    <Input
                      type="search"
                      placeholder="Tìm kiếm mã cổng, tên cổng"
                      value={gateSearch}
                      onChange={(e) => setGateSearch(e.target.value)}
                    />
                    {gateSearch && (
                      <Button
                        variant="ghost"
                        aria-label="Xóa từ khóa tìm cổng"
                        onClick={() => setGateSearch("")}
                      >
                        <X size={13} />
                      </Button>
                    )}
                  </div>
                  {canEdit && (
                    <Button
                      type="button"
                      disabled={Boolean(inlineGate)}
                      onClick={() => {
                        setInlineGate(emptyGateInput(currentLot.id))
                        setGateSubmitted(false)
                      }}
                    >
                      <Plus size={14} /> Thêm cổng
                    </Button>
                  )}
                </div>
              </div>

              {lotGates.length || (inlineGate && !inlineGate.id) ? (
                <div className="infra-table-box table-scroll">
                  <table
                    className={
                      inlineGate
                        ? "data-table infra-inline-edit-table"
                        : "data-table"
                    }
                  >
                    <thead>
                      <tr>
                        <th>STT</th>
                        <th>Mã cổng</th>
                        <th>Tên cổng</th>
                        <th className="infra-table-num">Số làn đã gán</th>
                        <th>Trạng thái</th>
                        <th>Mô tả</th>
                        <th>Cập nhật cuối</th>
                        <th className="infra-table-num">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inlineGate && !inlineGate.id && (
                        <tr className="infra-inline-editor-row" key="new-gate">
                          <td>
                            <Badge tone="amber">Mới</Badge>
                          </td>
                          <td>
                            <Input
                              aria-label="Mã cổng mới"
                              value={inlineGate.code ?? ""}
                              maxLength={INFRA_FIELD_LIMITS.code}
                              placeholder="Tự sinh nếu để trống"
                              onChange={(e) =>
                                setInlineGate({ ...inlineGate, code: e.target.value })
                              }
                            />
                            {gateSubmitted && gateErrors.code && (
                              <span className="field-message">{gateErrors.code}</span>
                            )}
                          </td>
                          <td>
                            <Input
                              aria-label="Tên cổng mới"
                              value={inlineGate.name}
                              maxLength={INFRA_FIELD_LIMITS.name}
                              placeholder="VD: Cổng 1A"
                              onChange={(e) =>
                                setInlineGate({ ...inlineGate, name: e.target.value })
                              }
                            />
                            {gateSubmitted && gateErrors.name && (
                              <span className="field-message">{gateErrors.name}</span>
                            )}
                          </td>
                          <td className="infra-table-num">0</td>
                          <td>
                            <Badge tone="neutral">
                              {parkingGateStatusLabels.INACTIVE}
                            </Badge>
                          </td>
                          <td>
                            <Input
                              aria-label="Mô tả cổng mới"
                              value={inlineGate.description}
                              maxLength={INFRA_FIELD_LIMITS.description}
                              placeholder="Ghi chú (tuỳ chọn)"
                              onChange={(e) =>
                                setInlineGate({
                                  ...inlineGate,
                                  description: e.target.value,
                                })
                              }
                            />
                            {gateSubmitted && gateErrors.description && (
                              <span className="field-message">
                                {gateErrors.description}
                              </span>
                            )}
                          </td>
                          <td>—</td>
                          <td className="infra-table-num">
                            <div className="op-row-actions">
                              <Button
                                type="button"
                                variant="primary"
                                title="Lưu cổng"
                                aria-label="Lưu cổng"
                                onClick={handleSaveGate}
                              >
                                <Check size={14} /> Lưu
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                title="Hủy"
                                aria-label="Hủy thêm cổng"
                                onClick={() => {
                                  setInlineGate(null)
                                  setGateSubmitted(false)
                                }}
                              >
                                <X size={14} />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )}
                      {lotGates.map((gate, idx) => {
                        const laneCount = state.lanes.filter(
                          (lane) => lane.gateId === gate.id,
                        ).length
                        const gateStatus = deriveParkingGateStatus(
                          state.lanes,
                          gate.id,
                        )
                        if (inlineGate && inlineGate.id === gate.id) {
                          return (
                            <tr className="infra-inline-editor-row" key={gate.id}>
                              <td>{idx + 1}</td>
                              <td>
                                <span className="op-code">{gate.code}</span>
                              </td>
                              <td>
                                <Input
                                  aria-label={`Tên cổng ${gate.name}`}
                                  value={inlineGate.name}
                                  maxLength={INFRA_FIELD_LIMITS.name}
                                  placeholder="VD: Cổng 1A"
                                  onChange={(e) =>
                                    setInlineGate({ ...inlineGate, name: e.target.value })
                                  }
                                />
                                {gateSubmitted && gateErrors.name && (
                                  <span className="field-message">{gateErrors.name}</span>
                                )}
                              </td>
                              <td className="infra-table-num">{fmt(laneCount)}</td>
                              <td>
                                <Badge
                                  tone={
                                    gateStatus === "ACTIVE"
                                      ? "green"
                                      : gateStatus === "LIMITED"
                                        ? "amber"
                                        : "neutral"
                                  }
                                >
                                  {parkingGateStatusLabels[gateStatus]}
                                </Badge>
                              </td>
                              <td>
                                <Input
                                  aria-label={`Mô tả cổng ${gate.name}`}
                                  value={inlineGate.description}
                                  maxLength={INFRA_FIELD_LIMITS.description}
                                  placeholder="Ghi chú (tuỳ chọn)"
                                  onChange={(e) =>
                                    setInlineGate({
                                      ...inlineGate,
                                      description: e.target.value,
                                    })
                                  }
                                />
                                {gateSubmitted && gateErrors.description && (
                                  <span className="field-message">
                                    {gateErrors.description}
                                  </span>
                                )}
                              </td>
                              <td>{formatInfraDateTime(gate.updatedAt)}</td>
                              <td className="infra-table-num">
                                <div className="op-row-actions">
                                  <Button
                                    type="button"
                                    variant="primary"
                                    title="Lưu cổng"
                                    aria-label={`Lưu cổng ${gate.name}`}
                                    onClick={handleSaveGate}
                                  >
                                    <Check size={14} /> Lưu
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    title="Hủy"
                                    aria-label={`Hủy sửa cổng ${gate.name}`}
                                    onClick={() => {
                                      setInlineGate(null)
                                      setGateSubmitted(false)
                                    }}
                                  >
                                    <X size={14} />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          )
                        }
                        return (
                          <tr key={gate.id}>
                            <td>{idx + 1}</td>
                            <td>
                              <span className="op-code">{gate.code}</span>
                            </td>
                            <td>
                              {canEdit ? (
                                <Button
                                  variant="link"
                                  className="infra-link-btn"
                                  onClick={() => {
                                    setInlineGate(gateToInput(gate))
                                    setGateSubmitted(false)
                                  }}
                                >
                                  {gate.name}
                                </Button>
                              ) : (
                                <strong>{gate.name}</strong>
                              )}
                            </td>
                            <td className="infra-table-num">{fmt(laneCount)}</td>
                            <td>
                              <Badge
                                tone={
                                  gateStatus === "ACTIVE"
                                    ? "green"
                                    : gateStatus === "LIMITED"
                                      ? "amber"
                                      : "neutral"
                                }
                              >
                                {parkingGateStatusLabels[gateStatus]}
                              </Badge>
                            </td>
                            <td className="sm-cell-wrap">
                              {gate.description || "—"}
                            </td>
                            <td>{formatInfraDateTime(gate.updatedAt)}</td>
                            <td>
                              <div className="op-row-actions">
                                {canEdit && (
                                  <Button
                                    variant="ghost"
                                    title="Sửa cổng"
                                    aria-label={`Sửa cổng ${gate.name}`}
                                    onClick={() => {
                                      setInlineGate(gateToInput(gate))
                                      setGateSubmitted(false)
                                    }}
                                  >
                                    <Pencil size={14} />
                                  </Button>
                                )}
                                {canDelete && (
                                  <Button
                                    variant="ghost"
                                    title="Xoá cổng"
                                    aria-label={`Xoá cổng ${gate.name}`}
                                    onClick={() => setDeleteGateTarget(gate)}
                                  >
                                    <Trash2 size={14} />
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="parking-empty">
                  <span>
                    {gateSearch
                      ? "Không tìm thấy cổng phù hợp"
                      : "Bãi chưa có cổng nào"}
                  </span>
                  {gateSearch && (
                    <Button onClick={() => setGateSearch("")}>
                      Xóa từ khóa
                    </Button>
                  )}
                </div>
              )}
            </section>

            {/* 4. Cấu hình tầng/hầm xe */}
            <section className="infra-sub-section">
              <div className="infra-sub-header">
                <div className="infra-sub-title">
                  <span className="infra-sub-icon">
                    <Layers size={15} />
                  </span>
                  <div>
                    <Heading>Cấu hình tầng/hầm xe</Heading>
                    <p>
                      Quản lý các tầng, hầm đỗ xe và ảnh mặt bằng dẫn đường của
                      bãi.
                    </p>
                  </div>
                </div>
                <div className="infra-sub-actions">
                  <div className="search-box">
                    <Search size={14} />
                    <Input
                      type="search"
                      placeholder="Tìm kiếm mã tầng, tên tầng"
                      value={floorSearch}
                      onChange={(e) => setFloorSearch(e.target.value)}
                    />
                    {floorSearch && (
                      <Button
                        variant="ghost"
                        aria-label="Xóa từ khóa tìm tầng"
                        onClick={() => setFloorSearch("")}
                      >
                        <X size={13} />
                      </Button>
                    )}
                  </div>
                  {canEdit && (
                    <Button
                      onClick={() =>
                        navigateView({
                          kind: "floor-create",
                          lotId: currentLot.id,
                        })
                      }
                    >
                      <Plus size={14} /> Thêm tầng
                    </Button>
                  )}
                </div>
              </div>

              {lotFloors.length ? (
                <div className="infra-table-box table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>STT</th>
                        <th>Mã tầng</th>
                        <th>Tên tầng</th>
                        <th>Kiểu bãi xe</th>
                        <th>Trạng thái</th>
                        <th className="infra-table-num">Thứ tự vào</th>
                        <th>Bản đồ</th>
                        <th>Ngày tạo</th>
                        <th>Cập nhật cuối</th>
                        <th className="infra-table-num">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lotFloors.map((floor, idx) => (
                        <tr key={floor.id}>
                          <td>{idx + 1}</td>
                          <td>{floor.code}</td>
                          <td>
                            <Button
                              variant="link"
                              className="infra-link-btn"
                              onClick={() =>
                                navigateView({
                                  kind: "floor-edit",
                                  lotId: currentLot.id,
                                  floorId: floor.id,
                                })
                              }
                            >
                              {floor.name}
                            </Button>
                          </td>
                          <td>
                            <div className="infra-chip-group">
                              {floor.parkingTypes.map((type) => (
                                <span className="infra-type-tag" key={type}>
                                  {parkingFloorTypeLabels[type]}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <Badge tone={floor.active ? "green" : "neutral"}>
                              {floor.active ? "Hoạt động" : "Không hoạt động"}
                            </Badge>
                          </td>
                          <td className="infra-table-num">
                            {floor.orderInSite ?? "—"}
                          </td>
                          <td>
                            {floor.mapDataUrl ? (
                              <Button
                                variant="link"
                                className="infra-link-btn"
                                onClick={() => setMapPreviewFloor(floor)}
                              >
                                {floor.mapFileName || "Xem bản đồ"}
                              </Button>
                            ) : (
                              <span className="muted">Chưa có bản đồ</span>
                            )}
                          </td>
                          <td>{formatInfraDateTime(floor.createdAt)}</td>
                          <td>{formatInfraDateTime(floor.updatedAt)}</td>
                          <td>
                            <div className="op-row-actions">
                              {canEdit && (
                                <Button
                                  variant="ghost"
                                  title="Sửa tầng"
                                  aria-label={`Sửa tầng ${floor.name}`}
                                  onClick={() =>
                                    navigateView({
                                      kind: "floor-edit",
                                      lotId: currentLot.id,
                                      floorId: floor.id,
                                    })
                                  }
                                >
                                  <Pencil size={14} />
                                </Button>
                              )}
                              {canDelete && (
                                <Button
                                  variant="ghost"
                                  title="Xoá tầng"
                                  aria-label={`Xoá tầng ${floor.name}`}
                                  onClick={() => setDeleteFloorTarget(floor)}
                                >
                                  <Trash2 size={14} />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="parking-empty">
                  <span>
                    {floorSearch
                      ? "Không tìm thấy tầng phù hợp"
                      : "Bãi chưa có tầng nào"}
                  </span>
                  {floorSearch && (
                    <Button onClick={() => setFloorSearch("")}>
                      Xóa từ khóa
                    </Button>
                  )}
                </div>
              )}
            </section>

            {/* 5. Máy chủ tại biên (Edge) */}
            <section className="infra-sub-section">
              <div className="infra-sub-header">
                <div className="infra-sub-title">
                  <span className="infra-sub-icon">
                    <Server size={15} />
                  </span>
                  <div>
                    <Heading>Máy chủ tại biên</Heading>
                    <p>
                      Mỗi bãi có một máy chủ tại biên chính và các máy chủ phụ
                      gánh thay khi máy chủ chính gián đoạn.
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <div className="infra-sub-actions">
                    <Button
                      disabled={!assignment || assignment.status === "INACTIVE"}
                      title={
                        !assignment
                          ? "Bãi chưa được gán máy chủ tại biên"
                          : assignment.status === "INACTIVE"
                            ? "Đang tạm ngừng đồng bộ nên không có dữ liệu để gửi"
                            : undefined
                      }
                      onClick={() => setEdgeConfirm("resync")}
                    >
                      <RefreshCw size={14} /> Đồng bộ lại dữ liệu
                    </Button>
                    <Button
                      disabled={!assignment}
                      title={
                        !assignment
                          ? "Bãi chưa được gán máy chủ tại biên"
                          : undefined
                      }
                      onClick={() => setEdgeConfirm("unassign")}
                    >
                      <Link2Off size={14} /> Bỏ gán máy chủ tại biên
                    </Button>
                    <Button
                      onClick={() => {
                        setEdgeFormPrimary(assignment?.primaryEdgeId ?? "")
                        setEdgeFormStatus(assignment?.status ?? "ACTIVE")
                        setEdgeFormError("")
                        setEdgeModalOpen(true)
                      }}
                    >
                      <Pencil size={14} />
                      {assignment
                        ? "Sửa máy chủ tại biên"
                        : "Gán máy chủ tại biên"}
                    </Button>
                  </div>
                )}
              </div>

              {assignment && primaryEdge ? (
                <>
                  <dl className="infra-edge-meta">
                    <div>
                      <dt>Đồng bộ</dt>
                      <dd>
                        <Badge
                          tone={
                            assignment.status === "ACTIVE" ? "green" : "amber"
                          }
                        >
                          {assignment.status === "ACTIVE"
                            ? "Đang bật"
                            : "Tạm ngừng"}
                        </Badge>
                      </dd>
                    </div>
                    <div>
                      <dt>Phiên bản cấu hình</dt>
                      <dd>v{assignment.configVersion}</dd>
                    </div>
                    <div>
                      <dt>Cập nhật lần cuối</dt>
                      <dd>{formatInfraDateTime(assignment.updatedAt)}</dd>
                    </div>
                  </dl>
                  <div className="infra-edge-list">
                    {[
                      { edge: primaryEdge, role: "Máy chủ tại biên chính" },
                      ...standbyEdges.map((edge) => ({
                        edge,
                        role: "Máy chủ tại biên phụ",
                      })),
                    ].map(({ edge, role }) => (
                      <div className="infra-edge-card" key={edge.id}>
                        <div className="infra-edge-info">
                          <div className="infra-edge-heading">
                            <strong>{edge.name}</strong>
                            <Badge
                              tone={
                                role.includes("chính") ? "blue" : "neutral"
                              }
                            >
                              {role}
                            </Badge>
                            <span className="muted">Site: {edge.siteId}</span>
                          </div>
                          <span className="infra-edge-urls">
                            Center → Edge: {edge.pushBaseUrl} · LAN:{" "}
                            {edge.lanBaseUrl}
                          </span>
                        </div>
                        <div className="infra-edge-health">
                          {edge.health ? (
                            <Badge
                              tone={edge.health.reachable ? "green" : "red"}
                            >
                              {edge.health.reachable
                                ? `Hoạt động · ${edge.health.latencyMs} ms`
                                : "Không kết nối được"}
                            </Badge>
                          ) : (
                            <Badge tone="neutral">Chưa kiểm tra</Badge>
                          )}
                          <Button
                            onClick={() => {
                              const next = testEdgeConnection(state, edge.id)
                              onChange(next)
                              const tested = next.edges.find(
                                (item) => item.id === edge.id,
                              )
                              notify(
                                tested?.health?.reachable
                                  ? `Kết nối thành công tới ${edge.name} (${tested.health.latencyMs} ms).`
                                  : `Không thể kết nối tới ${edge.name} (HTTP 503).`,
                              )
                            }}
                          >
                            <Wifi size={13} /> Kiểm tra kết nối
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="parking-empty">
                  Bãi chưa được gán máy chủ tại biên, dữ liệu của bãi chưa được
                  đồng bộ xuống máy chủ nào.
                </div>
              )}
            </section>
          </div>
        )}

        {/* Declaration Cancel Modal */}
        {isEdit && currentLot && declarationsEnabled && parkingModel && (
          <LotDeclarationCancelModal
            lotLabel={`${currentLot.name} · ${estates.find((e) => e.id === currentLot.estateId)?.short ?? estateNameOf(currentLot.estateId)}`}
            estateId={currentLot.estateId}
            actor={parkingModel.actor}
            cancelTarget={cancelDeclTarget}
            onChangeCancel={setCancelDeclTarget}
            save={parkingModel.save}
            notify={notify}
          />
        )}

        {/* QR Modal */}
        {qrLot && (
          <Overlay
            title="Mã QR thanh toán trước"
            subtitle="Quét mã để truy cập Web Portal thanh toán"
            onClose={() => setQrLot(null)}
            footer={
              <>
                <Button onClick={() => setQrLot(null)}>Đóng</Button>
                <Button
                  variant="primary"
                  disabled={qrDownloading}
                  onClick={() => {
                    const svg = qrContainerRef.current?.querySelector("svg")
                    if (!svg) return
                    setQrDownloading(true)
                    void downloadQrSvgAsPng(
                      svg,
                      `QR_${qrLot.code.replace(/[^A-Za-z0-9_-]/g, "_")}.png`,
                    )
                      .then(() =>
                        notify(`Đã tải xuống ảnh mã QR của bãi ${qrLot.name}.`),
                      )
                      .catch(() =>
                        notify(
                          "Không thể tải ảnh mã QR, vui lòng thử lại.",
                        ),
                      )
                      .finally(() => setQrDownloading(false))
                  }}
                >
                  <Download size={14} /> Tải xuống ảnh QR
                </Button>
              </>
            }
          >
            <div className="infra-qr-wrap">
              <div className="infra-qr-box" ref={qrContainerRef}>
                <QRCode
                  value={`${INFRA_WEB_PORTAL_URL}?lot=${encodeURIComponent(qrLot.code)}`}
                  size={208}
                  level="M"
                />
              </div>
              <dl className="infra-qr-meta">
                <div>
                  <dt>Bãi xe</dt>
                  <dd>
                    {qrLot.name} ({qrLot.code})
                  </dd>
                </div>
                <div>
                  <dt>URL đích</dt>
                  <dd>
                    <a
                      href={`${INFRA_WEB_PORTAL_URL}?lot=${encodeURIComponent(qrLot.code)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {INFRA_WEB_PORTAL_URL}?lot={qrLot.code}
                    </a>
                  </dd>
                </div>
              </dl>
            </div>
          </Overlay>
        )}

        {/* Map Preview Modal */}
        {mapPreviewFloor && currentLot && (
          <Overlay
            wide
            title={`Bản đồ tầng ${mapPreviewFloor.name}`}
            subtitle={`${currentLot.name} (${currentLot.code})`}
            onClose={() => setMapPreviewFloor(null)}
            footer={
              <>
                <a
                  className="button"
                  href={`${INFRA_VEHICLE_LOCATOR_URL}?lot=${encodeURIComponent(currentLot.id)}&floor=${encodeURIComponent(mapPreviewFloor.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={14} /> Xem bản đồ thực tế
                </a>
                <Button
                  variant="primary"
                  onClick={() => setMapPreviewFloor(null)}
                >
                  Đóng
                </Button>
              </>
            }
          >
            <div className="infra-map-preview-frame">
              {mapPreviewFloor.mapDataUrl ? (
                <img
                  src={mapPreviewFloor.mapDataUrl}
                  alt={`Bản đồ tầng ${mapPreviewFloor.name}`}
                />
              ) : (
                <span className="muted">Chưa có ảnh bản đồ</span>
              )}
              <span className="muted">
                Tệp: {mapPreviewFloor.mapFileName || "Bản đồ tầng"}
              </span>
            </div>
          </Overlay>
        )}

        {/* Edge Assign/Change Modal */}
        {edgeModalOpen && currentLot && (
          <Overlay
            title={
              assignment
                ? `Sửa máy chủ tại biên của ${currentLot.name}`
                : `Gán máy chủ tại biên cho ${currentLot.name}`
            }
            subtitle="Mỗi bãi có một máy chủ tại biên chính, và các máy chủ phụ gánh thay khi máy chủ chính hỏng."
            onClose={() => setEdgeModalOpen(false)}
            footer={
              <>
                <Button onClick={() => setEdgeModalOpen(false)}>Hủy</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    if (!edgeFormPrimary) {
                      setEdgeFormError("Chọn máy chủ tại biên chính.")
                      return
                    }
                    try {
                      const next = assignParkingLotEdge(
                        state,
                        currentLot.id,
                        edgeFormPrimary,
                        edgeFormStatus,
                        actor,
                      )
                      onChange(next)
                      const chosen = next.edges.find(
                        (e) => e.id === edgeFormPrimary,
                      )
                      notify(
                        assignment
                          ? `Đã lưu máy chủ tại biên của bãi ${currentLot.name}.`
                          : `Đã gán máy chủ tại biên ${chosen?.name ?? ""} cho bãi ${currentLot.name}.`,
                      )
                      setEdgeModalOpen(false)
                    } catch (err) {
                      setEdgeFormError(
                        err instanceof Error
                          ? err.message
                          : "Thông tin gán máy chủ không hợp lệ.",
                      )
                    }
                  }}
                >
                  Lưu
                </Button>
              </>
            }
          >
            <div className="infra-modal-fields">
              <Field
                label="Máy chủ tại biên chính"
                required
                error={edgeFormError || undefined}
              >
                <Select
                  value={edgeFormPrimary}
                  options={[
                    { value: "", label: "Chọn máy chủ tại biên" },
                    ...state.edges.map((edge) => ({
                      value: edge.id,
                      label: `${edge.name} (${edge.siteId})`,
                    })),
                  ]}
                  onChange={(e) => {
                    setEdgeFormPrimary(e.target.value)
                    setEdgeFormError("")
                  }}
                />
              </Field>
              {assignment &&
                edgeFormPrimary &&
                edgeFormPrimary !== assignment.primaryEdgeId && (
                  <div className="infra-edge-warning">
                    Đổi máy chủ tại biên chính từ{" "}
                    <strong>{primaryEdge?.name}</strong> sang{" "}
                    <strong>
                      {
                        state.edges.find((e) => e.id === edgeFormPrimary)
                          ?.name
                      }
                    </strong>
                    : các xe đang trong bãi ở máy chủ cũ sẽ không chuyển sang
                    máy chủ mới. Nên đổi lúc bãi vắng.
                  </div>
                )}
              <div className="infra-switch-field">
                <span className="field-label">Đồng bộ</span>
                <div className="infra-switch-row">
                  <Label className="switch-label">
                    <input
                      type="checkbox"
                      checked={edgeFormStatus === "ACTIVE"}
                      onChange={(e) =>
                        setEdgeFormStatus(
                          e.target.checked ? "ACTIVE" : "INACTIVE",
                        )
                      }
                    />
                    <span className="switch-track" />
                    <span>
                      {edgeFormStatus === "ACTIVE"
                        ? "Đang bật đồng bộ dữ liệu xuống Edge"
                        : "Tạm ngừng đồng bộ mà không bỏ gán"}
                    </span>
                  </Label>
                </div>
              </div>
            </div>
          </Overlay>
        )}

        {/* Edge Unassign / Resync Confirm */}
        {edgeConfirm && currentLot && primaryEdge && (
          <Overlay
            title={
              edgeConfirm === "unassign"
                ? "Bỏ gán máy chủ tại biên?"
                : "Đồng bộ lại dữ liệu bãi?"
            }
            onClose={() => setEdgeConfirm(null)}
            footer={
              <>
                <Button onClick={() => setEdgeConfirm(null)}>Hủy</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    try {
                      const next =
                        edgeConfirm === "unassign"
                          ? unassignParkingLotEdge(state, currentLot.id, actor)
                          : resyncParkingLotEdge(state, currentLot.id, actor)
                      onChange(next)
                      notify(
                        edgeConfirm === "unassign"
                          ? `Đã bỏ gán máy chủ tại biên của bãi ${currentLot.name}.`
                          : `Đã yêu cầu đồng bộ lại dữ liệu bãi ${currentLot.name}.`,
                      )
                    } catch (err) {
                      notify(
                        `Không thể thực hiện: ${err instanceof Error ? err.message : "Vui lòng thử lại."}`,
                      )
                    } finally {
                      setEdgeConfirm(null)
                    }
                  }}
                >
                  {edgeConfirm === "unassign" ? "Bỏ gán" : "Đồng bộ lại"}
                </Button>
              </>
            }
          >
            <p className="muted">
              {edgeConfirm === "unassign"
                ? `Bãi ${currentLot.name} sẽ không còn đồng bộ xuống máy chủ tại biên ${primaryEdge.name}, Center cũng không gọi tới máy chủ tại biên của bãi này nữa.`
                : `Toàn bộ dữ liệu của bãi ${currentLot.name} sẽ được gửi lại xuống máy chủ tại biên ${primaryEdge.name} và các máy chủ phụ.`}
            </p>
          </Overlay>
        )}

        {/* Audit History Drawer */}
        {historyOpen && currentLot && (
          <Overlay
            drawer
            title="Lịch sử thay đổi"
            subtitle={currentLot.name}
            onClose={() => setHistoryOpen(false)}
            footer={
              <Button onClick={() => setHistoryOpen(false)}>Đóng</Button>
            }
          >
            {totalHistoryCount ? (
              <>
                {lotAudits.map((entry) => (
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
                ))}
                {lotDeclAudits.map((entry) => (
                  <div className="parking-history-entry" key={entry.id}>
                    <strong>{entry.action}</strong>
                    <span>
                      {entry.actor} · {date(entry.at.slice(0, 10))}{" "}
                      {entry.at.slice(11, 16)}
                    </span>
                    {entry.before && (
                      <div>
                        <span className="muted">Trước:</span>{" "}
                        {declarationHistorySummary(entry.before)}
                      </div>
                    )}
                    {entry.after && (
                      <div>
                        <span className="muted">Sau:</span>{" "}
                        <strong>{declarationHistorySummary(entry.after)}</strong>
                      </div>
                    )}
                  </div>
                ))}
              </>
            ) : (
              <div className="parking-empty">Chưa có lịch sử thay đổi</div>
            )}
          </Overlay>
        )}

        {/* Delete Lot Confirm */}
        {deleteLotTarget && (
          <Overlay
            title="Xoá bãi xe"
            onClose={() => setDeleteLotTarget(null)}
            footer={
              <>
                <Button onClick={() => setDeleteLotTarget(null)}>Hủy</Button>
                <Button variant="primary" onClick={handleConfirmDeleteLot}>
                  Xoá
                </Button>
              </>
            }
          >
            <p className="muted">
              Bạn có chắc chắn muốn xoá vĩnh viễn bãi xe{" "}
              <strong>
                {deleteLotTarget.name} ({deleteLotTarget.code})
              </strong>{" "}
              không? Chỉ xoá được bãi chưa có cấu hình (làn, tầng, gói dịch
              vụ…).
            </p>
          </Overlay>
        )}

        {/* Delete Floor Confirm */}
        {deleteFloorTarget && (
          <Overlay
            title={`Xoá tầng ${deleteFloorTarget.name}?`}
            onClose={() => setDeleteFloorTarget(null)}
            footer={
              <>
                <Button onClick={() => setDeleteFloorTarget(null)}>Hủy</Button>
                <Button variant="primary" onClick={handleConfirmDeleteFloor}>
                  Xoá tầng
                </Button>
              </>
            }
          >
            <p className="muted">
              Tầng <strong>{deleteFloorTarget.name}</strong> bị xoá và không thể
              hoàn tác.
            </p>
          </Overlay>
        )}

        {/* Delete Gate Confirm */}
        {deleteGateTarget && (
          <Overlay
            title={`Xoá cổng ${deleteGateTarget.name}?`}
            onClose={() => setDeleteGateTarget(null)}
            footer={
              <>
                <Button onClick={() => setDeleteGateTarget(null)}>Hủy</Button>
                <Button variant="primary" onClick={handleConfirmDeleteGate}>
                  Xoá cổng
                </Button>
              </>
            }
          >
            <p className="muted">
              Cổng <strong>{deleteGateTarget.code}</strong> sẽ bị xoá khỏi bãi
              xe. Chỉ xoá được cổng khi không còn làn xe nào đang gắn với cổng
              này.
            </p>
          </Overlay>
        )}

        {/* Unsaved Changes Confirm */}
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
  function renderLotCell(lot: ParkingLotRecord, key: string): ReactNode {
    switch (key) {
      case "code":
        return <span className="op-code">{lot.code}</span>
      case "name":
        return (
          <Button
            variant="link"
            className="infra-link-btn"
            onClick={() => navigateView({ kind: "edit", lotId: lot.id })}
          >
            {lot.name}
          </Button>
        )
      case "estate":
        return estateNameOf(lot.estateId)
      case "area":
        return areaByAreaId(state, lot.areaId)?.areaName ?? lot.areaId ?? "—"
      case "block":
        return (
          blockByKey(state, lot.areaId, lot.blockCode)?.blockName ??
          lot.blockCode ??
          "—"
        )
      case "floor":
        return (
          floorByFloorId(state, lot.floorId)?.floorName ?? lot.floorId ?? "—"
        )
      case "location":
        return lot.latitude !== undefined && lot.longitude !== undefined ? (
          <a
            className="infra-external-link"
            href={`https://www.google.com/maps?q=${lot.latitude},${lot.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {lot.latitude}, {lot.longitude}
          </a>
        ) : (
          "—"
        )
      case "totalSlots":
        return fmt(
          effectiveLotTotals(
            parkingModel?.settings,
            lot.id,
            lot.totalSlots,
            lot.totalOtherSlots,
          ).car,
        )
      case "totalOtherSlots":
        return fmt(
          effectiveLotTotals(
            parkingModel?.settings,
            lot.id,
            lot.totalSlots,
            lot.totalOtherSlots,
          ).other,
        )
      case "gates":
        return fmt(gatesOfLot(state, lot.id).length)
      case "shifts": {
        if (!parkingModel?.settings) return "—"
        const active = lotShiftSummary(parkingModel.settings, lot.id)
        if (!active || !active.shifts.length) {
          return <Badge tone="amber">Chưa khai báo</Badge>
        }
        const detail = active.shifts
          .map((s) => `${s.name} ${s.from}–${s.to}`)
          .join(" · ")
        return (
          <div
            className="infra-shift-cell"
            title={`Giờ khai thác ${active.from}–${active.to} | ${detail}`}
          >
            <strong>{active.shifts.length} ca</strong>
            <span className="muted">
              {active.shifts
                .map((s) => `${shortShiftTime(s.from)}–${shortShiftTime(s.to)}`)
                .join(" · ")}
            </span>
          </div>
        )
      }
      case "threshold": {
        if (!parkingModel?.settings) return "—"
        const summary = lotThresholdSummary(parkingModel.settings, lot.id)
        return (
          <span>
            <strong>{fmt(summary.hours)} giờ</strong>
            {!summary.custom && <span className="muted"> (mặc định)</span>}
          </span>
        )
      }
      case "state":
        return (
          <Badge tone={lot.state === "ACTIVE" ? "green" : "neutral"}>
            {parkingLotStateLabels[lot.state]}
          </Badge>
        )
      case "createdAt":
        return formatInfraDateTime(lot.createdAt)
      case "updatedAt":
        return formatInfraDateTime(lot.updatedAt)
      default:
        return "—"
    }
  }

  const sortableHeaders: Partial<Record<string, SortField>> = {
    code: "code",
    name: "name",
    totalSlots: "totalSlots",
    totalOtherSlots: "totalOtherSlots",
    state: "state",
    createdAt: "createdAt",
    updatedAt: "updatedAt",
  }

  return (
    <div className="infra-module">
      <div className="breadcrumbs">
        <span>Cấu hình</span>
        <ChevronRight size={12} />
        <span className="current-crumb">Bãi xe</span>
      </div>
      <div className="page-heading">
        <div>
          <Heading level={1}>Bãi xe</Heading>
          <p className="page-description">{LOT_PAGE_DESCRIPTION}</p>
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
              placeholder="Tìm kiếm mã, tên bãi xe"
              ariaLabel="Tìm kiếm bãi xe"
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
                      })
                    }
                  />
                </Field>
                <VPChipSingleSelect
                  label="Trạng thái"
                  value={draftFilters.state}
                  options={PARKING_LOT_STATES.map((s) => ({
                    value: s,
                    label: parkingLotStateLabels[s],
                  }))}
                  onChange={(stateValue) =>
                    setDraftFilters({ ...draftFilters, state: stateValue })
                  }
                />
                <Field label="Khu đô thị">
                  <Select
                    value={draftFilters.areaId}
                    options={[
                      { value: "", label: "Tất cả" },
                      ...state.areas.map((a) => ({
                        value: a.areaId,
                        label: `${a.areaName} (${a.areaId})`,
                      })),
                    ]}
                    onChange={(e) =>
                      setDraftFilters({
                        ...draftFilters,
                        areaId: e.target.value,
                        blockCode: "",
                        floorId: "",
                      })
                    }
                  />
                </Field>
                <Field label="Phân khu/Toà">
                  <Select
                    value={draftFilters.blockCode}
                    disabled={!draftFilters.areaId}
                    options={[
                      {
                        value: "",
                        label: draftFilters.areaId
                          ? "Tất cả"
                          : "Chọn khu đô thị trước",
                      },
                      ...draftFilterBlocks.map((b) => ({
                        value: b.blockCode,
                        label: `${b.blockName} (${b.blockCode})`,
                      })),
                    ]}
                    onChange={(e) =>
                      setDraftFilters({
                        ...draftFilters,
                        blockCode: e.target.value,
                        floorId: "",
                      })
                    }
                  />
                </Field>
                <Field label="Tầng/Đường">
                  <Select
                    value={draftFilters.floorId}
                    disabled={!draftFilters.blockCode}
                    options={[
                      {
                        value: "",
                        label: draftFilters.blockCode
                          ? "Tất cả"
                          : "Chọn phân khu/toà trước",
                      },
                      ...draftFilterFloors.map((f) => ({
                        value: f.floorId,
                        label: f.floorName,
                      })),
                    ]}
                    onChange={(e) =>
                      setDraftFilters({
                        ...draftFilters,
                        floorId: e.target.value,
                      })
                    }
                  />
                </Field>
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
          onRemove={(key) => removeFilterChip(key as keyof LotFilters)}
          onClearAll={clearFilters}
        />

        <div className="table-scroll">
          <table className="data-table op-table parking-table">
            <thead>
              <tr>
                <th>STT</th>
                {shownColumns.map((key) => {
                  const sortField = sortableHeaders[key]
                  const isNumeric =
                    key === "totalSlots" ||
                    key === "totalOtherSlots" ||
                    key === "gates"
                  return (
                    <th
                      key={key}
                      className={isNumeric ? "parking-number" : undefined}
                      aria-sort={
                        sortField && sort.field === sortField
                          ? sort.dir === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      {sortField
                        ? renderSortButton(sortField, lotColumns[key])
                        : lotColumns[key]}
                    </th>
                  )
                })}
                <th className="parking-number">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((lot, idx) => (
                <tr key={lot.id}>
                  <td>{(safePage - 1) * pageSize + idx + 1}</td>
                  {shownColumns.map((key) => (
                    <td
                      key={key}
                      className={
                        key === "totalSlots" ||
                        key === "totalOtherSlots" ||
                        key === "gates"
                          ? "parking-number"
                          : undefined
                      }
                    >
                      {renderLotCell(lot, key)}
                    </td>
                  ))}
                  <td>
                    <div className="op-row-actions">
                      <Button
                        variant="ghost"
                        title={canEdit ? "Chỉnh sửa" : "Xem chi tiết"}
                        aria-label={`Chỉnh sửa bãi xe ${lot.name}`}
                        onClick={() =>
                          navigateView({ kind: "edit", lotId: lot.id })
                        }
                      >
                        <Pencil size={14} />
                      </Button>
                      {canDelete && (
                        <Button
                          variant="ghost"
                          title="Xoá bãi xe"
                          aria-label={`Xoá bãi xe ${lot.name}`}
                          onClick={() => setDeleteLotTarget(lot)}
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
                          ? "Không tìm thấy bãi xe phù hợp"
                          : "Chưa có bãi xe nào"}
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
            {filteredLots.length
              ? `${(safePage - 1) * pageSize + 1}–${Math.min(safePage * pageSize, filteredLots.length)} trên ${fmt(filteredLots.length)} bãi xe`
              : "0 bãi xe"}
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
          columns={lotColumns}
          selected={shownColumns}
          defaults={defaultLotColumns}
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

      {deleteLotTarget && (
        <Overlay
          title="Xoá bãi xe"
          onClose={() => setDeleteLotTarget(null)}
          footer={
            <>
              <Button onClick={() => setDeleteLotTarget(null)}>Hủy</Button>
              <Button variant="primary" onClick={handleConfirmDeleteLot}>
                Xoá
              </Button>
            </>
          }
        >
          <p className="muted">
            Bạn có chắc chắn muốn xoá vĩnh viễn bãi xe{" "}
            <strong>
              {deleteLotTarget.name} ({deleteLotTarget.code})
            </strong>{" "}
            không? Chỉ xoá được bãi chưa có cấu hình (làn, tầng, gói dịch vụ…).
          </p>
        </Overlay>
      )}
    </div>
  )
}
