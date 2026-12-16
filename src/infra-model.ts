import { estates } from "./data"
import type { ParkingAccess } from "./parking-model"
import { parkingRoles } from "./parking-model"

export const infraMenus = [
  { id: "infra-parking-lots", group: "Cấu hình", title: "Bãi xe" },
  { id: "infra-lanes", group: "Cấu hình", title: "Làn xe" },
  { id: "infra-locations", group: "Quản lý khu vực", title: "Quản lý khu vực" },
] as const

export type InfraScreen = (typeof infraMenus)[number]["id"]

export const isInfraScreen = (value: string | null): value is InfraScreen =>
  infraMenus.some((menu) => menu.id === value)

// ── Shared helpers & enums ──

export const INFRA_WEB_PORTAL_URL = "https://portal.vparking.vn/prepayment"
export const INFRA_VEHICLE_LOCATOR_URL = "https://locator.vparking.vn/map"

export const PARKING_LOT_STATES = ["ACTIVE", "INACTIVE"] as const
export type ParkingLotState = (typeof PARKING_LOT_STATES)[number]
export const parkingLotStateLabels: Record<ParkingLotState, string> = {
  ACTIVE: "Hoạt động",
  INACTIVE: "Không hoạt động",
}

export const PARKING_FLOOR_TYPES = ["CAR", "MOTORBIKE", "BICYCLE"] as const
export type ParkingFloorType = (typeof PARKING_FLOOR_TYPES)[number]
export const parkingFloorTypeLabels: Record<ParkingFloorType, string> = {
  CAR: "Ô tô",
  MOTORBIKE: "Xe máy",
  BICYCLE: "Xe đạp",
}

export const PARKING_GATE_STATUSES = ["ACTIVE", "LIMITED", "INACTIVE"] as const
export type ParkingGateStatus = (typeof PARKING_GATE_STATUSES)[number]
export const parkingGateStatusLabels: Record<ParkingGateStatus, string> = {
  ACTIVE: "Đang hoạt động",
  LIMITED: "Hạn chế",
  INACTIVE: "Ngừng hoạt động",
}

export const LANE_DIRECTIONS = ["IN", "OUT", "IN_OUT"] as const
export type LaneDirection = (typeof LANE_DIRECTIONS)[number]
export const laneDirectionLabels: Record<LaneDirection, string> = {
  IN: "Vào",
  OUT: "Ra",
  IN_OUT: "Vào/Ra",
}

export const LANE_OPEN_MODES = ["AUTO", "MANUAL"] as const
export type LaneOpenMode = (typeof LANE_OPEN_MODES)[number]
export const laneOpenModeLabels: Record<LaneOpenMode, string> = {
  AUTO: "Tự động",
  MANUAL: "Thủ công",
}

export const LANE_STATUSES = ["ACTIVE", "INACTIVE"] as const
export type LaneStatus = (typeof LANE_STATUSES)[number]
export const laneStatusLabels: Record<LaneStatus, string> = {
  ACTIVE: "Hoạt động",
  INACTIVE: "Không hoạt động",
}

export const LANE_VEHICLE_TYPES = [
  "CAR",
  "ELECTRIC_CAR",
  "MOTORBIKE",
  "ELECTRIC_MOTORBIKE",
  "BICYCLE",
  "ELECTRIC_BICYCLE",
  "MIXED",
  "NO_PLATE",
  "OTHER",
] as const
export type LaneVehicleType = (typeof LANE_VEHICLE_TYPES)[number]
export const laneVehicleTypeLabels: Record<LaneVehicleType, string> = {
  CAR: "Ô tô",
  ELECTRIC_CAR: "Ô tô điện",
  MOTORBIKE: "Xe máy",
  ELECTRIC_MOTORBIKE: "Xe máy điện",
  BICYCLE: "Xe đạp",
  ELECTRIC_BICYCLE: "Xe đạp điện",
  MIXED: "Hỗn hợp",
  NO_PLATE: "Không biển số",
  OTHER: "Khác",
}

export const LOCATION_DATA_SOURCES = ["COMS", "SYSTEM"] as const
export type LocationDataSource = (typeof LOCATION_DATA_SOURCES)[number]
export const locationDataSourceLabels: Record<LocationDataSource, string> = {
  COMS: "Đồng bộ COMS",
  SYSTEM: "Hệ thống",
}

export const LOCATION_BLOCK_TYPES = [
  "HIGH_RISE_BUILDING",
  "LOW_RISE_BUILDING",
] as const
export type LocationBlockType = (typeof LOCATION_BLOCK_TYPES)[number]
export const locationBlockTypeLabels: Record<LocationBlockType, string> = {
  HIGH_RISE_BUILDING: "Cao tầng",
  LOW_RISE_BUILDING: "Thấp tầng",
}

export const INFRA_FIELD_LIMITS = {
  name: 255,
  code: 64,
  ip: 64,
  description: 500,
  slots: 999_999,
  coordinate: 20,
  order: 999,
  locationKeyword: 64,
  sapField: 100,
  mapMaxBytes: 5 * 1024 * 1024,
} as const

export const PARKING_LOT_SAP_FIELDS = [
  {
    key: "sapProfitCenter",
    label: "Profit Center",
    labelEn: "Profit Center",
    placeholder: "VD: 421020",
  },
  {
    key: "sapContractNumber",
    label: "Số hợp đồng",
    labelEn: "Contract Number",
    placeholder: "VD: 0000300000092",
  },
  {
    key: "sapBusinessPlace",
    label: "Chi nhánh",
    labelEn: "Business Place",
    placeholder: "VD: B000",
  },
  {
    key: "sapReference",
    label: "Số hóa đơn",
    labelEn: "Reference",
    placeholder: "VD: INV-2026-001",
  },
  {
    key: "sapPostingKey",
    label: "Posting Key",
    labelEn: "Posting Key",
    placeholder: "VD: 01",
  },
  {
    key: "sapAccount",
    label: "Tài khoản / Mã đối tượng",
    labelEn: "Account",
    placeholder: "VD: 300001749",
  },
  {
    key: "sapAlternativeReconAccount",
    label: "Tài khoản thay thế",
    labelEn: "Alternative Reconciliatn A/C",
    placeholder: "VD: 1310900000",
  },
] as const

export type ParkingLotSapFieldKey =
  (typeof PARKING_LOT_SAP_FIELDS)[number]["key"]

// ── Domain Records ──

export interface LocationArea {
  id: string
  areaId: string
  areaName: string
  plantId: string
  dataSource: LocationDataSource
  lastSyncedAt?: string
}

export interface LocationBlock {
  id: string
  blockId?: string
  blockCode: string
  blockName: string
  areaId: string
  plantId: string
  blockType: LocationBlockType
  dataSource: LocationDataSource
}

export interface LocationFloor {
  id: string
  floorId: string
  floorCode: string
  floorName: string
  areaId: string
  blockCode: string
  description: string
  dataSource: LocationDataSource
}

export interface LocationUnit {
  id: string
  unitCode: string
  unitName: string
  areaId: string
  blockCode: string
  floorId: string
  blockType: LocationBlockType
  dataSource: LocationDataSource
  description: string
}

export interface ParkingLotRecord {
  id: string
  code: string
  name: string
  estateId: string
  state: ParkingLotState
  areaId?: string
  blockCode?: string
  floorId?: string
  totalSlots: number
  limitCarSlotEnabled: boolean
  totalOtherSlots: number
  limitOtherSlotEnabled: boolean
  latitude?: number
  longitude?: number
  description: string
  sapProfitCenter?: string
  sapContractNumber?: string
  sapBusinessPlace?: string
  sapReference?: string
  sapPostingKey?: string
  sapAccount?: string
  sapAlternativeReconAccount?: string
  createdAt: string
  updatedAt: string
  createdBy: string
  updatedBy: string
}

export interface ParkingFloorRecord {
  id: string
  parkingLotId: string
  code: string
  name: string
  parkingTypes: ParkingFloorType[]
  orderInSite?: number
  active: boolean
  description: string
  mapFileName?: string
  mapDataUrl?: string
  createdAt: string
  updatedAt: string
}

export interface ParkingGateRecord {
  id: string
  parkingLotId: string
  code: string
  name: string
  description: string
  createdAt: string
  updatedAt: string
}

export interface ParkingGateInput {
  id?: string
  parkingLotId: string
  code?: string
  name: string
  description: string
}

export type ParkingGateValidationErrors = Partial<
  Record<"code" | "name" | "description", string>
>

export interface CreateGateDraft {
  id: string
  code: string
  name: string
  description: string
}

export type CreateGateDraftErrors = Record<string, ParkingGateValidationErrors>

export interface EdgeNodeRecord {
  id: string
  name: string
  siteId: string
  clientId: string
  pushBaseUrl: string
  lanBaseUrl: string
  standbyIds: string[]
  health?: {
    checkedAt: string
    reachable: boolean
    status: number
    latencyMs: number
    error?: string
  }
}

export interface ParkingLotEdgeAssignment {
  parkingLotId: string
  primaryEdgeId: string
  status: "ACTIVE" | "INACTIVE"
  configVersion: number
  updatedAt: string
}

export interface ParkingLotSlotGroup {
  totalSlots: number
  actualSlots: number
  huntSlots: number
  availableSlots: number
}

export interface ParkingLotAvailability {
  parkingLotId: string
  syncedAt: string
  car: ParkingLotSlotGroup
  other: ParkingLotSlotGroup
}

export interface LaneRecord {
  id: string
  code: string
  name: string
  parkingLotId: string
  gateId?: string
  direction: LaneDirection
  vehicleType?: LaneVehicleType
  openMode: LaneOpenMode
  status: LaneStatus
  ip: string
  hauntFace: boolean
  description: string
  createdAt: string
  updatedAt: string
}

export interface InfraAuditDiff {
  field: string
  before: string
  after: string
}

export interface InfraAuditEntry {
  id: string
  entityType: "parking-lot" | "lane"
  entityId: string
  at: string
  actor: string
  action: string
  subtitle: string
  changes: InfraAuditDiff[]
}

export interface InfraState {
  areas: LocationArea[]
  blocks: LocationBlock[]
  floors: LocationFloor[]
  units: LocationUnit[]
  parkingLots: ParkingLotRecord[]
  parkingFloors: ParkingFloorRecord[]
  parkingGates: ParkingGateRecord[]
  lanes: LaneRecord[]
  edges: EdgeNodeRecord[]
  edgeAssignments: ParkingLotEdgeAssignment[]
  availability: ParkingLotAvailability[]
  audits: InfraAuditEntry[]
}

// ── Text & Time Utilities ──

export function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim()
}

