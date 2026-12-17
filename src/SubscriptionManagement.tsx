import ManagementListTable, { type SubscriptionRowPaymentInfo } from "./ManagementListTable"
import CardLookupMultiFilter from "./CardLookupMultiFilter"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPChipSingleSelect,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"
import SubscriberRegistration from "./SubscriberRegistration"
import CustomerFormFields from "./CustomerFormFields"
import CustomerAuditDrawer from "./CustomerAuditDrawer"
import CustomerImportModal, { triggerWorkbookDownload } from "./CustomerImportModal"
import { updateRegistrationDraft } from "./subscription-model"
import { EntityPicker, RelationChoices } from "./ManagementPickers"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  Check,
  CreditCard,
  DatabaseZap,
  Download,
  FileText,
  History,
  ListFilter,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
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
import {
  customerGroups,
  date,
  estates,
  fmt,
  normalize,
  today,
  vehicles,
} from "./data"
import type { Card } from "./data"
import type { OperationState } from "./operations-model"
import { parkingRoles, vnToday } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import {
  normalizeSubscriptionFees,
  resolveSubscriptionMonthlyFee,
  subscriptionFeeTaxSplit,
} from "./revenue-subscription-fees"
import type { SubscriptionFeeRule } from "./revenue-subscription-fees"
import { lookupCardStatus } from "./report-model"
import { findCustomerArea } from "./customer-location"
import { customerPermissions } from "./customer-permissions"
import {
  applyCustomerImportRows,
  buildCustomerExportRows,
  customerExportFileName,
} from "./customer-transfer"
import type { CustomerImportRawRow } from "./customer-transfer"
import {
  changeSubscriberState,
  customerHistory,
  customerSubscriptionGroup,
  controlModes,
  defaultControlMode,
  deleteManagedVehicle,
  deleteSubscriber,
  directoryOf,
  issueSubscriberCard,
  managementParks,
  plateModes,
  vehicleBrands,
  parseManagementRelation,
  saveManagedCustomer,
  saveManagedService,
  saveManagedVehicle,
  saveSubscriberRegistration,
  subscriberHistory,
  subscriberRequiresCard,
  subscriptionCardFits,
  subscriptionPlateMode,
  subscriptionTypes,
  serviceMatchesScope,
  profileUsesCard,
  profileRfidVehicle,
  profileUsesUhf,
  subscriberCards,
  subscriberInput,
  subscriptionStates,
  setSubscriptionMonthPayment,
  subscriptionCoversMonth,
  subscriptionMonthPaymentState,
  subscriptionPaymentMethods,
} from "./subscription-model"
import type {
  ManagedCustomer,
  ManagedService,
  ManagedVehicle,
  ManagementScreen,
  SubscriberInput,
  SubscriptionChangeAction,
  SubscriptionPaymentMethod,
  SubscriptionState,
} from "./subscription-model"
import {
  applySubscriptionImportRows,
  buildSubscriptionExportRows,
  buildSubscriptionImportDemoRows,
  buildSubscriptionImportTemplateRows,
  parseSubscriptionImportRecords,
  validateSubscriptionImportRows,
} from "./subscription-transfer"
import type { SubscriptionImportRawRow } from "./subscription-transfer"
import { buildVehicleExportRows } from "./vehicle-transfer"
import VehicleImportModal from "./VehicleImportModal"
import "./subscription-management.css"
import CustomerFaces from "./CustomerFaces"
import {
  vehicleVariantLabel,
  vehicleChoiceOptions,
  vehicleListTypeOptions,
  vehicleTypeSelectValue,
  matchesVehicleChoices,
} from "./vehicle-energy"
import {
  controlRequiresPlate,
  issuanceStates,
  plateFreeControlMessage,
  requiresPlateFreeControl,
  subscriberEnergies,
  subscriptionCardState,
  subscriptionIdentificationMissing,
  subscriptionPlateControlConflict,
} from "./subscription-model"
type Editor = { kind: "customer"; value: ManagedCustomer } | {
  kind: "vehicle"
  value: ManagedVehicle
} | { kind: "service"; value: ManagedService } | {
  kind: "subscriber"
  value: SubscriberInput
} | {
  kind: "issue"
  value: { id: string; parkId: string; cardId: string; reason: string }
} | {
  kind: "status"
  value: { id: string; status: SubscriptionState; reason: string }
} | {
  kind: "delete"
  value: { id: string; reason: string }
}
type ImportModalState = {
  estate: string
  fileName: string
  fileError: string
  busy: boolean
  rows: SubscriptionImportRawRow[]
  tab: "all" | "valid" | "error"
}
type PaymentEditorState = {
  id: string
  month: string
  paid: boolean
  amount: number
  vatRate: number
  method: SubscriptionPaymentMethod
  paidDay: string
  reference: string
  note: string
  ruleCode?: string
}
interface CustomerTransferTask {
  id: string
  kind: "import" | "export"
  title: string
  status: "running" | "done"
  detail: string
  download?: () => void
}
type Related = { kind: "customer" | "vehicle" | "service"; id: string }
const titles = {
  subscriptions: "Danh sách thuê bao",
  customers: "Khách hàng",
  vehicles: "Danh sách xe",
  services: "Danh sách dịch vụ",
}
const descriptions = {
  subscriptions:
    "Thuê bao tháng và VIP dùng chung hồ sơ khách hàng, phương tiện và gói dịch vụ theo bãi.",
  customers:
    "Hồ sơ khách hàng dùng chung. Hỗ trợ đồng bộ cư dân AC, tải lên/xuất file, quản lý khuôn mặt và lịch sử thay đổi.",
  vehicles:
    "Thông tin phương tiện dùng chung cho thuê bao tháng và danh sách biển số VIP.",
  services:
    "Quản lý dịch vụ theo bãi xe, loại phương tiện và chế độ kiểm soát để đăng ký thuê bao.",
}
const groupTitles = {
  subscriptions: "Quản lý thuê bao",
  customers: "Khách hàng",
  vehicles: "Quản lý xe",
  services: "Dịch vụ",
}
const estateOptions = estates.map((estate) => ({
  value: estate.id,
  label: estate.name,
}))
const SUBSCRIPTION_SORTABLE_COLUMNS = ["id", "createdAt", "updatedAt"] as const
const VEHICLE_SORTABLE_COLUMNS = [
  "plate",
  "rfid",
  "estate",
  "vehicle",
  "brand",
  "color",
  "voucher",
  "linked",
  "id",
  "createdAt",
  "updatedAt",
] as const
const emptyExtraFilters = {
  customerStatus: "",
  customerFace: "",
  customerSource: "",
  group: [] as string[],
  brand: [] as string[],
  voucher: [] as string[],
  service: [] as string[],
  plateMode: [] as string[],
  paymentStatus: [] as string[],
}
/** Multi-select filter: no choice means every value; otherwise match any chosen value. */
const anyOf = (chosen: readonly string[], value: string) =>
  !chosen.length || chosen.includes(value)
const emptyFilters = {
  search: "",
  estate: [] as string[],
  status: [] as string[],
  kind: [] as string[],
  vehicleChoices: [] as string[],
  issuance: [] as string[],
  park: [] as string[],
  ...emptyExtraFilters,
}
const emptyCustomer = (estate = "", group = "Chưa phân nhóm"): ManagedCustomer => ({
  id: "",
  estate,
  name: "",
  group,
  contract: "",
  contractEnd: "",
  areaId: "",
  block: "",
  phone: "",
  email: "",
  identity: "",
  apartment: "",
  address: "",
  registerId: "",
  registerIp: "",
  active: true,
  source: "Hệ thống",
  note: "",
})
const emptyVehicle = (estate = "", vehicle = "Ô tô"): ManagedVehicle => ({
  rfid: "",
  energy: "",
  id: "",
  estate,
  plate: "",
  vehicle,
  brand: "",
  color: "",
  active: true,
  note: "",
})
const emptyService = (): ManagedService => ({
  energy: "",
  id: "",
  parkIds: [],
  name: "",
  vehicle: "Ô tô",
  category: "Thuê bao",
  control: defaultControlMode,
  pricing: "Theo tháng",
  price: 0,
  active: true,
  note: "",
})
const emptySubscriber = (): SubscriberInput => ({
  energy: "",
  id: "",
  estate: "",
  customerId: "",
  members: [],
  vehicleIds: [],
  vehicle: "Ô tô",
  noPlate: false,
  anyPlate: false,
  lots: [],
  status: "Đang hoạt động",
  type: "Thuê bao tháng",
  group: "",
  contract: "",
  contractEnd: "",
  from: today,
  to: "",
  note: "",
})
const tone = (status: string) =>
  status === "Đang hoạt động"
    ? "green"
    : status === "Đã hủy"
      ? "red"
      : status === "Hết hạn"
        ? "amber"
        : "neutral"
const historyActionTone = (action: SubscriptionChangeAction) =>
  action === "Tạo mới" || action === "Kích hoạt lại"
    ? "green"
    : action === "Hủy thuê bao" || action === "Xóa thuê bao"
      ? "red"
      : action === "Tạm ngừng"
        ? "amber"
        : "blue"
