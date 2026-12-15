const test = require("node:test")
const assert = require("node:assert/strict")
const {
  applyOperation,
  seedOperations,
  cardStatuses,
  operationMenus,
  warehouseBalances,
  lotSummary,
  matchesOperationGeography,
  operationDateRangeError,
  matchesOperationDateRange,
  isInventoryLivePeriod,
  inventoryPeriodError,
  inventorySourceCards,
} = require("/tmp/vparking-model-tests/operations-model.js")
const {
  checkCardImportRows,
  groupImportRowsByPark,
  resolveImportParkKey,
} = require("/tmp/vparking-model-tests/card-import.js")
const {
  createCardGeography,
  unclassifiedRegion,
} = require("/tmp/vparking-model-tests/card-regions.js")
const { lookupCards, defaultCardLookupFilters, sortCardLookupRows } = require("/tmp/vparking-model-tests/report-model.js")
const { estates, maxDate, today } = require("/tmp/vparking-model-tests/data.js")
const incident = (cardId, kind = "Hỏng") => ({
  id: "BB-TEST-001",
  cardId,
  kind,
  reason: "Kết quả kiểm tra vật lý của thẻ.",
  fee: 0,
  date: today,
  fromReturn: true,
})
const activeCard = (state) =>
  state.cards.find(
    (c) => c.status === "Đang hoạt động" && c.type === "Thuê bao tháng",
  )

test("direct imports preserve both printed codes and technology while cards retain the three main vehicle groups", () => {
  const state = seedOperations()
  const details = [{ id: "00000001", frontCode: "00001", rearCode: "00000002", technology: "Thẻ Mifare" }]
  const action = { kind: "import", lot: { id: "PN-TEST", estate: "A", park: estates[0].parks[0], supplier: "Không ghi nhận", date: today, ids: [details[0].id] }, type: "Vãng lai", vehicle: "Ô tô", details }
  const next = applyOperation(state, action)
  assert.equal(next.cards[0].id, "00000001")
  assert.equal(next.cards[0].frontCode, "00001")
  assert.equal(next.cards[0].rearCode, "00000002")
  assert.equal(next.cards[0].technology, "Thẻ Mifare")
  assert.equal(next.cards[0].status, "Trong kho")
  assert.equal("energies" in next.cards[0], false)
  assert.equal(next.cards[0].vehicle, "Ô tô")
  assert.equal(next.lots[0].ids.length, 1)
  assert.equal(next.activity[0].cardId, details[0].id)
  assert.equal(state.cards.some((row) => row.id === details[0].id), false)
  assert.throws(() => applyOperation(next, action), /đã tồn tại/)
  assert.throws(() => applyOperation(state, { ...action, details: [{ ...details[0], technology: "Unknown" }] }), /kiểu thẻ/)
  assert.throws(() => applyOperation(state, { ...action, details: [{ ...details[0], technology: "Thẻ UHF" }] }), /kiểu thẻ/)
})