export function formatInfraDateTime(value?: string) {
  if (!value) return "—"
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function infraNowIso() {
  return new Date().toISOString()
}

export function infraActor(access: ParkingAccess) {
  return parkingRoles[access.role] ?? "Admin Local"
}

export function estateNameOf(estateId: string) {
  return estates.find((e) => e.id === estateId)?.name ?? estateId
}

export function estateShortOf(estateId: string) {
  return estates.find((e) => e.id === estateId)?.short ?? estateId
}

// ── Access Control (aligned with parkingAccess) ──

export function isInfraSystemAdmin(access: ParkingAccess) {
  return access.role === "admin" || access.role === "it"
}

export function canEditInfra(access: ParkingAccess) {
  return (
    access.role === "admin" ||
    access.role === "it" ||
    access.role === "manager" ||
    access.role === "operations"
  )
}

export function canDeleteInfra(access: ParkingAccess) {
  return (
    access.role === "admin" ||
    access.role === "it" ||
    access.role === "manager"
  )
}

export function canAccessEstate(access: ParkingAccess, estateId: string) {
  return !access.estate || access.estate === estateId
}

export function scopedParkingLots(
  state: InfraState,
  access: ParkingAccess,
): ParkingLotRecord[] {
  return state.parkingLots.filter((lot) => canAccessEstate(access, lot.estateId))
}

export function scopedLanes(
  state: InfraState,
  access: ParkingAccess,
): LaneRecord[] {
  const allowedLotIds = new Set(scopedParkingLots(state, access).map((lot) => lot.id))
  return state.lanes.filter((lane) => allowedLotIds.has(lane.parkingLotId))
}

// ── Seed Data (100% aligned with data.ts estates & parks) ──

function createSampleMapSvgDataUrl(title: string, subtitle: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="460" viewBox="0 0 840 460">
  <rect width="840" height="460" fill="#f8fafc"/>
  <rect x="24" y="24" width="792" height="412" rx="14" fill="#ffffff" stroke="#d5dde8" stroke-width="2"/>
  <text x="48" y="64" font-family="Inter,Arial,sans-serif" font-size="18" font-weight="700" fill="#23272f">${title}</text>
  <text x="48" y="88" font-family="Inter,Arial,sans-serif" font-size="12" fill="#6f7785">${subtitle}</text>
  <rect x="48" y="114" width="744" height="58" rx="8" fill="#eef4fc" stroke="#c8daf2"/>
  <text x="68" y="148" font-family="Inter,Arial,sans-serif" font-size="13" font-weight="600" fill="#325b91">Lối vào chính · Khu A (Ô tô A01 – A24)</text>
  <rect x="48" y="196" width="356" height="110" rx="8" fill="#f1f8f4" stroke="#cde7d9"/>
  <text x="68" y="234" font-family="Inter,Arial,sans-serif" font-size="13" font-weight="600" fill="#218568">Khu B · Thuê bao tháng</text>
  <text x="68" y="258" font-family="Inter,Arial,sans-serif" font-size="11" fill="#5e7a6d">B01 – B40 · Có cảm biến chỗ trống</text>
  <rect x="436" y="196" width="356" height="110" rx="8" fill="#fff8ec" stroke="#f0dfb8"/>
  <text x="456" y="234" font-family="Inter,Arial,sans-serif" font-size="13" font-weight="600" fill="#ba7b21">Khu C · Khách vãng lai &amp; Trạm sạc</text>
  <text x="456" y="258" font-family="Inter,Arial,sans-serif" font-size="11" fill="#8b6b37">C01 – C32 · Dẫn đường nội khu</text>
  <rect x="48" y="330" width="744" height="72" rx="8" fill="#fff0f3" stroke="#f3cbd4"/>
  <text x="68" y="370" font-family="Inter,Arial,sans-serif" font-size="13" font-weight="600" fill="#c72140">Lối ra · Cổng thanh toán tự động &amp; Làn thu phí</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function seedInfraState(): InfraState {
  const areas: LocationArea[] = [
    {
      id: "area-1",
      areaId: "AREA-OCP",
      areaName: "Vinhomes Ocean Park",
      plantId: "8101",
      dataSource: "COMS",
      lastSyncedAt: "2026-10-28T06:00:00+07:00",
    },
    {
      id: "area-2",
      areaId: "AREA-SMC",
      areaName: "Vinhomes Smart City",
      plantId: "8102",
      dataSource: "COMS",
      lastSyncedAt: "2026-10-28T06:05:00+07:00",
    },
    {
      id: "area-3",
      areaId: "AREA-TMC",
      areaName: "Vinhomes Times City",
      plantId: "8103",
      dataSource: "COMS",
      lastSyncedAt: "2026-10-27T23:30:00+07:00",
    },
    {
      id: "area-4",
      areaId: "AREA-SYS-01",
      areaName: "Khu đô thị Mở Rộng Phía Đông",
      plantId: "",
      dataSource: "SYSTEM",
    },
  ]

  const blocks: LocationBlock[] = [
    {
      id: "blk-1",
      blockId: "COMS-BLK-S101",
      blockCode: "S1.01",
      blockName: "Tòa S1.01",
      areaId: "AREA-OCP",
      plantId: "8101",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
    },
    {
      id: "blk-2",
      blockId: "COMS-BLK-S201",
      blockCode: "S2.01",
      blockName: "Tòa S2.01",
      areaId: "AREA-OCP",
      plantId: "8101",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
    },
    {
      id: "blk-3",
      blockId: "COMS-BLK-VMMOCP",
      blockCode: "VMM-OCP",
      blockName: "Vincom Mega Mall Ocean Park",
      areaId: "AREA-OCP",
      plantId: "8101",
      blockType: "LOW_RISE_BUILDING",
      dataSource: "COMS",
    },
    {
      id: "blk-4",
      blockId: "COMS-BLK-SA5",
      blockCode: "SA5",
      blockName: "Tòa SA5 (The Sakura)",
      areaId: "AREA-SMC",
      plantId: "8102",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
    },
    {
      id: "blk-5",
      blockId: "COMS-BLK-VMMSMC",
      blockCode: "VMM-SMC",
      blockName: "Vincom Mega Mall Smart City",
      areaId: "AREA-SMC",
      plantId: "8102",
      blockType: "LOW_RISE_BUILDING",
      dataSource: "COMS",
    },
    {
      id: "blk-6",
      blockId: "COMS-BLK-T1",
      blockCode: "T1",
      blockName: "Tòa T1",
      areaId: "AREA-TMC",
      plantId: "8103",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
    },
    {
      id: "blk-7",
      blockCode: "D01",
      blockName: "Phân khu Đông 01",
      areaId: "AREA-SYS-01",
      plantId: "",
      blockType: "LOW_RISE_BUILDING",
      dataSource: "SYSTEM",
    },
    {
      id: "blk-8",
      blockCode: "CT-02",
      blockName: "Tòa văn phòng CT-02",
      areaId: "AREA-OCP",
      plantId: "8101",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "SYSTEM",
    },
  ]

  const floors: LocationFloor[] = [
    {
      id: "fl-1",
      floorId: "FL-OCP-S101-B1",
      floorCode: "B1",
      floorName: "Hầm B1",
      areaId: "AREA-OCP",
      blockCode: "S1.01",
      description: "Tầng hầm đỗ xe tòa S1.01",
      dataSource: "COMS",
    },
    {
      id: "fl-2",
      floorId: "FL-OCP-S101-12",
      floorCode: "12",
      floorName: "Tầng 12",
      areaId: "AREA-OCP",
      blockCode: "S1.01",
      description: "Tầng căn hộ tiêu chuẩn",
      dataSource: "COMS",
    },
    {
      id: "fl-3",
      floorId: "FL-OCP-S201-B2",
      floorCode: "B2",
      floorName: "Hầm B2",
      areaId: "AREA-OCP",
      blockCode: "S2.01",
      description: "Tầng hầm B2 liên thông khu S2",
      dataSource: "COMS",
    },
    {
      id: "fl-4",
      floorId: "FL-OCP-S201-08",
      floorCode: "08",
      floorName: "Tầng 8",
      areaId: "AREA-OCP",
      blockCode: "S2.01",
      description: "Tầng căn hộ cư dân",
      dataSource: "COMS",
    },
    {
      id: "fl-5",
      floorId: "FL-OCP-VMM-B1",
      floorCode: "B1",
      floorName: "Hầm B1 TTTM",
      areaId: "AREA-OCP",
      blockCode: "VMM-OCP",
      description: "Hầm gửi xe trung tâm thương mại",
      dataSource: "COMS",
    },
    {
      id: "fl-6",
      floorId: "FL-OCP-VMM-L1",
      floorCode: "L1",
      floorName: "Tầng L1",
      areaId: "AREA-OCP",
      blockCode: "VMM-OCP",
      description: "Tầng gian hàng thương mại",
      dataSource: "COMS",
    },
    {
      id: "fl-7",
      floorId: "FL-SMC-SA5-15",
      floorCode: "15",
      floorName: "Tầng 15",
      areaId: "AREA-SMC",
      blockCode: "SA5",
      description: "Tầng căn hộ tòa SA5 (The Sakura)",
      dataSource: "COMS",
    },
    {
      id: "fl-8",
      floorId: "FL-SMC-VMM-B2",
      floorCode: "B2",
      floorName: "Hầm B2 TTTM",
      areaId: "AREA-SMC",
      blockCode: "VMM-SMC",
      description: "Hầm gửi xe VMM Smart City",
      dataSource: "COMS",
    },
    {
      id: "fl-9",
      floorId: "FL-TMC-T1-08",
      floorCode: "08",
      floorName: "Tầng 8",
      areaId: "AREA-TMC",
      blockCode: "T1",
      description: "Tầng căn hộ Times City T1",
      dataSource: "COMS",
    },
    {
      id: "fl-10",
      floorId: "FL-SYS-D01-01",
      floorCode: "D01-T1",
      floorName: "Đường nội khu 01",
      areaId: "AREA-SYS-01",
      blockCode: "D01",
      description: "Khu nhà phố tạo trực tiếp trên hệ thống",
      dataSource: "SYSTEM",
    },
    {
      id: "fl-11",
      floorId: "FL-OCP-CT02-05",
      floorCode: "05",
      floorName: "Tầng 5",
      areaId: "AREA-OCP",
      blockCode: "CT-02",
      description: "Sàn văn phòng tạo trên hệ thống",
      dataSource: "SYSTEM",
    },
  ]

  const units: LocationUnit[] = [
    {
      id: "unit-1",
      unitCode: "S1.01-1205",
      unitName: "Căn hộ S1.01-1205",
      areaId: "AREA-OCP",
      blockCode: "S1.01",
      floorId: "FL-OCP-S101-12",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
      description: "Căn hộ 2PN hướng Đông Nam",
    },
    {
      id: "unit-2",
      unitCode: "S1.01-0802",
      unitName: "Căn hộ S1.01-0802",
      areaId: "AREA-OCP",
      blockCode: "S1.01",
      floorId: "FL-OCP-S101-12",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
      description: "Căn hộ góc 3PN",
    },
    {
      id: "unit-3",
      unitCode: "S2.01-0806",
      unitName: "Căn hộ S2.01-0806",
      areaId: "AREA-OCP",
      blockCode: "S2.01",
      floorId: "FL-OCP-S201-08",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
      description: "Căn hộ cư dân đang sử dụng thuê bao tháng",
    },
    {
      id: "unit-4",
      unitCode: "VMM-L1-08",
      unitName: "Gian hàng L1-08",
      areaId: "AREA-OCP",
      blockCode: "VMM-OCP",
      floorId: "FL-OCP-VMM-L1",
      blockType: "LOW_RISE_BUILDING",
      dataSource: "COMS",
      description: "Gian hàng F&B tầng L1",
    },
    {
      id: "unit-5",
      unitCode: "SA5-1502",
      unitName: "Căn hộ SA5-1502",
      areaId: "AREA-SMC",
      blockCode: "SA5",
      floorId: "FL-SMC-SA5-15",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
      description: "Căn hộ cư dân Smart City",
    },
    {
      id: "unit-6",
      unitCode: "T1-0801",
      unitName: "Căn hộ T1-0801",
      areaId: "AREA-TMC",
      blockCode: "T1",
      floorId: "FL-TMC-T1-08",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "COMS",
      description: "Căn hộ Times City",
    },
    {
      id: "unit-7",
      unitCode: "D01-SH01",
      unitName: "Shophouse D01-01",
      areaId: "AREA-SYS-01",
      blockCode: "D01",
      floorId: "FL-SYS-D01-01",
      blockType: "LOW_RISE_BUILDING",
      dataSource: "SYSTEM",
      description: "Shophouse khai báo thủ công trên CMS",
    },
    {
      id: "unit-8",
      unitCode: "D01-SH02",
      unitName: "Shophouse D01-02",
      areaId: "AREA-SYS-01",
      blockCode: "D01",
      floorId: "FL-SYS-D01-01",
      blockType: "LOW_RISE_BUILDING",
      dataSource: "SYSTEM",
      description: "Shophouse tuyến trục chính",
    },
    {
      id: "unit-9",
      unitCode: "CT02-0501",
      unitName: "Văn phòng 0501 - CT02",
      areaId: "AREA-OCP",
      blockCode: "CT-02",
      floorId: "FL-OCP-CT02-05",
      blockType: "HIGH_RISE_BUILDING",
      dataSource: "SYSTEM",
      description: "Văn phòng cho thuê khai báo trực tiếp",
    },
  ]

  const lotConfigs: Record<
    string,
    {
      code: string
      areaId?: string
      blockCode?: string
      floorId?: string
      totalSlots: number
      totalOtherSlots: number
      limitCar: boolean
      limitOther: boolean
      lat?: number
      lng?: number
      state?: ParkingLotState
      description: string
    }
  > = {
    "A:0": {
      code: "BX-VH-01",
      areaId: "AREA-OCP",
      blockCode: "S1.01",
      floorId: "FL-OCP-S101-B1",
      totalSlots: 300,
      totalOtherSlots: 500,
      limitCar: true,
      limitOther: true,
      lat: 20.9932,
      lng: 105.9447,
      description: "Hầm đỗ xe B1 cụm S1 phục vụ cư dân và khách vãng lai.",
    },
    "A:1": {
      code: "BX-VH-02",
      areaId: "AREA-OCP",
      blockCode: "S2.01",
      floorId: "FL-OCP-S201-B2",
      totalSlots: 200,
      totalOtherSlots: 770,
      limitCar: true,
      limitOther: false,
      lat: 20.9941,
      lng: 105.9455,
      description: "Hầm B2 cụm S2 tích hợp khu xe máy và xe đạp.",
    },
    "A:2": {
      code: "BX-VH-03",
      areaId: "AREA-SMC",
      blockCode: "SA5",
      totalSlots: 180,
      totalOtherSlots: 240,
      limitCar: false,
      limitOther: false,
      lat: 21.0053,
      lng: 105.7418,
      description: "Bãi xe ngoài trời khu Smart City.",
    },
    "B:0": {
      code: "BX-VCR-01",
      areaId: "AREA-OCP",
      blockCode: "VMM-OCP",
      floorId: "FL-OCP-VMM-B1",
      totalSlots: 250,
      totalOtherSlots: 320,
      limitCar: true,
      limitOther: true,
      lat: 20.9958,
      lng: 105.9462,
      description: "Hầm B1 Trung tâm thương mại Vincom Mega Mall Ocean Park.",
    },
    "B:1": {
      code: "BX-VCR-02",
      areaId: "AREA-SMC",
      blockCode: "VMM-SMC",
      floorId: "FL-SMC-VMM-B2",
      totalSlots: 220,
      totalOtherSlots: 285,
      limitCar: true,
      limitOther: false,
      lat: 21.0061,
      lng: 105.7442,
      description: "Hầm B2 Vincom Mega Mall Smart City.",
    },
    "B:2": {
      code: "BX-VCR-03",
      areaId: "AREA-TMC",
      blockCode: "T1",
      totalSlots: 47,
      totalOtherSlots: 110,
      limitCar: true,
      limitOther: false,
      lat: 20.9951,
      lng: 105.8682,
      description: "Bãi xe ngoài trời tích hợp 16 vị trí sạc xe điện.",
    },
    "C:0": {
      code: "BX-VEC-01",
      totalSlots: 150,
      totalOtherSlots: 300,
      limitCar: true,
      limitOther: true,
      lat: 21.1125,
      lng: 105.8511,
      description: "Bãi xe P1 khu vực Nhà triển lãm chính VEC.",
    },
    "C:1": {
      code: "BX-VEC-02",
      totalSlots: 180,
      totalOtherSlots: 500,
      limitCar: false,
      limitOther: false,
      lat: 21.1134,
      lng: 105.8529,
      description: "Bãi xe P2 khu vực Cổng chính sự kiện.",
    },
    "C:2": {
      code: "BX-VEC-03",
      totalSlots: 120,
      totalOtherSlots: 160,
      limitCar: false,
      limitOther: false,
      state: "INACTIVE",
      description: "Bãi xe dự phòng ngoài trời (đang tạm ngừng khai thác).",
    },
  }

  const parkingLots: ParkingLotRecord[] = estates.flatMap((estate, ei) =>
    estate.parks.map((park, pi) => {
      const id = `${estate.id}:${pi}`
      const cfg = lotConfigs[id]
      return {
        id,
        code: cfg.code,
        name: park,
        estateId: estate.id,
        state: cfg.state ?? "ACTIVE",
        areaId: cfg.areaId,
        blockCode: cfg.blockCode,
        floorId: cfg.floorId,
        totalSlots: cfg.totalSlots,
        limitCarSlotEnabled: cfg.limitCar,
        totalOtherSlots: cfg.totalOtherSlots,
        limitOtherSlotEnabled: cfg.limitOther,
        latitude: cfg.lat,
        longitude: cfg.lng,
        description: cfg.description,
        createdAt: `2026-08-${String(10 + ei * 3 + pi).padStart(2, "0")}T08:30:00+07:00`,
        updatedAt: `2026-10-${String(20 + ei * 2 + pi).padStart(2, "0")}T14:15:00+07:00`,
        createdBy: "Admin Local",
        updatedBy: pi % 2 === 0 ? "Admin Local" : "IT VCR",
      }
    }),
  )

  const parkingFloors: ParkingFloorRecord[] = [
    {
      id: "pf-1",
      parkingLotId: "A:0",
      code: "T-VH01-B1",
      name: "Hầm B1 - Khu Ô tô",
      parkingTypes: ["CAR"],
      orderInSite: 1,
      active: true,
      description: "Hầm B1 dành riêng cho ô tô cư dân và vãng lai.",
      mapFileName: "so-do-ham-b1-s1.svg",
      mapDataUrl: createSampleMapSvgDataUrl(
        "Hầm B1 – S1 · Mặt bằng Ô tô",
        "Vinhomes Ocean Park · Tổng 300 vị trí ô tô",
      ),
      createdAt: "2026-08-15T09:00:00+07:00",
      updatedAt: "2026-10-22T10:30:00+07:00",
    },
    {
      id: "pf-2",
      parkingLotId: "A:0",
      code: "T-VH01-B1M",
      name: "Hầm B1 - Khu Xe máy & Xe đạp",
      parkingTypes: ["MOTORBIKE", "BICYCLE"],
      orderInSite: 2,
      active: true,
      description: "Phân khu xe máy, xe đạp tách làn riêng.",
      createdAt: "2026-08-15T09:15:00+07:00",
      updatedAt: "2026-10-20T16:10:00+07:00",
    },
    {
      id: "pf-3",
      parkingLotId: "A:1",
      code: "T-VH02-B2",
      name: "Hầm B2 - S2",
      parkingTypes: ["CAR", "MOTORBIKE"],
      orderInSite: 1,
      active: true,
      description: "Hầm liên thông S2.",
      mapFileName: "so-do-ham-b2-s2.svg",
      mapDataUrl: createSampleMapSvgDataUrl(
        "Hầm B2 – S2 · Mặt bằng tổng hợp",
        "Vinhomes Ocean Park · Ô tô & Xe máy",
      ),
      createdAt: "2026-08-18T10:00:00+07:00",
      updatedAt: "2026-10-21T11:00:00+07:00",
    },
    {
      id: "pf-4",
      parkingLotId: "B:0",
      code: "T-VCR01-B1",
      name: "Hầm B1 - TTTM",
      parkingTypes: ["CAR", "MOTORBIKE"],
      orderInSite: 1,
      active: true,
      description: "Tầng hầm chính trung tâm thương mại.",
      mapFileName: "so-do-vmm-ocp-b1.svg",
      mapDataUrl: createSampleMapSvgDataUrl(
        "Hầm B1 – VMM Ocean Park",
        "Vincom Retail · Khu khách thương mại & trạm sạc",
      ),
      createdAt: "2026-08-20T08:45:00+07:00",
      updatedAt: "2026-10-24T09:20:00+07:00",
    },
    {
      id: "pf-5",
      parkingLotId: "C:0",
      code: "T-VEC01-P1",
      name: "Sân P1 - Khu A",
      parkingTypes: ["CAR", "MOTORBIKE"],
      orderInSite: 1,
      active: true,
      description: "Khu bãi ngoài trời trước Nhà triển lãm.",
      createdAt: "2026-09-01T08:00:00+07:00",
      updatedAt: "2026-10-18T15:00:00+07:00",
    },
  ]

  const parkingGates: ParkingGateRecord[] = [
    {
      id: "gate-1",
      parkingLotId: "A:0",
      code: "CG-VH01-01",
      name: "Cổng 1A",
      description: "Cổng chính đón ô tô khu S1.",
      createdAt: "2026-08-15T08:30:00+07:00",
      updatedAt: "2026-10-20T16:00:00+07:00",
    },
    {
      id: "gate-2",
      parkingLotId: "A:0",
      code: "CG-VH01-02",
      name: "Cổng 2A",
      description: "Cổng xe máy và làn đảo chiều khu S1.",
      createdAt: "2026-08-15T08:40:00+07:00",
      updatedAt: "2026-10-20T16:05:00+07:00",
    },
    {
      id: "gate-3",
      parkingLotId: "A:1",
      code: "CG-VH02-01",
      name: "Cổng chính S2",
      description: "Cổng vào/ra chính cụm S2.",
      createdAt: "2026-08-18T09:30:00+07:00",
      updatedAt: "2026-10-21T10:30:00+07:00",
    },
    {
      id: "gate-4",
      parkingLotId: "B:0",
      code: "CG-VCR01-01",
      name: "Cổng chính TTTM",
      description: "Cổng hầm VMM Ocean Park.",
      createdAt: "2026-08-20T08:30:00+07:00",
      updatedAt: "2026-10-24T09:00:00+07:00",
    },
    {
      id: "gate-5",
      parkingLotId: "C:0",
      code: "CG-VEC01-01",
      name: "Cổng 1 – Triển lãm",
      description: "Cổng chính đón khách sự kiện triển lãm.",
      createdAt: "2026-09-01T07:45:00+07:00",
      updatedAt: "2026-10-18T14:30:00+07:00",
    },
    {
      id: "gate-6",
      parkingLotId: "C:0",
      code: "CG-VEC01-02",
      name: "Cổng 2 – Dự phòng",
      description: "Cổng dự phòng mở khi lưu lượng sự kiện tăng cao.",
      createdAt: "2026-09-01T07:50:00+07:00",
      updatedAt: "2026-10-18T14:35:00+07:00",
    },
  ]

  const lanes: LaneRecord[] = [
    {
      id: "lane-1",
      code: "LN-VH01-01",
      name: "Làn vào ô tô 1",
      parkingLotId: "A:0",
      gateId: "gate-1",
      direction: "IN",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.12.1.21",
      hauntFace: true,
      description: "Cổng chính S1, nhận diện biển số + khuôn mặt.",
      createdAt: "2026-08-16T08:00:00+07:00",
      updatedAt: "2026-10-26T09:30:00+07:00",
    },
    {
      id: "lane-2",
      code: "LN-VH01-02",
      name: "Làn ra ô tô 1",
      parkingLotId: "A:0",
      gateId: "gate-1",
      direction: "OUT",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.12.1.22",
      hauntFace: true,
      description: "Làn ra thanh toán không dừng & QR trước.",
      createdAt: "2026-08-16T08:10:00+07:00",
      updatedAt: "2026-10-26T09:35:00+07:00",
    },
    {
      id: "lane-3",
      code: "LN-VH01-03",
      name: "Làn vào/ra xe máy 1",
      parkingLotId: "A:0",
      gateId: "gate-2",
      direction: "IN_OUT",
      vehicleType: "MOTORBIKE",
      openMode: "MANUAL",
      status: "ACTIVE",
      ip: "10.12.1.25",
      hauntFace: false,
      description: "Làn đảo chiều giờ cao điểm sáng/tối.",
      createdAt: "2026-08-16T08:20:00+07:00",
      updatedAt: "2026-10-24T17:15:00+07:00",
    },
    {
      id: "lane-4",
      code: "LN-VH02-01",
      name: "Làn vào ô tô S2",
      parkingLotId: "A:1",
      gateId: "gate-3",
      direction: "IN",
      vehicleType: "ELECTRIC_CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.12.2.11",
      hauntFace: true,
      description: "Làn ưu tiên ô tô điện & thuê bao UHF.",
      createdAt: "2026-08-19T09:00:00+07:00",
      updatedAt: "2026-10-25T11:00:00+07:00",
    },
    {
      id: "lane-5",
      code: "LN-VH02-02",
      name: "Làn ra hỗn hợp S2",
      parkingLotId: "A:1",
      gateId: "gate-3",
      direction: "OUT",
      vehicleType: "MIXED",
      openMode: "MANUAL",
      status: "ACTIVE",
      ip: "10.12.2.12",
      hauntFace: false,
      description: "Làn ra có chốt kiểm soát bảo vệ.",
      createdAt: "2026-08-19T09:10:00+07:00",
      updatedAt: "2026-10-25T11:05:00+07:00",
    },
    {
      id: "lane-6",
      code: "LN-VH03-01",
      name: "Làn vào ngoài trời 1",
      parkingLotId: "A:2",
      direction: "IN",
      vehicleType: undefined,
      openMode: "MANUAL",
      status: "ACTIVE",
      ip: "10.12.3.10",
      hauntFace: false,
      description: "Làn tổng hợp chưa giới hạn loại phương tiện.",
      createdAt: "2026-08-22T08:30:00+07:00",
      updatedAt: "2026-10-19T14:20:00+07:00",
    },
    {
      id: "lane-7",
      code: "LN-VCR01-01",
      name: "Làn vào TTTM 1",
      parkingLotId: "B:0",
      gateId: "gate-4",
      direction: "IN",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.22.1.31",
      hauntFace: true,
      description: "Làn vào chính hầm VMM Ocean Park.",
      createdAt: "2026-08-24T10:00:00+07:00",
      updatedAt: "2026-10-27T08:40:00+07:00",
    },
    {
      id: "lane-8",
      code: "LN-VCR01-02",
      name: "Làn ra TTTM 1",
      parkingLotId: "B:0",
      gateId: "gate-4",
      direction: "OUT",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.22.1.32",
      hauntFace: true,
      description: "Tích hợp quét mã voucher giảm phí TTTM.",
      createdAt: "2026-08-24T10:15:00+07:00",
      updatedAt: "2026-10-27T08:45:00+07:00",
    },
    {
      id: "lane-9",
      code: "LN-VCR02-01",
      name: "Làn vào xe máy VMM SMC",
      parkingLotId: "B:1",
      direction: "IN",
      vehicleType: "MOTORBIKE",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.22.2.15",
      hauntFace: false,
      description: "Cổng xe máy phía Tây Smart City.",
      createdAt: "2026-08-26T09:00:00+07:00",
      updatedAt: "2026-10-23T13:10:00+07:00",
    },
    {
      id: "lane-10",
      code: "LN-VCR03-01",
      name: "Làn vào/ra trạm sạc",
      parkingLotId: "B:2",
      direction: "IN_OUT",
      vehicleType: "ELECTRIC_CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.22.3.18",
      hauntFace: true,
      description: "Làn vào ra khu sạc nhanh ngoài trời.",
      createdAt: "2026-08-28T11:00:00+07:00",
      updatedAt: "2026-10-21T16:40:00+07:00",
    },
    {
      id: "lane-11",
      code: "LN-VEC01-01",
      name: "Làn vào Nhà triển lãm 1",
      parkingLotId: "C:0",
      gateId: "gate-5",
      direction: "IN",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.32.1.41",
      hauntFace: true,
      description: "Cổng đón khách sự kiện triển lãm.",
      createdAt: "2026-09-02T08:00:00+07:00",
      updatedAt: "2026-10-26T15:00:00+07:00",
    },
    {
      id: "lane-12",
      code: "LN-VEC01-02",
      name: "Làn ra Nhà triển lãm 1",
      parkingLotId: "C:0",
      gateId: "gate-5",
      direction: "OUT",
      vehicleType: "CAR",
      openMode: "MANUAL",
      status: "ACTIVE",
      ip: "10.32.1.42",
      hauntFace: false,
      description: "Làn ra sự kiện kiểm soát vé lượt.",
      createdAt: "2026-09-02T08:15:00+07:00",
      updatedAt: "2026-10-26T15:05:00+07:00",
    },
    {
      id: "lane-13",
      code: "LN-VEC02-01",
      name: "Làn vào xe máy P2",
      parkingLotId: "C:1",
      direction: "IN",
      vehicleType: "MOTORBIKE",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.32.2.10",
      hauntFace: false,
      description: "Cổng xe máy bãi P2.",
      createdAt: "2026-09-05T09:00:00+07:00",
      updatedAt: "2026-10-20T10:10:00+07:00",
    },
    {
      id: "lane-14",
      code: "LN-VEC03-01",
      name: "Làn dự phòng P3",
      parkingLotId: "C:2",
      direction: "IN_OUT",
      vehicleType: "OTHER",
      openMode: "MANUAL",
      status: "INACTIVE",
      ip: "10.32.3.99",
      hauntFace: false,
      description: "Tạm ngừng hoạt động theo bãi dự phòng.",
      createdAt: "2026-09-10T10:00:00+07:00",
      updatedAt: "2026-10-15T11:30:00+07:00",
    },
  ]

  const edges: EdgeNodeRecord[] = [
    {
      id: "edge-1",
      name: "edge-ocp-01",
      siteId: "site-hn-east",
      clientId: "edge-ocp-01-client",
      pushBaseUrl: "https://edge-ocp-01.vparking.internal/api/edge",
      lanBaseUrl: "http://10.12.1.10:8080/api/edge",
      standbyIds: ["edge-2"],
      health: {
        checkedAt: "2026-10-29T08:10:00+07:00",
        reachable: true,
        status: 200,
        latencyMs: 22,
      },
    },
    {
      id: "edge-2",
      name: "edge-ocp-02-standby",
      siteId: "site-hn-east",
      clientId: "edge-ocp-02-client",
      pushBaseUrl: "https://edge-ocp-02.vparking.internal/api/edge",
      lanBaseUrl: "http://10.12.1.11:8080/api/edge",
      standbyIds: [],
      health: {
        checkedAt: "2026-10-29T08:10:00+07:00",
        reachable: true,
        status: 200,
        latencyMs: 31,
      },
    },
    {
      id: "edge-3",
      name: "edge-smc-01",
      siteId: "site-hn-west",
      clientId: "edge-smc-01-client",
      pushBaseUrl: "https://edge-smc-01.vparking.internal/api/edge",
      lanBaseUrl: "http://10.22.2.10:8080/api/edge",
      standbyIds: ["edge-4"],
      health: {
        checkedAt: "2026-10-29T08:12:00+07:00",
        reachable: true,
        status: 200,
        latencyMs: 19,
      },
    },
    {
      id: "edge-4",
      name: "edge-smc-02-standby",
      siteId: "site-hn-west",
      clientId: "edge-smc-02-client",
      pushBaseUrl: "https://edge-smc-02.vparking.internal/api/edge",
      lanBaseUrl: "http://10.22.2.11:8080/api/edge",
      standbyIds: [],
      health: {
        checkedAt: "2026-10-29T08:12:00+07:00",
        reachable: false,
        status: 503,
        latencyMs: 1240,
        error: "Hết thời gian chờ kết nối tới máy chủ phụ.",
      },
    },
    {
      id: "edge-5",
      name: "edge-vec-01",
      siteId: "site-hn-north",
      clientId: "edge-vec-01-client",
      pushBaseUrl: "https://edge-vec-01.vparking.internal/api/edge",
      lanBaseUrl: "http://10.32.1.10:8080/api/edge",
      standbyIds: [],
      health: {
        checkedAt: "2026-10-29T08:15:00+07:00",
        reachable: true,
        status: 200,
        latencyMs: 26,
      },
    },
  ]

  const edgeAssignments: ParkingLotEdgeAssignment[] = [
    {
      parkingLotId: "A:0",
      primaryEdgeId: "edge-1",
      status: "ACTIVE",
      configVersion: 14,
      updatedAt: "2026-10-28T18:20:00+07:00",
    },
    {
      parkingLotId: "A:1",
      primaryEdgeId: "edge-1",
      status: "ACTIVE",
      configVersion: 9,
      updatedAt: "2026-10-28T14:05:00+07:00",
    },
    {
      parkingLotId: "B:0",
      primaryEdgeId: "edge-1",
      status: "ACTIVE",
      configVersion: 11,
      updatedAt: "2026-10-28T16:40:00+07:00",
    },
    {
      parkingLotId: "B:1",
      primaryEdgeId: "edge-3",
      status: "ACTIVE",
      configVersion: 7,
      updatedAt: "2026-10-27T21:00:00+07:00",
    },
    {
      parkingLotId: "C:0",
      primaryEdgeId: "edge-5",
      status: "INACTIVE",
      configVersion: 4,
      updatedAt: "2026-10-25T09:15:00+07:00",
    },
  ]

  const availability: ParkingLotAvailability[] = [
    {
      parkingLotId: "A:0",
      syncedAt: "2026-10-29T08:25:00+07:00",
      car: { totalSlots: 300, actualSlots: 214, huntSlots: 58, availableSlots: 86 },
      other: { totalSlots: 500, actualSlots: 362, huntSlots: 74, availableSlots: 138 },
    },
    {
      parkingLotId: "A:1",
      syncedAt: "2026-10-29T08:24:00+07:00",
      car: { totalSlots: 200, actualSlots: 142, huntSlots: 26, availableSlots: 58 },
      other: { totalSlots: 770, actualSlots: 518, huntSlots: 95, availableSlots: 252 },
    },
    {
      parkingLotId: "B:0",
      syncedAt: "2026-10-29T08:22:00+07:00",
      car: { totalSlots: 250, actualSlots: 168, huntSlots: 132, availableSlots: 82 },
      other: { totalSlots: 320, actualSlots: 194, huntSlots: 148, availableSlots: 126 },
    },
    {
      parkingLotId: "B:1",
      syncedAt: "2026-10-29T08:20:00+07:00",
      car: { totalSlots: 220, actualSlots: 136, huntSlots: 98, availableSlots: 84 },
      other: { totalSlots: 285, actualSlots: 170, huntSlots: 112, availableSlots: 115 },
    },
    {
      parkingLotId: "C:0",
      syncedAt: "2026-10-28T22:10:00+07:00",
      car: { totalSlots: 150, actualSlots: 44, huntSlots: 39, availableSlots: 106 },
      other: { totalSlots: 300, actualSlots: 82, huntSlots: 64, availableSlots: 218 },
    },
  ]

  const audits: InfraAuditEntry[] = [
    {
      id: "aud-lot-1",
      entityType: "parking-lot",
      entityId: "A:0",
      at: "2026-10-22T10:30:00+07:00",
      actor: "Admin Local",
      action: "Cập nhật bãi xe",
      subtitle: "Hầm B1 – S1",
      changes: [
        { field: "Tổng chỗ đỗ ô tô", before: "280", after: "300" },
        { field: "Giới hạn số chỗ ô tô", before: "Không", after: "Có" },
      ],
    },
    {
      id: "aud-lane-1",
      entityType: "lane",
      entityId: "lane-1",
      at: "2026-10-26T09:30:00+07:00",
      actor: "IT VCR",
      action: "Cập nhật làn xe",
      subtitle: "Làn vào ô tô 1",
      changes: [
        { field: "Vãng lai dùng khuôn mặt", before: "Không", after: "Có" },
        { field: "IP máy trạm", before: "10.12.1.20", after: "10.12.1.21" },
      ],
    },
  ]

  return {
    areas,
    blocks,
    floors,
    units,
    parkingLots,
    parkingFloors,
    parkingGates,
    lanes,
    edges,
    edgeAssignments,
    availability,
    audits,
  }
}

// ── Lookup Helpers ──

export function areaByAreaId(state: InfraState, areaId?: string) {
  return areaId ? state.areas.find((a) => a.areaId === areaId) : undefined
}

export function blockByKey(
  state: InfraState,
  areaId?: string,
  blockCode?: string,
) {
  if (!blockCode) return undefined
  return state.blocks.find(
    (b) => (!areaId || b.areaId === areaId) && b.blockCode === blockCode,
  )
}

export function floorByFloorId(state: InfraState, floorId?: string) {
  return floorId ? state.floors.find((f) => f.floorId === floorId) : undefined
}

export function gateById(state: InfraState, gateId?: string) {
  return gateId ? state.parkingGates.find((g) => g.id === gateId) : undefined
}

export function gatesOfLot(state: InfraState, parkingLotId?: string) {
  if (!parkingLotId) return []
  return state.parkingGates.filter((g) => g.parkingLotId === parkingLotId)
}

export function deriveParkingGateStatus(
  lanes: readonly LaneRecord[],
  gateId: string,
): ParkingGateStatus {
  const gateLanes = lanes.filter((lane) => lane.gateId === gateId)
  if (!gateLanes.length) return "INACTIVE"
  const activeCount = gateLanes.filter((lane) => lane.status === "ACTIVE").length
  if (activeCount === 0) return "INACTIVE"
  return activeCount === gateLanes.length ? "ACTIVE" : "LIMITED"
}

export function parkingGateLabel(gate: ParkingGateRecord) {
  return `${gate.name} (${gate.code})`
}

export function parkingLotLabel(lot: ParkingLotRecord) {
  return `${lot.name} · ${estateShortOf(lot.estateId)}`
}

// ── Parking Lot Validation & Mutations ──

export interface ParkingLotInput {
  id?: string
  name: string
  estateId: string
  state: ParkingLotState
  areaId: string
  blockCode: string
  floorId: string
  totalSlots: string
  limitCarSlotEnabled: boolean
  totalOtherSlots: string
  limitOtherSlotEnabled: boolean
  latitude: string
  longitude: string
  description: string
  sapProfitCenter?: string
  sapContractNumber?: string
  sapBusinessPlace?: string
  sapReference?: string
  sapPostingKey?: string
  sapAccount?: string
  sapAlternativeReconAccount?: string
}

export type ParkingLotValidationErrors = Partial<
  Record<
    | "name"
    | "estateId"
    | "totalSlots"
    | "totalOtherSlots"
    | "latitude"
    | "longitude"
    | "description"
    | ParkingLotSapFieldKey,
    string
  >
>

const COORDINATE_PATTERN = /^-?\d+(\.\d+)?$/

function parseSlotNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === "") return 0
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isInteger(value) || value < 0 || value > INFRA_FIELD_LIMITS.slots) {
    return null
  }
  return value
}

