import { customerGroups, date, estates, normalize, today } from "./data"
import type { OperationState } from "./operations-model"
import { inferAreaIdFromBlock } from "./customer-location"
import {
  customerSubscriptionGroup,
  directoryOf,
  saveManagedCustomer,
} from "./subscription-model"
import type { ManagedCustomer } from "./subscription-model"

export const CUSTOMER_IMPORT_MAX_ROWS = 5000

const sanitizeExcelCell = (value: string) =>
  /^[=+\-@]/.test(value) ? `'${value}` : value

const formatTimestamp = (value?: string) =>
  value
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : ""

const normalizeHeader = (value: string) =>
  normalize(value).replace(/[·–—\-,/:;()_\s]+/g, "")

const GROUP_BY_CODE: Record<string, string> = {
  RESIDENT: "Cư dân",
  TENANT: "Gian hàng",
  OFFICE: "Văn phòng",
  MGMT_STAFF: "CBNV BQL",
  SERVICE_PROVIDER: "Nhà cung cấp dịch vụ",
  INTERNAL: "Nội bộ",
  PROMOTION: "Kích cầu",
  UNGROUPED: "Chưa phân nhóm",
}

export const CUSTOMER_GROUP_TO_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(GROUP_BY_CODE).map(([code, label]) => [label, code]),
)

export function resolveImportCustomerGroup(raw: string): string | "__invalid__" {
  const trimmed = raw.trim()
  if (!trimmed) return "Chưa phân nhóm"
  const upper = trimmed.toUpperCase().replace(/\s+/g, "_")
  if (GROUP_BY_CODE[upper]) return GROUP_BY_CODE[upper]
  const found = customerGroups.find((group) => normalize(group) === normalize(trimmed))
  return found ?? "__invalid__"
}

/** Parse YYYY-MM-DD or DD/MM/YYYY into canonical YYYY-MM-DD. */
export function parseCustomerImportDate(raw: string): string {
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

export interface CustomerImportRawRow {
  rowNumber: number
  mode: string
  code: string
  name: string
  identity: string
  phone: string
  email: string
  address: string
  block: string
  apartment: string
  note: string
  hasGroupColumns: boolean
  group: string
  contract: string
  contractEnd: string
}

export interface CustomerImportCheckedRow extends CustomerImportRawRow {
  resolvedMode: "Tạo mới" | "Cập nhật"
  resolvedGroup: string
  input?: ManagedCustomer
  error: string
}

/** Build export rows matching Central Server `CustomerExportColumn.DEFAULTS` + company/status/source. */
export function buildCustomerExportRows(
  state: OperationState,
  ids: string[],
): Record<string, string>[] {
  const directory = directoryOf(state)
  const byId = new Map(directory.customers.map((row) => [row.id, row]))
  const relatedCount = (customerId: string) =>
    directory.profiles.filter(
      (profile) => profile.customerId === customerId || profile.members.includes(customerId),
    ).length

  return ids
    .map((id) => {
      const c = byId.get(id)
      if (!c) return null
      const estateName = estates.find((e) => e.id === c.estate)?.name || c.estate
      const row: Record<string, string> = {
        "Mã khách hàng": c.id,
        "Tên khách hàng": c.name,
        CCCD: c.identity || "",
        "Số điện thoại": c.phone || "",
        Email: c.email || "",
        "Địa chỉ": c.address || "",
        "Tòa": c.block || "",
        "Căn hộ": c.apartment || "",
        "Công ty PnL": estateName,
        "Nhóm thuê bao": customerSubscriptionGroup(c),
        "Số hợp đồng": c.group === "Gian hàng" ? c.contract || "" : "",
        "Hợp đồng đến": c.group === "Gian hàng" && c.contractEnd ? date(c.contractEnd) : "",
        "Mô tả": c.note || "",
        "Số khuôn mặt": String(c.faces?.length ?? 0),
        "Trạng thái": c.active ? "Đang hoạt động" : "Ngừng hoạt động",
        "Nguồn": c.source || "Hệ thống",
        "Số thuê bao": String(relatedCount(c.id)),
        "Ngày tạo": formatTimestamp(c.createdAt),
        "Cập nhật cuối": formatTimestamp(c.updatedAt),
      }
      return Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, sanitizeExcelCell(v)]),
      )
    })
    .filter((row): row is Record<string, string> => row !== null)
}

