const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

function loader() {
  const cache = new Map()
  return function load(name) {
    if (name.endsWith(".css")) return {}
    if (name === "react-qr-code") return { default: () => React.createElement("svg", { "data-qr": "1" }) }
    if (["Operations", "Parking", "Revenue", "SubscriptionManagement"].includes(name)) return { default: () => null }
    if (name === "useParking") return { default: () => ({ notices: [], exports: [], settings: {}, cutoff: "2026-10-28" }) }
    if (name === "useRevenueState") return { useRevenueState: () => ({ state: { receipts: [], closes: {} }, save() {} }) }
    const filename = ["ts", "tsx"].map((ext) => path.resolve(__dirname, "../src", `${name}.${ext}`)).find(fs.existsSync)
    assert.ok(filename, `Missing module: ${name}`)
    if (cache.has(filename)) return cache.get(filename).exports
    const compiled = new Module(filename, module)
    cache.set(filename, compiled)
    compiled.filename = filename
    compiled.require = (id) => (id.startsWith("./") ? load(id.slice(2)) : id === "react-qr-code" ? load(id) : require(id))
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
}

const load = loader()
const { estates } = load("data")
const { seedOperations } = load("operations-model")
const { modeAllowsScreen } = load("handoff-mode")
const infra = load("infra-model")
const Infrastructure = load("Infrastructure").default
const { ParkingLotSapSection, ParkingLotGatesDraftSection } = load("InfraParkingLots")

test("seedInfraState aligns with all Công ty PnL parks and exposes expected menus", () => {
  const state = infra.seedInfraState()
  const expectedLotCount = estates.reduce((sum, e) => sum + e.parks.length, 0)
  assert.equal(state.parkingLots.length, expectedLotCount)
  assert.equal(state.parkingLots.every((lot) => !("regionCode" in lot)), true)
  assert.ok(state.lanes.length >= 10)
  assert.ok(state.parkingFloors.length >= 4)
  assert.ok(state.areas.some((a) => a.dataSource === "COMS"))
  assert.ok(state.areas.some((a) => a.dataSource === "SYSTEM"))
  assert.ok(state.units.some((u) => u.dataSource === "COMS"))
  assert.ok(state.units.some((u) => u.dataSource === "SYSTEM"))

  for (const id of ["infra-parking-lots", "infra-lanes", "infra-locations"]) {
    assert.equal(infra.isInfraScreen(id), true)
    assert.equal(modeAllowsScreen("all", id), true)
    assert.equal(modeAllowsScreen("cards", id), true)
    assert.equal(modeAllowsScreen("behavior", id), false)
    assert.equal(modeAllowsScreen("revenue", id, false), false)
  }
})

test("parking lot validation, immutable company on edit, audit trail, and in-use delete guard", () => {
  const initial = infra.seedInfraState()

  // Coordinate pair & slot validation
  const bad = infra.validateParkingLotInput(initial, {
    name: "Bãi thử",
    estateId: "A",
    state: "ACTIVE",
    areaId: "",
    blockCode: "",
    floorId: "",
    totalSlots: "-5",
    limitCarSlotEnabled: false,
    totalOtherSlots: "100",
    limitOtherSlotEnabled: false,
    latitude: "21.01",
    longitude: "",
    description: "",
  })
  assert.ok(bad.totalSlots)
  assert.ok(bad.longitude)

  // Duplicate name within same estate rejected, same name in different estate allowed
  const dup = infra.validateParkingLotInput(initial, {
    name: "Hầm B1 – S1",
    estateId: "A",
    state: "ACTIVE",
    areaId: "",
    blockCode: "",
    floorId: "",
    totalSlots: "10",
    limitCarSlotEnabled: false,
    totalOtherSlots: "10",
    limitOtherSlotEnabled: false,
    latitude: "",
    longitude: "",
    description: "",
  })
  assert.ok(dup.name)

  // Create new parking lot
  const created = infra.saveParkingLot(
    initial,
    {
      name: "Bãi mới Khu Đông",
      estateId: "C",
      state: "ACTIVE",
      areaId: "AREA-SYS-01",
      blockCode: "D01",
      floorId: "FL-SYS-D01-01",
      totalSlots: "120",
      limitCarSlotEnabled: true,
      totalOtherSlots: "80",
      limitOtherSlotEnabled: false,
      latitude: "21.02",
      longitude: "105.91",
      description: "Bãi mới",
    },
    "Admin Local",
  )
  assert.equal(created.created, true)
  assert.match(created.record.code, /^BX-VEC-\d+$/)
  assert.equal(created.record.limitCarSlotEnabled, true)
  assert.equal(created.record.limitOtherSlotEnabled, false)

  // Update keeps estateId immutable and records audit diff
  const updated = infra.saveParkingLot(
    created.state,
    {
      id: created.record.id,
      name: "Bãi mới Khu Đông (đã cập nhật)",
      estateId: "A", // attempted change should be ignored
      state: "INACTIVE",
      areaId: "AREA-SYS-01",
      blockCode: "D01",
      floorId: "FL-SYS-D01-01",
      totalSlots: "150",
      limitCarSlotEnabled: false,
      totalOtherSlots: "80",
      limitOtherSlotEnabled: true,
      latitude: "21.02",
      longitude: "105.91",
      description: "Cập nhật sức chứa",
    },
    "IT VCR",
  )
  assert.equal(updated.record.estateId, "C")
  assert.equal(updated.record.totalSlots, 150)
  assert.equal(updated.record.limitCarSlotEnabled, false)
  assert.equal(updated.record.limitOtherSlotEnabled, true)
  assert.equal(updated.state.audits[0].entityId, created.record.id)
  assert.ok(updated.state.audits[0].changes.some((c) => c.field === "Tổng chỗ đỗ ô tô"))

  // Existing lot with lanes/floors/edge cannot be deleted
  assert.throws(() => infra.deleteParkingLot(updated.state, "A:0", 2), /còn cấu hình/)

  // Newly created empty lot can be deleted
  const afterDelete = infra.deleteParkingLot(updated.state, created.record.id, 0)
  assert.equal(
    afterDelete.parkingLots.some((l) => l.id === created.record.id),
    false,
  )
})

test("parking lot optional SAP integration fields: validation, save, audit diff, clear, and SSR", () => {
  const initial = infra.seedInfraState()

  assert.equal(infra.PARKING_LOT_SAP_FIELDS.length, 7)
  assert.deepEqual(
    infra.PARKING_LOT_SAP_FIELDS.map((f) => f.label),
    [
      "Profit Center",
      "Số hợp đồng",
      "Chi nhánh",
      "Số hóa đơn",
      "Posting Key",
      "Tài khoản / Mã đối tượng",
      "Tài khoản thay thế",
    ],
  )
  assert.deepEqual(
    infra.PARKING_LOT_SAP_FIELDS.map((f) => f.labelEn),
    [
      "Profit Center",
      "Contract Number",
      "Business Place",
      "Reference",
      "Posting Key",
      "Account",
      "Alternative Reconciliatn A/C",
    ],
  )

  const baseInput = {
    name: "Bãi xe SAP Demo",
    estateId: "B",
    state: "ACTIVE",
    areaId: "",
    blockCode: "",
    floorId: "",
    totalSlots: "100",
    limitCarSlotEnabled: false,
    totalOtherSlots: "50",
    limitOtherSlotEnabled: false,
    latitude: "",
    longitude: "",
    description: "",
  }

  // All 7 SAP fields are optional (empty strings pass validation & save cleanly)
  const emptySapInput = {
    ...baseInput,
    sapProfitCenter: "",
    sapContractNumber: "",
    sapBusinessPlace: "",
    sapReference: "",
    sapPostingKey: "",
    sapAccount: "",
    sapAlternativeReconAccount: "",
  }
  assert.deepEqual(infra.validateParkingLotInput(initial, emptySapInput), {})
  const createdEmpty = infra.saveParkingLot(initial, emptySapInput, "Admin Local")
  assert.equal(createdEmpty.record.sapProfitCenter, undefined)
  assert.equal(createdEmpty.record.sapAlternativeReconAccount, undefined)

  // Exceeding max length triggers field validation error
  const tooLong = infra.validateParkingLotInput(initial, {
    ...emptySapInput,
    sapProfitCenter: "X".repeat(infra.INFRA_FIELD_LIMITS.sapField + 1),
  })
  assert.ok(tooLong.sapProfitCenter)

  // Populating all 7 SAP fields trims & persists values and logs audit diffs
  const filledSapInput = {
    ...baseInput,
    id: createdEmpty.record.id,
    sapProfitCenter: " 421020 ",
    sapContractNumber: " 0000300000092 ",
    sapBusinessPlace: " B000 ",
    sapReference: " INV-2026-001 ",
    sapPostingKey: " 01 ",
    sapAccount: " 300001749 ",
    sapAlternativeReconAccount: " 1310900000 ",
  }
  const updatedSap = infra.saveParkingLot(createdEmpty.state, filledSapInput, "IT VCR")
  assert.equal(updatedSap.record.sapProfitCenter, "421020")
  assert.equal(updatedSap.record.sapContractNumber, "0000300000092")
  assert.equal(updatedSap.record.sapBusinessPlace, "B000")
  assert.equal(updatedSap.record.sapReference, "INV-2026-001")
  assert.equal(updatedSap.record.sapPostingKey, "01")
  assert.equal(updatedSap.record.sapAccount, "300001749")
  assert.equal(updatedSap.record.sapAlternativeReconAccount, "1310900000")
  assert.equal(updatedSap.state.audits[0].changes.length, 7)

  // Clearing an optional SAP field sets it back to undefined
  const clearedRef = infra.saveParkingLot(
    updatedSap.state,
    { ...filledSapInput, sapReference: "   " },
    "IT VCR",
  )
  assert.equal(clearedRef.record.sapReference, undefined)
  assert.equal(clearedRef.record.sapProfitCenter, "421020")

  // SSR of ParkingLotSapSection renders heading and all 7 optional fields without required markers
  const sapHtml = renderToStaticMarkup(
    React.createElement(ParkingLotSapSection, {
      lotForm: filledSapInput,
      lotErrors: {},
      lotSubmitted: false,
      readOnly: false,
      onChange: () => {},
    }),
  )
  assert.ok(sapHtml.includes("Thông tin để tích hợp SAP"))
  assert.equal(sapHtml.includes('class="required"'), false)
  for (const field of infra.PARKING_LOT_SAP_FIELDS) {
    assert.ok(sapHtml.includes(field.label), `Expected label ${field.label}`)
  }
})

test("parking floor map deletion guard and edge assignment lifecycle", () => {
  let state = infra.seedInfraState()

  // Floor pf-1 has a map -> cannot delete floor before removing map
  assert.throws(() => infra.deleteParkingFloor(state, "pf-1"), /còn bản đồ/)
  state = infra.deleteParkingFloorMap(state, "pf-1")
  state = infra.deleteParkingFloor(state, "pf-1")
  assert.equal(state.parkingFloors.some((f) => f.id === "pf-1"), false)

  // Edge assignment on C:0 is INACTIVE -> resync throws
  assert.throws(() => infra.resyncParkingLotEdge(state, "C:0", "Admin Local"), /tạm ngừng/)
  state = infra.assignParkingLotEdge(state, "C:0", "edge-5", "ACTIVE", "Admin Local")
  const activeAssignment = state.edgeAssignments.find((a) => a.parkingLotId === "C:0")
  assert.equal(activeAssignment.status, "ACTIVE")
  const prevVersion = activeAssignment.configVersion
  state = infra.resyncParkingLotEdge(state, "C:0", "Admin Local")
  assert.equal(
    state.edgeAssignments.find((a) => a.parkingLotId === "C:0").configVersion,
    prevVersion + 1,
  )
  state = infra.unassignParkingLotEdge(state, "C:0", "Admin Local")
  assert.equal(
    state.edgeAssignments.some((a) => a.parkingLotId === "C:0"),
    false,
  )
})

test("lane validation, immutable parking lot on edit, and deletion", () => {
  const initial = infra.seedInfraState()

  // Duplicate name inside same lot fails
  const dupErrors = infra.validateLaneInput(initial, {
    parkingLotId: "A:0",
    name: "làn vào ô tô 1",
    direction: "IN",
    vehicleType: "CAR",
    openMode: "AUTO",
    status: "ACTIVE",
    ip: "",
    hauntFace: false,
    description: "",
  })
  assert.ok(dupErrors.name)

  // Create lane
  const created = infra.saveLane(
    initial,
    {
      parkingLotId: "A:0",
      name: "Làn VIP S1",
      direction: "IN_OUT",
      vehicleType: "ELECTRIC_CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "10.12.1.88",
      hauntFace: true,
      description: "Làn dành riêng xe điện VIP",
    },
    "Admin Local",
  )
  assert.equal(created.created, true)
  assert.match(created.record.code, /^LN-VH01-\d+$/)

  // Edit keeps parkingLotId immutable
  const updated = infra.saveLane(
    created.state,
    {
      id: created.record.id,
      parkingLotId: "B:0", // ignored on edit
      name: "Làn VIP S1 (mở tay)",
      direction: "IN_OUT",
      vehicleType: "",
      openMode: "MANUAL",
      status: "INACTIVE",
      ip: "10.12.1.89",
      hauntFace: false,
      description: "Đã đổi chế độ",
    },
    "Admin Local",
  )
  assert.equal(updated.record.parkingLotId, "A:0")
  assert.equal(updated.record.vehicleType, undefined)
  assert.equal(updated.record.openMode, "MANUAL")

  const afterDelete = infra.deleteLane(updated.state, created.record.id)
  assert.equal(afterDelete.lanes.some((l) => l.id === created.record.id), false)
})

test("location COMS protection, cascading delete guard, and sync planning", () => {
  let state = infra.seedInfraState()
  const comsArea = state.areas.find((a) => a.dataSource === "COMS")
  const sysArea = state.areas.find((a) => a.dataSource === "SYSTEM")
  assert.ok(comsArea && sysArea)

  // COMS area cannot be edited or deleted
  assert.throws(
    () =>
      infra.saveLocationArea(state, {
        id: comsArea.id,
        fromComs: true,
        areaId: comsArea.areaId,
        plantId: comsArea.plantId,
        areaName: "Đổi tên",
      }),
    /COMS/,
  )
  assert.throws(() => infra.deleteLocationArea(state, comsArea.id), /COMS/)

  // Sync planning
  assert.equal(
    infra.planLocationSync({ level: "area", area: comsArea }, "all").canSync,
    true,
  )
  assert.equal(
    infra.planLocationSync({ level: "area", area: sysArea }, "all").canSync,
    false,
  )

  // SYSTEM area with children cannot be deleted
  assert.throws(() => infra.deleteLocationArea(state, sysArea.id), /trực thuộc/)

  // Create fresh SYSTEM area -> block -> floor -> unit, then unwind cleanly
  const newArea = infra.saveLocationArea(state, {
    fromComs: false,
    areaId: "",
    plantId: "",
    areaName: "Khu thử nghiệm mới",
  })
  state = newArea.state
  const newBlock = infra.saveLocationBlock(state, {
    areaId: newArea.record.areaId,
    blockCode: "T99",
    blockName: "Tòa T99",
    blockType: "HIGH_RISE_BUILDING",
  })
  state = newBlock.state
  const newFloor = infra.saveLocationFloor(state, {
    areaId: newArea.record.areaId,
    blockCode: "T99",
    floorCode: "10",
    floorName: "Tầng 10",
    description: "",
  })
  state = newFloor.state
  const newUnit = infra.saveLocationUnit(state, {
    unitCode: "T99-1001",
    unitName: "Căn 1001",
    areaId: newArea.record.areaId,
    blockCode: "T99",
    floorId: newFloor.record.floorId,
    description: "Căn mới",
  })
  state = newUnit.state

  // Floor in use by unit -> blocked
  assert.throws(() => infra.deleteLocationFloor(state, newFloor.record.id), /trực thuộc/)
  state = infra.deleteLocationUnit(state, newUnit.record.id)
  state = infra.deleteLocationFloor(state, newFloor.record.id)
  state = infra.deleteLocationBlock(state, newBlock.record.id)
  state = infra.deleteLocationArea(state, newArea.record.id)
  assert.equal(state.areas.some((a) => a.id === newArea.record.id), false)
})

test("all three infrastructure screens render cleanly via SSR with expected headings and data", () => {
  const state = infra.seedInfraState()
  const operations = seedOperations()
  const access = { role: "admin", estate: "" }

  const lotsHtml = renderToStaticMarkup(
    React.createElement(Infrastructure, {
      screen: "infra-parking-lots",
      state,
      onChange: () => {},
      access,
      operations,
      onNavigateServices: () => {},
      notify: () => {},
      onDirty: () => {},
    }),
  )
  assert.ok(lotsHtml.includes("<h1>Bãi xe</h1>"))
  assert.ok(lotsHtml.includes("Hầm B1 – S1"))
  assert.ok(lotsHtml.includes("Vinhomes"))

  const lanesHtml = renderToStaticMarkup(
    React.createElement(Infrastructure, {
      screen: "infra-lanes",
      state,
      onChange: () => {},
      access,
      operations,
      onNavigateServices: () => {},
      notify: () => {},
      onDirty: () => {},
    }),
  )
  assert.ok(lanesHtml.includes("<h1>Làn xe</h1>"))
  assert.ok(lanesHtml.includes("Làn vào ô tô 1"))

  const locHtml = renderToStaticMarkup(
    React.createElement(Infrastructure, {
      screen: "infra-locations",
      state,
      onChange: () => {},
      access,
      operations,
      onNavigateServices: () => {},
      notify: () => {},
      onDirty: () => {},
    }),
  )
  assert.ok(locHtml.includes("<h1>Danh sách khu vực</h1>"))
  assert.ok(locHtml.includes("Vinhomes Ocean Park"))
  assert.ok(locHtml.includes("S1.01-1205"))

  const { customerAreas } = load("customer-location")
  for (const area of customerAreas) {
    assert.ok(
      state.areas.some((a) => a.areaId === area.id && a.areaName === area.name),
      `Expected ${area.id} (${area.name}) to align with customer-location.ts`,
    )
  }
})

test("App sidebar places Bãi xe and Làn xe under Cấu hình and Quản lý khu vực at top level", () => {
  const prev = { window: global.window, location: global.location, localStorage: global.localStorage }
  try {
    global.location = { search: "?mode=all&module=infra-parking-lots", pathname: "/" }
    global.window = { location: global.location, innerWidth: 1400 }
    global.localStorage = { getItem: () => null }
    const appLoad = loader()
    const App = appLoad("App").default
    const html = renderToStaticMarkup(React.createElement(App))
    const nav = html.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)[1]
    const configGroup = nav.match(/<div role="group" aria-label="Cấu hình">([\s\S]*?)<\/div><\/div>/)[1]
    assert.ok(configGroup.includes("<span>Bãi xe</span>"))
    assert.ok(configGroup.includes("<span>Làn xe</span>"))
    assert.ok(configGroup.includes("<span>Biểu phí thuê bao</span>"))
    assert.ok(nav.includes("<span>Quản lý khu vực</span>"))
    assert.ok(!nav.includes("<span>Sức chứa và kế hoạch bãi xe</span>"))
    assert.ok(!nav.includes("<span>Tham số chỗ đỗ</span>"))
    assert.ok(html.includes("<h1>Bãi xe</h1>"))
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete global[k]
      else global[k] = v
    }
  }
})

