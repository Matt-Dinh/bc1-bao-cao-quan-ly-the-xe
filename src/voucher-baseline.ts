// Voucher fields, domain rules, and report calculations aligned with vparking-cms-frontend-develop & Central VoucherReportService.
import { normalize } from "./data"
import { allowedSites, dayAt, dayStart, displayTime, isDay, shiftDay, siteById, vnNow } from "./parking-model"
import type { ParkingAccess } from "./parking-model"

export const voucherKinds = { AMOUNT: "Theo tiền", DURATION: "Theo giờ", TIME_WINDOW: "Theo khung giờ" } as const
export type VoucherKind = keyof typeof voucherKinds

export const voucherCodeStatusLabels = {
  NEW: "Chưa sử dụng",
  APPLIED: "Đã áp dụng",
  ACTIVE: "Hoạt động",
  USED: "Đã sử dụng",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn",
} as const
export type VoucherCodeStatus = keyof typeof voucherCodeStatusLabels

export const voucherCodeStatusTones: Record<VoucherCodeStatus, "green" | "amber" | "red" | "neutral"> = {
  NEW: "green",
  APPLIED: "amber",
  ACTIVE: "green",
  USED: "neutral",
  CANCELLED: "red",
  EXPIRED: "neutral",
}

export const voucherApplicationStatusLabels = {
  APPLIED: "Đang sử dụng",
  USED: "Đã sử dụng",
  REJECTED: "Bị từ chối",
} as const
export type VoucherApplicationStatus = keyof typeof voucherApplicationStatusLabels

export const voucherApplicationStatusTones: Record<VoucherApplicationStatus, "amber" | "neutral" | "red"> = {
  APPLIED: "amber",
  USED: "neutral",
  REJECTED: "red",
}

export type Benefit = {
  kind: VoucherKind
  amount: number | null
  hours: number | null
  minutes: number | null
  windowStart: string
  windowEnd: string
}

export type Merchant = {
  id: string
  code: string
  name: string
  sites: string[]
  active: boolean
  description: string
  created: number
  updated: number
}

export type Template = Benefit & {
  id: string
  merchant: string
  name: string
  sites: string[]
  start: string
  duration: number
  active: boolean
  isDefault: boolean
  created?: number
  updated: number
}

export type BillVoucher = Benefit & {
  id: string
  merchant: string
  reference: string
  name: string
  sites: string[]
  paid: number
  bill: number | null
  guests?: number
  from: number
  until: number
  quota: number
  active: boolean
  created: number
  updated: number
}

export type IssuedVoucher = {
  id: string
  source: string
  value: string
  benefit: Benefit
  sites: string[]
  from: number
  until: number
  created: number
  canceled?: { at: number; by: string; reason: string }
}

export type VoucherUse = {
  id: string
  code: string
  site: string
  session: string
  plate: string
  at: number
  status: VoucherApplicationStatus
  discount?: number
}

export type VoucherAuditAction = "CREATE" | "UPDATE" | "ACTIVE" | "DEACTIVATE" | "DELETE"
export type VoucherAuditEntityType = "VOUCHER_MERCHANT" | "VOUCHER_TEMPLATE" | "VOUCHER_SOURCE"

export type VoucherAuditEntry = {
  id: string
  entityType: VoucherAuditEntityType
  entityId: string
  action: VoucherAuditAction
  at: number
  actor: string
  changes: Array<{ field: string; before?: string; after?: string }>
}

export type VoucherBaseline = {
  version: 1
  merchants: Merchant[]
  templates: Template[]
  sources: BillVoucher[]
  codes: IssuedVoucher[]
  uses: VoucherUse[]
  audits?: VoucherAuditEntry[]
}

export const CODE_PATTERN = /^[A-Za-z0-9._-]+$/
export const VOUCHER_BENEFIT_LIMIT = { amount: 99_999_999, hours: 999, minutes: 59 } as const
export const VOUCHER_SOURCE_LIMIT = { reference: 100, voucherName: 20, quotaMin: 1, quotaMax: 999, billAmount: 9_999_999_999 } as const
export const VOUCHER_MERCHANT_LIMIT = { code: 50, name: 255, description: 500 } as const
export const VOUCHER_TEMPLATE_LIMIT = { name: 20, durationValidTime: 8760 } as const

export const benefitDefaults: Benefit = { kind: "AMOUNT", amount: null, hours: null, minutes: null, windowStart: "", windowEnd: "" }
export const templateBenefitDefaults: Benefit = { kind: "DURATION", amount: null, hours: null, minutes: 0, windowStart: "", windowEnd: "" }
export const voucherStorageKey = "vparking-voucher-ba-baseline-v2"

export const siteNames = (ids: string[]) => ids.map((id) => siteById(id)?.label ?? id).join(", ")
export const siteCompanies = (ids: string[]) => [...new Set(ids.map((id) => siteById(id)?.estateName).filter(Boolean))].join(", ")
export const localDateTime = (minute: number) => Number.isFinite(minute) ? new Date((minute + 420) * 60000).toISOString().slice(0, 16) : ""
export const parseLocalDateTime = (value: string) => value ? Date.parse(`${value}+07:00`) / 60000 : NaN

export const stripDiacritics = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")

export const formatDuration = (hours: number | null | undefined, minutes: number | null | undefined) => {
  const h = hours ?? 0
  const m = minutes ?? 0
  return [h > 0 ? `${h} giờ` : "", m > 0 ? `${m} phút` : ""].filter(Boolean).join(" ")
}

export const formatMinutes = (totalMinutes: number) =>
  totalMinutes > 0 ? formatDuration(Math.floor(totalMinutes / 60), totalMinutes % 60) : ""

export const formatVoucherDateTimeRange = (fromMinute: number, toMinute: number) => {
  if (!Number.isFinite(fromMinute) || !Number.isFinite(toMinute)) return ""
  const fromStr = displayTime(fromMinute)
  const toStr = displayTime(toMinute)
  return dayAt(fromMinute) === dayAt(toMinute) ? `${fromStr} - ${toStr.slice(11)}` : `${fromStr} - ${toStr}`
}

export const benefitText = (row: Benefit, { timeOfDay = false }: { timeOfDay?: boolean } = {}) => {
  if (row.kind === "AMOUNT") {
    return row.amount !== null && row.amount !== undefined ? `Khấu trừ ${row.amount.toLocaleString("vi-VN")} ₫` : ""
  }
  if (row.kind === "DURATION") {
    const dur = formatDuration(row.hours, row.minutes)
    return dur ? `Miễn phí ${dur}` : ""
  }
  if (!row.windowStart || !row.windowEnd) return ""
  if (timeOfDay) return `${row.windowStart.slice(-5)} - ${row.windowEnd.slice(-5)}`
  const startMin = parseLocalDateTime(row.windowStart)
  const endMin = parseLocalDateTime(row.windowEnd)
  if (Number.isFinite(startMin) && Number.isFinite(endMin)) return formatVoucherDateTimeRange(startMin, endMin)
  return `${row.windowStart.replace("T", " ")} - ${row.windowEnd.replace("T", " ")}`
}

export const formatHistoryBenefit = (row: Benefit) => {
  if (row.kind === "DURATION") return row.hours ? `${row.hours} giờ` : "—"
  if (row.kind === "TIME_WINDOW") return voucherKinds.TIME_WINDOW
  return benefitText(row) || "—"
}

export const usageText = (kind: VoucherKind) => kind === "TIME_WINDOW" ? "Nhiều lần" : "Một lần"
export const sourceCodes = (state: VoucherBaseline, source: string) => state.codes.filter((row) => row.source === source)
export const codeUses = (state: VoucherBaseline, code: string) => state.uses.filter((row) => row.code === code)

export const deriveCodeStatus = (state: VoucherBaseline, code: IssuedVoucher, now = vnNow()): VoucherCodeStatus => {
  if (code.canceled) return "CANCELLED"
  const uses = codeUses(state, code.id)
  if (code.benefit.kind === "TIME_WINDOW") {
    if (uses.some((use) => use.status === "USED" || use.status === "APPLIED")) {
      return code.until < now ? "EXPIRED" : "ACTIVE"
    }
    return code.until < now ? "EXPIRED" : "NEW"
  }
  if (uses.some((use) => use.status === "USED")) return "USED"
  if (uses.some((use) => use.status === "APPLIED")) return "APPLIED"
  return code.until < now ? "EXPIRED" : "NEW"
}

