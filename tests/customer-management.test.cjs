const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

const cache = new Map()
function load(name) {
  const filename = ["tsx", "ts"]
    .map((ext) => path.resolve(__dirname, "../src", `${name}.${ext}`))
    .find(fs.existsSync)
  assert.ok(filename, name)
  if (cache.has(filename)) return cache.get(filename).exports
  const compiled = new Module(filename, module)
  cache.set(filename, compiled)
  compiled.require = (id) => {
    if (id.startsWith("./")) return load(id.slice(2))
    return require(id)
  }
  compiled._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    filename,
  )
  return compiled.exports
}

const { seedOperations } = load("operations-model")
const {
  directoryOf,
  saveManagedCustomer,
  customerHistory,
} = load("subscription-model")
const {
  customerAreas,
  blocksForArea,
  unitsForBlock,
  shouldShowCustomerLocation,
} = load("customer-location")
const {
  searchAcResidents,
  planAcResidentFill,
  applyAcResidentFill,
} = load("customer-ac")
const {
  devicesForEstate,
  isFaceAngleLocked,
  hasValidFaceSignature,
  buildDemoCapturedFace,
  validateFacePhotos,
} = load("customer-faces")
const { customerPermissions } = load("customer-permissions")
const {
  buildCustomerExportRows,
  parseCustomerImportRecords,
  validateCustomerImportRows,
  applyCustomerImportRows,
  buildCustomerImportTemplateRows,
  buildCustomerImportDemoRows,
} = load("customer-transfer")
const Table = load("ManagementListTable").default

test("customer location cascade and conditional visibility match Central & CMS rules", () => {
  assert.ok(customerAreas.length >= 3)
  const ocpBlocks = blocksForArea("AREA-OCP")
  assert.ok(ocpBlocks.some((b) => b.code === "S1.01"))
  const units = unitsForBlock("S1.01", ["S1.01-9999"])
  assert.ok(units.some((u) => u.code === "S1.01-1205"))
  assert.ok(units.some((u) => u.code === "S1.01-9999"))

  assert.equal(shouldShowCustomerLocation({ group: "Cư dân" }), true)
  assert.equal(shouldShowCustomerLocation({ group: "Văn phòng" }), false)
  assert.equal(
    shouldShowCustomerLocation({ group: "Văn phòng", block: "S1.01" }),
    true,
  )
  assert.equal(
    shouldShowCustomerLocation({ group: "Gian hàng", apartment: "S1.01-1205" }),
    true,
  )
})

test("customer validation enforces conditional phone, apartment-scoped uniqueness, digits-only CCCD, and forced ACTIVE on create", () => {
  let state = seedOperations()
  // Creating a non-resident with no phone, no block, no apartment succeeds and forces active=true.
  state = saveManagedCustomer(state, {
    id: "",
    estate: "A",
    name: "Công ty Đối tác ABC",
    group: "Văn phòng",
    phone: "",
    email: "",
    identity: "1234",
    block: "",
    apartment: "",
    address: "",
    active: false,
    source: "Hệ thống",
    note: "",
  })
  const created = directoryOf(state).customers[0]
  assert.equal(created.active, true)
  assert.equal(created.identity, "1234")
  assert.equal(created.unitId, undefined)

  // Two customers without apartment may share the same phone number.
  state = saveManagedCustomer(state, {
    id: "",
    estate: "A",
    name: "Nhân viên A",
    group: "Nội bộ",
    phone: "0912000111",
    email: "",
    identity: "",
    block: "",
    apartment: "",
    address: "",
    active: true,
    source: "Hệ thống",
    note: "",
  })
  assert.doesNotThrow(() =>
    saveManagedCustomer(state, {
      id: "",
      estate: "A",
      name: "Nhân viên B",
      group: "Nội bộ",
      phone: "0912000111",
      email: "",
      identity: "",
      block: "",
      apartment: "",
      address: "",
      active: true,
      source: "Hệ thống",
      note: "",
    }),
  )

  // Selecting an apartment requires phone, and duplicate (phone, apartment) is rejected.
  assert.throws(
    () =>
      saveManagedCustomer(state, {
        id: "",
        estate: "A",
        name: "Cư dân thiếu SĐT",
        group: "Cư dân",
        phone: "",
        email: "",
        identity: "",
        block: "S1.01",
        apartment: "S1.01-1205",
        address: "",
        active: true,
        source: "Hệ thống",
        note: "",
      }),
    /số điện thoại/,
  )

  state = saveManagedCustomer(state, {
    id: "",
    estate: "A",
    name: "Cư dân 1",
    group: "Cư dân",
    phone: "0912000222",
    email: "",
    identity: "",
    block: "S1.01",
    apartment: "S1.01-1205",
    address: "",
    active: true,
    source: "Hệ thống",
    note: "",
  })
  assert.throws(
    () =>
      saveManagedCustomer(state, {
        id: "",
        estate: "A",
        name: "Cư dân 2 trùng",
        group: "Cư dân",
        phone: "0912000222",
        email: "",
        identity: "",
        block: "S1.01",
        apartment: "S1.01-1205",
        address: "",
        active: true,
        source: "Hệ thống",
        note: "",
      }),
    /đã tồn tại/,
  )

  // Non-digit CCCD is rejected.
  assert.throws(
    () =>
      saveManagedCustomer(state, {
        ...created,
        identity: "1234A",
      }),
    /chữ số/,
  )
})

