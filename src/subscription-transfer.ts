import { date, estates, normalize, today } from "./data"
import type { OperationState } from "./operations-model"
import { lookupCardStatus } from "./report-model"
import {
  assignedCard,
  controlRequiresPlate,
  customerSubscriptionGroup,
  directoryOf,
  managementParks,
  profileRfidVehicle,
  profileUsesCard,
  registrationForCard,
  saveSubscriberRegistration,
  subscriberCards,
  subscriberEnergies,
  subscriberInput,
  subscriberRequiresCard,
  subscriptionCardState,
  subscriptionGroupWarnings,
  subscriptionIdentificationMissing,
  subscriptionPlateControlConflict,
  subscriptionPlateMode,
} from "./subscription-model"
import type {
  ManagedCustomer,
  ManagedService,
  ManagedVehicle,
  SubscriberInput,
  SubscriptionDirectory,
  SubscriptionLot,
} from "./subscription-model"
import { energyOptions, vehicleVariantLabel } from "./vehicle-energy"

export interface SubscriptionImportRawRow {
  rowNumber: number
  code: string
  owner: string
  members: string
  parks: string
  services: string
  lotStates?: string
  plates: string
  noPlateEnergy: string
  cardId: string
  cardPark: string
  from: string
  to: string
  note: string
}

export interface SubscriptionImportCheckedRow extends SubscriptionImportRawRow {
  mode: "Tạo mới" | "Cập nhật"
  ownerLabel: string
  membersLabel: string
  platesLabel: string
  lotsLabel: string
  cardLabel: string
  input?: SubscriberInput
  error: string
}

const sanitizeExcelCell = (value: string) =>
  /^[=+\-@]/.test(value) ? `'${value}` : value

const formatTimestamp = (value?: string) =>
  value
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : ""

const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "D")
    .toUpperCase()
    .replace(/[.\-\s·–—,/():;]+/g, "")

const splitList = (value: string) =>
  value
    .split(/[;\n|]+/)
    .map((item) => item.trim())
    .filter(Boolean)

const splitPlates = (value: string) =>
  value
    .split(/[;,\n|]+/)
    .map((item) => item.trim())
    .filter(Boolean)

