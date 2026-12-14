import { useEffect, useMemo, useState } from "react"
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  ImageOff,
  Info,
  LogIn,
  LogOut,
  MapPin,
  Search,
  SlidersHorizontal,
  Wallet,
  X,
} from "lucide-react"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import {
  VPActiveFilters,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
} from "./FilterUI"
import { estates, fmt } from "./data"
import type { InfraState, ParkingLotRecord } from "./infra-model"
import { normalizeSearch } from "./infra-model"
import type { OperationState } from "./operations-model"
import type { ParkingAccess } from "./parking-model"
import { directoryOf } from "./subscription-model"
import { Badge, Button, Field, Heading, Input, Overlay, Select } from "./ui"
import "./vehicle-history.css"
import {
  buildVehicleHistoryFilterChips,
  buildVehicleHistoryPaymentItems,
  DEFAULT_VISIBLE_VEHICLE_HISTORY_COLUMNS,
  emptyVehicleHistoryFilters,
  filterVehicleHistories,
  formatHistoryDateTime,
  formatParkDuration,
  formatVehicleLpn,
  formatVnd,
  formatYesNo,
  manualVoucherDisplayValue,
  permittedHistoryLots,
  readVehicleHistoryParams,
  reservationDisplayValue,
  seedVehicleHistories,
  sortVehicleHistories,
  toVehicleHistoryParamPatch,
  validateVehicleHistoryDraft,
  VEHICLE_HISTORY_COLUMNS,
  VEHICLE_HISTORY_CURRENCY_COLUMNS,
  VEHICLE_HISTORY_OPEN_MODE_VALUES,
  VEHICLE_HISTORY_STATE_VALUES,
  VEHICLE_HISTORY_TIME_BY_VALUES,
  VEHICLE_HISTORY_VEHICLE_TYPES,
  vehicleHistoryOpenModeLabels,
  vehicleHistoryPaymentTypeLabels,
  vehicleHistoryServiceCategoryLabels,
  vehicleHistoryStateBadgeTone,
  vehicleHistoryStateLabels,
  vehicleHistoryTimeByLabels,
  vehicleHistoryVehicleTypeLabels,
} from "./vehicle-history-model"
import type {
  VehicleHistoryBooleanFilter,
  VehicleHistoryColumnKey,
  VehicleHistoryFilterDraft,
  VehicleHistoryOpenMode,
  VehicleHistoryRecord,
  VehicleHistorySortableField,
  VehicleHistoryState,
  VehicleHistoryTimeBy,
  VehicleHistoryVehicleType,
} from "./vehicle-history-model"

const COLUMNS_STORAGE_KEY = "vparking:vehicle-histories:columns:v1"

const BOOLEAN_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "true", label: "Có" },
  { value: "false", label: "Không" },
]

function buildLotShortName(lot: ParkingLotRecord): string {
  return `${lot.name} - ${lot.code}`
}

function buildLotFullLabel(lot: ParkingLotRecord): string {
  const estateName =
    estates.find((estate) => estate.id === lot.estateId)?.name ?? lot.estateId
  return `${lot.name} - ${lot.code} · ${estateName}`
}

function renderCellValue(
  row: VehicleHistoryRecord,
  key: VehicleHistoryColumnKey,
  onOpenDetail: (id: string) => void,
) {
  switch (key) {
    case "cardNumber":
      return row.cardNumber ? (
        <Button
          variant="link"
          className="vh-link-btn"
          onClick={() => onOpenDetail(row.id)}
        >
          {row.cardNumber}
        </Button>
      ) : (
        "—"
      )
    case "lpn":
      return formatVehicleLpn(row.lpn, row.vehicleType) || "—"
    case "vehicleType":
      return row.vehicleType
        ? vehicleHistoryVehicleTypeLabels[row.vehicleType]
        : "—"
    case "service":
      return row.serviceName || "—"
    case "serviceCategory":
      return row.serviceCategory
        ? vehicleHistoryServiceCategoryLabels[row.serviceCategory]
        : "—"
    case "credentialRule":
      return row.credentialRuleName || "—"
    case "customerCode":
      return row.checkinCustomerCode || "—"
    case "laneIn":
      return row.laneInName || "—"
    case "laneOut":
      return row.laneOutName || "—"
    case "checkInAt":
      return formatHistoryDateTime(row.checkInAt)
    case "checkOutAt":
      return formatHistoryDateTime(row.checkOutAt)
    case "parkDuration":
      return formatParkDuration(row.parkDurationMs) || "—"
    case "lpnCameraIn":
      return row.lpnCameraIn || "—"
    case "lpnCameraOut":
      return row.lpnCameraOut || "—"
    case "openModeIn":
      return row.openModeIn
        ? vehicleHistoryOpenModeLabels[row.openModeIn]
        : "—"
    case "openModeOut":
      return row.openModeOut
        ? vehicleHistoryOpenModeLabels[row.openModeOut]
        : "—"
    case "paymentType":
      return row.paymentType
        ? vehicleHistoryPaymentTypeLabels[row.paymentType]
        : "—"
    case "parkingFee":
      return formatVnd(row.parkingFee) || "—"
    case "promotionVinfast":
      return formatVnd(row.promotionVinfastAmount) || "—"
    case "promotion":
      return formatVnd(row.promotionAmount) || "—"
    case "reservationAmount":
      return formatVnd(reservationDisplayValue(row)) || "—"
    case "manualVoucher":
      return (
        formatVnd(manualVoucherDisplayValue(row, row.manualVoucherApplied)) ||
        "—"
      )
    case "manualVoucherAmount":
      return (
        formatVnd(manualVoucherDisplayValue(row, row.manualVoucherAmount)) ||
        "—"
      )
    case "lostCardFee":
      return formatVnd(row.lostCardFee) || "—"
    case "amountDue":
      return formatVnd(row.amountDue) || "—"
    case "bankTransfer":
      return formatVnd(row.bankTransfer) || "—"
    case "wallet":
      return formatVnd(row.walletAmount) || "—"
    case "cash":
      return formatVnd(row.cashAmount) || "—"
    case "blacklisted":
      return formatYesNo(row.isBlacklisted) || "—"
    case "state":
      return row.state ? (
        <Badge tone={vehicleHistoryStateBadgeTone[row.state]}>
          {vehicleHistoryStateLabels[row.state]}
        </Badge>
      ) : (
        "—"
      )
    case "description":
      return row.description || "—"
  }
}

