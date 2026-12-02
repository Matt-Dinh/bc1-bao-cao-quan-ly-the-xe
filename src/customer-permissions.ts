import type { ParkingAccess, Role } from "./parking-model"

export interface CustomerPermissions {
  viewList: boolean
  viewDetail: boolean
  create: boolean
  update: boolean
  importFile: boolean
  exportFile: boolean
  acSync: boolean
  scopedEstate: string
  readOnly: boolean
  summary: string
}

const fullAccessRoles: Role[] = ["admin", "manager", "customer"]
const exportOnlyRoles: Role[] = ["finance", "reviewer"]

/**
 * Derive customer-management RBAC capabilities (`parking.customers`) from the active demo role
 * and PnL company scope selected in the top-right account menu.
 */
export function customerPermissions(access?: ParkingAccess): CustomerPermissions {
  const role: Role = access?.role ?? "admin"
  const scopedEstate = access?.estate ?? ""

  if (fullAccessRoles.includes(role)) {
    return {
      viewList: true,
      viewDetail: true,
      create: true,
      update: true,
      importFile: true,
      exportFile: true,
      acSync: true,
      scopedEstate,
      readOnly: false,
      summary: "Toàn quyền quản lý khách hàng (xem, thêm, sửa, đồng bộ AC, tải lên/xuất file)",
    }
  }

  if (role === "operations") {
    return {
      viewList: true,
      viewDetail: true,
      create: false,
      update: true,
      importFile: false,
      exportFile: true,
      acSync: false,
      scopedEstate,
      readOnly: false,
      summary: "Quyền xem, cập nhật hồ sơ khách hàng và tải xuống (không tạo mới / tải lên)",
    }
  }

  if (exportOnlyRoles.includes(role)) {
    return {
      viewList: true,
      viewDetail: true,
      create: false,
      update: false,
      importFile: false,
      exportFile: true,
      acSync: false,
      scopedEstate,
      readOnly: true,
      summary: "Chỉ xem chi tiết và tải xuống danh sách khách hàng",
    }
  }

  // security / it: view-only without export/import/write
  return {
    viewList: true,
    viewDetail: true,
    create: false,
    update: false,
    importFile: false,
    exportFile: false,
    acSync: false,
    scopedEstate,
    readOnly: true,
    summary: "Tài khoản chỉ có quyền xem danh sách và chi tiết khách hàng",
  }
}