function hasAnyHeader(record: Record<string, unknown>, keys: string[]): boolean {
  const headers = Object.keys(record).map(normalizeHeader)
  return keys.some((key) => headers.includes(normalizeHeader(key)))
}

function pickCell(record: Record<string, unknown>, keys: string[]): string {
  const entries = Object.entries(record)
  for (const key of keys) {
    const needle = normalizeHeader(key)
    const found = entries.find(([header]) => normalizeHeader(header) === needle)
    if (found && String(found[1] ?? "").trim()) return String(found[1]).trim()
  }
  return ""
}

export function parseCustomerImportRecords(
  records: Record<string, unknown>[],
): CustomerImportRawRow[] {
  const groupKeys = ["Nhóm thuê bao", "CUSTOMER_GROUP", "Nhóm khách hàng"]
  return records
    .map((record, index) => ({
      rowNumber: index + 2,
      mode: pickCell(record, ["Chế độ", "MODE", "Thao tác", "Chế độ (CREATE/UPDATE)"]),
      code: pickCell(record, ["Mã khách hàng", "CODE", "Mã KH"]),
      name: pickCell(record, ["Tên khách hàng", "NAME", "Họ tên"]),
      identity: pickCell(record, ["CCCD", "IDENTITY_NUMBER", "CMND/CCCD"]),
      phone: pickCell(record, ["Số điện thoại", "PHONE_NUMBER", "SĐT"]),
      email: pickCell(record, ["Email", "EMAIL"]),
      address: pickCell(record, ["Địa chỉ", "ADDRESS"]),
      block: pickCell(record, ["Tòa", "BLOCK_CODE", "Mã tòa"]),
      apartment: pickCell(record, ["Căn hộ", "UNIT_CODE", "Mã căn hộ"]),
      note: pickCell(record, ["Mô tả", "DESCRIPTION", "Ghi chú"]),
      hasGroupColumns: hasAnyHeader(record, groupKeys),
      group: pickCell(record, groupKeys),
      contract: pickCell(record, ["Số hợp đồng", "CONTRACT_NUMBER"]),
      contractEnd: pickCell(record, ["Hợp đồng đến", "CONTRACT_EXPIRY", "Hạn hợp đồng"]),
    }))
    .filter((row) =>
      Boolean(
        row.mode ||
          row.code ||
          row.name ||
          row.phone ||
          row.identity ||
          row.apartment ||
          row.group,
      ),
    )
}

