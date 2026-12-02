import { estates, normalize } from "./data"
import type { OperationState } from "./operations-model"
import { directoryOf, saveManagedVehicle, vehicleBrands } from "./subscription-model"
import type { ManagedVehicle } from "./subscription-model"
import {
  isExtraVehicleKind,
  parseVehicleTypeInput,
  vehicleTypeCodeCatalog,
  vehicleVariantLabel,
} from "./vehicle-energy"

export const VEHICLE_IMPORT_MAX_ROWS = 5000

export interface VehicleImportRawRow {
  rowNumber: number
  mode: string
  code: string
  plate: string
  vehicleType: string
  brand: string
  color: string
  useVoucher: string
  note: string
  rfid: string
}

export interface VehicleImportCheckedRow extends VehicleImportRawRow {
  resolvedMode: "Tạo mới" | "Cập nhật"
  vehicleTypeLabel: string
  record?: ManagedVehicle
  error: string
}

const sanitizeExcelCell = (value: string) =>
  /^[=+\-@]/.test(value) ? `'${value}` : value

const formatTimestamp = (value?: string) =>
  value
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : ""

const normalizeHeader = (value: string) =>
  normalize(value).replace(/[·–—\-,/:;()_]+/g, "")

function pickCell(record: Record<string, unknown>, keys: string[]): string {
  const entries = Object.entries(record)
  for (const key of keys) {
    const needle = normalizeHeader(key)
    const found = entries.find(([header]) => normalizeHeader(header) === needle)
    if (found && String(found[1] ?? "").trim()) return String(found[1]).trim()
  }
  return ""
}

function parseVoucherFlag(raw: string): boolean | undefined | "__invalid__" {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  const key = normalizeHeader(trimmed)
  if (["TRUE", "CO", "CÓ", "YES", "1"].includes(key)) return true
  if (["FALSE", "KHONG", "KHÔNG", "NO", "0"].includes(key)) return false
  return "__invalid__"
}

function parseImportMode(
  rawMode: string,
  code: string,
): "Tạo mới" | "Cập nhật" | "__invalid__" {
  const trimmed = rawMode.trim()
  if (!trimmed) return code.trim() ? "Cập nhật" : "Tạo mới"
  const key = normalizeHeader(trimmed)
  if (["CREATE", "TAOMOI", "TẠOMỚI", "THEMMOI", "THÊMMỚI", "NEW"].includes(key))
    return "Tạo mới"
  if (["UPDATE", "CAPNHAT", "CẬPNHẬT", "SUA", "SỬA", "EDIT"].includes(key))
    return "Cập nhật"
  return "__invalid__"
}

const displayVehicleType = (vehicle: string, energy?: string) =>
  isExtraVehicleKind(vehicle)
    ? vehicle
    : !energy || energy === "Chưa xác định"
      ? `${vehicle} (chưa phân loại)`
      : vehicleVariantLabel(vehicle, energy)

/** Export currently filtered and sorted vehicles into clean Vietnamese Excel rows. */
export function buildVehicleExportRows(
  state: OperationState,
  ids: string[],
): Record<string, string | number>[] {
  const directory = directoryOf(state)
  const byId = new Map(directory.vehicles.map((row) => [row.id, row]))
  const linkedCounts = new Map<string, number>()
  for (const profile of directory.profiles) {
    for (const vehicleId of profile.vehicleIds) {
      linkedCounts.set(vehicleId, (linkedCounts.get(vehicleId) ?? 0) + 1)
    }
  }
  const rows: Record<string, string | number>[] = []
  ids.forEach((id) => {
    const vehicle = byId.get(id)
    if (!vehicle) return
    const estateName =
      estates.find((e) => e.id === vehicle.estate)?.name || vehicle.estate
    const raw: Record<string, string | number> = {
      STT: rows.length + 1,
      "Mã xe": sanitizeExcelCell(vehicle.id),
      "Biển số xe": sanitizeExcelCell(vehicle.plate),
      "Mã thẻ RFID": sanitizeExcelCell(vehicle.rfid || ""),
      "Công ty PnL": sanitizeExcelCell(estateName),
      "Hãng xe": sanitizeExcelCell(vehicle.brand || ""),
      "Loại phương tiện": sanitizeExcelCell(
        displayVehicleType(vehicle.vehicle, vehicle.energy),
      ),
      "Màu xe": sanitizeExcelCell(vehicle.color || ""),
      Voucher: vehicle.useVoucher ? "Có" : "Không",
      "Ngày tạo": formatTimestamp(vehicle.createdAt),
      "Cập nhật cuối": formatTimestamp(vehicle.updatedAt),
      "Mô tả": sanitizeExcelCell(vehicle.note || ""),
      "Số thuê bao": linkedCounts.get(vehicle.id) ?? 0,
    }
    rows.push(raw)
  })
  return rows
}