test("Sức chứa theo loại xe, Giờ khai thác & Ca trực, and Kế hoạch giờ đỗ are integrated directly into Bãi xe without top-level tabs", () => {
  const { initialHandoffLocation } = load("handoff-mode")
  const { readSettings } = load("parking-data")
  const lotDecl = load("ParkingLotDeclarations")

  // Legacy URLs migrate cleanly into infra-parking-lots (with lotId + lotSection when site specified)
  const legacyDefault = initialHandoffLocation("?module=parking-capacity", "all")
  assert.equal(legacyDefault.params.get("module"), "infra-parking-lots")
  assert.equal(legacyDefault.params.get("configTab"), null)

  const legacySiteShifts = initialHandoffLocation(
    "?mode=parking&module=parking-capacity&configSite=A:0&configTab=schedules",
    "parking",
  )
  assert.equal(legacySiteShifts.mode, "parking")
  assert.equal(legacySiteShifts.params.get("module"), "infra-parking-lots")
  assert.equal(legacySiteShifts.params.get("lotId"), "A:0")
  assert.equal(legacySiteShifts.params.get("lotSection"), "schedules")
  assert.equal(legacySiteShifts.params.get("configSite"), null)
  assert.equal(legacySiteShifts.params.get("configTab"), null)

  const legacySettingsDefault = initialHandoffLocation("?module=parking-settings", "all")
  assert.equal(legacySettingsDefault.params.get("module"), "infra-parking-lots")
  assert.equal(legacySettingsDefault.params.get("configEstate"), null)
  assert.equal(legacySettingsDefault.params.get("configTab"), null)

  const legacySettingsSite = initialHandoffLocation(
    "?mode=parking&module=parking-settings&configSite=A:0&configEstate=A",
    "parking",
  )
  assert.equal(legacySettingsSite.mode, "parking")
  assert.equal(legacySettingsSite.params.get("module"), "infra-parking-lots")
  assert.equal(legacySettingsSite.params.get("lotId"), "A:0")
  assert.equal(legacySettingsSite.params.get("lotSection"), "thresholds")
  assert.equal(legacySettingsSite.params.get("configSite"), null)
  assert.equal(legacySettingsSite.params.get("configEstate"), null)

  // Validation & commit for Create Lot declarations (defaults to 24/24 operating hours 00:00–00:00)
  const validDraft = lotDecl.emptyCreateLotDeclarations()
  assert.equal(validDraft.scheduleFrom, "00:00")
  assert.equal(validDraft.scheduleTo, "00:00")
  assert.equal(validDraft.thresholdHours, "72")
  validDraft.capacities["Ô tô"] = { design: "300", planned: "280", actual: "260", charging: "20" }
  validDraft.capacities["Xe máy"] = { design: "90", planned: "80", actual: "70", charging: "12" }
  validDraft.plans = [{ id: "p-1", vehicle: "Ô tô", month: "2027-01", hours: "95000" }]
  validDraft.thresholdHours = "48"
  validDraft.thresholdNote = "Ngưỡng thử nghiệm"
  assert.equal(lotDecl.hasCreateLotDeclarationErrors(lotDecl.validateCreateLotDeclarations(validDraft)), false)

  const badDraft = lotDecl.emptyCreateLotDeclarations()
  badDraft.capacities["Ô tô"] = { design: "100", planned: "120", actual: "80", charging: "90" }
  badDraft.capacities["Xe máy"] = { design: "90", planned: "80", actual: "70", charging: "71" }
  badDraft.shifts = [{ name: "Ca 1", from: "07:00", to: "15:00" }]
  badDraft.thresholdHours = "0"
  badDraft.thresholdNote = "x".repeat(501)
  const badErrors = lotDecl.validateCreateLotDeclarations(badDraft)
  assert.equal(lotDecl.hasCreateLotDeclarationErrors(badErrors), true)
  assert.ok(badErrors.capacities["Ô tô"].planned)
  assert.ok(badErrors.capacities["Ô tô"].charging)
  assert.ok(badErrors.capacities["Xe máy"].charging)
  assert.ok(badErrors.shifts)
  assert.ok(badErrors.thresholdHours)
  assert.ok(badErrors.thresholdNote)

  const overMaxDraft = lotDecl.emptyCreateLotDeclarations()
  overMaxDraft.thresholdHours = "721"
  assert.ok(lotDecl.validateCreateLotDeclarations(overMaxDraft).thresholdHours)

  const baseSettings = readSettings()
  const committed = lotDecl.commitCreateLotDeclarations(
    baseSettings,
    "C:99",
    "Bãi mới · VEC",
    "C",
    validDraft,
    "Admin Local",
    "2026-12-10",
  )
  assert.ok(committed.capacities.some((c) => c.site === "C:99" && c.vehicle === "Ô tô" && c.design === 300 && c.charging === 20))
  const motorcycleCapacity = committed.capacities.find((c) => c.site === "C:99" && c.vehicle === "Xe máy")
  assert.equal(motorcycleCapacity?.charging, 12)
  assert.ok(committed.schedules.some((s) => s.site === "C:99" && s.shifts.length === 3))
  assert.ok(committed.plans.some((p) => p.site === "C:99" && p.month === "2027-01" && p.hours === 95000))
  assert.ok(committed.thresholds.some((t) => t.site === "C:99" && t.estate === "C" && t.hours === 48 && t.note === "Ngưỡng thử nghiệm"))
  assert.equal(committed.history.length, baseSettings.history.length + 5)

  const { thresholdAt, unusual, dayStart } = load("parking-model")
  assert.equal(thresholdAt(committed, "C:99", "2026-12-10"), 48)
  assert.equal(thresholdAt(committed, "B:2", "2026-12-10"), 72)
  const withLegacyEstateOnly = {
    ...committed,
    thresholds: [
      ...committed.thresholds,
      { id: "thr-legacy-b", estate: "B", hours: 36, note: "", effective: "2026-01-01", actor: "Admin", updated: "2026-01-01T00:00:00" },
    ],
  }
  assert.equal(thresholdAt(withLegacyEstateOnly, "B:2", "2026-12-10"), 36)
  assert.equal(thresholdAt(withLegacyEstateOnly, "B:0", "2026-12-10"), 72)

  // Per-lot unusual overstay check: same entry time can exceed on one lot (48h) and stay normal on another (72h)
  const checkDay = "2026-12-10"
  const entered60HoursAgo = dayStart(checkDay) + 1440 - 60 * 60
  const baseTrip = {
    vehicle: "Ô tô", group: "Vãng lai", plate: "30A-99999", ticket: "T1",
    owner: "", phone: "", entered: entered60HoursAgo, exited: null,
    laneIn: "L1", laneOut: "", sourceIn: "Làn tự động", sourceOut: "", due: 0, paid: 0, voucher: 0,
  }
  assert.equal(unusual({ ...baseTrip, id: "u-1", site: "C:99" }, committed, checkDay), true)
  assert.equal(unusual({ ...baseTrip, id: "u-2", site: "B:0" }, committed, checkDay), false)

  // SSR: Danh sách bãi xe is ONE single screen (no top-level tablist) with Ca trực column
  const state = infra.seedInfraState()
  const operations = seedOperations()
  const access = { role: "admin", estate: "" }
  const parkingModel = {
    settings: baseSettings,
    cutoff: "2026-12-09",
    actor: "Admin Local",
    save: () => true,
    exportFile: () => {},
  }

  const listHtml = renderToStaticMarkup(
    React.createElement(Infrastructure, {
      screen: "infra-parking-lots",
      state,
      onChange: () => {},
      access,
      operations,
      parkingModel,
      params: new URLSearchParams(),
      update: () => {},
      onNavigateServices: () => {},
      notify: () => {},
      onDirty: () => {},
    }),
  )
  assert.ok(listHtml.includes("<h1>Bãi xe</h1>"))
  assert.equal(listHtml.includes('role="tablist"'), false, "Danh sách bãi xe should not have a top-level tab bar")
  assert.ok(listHtml.includes("Ca trực"))
  assert.ok(listHtml.includes("3 ca"))
  assert.ok(listHtml.includes("Chưa khai báo"))

  // SSR: Create Lot blocks (single Sức chứa detail table + separate Giờ khai thác & Ca trực + Kế hoạch giờ đỗ)
  const createCapHtml = renderToStaticMarkup(
    React.createElement(lotDecl.CreateLotCapacityBlock, {
      draft: validDraft,
      errors: { capacities: {}, plans: {} },
      submitted: false,
      readOnly: false,
      onChange: () => {},
    }),
  )
  assert.ok(createCapHtml.includes("Quy hoạch") && createCapHtml.includes("Thực tế") && createCapHtml.includes("Trong đó chỗ sạc"))
  assert.ok(createCapHtml.includes("Ô tô") && createCapHtml.includes("Xe máy") && createCapHtml.includes("Xe đạp"))
  assert.match(createCapHtml, /aria-label="Ô tô chỗ sạc"/)
  assert.match(createCapHtml, /aria-label="Xe máy chỗ sạc"/)
  assert.doesNotMatch(createCapHtml, /aria-label="Xe đạp chỗ sạc"/)
  assert.deepEqual(lotDecl.effectiveLotTotals(committed, "C:99", 0, 0, "2026-12-10"), { car: 260, other: 70 })

  const motorbikeDraft = { ...lotDecl.buildLotDeclModalState("capacities", "C:99", committed, motorcycleCapacity), effective: "2026-12-11" }
  assert.equal(motorbikeDraft.charging, "12")
  assert.deepEqual(lotDecl.validateLotDeclDraft(motorbikeDraft, "C:99", committed, "2026-12-10"), {})
  const motorcycleEditHtml = renderToStaticMarkup(
    React.createElement(lotDecl.LotCapacityVersionsBlock, {
      lotId: "C:99",
      lotLabel: "Bãi mới · VEC",
      estateId: "C",
      settings: committed,
      access,
      actor: "Admin Local",
      save: () => true,
      notify: () => {},
      onCancel: () => {},
      initialDraft: motorbikeDraft,
    }),
  )
  assert.match(motorcycleEditHtml, /infra-inline-editor-row/)
  assert.match(motorcycleEditHtml, /aria-label="Trong đó chỗ sạc"[^>]*value="12"/)
  assert.equal(motorcycleEditHtml.includes("overlay"), false, "Capacity edit uses inline row, not popup overlay")

  const { aggregateDays } = load("parking-model")
  const { utilizationExport } = load("parking-export")
  const total = { ...aggregateDays([]), charging: motorcycleCapacity.charging }
  assert.equal(utilizationExport("Bãi mới · VEC", total, "Xe máy")["Chỗ sạc"], 12)

  const createSchedHtml = renderToStaticMarkup(
    React.createElement(lotDecl.CreateLotScheduleSection, {
      draft: validDraft,
      errors: { capacities: {}, plans: {} },
      submitted: false,
      readOnly: false,
      onChange: () => {},
    }),
  )
  assert.ok(createSchedHtml.includes("Giờ khai thác &amp; Ca trực"))
  assert.ok(createSchedHtml.includes("Thêm ca"))

  const schedDraft = lotDecl.buildLotDeclModalState("schedules", "C:99", committed)
  assert.deepEqual(lotDecl.validateLotDeclDraft(schedDraft, "C:99", committed), {})
  const schedInlineHtml = renderToStaticMarkup(
    React.createElement(lotDecl.LotSchedulesSection, {
      lotId: "C:99",
      lotLabel: "Bãi mới · VEC",
      estateId: "C",
      settings: committed,
      access,
      actor: "Admin Local",
      save: () => true,
      notify: () => {},
      onCancel: () => {},
      initialDraft: schedDraft,
    }),
  )
  assert.ok(schedInlineHtml.includes("infra-inline-editor-row"))
  assert.ok(schedInlineHtml.includes("Thêm ca"))
  assert.ok(schedInlineHtml.includes("Lưu khai báo"))

  const createPlansHtml = renderToStaticMarkup(
    React.createElement(lotDecl.CreateLotPlansSection, {
      draft: validDraft,
      errors: { capacities: {}, plans: {} },
      submitted: false,
      readOnly: false,
      onChange: () => {},
    }),
  )
  assert.ok(createPlansHtml.includes("Kế hoạch giờ đỗ"))
  assert.ok(createPlansHtml.includes("Thêm kế hoạch"))

  const planDraft = { ...lotDecl.buildLotDeclModalState("plans", "C:99", committed), month: "2027-02", effective: "2027-02-01", hours: "9000" }
  assert.deepEqual(lotDecl.validateLotDeclDraft(planDraft, "C:99", committed, "2026-12-10"), {})
  const planInlineHtml = renderToStaticMarkup(
    React.createElement(lotDecl.LotPlansSection, {
      lotId: "C:99",
      lotLabel: "Bãi mới · VEC",
      estateId: "C",
      settings: committed,
      access,
      actor: "Admin Local",
      save: () => true,
      notify: () => {},
      onCancel: () => {},
      initialDraft: planDraft,
    }),
  )
  assert.ok(planInlineHtml.includes("infra-inline-editor-row"))
  assert.match(planInlineHtml, /aria-label="Giờ đỗ kế hoạch"[^>]*value="9000"/)

  const createThresholdHtml = renderToStaticMarkup(
    React.createElement(lotDecl.CreateLotThresholdSection, {
      draft: validDraft,
      errors: { capacities: {}, plans: {} },
      submitted: false,
      readOnly: false,
      onChange: () => {},
    }),
  )
  assert.ok(createThresholdHtml.includes("Ngưỡng tồn bất thường"))
  assert.match(createThresholdHtml, /Ngưỡng tồn bất thường \(giờ\).*value="48"/)
  assert.ok(createThresholdHtml.includes("Ngưỡng thử nghiệm"))

  const thresholdDraft = lotDecl.buildLotDeclModalState("thresholds", "C:99", committed)
  assert.equal(thresholdDraft.kind, "thresholds")
  assert.equal(thresholdDraft.hours, "48")
  assert.deepEqual(lotDecl.validateLotDeclDraft(thresholdDraft, "C:99", committed), {})
  const thresholdInlineHtml = renderToStaticMarkup(
    React.createElement(lotDecl.LotThresholdsSection, {
      lotId: "C:99",
      lotLabel: "Bãi mới · VEC",
      estateId: "C",
      settings: committed,
      access,
      actor: "Admin Local",
      save: () => true,
      notify: () => {},
      onCancel: () => {},
      initialDraft: thresholdDraft,
    }),
  )
  assert.ok(thresholdInlineHtml.includes("infra-inline-editor-row"))
  assert.match(thresholdInlineHtml, /aria-label="Ngưỡng tồn bất thường \(giờ\)"[^>]*value="48"/)
  assert.ok(thresholdInlineHtml.includes("Ghi chú"))
  const committedThreshold = lotDecl.commitLotDeclDraft(committed, { ...thresholdDraft, hours: "60", note: "Cập nhật inline" }, "C:99", "Bãi mới · VEC", "C", "Admin Local")
  assert.ok(committedThreshold.thresholds.some((row) => row.site === "C:99" && row.hours === 60 && row.note === "Cập nhật inline"))

  // SSR: Edit Lot via deep link (?lotId=A:0) reuses Sức chứa without redundant Tổng chỗ inputs and renders separate Giờ khai thác & Ca trực and Kế hoạch giờ đỗ sections with no tablist
  const { seedSubscriptionFeeRules } = load("revenue-subscription-fees")
  let navLotId = ""
  const editHtml = renderToStaticMarkup(
    React.createElement(Infrastructure, {
      screen: "infra-parking-lots",
      state,
      onChange: () => {},
      access,
      operations,
      parkingModel,
      params: new URLSearchParams({ lotId: "A:0" }),
      update: () => {},
      onNavigateServices: () => {},
      subscriptionFees: seedSubscriptionFeeRules(),
      onNavigateSubscriptionFees: (lotId) => { navLotId = lotId },
      notify: () => {},
      onDirty: () => {},
    }),
  )
  assert.ok(editHtml.includes("Biểu phí thuê bao"))
  assert.ok(editHtml.includes("Cấu hình biểu phí"))
  assert.ok(editHtml.includes("BPTB-VH-CD-OTO"))
  assert.ok(editHtml.includes("Áp dụng chung 3 bãi"))
  assert.equal(navLotId, "")
  assert.ok(editHtml.includes("<h1>Chỉnh sửa bãi xe</h1>"))
  assert.equal(editHtml.includes('role="tablist"'), false, "Edit lot should split into separate sections, not a bundled tablist")
  assert.equal(editHtml.includes("Tổng chỗ đỗ ô tô"), false, "Redundant Tổng chỗ đỗ ô tô input should be omitted when Sức chứa theo loại xe is active")
  assert.equal(editHtml.includes("Tổng chỗ đỗ xe khác"), false, "Redundant Tổng chỗ đỗ xe khác input should be omitted when Sức chứa theo loại xe is active")
  assert.equal(editHtml.includes('aria-label="Vùng"'), false, "Region selector must not render on Parking Lot edit screen")
  assert.ok(editHtml.includes("Sức chứa theo loại xe"))
  assert.match(
    editHtml,
    /Sức chứa theo loại xe.*Kiểm soát xe vào bãi.*Giới hạn số chỗ ô tô.*Giới hạn số chỗ xe khác/,
  )
  assert.match(editHtml, /role="switch" name="limitCarSlotEnabled"[^>]*checked=""/)
  assert.match(editHtml, /role="switch" name="limitOtherSlotEnabled"[^>]*checked=""/)
  assert.ok(editHtml.includes("Khai báo sức chứa"))
  assert.ok(editHtml.includes("Giờ khai thác &amp; Ca trực"))
  assert.ok(editHtml.includes("Cập nhật ca trực"))
  assert.ok(editHtml.includes("Ca 1 06:00–14:00"))
  assert.ok(editHtml.includes("Kế hoạch giờ đỗ"))
  assert.ok(editHtml.includes("Thêm kế hoạch"))
  assert.ok(editHtml.includes("Ngưỡng tồn bất thường"))
  assert.ok(editHtml.includes("Cập nhật ngưỡng"))
  assert.ok(editHtml.includes("48 giờ"))
  assert.ok(editHtml.includes("36 giờ"))
  assert.equal(editHtml.includes("Lưu khai báo"), false, "No declaration inline editor open by default")
  assert.equal(editHtml.includes('class="overlay"'), false, "Edit lot screen opens no create/edit popup modal by default")
})

