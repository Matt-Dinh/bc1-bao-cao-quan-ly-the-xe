import { isDay, parkingSites, shiftDay, vnNow, vnToday } from "./parking-model"

export const subscriptionFeeVehicles = [
  { code: "CAR", vehicle: "Ô tô", energy: "Xăng/dầu", label: "Ô tô (xăng/dầu)" },
  { code: "ELECTRIC_CAR", vehicle: "Ô tô", energy: "Điện", label: "Ô tô điện" },
  { code: "MOTORBIKE", vehicle: "Xe máy", energy: "Xăng/dầu", label: "Xe máy (xăng/dầu)" },
  { code: "ELECTRIC_MOTORBIKE", vehicle: "Xe máy", energy: "Điện", label: "Xe máy điện" },
  { code: "BICYCLE", vehicle: "Xe đạp", energy: "Không động cơ", label: "Xe đạp thường" },
  { code: "ELECTRIC_BICYCLE", vehicle: "Xe đạp", energy: "Điện", label: "Xe đạp điện" },
] as const

export type SubscriptionFeeVehicleCode = typeof subscriptionFeeVehicles[number]["code"]

export const subscriptionFeeGroups = [
  "Cư dân",
  "Gian hàng",
  "Khối văn phòng",
  "Đơn vị cung cấp dịch vụ",
  "CBNV BQL",
  "Xe kích cầu",
  "Nội bộ",
] as const

export type SubscriptionFeeGroup = typeof subscriptionFeeGroups[number]

export const subscriptionFeeStatuses = [
  "Đang áp dụng",
  "Sắp áp dụng",
  "Hết hiệu lực",
  "Ngưng hoạt động",
] as const

export type SubscriptionFeeStatus = typeof subscriptionFeeStatuses[number]

export const subscriptionFeeVatOptions = [0, 5, 8, 10] as const

export const subscriptionFeeCodePattern = /^[A-Za-z0-9_-]{1,50}$/

export interface SubscriptionFeeRule {
  id: string
  code: string
  name: string
  siteId: string
  group: SubscriptionFeeGroup
  vehicleCode: SubscriptionFeeVehicleCode
  monthlyFee: number
  vatRate: number
  from: string
  until: string
  active: boolean
  note: string
  updatedAt: number
  updatedBy: string
}

const vehicleLabelMap = new Map<string, string>(
  subscriptionFeeVehicles.map((item) => [item.code, item.label]),
)
const validVehicleCodes = new Set<string>(subscriptionFeeVehicles.map((item) => item.code))
const validGroups = new Set<string>(subscriptionFeeGroups)
const validVatRates = new Set<number>(subscriptionFeeVatOptions)

export function subscriptionFeeVehicleLabel(code: string): string {
  return vehicleLabelMap.get(code) ?? code
}

export function subscriptionFeeStatus(
  rule: Pick<SubscriptionFeeRule, "active" | "from" | "until">,
  day = vnToday(),
): SubscriptionFeeStatus {
  if (!rule.active) return "Ngưng hoạt động"
  if (rule.until && day > rule.until) return "Hết hiệu lực"
  if (rule.from > day) return "Sắp áp dụng"
  return "Đang áp dụng"
}

export function subscriptionFeeTaxSplit(
  monthlyFee: number,
  vatRate: number,
): { net: number; vat: number } {
  const safeFee = Math.max(0, Math.round(monthlyFee))
  const net = vatRate > 0 ? Math.round(safeFee / (1 + vatRate / 100)) : safeFee
  return { net, vat: safeFee - net }
}

export function subscriptionFeesOverlapInTime(
  a: Pick<SubscriptionFeeRule, "from" | "until">,
  b: Pick<SubscriptionFeeRule, "from" | "until">,
): boolean {
  return (!b.until || a.from <= b.until) && (!a.until || b.from <= a.until)
}

export function findSubscriptionFeeConflict(
  candidate: Pick<
    SubscriptionFeeRule,
    "id" | "siteId" | "group" | "vehicleCode" | "from" | "until" | "active"
  >,
  rules: readonly SubscriptionFeeRule[],
  ignoreId?: string,
): SubscriptionFeeRule | null {
  if (!candidate.active) return null
  const skipId = ignoreId ?? candidate.id
  for (const other of rules) {
    if (!other.active || other.id === skipId) continue
    if (
      other.siteId === candidate.siteId &&
      other.group === candidate.group &&
      other.vehicleCode === candidate.vehicleCode &&
      subscriptionFeesOverlapInTime(candidate, other)
    ) {
      return other
    }
  }
  return null
}