function isValidCoordinate(raw: string, min: number, max: number) {
  const trimmed = raw.trim()
  if (trimmed === "") return true
  if (!COORDINATE_PATTERN.test(trimmed)) return false
  const value = Number(trimmed)
  return Number.isFinite(value) && value >= min && value <= max
}

export function validateParkingLotInput(
  state: InfraState,
  input: ParkingLotInput,
): ParkingLotValidationErrors {
  const errors: ParkingLotValidationErrors = {}
  const name = input.name.trim()
  if (!name) errors.name = "Vui lòng nhập tên bãi xe"
  else if (name.length > INFRA_FIELD_LIMITS.name) {
    errors.name = `Tối đa ${INFRA_FIELD_LIMITS.name} ký tự`
  } else if (
    input.estateId &&
    state.parkingLots.some(
      (lot) =>
        lot.id !== input.id &&
        lot.estateId === input.estateId &&
        lot.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    errors.name =
      "Tên bãi xe đã được dùng cho bãi khác của công ty PnL. Vui lòng nhập tên khác."
  }

  if (!input.estateId) {
    errors.estateId = "Vui lòng chọn công ty PnL"
  }

  if (parseSlotNumber(input.totalSlots) === null) {
    errors.totalSlots = "Số chỗ phải là số nguyên từ 0 đến 999.999"
  }
  if (parseSlotNumber(input.totalOtherSlots) === null) {
    errors.totalOtherSlots = "Số chỗ phải là số nguyên từ 0 đến 999.999"
  }

  const lat = input.latitude.trim()
  const lng = input.longitude.trim()
  if (!isValidCoordinate(lat, -90, 90)) {
    errors.latitude = "Vĩ độ phải là số từ -90 đến 90"
  }
  if (!isValidCoordinate(lng, -180, 180)) {
    errors.longitude = "Kinh độ phải là số từ -180 đến 180"
  }
  if ((lat !== "") !== (lng !== "")) {
    if (!lat && !errors.latitude) {
      errors.latitude = "Vui lòng nhập đủ cả vĩ độ và kinh độ, hoặc để trống cả hai"
    }
    if (!lng && !errors.longitude) {
      errors.longitude = "Vui lòng nhập đủ cả vĩ độ và kinh độ, hoặc để trống cả hai"
    }
  }

  if (input.description.trim().length > INFRA_FIELD_LIMITS.description) {
    errors.description = `Tối đa ${INFRA_FIELD_LIMITS.description} ký tự`
  }

  for (const field of PARKING_LOT_SAP_FIELDS) {
    const raw = (input[field.key] ?? "").trim()
    if (raw.length > INFRA_FIELD_LIMITS.sapField) {
      errors[field.key] = `Tối đa ${INFRA_FIELD_LIMITS.sapField} ký tự`
    }
  }

  return errors
}

function nextSequentialCode(prefix: string, existingCodes: string[]) {
  let seq = 1
  while (existingCodes.includes(`${prefix}-${String(seq).padStart(2, "0")}`)) {
    seq += 1
  }
  return `${prefix}-${String(seq).padStart(2, "0")}`
}

export function saveParkingLot(
  state: InfraState,
  input: ParkingLotInput,
  actor: string,
  initialGates?: CreateGateDraft[],
): { state: InfraState; record: ParkingLotRecord; created: boolean } {
  const errors = validateParkingLotInput(state, input)
  const firstError = Object.values(errors).find(Boolean)
  if (firstError) throw new Error(firstError)

  const now = infraNowIso()
  const totalSlots = parseSlotNumber(input.totalSlots) ?? 0
  const totalOtherSlots = parseSlotNumber(input.totalOtherSlots) ?? 0
  const lat = input.latitude.trim() === "" ? undefined : Number(input.latitude.trim())
  const lng = input.longitude.trim() === "" ? undefined : Number(input.longitude.trim())
  const areaId = input.areaId || undefined
  const blockCode = areaId && input.blockCode ? input.blockCode : undefined
  const floorId = blockCode && input.floorId ? input.floorId : undefined
  const sapValues = (
    fallback?: ParkingLotRecord,
  ): Pick<ParkingLotRecord, ParkingLotSapFieldKey> => {
    const out = {} as Pick<ParkingLotRecord, ParkingLotSapFieldKey>
    for (const field of PARKING_LOT_SAP_FIELDS) {
      if (input[field.key] === undefined && fallback) {
        out[field.key] = fallback[field.key]
      } else {
        const trimmed = (input[field.key] ?? "").trim()
        out[field.key] = trimmed || undefined
      }
    }
    return out
  }

  const existing = input.id
    ? state.parkingLots.find((lot) => lot.id === input.id)
    : undefined

  if (existing) {
    // Company PnL is immutable after creation (matches Central BE rule).
    const updated: ParkingLotRecord = {
      ...existing,
      name: input.name.trim(),
      state: input.state,
      areaId,
      blockCode,
      floorId,
      totalSlots,
      limitCarSlotEnabled: input.limitCarSlotEnabled,
      totalOtherSlots,
      limitOtherSlotEnabled: input.limitOtherSlotEnabled,
      latitude: lat,
      longitude: lng,
      description: input.description.trim(),
      ...sapValues(existing),
      updatedAt: now,
      updatedBy: actor,
    }
    const changes: InfraAuditDiff[] = []
    const diff = (field: string, before: string, after: string) => {
      if (before !== after) changes.push({ field, before, after })
    }
    diff("Tên bãi xe", existing.name, updated.name)
    diff(
      "Trạng thái",
      parkingLotStateLabels[existing.state],
      parkingLotStateLabels[updated.state],
    )
    diff(
      "Khu đô thị",
      areaByAreaId(state, existing.areaId)?.areaName ?? "—",
      areaByAreaId(state, updated.areaId)?.areaName ?? "—",
    )
    diff(
      "Phân khu/Toà",
      blockByKey(state, existing.areaId, existing.blockCode)?.blockName ?? "—",
      blockByKey(state, updated.areaId, updated.blockCode)?.blockName ?? "—",
    )
    diff(
      "Tầng/Đường",
      floorByFloorId(state, existing.floorId)?.floorName ?? "—",
      floorByFloorId(state, updated.floorId)?.floorName ?? "—",
    )
    diff("Tổng chỗ đỗ ô tô", String(existing.totalSlots), String(updated.totalSlots))
    diff(
      "Giới hạn số chỗ ô tô",
      existing.limitCarSlotEnabled ? "Có" : "Không",
      updated.limitCarSlotEnabled ? "Có" : "Không",
    )
    diff(
      "Tổng chỗ đỗ xe khác",
      String(existing.totalOtherSlots),
      String(updated.totalOtherSlots),
    )
    diff(
      "Giới hạn số chỗ xe khác",
      existing.limitOtherSlotEnabled ? "Có" : "Không",
      updated.limitOtherSlotEnabled ? "Có" : "Không",
    )
    diff(
      "Tọa độ",
      existing.latitude != null ? `${existing.latitude}, ${existing.longitude}` : "—",
      updated.latitude != null ? `${updated.latitude}, ${updated.longitude}` : "—",
    )
    diff("Mô tả", existing.description || "—", updated.description || "—")
    for (const field of PARKING_LOT_SAP_FIELDS) {
      diff(field.label, existing[field.key] || "—", updated[field.key] || "—")
    }

    const audit: InfraAuditEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entityType: "parking-lot",
      entityId: updated.id,
      at: now,
      actor,
      action: "Cập nhật bãi xe",
      subtitle: updated.name,
      changes,
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        parkingLots: state.parkingLots.map((lot) =>
          lot.id === updated.id ? updated : lot,
        ),
        availability: state.availability.map((row) =>
          row.parkingLotId === updated.id
            ? {
                ...row,
                car: {
                  ...row.car,
                  totalSlots: updated.totalSlots,
                  availableSlots: Math.max(0, updated.totalSlots - row.car.actualSlots),
                },
                other: {
                  ...row.other,
                  totalSlots: updated.totalOtherSlots,
                  availableSlots: Math.max(
                    0,
                    updated.totalOtherSlots - row.other.actualSlots,
                  ),
                },
              }
            : row,
        ),
        audits: changes.length ? [audit, ...state.audits] : state.audits,
      },
    }
  }

  const estate = estates.find((e) => e.id === input.estateId)
  const estateCode = estate?.code ?? input.estateId
  const code = nextSequentialCode(
    `BX-${estateCode}`,
    state.parkingLots.map((lot) => lot.code),
  )
  const draftGates = initialGates ?? []
  if (draftGates.length) {
    const draftErrors = validateCreateGateDrafts(state, draftGates)
    const firstGateError = draftGates
      .map((d) => Object.values(draftErrors[d.id] ?? {}).find(Boolean))
      .find(Boolean)
    if (firstGateError) throw new Error(firstGateError)
  }
  let suffix = state.parkingLots.filter((lot) => lot.estateId === input.estateId).length
  while (state.parkingLots.some((lot) => lot.id === `${input.estateId}:${suffix}`)) {
    suffix += 1
  }
  const createdRecord: ParkingLotRecord = {
    id: `${input.estateId}:${suffix}`,
    code,
    name: input.name.trim(),
    estateId: input.estateId,
    state: input.state,
    areaId,
    blockCode,
    floorId,
    totalSlots,
    limitCarSlotEnabled: input.limitCarSlotEnabled,
    totalOtherSlots,
    limitOtherSlotEnabled: input.limitOtherSlotEnabled,
    latitude: lat,
    longitude: lng,
    description: input.description.trim(),
    ...sapValues(),
    createdAt: now,
    updatedAt: now,
    createdBy: actor,
    updatedBy: actor,
  }
  const lotCodeShort = createdRecord.code.replace(/^BX-/, "").replace(/-/g, "")
  const usedGateCodes = state.parkingGates.map((g) => g.code)
  const createdGates: ParkingGateRecord[] = draftGates.map((draft, index) => {
    const manualCode = draft.code.trim()
    const gateCode = manualCode || nextSequentialCode(`CG-${lotCodeShort}`, usedGateCodes)
    usedGateCodes.push(gateCode)
    return {
      id: `gate-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
      parkingLotId: createdRecord.id,
      code: gateCode,
      name: draft.name.trim(),
      description: draft.description.trim(),
      createdAt: now,
      updatedAt: now,
    }
  })
  const createdSapChanges: InfraAuditDiff[] = PARKING_LOT_SAP_FIELDS.flatMap(
    (field) =>
      createdRecord[field.key]
        ? [{ field: field.label, before: "—", after: createdRecord[field.key]! }]
        : [],
  )
  const gateAuditChanges: InfraAuditDiff[] = createdGates.length
    ? [
        {
          field: "Cổng bãi xe",
          before: "—",
          after: createdGates.map((g) => parkingGateLabel(g)).join(", "),
        },
      ]
    : []
  const audit: InfraAuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entityType: "parking-lot",
    entityId: createdRecord.id,
    at: now,
    actor,
    action: "Thêm mới bãi xe",
    subtitle: createdRecord.name,
    changes: [
      { field: "Mã bãi xe", before: "—", after: createdRecord.code },
      { field: "Tên bãi xe", before: "—", after: createdRecord.name },
      { field: "Công ty PnL", before: "—", after: estateNameOf(createdRecord.estateId) },
      ...createdSapChanges,
      ...gateAuditChanges,
    ],
  }
  return {
    created: true,
    record: createdRecord,
    state: {
      ...state,
      parkingLots: [createdRecord, ...state.parkingLots],
      parkingGates: [...state.parkingGates, ...createdGates],
      audits: [audit, ...state.audits],
    },
  }
}

export function deleteParkingLot(
  state: InfraState,
  lotId: string,
  serviceCountForLot = 0,
): InfraState {
  const hasLane = state.lanes.some((lane) => lane.parkingLotId === lotId)
  const hasFloor = state.parkingFloors.some((floor) => floor.parkingLotId === lotId)
  const hasGate = state.parkingGates.some((gate) => gate.parkingLotId === lotId)
  const hasEdge = state.edgeAssignments.some((a) => a.parkingLotId === lotId)
  if (hasLane || hasFloor || hasGate || hasEdge || serviceCountForLot > 0) {
    throw new Error(
      "Bãi xe còn cấu hình (cổng, làn, tầng, gói dịch vụ, máy chủ bãi…) nên không xoá được — chuyển sang Không hoạt động nếu không dùng nữa",
    )
  }
  return {
    ...state,
    parkingLots: state.parkingLots.filter((lot) => lot.id !== lotId),
    availability: state.availability.filter((a) => a.parkingLotId !== lotId),
  }
}

// ── Parking Floor Validation & Mutations ──

export interface ParkingFloorInput {
  id?: string
  parkingLotId: string
  name: string
  parkingTypes: ParkingFloorType[]
  orderInSite: string
  active: boolean
  description: string
  mapFileName?: string
  mapDataUrl?: string
}

export type ParkingFloorValidationErrors = Partial<
  Record<"name" | "parkingTypes" | "orderInSite" | "description", string>
>

export function validateParkingFloorInput(
  state: InfraState,
  input: ParkingFloorInput,
): ParkingFloorValidationErrors {
  const errors: ParkingFloorValidationErrors = {}
  const name = input.name.trim()
  if (!name) errors.name = "Vui lòng nhập tên tầng"
  else if (name.length > INFRA_FIELD_LIMITS.name) {
    errors.name = `Tối đa ${INFRA_FIELD_LIMITS.name} ký tự`
  } else if (
    state.parkingFloors.some(
      (f) =>
        f.id !== input.id &&
        f.parkingLotId === input.parkingLotId &&
        f.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    errors.name = `Bãi đã có tầng tên ${name}`
  }

  if (!input.parkingTypes.length) {
    errors.parkingTypes = "Vui lòng chọn ít nhất 1 kiểu bãi xe"
  }

  const orderRaw = input.orderInSite.trim()
  if (orderRaw !== "") {
    const parsed = Number(orderRaw)
    if (
      !/^\d+$/.test(orderRaw) ||
      !Number.isInteger(parsed) ||
      parsed < 1 ||
      parsed > INFRA_FIELD_LIMITS.order
    ) {
      errors.orderInSite = `Thứ tự phải là số nguyên từ 1 đến ${INFRA_FIELD_LIMITS.order}`
    }
  }

  if (input.description.trim().length > INFRA_FIELD_LIMITS.description) {
    errors.description = `Tối đa ${INFRA_FIELD_LIMITS.description} ký tự`
  }
  return errors
}

export function saveParkingFloor(
  state: InfraState,
  input: ParkingFloorInput,
  actor: string,
): { state: InfraState; record: ParkingFloorRecord; created: boolean } {
  const errors = validateParkingFloorInput(state, input)
  const firstError = Object.values(errors).find(Boolean)
  if (firstError) throw new Error(firstError)

  const now = infraNowIso()
  const orderInSite =
    input.orderInSite.trim() === "" ? undefined : Number(input.orderInSite.trim())
  const existing = input.id
    ? state.parkingFloors.find((f) => f.id === input.id)
    : undefined

  if (existing) {
    const updated: ParkingFloorRecord = {
      ...existing,
      name: input.name.trim(),
      parkingTypes: [...input.parkingTypes],
      orderInSite,
      active: input.active,
      description: input.description.trim(),
      mapFileName: input.mapFileName,
      mapDataUrl: input.mapDataUrl,
      updatedAt: now,
    }
    const audit: InfraAuditEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entityType: "parking-lot",
      entityId: updated.parkingLotId,
      at: now,
      actor,
      action: "Cập nhật tầng xe",
      subtitle: updated.name,
      changes: [
        { field: "Tầng xe", before: existing.name, after: updated.name },
      ],
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        parkingFloors: state.parkingFloors.map((f) =>
          f.id === updated.id ? updated : f,
        ),
        audits: [audit, ...state.audits],
      },
    }
  }

  const lot = state.parkingLots.find((l) => l.id === input.parkingLotId)
  const lotCodeShort = (lot?.code ?? "BX").replace(/^BX-/, "").replace(/-/g, "")
  const code = nextSequentialCode(
    `T-${lotCodeShort}`,
    state.parkingFloors.map((f) => f.code),
  )
  const createdRecord: ParkingFloorRecord = {
    id: `pf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    parkingLotId: input.parkingLotId,
    code,
    name: input.name.trim(),
    parkingTypes: [...input.parkingTypes],
    orderInSite,
    active: input.active,
    description: input.description.trim(),
    mapFileName: input.mapFileName,
    mapDataUrl: input.mapDataUrl,
    createdAt: now,
    updatedAt: now,
  }
  const audit: InfraAuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entityType: "parking-lot",
    entityId: createdRecord.parkingLotId,
    at: now,
    actor,
    action: "Thêm tầng xe",
    subtitle: createdRecord.name,
    changes: [
      { field: "Mã tầng", before: "—", after: createdRecord.code },
      { field: "Tên tầng", before: "—", after: createdRecord.name },
    ],
  }
  return {
    created: true,
    record: createdRecord,
    state: {
      ...state,
      parkingFloors: [...state.parkingFloors, createdRecord],
      audits: [audit, ...state.audits],
    },
  }
}

