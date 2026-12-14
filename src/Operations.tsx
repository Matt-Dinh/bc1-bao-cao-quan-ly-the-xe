import { useEffect, useRef, useState } from "react"
import CardGeographyFields from "./CardGeographyFields"
import CardLookupFilterPanel from "./CardLookupFilterPanel"
import ReportPeriodFields from "./ReportPeriodFields"
import { defaultCardGeography, regionName } from "./card-regions"
import type { CardGeography } from "./card-regions"
import {
  VPActiveFilters,
  VPChipSingleSelect,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
  standardPeriodPresets,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"
import CardImportRows from "./CardImportRows"
import CardEditor from "./CardEditor"
import CardTripHistory, { useCardTripEvents } from "./CardTripHistory"
import type { CardTripSource } from "./CardTripHistory"
import { ParkingTabs } from "./parking-ui"
import { managementUnits } from "./subscription-model"
import {
  checkCardImportRows,
  emptyImportRow,
  findImportPark,
  groupImportRowsByPark,
  resolveImportParkKey,
} from "./card-import"
import type { CardImportRow } from "./card-import"
import { cardTechnologies, unknownTechnology } from "./vehicle-energy"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  Building2,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CreditCard,
  Download,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  History,
  Info,
  LockKeyhole,
  Package,
  Pencil,
  Plus,
  ScanLine,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  UnlockKeyhole,
  Upload,
  Warehouse,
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
  alertNames,
  cardTypes,
  cards,
  columnNames,
  customerGroups,
  date,
  estates,
  parkUrbanArea,
  fmt,
  maxDate,
  normalize,
  today,
  vehicles,
} from "./data"
import type { Card } from "./data"
import type { ReactNode } from "react"
import {
  cardHistory,
  defaultCardLookupFilters,
  lookupCardStatus,
  lookupParkKey,
  lookupSelection,
  lookupStatusesForLifecycle,
  matchesCardKeyword,
  sortCardLookupRows,
  stockMetricLabels,
} from "./report-model"
import type { CardEvent, CardLookupFilters, LookupSort, ReportLookupResult } from "./report-model"
import {
  applyOperation,
  cardStatuses,
  inventoryFirstDate,
  inventoryPeriodError,
  inventorySourceCards,
  isInventoryLivePeriod,
  lotSummary,
  matchesOperationDateRange,
  matchesOperationGeography,
  operationDateRangeError,
  operationMenus,
  seedOperations,
} from "./operations-model"
import type {
  CardOperationGeoFilter,
  Handoff,
  ImportAction,
  Incident,
  Lot,
  OperationAction,
  OperationDateRange,
  OperationScreen,
  Subscription,
} from "./operations-model"
import type { OperationState } from "./operations-model"

const parks = estates.flatMap((e) =>
  e.parks.map((park, i) => ({
    key: `${e.id}:${i}`,
    estate: e.id,
    park,
    label: `${park} · ${e.short}`,
  })),
)
const residentApartmentCodes = [
  ...new Set(
    cards
      .filter((card) => card.group === "Cư dân" && card.apartment !== "—")
      .map((card) => card.apartment),
  ),
].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
const statusTone = (s: string) =>
  s === "Trong kho"
    ? "blue"
    : s === "Đang hoạt động"
      ? "green"
      : s === "Mất / hỏng"
        ? "red"
        : "neutral"
const maskedPhone = (p: string) =>
  p.includes("*") || p === "—" ? p : `${p.slice(0, 4)}****${p.slice(-3)}`