export const codeStatus = (code: IssuedVoucher, now = vnNow(), state?: VoucherBaseline): VoucherCodeStatus =>
  state ? deriveCodeStatus(state, code, now) : code.canceled ? "CANCELLED" : code.until < now ? "EXPIRED" : "NEW"

export const codeUnused = (state: VoucherBaseline, code: IssuedVoucher, now = vnNow()) =>
  deriveCodeStatus(state, code, now) === "NEW" && codeUses(state, code.id).length === 0

export const codeBadgeInfo = (state: VoucherBaseline, code: IssuedVoucher, use?: VoucherUse, now = vnNow()): { label: string; tone: "green" | "amber" | "red" | "neutral" } => {
  const status = deriveCodeStatus(state, code, now)
  const event = use ?? codeUses(state, code.id).slice(-1)[0]
  if (status !== "CANCELLED" && !(["APPLIED", "ACTIVE", "USED"] as readonly VoucherCodeStatus[]).includes(status) && event) {
    return {
      label: voucherApplicationStatusLabels[event.status],
      tone: voucherApplicationStatusTones[event.status],
    }
  }
  return {
    label: voucherCodeStatusLabels[status],
    tone: voucherCodeStatusTones[status],
  }
}

export const codeLabel = (state: VoucherBaseline, code: IssuedVoucher, use?: VoucherUse, now = vnNow()) =>
  codeBadgeInfo(state, code, use, now).label

export function buildTicketPrintMeta(source: Pick<BillVoucher, "name" | "kind" | "amount" | "hours" | "from" | "until">) {
  if (source.kind === "AMOUNT") {
    return {
      voucherName: source.name.trim(),
      voucherTypeLabel: voucherKinds.AMOUNT,
      valueLabel: "Khấu trừ",
      valueText: source.amount !== null && source.amount !== undefined ? `${source.amount.toLocaleString("vi-VN")}đ` : "-",
    }
  }
  if (source.kind === "DURATION") {
    return {
      voucherName: source.name.trim(),
      voucherTypeLabel: voucherKinds.DURATION,
      valueLabel: "Miễn phí",
      valueText: source.hours !== null && source.hours !== undefined ? `${source.hours} giờ` : "-",
    }
  }
  return {
    voucherName: source.name.trim(),
    voucherTypeLabel: voucherKinds.TIME_WINDOW,
    valueLabel: "Khung giờ",
    valueText: formatVoucherDateTimeRange(source.from, source.until) || "-",
  }
}

export type VoucherIssueSummary = {
  reference: string
  existingCount: number
  toCreate: number
  toCancel: number
  updatedNewCount: number
  keptCount: number
  targetQuantity: number
  voucherTypeLabel: string
  benefitText: string
  deactivating: boolean
}

export function buildVoucherIssueSummary(state: VoucherBaseline, draft: BillVoucher, original?: BillVoucher, now = vnNow()): VoucherIssueSummary {
  const existing = original ? sourceCodes(state, original.id).filter((row) => !row.canceled) : []
  const existingCount = existing.length
  const newCount = existing.filter((row) => codeUnused(state, row, now)).length
  const delta = draft.quota - existingCount
  const toCancel = Math.max(0, -delta)
  return {
    reference: draft.reference.trim(),
    existingCount,
    toCreate: Math.max(0, delta),
    toCancel,
    updatedNewCount: Math.max(0, newCount - toCancel),
    keptCount: Math.max(0, existingCount - newCount),
    targetQuantity: draft.quota,
    voucherTypeLabel: voucherKinds[draft.kind],
    benefitText: benefitText(draft),
    deactivating: !draft.active && (original ? original.active : true),
  }
}

export function buildVoucherIssueResultMessage(summary: VoucherIssueSummary): string {
  const parts = [
    summary.toCreate > 0 ? `tạo ${summary.toCreate} voucher mới` : "",
    summary.toCancel > 0 ? `hủy ${summary.toCancel} voucher chưa sử dụng` : "",
    summary.updatedNewCount > 0 ? `cập nhật ${summary.updatedNewCount} voucher chưa sử dụng` : "",
    summary.keptCount > 0 ? `giữ nguyên ${summary.keptCount} voucher đã áp dụng/đã sử dụng` : "",
  ].filter(Boolean)
  return parts.length > 0 ? `Đã ${parts.join(", ")}.` : "Đã lưu cấu hình voucher."
}

const id = () => crypto.randomUUID()
const requireRule = (valid: unknown, message: string) => { if (!valid) throw new Error(message) }
const inScope = (sites: string[], access: ParkingAccess) => sites.length > 0 && sites.every((site) => allowedSites(access).some((row) => row.id === site))
// Sites assigned together must belong to the same PnL company and stay within access scope.
const sameCompany = (sites: string[], access: ParkingAccess) =>
  inScope(sites, access) && new Set(sites.map((site) => siteById(site)?.estate).filter(Boolean)).size === 1

export function validateBenefit(row: Benefit, template = false) {
  requireRule(row.kind in voucherKinds, "Vui lòng chọn loại voucher")
  if (row.kind === "AMOUNT") {
    requireRule(
      row.amount !== null && Number.isSafeInteger(row.amount) && row.amount > 0 && row.amount <= VOUCHER_BENEFIT_LIMIT.amount,
      template ? "Số tiền giảm phải là số nguyên lớn hơn 0" : "Số tiền khấu trừ phải là số nguyên lớn hơn 0",
    )
  }
  if (row.kind === "DURATION") {
    const minHours = template ? 1 : 0
    requireRule(row.hours !== null && Number.isSafeInteger(row.hours) && row.hours >= minHours && row.hours <= VOUCHER_BENEFIT_LIMIT.hours,
      template ? "Số giờ miễn phải lớn hơn 0" : "Vui lòng nhập số giờ miễn hợp lệ")
    requireRule(row.minutes !== null && Number.isSafeInteger(row.minutes) && row.minutes >= 0 && row.minutes <= VOUCHER_BENEFIT_LIMIT.minutes,
      "Từ 0 đến 59 phút")
    requireRule((row.hours ?? 0) * 60 + (row.minutes ?? 0) > 0, "Thời lượng miễn phí phải lớn hơn 0")
  }
  if (row.kind === "TIME_WINDOW") {
    requireRule(Boolean(row.windowStart), "Vui lòng chọn giờ bắt đầu")
    requireRule(Boolean(row.windowEnd), "Vui lòng chọn giờ kết thúc")
    requireRule(row.windowEnd > row.windowStart, "Giờ kết thúc phải sau giờ bắt đầu")
  }
}

function appendAudit(state: VoucherBaseline, entry: Omit<VoucherAuditEntry, "id">): VoucherAuditEntry[] {
  return [{ ...entry, id: id() }, ...(state.audits ?? [])]
}

function cancelUnused(state: VoucherBaseline, sources: Set<string>, reason: string, actor: string, now: number) {
  return state.codes.map((row) => sources.has(row.source) && codeUnused(state, row, now) ? { ...row, canceled: { at: now, by: actor, reason } } : row)
}