test("only four states; every card belongs to a parking warehouse", () => {
  const state = seedOperations()
  assert.equal(cardStatuses.length, 4)
  assert.ok(
    state.cards.every(
      (c) =>
        cardStatuses.includes(c.status) &&
        estates.some((e) => e.id === c.estate && e.parks.includes(c.park)),
    ),
  )
})
test("return cannot complete without physical inspection", () => {
  const state = seedOperations(),
    card = activeCard(state)
  assert.throws(
    () =>
      applyOperation(state, {
        kind: "return",
        cardId: card.id,
        checked: false,
        result: "pass",
        reason: "Khách trả thẻ",
      }),
    /kiểm tra vật lý/,
  )
  assert.equal(
    state.cards.find((c) => c.id === card.id).status,
    "Đang hoạt động",
  )
})
test("passing inspection returns to the same warehouse and detaches subscription", () => {
  const state = seedOperations(),
    card = activeCard(state)
  const next = applyOperation(state, {
    kind: "return",
    cardId: card.id,
    checked: true,
    result: "pass",
    reason: "Khách ngừng thuê bao, đã kiểm tra đạt.",
  })
  const returned = next.cards.find((c) => c.id === card.id)
  assert.equal(returned.status, "Trong kho")
  assert.equal(returned.park, card.park)
  assert.equal(returned.subscription, "")
  assert.ok(next.subscriptions.find((s) => s.cardId === card.id).ended)
})
test("failed inspection requires and atomically creates a damage report", () => {
  const state = seedOperations(),
    card = activeCard(state),
    count = state.cards.filter((c) => c.status === "Trong kho").length
  const command = {
    kind: "return",
    cardId: card.id,
    checked: true,
    result: "damaged",
    reason: "Thẻ gãy, không sử dụng được.",
  }
  assert.throws(() => applyOperation(state, command), /biên bản hỏng/)
  const next = applyOperation(state, {
    ...command,
    incident: incident(card.id),
  })
  assert.equal(next.cards.find((c) => c.id === card.id).status, "Mất / hỏng")
  assert.equal(next.cards.filter((c) => c.status === "Trong kho").length, count)
  assert.equal(next.incidents[0].cardId, card.id)
})
test("failed damage report never partially returns a card", () => {
  const state = seedOperations(),
    card = activeCard(state)
  const report = { ...incident(card.id), id: state.incidents[0].id }
  assert.throws(
    () =>
      applyOperation(state, {
        kind: "return",
        cardId: card.id,
        checked: true,
        result: "damaged",
        reason: "Thẻ gãy",
        incident: report,
      }),
    /biên bản/,
  )
  assert.equal(
    state.cards.find((c) => c.id === card.id).status,
    "Đang hoạt động",
  )
})
test("visitor handoff validates all cards and same warehouse before any update", () => {
  const state = seedOperations(),
    cards = state.cards.filter(
      (c) => c.type === "Vãng lai" && c.status === "Trong kho",
    )
  const first = cards[0],
    other = cards.find((c) => c.estate !== first.estate)
  const handoff = {
    id: "BG-TEST-001",
    estate: first.estate,
    park: first.park,
    recipient: "Bảo vệ bàn thẻ",
    ids: [first.id, other.id],
    date: today,
    note: "",
  }
  assert.throws(
    () => applyOperation(state, { kind: "handoff", handoff }),
    /đúng bãi/,
  )
  const next = applyOperation(state, {
    kind: "handoff",
    handoff: { ...handoff, ids: [first.id] },
  })
  assert.equal(
    next.cards.find((c) => c.id === first.id).status,
    "Đang hoạt động",
  )
  assert.equal(next.cards.find((c) => c.id === first.id).park, first.park)
})
test("import blocks duplicates and creates cards in the receiving warehouse", () => {
  const state = seedOperations()
  const lot = {
    id: "LO-TEST-001",
    estate: "A",
    park: estates[0].parks[0],
    supplier: "Nhà cung cấp",
    date: today,
    ids: ["NEW-TEST-001"],
  }
  assert.throws(
    () =>
      applyOperation(state, {
        kind: "import",
        lot: { ...lot, ids: [state.cards[0].id] },
        type: "Vãng lai",
        vehicle: "Ô tô",
      }),
    /trùng/,
  )
  const next = applyOperation(state, {
    kind: "import",
    lot,
    type: "Vãng lai",
    vehicle: "Ô tô",
  })
  assert.equal(next.cards[0].status, "Trong kho")
  assert.equal(next.cards[0].park, lot.park)
})
test("activate only stock of the correct parking and validate resident information", () => {
  const state = seedOperations(),
    card = state.cards.find(
      (c) => c.status === "Trong kho" && c.vehicle === "Ô tô",
    )
  const subscription = {
    id: "TB-TEST-001",
    cardId: card.id,
    owner: "Nguyễn Minh Anh",
    phone: "0901234567",
    plate: "30A-888.99",
    type: "Thuê bao tháng",
    group: "Cư dân",
    apartment: "",
    contract: "",
    contractEnd: "",
    effectiveFrom: today,
    expiry: "2026-12-31",
    ended: false,
  }
  const command = {
    kind: "activate",
    subscription,
    park: card.park,
    vehicle: "Ô tô",
    replacement: false,
    reason: "",
  }
  assert.throws(() => applyOperation(state, command), /căn hộ/)
  const next = applyOperation(state, {
    ...command,
    subscription: { ...subscription, apartment: "S1-1205" },
  })
  assert.equal(
    next.cards.find((c) => c.id === card.id).status,
    "Đang hoạt động",
  )
  assert.ok(next.cards.find((c) => c.id === card.id).phone.includes("****"))
})
test("subscription loss must be locked first; terminal cards cannot be reopened", () => {
  const state = seedOperations(),
    card = activeCard(state)
  assert.throws(
    () =>
      applyOperation(state, {
        kind: "incident",
        incident: incident(card.id, "Mất"),
      }),
    /khóa thẻ/,
  )
  const locked = applyOperation(state, {
    kind: "lock",
    cardId: card.id,
    reason: "Khách báo mất thẻ",
  })
  const lost = applyOperation(locked, {
    kind: "incident",
    incident: incident(card.id, "Mất"),
  })
  assert.equal(lost.cards.find((c) => c.id === card.id).status, "Mất / hỏng")
  assert.throws(
    () =>
      applyOperation(lost, {
        kind: "unlock",
        cardId: card.id,
        reason: "Tìm thấy thẻ",
      }),
    /không thể/,
  )
})

