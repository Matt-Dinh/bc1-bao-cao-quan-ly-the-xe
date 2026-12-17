const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const jsx = require("react/jsx-runtime")

// Render real dashboard branches and invoke the handlers attached to their buttons.
// Only initial view state and chart readiness are supplied by this harness.
let popup = null, buttons = []
const loaded = new Map()
function load(name) {
  const filename = ["tsx", "ts"].map((ext) => path.resolve(__dirname, "../src", `${name}.${ext}`)).find(fs.existsSync)
  assert.ok(filename, name)
  if (loaded.has(filename)) return loaded.get(filename).exports
  const compiled = new Module(filename, module)
  loaded.set(filename, compiled)
  compiled.filename = filename
  const capture = (type, props) => {
    if (type === "button" && typeof props?.onClick === "function" && !props.disabled) buttons.push(props)
  }
  compiled.require = (id) => {
    if (id.startsWith("./")) return load(id.slice(2))
    if (id === "react") return { ...React,
      createElement(type, props, ...children) { capture(type, props); return React.createElement(type, props, ...children) },
      ...(name === "ParkingDashboard" ? { useState(initial) {
        return React.useState(initial === null ? popup : initial === false ? true : Array.isArray(initial)
          ? ["A", "B", "C", "A:0", "A:1", "A:2", "B:0", "B:1", "B:2", "C:0", "C:1", "C:2"]
          : initial === 20 ? 100 : initial)
      } } : {}),
    }
    if (id === "react/jsx-runtime") return { ...jsx,
      jsx(type, props, key) { capture(type, props); return jsx.jsx(type, props, key) },
      jsxs(type, props, key) { capture(type, props); return jsx.jsxs(type, props, key) },
    }
    return require(id)
  }
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename)
  return compiled.exports
}
const parking = load("parking-model")
const { seedTrips, readSettings } = load("parking-data")
const Dashboard = load("ParkingDashboard").default
const Billing = load("ParkingSupplementBilling").ParkingSupplementBilling
const { ParkingTripList, ParkingTripDetail, TripLookupContextBanner, TripLookupFields, TripSheetFields, buildTripLookupMeta, readTripLookupParams, tripLookupFilterError } = load("ParkingTrips")
const { tripExport } = load("parking-export")
const { ParkingFiltersBar } = load("parking-ui")