export function parseVehicleImportRecords(
  records: Record<string, unknown>[],
): VehicleImportRawRow[] {
  return records
    .map((record, index) => ({
      rowNumber: index + 2,
      mode: pickCell(record, [
        "Thao tác (CREATE / UPDATE)",
        "Thao tác",
        "Chế độ",
        "MODE",
      ]),
      code: pickCell(record, [
        "Mã xe (chỉ nhập khi UPDATE)",
        "Mã xe",
        "CODE",
      ]),
      plate: pickCell(record, ["Biển số", "Biển số xe", "LPN"]),
      vehicleType: pickCell(record, [
        "Loại phương tiện",
        "Loại xe",
        "VEHICLE_TYPE",
      ]),
      brand: pickCell(record, ["Hãng xe", "VEHICLE_BRAND", "VEHICLE_BRAND_ID"]),
      color: pickCell(record, ["Màu xe", "COLOR"]),
      useVoucher: pickCell(record, [
        "Áp dụng voucher",
        "Voucher",
        "USE_VOUCHER",
      ]),
      note: pickCell(record, ["Ghi chú", "Mô tả", "DESCRIPTION"]),
      rfid: pickCell(record, ["Mã thẻ RFID", "RFID"]),
    }))
    .filter((row) =>
      Boolean(
        row.mode ||
          row.code ||
          row.plate ||
          row.vehicleType ||
          row.brand ||
          row.color ||
          row.rfid ||
          row.note,
      ),
    )
}

export function validateVehicleImportRows(
  state: OperationState,
  estateId: string,
  rows: VehicleImportRawRow[],
): VehicleImportCheckedRow[] {
  let workingState = state
  return rows.map((row): VehicleImportCheckedRow => {
    const directory = directoryOf(workingState)
    const parsedMode = parseImportMode(row.mode, row.code)
    const resolvedMode: "Tạo mới" | "Cập nhật" =
      parsedMode === "__invalid__" ? "Tạo mới" : parsedMode

    const base: VehicleImportCheckedRow = {
      ...row,
      resolvedMode,
      vehicleTypeLabel: row.vehicleType || "—",
      error: "",
    }

    if (!estates.some((e) => e.id === estateId)) {
      return { ...base, error: "Chọn công ty PnL hợp lệ trước khi tải lên." }
    }
    if (parsedMode === "__invalid__") {
      return {
        ...base,
        error: `Thao tác “${row.mode}” không hợp lệ (chỉ nhận CREATE hoặc UPDATE).`,
      }
    }

    const existing =
      resolvedMode === "Cập nhật" && row.code
        ? directory.vehicles.find(
            (v) => normalize(v.id) === normalize(row.code),
          )
        : undefined
    if (resolvedMode === "Cập nhật") {
      if (!row.code.trim()) {
        return { ...base, error: "Cần nhập Mã xe khi thao tác là UPDATE." }
      }
      if (!existing) {
        return {
          ...base,
          error: `Không tìm thấy xe mã “${row.code}” để cập nhật.`,
        }
      }
      if (existing.estate !== estateId) {
        return {
          ...base,
          error: `Xe ${existing.id} không thuộc công ty PnL đang chọn.`,
        }
      }
    }

    const parsedType = row.vehicleType
      ? parseVehicleTypeInput(row.vehicleType)
      : existing
        ? {
            vehicle: existing.vehicle,
            energy: existing.energy || "",
            label: displayVehicleType(existing.vehicle, existing.energy),
          }
        : null
    if (!parsedType) {
      return {
        ...base,
        error: `Loại phương tiện “${row.vehicleType || "(trống)"}” không hợp lệ. Xem sheet DanhMucThamChieu.`,
      }
    }
    base.vehicleTypeLabel = parsedType.label

    const parsedVoucher = parseVoucherFlag(row.useVoucher)
    if (parsedVoucher === "__invalid__") {
      return {
        ...base,
        error: `Giá trị Áp dụng voucher “${row.useVoucher}” không hợp lệ (dùng Có / Không hoặc true / false).`,
      }
    }

    const candidate: ManagedVehicle = {
      id: existing?.id || "",
      estate: estateId,
      plate: row.plate || existing?.plate || "",
      vehicle: parsedType.vehicle,
      energy: parsedType.energy,
      brand: row.brand || existing?.brand || "",
      color: row.color || (resolvedMode === "Cập nhật" ? existing?.color || "" : ""),
      useVoucher:
        parsedVoucher !== undefined
          ? parsedVoucher
          : existing?.useVoucher ?? false,
      rfid:
        row.rfid ||
        (resolvedMode === "Cập nhật" && !row.rfid ? existing?.rfid || "" : ""),
      note: row.note || (resolvedMode === "Cập nhật" ? existing?.note || "" : ""),
      active: true,
    }

    try {
      workingState = saveManagedVehicle(workingState, candidate)
      return { ...base, record: candidate, error: "" }
    } catch (caught) {
      return {
        ...base,
        error: caught instanceof Error ? caught.message : "Dữ liệu không hợp lệ.",
      }
    }
  })
}