export function saveMerchant(state: VoucherBaseline, draft: Merchant, access: ParkingAccess, actor: string, now = vnNow()): VoucherBaseline {
  const old = state.merchants.find((row) => row.id === draft.id)
  requireRule(["admin", "manager"].includes(access.role), "Bạn không có quyền chỉnh sửa gian hàng")
  requireRule(inScope(draft.sites, access) && sameCompany(draft.sites, access), "Chọn bãi xe áp dụng trong cùng một công ty và phạm vi quản lý")
  const code = draft.code.trim()
  const name = draft.name.trim()
  const description = draft.description.trim()
  requireRule(code.length > 0 && code.length <= VOUCHER_MERCHANT_LIMIT.code, "Vui lòng nhập mã gian hàng (tối đa 50 ký tự)")
  if (!old) {
    requireRule(CODE_PATTERN.test(code), "Mã gian hàng chỉ gồm chữ không dấu, số và các dấu - _ .")
  } else {
    requireRule(old.code === draft.code, "Không đổi mã gian hàng đã tạo")
  }
  requireRule(name.length > 0 && name.length <= VOUCHER_MERCHANT_LIMIT.name && description.length <= VOUCHER_MERCHANT_LIMIT.description,
    "Kiểm tra tên và ghi chú gian hàng")
  requireRule(
    !state.merchants.some((row) => row.id !== draft.id && row.code.toUpperCase() === code.toUpperCase()),
    `Mã gian hàng ${code} đã được dùng (mã gian hàng không được trùng trên toàn hệ thống, kể cả ở bãi khác), vui lòng đặt mã khác`,
  )
  const saved: Merchant = {
    ...draft,
    id: old?.id ?? id(),
    code,
    name,
    description,
    sites: [...draft.sites],
    created: old?.created ?? now,
    updated: now,
  }
  const sources = new Set(state.sources.filter((row) => row.merchant === saved.id).map((row) => row.id))
  const changes: VoucherAuditEntry["changes"] = []
  if (old) {
    if (siteNames(old.sites) !== siteNames(saved.sites)) changes.push({ field: "parkingLotIds", before: siteNames(old.sites), after: siteNames(saved.sites) })
    if (old.name !== saved.name) changes.push({ field: "name", before: old.name, after: saved.name })
    if (old.active !== saved.active) changes.push({ field: "status", before: old.active ? "ACTIVE" : "INACTIVE", after: saved.active ? "ACTIVE" : "INACTIVE" })
    if (old.description !== saved.description) changes.push({ field: "description", before: old.description || "—", after: saved.description || "—" })
  } else {
    changes.push(
      { field: "parkingLotIds", after: siteNames(saved.sites) },
      { field: "code", after: saved.code },
      { field: "name", after: saved.name },
      { field: "status", after: saved.active ? "ACTIVE" : "INACTIVE" },
    )
  }
  const action: VoucherAuditAction = !old ? "CREATE" : old.active !== saved.active ? (saved.active ? "ACTIVE" : "DEACTIVATE") : "UPDATE"
  return {
    ...state,
    merchants: old ? state.merchants.map((row) => row.id === old.id ? saved : row) : [...state.merchants, saved],
    codes: !saved.active ? cancelUnused(state, sources, "Gian hàng không hoạt động", actor, now) : state.codes,
    audits: appendAudit(state, { entityType: "VOUCHER_MERCHANT", entityId: saved.id, action, at: now, actor, changes }),
  }
}

export function saveTemplate(state: VoucherBaseline, draft: Template, access: ParkingAccess, now = vnNow(), actor = "BQL"): VoucherBaseline {
  const merchant = state.merchants.find((row) => row.id === draft.merchant)
  requireRule(["admin", "manager"].includes(access.role) && merchant?.active && inScope(merchant.sites, access), "Gian hàng không hoạt động hoặc bạn không có quyền chỉnh sửa mẫu")
  const name = draft.name.trim()
  requireRule(name.length > 0 && name.length <= VOUCHER_TEMPLATE_LIMIT.name, "Tên voucher bắt buộc và tối đa 20 ký tự")
  requireRule(!state.templates.some((row) => row.merchant === draft.merchant && row.id !== draft.id && normalize(row.name) === normalize(name)), "Tên voucher đã tồn tại trong gian hàng này")
  requireRule(inScope(draft.sites, access) && sameCompany(draft.sites, access), "Chọn bãi xe áp dụng trong cùng một công ty")
  requireRule(/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.start) && Number.isInteger(draft.duration) && draft.duration >= 0 && draft.duration <= VOUCHER_TEMPLATE_LIMIT.durationValidTime,
    "Kiểm tra giờ bắt đầu và số giờ hiệu lực (0–8760)")
  validateBenefit(draft, true)
  const old = state.templates.find((row) => row.id === draft.id)
  requireRule(draft.active || !(draft.isDefault || old?.isDefault), "Mẫu không hoạt động không đặt làm mặc định được")
  const saved: Template = {
    ...draft,
    id: old?.id ?? id(),
    name,
    sites: [...draft.sites],
    created: old?.created ?? now,
    updated: now,
    isDefault: draft.isDefault || !state.templates.some((row) => row.merchant === draft.merchant),
  }
  requireRule(!saved.isDefault || saved.active, "Mẫu không hoạt động không đặt làm mặc định được")
  const changes: VoucherAuditEntry["changes"] = old ? [
    ...(old.name !== saved.name ? [{ field: "name", before: old.name, after: saved.name }] : []),
    ...(benefitText(old, { timeOfDay: true }) !== benefitText(saved, { timeOfDay: true }) ? [{ field: "benefit", before: benefitText(old, { timeOfDay: true }), after: benefitText(saved, { timeOfDay: true }) }] : []),
    ...(old.start !== saved.start ? [{ field: "validFrom", before: old.start, after: saved.start }] : []),
    ...(old.duration !== saved.duration ? [{ field: "durationValidTime", before: `${old.duration} giờ`, after: `${saved.duration} giờ` }] : []),
    ...(old.isDefault !== saved.isDefault ? [{ field: "defaultTemplate", before: String(old.isDefault), after: String(saved.isDefault) }] : []),
    ...(old.active !== saved.active ? [{ field: "status", before: old.active ? "ACTIVE" : "INACTIVE", after: saved.active ? "ACTIVE" : "INACTIVE" }] : []),
  ] : [
    { field: "name", after: saved.name },
    { field: "benefit", after: benefitText(saved, { timeOfDay: true }) },
    { field: "parkingLotIds", after: siteNames(saved.sites) },
  ]
  return {
    ...state,
    templates: [...state.templates.filter((row) => row.id !== saved.id).map((row) => saved.isDefault && row.merchant === saved.merchant ? { ...row, isDefault: false } : row), saved],
    audits: appendAudit(state, { entityType: "VOUCHER_TEMPLATE", entityId: saved.id, action: old ? "UPDATE" : "CREATE", at: now, actor, changes }),
  }
}

export function removeTemplate(state: VoucherBaseline, template: Template, access: ParkingAccess, now = vnNow(), actor = "BQL"): VoucherBaseline {
  const merchant = state.merchants.find((row) => row.id === template.merchant)
  requireRule(["admin", "manager"].includes(access.role) && merchant && inScope(merchant.sites, access), "Bạn không có quyền xóa mẫu voucher")
  return {
    ...state,
    templates: state.templates.filter((row) => row.id !== template.id),
    audits: appendAudit(state, {
      entityType: "VOUCHER_TEMPLATE",
      entityId: template.id,
      action: "DELETE",
      at: now,
      actor,
      changes: [{ field: "name", before: template.name }],
    }),
  }
}

export function applyTemplate(draft: BillVoucher, template: Template, now = vnNow()): BillVoucher {
  const start = dayStart(dayAt(now)) + Number(template.start.slice(0, 2)) * 60 + Number(template.start.slice(3))
  const from = Math.max(start, Math.floor(now))
  const until = template.duration !== undefined ? from + template.duration * 60 : dayStart(dayAt(now)) + 1439
  return {
    ...draft,
    name: template.name.slice(0, VOUCHER_SOURCE_LIMIT.voucherName),
    kind: template.kind,
    amount: template.amount,
    hours: template.hours,
    minutes: template.minutes,
    windowStart: template.kind === "TIME_WINDOW" && template.windowStart ? `${dayAt(now)}T${template.windowStart.slice(-5)}` : "",
    windowEnd: template.kind === "TIME_WINDOW" && template.windowEnd ? `${dayAt(now)}T${template.windowEnd.slice(-5)}` : "",
    sites: [...template.sites],
    from,
    until,
  }
}

