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

test("seedInfraState aligns with all Công ty PnL parks and exposes expected menus", () => {
  const state = infra.seedInfraState()
  const expectedLotCount = estates.reduce((sum, e) => sum + e.parks.length, 0)
  assert.equal(state.parkingLots.length, expectedLotCount)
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
      limitCarSlotEnabled: true,
      totalOtherSlots: "80",
      limitOtherSlotEnabled: false,
      latitude: "21.02",
      longitude: "105.91",
      description: "Cập nhật sức chứa",
    },
    "IT VCR",
  )
  assert.equal(updated.record.estateId, "C")
  assert.equal(updated.record.totalSlots, 150)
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
    assert.ok(nav.includes("<span>Quản lý khu vực</span>"))
    assert.ok(html.includes("<h1>Bãi xe</h1>"))
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete global[k]
      else global[k] = v
    }
  }
})
