import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, Ban, Copy, Eye, PauseCircle, Pencil, PlayCircle, Search, SlidersHorizontal, Trash2 } from "lucide-react"
import { Badge, Button } from "./ui"
import ColumnSettingsDrawer, { readColumnSelection } from "./ColumnSettingsDrawer"
import { date, estates, fmt, today } from "./data"
import type { Card } from "./data"

export interface SubscriptionRowPaymentInfo {
  status: "Đã thu" | "Chưa thu" | "Miễn phí" | "Không áp dụng" | "Ngoài kỳ hiệu lực"
  amount: number
  vatRate: number
  method?: string
  paidAt?: string
  reference?: string
  note?: string
  ruleCode?: string
}
import type { OperationState } from "./operations-model"
import { lookupCardStatus } from "./report-model"
import {
  customerSubscriptionGroup, managementParks, profileUsesCard, subscriberCards, subscriberEnergies, subscriberRequiresCard,
  subscriptionCardState, subscriptionGroupWarnings, subscriptionIdentificationMissing, subscriptionPlateControlConflict,
} from "./subscription-model"
import type { ManagementScreen, SubscriptionDirectory, SubscriptionState } from "./subscription-model"
import { energyOptions, isExtraVehicleKind, vehicleVariantLabel } from "./vehicle-energy"

const auditColumns = { createdBy: "Người tạo", createdAt: "Ngày tạo", updatedBy: "Người cập nhật", updatedAt: "Cập nhật cuối" }
const columns: Record<ManagementScreen, Record<string, string>> = {
  subscriptions: {
    id: "Mã thuê bao", plate: "Biển số", estate: "Công ty PnL", vehicle: "Loại phương tiện",
    validity: "Thời gian hiệu lực", owner: "Chủ thuê bao", members: "Thành viên", card: "Mã thẻ",
    parks: "Bãi xe", services: "Dịch vụ", status: "Trạng thái thuê bao", payment: "Thu phí tháng", source: "Nguồn",
    vehicleDescription: "Mô tả xe", createdAt: "Ngày tạo", updatedAt: "Cập nhật cuối", note: "Mô tả",
    type: "Loại thuê bao", warnings: "Cảnh báo",
    customerId: "Mã khách hàng", phone: "Số điện thoại", group: "Nhóm thuê bao",
    lotStatus: "Trạng thái áp dụng bãi", from: "Hiệu lực từ", expiry: "Hiệu lực đến",
    cardStatus: "Trạng thái thẻ", issuance: "Tình trạng cấp thẻ",
    createdBy: "Người tạo", updatedBy: "Người cập nhật",
  },
  customers: {
    id: "Mã khách hàng",
    name: "Tên khách hàng",
    phone: "Số điện thoại",
    group: "Nhóm thuê bao",
    contract: "Số hợp đồng",
    contractEnd: "Hợp đồng đến",
    identity: "CCCD",
    address: "Địa chỉ",
    block: "Tòa",
    apartment: "Căn hộ",
    estate: "Công ty PnL",
    face: "Số khuôn mặt",
    status: "Trạng thái",
    source: "Nguồn",
    linked: "Số thuê bao",
    email: "Email",
    note: "Mô tả",
    createdAt: "Ngày tạo",
    updatedAt: "Cập nhật cuối",
  },
  vehicles: {
    plate: "Biển số xe", rfid: "Mã thẻ RFID", estate: "Công ty PnL", brand: "Hãng xe", vehicle: "Loại phương tiện",
    color: "Màu xe", voucher: "Voucher", createdAt: "Ngày tạo", updatedAt: "Cập nhật cuối", note: "Mô tả",
    linked: "Số thuê bao", id: "Mã xe", createdBy: "Người tạo", updatedBy: "Người cập nhật",
  },
  services: {
    id: "Mã dịch vụ", name: "Tên dịch vụ", estate: "Công ty PnL", parks: "Bãi xe áp dụng", vehicle: "Loại phương tiện",
    category: "Kiểu dịch vụ", control: "Chế độ kiểm soát", status: "Trạng thái", linked: "Số thuê bao",
    voucher: "Áp dụng voucher", note: "Ghi chú", ...auditColumns,
  },
}
const defaults: Record<ManagementScreen, string[]> = {
  subscriptions: [
    "id", "plate", "estate", "vehicle", "validity", "owner", "members", "card",
    "parks", "services", "status", "payment", "source", "vehicleDescription",
    "createdAt", "updatedAt", "note", "type", "warnings",
  ],
  customers: ["id", "name", "phone", "group", "estate", "block", "apartment", "face", "status", "source", "linked"],
  vehicles: [
    "plate", "rfid", "estate", "brand", "vehicle", "color", "voucher",
    "createdAt", "updatedAt", "note", "linked",
  ],
  services: ["id", "name", "estate", "parks", "vehicle", "category", "control", "status", "linked"],
}
const stateTone = (value: string) => value === "Đang hoạt động" ? "green" : value === "Đã hủy" ? "red" : value === "Hết hạn" ? "amber" : "neutral"
const variantLabel = (vehicle: string, energy?: string) => isExtraVehicleKind(vehicle) ? vehicle : !energy || energy === "Chưa xác định" ? `${vehicle} (chưa phân loại)` : vehicleVariantLabel(vehicle, energy)
const estateName = (id: string) => estates.find(e => e.id === id)?.short || "—"
const timestamp = (value?: string) => value ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—"
const values = (items: ReactNode[]) => items.length ? <div className="sm-cell-values">{items.map((item, i) => <div key={i}>{item}</div>)}</div> : "—"

