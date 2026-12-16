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
    if (name === "react-qr-code") {
      return { default: () => React.createElement("svg", { "data-qr": "1" }) }
    }
    if (
      ["Operations", "Parking", "Revenue", "SubscriptionManagement"].includes(
        name,
      )
    ) {
      return { default: () => null }
    }
    if (name === "useParking") {
      return {
        default: () => ({
          notices: [],
          exports: [],
          settings: {},
          cutoff: "2026-12-13",
        }),
      }
    }
    if (name === "useRevenueState") {
      return {
        useRevenueState: () => ({
          state: { receipts: [], closes: {} },
          save() {},
        }),
      }
    }
    const filename = ["ts", "tsx"]
      .map((ext) => path.resolve(__dirname, "../src", `${name}.${ext}`))
      .find(fs.existsSync)
    assert.ok(filename, `Missing module: ${name}`)
    if (cache.has(filename)) return cache.get(filename).exports
    const compiled = new Module(filename, module)
    cache.set(filename, compiled)
    compiled.filename = filename
    compiled.require = (id) =>
      id.startsWith("./")
        ? load(id.slice(2))
        : id === "react-qr-code"
          ? load(id)
          : require(id)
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
const infra = load("infra-model")
const { seedOperations } = load("operations-model")
const { modeAllowsScreen } = load("handoff-mode")
const vh = load("vehicle-history-model")
const VehicleHistory = load("VehicleHistory").default

const REF_DAY = "2026-12-14"
const REF_NOW_MS = Date.parse(`${REF_DAY}T23:59:59+07:00`)

test("seedVehicleHistories satisfies accounting invariants and covers all edge scenarios", () => {
  const infraState = infra.seedInfraState()
  const operations = seedOperations()
  const rows = vh.seedVehicleHistories(infraState, operations, REF_DAY)

  const defaultLotRows = rows.filter((r) => r.parkingLotId === "A:0")
  assert.ok(defaultLotRows.length >= 24, "A:0 should have > 1 page of records")
  assert.equal(
    rows.filter((r) => r.parkingLotId === "C:2").length,
    0,
    "C:2 reserve lot should be empty to demonstrate empty state",
  )

  for (const row of rows) {
    if (row.state === "EXITED") {
      assert.ok(row.checkOutAt !== null, `${row.id} exited must have checkOutAt`)
      const left =
        (row.parkingFee ?? 0) -
        (row.promotionVinfastAmount ?? 0) -
        (row.promotionAmount ?? 0) -
        (row.reservationAmount ?? 0) -
        (row.manualVoucherApplied ?? 0)
      const right = (row.amountDue ?? 0) - (row.lostCardFee ?? 0)
      assert.equal(left, right, `Accounting equation mismatch on ${row.id}`)
      const paidSum =
        (row.bankTransfer ?? 0) +
        (row.walletAmount ?? 0) +
        (row.cashAmount ?? 0)
      assert.equal(paidSum, row.amountDue ?? 0, `Payment sum mismatch on ${row.id}`)
    } else {
      assert.equal(row.checkOutAt, null, `${row.id} non-exited must have null checkOutAt`)
      assert.equal(row.parkingFee, undefined)
      assert.equal(row.amountDue, undefined)
      assert.equal(row.bankTransfer, undefined)
      assert.equal(row.walletAmount, undefined)
      assert.equal(row.cashAmount, undefined)
    }
  }

  // Coverage assertions
  const states = new Set(rows.map((r) => r.state))
  assert.ok(states.has("PARKED"))
  assert.ok(states.has("EXITED"))
  assert.ok(states.has("MISSED_CHECKOUT"))

  const vehicleTypes = new Set(rows.map((r) => r.vehicleType))
  for (const vt of [
    "CAR",
    "ELECTRIC_CAR",
    "MOTORBIKE",
    "ELECTRIC_MOTORBIKE",
    "BICYCLE",
    "ELECTRIC_BICYCLE",
    "NO_PLATE",
  ]) {
    assert.ok(vehicleTypes.has(vt), `Missing vehicleType ${vt}`)
  }

  assert.ok(rows.some((r) => (r.promotionVinfastAmount ?? 0) > 0))
  assert.ok(rows.some((r) => (r.promotionAmount ?? 0) > 0))
  assert.ok(rows.some((r) => (r.reservationAmount ?? 0) > 0))
  assert.ok(
    rows.some(
      (r) => (r.manualVoucherAmount ?? 0) > (r.manualVoucherApplied ?? 0),
    ),
  )
  assert.ok(rows.some((r) => (r.lostCardFee ?? 0) > 0))
  assert.ok(rows.some((r) => r.isBlacklisted === true))
  assert.ok(rows.some((r) => r.paymentType === "SUBSCRIBER" && r.checkinCustomerCode))
  assert.ok(rows.some((r) => r.lpn.startsWith("KB_")))
  assert.ok(rows.some((r) => !r.checkInImageId))
})