export function saveBill(state: VoucherBaseline, draft: BillVoucher, access: ParkingAccess, actor: string, now = vnNow()): VoucherBaseline {
  requireRule(["admin", "manager"].includes(access.role), "Bạn không có quyền phát hành voucher")
  const old = state.sources.find((row) => row.id === draft.id)
  const merchant = state.merchants.find((row) => row.id === draft.merchant)
  requireRule(merchant?.active && inScope(merchant.sites, access), "Chọn gian hàng đang hoạt động trong phạm vi quản lý")
  const reference = draft.reference.trim()
  const name = draft.name.trim()
  requireRule(reference.length > 0 && reference.length <= VOUCHER_SOURCE_LIMIT.reference && name.length > 0 && name.length <= VOUCHER_SOURCE_LIMIT.voucherName,
    "Mã hoá đơn bắt buộc; tên voucher tối đa 20 ký tự")
  requireRule(
    !state.sources.some((row) => row.id !== draft.id && row.merchant === draft.merchant && row.reference.toUpperCase() === reference.toUpperCase()),
    `Gian hàng đã có hoá đơn số ${reference}, vui lòng kiểm tra lại`,
  )
  const existing = old ? sourceCodes(state, old.id) : []
  const live = existing.filter((row) => !row.canceled)
  if (old && live.length > 0 && Number.isInteger(draft.quota) && draft.quota < VOUCHER_SOURCE_LIMIT.quotaMin) {
    throw new Error("Phải giữ ít nhất 1 voucher. Muốn huỷ hết, bấm Hủy ở từng mã bên dưới hoặc chuyển Trạng thái hoá đơn sang Không hoạt động.")
  }
  requireRule(Number.isInteger(draft.quota) && draft.quota >= VOUCHER_SOURCE_LIMIT.quotaMin && draft.quota <= VOUCHER_SOURCE_LIMIT.quotaMax,
    "Phát hành từ 1 đến 999 voucher")
  requireRule(Number.isFinite(draft.paid) && draft.paid <= now, "Ngày giờ thanh toán không được sau thời điểm hiện tại")
  requireRule(Number.isFinite(draft.from) && draft.from >= draft.paid, "Thời gian hiệu lực phải sau ngày giờ thanh toán")
  requireRule(Number.isFinite(draft.until) && draft.until > draft.from, "Thời gian hiệu lực kết thúc phải sau thời gian bắt đầu")
  requireRule(draft.until > now, "Thời điểm kết thúc phải sau hiện tại")
  requireRule(draft.bill === null || (Number.isSafeInteger(draft.bill) && draft.bill >= 0 && draft.bill <= VOUCHER_SOURCE_LIMIT.billAmount),
    "Kiểm tra giá trị hoá đơn")
  requireRule(inScope(draft.sites, access) && sameCompany(draft.sites, access), "Chọn bãi áp dụng trong cùng một công ty và phạm vi quản lý")
  validateBenefit(draft)
  const unused = live.filter((row) => codeUnused(state, row, now)).sort((a, b) => b.created - a.created || b.value.localeCompare(a.value))
  if (old) {
    requireRule(old.merchant === draft.merchant && old.reference === draft.reference, "Không đổi gian hàng hoặc mã hoá đơn đã tạo")
    if (existing.some((row) => !codeUnused(state, row, now))) requireRule(old.kind === draft.kind, "Hoá đơn có mã không còn Chưa sử dụng; không đổi loại voucher")
    requireRule(live.length - draft.quota <= unused.length, "Không đủ voucher chưa sử dụng để hủy bớt; số lượng chưa được lưu")
  }
  const benefitSnapshot: Benefit = {
    kind: draft.kind,
    amount: draft.kind === "AMOUNT" ? draft.amount : null,
    hours: draft.kind === "DURATION" ? draft.hours : null,
    minutes: draft.kind === "DURATION" ? draft.minutes : null,
    windowStart: draft.kind === "TIME_WINDOW" ? draft.windowStart : "",
    windowEnd: draft.kind === "TIME_WINDOW" ? draft.windowEnd : "",
  }
  const saved: BillVoucher = {
    ...draft,
    ...benefitSnapshot,
    id: old?.id ?? id(),
    name,
    reference,
    sites: [...draft.sites],
    created: old?.created ?? now,
    updated: now,
  }
  const canceled = new Set(unused.slice(0, Math.max(0, live.length - draft.quota)).map((row) => row.id))
  const codes = state.codes.map((row) => {
    if (row.source !== saved.id || !codeUnused(state, row, now)) return row
    if (canceled.has(row.id) || !saved.active) {
      return { ...row, canceled: { at: now, by: actor, reason: saved.active ? "Giảm số lượng phát hành" : "Hóa đơn không hoạt động" } }
    }
    return { ...row, benefit: { ...benefitSnapshot }, sites: [...saved.sites], from: saved.from, until: saved.until }
  })
  if (saved.active) {
    for (let i = live.length; i < saved.quota; i++) {
      codes.push({
        id: id(),
        source: saved.id,
        value: `VC-${saved.reference}-${id().slice(0, 8).toUpperCase()}`,
        benefit: { ...benefitSnapshot },
        sites: [...saved.sites],
        from: saved.from,
        until: saved.until,
        created: now,
      })
    }
  }
  const changes: VoucherAuditEntry["changes"] = old ? [
    ...(old.name !== saved.name ? [{ field: "voucherName", before: old.name, after: saved.name }] : []),
    ...(benefitText(old) !== benefitText(saved) ? [{ field: "benefit", before: benefitText(old), after: benefitText(saved) }] : []),
    ...(old.quota !== saved.quota ? [{ field: "approvedQuota", before: String(old.quota), after: String(saved.quota) }] : []),
    ...(siteNames(old.sites) !== siteNames(saved.sites) ? [{ field: "parkingLotIds", before: siteNames(old.sites), after: siteNames(saved.sites) }] : []),
    ...(old.active !== saved.active ? [{ field: "status", before: old.active ? "ACTIVE" : "INACTIVE", after: saved.active ? "ACTIVE" : "INACTIVE" }] : []),
  ] : [
    { field: "sourceReference", after: saved.reference },
    { field: "voucherName", after: saved.name },
    { field: "benefit", after: benefitText(saved) },
    { field: "approvedQuota", after: String(saved.quota) },
  ]
  const action: VoucherAuditAction = !old ? "CREATE" : old.active !== saved.active ? (saved.active ? "ACTIVE" : "DEACTIVATE") : "UPDATE"
  return {
    ...state,
    sources: old ? state.sources.map((row) => row.id === old.id ? saved : row) : [...state.sources, saved],
    codes,
    audits: appendAudit(state, { entityType: "VOUCHER_SOURCE", entityId: saved.id, action, at: now, actor, changes }),
  }
}

export function setBillActive(state: VoucherBaseline, source: BillVoucher, active: boolean, access: ParkingAccess, actor: string, now = vnNow()): VoucherBaseline {
  requireRule(["admin", "manager"].includes(access.role) && inScope(source.sites, access), "Bạn không có quyền cập nhật voucher hoá đơn")
  if (active) {
    const merchant = state.merchants.find((row) => row.id === source.merchant)
    requireRule(Boolean(merchant?.active), "Thông tin không hợp lệ hoặc gian hàng đang không hoạt động, vui lòng kiểm tra lại")
  }
  return {
    ...state,
    sources: state.sources.map((row) => row.id === source.id ? { ...row, active, updated: now } : row),
    codes: active ? state.codes : cancelUnused(state, new Set([source.id]), "Hủy voucher hóa đơn", actor, now),
    audits: appendAudit(state, {
      entityType: "VOUCHER_SOURCE",
      entityId: source.id,
      action: active ? "ACTIVE" : "DEACTIVATE",
      at: now,
      actor,
      changes: [{ field: "status", before: source.active ? "ACTIVE" : "INACTIVE", after: active ? "ACTIVE" : "INACTIVE" }],
    }),
  }
}

export function cancelCode(state: VoucherBaseline, code: IssuedVoucher, reason: string, access: ParkingAccess, actor: string, now = vnNow()): VoucherBaseline {
  const current = state.codes.find((row) => row.id === code.id)
  requireRule(["admin", "manager"].includes(access.role) && inScope(code.sites, access), "Bạn không có quyền hủy voucher")
  requireRule(reason.trim().length > 0 && reason.trim().length <= 500 && current && codeUnused(state, current, now), "Chỉ hủy voucher chưa sử dụng và phải nhập lý do")
  return { ...state, codes: state.codes.map((row) => row.id === code.id ? { ...row, canceled: { at: now, by: actor, reason: reason.trim() } } : row) }
}

const DEMO_PLATES = [
  "30H-482.19",
  "30K-118.62",
  "29E-905.44",
  "30G-673.28",
  "51K-731.05",
  "30L-204.91",
  "29A-819.36",
  "30F-552.08",
  "99A-412.77",
  "15A-608.34",
  "30M-194.25",
  "29H-763.11",
  "30K-349.80",
  "29D-517.22",
  "30E-826.15",
  "30A-641.93",
] as const