const movementNames = {
  import: stockMetricLabels[2],
  issue: stockMetricLabels[3],
  return: stockMetricLabels[4],
  loss: stockMetricLabels[5],
  lock: "Khóa thẻ",
} satisfies Record<CardEvent["kind"], string>
const eventTime = (event: CardEvent) => `${date(event.at.slice(0, 10))} ${event.at.slice(11, 16)}`
type CardListRow = { key: string; card: Card; event?: CardEvent }
const cardColumnsKey = "vparking:card-lookup:columns"
const basicCardColumns = ["id", "park", "type", "vehicle", "owner", "plate"]
const cardEventColumns = {
  eventTime: "Thời điểm phát sinh",
  movement: "Loại biến động",
  before: "Trạng thái trước",
  after: "Trạng thái sau",
}
interface RecordSelection {
  kind: "lot" | "handoff" | "incident"
  id: string
}
interface Editor {
  technology: string
  kind: "import" | "subscription" | "handoff"
  handoffLotId?: string
  parkKey: string
  supplier: string
  type: string
  vehicle: string
  owner: string
  phone: string
  plate: string
  group: string
  apartment: string
  apartmentQuery: string
  apartmentResults: string[] | null
  contract: string
  contractEnd: string
  effectiveFrom: string
  expiry: string
  code: string
  recipient: string
  note: string
  replacement: string
}
interface CardAction {
  kind: "lock" | "unlock" | "return" | "incident"
  cardId: string
  reason: string
  checked: boolean
  result: string
  incidentKind: "Mất" | "Hỏng"
  number: string
  fee: string
  date: string
}
export default function Operations({
  screen,
  initialImportsTab,
  lookupResult,
  lookupFilters,
  cardGeography,
  onLookupFilters,
  onBackToReport,
  focusCardId,
  onFocused,
  onLookup,
  onDirtyChange,
  onNotify,
  sharedState,
  cardTripSource,
  onStateChange,
}: {
  screen: OperationScreen | null
  initialImportsTab?: "lots" | "handoffs"
  lookupResult: ReportLookupResult | null
  lookupFilters: CardLookupFilters | null
  cardGeography?: CardGeography
  onLookupFilters: (filters: CardLookupFilters) => void
  onBackToReport?: () => void
  focusCardId: string | null
  onFocused: () => void
  onLookup: (filters: CardLookupFilters, focusCardId?: string) => void
  onDirtyChange: (dirty: boolean) => void
  onNotify: (text: string) => void
  sharedState?: OperationState
  cardTripSource?: CardTripSource
  onStateChange?: (state: OperationState) => void
}) {
  const [localState, setLocalState] = useState(seedOperations)
  const state = sharedState ?? localState
  const setState = onStateChange ?? setLocalState
  const [importsTab, setImportsTab] = useState<"lots" | "handoffs">(initialImportsTab ?? "lots")
  const [pickerIncludeOtherLots, setPickerIncludeOtherLots] = useState(false)
  useEffect(() => {
    if (initialImportsTab) setImportsTab(initialImportsTab)
  }, [initialImportsTab])
  const activeGeography = cardGeography ?? defaultCardGeography
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [estateFilter, setEstateFilter] = useState<string[]>([])
  const [regionFilter, setRegionFilter] = useState<string[]>([])
  const [parkFilter, setParkFilter] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState("")
  const [typeFilter, setTypeFilter] = useState("")
  const [vehicleFilter, setVehicleFilter] = useState("")
  const [inventoryPeriod, setInventoryPeriod] = useState<OperationDateRange>({
    start: today,
    end: today,
  })
  const [recordDateRange, setRecordDateRange] = useState<OperationDateRange>({
    start: "",
    end: "",
  })
  const [opScopeNotice, setOpScopeNotice] = useState("")
  const [opFilterOpen, setOpFilterOpen] = useState(false)
  const [opFilterDraft, setOpFilterDraft] = useState({
    estate: [] as string[],
    regionCodes: [] as string[],
    park: [] as string[],
    status: "",
    type: "",
    vehicle: "",
    dateStart: "",
    dateEnd: "",
  })
  const [page, setPage] = useState(1)
  const [showColumnSettings, setShowColumnSettings] = useState(false)
  const [cardColumnPreferences, setCardColumnPreferences] = useState(() => ({
    current: readColumnSelection(`${cardColumnsKey}:current`),
    snapshot: readColumnSelection(`${cardColumnsKey}:snapshot`),
    movement: readColumnSelection(`${cardColumnsKey}:movement`),
  }))
  const [size, setSize] = useState(20)
  const [lookupSort, setLookupSort] = useState<LookupSort>({ key: "", desc: false })
  const toggleLookupSort = (key: string) => {
    setLookupSort((current) =>
      current.key !== key
        ? { key, desc: false }
        : !current.desc
          ? { key, desc: true }
          : { key: "", desc: false },
    )
    setPage(1)
  }
  const [editor, setEditor] = useState<Editor | null>(null)
  const [dirty, setDirty] = useState(false)
  const [cardEdit, setCardEdit] = useState<{id:string;fromDetail:boolean}|null>(null)
  const [cardEditDirty,setCardEditDirty]=useState(false)
  const [discard, setDiscard] = useState(false)
  const [importRows, setImportRows] = useState<CardImportRow[]>([])
  const [importMethod, setImportMethod] = useState<"manual" | "excel">("manual")
  const importDrafts = useRef<{ manual: CardImportRow[]; excel: CardImportRow[] }>({ manual: [emptyImportRow()], excel: [] })
  const [importStage, setImportStage] = useState(0)
  const [fileName, setFileName] = useState("")
  const [fileError, setFileError] = useState("")
  const [fileBusy, setFileBusy] = useState(false)
  const [reviewTab, setReviewTab] = useState("all")
  const [selected, setSelected] = useState<string[]>([])
  const [scan, setScan] = useState("")
  const [scanError, setScanError] = useState("")
  const [picker, setPicker] = useState(false)
  const [pickerQuery, setPickerQuery] = useState("")
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState("Thông tin thẻ")
  const [action, setAction] = useState<CardAction | null>(null)
  const initialAction = useRef<CardAction | null>(null)
  const actionDirty =
    !!action && JSON.stringify(action) !== JSON.stringify(initialAction.current)
  const [actionError, setActionError] = useState("")
  const [record, setRecord] = useState<RecordSelection | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const lastScreen = useRef(screen)
  const formRef = useRef<HTMLDivElement>(null)
  const reportLookup = lookupFilters?.mode !== "current" ? lookupResult : null
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 500)
    return () => clearTimeout(timer)
  }, [search])
  useEffect(() => {
    onDirtyChange((!!editor && dirty) || actionDirty || cardEditDirty)
  }, [editor, dirty, actionDirty, cardEditDirty, onDirtyChange])
  useEffect(() => {
    const changed = (!!editor && dirty) || actionDirty || cardEditDirty
    const handler = (e: BeforeUnloadEvent) => {
      if (changed) {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [editor, dirty, actionDirty, cardEditDirty])
  useEffect(() => {
    if (lastScreen.current !== screen) {
      const fromWarehouse =
        lastScreen.current === "inventory" && screen === "lookup"
      setEditor(null)
      setCardEdit(null)
      setCardEditDirty(false)
      setDirty(false)
      setAction(null)
      setDetailId(null)
      setShowColumnSettings(false)
      if (!fromWarehouse) {
        setSearch("")
        setQuery("")
        setEstateFilter([])
        setRegionFilter([])
        setParkFilter([])
        setTypeFilter("")
        setVehicleFilter("")
        setStatusFilter("")
        setInventoryPeriod({ start: today, end: today })
        setRecordDateRange({ start: "", end: "" })
        setOpScopeNotice("")
      }
      setPage(1)
      lastScreen.current = screen
    }
  }, [screen])
  useEffect(() => {
    if (screen === "lookup" && focusCardId) {
      setDetailId(focusCardId)
      setDetailTab("Thông tin thẻ")
      setEstateFilter([])
      setRegionFilter([])
      setParkFilter([])
      setTypeFilter("")
      setVehicleFilter("")
      setStatusFilter("")
      onFocused()
    }
  }, [focusCardId, screen, onFocused])
  const section = operationMenus.find((m) => m.id === screen)
  const isCardList = screen === "inventory" || screen === "lookup"
  const park = parks.find((p) => p.key === editor?.parkKey)
  const opGeo: CardOperationGeoFilter = {
    estate: estateFilter,
    regionCodes: regionFilter,
    park: parkFilter,
  }
  const inventoryData =
    screen === "inventory"
      ? inventorySourceCards(state.cards, inventoryPeriod)
      : { cards: state.cards, isSnapshot: false, asOf: today }
  const baseOpCards = screen === "inventory" ? inventoryData.cards : state.cards
  const scope = baseOpCards.filter((c) =>
    matchesOperationGeography(c.estate, c.park, opGeo, activeGeography),
  )
  const actCard = state.cards.find((c) => c.id === action?.cardId)
  const editingCard = state.cards.find(c=>c.id===cardEdit?.id)
  function openCardEdit(card:Card) {
    if(reportLookup) return
    setCardEdit({id:card.id,fromDetail:detailId===card.id})
    setDetailId(null)
  }
  const subscription = state.subscriptions.find(
    (s) => s.id === editor?.replacement,
  )
  const originalCard = state.cards.find((c) => c.id === subscription?.cardId)
  const replacementReady =
    !subscription ||
    (!subscription.ended &&
      !!originalCard &&
      ["Trong kho", "Mất / hỏng"].includes(originalCard.status))
  const chosen = state.cards.find(
    (c) => normalize(c.id) === normalize(editor?.code || ""),
  )
  const handoffSourceLot = editor?.handoffLotId
    ? state.lots.find((l) => l.id === editor.handoffLotId)
    : undefined
  const handoffLotReadyCards = handoffSourceLot
    ? lotSummary(state, handoffSourceLot).readyTransientCards
    : []
  const candidates = state.cards.filter(
    (c) =>
      c.status === "Trong kho" &&
      c.estate === park?.estate &&
      c.park === park?.park &&
      (editor?.kind === "handoff"
        ? c.type === "Vãng lai"
        : c.vehicle === editor?.vehicle),
  )
  const pickerSource =
    editor?.kind === "handoff" && handoffSourceLot && !pickerIncludeOtherLots
      ? handoffLotReadyCards
      : candidates
  const pickerCards = pickerSource.filter(
    (c) =>
      !pickerQuery.trim() || normalize(c.id).includes(normalize(pickerQuery)),
  )
  const foundCardError =
    editor?.code &&
    (!chosen
      ? "Không tìm thấy mã thẻ."
      : chosen.status !== "Trong kho"
        ? "Thẻ không ở trạng thái Trong kho."
        : chosen.estate !== park?.estate || chosen.park !== park?.park
          ? "Thẻ không thuộc kho bãi đã chọn."
          : chosen.vehicle !== editor.vehicle
            ? "Loại phương tiện của thẻ không khớp."
            : "")
  const fieldErrors = {
    phone:
      editor?.phone && !editor.replacement && !/^\d{10}$/.test(editor.phone)
        ? "Số điện thoại phải có đúng 10 chữ số."
        : "",
    plate:
      editor?.plate &&
      !editor.replacement &&
      (!/^[A-Za-z0-9Đđ.\s-]+$/.test(editor.plate) || !normalize(editor.plate))
        ? "Biển số chỉ gồm chữ không dấu, số và dấu phân cách."
        : "",
    expiry:
      editor?.expiry && editor.expiry < editor.effectiveFrom
        ? "Ngày hết hiệu lực phải từ ngày bắt đầu trở đi."
        : "",
    contract:
      editor?.contractEnd &&
      editor.group === "Gian hàng" &&
      editor.contractEnd < today
        ? "Hợp đồng gian hàng đã hết hiệu lực."
        : "",
  }
  const canActivate =
    !!editor &&
    !!park &&
    !!chosen &&
    !foundCardError &&
    replacementReady &&
    (!editor.replacement
      ? editor.owner.trim() &&
        /^\d{10}$/.test(editor.phone) &&
        normalize(editor.plate) &&
        !fieldErrors.plate &&
        (editor.type === "VIP" ||
          (editor.group &&
            (editor.group !== "Cư dân" || editor.apartment) &&
            (editor.group !== "Gian hàng" ||
              (editor.contract.trim() && editor.contractEnd >= today))))
      : editor.note.trim()) &&
    editor.effectiveFrom &&
    (!editor.expiry ? editor.type === "VIP" : !fieldErrors.expiry)
  const set = (key: Exclude<keyof Editor, "apartmentResults">, value: string) => {
    const switchesToVip = key === "type" && value === "VIP"
    const resetsApartment = key === "group" || switchesToVip
    setEditor((old) =>
      old
        ? {
            ...old,
            [key]: value,
            ...(key === "parkKey" || key === "vehicle" ? { code: "" } : {}),
            ...(switchesToVip ? { group: "", contract: "" } : {}),
            ...(resetsApartment ? { apartmentQuery: "" } : {}),
            ...(resetsApartment || key === "apartmentQuery"
              ? { apartment: "", apartmentResults: null }
              : {}),
          }
        : old,
    )
    setDirty(true)
    if (key === "parkKey") {
      setSelected([])
      setScanError("")
    }
  }
  function searchApartments() {
    if (!editor) return
    const query = normalize(editor.apartmentQuery)
    if (!query) return
    setEditor({
      ...editor,
      apartmentResults: residentApartmentCodes.filter((code) =>
        normalize(code).includes(query),
      ),
    })
  }
  function openEditor(kind: Editor["kind"], replace?: Subscription) {
    const selectedPark = replace
      ? parks.find((p) => {
          const c = state.cards.find((c) => c.id === replace.cardId)
          return p.estate === c?.estate && p.park === c?.park
        })
      : parkFilter.length === 1
        ? parks.find((p) => lookupParkKey(p.estate, p.park) === parkFilter[0])
        : undefined
    const c = replace ? state.cards.find((c) => c.id === replace.cardId) : null
    setEditor({
      kind,
      technology: "",
      parkKey: selectedPark?.key || "",
      supplier: "",
      type:
        replace?.type ||
        (kind === "subscription" ? "Thuê bao tháng" : "Vãng lai"),
      vehicle: c?.vehicle || "Ô tô",
      owner: replace?.owner || "",
      phone: replace?.phone || "",
      plate: replace?.plate || "",
      group: replace?.group || "Cư dân",
      apartment: replace?.apartment || "",
      apartmentQuery: "",
      apartmentResults: null,
      contract: replace?.contract || "",
      contractEnd: replace?.contractEnd || "2026-12-31",
      effectiveFrom: today,
      expiry:
        replace?.expiry && replace.expiry >= today
          ? replace.expiry
          : "2026-12-31",
      code: "",
      recipient: "",
      note: "",
      replacement: replace?.id || "",
    })
    setDirty(false)
    setImportRows([emptyImportRow()])
    setImportMethod("manual")
    importDrafts.current = { manual: [emptyImportRow()], excel: [] }
    setImportStage(0)
    setFileName("")
    setFileError("")
    setSelected([])
    setScan("")
    setScanError("")
    setReviewTab("all")
    setActionError("")
    window.scrollTo({ top: 0 })
  }
  const closeEditor = () => {
    if (dirty) setDiscard(true)
    else {
      setEditor(null)
      setDirty(false)
    }
  }
  const closeAction = () => {
    if (actionDirty) setDiscard(true)
    else setAction(null)
  }
  function commit(command: OperationAction, message: string) {
    try {
      const next = applyOperation(state, command)
      const keepEditor =
        !!editor && ["lock", "unlock", "incident"].includes(command.kind)
      setState(next)
      if (!keepEditor) {
        setEditor(null)
        setDirty(false)
      }
      setAction(null)
      setActionError("")
      setDetailId(null)
      setRecord(null)
      setPage(1)
      onNotify(message)
      return true
    } catch (e) {
      setActionError((e as Error).message)
      return false
    }
  }
  function openAction(
    kind: CardAction["kind"],
    card?: Card,
    incidentKind: Incident["kind"] = "Mất",
  ) {
    setDetailId(null)
    setActionError("")
    const draft: CardAction = {
      kind,
      cardId: card?.id || "",
      reason: "",
      checked: false,
      result: "",
      incidentKind,
      number: `BB-20261029-${String(state.incidents.length + 1).padStart(3, "0")}`,
      fee: card?.type === "Vãng lai" && incidentKind === "Mất" ? "50000" : "0",
      date: today,
    }
    initialAction.current = draft
    setAction(draft)
  }
  function saveAction() {
    if (!action || !actCard) return
    const incident: Incident = {
      id: action.number.trim(),
      cardId: actCard.id,
      kind: action.kind === "return" ? "Hỏng" : action.incidentKind,
      reason: action.reason.trim(),
      fee: Number(action.fee),
      date: action.date,
      fromReturn: action.kind === "return",
    }
    if (action.kind === "return")
      commit(
        {
          kind: "return",
          cardId: actCard.id,
          checked: action.checked,
          result: action.result,
          reason: action.reason,
          incident: action.result === "damaged" ? incident : undefined,
        },
        action.result === "pass"
          ? "Đã thu hồi thẻ đạt kiểm tra về đúng kho bãi."
          : "Đã thu hồi và lập biên bản hỏng. Thẻ không được đưa vào kho sẵn sàng cấp.",
      )
    else if (action.kind === "incident")
      commit(
        { kind: "incident", incident },
        "Đã lập biên bản và chuyển thẻ sang Mất / hỏng.",
      )
    else
      commit(
        { kind: action.kind, cardId: actCard.id, reason: action.reason },
        action.kind === "lock"
          ? "Đã khóa thẻ. Thẻ không được phép sử dụng."
          : "Đã mở khóa thẻ.",
      )
  }
  function openLotHandoff(lot: Lot) {
    const lotPark = parks.find((p) => p.estate === lot.estate && p.park === lot.park)
    const readyIds = lotSummary(state, lot).readyTransientCards.map((c) => c.id)
    openEditor("handoff")
    setEditor((old) =>
      old
        ? {
            ...old,
            handoffLotId: lot.id,
            parkKey: lotPark?.key || "",
          }
        : old,
    )
    setPickerIncludeOtherLots(false)
    setSelected(readyIds.length <= 20 ? readyIds : [])
  }
  function checkRows(rows: (string | CardImportRow)[]) {
    return checkCardImportRows(
      rows.map((row) => (typeof row === "string" ? { ...emptyImportRow(), id: row } : row)),
      state.cards,
      editor?.technology || "",
      editor?.parkKey || "",
    )
  }
  function switchImportMethod(method: "manual" | "excel") {
    if (method === importMethod) return
    importDrafts.current[importMethod] = importRows
    setImportRows(checkRows(importDrafts.current[method]))
    setImportMethod(method)
    setFileError("")
    setDirty(true)
  }
  useEffect(() => {
    if (editor?.kind === "import")
      setImportRows((rows) =>
        checkCardImportRows(rows, state.cards, editor.technology, editor.parkKey || ""),
      )
  }, [editor?.technology, editor?.parkKey, state.cards])
  async function readFile(file?: File) {
    if (!file) return
    setFileError("")
    setFileBusy(true)
    try {
      if (!/\.(xlsx|xls)$/i.test(file.name))
        throw new Error("Chỉ nhận tệp Excel XLSX hoặc XLS.")
      if (file.size > 10 * 1024 * 1024)
        throw new Error("Tệp vượt quá dung lượng tối đa 10 MB.")
      const data = await file.arrayBuffer(),
        bytes = new Uint8Array(data)
      if (
        !(
          (bytes[0] === 0x50 && bytes[1] === 0x4b) ||
          (bytes[0] === 0xd0 && bytes[1] === 0xcf)
        )
      )
        throw new Error("Nội dung tệp không phải Excel hợp lệ.")
      const XLSX = await import("xlsx"),
        book = XLSX.read(data, { type: "array" })
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        book.Sheets[book.SheetNames[0]],
        { defval: "", raw: false },
      )
      if (!rows.length || !Object.keys(rows[0]).includes("Mã thẻ"))
        throw new Error("Tệp cần có cột “Mã thẻ” và ít nhất một dòng dữ liệu.")
      if (rows.length > 10000)
        throw new Error(
          "Mỗi lần nhập tối đa 10.000 mã thẻ. Vui lòng chia nhỏ tệp.",
        )
      setImportRows(
        checkRows(
          rows.map((r) => {
            const rawPark = String(r["Kho bãi nhận"] || r["Bãi xe"] || r["Kho bãi"] || "").trim()
            return {
              id: String(r["Mã thẻ"]),
              parkKey: rawPark ? resolveImportParkKey(rawPark) : "",
              frontCode: String(r["Mã thẻ mặt trước"] || ""),
              rearCode: String(r["Mã thẻ mặt sau"] || ""),
              technology: String(r["Kiểu thẻ"] || ""),
              error: "",
            }
          }),
        ),
      )
      setFileName(file.name)
      setDirty(true)
    } catch (e) {
      setImportRows([])
      setFileName("")
      setFileError((e as Error).message)
    } finally {
      setFileBusy(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }
  async function workbook(name: string, rows: Record<string, unknown>[]) {
    const XLSX = await import("xlsx")
    const clean = rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [
          k,
          typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v,
        ]),
      ),
    )
    const book = XLSX.utils.book_new(),
      sheet = XLSX.utils.json_to_sheet(clean)
    sheet["!cols"] = Object.keys(clean[0] || {}).map(() => ({ wch: 25 }))
    XLSX.utils.book_append_sheet(book, sheet, "DuLieu")
    XLSX.writeFile(book, `VParking_${name}_20261029.xlsx`)
  }
  function addScanned() {
    const ids = scan
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!ids.length) {
      setScanError("Vui lòng quét hoặc nhập mã thẻ.")
      return
    }
    const found = ids.map((id) =>
      candidates.find((c) => normalize(c.id) === normalize(id)),
    )
    if (found.some((c) => !c)) {
      setScanError(
        "Có mã không phải thẻ vãng lai trong kho của bãi đã chọn. Chưa thêm thẻ nào.",
      )
      return
    }
    if (
      new Set(ids.map(normalize)).size !== ids.length ||
      found.some((c) => selected.includes(c!.id))
    ) {
      setScanError("Danh sách có thẻ trùng hoặc đã được chọn.")
      return
    }
    setSelected((old) => [...old, ...found.map((c) => c!.id)])
    setScan("")
    setScanError("")
    setDirty(true)
  }
  const importGroups =
    editor?.kind === "import"
      ? groupImportRowsByPark(importRows, editor.parkKey || "")
      : []
  function saveEditor(another = false) {
    if (!editor) return
    setActionError("")
    if (editor.kind === "import") {
      const valid = checkRows(importRows).filter((row) => !row.error)
      const groups = groupImportRowsByPark(valid, editor.parkKey || "")
      if (!groups.length) return
      const supplier = editor.supplier.trim() || "Không ghi nhận"
      const batchGroup = groups.length > 1 ? `Đợt nhập ${date(today)}` : undefined
      const items: ImportAction[] = groups.map((group, idx) => ({
        kind: "import",
        lot: {
          method: importMethod,
          batchGroup,
          id: `LO-20261029-${String(state.lots.length + idx + 1).padStart(3, "0")}`,
          estate: group.park.estate,
          park: group.park.park,
          supplier,
          date: today,
          ids: group.rows.map((row) => row.id),
        },
        type: editor.type,
        vehicle: editor.vehicle,
        details: group.rows.map((row) => ({
          id: row.id,
          frontCode: row.frontCode,
          rearCode: row.rearCode,
          technology: row.technology || editor.technology,
        })),
      }))
      const totalCards = valid.length
      const saved = commit(
        items.length === 1 ? items[0] : { kind: "importBatch", items },
        items.length === 1
          ? `Đã nhập ${totalCards} thẻ hợp lệ vào kho ${groups[0].park.park}.`
          : `Đã nhập ${totalCards} thẻ hợp lệ, tự tách thành ${items.length} lô theo ${items.length} kho bãi nhận.`,
      )
      if (saved) setImportsTab("lots")
      if (saved && another) {
        setEditor({ ...editor })
        setImportRows([emptyImportRow()])
        importDrafts.current.manual = [emptyImportRow()]
        setImportStage(0)
        setDirty(false)
      }
    } else if (editor.kind === "handoff") {
      if (!park) return
      commit(
        {
          kind: "handoff",
          handoff: {
            id: `BG-20261029-${String(state.handoffs.length + 1).padStart(3, "0")}`,
            lotId: editor.handoffLotId || undefined,
            estate: park.estate,
            park: park.park,
            recipient: editor.recipient.trim(),
            ids: selected,
            date: today,
            note: editor.note.trim(),
          },
        },
        `Đã bàn giao ${selected.length} thẻ vãng lai. Trạng thái thẻ chuyển sang Đang hoạt động.`,
      )
    } else {
      if (!park || !canActivate || !chosen) return
      const sub: Subscription = {
        id:
          editor.replacement || `TB-20261029-${state.subscriptions.length + 1}`,
        cardId: chosen.id,
        owner: editor.owner,
        phone: editor.phone,
        plate: editor.plate,
        type: editor.type,
        group: editor.group,
        apartment: editor.apartment,
        contract: editor.contract,
        contractEnd: editor.contractEnd,
        effectiveFrom: editor.effectiveFrom,
        expiry: editor.expiry,
        ended: false,
      }
      commit(
        {
          kind: "activate",
          subscription: sub,
          park: park.park,
          vehicle: editor.vehicle,
          replacement: !!editor.replacement,
          reason: editor.note,
        },
        editor.replacement
          ? "Đã cấp lại thẻ và giữ nguyên thông tin thuê bao."
          : "Đã đăng ký thuê bao và kích hoạt thẻ.",
      )
    }
  }
  const q = normalize(query)
  const visibleCards = lookupResult?.cards ?? scope.filter((c) =>
        (!statusFilter || c.status === statusFilter) &&
        (!typeFilter || c.type === typeFilter) &&
        (!vehicleFilter || c.vehicle === vehicleFilter) && matchesCardKeyword(c, q),
      )
  let cardRows: CardListRow[]
  if (reportLookup?.events) {
    const byId = new Map(visibleCards.map((card) => [card.id, card]))
    cardRows = reportLookup.events.flatMap((event, index) => {
      const card = byId.get(event.cardId)
      return card ? [{ key: `${event.cardId}:${index}`, card, event }] : []
    })
  } else {
    cardRows = visibleCards.map((card) => ({ key: card.id, card }))
  }
  const activeLookupSort =
    screen === "lookup" &&
    lookupSort.key &&
    (lookupFilters?.mode === "movement" || !Object.prototype.hasOwnProperty.call(cardEventColumns, lookupSort.key))
      ? lookupSort
      : { key: "", desc: false }
  if (activeLookupSort.key) {
    cardRows = sortCardLookupRows(cardRows, activeLookupSort, lookupResult?.asOf ?? today)
  }
  const detailRow = reportLookup ? cardRows.find((row) => row.key === detailId) : undefined
  const detail = reportLookup ? detailRow?.card : state.cards.find((c) => c.id === detailId)
  const tripCutoff = reportLookup?.asOf ?? cardTripSource?.cutoff ?? today
  const detailTrips = useCardTripEvents(detail, tripCutoff, cardTripSource)
  const detailEvent = detailRow?.event
  const detailStatus = detail ? lookupCardStatus(detail, reportLookup?.asOf ?? today) : ""
  const subRows = state.subscriptions.filter(
    (s) =>
      scope.some((c) => c.id === s.cardId) &&
      (!typeFilter || s.type === typeFilter) &&
      (!q ||
        [s.id, s.owner, s.plate, s.cardId].some((v) =>
          normalize(v).includes(q),
        )),
  )
  const scopedRecords = (list: (Lot | Handoff)[]) =>
    list.filter(
      (r) =>
        matchesOperationGeography(r.estate, r.park, opGeo, activeGeography) &&
        matchesOperationDateRange(r.date, recordDateRange) &&
        (!q ||
          normalize(
            [
              r.id,
              "supplier" in r ? r.supplier : r.recipient,
              "lotId" in r ? r.lotId || "" : "",
              r.park,
              ...r.ids.slice(0, 50),
            ].join(" "),
          ).includes(q)),
    )
  const incidentRows = state.incidents.filter(
    (r) =>
      scope.some((c) => c.id === r.cardId) &&
      matchesOperationDateRange(r.date, recordDateRange) &&
      (!q || normalize(`${r.id} ${r.cardId} ${r.reason}`).includes(q)),
  )
  const overviewCards = visibleCards
  const warehouseRows = activeGeography.parks
    .filter((park) =>
      matchesOperationGeography(park.estate, park.park, opGeo, activeGeography),
    )
    .map((park) => {
      const matchedCards = overviewCards.filter(
        (card) => card.estate === park.estate && card.park === park.park,
      )
      return {
        key: park.value,
        value: park.value,
        estate: park.estate,
        region: park.region,
        park: park.park,
        name: park.name,
        label: park.label,
        total: matchedCards.length,
        counts: cardStatuses.map(
          (status) => matchedCards.filter((card) => card.status === status).length,
        ),
      }
    })
  const showingHandoffs = screen === "imports" && importsTab === "handoffs"
  const lotRecords = scopedRecords(state.lots) as Lot[]
  const handoffRecords = scopedRecords(state.handoffs) as Handoff[]
  const currentCount = isCardList
    ? cardRows.length
    : screen === "subscriptions"
      ? subRows.length
      : screen === "imports"
        ? showingHandoffs
          ? handoffRecords.length
          : lotRecords.length
        : incidentRows.length
  const lastPage = Math.max(1, Math.ceil(currentCount / size))
  useEffect(() => {
    setPage((p) => Math.min(p, lastPage))
  }, [lastPage])
  if (!screen || !section) return null
  const slice = <T,>(rows: T[]) => rows.slice((page - 1) * size, page * size)
  const badge = (c: Card) => (
    <Badge tone={statusTone(c.status)}>{c.status}</Badge>
  )
  const cardLink = (c: Card, key = c.id) => (
    <Button
      variant="link"
      className="card-id"
      onClick={() => {
        setDetailId(key)
        setDetailTab("Thông tin thẻ")
      }}
    >
      {c.id}
    </Button>
  )
  const lookupMode = lookupFilters?.mode ?? "current"
  const defaultLookupColumns = [
    ...basicCardColumns,
    ...(lookupMode === "movement" ? [...Object.keys(cardEventColumns), "status"] : ["status"]),
    ...(lookupMode !== "current" ? ["expiry", "alerts"] : []),
  ]
  const lookupColumnNames: Record<string, string> = {
    frontCode: "Mã thẻ mặt trước", rearCode: "Mã thẻ mặt sau", technology: "Kiểu thẻ",
    unitId:"Đơn vị",note:"Mô tả",createdBy:"Người tạo",createdAt:"Ngày tạo",updatedBy:"Người cập nhật",updatedAt:"Cập nhật cuối",
    ...columnNames,
    park: "Kho bãi",
    vehicle: "Loại phương tiện",
    plate: "Biển số",
    group: "Nhóm khách hàng",
    status: lookupMode === "current" ? "Trạng thái" : "Trạng thái tại ngày đến",
    ...(lookupMode === "movement" ? cardEventColumns : {}),
  }
  const selectedLookupColumns = (cardColumnPreferences[lookupMode] ?? defaultLookupColumns)
    .filter((key) => Object.prototype.hasOwnProperty.call(lookupColumnNames, key))
  if (!selectedLookupColumns.includes("id")) selectedLookupColumns.unshift("id")
  function renderLookupCell(column: string, { key, card, event }: CardListRow): ReactNode {
    switch (column) {
      case "id": return <>{cardLink(card, key)}<span className="estate-code">{card.batch}</span></>
      case "estate": return estates.find((estate) => estate.id === card.estate)?.name || "—"
      case "park": return <>{event?.park ?? card.park}<span className="estate-code">{estates.find((estate) => estate.id === card.estate)?.short}</span></>
      case "type": return <span className={card.type === "VIP" ? "vip-label" : ""}>{card.type}</span>
      case "technology": return card.technology || unknownTechnology
      case "unitId": return managementUnits.find(u=>u.id===card.unitId)?.name || "—"
      case "createdAt": case "updatedAt": return card[column] ? new Date(card[column]!).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) : "Chưa ghi nhận"
      case "status": {
        const status = lookupCardStatus(card, lookupResult?.asOf ?? today)
        return <Badge tone={status === "Hết hạn" ? "amber" : statusTone(status)}>{status}</Badge>
      }
      case "expiry": case "issued": case "lastTrip": return date(card[column])
      case "alerts": return card.alerts.map((id) => alertNames[id]).join(", ") || "—"
      case "phone": return maskedPhone(card.phone)
      case "eventTime": return event ? eventTime(event) : "—"
      case "movement": return event ? movementNames[event.kind] : "—"
      case "before": return event?.before?.status || "—"
      case "after": return event ? <Badge tone={statusTone(event.after.status)}>{event.after.status}</Badge> : "—"
      default: {
        const value = card[column as keyof Card]
        return value === "" ? "—" : value ?? "—"
      }
    }
  }
  const title = editor
    ? editor.kind === "import"
      ? "Nhập kho thẻ"
      : editor.kind === "handoff"
        ? "Giao thẻ cho bàn thẻ"
        : editor.replacement
          ? "Cấp lại thẻ"
          : "Đăng ký & kích hoạt thẻ"
    : section.title
  const parkField = (
    <Field
      label={editor?.kind === "import" ? "Kho bãi nhận mặc định" : "Kho bãi nhận"}
      required={editor?.kind !== "import"}
      hint={
        editor?.kind === "import"
          ? "Áp dụng cho dòng chưa chỉ định kho bãi riêng. Khi chia nhiều bãi trong một đợt, hệ thống tự tách thành từng lô theo bãi."
          : handoffSourceLot
            ? `Cố định theo lô ${handoffSourceLot.id}.`
            : undefined
      }
    >
      <Select
        aria-label={editor?.kind === "import" ? "Kho bãi nhận mặc định" : "Kho bãi nhận"}
        value={editor?.parkKey || ""}
        disabled={!!handoffSourceLot}
        onChange={(e) => set("parkKey", e.target.value)}
        options={[
          {
            value: "",
            label:
              editor?.kind === "import"
                ? "Chọn kho bãi mặc định (hoặc chia theo từng dòng)"
                : "Chọn bãi xe nhận thẻ",
          },
          ...parks.map((p) => ({ value: p.key, label: p.label })),
        ]}
      />
    </Field>
  )
  const noteField = (
    <Field
      label={editor?.replacement ? "Lý do cấp lại" : "Ghi chú"}
      required={!!editor?.replacement}
    >
      <Textarea
        maxLength={500}
        rows={3}
        value={editor?.note || ""}
        onChange={(e) => set("note", e.target.value)}
        placeholder="Nhập thông tin cần ghi nhận…"
      />
      <span className="character-count">{editor?.note.length || 0}/500</span>
    </Field>
  )
  const clearOpFilters = () => {
    setSearch("")
    setQuery("")
    setEstateFilter([])
    setRegionFilter([])
    setParkFilter([])
    setStatusFilter("")
    setTypeFilter("")
    setVehicleFilter("")
    setInventoryPeriod({ start: today, end: today })
    setRecordDateRange({ start: "", end: "" })
    setOpScopeNotice("")
    setPage(1)
  }
  const empty = (
    <div className="empty-state">
      <div className="empty-icon">
        <Search size={25} />
      </div>
      <Heading level={3}>Không có kết quả phù hợp</Heading>
      <span className="muted">Thử thay đổi từ khóa hoặc điều kiện lọc.</span>
      {screen !== "lookup" && (
        <Button onClick={clearOpFilters}>
          Xóa bộ lọc
        </Button>
      )}
    </div>
  )
  const recordDateLabel =
    screen === "incidents"
      ? "Ngày lập"
      : showingHandoffs
        ? "Ngày giao"
        : "Ngày nhập"
  const formatRecordDateChip = (label: string, range: OperationDateRange) => {
    if (range.start && range.end) {
      return range.start === range.end
        ? `${label}: ${date(range.end)}`
        : `${label}: ${date(range.start)} – ${date(range.end)}`
    }
    if (range.start) return `${label}: từ ${date(range.start)}`
    return `${label}: đến ${date(range.end)}`
  }
  const syncOpFilterDraft = () => {
    setOpFilterDraft({
      estate: estateFilter,
      regionCodes: regionFilter,
      park: parkFilter,
      status: statusFilter,
      type: typeFilter,
      vehicle: vehicleFilter,
      dateStart:
        screen === "inventory" ? inventoryPeriod.start : recordDateRange.start,
      dateEnd: screen === "inventory" ? inventoryPeriod.end : recordDateRange.end,
    })
    setOpScopeNotice("")
  }
  const opDraftRange: OperationDateRange = {
    start: opFilterDraft.dateStart,
    end: opFilterDraft.dateEnd,
  }
  const opDateError =
    screen === "inventory"
      ? inventoryPeriodError(opDraftRange)
      : operationDateRangeError(opDraftRange)
  const inventoryPresets = [
    { key: "today", label: "Hôm nay", start: today, end: today, live: true },
    ...standardPeriodPresets(maxDate),
  ]
  const recordDatePresets = [
    { key: "today", label: "Hôm nay", start: today, end: today },
    ...standardPeriodPresets(today),
  ]
  const opFilterChips: VPActiveFilterChip[] = [
    ...(screen === "inventory" && !isInventoryLivePeriod(inventoryPeriod)
      ? [
          {
            key: "dateRange",
            label:
              inventoryPeriod.start === inventoryPeriod.end
                ? `Ngày: ${date(inventoryPeriod.end)}`
                : `Kỳ: ${date(inventoryPeriod.start)} – ${date(inventoryPeriod.end)}`,
          },
        ]
      : []),
    ...((screen === "imports" || screen === "incidents") &&
    (recordDateRange.start || recordDateRange.end)
      ? [
          {
            key: "dateRange",
            label: formatRecordDateChip(recordDateLabel, recordDateRange),
          },
        ]
      : []),
    ...(estateFilter.length
      ? [
          {
            key: "estate",
            label: "Công ty PnL",
            values: estateFilter.map(
              (id) => estates.find((e) => e.id === id)?.name || id,
            ),
          },
        ]
      : []),
    ...(regionFilter.length
      ? [
          {
            key: "regionCodes",
            label: "Vùng",
            values: regionFilter.map(regionName),
          },
        ]
      : []),
    ...(parkFilter.length
      ? [
          {
            key: "park",
            label: "TTTM/Bãi xe",
            values: parkFilter.map(
              (key) =>
                activeGeography.parks.find((p) => p.value === key)?.label || key,
            ),
          },
        ]
      : []),
    ...(isCardList && statusFilter
      ? [{ key: "status", label: `Trạng thái: ${statusFilter}` }]
      : []),
    ...((isCardList || screen === "subscriptions") && typeFilter
      ? [{ key: "type", label: `Loại thẻ: ${typeFilter}` }]
      : []),
    ...(isCardList && vehicleFilter
      ? [{ key: "vehicle", label: `Phương tiện: ${vehicleFilter}` }]
      : []),
  ]
  const listToolbar = (
    <>
      <VPToolbar
        left={
          <VPSearchInput
            value={search}
            ariaLabel="Tìm kiếm nghiệp vụ"
            placeholder={
              isCardList
                ? "Mã thẻ, chủ thẻ, biển số, mã thuê bao…"
                : "Tìm mã, tên hoặc số biên bản…"
            }
            onSearch={(next) => {
              setSearch(next)
              setQuery(next)
              setPage(1)
            }}
          />
        }
        right={
          <VPFilterSheet
            open={opFilterOpen}
            onOpenChange={(next) => {
              if (next) syncOpFilterDraft()
              setOpFilterOpen(next)
            }}
            activeCount={opFilterChips.length}
            disabled={!!opDateError}
            onReset={() => {
              setOpFilterDraft({
                estate: [],
                regionCodes: [],
                park: [],
                status: "",
                type: "",
                vehicle: "",
                dateStart: screen === "inventory" ? today : "",
                dateEnd: screen === "inventory" ? today : "",
              })
              setOpScopeNotice("")
            }}
            onApply={() => {
              setEstateFilter(opFilterDraft.estate)
              setRegionFilter(opFilterDraft.regionCodes)
              setParkFilter(opFilterDraft.park)
              setStatusFilter(opFilterDraft.status)
              setTypeFilter(opFilterDraft.type)
              setVehicleFilter(opFilterDraft.vehicle)
              if (screen === "inventory") {
                setInventoryPeriod({
                  start: opFilterDraft.dateStart,
                  end: opFilterDraft.dateEnd,
                })
              } else {
                setRecordDateRange({
                  start: opFilterDraft.dateStart,
                  end: opFilterDraft.dateEnd,
                })
              }
              setPage(1)
            }}
          >
            {screen !== "subscriptions" ? (
              screen === "inventory" ? (
                <div>
                  <ReportPeriodFields
                    label="Thời gian"
                    period={opDraftRange}
                    min={inventoryFirstDate}
                    max={maxDate}
                    inputMax={today}
                    presets={inventoryPresets}
                    error={opDateError}
                    onChange={(period) =>
                      setOpFilterDraft((prev) => ({
                        ...prev,
                        dateStart: period.start,
                        dateEnd: period.end,
                      }))
                    }
                  />
                  <p className="lookup-time-hint">
                    <Info size={13} />
                    <span>
                      {opDateError
                        ? "Chọn khoảng ngày hợp lệ hoặc chọn Hôm nay."
                        : isInventoryLivePeriod(opDraftRange)
                          ? "Hai ngày cùng là hôm nay: xem trạng thái tồn kho hiện tại."
                          : `Số liệu tồn kho xét tại hết ngày ${date(opDraftRange.end)}.`}
                    </span>
                  </p>
                </div>
              ) : (
                <div>
                  <ReportPeriodFields
                    label={recordDateLabel}
                    required={false}
                    period={opDraftRange}
                    max={today}
                    presets={recordDatePresets}
                    error={opDateError}
                    onChange={(period) =>
                      setOpFilterDraft((prev) => ({
                        ...prev,
                        dateStart: period.start,
                        dateEnd: period.end,
                      }))
                    }
                  />
                  <p className="lookup-time-hint">
                    <Info size={13} />
                    <span>Để trống để xem toàn bộ thời gian.</span>
                  </p>
                </div>
              )
            ) : null}
            <CardGeographyFields
              geography={activeGeography}
              value={{
                estate: opFilterDraft.estate,
                regionCodes: opFilterDraft.regionCodes,
                park: opFilterDraft.park,
              }}
              onChange={(selection) => {
                setOpScopeNotice(
                  selection.park.length < opFilterDraft.park.length
                    ? "Đã bỏ các TTTM/bãi xe ngoài phạm vi vừa chọn."
                    : "",
                )
                setOpFilterDraft((prev) => ({
                  ...prev,
                  estate: selection.estate,
                  regionCodes: selection.regionCodes,
                  park: selection.park,
                }))
              }}
            />
            {opScopeNotice ? (
              <p className="lookup-multi-notice" role="status">
                {opScopeNotice}
              </p>
            ) : null}
            {isCardList ? (
              <VPChipSingleSelect
                label="Trạng thái thẻ"
                value={opFilterDraft.status}
                options={cardStatuses}
                onChange={(status) =>
                  setOpFilterDraft((prev) => ({ ...prev, status }))
                }
              />
            ) : null}
            {isCardList || screen === "subscriptions" ? (
              <VPChipSingleSelect
                label="Loại thẻ"
                value={opFilterDraft.type}
                options={cardTypes.filter(
                  (t) => screen !== "subscriptions" || t !== "Vãng lai",
                )}
                onChange={(type) =>
                  setOpFilterDraft((prev) => ({ ...prev, type }))
                }
              />
            ) : null}
            {isCardList ? (
              <VPChipSingleSelect
                label="Loại phương tiện"
                value={opFilterDraft.vehicle}
                options={vehicles}
                onChange={(vehicle) =>
                  setOpFilterDraft((prev) => ({ ...prev, vehicle }))
                }
              />
            ) : null}
          </VPFilterSheet>
        }
      />
      <VPActiveFilters
        keyword={query}
        chips={opFilterChips}
        onEditFilters={() => {
          syncOpFilterDraft()
          setOpFilterOpen(true)
        }}
        onRemove={(key) => {
          if (key === "keyword") {
            setSearch("")
            setQuery("")
          } else if (key === "dateRange") {
            if (screen === "inventory") {
              setInventoryPeriod({ start: today, end: today })
            } else {
              setRecordDateRange({ start: "", end: "" })
            }
          } else if (key === "estate") {
            setEstateFilter([])
            setParkFilter([])
          } else if (key === "regionCodes") {
            setRegionFilter([])
          } else if (key === "park") {
            setParkFilter([])
          } else if (key === "status") setStatusFilter("")
          else if (key === "type") setTypeFilter("")
          else if (key === "vehicle") setVehicleFilter("")
          setPage(1)
        }}
        onClearAll={clearOpFilters}
      />
    </>
  )
  const footer = (
    <div className="pagination">
      <span className="muted">
        {currentCount
          ? `${fmt((page - 1) * size + 1)}–${fmt(Math.min(page * size, currentCount))} trên ${fmt(currentCount)}`
          : "0 kết quả"}
      </span>
      <div className="pagination-controls">
        <Button
          variant="ghost"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
          aria-label="Trang trước"
        >
          <ChevronLeft size={15} />
        </Button>
        <Button variant="ghost" className="page-selected">
          {page}
        </Button>
        <Button
          variant="ghost"
          disabled={page >= lastPage}
          onClick={() => setPage(page + 1)}
          aria-label="Trang sau"
        >
          <ChevronRight size={15} />
        </Button>
        <Select
          aria-label="Số dòng mỗi trang"
          value={size}
          onChange={(e) => {
            setSize(Number(e.target.value))
            setPage(1)
          }}
          options={[20, 50, 100].map((n) => ({
            value: `${n}`,
            label: `${n} / trang`,
          }))}
        />
      </div>
    </div>
  )
  const editTitle =
    editor?.kind === "subscription"
      ? editor.replacement
        ? "Kích hoạt thẻ thay thế"
        : "Kích hoạt thẻ"
      : editor?.kind === "handoff"
        ? `Xác nhận giao ${selected.length} thẻ`
        : importGroups.length > 1
          ? `Nhập ${importRows.filter((r) => !r.error).length} thẻ (${importGroups.length} lô)`
          : `Nhập ${importRows.filter((r) => !r.error).length} thẻ hợp lệ`
  const cardActionValid =
    !!action &&
    !!actCard &&
    !!action.reason.trim() &&
    (action.kind !== "return" || (action.checked && action.result)) &&
    (!(
      action.kind === "incident" ||
      (action.kind === "return" && action.result === "damaged")
    ) ||
      (action.number.trim() &&
        action.date &&
        action.date <= today &&
        Number.isInteger(Number(action.fee)) &&
        Number(action.fee) >= 0 &&
        Number(action.fee) <= 1000000000))
  return (
    <div className="operations">
      <div className="breadcrumbs">
        <span>{section.group}</span>
        <ChevronRight size={12} />
        <span className="current-crumb">{editor ? section.title : title}</span>
        {editor && (
          <>
            <ChevronRight size={12} />
            <span className="current-crumb">{title}</span>
          </>
        )}
      </div>
      <div className="page-heading">
        <div>
          <div className="heading-line">
            {editor && (
              <Button
                variant="ghost"
                onClick={closeEditor}
                aria-label="Quay lại danh sách"
              >
                <ArrowLeft size={20} />
              </Button>
            )}
            <Heading level={1}>{title}</Heading>
          </div>
          <div className="page-description">
            {editor
              ? "Hoàn tất các trường bắt buộc trước khi xác nhận. Mọi thao tác được ghi vào lịch sử thẻ."
              : section.description}
          </div>
        </div>
        {!editor && (
          <div className="op-heading-actions">
            <Button
              onClick={() =>
                workbook(
                  screen,
                  isCardList
                    ? cardRows.map(({ card: c, event }) => ({
                        "Mã thẻ": c.id,
                        "Mã thẻ mặt trước": c.frontCode || "", "Mã thẻ mặt sau": c.rearCode || "",
                        "Kiểu thẻ": c.technology || unknownTechnology,
                        "Đơn vị": managementUnits.find(u=>u.id===c.unitId)?.name || "",
                        "Mô tả": c.note || "",
                        "Người tạo": c.createdBy || "",
                        "Ngày tạo": c.createdAt ? new Date(c.createdAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) : "",
                        "Người cập nhật": c.updatedBy || "",
                        "Cập nhật cuối": c.updatedAt ? new Date(c.updatedAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) : "",
                        "Vùng": regionName(activeGeography.regionOf(c.estate, event?.park ?? c.park)),
                        "Kho bãi": event?.park ?? c.park,
                        ...(screen === "inventory" ? {
                          "Mốc tính": inventoryData.isSnapshot ? `Chốt hết ngày ${date(inventoryData.asOf)}` : "Hiện tại",
                        } : {}),
                        "Loại thẻ": c.type,
                        "Loại phương tiện": c.vehicle,
                        "Chủ thẻ": c.owner,
                        "Biển số": c.plate,
                        ...(event ? {
                          "Trạng thái tại ngày đến": lookupCardStatus(c, lookupResult?.asOf ?? today),
                          "Thời điểm phát sinh": eventTime(event),
                          "Loại biến động": movementNames[event.kind],
                          "Trạng thái trước": event.before?.status || "—",
                          "Trạng thái sau": event.after.status,
                        } : { "Trạng thái": screen === "lookup" ? lookupCardStatus(c, lookupResult?.asOf ?? today) : c.status }),
                        ...(reportLookup ? {
                          "Công ty PnL": estates.find((e) => e.id === c.estate)?.name || "—",
                          "Khu đô thị (metadata)": parkUrbanArea(c.estate, c.park) || "—",
                          "Mốc tính": reportLookup.period,
                          ...(!event ? {
                            "Hiệu lực đến": date(c.expiry),
                            "Nhóm khách hàng": c.group,
                            "Cảnh báo": c.alerts.map((i) => alertNames[i]).join(", "),
                          } : {}),
                        } : {}),
                      }))
                    : screen === "incidents"
                      ? incidentRows.map((i) => {
                          const card = state.cards.find((c) => c.id === i.cardId)
                          return {
                            "Số biên bản": i.id,
                            "Mã thẻ": i.cardId,
                            "Vùng": card ? regionName(activeGeography.regionOf(card.estate, card.park)) : "—",
                            "Kho bãi": card?.park || "—",
                            Loại: i.kind,
                            "Số tiền": i.fee,
                            "Lý do": i.reason,
                            Ngày: date(i.date),
                          }
                        })
                      : screen === "subscriptions"
                        ? subRows.map((s) => ({
                            "Mã thuê bao": s.id,
                            "Chủ thẻ": s.owner,
                            "Mã thẻ": s.cardId,
                            SĐT: maskedPhone(s.phone),
                            "Biển số": s.plate,
                          }))
                        : (showingHandoffs ? handoffRecords : lotRecords).map((r) => {
                            const regionLabel = regionName(activeGeography.regionOf(r.estate, r.park))
                            if ("supplier" in r) {
                              const summary = lotSummary(state, r)
                              return {
                                "Mã lô": r.id,
                                "Vùng": regionLabel,
                                "Kho bãi": r.park,
                                "Loại thẻ": summary.type,
                                "Nhà cung cấp": r.supplier,
                                Ngày: date(r.date),
                                "Số thẻ": r.ids.length,
                                "Còn trong kho": summary.inStockCount,
                                "Đã cấp phát": summary.circulatingCount,
                                "Mất / hỏng": summary.lostCount,
                              }
                            }
                            return {
                              "Mã phiếu giao": r.id,
                              "Vùng": regionLabel,
                              "Bãi nhận": r.park,
                              "Từ lô": r.lotId || "—",
                              "Người nhận": r.recipient,
                              Ngày: date(r.date),
                              "Số thẻ": r.ids.length,
                            }
                          }),
                )
              }
              disabled={!!reportLookup && !currentCount}
            >
              <Download size={15} />
              Xuất danh sách
            </Button>
            {screen !== "inventory" && screen !== "lookup" && (
              <Button
                variant="primary"
                onClick={() =>
                  screen === "incidents"
                    ? openAction("incident")
                    : openEditor(
                        screen === "imports"
                          ? showingHandoffs
                            ? "handoff"
                            : "import"
                          : "subscription",
                      )
                }
              >
                <Plus size={15} />
                {screen === "imports"
                  ? showingHandoffs
                    ? "Giao thẻ từ kho"
                    : "Nhập kho"
                  : screen === "subscriptions"
                    ? "Đăng ký thuê bao / VIP"
                    : "Lập biên bản"}
              </Button>
            )}
          </div>
        )}
      </div>
      {!editor ? (
        <>
          {screen === "inventory" && (
            <>
              <div className="mb-4">{listToolbar}</div>
              <div className="settings-info">
                <Warehouse size={17} />
                <span>
                  {inventoryData.isSnapshot ? (
                    <>
                      Số liệu tồn kho chốt hết ngày{" "}
                      <strong>{date(inventoryData.asOf)}</strong> theo bộ lọc
                      thời gian (không bao gồm thao tác trong phiên hôm nay).
                      Chọn về hôm nay ({date(today)}) để xem trạng thái vận
                      hành hiện tại.
                    </>
                  ) : (
                    <>
                      Trạng thái vận hành hiện tại theo bộ lọc. Chỉ thẻ{" "}
                      <strong>Trong kho</strong> sẵn sàng cấp phát; thẻ đang
                      hoạt động, khóa và mất / hỏng không được tính vào tồn
                      kho. Số liệu này không phải số chốt cuối kỳ báo cáo.
                    </>
                  )}
                </span>
              </div>
              <div className="summary-grid warehouse-summary">
                {cardStatuses.map((status, i) => (
                  <div
                    className={`summary-card ${
                      i === 3 ? "summary-warning" : ""
                    }`}
                    key={status}
                  >
                    <div className="summary-top">
                      <span>{status}</span>
                      <span className="summary-icon">
                        {
                          [
                            <Package size={19} />,
                            <CreditCard size={19} />,
                            <LockKeyhole size={19} />,
                            <TriangleAlert size={19} />,
                          ][i]
                        }
                      </span>
                    </div>
                    <div className="summary-value">
                      {fmt(
                        overviewCards.filter((card) => card.status === status)
                          .length,
                      )}
                      <span className="summary-unit">thẻ</span>
                    </div>
                    <div className="summary-sub">
                      {
                        [
                          "Sẵn sàng cấp từ kho bãi",
                          "Thẻ đã cấp, đang hoạt động",
                          "Tạm ngừng sử dụng",
                          "Có biên bản, không tái sử dụng",
                        ][i]
                      }
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          {screen === "imports" && (
            <div className="settings-info">
              <Info size={17} />
              <span>
                {showingHandoffs
                  ? "Giao thẻ cho bàn thẻ là cấp phát từ kho bãi (Trong kho → Đang hoạt động). Việc phát thẻ cho khách ở làn vào và nhận lại ở làn ra không làm thay đổi trạng thái thẻ."
                  : "Khi nhập đợt lớn cho nhiều bãi, chia luôn kho bãi nhận ngay khi nhập để thẻ vào đúng kho từng bãi. Cột Tình trạng cấp phát theo dõi tồn kho của cả thẻ thuê bao, VIP và vãng lai; bấm “Giao thẻ vãng lai” trên dòng lô để giao hết hoặc giao một phần cho bàn thẻ."}
              </span>
            </div>
          )}
          {screen === "incidents" && (
            <div className="settings-info">
              <ShieldCheck size={17} />
              <span>
                Biên bản mất / hỏng là kết thúc vòng đời thẻ. Với thẻ thuê bao /
                VIP bị mất, cần khóa thẻ trước khi lập biên bản.
              </span>
            </div>
          )}
          <section className="panel">
            {screen === "imports" && (
              <ParkingTabs
                options={["Lô nhập kho", "Phiếu giao bàn thẻ"]}
                value={showingHandoffs ? "Phiếu giao bàn thẻ" : "Lô nhập kho"}
                counts={[lotRecords.length, handoffRecords.length]}
                change={(label) => {
                  setImportsTab(label === "Phiếu giao bàn thẻ" ? "handoffs" : "lots")
                  setPage(1)
                }}
              />
            )}
            {screen === "lookup" && lookupFilters ? (
              <>
                <CardLookupFilterPanel
                  filters={lookupFilters}
                  geography={cardGeography}
                  onApply={(filters) => {
                    setPage(1)
                    setDetailId(null)
                    onLookupFilters(filters)
                  }}
                  onBack={onBackToReport}
                  rightExtra={
                    <Button onClick={() => setShowColumnSettings(true)}>
                      <SlidersHorizontal size={15} /> Tùy chỉnh cột
                    </Button>
                  }
                />
                <div className="op-table-toolbar lookup-table-toolbar">
                  <div className="lookup-result-summary">
                    <span className="count-text" aria-live="polite">
                      <strong>{fmt(currentCount)}</strong> {lookupResult?.events ? "lượt phát sinh" : "thẻ"}
                      {lookupResult?.events && ` · ${fmt(visibleCards.length)} thẻ`}
                    </span>
                    {reportLookup && <span className="muted">{reportLookup.period}</span>}
                  </div>
                </div>
              </>
            ) : screen !== "inventory" && listToolbar}
            {screen === "inventory" && (
              <>
                <div className="panel-heading">
                  <div>
                    <Heading>Tổng quan theo kho bãi</Heading>
                    <span className="muted">
                      {inventoryData.isSnapshot
                        ? `Số thẻ chốt hết ngày ${date(inventoryData.asOf)} · Bao gồm bãi chưa có thẻ`
                        : "Số thẻ theo bộ lọc hiện tại · Bao gồm bãi chưa có thẻ"}
                    </span>
                  </div>
                  <span className="unit-label">Đơn vị: thẻ</span>
                </div>
                {warehouseRows.length ? (
                  <div className="table-scroll">
                    <table className="data-table op-table warehouse-table">
                      <thead>
                        <tr>
                          {[
                            "Kho bãi",
                            "Tổng số thẻ",
                            ...cardStatuses,
                            "Thao tác",
                          ].map((label) => (
                            <th key={label}>{label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {warehouseRows.map((row) => (
                          <tr key={row.key}>
                            <td>
                              {row.name}
                              <span className="estate-code">
                                {
                                  estates.find(
                                    (estate) => estate.id === row.estate,
                                  )?.short
                                }{" "}
                                · {regionName(row.region)}
                              </span>
                            </td>
                            <td>
                              <strong>{fmt(row.total)}</strong>
                            </td>
                            {row.counts.map((count, index) => (
                              <td
                                key={index}
                                className={index === 0 ? "warehouse-ready" : ""}
                              >
                                {fmt(count)}
                              </td>
                            ))}
                            <td>
                              <Button
                                variant="link"
                                aria-label={`Xem thẻ tại ${row.label}`}
                                onClick={() => {
                                  setPage(1)
                                  onLookup({
                                    ...defaultCardLookupFilters,
                                    mode: inventoryData.isSnapshot
                                      ? "snapshot"
                                      : "current",
                                    start: inventoryPeriod.start,
                                    end: inventoryPeriod.end,
                                    estate: [row.estate],
                                    regionCodes: [row.region],
                                    park: [row.value],
                                    keyword: search.trim(),
                                    type: lookupSelection(typeFilter),
                                    vehicle: lookupSelection(vehicleFilter),
                                    statuses: lookupStatusesForLifecycle(statusFilter),
                                  })
                                  window.scrollTo({ top: 0 })
                                }}
                              >
                                Xem thẻ <ArrowRight size={13} />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  empty
                )}
              </>
            )}
            {screen !== "inventory" &&
              (currentCount ? (
                <div className="table-scroll">
                  <table className="data-table op-table">
                    <thead>
                      <tr>
                        {isCardList ? (
                          <>
                            {selectedLookupColumns.map((key) => {
                              const active = activeLookupSort.key === key
                              const label = lookupColumnNames[key]
                              return (
                                <th
                                  key={key}
                                  aria-sort={
                                    active
                                      ? activeLookupSort.desc
                                        ? "descending"
                                        : "ascending"
                                      : "none"
                                  }
                                >
                                  <Button
                                    variant="ghost"
                                    className={`column-sort${active ? " active" : ""}`}
                                    aria-label={`Sắp xếp theo ${label}`}
                                    onClick={() => toggleLookupSort(key)}
                                  >
                                    {label}
                                    {active ? (
                                      <ChevronDown
                                        size={12}
                                        className={activeLookupSort.desc ? "rotated" : ""}
                                      />
                                    ) : (
                                      <ArrowUpDown size={11} className="sort-idle" />
                                    )}
                                  </Button>
                                </th>
                              )
                            })}
                            <th>Thao tác</th>
                          </>
                        ) : (
                          (screen === "imports" && !showingHandoffs
                            ? [
                                "Mã lô nhập",
                                "Kho bãi nhận",
                                "Loại thẻ",
                                "Nhà cung cấp",
                                "Số thẻ",
                                "Tình trạng cấp phát",
                                "Ngày nhập",
                                "Thao tác",
                              ]
                            : screen === "subscriptions"
                              ? [
                                  "Mã thuê bao",
                                  "Khách hàng",
                                  "Loại thẻ",
                                  "Biển số",
                                  "Mã thẻ hiện tại",
                                  "Kho bãi",
                                  "Hiệu lực đến",
                                  "Tình trạng",
                                  "",
                                ]
                              : showingHandoffs
                                ? [
                                    "Mã phiếu giao",
                                    "Bãi nhận",
                                    "Từ lô",
                                    "Người nhận tại bàn thẻ",
                                    "Số thẻ",
                                    "Ngày giao",
                                    "Người giao",
                                    "",
                                  ]
                                : [
                                    "Số biên bản",
                                    "Mã thẻ",
                                    "Kho bãi",
                                    "Loại biên bản",
                                    "Khoản thu",
                                    "Ngày lập",
                                    "Người lập",
                                    "",
                                  ]
                          ).map((h, i) => (
                            <th key={i}>{h}</th>
                          ))
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {isCardList
                        ? slice(cardRows).map((row) => {
                          const { key, card: c } = row
                          return <tr key={key}>
                              {selectedLookupColumns.map((column) => <td key={column}>{renderLookupCell(column, row)}</td>)}
                              <td>
                                <div className="op-row-actions">
                                  <Button
                                    variant="ghost"
                                    aria-label={`Chi tiết ${c.id}`}
                                    onClick={() => {
                                      setDetailId(key)
                                      setDetailTab("Thông tin thẻ")
                                    }}
                                  >
                                    <ChevronRight size={15} />
                                  </Button>
                                  {!reportLookup && <Button variant="ghost" title="Chỉnh sửa thông tin thẻ" aria-label={`Chỉnh sửa thẻ ${c.id}`} onClick={()=>openCardEdit(c)}><Pencil size={14}/></Button>}
                                  {!reportLookup && c.status === "Đang hoạt động" && (
                                    <Button
                                      variant="ghost"
                                      title="Khóa thẻ"
                                      aria-label={`Khóa ${c.id}`}
                                      onClick={() => openAction("lock", c)}
                                    >
                                      <LockKeyhole size={14} />
                                    </Button>
                                  )}
                                  {!reportLookup && c.status === "Khóa" && (
                                    <Button
                                      variant="ghost"
                                      title="Mở khóa"
                                      aria-label={`Mở khóa ${c.id}`}
                                      onClick={() => openAction("unlock", c)}
                                    >
                                      <UnlockKeyhole size={14} />
                                    </Button>
                                  )}
                                  {!reportLookup && ["Đang hoạt động", "Khóa"].includes(
                                    c.status,
                                  ) && (
                                    <Button
                                      variant="ghost"
                                      className="return-card-button"
                                      onClick={() => openAction("return", c)}
                                    >
                                      Thu hồi
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          })
                        : screen === "subscriptions"
                          ? slice(subRows).map((s) => {
                              const c = state.cards.find(
                                (c) => c.id === s.cardId,
                              )!
                              return (
                                <tr key={s.id}>
                                  <td>
                                    <span className="op-code">{s.id}</span>
                                  </td>
                                  <td>
                                    <strong>{s.owner}</strong>
                                    <span className="estate-code">
                                      {maskedPhone(s.phone)} ·{" "}
                                      {s.type === "VIP" ? "VIP" : s.group}
                                    </span>
                                  </td>
                                  <td>{s.type}</td>
                                  <td>{s.plate}</td>
                                  <td>{cardLink(c)}</td>
                                  <td>{c.park}</td>
                                  <td>{date(s.expiry)}</td>
                                  <td>
                                    {s.ended ? (
                                      <Badge>Đã kết thúc</Badge>
                                    ) : (
                                      badge(c)
                                    )}
                                  </td>
                                  <td>
                                    <Button
                                      variant="ghost"
                                      onClick={() =>
                                        openEditor("subscription", s)
                                      }
                                      disabled={s.ended}
                                      title={
                                        s.ended
                                          ? "Thuê bao đã ngừng sử dụng"
                                          : "Chọn thẻ trong kho để thay thế"
                                      }
                                    >
                                      Cấp lại thẻ
                                      <ChevronRight size={13} />
                                    </Button>
                                  </td>
                                </tr>
                              )
                            })
                          : screen === "imports" && !showingHandoffs
                            ? slice(lotRecords).map((l) => {
                                const summary = lotSummary(state, l)
                                const readyCount = summary.readyTransientCards.length
                                return (
                                  <tr key={l.id}>
                                    <td>
                                      <Button
                                        variant="link"
                                        className="op-code"
                                        onClick={() =>
                                          setRecord({ kind: "lot", id: l.id })
                                        }
                                      >
                                        {l.id}
                                      </Button>
                                      {l.batchGroup && (
                                        <span className="estate-code">{l.batchGroup}</span>
                                      )}
                                    </td>
                                    <td>
                                      {l.park}
                                      <span className="estate-code">
                                        {
                                          estates.find((e) => e.id === l.estate)
                                            ?.short
                                        }
                                      </span>
                                    </td>
                                    <td>
                                      <span className={summary.type === "VIP" ? "vip-label" : ""}>
                                        {summary.type}
                                      </span>
                                    </td>
                                    <td>{l.supplier}</td>
                                    <td>
                                      <strong>{fmt(l.ids.length)}</strong> thẻ
                                    </td>
                                    <td>
                                      {summary.inStockCount === l.ids.length ? (
                                        <Badge tone="blue">
                                          Còn {fmt(summary.inStockCount)}/{fmt(l.ids.length)} trong kho
                                        </Badge>
                                      ) : summary.inStockCount > 0 ? (
                                        <>
                                          <Badge tone="amber">
                                            Còn {fmt(summary.inStockCount)}/{fmt(l.ids.length)} trong kho
                                          </Badge>
                                          <span className="estate-code">
                                            Đã cấp {fmt(summary.circulatingCount)}
                                            {summary.lostCount ? ` · Mất/hỏng ${fmt(summary.lostCount)}` : ""}
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <Badge tone={summary.lostCount === l.ids.length ? "red" : "green"}>
                                            {summary.lostCount === l.ids.length ? "Mất / hỏng hết" : "Đã cấp hết"}
                                          </Badge>
                                          {summary.lostCount > 0 && summary.lostCount < l.ids.length && (
                                            <span className="estate-code">
                                              Đã cấp {fmt(summary.circulatingCount)} · Mất/hỏng {fmt(summary.lostCount)}
                                            </span>
                                          )}
                                        </>
                                      )}
                                    </td>
                                    <td>{date(l.date)}</td>
                                    <td>
                                      <div className="op-row-actions">
                                        {summary.isTransient && (
                                          <Button
                                            variant="ghost"
                                            disabled={!readyCount}
                                            title={
                                              readyCount
                                                ? `Giao thẻ vãng lai từ lô ${l.id} cho bàn thẻ`
                                                : "Không còn thẻ vãng lai Trong kho thuộc lô này"
                                            }
                                            onClick={() => openLotHandoff(l)}
                                          >
                                            <ArrowUpRight size={14} />
                                            Giao thẻ vãng lai
                                          </Button>
                                        )}
                                        <Button
                                          variant="ghost"
                                          aria-label={`Chi tiết lô ${l.id}`}
                                          onClick={() =>
                                            setRecord({ kind: "lot", id: l.id })
                                          }
                                        >
                                          <ChevronRight size={15} />
                                        </Button>
                                      </div>
                                    </td>
                                  </tr>
                                )
                              })
                            : showingHandoffs
                              ? slice(handoffRecords).map((h) => (
                                  <tr key={h.id}>
                                    <td>
                                      <Button
                                        variant="link"
                                        className="op-code"
                                        onClick={() =>
                                          setRecord({
                                            kind: "handoff",
                                            id: h.id,
                                          })
                                        }
                                      >
                                        {h.id}
                                      </Button>
                                    </td>
                                    <td>
                                      {h.park}
                                      <span className="estate-code">
                                        {
                                          estates.find((e) => e.id === h.estate)
                                            ?.short
                                        }
                                      </span>
                                    </td>
                                    <td>
                                      {h.lotId ? (
                                        <Button
                                          variant="link"
                                          className="op-code"
                                          onClick={() =>
                                            setRecord({ kind: "lot", id: h.lotId! })
                                          }
                                        >
                                          {h.lotId}
                                        </Button>
                                      ) : (
                                        <span className="muted">Nhiều lô / Kho bãi</span>
                                      )}
                                    </td>
                                    <td>{h.recipient}</td>
                                    <td>
                                      <strong>{h.ids.length}</strong> thẻ
                                    </td>
                                    <td>{date(h.date)}</td>
                                    <td>Admin Local</td>
                                    <td>
                                      <Button
                                        variant="ghost"
                                        aria-label={`Chi tiết phiếu ${h.id}`}
                                        onClick={() =>
                                          setRecord({
                                            kind: "handoff",
                                            id: h.id,
                                          })
                                        }
                                      >
                                        <ChevronRight size={15} />
                                      </Button>
                                    </td>
                                  </tr>
                                ))
                              : slice(incidentRows).map((r) => {
                                  const c = state.cards.find(
                                    (c) => c.id === r.cardId,
                                  )!
                                  return (
                                    <tr key={r.id}>
                                      <td>
                                        <Button
                                          variant="link"
                                          className="op-code"
                                          onClick={() =>
                                            setRecord({
                                              kind: "incident",
                                              id: r.id,
                                            })
                                          }
                                        >
                                          {r.id}
                                        </Button>
                                      </td>
                                      <td>{cardLink(c)}</td>
                                      <td>{c.park}</td>
                                      <td>
                                        <Badge
                                          tone={
                                            r.kind === "Mất" ? "red" : "amber"
                                          }
                                        >
                                          {r.kind === "Mất"
                                            ? "Mất thẻ"
                                            : "Thẻ hỏng"}
                                        </Badge>
                                      </td>
                                      <td>{fmt(r.fee)} ₫</td>
                                      <td>{date(r.date)}</td>
                                      <td>Admin Local</td>
                                      <td>
                                        <Button
                                          variant="ghost"
                                          aria-label={`Chi tiết biên bản ${r.id}`}
                                          onClick={() =>
                                            setRecord({
                                              kind: "incident",
                                              id: r.id,
                                            })
                                          }
                                        >
                                          <ChevronRight size={15} />
                                        </Button>
                                      </td>
                                    </tr>
                                  )
                                })}
                    </tbody>
                  </table>
                </div>
              ) : (
                empty
              ))}
            {screen !== "inventory" && footer}
          </section>
          {screen === "lookup" && !reportLookup && (
            <div className="under-table-note">
              <FileCheck2 size={14} />
              Thu hồi phải kiểm tra vật lý: thẻ đạt về đúng kho bãi; thẻ hỏng
              lập biên bản ngay.
            </div>
          )}
        </>
      ) : (
        <div ref={formRef}>
          <Form
            onSubmit={(e) => {
              e.preventDefault()
              if (editor.kind !== "import" || importStage === 1) saveEditor()
            }}
            id="op-editor"
          >
            {editor.kind === "import" ? (
              <>
                <div className="op-stepper">
                  <span className={importStage === 0 ? "current" : "done"}>
                    <span>{importStage ? <Check size={13} /> : "1"}</span>Thông
                    tin & danh sách thẻ
                  </span>
                  <span className="step-line" />
                  <span className={importStage === 1 ? "current" : ""}>
                    <span>2</span>Kiểm tra & xác nhận
                  </span>
                </div>
                {importStage === 0 ? (
                  <>
                    <section className="panel op-form-section">
                      <div className="op-section-aside">
                        <span className="op-section-icon">
                          <Warehouse size={20} />
                        </span>
                        <Heading level={3}>Thông tin phiếu nhập</Heading>
                        <p>
                          Thẻ được nhập trực tiếp vào kho của bãi nhận, ở trạng
                          thái Trong kho.
                        </p>
                      </div>
                      <div className="op-field-grid">
                        {parkField}
                        <Field label="Nhà cung cấp" required={importMethod === "excel"} hint={importMethod === "manual" ? "Có thể để trống khi nhập thẻ lẻ." : undefined}>
                          <Input
                            maxLength={255}
                            value={editor.supplier}
                            onChange={(e) => set("supplier", e.target.value)}
                            placeholder="Tên nhà cung cấp thẻ"
                          />
                        </Field>
                        <Field label="Loại thẻ">
                          <Select
                            value={editor.type}
                            onChange={(e) => set("type", e.target.value)}
                            options={cardTypes}
                          />
                        </Field>
                        <Field label="Loại phương tiện">
                          <Select
                            value={editor.vehicle}
                            onChange={(e) => set("vehicle", e.target.value)}
                            options={vehicles}
                          />
                        </Field>
                        <Field label="Kiểu thẻ chung" hint="Áp dụng cho dòng chưa chọn kiểu thẻ riêng.">
                          <Select aria-label="Kiểu thẻ chung" value={editor.technology}
                            onChange={(e) => set("technology", e.target.value)}
                            options={[{ value: "", label: "Chọn kiểu thẻ" }, ...cardTechnologies]} />
                        </Field>
                      </div>
                    </section>
                    <section className="panel op-form-section">
                      <div className="op-section-aside">
                        <span className="op-section-icon">
                          <FileSpreadsheet size={20} />
                        </span>
                        <Heading level={3}>Danh sách mã thẻ</Heading>
                        <p>
                          Mã thẻ phải duy nhất trong hệ thống. Mã mặt trước và mặt sau là thông tin đối chiếu, có thể để trống.
                        </p>
                      </div>
                      <div className="op-upload-section">
                        <div className="op-review-tabs" aria-label="Cách nhập thẻ">
                          <Button disabled={fileBusy} className={importMethod === "manual" ? "selected" : ""} onClick={() => switchImportMethod("manual")}>Nhập trực tiếp</Button>
                          <Button disabled={fileBusy} className={importMethod === "excel" ? "selected" : ""} onClick={() => switchImportMethod("excel")}>Nhập từ Excel</Button>
                        </div>
                        {importMethod === "manual" ? <CardImportRows rows={importRows} onChange={(rows) => {
                          setImportRows(checkRows(rows)); setDirty(true)
                        }} /> : <>
                        <div
                          className="op-dropzone"
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault()
                            readFile(e.dataTransfer.files[0])
                          }}
                        >
                          <span className="op-upload-icon">
                            <Upload size={25} />
                          </span>
                          <Heading level={3}>
                            {fileBusy
                              ? "Đang kiểm tra tệp…"
                              : fileName || "Kéo thả tệp Excel vào đây"}
                          </Heading>
                          <span className="muted">
                            {fileName
                              ? `${importRows.length} dòng đã đọc · Sẵn sàng kiểm tra`
                              : "Định dạng .xlsx, .xls · Tối đa 10 MB"}
                          </span>
                          <Button
                            disabled={fileBusy}
                            onClick={() => fileRef.current?.click()}
                          >
                            <Upload size={14} />
                            {fileName ? "Chọn tệp khác" : "Chọn tệp"}
                          </Button>
                          <Input
                            ref={fileRef}
                            type="file"
                            accept=".xlsx,.xls"
                            aria-label="Tệp danh sách thẻ"
                            className="op-file-input"
                            onChange={(e) => readFile(e.target.files?.[0])}
                          />
                        </div>
                        {fileError && (
                          <span className="op-error" role="alert">
                            {fileError}
                          </span>
                        )}
                        <div className="op-upload-links">
                          <Button
                            variant="link"
                            onClick={() =>
                              workbook("MauNhapKho", [
                                {
                                  "Mã thẻ": "0000001001",
                                  "Kho bãi nhận": parks[0].label,
                                  "Mã thẻ mặt trước": "00001",
                                  "Mã thẻ mặt sau": "00101",
                                  "Kiểu thẻ": "Thẻ Mifare",
                                },
                                {
                                  "Mã thẻ": "0000001002",
                                  "Kho bãi nhận": parks[1].label,
                                  "Mã thẻ mặt trước": "00002",
                                  "Mã thẻ mặt sau": "00102",
                                  "Kiểu thẻ": "Thẻ Proximity",
                                },
                              ])
                            }
                          >
                            <Download size={13} />
                            Tải tệp mẫu
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setImportRows(
                                checkRows([
                                  { id: "DEMO-NEW-1001", parkKey: "A:0", frontCode: "01001", rearCode: "R1001", technology: "Thẻ Mifare", error: "" },
                                  { id: "DEMO-NEW-1002", parkKey: "A:0", frontCode: "01002", rearCode: "R1002", technology: "Thẻ Mifare", error: "" },
                                  { id: "DEMO-NEW-2001", parkKey: "A:1", frontCode: "02001", rearCode: "R2001", technology: "Thẻ Proximity", error: "" },
                                  { id: state.cards[0].id, parkKey: "A:0", frontCode: "", rearCode: "", technology: "Thẻ Mifare", error: "" },
                                ]),
                              )
                              setFileName("Danh_sach_the_minh_hoa.xlsx")
                              setDirty(true)
                              setFileError("")
                            }}
                          >
                            Dùng dữ liệu minh họa
                          </Button>
                        </div>
                        </>}
                      </div>
                    </section>
                  </>
                ) : (
                  <section className="panel op-review">
                    <div className="panel-heading">
                      <div>
                        <Heading>Kết quả kiểm tra danh sách thẻ</Heading>
                        <span className="muted">
                          {importMethod === "manual" ? "Nhập trực tiếp" : fileName} ·{" "}
                          {importGroups.length > 1
                            ? `Tự động tách thành ${importGroups.length} lô theo kho bãi nhận`
                            : importGroups[0]?.park.label || park?.label || "Chưa chọn kho bãi"}{" "}
                          · {editor.supplier || "Không ghi nhận nhà cung cấp"}
                        </span>
                      </div>
                      <Button onClick={() => setImportStage(0)}>
                        <ArrowLeft size={14} />
                        Sửa danh sách
                      </Button>
                    </div>
                    {importGroups.length > 1 && (
                      <div className="settings-info">
                        <Warehouse size={16} />
                        <span>
                          Sẽ tự động tách thành <strong>{importGroups.length} lô nhập</strong>:{" "}
                          {importGroups
                            .map((g) => `${g.park.label} (${g.rows.length} thẻ)`)
                            .join(" · ")}
                        </span>
                      </div>
                    )}
                    <div className="op-validation-grid">
                      <div>
                        <span>Tổng số dòng</span>
                        <strong>{importRows.length}</strong>
                      </div>
                      <div className="validation-green">
                        <span>Hợp lệ · Sẵn sàng nhập</span>
                        <strong>
                          {importRows.filter((r) => !r.error).length}
                        </strong>
                      </div>
                      <div className="validation-red">
                        <span>Lỗi dữ liệu · Không nhập</span>
                        <strong>
                          {importRows.filter((r) => r.error).length}
                        </strong>
                      </div>
                    </div>
                    <div className="op-inline-note">
                      <Info size={16} />
                      Chỉ các dòng hợp lệ được nhập kho. Các dòng lỗi sẽ không
                      được tạo thẻ.
                      <Button
                        variant="link"
                        onClick={() =>
                          workbook(
                            "LoiNhapKho",
                            importRows
                              .map((r, i) => ({ ...r, index: i + 1 }))
                              .filter((r) => r.error)
                              .map((r) => ({
                                STT: r.index,
                                "Mã thẻ": r.id,
                                Lỗi: r.error,
                              })),
                          )
                        }
                      >
                        Tải danh sách lỗi
                        <Download size={13} />
                      </Button>
                    </div>
                    <div className="op-review-tabs">
                      {[
                        ["all", "Tất cả"],
                        ["valid", "Hợp lệ"],
                        ["error", "Lỗi dữ liệu"],
                      ].map(([id, name]) => (
                        <Button
                          variant="ghost"
                          className={reviewTab === id ? "selected" : ""}
                          key={id}
                          onClick={() => setReviewTab(id)}
                        >
                          {name}
                        </Button>
                      ))}
                    </div>
                    <div className="table-scroll op-review-table">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>STT</th>
                            <th>Mã thẻ</th>
                            <th>Kho bãi nhận</th>
                            <th>Mã mặt trước</th><th>Mã mặt sau</th><th>Kiểu thẻ</th>
                            <th>Kiểm tra</th>
                            <th>Chi tiết phân tích</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importRows
                            .map((r, i) => ({ ...r, index: i + 1 }))
                            .filter(
                              (r) =>
                                reviewTab === "all" ||
                                (reviewTab === "valid" ? !r.error : r.error),
                            )
                            .map((r) => (
                              <tr key={r.index}>
                                <td>{r.index}</td>
                                <td>{r.id || "—"}</td>
                                <td>{findImportPark(r.parkKey || editor.parkKey)?.label || "Chưa chọn"}</td>
                                <td>{r.frontCode || "—"}</td><td>{r.rearCode || "—"}</td><td>{r.technology || editor.technology || "Chưa chọn"}</td>
                                <td>
                                  <Badge tone={r.error ? "red" : "green"}>
                                    {r.error ? "Lỗi dữ liệu" : "Hợp lệ"}
                                  </Badge>
                                </td>
                                <td className={r.error ? "text-red" : "muted"}>
                                  {r.error ||
                                    "Mã thẻ duy nhất, đủ điều kiện nhập kho"}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </>
            ) : editor.kind === "subscription" ? (
              <>
                {subscription && (
                  <div
                    className={`op-rule ${
                      replacementReady ? "" : "op-rule-danger"
                    }`}
                  >
                    <Info size={17} />
                    <div>
                      <strong>
                        Thẻ hiện tại: {subscription.cardId} ·{" "}
                        {originalCard?.status}
                      </strong>
                      <div>
                        {replacementReady
                          ? "Thẻ cũ đã được xử lý. Chọn một thẻ trong kho của đúng bãi để cấp lại."
                          : "Cần thu hồi hoặc xử lý mất / hỏng thẻ cũ trước khi cấp lại. Không gắn đồng thời hai thẻ cho một thuê bao."}
                      </div>
                    </div>
                    {originalCard && !replacementReady && (
                      <Button
                        onClick={() =>
                          openAction(
                            originalCard.status === "Đang hoạt động"
                              ? "lock"
                              : "incident",
                            originalCard,
                          )
                        }
                      >
                        {originalCard.status === "Đang hoạt động"
                          ? "Khóa thẻ cũ"
                          : "Lập biên bản"}
                      </Button>
                    )}
                  </div>
                )}
                <section className="panel op-form-section">
                  <div className="op-section-aside">
                    <span className="op-section-icon">
                      <CreditCard size={20} />
                    </span>
                    <Heading level={3}>Thông tin thuê bao</Heading>
                    <p>
                      {subscription
                        ? "Giữ nguyên thông tin khách và thuê bao khi cấp lại thẻ."
                        : "Thông tin khách hàng và phương tiện đăng ký sử dụng thẻ."}
                    </p>
                  </div>
                  <div className="op-field-grid">
                    <Field label="Loại thẻ" required>
                      <Select
                        disabled={!!subscription}
                        value={editor.type}
                        onChange={(e) => set("type", e.target.value)}
                        options={["Thuê bao tháng", "VIP"]}
                      />
                    </Field>
                    <Field label="Tên khách hàng" required>
                      <Input
                        disabled={!!subscription}
                        maxLength={255}
                        value={editor.owner}
                        onChange={(e) => set("owner", e.target.value)}
                        placeholder="Nhập họ và tên"
                      />
                    </Field>
                    <Field
                      label="Số điện thoại"
                      required
                      error={fieldErrors.phone}
                    >
                      <Input
                        disabled={!!subscription}
                        maxLength={10}
                        inputMode="numeric"
                        value={editor.phone}
                        onChange={(e) => set("phone", e.target.value)}
                        placeholder="Ví dụ: 0901234567"
                      />
                    </Field>
                    <Field
                      label={
                        editor.type === "VIP"
                          ? "Biển số đại diện"
                          : "Biển số đăng ký"
                      }
                      required
                      error={fieldErrors.plate}
                    >
                      <Input
                        disabled={!!subscription}
                        maxLength={32}
                        value={editor.plate}
                        onChange={(e) => set("plate", e.target.value)}
                        placeholder="Ví dụ: 30A-123.45"
                      />
                    </Field>
                    {editor.type !== "VIP" && (
                      <>
                        <Field label="Nhóm khách hàng" required>
                          <Select
                            disabled={!!subscription}
                            value={editor.group}
                            onChange={(e) => set("group", e.target.value)}
                            options={customerGroups}
                          />
                        </Field>
                        {editor.group === "Cư dân" && (
                          <div className="field">
                            <Label
                              className="field-label"
                              htmlFor="resident-apartment-query"
                            >
                              Căn hộ<span className="required"> *</span>
                            </Label>
                            <div className="op-scan-field">
                              <Input
                                id="resident-apartment-query"
                                disabled={!!subscription}
                                maxLength={255}
                                value={
                                  subscription
                                    ? editor.apartment
                                    : editor.apartmentQuery
                                }
                                onChange={(e) =>
                                  set("apartmentQuery", e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (
                                    e.key === "Enter" &&
                                    !e.nativeEvent.isComposing
                                  ) {
                                    e.preventDefault()
                                    e.stopPropagation()
                                  }
                                }}
                                placeholder="Ví dụ: S1.1-1024"
                              />
                              {!subscription && (
                                <Button
                                  disabled={!normalize(editor.apartmentQuery)}
                                  onClick={searchApartments}
                                >
                                  <Search size={14} />
                                  Tìm kiếm
                                </Button>
                              )}
                            </div>
                            {editor.apartmentResults && (
                              <>
                                <span className="field-hint" role="status">
                                  {editor.apartmentResults.length
                                    ? `Tìm thấy ${fmt(editor.apartmentResults.length)} căn hộ.`
                                    : "Không tìm thấy căn hộ phù hợp."}
                                </span>
                                {editor.apartmentResults.length > 0 && (
                                  <Select
                                    aria-label="Chọn căn hộ"
                                    value={editor.apartment}
                                    onChange={(e) => set("apartment", e.target.value)}
                                    options={[
                                      { value: "", label: "Chọn căn hộ" },
                                      ...editor.apartmentResults,
                                    ]}
                                  />
                                )}
                              </>
                            )}
                          </div>
                        )}
                        {editor.group === "Gian hàng" && (
                          <>
                            <Field label="Số hợp đồng gian hàng" required>
                              <Input
                                disabled={!!subscription}
                                maxLength={255}
                                value={editor.contract}
                                onChange={(e) =>
                                  set("contract", e.target.value)
                                }
                              />
                            </Field>
                            <Field
                              label="Hợp đồng có hiệu lực đến"
                              required
                              error={fieldErrors.contract}
                            >
                              <Input
                                disabled={!!subscription}
                                type="date"
                                value={editor.contractEnd}
                                onChange={(e) =>
                                  set("contractEnd", e.target.value)
                                }
                              />
                            </Field>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </section>
                <section className="panel op-form-section">
                  <div className="op-section-aside">
                    <span className="op-section-icon">
                      <ScanLine size={20} />
                    </span>
                    <Heading level={3}>Thẻ cấp phát</Heading>
                    <p>
                      Chỉ kích hoạt thẻ trong kho, đúng bãi nhận và đúng loại
                      phương tiện.
                    </p>
                  </div>
                  <div className="op-field-grid">
                    {parkField}
                    <Field label="Phương tiện" required>
                      <Select
                        disabled={!!subscription}
                        value={editor.vehicle}
                        onChange={(e) => set("vehicle", e.target.value)}
                        options={vehicles}
                      />
                    </Field>
                    <div className="op-full">
                      <Field
                        label="Mã thẻ"
                        required
                        error={foundCardError || undefined}
                      >
                        <div className="op-scan-field">
                          <ScanLine size={18} />
                          <Input
                            maxLength={255}
                            value={editor.code}
                            onChange={(e) => set("code", e.target.value)}
                            placeholder="Quét hoặc nhập mã thẻ trong kho"
                          />
                          <Button
                            disabled={!park}
                            onClick={() => {
                              setPickerQuery("")
                              setPicker(true)
                            }}
                          >
                            Chọn trong kho
                          </Button>
                        </div>
                      </Field>
                      {chosen && !foundCardError && (
                        <div className="op-card-valid">
                          <CircleCheck size={15} />
                          {chosen.id} · Trong kho · {chosen.park} ·{" "}
                          {chosen.vehicle}
                        </div>
                      )}
                    </div>
                    <Field label="Hiệu lực từ" required>
                      <Input
                        type="date"
                        value={editor.effectiveFrom}
                        onChange={(e) => set("effectiveFrom", e.target.value)}
                      />
                    </Field>
                    <div className="field">
                      <Field
                        label="Hiệu lực đến"
                        required={editor.type !== "VIP"}
                        error={fieldErrors.expiry}
                      >
                        <Input
                          type="date"
                          value={editor.expiry}
                          onChange={(e) => set("expiry", e.target.value)}
                        />
                      </Field>
                      {editor.type === "VIP" && (
                        <Label className="op-check">
                          <Input
                            type="checkbox"
                            checked={!editor.expiry}
                            onChange={(e) =>
                              set(
                                "expiry",
                                e.target.checked ? "" : "2026-12-31",
                              )
                            }
                          />
                          Không giới hạn thời gian
                        </Label>
                      )}
                    </div>
                    <div className="op-full">{noteField}</div>
                  </div>
                </section>
              </>
            ) : (
              <>
                <section className="panel op-form-section">
                  <div className="op-section-aside">
                    <span className="op-section-icon">
                      <Building2 size={20} />
                    </span>
                    <Heading level={3}>Thông tin bàn giao</Heading>
                    <p>
                      Thẻ chỉ được giao cho bàn thẻ của chính bãi đang quản lý
                      kho.
                    </p>
                  </div>
                  <div className="op-field-grid">
                    {parkField}
                    <Field label="Người nhận tại bàn thẻ" required>
                      <Input
                        maxLength={255}
                        value={editor.recipient}
                        onChange={(e) => set("recipient", e.target.value)}
                        placeholder="Họ tên bảo vệ / người nhận"
                      />
                    </Field>
                    <div className="op-full">{noteField}</div>
                  </div>
                </section>
                <section className="panel op-handoff-cards">
                  <div className="panel-heading">
                    <div>
                      <Heading>
                        Danh sách thẻ bàn giao{" "}
                        <span className="tab-counter">{selected.length}</span>
                      </Heading>
                      <span className="muted">
                        {handoffSourceLot
                          ? `Giao từ lô ${handoffSourceLot.id} (còn ${fmt(handoffLotReadyCards.length)} thẻ vãng lai Trong kho) — có thể giao hết hoặc chọn một phần`
                          : "Chỉ nhận thẻ vãng lai đang trong kho của bãi đã chọn"}
                      </span>
                    </div>
                    <div className="op-row-actions">
                      {handoffSourceLot && handoffLotReadyCards.length > 0 && (
                        <>
                          <Button
                            variant="ghost"
                            disabled={handoffLotReadyCards.every((c) => selected.includes(c.id))}
                            onClick={() => {
                              setSelected((old) => [
                                ...new Set([...old, ...handoffLotReadyCards.map((c) => c.id)]),
                              ])
                              setDirty(true)
                            }}
                          >
                            Chọn hết {fmt(handoffLotReadyCards.length)} thẻ của lô
                          </Button>
                          {selected.length > 0 && (
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setSelected([])
                                setDirty(true)
                              }}
                            >
                              Bỏ chọn hết
                            </Button>
                          )}
                        </>
                      )}
                      <Button
                        disabled={!park}
                        onClick={() => {
                          setPickerQuery("")
                          setPickerIncludeOtherLots(false)
                          setPicker(true)
                        }}
                      >
                        <Plus size={14} />
                        {handoffSourceLot ? "Chọn trong lô / kho" : "Chọn từ kho"}
                      </Button>
                    </div>
                  </div>
                  <div className="op-handoff-scan">
                    <Textarea
                      maxLength={500}
                      value={scan}
                      onChange={(e) => {
                        setScan(e.target.value)
                        setDirty(true)
                      }}
                      placeholder="Quét hoặc dán mã thẻ, mỗi mã một dòng"
                      rows={2}
                    />
                    <Button disabled={!park} onClick={addScanned}>
                      <ScanLine size={15} />
                      Thêm mã thẻ
                    </Button>
                  </div>
                  {scanError && <div className="op-error">{scanError}</div>}
                  {selected.length ? (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>STT</th>
                            <th>Mã thẻ</th>
                            <th>Loại phương tiện</th>
                            <th>Kho bãi</th>
                            <th>Trạng thái hiện tại</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {selected.map((id, i) => {
                            const c = state.cards.find((c) => c.id === id)!
                            return (
                              <tr key={id}>
                                <td>{i + 1}</td>
                                <td>{id}</td>
                                <td>{c.vehicle}</td>
                                <td>{c.park}</td>
                                <td>{badge(c)}</td>
                                <td>
                                  <Button
                                    variant="ghost"
                                    aria-label={`Bỏ chọn ${id}`}
                                    onClick={() => {
                                      setSelected((old) =>
                                        old.filter((v) => v !== id),
                                      )
                                      setDirty(true)
                                    }}
                                  >
                                    <X size={15} />
                                  </Button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="op-scan-empty">
                      <CreditCard size={27} />
                      <strong>Chưa có thẻ trong phiếu giao</strong>
                      <span>
                        Chọn kho bãi và quét mã thẻ hoặc chọn từ danh sách trong
                        kho.
                      </span>
                    </div>
                  )}
                </section>
              </>
            )}
            {actionError && (
              <div className="op-rule op-rule-danger" role="alert">
                <TriangleAlert size={17} />
                {actionError}
              </div>
            )}
            <div className="op-editor-footer">
              <span>
                <ShieldCheck size={14} />
                {editor.kind === "import"
                  ? "Thẻ hợp lệ sẽ ở trạng thái Trong kho"
                  : "Dữ liệu minh họa · Chỉ lưu trong phiên xem"}
              </span>
              <div>
                <Button onClick={closeEditor}>Hủy</Button>
                {editor.kind === "import" && importStage === 0 ? (
                  <Button
                    variant="primary"
                    disabled={
                      (importMethod === "excel" && !editor.supplier.trim()) ||
                      !importRows.some((r) => r.id.trim()) ||
                      fileBusy
                    }
                    onClick={() => setImportStage(1)}
                  >
                    Kiểm tra dữ liệu
                    <ArrowRight size={15} />
                  </Button>
                ) : (
                  <>
                  {editor.kind === "import" && importMethod === "manual" && <Button
                    disabled={!importRows.some((row) => !row.error)} onClick={() => saveEditor(true)}>Lưu và thêm tiếp</Button>}
                  <Button
                    variant="primary"
                    disabled={
                      editor.kind === "import"
                        ? !importRows.some((r) => !r.error)
                        : editor.kind === "subscription"
                          ? !canActivate
                          : !park ||
                            !editor.recipient.trim() ||
                            !selected.length
                    }
                    onClick={() => saveEditor()}
                  >
                    <Check size={15} />
                    {editTitle}
                  </Button>
                  </>
                )}
              </div>
            </div>
          </Form>
        </div>
      )}
      <footer className="page-footer">
        <span>VParking CMS · Quản lý vòng đời thẻ xe</span>
        <span>
          <span className="demo-dot" />
          Dữ liệu minh họa · Thao tác trong phiên · GMT+7
        </span>
      </footer>
      {picker && (
        <Overlay
          wide
          title={
            editor?.kind === "handoff"
              ? handoffSourceLot
                ? `Chọn thẻ vãng lai · Lô ${handoffSourceLot.id}`
                : "Chọn thẻ vãng lai trong kho"
              : "Chọn thẻ để kích hoạt"
          }
          subtitle={`${park?.label || "Chưa chọn kho bãi"} · ${pickerSource.length} thẻ sẵn sàng`}
          onClose={() => setPicker(false)}
          footer={
            <>
              <span className="muted">
                {editor?.kind === "handoff"
                  ? `${selected.length} thẻ đã chọn`
                  : "Bấm Chọn ở dòng thẻ cần cấp"}
              </span>
              <Button onClick={() => setPicker(false)}>Hoàn tất</Button>
            </>
          }
        >
          <div className="search-box op-picker-search">
            <Search size={16} />
            <Input
              maxLength={100}
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Tìm theo mã thẻ…"
              aria-label="Tìm thẻ trong kho"
            />
          </div>
          {editor?.kind === "handoff" && handoffSourceLot && candidates.length > handoffLotReadyCards.length && (
            <Label className="op-check mb-3">
              <Input
                type="checkbox"
                checked={pickerIncludeOtherLots}
                onChange={(e) => setPickerIncludeOtherLots(e.target.checked)}
              />
              Hiện thêm thẻ vãng lai Trong kho từ các lô khác cùng bãi ({candidates.length - handoffLotReadyCards.length} thẻ)
            </Label>
          )}
          {pickerCards.length ? (
            <div className="table-scroll op-picker-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mã thẻ</th>
                    <th>Loại thẻ</th>
                    <th>Phương tiện</th>
                    <th>Trạng thái</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pickerCards.map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td>{c.type}</td>
                      <td>{c.vehicle}</td>
                      <td>{badge(c)}</td>
                      <td>
                        <Button
                          variant={
                            selected.includes(c.id) ? "ghost" : "default"
                          }
                          onClick={() => {
                            if (editor?.kind === "handoff") {
                              setSelected((old) =>
                                old.includes(c.id)
                                  ? old.filter((v) => v !== c.id)
                                  : [...old, c.id],
                              )
                              setDirty(true)
                            } else {
                              set("code", c.id)
                              setPicker(false)
                            }
                          }}
                        >
                          {selected.includes(c.id) ? (
                            <>
                              <Check size={13} />
                              Đã chọn
                            </>
                          ) : (
                            "Chọn"
                          )}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="op-scan-empty">
              <Package size={27} />
              <strong>Không có thẻ phù hợp trong kho</strong>
              <span>Kiểm tra lại kho bãi, phương tiện hoặc nhập thêm thẻ.</span>
            </div>
          )}
        </Overlay>
      )}
      {screen === "lookup" && showColumnSettings && (
        <ColumnSettingsDrawer
          key={lookupMode}
          columns={lookupColumnNames}
          selected={selectedLookupColumns}
          defaults={defaultLookupColumns}
          required="id"
          onClose={() => setShowColumnSettings(false)}
          onSave={(selection) => {
            setCardColumnPreferences((current) => ({ ...current, [lookupMode]: selection }))
            try { localStorage.setItem(`${cardColumnsKey}:${lookupMode}`, JSON.stringify(selection)) } catch {}
            setShowColumnSettings(false)
          }}
        />
      )}
      {detail && (
        <Overlay
          wide
          title={reportLookup ? "Thông tin thẻ" : "Thông tin & thao tác thẻ"}
          subtitle={reportLookup ? `Thông tin thẻ tại ngày ${date(reportLookup.asOf)}` : "Dữ liệu vận hành trong phiên hiện tại"}
          onClose={() => setDetailId(null)}
          footer={
            <>
              <span className="detail-footer-note">
                <Warehouse size={14} />
                Kho quản lý: {detail.park}
              </span>
              {!reportLookup && <Button onClick={()=>openCardEdit(detail)}><Pencil size={14}/>Chỉnh sửa</Button>}
              {reportLookup && <Button onClick={()=>{onLookup({...defaultCardLookupFilters,keyword:detail.id});setDetailId(null)}}>Xem thẻ hiện tại</Button>}
              {!reportLookup && detail.status === "Đang hoạt động" && (
                <Button onClick={() => openAction("lock", detail)}>
                  <LockKeyhole size={14} />
                  Khóa
                </Button>
              )}
              {!reportLookup && detail.status === "Khóa" && (
                <Button onClick={() => openAction("unlock", detail)}>
                  <UnlockKeyhole size={14} />
                  Mở khóa
                </Button>
              )}
              {!reportLookup && detail.status !== "Mất / hỏng" && (
                <Button onClick={() => openAction("incident", detail)}>
                  Lập biên bản
                </Button>
              )}
              {!reportLookup && ["Đang hoạt động", "Khóa"].includes(detail.status) && (
                <Button
                  variant="primary"
                  onClick={() => openAction("return", detail)}
                >
                  <FileCheck2 size={14} />
                  Thu hồi & kiểm tra
                </Button>
              )}
              <Button onClick={() => setDetailId(null)}>Đóng</Button>
            </>
          }
        >
          <div className="detail-hero">
            <div className="detail-card-icon">
              <CreditCard size={27} />
            </div>
            <div>
              <Heading>{detail.id}</Heading>
              <span>
                {detail.type} · {detail.vehicle}
              </span>
            </div>
            <Badge tone={detailStatus === "Hết hạn" ? "amber" : statusTone(detailStatus)}>{detailStatus}</Badge>
          </div>
          {detailEvent && (
            <div className="op-inline-note">
              <History size={16} />
              <span>
                <strong>{movementNames[detailEvent.kind]}</strong> · {eventTime(detailEvent)} · {detailEvent.park} · {detailEvent.before?.status || "Chưa nhập kho"} → {detailEvent.after.status}
              </span>
            </div>
          )}
          <div className="detail-tabs">
            {["Thông tin thẻ", "Lịch sử thao tác", ...(cardTripSource ? ["Lượt xe gần nhất"] : [])].map((t) => (
              <Button
                variant="ghost"
                className={detailTab === t ? "selected" : ""}
                key={t}
                onClick={() => setDetailTab(t)}
              >
                {t}
                {t === "Lượt xe gần nhất" && <span className="tab-counter">{detailTrips.length}</span>}
              </Button>
            ))}
          </div>
          {detailTab === "Thông tin thẻ" ? (
            <div className="detail-grid">
              {[
                ["Mã thẻ", detail.id],
                ["Mã thẻ mặt trước", detail.frontCode || "Chưa có thông tin"],
                ["Mã thẻ mặt sau", detail.rearCode || "Chưa có thông tin"],
                ["Kiểu thẻ", detail.technology || unknownTechnology],
                ["Loại thẻ", detail.type], ["Loại phương tiện", detail.vehicle],
                ["Đơn vị", managementUnits.find(u=>u.id===detail.unitId)?.name || "Chưa có thông tin"],
                ["Mô tả", detail.note || "—"],
                ["Người tạo", detail.createdBy || "Chưa ghi nhận"],
                ["Ngày tạo", detail.createdAt ? new Date(detail.createdAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) : "Chưa ghi nhận"],
                ["Người cập nhật", detail.updatedBy || "Chưa ghi nhận"],
                ["Cập nhật cuối", detail.updatedAt ? new Date(detail.updatedAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) : "Chưa ghi nhận"],
                ["Trạng thái tra cứu", detailStatus],
                ["Kho bãi", detail.park],
                [
                  "Công ty PnL",
                  estates.find((e) => e.id === detail.estate)?.name || "—",
                ],
                [
                  "Khu đô thị (metadata)",
                  parkUrbanArea(detail.estate, detail.park) || "—",
                ],
                ["Lô nhập", detail.batch],
                ["Chủ thẻ", detail.owner],
                ["Biển số", detail.plate],
                ["Số điện thoại", detail.phone],
                ["Mã thuê bao", detail.subscription || "—"],
                ["Hiệu lực đến", date(detail.expiry)],
                ...(reportLookup ? [
                  ["Nhóm khách hàng", detail.group],
                  ["Cảnh báo", detail.alerts.map((i) => alertNames[i]).join(", ") || "—"],
                ] : []),
              ].map(([l, v]) => (
                <div key={l}>
                  <span>{l}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
          ) : detailTab === "Lượt xe gần nhất" ? (
            <CardTripHistory events={detailTrips} cutoff={tripCutoff} open={cardTripSource?.open} />
          ) : (
            <div className="timeline">
              {[
                ...(reportLookup ? [] : state.activity.filter((a) => a.cardId === detail.id)),
                ...cardHistory(detail, reportLookup?.asOf ?? today).map((a) => ({
                  ...a,
                  title: a.name,
                })),
              ]
                .sort((a, b) => b.at.localeCompare(a.at))
                .map((a, i) => (
                  <div className="timeline-event" key={i}>
                    <span className="timeline-point">
                      {i === 0 && <Check size={12} />}
                    </span>
                    <div>
                      <div className="timeline-title">
                        <strong>{a.title}</strong>
                        <span>
                          {date(a.at.slice(0, 10))} {a.at.slice(11, 16)}
                        </span>
                      </div>
                      <span className="timeline-user">Admin Local</span>
                      <div className="muted">{a.reason}</div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </Overlay>
      )}
      {cardEdit && editingCard && !reportLookup && <CardEditor key={editingCard.id} card={editingCard} state={state} onDirty={setCardEditDirty}
        onClose={()=>{if(cardEdit.fromDetail)setDetailId(cardEdit.id);setCardEdit(null);setCardEditDirty(false)}}
        onSave={next=>{setState(next);setDetailId(editingCard.id);setDetailTab("Thông tin thẻ");setCardEdit(null);setCardEditDirty(false);onNotify("Đã cập nhật thông tin thẻ và ghi lịch sử thay đổi.")}}/>}
      {action && (
        <Overlay
          title={
            action.kind === "return"
              ? "Thu hồi & kiểm tra thẻ"
              : action.kind === "incident"
                ? "Lập biên bản mất / hỏng"
                : action.kind === "lock"
                  ? "Khóa thẻ"
                  : "Mở khóa thẻ"
          }
          subtitle={
            action.kind === "return"
              ? "Kiểm tra tình trạng vật lý ngay khi nhận lại thẻ."
              : "Thao tác sẽ được ghi vào lịch sử của thẻ."
          }
          onClose={closeAction}
          footer={
            <>
              <Button onClick={closeAction}>Hủy</Button>
              <Button
                variant="primary"
                disabled={!cardActionValid}
                onClick={saveAction}
              >
                {action.kind === "return"
                  ? action.result === "damaged"
                    ? "Thu hồi & lập biên bản hỏng"
                    : "Xác nhận thu hồi"
                  : action.kind === "incident"
                    ? "Lập biên bản"
                    : "Xác nhận"}
              </Button>
            </>
          }
        >
          <Form
            onSubmit={(e) => {
              e.preventDefault()
              if (cardActionValid) saveAction()
            }}
          >
            <div className="op-action-fields">
              {actCard && (
                <div className="edit-estate">
                  <CreditCard size={22} />
                  <div>
                    <strong>{actCard.id}</strong>
                    <span>
                      {actCard.type} · {actCard.park} · {actCard.status}
                    </span>
                  </div>
                </div>
              )}
              {action.kind === "incident" && (
                <Field
                  label="Mã thẻ"
                  required
                  error={
                    action.cardId && !actCard
                      ? "Không tìm thấy mã thẻ trong hệ thống."
                      : undefined
                  }
                >
                  <Input
                    maxLength={255}
                    value={action.cardId}
                    onChange={(e) => {
                      const value = e.target.value,
                        found = state.cards.find(
                          (c) => normalize(c.id) === normalize(value),
                        )
                      setAction({
                        ...action,
                        cardId: found?.id || value,
                        fee:
                          found?.type === "Vãng lai" &&
                          action.incidentKind === "Mất"
                            ? "50000"
                            : "0",
                      })
                    }}
                    placeholder="Nhập hoặc quét mã thẻ"
                  />
                </Field>
              )}

              {action.kind === "return" && (
                <>
                  <fieldset className="field op-inspection">
                    <legend className="field-label">
                      Kết quả kiểm tra vật lý
                      <span className="required"> *</span>
                    </legend>
                    <div className="op-inspection-options">
                      <Label
                        className={action.result === "pass" ? "selected" : ""}
                      >
                        <Input
                          type="radio"
                          name="inspection"
                          value="pass"
                          checked={action.result === "pass"}
                          onChange={() =>
                            setAction({ ...action, result: "pass", fee: "0" })
                          }
                        />
                        <span>
                          <strong>Thẻ đạt kiểm tra</strong>
                          <small>
                            Thu hồi về đúng kho bãi, sẵn sàng cấp lại
                          </small>
                        </span>
                        <CircleCheck size={18} />
                      </Label>
                      <Label
                        className={
                          action.result === "damaged" ? "selected danger" : ""
                        }
                      >
                        <Input
                          type="radio"
                          name="inspection"
                          value="damaged"
                          checked={action.result === "damaged"}
                          onChange={() =>
                            setAction({
                              ...action,
                              result: "damaged",
                              fee: "0",
                            })
                          }
                        />
                        <span>
                          <strong>Thẻ không đạt / bị hỏng</strong>
                          <small>
                            Lập biên bản hỏng, không đưa vào kho cấp lại
                          </small>
                        </span>
                        <TriangleAlert size={18} />
                      </Label>
                    </div>
                  </fieldset>
                  <Label className="op-check op-inspected">
                    <Input
                      type="checkbox"
                      checked={action.checked}
                      onChange={(e) =>
                        setAction({ ...action, checked: e.target.checked })
                      }
                    />
                    Tôi đã nhận thẻ và kiểm tra tình trạng vật lý
                  </Label>
                </>
              )}
              {action.kind === "incident" && (
                <Field label="Loại biên bản" required>
                  <Select
                    value={action.incidentKind}
                    onChange={(e) =>
                      setAction({
                        ...action,
                        incidentKind: e.target.value as "Mất" | "Hỏng",
                        fee:
                          e.target.value === "Mất" &&
                          actCard?.type === "Vãng lai"
                            ? "50000"
                            : "0",
                      })
                    }
                    options={["Mất", "Hỏng"]}
                  />
                </Field>
              )}
              {(action.kind === "incident" ||
                (action.kind === "return" && action.result === "damaged")) && (
                <div className="op-field-grid">
                  <Field
                    label="Số biên bản"
                    required
                    error={
                      state.incidents.some(
                        (i) => normalize(i.id) === normalize(action.number),
                      )
                        ? "Số biên bản đã tồn tại."
                        : undefined
                    }
                  >
                    <Input
                      maxLength={255}
                      value={action.number}
                      onChange={(e) =>
                        setAction({ ...action, number: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Ngày lập" required>
                    <Input
                      type="date"
                      max={today}
                      value={action.date}
                      onChange={(e) =>
                        setAction({ ...action, date: e.target.value })
                      }
                    />
                  </Field>
                  <div className="op-full">
                    <Field
                      label="Khoản thu ghi nhận (₫)"
                      required
                      error={
                        !Number.isInteger(Number(action.fee)) ||
                        Number(action.fee) < 0 ||
                        Number(action.fee) > 1000000000
                          ? "Nhập số nguyên từ 0 đến 1.000.000.000 ₫."
                          : undefined
                      }
                    >
                      <Input
                        type="number"
                        min={0}
                        max={1000000000}
                        step={1}
                        value={action.fee}
                        onChange={(e) =>
                          setAction({ ...action, fee: e.target.value })
                        }
                      />
                    </Field>
                  </div>
                </div>
              )}
              <Field
                label={
                  action.kind === "return"
                    ? "Lý do thu hồi / ghi nhận kiểm tra"
                    : "Lý do"
                }
                required
              >
                <Textarea
                  maxLength={500}
                  rows={3}
                  value={action.reason}
                  onChange={(e) =>
                    setAction({ ...action, reason: e.target.value })
                  }
                  placeholder={
                    action.kind === "return"
                      ? "Ví dụ: Khách ngừng thuê bao, thẻ còn sử dụng tốt…"
                      : "Nhập lý do thực hiện…"
                  }
                />
                <span className="character-count">
                  {action.reason.length}/500
                </span>
              </Field>
              {action.kind === "return" && action.result && (
                <div
                  className={`op-transition ${
                    action.result === "damaged" ? "danger" : ""
                  }`}
                >
                  <span>{actCard?.status}</span>
                  <ArrowRight size={15} />
                  <strong>
                    {action.result === "pass" ? "Trong kho" : "Mất / hỏng"}
                  </strong>
                  <small>
                    {action.result === "pass"
                      ? `Kho nhận: ${actCard?.park}`
                      : "Có biên bản hỏng · Không thể tái sử dụng"}
                  </small>
                </div>
              )}
              {action.kind === "incident" && (
                <div className="edit-note">
                  <Info size={16} />
                  Thẻ sẽ chuyển sang Mất / hỏng và không thể cấp lại. Khoản thu
                  chỉ minh họa ghi nhận, chưa kết nối Báo cáo doanh thu.
                </div>
              )}
              {actionError && (
                <div className="op-error" role="alert">
                  {actionError}
                </div>
              )}
            </div>
          </Form>
        </Overlay>
      )}
      {record &&
        (() => {
          const item =
            record.kind === "lot"
              ? state.lots.find((x) => x.id === record.id)!
              : record.kind === "handoff"
                ? state.handoffs.find((x) => x.id === record.id)!
                : state.incidents.find((x) => x.id === record.id)!
          const lotInfo = record.kind === "lot" ? lotSummary(state, item as Lot) : null
          const ids = "ids" in item ? item.ids : [item.cardId]
          return (
            <Overlay
              wide
              title={
                record.kind === "lot"
                  ? "Chi tiết lô nhập"
                  : record.kind === "handoff"
                    ? "Chi tiết phiếu giao thẻ"
                    : "Chi tiết biên bản"
              }
              subtitle={item.id}
              onClose={() => setRecord(null)}
              footer={
                <>
                  <Button
                    onClick={() =>
                      workbook(
                        "ChiTiet",
                        ids.map((id) => {
                          const c = state.cards.find((c) => c.id === id)!
                          return {
                            "Mã phiếu": item.id,
                            Ngày: date(item.date),
                            "Mã thẻ": id,
                            "Kho bãi": c.park,
                            "Trạng thái hiện tại": c.status,
                            ...("fee" in item
                              ? {
                                  "Loại biên bản": item.kind,
                                  "Khoản thu": item.fee,
                                  "Lý do": item.reason,
                                }
                              : {}),
                          }
                        }),
                      )
                    }
                  >
                    <Download size={14} />
                    Tải chi tiết
                  </Button>
                  {lotInfo && lotInfo.readyTransientCards.length > 0 && (
                    <Button
                      onClick={() => {
                        const lot = item as Lot
                        setRecord(null)
                        openLotHandoff(lot)
                      }}
                    >
                      <ArrowUpRight size={14} />
                      Giao thẻ vãng lai ({fmt(lotInfo.readyTransientCards.length)})
                    </Button>
                  )}
                  <Button variant="primary" onClick={() => setRecord(null)}>
                    Đóng
                  </Button>
                </>
              }
            >
              <div className="detail-grid">
                {[
                  ["Mã phiếu / biên bản", item.id],
                  ["Ngày ghi nhận", date(item.date)],
                  ["Người thực hiện", "Admin Local"],
                  ...("supplier" in item
                    ? [
                        ["Kho bãi", item.park],
                        ["Nhà cung cấp", item.supplier],
                        ["Loại thẻ", lotInfo?.type || "—"],
                        [
                          "Cách nhập",
                          item.opening
                            ? "Số dư đầu kỳ"
                            : item.method === "manual"
                              ? "Nhập trực tiếp"
                              : item.method === "excel"
                                ? "Nhập từ Excel"
                                : "Theo lô",
                        ],
                        [
                          "Tình trạng cấp phát",
                          lotInfo
                            ? `Còn ${fmt(lotInfo.inStockCount)}/${fmt(item.ids.length)} trong kho · Đã cấp ${fmt(lotInfo.circulatingCount)}${lotInfo.lostCount ? ` · Mất/hỏng ${fmt(lotInfo.lostCount)}` : ""}`
                            : "—",
                        ],
                      ]
                    : "recipient" in item
                      ? [
                          ["Bãi nhận", item.park],
                          ["Từ lô nhập", item.lotId || "Nhiều lô / Kho bãi"],
                          ["Người nhận", item.recipient],
                          ["Ghi chú", item.note || "—"],
                        ]
                      : [
                          ["Loại biên bản", item.kind],
                          ["Khoản thu", `${fmt(item.fee)} ₫`],
                          ["Lý do", item.reason],
                        ]),
                ].map(([l, v]) => (
                  <div key={l}>
                    <span>{l}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              {lotInfo && lotInfo.handoffs.length > 0 && (
                <div className="mb-4">
                  <Heading level={3}>Phiếu giao bàn thẻ từ lô này ({lotInfo.handoffs.length})</Heading>
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Mã phiếu giao</th>
                          <th>Người nhận tại bàn thẻ</th>
                          <th>Số thẻ giao</th>
                          <th>Ngày giao</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lotInfo.handoffs.map((h) => (
                          <tr key={h.id}>
                            <td>
                              <Button
                                variant="link"
                                className="op-code"
                                onClick={() => setRecord({ kind: "handoff", id: h.id })}
                              >
                                {h.id}
                              </Button>
                            </td>
                            <td>{h.recipient}</td>
                            <td>{fmt(h.ids.length)} thẻ</td>
                            <td>{date(h.date)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Mã thẻ</th>
                      <th>Kho bãi</th>
                      <th>Loại thẻ</th>
                      <th>Phương tiện</th>
                      <th>Trạng thái hiện tại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ids.map((id) => {
                      const c = state.cards.find((c) => c.id === id)!
                      return (
                        <tr key={id}>
                          <td>{record.kind === "lot" ? <Button variant="link" aria-label={`Tra cứu thẻ ${id}`}
                            title="Xem chi tiết thẻ tại Tra cứu thẻ" onClick={() => {
                              setRecord(null)
                              onLookup({...defaultCardLookupFilters,keyword:id},id)
                            }}>{id}</Button> : id}</td>
                          <td>{c.park}</td>
                          <td>{c.type}</td>
                          <td>{c.vehicle}</td>
                          <td>{badge(c)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Overlay>
          )
        })()}
      {discard && (
        <Overlay
          title="Bạn có thay đổi chưa lưu"
          dismissOnBackdrop={false}
          onClose={() => setDiscard(false)}
          footer={
            <>
              <Button autoFocus onClick={() => setDiscard(false)}>
                Tiếp tục chỉnh sửa
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setDiscard(false)
                  if (action) setAction(null)
                  else {
                    setEditor(null)
                    setDirty(false)
                  }
                }}
              >
                Bỏ thay đổi
              </Button>
            </>
          }
        >
          <span className="muted">
            Rời đi sẽ mất các thay đổi chưa xác nhận. Bạn có muốn bỏ thay đổi?
          </span>
        </Overlay>
      )}
    </div>
  )
}