test("column model exposes 40 columns (10 visible, 30 hidden) and manualVoucher display", () => {
  const keys = Object.keys(vh.VEHICLE_HISTORY_COLUMNS)
  assert.equal(keys.length, 40)
  assert.deepEqual(vh.DEFAULT_VISIBLE_VEHICLE_HISTORY_COLUMNS, [
    "cardNumber",
    "lpn",
    "vehicleType",
    "service",
    "checkInAt",
    "checkOutAt",
    "parkDuration",
    "promotionVinfast",
    "amountDue",
    "state",
  ])
  assert.equal(vh.DEFAULT_HIDDEN_VEHICLE_HISTORY_COLUMNS.size, 30)
  for (const extraKey of [
    "customerGroup",
    "lpnInEdited",
    "lpnOutEdited",
    "forced",
    "revenueDay",
    "revenueShift",
    "voucherCode",
    "netAmount",
    "vatAmount",
  ]) {
    assert.ok(keys.includes(extraKey), extraKey)
    assert.ok(vh.DEFAULT_HIDDEN_VEHICLE_HISTORY_COLUMNS.has(extraKey), extraKey)
  }
  assert.ok(vh.VEHICLE_HISTORY_CURRENCY_COLUMNS.has("netAmount"))
  assert.ok(vh.VEHICLE_HISTORY_CURRENCY_COLUMNS.has("vatAmount"))

  const moneyKeys = keys.filter((k) =>
    [
      "parkingFee",
      "promotionVinfast",
      "promotion",
      "reservationAmount",
      "manualVoucher",
      "lostCardFee",
      "amountDue",
    ].includes(k),
  )
  assert.deepEqual(moneyKeys, [
    "parkingFee",
    "promotionVinfast",
    "promotion",
    "reservationAmount",
    "manualVoucher",
    "lostCardFee",
    "amountDue",
  ])

  assert.equal(
    vh.formatVnd(vh.manualVoucherDisplayValue({ parkingFee: 30000 }, undefined)),
    vh.formatVnd(0),
  )
  assert.equal(
    vh.manualVoucherDisplayValue({ parkingFee: undefined }, undefined),
    undefined,
  )
})

test("formatters match CMS conventions", () => {
  assert.equal(vh.formatVehicleLpn("30G12345", "CAR"), "30G-123.45")
  assert.equal(
    vh.formatVehicleLpn("29MĐ112345", "ELECTRIC_MOTORBIKE"),
    "29MĐ1-123.45",
  )
  assert.equal(vh.formatVehicleLpn("KB_S1_1205_001", "NO_PLATE"), "KB_S1_1205_001")

  assert.equal(vh.formatParkDuration(undefined), "")
  assert.equal(vh.formatParkDuration(0), "0 giây")
  assert.equal(
    vh.formatParkDuration((1 * 86400 + 2 * 3600 + 5 * 60) * 1000),
    "1 ngày 2 giờ 5 phút",
  )
  assert.equal(vh.formatVnd(1250000), "1.250.000\u00A0₫")
  assert.equal(vh.formatVnd(undefined), "")
  assert.equal(
    vh.formatPeriodLabel("2026-12-01T08:00", "2026-12-14T18:30"),
    "01/12/2026 08:00 – 14/12/2026 18:30",
  )
  assert.equal(vh.formatPeriodLabel("2026-12-01T08:00", ""), "Từ 01/12/2026 08:00")
  assert.equal(vh.formatPeriodLabel("", "2026-12-14T18:30"), "Đến 14/12/2026 18:30")
})