test("customer audit history logs create, update, state transitions, and AC sync diffs", () => {
  let state = seedOperations()
  state = saveManagedCustomer(
    state,
    {
      id: "",
      estate: "A",
      name: "Nguyễn Audit",
      group: "Cư dân",
      phone: "0912999888",
      email: "audit@example.com",
      identity: "001090011223",
      areaId: "AREA-OCP",
      block: "S1.01",
      apartment: "S1.01-0802",
      address: "Hà Nội",
      active: true,
      source: "Hệ thống",
      note: "Khởi tạo",
    },
    { auditAction: "Đồng bộ từ AC", auditReason: "Lấy từ AC", actor: "Ban quản lý" },
  )
  const id = directoryOf(state).customers[0].id
  const current = directoryOf(state).customers[0]

  // Update both name and deactivate in one save -> records both Cập nhật & Ngừng hoạt động.
  state = saveManagedCustomer(
    state,
    { ...current, name: "Nguyễn Audit Mới", active: false },
    { actor: "Ban quản lý" },
  )
  const history = customerHistory(state, id)
  assert.equal(history.length, 3)
  assert.equal(history[0].action, "Ngừng hoạt động")
  assert.equal(history[1].action, "Cập nhật")
  assert.ok(history[1].changes.some((c) => c.field === "Tên khách hàng" && c.after === "Nguyễn Audit Mới"))
  assert.equal(history[2].action, "Đồng bộ từ AC")
  assert.equal(history[2].actor, "Ban quản lý")
})

test("AC resident search, conflict detection, and empty-only vs overwrite fill work cleanly", () => {
  const res = searchAcResidents("AREA-OCP", "S1.01-1205")
  assert.ok(res.rows.length >= 2)
  const resident = res.rows[0]
  assert.ok(resident.userId)
  assert.equal(searchAcResidents("AREA-OCP", "S1").rows.length, 0)

  const draft = {
    id: "",
    estate: "A",
    name: "Tên đã nhập sẵn",
    phone: "",
    email: "",
    identity: "",
    note: "",
    block: "",
    apartment: "",
    address: "",
    active: true,
    source: "Hệ thống",
    faces: [],
  }
  const { fill, plan } = planAcResidentFill(draft, resident)
  assert.deepEqual(plan.conflicts, ["name"])
  assert.ok(plan.empty.includes("phone"))
  assert.ok(plan.facePhoto && plan.facePhoto.angle === "CENTER")

  const emptyOnly = applyAcResidentFill(draft, fill, plan, false)
  assert.equal(emptyOnly.patch.name, undefined)
  assert.equal(emptyOnly.patch.phone, resident.phoneNumber)
  assert.equal(emptyOnly.patch.faces.length, 1)

  const overwritten = applyAcResidentFill(draft, fill, plan, true)
  assert.equal(overwritten.patch.name, resident.fullName)
  assert.equal(overwritten.patch.phone, resident.phoneNumber)
})