function AuditInformation({
  record,
}: {
  record: {
    createdAt?: string
    createdBy?: string
    updatedAt?: string
    updatedBy?: string
  }
}) {
  const format = (v?: string) =>
    v
      ? new Date(v).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
      : "Chưa ghi nhận"
  return (
    <div className="sm-detail-grid sm-audit">
      {[
        ["Người tạo", record.createdBy],
        ["Ngày tạo", format(record.createdAt)],
        ["Người cập nhật", record.updatedBy],
        ["Cập nhật cuối", format(record.updatedAt)],
      ].map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value || "Chưa ghi nhận"}</strong>
        </div>
      ))}
    </div>
  )
}
export default function SubscriptionManagement({
  screen,
  state,
  access,
  parkingLots,
  subscriptionFees,
  onChange,
  onNavigate,
  onCard,
  notify,
  onDirty,
  focusId,
  onFocused,
}: {
  screen: ManagementScreen
  state: OperationState
  access?: ParkingAccess
  parkingLots?: readonly { id: string; name: string; estateId: string }[]
  subscriptionFees?: readonly SubscriptionFeeRule[]
  onChange: (next: OperationState) => void
  onNavigate: (screen: ManagementScreen, focus?: string) => void
  onCard: (card: Card, subscriberId: string) => void
  notify: (text: string) => void
  onDirty: (dirty: boolean) => void
  focusId: string | null
  onFocused: () => void
}) {
  const directory = useMemo(() => directoryOf(state), [state])
  const customerPerms = useMemo(() => customerPermissions(access), [access])
  const actorName = parkingRoles[access?.role ?? "admin"]
  const [customerFaceBusy, setCustomerFaceBusy] = useState(false)
  const [customerImportOpen, setCustomerImportOpen] = useState(false)
  const [customerAuditId, setCustomerAuditId] = useState<string | null>(null)
  const [acAutoOpen, setAcAutoOpen] = useState(false)
  const [acSyncedResident, setAcSyncedResident] = useState("")
  const [customerTransferTasks, setCustomerTransferTasks] = useState<CustomerTransferTask[]>([])
  const customers = useMemo(
    () => new Map(directory.customers.map((row) => [row.id, row])),
    [directory],
  )
  const vehicleMap = useMemo(
    () => new Map(directory.vehicles.map((row) => [row.id, row])),
    [directory],
  )
  const services = useMemo(
    () => new Map(directory.services.map((row) => [row.id, row])),
    [directory],
  )
  const profiles = useMemo(
    () => new Map(directory.profiles.map((row) => [row.id, row])),
    [directory],
  )
  const cards = useMemo(
    () => subscriberCards(state),
    [state.cards, state.subscriptions],
  )
  const [search, setSearch] = useState("")
  const [estate, setEstate] = useState<string[]>([])
  const [status, setStatus] = useState<string[]>([])
  const [kind, setKind] = useState<string[]>([])
  const [vehicleChoices, setVehicleChoices] = useState<string[]>([])
  const [issuance, setIssuance] = useState<string[]>([])
  const [park, setPark] = useState<string[]>([])
  const [scopeNotice, setScopeNotice] = useState("")
  const [extraFilters, setExtraFilters] = useState(emptyExtraFilters)
  const [appliedFilters, setAppliedFilters] = useState(emptyFilters)
  const [filterOpen, setFilterOpen] = useState(false)
  const draftFilters = {
    search,
    estate,
    status,
    kind,
    vehicleChoices,
    issuance,
    park,
    ...extraFilters,
  }
  function syncDraftFromApplied() {
    setEstate(appliedFilters.estate)
    setStatus(appliedFilters.status)
    setKind(appliedFilters.kind)
    setVehicleChoices(appliedFilters.vehicleChoices)
    setIssuance(appliedFilters.issuance)
    setPark(appliedFilters.park)
    setScopeNotice("")
    setExtraFilters({
      customerStatus: appliedFilters.customerStatus,
      customerFace: appliedFilters.customerFace,
      customerSource: appliedFilters.customerSource,
      group: appliedFilters.group,
      brand: appliedFilters.brand,
      voucher: appliedFilters.voucher,
      service: appliedFilters.service,
      plateMode: appliedFilters.plateMode,
      paymentStatus: appliedFilters.paymentStatus,
    })
  }
  function resetSheetDraft() {
    setEstate([])
    setStatus([])
    setKind([])
    setVehicleChoices([])
    setIssuance([])
    setPark([])
    setScopeNotice("")
    setExtraFilters(emptyExtraFilters)
  }
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [subscriptionSort, setSubscriptionSort] = useState<{
    key: string
    dir: "asc" | "desc"
  } | null>(null)
  const [vehicleSort, setVehicleSort] = useState<{
    key: string
    dir: "asc" | "desc"
  } | null>(null)
  const [vehicleImportOpen, setVehicleImportOpen] = useState(false)
  const [deleteVehicleTarget, setDeleteVehicleTarget] =
    useState<ManagedVehicle | null>(null)
  const [deleteVehicleError, setDeleteVehicleError] = useState("")
  const [related, setRelated] = useState<Related | null>(null)
  const [detail, setDetail] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<"info" | "payments" | "history">("info")
  const [billingMonth, setBillingMonth] = useState(() => vnToday().slice(0, 7))
  const [paymentEditor, setPaymentEditor] = useState<PaymentEditorState | null>(null)
  const [paymentError, setPaymentError] = useState("")
  const [editor, setEditor] = useState<Editor | null>(null)
  const [importModal, setImportModal] = useState<ImportModalState | null>(null)
  const [exporting, setExporting] = useState(false)
  const importFileRef = useRef<HTMLInputElement>(null)
  const [parentEditor, setParentEditor] = useState<Extract<Editor, {
    kind: "subscriber"
  }> | null>(null)
  const [dirty, setDirty] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [error, setError] = useState("")
  const errorRef = useRef<HTMLParagraphElement>(null)
  const [cardQuery, setCardQuery] = useState("")
  useEffect(() => {
    setDetailTab("info")
  }, [detail])
  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])
  useEffect(() => {
    onDirty(!!parentEditor || (!!editor && dirty) || !!importModal?.rows.length)
    return () => onDirty(false)
  }, [editor, dirty, parentEditor, importModal, onDirty])
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (dirty || parentEditor) {
        event.preventDefault()
        event.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", leave)
    return () => window.removeEventListener("beforeunload", leave)
  }, [dirty, parentEditor])
  useEffect(() => {
    setSearch("")
    setAppliedFilters(emptyFilters)
    setExtraFilters(emptyExtraFilters)
    setEstate([])
    setStatus([])
    setKind([])
    setVehicleChoices([])
    setIssuance([])
    setPark([])
    setScopeNotice("")
    setPage(1)
    setPageSize(20)
    setSubscriptionSort(null)
    setVehicleSort(null)
    setVehicleImportOpen(false)
    setCustomerImportOpen(false)
    setCustomerAuditId(null)
    setAcAutoOpen(false)
    setAcSyncedResident("")
    setDeleteVehicleTarget(null)
    setDeleteVehicleError("")
    setRelated(null)
    setDetail(null)
    setDetailTab("info")
    setEditor(null)
    setImportModal(null)
    setDirty(false)
    setParentEditor(null)
  }, [screen])
  useEffect(() => {
    if (!focusId) return
    const relation = parseManagementRelation(focusId)
    if (relation) setRelated(relation)
    else setDetail(focusId)
    onFocused()
  }, [screen, focusId])
  useEffect(() => {
    setPage(1)
  }, [appliedFilters, related])
  function open(next: Editor) {
    setEditor(next)
    setError("")
    setDirty(false)
    setCardQuery("")
    setDetail(null)
  }
  function change(patch: object) {
    setEditor((old) => {
      if (!old) return old
      if (old.kind !== "subscriber")
        return { ...old, value: { ...old.value, ...patch } } as Editor
      const next = updateRegistrationDraft(state, old.value, patch)
      return { kind: "subscriber", value: next }
    })
    setDirty(true)
    setError("")
  }
  function closeEditor() {
    if (dirty) setDiscard(true)
    else finishClose()
  }
  function finishClose() {
    setEditor(parentEditor)
    setParentEditor(null)
    setDirty(!!parentEditor)
    setDiscard(false)
    setError("")
    setAcAutoOpen(false)
    setAcSyncedResident("")
  }
  function newRecord() {
    if (screen === "customers" && !customerPerms.create) return
    const defaultCustomerEstate =
      customerPerms.scopedEstate ||
      (appliedFilters.estate.length === 1 ? appliedFilters.estate[0] : "")
    setAcAutoOpen(false)
    setAcSyncedResident("")
    open(
      screen === "customers"
        ? { kind: "customer", value: emptyCustomer(defaultCustomerEstate) }
        : screen === "vehicles"
          ? { kind: "vehicle", value: emptyVehicle(appliedFilters.estate.length === 1 ? appliedFilters.estate[0] : "") }
          : screen === "services"
            ? { kind: "service", value: emptyService() }
            : { kind: "subscriber", value: emptySubscriber() },
    )
  }
  function newCustomerFromAc() {
    if (!customerPerms.acSync || !customerPerms.create) return
    const defaultCustomerEstate =
      customerPerms.scopedEstate ||
      (appliedFilters.estate.length === 1 ? appliedFilters.estate[0] : "")
    setAcAutoOpen(true)
    setAcSyncedResident("")
    open({
      kind: "customer",
      value: emptyCustomer(defaultCustomerEstate, "Cư dân"),
    })
  }
  function editRecord(id: string) {
    if (screen === "customers") {
      if (!customerPerms.update) {
        setDetail(id)
        return
      }
      const row = customers.get(id)
      if (row) {
        setAcAutoOpen(false)
        setAcSyncedResident("")
        open({ kind: "customer", value: { ...row } })
      }
    }
    if (screen === "vehicles") {
      const row = vehicleMap.get(id)
      if (row) open({ kind: "vehicle", value: { ...row } })
    }
    if (screen === "services") {
      const row = services.get(id)
      if (row) open({ kind: "service", value: { ...row } })
    }
    if (screen === "subscriptions") {
      const row = subscriberInput(state, id)
      if (row) open({ kind: "subscriber", value: row })
    }
  }
  function issue(id: string) {
    const profile = profiles.get(id)
    open({
      kind: "issue",
      value: {
        id,
        parkId: profile?.lots.find((lot) => lot.active)?.parkId ?? "",
        cardId: "",
        reason: "",
      },
    })
  }
  function openStateModal(id: string, presetStatus?: SubscriptionState) {
    const profile = profiles.get(id)
    if (!profile || profile.status === "Đã hủy") return
    const fallbackStatus: SubscriptionState =
      profile.status === "Đang hoạt động" ? "Tạm ngừng" : "Đang hoạt động"
    open({
      kind: "status",
      value: {
        id,
        status:
          presetStatus && presetStatus !== profile.status
            ? presetStatus
            : fallbackStatus,
        reason: "",
      },
    })
  }
  function openDeleteModal(id: string) {
    if (screen === "vehicles") {
      const target = vehicleMap.get(id)
      if (target) {
        setDeleteVehicleTarget(target)
        setDeleteVehicleError("")
      }
      return
    }
    if (!profiles.has(id)) return
    open({ kind: "delete", value: { id, reason: "" } })
  }
  function confirmDeleteVehicle() {
    if (!deleteVehicleTarget) return
    try {
      const next = deleteManagedVehicle(state, deleteVehicleTarget.id)
      onChange(next)
      if (detail === deleteVehicleTarget.id) setDetail(null)
      notify(`Đã xóa xe ${deleteVehicleTarget.plate}.`)
      setDeleteVehicleTarget(null)
      setDeleteVehicleError("")
    } catch (caught) {
      setDeleteVehicleError(
        caught instanceof Error ? caught.message : "Không thể xóa xe.",
      )
    }
  }
  function toggleSubscriptionSort(key: string) {
    setSubscriptionSort((current) => {
      if (!current || current.key !== key) return { key, dir: "asc" }
      if (current.dir === "asc") return { key, dir: "desc" }
      return null
    })
    setPage(1)
  }
  function toggleVehicleSort(key: string) {
    setVehicleSort((current) => {
      if (!current || current.key !== key) return { key, dir: "asc" }
      if (current.dir === "asc") return { key, dir: "desc" }
      return null
    })
    setPage(1)
  }
  async function exportVehicles() {
    if (!sortedVehicleRows.length || exporting) return
    setExporting(true)
    try {
      const rows = buildVehicleExportRows(
        state,
        sortedVehicleRows.map((row) => row.id),
      )
      const XLSX = await import("xlsx")
      const book = XLSX.utils.book_new()
      const sheet = XLSX.utils.json_to_sheet(rows)
      sheet["!cols"] = Object.keys(rows[0] || {}).map(() => ({ wch: 22 }))
      XLSX.utils.book_append_sheet(book, sheet, "DanhSachXe")
      XLSX.writeFile(
        book,
        `VParking_DanhSachXe_${today.replace(/-/g, "")}.xlsx`,
      )
      notify(`Đã xuất ${fmt(rows.length)} xe ra tệp Excel.`)
    } catch {
      notify("Không thể xuất tệp Excel. Vui lòng thử lại.")
    } finally {
      setExporting(false)
    }
  }
  async function writeExcel(name: string, rows: Record<string, string>[]) {
    const XLSX = await import("xlsx")
    const book = XLSX.utils.book_new()
    const sheet = XLSX.utils.json_to_sheet(rows)
    sheet["!cols"] = Object.keys(rows[0] || {}).map(() => ({ wch: 24 }))
    XLSX.utils.book_append_sheet(book, sheet, "ThueBao")
    XLSX.writeFile(book, `VParking_${name}_${today.replace(/-/g, "")}.xlsx`)
  }
  async function exportSubscriptions() {
    if (!sortedSubscriberRows.length || exporting) return
    setExporting(true)
    try {
      const rows = buildSubscriptionExportRows(
        state,
        sortedSubscriberRows.map((row) => row.id),
      )
      await writeExcel("DanhSachThueBao", rows)
      notify(`Đã xuất ${fmt(rows.length)} thuê bao ra tệp Excel.`)
    } catch {
      notify("Không thể xuất tệp Excel. Vui lòng thử lại.")
    } finally {
      setExporting(false)
    }
  }
  async function readSubscriptionImportFile(file?: File) {
    if (!file || !importModal) return
    setImportModal((prev) => (prev ? { ...prev, fileError: "", busy: true } : prev))
    try {
      const isCsv = /\.csv$/i.test(file.name)
      const isExcel = /\.(xlsx|xls)$/i.test(file.name)
      if (!isExcel && !isCsv)
        throw new Error("Chỉ nhận tệp Excel (.xlsx, .xls) hoặc .csv.")
      if (file.size > 10 * 1024 * 1024)
        throw new Error("Tệp vượt quá dung lượng tối đa 10 MB.")
      const data = await file.arrayBuffer()
      if (isExcel) {
        const bytes = new Uint8Array(data)
        if (
          !(
            (bytes[0] === 0x50 && bytes[1] === 0x4b) ||
            (bytes[0] === 0xd0 && bytes[1] === 0xcf)
          )
        )
          throw new Error("Nội dung tệp không phải tệp Excel hợp lệ.")
      }
      const XLSX = await import("xlsx")
      const book = isCsv
        ? XLSX.read(new TextDecoder("utf-8").decode(data), { type: "string" })
        : XLSX.read(data, { type: "array" })
      const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        book.Sheets[book.SheetNames[0]],
        { defval: "", raw: false },
      )
      const parsed = parseSubscriptionImportRecords(records)
      if (!parsed.length)
        throw new Error(
          "Tệp chưa có dòng dữ liệu hợp lệ. Hãy tải tệp mẫu để đúng định dạng cột.",
        )
      if (parsed.length > 5000)
        throw new Error("Mỗi lần nhập tối đa 5.000 thuê bao. Vui lòng chia nhỏ tệp.")
      setImportModal((prev) =>
        prev
          ? {
              ...prev,
              fileName: file.name,
              fileError: "",
              busy: false,
              rows: parsed,
              tab: "all",
            }
          : prev,
      )
    } catch (caught) {
      setImportModal((prev) =>
        prev
          ? {
              ...prev,
              fileName: "",
              rows: [],
              busy: false,
              fileError:
                caught instanceof Error
                  ? caught.message
                  : "Không thể đọc tệp tải lên.",
            }
          : prev,
      )
    } finally {
      if (importFileRef.current) importFileRef.current.value = ""
    }
  }
  function confirmSubscriptionImport() {
    if (!importModal || !importModal.rows.length) return
    const result = applySubscriptionImportRows(
      state,
      importModal.estate,
      importModal.rows,
      importModal.fileName || "DanhSachThueBao.xlsx",
    )
    if (!result.imported) {
      setImportModal((prev) =>
        prev
          ? { ...prev, fileError: "Chưa có dòng hợp lệ nào để nhập vào hệ thống." }
          : prev,
      )
      return
    }
    onChange(result.state)
    setImportModal(null)
    notify(
      `Đã nhập ${fmt(result.imported)} thuê bao (${result.created} tạo mới, ${result.updated} cập nhật${result.skipped ? `, bỏ qua ${result.skipped} dòng lỗi` : ""}).`,
    )
  }
  function exportCustomers() {
    if (!customerPerms.exportFile || !customerRows.length) return
    const reqId = `REQ-${Date.now().toString(36).toUpperCase().slice(-6)}`
    const snapshotIds = customerRows.map((row) => row.id)
    const fileName = customerExportFileName()
    setCustomerTransferTasks((prev) => [
      {
        id: reqId,
        kind: "export",
        title: "Tải xuống danh sách khách hàng",
        status: "running",
        detail: `Mã tác vụ ${reqId} · Đang tổng hợp ${fmt(snapshotIds.length)} khách hàng theo bộ lọc hiện tại…`,
      },
      ...prev.slice(0, 3),
    ])
    window.setTimeout(() => {
      const rows = buildCustomerExportRows(state, snapshotIds)
      const download = () => triggerWorkbookDownload({ KhachHang: rows }, fileName)
      download()
      setCustomerTransferTasks((prev) =>
        prev.map((task) =>
          task.id === reqId
            ? {
                ...task,
                status: "done",
                detail: `Mã tác vụ ${reqId} · Đã xuất ${fmt(rows.length)} khách hàng (${fileName}).`,
                download,
              }
            : task,
        ),
      )
      notify(`Đã tải xuống ${fmt(rows.length)} khách hàng (${fileName}).`)
    }, 450)
  }
  function handleCustomerImportConfirm(
    estateId: string,
    rows: CustomerImportRawRow[],
    fileName: string,
  ) {
    setCustomerImportOpen(false)
    const reqId = `REQ-${Date.now().toString(36).toUpperCase().slice(-6)}`
    setCustomerTransferTasks((prev) => [
      {
        id: reqId,
        kind: "import",
        title: "Tải lên danh sách khách hàng",
        status: "running",
        detail: `Mã tác vụ ${reqId} · Đang xử lý ${fmt(rows.length)} dòng từ ${fileName || "tệp Excel"}…`,
      },
      ...prev.slice(0, 3),
    ])
    window.setTimeout(() => {
      const result = applyCustomerImportRows(state, estateId, rows, fileName, actorName)
      onChange(result.state)
      const summary = `Thành công ${fmt(result.imported)}/${fmt(result.checked.length)} dòng (${result.created} tạo mới, ${result.updated} cập nhật${result.skipped ? `, bỏ qua ${result.skipped} dòng lỗi` : ""}).`
      setCustomerTransferTasks((prev) =>
        prev.map((task) =>
          task.id === reqId
            ? {
                ...task,
                status: "done",
                detail: `Mã tác vụ ${reqId} · ${summary}`,
              }
            : task,
        ),
      )
      notify(`Đã tải lên danh sách khách hàng: ${summary}`)
    }, 550)
  }
  function save() {
    if (!editor || customerFaceBusy) return
    try {
      const isNewCustomer = editor.kind === "customer" && !editor.value.id
      const next =
        editor.kind === "customer"
          ? saveManagedCustomer(state, editor.value, {
              actor: actorName,
              auditAction: isNewCustomer && acSyncedResident ? "Đồng bộ từ AC" : undefined,
              auditReason:
                isNewCustomer && acSyncedResident
                  ? `Điền sẵn từ AC (${acSyncedResident})`
                  : undefined,
            })
          : editor.kind === "vehicle"
            ? saveManagedVehicle(state, editor.value)
            : editor.kind === "service"
              ? saveManagedService(state, editor.value)
              : editor.kind === "subscriber"
                ? saveSubscriberRegistration(state, editor.value)
                : editor.kind === "issue"
                  ? issueSubscriberCard(
                      state,
                      editor.value.id,
                      editor.value.cardId,
                      editor.value.parkId,
                      editor.value.reason,
                    )
                  : editor.kind === "delete"
                    ? deleteSubscriber(state, editor.value.id, editor.value.reason)
                    : changeSubscriberState(
                        state,
                        editor.value.id,
                        editor.value.status,
                        editor.value.reason,
                      )
      onChange(next)
      const savedSubscriber =
        editor.kind === "subscriber"
          ? (directoryOf(next).profiles.find(
              (row) => row.id === editor.value.id,
            ) ?? directoryOf(next).profiles[0])
          : undefined
      if (
        parentEditor &&
        (editor.kind === "customer" || editor.kind === "vehicle")
      ) {
        const nextDirectory = directoryOf(next)
        const updated = { ...parentEditor.value }
        if (editor.kind === "customer")
          updated.customerId = editor.value.id || nextDirectory.customers[0].id
        else {
          // Editing a vehicle (e.g. adding its RFID) keeps it selected; a new vehicle is added.
          const vehicleId = editor.value.id || nextDirectory.vehicles[0].id
          updated.vehicleIds =
            updated.type === "VIP"
              ? Array.from(new Set([...updated.vehicleIds, vehicleId]))
              : [vehicleId]
        }
        setEditor({ kind: "subscriber", value: updateRegistrationDraft(next, parentEditor.value, updated) })
        setParentEditor(null)
        setDirty(true)
        notify("Đã tạo hồ sơ và chọn vào thuê bao đang đăng ký.")
      } else {
        setEditor(null)
        setDirty(false)
        setAcAutoOpen(false)
        setAcSyncedResident("")
        notify(
          editor.kind === "customer"
            ? editor.value.id
              ? `Đã cập nhật khách hàng ${editor.value.name.trim()}.`
              : `Đã thêm khách hàng ${editor.value.name.trim()}.`
            : editor.kind === "issue"
            ? "Đã cấp thẻ từ kho và cập nhật thuê bao, tra cứu thẻ."
            : editor.kind === "delete"
              ? `Đã xóa thuê bao ${editor.value.id}.`
              : editor.kind === "status"
                ? `Đã chuyển thuê bao ${editor.value.id} sang trạng thái ${editor.value.status}.`
                : savedSubscriber &&
                    subscriptionIdentificationMissing(next, savedSubscriber.id)
                  ? "Đã lưu thuê bao. Cần cấp thẻ hoặc bổ sung ảnh khuôn mặt để hoàn tất nhận diện cho thuê bao này."
                  : "Đã lưu thông tin.",
        )
      }
      setError("")
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Không thể lưu thông tin.",
      )
    }
  }
  function clearFilters() {
    setAppliedFilters(emptyFilters)
    setExtraFilters(emptyExtraFilters)
    setPage(1)
    setIssuance([])
    setSearch("")
    setEstate([])
    setStatus([])
    setKind([])
    setVehicleChoices([])
    setPark([])
    setScopeNotice("")
    setRelated(null)
  }
  const effectiveDraftEstates =
    screen === "customers" && customerPerms.scopedEstate
      ? [customerPerms.scopedEstate]
      : estate
  const parksForScope = (nextEstates: readonly string[]) =>
    managementParks.filter(
      (row) => !nextEstates.length || nextEstates.includes(row.estate),
    )
  const parkOptionLabel = (row: (typeof managementParks)[number]) => {
    const live = parkingLots?.find((l) => l.id === row.id)
    const company = estates.find((e) => e.id === row.estate)
    return live ? `${live.name} · ${company?.short || row.estate}` : row.label
  }
  const normalizedFeeRules = useMemo(
    () => normalizeSubscriptionFees(subscriptionFees),
    [subscriptionFees],
  )
  const subscriptionPaymentMap = useMemo(() => {
    const map = new Map<string, SubscriptionRowPaymentInfo>()
    if (screen !== "subscriptions") return map
    for (const sub of state.subscriptions) {
      const profile = profiles.get(sub.id)
      if (!profile) continue
      if (sub.type !== "Thuê bao tháng") {
        map.set(sub.id, { status: "Không áp dụng", amount: 0, vatRate: 0 })
        continue
      }
      if (!subscriptionCoversMonth(sub, profile, billingMonth)) {
        map.set(sub.id, { status: "Ngoài kỳ hiệu lực", amount: 0, vatRate: 0 })
        continue
      }
      const activeLots = profile.lots.filter((lot) => lot.active)
      const lotIds = (activeLots.length ? activeLots : profile.lots).map((lot) => lot.parkId)
      const energy = subscriberEnergies(directory, profile)[0]
      const fallbackService = services.get((activeLots[0] ?? profile.lots[0])?.serviceId ?? "")
      const fee = resolveSubscriptionMonthlyFee({
        siteIds: lotIds,
        group: sub.group,
        vehicle: profile.vehicle,
        energy,
        month: billingMonth,
        rules: normalizedFeeRules,
        fallbackPrice: fallbackService?.price,
      })
      const resolved = subscriptionMonthPaymentState(
        sub,
        profile,
        billingMonth,
        fee.amount,
        fee.vatRate,
      )
      map.set(sub.id, {
        status:
          resolved.amount === 0 && !resolved.explicit
            ? "Miễn phí"
            : resolved.paid
              ? "Đã thu"
              : "Chưa thu",
        amount: resolved.amount,
        vatRate: resolved.vatRate,
        method: resolved.method,
        paidAt: resolved.paidAt,
        reference: resolved.reference,
        note: resolved.note,
        ruleCode: fee.rule?.code,
      })
    }
    return map
  }, [screen, state.subscriptions, profiles, directory, services, billingMonth, normalizedFeeRules])

  function openPaymentModal(id: string, month = billingMonth) {
    const sub = state.subscriptions.find((row) => row.id === id)
    const profile = profiles.get(id)
    if (!sub || !profile) return
    const activeLots = profile.lots.filter((lot) => lot.active)
    const lotIds = (activeLots.length ? activeLots : profile.lots).map((lot) => lot.parkId)
    const energy = subscriberEnergies(directory, profile)[0]
    const fallbackService = services.get((activeLots[0] ?? profile.lots[0])?.serviceId ?? "")
    const fee = resolveSubscriptionMonthlyFee({
      siteIds: lotIds,
      group: sub.group,
      vehicle: profile.vehicle,
      energy,
      month,
      rules: normalizedFeeRules,
      fallbackPrice: fallbackService?.price,
    })
    const resolved = subscriptionMonthPaymentState(sub, profile, month, fee.amount, fee.vatRate)
    setPaymentError("")
    setPaymentEditor({
      id,
      month,
      paid: resolved.paid ? true : true,
      amount: resolved.amount,
      vatRate: resolved.vatRate,
      method: resolved.method ?? "Chuyển khoản",
      paidDay: resolved.paidAt ? resolved.paidAt.slice(0, 10) : vnToday(),
      reference: resolved.reference ?? "",
      note: resolved.note ?? "",
      ruleCode: fee.rule?.code,
    })
  }

  function savePaymentModal() {
    if (!paymentEditor) return
    try {
      const next = setSubscriptionMonthPayment(state, {
        id: paymentEditor.id,
        month: paymentEditor.month,
        paid: paymentEditor.paid,
        amount: paymentEditor.amount,
        vatRate: paymentEditor.vatRate,
        method: paymentEditor.method,
        paidAt: paymentEditor.paidDay
          ? `${paymentEditor.paidDay}T09:00:00+07:00`
          : undefined,
        reference: paymentEditor.reference,
        note: paymentEditor.note,
        actor: actorName,
      })
      onChange(next)
      const monthLabel = `${paymentEditor.month.slice(5)}/${paymentEditor.month.slice(0, 4)}`
      notify(
        paymentEditor.paid
          ? `Đã ghi nhận thu phí tháng ${monthLabel} cho thuê bao ${paymentEditor.id}.`
          : `Đã chuyển thuê bao ${paymentEditor.id} tháng ${monthLabel} về Chưa thu.`,
      )
      setPaymentEditor(null)
      setPaymentError("")
    } catch (caught) {
      setPaymentError(
        caught instanceof Error ? caught.message : "Không thể cập nhật thu phí tháng.",
      )
    }
  }

  const subscriberRows = state.subscriptions.filter((sub) => {
    const profile = profiles.get(sub.id)
    if (!profile) return false
    const owner = customers.get(profile.customerId)
    const card = cards.get(sub.id)
    if (
      !anyOf(appliedFilters.issuance,
        subscriptionCardState(sub, card, subscriberRequiresCard(directory, profile)))
    )
      return false
    const links =
      related?.kind === "customer"
        ? profile.customerId === related.id ||
          profile.members.includes(related.id)
        : related?.kind === "vehicle"
          ? profile.vehicleIds.includes(related.id)
          : related?.kind === "service"
            ? profile.lots.some((lot) => lot.serviceId === related.id)
            : true
    return (
      links &&
      anyOf(appliedFilters.estate, profile.estate) &&
      anyOf(appliedFilters.status, profile.status) &&
      anyOf(appliedFilters.kind, sub.type) &&
      anyOf(appliedFilters.group, sub.group) &&
      anyOf(appliedFilters.plateMode, subscriptionPlateMode(profile)) &&
      anyOf(
        appliedFilters.paymentStatus,
        subscriptionPaymentMap.get(sub.id)?.status ?? "Ngoài kỳ hiệu lực",
      ) &&
      (!appliedFilters.service.length ||
        profile.lots.some((lot) => appliedFilters.service.includes(lot.serviceId))) &&
      (!appliedFilters.vehicleChoices.length || subscriberEnergies(directory,profile).some(energy => matchesVehicleChoices(profile.vehicle,energy,appliedFilters.vehicleChoices))) &&
      (!appliedFilters.park.length ||
        profile.lots.some((lot) => appliedFilters.park.includes(lot.parkId))) &&
      normalize(
        [
          sub.id,
          owner?.name,
          owner?.phone,
          ...profile.members.flatMap((id) => {
            const member = customers.get(id)
            return [member?.name, member?.phone]
          }),
          sub.plate,
          card?.id,
          ...profile.vehicleIds.map((id) => vehicleMap.get(id)?.rfid),
        ].join(" "),
      ).includes(normalize(appliedFilters.search))
    )
  })
  const sortedSubscriberRows = useMemo(() => {
    if (!subscriptionSort) return subscriberRows
    const { key, dir } = subscriptionSort
    const factor = dir === "desc" ? -1 : 1
    const compareText = (a: string, b: string) => {
      if (!a && !b) return 0
      if (!a) return 1
      if (!b) return -1
      return a.localeCompare(b, "vi", { numeric: true }) * factor
    }
    return [...subscriberRows].sort((a, b) => {
      if (key === "id") return compareText(a.id, b.id)
      const pa = profiles.get(a.id)
      const pb = profiles.get(b.id)
      if (key === "createdAt") return compareText(pa?.createdAt || "", pb?.createdAt || "")
      if (key === "updatedAt") return compareText(pa?.updatedAt || "", pb?.updatedAt || "")
      return 0
    })
  }, [subscriberRows, subscriptionSort, profiles])
  const effectiveCustomerEstates = customerPerms.scopedEstate
    ? [customerPerms.scopedEstate]
    : appliedFilters.estate
  const customerParkEstates = appliedFilters.park.length
    ? Array.from(new Set(appliedFilters.park.map((id) => id.split(":")[0])))
    : []
  const customerRows = directory.customers.filter(
    (row) =>
      anyOf(effectiveCustomerEstates, row.estate) &&
      anyOf(customerParkEstates, row.estate) &&
      (!appliedFilters.customerStatus ||
        String(row.active) === appliedFilters.customerStatus) &&
      (!appliedFilters.customerFace ||
        String(Boolean(row.faces?.length)) === appliedFilters.customerFace) &&
      (!appliedFilters.customerSource ||
        row.source === appliedFilters.customerSource) &&
      anyOf(appliedFilters.group, customerSubscriptionGroup(row)) &&
      normalize(
        [row.id, row.name, row.phone, row.identity].join(" "),
      ).includes(normalize(appliedFilters.search)),
  )
  const managementFilterChips = useMemo(() => {
    const chips: VPActiveFilterChip[] = []
    if (
      !(screen === "customers" && customerPerms.scopedEstate) &&
      appliedFilters.estate.length
    ) {
      chips.push({
        key: "estate",
        label: "Công ty PnL",
        values: appliedFilters.estate.map(
          (id) => estates.find((e) => e.id === id)?.name || id,
        ),
      })
    }
    if (appliedFilters.park.length) {
      chips.push({
        key: "park",
        label: "TTTM/Bãi xe",
        values: appliedFilters.park.map((id) => {
          const found = managementParks.find((p) => p.id === id)
          return found ? parkOptionLabel(found) : id
        }),
      })
    }
    if (screen === "subscriptions" && appliedFilters.kind.length) {
      chips.push({
        key: "kind",
        label: "Loại thuê bao",
        values: appliedFilters.kind,
      })
    }
    if (screen === "services" && appliedFilters.kind.length) {
      chips.push({
        key: "kind",
        label: "Kiểu dịch vụ",
        values: appliedFilters.kind,
      })
    }
    if (
      screen !== "vehicles" &&
      screen !== "customers" &&
      appliedFilters.status.length
    ) {
      chips.push({
        key: "status",
        label: screen === "subscriptions" ? "Trạng thái thuê bao" : "Trạng thái",
        values:
          screen === "subscriptions"
            ? appliedFilters.status
            : appliedFilters.status.map((v) =>
                v === "true" ? "Đang hoạt động" : "Ngừng hoạt động",
              ),
      })
    }
    if (
      (screen === "subscriptions" || screen === "customers") &&
      appliedFilters.group.length
    ) {
      chips.push({
        key: "group",
        label: "Nhóm thuê bao",
        values: appliedFilters.group,
      })
    }
    if (screen !== "customers" && appliedFilters.vehicleChoices.length) {
      const vOpts =
        screen === "vehicles" ? vehicleListTypeOptions() : vehicleChoiceOptions()
      chips.push({
        key: "vehicleChoices",
        label: "Loại phương tiện",
        values: appliedFilters.vehicleChoices.map(
          (v) => vOpts.find((o) => o.value === v)?.label || v,
        ),
      })
    }
    if (screen === "subscriptions" && appliedFilters.service.length) {
      chips.push({
        key: "service",
        label: "Dịch vụ",
        values: appliedFilters.service.map(
          (id) => services.get(id)?.name || id,
        ),
      })
    }
    if (screen === "subscriptions" && appliedFilters.plateMode.length) {
      chips.push({
        key: "plateMode",
        label: "Chế độ biển số",
        values: appliedFilters.plateMode,
      })
    }
    if (screen === "subscriptions" && appliedFilters.issuance.length) {
      chips.push({
        key: "issuance",
        label: "Tình trạng cấp thẻ",
        values: appliedFilters.issuance,
      })
    }
    if (screen === "subscriptions" && appliedFilters.paymentStatus.length) {
      chips.push({
        key: "paymentStatus",
        label: `Thu phí ${billingMonth.slice(5)}/${billingMonth.slice(0, 4)}`,
        values: appliedFilters.paymentStatus,
      })
    }
    if (screen === "customers" && appliedFilters.customerStatus) {
      chips.push({
        key: "customerStatus",
        label: `Trạng thái: ${appliedFilters.customerStatus === "true" ? "Hoạt động" : "Không hoạt động"}`,
      })
    }
    if (screen === "customers" && appliedFilters.customerFace) {
      chips.push({
        key: "customerFace",
        label: `Khuôn mặt: ${appliedFilters.customerFace === "true" ? "Có khuôn mặt" : "Chưa có khuôn mặt"}`,
      })
    }
    if (screen === "customers" && appliedFilters.customerSource) {
      chips.push({
        key: "customerSource",
        label: `Nguồn: ${appliedFilters.customerSource}`,
      })
    }
    if (screen === "vehicles" && appliedFilters.brand.length) {
      chips.push({
        key: "brand",
        label: "Hãng xe",
        values: appliedFilters.brand,
      })
    }
    if (screen === "vehicles" && appliedFilters.voucher.length) {
      chips.push({
        key: "voucher",
        label: "Voucher",
        values: appliedFilters.voucher.map((v) => (v === "true" ? "Có" : "Không")),
      })
    }
    return chips
  }, [screen, appliedFilters, customerPerms.scopedEstate, services, parkingLots])

  function removeManagementChip(key: string) {
    setPage(1)
    if (key === "keyword") {
      setSearch("")
      setAppliedFilters((prev) => ({ ...prev, search: "" }))
    } else if (key === "estate") {
      setEstate([])
      setPark([])
      setExtraFilters((prev) => ({ ...prev, service: [] }))
      setAppliedFilters((prev) => ({ ...prev, estate: [], park: [], service: [] }))
    } else if (key === "park") {
      setPark([])
      setAppliedFilters((prev) => ({ ...prev, park: [] }))
    } else if (key === "kind") {
      setKind([])
      setAppliedFilters((prev) => ({ ...prev, kind: [] }))
    } else if (key === "status") {
      setStatus([])
      setAppliedFilters((prev) => ({ ...prev, status: [] }))
    } else if (key === "vehicleChoices") {
      setVehicleChoices([])
      setAppliedFilters((prev) => ({ ...prev, vehicleChoices: [] }))
    } else if (key === "issuance") {
      setIssuance([])
      setAppliedFilters((prev) => ({ ...prev, issuance: [] }))
    } else if (
      key === "group" ||
      key === "service" ||
      key === "plateMode" ||
      key === "paymentStatus" ||
      key === "brand" ||
      key === "voucher"
    ) {
      setExtraFilters((prev) => ({ ...prev, [key]: [] }))
      setAppliedFilters((prev) => ({ ...prev, [key]: [] }))
    } else if (
      key === "customerStatus" ||
      key === "customerFace" ||
      key === "customerSource"
    ) {
      setExtraFilters((prev) => ({ ...prev, [key]: "" }))
      setAppliedFilters((prev) => ({ ...prev, [key]: "" }))
    }
  }
  const vehicleRows = directory.vehicles.filter(
    (row) =>
      anyOf(appliedFilters.brand, row.brand) &&
      anyOf(appliedFilters.voucher, String(!!row.useVoucher)) &&
      anyOf(appliedFilters.estate, row.estate) &&
      matchesVehicleChoices(row.vehicle,row.energy,appliedFilters.vehicleChoices) &&
      normalize([row.id, row.plate, row.rfid, row.brand, row.color].join(" ")).includes(
        normalize(appliedFilters.search),
      ),
  )
  const vehicleLinkedCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const profile of directory.profiles) {
      for (const vehicleId of profile.vehicleIds) {
        counts.set(vehicleId, (counts.get(vehicleId) ?? 0) + 1)
      }
    }
    return counts
  }, [directory.profiles])
  const sortedVehicleRows = useMemo(() => {
    if (!vehicleSort) return vehicleRows
    const { key, dir } = vehicleSort
    const factor = dir === "desc" ? -1 : 1
    const compareText = (a: string, b: string) => {
      if (!a && !b) return 0
      if (!a) return 1
      if (!b) return -1
      return a.localeCompare(b, "vi", { numeric: true }) * factor
    }
    return [...vehicleRows].sort((a, b) => {
      if (key === "linked") {
        return (
          ((vehicleLinkedCounts.get(a.id) ?? 0) -
            (vehicleLinkedCounts.get(b.id) ?? 0)) *
          factor
        )
      }
      if (key === "voucher") {
        return (Number(!!a.useVoucher) - Number(!!b.useVoucher)) * factor
      }
      if (key === "estate") {
        const ea = estates.find((e) => e.id === a.estate)?.short || ""
        const eb = estates.find((e) => e.id === b.estate)?.short || ""
        return compareText(ea, eb)
      }
      if (key === "vehicle") {
        return compareText(
          vehicleVariantLabel(a.vehicle, a.energy),
          vehicleVariantLabel(b.vehicle, b.energy),
        )
      }
      if (key === "rfid") return compareText(a.rfid || "", b.rfid || "")
      if (key === "plate") return compareText(a.plate, b.plate)
      if (key === "brand") return compareText(a.brand || "", b.brand || "")
      if (key === "color") return compareText(a.color || "", b.color || "")
      if (key === "id") return compareText(a.id, b.id)
      if (key === "createdAt")
        return compareText(a.createdAt || "", b.createdAt || "")
      if (key === "updatedAt")
        return compareText(a.updatedAt || "", b.updatedAt || "")
      return 0
    })
  }, [vehicleRows, vehicleSort, vehicleLinkedCounts])
  const serviceRows = directory.services.filter(
    (row) =>
      serviceMatchesScope(
        row,
        appliedFilters.estate,
        appliedFilters.park,
      ) &&
      anyOf(appliedFilters.status, String(row.active)) &&
      anyOf(appliedFilters.kind, row.category) &&
      matchesVehicleChoices(row.vehicle,row.energy,appliedFilters.vehicleChoices,true) &&
      normalize([row.id, row.name].join(" ")).includes(
        normalize(appliedFilters.search),
      ),
  )
  const count =
    screen === "subscriptions"
      ? sortedSubscriberRows.length
      : screen === "customers"
        ? customerRows.length
        : screen === "vehicles"
          ? sortedVehicleRows.length
          : serviceRows.length
  const totalPages = Math.max(1, Math.ceil(count / pageSize))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * pageSize
  const ids = (
    screen === "subscriptions"
      ? sortedSubscriberRows
      : screen === "customers"
        ? customerRows
        : screen === "vehicles"
          ? sortedVehicleRows
          : serviceRows
  )
    .slice(start, start + pageSize)
    .map((row) => row.id)
  const linkedCount = (kind: Related["kind"], id: string) =>
    directory.profiles.filter((row) =>
      kind === "customer"
        ? row.customerId === id || row.members.includes(id)
        : kind === "vehicle"
          ? row.vehicleIds.includes(id)
          : row.lots.some((lot) => lot.serviceId === id),
    ).length
  const relatedText = related
    ? related.kind === "customer"
      ? customers.get(related.id)?.name
      : related.kind === "vehicle"
        ? vehicleMap.get(related.id)?.plate
        : services.get(related.id)?.name
    : ""
  const selectedSub = detail
    ? state.subscriptions.find((row) => row.id === detail)
    : undefined
  const billingSummary = useMemo(() => {
    if (screen !== "subscriptions") return null
    let paidCount = 0
    let paidAmount = 0
    let unpaidCount = 0
    let unpaidAmount = 0
    let payableCount = 0
    for (const sub of subscriberRows) {
      const info = subscriptionPaymentMap.get(sub.id)
      if (!info) continue
      if (info.status === "Đã thu") {
        payableCount += 1
        paidCount += 1
        paidAmount += info.amount
      } else if (info.status === "Chưa thu") {
        payableCount += 1
        unpaidCount += 1
        unpaidAmount += info.amount
      }
    }
    return { paidCount, paidAmount, unpaidCount, unpaidAmount, payableCount }
  }, [screen, subscriberRows, subscriptionPaymentMap])

  const selectedProfile = detail ? profiles.get(detail) : undefined
  const selectedCustomer = detail ? customers.get(detail) : undefined
  const selectedVehicle = detail ? vehicleMap.get(detail) : undefined
  const selectedService = detail ? services.get(detail) : undefined
  const selectedCard = detail ? cards.get(detail) : undefined
  const selectedHistory = useMemo(
    () =>
      screen === "subscriptions" && detail
        ? subscriberHistory(state, detail)
        : [],
    [screen, detail, state],
  )
  const checkedImportRows = useMemo(
    () =>
      importModal && importModal.rows.length
        ? validateSubscriptionImportRows(
            state,
            importModal.estate,
            importModal.rows,
          )
        : [],
    [state, importModal],
  )
  const importValidCount = checkedImportRows.filter((row) => !row.error).length
  const importErrorCount = checkedImportRows.length - importValidCount
  const visibleImportRows = checkedImportRows.filter((row) =>
    importModal?.tab === "valid"
      ? !row.error
      : importModal?.tab === "error"
        ? !!row.error
        : true,
  )
  const issueSub =
    editor?.kind === "issue"
      ? state.subscriptions.find((row) => row.id === editor.value.id)
      : undefined
  const issueProfile = issueSub ? profiles.get(issueSub.id) : undefined
  const oldCard = issueSub ? cards.get(issueSub.id) : undefined
  const statusSub =
    editor?.kind === "status"
      ? state.subscriptions.find((row) => row.id === editor.value.id)
      : undefined
  const statusProfile = statusSub ? profiles.get(statusSub.id) : undefined
  const deleteSub =
    editor?.kind === "delete"
      ? state.subscriptions.find((row) => row.id === editor.value.id)
      : undefined
  const deleteProfile = deleteSub ? profiles.get(deleteSub.id) : undefined
  const deleteCard = deleteSub ? cards.get(deleteSub.id) : undefined
  const issuePark =
    editor?.kind === "issue"
      ? managementParks.find((park) => park.id === editor.value.parkId)
      : undefined
  const candidates =
    issueSub && issueProfile && issuePark
      ? state.cards.filter(
          (card) =>
            card.status === "Trong kho" &&
            !card.subscription &&
            card.estate === issuePark.estate &&
            card.park === issuePark.park &&
            card.type === issueSub.type &&
            card.vehicle === issueProfile.vehicle &&
            normalize(card.id).includes(normalize(cardQuery)),
        )
      : []
  const editorTitle =
    editor?.kind === "customer"
      ? editor.value.id
        ? "Sửa khách hàng"
        : "Thêm khách hàng"
      : editor?.kind === "vehicle"
        ? editor.value.id
          ? "Sửa thông tin xe"
          : "Thêm xe"
        : editor?.kind === "service"
          ? editor.value.id
            ? "Sửa dịch vụ"
            : "Thêm dịch vụ"
          : editor?.kind === "subscriber"
            ? editor.value.id
              ? "Sửa thuê bao"
              : "Đăng ký thuê bao"
            : editor?.kind === "status"
              ? editor.value.status === "Đã hủy"
                ? "Hủy thuê bao"
                : "Thay đổi trạng thái thuê bao"
              : editor?.kind === "delete"
                ? "Xóa thuê bao"
                : issueSub?.cardId
                  ? "Cấp lại thẻ"
                  : "Cấp thẻ cho thuê bao"
  return (
    <div className="subscription-management">
      <div className="breadcrumbs">
        <span>{groupTitles[screen]}</span>
        <ArrowRight size={12} />
        <span>{titles[screen]}</span>
      </div>
      <div className="page-heading">
        <div>
          <Heading level={1}>{titles[screen]}</Heading>
          <p className="page-description">{descriptions[screen]}</p>
        </div>
        <div className="op-heading-actions">
          {screen === "subscriptions" && (
            <>
              <Button
                onClick={() =>
                  setImportModal({
                    estate:
                      appliedFilters.estate.length === 1
                        ? appliedFilters.estate[0]
                        : estates[0].id,
                    fileName: "",
                    fileError: "",
                    busy: false,
                    rows: [],
                    tab: "all",
                  })
                }
              >
                <Upload size={14} />
                Tải lên
              </Button>
              <Button
                disabled={!subscriberRows.length || exporting}
                onClick={() => void exportSubscriptions()}
              >
                <Download size={14} />
                {exporting ? "Đang xuất…" : "Xuất Excel"}
              </Button>
            </>
          )}
          {screen === "customers" && (
            <>
              {customerPerms.importFile && (
                <Button onClick={() => setCustomerImportOpen(true)}>
                  <Upload size={14} />
                  Tải lên
                </Button>
              )}
              {customerPerms.exportFile && (
                <Button
                  disabled={!customerRows.length}
                  onClick={exportCustomers}
                >
                  <Download size={14} />
                  Tải xuống
                </Button>
              )}
              {customerPerms.acSync && customerPerms.create && (
                <Button onClick={newCustomerFromAc}>
                  <DatabaseZap size={14} />
                  Đồng bộ từ AC
                </Button>
              )}
            </>
          )}
          {screen === "vehicles" && (
            <>
              <Button onClick={() => setVehicleImportOpen(true)}>
                <Upload size={14} />
                Tải lên
              </Button>
              <Button
                disabled={!sortedVehicleRows.length || exporting}
                onClick={() => void exportVehicles()}
              >
                <Download size={14} />
                {exporting ? "Đang xuất…" : "Tải xuống"}
              </Button>
            </>
          )}
          {(screen !== "customers" || customerPerms.create) && (
            <Button variant="primary" onClick={newRecord}>
              <Plus size={15} />
              {screen === "subscriptions"
                ? "Đăng ký thuê bao"
                : screen === "customers"
                  ? "Thêm khách hàng"
                  : screen === "vehicles"
                    ? "Thêm xe"
                    : "Thêm dịch vụ"}
            </Button>
          )}
        </div>
      </div>
      {screen === "customers" &&
        (customerPerms.readOnly || customerPerms.scopedEstate) && (
          <div className="cm-role-banner" role="status">
            <ShieldCheck size={16} />
            <span>
              <strong>{actorName}</strong>: {customerPerms.summary}
              {customerPerms.scopedEstate
                ? ` · Phạm vi Công ty PnL: ${estates.find((e) => e.id === customerPerms.scopedEstate)?.name || customerPerms.scopedEstate}.`
                : "."}
            </span>
          </div>
        )}
      {screen === "customers" && customerTransferTasks.length > 0 && (
        <div className="cm-transfer-tray" aria-live="polite">
          {customerTransferTasks.map((task) => (
            <div className="cm-transfer-item" key={task.id}>
              {task.status === "running" ? (
                <Loader2 size={16} />
              ) : task.kind === "export" ? (
                <Download size={16} />
              ) : (
                <Upload size={16} />
              )}
              <div className="cm-transfer-item-copy">
                <strong>{task.title}</strong>
                <span>{task.detail}</span>
              </div>
              <div className="cm-transfer-item-actions">
                <Badge tone={task.status === "done" ? "green" : "amber"}>
                  {task.status === "done" ? "Hoàn thành" : "Đang xử lý"}
                </Badge>
                {task.download && (
                  <Button variant="ghost" onClick={task.download}>
                    <Download size={13} />
                    Tải lại file
                  </Button>
                )}
                <Button
                  variant="ghost"
                  aria-label={`Đóng thông báo ${task.id}`}
                  onClick={() =>
                    setCustomerTransferTasks((prev) =>
                      prev.filter((item) => item.id !== task.id),
                    )
                  }
                >
                  <X size={13} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="panel sm-list">
        <VPToolbar
          left={
            <VPSearchInput
              value={appliedFilters.search}
              ariaLabel="Tìm kiếm danh sách"
              maxLength={screen === "customers" ? 64 : 100}
              placeholder={
                screen === "subscriptions"
                  ? "Nhập mã TB, chủ/thành viên, SĐT, biển số, mã thẻ, RFID…"
                  : screen === "customers"
                    ? "Tìm kiếm tên, mã, SĐT, CCCD"
                    : "Nhập mã, tên, biển số…"
              }
              onSearch={(next) => {
                setSearch(next)
                setAppliedFilters((prev) => ({ ...prev, search: next }))
                setPage(1)
              }}
            />
          }
          right={
            <div className="sm-toolbar-right">
              {screen === "subscriptions" && (
                <label className="sm-billing-month">
                  <span>Kỳ thu phí</span>
                  <Input
                    type="month"
                    aria-label="Kỳ thu phí thuê bao"
                    value={billingMonth}
                    onChange={(event) => {
                      if (event.target.value) setBillingMonth(event.target.value)
                    }}
                  />
                </label>
              )}
              <VPFilterSheet
                open={filterOpen}
                onOpenChange={(next) => {
                  if (next) syncDraftFromApplied()
                  setFilterOpen(next)
                }}
                activeCount={managementFilterChips.length}
                onReset={resetSheetDraft}
                onApply={() => {
                  setAppliedFilters({
                    ...draftFilters,
                    search: appliedFilters.search,
                  })
                  setPage(1)
                }}
              >
              {screen === "customers" && customerPerms.scopedEstate ? (
                <div className="vp-locked-field">
                  <span className="field-label">Công ty PnL</span>
                  <span className="vp-locked-value">
                    {estates.find((e) => e.id === customerPerms.scopedEstate)
                      ?.name || customerPerms.scopedEstate}
                  </span>
                </div>
              ) : (
                <CardLookupMultiFilter
                  label="Công ty PnL"
                  value={estate}
                  options={estateOptions}
                  allLabel="Tất cả công ty PnL"
                  onChange={(next) => {
                    const nextParks = park.filter((id) =>
                      parksForScope(next).some((p) => p.id === id),
                    )
                    setScopeNotice(
                      nextParks.length < park.length
                        ? "Đã bỏ các TTTM/bãi xe ngoài phạm vi vừa chọn."
                        : "",
                    )
                    setEstate(next)
                    setPark(nextParks)
                    setExtraFilters({
                      ...extraFilters,
                      service: extraFilters.service.filter((id) => {
                        const svc = services.get(id)
                        return (
                          !!svc &&
                          serviceMatchesScope(
                            svc,
                            next,
                            nextParks,
                          )
                        )
                      }),
                    })
                  }}
                />
              )}
              {(screen === "subscriptions" ||
                screen === "services" ||
                screen === "customers") && (
                <>
                  <CardLookupMultiFilter
                    label="TTTM/Bãi xe"
                    value={park}
                    allLabel="Tất cả TTTM/bãi xe"
                    searchPlaceholder="Tìm TTTM/bãi xe"
                    emptyMessage="Không có TTTM/bãi xe trong phạm vi đã chọn."
                    note={
                      screen === "customers"
                        ? "Khách hàng thuộc Công ty PnL; lọc bãi xe giới hạn theo phạm vi công ty sở hữu bãi đã chọn."
                        : undefined
                    }
                    onChange={(nextParks) => {
                      setScopeNotice("")
                      setPark(nextParks)
                      if (screen === "subscriptions") {
                        setExtraFilters({
                          ...extraFilters,
                          service: extraFilters.service.filter((id) => {
                            const svc = services.get(id)
                            return (
                              !!svc &&
                              serviceMatchesScope(
                                svc,
                                effectiveDraftEstates,
                                nextParks,
                              )
                            )
                          }),
                        })
                      }
                    }}
                    options={parksForScope(effectiveDraftEstates).map(
                      (row) => ({
                        value: row.id,
                        label: parkOptionLabel(row),
                      }),
                    )}
                  />
                  {scopeNotice ? (
                    <p className="lookup-multi-notice" role="status">
                      {scopeNotice}
                    </p>
                  ) : null}
                </>
              )}
              {screen === "subscriptions" && (
                <VPChipMultiSelect
                  label="Loại thuê bao"
                  value={kind}
                  options={subscriptionTypes}
                  onChange={setKind}
                />
              )}
              {screen === "services" && (
                <VPChipMultiSelect
                  label="Kiểu dịch vụ"
                  value={kind}
                  options={["Thuê bao", "Vãng lai"]}
                  onChange={setKind}
                />
              )}
              {screen !== "vehicles" && screen !== "customers" && (
                <VPChipMultiSelect
                  label={
                    screen === "subscriptions"
                      ? "Trạng thái thuê bao"
                      : "Trạng thái"
                  }
                  value={status}
                  options={
                    screen === "subscriptions"
                      ? subscriptionStates
                      : [
                          { value: "true", label: "Đang hoạt động" },
                          { value: "false", label: "Ngừng hoạt động" },
                        ]
                  }
                  onChange={setStatus}
                />
              )}
              {screen !== "customers" && (
                <VPChipMultiSelect
                  label="Loại phương tiện"
                  value={vehicleChoices}
                  options={
                    screen === "vehicles"
                      ? vehicleListTypeOptions()
                      : vehicleChoiceOptions()
                  }
                  note={
                    screen === "services"
                      ? "Dịch vụ dùng chung cho xe xăng và xe điện xuất hiện khi chọn một trong hai loại."
                      : undefined
                  }
                  onChange={setVehicleChoices}
                />
              )}
              {screen === "subscriptions" && (
                <>
                  <VPChipMultiSelect
                    label="Nhóm thuê bao"
                    value={extraFilters.group}
                    options={customerGroups}
                    onChange={(group) =>
                      setExtraFilters({ ...extraFilters, group })
                    }
                  />
                  <CardLookupMultiFilter
                    label="Dịch vụ"
                    value={extraFilters.service}
                    allLabel="Tất cả dịch vụ"
                    onChange={(service) =>
                      setExtraFilters({ ...extraFilters, service })
                    }
                    options={directory.services
                      .filter(
                        (row) =>
                          row.category === "Thuê bao" &&
                          serviceMatchesScope(
                            row,
                            estate,
                            park,
                          ),
                      )
                      .sort((a, b) => a.name.localeCompare(b.name, "vi"))
                      .map((row) => ({
                        value: row.id,
                        label: `${row.name}${!row.active ? " (Đã ngừng)" : ""}`,
                      }))}
                  />
                  <VPChipMultiSelect
                    label="Chế độ biển số"
                    value={extraFilters.plateMode}
                    options={plateModes}
                    onChange={(plateMode) =>
                      setExtraFilters({ ...extraFilters, plateMode })
                    }
                  />
                  <VPChipMultiSelect
                    label="Tình trạng cấp thẻ"
                    value={issuance}
                    options={issuanceStates}
                    onChange={setIssuance}
                  />
                  <VPChipMultiSelect
                    label={`Thu phí ${billingMonth.slice(5)}/${billingMonth.slice(0, 4)}`}
                    value={extraFilters.paymentStatus}
                    options={["Đã thu", "Chưa thu", "Miễn phí", "Ngoài kỳ hiệu lực"]}
                    onChange={(paymentStatus) =>
                      setExtraFilters({ ...extraFilters, paymentStatus })
                    }
                  />
                </>
              )}
              {screen === "customers" && (
                <>
                  <VPChipSingleSelect
                    label="Trạng thái"
                    value={extraFilters.customerStatus}
                    options={[
                      { value: "true", label: "Hoạt động" },
                      { value: "false", label: "Không hoạt động" },
                    ]}
                    onChange={(customerStatus) =>
                      setExtraFilters({ ...extraFilters, customerStatus })
                    }
                  />
                  <VPChipSingleSelect
                    label="Khuôn mặt"
                    value={extraFilters.customerFace}
                    options={[
                      { value: "true", label: "Có khuôn mặt" },
                      { value: "false", label: "Chưa có khuôn mặt" },
                    ]}
                    onChange={(customerFace) =>
                      setExtraFilters({ ...extraFilters, customerFace })
                    }
                  />
                  <VPChipSingleSelect
                    label="Nguồn"
                    value={extraFilters.customerSource}
                    options={["Hệ thống", "Đồng bộ"]}
                    onChange={(customerSource) =>
                      setExtraFilters({ ...extraFilters, customerSource })
                    }
                  />
                  <VPChipMultiSelect
                    label="Nhóm thuê bao"
                    value={extraFilters.group}
                    options={customerGroups}
                    onChange={(group) =>
                      setExtraFilters({ ...extraFilters, group })
                    }
                  />
                </>
              )}
              {screen === "vehicles" && (
                <>
                  <CardLookupMultiFilter
                    label="Hãng xe"
                    value={extraFilters.brand}
                    allLabel="Tất cả hãng xe"
                    onChange={(brand) =>
                      setExtraFilters({ ...extraFilters, brand })
                    }
                    options={Array.from(
                      new Set(
                        [
                          ...vehicleBrands,
                          ...directory.vehicles.map((v) => v.brand),
                        ].filter(Boolean),
                      ),
                    )
                      .sort()
                      .map((v) => ({ value: v, label: v }))}
                  />
                  <VPChipMultiSelect
                    label="Voucher"
                    value={extraFilters.voucher}
                    options={[
                      { value: "true", label: "Có" },
                      { value: "false", label: "Không" },
                    ]}
                    onChange={(voucher) =>
                      setExtraFilters({ ...extraFilters, voucher })
                    }
                  />
                </>
              )}
            </VPFilterSheet>
            </div>
          }
        />
        <VPActiveFilters
          keyword={appliedFilters.search}
          chips={managementFilterChips}
          onEditFilters={() => {
            syncDraftFromApplied()
            setFilterOpen(true)
          }}
          onRemove={removeManagementChip}
          onClearAll={clearFilters}
        />
        {related && (
          <div className="sm-related">
            <span>
              Thuê bao liên quan đến:{" "}
              <strong>{relatedText || related.id}</strong>
            </span>
            <Button variant="ghost" onClick={() => setRelated(null)}>
              <X size={13} />
              Bỏ điều kiện
            </Button>
          </div>
        )}
        <ManagementListTable key={screen} screen={screen} state={state} directory={directory} ids={ids}
          showIndexColumn={screen === "vehicles" || screen === "subscriptions" || screen === "customers"}
          startIndex={start}
          canEdit={screen !== "customers" || customerPerms.update}
          billingMonth={screen === "subscriptions" ? billingMonth : undefined}
          paymentInfoById={screen === "subscriptions" ? subscriptionPaymentMap : undefined}
          onTogglePayment={screen === "subscriptions" ? (id) => openPaymentModal(id, billingMonth) : undefined}
          sortableColumns={
            screen === "vehicles"
              ? VEHICLE_SORTABLE_COLUMNS
              : screen === "subscriptions"
                ? SUBSCRIPTION_SORTABLE_COLUMNS
                : undefined
          }
          sortKey={
            screen === "vehicles"
              ? vehicleSort?.key
              : screen === "subscriptions"
                ? subscriptionSort?.key
                : undefined
          }
          sortDir={
            screen === "vehicles"
              ? vehicleSort?.dir
              : screen === "subscriptions"
                ? subscriptionSort?.dir
                : undefined
          }
          onSort={
            screen === "vehicles"
              ? toggleVehicleSort
              : screen === "subscriptions"
                ? toggleSubscriptionSort
                : undefined
          }
          heading={<>
<strong>
            {fmt(count)}{" "}
            {screen === "subscriptions"
              ? "thuê bao"
              : screen === "customers"
                ? "khách hàng"
                : screen === "vehicles"
                  ? "xe"
                  : "dịch vụ"}
          </strong>
          <span>
            {screen === "subscriptions"
              ? "Mỗi thuê bao một dòng, có thể áp dụng nhiều bãi."
              : screen === "vehicles"
                ? "Chọn biển số để xem thông tin và các liên kết."
                : "Chọn mã để xem thông tin và các liên kết."}
          </span>
          {screen === "subscriptions" && billingSummary && (
            <span className="sm-billing-summary">
              Kỳ {billingMonth.slice(5)}/{billingMonth.slice(0, 4)}: Đã thu{" "}
              <strong>{fmt(billingSummary.paidCount)}/{fmt(billingSummary.payableCount)}</strong> ({fmt(billingSummary.paidAmount)} ₫)
              {billingSummary.unpaidCount > 0 && (
                <> · Chưa thu <strong>{fmt(billingSummary.unpaidCount)}</strong> ({fmt(billingSummary.unpaidAmount)} ₫)</>
              )}
            </span>
          )}
          </>}
          onDetail={setDetail} onEdit={editRecord} onIssue={issue} onState={openStateModal} onDelete={openDeleteModal} onCard={onCard}
          onRelated={(kind,id)=>onNavigate("subscriptions",`${kind}:${id}`)}
          onCopyService={id=>{const row=services.get(id);if(row)open({kind:"service",value:{...row,id:"",name:`${row.name} (bản sao)`}})}}/>
        <div className="sm-pagination">
          <span>
            {count
              ? `${start + 1}–${Math.min(start + pageSize, count)} trên ${fmt(count)}`
              : "0 kết quả"}
          </span>
          <Select
            aria-label="Số dòng mỗi trang"
            value={String(pageSize)}
            onChange={(event) => {
              setPageSize(Number(event.target.value))
              setPage(1)
            }}
            options={[10, 20, 50, 100].map((size) => ({
              value: String(size),
              label: `${size} / trang`,
            }))}
          />
          <Button
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Trang trước
          </Button>
          <span>
            {currentPage} / {totalPages}
          </span>
          <Button
            disabled={currentPage >= totalPages}
            onClick={() => setPage(currentPage + 1)}
          >
            Trang sau
          </Button>
        </div>
      </div>
      {detail && (
        <Overlay
          wide
          title={
            screen === "subscriptions"
              ? "Chi tiết thuê bao"
              : screen === "customers"
                ? "Hồ sơ khách hàng"
                : screen === "vehicles"
                  ? "Thông tin phương tiện"
                  : "Thông tin dịch vụ"
          }
          onClose={() => setDetail(null)}
          footer={
            <>
              {screen === "customers" && selectedCustomer && (
                <Button
                  className="sm-footer-left"
                  onClick={() => setCustomerAuditId(selectedCustomer.id)}
                >
                  <History size={14} />
                  Lịch sử thay đổi
                </Button>
              )}
              {screen === "vehicles" && selectedVehicle && (
                <Button
                  className="sm-action-danger sm-footer-left"
                  onClick={() => openDeleteModal(selectedVehicle.id)}
                >
                  <Trash2 size={14} />
                  Xóa xe
                </Button>
              )}
              <Button onClick={() => setDetail(null)}>Đóng</Button>
              {(screen !== "customers" || customerPerms.update) && (
                <Button
                  variant="primary"
                  disabled={
                    screen === "subscriptions" &&
                    selectedProfile?.status === "Đã hủy"
                  }
                  onClick={() => editRecord(detail)}
                >
                  <Pencil size={14} />
                  Sửa thông tin
                </Button>
              )}
            </>
          }
        >
          {screen === "subscriptions" && selectedSub && selectedProfile && (
            <>
              <div className="sm-detail-title">
                <div>
                  <Heading>{selectedSub.id}</Heading>
                  <span>
                    {selectedSub.type} · {selectedProfile.vehicle}
                  </span>
                </div>
                <Badge tone={tone(selectedProfile.status)}>
                  {selectedProfile.status}
                </Badge>
              </div>
              <div className="detail-tabs" role="tablist" aria-label="Chi tiết thuê bao">
                <Button
                  variant="ghost"
                  role="tab"
                  aria-selected={detailTab === "info"}
                  className={detailTab === "info" ? "selected" : ""}
                  onClick={() => setDetailTab("info")}
                >
                  Thông tin thuê bao
                </Button>
                {selectedSub.type === "Thuê bao tháng" && (
                  <Button
                    variant="ghost"
                    role="tab"
                    aria-selected={detailTab === "payments"}
                    className={detailTab === "payments" ? "selected" : ""}
                    onClick={() => setDetailTab("payments")}
                  >
                    <CreditCard size={13} />
                    Thu phí theo tháng
                  </Button>
                )}
                <Button
                  variant="ghost"
                  role="tab"
                  aria-selected={detailTab === "history"}
                  className={detailTab === "history" ? "selected" : ""}
                  onClick={() => setDetailTab("history")}
                >
                  <History size={13} />
                  Lịch sử thay đổi
                  <span className="tab-counter">({selectedHistory.length})</span>
                </Button>
              </div>
              {detailTab === "info" ? (
                <>
                  <div className="sm-detail-grid">
                    <div>
                      <span>Chủ thuê bao</span>
                      <Button
                        variant="link"
                        onClick={() =>
                          onNavigate("customers", selectedProfile.customerId)
                        }
                      >
                        {customers.get(selectedProfile.customerId)?.name}
                      </Button>
                    </div>
                    <div>
                      <span>Nhóm thuê bao</span>
                      <strong>
                        {selectedSub.type === "VIP" ? "—" : selectedSub.group}
                      </strong>
                    </div>
                    <div>
                      <span>Hiệu lực</span>
                      <strong>
                        {date(selectedSub.effectiveFrom)} –{" "}
                        {selectedSub.expiry
                          ? date(selectedSub.expiry)
                          : "Không giới hạn"}
                      </strong>
                    </div>
                    <div>
                      <span>Thành viên</span>
                      {selectedProfile.members.length ? (
                        selectedProfile.members.map((id) => (
                          <Button
                            key={id}
                            variant="link"
                            onClick={() => onNavigate("customers", id)}
                          >
                            {customers.get(id)?.name}
                          </Button>
                        ))
                      ) : (
                        <strong>Chưa có thành viên</strong>
                      )}
                    </div>
                    <div>
                      <span>Phương tiện</span>
                      {selectedProfile.vehicleIds.map((id) => (
                        <Button
                          key={id}
                          variant="link"
                          onClick={() => onNavigate("vehicles", id)}
                        >
                          {vehicleMap.get(id)?.plate}
                        </Button>
                      ))}
                      {!selectedProfile.vehicleIds.length && (
                        <strong>
                          {selectedProfile.anyPlate
                            ? "VIP không giới hạn biển số"
                            : "Xe không có biển số"}
                        </strong>
                      )}
                    </div>
                    <div>
                      <span>Căn hộ / Hợp đồng</span>
                      <strong>
                        {customers.get(selectedProfile.customerId)?.apartment ||
                          selectedSub.contract ||
                          "—"}
                      </strong>
                      {selectedSub.contract && (
                        <small>Hợp đồng đến {date(selectedSub.contractEnd)}</small>
                      )}
                    </div>
                    <div>
                      <span>Nguồn</span>
                      <strong>{selectedProfile.source || "Hệ thống"}</strong>
                    </div>
                    <div>
                      <span>Mô tả xe</span>
                      <strong>{selectedProfile.vehicleDescription || "—"}</strong>
                    </div>
                    <div>
                      <span>Mô tả</span>
                      <strong>{selectedProfile.note || "—"}</strong>
                    </div>
                  </div>
                  <h3 className="sm-subheading">Bãi xe và dịch vụ áp dụng</h3>
                  <div className="sm-lot-details">
                    {selectedProfile.lots.map((lot) => (
                      <div key={lot.parkId}>
                        <span>
                          {
                            managementParks.find((park) => park.id === lot.parkId)
                              ?.label
                          }
                        </span>
                        <Button
                          variant="link"
                          onClick={() => onNavigate("services", lot.serviceId)}
                        >
                          {services.get(lot.serviceId)?.name}
                        </Button>
                        <Badge tone={lot.active ? "green" : "neutral"}>
                          {lot.active ? "Đang áp dụng" : "Tạm ngừng"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                  <h3 className="sm-subheading">Thẻ cấp cho thuê bao</h3>
                  {profileUsesUhf(directory, selectedProfile) && profileRfidVehicle(directory, selectedProfile) && (
                    <div className="sm-card-panel">
                      <CreditCard size={23} />
                      <div>
                        <strong>Thẻ UHF {profileRfidVehicle(directory, selectedProfile)!.rfid}</strong>
                        <p>
                          Mã thẻ RFID của xe {profileRfidVehicle(directory, selectedProfile)!.plate}, dán trên xe,
                          không quản lý trong kho. Đổi mã thẻ RFID tại Danh sách xe.
                        </p>
                      </div>
                    </div>
                  )}
                  {subscriptionPlateControlConflict(state, selectedSub.id) && (
                    <p className="sm-warning">
                      Gói hiện tại đang bắt buộc biển số.{" "}
                      {plateFreeControlMessage(selectedProfile)} Chỉnh sửa thuê bao
                      để chuyển sang gói phù hợp trước khi cấp thẻ.
                    </p>
                  )}
                  {subscriptionIdentificationMissing(state, selectedSub.id) && (
                    <p className="sm-note">
                      {selectedProfile.noPlate
                        ? "Thuê bao xe không có biển số"
                        : "VIP không giới hạn biển số"}{" "}
                      chưa có thẻ lưu hành hoặc ảnh khuôn mặt nên chưa thể nhận diện
                      tại cổng. Cấp thẻ hoặc bổ sung ảnh khuôn mặt cho chủ thuê
                      bao để hoàn tất đăng ký.
                    </p>
                  )}
                  <div className="sm-card-panel">
                    <CreditCard size={22} />
                    <div>
                      <strong>{selectedCard?.id || "Chưa có thẻ lưu hành"}</strong>
                      <p>
                        {selectedCard
                          ? `${lookupCardStatus(selectedCard, today)} · Kho ${selectedCard.park}`
                          : selectedSub.cardId
                            ? `Thẻ gần nhất: ${selectedSub.cardId}. Có thể cấp lại sau khi thẻ cũ đã được xử lý.`
                            : "Chỉnh sửa thuê bao để chọn và cấp thẻ ngay trong hồ sơ."}
                      </p>
                    </div>
                    {selectedCard && (
                      <Button onClick={() => onCard(selectedCard, selectedSub.id)}>
                        Quản lý thẻ
                        <ArrowRight size={14} />
                      </Button>
                    )}
                    {profileUsesCard(directory, selectedProfile) ? (
                      <Button
                        onClick={() => issue(selectedSub.id)}
                        disabled={selectedProfile.status !== "Đang hoạt động"}
                      >
                        {selectedSub.cardId ? "Cấp lại thẻ" : "Cấp thẻ"}
                      </Button>
                    ) : (
                      <span className="sr-hint">Dịch vụ không sử dụng thẻ</span>
                    )}
                  </div>
                  <AuditInformation record={selectedProfile} />
                  <div className="sm-state-controls">
                    <p>
                      Ngừng/hủy thuê bao không ghi nhận thẻ về kho. Thẻ cần được thu
                      hồi và kiểm tra vật lý riêng trước khi xóa thuê bao.
                    </p>
                    <div className="sm-state-actions">
                      {selectedProfile.status !== "Đã hủy" && (
                        <Button onClick={() => openStateModal(selectedSub.id)}>
                          Thay đổi trạng thái thuê bao
                        </Button>
                      )}
                      <Button
                        className="sm-action-danger"
                        onClick={() => openDeleteModal(selectedSub.id)}
                      >
                        <Trash2 size={14} />
                        Xóa thuê bao
                      </Button>
                    </div>
                  </div>
                </>
              ) : detailTab === "payments" ? (
                <div className="sm-payments-tab">
                  <p className="sm-hint">
                    Trạng thái đóng phí hàng tháng dùng biểu phí thuê bao theo bãi xe, nhóm thuê bao, loại phương tiện (xăng/điện) và đồng bộ trực tiếp lên Báo cáo doanh thu.
                  </p>
                  {(() => {
                    const activeLots = selectedProfile.lots.filter((lot) => lot.active)
                    const lotIds = (activeLots.length ? activeLots : selectedProfile.lots).map((lot) => lot.parkId)
                    const energy = subscriberEnergies(directory, selectedProfile)[0]
                    const fallbackService = services.get((activeLots[0] ?? selectedProfile.lots[0])?.serviceId ?? "")
                    const candidateMonths = [
                      ...new Set([
                        billingMonth,
                        "2026-12",
                        "2026-11",
                        "2026-10",
                        "2026-09",
                        ...Object.keys(selectedProfile.monthlyPayments ?? {}),
                      ]),
                    ]
                      .sort()
                      .reverse()
                      .filter((month) => subscriptionCoversMonth(selectedSub, selectedProfile, month))
                    return candidateMonths.length ? (
                      <div className="table-scroll">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Tháng</th>
                              <th>Biểu phí áp dụng</th>
                              <th className="cm-col-right">Đơn giá / tháng</th>
                              <th>Trạng thái</th>
                              <th>Hình thức / Ngày thu</th>
                              <th>Tham chiếu / Ghi chú</th>
                              <th>Thao tác</th>
                            </tr>
                          </thead>
                          <tbody>
                            {candidateMonths.map((month) => {
                              const fee = resolveSubscriptionMonthlyFee({
                                siteIds: lotIds,
                                group: selectedSub.group,
                                vehicle: selectedProfile.vehicle,
                                energy,
                                month,
                                rules: normalizedFeeRules,
                                fallbackPrice: fallbackService?.price,
                              })
                              const resolved = subscriptionMonthPaymentState(
                                selectedSub,
                                selectedProfile,
                                month,
                                fee.amount,
                                fee.vatRate,
                              )
                              return (
                                <tr key={month}>
                                  <td>
                                    <strong>{month.slice(5)}/{month.slice(0, 4)}</strong>
                                  </td>
                                  <td>{fee.rule?.code ?? "Đơn giá dịch vụ"}</td>
                                  <td className="cm-col-right">
                                    {resolved.amount === 0 ? "Miễn phí" : `${fmt(resolved.amount)} ₫`}
                                  </td>
                                  <td>
                                    {resolved.amount === 0 && !resolved.explicit ? (
                                      <Badge tone="neutral">Miễn phí</Badge>
                                    ) : resolved.paid ? (
                                      <Badge tone="green">Đã thu</Badge>
                                    ) : (
                                      <Badge tone="amber">Chưa thu</Badge>
                                    )}
                                  </td>
                                  <td>
                                    {resolved.paid
                                      ? [resolved.method, resolved.paidAt ? date(resolved.paidAt.slice(0, 10)) : ""]
                                          .filter(Boolean)
                                          .join(" · ") || "Đã xác nhận"
                                      : "—"}
                                  </td>
                                  <td>{[resolved.reference, resolved.note].filter(Boolean).join(" · ") || "—"}</td>
                                  <td>
                                    {selectedProfile.status !== "Đã hủy" &&
                                    (resolved.amount > 0 || resolved.explicit) ? (
                                      <Button
                                        variant="ghost"
                                        onClick={() => openPaymentModal(selectedSub.id, month)}
                                      >
                                        {resolved.paid ? "Cập nhật" : "Đánh dấu đã thu"}
                                      </Button>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="sm-empty">
                        <strong>Không có kỳ thu phí</strong>
                        <span>Thuê bao chưa có tháng hiệu lực trong các kỳ đang theo dõi.</span>
                      </div>
                    )
                  })()}
                </div>
              ) : (
                <div className="timeline sm-history-timeline">
                  {selectedHistory.map((entry) => (
                    <div key={entry.id} className="timeline-event">
                      <span className="timeline-point">
                        <History size={10} />
                      </span>
                      <div>
                        <div className="timeline-title">
                          <Badge tone={historyActionTone(entry.action)}>
                            {entry.action}
                          </Badge>
                          <span>
                            {new Date(entry.at).toLocaleString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh",
                            })}
                          </span>
                        </div>
                        <span className="timeline-user">
                          Người thực hiện: {entry.actor}
                        </span>
                        {entry.reason && (
                          <p className="muted">Lý do: {entry.reason}</p>
                        )}
                        {!!entry.changes.length && (
                          <div className="sm-history-diffs">
                            {entry.changes.map((diff, index) => (
                              <div key={`${entry.id}-${index}`} className="sm-history-diff-row">
                                <span>{diff.field}</span>
                                <div>
                                  {diff.before !== "—" && (
                                    <>
                                      <del>{diff.before}</del>
                                      <ArrowRight size={11} />
                                    </>
                                  )}
                                  <strong>{diff.after}</strong>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {!selectedHistory.length && (
                    <div className="sm-empty">
                      <History size={22} />
                      <strong>Chưa có lịch sử thay đổi</strong>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          {screen === "customers" && selectedCustomer && (
            <>
              <div className="sm-detail-title">
                <div>
                  <Heading>{selectedCustomer.name}</Heading>
                  <span>
                    {selectedCustomer.id} · {customerSubscriptionGroup(selectedCustomer)}
                  </span>
                </div>
                <div className="sm-actions">
                  {!customerPerms.update && <Badge tone="neutral">Chỉ xem</Badge>}
                  <Badge tone={selectedCustomer.active ? "green" : "neutral"}>
                    {selectedCustomer.active ? "Đang hoạt động" : "Ngừng hoạt động"}
                  </Badge>
                </div>
              </div>
              <div className="sm-detail-grid">
                {[
                  ["Mã khách hàng", selectedCustomer.id],
                  [
                    "Công ty PnL",
                    estates.find((e) => e.id === selectedCustomer.estate)?.name,
                  ],
                  ["Số điện thoại", selectedCustomer.phone],
                  ["Nhóm thuê bao", customerSubscriptionGroup(selectedCustomer)],
                  ...(selectedCustomer.group === "Gian hàng"
                    ? [
                        ["Số hợp đồng", selectedCustomer.contract || "Chưa có"],
                        [
                          "Hợp đồng đến",
                          selectedCustomer.contractEnd
                            ? date(selectedCustomer.contractEnd)
                            : "Chưa có",
                        ],
                      ]
                    : []),
                  ["Email", selectedCustomer.email],
                  ["CCCD", selectedCustomer.identity],
                  [
                    "Khu đô thị",
                    findCustomerArea(selectedCustomer.areaId)?.name,
                  ],
                  ["Tòa", selectedCustomer.block],
                  ["Căn hộ", selectedCustomer.apartment],
                  ["Địa chỉ", selectedCustomer.address],
                  ["Thiết bị đăng ký (IP)", selectedCustomer.registerIp],
                  ["Nguồn", selectedCustomer.source],
                  ["Mô tả", selectedCustomer.note],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value || "—"}</strong>
                  </div>
                ))}
              </div>
              <AuditInformation record={selectedCustomer} />
              <CustomerFaces value={selectedCustomer.faces} readOnly />
              <Button
                onClick={() =>
                  onNavigate("subscriptions", `customer:${detail}`)
                }
              >
                Xem {linkedCount("customer", detail)} thuê bao liên quan
                <ArrowRight size={14} />
              </Button>
            </>
          )}
          {screen === "vehicles" && selectedVehicle && (
            <>
              <Heading>{selectedVehicle.plate}</Heading>
              <div className="sm-detail-grid">
                {[
                  ["Mã xe", selectedVehicle.id],
                  [
                    "Công ty PnL",
                    estates.find((e) => e.id === selectedVehicle.estate)?.name,
                  ],
                  ["Loại phương tiện",vehicleVariantLabel(selectedVehicle.vehicle,selectedVehicle.energy)],
                  ["Mã thẻ RFID", selectedVehicle.rfid || "Chưa khai báo"],
                  ["Hãng xe", selectedVehicle.brand],
                  ["Màu xe", selectedVehicle.color],
                  ["Voucher", selectedVehicle.useVoucher ? "Có" : "Không"],
                  ["Ghi chú", selectedVehicle.note],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value || "—"}</strong>
                  </div>
                ))}
              </div>
              <AuditInformation record={selectedVehicle} />
              <Button
                onClick={() => onNavigate("subscriptions", `vehicle:${detail}`)}
              >
                Xem {linkedCount("vehicle", detail)} thuê bao liên quan
                <ArrowRight size={14} />
              </Button>
            </>
          )}
          {screen === "services" && selectedService && (
            <>
              <Heading>{selectedService.name}</Heading>
              <Badge tone={selectedService.active ? "green" : "neutral"}>
                {selectedService.active ? "Đang hoạt động" : "Ngừng hoạt động"}
              </Badge>
              <div className="sm-detail-grid">
                {[
                  ["Mã dịch vụ", selectedService.id],
                  [
                    "Loại phương tiện",
                    vehicleVariantLabel(
                      selectedService.vehicle,
                      selectedService.energy,
                      true,
                    ),
                  ],
                  [
                    "Bãi xe áp dụng",
                    managementParks
                      .filter((park) =>
                        selectedService.parkIds.includes(park.id),
                      )
                      .map((park) => park.label)
                      .join("; "),
                  ],
                  ["Kiểu dịch vụ", selectedService.category],
                  ["Áp dụng voucher", selectedService.voucher ? "Có" : "Không"],
                  ["Kiểm soát", selectedService.control],
                  ["Ghi chú", selectedService.note],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value || "—"}</strong>
                  </div>
                ))}
              </div>
              <AuditInformation record={selectedService} />
              <Button
                onClick={() => onNavigate("subscriptions", `service:${detail}`)}
              >
                Xem {linkedCount("service", detail)} thuê bao sử dụng
                <ArrowRight size={14} />
              </Button>
            </>
          )}
        </Overlay>
      )}
      {editor && (
        <Overlay
          wide
          title={editorTitle}
          subtitle={
            editor.kind === "subscriber"
              ? "Chọn dịch vụ, phương tiện và mã thẻ phù hợp. Thuê bao và cấp thẻ được lưu cùng lúc."
              : undefined
          }
          onClose={closeEditor}
          dismissOnBackdrop={false}
          footer={
            <>
              {editor.kind === "customer" && editor.value.id && (
                <Button
                  className="sm-footer-left"
                  onClick={() => setCustomerAuditId(editor.value.id)}
                >
                  <History size={14} />
                  Lịch sử thay đổi
                </Button>
              )}
              <Button onClick={closeEditor}>
                {parentEditor ? "Quay lại thuê bao" : "Hủy"}
              </Button>
              <Button
                variant="primary"
                onClick={save}
                disabled={
                  customerFaceBusy ||
                  (editor.kind === "customer" &&
                    ((Boolean(editor.value.id) && !dirty) ||
                      (Boolean(editor.value.id) && !customerPerms.update))) ||
                  (editor.kind === "issue" &&
                    (!!oldCard || !editor.value.cardId)) ||
                  (editor.kind === "delete" && !!deleteCard) ||
                  (editor.kind === "status" &&
                    statusProfile?.status === editor.value.status)
                }
              >
                {editor.kind === "delete" ? (
                  <Trash2 size={14} />
                ) : (
                  <Check size={14} />
                )}
                {editor.kind === "issue"
                  ? "Xác nhận cấp thẻ"
                  : editor.kind === "delete"
                    ? "Xác nhận xóa"
                    : editor.kind === "status" && editor.value.status === "Đã hủy"
                      ? "Xác nhận hủy thuê bao"
                      : "Lưu thông tin"}
              </Button>
            </>
          }
        >
          <Form
            className="sm-form"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            {editor.kind === "customer" && (
              <>
                {editor.value.id && (
                  <div className="cm-edit-toolbar">
                    <span>
                      Mã khách hàng: <strong>{editor.value.id}</strong> · Nguồn:{" "}
                      <strong>{editor.value.source || "Hệ thống"}</strong>
                      {!dirty ? " · Chưa có thay đổi" : " · Đã chỉnh sửa"}
                    </span>
                    <Button
                      variant="ghost"
                      onClick={() => setCustomerAuditId(editor.value.id)}
                    >
                      <History size={13} />
                      Lịch sử thay đổi
                    </Button>
                  </div>
                )}
                <CustomerFormFields
                  value={editor.value}
                  savedFaces={customers.get(editor.value.id)?.faces ?? []}
                  existingApartments={directory.customers
                    .filter((c) => c.estate === editor.value.estate)
                    .map((c) => c.apartment)
                    .filter(Boolean)}
                  isNew={!editor.value.id}
                  readOnly={Boolean(editor.value.id) && !customerPerms.update}
                  lockedEstate={customerPerms.scopedEstate}
                  acAutoOpen={acAutoOpen}
                  onAcAutoOpenConsumed={() => setAcAutoOpen(false)}
                  onAcFilled={(residentName) => setAcSyncedResident(residentName)}
                  onChange={(patch) => change(patch)}
                  onDeviceCaptured={(angle, deviceLabel) => {
                    notify(`Đã chụp góc ${angle} từ thiết bị ${deviceLabel}. Bấm “Lưu thông tin” để lưu.`)
                  }}
                  onFaceBusyChange={setCustomerFaceBusy}
                  notify={notify}
                />
              </>
            )}
            {editor.kind === "vehicle" && (
              <div className="sm-form-grid">
                <Field label="Công ty PnL" required>
                  <Select
                    aria-label="Công ty PnL xe"
                    disabled={!!editor.value.id}
                    value={editor.value.estate}
                    onChange={(event) => change({ estate: event.target.value })}
                    options={[
                      { value: "", label: "Chọn công ty PnL" },
                      ...estateOptions,
                    ]}
                  />
                </Field>
                <Field label="Biển số" required>
                  <Input
                    aria-label="Biển số xe"
                    maxLength={20}
                    value={editor.value.plate}
                    onChange={(event) =>
                      change({ plate: event.target.value.toUpperCase() })
                    }
                  />
                </Field>
                <Field label="Loại phương tiện" required>
                  <Select
                    aria-label="Loại phương tiện xe"
                    value={vehicleTypeSelectValue(
                      editor.value.vehicle,
                      editor.value.energy,
                    )}
                    onChange={(e) => {
                      const [vehicle, energy] = e.target.value.split("|")
                      change({ vehicle: vehicle || "", energy: energy || "" })
                    }}
                    options={[
                      { value: "", label: "Chọn loại phương tiện" },
                      ...vehicleListTypeOptions(),
                    ]}
                  />
                </Field>
                <Field label="Mã thẻ RFID" hint="Mã EPC của tem UHF dán trên xe. Không bắt buộc; cần khi xe dùng dịch vụ có đầu đọc UHF. Mã là duy nhất và không nhập kho.">
                  <Input
                    aria-label="Mã thẻ RFID"
                    maxLength={50}
                    placeholder="VD: E2801160600002084B0C1F2A"
                    value={editor.value.rfid ?? ""}
                    onChange={(event) =>
                      change({ rfid: event.target.value.replace(/\s/g, "").toUpperCase() })
                    }
                  />
                </Field>
                <Field label="Hãng xe" required>
                  <Select
                    aria-label="Hãng xe"
                    value={editor.value.brand}
                    onChange={(e) => change({ brand: e.target.value })}
                    options={[
                      { value: "", label: "Chọn hãng xe" },
                      ...Array.from(
                        new Set(
                          [...vehicleBrands, editor.value.brand].filter(
                            Boolean,
                          ),
                        ),
                      ),
                    ]}
                  />
                </Field>
                <Field label="Màu xe">
                  <Input
                    aria-label="Màu xe"
                    maxLength={50}
                    value={editor.value.color}
                    onChange={(event) => change({ color: event.target.value })}
                  />
                </Field>
                <label className="sm-check">
                  <input
                    type="checkbox"
                    disabled
                    checked={!!editor.value.useVoucher}
                  />
                  Áp dụng voucher (theo dữ liệu voucher)
                </label>
                <Field label="Ghi chú">
                  <Textarea
                    aria-label="Ghi chú xe"
                    maxLength={500}
                    value={editor.value.note}
                    onChange={(event) => change({ note: event.target.value })}
                  />
                </Field>
              </div>
            )}
            {editor.kind === "service" && (
              <>
                <RelationChoices
                  label="Bãi xe áp dụng"
                  value={editor.value.parkIds}
                  options={managementParks.map((park) => ({
                    value: park.id,
                    label: park.label,
                  }))}
                  onChange={(parkIds) => change({ parkIds })}
                />
                <p className="sm-note">
                  Chọn ít nhất một bãi xe. Có thể dùng chung gói dịch vụ cho
                  nhiều bãi; mỗi thuê bao chọn gói theo bãi đã đăng ký.
                </p>
                <div className="sm-form-grid">
                  <Field label="Tên dịch vụ" required>
                    <Input
                      aria-label="Tên dịch vụ"
                      maxLength={255}
                      value={editor.value.name}
                      onChange={(event) => change({ name: event.target.value })}
                    />
                  </Field>
                  <Field label="Loại phương tiện" required>
                    <Select aria-label="Loại phương tiện dịch vụ" value={`${editor.value.vehicle}|${editor.value.energy||""}`}
                      onChange={e=>{const [vehicle,energy]=e.target.value.split("|");change({vehicle,energy})}} options={vehicleChoiceOptions(true)}/>
                  </Field>
                  <Field label="Kiểu dịch vụ">
                    <Select
                      aria-label="Kiểu dịch vụ"
                      value={editor.value.category}
                      onChange={(event) => {
                        const category = event.target
                          .value as ManagedService["category"]
                        change({
                          category,
                          prices: undefined,
                          pricing:
                            category === "Thuê bao" ? "Theo tháng" : "Theo giờ",
                          price: 0,
                        })
                      }}
                      options={["Thuê bao", "Vãng lai"]}
                    />
                  </Field>
                  <Field label="Chế độ kiểm soát">
                    <Select
                      aria-label="Chế độ kiểm soát"
                      value={editor.value.control}
                      onChange={(event) =>
                        change({ control: event.target.value })
                      }
                      options={[...controlModes]}
                    />
                  </Field>
                  <label className="sm-check">
                    <input
                      type="checkbox"
                      checked={!!editor.value.voucher}
                      onChange={(e) => change({ voucher: e.target.checked })}
                    />
                    Áp dụng voucher
                  </label>
                  <Field label="Trạng thái dịch vụ">
                    <Select
                      aria-label="Trạng thái dịch vụ"
                      value={String(editor.value.active)}
                      onChange={(event) =>
                        change({ active: event.target.value === "true" })
                      }
                      options={[
                        { value: "true", label: "Đang hoạt động" },
                        { value: "false", label: "Ngừng hoạt động" },
                      ]}
                    />
                  </Field>
                  <Field label="Ghi chú">
                    <Textarea
                      aria-label="Ghi chú dịch vụ"
                      maxLength={500}
                      value={editor.value.note}
                      onChange={(event) => change({ note: event.target.value })}
                    />
                  </Field>
                </div>
                <p className="sm-note">
                  Ngừng dịch vụ sẽ ngăn đăng ký/cấp thẻ mới. Thuê bao đang dùng
                  gói vẫn giữ liên kết để đối chiếu.
                </p>
              </>
            )}
            {editor.kind === "subscriber" && <SubscriberRegistration value={editor.value} state={state} onChange={change}
              onCreateCustomer={()=>{setParentEditor(editor);open({kind:"customer",value:emptyCustomer(editor.value.estate)})}}
              onEditCustomer={()=>{const customer=customers.get(editor.value.customerId);if(customer){setParentEditor(editor);open({kind:"customer",value:{...customer}})}}}
              onCreateVehicle={()=>{setParentEditor(editor);open({kind:"vehicle",value:emptyVehicle(editor.value.estate,editor.value.vehicle)})}}
              onEditVehicle={id=>{const vehicle=vehicleMap.get(id);if(vehicle){setParentEditor(editor);open({kind:"vehicle",value:{...vehicle}})}}}
              onCard={onCard}/>}
            {editor.kind === "issue" && issueSub && issueProfile && (
              <>
                <div className="sm-card-panel">
                  <CreditCard size={23} />
                  <div>
                    <Heading>{issueSub.id}</Heading>
                    <span>
                      {issueSub.owner} · {issueSub.type} ·{" "}
                      {issueProfile.vehicle}
                    </span>
                  </div>
                </div>
                {oldCard ? (
                  <div className="sm-warning">
                    <strong>
                      Thẻ cũ {oldCard.id} còn lưu hành (
                      {lookupCardStatus(oldCard, today)}).
                    </strong>
                    <p>
                      Cần thu hồi và kiểm tra vật lý hoặc lập biên bản mất/hỏng
                      trước khi cấp lại. Khóa thẻ đơn thuần chưa giải phóng thẻ
                      cũ.
                    </p>
                    <Button onClick={() => onCard(oldCard, issueSub.id)}>
                      Mở quản lý thẻ cũ
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="sm-form-grid">
                      <Field label="Bãi cấp thẻ" required>
                        <Select
                          aria-label="Bãi cấp thẻ"
                          value={editor.value.parkId}
                          onChange={(event) => {
                            change({ parkId: event.target.value, cardId: "" })
                            setCardQuery("")
                          }}
                          options={[
                            { value: "", label: "Chọn bãi" },
                            ...issueProfile.lots
                              .filter((lot) => lot.active)
                              .map((lot) => ({
                                value: lot.parkId,
                                label:
                                  managementParks.find(
                                    (park) => park.id === lot.parkId,
                                  )?.label || lot.parkId,
                              })),
                          ]}
                        />
                      </Field>
                      <Field label="Tìm thẻ trong kho">
                        <Input
                          type="search"
                          aria-label="Tìm thẻ cấp"
                          value={cardQuery}
                          onChange={(event) => setCardQuery(event.target.value)}
                          placeholder="Nhập mã thẻ…"
                        />
                      </Field>
                    </div>
                    <p className="sm-note">
                      Chỉ hiện thẻ Trong kho đúng bãi, loại {issueSub.type} và
                      phương tiện {issueProfile.vehicle}. Một thẻ được cấp cho
                      thuê bao và dùng tại các bãi được áp dụng.
                    </p>
                    <div className="sm-stock-choices">
                      {candidates.slice(0, 50).map((card) => (
                        <label key={card.id}>
                          <input
                            type="radio"
                            name="issue-card"
                            checked={editor.value.cardId === card.id}
                            onChange={() => change({ cardId: card.id })}
                          />
                          <strong>{card.id}</strong>
                          <span>
                            {card.type} · {card.vehicle} · {card.park}
                          </span>
                        </label>
                      ))}
                      {!candidates.length && (
                        <div className="sm-empty">
                          Chưa có thẻ phù hợp trong kho. Kiểm tra bãi cấp thẻ
                          hoặc nhập thêm thẻ.
                        </div>
                      )}
                    </div>
                    <Field
                      label={
                        issueSub.cardId ? "Lý do cấp lại" : "Ghi chú cấp thẻ"
                      }
                      required
                    >
                      <Textarea
                        aria-label="Lý do cấp thẻ"
                        maxLength={500}
                        value={editor.value.reason}
                        onChange={(event) =>
                          change({ reason: event.target.value })
                        }
                      />
                    </Field>
                  </>
                )}
              </>
            )}
            {editor.kind === "status" && statusSub && statusProfile && (
              <>
                <div className="sm-card-panel">
                  <FileText size={22} />
                  <div>
                    <Heading>{statusSub.id}</Heading>
                    <span>
                      {statusSub.owner} · {statusSub.type} · {statusSub.plate}
                    </span>
                  </div>
                  <Badge tone={tone(statusProfile.status)}>
                    Hiện tại: {statusProfile.status}
                  </Badge>
                </div>
                <Field label="Trạng thái thuê bao mới" required>
                  <Select
                    aria-label="Trạng thái thuê bao mới"
                    value={editor.value.status}
                    onChange={(event) => change({ status: event.target.value })}
                    options={subscriptionStates
                      .filter((value) => value !== statusProfile.status)
                      .map((value) => ({ value, label: value }))}
                  />
                </Field>
                <p className={editor.value.status === "Đã hủy" ? "sm-warning" : "sm-note"}>
                  {editor.value.status === "Đã hủy"
                    ? "Hủy là trạng thái cuối, không thể kích hoạt lại hoặc chỉnh sửa sau này. Thao tác này không tự thu hồi thẻ về kho — thẻ đang lưu hành vẫn cần xử lý riêng tại Quản lý thẻ."
                    : "Thay đổi trạng thái thuê bao sẽ áp dụng ngay và được lưu vào Lịch sử thay đổi. Thẻ vật lý đang gắn (nếu có) không tự động về kho."}
                </p>
                <Field label="Lý do thay đổi" required>
                  <Textarea
                    aria-label="Lý do trạng thái thuê bao"
                    maxLength={500}
                    value={editor.value.reason}
                    onChange={(event) => change({ reason: event.target.value })}
                  />
                </Field>
              </>
            )}
            {editor.kind === "delete" && deleteSub && deleteProfile && (
              <>
                <div className="sm-card-panel">
                  <Trash2 size={22} />
                  <div>
                    <Heading>{deleteSub.id}</Heading>
                    <span>
                      {deleteSub.owner} · {deleteSub.type} · {deleteSub.plate}
                    </span>
                  </div>
                  <Badge tone={tone(deleteProfile.status)}>
                    {deleteProfile.status}
                  </Badge>
                </div>
                {deleteCard ? (
                  <div className="sm-warning">
                    <strong>
                      Không thể xóa: thuê bao đang có thẻ lưu hành {deleteCard.id} (
                      {lookupCardStatus(deleteCard, today)}).
                    </strong>
                    <p>
                      Vui lòng thu hồi kiểm tra vật lý hoặc lập biên bản mất / hỏng
                      cho thẻ trước khi xóa thuê bao.
                    </p>
                    <Button onClick={() => onCard(deleteCard, deleteSub.id)}>
                      Mở quản lý thẻ
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="sm-warning">
                      <strong>Xóa thuê bao {deleteSub.id}?</strong>
                      <p>
                        Thuê bao sẽ bị xóa khỏi danh sách và không thể hoàn tác. Các phương tiện
                        đã gắn sẽ được giải phóng để đăng ký thuê bao mới.
                      </p>
                    </div>
                    <Field label="Lý do xóa (tùy chọn)">
                      <Textarea
                        aria-label="Lý do xóa thuê bao"
                        maxLength={500}
                        placeholder="Ví dụ: Tạo nhầm thông tin thuê bao…"
                        value={editor.value.reason}
                        onChange={(event) => change({ reason: event.target.value })}
                      />
                    </Field>
                  </>
                )}
              </>
            )}
            {(editor.kind === "customer" ||
              editor.kind === "vehicle" ||
              editor.kind === "service" ||
              editor.kind === "subscriber") &&
              editor.value.id && <AuditInformation record={editor.value} />}
            {error && (
              <p className="sm-error" role="alert" ref={errorRef} tabIndex={-1}>
                {error}
              </p>
            )}
            <button
              type="submit"
              className="sm-hidden-submit"
              tabIndex={-1}
              aria-hidden="true"
            />
          </Form>
        </Overlay>
      )}
      {importModal && (
        <Overlay
          wide
          title="Tải lên danh sách thuê bao"
          subtitle="Nhập hàng loạt thuê bao mới hoặc cập nhật thuê bao theo mã từ tệp Excel / CSV."
          onClose={() => setImportModal(null)}
          dismissOnBackdrop={false}
          footer={
            <>
              <Button onClick={() => setImportModal(null)}>Đóng</Button>
              <Button
                variant="primary"
                disabled={importModal.busy || !importValidCount}
                onClick={confirmSubscriptionImport}
              >
                <Check size={14} />
                Nhập {fmt(importValidCount)} thuê bao hợp lệ
              </Button>
            </>
          }
        >
          <div className="sm-form">
            <Field
              label="Công ty PnL"
              required
              hint="Khách hàng, phương tiện, bãi xe và thẻ trong tệp phải thuộc công ty PnL đã chọn."
            >
              <Select
                aria-label="Công ty PnL nhập thuê bao"
                value={importModal.estate}
                onChange={(event) =>
                  setImportModal((prev) =>
                    prev ? { ...prev, estate: event.target.value } : prev,
                  )
                }
                options={estateOptions}
              />
            </Field>
            <div
              className="op-dropzone"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                void readSubscriptionImportFile(event.dataTransfer.files[0])
              }}
            >
              <span className="op-upload-icon">
                <Upload size={24} />
              </span>
              <Heading level={3}>
                {importModal.busy
                  ? "Đang đọc và kiểm tra tệp…"
                  : importModal.fileName || "Kéo thả tệp Excel / CSV vào đây"}
              </Heading>
              <span className="muted">
                {importModal.fileName
                  ? `${fmt(checkedImportRows.length)} dòng · ${fmt(importValidCount)} hợp lệ · ${fmt(importErrorCount)} lỗi`
                  : "Định dạng .xlsx, .xls, .csv · Tối đa 10 MB (tối đa 5.000 dòng)"}
              </span>
              <Button
                disabled={importModal.busy}
                onClick={() => importFileRef.current?.click()}
              >
                <Upload size={14} />
                {importModal.fileName ? "Chọn tệp khác" : "Chọn tệp"}
              </Button>
              <Input
                ref={importFileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                aria-label="Tệp danh sách thuê bao"
                className="op-file-input"
                onChange={(event) =>
                  void readSubscriptionImportFile(event.target.files?.[0])
                }
              />
            </div>
            {importModal.fileError && (
              <p className="sm-error" role="alert">
                {importModal.fileError}
              </p>
            )}
            <div className="op-upload-links">
              <Button
                variant="link"
                onClick={() =>
                  void writeExcel(
                    "MauNhapThueBao",
                    buildSubscriptionImportTemplateRows(state, importModal.estate),
                  )
                }
              >
                <Download size={13} />
                Tải tệp mẫu (.xlsx)
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  setImportModal((prev) =>
                    prev
                      ? {
                          ...prev,
                          fileName: "Danh_sach_thue_bao_minh_hoa.xlsx",
                          fileError: "",
                          tab: "all",
                          rows: buildSubscriptionImportDemoRows(state, prev.estate),
                        }
                      : prev,
                  )
                }
              >
                Dùng dữ liệu minh họa
              </Button>
            </div>
            {!!checkedImportRows.length && (
              <div className="sm-import-preview">
                <div className="sm-import-toolbar">
                  <div className="op-review-tabs">
                    {(
                      [
                        ["all", `Tất cả (${checkedImportRows.length})`],
                        ["valid", `Hợp lệ (${importValidCount})`],
                        ["error", `Lỗi (${importErrorCount})`],
                      ] as const
                    ).map(([tabKey, label]) => (
                      <Button
                        key={tabKey}
                        variant="ghost"
                        className={importModal.tab === tabKey ? "selected" : ""}
                        onClick={() =>
                          setImportModal((prev) =>
                            prev ? { ...prev, tab: tabKey } : prev,
                          )
                        }
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  {importErrorCount > 0 && (
                    <Button
                      variant="ghost"
                      onClick={() =>
                        void writeExcel(
                          "LoiNhapThueBao",
                          checkedImportRows
                            .filter((row) => !!row.error)
                            .map((row) => ({
                              "Dòng": String(row.rowNumber),
                              "Mã thuê bao": row.code,
                              "Chủ thuê bao": row.owner,
                              "Thành viên": row.members,
                              "Bãi xe": row.parks,
                              "Dịch vụ": row.services,
                              "Biển số": row.plates,
                              "Mã thẻ": row.cardId,
                              "Hiệu lực từ": row.from,
                              "Hiệu lực đến": row.to,
                              "Lý do lỗi": row.error,
                            })),
                        )
                      }
                    >
                      <Download size={13} />
                      Tải danh sách lỗi
                    </Button>
                  )}
                </div>
                <div className="table-scroll">
                  <table className="data-table sm-import-table">
                    <thead>
                      <tr>
                        <th>Dòng</th>
                        <th>Thao tác</th>
                        <th>Chủ thuê bao</th>
                        <th>Thành viên</th>
                        <th>Bãi xe &amp; Dịch vụ</th>
                        <th>Biển số</th>
                        <th>Thẻ</th>
                        <th>Kết quả kiểm tra</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleImportRows.slice(0, 100).map((row) => (
                        <tr key={row.rowNumber}>
                          <td>{row.rowNumber}</td>
                          <td>
                            <Badge tone={row.mode === "Cập nhật" ? "blue" : "neutral"}>
                              {row.mode}
                            </Badge>
                          </td>
                          <td>{row.ownerLabel}</td>
                          <td>{row.membersLabel}</td>
                          <td className="sm-cell-wrap">{row.lotsLabel}</td>
                          <td>{row.platesLabel}</td>
                          <td>{row.cardLabel}</td>
                          <td className="sm-cell-wrap">
                            {row.error ? (
                              <span className="sm-import-error">{row.error}</span>
                            ) : (
                              <Badge tone="green">Hợp lệ</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </Overlay>
      )}
      {vehicleImportOpen && (
        <VehicleImportModal
          state={state}
          initialEstate={
            appliedFilters.estate.length === 1 ? appliedFilters.estate[0] : ""
          }
          onClose={() => setVehicleImportOpen(false)}
          onApplied={(next, summary) => {
            onChange(next)
            setVehicleImportOpen(false)
            notify(summary)
          }}
        />
      )}
      {deleteVehicleTarget && (
        <Overlay
          title="Xóa xe?"
          onClose={() => {
            setDeleteVehicleTarget(null)
            setDeleteVehicleError("")
          }}
          footer={
            <>
              <Button
                onClick={() => {
                  setDeleteVehicleTarget(null)
                  setDeleteVehicleError("")
                }}
              >
                Hủy
              </Button>
              <Button
                variant="primary"
                disabled={linkedCount("vehicle", deleteVehicleTarget.id) > 0}
                onClick={confirmDeleteVehicle}
              >
                <Trash2 size={14} />
                Xác nhận xóa
              </Button>
            </>
          }
        >
          <p>
            Xe <strong>“{deleteVehicleTarget.plate}”</strong> (
            {deleteVehicleTarget.id}) sẽ bị xóa khỏi danh sách và không thể hoàn
            tác.
          </p>
          {linkedCount("vehicle", deleteVehicleTarget.id) > 0 && (
            <div className="sm-warning">
              <strong>
                Không thể xóa xe đang gắn với{" "}
                {linkedCount("vehicle", deleteVehicleTarget.id)} thuê bao.
              </strong>
              <p>
                Theo quy tắc hệ thống, xe đã phát sinh thuê bao (kể cả thuê bao
                đã hủy) không thể xóa khỏi danh sách.
              </p>
              <Button
                onClick={() => {
                  const targetId = deleteVehicleTarget.id
                  setDeleteVehicleTarget(null)
                  setDeleteVehicleError("")
                  setDetail(null)
                  onNavigate("subscriptions", `vehicle:${targetId}`)
                }}
              >
                Xem {linkedCount("vehicle", deleteVehicleTarget.id)} thuê bao
                liên quan
                <ArrowRight size={14} />
              </Button>
            </div>
          )}
          {deleteVehicleError && (
            <p className="sm-error" role="alert">
              {deleteVehicleError}
            </p>
          )}
        </Overlay>
      )}
      {customerImportOpen && (
        <CustomerImportModal
          state={state}
          defaultEstate={appliedFilters.estate.length === 1 ? appliedFilters.estate[0] : ""}
          lockedEstate={customerPerms.scopedEstate}
          actor={actorName}
          onConfirm={handleCustomerImportConfirm}
          onClose={() => setCustomerImportOpen(false)}
        />
      )}
      {customerAuditId && customers.get(customerAuditId) && (
        <CustomerAuditDrawer
          customerName={customers.get(customerAuditId)!.name}
          customerCode={customerAuditId}
          entries={customerHistory(state, customerAuditId)}
          onClose={() => setCustomerAuditId(null)}
        />
      )}
      {paymentEditor && (
        <Overlay
          title={`Ghi nhận thu phí thuê bao · ${paymentEditor.id}`}
          subtitle={`Kỳ thu phí tháng ${paymentEditor.month.slice(5)}/${paymentEditor.month.slice(0, 4)}${paymentEditor.ruleCode ? ` · Biểu phí ${paymentEditor.ruleCode}` : ""}`}
          onClose={() => {
            setPaymentEditor(null)
            setPaymentError("")
          }}
          footer={
            <>
              <Button
                onClick={() => {
                  setPaymentEditor(null)
                  setPaymentError("")
                }}
              >
                Hủy
              </Button>
              <Button type="submit" form="sm-payment-form" variant="primary">
                {paymentEditor.paid ? "Xác nhận đã thu" : "Lưu trạng thái chưa thu"}
              </Button>
            </>
          }
        >
          <Form
            id="sm-payment-form"
            onSubmit={(event) => {
              event.preventDefault()
              savePaymentModal()
            }}
          >
            {(() => {
              const targetSub = state.subscriptions.find((row) => row.id === paymentEditor.id)
              const targetProfile = profiles.get(paymentEditor.id)
              const owner = targetProfile ? customers.get(targetProfile.customerId) : undefined
              const split = subscriptionFeeTaxSplit(
                paymentEditor.amount,
                paymentEditor.vatRate,
              )
              return (
                <>
                  <div className="sm-payment-modal-summary">
                    <div>
                      <span>Chủ thuê bao</span>
                      <strong>{owner?.name || targetSub?.owner || "—"}</strong>
                    </div>
                    <div>
                      <span>Nhóm · Phương tiện</span>
                      <strong>
                        {targetSub?.group || "—"} · {targetProfile?.vehicle || "—"}
                      </strong>
                    </div>
                    <div>
                      <span>Tách thuế VAT ({paymentEditor.vatRate}%)</span>
                      <strong>
                        Chưa VAT {fmt(split.net)} ₫ · VAT {fmt(split.vat)} ₫
                      </strong>
                    </div>
                  </div>
                  <div className="parking-form-grid">
                    <Field label="Trạng thái thu phí" required>
                      <Select
                        value={paymentEditor.paid ? "paid" : "unpaid"}
                        options={[
                          { value: "paid", label: "Đã thu phí" },
                          { value: "unpaid", label: "Chưa thu phí" },
                        ]}
                        onChange={(event) =>
                          setPaymentEditor({
                            ...paymentEditor,
                            paid: event.target.value === "paid",
                          })
                        }
                      />
                    </Field>
                    <Field label="Số tiền / tháng (₫)" required>
                      <Input
                        type="number"
                        min={0}
                        max={100000000}
                        step={1000}
                        value={paymentEditor.amount}
                        onChange={(event) =>
                          setPaymentEditor({
                            ...paymentEditor,
                            amount: Math.max(
                              0,
                              Math.round(Number(event.target.value) || 0),
                            ),
                          })
                        }
                      />
                    </Field>
                    {paymentEditor.paid && (
                      <>
                        <Field label="Hình thức thanh toán" required>
                          <Select
                            value={paymentEditor.method}
                            options={[...subscriptionPaymentMethods]}
                            onChange={(event) =>
                              setPaymentEditor({
                                ...paymentEditor,
                                method: event.target.value as SubscriptionPaymentMethod,
                              })
                            }
                          />
                        </Field>
                        <Field label="Ngày thu phí" required>
                          <Input
                            type="date"
                            value={paymentEditor.paidDay}
                            onChange={(event) =>
                              setPaymentEditor({
                                ...paymentEditor,
                                paidDay: event.target.value,
                              })
                            }
                          />
                        </Field>
                      </>
                    )}
                    <Field label="Số phiếu thu / Mã tham chiếu">
                      <Input
                        maxLength={80}
                        placeholder="VD: PT-TB-1201"
                        value={paymentEditor.reference}
                        onChange={(event) =>
                          setPaymentEditor({
                            ...paymentEditor,
                            reference: event.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field label="Ghi chú">
                      <Input
                        maxLength={200}
                        placeholder="Ghi chú thu phí tháng…"
                        value={paymentEditor.note}
                        onChange={(event) =>
                          setPaymentEditor({
                            ...paymentEditor,
                            note: event.target.value,
                          })
                        }
                      />
                    </Field>
                  </div>
                  {paymentError && (
                    <p className="sm-error" role="alert">
                      {paymentError}
                    </p>
                  )}
                </>
              )
            })()}
          </Form>
        </Overlay>
      )}
      {discard && (
        <Overlay
          title="Bỏ thay đổi chưa lưu?"
          onClose={() => setDiscard(false)}
          footer={
            <>
              <Button onClick={() => setDiscard(false)}>Tiếp tục nhập</Button>
              <Button variant="primary" onClick={finishClose}>
                Bỏ thay đổi
              </Button>
            </>
          }
        >
          <p>
            Dữ liệu đang nhập chưa được lưu. Bạn có muốn bỏ các thay đổi này?
          </p>
        </Overlay>
      )}
      <footer className="sm-footer">
        VParking CMS · Dữ liệu minh họa dùng chung trong phiên · Báo cáo theo kỳ
        giữ nguyên dữ liệu đã chốt
      </footer>
    </div>
  )
}