export function applyVehicleImportRows(
  state: OperationState,
  estateId: string,
  rows: VehicleImportRawRow[],
): {
  state: OperationState
  checked: VehicleImportCheckedRow[]
  imported: number
  created: number
  updated: number
  skipped: number
} {
  const checked = validateVehicleImportRows(state, estateId, rows)
  let next = state
  let created = 0
  let updated = 0
  let skipped = 0
  for (const row of checked) {
    if (row.error || !row.record) {
      skipped++
      continue
    }
    next = saveManagedVehicle(next, row.record)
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

export function buildVehicleImportTemplateSheets(
  state: OperationState,
  estateId: string,
) {
  const directory = directoryOf(state)
  const sampleExisting = directory.vehicles.find(
    (v) => v.estate === estateId,
  )
  return {
    DanhSachXe: [
      {
        "Thao tác (CREATE / UPDATE)": "CREATE",
        "Mã xe (chỉ nhập khi UPDATE)": "",
        "Biển số": "30K-123.45",
        "Loại phương tiện": "Ô tô điện",
        "Hãng xe": "VinFast",
        "Màu xe": "Trắng",
        "Áp dụng voucher": "Không",
        "Ghi chú": "Xe thêm mới từ Excel",
        "Mã thẻ RFID": "E28011606000031234",
      },
      {
        "Thao tác (CREATE / UPDATE)": "CREATE",
        "Mã xe (chỉ nhập khi UPDATE)": "",
        "Biển số": "29C-686.88",
        "Loại phương tiện": "Hỗn hợp",
        "Hãng xe": "Hyundai",
        "Màu xe": "Bạc",
        "Áp dụng voucher": "Không",
        "Ghi chú": "Phương tiện hỗn hợp",
        "Mã thẻ RFID": "",
      },
      ...(sampleExisting
        ? [
            {
              "Thao tác (CREATE / UPDATE)": "UPDATE",
              "Mã xe (chỉ nhập khi UPDATE)": sampleExisting.id,
              "Biển số": sampleExisting.plate,
              "Loại phương tiện": displayVehicleType(
                sampleExisting.vehicle,
                sampleExisting.energy,
              ),
              "Hãng xe": sampleExisting.brand || "VinFast",
              "Màu xe": sampleExisting.color || "Đen",
              "Áp dụng voucher": sampleExisting.useVoucher ? "Có" : "Không",
              "Ghi chú": "Cập nhật thông tin xe từ Excel",
              "Mã thẻ RFID": sampleExisting.rfid || "",
            },
          ]
        : []),
    ],
    DanhMucThamChieu: vehicleTypeCodeCatalog.map((item, idx) => ({
      "Mã loại xe (Central)": item.code,
      "Tên loại phương tiện": item.label,
      "Hãng xe gợi ý": vehicleBrands[idx] || "",
    })),
  }
}

/** Generate 4 demo rows (3 valid + 1 invalid) so reviewers can test batch upload in 1 click. */
export function buildVehicleImportDemoRows(
  state: OperationState,
  estateId: string,
): VehicleImportRawRow[] {
  const directory = directoryOf(state)
  const inEstate = directory.vehicles.filter((v) => v.estate === estateId)
  const existing = inEstate[0]
  const suffix = String(directory.vehicles.length + 1).padStart(2, "0").slice(-2)
  return [
    {
      rowNumber: 2,
      mode: "CREATE",
      code: "",
      plate: `30K-601.${suffix}`,
      vehicleType: "Ô tô điện",
      brand: "VinFast",
      color: "Trắng",
      useVoucher: "Có",
      note: "Nhập hàng loạt · Ô tô điện VinFast",
      rfid: `E280116060000901${suffix}`,
    },
    {
      rowNumber: 3,
      mode: "CREATE",
      code: "",
      plate: `29C-602.${suffix}`,
      vehicleType: "Hỗn hợp",
      brand: "Hyundai",
      color: "Xám",
      useVoucher: "Không",
      note: "Nhập hàng loạt · Phương tiện hỗn hợp",
      rfid: "",
    },
    ...(existing
      ? [
          {
            rowNumber: 4,
            mode: "UPDATE",
            code: existing.id,
            plate: existing.plate,
            vehicleType: displayVehicleType(existing.vehicle, existing.energy),
            brand: existing.brand || "Toyota",
            color: existing.color || "Bạc",
            useVoucher: existing.useVoucher ? "Có" : "Không",
            note: existing.note || "Cập nhật từ file Excel",
            rfid: existing.rfid || "",
          },
        ]
      : []),
    {
      rowNumber: existing ? 5 : 4,
      mode: "CREATE",
      code: "",
      plate: existing?.plate || "30A-999.99",
      vehicleType: "Ô tô (xăng/dầu)",
      brand: "Toyota",
      color: "Đen",
      useVoucher: "Có",
      note: "Dòng lỗi minh họa (trùng biển số / sai quy tắc voucher)",
      rfid: "E2-INVALID!",
    },
  ]
}