type MerchantSeedSpec = {
  id: string
  code: string
  prefix: string
  name: string
  sites: string[]
  active: boolean
  description: string
  tier: "top" | "mid" | "low" | "inactive"
  defaultKind: VoucherKind
  templates: Array<{
    name: string
    kind: VoucherKind
    amount?: number
    hours?: number
    minutes?: number
    windowStart?: string
    windowEnd?: string
    start?: string
    duration?: number
    active?: boolean
    isDefault?: boolean
  }>
}

const MERCHANT_SEEDS: MerchantSeedSpec[] = [
  {
    id: "BA-GH-1",
    code: "GH-VH-001",
    prefix: "HD-CGV",
    name: "CGV Vincom Ocean Park",
    sites: ["A:0", "A:1"],
    active: true,
    description: "Rạp chiếu phim & giải trí tầng 4",
    tier: "top",
    defaultKind: "DURATION",
    templates: [
      { name: "Miễn phí 3 giờ", kind: "DURATION", hours: 3, minutes: 0, start: "09:00", duration: 24, isDefault: true },
      { name: "Giảm 30.000đ", kind: "AMOUNT", amount: 30000, start: "09:00", duration: 24 },
      { name: "Suất tối 18h-23h", kind: "TIME_WINDOW", windowStart: "18:00", windowEnd: "23:00", start: "18:00", duration: 12 },
      { name: "Ưu đãi khai trương", kind: "AMOUNT", amount: 50000, start: "08:00", duration: 24, active: false },
    ],
  },
  {
    id: "BA-GH-2",
    code: "GH-VH-002",
    prefix: "POS-HL",
    name: "Highlands Coffee S1",
    sites: ["A:0"],
    active: true,
    description: "Cà phê & đồ uống sảnh S1",
    tier: "mid",
    defaultKind: "AMOUNT",
    templates: [
      { name: "Giảm 20.000đ", kind: "AMOUNT", amount: 20000, start: "07:00", duration: 24, isDefault: true },
      { name: "Miễn phí 1g30p", kind: "DURATION", hours: 1, minutes: 30, start: "07:00", duration: 24 },
      { name: "Khung trưa 11h-14h", kind: "TIME_WINDOW", windowStart: "11:00", windowEnd: "14:00", start: "11:00", duration: 12 },
    ],
  },
  {
    id: "BA-GH-3",
    code: "GH-VH-003",
    prefix: "HD-HSPB",
    name: "Nhà hàng Hải Sản Phố Biển",
    sites: ["A:0", "A:1", "A:2"],
    active: true,
    description: "Nhà hàng ẩm thực & tiệc gia đình",
    tier: "top",
    defaultKind: "DURATION",
    templates: [
      { name: "Miễn phí 4g VIP", kind: "DURATION", hours: 4, minutes: 0, start: "10:00", duration: 48, isDefault: true },
      { name: "Giảm 50.000đ", kind: "AMOUNT", amount: 50000, start: "10:00", duration: 24 },
      { name: "Khung tối 17h30-23h", kind: "TIME_WINDOW", windowStart: "17:30", windowEnd: "23:00", start: "17:30", duration: 12 },
    ],
  },
  {
    id: "BA-GH-4",
    code: "GH-VH-004",
    prefix: "POS-WM",
    name: "Siêu thị WinMart Ocean Park",
    sites: ["A:1"],
    active: true,
    description: "Siêu thị bán lẻ nhu yếu phẩm",
    tier: "top",
    defaultKind: "AMOUNT",
    templates: [
      { name: "Giảm 20.000đ", kind: "AMOUNT", amount: 20000, start: "08:00", duration: 24, isDefault: true },
      { name: "Miễn phí 2 giờ", kind: "DURATION", hours: 2, minutes: 0, start: "08:00", duration: 24 },
    ],
  },
  {
    id: "BA-GH-5",
    code: "GH-VH-005",
    prefix: "HD-FHS",
    name: "Nhà sách Fahasa Smart City",
    sites: ["A:2"],
    active: false,
    description: "Nhà sách & văn phòng phẩm (tạm ngưng)",
    tier: "inactive",
    defaultKind: "DURATION",
    templates: [
      { name: "Miễn phí 2 giờ", kind: "DURATION", hours: 2, minutes: 0, start: "08:30", duration: 24, isDefault: true },
      { name: "Giảm 15.000đ", kind: "AMOUNT", amount: 15000, start: "08:30", duration: 24 },
    ],
  },
  {
    id: "BA-GH-6",
    code: "GH-VCR-001",
    prefix: "HD-LTC",
    name: "Lotte Cinema VMM Smart City",
    sites: ["B:0", "B:1"],
    active: true,
    description: "Cụm rạp chiếu phim Vincom Mega Mall",
    tier: "top",
    defaultKind: "DURATION",
    templates: [
      { name: "Miễn phí 3 giờ", kind: "DURATION", hours: 3, minutes: 0, start: "09:00", duration: 24, isDefault: true },
      { name: "Giảm 30.000đ", kind: "AMOUNT", amount: 30000, start: "09:00", duration: 24 },
      { name: "Khung tối 18h-23h", kind: "TIME_WINDOW", windowStart: "18:00", windowEnd: "23:00", start: "18:00", duration: 12 },
    ],
  },
  {
    id: "BA-GH-7",
    code: "GH-VCR-002",
    prefix: "POS-PL",
    name: "Phúc Long Coffee & Tea",
    sites: ["B:0"],
    active: true,
    description: "Trà & cà phê tầng 1 VMM",
    tier: "mid",
    defaultKind: "AMOUNT",
    templates: [
      { name: "Giảm 20.000đ", kind: "AMOUNT", amount: 20000, start: "07:30", duration: 24, isDefault: true },
      { name: "Miễn phí 1g30p", kind: "DURATION", hours: 1, minutes: 30, start: "07:30", duration: 24 },
      { name: "Ưu đãi khai trương", kind: "AMOUNT", amount: 30000, start: "08:00", duration: 24, active: false },
    ],
  },
  {
    id: "BA-GH-8",
    code: "GH-VCR-003",
    prefix: "HD-GOGI",
    name: "Gogi House VMM Smart City",
    sites: ["B:1"],
    active: true,
    description: "Nhà hàng nướng Hàn Quốc",
    tier: "low",
    defaultKind: "DURATION",
    templates: [
      { name: "Miễn phí 2 giờ", kind: "DURATION", hours: 2, minutes: 0, start: "10:00", duration: 24, isDefault: true },
      { name: "Giảm 30.000đ", kind: "AMOUNT", amount: 30000, start: "10:00", duration: 24 },
      { name: "Khung trưa 11h-14h", kind: "TIME_WINDOW", windowStart: "11:00", windowEnd: "14:30", start: "11:00", duration: 12 },
    ],
  },
  {
    id: "BA-GH-9",
    code: "GH-VCR-004",
    prefix: "POS-UNI",
    name: "Uniqlo Vincom Mega Mall",
    sites: ["B:0", "B:1", "B:2"],
    active: true,
    description: "Thời trang bán lẻ Vincom",
    tier: "mid",
    defaultKind: "DURATION",
    templates: [
      { name: "Miễn phí 2 giờ", kind: "DURATION", hours: 2, minutes: 0, start: "09:30", duration: 24, isDefault: true },
      { name: "Giảm 50.000đ", kind: "AMOUNT", amount: 50000, start: "09:30", duration: 24 },
    ],
  },
  {
    id: "BA-GH-10",
    code: "GH-VEC-001",
    prefix: "HD-VEC",
    name: "Trung tâm Hội nghị VEC",
    sites: ["C:0", "C:1"],
    active: true,
    description: "Tổ chức hội nghị, sự kiện & triển lãm",
    tier: "top",
    defaultKind: "TIME_WINDOW",
    templates: [
      { name: "Khung triển lãm", kind: "TIME_WINDOW", windowStart: "08:00", windowEnd: "20:00", start: "08:00", duration: 24, isDefault: true },
      { name: "Miễn phí 4g VIP", kind: "DURATION", hours: 4, minutes: 0, start: "08:00", duration: 48 },
      { name: "Giảm 50.000đ", kind: "AMOUNT", amount: 50000, start: "08:00", duration: 24 },
    ],
  },
  {
    id: "BA-GH-11",
    code: "GH-VEC-002",
    prefix: "HD-SEN",
    name: "Nhà hàng Sen Tây Hồ · VEC",
    sites: ["C:0"],
    active: true,
    description: "Ẩm thực buffet & tiếp khách sự kiện",
    tier: "low",
    defaultKind: "AMOUNT",
    templates: [
      { name: "Giảm 30.000đ", kind: "AMOUNT", amount: 30000, start: "10:00", duration: 24, isDefault: true },
      { name: "Miễn phí 3 giờ", kind: "DURATION", hours: 3, minutes: 0, start: "10:00", duration: 24 },
    ],
  },
  {
    id: "BA-GH-12",
    code: "GH-VEC-003",
    prefix: "HD-C3",
    name: "Khu Triển lãm Ngoài trời C3",
    sites: ["C:2"],
    active: false,
    description: "Gian hàng sự kiện ngoài trời (đã đóng)",
    tier: "inactive",
    defaultKind: "TIME_WINDOW",
    templates: [
      { name: "Khung sự kiện", kind: "TIME_WINDOW", windowStart: "08:00", windowEnd: "18:00", start: "08:00", duration: 24, isDefault: true },
      { name: "Miễn phí 2 giờ", kind: "DURATION", hours: 2, minutes: 0, start: "08:00", duration: 24 },
    ],
  },
]

