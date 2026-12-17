const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const ts = require("typescript")
const React = require("react")
const jsx = require("react/jsx-runtime")
const { renderToStaticMarkup } = require("react-dom/server")

const cache = new Map()
let buttons = []
function load(name) {
  const filename = ["tsx", "ts"].map(ext => path.resolve(__dirname, "../src", `${name}.${ext}`)).find(fs.existsSync)
  assert.ok(filename, name)
  if (cache.has(filename)) return cache.get(filename).exports
  const compiled = new Module(filename, module)
  cache.set(filename, compiled)
  compiled.require = id => {
    if (id.startsWith("./")) return load(id.slice(2))
    if (id === "react/jsx-runtime") return { ...jsx,
      jsx(type, props, key) { if (name === "ManagementListTable" && type.name === "Button") buttons.push(props); return jsx.jsx(type, props, key) },
      jsxs(type, props, key) { if (name === "ManagementListTable" && type.name === "Button") buttons.push(props); return jsx.jsxs(type, props, key) },
    }
    return require(id)
  }
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename)
  return compiled.exports
}
const { seedOperations } = load("operations-model")
const {
  directoryOf,
  subscriberCards,
  saveManagedVehicle,
  deleteManagedVehicle,
  changeSubscriberState,
} = load("subscription-model")
const {
  buildVehicleExportRows,
  parseVehicleImportRecords,
  validateVehicleImportRows,
  applyVehicleImportRows,
  buildVehicleImportTemplateSheets,
  buildVehicleImportDemoRows,
} = load("vehicle-transfer")
const Table = load("ManagementListTable").default
const {
  matchesVehicleChoices,
  vehicleChoiceOptions,
  vehicleListTypeOptions,
  parseVehicleTypeInput,
} = load("vehicle-energy")
const state = seedOperations(), directory = directoryOf(state)
function render(screen, ids, selected, extraProps = {}) {
  const calls = []
  const before = global.localStorage
  global.localStorage = { getItem: key => {
    if (selected) assert.ok(key.includes(`:${screen}:`))
    return selected ? JSON.stringify(selected) : null
  } }
  buttons = []
  try {
    const html = renderToStaticMarkup(React.createElement(Table, { screen, state, directory, ids,
      onDetail: id => calls.push(["detail", id]), onEdit: id => calls.push(["edit", id]),
      onIssue: id => calls.push(["issue", id]),
      onState: (id, preset) => calls.push(["state", id, preset]),
      onDelete: id => calls.push(["delete", id]),
      onCopyService: id => calls.push(["copy", id]),
      onRelated: (kind, id) => calls.push([kind, id]), onCard: (card, id) => calls.push(["card", card.id, id]),
      ...extraProps,
    }))
    const header = [...html.matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map(match => match[1].replace(/<[^>]+>/g, ""))
    const cells = [...html.matchAll(/<td\b[^>]*>(.*?)<\/td>/g)].map(match => match[1].replace(/<[^>]+>/g, ""))
    return { html, header, cells, calls, buttons: [...buttons] }
  } finally { global.localStorage = before }
}

test("management lists render independent columns and preserve edit and cross-screen actions", () => {
  const fixtures = [
    ["subscriptions", state.subscriptions[0].id, state.subscriptions[0].id, "Mã thuê bao", "Chủ thuê bao"],
    ["customers", directory.customers[0].id, directory.customers[0].id, "Mã khách hàng", "Tên khách hàng"],
    ["vehicles", directory.vehicles[0].id, directory.vehicles[0].plate, "Biển số xe", "Mã thẻ RFID"],
    ["services", directory.services[0].id, directory.services[0].id, "Mã dịch vụ", "Tên dịch vụ"],
  ]
  for (const [screen, id, firstCell, first, second] of fixtures) {
    const result = render(screen, [id])
    assert.equal(result.header[0], first)
    assert.ok(result.header.includes(second))
    assert.ok(result.header.includes("Thao tác"))
    assert.equal(result.cells[0], firstCell)
    assert.equal(result.cells.length, result.header.length)
    assert.ok(!result.html.includes("sm-secondary"))
    const edit = result.buttons.find(button => /^(Sửa|Chỉnh sửa) /.test(button["aria-label"] || ""))
    assert.ok(edit)
    edit.onClick()
    assert.deepEqual(result.calls.pop(), ["edit", id])
    if (screen !== "subscriptions") {
      const related = result.buttons.find(button => typeof button.children === "number")
      related.onClick()
      assert.deepEqual(result.calls.pop(), [screen === "customers" ? "customer" : screen === "vehicles" ? "vehicle" : "service", id])
    } else {
      const card = subscriberCards(state).get(id)
      result.buttons.find(button => button.children === card.id).onClick()
      assert.deepEqual(result.calls.pop(), ["card", card.id, id])
    }
  }
})

test("saved column order exposes optional information without removing identity or actions", () => {
  const customer = directory.customers[0]
  const result = render("customers", [customer.id], ["phone", "identity", "name", "invalid-old-column"])
  assert.deepEqual(result.header, ["Mã khách hàng", "Số điện thoại", "CCCD", "Tên khách hàng", "Thao tác"])
  assert.equal(result.cells[1], customer.phone || "—")
  assert.ok(!result.header.includes("Nguồn"))
  const vehicle = directory.vehicles[0]
  const next = render("vehicles", [vehicle.id], ["rfid", "color", "status"])
  assert.deepEqual(next.header, ["Biển số xe", "Mã thẻ RFID", "Màu xe", "Thao tác"])
  assert.ok(!next.header.includes("Trạng thái"))
  assert.ok(!next.header.includes("CCCD"))
})

test("vehicle filters OR selected variants while keeping broad service scopes and unknown vehicles truthful", () => {
  const selected = ["Ô tô|Xăng/dầu", "Ô tô|Điện"]
  assert.equal(matchesVehicleChoices("Ô tô", "Xăng/dầu", selected), true)
  assert.equal(matchesVehicleChoices("Ô tô", "Điện", selected), true)
  assert.equal(matchesVehicleChoices("Xe máy", "Điện", selected), false)
  assert.equal(matchesVehicleChoices("Ô tô", undefined, selected), false)
  assert.equal(matchesVehicleChoices("Ô tô", undefined, ["Ô tô|Chưa xác định"]), true)
  assert.equal(matchesVehicleChoices("Xe máy", undefined, ["Ô tô|Chưa xác định"]), false)
  assert.equal(matchesVehicleChoices("Ô tô", undefined, ["Ô tô|Điện"], true), true)
  assert.equal(matchesVehicleChoices("Ô tô", "Xăng/dầu", ["Ô tô|Điện"], true), false)
  assert.equal(matchesVehicleChoices("Xe đạp", "Điện", []), true)
  assert.equal(vehicleChoiceOptions().length, 6)
  assert.ok(vehicleChoiceOptions().every(option => !option.label.includes("Tất cả")))
})

test("subscription table exposes type, members, audit columns and quick state/cancel/delete actions", () => {
  const id = state.subscriptions[0].id
  const result = render("subscriptions", [id], ["id", "type", "owner", "members", "createdBy", "createdAt", "updatedBy", "updatedAt"])
  assert.deepEqual(result.header, ["Mã thuê bao", "Loại thuê bao", "Chủ thuê bao", "Thành viên", "Người tạo", "Ngày tạo", "Người cập nhật", "Cập nhật cuối", "Thao tác"])
  assert.ok(["Thuê bao tháng", "VIP"].includes(result.cells[1]))
  assert.notEqual(result.cells[4], "—")
  const pauseBtn = result.buttons.find(b => (b["aria-label"] || "").startsWith("Tạm ngừng thuê bao "))
  assert.ok(pauseBtn)
  pauseBtn.onClick()
  assert.deepEqual(result.calls.pop(), ["state", id, "Tạm ngừng"])
  const cancelBtn = result.buttons.find(b => (b["aria-label"] || "").startsWith("Hủy thuê bao "))
  assert.ok(cancelBtn)
  cancelBtn.onClick()
  assert.deepEqual(result.calls.pop(), ["state", id, "Đã hủy"])
  const deleteBtn = result.buttons.find(b => (b["aria-label"] || "").startsWith("Xóa thuê bao "))
  assert.ok(deleteBtn)
  deleteBtn.onClick()
  assert.deepEqual(result.calls.pop(), ["delete", id])
})

test("vehicle table renders STT, default Central columns without status, sortable headers and row delete", () => {
  const vehicle = directory.vehicles[0]
  const result = render("vehicles", [vehicle.id], null, {
    showIndexColumn: true,
    startIndex: 20,
    sortableColumns: ["plate", "rfid"],
    sortKey: "rfid",
    sortDir: "asc",
    onSort: () => {},
  })
  assert.deepEqual(result.header, [
    "STT",
    "Biển số xe",
    "Mã thẻ RFID",
    "Công ty PnL",
    "Hãng xe",
    "Loại phương tiện",
    "Màu xe",
    "Voucher",
    "Ngày tạo",
    "Cập nhật cuối",
    "Mô tả",
    "Số thuê bao",
    "Thao tác",
  ])
  assert.equal(result.cells[0], "21")
  assert.equal(result.cells[1], vehicle.plate)
  assert.ok(result.html.includes('aria-sort="ascending"'))
  const deleteBtn = result.buttons.find(b => b["aria-label"] === `Xóa xe ${vehicle.id}`)
  assert.ok(deleteBtn)
  deleteBtn.onClick()
  assert.deepEqual(result.calls.pop(), ["delete", vehicle.id])
})

test("vehicle list supports all 9 Central vehicle types, hard delete rules, and Excel import/export", () => {
  assert.equal(vehicleListTypeOptions().length, 9)
  assert.equal(parseVehicleTypeInput("MIXED").vehicle, "Hỗn hợp")
  assert.equal(parseVehicleTypeInput("Không biển số").code, "NO_PLATE")
  assert.equal(parseVehicleTypeInput("OTHER").vehicle, "Khác")
  assert.equal(matchesVehicleChoices("Hỗn hợp", "", ["Hỗn hợp|"]), true)
  assert.equal(matchesVehicleChoices("Hỗn hợp", "", ["Ô tô|Xăng/dầu"]), false)

  let next = saveManagedVehicle(state, {
    id: "",
    estate: "A",
    plate: "29C-555.99",
    vehicle: "Hỗn hợp",
    energy: "",
    brand: "Hyundai",
    color: "Trắng",
    active: true,
    note: "Xe hỗn hợp mới",
  })
  const createdId = directoryOf(next).vehicles[0].id
  assert.equal(directoryOf(next).vehicles[0].vehicle, "Hỗn hợp")
  assert.equal(directoryOf(next).vehicles[0].energy, "")

  // Unlinked vehicle can be deleted.
  const deleted = deleteManagedVehicle(next, createdId)
  assert.equal(directoryOf(deleted).vehicles.some(v => v.id === createdId), false)

  // Vehicle linked to any subscription (even cancelled) cannot be deleted.
  const linkedProfile = directoryOf(state).profiles.find(p => p.vehicleIds.length > 0)
  const linkedVehicleId = linkedProfile.vehicleIds[0]
  assert.throws(() => deleteManagedVehicle(state, linkedVehicleId), /Không thể xóa xe/)
  const cancelledState = changeSubscriberState(state, linkedProfile.id, "Đã hủy", "Hủy kiểm thử")
  assert.throws(() => deleteManagedVehicle(cancelledState, linkedVehicleId), /Không thể xóa xe/)

  // Excel export includes STT and 9-type display label.
  const exported = buildVehicleExportRows(next, [createdId])
  assert.equal(exported.length, 1)
  assert.equal(exported[0].STT, 1)
  assert.equal(exported[0]["Loại phương tiện"], "Hỗn hợp")

  // Excel import supports CREATE + UPDATE, rejects invalid rows without blocking valid ones.
  const template = buildVehicleImportTemplateSheets(state, "A")
  assert.equal(template.DanhMucThamChieu.length, 9)
  const demoRows = buildVehicleImportDemoRows(state, "A")
  const parsed = parseVehicleImportRecords(template.DanhSachXe)
  assert.ok(parsed.length >= 2)
  const checked = validateVehicleImportRows(state, "A", demoRows)
  assert.ok(checked.some(r => !r.error && r.resolvedMode === "Tạo mới"))
  assert.ok(checked.some(r => !r.error && r.resolvedMode === "Cập nhật"))
  assert.ok(checked.some(r => !!r.error))
  const applied = applyVehicleImportRows(state, "A", demoRows)
  assert.equal(applied.created, 2)
  assert.equal(applied.updated, 1)
  assert.equal(applied.skipped, 1)
  assert.equal(directoryOf(applied.state).vehicles.length, directoryOf(state).vehicles.length + 2)
})

test("subscription table renders monthly fee column and onTogglePayment action when provided", () => {
  const id = state.subscriptions.find((s) => s.type === "Thuê bao tháng").id
  const paymentInfoById = new Map([
    [
      id,
      {
        status: "Chưa thu",
        amount: 1250000,
        vatRate: 10,
      },
    ],
  ])
  const result = render(
    "subscriptions",
    [id],
    ["id", "owner", "status", "payment"],
    {
      billingMonth: "2026-12",
      paymentInfoById,
      onTogglePayment: (subId) => {
        // recorded via calls below
        paymentInfoById.set("clicked", { status: "Đã thu", amount: 0, vatRate: 0, reference: subId })
      },
    },
  )
  assert.ok(result.header.includes("Thu phí 12/2026"))
  assert.ok(result.html.includes("Chưa thu"))
  assert.ok(result.html.includes("1.250.000"))
  const payBtn = result.buttons.find((b) => b["aria-label"] === `Đánh dấu đã thu phí ${id}`)
  assert.ok(payBtn)
  payBtn.onClick()
  assert.equal(paymentInfoById.get("clicked").reference, id)
})