test("filtering, validation, chips, and sorting behave identically to CMS VehicleHistoryPage", () => {
  const infraState = infra.seedInfraState()
  const operations = seedOperations()
  const rows = vh.seedVehicleHistories(infraState, operations, REF_DAY)

  // Validation
  const invalidRange = vh.validateVehicleHistoryDraft({
    ...vh.emptyVehicleHistoryFilters("A:0"),
    companyId: "A",
    fromDate: "2026-12-14T12:00",
    toDate: "2026-12-14T11:59",
  })
  assert.equal(
    invalidRange.toDate,
    "Thời điểm kết thúc không được trước thời điểm bắt đầu",
  )

  const parkedIgnoresInvalidRange = vh.validateVehicleHistoryDraft({
    ...vh.emptyVehicleHistoryFilters("A:0"),
    companyId: "A",
    parkedOnly: "true",
    fromDate: "2026-12-14T12:00",
    toDate: "2026-12-14T11:59",
  })
  assert.equal(parkedIgnoresInvalidRange.toDate, undefined)

  // Default 1-month window excludes older (-40d, -45d) rows
  const defaultFiltered = vh.filterVehicleHistories(
    rows,
    vh.emptyVehicleHistoryFilters("A:0"),
    REF_NOW_MS,
  )
  assert.equal(defaultFiltered.length, 24)
  assert.ok(defaultFiltered.every((r) => r.parkingLotId === "A:0"))

  // Explicit older range reveals older rows
  const olderRange = vh.filterVehicleHistories(
    rows,
    {
      ...vh.emptyVehicleHistoryFilters("A:0"),
      fromDate: "2026-10-25T00:00",
      toDate: "2026-11-10T23:59",
    },
    REF_NOW_MS,
  )
  assert.equal(olderRange.length, 2)

  // parkedOnly ignores period range
  const parkedWithOldRange = vh.filterVehicleHistories(
    rows,
    {
      ...vh.emptyVehicleHistoryFilters("A:0"),
      parkedOnly: "true",
      fromDate: "2026-10-01T00:00",
      toDate: "2026-10-02T23:59",
    },
    REF_NOW_MS,
  )
  assert.ok(parkedWithOldRange.length >= 3)
  assert.ok(parkedWithOldRange.every((r) => r.state === "PARKED"))

  // Keyword matches formatted LPN, raw LPN, cardNumber, customerCode
  assert.equal(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), keyword: "30G-123.45" },
      REF_NOW_MS,
    ).length,
    1,
  )
  assert.equal(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), keyword: "KH-CD-1205" },
      REF_NOW_MS,
    ).length,
    1,
  )

  // IN_OUT lane appears in both laneIn and laneOut filters
  const inOutLane = infraState.lanes.find(
    (l) => l.parkingLotId === "A:0" && l.direction === "IN_OUT",
  )
  assert.ok(inOutLane)
  assert.ok(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), laneInId: inOutLane.id },
      REF_NOW_MS,
    ).length > 0,
  )
  assert.ok(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), laneOutId: inOutLane.id },
      REF_NOW_MS,
    ).length > 0,
  )

  // Blacklist, state, openModeOut, timeBy=OUT
  const blacklisted = vh.filterVehicleHistories(
    rows,
    { ...vh.emptyVehicleHistoryFilters("A:0"), isBlacklisted: "true" },
    REF_NOW_MS,
  )
  assert.equal(blacklisted.length, 1)
  assert.equal(blacklisted[0].openModeOut, "MANUAL")

  const timeByOut = vh.filterVehicleHistories(
    rows,
    {
      ...vh.emptyVehicleHistoryFilters("A:0"),
      timeBy: "OUT",
      fromDate: "2026-12-14T00:00",
      toDate: "2026-12-14T23:59",
    },
    REF_NOW_MS,
  )
  assert.ok(timeByOut.every((r) => r.checkOutAt !== null))

  // Active filter chips omit parkingLotId and combine fromDate/toDate into "period"
  const chips = vh.buildVehicleHistoryFilterChips(
    {
      ...vh.emptyVehicleHistoryFilters("A:0"),
      laneInId: "lane-1",
      fromDate: "2026-12-01T00:00",
      toDate: "2026-12-14T23:59",
      state: "EXITED",
      isBlacklisted: "true",
    },
    { laneIn: "Làn vào ô tô 1" },
  )
  assert.deepEqual(
    chips.map((c) => c.key),
    ["laneInId", "period", "state", "isBlacklisted"],
  )

  // Sorting by checkOutAt asc puts exited oldest first and nulls last
  const sortedOut = vh.sortVehicleHistories(defaultFiltered, {
    field: "checkOutAt",
    dir: "asc",
  })
  assert.ok(sortedOut[0].checkOutAt !== null)
  assert.equal(sortedOut[sortedOut.length - 1].checkOutAt, null)

  // Tier-1 enhancements: VAT split, customerGroup, voucher metadata, edited plates, forced, REVENUE_DAY, lpn sort
  const exitedLotA = rows.filter(
    (r) => r.parkingLotId === "A:0" && r.state === "EXITED",
  )
  for (const r of exitedLotA) {
    const expectedTotal =
      (r.amountDue ?? 0) +
      (r.reservationAmount ?? 0) +
      (r.manualVoucherApplied ?? 0)
    assert.equal((r.netAmount ?? 0) + (r.vatAmount ?? 0), expectedTotal)
    assert.ok(r.revenueDay)
  }

  assert.ok(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), customerGroup: "VIP" },
      REF_NOW_MS,
    ).length >= 2,
  )
  assert.ok(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), paymentType: "BANK" },
      REF_NOW_MS,
    ).length > 0,
  )
  assert.ok(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), hasVoucher: "true" },
      REF_NOW_MS,
    ).length >= 3,
  )
  const editedRows = vh.filterVehicleHistories(
    rows,
    { ...vh.emptyVehicleHistoryFilters("A:0"), hasEditedPlate: "true" },
    REF_NOW_MS,
  )
  assert.equal(editedRows.length, 2)
  assert.ok(editedRows.every((r) => (r.editLogs?.length ?? 0) >= 1))

  assert.equal(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), forcedOnly: "true" },
      REF_NOW_MS,
    ).length,
    2,
  )

  // Keyword matches record id, voucherCode, voucherMerchantName, lpnInEdited/lpnOutEdited
  assert.equal(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), keyword: "VCR-CGV-26018" },
      REF_NOW_MS,
    ).length,
    1,
  )
  assert.equal(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), keyword: "Highlands" },
      REF_NOW_MS,
    ).length,
    1,
  )
  assert.equal(
    vh.filterVehicleHistories(
      rows,
      { ...vh.emptyVehicleHistoryFilters("A:0"), keyword: "30F77120" },
      REF_NOW_MS,
    ).length,
    1,
  )

  // Revenue day window & T-1 filter boundary
  const tMinus1Win = vh.getLotRevenueDayWindow("A:0", "2026-12-13")
  assert.equal(tMinus1Win.fromDate, "2026-12-13T07:00")
  assert.equal(tMinus1Win.toDate, "2026-12-14T06:59")
  const revFiltered = vh.filterVehicleHistories(
    rows,
    {
      ...vh.emptyVehicleHistoryFilters("A:0"),
      timeBy: "REVENUE_DAY",
      fromDate: tMinus1Win.fromDate,
      toDate: tMinus1Win.toDate,
    },
    REF_NOW_MS,
  )
  assert.ok(revFiltered.length > 0)
  assert.ok(revFiltered.every((r) => r.revenueDay === "2026-12-13"))

  // LPN sort
  const sortedLpnAsc = vh.sortVehicleHistories(defaultFiltered, {
    field: "lpn",
    dir: "asc",
  })
  const sortedLpnDesc = vh.sortVehicleHistories(defaultFiltered, {
    field: "lpn",
    dir: "desc",
  })
  assert.ok(
    sortedLpnAsc[0].lpn.localeCompare(sortedLpnAsc.at(-1).lpn, "vi") <= 0,
  )
  assert.ok(
    sortedLpnDesc[0].lpn.localeCompare(sortedLpnDesc.at(-1).lpn, "vi") >= 0,
  )

  // Plate edit & Excel export helpers
  assert.equal(vh.canEditVehicleHistoryPlate({ role: "admin", estate: "" }), true)
  assert.equal(vh.canEditVehicleHistoryPlate({ role: "security", estate: "A" }), false)
  assert.ok(vh.validateEditedPlate("  ") !== "")
  assert.equal(vh.validateEditedPlate("30K-881.23"), "")
  const sampleRec = exitedLotA[0]
  const editedRec = vh.applyVehicleHistoryPlateEdit(sampleRec, {
    target: "IN",
    plate: "30K-999.99",
    reason: "Đối chiếu camera làn vào",
    actor: "Admin Demo",
    atIso: "2026-12-14T10:00:00+07:00",
  })
  assert.equal(editedRec.lpnInEdited, "30K-999.99")
  assert.equal(editedRec.editLogs[0].reason, "Đối chiếu camera làn vào")

  const lotA = infraState.parkingLots.find((l) => l.id === "A:0")
  const wb = vh.buildVehicleHistoryExportWorkbook(exitedLotA, {
    lot: lotA,
    filters: vh.emptyVehicleHistoryFilters("A:0"),
    actor: "Admin Demo",
  })
  assert.equal(wb["Thông tin"][0]["Vùng"], undefined)
  assert.equal(wb.LichSuVaoRa.length, exitedLotA.length)
  assert.ok("Mã lượt" in wb.LichSuVaoRa[0])
  assert.ok("Chưa VAT (₫)" in wb.LichSuVaoRa[0])
  assert.ok("VAT (₫)" in wb.LichSuVaoRa[0])
})

