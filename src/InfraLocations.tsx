import { useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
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
import LookupFilterPanel from "./LookupFilterPanel"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import { fmt } from "./data"
import type { ParkingAccess } from "./parking-model"
import {
  INFRA_FIELD_LIMITS,
  LOCATION_BLOCK_TYPES,
  LOCATION_DATA_SOURCES,
  areaByAreaId,
  blockByKey,
  canEditInfra,
  deleteLocationArea,
  deleteLocationBlock,
  deleteLocationFloor,
  deleteLocationUnit,
  floorByFloorId,
  isInfraSystemAdmin,
  locationBlockTypeLabels,
  locationDataSourceLabels,
  normalizeSearch,
  planLocationSync,
  saveLocationArea,
  saveLocationBlock,
  saveLocationFloor,
  saveLocationUnit,
  syncLocationFromComs,
} from "./infra-model"
import type {
  InfraState,
  LocationArea,
  LocationBlock,
  LocationBlockType,
  LocationDataSource,
  LocationFloor,
  LocationTreeNode,
  LocationUnit,
} from "./infra-model"

interface TreeSelection {
  areaId?: string
  blockCode?: string
  floorId?: string
}

interface UnitFilters {
  keyword: string
  blockType: string
  dataSource: string
}

const emptyUnitFilters: UnitFilters = {
  keyword: "",
  blockType: "",
  dataSource: "",
}

const unitColumns: Record<string, string> = {
  unitCode: "Mã căn hộ",
  floorName: "Tên tầng/đường",
  blockName: "Tòa/Phân khu",
  blockCode: "Mã tòa/phân khu",
  areaName: "Khu đô thị",
  blockType: "Hạ tầng",
  dataSource: "Nguồn",
  description: "Mô tả",
}

const defaultUnitColumns = [
  "unitCode",
  "floorName",
  "blockName",
  "blockCode",
  "areaName",
  "blockType",
  "dataSource",
  "description",
]

const columnsStorageKey = "vparking:infra-locations:columns:v1"

type ActiveModal =
  | { kind: "area"; record?: LocationArea }
  | { kind: "block"; area: LocationArea; record?: LocationBlock }
  | {
      kind: "floor"
      area: LocationArea
      block: LocationBlock
      record?: LocationFloor
    }
  | { kind: "unit"; record?: LocationUnit }

type DeleteConfirmTarget =
  | { kind: "node"; node: LocationTreeNode }
  | { kind: "unit"; unit: LocationUnit }

export default function InfraLocations({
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
  const isAdmin = isInfraSystemAdmin(access)
  const canEdit = canEditInfra(access)

  const [selection, setSelection] = useState<TreeSelection>({})
  const [expandedKeys, setExpandedKeys] = useState<string[]>(() =>
    state.areas[0] ? [`area:${state.areas[0].areaId}`] : [],
  )
  const [syncMenuAreaId, setSyncMenuAreaId] = useState<string | null>(null)
  const syncMenuRef = useRef<HTMLDivElement>(null)

  const [filters, setFilters] = useState<UnitFilters>(emptyUnitFilters)
  const [draftFilters, setDraftFilters] = useState<UnitFilters>(emptyUnitFilters)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [exporting, setExporting] = useState(false)
  const [showColumns, setShowColumns] = useState(false)
  const [shownColumns, setShownColumns] = useState<string[]>(() => {
    const saved = readColumnSelection(columnsStorageKey)
    const valid = saved?.filter((k) => Object.keys(unitColumns).includes(k))
    return valid?.length
      ? [...new Set(["unitCode", ...valid])]
      : defaultUnitColumns
  })

  // Modal state
  const [modal, setModal] = useState<ActiveModal | null>(null)
  const [modalError, setModalError] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(
    null,
  )

  // Modal form drafts
  const [areaDraft, setAreaDraft] = useState({
    fromComs: false,
    areaId: "",
    plantId: "",
    areaName: "",
  })
  const [blockDraft, setBlockDraft] = useState<{
    blockCode: string
    blockName: string
    blockType: LocationBlockType
  }>({
    blockCode: "",
    blockName: "",
    blockType: "HIGH_RISE_BUILDING",
  })
  const [floorDraft, setFloorDraft] = useState({
    floorCode: "",
    floorName: "",
    description: "",
  })
  const [unitDraft, setUnitDraft] = useState({
    unitCode: "",
    unitName: "",
    areaId: "",
    blockCode: "",
    floorId: "",
    description: "",
  })

  useEffect(() => {
    onDirty(!!modal)
    return () => onDirty(false)
  }, [modal, onDirty])

  useEffect(() => {
    if (!syncMenuAreaId) return
    const handleOutside = (event: MouseEvent) => {
      if (!syncMenuRef.current?.contains(event.target as Node)) {
        setSyncMenuAreaId(null)
      }
    }
    document.addEventListener("mousedown", handleOutside)
    return () => document.removeEventListener("mousedown", handleOutside)
  }, [syncMenuAreaId])

  const isExpanded = (key: string) => expandedKeys.includes(key)
  const toggleExpand = (key: string) =>
    setExpandedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )

  const selectNode = (node: LocationTreeNode) => {
    const next: TreeSelection = {
      areaId: node.area.areaId,
      blockCode: node.level === "area" ? undefined : node.block.blockCode,
      floorId: node.level === "floor" ? node.floor.floorId : undefined,
    }
    const same =
      selection.areaId === next.areaId &&
      selection.blockCode === next.blockCode &&
      selection.floorId === next.floorId
    setSelection(same ? {} : next)
    setPage(1)
  }

  const isNodeSelected = (node: LocationTreeNode) => {
    if (node.level === "area") {
      return (
        selection.areaId === node.area.areaId &&
        !selection.blockCode &&
        !selection.floorId
      )
    }
    if (node.level === "block") {
      return (
        selection.areaId === node.area.areaId &&
        selection.blockCode === node.block.blockCode &&
        !selection.floorId
      )
    }
    return (
      selection.areaId === node.area.areaId &&
      selection.blockCode === node.block.blockCode &&
      selection.floorId === node.floor.floorId
    )
  }

  const filteredUnits = useMemo(() => {
    const q = normalizeSearch(filters.keyword)
    return state.units.filter((unit) => {
      if (selection.areaId && unit.areaId !== selection.areaId) return false
      if (selection.blockCode && unit.blockCode !== selection.blockCode) {
        return false
      }
      if (selection.floorId && unit.floorId !== selection.floorId) return false
      if (filters.blockType && unit.blockType !== filters.blockType) {
        return false
      }
      if (filters.dataSource && unit.dataSource !== filters.dataSource) {
        return false
      }
      if (q) {
        const area = areaByAreaId(state, unit.areaId)
        const block = blockByKey(state, unit.areaId, unit.blockCode)
        const floor = floorByFloorId(state, unit.floorId)
        const haystack = normalizeSearch(
          `${unit.unitCode} ${unit.unitName} ${floor?.floorName ?? ""} ${block?.blockName ?? ""} ${block?.blockCode ?? ""} ${area?.areaName ?? ""}`,
        )
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [state, selection, filters])

  const totalPages = Math.max(1, Math.ceil(filteredUnits.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRows = filteredUnits.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string }[] = []
    if (selection.areaId) {
      chips.push({
        key: "areaId",
        label: `Khu đô thị: ${areaByAreaId(state, selection.areaId)?.areaName ?? selection.areaId}`,
      })
    }
    if (selection.blockCode) {
      chips.push({
        key: "blockCode",
        label: `Tòa/Phân khu: ${blockByKey(state, selection.areaId, selection.blockCode)?.blockName ?? selection.blockCode}`,
      })
    }
    if (selection.floorId) {
      chips.push({
        key: "floorId",
        label: `Tầng/Đường: ${floorByFloorId(state, selection.floorId)?.floorName ?? selection.floorId}`,
      })
    }
    if (filters.keyword) {
      chips.push({ key: "keyword", label: `Từ khóa: "${filters.keyword}"` })
    }
    if (filters.blockType) {
      chips.push({
        key: "blockType",
        label: `Hạ tầng: ${locationBlockTypeLabels[filters.blockType as LocationBlockType] ?? filters.blockType}`,
      })
    }
    if (filters.dataSource) {
      chips.push({
        key: "dataSource",
        label: `Nguồn: ${locationDataSourceLabels[filters.dataSource as LocationDataSource] ?? filters.dataSource}`,
      })
    }
    return chips
  }, [selection, filters, state])

  function removeChip(key: string) {
    if (key === "areaId") {
      setSelection({})
    } else if (key === "blockCode") {
      setSelection((prev) => ({ areaId: prev.areaId }))
    } else if (key === "floorId") {
      setSelection((prev) => ({
        areaId: prev.areaId,
        blockCode: prev.blockCode,
      }))
    } else if (
      key === "keyword" ||
      key === "blockType" ||
      key === "dataSource"
    ) {
      const next = { ...filters, [key]: "" }
      setFilters(next)
      setDraftFilters(next)
    }
    setPage(1)
  }

  function clearAllFilters() {
    setSelection({})
    setFilters(emptyUnitFilters)
    setDraftFilters(emptyUnitFilters)
    setPage(1)
  }

  function openAreaModal(record?: LocationArea) {
    setModalError("")
    setAreaDraft({
      fromComs: record ? record.dataSource === "COMS" : false,
      areaId: record?.areaId ?? "",
      plantId: record?.plantId ?? "",
      areaName: record?.areaName ?? "",
    })
    setModal({ kind: "area", record })
  }

  function openBlockModal(area: LocationArea, record?: LocationBlock) {
    setModalError("")
    setBlockDraft({
      blockCode: record?.blockCode ?? "",
      blockName: record?.blockName ?? "",
      blockType: record?.blockType ?? "HIGH_RISE_BUILDING",
    })
    setModal({ kind: "block", area, record })
  }

  function openFloorModal(
    area: LocationArea,
    block: LocationBlock,
    record?: LocationFloor,
  ) {
    setModalError("")
    setFloorDraft({
      floorCode: record?.floorCode ?? "",
      floorName: record?.floorName ?? "",
      description: record?.description ?? "",
    })
    setModal({ kind: "floor", area, block, record })
  }

  function openUnitModal(record?: LocationUnit) {
    setModalError("")
    if (record) {
      setUnitDraft({
        unitCode: record.unitCode,
        unitName: record.unitName,
        areaId: record.areaId,
        blockCode: record.blockCode,
        floorId: record.floorId,
        description: record.description,
      })
    } else {
      setUnitDraft({
        unitCode: "",
        unitName: "",
        areaId: selection.areaId ?? "",
        blockCode: selection.blockCode ?? "",
        floorId: selection.floorId ?? "",
        description: "",
      })
    }
    setModal({ kind: "unit", record })
  }

  function handleSync(node: LocationTreeNode, scope: "all" | "children") {
    setSyncMenuAreaId(null)
    try {
      const res = syncLocationFromComs(state, node, scope)
      onChange(res.state)
      notify(res.message)
    } catch (err) {
      notify(
        `Không thể đồng bộ: ${err instanceof Error ? err.message : "Vui lòng thử lại."}`,
      )
    }
  }

  function handleSubmitModal(e: React.FormEvent) {
    e.preventDefault()
    if (!modal) return
    setModalError("")
    try {
      if (modal.kind === "area") {
        const res = saveLocationArea(state, {
          id: modal.record?.id,
          ...areaDraft,
        })
        onChange(res.state)
        if (res.created) {
          setSelection({ areaId: res.record.areaId })
        }
        notify(
          res.created
            ? `Đã thêm khu vực ${res.record.areaName}.`
            : `Đã cập nhật khu vực ${res.record.areaName}.`,
        )
      } else if (modal.kind === "block") {
        const res = saveLocationBlock(state, {
          id: modal.record?.id,
          areaId: modal.area.areaId,
          ...blockDraft,
        })
        onChange(res.state)
        const areaKey = `area:${modal.area.areaId}`
        if (!expandedKeys.includes(areaKey)) {
          setExpandedKeys((prev) => [...prev, areaKey])
        }
        notify(
          res.created
            ? `Đã thêm tòa/phân khu ${res.record.blockName}.`
            : `Đã cập nhật tòa/phân khu ${res.record.blockName}.`,
        )
      } else if (modal.kind === "floor") {
        const res = saveLocationFloor(state, {
          id: modal.record?.id,
          areaId: modal.area.areaId,
          blockCode: modal.block.blockCode,
          ...floorDraft,
        })
        onChange(res.state)
        const blkKey = `block:${modal.area.areaId}:${modal.block.blockCode}`
        if (!expandedKeys.includes(blkKey)) {
          setExpandedKeys((prev) => [...prev, blkKey])
        }
        notify(
          res.created
            ? `Đã thêm tầng/đường ${res.record.floorName}.`
            : `Đã cập nhật tầng/đường ${res.record.floorName}.`,
        )
      } else {
        const res = saveLocationUnit(state, {
          id: modal.record?.id,
          ...unitDraft,
        })
        onChange(res.state)
        notify(
          res.created
            ? `Đã thêm căn hộ ${res.record.unitCode}.`
            : `Đã cập nhật căn hộ ${res.record.unitCode}.`,
        )
      }
      setModal(null)
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : "Dữ liệu không hợp lệ, vui lòng kiểm tra lại.",
      )
    }
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return
    try {
      if (deleteTarget.kind === "unit") {
        const next = deleteLocationUnit(state, deleteTarget.unit.id)
        onChange(next)
        notify(`Đã xoá căn hộ ${deleteTarget.unit.unitCode}.`)
      } else {
        const { node } = deleteTarget
        let next = state
        let toastMsg = ""
        if (node.level === "area") {
          next = deleteLocationArea(state, node.area.id)
          toastMsg = `Đã xoá khu vực ${node.area.areaName}.`
          if (selection.areaId === node.area.areaId) setSelection({})
        } else if (node.level === "block") {
          next = deleteLocationBlock(state, node.block.id)
          toastMsg = `Đã xoá tòa/phân khu ${node.block.blockName}.`
          if (
            selection.areaId === node.area.areaId &&
            selection.blockCode === node.block.blockCode
          ) {
            setSelection({ areaId: node.area.areaId })
          }
        } else {
          next = deleteLocationFloor(state, node.floor.id)
          toastMsg = `Đã xoá tầng/đường ${node.floor.floorName}.`
          if (selection.floorId === node.floor.floorId) {
            setSelection({
              areaId: node.area.areaId,
              blockCode: node.block.blockCode,
            })
          }
        }
        onChange(next)
        notify(toastMsg)
      }
    } catch (err) {
      notify(
        `Không thể xoá: ${err instanceof Error ? err.message : "Vui lòng kiểm tra lại."}`,
      )
    } finally {
      setDeleteTarget(null)
    }
  }

  async function handleExportUnits() {
    if (!filteredUnits.length || exporting) return
    setExporting(true)
    try {
      const XLSX = await import("xlsx")
      const rows = filteredUnits.map((unit, idx) => {
        const area = areaByAreaId(state, unit.areaId)
        const block = blockByKey(state, unit.areaId, unit.blockCode)
        const floor = floorByFloorId(state, unit.floorId)
        return {
          STT: idx + 1,
          "Mã căn hộ": unit.unitCode,
          "Tên căn hộ": unit.unitName,
          "Tên tầng/đường": floor?.floorName ?? "—",
          "Tòa/Phân khu": block?.blockName ?? unit.blockCode,
          "Mã tòa/phân khu": unit.blockCode,
          "Khu đô thị": area?.areaName ?? unit.areaId,
          "Hạ tầng": locationBlockTypeLabels[unit.blockType],
          Nguồn: locationDataSourceLabels[unit.dataSource],
          "Mô tả": unit.description || "",
        }
      })
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.json_to_sheet(rows)
      XLSX.utils.book_append_sheet(wb, ws, "DanhSachCanHo")
      const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14)
      XLSX.writeFile(wb, `Danh_sach_can_ho_${stamp}.xlsx`)
      notify("Đã tải xuống danh sách căn hộ theo điều kiện đang lọc.")
    } catch {
      notify("Không thể tải xuống danh sách căn hộ, vui lòng thử lại.")
    } finally {
      setExporting(false)
    }
  }

  function renderTreeNodeActions(node: LocationTreeNode) {
    const source =
      node.level === "area"
        ? node.area.dataSource
        : node.level === "block"
          ? node.block.dataSource
          : node.floor.dataSource
    const isComs = source === "COMS"
    const syncChildrenPlan = planLocationSync(node, "children")
    const syncAllPlan =
      node.level === "area" ? planLocationSync(node, "all") : undefined

    return (
      <div className="infra-tree-actions">
        {node.level !== "floor" && canEdit && (
          <Button
            variant="ghost"
            title={
              node.level === "area"
                ? "Thêm mới tòa/phân khu"
                : "Thêm mới tầng/đường"
            }
            aria-label={
              node.level === "area"
                ? `Thêm mới tòa/phân khu cho ${node.area.areaName}`
                : `Thêm mới tầng/đường cho ${node.block.blockName}`
            }
            onClick={(e) => {
              e.stopPropagation()
              if (node.level === "area") openBlockModal(node.area)
              else openFloorModal(node.area, node.block)
            }}
          >
            <Plus size={13} />
          </Button>
        )}

        {canEdit &&
          (node.level === "area" ? (
            <div
              className="infra-sync-wrap"
              ref={syncMenuAreaId === node.area.id ? syncMenuRef : undefined}
            >
              <Button
                variant="ghost"
                title={syncAllPlan?.reason || "Đồng bộ từ COMS"}
                aria-label={`Đồng bộ từ COMS cho ${node.area.areaName}`}
                disabled={!syncAllPlan?.canSync && !syncChildrenPlan.canSync}
                onClick={(e) => {
                  e.stopPropagation()
                  setSyncMenuAreaId((prev) =>
                    prev === node.area.id ? null : node.area.id,
                  )
                }}
              >
                <RefreshCw size={12} />
              </Button>
              {syncMenuAreaId === node.area.id && (
                <div className="infra-sync-menu" role="menu">
                  <Button
                    variant="ghost"
                    disabled={!syncAllPlan?.canSync}
                    title={syncAllPlan?.reason}
                    onClick={() => handleSync(node, "all")}
                  >
                    Đồng bộ tất cả
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={!syncChildrenPlan.canSync}
                    title={syncChildrenPlan.reason}
                    onClick={() => handleSync(node, "children")}
                  >
                    Đồng bộ tòa/phân khu
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <Button
              variant="ghost"
              disabled={!syncChildrenPlan.canSync}
              title={
                syncChildrenPlan.reason ||
                (node.level === "block"
                  ? "Đồng bộ tầng/đường"
                  : "Đồng bộ căn hộ")
              }
              aria-label={
                node.level === "block"
                  ? `Đồng bộ tầng/đường của ${node.block.blockName}`
                  : `Đồng bộ căn hộ của ${node.floor.floorName}`
              }
              onClick={(e) => {
                e.stopPropagation()
                handleSync(node, "children")
              }}
            >
              <RefreshCw size={12} />
            </Button>
          ))}

        {canEdit && (
          <Button
            variant="ghost"
            disabled={isComs}
            title={
              isComs
                ? "Dữ liệu đồng bộ từ COMS, không sửa tay"
                : node.level === "area"
                  ? "Chỉnh sửa khu vực"
                  : node.level === "block"
                    ? "Chỉnh sửa tòa/phân khu"
                    : "Chỉnh sửa tầng/đường"
            }
            aria-label={
              node.level === "area"
                ? `Chỉnh sửa khu vực ${node.area.areaName}`
                : node.level === "block"
                  ? `Chỉnh sửa tòa/phân khu ${node.block.blockName}`
                  : `Chỉnh sửa tầng/đường ${node.floor.floorName}`
            }
            onClick={(e) => {
              e.stopPropagation()
              if (node.level === "area") openAreaModal(node.area)
              else if (node.level === "block")
                openBlockModal(node.area, node.block)
              else openFloorModal(node.area, node.block, node.floor)
            }}
          >
            <Pencil size={12} />
          </Button>
        )}

        {canEdit && (
          <Button
            variant="ghost"
            disabled={isComs}
            title={
              isComs
                ? "Dữ liệu đồng bộ từ COMS, không xoá tay"
                : node.level === "area"
                  ? "Xoá khu vực"
                  : node.level === "block"
                    ? "Xoá tòa/phân khu"
                    : "Xoá tầng/đường"
            }
            aria-label={
              node.level === "area"
                ? `Xoá khu vực ${node.area.areaName}`
                : node.level === "block"
                  ? `Xoá tòa/phân khu ${node.block.blockName}`
                  : `Xoá tầng/đường ${node.floor.floorName}`
            }
            onClick={(e) => {
              e.stopPropagation()
              setDeleteTarget({ kind: "node", node })
            }}
          >
            <Trash2 size={12} />
          </Button>
        )}
      </div>
    )
  }

  function renderUnitCell(unit: LocationUnit, key: string): ReactNode {
    const area = areaByAreaId(state, unit.areaId)
    const block = blockByKey(state, unit.areaId, unit.blockCode)
    const floor = floorByFloorId(state, unit.floorId)
    const editable = canEdit && unit.dataSource === "SYSTEM"
    switch (key) {
      case "unitCode":
        return editable ? (
          <Button
            variant="link"
            className="infra-link-btn"
            onClick={() => openUnitModal(unit)}
          >
            {unit.unitCode}
          </Button>
        ) : (
          <span className="op-code">{unit.unitCode}</span>
        )
      case "floorName":
        return floor?.floorName ?? unit.floorId
      case "blockName":
        return block?.blockName ?? unit.blockCode
      case "blockCode":
        return unit.blockCode
      case "areaName":
        return area?.areaName ?? unit.areaId
      case "blockType":
        return locationBlockTypeLabels[unit.blockType] ?? unit.blockType
      case "dataSource":
        return (
          <Badge tone={unit.dataSource === "COMS" ? "blue" : "neutral"}>
            {locationDataSourceLabels[unit.dataSource]}
          </Badge>
        )
      case "description":
        return unit.description || "—"
      default:
        return "—"
    }
  }

  // Available blocks & floors for UnitModal
  const unitModalBlocks = useMemo(() => {
    if (modal?.kind !== "unit") return []
    const scopedAreaId = modal.record
      ? modal.record.areaId
      : selection.areaId
    return scopedAreaId
      ? state.blocks.filter((b) => b.areaId === scopedAreaId)
      : state.blocks
  }, [modal, selection.areaId, state.blocks])

  const unitModalFloors = useMemo(() => {
    if (modal?.kind !== "unit") return []
    return state.floors.filter(
      (f) =>
        (!unitDraft.areaId || f.areaId === unitDraft.areaId) &&
        (!unitDraft.blockCode || f.blockCode === unitDraft.blockCode),
    )
  }, [modal, state.floors, unitDraft.areaId, unitDraft.blockCode])

  const unitModalArea = areaByAreaId(state, unitDraft.areaId)

  return (
    <div className="infra-module">
      <div className="breadcrumbs">
        <span>Quản lý khu vực</span>
        <ChevronRight size={12} />
        <span className="current-crumb">Danh sách khu vực</span>
      </div>

      <div className="page-heading">
        <div>
          <Heading level={1}>Danh sách khu vực</Heading>
          <p className="page-description">
            Quản lý cây địa bàn Khu đô thị → Tòa/Phân khu → Tầng/Đường, đồng bộ
            dữ liệu từ COMS và danh sách căn hộ trực thuộc.
          </p>
        </div>
        <div className="op-heading-actions">
          <Button
            disabled={!filteredUnits.length || exporting}
            onClick={() => void handleExportUnits()}
          >
            {exporting ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <Download size={15} />
            )}
            Tải xuống
          </Button>
          {canEdit && (
            <Button variant="primary" onClick={() => openUnitModal()}>
              <Plus size={15} /> Thêm mới
            </Button>
          )}
        </div>
      </div>

      <div className="infra-location-layout">
        {/* Left Tree Panel */}
        <section
          className="infra-tree-panel"
          aria-labelledby="infra-location-tree-title"
        >
          <div className="infra-tree-header">
            <h2 id="infra-location-tree-title">Khu vực</h2>
            {canEdit && (
              <Button
                variant="ghost"
                title="Thêm mới khu vực"
                aria-label="Thêm mới khu vực"
                onClick={() => openAreaModal()}
              >
                <Plus size={15} />
              </Button>
            )}
          </div>
          <div className="infra-tree-body">
            {state.areas.length ? (
              <ul className="infra-tree-list">
                {state.areas.map((area) => {
                  const areaKey = `area:${area.areaId}`
                  const areaOpen = isExpanded(areaKey)
                  const areaNode: LocationTreeNode = { level: "area", area }
                  const areaBlocks = state.blocks.filter(
                    (b) => b.areaId === area.areaId,
                  )
                  return (
                    <li key={area.id}>
                      <div
                        className={`infra-tree-row ${isNodeSelected(areaNode) ? "is-selected" : ""}`}
                      >
                        <Button
                          variant="ghost"
                          className="infra-tree-toggle"
                          aria-label={
                            areaOpen
                              ? `Thu gọn ${area.areaName}`
                              : `Mở ${area.areaName}`
                          }
                          aria-expanded={areaOpen}
                          onClick={() => toggleExpand(areaKey)}
                        >
                          {areaOpen ? (
                            <ChevronDown size={13} />
                          ) : (
                            <ChevronRight size={13} />
                          )}
                        </Button>
                        <button
                          type="button"
                          className="infra-tree-select"
                          onClick={() => selectNode(areaNode)}
                        >
                          <span
                            className="infra-tree-name"
                            title={`${area.areaName} (${area.areaId})`}
                          >
                            {area.areaName}
                          </span>
                          <span
                            className={`infra-tree-source ${area.dataSource === "SYSTEM" ? "is-system" : ""}`}
                          >
                            {area.dataSource === "COMS" ? "COMS" : "HT"}
                          </span>
                        </button>
                        {renderTreeNodeActions(areaNode)}
                      </div>

                      {areaOpen && (
                        <ul className="infra-tree-children">
                          {areaBlocks.length ? (
                            areaBlocks.map((block) => {
                              const blkKey = `block:${area.areaId}:${block.blockCode}`
                              const blkOpen = isExpanded(blkKey)
                              const blockNode: LocationTreeNode = {
                                level: "block",
                                area,
                                block,
                              }
                              const blockFloors = state.floors.filter(
                                (f) =>
                                  f.areaId === area.areaId &&
                                  f.blockCode === block.blockCode,
                              )
                              return (
                                <li key={block.id}>
                                  <div
                                    className={`infra-tree-row ${isNodeSelected(blockNode) ? "is-selected" : ""}`}
                                  >
                                    <Button
                                      variant="ghost"
                                      className="infra-tree-toggle"
                                      aria-label={
                                        blkOpen
                                          ? `Thu gọn ${block.blockName}`
                                          : `Mở ${block.blockName}`
                                      }
                                      aria-expanded={blkOpen}
                                      onClick={() => toggleExpand(blkKey)}
                                    >
                                      {blkOpen ? (
                                        <ChevronDown size={13} />
                                      ) : (
                                        <ChevronRight size={13} />
                                      )}
                                    </Button>
                                    <button
                                      type="button"
                                      className="infra-tree-select"
                                      onClick={() => selectNode(blockNode)}
                                    >
                                      <span
                                        className="infra-tree-name"
                                        title={`${block.blockName} (${block.blockCode})`}
                                      >
                                        {block.blockName}
                                      </span>
                                    </button>
                                    {renderTreeNodeActions(blockNode)}
                                  </div>

                                  {blkOpen && (
                                    <ul className="infra-tree-children">
                                      {blockFloors.length ? (
                                        blockFloors.map((floor) => {
                                          const floorNode: LocationTreeNode = {
                                            level: "floor",
                                            area,
                                            block,
                                            floor,
                                          }
                                          return (
                                            <li key={floor.id}>
                                              <div
                                                className={`infra-tree-row ${isNodeSelected(floorNode) ? "is-selected" : ""}`}
                                              >
                                                <span className="infra-tree-spacer" />
                                                <button
                                                  type="button"
                                                  className="infra-tree-select"
                                                  onClick={() =>
                                                    selectNode(floorNode)
                                                  }
                                                >
                                                  <span
                                                    className="infra-tree-name"
                                                    title={floor.floorName}
                                                  >
                                                    {floor.floorName}
                                                  </span>
                                                </button>
                                                {renderTreeNodeActions(
                                                  floorNode,
                                                )}
                                              </div>
                                            </li>
                                          )
                                        })
                                      ) : (
                                        <li className="infra-tree-empty-child">
                                          Chưa có dữ liệu
                                        </li>
                                      )}
                                    </ul>
                                  )}
                                </li>
                              )
                            })
                          ) : (
                            <li className="infra-tree-empty-child">
                              Chưa có dữ liệu
                            </li>
                          )}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="parking-empty">Chưa có khu vực nào</div>
            )}
          </div>
        </section>

        {/* Right Units Workspace */}
        <div className="infra-location-right">
          <LookupFilterPanel
            label="Bộ lọc căn hộ"
            pending={JSON.stringify(draftFilters) !== JSON.stringify(filters)}
            onApply={() => {
              setFilters(draftFilters)
              setPage(1)
            }}
            onClear={() => {
              setDraftFilters(emptyUnitFilters)
              setFilters(emptyUnitFilters)
              setPage(1)
            }}
          >
            <div className="filter-grid infra-filter-grid-3">
              <Field label="Tìm kiếm">
                <Input
                  type="search"
                  placeholder="Tìm theo tên căn hộ, tầng, tòa"
                  maxLength={INFRA_FIELD_LIMITS.locationKeyword}
                  value={draftFilters.keyword}
                  onChange={(e) =>
                    setDraftFilters({
                      ...draftFilters,
                      keyword: e.target.value,
                    })
                  }
                />
              </Field>
              <Field label="Hạ tầng">
                <Select
                  value={draftFilters.blockType}
                  options={[
                    { value: "", label: "Tất cả" },
                    ...LOCATION_BLOCK_TYPES.map((bt) => ({
                      value: bt,
                      label: locationBlockTypeLabels[bt],
                    })),
                  ]}
                  onChange={(e) =>
                    setDraftFilters({
                      ...draftFilters,
                      blockType: e.target.value,
                    })
                  }
                />
              </Field>
              <Field label="Nguồn">
                <Select
                  value={draftFilters.dataSource}
                  options={[
                    { value: "", label: "Tất cả" },
                    ...LOCATION_DATA_SOURCES.map((ds) => ({
                      value: ds,
                      label: locationDataSourceLabels[ds],
                    })),
                  ]}
                  onChange={(e) =>
                    setDraftFilters({
                      ...draftFilters,
                      dataSource: e.target.value,
                    })
                  }
                />
              </Field>
            </div>
          </LookupFilterPanel>

          {activeChips.length > 0 && (
            <div className="applied-filters">
              <span>Đang lọc:</span>
              {activeChips.map((chip) => (
                <span className="filter-chip" key={chip.key}>
                  {chip.label}
                  <Button
                    variant="ghost"
                    aria-label={`Bỏ lọc ${chip.label}`}
                    onClick={() => removeChip(chip.key)}
                  >
                    <X size={12} />
                  </Button>
                </span>
              ))}
              <Button variant="link" onClick={clearAllFilters}>
                Xóa tất cả
              </Button>
            </div>
          )}

          <section className="panel">
            <div className="op-table-toolbar">
              <div className="lookup-result-summary">
                <strong>{fmt(filteredUnits.length)}</strong>
                <span className="muted">
                  căn hộ{" "}
                  {activeChips.length > 0
                    ? "phù hợp bộ lọc"
                    : "trong danh mục khu vực"}
                </span>
              </div>
              <Button onClick={() => setShowColumns(true)}>
                <SlidersHorizontal size={14} /> Tùy chỉnh cột
              </Button>
            </div>

            <div className="table-scroll">
              <table className="data-table op-table parking-table">
                <thead>
                  <tr>
                    {shownColumns.map((key) => (
                      <th key={key}>{unitColumns[key]}</th>
                    ))}
                    <th className="parking-number">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((unit) => {
                    const locked = unit.dataSource !== "SYSTEM"
                    return (
                      <tr key={unit.id}>
                        {shownColumns.map((key) => (
                          <td
                            key={key}
                            className={
                              key === "description" ? "sm-cell-wrap" : undefined
                            }
                          >
                            {renderUnitCell(unit, key)}
                          </td>
                        ))}
                        <td>
                          <div className="op-row-actions">
                            {canEdit && (
                              <>
                                <Button
                                  variant="ghost"
                                  disabled={locked}
                                  title={
                                    locked
                                      ? "Dữ liệu đồng bộ từ COMS, không sửa tay"
                                      : "Chỉnh sửa căn hộ"
                                  }
                                  aria-label={`Chỉnh sửa căn hộ ${unit.unitCode}`}
                                  onClick={() => openUnitModal(unit)}
                                >
                                  <Pencil size={14} />
                                </Button>
                                <Button
                                  variant="ghost"
                                  disabled={locked}
                                  title={
                                    locked
                                      ? "Dữ liệu đồng bộ từ COMS, không xoá tay"
                                      : "Xoá căn hộ"
                                  }
                                  aria-label={`Xoá căn hộ ${unit.unitCode}`}
                                  onClick={() =>
                                    setDeleteTarget({ kind: "unit", unit })
                                  }
                                >
                                  <Trash2 size={14} />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {!pageRows.length && (
                    <tr>
                      <td colSpan={shownColumns.length + 1}>
                        <div className="parking-empty">
                          <span>
                            {activeChips.length
                              ? "Không tìm thấy căn hộ phù hợp"
                              : "Chưa có căn hộ nào"}
                          </span>
                          {activeChips.length > 0 && (
                            <Button onClick={clearAllFilters}>
                              Xóa bộ lọc
                            </Button>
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
                {filteredUnits.length
                  ? `${(safePage - 1) * pageSize + 1}–${Math.min(safePage * pageSize, filteredUnits.length)} trên ${fmt(filteredUnits.length)} căn hộ`
                  : "0 căn hộ"}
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
        </div>
      </div>

      {/* Column Settings Drawer */}
      {showColumns && (
        <ColumnSettingsDrawer
          columns={unitColumns}
          selected={shownColumns}
          defaults={defaultUnitColumns}
          required="unitCode"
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

      {/* CRUD Modals */}
      {modal && (
        <Overlay
          title={
            modal.kind === "area"
              ? modal.record
                ? "Chi tiết khu vực"
                : "Thêm mới khu vực"
              : modal.kind === "block"
                ? modal.record
                  ? "Chi tiết tòa/phân khu"
                  : "Thêm mới tòa/phân khu"
                : modal.kind === "floor"
                  ? modal.record
                    ? "Chi tiết tầng/đường"
                    : "Thêm mới tầng/đường"
                  : modal.record
                    ? "Chi tiết căn hộ"
                    : "Thêm mới căn hộ"
          }
          onClose={() => setModal(null)}
          footer={
            <>
              <Button onClick={() => setModal(null)}>Hủy</Button>
              <Button variant="primary" type="submit" form="infra-loc-modal">
                {modal.record ? "Lưu" : "Thêm mới"}
              </Button>
            </>
          }
        >
          <Form id="infra-loc-modal" onSubmit={handleSubmitModal}>
            <div className="infra-modal-fields">
              {modalError && <div className="sm-error">{modalError}</div>}

              {modal.kind === "area" && (
                <>
                  <div className="infra-switch-field">
                    <span className="field-label">Dữ liệu từ COMS</span>
                    <div className="infra-switch-row">
                      <Label
                        className={`switch-label ${Boolean(modal.record) || !isAdmin ? "is-disabled" : ""}`}
                      >
                        <input
                          type="checkbox"
                          disabled={Boolean(modal.record) || !isAdmin}
                          checked={areaDraft.fromComs}
                          onChange={(e) => {
                            setModalError("")
                            setAreaDraft({
                              ...areaDraft,
                              fromComs: e.target.checked,
                            })
                          }}
                        />
                        <span className="switch-track" />
                        <span>
                          {areaDraft.fromComs
                            ? "Lấy khu đô thị từ hệ thống COMS"
                            : "Tạo thủ công trên hệ thống"}
                        </span>
                      </Label>
                    </div>
                  </div>
                  <div className="infra-modal-grid">
                    <Field
                      label="Mã khu đô thị"
                      required={areaDraft.fromComs}
                    >
                      <Input
                        value={areaDraft.areaId}
                        disabled={!areaDraft.fromComs}
                        maxLength={INFRA_FIELD_LIMITS.code}
                        placeholder="VD: KDT01"
                        onChange={(e) =>
                          setAreaDraft({ ...areaDraft, areaId: e.target.value })
                        }
                      />
                    </Field>
                    <Field
                      label="Mã Ban quản lý"
                      required={areaDraft.fromComs}
                    >
                      <Input
                        value={areaDraft.plantId}
                        disabled={!areaDraft.fromComs}
                        maxLength={INFRA_FIELD_LIMITS.code}
                        placeholder="VD: 1000"
                        onChange={(e) =>
                          setAreaDraft({
                            ...areaDraft,
                            plantId: e.target.value,
                          })
                        }
                      />
                    </Field>
                  </div>
                  <Field
                    label="Tên khu đô thị"
                    required={!areaDraft.fromComs}
                    hint={
                      areaDraft.fromComs
                        ? "Tên khu đô thị được tự động lấy theo dữ liệu COMS."
                        : undefined
                    }
                  >
                    <Input
                      value={areaDraft.areaName}
                      disabled={areaDraft.fromComs}
                      maxLength={INFRA_FIELD_LIMITS.name}
                      placeholder="VD: Khu đô thị A"
                      onChange={(e) =>
                        setAreaDraft({ ...areaDraft, areaName: e.target.value })
                      }
                    />
                  </Field>
                </>
              )}

              {modal.kind === "block" && (
                <>
                  <div className="infra-modal-grid">
                    <Field label="Mã khu đô thị">
                      <Input value={modal.area.areaId} disabled />
                    </Field>
                    <Field label="Mã Ban quản lý">
                      <Input value={modal.area.plantId || "—"} disabled />
                    </Field>
                  </div>
                  <div className="infra-modal-grid">
                    <Field label="Mã tòa/phân khu" required>
                      <Input
                        value={blockDraft.blockCode}
                        maxLength={INFRA_FIELD_LIMITS.code}
                        placeholder="VD: T01"
                        onChange={(e) =>
                          setBlockDraft({
                            ...blockDraft,
                            blockCode: e.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field label="Hạ tầng" required>
                      <Select
                        value={blockDraft.blockType}
                        options={LOCATION_BLOCK_TYPES.map((bt) => ({
                          value: bt,
                          label: locationBlockTypeLabels[bt],
                        }))}
                        onChange={(e) =>
                          setBlockDraft({
                            ...blockDraft,
                            blockType: e.target.value as LocationBlockType,
                          })
                        }
                      />
                    </Field>
                  </div>
                  <Field label="Tên tòa/phân khu" required>
                    <Input
                      value={blockDraft.blockName}
                      maxLength={INFRA_FIELD_LIMITS.name}
                      placeholder="VD: Tòa T01"
                      onChange={(e) =>
                        setBlockDraft({
                          ...blockDraft,
                          blockName: e.target.value,
                        })
                      }
                    />
                  </Field>
                </>
              )}

              {modal.kind === "floor" && (
                <>
                  <div className="infra-modal-grid">
                    <Field label="Mã khu đô thị">
                      <Input value={modal.area.areaId} disabled />
                    </Field>
                    <Field label="Tòa/Phân khu">
                      <Input
                        value={`${modal.block.blockName} (${modal.block.blockCode})`}
                        disabled
                      />
                    </Field>
                  </div>
                  <div className="infra-modal-grid">
                    <Field label="Mã tầng/đường">
                      <Input
                        value={floorDraft.floorCode}
                        maxLength={INFRA_FIELD_LIMITS.code}
                        placeholder="VD: 12"
                        onChange={(e) =>
                          setFloorDraft({
                            ...floorDraft,
                            floorCode: e.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field label="Tên tầng/đường" required>
                      <Input
                        value={floorDraft.floorName}
                        maxLength={INFRA_FIELD_LIMITS.name}
                        placeholder="VD: Tầng 12"
                        onChange={(e) =>
                          setFloorDraft({
                            ...floorDraft,
                            floorName: e.target.value,
                          })
                        }
                      />
                    </Field>
                  </div>
                  <Field label="Mô tả">
                    <Textarea
                      value={floorDraft.description}
                      maxLength={INFRA_FIELD_LIMITS.description}
                      placeholder="Thông tin thêm"
                      onChange={(e) =>
                        setFloorDraft({
                          ...floorDraft,
                          description: e.target.value,
                        })
                      }
                    />
                  </Field>
                </>
              )}

              {modal.kind === "unit" && (
                <>
                  <div className="infra-modal-grid">
                    <Field label="Mã căn hộ" required>
                      <Input
                        value={unitDraft.unitCode}
                        maxLength={INFRA_FIELD_LIMITS.code}
                        placeholder="VD: T01-1205"
                        onChange={(e) =>
                          setUnitDraft({
                            ...unitDraft,
                            unitCode: e.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field label="Tên căn hộ" required>
                      <Input
                        value={unitDraft.unitName}
                        maxLength={INFRA_FIELD_LIMITS.name}
                        placeholder="VD: Căn 1205"
                        onChange={(e) =>
                          setUnitDraft({
                            ...unitDraft,
                            unitName: e.target.value,
                          })
                        }
                      />
                    </Field>
                  </div>
                  <div className="infra-modal-grid">
                    <Field label="Tòa/Phân khu" required>
                      <Select
                        value={
                          unitDraft.areaId && unitDraft.blockCode
                            ? `${unitDraft.areaId}::${unitDraft.blockCode}`
                            : ""
                        }
                        disabled={
                          Boolean(modal.record) || Boolean(selection.blockCode)
                        }
                        options={[
                          { value: "", label: "Chọn tòa/phân khu" },
                          ...unitModalBlocks.map((b) => ({
                            value: `${b.areaId}::${b.blockCode}`,
                            label: `${b.blockName} (${b.blockCode})`,
                          })),
                        ]}
                        onChange={(e) => {
                          const raw = e.target.value
                          if (!raw) {
                            setUnitDraft({
                              ...unitDraft,
                              areaId: selection.areaId ?? "",
                              blockCode: "",
                              floorId: "",
                            })
                            return
                          }
                          const [areaId, blockCode] = raw.split("::")
                          setUnitDraft({
                            ...unitDraft,
                            areaId,
                            blockCode,
                            floorId: "",
                          })
                        }}
                      />
                    </Field>
                    <Field label="Tầng/Đường" required>
                      <Select
                        value={unitDraft.floorId}
                        disabled={
                          Boolean(modal.record) ||
                          Boolean(selection.floorId) ||
                          !unitDraft.blockCode
                        }
                        options={[
                          {
                            value: "",
                            label: unitDraft.blockCode
                              ? "Chọn tầng/đường"
                              : "Chọn tòa/phân khu trước",
                          },
                          ...unitModalFloors.map((f) => ({
                            value: f.floorId,
                            label: f.floorName,
                          })),
                        ]}
                        onChange={(e) =>
                          setUnitDraft({
                            ...unitDraft,
                            floorId: e.target.value,
                          })
                        }
                      />
                    </Field>
                  </div>
                  <div className="infra-modal-grid">
                    <Field label="Khu đô thị">
                      <Input value={unitModalArea?.areaName ?? "—"} disabled />
                    </Field>
                    <Field label="Mã Ban quản lý">
                      <Input value={unitModalArea?.plantId || "—"} disabled />
                    </Field>
                  </div>
                  <Field label="Mô tả">
                    <Textarea
                      value={unitDraft.description}
                      maxLength={INFRA_FIELD_LIMITS.description}
                      placeholder="Thông tin thêm"
                      onChange={(e) =>
                        setUnitDraft({
                          ...unitDraft,
                          description: e.target.value,
                        })
                      }
                    />
                  </Field>
                </>
              )}
            </div>
          </Form>
        </Overlay>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Overlay
          title={
            deleteTarget.kind === "unit"
              ? "Xoá thông tin căn hộ?"
              : deleteTarget.node.level === "area"
                ? "Xoá khu vực?"
                : deleteTarget.node.level === "block"
                  ? "Xoá tòa/phân khu?"
                  : "Xoá tầng/đường?"
          }
          onClose={() => setDeleteTarget(null)}
          footer={
            <>
              <Button onClick={() => setDeleteTarget(null)}>Hủy</Button>
              <Button variant="primary" onClick={handleConfirmDelete}>
                Xoá
              </Button>
            </>
          }
        >
          <p className="muted">
            {deleteTarget.kind === "unit"
              ? `Căn hộ "${deleteTarget.unit.unitCode}" sẽ bị xoá và không thể khôi phục lại được.`
              : deleteTarget.node.level === "area"
                ? `Khu vực "${deleteTarget.node.area.areaName}" sẽ bị xoá và không thể khôi phục lại được.`
                : deleteTarget.node.level === "block"
                  ? `Tòa/Phân khu "${deleteTarget.node.block.blockName}" sẽ bị xoá và không thể khôi phục lại được.`
                  : `Tầng/Đường "${deleteTarget.node.floor.floorName}" sẽ bị xoá và không thể khôi phục lại được.`}
          </p>
        </Overlay>
      )}
    </div>
  )
}