test("lock and unlock require a reason and append audit entries", () => {
  const state = seedOperations(),
    card = activeCard(state)
  assert.throws(
    () =>
      applyOperation(state, {
        kind: "lock",
        cardId: card.id,
        reason: " ",
      }),
    /lý do/,
  )
  const locked = applyOperation(state, {
    kind: "lock",
    cardId: card.id,
    reason: "Khách báo mất thẻ",
  })
  assert.equal(locked.cards.find((c) => c.id === card.id).status, "Khóa")
  const unlocked = applyOperation(locked, {
    kind: "unlock",
    cardId: card.id,
    reason: "Khách tìm lại được thẻ",
  })
  assert.equal(
    unlocked.cards.find((c) => c.id === card.id).status,
    "Đang hoạt động",
  )
  assert.deepEqual(
    unlocked.activity.slice(0, 2).map((a) => a.title),
    ["Mở khóa thẻ", "Khóa thẻ"],
  )
  assert.equal(
    state.cards.find((c) => c.id === card.id).status,
    "Đang hoạt động",
  )
})

test("navigation separates customers, warehouse overview, merged import/handoff and one card lookup", () => {
  assert.equal(
    operationMenus.find((menu) => menu.id === "inventory").title,
    "Kho thẻ theo bãi",
  )
  assert.equal(
    operationMenus.find((menu) => menu.id === "imports").title,
    "Nhập & giao thẻ",
  )
  assert.equal(
    operationMenus.find((menu) => menu.id === "subscriptions").group,
    "Quản lý thuê bao",
  )
  assert.deepEqual(
    operationMenus
      .filter((menu) => menu.group === "Quản lý thẻ")
      .map((menu) => menu.id),
    ["inventory", "imports", "lookup", "incidents"],
  )
  assert.equal(operationMenus.filter((menu) => menu.id === "lookup").length, 1)
})