export function initialVoucherBaseline(now = vnNow()): VoucherBaseline {
  const today = dayAt(now)
  const allowedIds = new Set(allowedSites({ role: "admin", estate: "" }).map((site) => site.id))
  const state: VoucherBaseline = { version: 1, merchants: [], templates: [], sources: [], codes: [], uses: [], audits: [] }

  const activeSpecs = MERCHANT_SEEDS.filter((spec) => spec.sites.some((s) => allowedIds.has(s)))
  for (const [mIndex, spec] of activeSpecs.entries()) {
    const merchantSites = spec.sites.filter((s) => allowedIds.has(s))
    const createdAt = dayStart(shiftDay(today, -95 + mIndex * 3)) + 540
    const updatedAt = spec.active ? Math.floor(now) - (mIndex + 1) * 320 : dayStart(shiftDay(today, -12)) + 600
    const merchant: Merchant = {
      id: spec.id,
      code: spec.code,
      name: spec.name,
      sites: merchantSites,
      active: spec.active,
      description: spec.description,
      created: createdAt,
      updated: updatedAt,
    }
    state.merchants.push(merchant)
    state.audits!.push({
      id: `AUDIT-GH-CREATE-${merchant.id}`,
      entityType: "VOUCHER_MERCHANT",
      entityId: merchant.id,
      action: "CREATE",
      at: createdAt,
      actor: "BQL",
      changes: [
        { field: "parkingLotIds", after: siteNames(merchantSites) },
        { field: "code", after: merchant.code },
        { field: "name", after: merchant.name },
        { field: "status", after: "ACTIVE" },
      ],
    })
    if (!spec.active) {
      state.audits!.push({
        id: `AUDIT-GH-DEACT-${merchant.id}`,
        entityType: "VOUCHER_MERCHANT",
        entityId: merchant.id,
        action: "DEACTIVATE",
        at: updatedAt,
        actor: "Ban quản lý",
        changes: [{ field: "status", before: "ACTIVE", after: "INACTIVE" }],
      })
    } else if (mIndex < 3) {
      state.audits!.push({
        id: `AUDIT-GH-UPD-${merchant.id}`,
        entityType: "VOUCHER_MERCHANT",
        entityId: merchant.id,
        action: "UPDATE",
        at: updatedAt,
        actor: "Ban quản lý",
        changes: [{ field: "description", before: "Gian hàng đối tác", after: spec.description }],
      })
    }

    for (const [tIndex, tplSpec] of spec.templates.entries()) {
      const tpl: Template = {
        ...templateBenefitDefaults,
        id: `${merchant.id}/TPL-${tIndex + 1}`,
        merchant: merchant.id,
        name: tplSpec.name,
        kind: tplSpec.kind,
        amount: tplSpec.kind === "AMOUNT" ? (tplSpec.amount ?? 20000) : null,
        hours: tplSpec.kind === "DURATION" ? (tplSpec.hours ?? 2) : null,
        minutes: tplSpec.kind === "DURATION" ? (tplSpec.minutes ?? 0) : null,
        windowStart: tplSpec.kind === "TIME_WINDOW" ? (tplSpec.windowStart ?? "08:00") : "",
        windowEnd: tplSpec.kind === "TIME_WINDOW" ? (tplSpec.windowEnd ?? "22:00") : "",
        sites: [...merchantSites],
        start: tplSpec.start ?? "00:00",
        duration: tplSpec.duration ?? 24,
        active: tplSpec.active ?? true,
        isDefault: Boolean(tplSpec.isDefault),
        created: createdAt + 15,
        updated: tplSpec.isDefault ? updatedAt : createdAt + 60,
      }
      state.templates.push(tpl)
      state.audits!.push({
        id: `AUDIT-TPL-CREATE-${tpl.id}`,
        entityType: "VOUCHER_TEMPLATE",
        entityId: tpl.id,
        action: "CREATE",
        at: tpl.created!,
        actor: "BQL",
        changes: [
          { field: "name", after: tpl.name },
          { field: "benefit", after: benefitText(tpl, { timeOfDay: true }) },
          { field: "parkingLotIds", after: siteNames(tpl.sites) },
        ],
      })
      if (tpl.isDefault && spec.active) {
        state.audits!.push({
          id: `AUDIT-TPL-UPD-${tpl.id}`,
          entityType: "VOUCHER_TEMPLATE",
          entityId: tpl.id,
          action: "UPDATE",
          at: tpl.updated,
          actor: "Ban quản lý",
          changes: [{ field: "defaultTemplate", before: "false", after: "true" }],
        })
      }
    }

    // Generate bill vouchers over 35 days (-34..0) with realistic Pareto distribution and weekend peaks.
    for (let day = -34; day <= 0; day++) {
      if (!spec.active && day > -14) continue
      if (spec.tier === "low" && (day + mIndex) % 3 !== 0 && day !== -2) continue
      if (spec.tier === "mid" && (day + mIndex) % 2 !== 0 && day !== 0 && day !== -1) continue
      if (spec.tier === "inactive" && (day + mIndex) % 4 !== 0) continue

      const dayIso = shiftDay(today, day)
      const weekday = new Date(dayStart(dayIso) * 60000).getUTCDay()
      const isWeekend = weekday === 0 || weekday === 6

      const created =
        day === 0
          ? Math.floor(now) - 240 + (mIndex % 6) * 20
          : dayStart(dayIso) + 540 + ((mIndex * 37 + Math.abs(day) * 19) % 360)

      // Deterministic kind distribution (~50% DURATION, ~30% AMOUNT, ~20% TIME_WINDOW).
      const roll = (Math.abs(day) * 7 + mIndex * 3) % 10
      const kind: VoucherKind = roll < 5 ? "DURATION" : roll < 8 ? "AMOUNT" : "TIME_WINDOW"

      const amountOptions = [15000, 20000, 30000, 50000]
      const durationOptions: Array<[number, number]> = [[1, 30], [2, 0], [3, 0], [4, 0]]
      const windowOptions: Array<[string, string]> = [["08:00", "18:00"], ["11:00", "14:30"], ["17:30", "23:00"]]

      const chosenAmount = amountOptions[(mIndex + Math.abs(day)) % amountOptions.length]
      const [chosenHours, chosenMinutes] = durationOptions[(mIndex + Math.abs(day)) % durationOptions.length]
      const [winStartClock, winEndClock] = windowOptions[(mIndex + Math.abs(day)) % windowOptions.length]

      const billName =
        kind === "AMOUNT"
          ? `Giảm ${chosenAmount / 1000}K gửi xe`
          : kind === "DURATION"
            ? `Miễn phí ${chosenHours}${chosenMinutes ? "g30p" : " giờ"}`
            : `Khung giờ ${winStartClock.slice(0, 2)}-${winEndClock.slice(0, 2)}h`

      const isLargeEventBill = spec.id === "BA-GH-10" && day === 0
      const baseQuota =
        spec.tier === "top"
          ? isWeekend ? 8 : 5
          : spec.tier === "mid"
            ? isWeekend ? 4 : 3
            : 2
      const quota = isLargeEventBill ? 28 : baseQuota + ((mIndex + Math.abs(day)) % 3)

      // Make select recent bills (-5, -4, -3) expire early so Hết hạn chưa dùng is populated in default 7-day window.
      const isShortExpired = day >= -5 && day <= -3 && (mIndex + Math.abs(day)) % 3 === 0
      const until = isShortExpired
        ? created + 720
        : created + (day < -10 ? 2 * 1440 : 7 * 1440)
      const isDeactivatedBill = !spec.active || (day === -2 && mIndex === 1) || (day === -6 && mIndex === 3)
      const billAmount = isLargeEventBill
        ? 8500000
        : (mIndex + Math.abs(day)) % 7 === 0
          ? null
          : (180000 + ((mIndex * 115000 + Math.abs(day) * 45000) % 1850000))

      const source: BillVoucher = {
        ...benefitDefaults,
        id: `BA-BILL-${mIndex}-${day}`,
        merchant: merchant.id,
        reference: `${spec.prefix}-${dayIso.replace(/-/g, "").slice(2)}-${String((Math.abs(day) + mIndex) % 90 + 10)}`,
        name: billName,
        kind,
        amount: kind === "AMOUNT" ? chosenAmount : null,
        hours: kind === "DURATION" ? chosenHours : null,
        minutes: kind === "DURATION" ? chosenMinutes : null,
        windowStart: kind === "TIME_WINDOW" ? `${dayIso}T${winStartClock}` : "",
        windowEnd: kind === "TIME_WINDOW" ? `${dayIso}T${winEndClock}` : "",
        sites: [...merchantSites],
        paid: created - 12,
        bill: billAmount,
        from: created,
        until,
        quota,
        active: !isDeactivatedBill,
        created,
        updated: isDeactivatedBill || isLargeEventBill ? created + 25 : created,
      }
      state.sources.push(source)
      state.audits!.push({
        id: `AUDIT-SRC-CREATE-${source.id}`,
        entityType: "VOUCHER_SOURCE",
        entityId: source.id,
        action: "CREATE",
        at: created,
        actor: "BQL",
        changes: [
          { field: "sourceReference", after: source.reference },
          { field: "voucherName", after: source.name },
          { field: "benefit", after: benefitText(source) },
          { field: "approvedQuota", after: String(source.quota) },
        ],
      })
      if (isDeactivatedBill && spec.active) {
        state.audits!.push({
          id: `AUDIT-SRC-DEACT-${source.id}`,
          entityType: "VOUCHER_SOURCE",
          entityId: source.id,
          action: "DEACTIVATE",
          at: source.updated,
          actor: "Ban quản lý",
          changes: [{ field: "status", before: "ACTIVE", after: "INACTIVE" }],
        })
      } else if (isLargeEventBill || (day === -1 && mIndex === 0)) {
        state.audits!.push({
          id: `AUDIT-SRC-UPD-${source.id}`,
          entityType: "VOUCHER_SOURCE",
          entityId: source.id,
          action: "UPDATE",
          at: source.updated,
          actor: "Ban quản lý",
          changes: [{ field: "approvedQuota", before: String(Math.max(1, quota - 4)), after: String(quota) }],
        })
      }

      const emitUses = day >= -7 || (day + mIndex) % 3 === 0
      for (let n = 0; n < source.quota; n++) {
        const code: IssuedVoucher = {
          id: `${source.id}/VC-${n + 1}`,
          source: source.id,
          value: `VP-${mIndex + 1}-${day + 35}-${String(n + 1).padStart(4, "0")}`,
          benefit: {
            kind: source.kind,
            amount: source.amount,
            hours: source.hours,
            minutes: source.minutes,
            windowStart: source.windowStart,
            windowEnd: source.windowEnd,
          },
          sites: [...merchantSites],
          from: source.from,
          until: source.until,
          created,
        }

        const singleCodeCancelled = n === source.quota - 1 && source.quota >= 4 && (Math.abs(day) + mIndex) % 4 === 0
        if (!source.active || singleCodeCancelled) {
          code.canceled = {
            at: created + 15,
            by: "Ban quản lý",
            reason: !source.active ? "Hủy voucher hoá đơn" : "Khách đổi trả hoá đơn",
          }
        }
        state.codes.push(code)

        if (code.canceled || isShortExpired || !emitUses) continue

        const plate = DEMO_PLATES[(mIndex * 5 + Math.abs(day) * 3 + n) % DEMO_PLATES.length]
        const useSite = merchantSites[n % merchantSites.length]
        const useAt = Math.min(Math.floor(now) - 5, created + 25 + n * 7)
        const baseDiscount =
          kind === "AMOUNT"
            ? chosenAmount
            : kind === "DURATION"
              ? Math.min(80000, chosenHours * 20000 + (chosenMinutes ? 10000 : 0))
              : 25000

        if (isLargeEventBill) {
          if (n < 8) {
            state.uses.push({
              id: `${code.id}/USE`,
              code: code.id,
              site: useSite,
              session: `LX-BA-${mIndex}-${day + 35}-${n}`,
              plate,
              at: useAt,
              status: "USED",
              discount: baseDiscount,
            })
            if (kind === "TIME_WINDOW" && n < 2) {
              state.uses.push({
                id: `${code.id}/USE2`,
                code: code.id,
                site: merchantSites[0],
                session: `LX-BA-${mIndex}-${day + 35}-${n}-2`,
                plate: DEMO_PLATES[(mIndex + n + 7) % DEMO_PLATES.length],
                at: Math.min(Math.floor(now) - 2, useAt + 20),
                status: "USED",
                discount: 15000,
              })
            }
          } else if (n < 12) {
            state.uses.push({
              id: `${code.id}/USE`,
              code: code.id,
              site: useSite,
              session: `LX-BA-${mIndex}-${day + 35}-${n}`,
              plate,
              at: useAt,
              status: "APPLIED",
            })
          }
          continue
        }

        if (n === 0) {
          state.uses.push({
            id: `${code.id}/USE`,
            code: code.id,
            site: useSite,
            session: `LX-BA-${mIndex}-${day + 35}-${n}`,
            plate,
            at: useAt,
            status: "USED",
            discount: baseDiscount,
          })
          if (kind === "TIME_WINDOW" && (mIndex + Math.abs(day)) % 2 === 0) {
            state.uses.push({
              id: `${code.id}/USE2`,
              code: code.id,
              site: merchantSites[0],
              session: `LX-BA-${mIndex}-${day + 35}-${n}-2`,
              plate: DEMO_PLATES[(mIndex + n + 5) % DEMO_PLATES.length],
              at: Math.min(Math.floor(now) - 2, useAt + 35),
              status: "USED",
              discount: 15000,
            })
          }
        } else if (n === 1 && (day >= -1 || kind === "TIME_WINDOW")) {
          state.uses.push({
            id: `${code.id}/USE`,
            code: code.id,
            site: useSite,
            session: `LX-BA-${mIndex}-${day + 35}-${n}`,
            plate,
            at: useAt,
            status: day === 0 || day === -1 ? "APPLIED" : "REJECTED",
          })
        } else if (n === 2 && (Math.abs(day) + mIndex) % 3 === 0) {
          state.uses.push({
            id: `${code.id}/USE`,
            code: code.id,
            site: useSite,
            session: `LX-BA-${mIndex}-${day + 35}-${n}`,
            plate,
            at: useAt,
            status: "REJECTED",
          })
        }
      }
    }
  }
  return state
}