export function validateCustomerImportRows(
  state: OperationState,
  estateId: string,
  rows: CustomerImportRawRow[],
  actor = "Admin Local",
): CustomerImportCheckedRow[] {
  let workingState = state
  return rows.map((row): CustomerImportCheckedRow => {
    const directory = directoryOf(workingState)
    const rawMode = row.mode.trim().toUpperCase()
    const isCreate = rawMode === "CREATE" || rawMode === "TẠO MỚI" || (!rawMode && !row.code)
    const isUpdate = rawMode === "UPDATE" || rawMode === "CẬP NHẬT" || (!rawMode && Boolean(row.code))
    const resolvedMode: "Tạo mới" | "Cập nhật" = isUpdate ? "Cập nhật" : "Tạo mới"

    const base: CustomerImportCheckedRow = {
      ...row,
      resolvedMode,
      resolvedGroup: row.group || "Chưa phân nhóm",
      error: "",
    }

    if (!estates.some((e) => e.id === estateId)) {
      return { ...base, error: "Chọn công ty PnL hợp lệ trước khi tải lên." }
    }
    if (!isCreate && !isUpdate) {
      return { ...base, error: `Cột MODE không hợp lệ (“${row.mode}”). Chỉ nhận CREATE hoặc UPDATE.` }
    }
    if (isUpdate && !row.code) {
      return { ...base, error: "Chế độ UPDATE bắt buộc nhập Mã khách hàng." }
    }

    const existing = isUpdate
      ? directory.customers.find((c) => normalize(c.id) === normalize(row.code))
      : undefined
    if (isUpdate && !existing) {
      return { ...base, error: `Không tìm thấy khách hàng mã “${row.code}” để cập nhật.` }
    }
    if (existing && existing.estate !== estateId) {
      return { ...base, error: `Khách hàng ${existing.id} không thuộc công ty PnL đang chọn.` }
    }

    let resolvedGroup: string
    if (row.hasGroupColumns || !existing) {
      const parsed = resolveImportCustomerGroup(row.group)
      if (parsed === "__invalid__") {
        return {
          ...base,
          error: `Nhóm thuê bao “${row.group}” không hợp lệ (dùng tên nhóm hoặc RESIDENT, TENANT, OFFICE, MGMT_STAFF, SERVICE_PROVIDER, INTERNAL, PROMOTION, UNGROUPED).`,
        }
      }
      resolvedGroup = parsed
    } else {
      resolvedGroup = customerSubscriptionGroup(existing)
    }
    base.resolvedGroup = resolvedGroup

    const parsedContractEnd =
      row.hasGroupColumns || !existing
        ? parseCustomerImportDate(row.contractEnd)
        : existing.contractEnd || ""
    if (parsedContractEnd === "__invalid__") {
      return {
        ...base,
        error: "Hợp đồng đến không đúng định dạng ngày (dùng DD/MM/YYYY hoặc YYYY-MM-DD).",
      }
    }

    const block = row.block || (row.apartment.includes("-") ? row.apartment.split("-")[0] : "")
    const candidate: ManagedCustomer = {
      id: existing?.id || "",
      estate: estateId,
      name: row.name,
      phone: row.phone,
      email: row.email,
      identity: row.identity,
      address: row.address,
      areaId: block ? inferAreaIdFromBlock(block) : existing?.areaId || "",
      block,
      apartment: row.apartment,
      note: row.note,
      group: resolvedGroup,
      contract: row.hasGroupColumns || !existing ? row.contract : existing.contract || "",
      contractEnd: parsedContractEnd,
      active: existing ? existing.active : true,
      source: existing?.source ?? "Hệ thống",
      registerId: existing?.registerId,
      registerIp: existing?.registerIp,
      faces: existing?.faces,
    }

    try {
      workingState = saveManagedCustomer(workingState, candidate, {
        auditAction: "Nhập từ tệp",
        auditReason: "Kiểm tra dòng nhập",
        actor,
      })
      return { ...base, input: candidate, error: "" }
    } catch (caught) {
      return {
        ...base,
        error: caught instanceof Error ? caught.message : "Dữ liệu không hợp lệ.",
      }
    }
  })
}