export function deleteParkingFloor(state: InfraState, floorId: string): InfraState {
  const floor = state.parkingFloors.find((f) => f.id === floorId)
  if (!floor) return state
  if (floor.mapFileName || floor.mapDataUrl) {
    throw new Error(
      "Tầng còn bản đồ — xoá bản đồ của tầng trước rồi mới xoá tầng",
    )
  }
  return {
    ...state,
    parkingFloors: state.parkingFloors.filter((f) => f.id !== floorId),
  }
}

export function deleteParkingFloorMap(
  state: InfraState,
  floorId: string,
): InfraState {
  const now = infraNowIso()
  return {
    ...state,
    parkingFloors: state.parkingFloors.map((f) =>
      f.id === floorId
        ? { ...f, mapFileName: undefined, mapDataUrl: undefined, updatedAt: now }
        : f,
    ),
  }
}

// ── Parking Gate Validation & Mutations ──

const GATE_CODE_PATTERN = /^[A-Za-z0-9_-]+$/

export function validateParkingGateInput(
  state: InfraState,
  input: ParkingGateInput,
): ParkingGateValidationErrors {
  const errors: ParkingGateValidationErrors = {}
  const name = input.name.trim()
  if (!name) errors.name = "Vui lòng nhập tên cổng"
  else if (name.length > INFRA_FIELD_LIMITS.name) {
    errors.name = `Tối đa ${INFRA_FIELD_LIMITS.name} ký tự`
  } else if (
    state.parkingGates.some(
      (g) =>
        g.id !== input.id &&
        g.parkingLotId === input.parkingLotId &&
        g.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    errors.name = `Bãi xe đã có cổng tên ${name}`
  }

  if (!input.id) {
    const code = (input.code ?? "").trim()
    if (code) {
      if (code.length > INFRA_FIELD_LIMITS.code) {
        errors.code = `Tối đa ${INFRA_FIELD_LIMITS.code} ký tự`
      } else if (!GATE_CODE_PATTERN.test(code)) {
        errors.code = "Mã cổng chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới"
      } else if (
        state.parkingGates.some((g) => g.code.toLowerCase() === code.toLowerCase())
      ) {
        errors.code = `Mã cổng ${code} đã tồn tại`
      }
    }
  }

  if (input.description.trim().length > INFRA_FIELD_LIMITS.description) {
    errors.description = `Tối đa ${INFRA_FIELD_LIMITS.description} ký tự`
  }
  return errors
}

export function validateCreateGateDrafts(
  state: InfraState,
  drafts: CreateGateDraft[],
): CreateGateDraftErrors {
  const out: CreateGateDraftErrors = {}
  const seenNames = new Set<string>()
  const seenCodes = new Set<string>(
    state.parkingGates.map((g) => g.code.trim().toLowerCase()),
  )
  for (const draft of drafts) {
    const errors: ParkingGateValidationErrors = {}
    const name = draft.name.trim()
    if (!name) {
      errors.name = "Vui lòng nhập tên cổng"
    } else if (name.length > INFRA_FIELD_LIMITS.name) {
      errors.name = `Tối đa ${INFRA_FIELD_LIMITS.name} ký tự`
    } else if (seenNames.has(name.toLowerCase())) {
      errors.name = `Trùng tên cổng ${name}`
    } else {
      seenNames.add(name.toLowerCase())
    }

    const code = draft.code.trim()
    if (code) {
      if (code.length > INFRA_FIELD_LIMITS.code) {
        errors.code = `Tối đa ${INFRA_FIELD_LIMITS.code} ký tự`
      } else if (!GATE_CODE_PATTERN.test(code)) {
        errors.code = "Mã cổng chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới"
      } else if (seenCodes.has(code.toLowerCase())) {
        errors.code = `Mã cổng ${code} đã tồn tại`
      } else {
        seenCodes.add(code.toLowerCase())
      }
    }

    if (draft.description.trim().length > INFRA_FIELD_LIMITS.description) {
      errors.description = `Tối đa ${INFRA_FIELD_LIMITS.description} ký tự`
    }
    if (Object.keys(errors).length) {
      out[draft.id] = errors
    }
  }
  return out
}

export function saveParkingGate(
  state: InfraState,
  input: ParkingGateInput,
  actor: string,
): { state: InfraState; record: ParkingGateRecord; created: boolean } {
  const errors = validateParkingGateInput(state, input)
  const firstError = Object.values(errors).find(Boolean)
  if (firstError) throw new Error(firstError)

  const now = infraNowIso()
  const existing = input.id
    ? state.parkingGates.find((g) => g.id === input.id)
    : undefined

  if (existing) {
    // Gate code & parkingLotId are immutable after creation (BR-PKG-01).
    const updated: ParkingGateRecord = {
      ...existing,
      name: input.name.trim(),
      description: input.description.trim(),
      updatedAt: now,
    }
    const changes: InfraAuditDiff[] = []
    if (existing.name !== updated.name) {
      changes.push({ field: "Tên cổng", before: existing.name, after: updated.name })
    }
    if (existing.description !== updated.description) {
      changes.push({
        field: "Mô tả cổng",
        before: existing.description || "—",
        after: updated.description || "—",
      })
    }
    const audit: InfraAuditEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entityType: "parking-lot",
      entityId: updated.parkingLotId,
      at: now,
      actor,
      action: "Cập nhật cổng",
      subtitle: updated.name,
      changes,
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        parkingGates: state.parkingGates.map((g) =>
          g.id === updated.id ? updated : g,
        ),
        audits: changes.length ? [audit, ...state.audits] : state.audits,
      },
    }
  }

  const lot = state.parkingLots.find((l) => l.id === input.parkingLotId)
  const lotCodeShort = (lot?.code ?? "BX").replace(/^BX-/, "").replace(/-/g, "")
  const manualCode = (input.code ?? "").trim()
  const code =
    manualCode ||
    nextSequentialCode(
      `CG-${lotCodeShort}`,
      state.parkingGates.map((g) => g.code),
    )
  const createdRecord: ParkingGateRecord = {
    id: `gate-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    parkingLotId: input.parkingLotId,
    code,
    name: input.name.trim(),
    description: input.description.trim(),
    createdAt: now,
    updatedAt: now,
  }
  const audit: InfraAuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entityType: "parking-lot",
    entityId: createdRecord.parkingLotId,
    at: now,
    actor,
    action: "Thêm cổng",
    subtitle: createdRecord.name,
    changes: [
      { field: "Mã cổng", before: "—", after: createdRecord.code },
      { field: "Tên cổng", before: "—", after: createdRecord.name },
    ],
  }
  return {
    created: true,
    record: createdRecord,
    state: {
      ...state,
      parkingGates: [...state.parkingGates, createdRecord],
      audits: [audit, ...state.audits],
    },
  }
}

export function deleteParkingGate(
  state: InfraState,
  gateId: string,
  actor?: string,
): InfraState {
  const gate = state.parkingGates.find((g) => g.id === gateId)
  if (!gate) return state
  const linkedLanes = state.lanes.filter((lane) => lane.gateId === gateId).length
  if (linkedLanes > 0) {
    throw new Error(
      `Cổng đang có ${linkedLanes} làn xe trực thuộc nên không xoá được — vui lòng gỡ cổng khỏi các làn trước khi xoá`,
    )
  }
  const now = infraNowIso()
  const audits = actor
    ? [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          entityType: "parking-lot" as const,
          entityId: gate.parkingLotId,
          at: now,
          actor,
          action: "Xoá cổng",
          subtitle: gate.name,
          changes: [
            { field: "Cổng", before: parkingGateLabel(gate), after: "Đã xoá" },
          ],
        },
        ...state.audits,
      ]
    : state.audits
  return {
    ...state,
    parkingGates: state.parkingGates.filter((g) => g.id !== gateId),
    audits,
  }
}

// ── Edge Assignment Mutations ──

export function assignParkingLotEdge(
  state: InfraState,
  parkingLotId: string,
  primaryEdgeId: string,
  status: "ACTIVE" | "INACTIVE",
  actor: string,
): InfraState {
  if (!primaryEdgeId) throw new Error("Chọn máy chủ tại biên chính.")
  const edge = state.edges.find((e) => e.id === primaryEdgeId)
  if (!edge) throw new Error("Máy chủ tại biên đã chọn không còn tồn tại.")
  const now = infraNowIso()
  const existing = state.edgeAssignments.find((a) => a.parkingLotId === parkingLotId)
  const nextAssignment: ParkingLotEdgeAssignment = {
    parkingLotId,
    primaryEdgeId,
    status,
    configVersion: existing ? existing.configVersion + 1 : 1,
    updatedAt: now,
  }
  const prevEdge = existing
    ? state.edges.find((e) => e.id === existing.primaryEdgeId)?.name ?? "—"
    : "Chưa gán"
  const audit: InfraAuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entityType: "parking-lot",
    entityId: parkingLotId,
    at: now,
    actor,
    action: existing ? "Sửa máy chủ tại biên" : "Gán máy chủ tại biên",
    subtitle: edge.name,
    changes: [
      { field: "Máy chủ tại biên chính", before: prevEdge, after: edge.name },
      {
        field: "Đồng bộ",
        before: existing
          ? existing.status === "ACTIVE"
            ? "Đang bật"
            : "Tạm ngừng"
          : "—",
        after: status === "ACTIVE" ? "Đang bật" : "Tạm ngừng",
      },
    ],
  }
  return {
    ...state,
    edgeAssignments: existing
      ? state.edgeAssignments.map((a) =>
          a.parkingLotId === parkingLotId ? nextAssignment : a,
        )
      : [...state.edgeAssignments, nextAssignment],
    audits: [audit, ...state.audits],
  }
}

export function unassignParkingLotEdge(
  state: InfraState,
  parkingLotId: string,
  actor: string,
): InfraState {
  const existing = state.edgeAssignments.find((a) => a.parkingLotId === parkingLotId)
  if (!existing) return state
  const edgeName =
    state.edges.find((e) => e.id === existing.primaryEdgeId)?.name ??
    existing.primaryEdgeId
  const now = infraNowIso()
  const audit: InfraAuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entityType: "parking-lot",
    entityId: parkingLotId,
    at: now,
    actor,
    action: "Bỏ gán máy chủ tại biên",
    subtitle: edgeName,
    changes: [{ field: "Máy chủ tại biên chính", before: edgeName, after: "Chưa gán" }],
  }
  return {
    ...state,
    edgeAssignments: state.edgeAssignments.filter(
      (a) => a.parkingLotId !== parkingLotId,
    ),
    audits: [audit, ...state.audits],
  }
}

export function resyncParkingLotEdge(
  state: InfraState,
  parkingLotId: string,
  actor: string,
): InfraState {
  const existing = state.edgeAssignments.find((a) => a.parkingLotId === parkingLotId)
  if (!existing) throw new Error("Bãi chưa được gán máy chủ tại biên")
  if (existing.status === "INACTIVE") {
    throw new Error("Đang tạm ngừng đồng bộ nên không có dữ liệu để gửi")
  }
  const now = infraNowIso()
  const edgeName =
    state.edges.find((e) => e.id === existing.primaryEdgeId)?.name ??
    existing.primaryEdgeId
  const audit: InfraAuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entityType: "parking-lot",
    entityId: parkingLotId,
    at: now,
    actor,
    action: "Đồng bộ lại máy chủ tại biên",
    subtitle: edgeName,
    changes: [
      {
        field: "Phiên bản cấu hình",
        before: String(existing.configVersion),
        after: String(existing.configVersion + 1),
      },
    ],
  }
  return {
    ...state,
    edgeAssignments: state.edgeAssignments.map((a) =>
      a.parkingLotId === parkingLotId
        ? { ...a, configVersion: a.configVersion + 1, updatedAt: now }
        : a,
    ),
    audits: [audit, ...state.audits],
  }
}

export function testEdgeConnection(state: InfraState, edgeId: string): InfraState {
  const now = infraNowIso()
  return {
    ...state,
    edges: state.edges.map((edge) => {
      if (edge.id !== edgeId) return edge
      const reachable = edge.id !== "edge-4"
      return {
        ...edge,
        health: reachable
          ? {
              checkedAt: now,
              reachable: true,
              status: 200,
              latencyMs: 16 + ((edge.name.length * 7) % 28),
            }
          : {
              checkedAt: now,
              reachable: false,
              status: 503,
              latencyMs: 1205,
              error: "Không kết nối được tới máy chủ tại biên (HTTP 503).",
            },
      }
    }),
  }
}

// ── Lane Validation & Mutations ──

export interface LaneInput {
  id?: string
  parkingLotId: string
  gateId?: string
  name: string
  direction: LaneDirection | ""
  vehicleType: LaneVehicleType | ""
  openMode: LaneOpenMode | ""
  status: LaneStatus
  ip: string
  hauntFace: boolean
  description: string
}

export type LaneValidationErrors = Partial<
  Record<
    "parkingLotId" | "gateId" | "name" | "direction" | "openMode" | "ip" | "description",
    string
  >
>

export function validateLaneInput(
  state: InfraState,
  input: LaneInput,
): LaneValidationErrors {
  const errors: LaneValidationErrors = {}
  if (!input.parkingLotId) {
    errors.parkingLotId = "Vui lòng chọn bãi xe"
  }
  const gateId = (input.gateId ?? "").trim()
  if (gateId) {
    const gate = state.parkingGates.find((g) => g.id === gateId)
    if (!gate || gate.parkingLotId !== input.parkingLotId) {
      errors.gateId = "Cổng không thuộc bãi xe đã chọn"
    }
  }
  const name = input.name.trim()
  if (!name) errors.name = "Vui lòng nhập tên làn xe"
  else if (name.length > INFRA_FIELD_LIMITS.name) {
    errors.name = `Tối đa ${INFRA_FIELD_LIMITS.name} ký tự`
  } else if (
    input.parkingLotId &&
    state.lanes.some(
      (lane) =>
        lane.id !== input.id &&
        lane.parkingLotId === input.parkingLotId &&
        lane.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    errors.name = `Bãi xe đã có làn tên ${name}, vui lòng đặt tên khác`
  }
  if (!input.direction) errors.direction = "Vui lòng chọn chiều kiểm soát"
  if (!input.openMode) errors.openMode = "Vui lòng chọn chế độ mở"
  if (input.ip.trim().length > INFRA_FIELD_LIMITS.ip) {
    errors.ip = `Tối đa ${INFRA_FIELD_LIMITS.ip} ký tự`
  }
  if (input.description.trim().length > INFRA_FIELD_LIMITS.description) {
    errors.description = `Tối đa ${INFRA_FIELD_LIMITS.description} ký tự`
  }
  return errors
}

export function saveLane(
  state: InfraState,
  input: LaneInput,
  actor: string,
): { state: InfraState; record: LaneRecord; created: boolean } {
  const errors = validateLaneInput(state, input)
  const firstError = Object.values(errors).find(Boolean)
  if (firstError) throw new Error(firstError)

  const now = infraNowIso()
  const normalizedGateId = (input.gateId ?? "").trim() || undefined
  const existing = input.id
    ? state.lanes.find((lane) => lane.id === input.id)
    : undefined

  if (existing) {
    // Parking lot is immutable on lane edit (matches Central BE rule).
    const updated: LaneRecord = {
      ...existing,
      gateId: normalizedGateId,
      name: input.name.trim(),
      direction: input.direction as LaneDirection,
      vehicleType: input.vehicleType ? (input.vehicleType as LaneVehicleType) : undefined,
      openMode: input.openMode as LaneOpenMode,
      status: input.status,
      ip: input.ip.trim(),
      hauntFace: input.hauntFace,
      description: input.description.trim(),
      updatedAt: now,
    }
    const changes: InfraAuditDiff[] = []
    const diff = (field: string, before: string, after: string) => {
      if (before !== after) changes.push({ field, before, after })
    }
    const prevGate = gateById(state, existing.gateId)
    const nextGate = gateById(state, updated.gateId)
    diff(
      "Cổng",
      prevGate ? parkingGateLabel(prevGate) : "—",
      nextGate ? parkingGateLabel(nextGate) : "—",
    )
    diff("Tên làn xe", existing.name, updated.name)
    diff(
      "Chiều kiểm soát",
      laneDirectionLabels[existing.direction],
      laneDirectionLabels[updated.direction],
    )
    diff(
      "Loại xe",
      existing.vehicleType ? laneVehicleTypeLabels[existing.vehicleType] : "Chưa khai báo",
      updated.vehicleType ? laneVehicleTypeLabels[updated.vehicleType] : "Chưa khai báo",
    )
    diff(
      "Chế độ mở",
      laneOpenModeLabels[existing.openMode],
      laneOpenModeLabels[updated.openMode],
    )
    diff(
      "Trạng thái",
      laneStatusLabels[existing.status],
      laneStatusLabels[updated.status],
    )
    diff("IP máy trạm", existing.ip || "—", updated.ip || "—")
    diff(
      "Vãng lai dùng khuôn mặt",
      existing.hauntFace ? "Có" : "Không",
      updated.hauntFace ? "Có" : "Không",
    )
    diff("Mô tả", existing.description || "—", updated.description || "—")

    const audit: InfraAuditEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entityType: "lane",
      entityId: updated.id,
      at: now,
      actor,
      action: "Cập nhật làn xe",
      subtitle: updated.name,
      changes,
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        lanes: state.lanes.map((lane) => (lane.id === updated.id ? updated : lane)),
        audits: changes.length ? [audit, ...state.audits] : state.audits,
      },
    }
  }

  const lot = state.parkingLots.find((l) => l.id === input.parkingLotId)
  const lotCodeShort = (lot?.code ?? "BX").replace(/^BX-/, "").replace(/-/g, "")
  const code = nextSequentialCode(
    `LN-${lotCodeShort}`,
    state.lanes.map((lane) => lane.code),
  )
  const createdRecord: LaneRecord = {
    id: `lane-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    code,
    name: input.name.trim(),
    parkingLotId: input.parkingLotId,
    gateId: normalizedGateId,
    direction: input.direction as LaneDirection,
    vehicleType: input.vehicleType ? (input.vehicleType as LaneVehicleType) : undefined,
    openMode: input.openMode as LaneOpenMode,
    status: input.status,
    ip: input.ip.trim(),
    hauntFace: input.hauntFace,
    description: input.description.trim(),
    createdAt: now,
    updatedAt: now,
  }
  const chosenGate = gateById(state, normalizedGateId)
  const audit: InfraAuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entityType: "lane",
    entityId: createdRecord.id,
    at: now,
    actor,
    action: "Thêm làn xe",
    subtitle: createdRecord.name,
    changes: [
      { field: "Mã làn xe", before: "—", after: createdRecord.code },
      { field: "Tên làn xe", before: "—", after: createdRecord.name },
      { field: "Bãi xe", before: "—", after: lot ? parkingLotLabel(lot) : input.parkingLotId },
      ...(chosenGate
        ? [{ field: "Cổng", before: "—", after: parkingGateLabel(chosenGate) }]
        : []),
    ],
  }
  return {
    created: true,
    record: createdRecord,
    state: {
      ...state,
      lanes: [createdRecord, ...state.lanes],
      audits: [audit, ...state.audits],
    },
  }
}