export function readVoucherBaseline(): VoucherBaseline {
  try {
    const saved = JSON.parse(localStorage.getItem(voucherStorageKey) || "null")
    if (saved?.version === 1 && [saved.merchants, saved.templates, saved.sources, saved.codes, saved.uses].every(Array.isArray)) {
      return { ...saved, audits: Array.isArray(saved.audits) ? saved.audits : [] }
    }
  } catch { /* Initialize a separate review dataset. */ }
  const seed = initialVoucherBaseline()
  try { localStorage.setItem(voucherStorageKey, JSON.stringify(seed)) } catch { /* The demo also works in memory. */ }
  return seed
}

export type VoucherScope = {
  estate: string
  site: string
  merchants: string
  kind: string
  status: string
  application: string
  reference: string
  from: string
  to: string
  validFrom: string
  validTo: string
  query: string
  session: string
}

export const voucherFilterKeys = ["vbEstate", "vbSite", "vbMerchant", "vbType", "vbStatus", "vbApplication", "vbReference", "vbFrom", "vbTo", "vbValidFrom", "vbValidTo", "q", "sessionId"]

const isPeriodToken = (value: string) => isDay(value) || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)

export const parsePeriodBoundary = (value: string, edge: "from" | "to") => {
  if (!value) return NaN
  if (isDay(value)) return edge === "from" ? dayStart(value) : dayStart(value) + 1439
  return parseLocalDateTime(value)
}

