import { normalize } from "./data"
import { buildDemoCapturedFace } from "./customer-faces"
import type { FacePhoto } from "./customer-faces"
import type { ManagedCustomer } from "./subscription-model"

export interface AcResidentRecord {
  userId: string
  areaId: string
  unitCode: string
  fullName: string
  phoneNumber: string
  email: string
  identityNumber: string
  note: string
  hasFace: boolean
}

export const AC_PAGE_SIZE = 5
export const AC_KEYWORD_MIN = 3
export const AC_KEYWORD_MAX = 64

export const demoAcResidents: AcResidentRecord[] = [
  {
    userId: "AC-OCP-1001",
    areaId: "AREA-OCP",
    unitCode: "S1.01-1205",
    fullName: "Nguyễn Hải Đăng",
    phoneNumber: "0913456789",
    email: "haidang.nguyen@vinhomes-resident.vn",
    identityNumber: "001090012345",
    note: "Chủ hộ S1.01-1205 (đồng bộ từ AC)",
    hasFace: true,
  },
  {
    userId: "AC-OCP-1002",
    areaId: "AREA-OCP",
    unitCode: "S1.01-1205",
    fullName: "Lê Thị Ngọc Lan",
    phoneNumber: "0913456790",
    email: "ngoclan.le@vinhomes-resident.vn",
    identityNumber: "001092045678",
    note: "Thành viên hộ S1.01-1205",
    hasFace: true,
  },
  {
    userId: "AC-OCP-1003",
    areaId: "AREA-OCP",
    unitCode: "S1.01-0802",
    fullName: "Phạm Minh Quân",
    phoneNumber: "0982112233",
    email: "minhquan.pham@gmail.com",
    identityNumber: "001088034512",
    note: "Cư dân tòa S1.01",
    hasFace: true,
  },
  {
    userId: "AC-OCP-1004",
    areaId: "AREA-OCP",
    unitCode: "S1.02-0504",
    fullName: "Trần Thanh Thảo",
    phoneNumber: "0975334455",
    email: "thanhthao.tran@gmail.com",
    identityNumber: "001095078901",
    note: "Cư dân tòa S1.02",
    hasFace: false,
  },
  {
    userId: "AC-OCP-1005",
    areaId: "AREA-OCP",
    unitCode: "S2.01-0806",
    fullName: "Đỗ Hoàng Việt",
    phoneNumber: "0904889900",
    email: "hoangviet.do@outlook.com",
    identityNumber: "001086056789",
    note: "Chủ hộ S2.01-0806",
    hasFace: true,
  },
  {
    userId: "",
    areaId: "AREA-OCP",
    unitCode: "S1.01-1809",
    fullName: "Vũ Quang Huy (chưa cấp mã AC)",
    phoneNumber: "0908123123",
    email: "",
    identityNumber: "",
    note: "",
    hasFace: false,
  },
  {
    userId: "AC-SMC-2001",
    areaId: "AREA-SMC",
    unitCode: "SA5-1308",
    fullName: "Bùi Đức Thành",
    phoneNumber: "0936123456",
    email: "ducthanh.bui@gmail.com",
    identityNumber: "001091067890",
    note: "Chủ hộ SA5-1308 (The Sakura)",
    hasFace: true,
  },
  {
    userId: "AC-SMC-2002",
    areaId: "AREA-SMC",
    unitCode: "SA5-1308",
    fullName: "Hoàng Mai Chi",
    phoneNumber: "0936123457",
    email: "maichi.hoang@gmail.com",
    identityNumber: "001093011223",
    note: "Thành viên hộ SA5-1308",
    hasFace: true,
  },
  {
    userId: "AC-SMC-2003",
    areaId: "AREA-SMC",
    unitCode: "GS1-0901",
    fullName: "Ngô Khánh Linh",
    phoneNumber: "0961223344",
    email: "khanhlinh.ngo@gmail.com",
    identityNumber: "001094088776",
    note: "Cư dân tòa GS1",
    hasFace: true,
  },
  {
    userId: "AC-SMC-2004",
    areaId: "AREA-SMC",
    unitCode: "S3.1-0703",
    fullName: "Đặng Quốc Bảo",
    phoneNumber: "0945667788",
    email: "quocbao.dang@gmail.com",
    identityNumber: "001089022334",
    note: "Chủ hộ S3.1-0703",
    hasFace: true,
  },
  {
    userId: "AC-TMC-3001",
    areaId: "AREA-TMC",
    unitCode: "T1-1502",
    fullName: "Lý Hoàng Anh",
    phoneNumber: "0902556677",
    email: "hoanganh.ly@gmail.com",
    identityNumber: "001087099881",
    note: "Chủ hộ T1-1502 Times City",
    hasFace: true,
  },
  {
    userId: "AC-TMC-3002",
    areaId: "AREA-TMC",
    unitCode: "P1-0508",
    fullName: "Mai Phương Linh",
    phoneNumber: "0918445566",
    email: "phuonglinh.mai@gmail.com",
    identityNumber: "001096033445",
    note: "Cư dân Park 1",
    hasFace: true,
  },
]