export function applyCustomerImportRows(
  state: OperationState,
  estateId: string,
  rows: CustomerImportRawRow[],
  fileName: string,
  actor = "Admin Local",
): {
  state: OperationState
  checked: CustomerImportCheckedRow[]
  imported: number
  created: number
  updated: number
  skipped: number
} {
  const checked = validateCustomerImportRows(state, estateId, rows, actor)
  let next = state
  let created = 0
  let updated = 0
  let skipped = 0
  for (const row of checked) {
    if (row.error || !row.input) {
      skipped++
      continue
    }
    next = saveManagedCustomer(next, row.input, {
      auditAction: "Nhập từ tệp",
      auditReason: `Nhập từ tệp ${fileName || "Excel"} (dòng ${row.rowNumber})`,
      actor,
    })
    if (row.resolvedMode === "Cập nhật") updated++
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

export function buildCustomerImportTemplateRows(
  state: OperationState,
  estateId: string,
): Record<string, string>[] {
  const existing = directoryOf(state).customers.find((c) => c.estate === estateId)
  return [
    {
      MODE: "CREATE",
      CODE: "",
      NAME: "Nguyễn Minh Khôi",
      IDENTITY_NUMBER: "001092011223",
      PHONE_NUMBER: "0915111222",
      EMAIL: "minhkhoi@example.com",
      ADDRESS: "Hà Nội",
      BLOCK_CODE: "S1.01",
      UNIT_CODE: "S1.01-1809",
      DESCRIPTION: "Cư dân nhập từ file mẫu",
      CUSTOMER_GROUP: "RESIDENT",
      CONTRACT_NUMBER: "",
      CONTRACT_EXPIRY: "",
    },
    {
      MODE: "CREATE",
      CODE: "",
      NAME: "Gian hàng Highlands S1.2",
      IDENTITY_NUMBER: "",
      PHONE_NUMBER: "0915333444",
      EMAIL: "store.s12@highlands.vn",
      ADDRESS: "Shophouse S1.2-01",
      BLOCK_CODE: "",
      UNIT_CODE: "",
      DESCRIPTION: "Hồ sơ gian hàng kèm hợp đồng",
      CUSTOMER_GROUP: "TENANT",
      CONTRACT_NUMBER: "HD-GH-2026-088",
      CONTRACT_EXPIRY: "31/12/2027",
    },
    ...(existing
      ? [
          {
            MODE: "UPDATE",
            CODE: existing.id,
            NAME: existing.name,
            IDENTITY_NUMBER: existing.identity || "001090099887",
            PHONE_NUMBER: existing.phone || "",
            EMAIL: existing.email || "capnhat@example.com",
            ADDRESS: existing.address || "Hà Nội",
            BLOCK_CODE: existing.block || "",
            UNIT_CODE: existing.apartment || "",
            DESCRIPTION: "Cập nhật ghi chú từ file Excel",
            CUSTOMER_GROUP:
              CUSTOMER_GROUP_TO_CODE[customerSubscriptionGroup(existing)] || "UNGROUPED",
            CONTRACT_NUMBER: existing.group === "Gian hàng" ? existing.contract || "" : "",
            CONTRACT_EXPIRY:
              existing.group === "Gian hàng" && existing.contractEnd
                ? date(existing.contractEnd)
                : "",
          },
        ]
      : []),
  ]
}

export function buildCustomerImportDemoRows(
  state: OperationState,
  estateId: string,
): CustomerImportRawRow[] {
  const existing = directoryOf(state).customers.find((c) => c.estate === estateId && c.active)
  return [
    {
      rowNumber: 2,
      mode: "CREATE",
      code: "",
      name: "Trần Quốc Khánh",
      identity: "001091055667",
      phone: "0916222333",
      email: "quockhanh@example.com",
      address: "Vinhomes Ocean Park",
      block: "S1.01",
      apartment: "S1.01-1809",
      note: "Nhập mẫu · Cư dân mới",
      hasGroupColumns: true,
      group: "RESIDENT",
      contract: "",
      contractEnd: "",
    },
    {
      rowNumber: 3,
      mode: "CREATE",
      code: "",
      name: "Nhà thuốc An Khang S1.2",
      identity: "",
      phone: "0916444555",
      email: "ankhang.s12@example.com",
      address: "Tầng 1 tòa S1.2",
      block: "",
      apartment: "",
      note: "Nhập mẫu · Gian hàng có hợp đồng",
      hasGroupColumns: true,
      group: "TENANT",
      contract: "HD-GH-2026-091",
      contractEnd: "31/12/2027",
    },
    ...(existing
      ? [
          {
            rowNumber: 4,
            mode: "UPDATE",
            code: existing.id,
            name: existing.name,
            identity: existing.identity || "001089077889",
            phone: existing.phone || "",
            email: existing.email || "updated.customer@example.com",
            address: existing.address || "Hà Nội",
            block: existing.block || "",
            apartment: existing.apartment || "",
            note: existing.note || "Cập nhật hàng loạt từ tệp",
            hasGroupColumns: false,
            group: "",
            contract: "",
            contractEnd: "",
          },
        ]
      : []),
    {
      rowNumber: existing ? 5 : 4,
      mode: "CREATE",
      code: "",
      name: "Khách thiếu SĐT nhưng có căn hộ (dòng lỗi mẫu)",
      identity: "001099000111",
      phone: "",
      email: "",
      address: "",
      block: "S1.02",
      apartment: "S1.02-1208",
      note: "Dòng minh họa kiểm tra lỗi validate",
      hasGroupColumns: true,
      group: "RESIDENT",
      contract: "",
      contractEnd: "",
    },
  ]
}

export function buildCustomerImportErrorRows(
  checked: CustomerImportCheckedRow[],
): Record<string, string>[] {
  return checked
    .filter((row) => Boolean(row.error))
    .map((row) => ({
      "Dòng": String(row.rowNumber),
      MODE: row.mode || (row.resolvedMode === "Cập nhật" ? "UPDATE" : "CREATE"),
      CODE: row.code,
      NAME: row.name,
      PHONE_NUMBER: row.phone,
      UNIT_CODE: row.apartment,
      CUSTOMER_GROUP: row.group,
      "Lý do lỗi": row.error,
    }))
}

export function customerExportFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
  return `customers-${stamp}.xlsx`
}