test("parking gate lifecycle, create-lot gate drafts, dependent lane assignment, and SSR", () => {
  let state = infra.seedInfraState()
  assert.ok(state.parkingGates.length >= 4)
  assert.ok(state.lanes.some((l) => l.gateId === "gate-1"))

  // Derived gate status: gate-1 (all ACTIVE) -> ACTIVE, gate-6 (0 lanes) -> INACTIVE
  assert.equal(infra.deriveParkingGateStatus(state.lanes, "gate-1"), "ACTIVE")
  assert.equal(infra.deriveParkingGateStatus(state.lanes, "gate-6"), "INACTIVE")

  // Gate validation: required name, duplicate name in lot, invalid/duplicate code
  const emptyErr = infra.validateParkingGateInput(state, {
    parkingLotId: "A:0",
    code: "",
    name: " ",
    description: "",
  })
  assert.ok(emptyErr.name)

  const dupNameErr = infra.validateParkingGateInput(state, {
    parkingLotId: "A:0",
    code: "",
    name: "cổng 1a",
    description: "",
  })
  assert.ok(dupNameErr.name)

  const dupCodeErr = infra.validateParkingGateInput(state, {
    parkingLotId: "A:0",
    code: "cg-vh01-01",
    name: "Cổng 3A",
    description: "",
  })
  assert.ok(dupCodeErr.code)

  const badCodeErr = infra.validateParkingGateInput(state, {
    parkingLotId: "A:0",
    code: "CG 03",
    name: "Cổng 3A",
    description: "",
  })
  assert.ok(badCodeErr.code)

  // Save new gate on existing lot -> auto-generates sequential code & starts INACTIVE (0 lanes)
  const createdGate = infra.saveParkingGate(
    state,
    {
      parkingLotId: "A:0",
      code: "",
      name: "Cổng 3A",
      description: "Cổng mới thêm trên màn sửa bãi",
    },
    "Admin Local",
  )
  state = createdGate.state
  assert.equal(createdGate.created, true)
  assert.match(createdGate.record.code, /^CG-VH01-\d+$/)
  assert.equal(infra.deriveParkingGateStatus(state.lanes, createdGate.record.id), "INACTIVE")

  // Edit gate -> code stays immutable, audit recorded
  const editedGate = infra.saveParkingGate(
    state,
    {
      id: createdGate.record.id,
      parkingLotId: "A:0",
      code: "HACKED-CODE",
      name: "Cổng 3A – Mở rộng",
      description: "Cập nhật mô tả",
    },
    "IT VCR",
  )
  state = editedGate.state
  assert.equal(editedGate.record.code, createdGate.record.code)
  assert.equal(editedGate.state.audits[0].action, "Cập nhật cổng")

  // Cannot assign a gate from another parking lot to a lane
  const crossLotErr = infra.validateLaneInput(state, {
    parkingLotId: "A:0",
    gateId: "gate-4",
    name: "Làn thử nghiệm",
    direction: "IN",
    vehicleType: "CAR",
    openMode: "AUTO",
    status: "ACTIVE",
    ip: "",
    hauntFace: false,
    description: "",
  })
  assert.ok(crossLotErr.gateId)

  // Assign ACTIVE lane + INACTIVE lane to gate -> ACTIVE -> LIMITED -> INACTIVE
  const activeLane = infra.saveLane(
    state,
    {
      parkingLotId: "A:0",
      gateId: createdGate.record.id,
      name: "Làn thử nghiệm Cổng 3A - 1",
      direction: "IN",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "ACTIVE",
      ip: "",
      hauntFace: false,
      description: "",
    },
    "Admin Local",
  )
  state = activeLane.state
  assert.equal(activeLane.record.gateId, createdGate.record.id)
  assert.equal(infra.deriveParkingGateStatus(state.lanes, createdGate.record.id), "ACTIVE")

  const inactiveLane = infra.saveLane(
    state,
    {
      parkingLotId: "A:0",
      gateId: createdGate.record.id,
      name: "Làn thử nghiệm Cổng 3A - 2",
      direction: "OUT",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "INACTIVE",
      ip: "",
      hauntFace: false,
      description: "",
    },
    "Admin Local",
  )
  state = inactiveLane.state
  assert.equal(infra.deriveParkingGateStatus(state.lanes, createdGate.record.id), "LIMITED")

  // Switch active lane to INACTIVE -> gate becomes INACTIVE
  state = infra.saveLane(
    state,
    {
      id: activeLane.record.id,
      parkingLotId: "A:0",
      gateId: createdGate.record.id,
      name: activeLane.record.name,
      direction: "IN",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "INACTIVE",
      ip: "",
      hauntFace: false,
      description: "",
    },
    "Admin Local",
  ).state
  assert.equal(infra.deriveParkingGateStatus(state.lanes, createdGate.record.id), "INACTIVE")

  // Gate deletion blocked while lanes remain attached
  assert.throws(() => infra.deleteParkingGate(state, createdGate.record.id, "Admin Local"), /làn xe trực thuộc/)

  // Unlink lanes from gate -> gate can now be deleted
  const unlinkedLane = infra.saveLane(
    state,
    {
      id: activeLane.record.id,
      parkingLotId: "A:0",
      gateId: "",
      name: activeLane.record.name,
      direction: "IN",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "INACTIVE",
      ip: "",
      hauntFace: false,
      description: "",
    },
    "Admin Local",
  )
  state = unlinkedLane.state
  assert.equal(unlinkedLane.record.gateId, undefined)
  assert.ok(unlinkedLane.state.audits[0].changes.some((c) => c.field === "Cổng"))

  state = infra.saveLane(
    state,
    {
      id: inactiveLane.record.id,
      parkingLotId: "A:0",
      gateId: "",
      name: inactiveLane.record.name,
      direction: "OUT",
      vehicleType: "CAR",
      openMode: "AUTO",
      status: "INACTIVE",
      ip: "",
      hauntFace: false,
      description: "",
    },
    "Admin Local",
  ).state
  state = infra.deleteParkingGate(state, createdGate.record.id, "Admin Local")
  assert.equal(state.parkingGates.some((g) => g.id === createdGate.record.id), false)

  // Create parking lot with initial gate drafts -> creates gates & blocks lot deletion
  const gateDrafts = [
    { id: "d1", code: "", name: "Cổng Đông", description: "Đón khách chính" },
    { id: "d2", code: "SVD_TD_TAY", name: "Cổng Tây", description: "" },
  ]
  assert.deepEqual(infra.validateCreateGateDrafts(state, gateDrafts), {})
  const lotWithGates = infra.saveParkingLot(
    state,
    {
      name: "Bãi 1 - Sân Vận Động",
      estateId: "C",
      state: "ACTIVE",
      areaId: "",
      blockCode: "",
      floorId: "",
      totalSlots: "20000",
      limitCarSlotEnabled: true,
      totalOtherSlots: "0",
      limitOtherSlotEnabled: false,
      latitude: "",
      longitude: "",
      description: "",
    },
    "Admin Local",
    gateDrafts,
  )
  const newLotGates = infra.gatesOfLot(lotWithGates.state, lotWithGates.record.id)
  assert.equal(newLotGates.length, 2)
  assert.equal(newLotGates[1].code, "SVD_TD_TAY")
  assert.throws(() => infra.deleteParkingLot(lotWithGates.state, lotWithGates.record.id, 0), /còn cấu hình/)

  // SSR: Create lot gate drafts section omits manual Trạng thái column
  const draftHtml = renderToStaticMarkup(
    React.createElement(ParkingLotGatesDraftSection, {
      drafts: gateDrafts,
      errors: {},
      submitted: false,
      readOnly: false,
      onChange: () => {},
    }),
  )
  assert.ok(draftHtml.includes("Cổng bãi xe"))
  assert.ok(draftHtml.includes("Thêm cổng"))
  assert.ok(draftHtml.includes("Cổng Đông"))
  assert.ok(draftHtml.includes("SVD_TD_TAY"))
  assert.equal(draftHtml.includes("<th>Trạng thái</th>"), false)

  // SSR: Edit lot gates table shows derived status Đang hoạt động
  const editLotHtml = renderToStaticMarkup(
    React.createElement(Infrastructure, {
      screen: "infra-parking-lots",
      state,
      onChange: () => {},
      access: { role: "admin", estate: "" },
      operations: seedOperations(),
      params: new URLSearchParams({ lotId: "A:0" }),
      update: () => {},
      onNavigateServices: () => {},
      notify: () => {},
      onDirty: () => {},
    }),
  )
  assert.ok(editLotHtml.includes("Cấu hình cổng bãi xe"))
  assert.ok(editLotHtml.includes("Cổng 1A"))
  assert.ok(editLotHtml.includes("Cổng 2A"))
  assert.ok(editLotHtml.includes("Đang hoạt động"))

  const laneListHtml = renderToStaticMarkup(
    React.createElement(Infrastructure, {
      screen: "infra-lanes",
      state,
      onChange: () => {},
      access: { role: "admin", estate: "" },
      operations: seedOperations(),
      onNavigateServices: () => {},
      notify: () => {},
      onDirty: () => {},
    }),
  )
  assert.ok(laneListHtml.includes("<th>Cổng</th>"))
  assert.ok(laneListHtml.includes("Cổng 1A"))
})