test("multi-park batch import splits into per-park lots and validates ambiguous park names", () => {
  const state = seedOperations()
  const rows = [
    { id: "SPLIT-001", parkKey: resolveImportParkKey(`${estates[0].parks[0]} · ${estates[0].short}`), technology: "Thẻ Mifare", error: "" },
    { id: "SPLIT-002", parkKey: "", technology: "Thẻ Mifare", error: "" },
    { id: "SPLIT-003", parkKey: resolveImportParkKey("Hầm B2 - S2"), technology: "Thẻ Proximity", error: "" },
    { id: "SPLIT-BAD", parkKey: resolveImportParkKey("Bãi ngoài trời"), technology: "Thẻ Mifare", error: "" },
  ]
  const checked = checkCardImportRows(rows, state.cards, "", "A:0")
  assert.equal(checked[0].error, "")
  assert.equal(checked[1].error, "")
  assert.equal(checked[2].error, "")
  assert.match(checked[3].error, /Tên bãi trùng/)

  const groups = groupImportRowsByPark(checked, "A:0")
  assert.equal(groups.length, 2)
  assert.equal(groups[0].park.key, "A:0")
  assert.equal(groups[0].rows.length, 2)
  assert.equal(groups[1].park.key, "A:1")
  assert.equal(groups[1].rows.length, 1)

  const items = groups.map((group, idx) => ({
    kind: "import",
    lot: {
      id: `LO-SPLIT-${idx + 1}`,
      estate: group.park.estate,
      park: group.park.park,
      supplier: "NCC Test",
      date: today,
      ids: group.rows.map((r) => r.id),
      batchGroup: "Đợt nhập test",
    },
    type: "Vãng lai",
    vehicle: "Ô tô",
    details: group.rows.map((r) => ({ id: r.id, technology: r.technology })),
  }))
  const next = applyOperation(state, { kind: "importBatch", items })
  assert.equal(next.cards.find((c) => c.id === "SPLIT-001").park, estates[0].parks[0])
  assert.equal(next.cards.find((c) => c.id === "SPLIT-002").park, estates[0].parks[0])
  assert.equal(next.cards.find((c) => c.id === "SPLIT-003").park, estates[0].parks[1])
  assert.equal(next.lots.some((l) => l.id === "LO-SPLIT-1"), true)
  assert.equal(next.lots.some((l) => l.id === "LO-SPLIT-2"), true)
})

test("lot-level transient handoff supports partial/full delivery and re-enables after card return", () => {
  const state = seedOperations()
  // Every lot (including opening-stock lots) contains strictly one card type
  assert.ok(state.lots.some((l) => l.opening))
  for (const l of state.lots) {
    const types = new Set(lotSummary(state, l).cards.map((c) => c.type))
    assert.equal(types.size, 1, `Lot ${l.id} should contain a single card type`)
  }

  const imported = applyOperation(state, {
    kind: "import",
    lot: {
      id: "LO-PARTIAL-001",
      estate: "A",
      park: estates[0].parks[0],
      supplier: "NCC Vãng lai",
      date: today,
      ids: ["VL-P-001", "VL-P-002", "VL-P-003"],
    },
    type: "Vãng lai",
    vehicle: "Ô tô",
  })
  const lot = imported.lots.find((l) => l.id === "LO-PARTIAL-001")
  assert.equal(lotSummary(imported, lot).readyTransientCards.length, 3)

  // Partial handoff: 2 of 3 cards
  const partial = applyOperation(imported, {
    kind: "handoff",
    handoff: {
      id: "BG-PARTIAL-001",
      lotId: lot.id,
      estate: lot.estate,
      park: lot.park,
      recipient: "Ca trưởng B1",
      date: today,
      ids: ["VL-P-001", "VL-P-002"],
      note: "Giao đợt 1",
    },
  })
  const afterPartial = lotSummary(partial, lot)
  assert.equal(afterPartial.inStockCount, 1)
  assert.equal(afterPartial.circulatingCount, 2)
  assert.equal(afterPartial.lostCount, 0)
  assert.equal(afterPartial.readyTransientCards.length, 1)
  assert.equal(afterPartial.readyTransientCards[0].id, "VL-P-003")
  assert.equal(afterPartial.handoffs.length, 1)

  // Deliver remaining 1 card -> lot is fully handed off
  const full = applyOperation(partial, {
    kind: "handoff",
    handoff: {
      id: "BG-PARTIAL-002",
      lotId: lot.id,
      estate: lot.estate,
      park: lot.park,
      recipient: "Ca trưởng B1",
      date: today,
      ids: ["VL-P-003"],
      note: "Giao đợt 2",
    },
  })
  assert.equal(lotSummary(full, lot).inStockCount, 0)
  assert.equal(lotSummary(full, lot).circulatingCount, 3)
  assert.equal(lotSummary(full, lot).readyTransientCards.length, 0)
  assert.equal(lotSummary(full, lot).handoffs.length, 2)

  // Return 1 card to warehouse -> lot immediately becomes deliverable again
  const returned = applyOperation(full, {
    kind: "return",
    cardId: "VL-P-001",
    checked: true,
    result: "pass",
    reason: "Thu hồi thẻ dư sau sự kiện",
  })
  assert.equal(lotSummary(returned, lot).inStockCount, 1)
  assert.equal(lotSummary(returned, lot).circulatingCount, 2)
  assert.equal(lotSummary(returned, lot).readyTransientCards.length, 1)
  assert.equal(lotSummary(returned, lot).readyTransientCards[0].id, "VL-P-001")

  // Monthly/VIP lot tracks progressive activation & damaged cards too
  const monthlyLot = applyOperation(state, {
    kind: "import",
    lot: {
      id: "LO-MONTHLY-001",
      estate: "A",
      park: estates[0].parks[0],
      supplier: "NCC Thuê bao",
      date: today,
      ids: ["TB-LOT-001", "TB-LOT-002"],
    },
    type: "Thuê bao tháng",
    vehicle: "Ô tô",
  })
  const mLot = monthlyLot.lots.find((l) => l.id === "LO-MONTHLY-001")
  assert.equal(lotSummary(monthlyLot, mLot).inStockCount, 2)
  assert.equal(lotSummary(monthlyLot, mLot).circulatingCount, 0)
  assert.equal(lotSummary(monthlyLot, mLot).transientCards.length, 0)
  const activated = applyOperation(monthlyLot, {
    kind: "activate",
    subscription: {
      id: "TB-LOT-SUB-1",
      cardId: "TB-LOT-001",
      owner: "Nguyễn Văn A",
      phone: "0901234567",
      plate: "30A-999.88",
      type: "Thuê bao tháng",
      group: "Cư dân",
      apartment: "S1-1001",
      contract: "",
      contractEnd: "",
      effectiveFrom: today,
      expiry: "2026-12-31",
      ended: false,
    },
    park: mLot.park,
    vehicle: "Ô tô",
    replacement: false,
    reason: "",
  })
  const damaged = applyOperation(activated, {
    kind: "incident",
    incident: { ...incident("TB-LOT-002", "Hỏng"), id: "BB-LOT-DMG-1", fromReturn: false },
  })
  const mSummary = lotSummary(damaged, mLot)
  assert.equal(mSummary.inStockCount, 0)
  assert.equal(mSummary.circulatingCount, 1)
  assert.equal(mSummary.lostCount, 1)
})