export default function ManagementListTable({
  screen, state, directory, ids, heading, showIndexColumn, startIndex = 0, sortableColumns, sortKey, sortDir, onSort,
  canEdit = true, billingMonth, paymentInfoById, onTogglePayment,
  onDetail, onEdit, onIssue, onState, onDelete, onCopyService, onRelated, onCard,
}: {
  screen: ManagementScreen
  state: OperationState
  directory: SubscriptionDirectory
  ids: string[]
  heading?: ReactNode
  showIndexColumn?: boolean
  startIndex?: number
  sortableColumns?: readonly string[]
  sortKey?: string
  sortDir?: "asc" | "desc"
  onSort?: (key: string) => void
  canEdit?: boolean
  billingMonth?: string
  paymentInfoById?: ReadonlyMap<string, SubscriptionRowPaymentInfo>
  onTogglePayment?: (id: string) => void
  onDetail: (id: string) => void
  onEdit: (id: string) => void
  onIssue: (id: string) => void
  onState?: (id: string, presetStatus?: SubscriptionState) => void
  onDelete?: (id: string) => void
  onCopyService: (id: string) => void
  onRelated: (kind: "customer" | "vehicle" | "service", id: string) => void
  onCard: (card: Card, subscriberId: string) => void
}) {
  const requiredColumns = screen === "vehicles" ? ["plate"] : screen === "customers" ? ["id", "name"] : ["id"]
  const storageKey = `vparking:management-columns:${screen === "vehicles" || screen === "customers" || screen === "subscriptions" ? "v3" : "v1"}:${screen}:Admin Local`
  const [shown, setShown] = useState(() => {
    let saved = readColumnSelection(storageKey)
    if (!saved && screen === "customers") {
      const legacy =
        readColumnSelection("vparking:management-columns:v2:customers:Admin Local") ??
        readColumnSelection("vparking:management-columns:v1:customers:Admin Local")
      if (legacy) {
        saved = legacy.filter((key) => key !== "unit" && key !== "createdBy" && key !== "updatedBy")
        if (!saved.includes("group")) saved.splice(Math.max(1, saved.indexOf("phone") + 1), 0, "group")
      }
    }
    if (!saved && screen === "subscriptions") {
      const legacy = readColumnSelection("vparking:management-columns:v2:subscriptions:Admin Local")
      if (legacy) {
        saved = [...legacy]
        if (!saved.includes("payment")) {
          const statusIdx = saved.indexOf("status")
          saved.splice(statusIdx >= 0 ? statusIdx + 1 : saved.length, 0, "payment")
        }
      }
    }
    const valid = saved?.filter(key => Object.keys(columns[screen]).includes(key))
    if (!valid) return defaults[screen]
    const missingRequired = requiredColumns.filter(col => !valid.includes(col))
    return [...new Set([...missingRequired, ...valid])]
  })
  const [showColumns, setShowColumns] = useState(false)
  const customers = useMemo(() => new Map(directory.customers.map(row => [row.id, row])), [directory])
  const vehicles = useMemo(() => new Map(directory.vehicles.map(row => [row.id, row])), [directory])
  const services = useMemo(() => new Map(directory.services.map(row => [row.id, row])), [directory])
  const profiles = useMemo(() => new Map(directory.profiles.map(row => [row.id, row])), [directory])
  const subscriptions = useMemo(() => new Map(state.subscriptions.map(row => [row.id, row])), [state.subscriptions])
  const cards = useMemo(() => subscriberCards(state), [state.cards, state.subscriptions])
  const relatedCount = (kind: "customer" | "vehicle" | "service", id: string) => directory.profiles.filter(profile =>
    kind === "customer" ? profile.customerId === id || profile.members.includes(id)
      : kind === "vehicle" ? profile.vehicleIds.includes(id) : profile.lots.some(lot => lot.serviceId === id)).length
  const link = (id: string, label = id) => <Button variant="link" onClick={() => onDetail(id)}>{label}</Button>
  const linked = (kind: "customer" | "vehicle" | "service", id: string) => <Button variant="link" onClick={() => onRelated(kind, id)}>{relatedCount(kind, id)}</Button>
  const activeBadge = (active: boolean) => <Badge tone={active ? "green" : "neutral"}>{active ? "Đang hoạt động" : "Ngừng hoạt động"}</Badge>

  function list(id: string, items: ReactNode[], noun: string) {
    return values([...items.slice(0, 2), ...(items.length > 2 ? [<Button variant="link" onClick={() => onDetail(id)}>+{items.length - 2} {noun} khác</Button>] : [])])
  }

  function rowCells(id: string): Record<string, ReactNode> {
    if (screen === "subscriptions") {
      const sub = subscriptions.get(id)!, profile = profiles.get(id)!, owner = customers.get(profile.customerId), card = cards.get(id)
      const validity =
        !sub.effectiveFrom && !sub.expiry
          ? "Không giới hạn"
          : `${sub.effectiveFrom ? date(sub.effectiveFrom) : "…"} – ${sub.expiry ? date(sub.expiry) : "Không giới hạn"}`
      const paymentInfo = paymentInfoById?.get(id)
      const paymentCell: ReactNode = !paymentInfo
        ? "—"
        : paymentInfo.status === "Đã thu"
          ? <div className="sm-payment-cell">
              <Badge tone="green">Đã thu</Badge>
              <small>{fmt(paymentInfo.amount)} ₫{paymentInfo.method ? ` · ${paymentInfo.method}` : ""}</small>
            </div>
          : paymentInfo.status === "Chưa thu"
            ? <div className="sm-payment-cell">
                <Badge tone="amber">Chưa thu</Badge>
                <small>{fmt(paymentInfo.amount)} ₫</small>
              </div>
            : paymentInfo.status === "Miễn phí"
              ? <div className="sm-payment-cell">
                  <Badge tone="neutral">Miễn phí</Badge>
                  <small>0 ₫</small>
                </div>
              : <span className="muted">{paymentInfo.status}</span>
      const data: Record<string, ReactNode> = {
        id: link(id), type: sub.type, owner: owner?.name, customerId: profile.customerId, phone: owner?.phone,
        group: sub.group,
        members: list(id, profile.members.map(memberId => customers.get(memberId)?.name || memberId), "thành viên"),
        vehicle: profile.anyPlate ? `${profile.vehicle} · mọi xe (VIP)` : values(subscriberEnergies(directory, profile).map(energy => variantLabel(profile.vehicle, energy))),
        plate: profile.anyPlate ? "Không giới hạn biển số" : profile.noPlate ? "Xe không có biển số" : list(id,profile.vehicleIds.map(vehicleId => vehicles.get(vehicleId)?.plate || "—"),"biển số"),
        estate: estateName(profile.estate),
        parks: list(id,profile.lots.map(lot => {
          const parkName = managementParks.find(park => park.id === lot.parkId)?.park || "—"
          return lot.active ? parkName : `${parkName} (Tạm ngừng)`
        }),"bãi"),
        services: list(id,profile.lots.map(lot => services.get(lot.serviceId)?.name || "—"),"dịch vụ"),
        lotStatus: values(profile.lots.map(lot => lot.active ? "Đang áp dụng" : "Tạm ngừng")),
        validity,
        from: date(sub.effectiveFrom), expiry: sub.expiry ? date(sub.expiry) : "Không giới hạn",
        status: <Badge tone={stateTone(profile.status)}>{profile.status}</Badge>,
        payment: paymentCell,
        source: profile.source || "Hệ thống",
        vehicleDescription: profile.vehicleDescription || "—",
        card: card ? <Button variant="link" onClick={() => onCard(card, id)}>{card.id}</Button> : "Chưa cấp thẻ",
        cardStatus: card ? <Badge tone={stateTone(lookupCardStatus(card, today))}>{lookupCardStatus(card, today)}</Badge> : "—",
        issuance: subscriptionCardState(sub, card, subscriberRequiresCard(directory, profile)),
        warnings: values([
          ...subscriptionGroupWarnings(state, id).map(warning=><Badge tone="amber">{warning}</Badge>),
          ...(subscriptionIdentificationMissing(state, id) ? [<Badge tone="amber">Thiếu nhận diện</Badge>] : []),
          ...(subscriptionPlateControlConflict(state, id) ? [<Badge tone="amber">Gói chưa phù hợp</Badge>] : []),
        ]), note: profile.note,
        createdBy: profile.createdBy, createdAt: timestamp(profile.createdAt),
        updatedBy: profile.updatedBy, updatedAt: timestamp(profile.updatedAt),
      }
      return data
    }
    const row = screen === "customers" ? customers.get(id)! : screen === "vehicles" ? vehicles.get(id)! : services.get(id)!
    const common: Record<string, ReactNode> = {
      id: link(id), status: activeBadge(row.active), note: row.note,
      createdAt: timestamp(row.createdAt), updatedAt: timestamp(row.updatedAt), createdBy: row.createdBy, updatedBy: row.updatedBy,
    }
    if (screen === "customers") {
      const customer = customers.get(id)!
      const data: Record<string, ReactNode> = {
        name: link(id, customer.name),
        phone: customer.phone,
        group: customerSubscriptionGroup(customer),
        contract: customer.group === "Gian hàng" ? customer.contract || "—" : "—",
        contractEnd: customer.group === "Gian hàng" && customer.contractEnd ? date(customer.contractEnd) : "—",
        estate: estateName(customer.estate),
        block: customer.block,
        apartment: customer.apartment,
        linked: linked("customer", id),
        face: String(customer.faces?.length ?? 0),
        source: customer.source,
        email: customer.email,
        identity: customer.identity,
        address: customer.address,
      }
      return {...common,...data}
    }
    if (screen === "vehicles") {
      const vehicle = vehicles.get(id)!
      const data: Record<string, ReactNode> = {
        plate: link(id, vehicle.plate), estate: estateName(vehicle.estate), vehicle: variantLabel(vehicle.vehicle, vehicle.energy),
        rfid: vehicle.rfid || "—", brand: vehicle.brand, color: vehicle.color, voucher: vehicle.useVoucher ? "Có" : "Không", linked: linked("vehicle", id),
      }
      return {...common,...data}
    }
    const service = services.get(id)!, parks = service.parkIds.map(parkId => managementParks.find(park => park.id === parkId)).filter(park => !!park)
    const data: Record<string, ReactNode> = {
      name: link(id, service.name), estate: values([...new Set(parks.map(park => estateName(park.estate)))]),
      parks: list(id,parks.map(park => park.park),"bãi"),
      vehicle: service.energy ? vehicleVariantLabel(service.vehicle, service.energy) : values(energyOptions(service.vehicle).map(energy => vehicleVariantLabel(service.vehicle, energy))),
      category: service.category, control: service.control, voucher: service.voucher ? "Có" : "Không", linked: linked("service", id),
    }
    return {...common,...data}
  }

  function actions(id: string) {
    if (screen === "subscriptions") {
      const sub = subscriptions.get(id)!, profile = profiles.get(id)!, cancelled = profile.status === "Đã hủy"
      const isActive = profile.status === "Đang hoạt động"
      const paymentInfo = paymentInfoById?.get(id)
      const canMarkPayment =
        Boolean(onTogglePayment) &&
        !cancelled &&
        sub.type === "Thuê bao tháng" &&
        (paymentInfo?.status === "Chưa thu" || paymentInfo?.status === "Đã thu")
      return <div className="sm-actions">
        <Button variant="ghost" aria-label={`Xem thuê bao ${id}`} onClick={() => onDetail(id)}>Chi tiết</Button>
        <Button variant="ghost" aria-label={`Chỉnh sửa thuê bao ${id}`} disabled={cancelled} onClick={() => onEdit(id)}><Pencil size={14}/>Chỉnh sửa</Button>
        {canMarkPayment && (
          <Button
            variant="ghost"
            aria-label={paymentInfo?.status === "Đã thu" ? `Cập nhật thu phí ${id}` : `Đánh dấu đã thu phí ${id}`}
            title={paymentInfo?.status === "Đã thu" ? "Cập nhật thông tin thu phí tháng" : "Đánh dấu đã đóng phí tháng"}
            onClick={() => onTogglePayment!(id)}
          >
            {paymentInfo?.status === "Đã thu" ? "Đã thu" : "Thu phí"}
          </Button>
        )}
        {profileUsesCard(directory, profile) && <Button variant="ghost" disabled={!isActive} onClick={() => onIssue(id)}>{sub.cardId ? "Cấp lại thẻ" : "Cấp thẻ"}</Button>}
        {onState && <>
          <Button variant="ghost" disabled={cancelled}
            title={cancelled ? "Thuê bao đã hủy không đổi trạng thái" : isActive ? "Tạm ngừng thuê bao" : "Kích hoạt lại thuê bao"}
            aria-label={`${isActive ? "Tạm ngừng" : "Kích hoạt lại"} thuê bao ${id}`}
            onClick={() => onState(id, isActive ? "Tạm ngừng" : "Đang hoạt động")}>
            {isActive ? <PauseCircle size={14}/> : <PlayCircle size={14}/>}
          </Button>
          <Button variant="ghost" className="sm-action-danger" disabled={cancelled}
            title={cancelled ? "Thuê bao đã hủy" : "Hủy thuê bao"}
            aria-label={`Hủy thuê bao ${id}`}
            onClick={() => onState(id, "Đã hủy")}>
            <Ban size={14}/>
          </Button>
        </>}
        {onDelete && <Button variant="ghost" className="sm-action-danger"
          title="Xóa thuê bao" aria-label={`Xóa thuê bao ${id}`}
          onClick={() => onDelete(id)}>
          <Trash2 size={14}/>
        </Button>}
      </div>
    }
    const label = screen === "customers" ? "khách hàng" : screen === "vehicles" ? "xe" : "dịch vụ"
    return <div className="sm-actions">
      {canEdit ? (
        <Button variant="ghost" aria-label={`Sửa ${label} ${id}`} onClick={() => onEdit(id)}><Pencil size={14}/></Button>
      ) : (
        <Button variant="ghost" aria-label={`Xem ${label} ${id}`} onClick={() => onDetail(id)}><Eye size={14}/></Button>
      )}
      {screen === "vehicles" && onDelete && <Button variant="ghost" className="sm-action-danger" title="Xóa xe" aria-label={`Xóa xe ${id}`} onClick={() => onDelete(id)}><Trash2 size={14}/></Button>}
      {screen === "services" && <Button variant="ghost" aria-label={`Sao chép dịch vụ ${id}`} onClick={() => onCopyService(id)}><Copy size={14}/></Button>}
    </div>
  }

  return <>
    <div className="sm-list-heading"><div className="sm-list-summary">{heading}</div><Button onClick={() => setShowColumns(true)}><SlidersHorizontal size={15}/>Tùy chỉnh cột</Button></div>
    <div className="table-scroll"><table className="data-table sm-separated-table">
      <thead><tr>
        {showIndexColumn && <th scope="col" className="index-column">STT</th>}
        {shown.map(key => {
          const sortable = !!onSort && !!sortableColumns?.includes(key)
          const activeSort = sortable && sortKey === key
          const colLabel =
            screen === "subscriptions" && key === "payment" && billingMonth && /^\d{4}-\d{2}$/.test(billingMonth)
              ? `Thu phí ${billingMonth.slice(5)}/${billingMonth.slice(0, 4)}`
              : columns[screen][key]
          return <th key={key} scope="col" className={screen === "customers" && key === "face" ? "cm-col-right" : undefined} aria-sort={sortable ? (activeSort ? (sortDir === "desc" ? "descending" : "ascending") : "none") : undefined}>
            {sortable ? (
              <button type="button" className={`sm-sort-btn${activeSort ? " active" : ""}`} onClick={() => onSort!(key)}>
                <span>{colLabel}</span>
                {activeSort ? (sortDir === "desc" ? <ArrowDown size={12}/> : <ArrowUp size={12}/>) : <ArrowUpDown size={11}/>}
              </button>
            ) : colLabel}
          </th>
        })}
        <th scope="col">Thao tác</th>
      </tr></thead>
      <tbody>{ids.map((id, rowIndex) => {const cells=rowCells(id);return <tr key={id}>{showIndexColumn && <td className="index-column">{startIndex + rowIndex + 1}</td>}{shown.map(key => <td key={key} className={key === "note" || key === "control" || key === "vehicleDescription" || key === "address" ? "sm-cell-wrap" : screen === "customers" && key === "face" ? "cm-col-right" : undefined}>{cells[key] || "—"}</td>)}<td>{actions(id)}</td></tr>})}
        {!ids.length && <tr><td colSpan={shown.length + (showIndexColumn ? 2 : 1)}><div className="sm-empty"><Search size={24}/><strong>Không có dữ liệu phù hợp</strong><span>Kiểm tra lại bộ lọc hoặc thêm hồ sơ mới.</span></div></td></tr>}
      </tbody>
    </table></div>
    {showColumns && <ColumnSettingsDrawer columns={columns[screen]} selected={shown} defaults={defaults[screen]} required={requiredColumns}
      onClose={() => setShowColumns(false)} onSave={selection => {
        setShown(selection)
        try { localStorage.setItem(storageKey, JSON.stringify(selection)) } catch {}
        setShowColumns(false)
      }}/>}
  </>
}