export function searchAcResidents(
  areaId: string,
  keyword: string,
  page = 1,
  pageSize = AC_PAGE_SIZE,
): { rows: AcResidentRecord[]; total: number; totalPages: number } {
  const trimmed = keyword.trim()
  if (!areaId || trimmed.length < AC_KEYWORD_MIN) {
    return { rows: [], total: 0, totalPages: 1 }
  }
  const needle = normalize(trimmed).replace(/[\s-]+/g, "")
  const matched = demoAcResidents.filter((item) => {
    if (item.areaId !== areaId) return false
    const compact = normalize(`${item.unitCode} ${item.fullName} ${item.userId}`).replace(/[\s-]+/g, "")
    return compact.includes(needle)
  })
  const totalPages = Math.max(1, Math.ceil(matched.length / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * pageSize
  return {
    rows: matched.slice(start, start + pageSize),
    total: matched.length,
    totalPages,
  }
}

export type AcFillField = "name" | "phone" | "email" | "identity" | "note"

export const AC_FILL_FIELD_LABELS: Record<AcFillField, string> = {
  name: "Tên khách hàng",
  phone: "Số điện thoại",
  email: "Email",
  identity: "CCCD",
  note: "Mô tả",
}

export interface AcFillValues {
  name: string
  phone: string
  email: string
  identity: string
  note: string
}

export interface AcFillPlan {
  empty: AcFillField[]
  conflicts: AcFillField[]
  faceConflict: boolean
  facePhoto?: FacePhoto
}

export function mapAcResidentToFill(resident: AcResidentRecord): AcFillValues {
  return {
    name: resident.fullName.trim(),
    phone: resident.phoneNumber.trim(),
    email: resident.email.trim(),
    identity: resident.identityNumber.trim(),
    note: resident.note.trim(),
  }
}

export function planAcResidentFill(
  current: Pick<ManagedCustomer, "name" | "phone" | "email" | "identity" | "note" | "faces">,
  resident: AcResidentRecord,
): { fill: AcFillValues; plan: AcFillPlan } {
  const fill = mapAcResidentToFill(resident)
  const fields: AcFillField[] = ["name", "phone", "email", "identity", "note"]
  const empty: AcFillField[] = []
  const conflicts: AcFillField[] = []
  for (const field of fields) {
    const incoming = fill[field]
    if (!incoming) continue
    const existing = (current[field] || "").trim()
    if (!existing) empty.push(field)
    else if (existing !== incoming) conflicts.push(field)
  }
  const hasCenter = Boolean(current.faces?.some((f) => f.angle === "CENTER"))
  const facePhoto: FacePhoto | undefined = resident.hasFace
    ? {
        angle: "CENTER",
        src: buildDemoCapturedFace("CENTER", `AC · ${resident.userId}`),
        fileId: `ac-${resident.userId.toLowerCase()}`,
        origin: "ac",
      }
    : undefined
  return {
    fill,
    plan: {
      empty,
      conflicts,
      faceConflict: Boolean(facePhoto && hasCenter),
      facePhoto,
    },
  }
}

export function applyAcResidentFill(
  current: ManagedCustomer,
  fill: AcFillValues,
  plan: AcFillPlan,
  overwrite: boolean,
): { patch: Partial<ManagedCustomer>; filledLabels: string[] } {
  const targets = overwrite ? [...plan.empty, ...plan.conflicts] : plan.empty
  const patch: Partial<ManagedCustomer> = {}
  const filledLabels: string[] = []
  for (const field of targets) {
    patch[field] = fill[field]
    filledLabels.push(AC_FILL_FIELD_LABELS[field])
  }
  if (plan.facePhoto && (overwrite || !plan.faceConflict)) {
    const others = (current.faces ?? []).filter((f) => f.angle !== "CENTER")
    patch.faces = [plan.facePhoto, ...others]
    filledLabels.push("Ảnh chính diện")
  }
  return { patch, filledLabels }
}