export function deleteLane(state: InfraState, laneId: string): InfraState {
  return {
    ...state,
    lanes: state.lanes.filter((lane) => lane.id !== laneId),
  }
}

// ── Location Tree & Unit Validation / Mutations / COMS Sync ──

export type LocationTreeNode =
  | { level: "area"; area: LocationArea }
  | { level: "block"; area: LocationArea; block: LocationBlock }
  | { level: "floor"; area: LocationArea; block: LocationBlock; floor: LocationFloor }

export interface LocationSyncPlan {
  canSync: boolean
  reason?: string
  level?: "all" | "blocks" | "floors" | "units"
}

export function planLocationSync(
  node: LocationTreeNode,
  scope: "all" | "children",
): LocationSyncPlan {
  const source =
    node.level === "area"
      ? node.area.dataSource
      : node.level === "block"
        ? node.block.dataSource
        : node.floor.dataSource
  if (source !== "COMS") {
    return { canSync: false, reason: "Chỉ đồng bộ được dữ liệu lấy từ COMS" }
  }
  if (node.level === "area") {
    if (!node.area.plantId.trim()) {
      return {
        canSync: false,
        reason: "Khu đô thị chưa có Mã Ban quản lý nên chưa đồng bộ được",
      }
    }
    return { canSync: true, level: scope === "all" ? "all" : "blocks" }
  }
  if (!node.block.blockId) {
    return {
      canSync: false,
      reason: "Tòa/phân khu chưa có mã COMS nên chưa đồng bộ được",
    }
  }
  return { canSync: true, level: node.level === "block" ? "floors" : "units" }
}