test("ready-stock calculation groups available cards by site, type and vehicle", () => {
  const state = seedOperations()
  const balances = warehouseBalances(state.cards)
  assert.equal(
    new Set(balances.map((row) => row.key)).size,
    estates.reduce((sum, estate) => sum + estate.parks.length, 0),
  )
  assert.equal(
    new Set(
      balances
        .filter((row) => row.park === "Bãi ngoài trời")
        .map((row) => row.key),
    ).size,
    3,
  )
  assert.equal(
    new Set(balances.map((row) => `${row.key}:${row.type}:${row.vehicle}`))
      .size,
    balances.length,
  )
  assert.equal(
    balances.reduce((sum, row) => sum + row.stock, 0),
    state.cards.filter((card) => card.status === "Trong kho").length,
  )
  for (const row of balances) {
    assert.equal(
      row.stock,
      state.cards.filter(
        (card) =>
          card.estate === row.key.split(":")[0] &&
          card.park === row.park &&
          card.type === row.type &&
          card.vehicle === row.vehicle &&
          card.status === "Trong kho",
      ).length,
    )
    assert.equal("active" in row, false)
    assert.equal("damaged" in row, false)
  }
})

test("warehouse overview updates the correct site immediately after importing and issuing cards", () => {
  const state = seedOperations()
  const before = warehouseBalances(state.cards)
  const ready = (rows) =>
    rows
      .filter((row) => row.key === "A:2")
      .reduce((sum, row) => sum + row.stock, 0)
  const imported = applyOperation(state, {
    kind: "import",
    lot: {
      id: "LO-OVERVIEW-001",
      estate: "A",
      park: estates[0].parks[2],
      supplier: "Nhà cung cấp",
      date: today,
      ids: ["OVERVIEW-001"],
    },
    type: "Vãng lai",
    vehicle: "Ô tô",
  })
  const balances = warehouseBalances(imported.cards)
  assert.equal(ready(balances), ready(before) + 1)
  assert.deepEqual(
    balances.filter((row) => row.key !== "A:2"),
    before.filter((row) => row.key !== "A:2"),
  )
  const issued = applyOperation(imported, {
    kind: "handoff",
    handoff: {
      id: "BG-OVERVIEW-001",
      estate: "A",
      park: estates[0].parks[2],
      recipient: "Người nhận tại bãi",
      date: today,
      ids: ["OVERVIEW-001"],
      note: "",
    },
  })
  assert.equal(ready(warehouseBalances(issued.cards)), ready(before))
})

