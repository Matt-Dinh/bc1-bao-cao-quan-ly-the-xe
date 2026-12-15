export const voucherCreateNav = { id: "create", title: "Tạo voucher", tab: "sources" } as const

export const voucherPages = [
  { id: "sources", title: "Quản lý voucher hoá đơn", tab: "sources" },
  { id: "units", title: "Quản lý gian hàng", tab: "units" },
  { id: "history", title: "Lịch sử voucher", tab: "history" },
  { id: "report", title: "Báo cáo voucher", tab: "report" },
] as const

export type VoucherPageId = typeof voucherPages[number]["id"]
export type VoucherNavId = VoucherPageId | "create"

export function voucherNavItem(params: URLSearchParams): VoucherNavId {
  const voucherEdit = params.get("voucherEdit")
  if (voucherEdit === "new") return "create"
  if (voucherEdit) return "sources"
  if (params.get("merchantEdit")) return "units"
  return (voucherPages.find((page) => page.tab === params.get("voucherTab")) ?? voucherPages[0]).id
}

export function voucherPage(params: URLSearchParams) {
  if (params.get("voucherEdit")) return voucherPages[0]
  if (params.get("merchantEdit")) return voucherPages[1]
  return voucherPages.find((page) => page.tab === params.get("voucherTab")) ?? voucherPages[0]
}

export function voucherPageParams(id: VoucherNavId): Record<string, string | null> {
  if (id === "create") return { voucherTab: "sources", voucherEdit: "new", merchantEdit: null }
  const page = voucherPages.find((page) => page.id === id) ?? voucherPages[0]
  return { voucherTab: page.tab, voucherEdit: null, merchantEdit: null }
}