export function saveLocationArea(
  state: InfraState,
  input: {
    id?: string
    fromComs: boolean
    areaId: string
    plantId: string
    areaName: string
  },
): { state: InfraState; record: LocationArea; created: boolean } {
  const existing = input.id ? state.areas.find((a) => a.id === input.id) : undefined
  if (existing && existing.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không sửa tay")
  }
  const areaIdInput = input.areaId.trim()
  const plantIdInput = input.plantId.trim()
  const areaNameInput = input.areaName.trim()

  if (existing) {
    if (!areaNameInput) throw new Error("Vui lòng nhập tên khu đô thị")
    const updated: LocationArea = {
      ...existing,
      areaName: areaNameInput,
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        areas: state.areas.map((a) => (a.id === updated.id ? updated : a)),
      },
    }
  }

  if (input.fromComs) {
    if (!areaIdInput) throw new Error("Vui lòng nhập mã khu đô thị")
    if (!plantIdInput) throw new Error("Vui lòng nhập mã Ban quản lý")
    if (
      state.areas.some(
        (a) => a.areaId.toLowerCase() === areaIdInput.toLowerCase(),
      )
    ) {
      throw new Error(`Mã khu đô thị ${areaIdInput} đã tồn tại`)
    }
    const created: LocationArea = {
      id: `area-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      areaId: areaIdInput.toUpperCase(),
      plantId: plantIdInput,
      areaName: areaNameInput || `Khu đô thị COMS ${areaIdInput.toUpperCase()}`,
      dataSource: "COMS",
      lastSyncedAt: infraNowIso(),
    }
    return {
      created: true,
      record: created,
      state: { ...state, areas: [created, ...state.areas] },
    }
  }

  if (!areaNameInput) throw new Error("Vui lòng nhập tên khu đô thị")
  const generatedAreaId = nextSequentialCode(
    "KDT-SYS",
    state.areas.map((a) => a.areaId),
  )
  const created: LocationArea = {
    id: `area-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    areaId: generatedAreaId,
    plantId: "",
    areaName: areaNameInput,
    dataSource: "SYSTEM",
  }
  return {
    created: true,
    record: created,
    state: { ...state, areas: [created, ...state.areas] },
  }
}