test("an empty warehouse stays visible with zero ready cards", () => {
  const balances = warehouseBalances([])
  assert.equal(balances.length, 9)
  assert.ok(balances.every((row) => row.stock === 0))
})

test("card lookup sorting orders by id, status, timestamps and numeric fields with empty values last", () => {
  const base = seedOperations().cards[0]
  const rows = [
    { card: { ...base, id: "C-10", status: "Trong kho", owner: "—", unused: 0, createdAt: "2026-10-02T08:00:00Z" } },
    { card: { ...base, id: "C-2", status: "Đang hoạt động", owner: "An", unused: 12, createdAt: "2026-10-01T08:00:00Z" } },
    { card: { ...base, id: "C-1", status: "Khóa", owner: "Bình", unused: 3, createdAt: "2026-10-03T08:00:00Z" } },
  ]
  assert.deepEqual(
    sortCardLookupRows(rows, { key: "id", desc: false }, today).map((r) => r.card.id),
    ["C-1", "C-2", "C-10"],
  )
  assert.deepEqual(
    sortCardLookupRows(rows, { key: "id", desc: true }, today).map((r) => r.card.id),
    ["C-10", "C-2", "C-1"],
  )
  assert.deepEqual(
    sortCardLookupRows(rows, { key: "owner", desc: false }, today).map((r) => r.card.id),
    ["C-2", "C-1", "C-10"],
  )
  assert.deepEqual(
    sortCardLookupRows(rows, { key: "createdAt", desc: true }, today).map((r) => r.card.id),
    ["C-1", "C-10", "C-2"],
  )
  assert.deepEqual(
    sortCardLookupRows(rows, { key: "unused", desc: true }, today).map((r) => r.card.id),
    ["C-2", "C-1", "C-10"],
  )
})

test("operation geography filter enforces Công ty → Vùng → TTTM/Bãi xe hierarchy and custom lot regions", () => {
  const b0 = estates[1].parks[0] // Hầm B1 – VMM Ocean Park (KEY-VMM-VCC-VCP)
  const b1 = estates[1].parks[1] // Hầm B2 – VMM Smart City (KEY-VMM-VCC)
  const a0 = estates[0].parks[0] // Hầm B1 – S1 (UNCLASSIFIED)

  assert.equal(matchesOperationGeography("B", b0, { estate: [], regionCodes: ["KEY-VMM-VCC-VCP"], park: [] }), true)
  assert.equal(matchesOperationGeography("B", b1, { estate: [], regionCodes: ["KEY-VMM-VCC-VCP"], park: [] }), false)
  assert.equal(matchesOperationGeography("A", a0, { estate: [], regionCodes: [unclassifiedRegion], park: [] }), true)
  assert.equal(matchesOperationGeography("B", b0, { estate: ["B"], regionCodes: ["KEY-VMM-VCC"], park: [] }), false)
  assert.equal(matchesOperationGeography("B", b0, { estate: ["B"], regionCodes: ["KEY-VMM-VCC-VCP"], park: [`B::${b0}`] }), true)
  assert.equal(matchesOperationGeography("B", b0, { estate: ["B"], regionCodes: ["KEY-VMM-VCC-VCP"], park: [`B::${b1}`] }), false)

  const customGeo = createCardGeography(
    [
      { id: "B:0", name: b0, estateId: "B", regionCode: "V1" },
      { id: "B:1", name: b1, estateId: "B", regionCode: "V2" },
    ],
    "B",
  )
  assert.equal(matchesOperationGeography("B", b0, { estate: [], regionCodes: ["V1"], park: [] }, customGeo), true)
  assert.equal(matchesOperationGeography("B", b0, { estate: [], regionCodes: ["KEY-VMM-VCC-VCP"], park: [] }, customGeo), false)
  assert.equal(matchesOperationGeography("A", a0, { estate: [], regionCodes: [], park: [] }, customGeo), false)
})

