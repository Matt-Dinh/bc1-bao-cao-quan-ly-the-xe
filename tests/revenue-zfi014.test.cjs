const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const ts = require("typescript")
const React = require("react")
const jsx = require("react/jsx-runtime")
const { renderToStaticMarkup } = require("react-dom/server")
const XLSX = require("xlsx")

const loaded = new Map()
function load(name) {
  const filename = ["tsx", "ts"].map((ext) => path.resolve(__dirname, "../src", `${name}.${ext}`)).find(fs.existsSync)
  if (loaded.has(filename)) return loaded.get(filename).exports
  const compiled = new Module(filename, module)
  loaded.set(filename, compiled)
  compiled.filename = filename
  compiled.require = (id) =>
    id.endsWith(".css")
      ? {}
      : id.startsWith("./")
      ? load(id.slice(2))
      : id === "react/jsx-runtime"
        ? jsx
        : id === "react"
          ? React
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

const revenue = load("revenue-model")
const zfi = load("revenue-zfi014")
const workbook = load("parking-workbook")
const { RevenueClose } = load("RevenueOperations")
const { seedTrips, readSettings } = load("parking-data")
const parking = load("parking-model")

test("QR and bank transfer are merged into one payment method while preserving legacy bank-transfer records", () => {
  assert.deepEqual(revenue.methods, ["Tiền mặt", "QR", "Ví", "VinClub"])
  assert.equal(revenue.normalizeMethod("Chuyển khoản"), "QR")
  const layers = revenue.moneyLayers(
    {
      price: 80000,
      discounts: [],
      payments: [
        { id: "P1", at: 1000, method: "Chuyển khoản", amount: 50000, status: "Thành công" },
        { id: "P2", at: 1001, method: "QR", amount: 30000, status: "Thành công" },
      ],
    },
    10,
  )
  assert.equal(layers.moneyByMethod[revenue.methods.indexOf("QR")], 80000)
  assert.equal(layers.collected, 80000)
  assert.equal(layers.lost, 0)
})

test("ZFI014 VAT rounding, contract formatting, and 65-column TEMP DO match VCR official rules", () => {
  const samples = [
    [54642000, 49674546, 4967454],
    [55221000, 50200910, 5020090],
    [16082000, 14620000, 1462000],
    [13222000, 12020000, 1202000],
    [3221364, 2928513, 292851],
  ]
  for (const [total, expectedNet, expectedVat] of samples) {
    const net = zfi.roundUpNet(total, 10)
    assert.equal(net, expectedNet)
    assert.equal(total - net, expectedVat)
  }

  assert.deepEqual(zfi.sapContractFields("300000092"), { assignment: "0000300000092", contract: "300000092" })
  assert.deepEqual(zfi.sapContractFields("0000300000001"), { assignment: "0000300000001", contract: "300000001" })
  assert.deepEqual(zfi.sapContractFields("TGX-VCP T.HOA"), { assignment: "TGX-VCP T.HOA", contract: "TGX-VCP T.HOA" })

  const lines = zfi.buildZfi014DocumentLines({
    day: "2026-10-15",
    reference: 1,
    config: { mall: "421003", company: "1142", branch: "B000", customer: "0000300000001", vat: 10 },
    totalAmount: 54642000,
  })
  assert.equal(lines.length, 3)
  for (const line of lines) assert.equal(line.length, 65)
  assert.equal(lines[0][0], "15102026")
  assert.equal(lines[0][2], "X1")
  assert.equal(lines[0][3], "1142")
  assert.equal(lines[0][5], "B000")
  assert.equal(lines[0][6], "1")
  assert.equal(lines[0][14], "01")
  assert.equal(lines[0][15], "300001749")
  assert.equal(lines[0][17], "1310900000")
  assert.equal(lines[0][19], 54642000)
  assert.equal(lines[0][37], "421003")
  assert.equal(lines[0][48], "421003")
  assert.equal(lines[0][53], "0000300000001")
  assert.equal(lines[0][54], "Doanh Thu TGX 15102026")
  assert.equal(lines[0][56], "421003")
  assert.equal(lines[0][58], "300000001")
  assert.equal(lines[0][59], "9")

  assert.equal(lines[1][14], "50")
  assert.equal(lines[1][15], "5117502702")
  assert.equal(lines[1][19], 49674546)
  assert.equal(lines[1][20], "O4")

  assert.equal(lines[2][14], "50")
  assert.equal(lines[2][15], "3331100000")
  assert.equal(lines[2][19], 4967454)
  assert.equal(lines[2][20], "O4")
  assert.equal(lines[2][22], 49674546)

  const x2 = zfi.buildZfi014DocumentLines({
    day: "2026-10-16",
    reference: 1,
    config: { mall: "421003", company: "1142", branch: "B000", customer: "0000300000001", vat: 10 },
    totalAmount: 110000,
    docType: "X2",
  })
  assert.equal(x2[0][2], "X2")
  assert.equal(x2[0][14], "11")
  assert.equal(x2[1][14], "40")
  assert.equal(x2[2][14], "40")
})

test("ZFI014 workbook serializes cleanly to styled SAP XLSX with 3.TEMP DO, 2.data, 1.so lieu, DS assignment, and DoiChieu_SAP", () => {
  const state = revenue.initialRevenueState()
  const settings = readSettings()
  const trips = seedTrips("2026-11-19")
  const ledger = revenue.buildLedger(trips, settings, state)
  const scoped = revenue.scopeRows(
    ledger,
    { estate: "A|B|C", site: "", vehicle: "", start: "2026-11-18", end: "2026-11-18" },
    parking.demoAccess,
    false,
  )
  const wb = zfi.buildZfi014Workbook({
    state,
    ledger,
    scopedLedger: scoped,
    estates: ["A", "B", "C"],
    days: ["2026-11-18"],
    adjustments: [],
    actor: "Kế toán",
  })
  assert.ok(wb["3.TEMP DO"]?.styled)
  assert.ok(wb["2.data"]?.styled)
  assert.ok(wb["1.so lieu"]?.styled)
  assert.ok(wb["DS assignment"]?.styled)
  assert.ok(wb["DoiChieu_SAP"]?.styled)
  assert.equal(wb["3.TEMP DO"].rows.length, 5 + 3 * 3)

  const bytes = workbook.workbookBytes(wb)
  assert.ok(bytes instanceof ArrayBuffer && bytes.byteLength > 2000)
  const parsed = XLSX.read(bytes, { type: "array", cellFormula: true })
  assert.deepEqual(parsed.SheetNames, ["3.TEMP DO", "2.data", "1.so lieu", "DS assignment", "DoiChieu_SAP"])

  const grid = XLSX.utils.sheet_to_json(parsed.Sheets["3.TEMP DO"], { header: 1, defval: "" })
  assert.equal(grid[0][0], "DOCUMENT HEADER")
  assert.equal(grid[0][14], "DOCUMENT LINE ITEM")
  assert.equal(grid[2][13], "TTEXT")
  assert.equal(grid[3][13], "(C10)")
  assert.equal(grid[2][14], "NEWBS")
  assert.equal(grid[5][6], 1)
  assert.equal(grid[5][14], "01")
  assert.equal(grid[5][15], "300001749")
  assert.equal(grid[5][17], 1310900000)
  assert.equal(grid[6][15], 5117502702)
  assert.equal(grid[6][20], "O4")
  assert.equal(grid[7][15], 3331100000)
  assert.equal(grid[7][22], grid[6][19])

  const lotSapWb = zfi.buildZfi014Workbook({
    state,
    ledger,
    scopedLedger: scoped,
    estates: ["A"],
    days: ["2026-11-18"],
    adjustments: [],
    actor: "Kế toán",
    parkingLots: [
      {
        estateId: "A",
        sapProfitCenter: "429999",
        sapBusinessPlace: "B999",
        sapContractNumber: "0000300099999",
      },
    ],
  })
  const lotTempDoRow = lotSapWb["3.TEMP DO"].rows[5].cells
  assert.equal(lotTempDoRow[5]?.v, "B999")
  assert.equal(lotTempDoRow[37]?.v, "429999")
  assert.equal(lotTempDoRow[53]?.v, "0000300099999")
})

test("Doanh thu tổng hợp single-lot mode (site=B:0) renders 17-column production accounting table with Tải xuống only (no SAP TEMP DO) and back button", () => {
  const state = revenue.initialRevenueState()
  const settings = readSettings()
  const trips = seedTrips("2026-11-19")
  const ledger = revenue.buildLedger(trips, settings, state)
  const html = renderToStaticMarkup(
    React.createElement(RevenueClose, {
      state,
      ledger,
      parking: settings,
      trips,
      access: parking.demoAccess,
      filter: { estate: "", site: "B:0", vehicle: "", start: "2026-11-15", end: "2026-11-18" },
      cutoff: "2026-11-18",
      actor: "Admin Local",
      params: new URLSearchParams({ site: "B:0" }),
      update() {},
      navigate() {},
      exportFile() {},
      save() { return true },
      notify() {},
      operations: load("operations-model").seedOperations(),
    }),
  )
  for (const required of [
    "Tải xuống",
    "Quay lại tổng hợp Công ty / Bãi xe",
    "Phiếu kế toán chi tiết",
    "Thời gian: ",
    "Bộ lọc",
    "Hình thức thanh toán",
    "Tồn",
    "Tiền mặt",
    "Vpoint",
    "Payoo",
    "Chuyển khoản",
    "Thẻ thanh toán",
    "Số lượt tính phí",
    "Tiền thừa sử dụng",
    "Miễn / giảm theo chính sách",
    "Giảm giá voucher",
    "Vé âm (trừ phí)",
    "Vé âm (mệnh giá)",
    "Tổng tiền thanh toán",
    "Tiền thừa phát sinh",
    "Tiền thừa luỹ kế",
    "(A)",
    "(B)",
    "(C)",
    "(D)",
    "(E)",
    "(F)",
    "(G)",
    "(H)",
    "(I)",
    "(M)",
    "(O)",
    "(P)",
    "(J) = (C + D + E + F + G + H + I)",
    "(K) = (J - B - H)",
    "(L)",
    "Tổng dịch vụ",
    "Phí cấp phát thẻ",
    "Đặt chỗ trước",
  ]) {
    assert.ok(html.includes(required), required)
  }
  for (const forbidden of [
    "Xuất SAP TEMP DO",
    "parking-tabs",
    "revenue-summary-view-bar",
    "Ghi nhận tiền thừa",
    "Biên bản tiền thừa",
    "Chi tiết theo ca / ngày",
    "Khoản thu ngoài lượt",
    "Phiếu thu cấp thẻ",
    "Điều chỉnh sau chốt",
    "Hôm nay",
    "Ngày gần nhất",
    "7 ngày trước",
    "Tháng này",
    "Đang gồm ca đang chạy",
    "Chưa khai báo đủ mã SAP",
    "revenue-accounting-footnote",
    "Tải báo cáo doanh thu",
    "Xuất dữ liệu SAP",
    "VSmartPay (₫)",
    ">Chốt kỳ<",
    ">Chưa chốt<",
    ">Đã chốt<",
    ">Chốt ca<",
  ]) {
    assert.ok(!html.includes(forbidden), `must not render legacy or removed UI: ${forbidden}`)
  }
})

test("Tra cứu lượt xe merges trip revenue reconciliation while routing non-trip revenue to Doanh thu tổng hợp", () => {
  const lookup = load("revenue-lookup")
  const { ParkingTripDetail } = load("ParkingTrips")
  assert.equal(lookup.revenueDrillTarget({ label: "Doanh thu", source: "included", amount: "revenue" }), "parking-trips")
  assert.equal(lookup.revenueDrillTarget({ label: "Tại làn", source: "VL", amount: "paid" }), "parking-trips")
  assert.equal(lookup.revenueDrillTarget({ label: "Thuê bao", month: "2026-11", amount: "revenue" }), "revenue-close")
  assert.equal(lookup.revenueDrillTarget({ label: "Vé giấy", source: "VG", amount: "revenue" }), "revenue-close")
  assert.equal(lookup.revenueDrillTarget({ label: "Mất thẻ", source: "MT", amount: "revenue" }), "revenue-close")
  assert.equal(lookup.revenueDrillTarget({ label: "Cấp thẻ", source: "CT", amount: "revenue" }), "revenue-close")

  assert.equal(lookup.isTripRevenueView(new URLSearchParams({ group: "Vãng lai", state: "Đã ra" })), false)
  assert.equal(lookup.isTripRevenueView(new URLSearchParams({ revView: "1" })), true)
  assert.equal(lookup.isTripRevenueView(new URLSearchParams({ amount: "lost", reason: "Thu thiếu" })), true)

  const state = revenue.initialRevenueState()
  const settings = readSettings()
  const trips = seedTrips("2026-11-19")
  const ledger = revenue.buildLedger(trips, settings, state)
  const tripLedger = ledger.find((row) => row.trip && row.revenue > 0)
  assert.ok(tripLedger)
  const html = renderToStaticMarkup(
    React.createElement(ParkingTripDetail, {
      trip: tripLedger.trip,
      settings,
      filters: { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-15", end: "2026-11-18" },
      cutoff: "2026-11-18",
      changes: [],
      back() {},
      exportFile() {},
      access: parking.demoAccess,
      ledgerRow: tripLedger,
      revenueState: state,
    }),
  )
  for (const text of [
    "Ảnh phương tiện chiều vào",
    "Ảnh khuôn mặt chiều vào",
    "Ảnh phương tiện chiều ra",
    "Ảnh khuôn mặt chiều ra",
    "Thông tin chung",
    "Thông tin doanh thu",
    "Phí gửi xe (Giá niêm yết)",
    "Phí mất thẻ",
    "Giảm giá VinFast",
    "Chưa VAT",
    "VAT",
    "Tiền mặt",
    "QR",
    "Tiền thực nhận (Đã thu)",
    "Hình thức thanh toán",
    "Nguồn thu · Trạng thái chốt",
  ]) {
    assert.ok(html.includes(text), text)
  }

  const { ParkingTripList } = load("ParkingTrips")
  const report = parking.buildParkingReport(
    trips,
    settings,
    { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-18", end: "2026-11-18" },
    parking.demoAccess,
  )
  const unifiedHtml = renderToStaticMarkup(
    React.createElement(ParkingTripList, {
      data: report,
      settings,
      filters: { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-18", end: "2026-11-18" },
      params: new URLSearchParams({ revView: "1", amount: "revenue", source: "included" }),
      update() {},
      access: parking.demoAccess,
      exportFile() {},
      changes: [],
      openTrip() {},
      headingActions: null,
      ledgerByTripId: new Map(ledger.filter((r) => r.trip).map((r) => [r.id, r])),
      revenueLedger: ledger,
      revenueState: state,
      revenueCutoff: "2026-11-18",
      openNonTrip() {},
    }),
  )
  for (const text of ["Cột doanh thu", "Tổng Doanh thu đối chiếu:", "Doanh thu (₫)", "Ngày doanh thu", "Trạng thái chốt"]) {
    assert.ok(unifiedHtml.includes(text), text)
  }

  const { TripLookupContextBanner, TripSheetFields, buildTripLookupMeta, readTripLookupParams } = load("ParkingTrips")
  const { ParkingFiltersBar } = load("parking-ui")
  const filters = { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-18", end: "2026-11-18" }
  const renderBar = (rawParams) => {
    const tripParams = readTripLookupParams(new URLSearchParams(rawParams))
    const meta = buildTripLookupMeta({ params: tripParams, data: report, revenueState: state })
    return renderToStaticMarkup(
      React.createElement(ParkingFiltersBar, {
        filters,
        cutoff: filters.end,
        access: parking.demoAccess,
        error: "",
        change() {},
        defaultOpen: true,
        lookup: {
          params: tripParams,
          error() { return "" },
          sheetFields: (p, u) => React.createElement(TripSheetFields, { params: p, update: u, data: report, revenueState: state }),
          activeChips: meta.chips,
          contextBanner: (p, a) => React.createElement(TripLookupContextBanner, { params: p, applyChip: a, data: report, revenueState: state }),
        },
      }),
    )
  }

  const revBar = renderBar({ revView: "1", source: "VL", amount: "QR (₫)", reason: "Thu thiếu", unitType: "Gian hàng", closeStatus: "shift" })
  for (const text of ["Khoảng ngày doanh thu", "Bộ lọc (6)", "Mốc ngày: Ngày doanh thu", "Nguồn thu: Doanh thu dịch vụ", "Chỉ tiêu đối chiếu: Tiền thu · QR", "Lý do thất thu: Thu thiếu", "Loại đơn vị: Gian hàng", "Trạng thái chốt: Đã chốt ca"]) {
    assert.ok(revBar.includes(text), text)
  }
  assert.ok(!revBar.includes("Lọc doanh thu"))

  const behaviorBar = renderBar({ bContext: "Khách vãng lai · Giờ vào 18:00", bEvent: "any", bDuration: "eligible", bHour: "18", bValidPlate: "1" })
  for (const text of ["Khoảng ngày tra cứu", "Bộ lọc (2)", "Sự kiện: Có sự kiện", "Lưu trú: Có lưu trú", "Giờ vào 18:00", "Chỉ lượt có biển số hợp lệ"]) {
    assert.ok(behaviorBar.includes(text), text)
  }
})

test("Accounting Form builds 17-column service lines, Tổng dịch vụ, Mất vé, Đặt chỗ trước, accumulatedChange, and Tổng with exact balance", () => {
  const accounting = load("revenue-accounting")
  const { withRevenueDemo } = load("revenue-demo")
  const settings = readSettings()
  const now = parking.dayStart("2026-11-25") + 10 * 60 + 30 // 10:30 VN time
  const state = withRevenueDemo(revenue.initialRevenueState(), now, settings)
  const trips = seedTrips("2026-11-25")
  const ledger = revenue.buildLedger(trips, settings, state)

  // Empty input returns [] and renders production empty message
  assert.deepEqual(accounting.buildRevenueAccountingForm([]), [])
  const { RevenueAccountingTable } = load("RevenueAccountingTable")
  const emptyHtml = renderToStaticMarkup(React.createElement(RevenueAccountingTable, { lines: [] }))
  assert.ok(emptyHtml.includes("Không có doanh thu trong khoảng thời gian đã chọn"))

  // Default window: T-1 07:00 -> today 07:00
  const cutoff = state.demoAnchor // 2026-11-24
  const defaultWin = accounting.defaultSummaryWindow(cutoff)
  assert.equal(defaultWin.from, "2026-11-24T07:00")
  assert.equal(defaultWin.to, "2026-11-25T07:00")
  assert.equal(accounting.windowIncludesRunningShift(defaultWin, cutoff), false)

  const scoped = accounting.filterLedgerByWindow(ledger, ["A", "B", "C"], "", defaultWin, parking.demoAccess, now)
  const prior = accounting.filterLedgerBeforeWindow(ledger, ["A", "B", "C"], "", defaultWin, parking.demoAccess)
  const lines = accounting.buildRevenueAccountingForm(scoped, prior)

  // Verify line ordering: SERVICE (1..n) -> SERVICE_TOTAL -> LOST_CARD -> RESERVATION -> TOTAL
  const serviceLines = lines.filter((line) => line.lineType === "SERVICE")
  assert.ok(serviceLines.length >= 2, "at least two service plan lines")
  serviceLines.forEach((line, idx) => assert.equal(line.index, idx + 1))
  for (let i = 1; i < serviceLines.length; i++) {
    assert.ok(serviceLines[i - 1].revenue >= serviceLines[i].revenue, "services sorted descending by revenue")
  }

  const serviceTotal = lines.find((line) => line.lineType === "SERVICE_TOTAL")
  const lostCard = lines.find((line) => line.lineType === "LOST_CARD")
  const reservation = lines.find((line) => line.lineType === "RESERVATION")
  const total = lines.find((line) => line.lineType === "TOTAL")
  assert.ok(serviceTotal && lostCard && reservation && total)
  assert.equal(serviceTotal.index, 0)
  assert.equal(lostCard.index, serviceLines.length + 1)
  assert.equal(lostCard.revenue, 0, "LOST_CARD has revenue = 0")
  assert.equal(reservation.index, serviceLines.length + 2)
  assert.equal(total.index, 0)

  // Reservation maps to bank (Chuyển khoản), excluded from SERVICE_TOTAL, included in TOTAL
  assert.ok(reservation.quantity > 0 && reservation.revenue > 0)
  assert.equal(reservation.bank, reservation.revenue)
  assert.equal(reservation.cash, 0)
  assert.equal(reservation.payoo, 0)
  assert.equal(reservation.totalPaid, reservation.revenue)

  // Balance equations + accumulatedChange >= arisingChange
  assert.ok(total.arisingChange > 0, "demo includes arisingChange (excess cash)")
  assert.ok(total.accumulatedChange >= total.arisingChange, "accumulatedChange accumulates prior arisingChange")
  for (const line of lines) {
    assert.equal(
      line.totalPaid,
      line.cash +
        line.vpoint +
        line.payoo +
        line.bank +
        line.paymentCard +
        line.usedChange +
        line.vfDiscount +
        line.voucherDiscount +
        line.manualVoucherDiscount,
      line.serviceName,
    )
    if (line.lineType === "SERVICE" || line.lineType === "SERVICE_TOTAL") {
      assert.equal(line.arisingChange, line.totalPaid - line.revenue - line.usedChange, line.serviceName)
    }
  }

  // Export hides Số lượt tính phí & Doanh thu on TOTAL row only
  const exportedRows = accounting.accountingFormExportRows(lines)
  const exportedServiceTotal = exportedRows.find((r) => r["Dịch vụ"] === "Tổng dịch vụ")
  const exportedTotal = exportedRows.find((r) => r["Dịch vụ"] === "Tổng")
  assert.equal(exportedServiceTotal["Số lượt tính phí (A)"], serviceTotal.quantity)
  assert.equal(exportedServiceTotal["Doanh thu (B) (₫)"], serviceTotal.revenue)
  assert.ok(Object.prototype.hasOwnProperty.call(exportedServiceTotal, "Miễn / giảm theo chính sách (I) (₫)"))
  assert.equal(exportedTotal["Số lượt tính phí (A)"], "")
  assert.equal(exportedTotal["Doanh thu (B) (₫)"], "")

  // Exact scenario: 10k fee + 20k cash => 10k arisingChange, plus 60k negative ticket => 100k face value excluded from revenue/totalPaid
  const minimalState = {
    ...revenue.initialRevenueState(),
    excessRecords: [
      {
        id: "BBTT-TEST-1",
        at: parking.dayStart("2026-11-24") + 9 * 60,
        site: "A:0",
        vehicle: "Xe máy",
        serviceName: "Vãng lai xe máy",
        plate: "29B1-123.45",
        feeAmount: 10000,
        cashReceived: 20000,
        excessAmount: 10000,
        origin: "SOS App",
        actor: "BPAN",
        note: "Khách đưa 20k cho phí 10k",
      },
    ],
    demoCharges: [
      {
        id: "TRIP-10K",
        site: "A:0",
        vehicle: "Xe máy",
        at: parking.dayStart("2026-11-24") + 9 * 60,
        source: "VL",
        count: 1,
        price: 10000,
        discounts: [],
        payments: [{ id: "GD-10K", at: parking.dayStart("2026-11-24") + 9 * 60, method: "Tiền mặt", amount: 10000, status: "Thành công" }],
      },
      {
        id: "TRIP-NEG-60K",
        site: "A:0",
        vehicle: "Ô tô",
        at: parking.dayStart("2026-11-24") + 9 * 60 + 10,
        source: "VA",
        count: 1,
        price: 60000,
        discounts: [],
        payments: [],
        voucher: { code: "VA-1", unit: "A-DV1", amount: 60000, negative: true },
      },
      {
        id: "DC-20K",
        site: "A:0",
        vehicle: "Ô tô",
        at: parking.dayStart("2026-11-24") + 9 * 60 + 15,
        source: "DC",
        count: 1,
        price: 20000,
        discounts: [],
        payments: [{ id: "QR-20K", at: parking.dayStart("2026-11-24") + 9 * 60 + 15, method: "QR", amount: 20000, status: "Thành công" }],
      },
    ],
  }
  const minimalLedger = revenue.buildLedger([], settings, minimalState)
  const minimalForm = accounting.buildRevenueAccountingForm(minimalLedger)
  const bikeLine = minimalForm.find((line) => line.serviceName === "Vãng lai xe máy")
  const carLine = minimalForm.find((line) => line.serviceName === "Vãng lai ô tô")
  const resLine = minimalForm.find((line) => line.lineType === "RESERVATION")
  const grand = minimalForm.find((line) => line.lineType === "TOTAL")
  assert.equal(bikeLine.quantity, 1)
  assert.equal(bikeLine.revenue, 10000)
  assert.equal(bikeLine.cash, 20000)
  assert.equal(bikeLine.totalPaid, 20000)
  assert.equal(bikeLine.arisingChange, 10000)
  assert.equal(bikeLine.accumulatedChange, 10000)
  assert.equal(carLine.manualVoucherDiscount, 60000)
  assert.equal(carLine.manualVoucherAmount, 100000)
  assert.equal(carLine.revenue, 60000)
  assert.equal(carLine.totalPaid, 60000)
  assert.equal(carLine.arisingChange, 0)
  assert.equal(resLine.quantity, 1)
  assert.equal(resLine.revenue, 20000)
  assert.equal(resLine.bank, 20000)
  assert.equal(resLine.totalPaid, 20000)
  assert.equal(grand.revenue, 90000)
  assert.equal(grand.cash, 20000)
  assert.equal(grand.bank, 20000)
  assert.equal(grand.manualVoucherDiscount, 60000)
  assert.equal(grand.manualVoucherAmount, 100000)
  assert.equal(grand.totalPaid, 100000)
  assert.equal(grand.arisingChange, 10000)
  assert.equal(grand.accumulatedChange, 10000)
})

test("Summary time filter supports date-time ranges >31 days, running shift window, and live RevenueClose rendering", () => {
  const accounting = load("revenue-accounting")
  const { withRevenueDemo } = load("revenue-demo")
  const settings = readSettings()

  // Running shift boundaries (07-15, 15-23, 23-07)
  const morning = accounting.runningShiftWindow(parking.dayStart("2026-11-25") + 10 * 60 + 45)
  assert.equal(morning.from, "2026-11-25T07:00")
  assert.equal(morning.to, "2026-11-25T10:45")
  const afternoon = accounting.runningShiftWindow(parking.dayStart("2026-11-25") + 16 * 60 + 20)
  assert.equal(afternoon.from, "2026-11-25T15:00")
  assert.equal(afternoon.to, "2026-11-25T16:20")
  const overnight = accounting.runningShiftWindow(parking.dayStart("2026-11-25") + 2 * 60 + 15)
  assert.equal(overnight.from, "2026-11-24T23:00")
  assert.equal(overnight.to, "2026-11-25T02:15")

  // Validation: allows >31 days and running shift; rejects reversed or missing endpoints
  assert.equal(accounting.summaryWindowError("2026-09-01T07:00", "2026-11-25T10:45"), "")
  assert.ok(accounting.summaryWindowError("2026-11-25T10:00", "2026-11-25T07:00"))
  assert.ok(accounting.summaryWindowError("", "2026-11-25T07:00"))

  // Live running shift query includes today's demo reservations & excess records
  const now = parking.dayStart("2026-11-25") + 10 * 60 + 45
  const state = withRevenueDemo(revenue.initialRevenueState(), now, settings)
  const cutoff = state.demoAnchor
  const trips = seedTrips("2026-11-25")
  const ledger = revenue.buildLedger(trips, settings, state)
  assert.equal(accounting.windowIncludesRunningShift(morning, cutoff), true)
  const liveRows = accounting.filterLedgerByWindow(ledger, ["A", "B", "C"], "", morning, parking.demoAccess, now)
  const livePrior = accounting.filterLedgerBeforeWindow(ledger, ["A", "B", "C"], "", morning, parking.demoAccess)
  const liveForm = accounting.buildRevenueAccountingForm(liveRows, livePrior)
  assert.ok(liveForm.find((line) => line.lineType === "RESERVATION").quantity > 0, "live shift has reservations")
  assert.ok(liveForm.find((line) => line.lineType === "TOTAL").arisingChange > 0, "live shift has excess cash records")

  // Render RevenueClose single-lot mode with live running shift
  const renderClose = (search, site = "B:0") =>
    renderToStaticMarkup(
      React.createElement(RevenueClose, {
        state,
        ledger,
        parking: settings,
        trips,
        access: parking.demoAccess,
        filter: { estate: "", site, vehicle: "", start: cutoff, end: cutoff },
        cutoff,
        actor: "Admin Local",
        params: new URLSearchParams(search),
        update() {},
        navigate() {},
        exportFile() {},
        save() { return true },
        notify() {},
        operations: load("operations-model").seedOperations(),
      }),
    )

  const accountingHtml = renderClose({ site: "B:0", fromTime: morning.from, toTime: morning.to }, "B:0")
  for (const text of [
    "Hình thức thanh toán",
    "Tồn",
    "Tổng dịch vụ",
    "Phí cấp phát thẻ",
    "Đặt chỗ trước",
    "Vé âm (trừ phí)",
    "Vé âm (mệnh giá)",
    "Tiền thừa phát sinh",
    "Tiền thừa luỹ kế",
    "Thời gian: ",
    "Bộ lọc",
  ]) {
    assert.ok(accountingHtml.includes(text), text)
  }
  for (const forbidden of [
    "parking-tabs",
    "revenue-summary-view-bar",
    "Ghi nhận tiền thừa",
    "Biên bản tiền thừa",
    "Chi tiết theo ca / ngày",
    "Phiếu kế toán (theo gói dịch vụ)",
    "Hôm nay",
    "Ngày gần nhất",
    "7 ngày trước",
    "Tháng này",
    "Đang gồm ca đang chạy",
    "VSmartPay (₫)",
  ]) {
    assert.ok(!accountingHtml.includes(forbidden), `must not render removed or legacy UI: ${forbidden}`)
  }

  // Verify live DC reservation pays through bank (Chuyển khoản) and summaryShiftRow reports Mất thẻ + VSmartPay (for Excel export)
  const liveResLine = liveForm.find((line) => line.lineType === "RESERVATION")
  assert.equal(liveResLine.bank, liveResLine.revenue, "Đặt chỗ trước maps to Chuyển khoản (bank)")

  const mtRow = ledger.find((row) => row.source === "MT")
  assert.ok(mtRow, "demo includes Mất thẻ ledger row")
  const mtShift = { id: mtRow.shiftId, name: mtRow.shiftName, site: mtRow.site, day: mtRow.revenueDay, estate: mtRow.estate, from: 0, until: 0, parts: [] }
  const shiftExport = zfi.summaryShiftRow(mtShift, ledger.filter((row) => row.shiftId === mtRow.shiftId), true, "Đã đóng")
  assert.ok(Number(shiftExport["Mất thẻ (₫)"]) >= mtRow.revenue, "summaryShiftRow includes Mất thẻ (₫) revenue")
  assert.ok(Object.prototype.hasOwnProperty.call(shiftExport, "VSmartPay (₫)"))
  assert.ok(!Object.prototype.hasOwnProperty.call(shiftExport, "Ví (₫)"))

  // Summary workbook includes 0-PhieuKeToan, 6-BienBanTienThua, and reconciles 1-TongHopTTTM VAT subtotals
  const defaultWin = accounting.defaultSummaryWindow(cutoff)
  const scoped = accounting.filterLedgerByWindow(ledger, ["A", "B", "C"], "", defaultWin, parking.demoAccess, now)
  const { allDays } = accounting.windowRevenueDays(defaultWin, cutoff)
  const shifts = accounting.shiftsForWindow(allDays, parking.allowedSites(parking.demoAccess).map((s) => s.id), settings, state, defaultWin, now)
  const summaryWb = zfi.buildRevenueSummaryWorkbook({
    state,
    scopedLedger: scoped,
    shifts,
    estates: ["A", "B", "C"],
    siteFilter: "",
    days: allDays,
    cutoff,
    adjustments: [],
    actor: "Kế toán",
    exportedAt: now,
    window: defaultWin,
    includesRunningShift: false,
    excessRecords: state.excessRecords,
  })
  assert.ok(summaryWb["0-PhieuKeToan"].length >= 4)
  assert.ok(summaryWb["6-BienBanTienThua"].length > 0)
  const [summaryTotal, ...summaryDetails] = summaryWb["1-TongHopTTTM"]
  const sumDetailNet = summaryDetails.reduce((acc, row) => acc + Number(row["Chưa VAT (₫)"] || 0), 0)
  const sumDetailVat = summaryDetails.reduce((acc, row) => acc + Number(row["VAT (₫)"] || 0), 0)
  assert.equal(summaryTotal["Chưa VAT (₫)"], sumDetailNet, "1-TongHopTTTM total net must equal sum of detail rows")
  assert.equal(summaryTotal["VAT (₫)"], sumDetailVat, "1-TongHopTTTM total VAT must equal sum of detail rows")
})

test("ZFI014 71-TTTM VCR export matches official template colors, merges, T-2 fallback, free exclusion, and 1141+1142 totals", () => {
  const state = revenue.initialRevenueState()
  const settings = readSettings()
  const trips = seedTrips("2026-11-19")
  const ledger = revenue.buildLedger(trips, settings, state)

  // Baseline 71-TTTM official VCR numbers (60 T-1 uploaded + 11 missing BCQT falling back to T-2)
  const wb71 = zfi.buildZfi014Workbook({
    state,
    ledger,
    scopedLedger: [],
    estates: ["A", "B", "C"],
    days: ["2026-10-15"],
    adjustments: [],
    actor: "Kế toán VCR",
    mode: "vcr71",
    mergeCmsIntoVcr71: false,
  })
  const bytes71 = workbook.workbookBytes(wb71)
  const parsed71 = XLSX.read(bytes71, { type: "array", cellFormula: true })
  const tempDo = XLSX.utils.sheet_to_json(parsed71.Sheets["3.TEMP DO"], { header: 1, defval: "" })
  assert.equal(tempDo.length, 5 + 71 * 3)

  let sumAmt = 0
  let sumNet = 0
  let sumVat = 0
  let count1141 = 0
  let count1142 = 0
  for (let i = 5; i < tempDo.length; i += 3) {
    sumAmt += Number(tempDo[i][19])
    sumNet += Number(tempDo[i + 1][19])
    sumVat += Number(tempDo[i + 2][19])
    assert.equal(Number(tempDo[i][19]), Number(tempDo[i + 1][19]) + Number(tempDo[i + 2][19]))
    assert.equal(Number(tempDo[i + 2][22]), Number(tempDo[i + 1][19]))
    if (tempDo[i][3] === "1141") count1141 += 1
    if (tempDo[i][3] === "1142") count1142 += 1
  }
  assert.equal(count1141, 24)
  assert.equal(count1142, 47)
  assert.equal(sumAmt, 635512364)
  assert.equal(sumNet, 577738545)
  assert.equal(sumVat, 57773819)

  // Edge case: 421019 uses DS assignment 0000300000091 / numeric contract 300000091; 411002 uses text TGX-VCP T.HOA
  const row421019 = tempDo.find((r) => r[37] === "421019")
  assert.equal(row421019[53], "0000300000091")
  assert.equal(row421019[58], 300000091)
  const row411002 = tempDo.find((r) => r[37] === "411002")
  assert.equal(row411002[3], "1141")
  assert.equal(row411002[53], "TGX-VCP T.HOA")
  assert.equal(row411002[58], "TGX-VCP T.HOA")

  // Verify 1.so lieu formulas: F:G for T-1, H:I for T-2, T-2 fallback (=I4 for 421004), ROUNDUP(C/1.1,0), C-D
  const soLieu = parsed71.Sheets["1.so lieu"]
  assert.equal(soLieu["C3"].f, "IFERROR(VLOOKUP(B3,F:G,2,0),0)")
  assert.equal(soLieu["C3"].v, 54642000)
  assert.equal(soLieu["D3"].f, "ROUNDUP(C3/1.1,0)")
  assert.equal(soLieu["D3"].v, 49674546)
  assert.equal(soLieu["E3"].f, "C3-D3")
  assert.equal(soLieu["E3"].v, 4967454)
  // Row 4 is 421004 (Times City) - missing T-1 -> falls back to T-2 (=I4)
  assert.equal(soLieu["F4"], undefined)
  assert.equal(soLieu["G4"], undefined)
  assert.equal(soLieu["H4"].v, "421004")
  assert.equal(soLieu["I4"].v, 55221000)
  assert.equal(soLieu["C4"].f, "I4")
  assert.equal(soLieu["C4"].v, 55221000)

  // Verify OOXML styles, merges, colors, row heights, and AutoFilter inside generated ZIP
  const cfb = XLSX.CFB.read(new Uint8Array(bytes71), { type: "array" })
  const readEntry = (entryPath) => {
    const entry = XLSX.CFB.find(cfb, entryPath)
    assert.ok(entry, `Missing ZIP entry ${entryPath}`)
    return Buffer.from(entry.content).toString("utf8")
  }
  const stylesXml = readEntry("/xl/styles.xml")
  const sheet1Xml = readEntry("/xl/worksheets/sheet1.xml")
  for (const hex of [
    "FFBDD7EE",
    "FFDBDBDB",
    "FFFF0000",
    "FFFFFF00",
    "FFFFC000",
    "FF8FAADC",
    "FFBFBFBF",
    "FFFFE699",
    "FF92D050",
    "FFC5E0B4",
  ]) {
    assert.ok(stylesXml.includes(hex), `Expected official color ${hex} in xl/styles.xml`)
  }
  for (const merge of [
    "A1:M2",
    "O1:BM1",
    "O2:S2",
    "T2:W2",
    "X2:Z2",
    "AA2:AC2",
    "AD2:AU2",
    "AW2:AY2",
    "BB2:BH2",
  ]) {
    assert.ok(sheet1Xml.includes(`<mergeCell ref="${merge}"/>`), `Missing merge ${merge}`)
  }
  assert.ok(sheet1Xml.includes('ht="56.1"'))
  assert.ok(sheet1Xml.includes('ht="72.6"'))
  assert.ok(sheet1Xml.includes('<autoFilter ref="A5:BM218"/>'))

  // Free TTTM test: marking 421003 as "free" sets 1.so lieu = 0, keeps 0 in 2.data, and filters it out of 3.TEMP DO
  const wbWithFree = zfi.buildZfi014Workbook({
    state,
    ledger,
    scopedLedger: [],
    estates: ["A", "B", "C"],
    days: ["2026-10-15"],
    adjustments: [],
    actor: "Kế toán VCR",
    mode: "vcr71",
    mergeCmsIntoVcr71: false,
    statusOverrides: { "421003": "free" },
  })
  const parsedFree = XLSX.read(workbook.workbookBytes(wbWithFree), { type: "array" })
  const tempDoFree = XLSX.utils.sheet_to_json(parsedFree.Sheets["3.TEMP DO"], { header: 1, defval: "" })
  const data2Free = XLSX.utils.sheet_to_json(parsedFree.Sheets["2.data"], { header: 1, defval: "" })
  assert.equal(tempDoFree.length, 5 + 70 * 3, "Free TTTM must be excluded from 3.TEMP DO")
  assert.equal(data2Free.length, 6 + 71 * 3, "Free TTTM remains with 0 in 2.data before filtering")
  assert.equal(data2Free[6][37], "421003")
  assert.equal(data2Free[6][19], 0)
  assert.equal(tempDoFree[5][37], "421004", "First posted doc in 3.TEMP DO becomes 421004 with Ref 1")
  assert.equal(tempDoFree[5][6], 1)
})

test("Revenue screen for revenue-close supports dual-scope flat Company/Lot view sharing single-lot accounting columns (with SAP TEMP DO + Excel) and single-lot service-breakdown view", () => {
  const state = revenue.initialRevenueState()
  const settings = readSettings()
  const trips = seedTrips("2026-11-19")
  const ledger = revenue.buildLedger(trips, settings, state)
  const RevenueScreenView = load("Revenue").default

  // 1. Revenue shell displays Báo cáo breadcrumb + consolidated description, and RevenueClose renders flat consolidated view without KPI cards or group toggles
  const shellHtml = renderToStaticMarkup(
    React.createElement(RevenueScreenView, {
      screen: "revenue-close",
      params: new URLSearchParams({ estate: "A", closeTab: "non-trip", summaryView: "shifts", entryPanel: "history" }),
      access: parking.demoAccess,
      model: { trips, settings, exportFile() {} },
      state,
      save() { return true },
      update() {},
      navigate() {},
      operations: load("operations-model").seedOperations(),
      home() {},
      notify() {},
      onDirty() {},
      openParking() {},
    }),
  )
  assert.ok(shellHtml.includes("Báo cáo"))
  assert.ok(shellHtml.includes("Doanh thu tổng hợp vãng lai"))
  assert.ok(
    shellHtml.includes(
      "Tổng hợp doanh thu vãng lai theo Công ty và Bãi xe dùng chung bộ cột phiếu kế toán (chỉ xem số liệu đến hết ngày doanh thu T-1). Chọn 1 bãi xe cụ thể (hoặc bấm vào tên bãi) để xem chi tiết theo từng gói dịch vụ và lọc thời gian trong hôm nay.",
    ),
  )
  assert.ok(!shellHtml.includes("parking-tabs"), "revenue-close page has zero top-level tabs")
  assert.ok(!shellHtml.includes("revenue-summary-view-bar"), "revenue-close page has zero nested sub-tabs")

  const consolidatedHtml = renderToStaticMarkup(
    React.createElement(RevenueClose, {
      state,
      ledger,
      parking: settings,
      trips,
      access: parking.demoAccess,
      filter: { estate: "A", site: "", vehicle: "", start: "2026-11-18", end: "2026-11-18" },
      cutoff: "2026-11-18",
      actor: "Admin Local",
      params: new URLSearchParams({ estate: "A" }),
      update() {},
      navigate() {},
      exportFile() {},
      save() { return true },
      notify() {},
      operations: load("operations-model").seedOperations(),
    }),
  )
  for (const required of [
    "Xuất SAP TEMP DO",
    "Tải xuống Excel",
    "Mã TTTM/Bãi xe",
    "Tên TTTM/Bãi xe",
    "Ngày báo cáo",
    "Số HĐ",
    "Số lượt tính phí",
    "Doanh thu &amp; Khoản thu",
    "Doanh thu dịch vụ",
    "(B1)",
    "Phí cấp phát thẻ",
    "(B2)",
    "Đặt chỗ trước",
    "(B3)",
    "Hình thức thanh toán",
    "Tồn",
    "Tiền mặt",
    "Vpoint",
    "Payoo",
    "Chuyển khoản",
    "Thẻ thanh toán",
    "Tiền thừa sử dụng",
    "Miễn / giảm theo chính sách",
    "Giảm giá voucher",
    "Vé âm (trừ phí)",
    "Vé âm (mệnh giá)",
    "Tổng tiền thanh toán",
    "(J) = (C + D + E + F + G + H + I + M + O)",
    "Tiền thừa phát sinh",
    "(K) = (J - B1 - B2 - B3 - H)",
    "Tiền thừa luỹ kế",
    "Tổng cộng",
  ]) {
    assert.ok(consolidatedHtml.includes(required), required)
  }
  const codeHeaderPos = consolidatedHtml.indexOf(">Mã TTTM/Bãi xe<")
  const nameHeaderPos = consolidatedHtml.indexOf(">Tên TTTM/Bãi xe<")
  assert.ok(codeHeaderPos > -1 && nameHeaderPos > codeHeaderPos, "Identity columns follow Mã TTTM/Bãi xe -> Tên TTTM/Bãi xe")
  for (const forbidden of [
    "revenue-summary-kpis",
    "revenue-mode-toggle",
    ">Vùng<",
    "Theo Vùng",
    "Theo Mô hình",
    "Giảm trừ Vinpearl",
    "Nạp cây TGX (RC)",
    "Cây trả lại (RC)",
    "Giảm giá VinFast",
    ">Số lượng<",
  ]) {
    assert.ok(!consolidatedHtml.includes(forbidden), `must not render removed KPI/group/legacy element: ${forbidden}`)
  }

  // 2. Company filter with multiple lots stays in consolidated view
  const companyHtml = renderToStaticMarkup(
    React.createElement(RevenueClose, {
      state,
      ledger,
      parking: settings,
      trips,
      access: parking.demoAccess,
      filter: { estate: "B", site: "", vehicle: "", start: "2026-11-18", end: "2026-11-18" },
      cutoff: "2026-11-18",
      actor: "Admin Local",
      params: new URLSearchParams({ estate: "B" }),
      update() {},
      navigate() {},
      exportFile() {},
      save() { return true },
      notify() {},
      operations: load("operations-model").seedOperations(),
    }),
  )
  assert.ok(companyHtml.includes("Công ty: Vincom Retail"), "shows Công ty filter chip")
  assert.ok(companyHtml.includes("Xuất SAP TEMP DO"), "company view keeps Xuất SAP TEMP DO")
  assert.ok(companyHtml.includes("Tải xuống Excel"), "company view keeps Tải xuống Excel")
  assert.ok(companyHtml.includes("421021"), "includes Smart City (B:1)")
  assert.ok(companyHtml.includes("421020"), "includes Ocean Park (B:0)")
  assert.ok(!companyHtml.includes("Quay lại tổng hợp Công ty / Bãi xe"), "stays in consolidated mode when site is unselected")

  // 3. Single-lot view (site=B:0) renders production CMS FE 17-column description & no SAP TEMP DO button
  const singleLotShellHtml = renderToStaticMarkup(
    React.createElement(RevenueScreenView, {
      screen: "revenue-close",
      params: new URLSearchParams({ site: "B:0" }),
      access: parking.demoAccess,
      model: { trips, settings, exportFile() {} },
      state,
      save() { return true },
      update() {},
      navigate() {},
      operations: load("operations-model").seedOperations(),
      home() {},
      notify() {},
      onDirty() {},
      openParking() {},
    }),
  )
  assert.ok(
    singleLotShellHtml.includes(
      "Phiếu kế toán doanh thu vãng lai cộng các ca (07–15, 15–23, 23–07) nằm trọn trong khoảng thời gian. Hỗ trợ lọc thời gian trong hôm nay (gồm ca đang chạy); bãi không kết nối được máy chủ bãi chỉ có các ca đã đóng.",
    ),
  )

  // 4. Verify 1-click SAP TEMP DO export & Excel export in consolidated view
  const capturedButtons = []
  const origCreate = React.createElement
  const origJsx = jsx.jsx
  const origJsxs = jsx.jsxs
  const inspectBtn = (type, props) => {
    if (type && props?.onClick) capturedButtons.push(props)
  }
  const exported = []
  try {
    jsx.jsx = (type, props, key) => { inspectBtn(type, props); return origJsx(type, props, key) }
    jsx.jsxs = (type, props, key) => { inspectBtn(type, props); return origJsxs(type, props, key) }
    renderToStaticMarkup(
      React.createElement(RevenueClose, {
        state,
        ledger,
        parking: settings,
        trips,
        access: parking.demoAccess,
        filter: { estate: "A", site: "", vehicle: "", start: "2026-11-18", end: "2026-11-18" },
        cutoff: "2026-11-18",
        actor: "Kế toán",
        params: new URLSearchParams({ estate: "A" }),
        update() {},
        navigate() {},
        exportFile(name, make) { exported.push({ name, wb: make() }) },
        save() { return true },
        notify() {},
        operations: load("operations-model").seedOperations(),
      }),
    )
  } finally {
    React.createElement = origCreate
    jsx.jsx = origJsx
    jsx.jsxs = origJsxs
  }
  const sapBtn = capturedButtons.find((btn) => renderToStaticMarkup(React.createElement("span", null, btn.children)).includes("Xuất SAP TEMP DO"))
  const excelBtn = capturedButtons.find((btn) => renderToStaticMarkup(React.createElement("span", null, btn.children)).includes("Tải xuống Excel"))
  assert.ok(sapBtn, "Xuất SAP TEMP DO button exists")
  assert.ok(excelBtn, "Tải xuống Excel button exists")
  sapBtn.onClick()
  assert.equal(exported.length, 1, "Xuất SAP TEMP DO triggers direct 1-click export")
  assert.equal(exported[0].name, "ZFI014_TEMP_DO_18112026")
  assert.equal(exported[0].wb["3.TEMP DO"].rows.length, 5 + 3, "Exports only filtered estate A (1 doc = 3 lines + 5 header rows)")
  excelBtn.onClick()
  assert.equal(exported.length, 2, "Tải xuống Excel triggers direct export")
  assert.equal(exported[1].name, "BaoCaoDoanhThuTongHop_18112026")
  assert.ok(exported[1].wb.BaoCaoDoanhThuTongHop)
  assert.equal(exported[1].wb.TongHopTheoVung, undefined)
})

test("Consolidated revenue rows match each site's single-lot TOTAL accounting line and Excel export uses 2-row grouped headers with live SUM formulas", () => {
  const accounting = load("revenue-accounting")
  const consolidated = load("revenue-consolidated")
  const { withRevenueDemo } = load("revenue-demo")
  const settings = readSettings()
  const now = parking.dayStart("2026-11-25") + 10 * 60 + 30
  const state = withRevenueDemo(revenue.initialRevenueState(), now, settings)
  const trips = seedTrips("2026-11-25")
  const ledger = revenue.buildLedger(trips, settings, state)
  const win = accounting.defaultSummaryWindow(state.demoAnchor)
  const sites = parking.allowedSites(parking.demoAccess)
  const scoped = accounting.filterLedgerByWindow(ledger, ["A", "B", "C"], "", win, parking.demoAccess, now)
  const prior = accounting.filterLedgerBeforeWindow(ledger, ["A", "B", "C"], "", win, parking.demoAccess)

  const result = consolidated.buildConsolidatedRevenueRows({
    scopedLedger: scoped,
    priorLedger: prior,
    sites,
    state,
    days: [state.demoAnchor],
    cutoff: state.demoAnchor,
  })
  assert.equal(result.rows.length, 9)

  const totalMatchedFields = [
    "quantity",
    "cash",
    "vpoint",
    "payoo",
    "bank",
    "paymentCard",
    "usedChange",
    "vfDiscount",
    "voucherDiscount",
    "manualVoucherDiscount",
    "manualVoucherAmount",
    "totalPaid",
    "arisingChange",
    "accumulatedChange",
  ]
  const allMetricFields = ["quantity", "revenue", "lostCardFee", "reservationFee", ...totalMatchedFields.slice(1)]
  for (const row of result.rows) {
    const siteForm = accounting.buildRevenueAccountingForm(
      scoped.filter((item) => item.site === row.siteId),
      prior.filter((item) => item.site === row.siteId),
    )
    const serviceTotal = siteForm.find((line) => line.lineType === "SERVICE_TOTAL")
    const lostCard = siteForm.find((line) => line.lineType === "LOST_CARD")
    const reservation = siteForm.find((line) => line.lineType === "RESERVATION")
    const siteTotal = siteForm.find((line) => line.lineType === "TOTAL")
    assert.equal(row.revenue, serviceTotal?.revenue ?? 0, `${row.siteId}.revenue`)
    assert.equal(row.lostCardFee, lostCard?.totalPaid ?? 0, `${row.siteId}.lostCardFee`)
    assert.equal(row.reservationFee, reservation?.revenue ?? 0, `${row.siteId}.reservationFee`)
    assert.ok(row.lostCardFee > 0, `${row.siteId} has non-zero Phí mất thẻ demo data`)
    assert.ok(row.reservationFee > 0, `${row.siteId} has non-zero Đặt chỗ trước demo data`)
    assert.ok(lostCard && lostCard.cash > 0 && lostCard.bank > 0 && lostCard.revenue === 0, `${row.siteId} LOST_CARD splits cash/bank and keeps revenue=0`)
    assert.ok(reservation && reservation.quantity >= 2 && reservation.revenue === reservation.bank && reservation.totalPaid === reservation.revenue, `${row.siteId} RESERVATION >= 2 bookings mapped to bank`)
    assert.equal(row.revenue + row.reservationFee, siteTotal?.revenue ?? 0, `${row.siteId}.no-double-count`)
    assert.equal(siteTotal.totalPaid, serviceTotal.totalPaid + lostCard.totalPaid + reservation.totalPaid, `${row.siteId}.totalPaid-sum`)
    for (const field of totalMatchedFields) {
      assert.equal(row[field], siteTotal?.[field] ?? 0, `${row.siteId}.${field}`)
    }
  }
  for (const field of allMetricFields) {
    assert.equal(
      result.totals[field],
      result.rows.reduce((sum, row) => sum + row[field], 0),
      `totals.${field}`,
    )
  }

  // Serialize Excel workbook via workbookBytes and inspect with XLSX
  const wb = consolidated.buildConsolidatedExcelWorkbook({
    rows: result.rows,
    totals: result.totals,
    estates: ["A", "B", "C"],
    sites: [],
    window: win,
    actor: "Admin Local",
    exportedAt: now,
  })
  const bytes = workbook.workbookBytes(wb)
  const parsed = XLSX.read(bytes, { type: "array", cellFormula: true })
  const sheet = parsed.Sheets.BaoCaoDoanhThuTongHop
  assert.ok(sheet, "BaoCaoDoanhThuTongHop sheet exists")
  assert.equal(parsed.Sheets.TongHopTheoVung, undefined, "TongHopTheoVung sheet must not exist")
  assert.ok(parsed.Sheets.ThongTin, "ThongTin sheet exists")
  assert.equal(XLSX.utils.sheet_to_json(parsed.Sheets.ThongTin)[0]["Vùng"], undefined)

  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" })
  assert.equal(aoa.length, 2 + 9 + 1, "2 header rows + 9 site rows + 1 total row")
  assert.equal(sheet.A1.v, "STT")
  assert.equal(sheet.C1.v, "Mã TTTM/Bãi xe")
  assert.equal(sheet.D1.v, "Tên TTTM/Bãi xe")
  assert.equal(sheet.G1.v, "Số lượt tính phí (A)")
  assert.equal(sheet.H1.v, "Doanh thu & Khoản thu")
  assert.equal(sheet.K1.v, "Hình thức thanh toán")
  assert.equal(sheet.U1.v, "Tồn")
  assert.equal(sheet.H2.v, "Doanh thu dịch vụ (B1)")
  assert.equal(sheet.I2.v, "Phí cấp phát thẻ (B2)")
  assert.equal(sheet.J2.v, "Đặt chỗ trước (B3)")
  assert.equal(sheet.K2.v, "Tiền mặt (C)")
  assert.equal(sheet.Q2.v, "Miễn / giảm theo chính sách (I)")
  assert.equal(sheet.W2.v, "Tiền thừa luỹ kế (L)")
  assert.equal(sheet.U3.f, "SUM(K3:S3)")
  assert.equal(sheet.U3.v, result.rows[0].totalPaid)
  assert.equal(sheet.G12.f, "SUM(G3:G11)")
  assert.equal(sheet.I12.f, "SUM(I3:I11)")
  assert.equal(sheet.J12.f, "SUM(J3:J11)")
  assert.equal(sheet.U12.f, "SUM(U3:U11)")
  assert.equal(sheet.W12.f, "SUM(W3:W11)")

  const cfb = XLSX.CFB.read(new Uint8Array(bytes), { type: "array" })
  const stylesXml = Buffer.from(XLSX.CFB.find(cfb, "/xl/styles.xml").content).toString("utf8")
  const sheet1Xml = Buffer.from(XLSX.CFB.find(cfb, "/xl/worksheets/sheet1.xml").content).toString("utf8")
  assert.ok(stylesXml.includes("#,##0;(#,##0);-"), "Accounting number format")
  for (const merge of ["A1:A2", "G1:G2", "H1:J1", "K1:T1", "U1:W1", "A12:F12"]) {
    assert.ok(sheet1Xml.includes(`<mergeCell ref="${merge}"/>`), `Missing merge ${merge}`)
  }
})

test("RevenueSummaryFilters renders Công ty/Bãi xe chips without Vùng, preserves period on Xóa tất cả, and supports single-company lock", () => {
  const RevenueSummaryFilters = load("RevenueSummaryFilters").default
  const updates = []
  const captured = []
  const origJsx = jsx.jsx
  const origJsxs = jsx.jsxs
  const inspect = (type, props) => {
    if (type && props?.onClick) captured.push(props)
  }
  let html = ""
  try {
    jsx.jsx = (type, props, key) => { inspect(type, props); return origJsx(type, props, key) }
    jsx.jsxs = (type, props, key) => { inspect(type, props); return origJsxs(type, props, key) }
    html = renderToStaticMarkup(
      React.createElement(RevenueSummaryFilters, {
        estate: "A",
        site: "A:0",
        from: "2026-11-17T07:00",
        to: "2026-11-18T07:00",
        cutoff: "2026-11-18",
        access: parking.demoAccess,
        update(patch) { updates.push(patch) },
      }),
    )
  } finally {
    jsx.jsx = origJsx
    jsx.jsxs = origJsxs
  }
  assert.ok(html.includes("Thời gian: 17/11/2026 07:00 – 18/11/2026 07:00"))
  assert.ok(html.includes('aria-label="Bộ lọc (2)"'))
  assert.ok(html.includes("Công ty:"))
  assert.equal(html.includes("Vùng:"), false)
  assert.ok(html.includes("Bãi xe:"))
  const clearAllBtn = captured.find((btn) => btn.className === "vp-active-clear-all")
  assert.ok(clearAllBtn, "Xóa tất cả button exists")
  clearAllBtn.onClick()
  assert.deepEqual(updates[0], { estate: null, site: null, page: null }, "Xóa tất cả clears scope only and keeps period")

  const removeEstateBtn = captured.find((btn) => typeof btn["aria-label"] === "string" && btn["aria-label"].startsWith("Bỏ lọc Công ty:"))
  assert.ok(removeEstateBtn)
  removeEstateBtn.onClick()
  assert.deepEqual(updates[1], { estate: null, page: null }, "Removing Công ty keeps Bãi xe and period")

  const lockedHtml = renderToStaticMarkup(
    React.createElement(RevenueSummaryFilters, {
      estate: "A",
      site: "",
      from: "2026-11-17T07:00",
      to: "2026-11-18T07:00",
      cutoff: "2026-11-18",
      access: { role: "manager", estate: "A" },
      update() {},
    }),
  )
  assert.ok(!lockedHtml.includes("Công ty:"), "Locked company is not rendered as removable chip")
})

test("Doanh thu tổng hợp vãng lai allows today window for single lot and restricts multi-lot to T-1 cutoff", () => {
  const accounting = load("revenue-accounting")
  const RevenueSummaryFilters = load("RevenueSummaryFilters").default
  const cutoff = "2026-11-24"
  const multiMax = accounting.closedCutoffMinute(cutoff) // 2026-11-25T07:00
  const todayParams = new URLSearchParams({ fromTime: "2026-11-25T07:00", toTime: "2026-11-25T11:30" })

  // Single lot allows today window (> T-1)
  const singleWin = accounting.resolveSummaryWindow(todayParams, cutoff)
  assert.equal(singleWin.from, "2026-11-25T07:00")
  assert.equal(singleWin.to, "2026-11-25T11:30")

  // Multi-lot clamps window ending after T-1 back to T-1 default when from >= T-1
  const multiWin = accounting.resolveSummaryWindow(todayParams, cutoff, accounting.REVENUE_DAY_START_HOUR, multiMax)
  assert.equal(multiWin.from, "2026-11-24T07:00")
  assert.equal(multiWin.to, "2026-11-25T07:00")

  // Multi-lot starting earlier clamps end to T-1
  const spanParams = new URLSearchParams({ fromTime: "2026-11-23T07:00", toTime: "2026-11-25T11:30" })
  const spanMulti = accounting.resolveSummaryWindow(spanParams, cutoff, accounting.REVENUE_DAY_START_HOUR, multiMax)
  assert.equal(spanMulti.from, "2026-11-23T07:00")
  assert.equal(spanMulti.to, "2026-11-25T07:00")
  assert.ok(accounting.summaryWindowError("2026-11-24T07:00", "2026-11-25T11:30", multiMax))

  // RevenueSummaryFilters shows multi-lot T-1 error when open in multi-lot with today time, and allows single lot
  const filterUi = load("FilterUI")
  const ui = load("ui")
  const origSheet = filterUi.VPFilterSheet
  const origOverlay = ui.Overlay
  filterUi.VPFilterSheet = (props) => React.createElement(origSheet, { ...props, open: true })
  ui.Overlay = ({ children, footer }) => React.createElement("div", null, children, footer)
  try {
    const multiHtml = renderToStaticMarkup(
      React.createElement(RevenueSummaryFilters, {
        estate: "",
        site: "",
        from: "2026-11-24T07:00",
        to: "2026-11-25T11:30",
        cutoff,
        access: parking.demoAccess,
        update() {},
      }),
    )
    assert.ok(multiHtml.includes("Chế độ nhiều bãi chỉ xem số liệu đến hết ngày doanh thu T-1"))

    const singleHtml = renderToStaticMarkup(
      React.createElement(RevenueSummaryFilters, {
        estate: "",
        site: "A:0",
        from: "2026-11-25T07:00",
        to: "2026-11-25T11:30",
        cutoff,
        access: parking.demoAccess,
        update() {},
      }),
    )
    assert.ok(!singleHtml.includes("Chế độ nhiều bãi chỉ xem số liệu đến hết ngày doanh thu T-1"))
    assert.ok(singleHtml.includes("Đang chọn 1 bãi xe: có thể lọc thời gian trong hôm nay"))
  } finally {
    filterUi.VPFilterSheet = origSheet
    ui.Overlay = origOverlay
  }
})

test("Chính sách miễn / giảm uses minutes for free duration, supports multiple vehicles, and blocks overlapping same-order conflicts", () => {
  assert.ok(revenue.policyTypes.includes("Miễn số phút đầu"))
  assert.equal(revenue.policyTypes.includes("Miễn số giờ đầu"), false)

  const initial = revenue.initialRevenueState()
  const cs01 = initial.policies.find((p) => p.code === "CS-01")
  assert.equal(cs01.kind, "Miễn số phút đầu")
  assert.equal(cs01.value, 300)
  assert.deepEqual(cs01.vehicles, [])

  const migrated = revenue.normalizePolicy({
    code: "OLD-1",
    name: "Chính sách cũ",
    kind: "Miễn số giờ đầu",
    value: 3,
    order: 5,
    from: "2026-10-01",
    until: "2026-10-31",
    sites: [],
    vehicle: "Ô tô",
    payer: "VCR",
    note: "",
    active: true,
  })
  assert.equal(migrated.kind, "Miễn số phút đầu")
  assert.equal(migrated.value, 180)
  assert.deepEqual(migrated.vehicles, ["Ô tô"])
  assert.equal("vehicle" in migrated, false)

  const p1 = {
    code: "P-1",
    name: "Chính sách 1",
    kind: "Miễn số phút đầu",
    value: 120,
    order: 10,
    from: "2026-11-01",
    until: "2026-11-15",
    sites: ["A:0"],
    vehicles: ["Ô tô", "Xe máy"],
    payer: "VCR",
    note: "",
    active: true,
  }
  const conflictSameVehicle = { ...p1, code: "P-2", from: "2026-11-10", until: "2026-11-20", vehicles: ["Xe máy"] }
  const conflict = revenue.findPolicyOrderConflict(conflictSameVehicle, [p1])
  assert.ok(conflict)
  assert.equal(conflict.policy.code, "P-1")
  assert.deepEqual(conflict.vehicles, ["Xe máy"])

  const conflictAllVehicles = { ...p1, code: "P-3", from: "2026-11-05", until: "", vehicles: [] }
  assert.ok(revenue.findPolicyOrderConflict(conflictAllVehicles, [p1]))

  const disjointVehicle = { ...p1, code: "P-4", vehicles: ["Xe đạp"] }
  assert.equal(revenue.findPolicyOrderConflict(disjointVehicle, [p1]), null)

  const disjointTime = { ...p1, code: "P-5", from: "2026-11-16", until: "2026-11-30" }
  assert.equal(revenue.findPolicyOrderConflict(disjointTime, [p1]), null)

  const differentOrder = { ...p1, code: "P-6", order: 11 }
  assert.equal(revenue.findPolicyOrderConflict(differentOrder, [p1]), null)

  const inactivePolicy = { ...p1, code: "P-7", active: false }
  assert.equal(revenue.findPolicyOrderConflict(inactivePolicy, [p1]), null)

  const { RevenueConfiguration } = load("RevenueConfiguration")
  const html = renderToStaticMarkup(
    React.createElement(RevenueConfiguration, {
      state: { ...initial, policies: [p1] },
      ledger: [],
      parking: readSettings(),
      trips: [],
      access: parking.demoAccess,
      filter: { estate: "", site: "", vehicle: "", start: "2026-11-01", end: "2026-11-15" },
      cutoff: "2026-11-15",
      actor: "Admin",
      params: new URLSearchParams(),
      update() {},
      navigate() {},
      exportFile() {},
      save() { return true },
      notify() {},
      operations: load("operations-model").seedOperations(),
      onDirty() {},
    }),
  )
  assert.ok(html.includes("120 phút"))
  assert.ok(html.includes("Ô tô, Xe máy"))
})

test("Biểu phí thuê bao supports multi-site assignment, xăng/điện vehicles, VAT split, time-overlap conflict check, legacy migration, RBAC, and SSR screen", () => {
  const subFees = load("revenue-subscription-fees")
  const RevenueScreenView = load("Revenue").default
  const seeded = subFees.seedSubscriptionFeeRules("2026-12-10")
  assert.ok(seeded.length > 0)

  // Seeded multi-site rules cover estate lots & all-site CBNV BQL rules with zero pairwise conflicts
  const vhCarRule = seeded.find((item) => item.code === "BPTB-VH-CD-OTO")
  assert.ok(vhCarRule)
  assert.deepEqual(vhCarRule.sites, ["A:0", "A:1", "A:2"])
  assert.equal(subFees.subscriptionFeeAppliesToSite(vhCarRule, "A:1"), true)
  assert.equal(subFees.subscriptionFeeAppliesToSite(vhCarRule, "B:0"), false)

  const allCbnvRule = seeded.find((item) => item.code === "BPTB-ALL-CBNV-XM")
  assert.ok(allCbnvRule)
  assert.equal(allCbnvRule.sites.length, 9)

  const upcomingSingleLot = seeded.find((item) => item.code === "BPTB-A0-CD-XD-D-UPCOMING")
  assert.ok(upcomingSingleLot)
  assert.deepEqual(upcomingSingleLot.sites, ["A:0"])

  for (const rule of seeded) {
    if (!rule.active) continue
    assert.equal(subFees.findSubscriptionFeeConflict(rule, seeded, rule.id), null, `${rule.code} has no seeded conflict`)
    assert.deepEqual(subFees.findSubscriptionFeeConflicts(rule, seeded, rule.id), [], `${rule.code} has zero conflicts`)
  }

  // Backward-compatible migration from legacy siteId -> sites[] & deduplication
  const migrated = subFees.normalizeSubscriptionFees([
    {
      id: "LEGACY-1",
      code: "bptb-legacy",
      name: "Legacy Rule",
      siteId: "A:0",
      group: "Cư dân",
      vehicleCode: "CAR",
      monthlyFee: 1000000,
      vatRate: 10,
      from: "2026-09-01",
      until: "",
      active: true,
      note: "",
    },
    {
      id: "DEDUP-1",
      code: "bptb-dedup",
      name: "Dedup Rule",
      sites: ["A:0", " A:1 ", "A:0", ""],
      group: "Cư dân",
      vehicleCode: "CAR",
      monthlyFee: 1000000,
      vatRate: 10,
      from: "2026-09-01",
      until: "",
      active: true,
      note: "",
    },
  ])
  assert.deepEqual(migrated[0].sites, ["A:0"])
  assert.equal(migrated[0].code, "BPTB-LEGACY")
  assert.equal("siteId" in migrated[0], false)
  assert.deepEqual(migrated[1].sites, ["A:0", "A:1"])

  // VAT split math
  assert.deepEqual(subFees.subscriptionFeeTaxSplit(1250000, 10), { net: 1136364, vat: 113636 })
  assert.deepEqual(subFees.subscriptionFeeTaxSplit(0, 0), { net: 0, vat: 0 })

  // Conflict detection & validation across single and multiple overlapping sites
  const siteSet = new Set(["A:0", "A:1", "A:2", "B:0"])
  const overlappingSingle = subFees.findSubscriptionFeeConflict(
    { ...vhCarRule, id: "NEW-1", code: "BPTB-TEST-1", sites: ["A:1"], from: "2026-10-01", until: "2026-12-31" },
    seeded,
  )
  assert.ok(overlappingSingle)
  assert.equal(overlappingSingle.rule.code, "BPTB-VH-CD-OTO")
  assert.deepEqual(overlappingSingle.siteIds, ["A:1"])

  const overlappingMulti = subFees.findSubscriptionFeeConflicts(
    { ...vhCarRule, id: "NEW-MULTI", code: "BPTB-TEST-MULTI", sites: ["A:1", "B:0"], from: "2026-10-01", until: "2026-12-31" },
    seeded,
  )
  assert.equal(overlappingMulti.length, 2)
  assert.deepEqual(overlappingMulti.map((item) => item.rule.code), ["BPTB-VH-CD-OTO", "BPTB-VCR-CD-OTO"])
  assert.deepEqual(overlappingMulti[0].siteIds, ["A:1"])
  assert.deepEqual(overlappingMulti[1].siteIds, ["B:0"])

  const overlappingErr = subFees.validateSubscriptionFeeRule(
    { ...vhCarRule, id: "NEW-1", code: "BPTB-TEST-1", sites: ["A:1"], from: "2026-10-01", until: "2026-12-31" },
    seeded,
    siteSet,
  )
  assert.ok(overlappingErr.includes("trùng thời gian hiệu lực"))
  assert.ok(overlappingErr.includes("Hầm B2 – S2"))

  // Validation rejects empty sites or out-of-scope sites
  const emptySitesErr = subFees.validateSubscriptionFeeRule(
    { ...vhCarRule, id: "NEW-EMPTY", code: "BPTB-EMPTY", sites: [] },
    seeded,
    siteSet,
  )
  assert.ok(emptySitesErr.includes("ít nhất một bãi xe"))

  const outOfScopeErr = subFees.validateSubscriptionFeeRule(
    { ...vhCarRule, id: "NEW-SCOPE", code: "BPTB-SCOPE", sites: ["C:0"], vehicleCode: "ELECTRIC_BICYCLE" },
    seeded,
    siteSet,
  )
  assert.ok(outOfScopeErr.includes("phân quyền"))

  // Multi-site rule without conflict is valid; disjoint sites or inactive are allowed
  const multiValidAllowed = subFees.validateSubscriptionFeeRule(
    {
      ...vhCarRule,
      id: "NEW-2",
      code: "BPTB-TEST-MULTI-OK",
      sites: ["A:0", "A:1", "B:0"],
      vehicleCode: "ELECTRIC_CAR",
      group: "Gian hàng",
      from: "2026-10-01",
      until: "",
    },
    seeded,
    siteSet,
  )
  assert.equal(multiValidAllowed, "")

  const disjointSiteAllowed = subFees.validateSubscriptionFeeRule(
    {
      ...upcomingSingleLot,
      id: "NEW-DISJOINT",
      code: "BPTB-TEST-A1-ONLY",
      sites: ["A:1"],
    },
    [upcomingSingleLot],
    siteSet,
  )
  assert.equal(disjointSiteAllowed, "")

  const inactiveAllowed = subFees.validateSubscriptionFeeRule(
    { ...vhCarRule, id: "NEW-3", code: "BPTB-TEST-3", sites: ["A:0", "A:1"], active: false, from: "2026-10-01", until: "" },
    seeded,
    siteSet,
  )
  assert.equal(inactiveAllowed, "")

  // Menu & RBAC
  const menu = revenue.revenueMenus.find((item) => item.id === "revenue-subscription-fees")
  assert.deepEqual(menu, { id: "revenue-subscription-fees", title: "Biểu phí thuê bao", group: "Cấu hình" })
  assert.equal(revenue.revenueAccess({ role: "admin", estate: "" }, "revenue-subscription-fees"), true)
  assert.equal(revenue.revenueAccess({ role: "finance", estate: "" }, "revenue-subscription-fees"), true)
  assert.equal(revenue.revenueAccess({ role: "reviewer", estate: "" }, "revenue-subscription-fees"), true)
  assert.equal(revenue.revenueAccess({ role: "security", estate: "A" }, "revenue-subscription-fees"), false)
  assert.equal(revenue.revenueWrite({ role: "operations", estate: "" }, "subscriptionFee"), true)
  assert.equal(revenue.revenueWrite({ role: "finance", estate: "" }, "subscriptionFee"), true)
  assert.equal(revenue.revenueWrite({ role: "manager", estate: "A" }, "subscriptionFee"), false)

  // SSR screen via Revenue shell + direct RevenueSubscriptionFees actions
  const state = revenue.initialRevenueState()
  const settings = readSettings()
  const shellHtml = renderToStaticMarkup(
    React.createElement(RevenueScreenView, {
      screen: "revenue-subscription-fees",
      params: new URLSearchParams({ site: "A:1" }),
      access: parking.demoAccess,
      model: { trips: [], settings, exportFile() {} },
      state,
      save() { return true },
      update() {},
      navigate() {},
      operations: load("operations-model").seedOperations(),
      home() {},
      notify() {},
      onDirty() {},
      openParking() {},
    }),
  )
  assert.ok(shellHtml.includes("<h1>Biểu phí thuê bao</h1>"))
  assert.ok(shellHtml.includes("BPTB-VH-CD-OTO"))
  assert.ok(shellHtml.includes("(+1 bãi)"))
  assert.ok(shellHtml.includes("Tất cả bãi (9)"))
  assert.ok(shellHtml.includes("Ô tô (xăng/dầu)"))
  assert.ok(shellHtml.includes("Ô tô điện"))
  assert.ok(shellHtml.includes("1.250.000"))
  assert.ok(shellHtml.includes("10%"))
  assert.ok(shellHtml.includes("Chưa VAT (₫)"))

  const { RevenueSubscriptionFees } = load("RevenueSubscriptionFees")
  const directHtml = renderToStaticMarkup(
    React.createElement(RevenueSubscriptionFees, {
      state,
      ledger: [],
      parking: settings,
      trips: [],
      access: parking.demoAccess,
      filter: { estate: "", site: "A:1", vehicle: "", start: "2026-11-01", end: "2026-11-15" },
      cutoff: "2026-11-15",
      actor: "Admin",
      params: new URLSearchParams({ site: "A:1" }),
      update() {},
      navigate() {},
      exportFile() {},
      save() { return true },
      notify() {},
      operations: load("operations-model").seedOperations(),
      onDirty() {},
    }),
  )
  assert.ok(directHtml.includes("Thêm biểu phí"))
  assert.ok(directHtml.includes("Lịch sử thay đổi"))
  assert.equal(directHtml.includes("Trùng lịch"), false)

  // Group normalization & monthly fee lookup
  assert.equal(subFees.normalizeSubscriptionGroupName("Văn phòng"), "Khối văn phòng")
  assert.equal(subFees.normalizeSubscriptionGroupName("Nhà cung cấp dịch vụ"), "Đơn vị cung cấp dịch vụ")
  assert.equal(subFees.normalizeSubscriptionGroupName("Kích cầu"), "Xe kích cầu")
  assert.equal(subFees.normalizeSubscriptionGroupName(""), "Chưa phân nhóm")
  assert.equal(subFees.normalizeSubscriptionGroupName("—"), "Chưa phân nhóm")

  const resolvedCar = subFees.resolveSubscriptionMonthlyFee({
    siteIds: ["A:0"],
    group: "Cư dân",
    vehicle: "Ô tô",
    energy: "Xăng/dầu",
    month: "2026-11",
    rules: seeded,
  })
  assert.equal(resolvedCar.amount, 1250000)
  assert.equal(resolvedCar.vatRate, 10)
  assert.equal(resolvedCar.rule.code, "BPTB-VH-CD-OTO")

  const resolvedFreeCbnv = subFees.resolveSubscriptionMonthlyFee({
    siteIds: ["A:0"],
    group: "CBNV BQL",
    vehicle: "Ô tô",
    energy: "Điện",
    month: "2026-11",
    rules: seeded,
  })
  assert.equal(resolvedFreeCbnv.amount, 0)
  assert.equal(resolvedFreeCbnv.vatRate, 0)
  assert.equal(resolvedFreeCbnv.rule.code, "BPTB-ALL-CBNV-OTO-D")
})