export function deleteLocationArea(state: InfraState, areaRecordId: string): InfraState {
  const area = state.areas.find((a) => a.id === areaRecordId)
  if (!area) return state
  if (area.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không xoá tay")
  }
  const inUse =
    state.blocks.some((b) => b.areaId === area.areaId) ||
    state.floors.some((f) => f.areaId === area.areaId) ||
    state.units.some((u) => u.areaId === area.areaId)
  if (inUse) {
    throw new Error(
      `Không xoá được ${area.areaName} vì còn tòa/phân khu, tầng/đường hoặc căn hộ trực thuộc`,
    )
  }
  return {
    ...state,
    areas: state.areas.filter((a) => a.id !== areaRecordId),
  }
}

export function saveLocationBlock(
  state: InfraState,
  input: {
    id?: string
    areaId: string
    blockCode: string
    blockName: string
    blockType: LocationBlockType
  },
): { state: InfraState; record: LocationBlock; created: boolean } {
  const area = state.areas.find((a) => a.areaId === input.areaId)
  if (!area) throw new Error("Khu đô thị không tồn tại")
  const existing = input.id ? state.blocks.find((b) => b.id === input.id) : undefined
  if (existing && existing.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không sửa tay")
  }
  const blockCode = input.blockCode.trim()
  const blockName = input.blockName.trim()
  if (!blockCode) throw new Error("Vui lòng nhập mã tòa/phân khu")
  if (!blockName) throw new Error("Vui lòng nhập tên tòa/phân khu")
  if (
    state.blocks.some(
      (b) =>
        b.id !== input.id &&
        b.areaId === input.areaId &&
        b.blockCode.toLowerCase() === blockCode.toLowerCase(),
    )
  ) {
    throw new Error(`Mã tòa/phân khu ${blockCode} đã có trong khu đô thị`)
  }
  if (existing) {
    const oldCode = existing.blockCode
    const updated: LocationBlock = {
      ...existing,
      blockCode,
      blockName,
      blockType: input.blockType,
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        blocks: state.blocks.map((b) => (b.id === updated.id ? updated : b)),
        floors:
          oldCode !== blockCode
            ? state.floors.map((f) =>
                f.areaId === existing.areaId && f.blockCode === oldCode
                  ? { ...f, blockCode }
                  : f,
              )
            : state.floors,
        units:
          oldCode !== blockCode
            ? state.units.map((u) =>
                u.areaId === existing.areaId && u.blockCode === oldCode
                  ? { ...u, blockCode, blockType: input.blockType }
                  : u,
              )
            : state.units,
      },
    }
  }
  const created: LocationBlock = {
    id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    blockCode,
    blockName,
    areaId: area.areaId,
    plantId: area.plantId,
    blockType: input.blockType,
    dataSource: "SYSTEM",
  }
  return {
    created: true,
    record: created,
    state: { ...state, blocks: [...state.blocks, created] },
  }
}