/** Parse YYYY-MM-DD or DD/MM/YYYY or DD-MM-YYYY into canonical YYYY-MM-DD. */
export function parseImportDate(raw: string): string {
  const value = raw.trim()
  if (!value) return ""
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value)
  if (iso) {
    const out = `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`
    return Number.isFinite(Date.parse(out)) && new Date(out).toISOString().slice(0, 10) === out
      ? out
      : "__invalid__"
  }
  const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(value)
  if (dmy) {
    const out = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`
    return Number.isFinite(Date.parse(out)) && new Date(out).toISOString().slice(0, 10) === out
      ? out
      : "__invalid__"
  }
  return "__invalid__"
}

function resolveCustomer(
  directory: SubscriptionDirectory,
  estateId: string,
  token: string,
): ManagedCustomer | undefined {
  const trimmed = token.trim()
  if (!trimmed) return undefined
  const needle = normalize(trimmed)
  const inEstate = directory.customers.filter((c) => c.estate === estateId)
  return (
    inEstate.find((c) => normalize(c.id) === needle) ||
    inEstate.find((c) => c.phone && normalize(c.phone) === needle) ||
    inEstate.find((c) => normalize(c.name) === needle)
  )
}

function resolveEstatePark(estateId: string, token: string) {
  const trimmed = token.trim()
  if (!trimmed) return undefined
  const estateParks = managementParks.filter((p) => p.estate === estateId)
  const exact = estateParks.find((p) => p.id === trimmed)
  if (exact) return exact
  const needle = normalizeText(trimmed)
  return estateParks.find(
    (p) => normalizeText(p.park) === needle || normalizeText(p.label) === needle,
  )
}

function resolveService(
  directory: SubscriptionDirectory,
  token: string,
  parkId?: string,
): ManagedService | undefined {
  const trimmed = token.trim()
  if (!trimmed) return undefined
  const needle = normalizeText(trimmed)
  const candidates = directory.services.filter(
    (s) => s.category === "Thuê bao" && (!parkId || s.parkIds.includes(parkId)),
  )
  return (
    candidates.find((s) => normalize(s.id) === normalize(trimmed)) ||
    candidates.find((s) => normalizeText(s.name) === needle)
  )
}

function resolveVehicle(
  directory: SubscriptionDirectory,
  estateId: string,
  token: string,
): ManagedVehicle | undefined {
  const trimmed = token.trim()
  if (!trimmed) return undefined
  const needle = normalize(trimmed)
  const inEstate = directory.vehicles.filter((v) => v.estate === estateId)
  return (
    inEstate.find((v) => normalize(v.id) === needle) ||
    inEstate.find((v) => normalize(v.plate) === needle) ||
    inEstate.find((v) => v.rfid && normalize(v.rfid) === needle)
  )
}

function resolveNoPlateEnergy(vehicle: string, raw: string): string {
  const trimmed = raw.trim()
  const allowed = energyOptions(vehicle)
  if (!trimmed) return allowed[0] || ""
  const needle = normalizeText(trimmed)
  if (needle.includes("DIEN") || needle.includes("ĐIỆN")) return "Điện"
  if (needle.includes("KHONGDONGCO") || needle.includes("THUONG") || needle.includes("THƯỜNG")) {
    return allowed.includes("Không động cơ") ? "Không động cơ" : "Xăng/dầu"
  }
  if (needle.includes("XANG") || needle.includes("DAU")) return "Xăng/dầu"
  return allowed.find((e) => normalizeText(e) === needle) || trimmed
}

/** Export currently filtered subscriptions into clean Vietnamese Excel rows. */
export function buildSubscriptionExportRows(
  state: OperationState,
  ids: string[],
): Record<string, string>[] {
  const directory = directoryOf(state)
  const customers = new Map(directory.customers.map((row) => [row.id, row]))
  const vehicles = new Map(directory.vehicles.map((row) => [row.id, row]))
  const services = new Map(directory.services.map((row) => [row.id, row]))
  const profiles = new Map(directory.profiles.map((row) => [row.id, row]))
  const subscriptions = new Map(state.subscriptions.map((row) => [row.id, row]))
  const cards = subscriberCards(state)

  return ids
    .map((id) => {
      const sub = subscriptions.get(id)
      const profile = profiles.get(id)
      if (!sub || !profile) return null
      const owner = customers.get(profile.customerId)
      const card = cards.get(id)
      const estateName = estates.find((e) => e.id === profile.estate)?.name || profile.estate
      const memberNames = profile.members
        .map((memberId) => {
          const member = customers.get(memberId)
          return member ? `${member.name} (${member.id})` : memberId
        })
        .join("; ")
      const vehicleText = profile.anyPlate
        ? `${profile.vehicle} · mọi xe (VIP)`
        : subscriberEnergies(directory, profile)
            .map((energy) =>
              !energy || energy === "Chưa xác định"
                ? `${profile.vehicle} (chưa phân loại)`
                : vehicleVariantLabel(profile.vehicle, energy),
            )
            .join("; ")
      const plateText = profile.anyPlate
        ? "Không giới hạn biển số"
        : profile.noPlate
          ? "Xe không có biển số"
          : profile.vehicleIds
              .map((vehicleId) => vehicles.get(vehicleId)?.plate || vehicleId)
              .join(", ")
      const rfid = profileRfidVehicle(directory, profile)?.rfid || ""
      const parksText = profile.lots
        .map((lot) => managementParks.find((p) => p.id === lot.parkId)?.park || lot.parkId)
        .join("; ")
      const servicesText = profile.lots
        .map((lot) => services.get(lot.serviceId)?.name || lot.serviceId)
        .join("; ")
      const lotStatusText = profile.lots
        .map((lot) => (lot.active ? "Đang áp dụng" : "Tạm ngừng"))
        .join("; ")
      const warnings = [
        ...subscriptionGroupWarnings(state, id),
        ...(subscriptionIdentificationMissing(state, id) ? ["Thiếu nhận diện"] : []),
        ...(subscriptionPlateControlConflict(state, id) ? ["Gói chưa phù hợp"] : []),
      ].join("; ")

      const row: Record<string, string> = {
        "Mã thuê bao": sub.id,
        "Loại thuê bao": sub.type,
        "Trạng thái thuê bao": profile.status,
        "Công ty PnL": estateName,
        "Chủ thuê bao": owner?.name || sub.owner,
        "Mã khách hàng": profile.customerId,
        "Số điện thoại": owner?.phone || sub.phone,
        "Nhóm thuê bao": sub.type === "VIP" ? "—" : customerSubscriptionGroup(owner),
        "Thành viên": memberNames || "—",
        "Loại phương tiện": vehicleText,
        "Chế độ biển số": subscriptionPlateMode(profile),
        "Biển số": plateText || "—",
        "Mô tả xe": profile.vehicleDescription || "—",
        "Mã thẻ RFID": rfid || "—",
        "Bãi xe": parksText || "—",
        "Dịch vụ": servicesText || "—",
        "Trạng thái áp dụng bãi": lotStatusText || "—",
        "Hiệu lực từ": date(sub.effectiveFrom),
        "Hiệu lực đến": sub.expiry ? date(sub.expiry) : "Không giới hạn",
        "Nguồn": profile.source || "Hệ thống",
        "Mã thẻ": card?.id || "Chưa cấp thẻ",
        "Trạng thái thẻ": card ? lookupCardStatus(card, today) : "—",
        "Tình trạng cấp thẻ": subscriptionCardState(
          sub,
          card,
          subscriberRequiresCard(directory, profile),
        ),
        "Căn hộ": owner?.apartment || "—",
        "Số hợp đồng": sub.contract || "—",
        "Hợp đồng đến": sub.contractEnd ? date(sub.contractEnd) : "—",
        "Cảnh báo": warnings || "—",
        "Ghi chú": profile.note || "",
        "Người tạo": profile.createdBy || "",
        "Ngày tạo": formatTimestamp(profile.createdAt),
        "Người cập nhật": profile.updatedBy || "",
        "Cập nhật cuối": formatTimestamp(profile.updatedAt),
      }
      return Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, sanitizeExcelCell(v)]),
      )
    })
    .filter((row): row is Record<string, string> => row !== null)
}

/** Pick cell value from an uploaded Excel/CSV record supporting flexible Vietnamese header names. */
function pickCell(record: Record<string, unknown>, keys: string[]): string {
  const entries = Object.entries(record)
  for (const key of keys) {
    const needle = normalizeText(key)
    const found = entries.find(([header]) => normalizeText(header) === needle)
    if (found && String(found[1] ?? "").trim()) return String(found[1]).trim()
  }
  return ""
}

export function parseSubscriptionImportRecords(
  records: Record<string, unknown>[],
): SubscriptionImportRawRow[] {
  return records
    .map((record, index) => ({
      rowNumber: index + 2,
      code: pickCell(record, ["Mã thuê bao", "Mã thuê bao (để trống = tạo mới)", "Code"]),
      owner: pickCell(record, ["Chủ thuê bao", "Chủ thuê bao (Mã KH hoặc SĐT)", "Mã khách hàng"]),
      members: pickCell(record, ["Thành viên", "Thành viên (Mã KH, cách nhau dấu ;)"]),
      parks: pickCell(record, ["Bãi xe", "Bãi xe áp dụng"]),
      services: pickCell(record, ["Dịch vụ", "Gói dịch vụ", "Mã dịch vụ"]),
      lotStates: pickCell(record, ["Trạng thái áp dụng bãi", "Trạng thái bãi"]),
      plates: pickCell(record, ["Biển số", "Biển số (hoặc Không biển số / Không giới hạn)"]),
      noPlateEnergy: pickCell(record, ["Loại phương tiện không biển", "Năng lượng không biển"]),
      cardId: pickCell(record, ["Mã thẻ", "Thẻ đăng ký"]),
      cardPark: pickCell(record, ["Kho lấy thẻ", "Bãi cấp thẻ"]),
      from: pickCell(record, ["Hiệu lực từ", "Từ ngày"]),
      to: pickCell(record, ["Hiệu lực đến", "Đến ngày"]),
      note: pickCell(record, ["Ghi chú", "Mô tả"]),
    }))
    .filter((row) =>
      Boolean(
        row.code ||
          row.owner ||
          row.parks ||
          row.services ||
          row.plates ||
          row.cardId ||
          row.from ||
          row.to,
      ),
    )
}

export function validateSubscriptionImportRows(
  state: OperationState,
  estateId: string,
  rows: SubscriptionImportRawRow[],
): SubscriptionImportCheckedRow[] {
  let workingState = state
  return rows.map((row): SubscriptionImportCheckedRow => {
    const directory = directoryOf(workingState)
    const existingSub = row.code
      ? workingState.subscriptions.find((s) => normalize(s.id) === normalize(row.code))
      : undefined
    const existingProfile = existingSub
      ? directory.profiles.find((p) => p.id === existingSub.id)
      : undefined
    const mode: "Tạo mới" | "Cập nhật" = row.code ? "Cập nhật" : "Tạo mới"

    const base: SubscriptionImportCheckedRow = {
      ...row,
      mode,
      ownerLabel: row.owner || "—",
      membersLabel: row.members || "—",
      platesLabel: row.plates || "—",
      lotsLabel: [row.parks, row.services].filter(Boolean).join(" · ") || "—",
      cardLabel: row.cardId || "—",
      error: "",
    }

    if (!estates.some((e) => e.id === estateId)) {
      return { ...base, error: "Chọn công ty PnL hợp lệ trước khi nhập tệp." }
    }
    if (row.code && (!existingSub || !existingProfile)) {
      return { ...base, error: `Không tìm thấy thuê bao mã “${row.code}” để cập nhật.` }
    }
    if (existingProfile && existingProfile.estate !== estateId) {
      return {
        ...base,
        error: `Thuê bao ${existingProfile.id} không thuộc công ty PnL đang chọn.`,
      }
    }

    const baseInput = existingSub ? subscriberInput(workingState, existingSub.id) : undefined
    const owner = row.owner
      ? resolveCustomer(directory, estateId, row.owner)
      : baseInput
        ? directory.customers.find((c) => c.id === baseInput.customerId)
        : undefined
    if (!owner) {
      return {
        ...base,
        error: `Không tìm thấy chủ thuê bao “${row.owner || "(trống)"}” trong công ty PnL đã chọn.`,
      }
    }
    base.ownerLabel = `${owner.name} (${owner.id})`

    const memberIds: string[] = []
    if (row.members.trim()) {
      for (const token of splitList(row.members)) {
        const member = resolveCustomer(directory, estateId, token)
        if (!member) {
          return {
            ...base,
            error: `Không tìm thấy thành viên “${token}” trong công ty PnL đã chọn.`,
          }
        }
        memberIds.push(member.id)
      }
    } else if (baseInput && !row.members) {
      memberIds.push(...baseInput.members)
    }
    base.membersLabel = memberIds.length
      ? memberIds
          .map((id) => directory.customers.find((c) => c.id === id)?.name || id)
          .join(", ")
      : "—"

    const parkTokens = splitList(row.parks)
    const serviceTokens = splitList(row.services)
    const stateTokens = splitList(row.lotStates || "")
    let lots: SubscriptionLot[] = []
    if (parkTokens.length) {
      for (let i = 0; i < parkTokens.length; i++) {
        const parkRaw = parkTokens[i]
        let parkToken = parkRaw
        let svcToken = serviceTokens.length === 1 ? serviceTokens[0] : serviceTokens[i] || ""
        if (parkRaw.includes(":") && !managementParks.some((p) => p.id === parkRaw)) {
          const [pPart, ...sParts] = parkRaw.split(":")
          parkToken = pPart.trim()
          if (!svcToken) svcToken = sParts.join(":").trim()
        }
        const park = resolveEstatePark(estateId, parkToken)
        if (!park) {
          return {
            ...base,
            error: `Không tìm thấy bãi xe “${parkToken}” thuộc công ty PnL đã chọn.`,
          }
        }
        const service = resolveService(directory, svcToken, park.id)
        if (!service) {
          return {
            ...base,
            error: `Không tìm thấy gói dịch vụ thuê bao “${svcToken || "(trống)"}” áp dụng tại ${park.park}.`,
          }
        }
        const stateToken = normalizeText(stateTokens[i] || "")
        const active = stateToken
          ? !(stateToken.includes("TAMNGUNG") || stateToken === "FALSE" || stateToken === "0")
          : true
        lots.push({ parkId: park.id, serviceId: service.id, active })
      }
    } else if (baseInput) {
      lots = baseInput.lots.map((l) => ({ ...l }))
    } else {
      return { ...base, error: "Cần ít nhất một bãi xe và gói dịch vụ áp dụng." }
    }

    const firstService = directory.services.find((s) => s.id === lots[0]?.serviceId)
    const vehicle = firstService?.vehicle || baseInput?.vehicle || "Ô tô"
    base.lotsLabel = lots
      .map((lot) => {
        const parkName = managementParks.find((p) => p.id === lot.parkId)?.park || lot.parkId
        const svcName = directory.services.find((s) => s.id === lot.serviceId)?.name || lot.serviceId
        return `${parkName}: ${svcName}${lot.active ? "" : " (Tạm ngừng)"}`
      })
      .join("; ")

    const parsedFrom = row.from ? parseImportDate(row.from) : baseInput?.from || today
    const parsedTo = row.to ? parseImportDate(row.to) : baseInput ? baseInput.to : ""
    if (parsedFrom === "__invalid__" || parsedTo === "__invalid__") {
      return { ...base, error: "Định dạng ngày hiệu lực không hợp lệ (dùng YYYY-MM-DD hoặc DD/MM/YYYY)." }
    }

    const currentCard = existingSub ? assignedCard(workingState, existingSub.id) : undefined
    const requestedCardId = row.cardId.trim()
    const cardRecord = requestedCardId
      ? workingState.cards.find((c) => normalize(c.id) === normalize(requestedCardId))
      : undefined
    if (requestedCardId && !cardRecord) {
      return { ...base, error: `Không tìm thấy mã thẻ “${requestedCardId}” trong hệ thống.` }
    }
    const cardParkObj = row.cardPark
      ? resolveEstatePark(estateId, row.cardPark)
      : cardRecord
        ? managementParks.find(
            (p) => p.estate === cardRecord.estate && p.park === cardRecord.park,
          )
        : managementParks.find((p) => p.id === lots.find((l) => l.active)?.parkId)
    if (requestedCardId && !cardParkObj) {
      return { ...base, error: `Kho lấy thẻ “${row.cardPark || "(trống)"}” không hợp lệ.` }
    }
    base.cardLabel = cardRecord?.id || currentCard?.id || "Chưa cấp thẻ"

    const plateNorm = normalizeText(row.plates)
    const keepExistingPlates = !row.plates.trim() && !!baseInput && !cardRecord
    const isNoPlate = keepExistingPlates
      ? baseInput.noPlate
      : plateNorm === "KHONGBIENSO" ||
        plateNorm === "XEKHONGBIENSO" ||
        plateNorm === "NOPLATE"
    const isAnyPlate = keepExistingPlates
      ? baseInput.anyPlate
      : plateNorm === "KHONGGIOIHAN" ||
        plateNorm === "KHONGGIOIHANBIENSO" ||
        plateNorm === "ANYPLATE"

    const vehicleIds: string[] = []
    if (keepExistingPlates) {
      vehicleIds.push(...baseInput.vehicleIds)
    } else if (!isNoPlate && !isAnyPlate && row.plates.trim()) {
      for (const token of splitPlates(row.plates)) {
        const found = resolveVehicle(directory, estateId, token)
        if (!found) {
          return {
            ...base,
            error: `Không tìm thấy xe có biển số/mã “${token}” trong Danh sách xe của công ty PnL.`,
          }
        }
        vehicleIds.push(found.id)
      }
    }

    const draftInput: SubscriberInput = registrationForCard(workingState, {
      id: existingSub?.id || "",
      estate: estateId,
      customerId: owner.id,
      members: memberIds,
      vehicleIds,
      vehicle,
      noPlate: isNoPlate,
      anyPlate: isAnyPlate,
      energy: isNoPlate
        ? row.noPlateEnergy
          ? resolveNoPlateEnergy(vehicle, row.noPlateEnergy)
          : baseInput?.energy || resolveNoPlateEnergy(vehicle, "")
        : undefined,
      lots,
      status: existingProfile?.status ?? "Đang hoạt động",
      type: cardRecord?.type === "VIP" || existingSub?.type === "VIP" ? "VIP" : "Thuê bao tháng",
      group: "",
      contract: "",
      contractEnd: "",
      from: parsedFrom,
      to: parsedTo,
      note: row.note || baseInput?.note || "",
      cardId: currentCard ? "" : cardRecord?.id || "",
      cardParkId: currentCard ? "" : cardParkObj?.id || "",
      cardReason: "Cấp thẻ khi nhập danh sách thuê bao",
    })

    base.platesLabel = draftInput.anyPlate
      ? "Không giới hạn biển số (VIP)"
      : draftInput.noPlate
        ? `Xe không có biển số (${draftInput.energy || "—"})`
        : draftInput.vehicleIds
            .map((id) => directory.vehicles.find((v) => v.id === id)?.plate || id)
            .join(", ") || "—"

    try {
      workingState = saveSubscriberRegistration(workingState, draftInput, {
        auditAction: "Nhập từ tệp",
        auditReason: "Kiểm tra nhập hàng loạt",
      })
      return { ...base, input: draftInput, error: "" }
    } catch (caught) {
      return {
        ...base,
        error: caught instanceof Error ? caught.message : "Dữ liệu không hợp lệ.",
      }
    }
  })
}

export function applySubscriptionImportRows(
  state: OperationState,
  estateId: string,
  rows: SubscriptionImportRawRow[],
  fileName: string,
): {
  state: OperationState
  checked: SubscriptionImportCheckedRow[]
  imported: number
  created: number
  updated: number
  skipped: number
} {
  const checked = validateSubscriptionImportRows(state, estateId, rows)
  let next = state
  let created = 0
  let updated = 0
  let skipped = 0
  for (const row of checked) {
    if (row.error || !row.input) {
      skipped++
      continue
    }
    next = saveSubscriberRegistration(next, row.input, {
      auditAction: "Nhập từ tệp",
      auditReason: `Nhập từ tệp ${fileName || "Excel"} (dòng ${row.rowNumber})`,
    })
    if (row.mode === "Cập nhật") updated++
    else created++
  }
  return {
    state: next,
    checked,
    imported: created + updated,
    created,
    updated,
    skipped,
  }
}

/** Generate ready-to-import template rows based on actual available records in the estate. */
export function buildSubscriptionImportTemplateRows(
  state: OperationState,
  estateId: string,
): Record<string, string>[] {
  const directory = directoryOf(state)
  const usedVehicleIds = new Set(
    directory.profiles
      .filter((p) => p.status !== "Đã hủy")
      .flatMap((p) => p.vehicleIds),
  )
  const estateCustomers = directory.customers.filter(
    (c) => c.estate === estateId && c.active && (c.group !== "Cư dân" || !!c.apartment),
  )
  const owner = estateCustomers[0]
  const member = estateCustomers.find((c) => c.id !== owner?.id)
  const estateParks = managementParks.filter((p) => p.estate === estateId)
  const park1 = estateParks[0]
  const park2 = estateParks[1]
  const freeCar = directory.vehicles.find(
    (v) => v.estate === estateId && v.active && v.vehicle === "Ô tô" && !usedVehicleIds.has(v.id),
  )
  const bikeService = directory.services.find(
    (s) =>
      s.active &&
      s.category === "Thuê bao" &&
      s.vehicle === "Xe đạp" &&
      (!s.energy || s.energy === "Không động cơ") &&
      !controlRequiresPlate(s.control) &&
      (!park1 || s.parkIds.includes(park1.id)) &&
      profileUsesCard(directory, { lots: [{ parkId: park1?.id || "", serviceId: s.id, active: true }] }),
  )
  const carService = directory.services.find(
    (s) =>
      s.active &&
      s.category === "Thuê bao" &&
      s.vehicle === "Ô tô" &&
      (!park1 || s.parkIds.includes(park1.id)) &&
      (!freeCar?.energy || !s.energy || s.energy === freeCar.energy),
  )
  const bikeCard = park1
    ? state.cards.find(
        (c) =>
          c.status === "Trong kho" &&
          !c.subscription &&
          c.estate === estateId &&
          c.park === park1.park &&
          c.type === "Thuê bao tháng" &&
          c.vehicle === "Xe đạp" &&
          c.technology !== "Thẻ UHF",
      )
    : undefined
  const carCard = park1
    ? state.cards.find(
        (c) =>
          c.status === "Trong kho" &&
          !c.subscription &&
          c.estate === estateId &&
          c.park === park1.park &&
          c.type === "Thuê bao tháng" &&
          c.vehicle === "Ô tô" &&
          c.technology !== "Thẻ UHF",
      )
    : undefined

  return [
    {
      "Mã thuê bao (để trống = tạo mới)": "",
      "Chủ thuê bao (Mã KH hoặc SĐT)": owner?.id || "KH-00001",
      "Thành viên (Mã KH, cách nhau dấu ;)": member?.id || "",
      "Bãi xe": [park1?.park, park2?.park].filter(Boolean).join("; "),
      "Dịch vụ": bikeService?.id || "DV-TB-3",
      "Biển số (hoặc Không biển số / Không giới hạn)": "Không biển số",
      "Loại phương tiện không biển": "Xe đạp thường",
      "Mã thẻ": bikeCard?.id || "",
      "Kho lấy thẻ": park1?.park || "",
      "Hiệu lực từ": today,
      "Hiệu lực đến": "2026-12-31",
      "Ghi chú": "Nhập mẫu xe đạp không biển số",
    },
    {
      "Mã thuê bao (để trống = tạo mới)": "",
      "Chủ thuê bao (Mã KH hoặc SĐT)": member?.id || owner?.id || "KH-00002",
      "Thành viên (Mã KH, cách nhau dấu ;)": "",
      "Bãi xe": park1?.park || "",
      "Dịch vụ": carService?.id || "DV-TB-1",
      "Biển số (hoặc Không biển số / Không giới hạn)": freeCar?.plate || "30A-123.45",
      "Loại phương tiện không biển": "",
      "Mã thẻ": carCard?.id || "",
      "Kho lấy thẻ": park1?.park || "",
      "Hiệu lực từ": today,
      "Hiệu lực đến": "2026-12-31",
      "Ghi chú": "Nhập mẫu thuê bao ô tô",
    },
  ]
}

/** Generate 4 demo rows (valid + 1 invalid) so users can test batch import with 1 click. */
export function buildSubscriptionImportDemoRows(
  state: OperationState,
  estateId: string,
): SubscriptionImportRawRow[] {
  const directory = directoryOf(state)
  const estateCustomers = directory.customers.filter(
    (c) => c.estate === estateId && c.active && (c.group !== "Cư dân" || !!c.apartment),
  )
  const owner1 = estateCustomers[0]
  const owner2 = estateCustomers.find((c) => c.id !== owner1?.id) || owner1
  const member1 = estateCustomers.find((c) => c.id !== owner1?.id && c.id !== owner2?.id)
  const estateParks = managementParks.filter((p) => p.estate === estateId)
  const park1 = estateParks[0]
  const park2 = estateParks[1] || park1
  const bikeService = directory.services.find(
    (s) =>
      s.active &&
      s.category === "Thuê bao" &&
      s.vehicle === "Xe đạp" &&
      (!s.energy || s.energy === "Không động cơ") &&
      !controlRequiresPlate(s.control) &&
      park1 &&
      s.parkIds.includes(park1.id),
  )
  const vipNoPlateSvc = directory.services.find(
    (s) =>
      s.active &&
      s.category === "Thuê bao" &&
      s.vehicle === "Ô tô" &&
      !controlRequiresPlate(s.control) &&
      park1 &&
      s.parkIds.includes(park1.id) &&
      profileUsesCard(directory, { lots: [{ parkId: park1.id, serviceId: s.id, active: true }] }),
  )
  const bikeCard = park1
    ? state.cards.find(
        (c) =>
          c.status === "Trong kho" &&
          !c.subscription &&
          c.estate === estateId &&
          c.park === park1.park &&
          c.type === "Thuê bao tháng" &&
          c.vehicle === "Xe đạp" &&
          c.technology !== "Thẻ UHF",
      )
    : undefined
  const vipCard = park1
    ? state.cards.find(
        (c) =>
          c.status === "Trong kho" &&
          !c.subscription &&
          c.estate === estateId &&
          c.park === park1.park &&
          c.type === "VIP" &&
          c.vehicle === "Ô tô" &&
          c.technology !== "Thẻ UHF",
      )
    : undefined
  const existingProfile = directory.profiles.find(
    (p) =>
      p.estate === estateId &&
      p.status === "Đang hoạt động" &&
      !subscriptionGroupWarnings(state, p.id).length &&
      !subscriptionPlateControlConflict(state, p.id),
  )

  const rows: SubscriptionImportRawRow[] = [
    {
      rowNumber: 2,
      code: "",
      owner: owner1?.id || "",
      members: member1?.id || "",
      parks: [park1?.park, park2 !== park1 ? park2?.park : ""].filter(Boolean).join("; "),
      services: bikeService?.id || "DV-TB-3",
      plates: "Không biển số",
      noPlateEnergy: "Xe đạp thường",
      cardId: bikeCard?.id || "",
      cardPark: park1?.park || "",
      from: today,
      to: "2026-12-31",
      note: "Nhập hàng loạt · Xe đạp cư dân",
    },
    ...(vipNoPlateSvc && vipCard
      ? [
          {
            rowNumber: 3,
            code: "",
            owner: owner2?.id || "",
            members: member1 && member1.id !== owner2?.id ? member1.id : "",
            parks: park1?.park || "",
            services: vipNoPlateSvc.id,
            plates: "Không giới hạn",
            noPlateEnergy: "",
            cardId: vipCard.id,
            cardPark: park1?.park || "",
            from: today,
            to: "",
            note: "Nhập hàng loạt · VIP không giới hạn biển số",
          },
        ]
      : []),
    ...(existingProfile
      ? [
          {
            rowNumber: 4,
            code: existingProfile.id,
            owner: "",
            members: member1 && member1.id !== existingProfile.customerId ? member1.id : "",
            parks: "",
            services: "",
            plates: "",
            noPlateEnergy: "",
            cardId: "",
            cardPark: "",
            from: "",
            to: "",
            note: "Cập nhật ghi chú & thành viên từ Excel",
          },
        ]
      : []),
    {
      rowNumber: 5,
      code: "",
      owner: "KH-99999",
      members: "",
      parks: park1?.park || "",
      services: bikeService?.id || "DV-TB-3",
      plates: "Không biển số",
      noPlateEnergy: "Xe đạp thường",
      cardId: "",
      cardPark: "",
      from: today,
      to: "2026-12-31",
      note: "Dòng minh họa lỗi (khách hàng không tồn tại)",
    },
  ]
  return rows
}