export default function VehicleHistory({
  access,
  infraState,
  operations,
  params,
  update,
}: {
  access: ParkingAccess
  infraState: InfraState
  operations: OperationState
  params: URLSearchParams
  update: (patch: Record<string, string | null>) => void
}) {
  const parsed = useMemo(() => readVehicleHistoryParams(params), [params])
  const allHistories = useMemo(
    () => seedVehicleHistories(infraState, operations),
    [infraState, operations],
  )
  const services = useMemo(() => directoryOf(operations).services, [operations])

  const permittedLots = useMemo(
    () => permittedHistoryLots(infraState, access),
    [infraState, access],
  )
  const permittedEstates = useMemo(() => {
    const allowedIds = new Set(permittedLots.map((lot) => lot.estateId))
    return estates.filter((estate) => allowedIds.has(estate.id))
  }, [permittedLots])

  const urlLotId = parsed.filters.parkingLotId
  const activeLot = useMemo(() => {
    if (urlLotId) {
      const matched = permittedLots.find((lot) => lot.id === urlLotId)
      if (matched) return matched
    }
    return permittedLots.find((lot) => lot.id === "A:0") ?? permittedLots[0]
  }, [permittedLots, urlLotId])
  const activeLotId = activeLot?.id ?? ""

  useEffect(() => {
    if (activeLotId && urlLotId !== activeLotId) {
      update({ parkingLotId: activeLotId, page: null })
    }
  }, [activeLotId, urlLotId])

  const effectiveFilters = useMemo(
    () => ({ ...parsed.filters, parkingLotId: activeLotId }),
    [parsed.filters, activeLotId],
  )

  const [filterOpen, setFilterOpen] = useState(false)
  const [draft, setDraft] = useState<VehicleHistoryFilterDraft>(() => ({
    ...effectiveFilters,
    companyId: activeLot?.estateId ?? permittedEstates[0]?.id ?? "",
  }))
  const [serviceMenuOpen, setServiceMenuOpen] = useState(false)
  const [serviceSearch, setServiceSearch] = useState("")

  const [showColumns, setShowColumns] = useState(false)
  const [shownColumns, setShownColumns] = useState<VehicleHistoryColumnKey[]>(
    () => {
      const saved = readColumnSelection(COLUMNS_STORAGE_KEY)
      const valid = saved?.filter(
        (key): key is VehicleHistoryColumnKey => key in VEHICLE_HISTORY_COLUMNS,
      )
      return valid?.length
        ? ([...new Set(["cardNumber", ...valid])] as VehicleHistoryColumnKey[])
        : DEFAULT_VISIBLE_VEHICLE_HISTORY_COLUMNS
    },
  )

  const [zoomImage, setZoomImage] = useState<{
    src: string
    alt: string
  } | null>(null)

  const isCompanyLocked = permittedEstates.length === 1
  const isLotLocked = permittedLots.length === 1

  const openFilterSheet = () => {
    const currentLot =
      permittedLots.find((lot) => lot.id === activeLotId) ?? activeLot
    setDraft({
      ...effectiveFilters,
      companyId: currentLot?.estateId ?? permittedEstates[0]?.id ?? "",
      parkingLotId: currentLot?.id ?? "",
    })
    setServiceSearch("")
    setServiceMenuOpen(false)
    setFilterOpen(true)
  }

  const handleFilterOpenChange = (next: boolean) => {
    if (next) openFilterSheet()
    else {
      setServiceMenuOpen(false)
      setFilterOpen(false)
    }
  }

  const draftErrors = useMemo(() => validateVehicleHistoryDraft(draft), [draft])
  const hasDraftErrors = Boolean(
    draftErrors.companyId || draftErrors.parkingLotId || draftErrors.toDate,
  )

  const draftLots = useMemo(
    () =>
      draft.companyId
        ? permittedLots.filter((lot) => lot.estateId === draft.companyId)
        : [],
    [permittedLots, draft.companyId],
  )

  const draftInLanes = useMemo(
    () =>
      draft.parkingLotId
        ? infraState.lanes.filter(
            (lane) =>
              lane.parkingLotId === draft.parkingLotId &&
              (lane.direction === "IN" || lane.direction === "IN_OUT"),
          )
        : [],
    [infraState.lanes, draft.parkingLotId],
  )

  const draftOutLanes = useMemo(
    () =>
      draft.parkingLotId
        ? infraState.lanes.filter(
            (lane) =>
              lane.parkingLotId === draft.parkingLotId &&
              (lane.direction === "OUT" || lane.direction === "IN_OUT"),
          )
        : [],
    [infraState.lanes, draft.parkingLotId],
  )

  const draftServices = useMemo(() => {
    if (!draft.parkingLotId) return []
    const q = normalizeSearch(serviceSearch)
    return services.filter(
      (svc) =>
        svc.parkIds.includes(draft.parkingLotId) &&
        (!q || normalizeSearch(svc.name).includes(q)),
    )
  }, [services, draft.parkingLotId, serviceSearch])

  const resetFilterDraft = () => {
    const lockedCompany = isCompanyLocked
      ? permittedEstates[0]?.id ?? ""
      : activeLot?.estateId ?? draft.companyId
    const lockedLot = isLotLocked
      ? permittedLots[0]?.id ?? ""
      : activeLotId || draft.parkingLotId
    setDraft({
      ...emptyVehicleHistoryFilters(lockedLot),
      keyword: effectiveFilters.keyword,
      companyId: lockedCompany,
    })
    setServiceSearch("")
    setServiceMenuOpen(false)
  }

  const applyFilterDraft = () => {
    if (hasDraftErrors) return
    const { companyId: _companyId, ...nextFilters } = draft
    update({
      ...toVehicleHistoryParamPatch({
        ...nextFilters,
        keyword: effectiveFilters.keyword,
      }),
      page: null,
    })
  }

  const laneInLabel = useMemo(
    () =>
      infraState.lanes.find((lane) => lane.id === effectiveFilters.laneInId)
        ?.name,
    [infraState.lanes, effectiveFilters.laneInId],
  )
  const laneOutLabel = useMemo(
    () =>
      infraState.lanes.find((lane) => lane.id === effectiveFilters.laneOutId)
        ?.name,
    [infraState.lanes, effectiveFilters.laneOutId],
  )
  const serviceLabel = useMemo(
    () => services.find((svc) => svc.id === effectiveFilters.serviceId)?.name,
    [services, effectiveFilters.serviceId],
  )

  const filterChips = useMemo(
    () =>
      buildVehicleHistoryFilterChips(effectiveFilters, {
        laneIn: laneInLabel,
        laneOut: laneOutLabel,
        service: serviceLabel,
      }),
    [effectiveFilters, laneInLabel, laneOutLabel, serviceLabel],
  )

  const filteredRows = useMemo(
    () => filterVehicleHistories(allHistories, effectiveFilters),
    [allHistories, effectiveFilters],
  )
  const sortedRows = useMemo(
    () => sortVehicleHistories(filteredRows, parsed.sort),
    [filteredRows, parsed.sort],
  )

  const pageSize = parsed.pageSize
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize))
  const safePage = Math.min(parsed.page, totalPages)
  const pageRows = sortedRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )
  const isFiltered =
    effectiveFilters.keyword.trim() !== "" || filterChips.length > 0

  const toggleSort = (field: VehicleHistorySortableField) => {
    const nextDir =
      parsed.sort.field === field && parsed.sort.dir === "desc" ? "asc" : "desc"
    update({ sort: `${field},${nextDir}`, page: null })
  }

  const renderSortIcon = (field: VehicleHistorySortableField) => {
    if (parsed.sort.field !== field) return <ArrowUpDown size={13} />
    return parsed.sort.dir === "asc" ? (
      <ArrowUp size={13} />
    ) : (
      <ArrowDown size={13} />
    )
  }

  const openDetail = (id: string) => {
    update({ historyId: id })
  }

  const goBackToList = () => {
    update({ historyId: null })
  }

  const clearAllFilters = () => {
    update({
      ...toVehicleHistoryParamPatch(emptyVehicleHistoryFilters(activeLotId)),
      page: null,
    })
  }

  // ── Detail View ──
  if (parsed.historyId) {
    const record = allHistories.find(
      (row) => row.id === parsed.historyId && row.parkingLotId === activeLotId,
    )

    const renderDirectionSection = (direction: "IN" | "OUT") => {
      const isIn = direction === "IN"
      const title = isIn ? "Chiều vào" : "Chiều ra"
      const Icon = isIn ? LogIn : LogOut
      const lane = isIn ? record?.laneInName : record?.laneOutName
      const time = isIn ? record?.checkInAt : record?.checkOutAt
      const lpnCamera = isIn ? record?.lpnCameraIn : record?.lpnCameraOut
      const openMode = isIn ? record?.openModeIn : record?.openModeOut
      const imageSrc = isIn ? record?.checkInImageId : record?.checkOutImageId
      const imageAlt = isIn ? "Ảnh làn chiều vào" : "Ảnh làn chiều ra"

      return (
        <section className="vh-section is-stacked" key={direction}>
          <div className="vh-section-header">
            <span className="vh-section-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <Heading level={2}>{title}</Heading>
          </div>
          <div className="vh-section-body">
            <dl className="vh-info-grid">
              <div className="vh-info-item">
                <dt>Làn</dt>
                <dd>{lane || "—"}</dd>
              </div>
              <div className="vh-info-item">
                <dt>Thời gian</dt>
                <dd>{formatHistoryDateTime(time)}</dd>
              </div>
              <div className="vh-info-item">
                <dt>Biển số nhận diện</dt>
                <dd>{lpnCamera || "—"}</dd>
              </div>
              <div className="vh-info-item">
                <dt>Chế độ mở</dt>
                <dd>
                  {openMode ? vehicleHistoryOpenModeLabels[openMode] : "—"}
                </dd>
              </div>
            </dl>
            <div className="vh-lane-image-block">
              <span className="vh-lane-image-label">Ảnh làn</span>
              {imageSrc ? (
                <button
                  type="button"
                  className="vh-lane-image-btn"
                  aria-label={`Phóng to ${imageAlt}`}
                  onClick={() => setZoomImage({ src: imageSrc, alt: imageAlt })}
                >
                  <img src={imageSrc} alt={imageAlt} />
                </button>
              ) : (
                <div className="vh-lane-image-empty">
                  <ImageOff size={22} aria-hidden="true" />
                  <span>Không có ảnh</span>
                </div>
              )}
            </div>
          </div>
        </section>
      )
    }

    return (
      <div className="vh-module">
        <div className="breadcrumbs">
          <span>Báo cáo</span>
          <ChevronRight size={12} />
          <Button
            variant="link"
            className="vh-breadcrumbs-link"
            onClick={goBackToList}
          >
            Lịch sử vào ra
          </Button>
          <ChevronRight size={12} />
          <span className="current-crumb">Chi tiết lượt vào ra</span>
        </div>

        <div className="page-heading">
          <div className="vh-heading-row">
            <Button
              variant="ghost"
              className="vh-back-btn"
              aria-label="Quay lại"
              onClick={goBackToList}
            >
              <ArrowLeft size={16} />
              Quay lại
            </Button>
            <Heading level={1}>Chi tiết lượt vào ra</Heading>
          </div>
        </div>

        {!record ? (
          <section className="panel">
            <div className="parking-empty">
              <p>
                Không tìm thấy lượt vào ra (hoặc lượt không thuộc bãi xe đã chọn)
              </p>
              <Button onClick={goBackToList}>Quay lại</Button>
            </div>
          </section>
        ) : (
          <div className="vh-detail-stack">
            <section className="vh-section">
              <div className="vh-section-header">
                <span className="vh-section-icon" aria-hidden="true">
                  <Info size={18} />
                </span>
                <Heading level={2}>Thông tin chung</Heading>
              </div>
              <div className="vh-section-body">
                <dl className="vh-info-grid">
                  {[
                    { key: "cardNumber", label: "Mã thẻ", value: record.cardNumber || "—" },
                    {
                      key: "lpn",
                      label: "Biển số",
                      value: formatVehicleLpn(record.lpn, record.vehicleType) || "—",
                    },
                    {
                      key: "vehicleType",
                      label: "Loại xe",
                      value: record.vehicleType
                        ? vehicleHistoryVehicleTypeLabels[record.vehicleType]
                        : "—",
                    },
                    { key: "service", label: "Dịch vụ", value: record.serviceName || "—" },
                    {
                      key: "serviceCategory",
                      label: "Kiểu dịch vụ",
                      value: record.serviceCategory
                        ? vehicleHistoryServiceCategoryLabels[record.serviceCategory]
                        : "—",
                    },
                    {
                      key: "credentialRule",
                      label: "Chế độ kiểm soát",
                      value: record.credentialRuleName || "—",
                    },
                    {
                      key: "customerCode",
                      label: "Mã khách hàng vào",
                      value: record.checkinCustomerCode || "—",
                    },
                    {
                      key: "parkingLot",
                      label: "Bãi xe",
                      value: record.parkingLotName || "—",
                    },
                    {
                      key: "state",
                      label: "Trạng thái",
                      value: record.state ? (
                        <Badge tone={vehicleHistoryStateBadgeTone[record.state]}>
                          {vehicleHistoryStateLabels[record.state]}
                        </Badge>
                      ) : (
                        "—"
                      ),
                    },
                    {
                      key: "parkDuration",
                      label: "Thời gian gửi",
                      value: formatParkDuration(record.parkDurationMs) || "—",
                    },
                    {
                      key: "blacklisted",
                      label: "Danh sách đen",
                      value: formatYesNo(record.isBlacklisted) || "—",
                    },
                    {
                      key: "description",
                      label: "Ghi chú",
                      value: record.description || "—",
                    },
                  ].map((item) => (
                    <div className="vh-info-item" key={item.key}>
                      <dt>{item.label}</dt>
                      <dd>{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>

            <div className="vh-directions-grid">
              {renderDirectionSection("IN")}
              {renderDirectionSection("OUT")}
            </div>

            <section className="vh-section">
              <div className="vh-section-header">
                <span className="vh-section-icon" aria-hidden="true">
                  <Wallet size={18} />
                </span>
                <Heading level={2}>Thanh toán</Heading>
              </div>
              <div className="vh-section-body">
                <dl className="vh-info-grid">
                  {buildVehicleHistoryPaymentItems(record).map((item) => (
                    <div className="vh-info-item" key={item.key}>
                      <dt>{item.label}</dt>
                      <dd>{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          </div>
        )}

        {zoomImage ? (
          <Overlay
            wide
            title={zoomImage.alt}
            onClose={() => setZoomImage(null)}
            footer={<Button onClick={() => setZoomImage(null)}>Đóng</Button>}
          >
            <div className="vh-lightbox-wrap">
              <img
                className="vh-lightbox-img"
                src={zoomImage.src}
                alt={zoomImage.alt}
              />
            </div>
          </Overlay>
        ) : null}

        <footer className="page-footer">
          <span>VParking CMS · Lịch sử vào ra</span>
          <span>Dữ liệu minh họa · GMT+7</span>
        </footer>
      </div>
    )
  }

  // ── List View ──
  const lotShortName = activeLot ? buildLotShortName(activeLot) : undefined
  const lotFullLabel = activeLot ? buildLotFullLabel(activeLot) : undefined
  const lanePlaceholder = draft.parkingLotId ? "Tất cả" : "Chọn bãi xe trước"
  const isDraftParkedOnly = draft.parkedOnly === "true"
  const selectedService = services.find((svc) => svc.id === draft.serviceId)

  return (
    <div className="vh-module">
      <div className="breadcrumbs">
        <span>Báo cáo</span>
        <ChevronRight size={12} />
        <span className="current-crumb">Lịch sử vào ra</span>
      </div>

      <div className="page-heading">
        <div>
          <div className="heading-line">
            <Heading level={1}>Lịch sử vào ra</Heading>
          </div>
        </div>
        <div
          className="vh-unavailable-wrap"
          tabIndex={0}
          aria-label="Chưa khả dụng — máy chủ bãi chưa có API xuất lịch sử vào ra"
        >
          <Button disabled>
            <Download size={15} />
            Tải xuống
          </Button>
          <span className="vh-unavailable-tip" role="tooltip">
            Chưa khả dụng — máy chủ bãi chưa có API xuất lịch sử vào ra
          </span>
        </div>
      </div>

      <VPToolbar
        left={
          <VPSearchInput
            value={effectiveFilters.keyword}
            placeholder="Tìm biển số, mã thẻ, mã khách hàng"
            ariaLabel="Tìm kiếm lịch sử vào ra"
            onSearch={(keyword) =>
              update({ keyword: keyword || null, page: null })
            }
          />
        }
        right={
          <>
            {lotShortName ? (
              <Button
                className="vh-lot-chip"
                title={lotFullLabel}
                aria-label={`Bãi đang xem: ${lotFullLabel} — bấm để đổi bãi`}
                onClick={openFilterSheet}
              >
                <MapPin size={15} />
                <span className="vh-lot-chip-text">{lotShortName}</span>
              </Button>
            ) : null}
            <Button onClick={() => setShowColumns(true)}>
              <SlidersHorizontal size={15} />
              Tùy chỉnh cột
            </Button>
            <VPFilterSheet
              open={filterOpen}
              onOpenChange={handleFilterOpenChange}
              activeCount={filterChips.length}
              disabled={hasDraftErrors}
              onReset={resetFilterDraft}
              onApply={applyFilterDraft}
            >
              <Field
                label="Công ty"
                required
                error={draftErrors.companyId}
              >
                <Select
                  aria-label="Công ty"
                  disabled={isCompanyLocked}
                  value={draft.companyId}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      companyId: e.target.value,
                      parkingLotId: "",
                      laneInId: "",
                      laneOutId: "",
                      serviceId: "",
                    }))
                  }
                  options={[
                    { value: "", label: "Chọn công ty" },
                    ...permittedEstates.map((estate) => ({
                      value: estate.id,
                      label: estate.name,
                    })),
                  ]}
                />
              </Field>

              <Field
                label="Bãi xe"
                required
                error={draftErrors.parkingLotId}
              >
                <Select
                  aria-label="Bãi xe"
                  disabled={isLotLocked || !draft.companyId}
                  value={draft.parkingLotId}
                  onChange={(e) => {
                    const nextLotId = e.target.value
                    const matched = permittedLots.find(
                      (lot) => lot.id === nextLotId,
                    )
                    setDraft((old) => ({
                      ...old,
                      companyId: matched?.estateId ?? old.companyId,
                      parkingLotId: nextLotId,
                      laneInId: "",
                      laneOutId: "",
                      serviceId: "",
                    }))
                  }}
                  options={[
                    {
                      value: "",
                      label: draft.companyId
                        ? "Chọn bãi xe"
                        : "Chọn công ty trước",
                    },
                    ...draftLots.map((lot) => ({
                      value: lot.id,
                      label: buildLotShortName(lot),
                    })),
                  ]}
                />
              </Field>

              <Field label="Làn vào">
                <Select
                  aria-label="Làn vào"
                  disabled={!draft.parkingLotId}
                  value={draft.laneInId}
                  onChange={(e) =>
                    setDraft((old) => ({ ...old, laneInId: e.target.value }))
                  }
                  options={[
                    { value: "", label: lanePlaceholder },
                    ...draftInLanes.map((lane) => ({
                      value: lane.id,
                      label: lane.name,
                    })),
                  ]}
                />
              </Field>

              <Field label="Làn ra">
                <Select
                  aria-label="Làn ra"
                  disabled={!draft.parkingLotId}
                  value={draft.laneOutId}
                  onChange={(e) =>
                    setDraft((old) => ({ ...old, laneOutId: e.target.value }))
                  }
                  options={[
                    { value: "", label: lanePlaceholder },
                    ...draftOutLanes.map((lane) => ({
                      value: lane.id,
                      label: lane.name,
                    })),
                  ]}
                />
              </Field>

              <Field label="Lọc thời gian theo">
                <Select
                  aria-label="Lọc thời gian theo"
                  disabled={isDraftParkedOnly}
                  value={draft.timeBy || "IN"}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      timeBy: e.target.value as "" | VehicleHistoryTimeBy,
                    }))
                  }
                  options={VEHICLE_HISTORY_TIME_BY_VALUES.map((value) => ({
                    value,
                    label: vehicleHistoryTimeByLabels[value],
                  }))}
                />
              </Field>

              <fieldset className="vh-period-fieldset">
                <legend>Khoảng thời gian</legend>
                <Field label="Từ">
                  <Input
                    type="datetime-local"
                    aria-label="Từ"
                    placeholder="1 tháng gần nhất"
                    disabled={isDraftParkedOnly}
                    value={draft.fromDate}
                    onChange={(e) =>
                      setDraft((old) => ({ ...old, fromDate: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Đến" error={draftErrors.toDate}>
                  <Input
                    type="datetime-local"
                    aria-label="Đến"
                    placeholder="Hiện tại"
                    min={draft.fromDate || undefined}
                    disabled={isDraftParkedOnly}
                    value={draft.toDate}
                    onChange={(e) =>
                      setDraft((old) => ({ ...old, toDate: e.target.value }))
                    }
                  />
                </Field>
              </fieldset>

              <Field label="Chỉ xe đang trong bãi (bỏ qua khoảng thời gian)">
                <Select
                  aria-label="Chỉ xe đang trong bãi (bỏ qua khoảng thời gian)"
                  value={draft.parkedOnly}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      parkedOnly: e.target.value as VehicleHistoryBooleanFilter,
                    }))
                  }
                  options={BOOLEAN_OPTIONS}
                />
              </Field>

              <Field label="Trạng thái">
                <Select
                  aria-label="Trạng thái"
                  value={draft.state}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      state: e.target.value as "" | VehicleHistoryState,
                    }))
                  }
                  options={[
                    { value: "", label: "Tất cả" },
                    ...VEHICLE_HISTORY_STATE_VALUES.map((value) => ({
                      value,
                      label: vehicleHistoryStateLabels[value],
                    })),
                  ]}
                />
              </Field>

              <Field label="Loại xe">
                <Select
                  aria-label="Loại xe"
                  value={draft.vehicleType}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      vehicleType: e.target.value as
                        | ""
                        | VehicleHistoryVehicleType,
                    }))
                  }
                  options={[
                    { value: "", label: "Tất cả" },
                    ...VEHICLE_HISTORY_VEHICLE_TYPES.map((value) => ({
                      value,
                      label: vehicleHistoryVehicleTypeLabels[value],
                    })),
                  ]}
                />
              </Field>

              <Field label="Chế độ mở chiều vào">
                <Select
                  aria-label="Chế độ mở chiều vào"
                  value={draft.openModeIn}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      openModeIn: e.target.value as "" | VehicleHistoryOpenMode,
                    }))
                  }
                  options={[
                    { value: "", label: "Tất cả" },
                    ...VEHICLE_HISTORY_OPEN_MODE_VALUES.map((value) => ({
                      value,
                      label: vehicleHistoryOpenModeLabels[value],
                    })),
                  ]}
                />
              </Field>

              <Field label="Chế độ mở chiều ra">
                <Select
                  aria-label="Chế độ mở chiều ra"
                  value={draft.openModeOut}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      openModeOut: e.target.value as
                        | ""
                        | VehicleHistoryOpenMode,
                    }))
                  }
                  options={[
                    { value: "", label: "Tất cả" },
                    ...VEHICLE_HISTORY_OPEN_MODE_VALUES.map((value) => ({
                      value,
                      label: vehicleHistoryOpenModeLabels[value],
                    })),
                  ]}
                />
              </Field>

              <div className="vh-service-combobox">
                <span className="field-label">Dịch vụ</span>
                <button
                  type="button"
                  className="vh-service-trigger"
                  disabled={!draft.parkingLotId}
                  aria-expanded={serviceMenuOpen}
                  onClick={() => setServiceMenuOpen((open) => !open)}
                >
                  <span
                    className={`vh-service-trigger-label ${selectedService ? "" : "is-placeholder"}`}
                  >
                    {selectedService ? selectedService.name : "Tất cả"}
                  </span>
                  <span className="vh-service-trigger-icons">
                    {draft.serviceId ? (
                      <span
                        role="button"
                        tabIndex={0}
                        className="vh-service-clear"
                        aria-label="Bỏ chọn dịch vụ"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDraft((old) => ({ ...old, serviceId: "" }))
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault()
                            e.stopPropagation()
                            setDraft((old) => ({ ...old, serviceId: "" }))
                          }
                        }}
                      >
                        <X size={13} />
                      </span>
                    ) : null}
                    <ChevronDown size={14} />
                  </span>
                </button>
                {serviceMenuOpen && draft.parkingLotId ? (
                  <div className="vh-service-popover">
                    <div className="vh-service-search-row">
                      <Search
                        size={14}
                        className="vh-service-search-icon"
                        aria-hidden="true"
                      />
                      <Input
                        aria-label="Tìm theo tên dịch vụ"
                        placeholder="Tìm theo tên dịch vụ"
                        value={serviceSearch}
                        onChange={(e) => setServiceSearch(e.target.value)}
                      />
                    </div>
                    <div className="vh-service-list" role="listbox">
                      {draftServices.length ? (
                        draftServices.map((svc) => {
                          const selected = svc.id === draft.serviceId
                          return (
                            <button
                              key={svc.id}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              className={`vh-service-option ${selected ? "is-selected" : ""}`}
                              onClick={() => {
                                setDraft((old) => ({
                                  ...old,
                                  serviceId: svc.id,
                                }))
                                setServiceMenuOpen(false)
                              }}
                            >
                              <span>{svc.name}</span>
                              {selected ? <Check size={14} /> : null}
                            </button>
                          )
                        })
                      ) : (
                        <div className="vh-service-empty">
                          Không có dịch vụ phù hợp
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              <Field label="Danh sách đen">
                <Select
                  aria-label="Danh sách đen"
                  value={draft.isBlacklisted}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      isBlacklisted: e.target.value as VehicleHistoryBooleanFilter,
                    }))
                  }
                  options={BOOLEAN_OPTIONS}
                />
              </Field>
            </VPFilterSheet>
          </>
        }
      />

      <VPActiveFilters
        keyword={effectiveFilters.keyword}
        chips={filterChips}
        onEditFilters={openFilterSheet}
        onRemove={(key) => {
          if (key === "period") {
            update({ fromDate: null, toDate: null, page: null })
          } else {
            update({ [key]: null, page: null })
          }
        }}
        onClearAll={clearAllFilters}
      />

      {!activeLotId ? (
        <div className="vh-select-lot-empty">
          <h3>Chưa có bãi xe để hiển thị</h3>
          <p>
            Tài khoản chưa có bãi mặc định hay bãi nào được phân quyền — chọn 1
            bãi xe trong Bộ lọc.
          </p>
          <Button onClick={openFilterSheet}>Chọn bãi xe</Button>
        </div>
      ) : (
        <section className="panel">
          {pageRows.length ? (
            <div className="table-scroll">
              <table className="data-table vh-table">
                <thead>
                  <tr>
                    <th className="index-column">STT</th>
                    {shownColumns.map((key) => {
                      const sortable =
                        key === "checkInAt" || key === "checkOutAt"
                      const isCurrency =
                        VEHICLE_HISTORY_CURRENCY_COLUMNS.has(key)
                      return (
                        <th
                          key={key}
                          className={isCurrency ? "vh-cell-num" : undefined}
                        >
                          {sortable ? (
                            <Button
                              variant="ghost"
                              className="vh-sort-btn"
                              onClick={() => toggleSort(key)}
                            >
                              {VEHICLE_HISTORY_COLUMNS[key]}
                              {renderSortIcon(key)}
                            </Button>
                          ) : (
                            VEHICLE_HISTORY_COLUMNS[key]
                          )}
                        </th>
                      )
                    })}
                    <th aria-label="Thao tác" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row, index) => (
                    <tr key={row.id}>
                      <td className="muted">
                        {(safePage - 1) * pageSize + index + 1}
                      </td>
                      {shownColumns.map((key) => {
                        const isCurrency =
                          VEHICLE_HISTORY_CURRENCY_COLUMNS.has(key)
                        const isTruncated =
                          key === "service" ||
                          key === "credentialRule" ||
                          key === "laneIn" ||
                          key === "laneOut" ||
                          key === "description"
                        const isNowrap =
                          key === "checkInAt" ||
                          key === "checkOutAt" ||
                          key === "lpn" ||
                          key === "parkDuration"
                        return (
                          <td
                            key={key}
                            className={
                              isCurrency
                                ? "vh-cell-num"
                                : isTruncated
                                  ? "vh-cell-truncate"
                                  : isNowrap
                                    ? "vh-cell-nowrap"
                                    : undefined
                            }
                            title={
                              isTruncated
                                ? String(
                                    renderCellValue(row, key, openDetail) || "",
                                  )
                                : undefined
                            }
                          >
                            {renderCellValue(row, key, openDetail)}
                          </td>
                        )
                      })}
                      <td>
                        <div className="op-row-actions">
                          <Button
                            variant="ghost"
                            title="Xem lượt vào ra"
                            aria-label="Xem lượt vào ra"
                            onClick={() => openDetail(row.id)}
                          >
                            <Eye size={14} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="parking-empty">
              <p>
                {isFiltered
                  ? "Không tìm thấy lượt vào ra phù hợp"
                  : "Chưa có lượt vào ra nào"}
              </p>
              {isFiltered ? (
                <Button onClick={clearAllFilters}>Xóa bộ lọc</Button>
              ) : null}
            </div>
          )}

          <div className="pagination">
            <span className="muted">
              {sortedRows.length
                ? `${fmt((safePage - 1) * pageSize + 1)}–${fmt(
                    Math.min(safePage * pageSize, sortedRows.length),
                  )} trên ${fmt(sortedRows.length)}`
                : "0 kết quả"}
            </span>
            <div className="pagination-controls">
              <Button
                variant="ghost"
                disabled={safePage === 1}
                aria-label="Trang đầu"
                onClick={() => update({ page: "1" })}
              >
                <ChevronsLeft size={15} />
              </Button>
              <Button
                variant="ghost"
                disabled={safePage === 1}
                aria-label="Trang trước"
                onClick={() => update({ page: String(safePage - 1) })}
              >
                <ChevronLeft size={15} />
              </Button>
              {Array.from({ length: Math.min(totalPages, 4) }, (_, i) => i + 1).map(
                (p) => (
                  <Button
                    key={p}
                    variant="ghost"
                    className={safePage === p ? "page-selected" : ""}
                    onClick={() => update({ page: String(p) })}
                  >
                    {p}
                  </Button>
                ),
              )}
              {totalPages > 4 ? (
                <>
                  <span>…</span>
                  <Button
                    variant="ghost"
                    className={safePage > 4 ? "page-selected" : ""}
                    onClick={() => update({ page: String(totalPages) })}
                  >
                    {safePage > 4 ? safePage : totalPages}
                  </Button>
                </>
              ) : null}
              <Button
                variant="ghost"
                disabled={safePage >= totalPages}
                aria-label="Trang sau"
                onClick={() => update({ page: String(safePage + 1) })}
              >
                <ChevronRight size={15} />
              </Button>
              <Button
                variant="ghost"
                disabled={safePage >= totalPages}
                aria-label="Trang cuối"
                onClick={() => update({ page: String(totalPages) })}
              >
                <ChevronsRight size={15} />
              </Button>
              <Select
                aria-label="Số dòng mỗi trang"
                value={pageSize}
                onChange={(e) =>
                  update({ pageSize: e.target.value, page: "1" })
                }
                options={[10, 20, 50, 100].map((n) => ({
                  value: String(n),
                  label: `${n} / trang`,
                }))}
              />
            </div>
          </div>
        </section>
      )}

      {showColumns ? (
        <ColumnSettingsDrawer
          columns={VEHICLE_HISTORY_COLUMNS}
          selected={shownColumns}
          defaults={DEFAULT_VISIBLE_VEHICLE_HISTORY_COLUMNS}
          required="cardNumber"
          onClose={() => setShowColumns(false)}
          onSave={(next) => {
            const valid = next.filter(
              (key): key is VehicleHistoryColumnKey =>
                key in VEHICLE_HISTORY_COLUMNS,
            )
            const cleaned = [
              ...new Set(["cardNumber", ...valid]),
            ] as VehicleHistoryColumnKey[]
            setShownColumns(cleaned)
            try {
              localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify(cleaned))
            } catch {
              /* Ignore storage restrictions. */
            }
            setShowColumns(false)
          }}
        />
      ) : null}

      <footer className="page-footer">
        <span>VParking CMS · Lịch sử vào ra</span>
        <span>Dữ liệu minh họa · GMT+7</span>
      </footer>
    </div>
  )
}