export function validateSubscriptionFeeRule(
  candidate: SubscriptionFeeRule,
  existing: readonly SubscriptionFeeRule[],
  allowedSiteIds: ReadonlySet<string>,
  ignoreId?: string,
): string {
  const code = candidate.code.trim().toUpperCase()
  const name = candidate.name.trim()
  const skipId = ignoreId ?? candidate.id

  if (!subscriptionFeeCodePattern.test(code)) {
    return "Mã biểu phí chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới (tối đa 50 ký tự)."
  }
  if (
    existing.some(
      (item) => item.id !== skipId && item.code.trim().toUpperCase() === code,
    )
  ) {
    return `Mã biểu phí ${code} đã tồn tại.`
  }
  if (!name || name.length > 255) {
    return "Vui lòng nhập tên biểu phí (tối đa 255 ký tự)."
  }
  if (!candidate.siteId || !allowedSiteIds.has(candidate.siteId)) {
    return "Vui lòng chọn bãi xe thuộc phạm vi phân quyền."
  }
  if (!validGroups.has(candidate.group)) {
    return "Vui lòng chọn nhóm thuê bao hợp lệ."
  }
  if (!validVehicleCodes.has(candidate.vehicleCode)) {
    return "Vui lòng chọn loại phương tiện hợp lệ."
  }
  if (
    !Number.isSafeInteger(candidate.monthlyFee) ||
    candidate.monthlyFee < 0 ||
    candidate.monthlyFee > 100_000_000
  ) {
    return "Đơn giá / tháng phải là số nguyên từ 0 đến 100.000.000 ₫."
  }
  if (!validVatRates.has(candidate.vatRate)) {
    return "Thuế suất VAT phải là 0%, 5%, 8% hoặc 10%."
  }
  if (!isDay(candidate.from)) {
    return "Vui lòng chọn ngày hiệu lực hợp lệ."
  }
  if (candidate.until && (!isDay(candidate.until) || candidate.until < candidate.from)) {
    return "Ngày kết thúc hiệu lực phải sau hoặc bằng ngày bắt đầu."
  }
  if (candidate.note.length > 500) {
    return "Ghi chú tối đa 500 ký tự."
  }

  const conflict = findSubscriptionFeeConflict(candidate, existing, skipId)
  if (conflict) {
    const conflictPeriod = conflict.until
      ? `${conflict.from.split("-").reverse().join("/")} – ${conflict.until.split("-").reverse().join("/")}`
      : `từ ${conflict.from.split("-").reverse().join("/")}`
    return `Đã có biểu phí ${conflict.code} (${conflict.name}) đang trùng thời gian hiệu lực (${conflictPeriod}) cho cùng bãi xe, nhóm thuê bao "${candidate.group}" và phương tiện "${subscriptionFeeVehicleLabel(candidate.vehicleCode)}".`
  }

  return ""
}

const seedFeeTemplates: ReadonlyArray<{
  suffix: string
  group: SubscriptionFeeGroup
  vehicleCode: SubscriptionFeeVehicleCode
  monthlyFee: number
  vatRate: number
  note: string
}> = [
  {
    suffix: "CD-OTO",
    group: "Cư dân",
    vehicleCode: "CAR",
    monthlyFee: 1250000,
    vatRate: 10,
    note: "Đơn giá chuẩn ô tô xăng/dầu cư dân theo tháng.",
  },
  {
    suffix: "CD-OTO-D",
    group: "Cư dân",
    vehicleCode: "ELECTRIC_CAR",
    monthlyFee: 1000000,
    vatRate: 10,
    note: "Chính sách ưu đãi ô tô điện cư dân.",
  },
  {
    suffix: "CD-XM",
    group: "Cư dân",
    vehicleCode: "MOTORBIKE",
    monthlyFee: 45000,
    vatRate: 10,
    note: "Đơn giá chuẩn xe máy xăng/dầu cư dân.",
  },
  {
    suffix: "CD-XM-D",
    group: "Cư dân",
    vehicleCode: "ELECTRIC_MOTORBIKE",
    monthlyFee: 45000,
    vatRate: 10,
    note: "Đơn giá xe máy điện cư dân.",
  },
  {
    suffix: "CD-XD",
    group: "Cư dân",
    vehicleCode: "BICYCLE",
    monthlyFee: 25000,
    vatRate: 10,
    note: "Đơn giá xe đạp thường cư dân.",
  },
  {
    suffix: "GH-OTO",
    group: "Gian hàng",
    vehicleCode: "CAR",
    monthlyFee: 1650000,
    vatRate: 10,
    note: "Áp dụng theo hợp đồng thuê gian hàng TTTM.",
  },
  {
    suffix: "GH-XM",
    group: "Gian hàng",
    vehicleCode: "MOTORBIKE",
    monthlyFee: 80000,
    vatRate: 10,
    note: "Áp dụng cho nhân viên gian hàng TTTM.",
  },
  {
    suffix: "VP-OTO",
    group: "Khối văn phòng",
    vehicleCode: "CAR",
    monthlyFee: 1800000,
    vatRate: 10,
    note: "Đơn giá khối văn phòng theo tháng.",
  },
  {
    suffix: "VP-OTO-D",
    group: "Khối văn phòng",
    vehicleCode: "ELECTRIC_CAR",
    monthlyFee: 1500000,
    vatRate: 10,
    note: "Đơn giá ô tô điện khối văn phòng.",
  },
  {
    suffix: "VP-XM",
    group: "Khối văn phòng",
    vehicleCode: "MOTORBIKE",
    monthlyFee: 100000,
    vatRate: 10,
    note: "Đơn giá xe máy khối văn phòng.",
  },
  {
    suffix: "CBNV-OTO-D",
    group: "CBNV BQL",
    vehicleCode: "ELECTRIC_CAR",
    monthlyFee: 0,
    vatRate: 0,
    note: "Miễn phí theo chế độ CBNV Ban quản lý.",
  },
  {
    suffix: "CBNV-XM",
    group: "CBNV BQL",
    vehicleCode: "MOTORBIKE",
    monthlyFee: 0,
    vatRate: 0,
    note: "Miễn phí theo chế độ CBNV Ban quản lý.",
  },
]