export function readVoucherScope(params: URLSearchParams, page: string, todayOrNow?: string | number): VoucherScope {
  const now = typeof todayOrNow === "number" ? todayOrNow : vnNow()
  const today = typeof todayOrNow === "string" && isDay(todayOrNow) ? todayOrNow : dayAt(now)
  const isReport = page === "report"
  const isDatedList = page === "sources" || page === "history"
  const session = params.get("sessionId") || ""
  const readDay = (key: string, fallback: string) => {
    const value = params.get(key)
    return value === "" ? "" : value && isDay(value) ? value : fallback
  }
  const readPeriod = (key: string, fallback: string) => {
    const value = params.get(key)
    if (value === "") return ""
    if (value && isPeriodToken(value)) return value
    return fallback
  }
  const defaultFrom = isReport ? shiftDay(today, -6) : isDatedList && !session ? `${shiftDay(today, -6)}T00:00` : ""
  const defaultTo = isReport ? today : isDatedList && !session ? localDateTime(Math.floor(now)) : ""
  return {
    estate: params.get("vbEstate") || "",
    site: params.get("vbSite") || "",
    merchants: params.get("vbMerchant") || "",
    kind: params.get("vbType") || "",
    status: params.get("vbStatus") || "",
    application: params.get("vbApplication") || "",
    reference: params.get("vbReference") || "",
    from: isReport ? readDay("vbFrom", defaultFrom) : readPeriod("vbFrom", defaultFrom),
    to: isReport ? readDay("vbTo", defaultTo) : readPeriod("vbTo", defaultTo),
    validFrom: readDay("vbValidFrom", ""),
    validTo: readDay("vbValidTo", ""),
    query: params.get("q") || "",
    session,
  }
}

const selected = (value: string, scope: string) => !scope || scope.split("|").filter(Boolean).includes(value)
const matchesSiteScope = (siteIds: readonly string[], scope: VoucherScope, access: ParkingAccess) => {
  const allowed = allowedSites(access)
  if (!siteIds.some((site) => allowed.some((item) => item.id === site))) return false
  if (scope.estate && !siteIds.some((site) => selected(siteById(site)?.estate ?? "", scope.estate))) return false
  if (scope.site && !siteIds.some((site) => selected(site, scope.site))) return false
  return true
}

const matchesPeriod = (minute: number, from: string, to: string) => {
  const fromMin = parsePeriodBoundary(from, "from")
  const toMin = parsePeriodBoundary(to, "to")
  if (Number.isFinite(fromMin) && Number.isFinite(toMin) && fromMin > toMin) return true
  const floored = Math.floor(minute)
  if (Number.isFinite(fromMin) && floored < fromMin) return false
  if (Number.isFinite(toMin) && floored > toMin) return false
  return true
}

export function selectVoucherMerchants(state: VoucherBaseline, scope: VoucherScope, access: ParkingAccess) {
  return state.merchants.filter((row) =>
    matchesSiteScope(row.sites, scope, access) &&
    (!scope.status || scope.status === (row.active ? "active" : "inactive")) &&
    (!scope.query || normalize(`${row.code} ${row.name}`).includes(normalize(scope.query))),
  )
}

export function selectVoucherSources(state: VoucherBaseline, scope: VoucherScope, access: ParkingAccess) {
  return state.sources.filter((row) =>
    matchesSiteScope(row.sites, scope, access) &&
    selected(row.merchant, scope.merchants) &&
    selected(row.kind, scope.kind) &&
    (!scope.status || scope.status === (row.active ? "active" : "inactive")) &&
    matchesPeriod(row.created, scope.from, scope.to) &&
    (!scope.validFrom || row.until >= dayStart(scope.validFrom)) &&
    (!scope.validTo || row.from < dayStart(scope.validTo) + 1440) &&
    (!scope.reference || normalize(row.reference).includes(normalize(scope.reference))) &&
    (!scope.query || normalize(`${row.reference} ${row.name}`).includes(normalize(scope.query))),
  )
}

export function selectVoucherHistory(state: VoucherBaseline, scope: VoucherScope, access: ParkingAccess, now = vnNow()) {
  const sources = selectVoucherSources(state, { ...scope, status: "", query: "", from: "", to: "", validFrom: "", validTo: "" }, access)
  const sourceById = new Map(sources.map((row) => [row.id, row]))
  return state.codes.filter((row) => sourceById.has(row.source)).flatMap((code) => {
    const source = sourceById.get(code.source)!
    const merchant = state.merchants.find((row) => row.id === source.merchant)!
    const uses = codeUses(state, code.id)
    return (uses.length ? uses : [undefined]).map((use) => ({ id: `${code.id}/${use?.id ?? "unused"}`, code, source, merchant, use }))
  }).filter(({ code, source, use }) =>
    matchesPeriod(code.created, scope.from, scope.to) &&
    (!scope.validFrom || code.until >= dayStart(scope.validFrom)) &&
    (!scope.validTo || code.from < dayStart(scope.validTo) + 1440) &&
    selected(deriveCodeStatus(state, code, now), scope.status) &&
    (!scope.application || (!!use && selected(use.status, scope.application))) &&
    (!scope.session || use?.session === scope.session) &&
    (!scope.query || normalize(`${code.value} ${source.reference} ${use?.plate ?? ""}`).includes(normalize(scope.query))),
  )
}

export function voucherStats(state: VoucherBaseline, sources: BillVoucher[], from: string, to: string, now = vnNow()) {
  const ids = new Set(sources.map((row) => row.id))
  const inPeriod = (at: number) => (!from || dayAt(at) >= from) && (!to || dayAt(at) <= to)
  // Align with Central VoucherReportService: non-cancelled codes only; used & discount count USED applications in period.
  const codes = state.codes.filter((row) => ids.has(row.source) && !row.canceled && inPeriod(row.created))
  const allLiveCodes = state.codes.filter((row) => ids.has(row.source) && !row.canceled)
  const codeIds = new Set(allLiveCodes.map((row) => row.id))
  const uses = state.uses.filter((row) => codeIds.has(row.code) && row.status === "USED" && inPeriod(row.at))
  const used = uses.length
  const benefitAmount = codes.reduce((n, row) => n + (row.benefit.kind === "AMOUNT" ? (row.benefit.amount ?? 0) : 0), 0)
  const benefitMinutes = codes.reduce((n, row) => n + (
    row.benefit.kind === "DURATION"
      ? (row.benefit.hours ?? 0) * 60 + (row.benefit.minutes ?? 0)
      : row.benefit.kind === "TIME_WINDOW" && row.benefit.windowStart && row.benefit.windowEnd
        ? Math.max(0, parseLocalDateTime(row.benefit.windowEnd) - parseLocalDateTime(row.benefit.windowStart))
        : 0
  ), 0)
  return {
    issued: codes.length,
    used,
    sourceCount: new Set(codes.map((row) => row.source)).size,
    benefitAmount,
    benefitMinutes,
    discount: uses.reduce((n, row) => n + (row.discount ?? 0), 0),
    expired: codes.filter((row) => row.until < now && !codeUses(state, row.id).length).length,
    today: codes.filter((row) => dayAt(row.created) === dayAt(now)).length,
    uses,
  }
}

export function voucherTypeDescription(kind: VoucherKind, ofTypeSources: readonly BillVoucher[]) {
  if (ofTypeSources.length === 0) return "Chưa phát hành loại này"
  if (kind === "DURATION") {
    const avgHours = Math.round(
      ofTypeSources.reduce((sum, src) => sum + ((src.hours ?? 0) * 60 + (src.minutes ?? 0)), 0) / ofTypeSources.length / 60,
    )
    return `${avgHours} giờ/voucher, cộng dồn được`
  }
  if (kind === "TIME_WINDOW") return "Khung giờ cố định, nhiều lượt"
  return "Giảm tiền trực tiếp"
}