export function deleteLocationBlock(state: InfraState, blockRecordId: string): InfraState {
  const block = state.blocks.find((b) => b.id === blockRecordId)
  if (!block) return state
  if (block.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không xoá tay")
  }
  const inUse =
    state.floors.some(
      (f) => f.areaId === block.areaId && f.blockCode === block.blockCode,
    ) ||
    state.units.some(
      (u) => u.areaId === block.areaId && u.blockCode === block.blockCode,
    )
  if (inUse) {
    throw new Error(
      `Không xoá được ${block.blockName} vì còn tòa/phân khu, tầng/đường hoặc căn hộ trực thuộc`,
    )
  }
  return {
    ...state,
    blocks: state.blocks.filter((b) => b.id !== blockRecordId),
  }
}

export function saveLocationFloor(
  state: InfraState,
  input: {
    id?: string
    areaId: string
    blockCode: string
    floorCode: string
    floorName: string
    description: string
  },
): { state: InfraState; record: LocationFloor; created: boolean } {
  const existing = input.id ? state.floors.find((f) => f.id === input.id) : undefined
  if (existing && existing.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không sửa tay")
  }
  const floorName = input.floorName.trim()
  const floorCode = input.floorCode.trim()
  const description = input.description.trim()
  if (!floorName) throw new Error("Vui lòng nhập tên tầng/đường")
  if (
    state.floors.some(
      (f) =>
        f.id !== input.id &&
        f.areaId === input.areaId &&
        f.blockCode === input.blockCode &&
        f.floorName.toLowerCase() === floorName.toLowerCase(),
    )
  ) {
    throw new Error(`Tầng/đường ${floorName} đã có trong tòa/phân khu`)
  }
  if (existing) {
    const updated: LocationFloor = {
      ...existing,
      floorCode,
      floorName,
      description,
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        floors: state.floors.map((f) => (f.id === updated.id ? updated : f)),
      },
    }
  }
  const generatedFloorId = nextSequentialCode(
    `FL-${input.blockCode.replace(/[^A-Za-z0-9]/g, "")}`,
    state.floors.map((f) => f.floorId),
  )
  const created: LocationFloor = {
    id: `fl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    floorId: generatedFloorId,
    floorCode,
    floorName,
    areaId: input.areaId,
    blockCode: input.blockCode,
    description,
    dataSource: "SYSTEM",
  }
  return {
    created: true,
    record: created,
    state: { ...state, floors: [...state.floors, created] },
  }
}

export function deleteLocationFloor(state: InfraState, floorRecordId: string): InfraState {
  const floor = state.floors.find((f) => f.id === floorRecordId)
  if (!floor) return state
  if (floor.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không xoá tay")
  }
  if (state.units.some((u) => u.floorId === floor.floorId)) {
    throw new Error(
      `Không xoá được ${floor.floorName} vì còn tòa/phân khu, tầng/đường hoặc căn hộ trực thuộc`,
    )
  }
  return {
    ...state,
    floors: state.floors.filter((f) => f.id !== floorRecordId),
  }
}

export function saveLocationUnit(
  state: InfraState,
  input: {
    id?: string
    unitCode: string
    unitName: string
    areaId: string
    blockCode: string
    floorId: string
    description: string
  },
): { state: InfraState; record: LocationUnit; created: boolean } {
  const existing = input.id ? state.units.find((u) => u.id === input.id) : undefined
  if (existing && existing.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không sửa tay")
  }
  const unitCode = input.unitCode.trim()
  const unitName = input.unitName.trim()
  const description = input.description.trim()
  if (!unitCode) throw new Error("Vui lòng nhập mã căn hộ")
  if (!unitName) throw new Error("Vui lòng nhập tên căn hộ")
  if (!input.blockCode || !input.areaId) {
    throw new Error("Vui lòng chọn tòa/phân khu")
  }
  if (!input.floorId) throw new Error("Vui lòng chọn tầng/đường")
  const block = blockByKey(state, input.areaId, input.blockCode)
  if (!block) throw new Error("Tòa/phân khu không thuộc khu đô thị đã chọn")
  const floor = state.floors.find(
    (f) =>
      f.floorId === input.floorId &&
      f.areaId === input.areaId &&
      f.blockCode === input.blockCode,
  )
  if (!floor) throw new Error("Tầng/đường không hợp lệ")
  if (
    state.units.some(
      (u) =>
        u.id !== input.id &&
        u.areaId === input.areaId &&
        u.unitCode.toLowerCase() === unitCode.toLowerCase(),
    )
  ) {
    throw new Error(`Mã căn hộ ${unitCode} đã có trong khu đô thị`)
  }
  if (existing) {
    const updated: LocationUnit = {
      ...existing,
      unitCode,
      unitName,
      description,
    }
    return {
      created: false,
      record: updated,
      state: {
        ...state,
        units: state.units.map((u) => (u.id === updated.id ? updated : u)),
      },
    }
  }
  const created: LocationUnit = {
    id: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    unitCode,
    unitName,
    areaId: input.areaId,
    blockCode: input.blockCode,
    floorId: input.floorId,
    blockType: block.blockType,
    dataSource: "SYSTEM",
    description,
  }
  return {
    created: true,
    record: created,
    state: { ...state, units: [created, ...state.units] },
  }
}

export function deleteLocationUnit(state: InfraState, unitId: string): InfraState {
  const unit = state.units.find((u) => u.id === unitId)
  if (!unit) return state
  if (unit.dataSource === "COMS") {
    throw new Error("Dữ liệu đồng bộ từ COMS, không xoá tay")
  }
  return {
    ...state,
    units: state.units.filter((u) => u.id !== unitId),
  }
}

export function syncLocationFromComs(
  state: InfraState,
  node: LocationTreeNode,
  scope: "all" | "children",
): { state: InfraState; message: string } {
  const plan = planLocationSync(node, scope)
  if (!plan.canSync) {
    throw new Error(plan.reason || "Không thể đồng bộ từ COMS")
  }
  const now = infraNowIso()
  const name =
    node.level === "area"
      ? node.area.areaName
      : node.level === "block"
        ? node.block.blockName
        : node.floor.floorName
  const label =
    plan.level === "all"
      ? `Đã đồng bộ tòa/phân khu, tầng/đường và căn hộ của ${name} từ COMS.`
      : plan.level === "blocks"
        ? `Đã đồng bộ tòa/phân khu của ${name} từ COMS.`
        : plan.level === "floors"
          ? `Đã đồng bộ tầng/đường của ${name} từ COMS.`
          : `Đã đồng bộ căn hộ của ${name} từ COMS.`
  return {
    message: label,
    state: {
      ...state,
      areas: state.areas.map((a) =>
        a.areaId === node.area.areaId ? { ...a, lastSyncedAt: now } : a,
      ),
    },
  }
}