export function seedSubscriptionFeeRules(today = vnToday()): SubscriptionFeeRule[] {
  const from = "2026-09-01"
  const updatedAt = vnNow()
  const rules: SubscriptionFeeRule[] = []

  for (const site of parkingSites) {
    const siteTag = site.id.replace(":", "")
    const estateOffset = site.estate === "B" ? 100000 : site.estate === "C" ? -50000 : 0
    for (const tpl of seedFeeTemplates) {
      const fee =
        tpl.monthlyFee === 0
          ? 0
          : tpl.vehicleCode === "CAR" || tpl.vehicleCode === "ELECTRIC_CAR"
            ? Math.max(0, tpl.monthlyFee + estateOffset)
            : tpl.monthlyFee
      const code = `BPTB-${siteTag}-${tpl.suffix}`
      rules.push({
        id: code,
        code,
        name: `${tpl.group} · ${subscriptionFeeVehicleLabel(tpl.vehicleCode)}`,
        siteId: site.id,
        group: tpl.group,
        vehicleCode: tpl.vehicleCode,
        monthlyFee: fee,
        vatRate: tpl.vatRate,
        from,
        until: "",
        active: true,
        note: tpl.note,
        updatedAt,
        updatedBy: "Ban vận hành",
      })
    }
  }

  // Sắp áp dụng: khung giá mới cho xe đạp điện cư dân tại A:0
  rules.push({
    id: "BPTB-A0-CD-XD-D-UPCOMING",
    code: "BPTB-A0-CD-XD-D-UPCOMING",
    name: "Cư dân · Xe đạp điện (kỳ tới)",
    siteId: "A:0",
    group: "Cư dân",
    vehicleCode: "ELECTRIC_BICYCLE",
    monthlyFee: 30000,
    vatRate: 10,
    from: shiftDay(today, 15),
    until: "",
    active: true,
    note: "Biểu phí dự kiến áp dụng cho xe đạp điện cư dân.",
    updatedAt,
    updatedBy: "Ban vận hành",
  })

  // Ngưng hoạt động: khung giá thử nghiệm cũ trên A:0
  rules.push({
    id: "BPTB-A0-NB-OTO-OLD",
    code: "BPTB-A0-NB-OTO-OLD",
    name: "Nội bộ · Ô tô (xăng/dầu) (đã ngưng)",
    siteId: "A:0",
    group: "Nội bộ",
    vehicleCode: "CAR",
    monthlyFee: 950000,
    vatRate: 10,
    from: "2026-08-01",
    until: "2026-08-31",
    active: false,
    note: "Khung giá cũ đã ngưng sử dụng.",
    updatedAt,
    updatedBy: "Ban vận hành",
  })

  return rules
}

export function normalizeSubscriptionFees(
  raw?: readonly SubscriptionFeeRule[],
): SubscriptionFeeRule[] {
  if (!Array.isArray(raw)) return seedSubscriptionFeeRules()
  return raw.map((item) => ({
    ...item,
    code: String(item.code ?? "").trim().toUpperCase(),
    name: String(item.name ?? "").trim(),
    siteId: String(item.siteId ?? ""),
    group: validGroups.has(item.group) ? item.group : "Cư dân",
    vehicleCode: validVehicleCodes.has(item.vehicleCode) ? item.vehicleCode : "CAR",
    monthlyFee: Number.isFinite(Number(item.monthlyFee))
      ? Math.max(0, Math.round(Number(item.monthlyFee)))
      : 0,
    vatRate: validVatRates.has(Number(item.vatRate)) ? Number(item.vatRate) : 10,
    from: String(item.from ?? ""),
    until: String(item.until ?? ""),
    active: Boolean(item.active),
    note: String(item.note ?? ""),
    updatedAt: Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : vnNow(),
    updatedBy: String(item.updatedBy ?? ""),
  }))
}