test("operation date range filters lots, handoffs, and incidents accurately", () => {
  const state = seedOperations()
  assert.equal(operationDateRangeError({ start: "", end: "" }), "")
  assert.equal(operationDateRangeError({ start: "2026-10-01", end: "2026-10-29" }), "")
  assert.match(operationDateRangeError({ start: "2026-10-20", end: "2026-10-10" }), /Từ ngày/)

  assert.equal(matchesOperationDateRange("2026-10-16", { start: "", end: "" }), true)
  assert.equal(matchesOperationDateRange("2026-10-16", { start: "2026-10-16", end: "" }), true)
  assert.equal(matchesOperationDateRange("2026-10-16", { start: "", end: "2026-10-15" }), false)

  const openingLots = state.lots.filter((l) => matchesOperationDateRange(l.date, { start: "2026-09-01", end: "2026-09-30" }))
  assert.ok(openingLots.length > 0 && openingLots.every((l) => l.opening))

  const todayLots = state.lots.filter((l) => matchesOperationDateRange(l.date, { start: today, end: today }))
  assert.ok(todayLots.length > 0 && todayLots.every((l) => !l.opening))

  const oct28Handoffs = state.handoffs.filter((h) => matchesOperationDateRange(h.date, { start: maxDate, end: maxDate }))
  assert.equal(oct28Handoffs.length, state.handoffs.length)
  assert.equal(state.handoffs.filter((h) => matchesOperationDateRange(h.date, { start: today, end: today })).length, 0)

  const octIncidents = state.incidents.filter((i) => matchesOperationDateRange(i.date, { start: "2026-10-16", end: "2026-10-16" }))
  assert.equal(octIncidents.length, state.incidents.length)
  assert.equal(state.incidents.filter((i) => matchesOperationDateRange(i.date, { start: "2026-10-17", end: today })).length, 0)
})

test("inventory time filter switches cleanly between live cards and historical snapshots reconciling with card lookup", () => {
  const state = seedOperations()
  assert.equal(isInventoryLivePeriod({ start: today, end: today }), true)
  assert.equal(inventoryPeriodError({ start: today, end: today }), "")
  assert.equal(inventoryPeriodError({ start: "2026-10-01", end: maxDate }), "")
  assert.match(inventoryPeriodError({ start: "2026-08-31", end: maxDate }), /01\/09\/2026/)
  assert.match(inventoryPeriodError({ start: "2026-10-20", end: "2026-10-10" }), /Từ ngày/)
  assert.match(inventoryPeriodError({ start: "2026-10-01", end: today }), /01\/09\/2026/)

  const live = inventorySourceCards(state.cards, { start: today, end: today })
  assert.equal(live.isSnapshot, false)
  assert.equal(live.cards, state.cards)

  const midOct = inventorySourceCards(state.cards, { start: "2026-10-01", end: "2026-10-15" })
  assert.equal(midOct.isSnapshot, true)
  assert.equal(midOct.asOf, "2026-10-15")
  assert.equal(midOct.cards.filter((c) => c.status === "Mất / hỏng").length, 0)

  const endOct = inventorySourceCards(state.cards, { start: "2026-10-01", end: maxDate })
  assert.equal(endOct.isSnapshot, true)
  assert.equal(endOct.cards.filter((c) => c.status === "Mất / hỏng").length, 10)

  const b0 = estates[1].parks[0]
  const invB0 = endOct.cards.filter((c) =>
    matchesOperationGeography(c.estate, c.park, { estate: ["B"], regionCodes: ["KEY-VMM-VCC-VCP"], park: [`B::${b0}`] }),
  )
  const lookupB0 = lookupCards({
    ...defaultCardLookupFilters,
    mode: "snapshot",
    start: "2026-10-01",
    end: maxDate,
    estate: ["B"],
    regionCodes: ["KEY-VMM-VCC-VCP"],
    park: [`B::${b0}`],
  })
  assert.equal(invB0.length, lookupB0.cards.length)
})