test("customer face devices, magic bytes signature, and 5-angle capture validation work", () => {
  assert.ok(devicesForEstate("A").length >= 2)
  assert.equal(isFaceAngleLocked("CENTER", false), false)
  assert.equal(isFaceAngleLocked("LEFT", false), true)
  assert.equal(isFaceAngleLocked("LEFT", true), false)

  assert.equal(hasValidFaceSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"), true)
  assert.equal(hasValidFaceSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "image/png"), true)
  assert.equal(hasValidFaceSignature(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), "image/png"), false)

  const fiveAngles = ["CENTER", "LEFT", "RIGHT", "UP", "DOWN"].map((angle) => ({
    angle,
    src: buildDemoCapturedFace(angle, "CAM-01"),
  }))
  assert.doesNotThrow(() => validateFacePhotos(fiveAngles))
})

test("customer import/export supports 13-column BE format, legacy update preservation, and error isolation", () => {
  const state = seedOperations()
  const templateRows = buildCustomerImportTemplateRows(state, "A")
  const parsed = parseCustomerImportRecords(templateRows)
  assert.ok(parsed.length >= 2)
  const checkedTemplate = validateCustomerImportRows(state, "A", parsed)
  assert.ok(checkedTemplate.every((r) => !r.error))

  const demoRows = buildCustomerImportDemoRows(state, "A")
  const applied = applyCustomerImportRows(state, "A", demoRows, "demo.xlsx", "Admin Local")
  assert.equal(applied.created, 2)
  assert.equal(applied.updated, 1)
  assert.equal(applied.skipped, 1)

  const exported = buildCustomerExportRows(
    applied.state,
    directoryOf(applied.state).customers.slice(0, 5).map((c) => c.id),
  )
  assert.equal(exported.length, 5)
  assert.ok("Nhóm thuê bao" in exported[0])
  assert.ok("Số hợp đồng" in exported[0])
  assert.ok("Hợp đồng đến" in exported[0])
  assert.ok("Số khuôn mặt" in exported[0])
  assert.equal("Đơn vị" in exported[0], false)
})

test("customer permissions enforce RBAC matrix and read-only customer table rendering", () => {
  assert.equal(customerPermissions({ role: "admin", estate: "" }).create, true)
  assert.equal(customerPermissions({ role: "operations", estate: "A" }).create, false)
  assert.equal(customerPermissions({ role: "operations", estate: "A" }).update, true)
  assert.equal(customerPermissions({ role: "finance", estate: "" }).readOnly, true)
  assert.equal(customerPermissions({ role: "finance", estate: "" }).exportFile, true)
  assert.equal(customerPermissions({ role: "security", estate: "B" }).readOnly, true)
  assert.equal(customerPermissions({ role: "security", estate: "B" }).exportFile, false)
  assert.equal(customerPermissions({ role: "security", estate: "B" }).scopedEstate, "B")

  const state = seedOperations()
  const directory = directoryOf(state)
  const customer = directory.customers[0]
  const html = renderToStaticMarkup(
    React.createElement(Table, {
      screen: "customers",
      state,
      directory,
      ids: [customer.id],
      showIndexColumn: true,
      startIndex: 10,
      canEdit: false,
      onDetail: () => {},
      onEdit: () => {},
      onIssue: () => {},
      onCopyService: () => {},
      onRelated: () => {},
      onCard: () => {},
    }),
  )
  assert.ok(html.includes(">STT<"))
  assert.ok(html.includes(">11<"))
  assert.ok(html.includes("Số khuôn mặt"))
  assert.equal(html.includes(">Đơn vị<"), false)
  assert.ok(html.includes(`aria-label="Xem khách hàng ${customer.id}"`))
  assert.equal(html.includes(`aria-label="Sửa khách hàng ${customer.id}"`), false)
})