test("trip lookup uses production VPToolbar, VPActiveFilters chips, and unified VPFilterSheet", () => {
  const filters = { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-18", end: "2026-11-18" }
  const params = new URLSearchParams({ estate: JSON.stringify(['A', 'B']), vehicle: JSON.stringify(['Ô tô', 'Xe máy']),
    group: JSON.stringify(['Vãng lai', 'VIP']), lane: JSON.stringify(['Làn vào 1', 'Làn ra 1']) })
  const meta = buildTripLookupMeta({ params, data: null })
  const html = renderToStaticMarkup(React.createElement(ParkingFiltersBar, {
    filters, cutoff: filters.end, access: parking.demoAccess, error: '', change() {}, defaultOpen: true,
    lookup: {
      params,
      error() { return '' },
      sheetFields: (p, u) => React.createElement(TripSheetFields, { params: p, update: u, data: null }),
      activeChips: meta.chips,
      contextBanner: (p, a) => React.createElement(TripLookupContextBanner, { params: p, applyChip: a, data: null }),
    },
  }))
  for (const label of ['Công ty PnL', 'Bãi xe', 'Phương tiện', 'Trạng thái lượt xe', 'Loại khách'])
    assert.ok(html.includes(label), label)
  for (const label of ['Ô tô', 'Xe máy', 'Vãng lai', 'VIP'])
    assert.ok(html.includes(label), label)
  assert.ok(html.includes('Làn xe: Làn vào 1, Làn ra 1'))
  assert.ok(html.includes('Bộ lọc (4)'))
  assert.ok(!html.includes('Lọc doanh thu'))
  assert.ok(!html.includes('<select'))
  const read = readTripLookupParams(new URLSearchParams('estate=A&estate=B&group=VIP'))
  assert.deepEqual(JSON.parse(read.get('estate')), ['A', 'B'])
  assert.equal(read.get('group'), 'VIP')
})

test("occupancy day-type links preselect the visible filter and show the corresponding trips", () => {
  const filters = { estate: "A", site: "A:0", vehicle: "Ô tô", start: "2026-11-20", end: "2026-11-23" }
  const settings = { ...readSettings(), holidays: [{ id: 'HOLIDAY', effective: '2026-11-22', name: 'Ngày lễ thử', canceled: false }] }
  const original = seedTrips("2026-11-25").find((trip) => trip.site === 'A:0' && trip.vehicle === 'Ô tô')
  const trips = ['20', '21', '22', '23'].map((day) => ({ ...original, id: `DAY-${day}`, plate: `DAY-${day}`,
    entered: parking.dayStart(`2026-11-${day}`) + 9 * 60, exited: parking.dayStart(`2026-11-${day}`) + 10 * 60 }))
  const data = parking.buildParkingReport(trips, settings, filters, parking.demoAccess)
  const expected = { 'Ngày thường': ['DAY-20', 'DAY-23'], 'Cuối tuần': ['DAY-21'], 'Lễ tết': ['DAY-22'] }
  for (const kind of parking.dayTypes) {
    const patch = parking.tripLookupPatch({ metric: 'parked', label: kind, dayKind: kind,
      start: parking.dayStart(filters.start), end: parking.dayStart(filters.end) + parking.dayMinutes }, filters, settings)
    const params = readTripLookupParams(new URLSearchParams(Object.entries(patch).filter(([, value]) => value != null)))
    const fields = renderToStaticMarkup(React.createElement(TripLookupFields, { params, update() {}, data }))
    assert.ok(fields.includes(`Loại ngày: ${kind}`), kind)
    const html = renderToStaticMarkup(React.createElement(ParkingTripList, {
      data, settings, filters, params, update() {}, access: parking.demoAccess, exportFile() {}, changes: [], openTrip() {}, headingActions: null,
    }))
    for (const trip of trips) assert.equal(html.includes(trip.plate), expected[kind].includes(trip.id), `${kind}/${trip.id}`)
  }
})

test("lookup shows the recorded exit after the reporting cutoff without changing historical status or totals", () => {
  const settings = readSettings(), trips = seedTrips("2026-11-19")
  const filters = { estate: "A", site: "A:0", vehicle: "Ô tô", start: "2026-11-18", end: "2026-11-18" }
  const end = parking.dayStart("2026-11-19")
  const original = trips.find((row) => row.id === "LX-790122")
  assert.equal(original.plate, "30E-922.22")
  assert.equal(parking.displayTime(original.exited), "19/11/2026 00:50")
  for (const exited of [original.exited, end, null, end - 60]) {
    const trip = { ...original, exited }
    const data = parking.buildParkingReport([trip], settings, filters, parking.demoAccess)
    const html = renderToStaticMarkup(React.createElement(ParkingTripList, {
      data, settings, filters, params: new URLSearchParams({ q: trip.plate }),
      update() {}, access: parking.demoAccess, exportFile() {}, changes: [], openTrip() {}, headingActions: null,
    }))
    const detail = renderToStaticMarkup(React.createElement(ParkingTripDetail, {
      trip, settings, filters, cutoff: filters.end, changes: [], back() {}, exportFile() {}, access: parking.demoAccess,
    }))
    const afterCutoff = exited != null && exited >= end
    assert.equal(html.includes("Ra sau mốc tra cứu"), afterCutoff)
    assert.ok(html.includes("Trạng thái tại mốc tra cứu"))
    assert.ok(detail.includes("Trạng thái tại mốc tra cứu"))
    if (exited != null) {
      assert.ok(html.includes(parking.displayTime(exited)))
      assert.ok(detail.includes(parking.displayTime(exited)))
    } else assert.ok(detail.includes("Chưa ghi nhận giờ ra"))
    assert.equal(data.total.closing, exited == null || exited >= end ? 1 : 0)
    assert.equal(data.total.outgoing, exited != null && exited < end ? 1 : 0)
    const exported = tripExport(trip, filters, settings, data.days, undefined, end, true)
    assert.equal(exported["Giờ ra"]?.getTime() ?? null, exited == null ? null : exited * 60000)
    assert.equal(exported["Trạng thái tại mốc tra cứu"], parking.statusAt(trip, end))
    assert.equal(exported["Ghi chú giờ ra"], afterCutoff ? "Ra sau mốc tra cứu" : "")
    // Report exports retain their historical snapshot behavior.
    const reportExport = tripExport(trip, filters, settings, data.days)
    assert.equal(reportExport["Giờ ra"]?.getTime() ?? null, exited != null && exited < end ? exited * 60000 : null)
  }
  const result = parking.supplementTripCandidates(trips, [], parking.demoAccess, original.plate, end + 600)
  assert.ok(result.recorded.some((trip) => trip.id === original.id))
  assert.ok(!result.available.some((trip) => trip.id === original.id))
})

test("disconnected fee UI shows unknown amounts and cannot generate a payment request", () => {
  buttons = []
  const html = renderToStaticMarkup(React.createElement(Billing, {
    fee: { key: "", request: null, quote: undefined, valid: false, busy: false, session: undefined,
      paymentPending: false, payBusy: false, payError: "", error: "", refresh() {}, createPayment() {}, checkPayment() {} },
    service: null, method: "QR", changeMethod() {},
  }))
  assert.ok(html.includes("Tính phí tự động chưa được kết nối"))
  assert.ok(html.includes("Chưa có mã QR"))
  assert.ok(html.includes("Còn phải thanh toán"))
  assert.ok(!html.includes("0 đ"))
  assert.ok(!html.includes("<img"))
  assert.ok(!buttons.some((button) => button.children === "Tạo mã thanh toán"))
})

test("missing-exit filter excludes trips that already exited after the historical cutoff", () => {
  const settings = readSettings()
  const filters = { estate: "A", site: "A:0", vehicle: "Ô tô", start: "2026-11-18", end: "2026-11-18" }
  const base = seedTrips("2026-11-19").find((row) => row.id === "LX-790122")
  const rows = [base,
    { ...base, id: "open-trip", plate: "OPEN-123", exited: null },
    { ...base, id: "future-trip", plate: "FUTURE-123", entered: parking.vnNow() + 60, exited: null },
    { ...base, id: "outside-site", site: "B:2", plate: "OUTSIDE-123", exited: null },
    { ...base, id: "wrong-vehicle", vehicle: "Xe máy", plate: "MOTO-123", exited: null },
  ]
  const params = new URLSearchParams({ state: "missing-exit" })
  const data = parking.buildParkingReport(rows, settings, filters, parking.demoAccess)
  const html = renderToStaticMarkup(React.createElement(ParkingTripList, {
    data, settings, filters, params, update() {}, access: parking.demoAccess, exportFile() {},
    changes: [], openTrip() {}, headingActions: null,
  }))
  assert.ok(html.includes("OPEN-123"))
  for (const plate of [base.plate, "FUTURE-123", "OUTSIDE-123", "MOTO-123"]) assert.ok(!html.includes(plate), plate)
  assert.equal(readTripLookupParams(params).get("state"), "missing-exit")
  const fields = renderToStaticMarkup(React.createElement(TripLookupFields, { params, update() {}, data }))
  assert.ok(fields.includes('aria-label="Trạng thái lượt xe"'))
  assert.ok(fields.includes('class="lookup-status-tag">Chưa ghi nhận giờ ra'))
  assert.ok(fields.includes("Chưa ghi nhận giờ ra"))
  assert.ok(!fields.includes('<select aria-label="Trạng thái lượt xe"'))
  // Historical parking status remains available for reconciliation with reports.
  const historical = renderToStaticMarkup(React.createElement(ParkingTripList, {
    data, settings, filters, params: new URLSearchParams({ state: "Đang trong bãi" }),
    update() {}, access: parking.demoAccess, exportFile() {}, changes: [], openTrip() {}, headingActions: null,
  }))
  assert.ok(historical.includes(base.plate))
})

test("dashboard KPIs, charts, and detail popups do not link to Tra cứu lượt xe while keeping in-page interactions", (t) => {
  const settings = readSettings(), trips = seedTrips("2026-11-19")
  let checkedViews = 0
  let inPageActions = 0
  for (const vehicle of parking.parkingVehicles) {
    const filters = { estate: "", region: "", site: "", vehicle, start: "2026-11-12", end: "2026-11-18" }
    const data = parking.buildParkingReport(trips, settings, filters, parking.demoAccess)
    const views = [
      [null, {}], [{ kind: "use" }, {}], [{ kind: "day-type" }, {}],
      [{ kind: "daily" }, {}], [{ kind: "site-day", day: filters.start }, {}],
      [{ kind: "hours" }, {}], [{ kind: "hours" }, { flow: "Ca", flowDay: filters.start }],
      [{ kind: "duration" }, {}], [{ kind: "duration" }, { guest: "Vãng lai" }],
      [{ kind: "duration" }, { guest: "Thuê bao" }], [{ kind: "duration" }, { guest: "VIP" }],
      [{ kind: "exceeded" }, {}],
    ]
    for (const [view, query] of views) {
      popup = view
      buttons = []
      const updates = []
      const exports = []
      const html = renderToStaticMarkup(React.createElement(Dashboard, {
        data, settings, filters, params: new URLSearchParams(query), access: parking.demoAccess,
        cutoff: "2026-11-18",
        update(patch) { updates.push(patch); inPageActions++ },
        showCapacity() { inPageActions++ },
        resetFilters() { inPageActions++ },
        exportFile(name, make) { exports.push({ name, sheets: make() }); inPageActions++ },
      }))
      checkedViews++
      assert.ok(!html.includes("Tra cứu lượt xe"), `${vehicle}/${view?.kind || "main"} omits Tra cứu lượt xe`)
      assert.ok(!html.includes("tra cứu lượt xe"), `${vehicle}/${view?.kind || "main"} omits lowercase tra cứu lượt xe`)
      assert.ok(!html.includes("parking-kpi-link"), `${vehicle}/${view?.kind || "main"} omits KPI links`)
      assert.ok(!html.includes("parking-series-bar"), `${vehicle}/${view?.kind || "main"} omits series bar links`)
      assert.ok(!html.includes("parking-series-point"), `${vehicle}/${view?.kind || "main"} omits series point links`)
      if (!view) {
        assert.ok(html.includes("Lưu lượng trung bình theo giờ"), `${vehicle} renders Lưu lượng trung bình theo giờ`)
        assert.equal(html.includes(">Lưu lượng theo giờ<"), false, `${vehicle} omits old Lưu lượng theo giờ title`)
        assert.ok(html.includes('aria-label="Chọn bãi xe cho biểu đồ lưu lượng"'), `${vehicle} renders site selector on hourly chart`)
        const footerBtns = buttons.filter((btn) => String(btn.className || "").includes("parking-chart-footer"))
        assert.equal(footerBtns.length, 4, "all 4 chart detail popups remain accessible")
        const dayTypeBtns = buttons.filter((btn) => String(btn.className || "").includes("parking-daytype-item"))
        assert.ok(dayTypeBtns.length >= 2, "day-type cards open in-page modal")
      } else {
        if (view.kind === "exceeded" && data.total.exceeded.length === 0) {
          assert.ok(html.includes("parking-empty"), `popup ${view.kind} renders empty state when no exceeded days`)
        } else {
          assert.ok(html.includes("parking-table"), `popup ${view.kind} renders detail table`)
        }
      }
      for (const button of buttons) button.onClick()
    }
  }
  assert.equal(checkedViews, 36)
  assert.ok(inPageActions > 0)
  t.diagnostic(`${checkedViews} dashboard views verified without Tra cứu lượt xe links`)
})

test("ParkingFiltersBar on parking-report renders Công ty -> TTTM/Bãi xe hierarchy without Vùng and cascades options", () => {
  const filters = { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-12", end: "2026-11-18" }
  const multi = load("CardLookupMultiFilter")
  const originalMulti = multi.default
  const renderedMulti = []
  multi.default = (props) => {
    renderedMulti.push(props)
    return React.createElement(originalMulti, props)
  }
  let emptyHtml = ""
  let selectedHtml = ""
  const changes = []
  try {
    emptyHtml = renderToStaticMarkup(React.createElement(ParkingFiltersBar, {
      filters,
      cutoff: filters.end,
      access: parking.demoAccess,
      error: "",
      report: true,
      reportParams: new URLSearchParams(),
      change() {},
      defaultOpen: true,
    }))
    renderedMulti.length = 0
    buttons = []
    selectedHtml = renderToStaticMarkup(React.createElement(ParkingFiltersBar, {
      filters: { ...filters, estate: "B", site: "B:1" },
      cutoff: filters.end,
      access: parking.demoAccess,
      error: "",
      report: true,
      reportParams: new URLSearchParams({ estate: "B", site: "B:1" }),
      change(patch) { changes.push(patch) },
      defaultOpen: true,
    }))
  } finally {
    multi.default = originalMulti
  }

  assert.equal(emptyHtml.includes('aria-label="Vùng"'), false, "Vùng filter must not render")
  assert.ok(emptyHtml.includes("Tất cả công ty"))
  assert.ok(emptyHtml.includes("Tất cả TTTM/bãi xe"))
  const companyIdx = emptyHtml.indexOf('aria-label="Công ty"')
  const siteIdx = emptyHtml.indexOf('aria-label="TTTM/Bãi xe"')
  assert.ok(companyIdx >= 0 && siteIdx > companyIdx, "order is Công ty -> TTTM/Bãi xe")

  assert.ok(selectedHtml.includes("Công ty:"))
  assert.ok(selectedHtml.includes("Bộ lọc (2)"))
  const siteField = renderedMulti.find((item) => item.label === "TTTM/Bãi xe")
  assert.ok(siteField)
  assert.deepEqual(siteField.options.map((o) => o.value), ["B:0", "B:1", "B:2"])

  const removeEstateBtn = buttons.find((btn) => String(btn["aria-label"] || "").startsWith("Bỏ lọc Công ty:"))
  assert.ok(removeEstateBtn)
  removeEstateBtn.onClick()
  assert.deepEqual(changes[0], { estate: null, site: null })

  const clearAllBtn = buttons.find((btn) => String(btn.className || "").includes("vp-active-clear-all"))
  assert.ok(clearAllBtn)
  clearAllBtn.onClick()
  assert.equal(changes[1].estate, null)
  assert.equal(changes[1].site, null)

  const presetBtn = buttons.find((btn) =>
    String(btn.className || "").includes("vp-quick-tab") &&
    (Array.isArray(btn.children) ? btn.children.includes("Tháng này") : btn.children === "Tháng này"),
  )
  assert.ok(presetBtn)
  presetBtn.onClick()
  assert.equal(changes[2].estate, "B")
  assert.equal(changes[2].site, "B:1")

  renderedMulti.length = 0
  multi.default = (props) => {
    renderedMulti.push(props)
    return React.createElement(originalMulti, props)
  }
  try {
    renderToStaticMarkup(React.createElement(ParkingFiltersBar, {
      filters: { ...filters, estate: "A" },
      cutoff: filters.end,
      access: parking.demoAccess,
      error: "",
      report: true,
      reportParams: new URLSearchParams({ estate: "A" }),
      parkingLots: [
        { id: "A:0", name: "Bãi A0 Tùy chỉnh" },
        { id: "B:1", name: "Bãi B1" },
      ],
      change() {},
      defaultOpen: true,
    }))
    const customSiteField = renderedMulti.find((item) => item.label === "TTTM/Bãi xe")
    assert.deepEqual(customSiteField.options.map((o) => o.value), ["A:0", "A:1", "A:2"])
    assert.ok(customSiteField.options[0].label.includes("Bãi A0 Tùy chỉnh"))
  } finally {
    multi.default = originalMulti
  }
})

test("buildParkingReport, ParkingDashboard scope, and summaryWorkbook filter by estate/site without Vùng", () => {
  const settings = readSettings(), trips = seedTrips("2026-11-19")
  const baseFilters = { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-12", end: "2026-11-18" }
  const { summaryWorkbook } = load("parking-export")

  const bikeFilters = { ...baseFilters, vehicle: "Xe đạp" }
  const scopedReport = parking.buildParkingReport(
    trips, settings, bikeFilters, parking.demoAccess,
    { estates: ["B"], sites: ["B:1"], vehicles: ["Xe đạp"] },
  )
  assert.deepEqual(scopedReport.bySite.map((s) => s.id), ["B:1"])

  const companyReport = parking.buildParkingReport(
    trips, settings, baseFilters, parking.demoAccess,
    { estates: ["A"], sites: [], vehicles: ["Ô tô"] },
  )
  assert.deepEqual(companyReport.bySite.map((s) => s.id), ["A:0", "A:1"])
  assert.deepEqual(companyReport.byEstate.map((e) => e.id), ["A"])

  popup = null
  const dashboardHtml = renderToStaticMarkup(React.createElement(Dashboard, {
    data: scopedReport,
    settings,
    filters: { ...bikeFilters, estate: "B", site: "B:1" },
    params: new URLSearchParams({ estate: "B", site: "B:1" }),
    access: parking.demoAccess,
    cutoff: "2026-11-18",
    update() {},
    showCapacity() {},
    resetFilters() {},
    exportFile() {},
  }))
  assert.ok(dashboardHtml.includes("Vincom Retail"))
  assert.equal(dashboardHtml.includes("Vùng VMM/VCC trọng điểm"), false)

  const book = summaryWorkbook(
    trips, settings, [], bikeFilters, parking.demoAccess, "2026-11-18", "Admin",
    parking.dayStart("2026-11-18"),
    { estates: ["B"], sites: ["B:1"], vehicles: ["Xe đạp"] },
  )
  assert.equal(book["Thông tin"][0]["Vùng"], undefined)
  assert.ok(book["5-CanhBao"].length > 0)
  assert.ok(book["5-CanhBao"].every((row) => String(row["Bãi xe"]).includes("Smart City")))
  assert.equal(new Set(book["5-CanhBao"].map((row) => row["Bãi xe"])).size, 1)
})

test("trip lookup renders chips and badge counts for laneIn/laneOut, openModeIn/Out, service, blacklisted, and accepts short keywords", () => {
  const filters = { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-18", end: "2026-11-18" }
  const params = new URLSearchParams({
    q: "A1",
    laneIn: "Làn vào 1",
    laneOut: "Làn ra 2",
    openModeIn: "MANUAL",
    openModeOut: "AUTO",
    service: "DV-TB-1",
    blacklisted: "yes",
  })
  assert.equal(tripLookupFilterError(params, filters), "")
  const services = [{ id: "DV-TB-1", name: "Ô tô – thẻ + biển số", parkIds: ["A:0"] }]
  const parsed = readTripLookupParams(params)
  const meta = buildTripLookupMeta({ params: parsed, data: null, services })
  const html = renderToStaticMarkup(React.createElement(ParkingFiltersBar, {
    filters, cutoff: filters.end, access: parking.demoAccess, error: "", change() {},
    lookup: {
      params: parsed,
      services,
      error: tripLookupFilterError,
      sheetFields: (p, u) => React.createElement(TripSheetFields, { params: p, update: u, data: null, services }),
      activeChips: meta.chips,
      contextBanner: (p, a) => React.createElement(TripLookupContextBanner, { params: p, applyChip: a, data: null, services }),
    },
  }))
  assert.ok(html.includes("Làn vào: Làn vào 1"))
  assert.ok(html.includes("Làn ra: Làn ra 2"))
  assert.ok(html.includes("Chế độ mở chiều vào: Thủ công"))
  assert.ok(html.includes("Chế độ mở chiều ra: Tự động"))
  assert.ok(html.includes("Gói dịch vụ: Ô tô – thẻ + biển số"))
  assert.ok(html.includes("Danh sách đen: Có"))
  assert.ok(html.includes("Bộ lọc (6)"))
})

test("averageHourlyFlow averages incoming, outgoing, and closing counts across days and sites", () => {
  const settings = readSettings()
  const base = seedTrips("2026-11-19").find((trip) => trip.site === "A:0" && trip.vehicle === "Ô tô")
  const d1 = parking.dayStart("2026-11-17")
  const d2 = parking.dayStart("2026-11-18")
  const trips = [
    { ...base, id: "H-1", site: "A:0", entered: d1 + 8 * 60 + 10, exited: d1 + 8 * 60 + 40 },
    { ...base, id: "H-2", site: "A:0", entered: d1 + 8 * 60 + 20, exited: d1 + 9 * 60 + 10 },
    { ...base, id: "H-3", site: "A:0", entered: d2 + 8 * 60 + 15, exited: d2 + 8 * 60 + 45 },
    { ...base, id: "H-4", site: "A:1", entered: d1 + 8 * 60 + 5, exited: d1 + 8 * 60 + 30 },
  ]
  const filters = { estate: "A", site: "", vehicle: "Ô tô", start: "2026-11-17", end: "2026-11-18" }
  const report = parking.buildParkingReport(trips, settings, filters, parking.demoAccess)
  const siteA0 = report.bySite.find((s) => s.id === "A:0")
  const avgA0 = parking.averageHourlyFlow([siteA0], report.days)
  assert.equal(avgA0.length, 24)
  // 08:00-09:00: day1 had 2 incoming, 1 outgoing, 1 closing; day2 had 1 incoming, 1 outgoing, 0 closing
  assert.equal(avgA0[8].incoming, 1.5)
  assert.equal(avgA0[8].outgoing, 1)
  assert.equal(avgA0[8].closing, 0.5)

  const avgAll = parking.averageHourlyFlow(report.bySite, report.days)
  // Across A:0 and A:1 on 2 days: 08:00-09:00 total incoming = 2 (A:0 d1) + 1 (A:0 d2) + 1 (A:1 d1) = 4 => 2.0/day
  assert.equal(avgAll[8].incoming, 2)
})