test("SSR renders VehicleHistory list, detail, not-found, and App sidebar under Báo cáo", () => {
  const infraState = infra.seedInfraState()
  const operations = seedOperations()
  const access = { role: "admin", estate: "" }

  // List view
  const listHtml = renderToStaticMarkup(
    React.createElement(VehicleHistory, {
      access,
      infraState,
      operations,
      params: new URLSearchParams(),
      update: () => {},
    }),
  )
  assert.ok(listHtml.includes("<h1>Lịch sử vào ra</h1>"))
  assert.ok(listHtml.includes("Tải xuống"))
  assert.ok(!listHtml.includes("vh-unavailable-wrap"))
  assert.ok(!listHtml.includes("Chưa khả dụng"))
  assert.ok(listHtml.includes("Tìm biển số, mã thẻ, mã KH, mã lượt, mã voucher"))
  assert.ok(listHtml.includes("Hầm B1 – S1 - BX-VH-01"))
  assert.ok(listHtml.includes("Tùy chỉnh cột"))
  assert.ok(listHtml.includes("30K-881.23"))
  assert.ok(listHtml.includes("1–20 trên"))

  // Open filter sheet drawer via FilterUI mock to inspect accounting filters and absence of Vùng
  const filterUi = load("FilterUI")
  const origSheet = filterUi.VPFilterSheet
  filterUi.VPFilterSheet = ({ children }) => React.createElement("div", { "data-open-sheet": "1" }, children)
  let sheetHtml = ""
  try {
    sheetHtml = renderToStaticMarkup(
      React.createElement(VehicleHistory, {
        access,
        infraState,
        operations,
        params: new URLSearchParams(),
        update: () => {},
      }),
    )
  } finally {
    filterUi.VPFilterSheet = origSheet
  }
  assert.equal(sheetHtml.includes('aria-label="Vùng"'), false, "filter sheet must not render Vùng")
  for (const needle of [
    "Ngày DT hôm nay",
    "Ngày DT hôm qua (T-1)",
    'aria-label="Loại khách"',
    'aria-label="Hình thức thanh toán"',
    'aria-label="Có dùng voucher / vé âm"',
    'aria-label="Có sửa biển số"',
    'aria-label="Lượt ngoại lệ"',
  ]) {
    assert.ok(sheetHtml.includes(needle), `filter sheet missing ${needle}`)
  }

  // Security role sees disabled Tải xuống button
  const securityHtml = renderToStaticMarkup(
    React.createElement(VehicleHistory, {
      access: { role: "security", estate: "A" },
      infraState,
      operations,
      params: new URLSearchParams(),
      update: () => {},
    }),
  )
  assert.ok(/<button[^>]*disabled[^>]*>[\s\S]*?Tải xuống/.test(securityHtml))

  // Empty lot (C:2)
  const emptyLotHtml = renderToStaticMarkup(
    React.createElement(VehicleHistory, {
      access,
      infraState,
      operations,
      params: new URLSearchParams({ parkingLotId: "C:2" }),
      update: () => {},
    }),
  )
  assert.ok(emptyLotHtml.includes("Chưa có lượt vào ra nào"))

  // Detail view
  const seeded = vh.seedVehicleHistories(infraState, operations)
  const target = seeded.find((r) => r.parkingLotId === "A:0" && r.state === "EXITED")
  assert.ok(target)
  const detailHtml = renderToStaticMarkup(
    React.createElement(VehicleHistory, {
      access,
      infraState,
      operations,
      params: new URLSearchParams({
        parkingLotId: "A:0",
        historyId: target.id,
      }),
      update: () => {},
    }),
  )
  assert.ok(detailHtml.includes("<h1>Chi tiết lượt vào ra</h1>"))
  assert.ok(detailHtml.includes("Thông tin chung"))
  assert.ok(detailHtml.includes("Mã lượt"))
  assert.ok(detailHtml.includes("Loại khách"))
  assert.ok(detailHtml.includes("Công ty PnL"))
  assert.equal(detailHtml.includes("<dt>Vùng</dt>"), false)
  assert.ok(detailHtml.includes("Sửa biển số"))
  assert.ok(detailHtml.includes("Chiều vào"))
  assert.ok(detailHtml.includes("Chiều ra"))
  assert.ok(detailHtml.includes("Biển số bảo vệ sửa"))
  assert.ok(detailHtml.includes("Thanh toán"))
  assert.ok(detailHtml.includes("Ngày doanh thu"))
  assert.ok(detailHtml.includes("Chưa VAT"))
  assert.ok(detailHtml.includes("Lịch sử thao tác"))
  assert.ok(detailHtml.includes("data:image/svg+xml"))

  // Not-found detail (wrong lot)
  const notFoundHtml = renderToStaticMarkup(
    React.createElement(VehicleHistory, {
      access,
      infraState,
      operations,
      params: new URLSearchParams({
        parkingLotId: "B:0",
        historyId: target.id,
      }),
      update: () => {},
    }),
  )
  assert.ok(
    notFoundHtml.includes(
      "Không tìm thấy lượt vào ra (hoặc lượt không thuộc bãi xe đã chọn)",
    ),
  )

  // Handoff mode & App sidebar integration
  assert.equal(modeAllowsScreen("all", "vehicle-histories"), true)
  assert.equal(modeAllowsScreen("cards", "vehicle-histories"), true)
  assert.equal(modeAllowsScreen("parking", "vehicle-histories"), true)
  assert.equal(modeAllowsScreen("behavior", "vehicle-histories"), true)
  assert.equal(modeAllowsScreen("revenue", "vehicle-histories"), true)
  assert.equal(modeAllowsScreen("revenue", "vehicle-histories", false), false)

  const previous = {
    window: global.window,
    location: global.location,
    localStorage: global.localStorage,
  }
  try {
    global.location = { search: "?mode=all", pathname: "/" }
    global.window = { location: global.location, innerWidth: 1400 }
    global.localStorage = { getItem: () => null }
    const App = loader()("App").default
    const appHtml = renderToStaticMarkup(React.createElement(App))
    const nav = appHtml.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)[1]
    const reportSection = nav.slice(nav.indexOf('aria-label="Báo cáo"'))
    assert.ok(reportSection.includes("Lịch sử vào ra"))
    assert.ok(!nav.includes("Tra cứu lượt xe"))
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete global[key]
      else global[key] = value
    }
  }
})
