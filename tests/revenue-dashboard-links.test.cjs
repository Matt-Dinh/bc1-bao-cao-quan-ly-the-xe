const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const ts = require("typescript")
const React = require("react")
const jsx = require("react/jsx-runtime")
const { renderToStaticMarkup } = require("react-dom/server")

let buttons = [], chartKeys = [], popup = null
const loaded = new Map()
function load(name) {
  const filename = ["tsx", "ts"].map((ext) => path.resolve(__dirname, "../src", `${name}.${ext}`)).find(fs.existsSync)
  if (loaded.has(filename)) return loaded.get(filename).exports
  const compiled = new Module(filename, module)
  loaded.set(filename, compiled)
  const capture = (type, props) => {
    if (type === "button" && props?.onClick && !props.disabled) buttons.push(props)
    if (type === "circle" && props?.role === "button") chartKeys.push(props)
  }
  compiled.filename = filename
  compiled.require = (id) => {
    if (id.startsWith("./")) return load(id.slice(2))
    if (id === "react") return { ...React,
      createElement(type, props, ...children) { capture(type, props); return React.createElement(type, props, ...children) },
      ...(name === "RevenueDashboard" ? { useState(initial) {
        return React.useState(initial === null ? popup : initial === false ? true : initial)
      } } : {}),
    }
    if (id === "react/jsx-runtime") return { ...jsx,
      jsx(type, props, key) { capture(type, props); return jsx.jsx(type, props, key) },
      jsxs(type, props, key) { capture(type, props); return jsx.jsxs(type, props, key) },
    }
    return require(id)
  }
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename)
  return compiled.exports
}
global.window = { location: { search: "?module=revenue-report&vehicle=Ô+tô" } }
const { fmt } = load("data")
const model = load("revenue-model")
const parking = load("parking-model")
const { readSettings, seedTrips } = load("parking-data")
const lookup = load("revenue-lookup")
const tables = load("revenue-tables")
const Dashboard = load("RevenueDashboard").default
const Filters = load("RevenueFilters").default
const state = model.initialRevenueState(), settings = readSettings()
const ledger = model.buildLedger(seedTrips("2026-11-19"), settings, state)
const filter = { estate: "", site: "", vehicle: "Ô tô", start: "2026-11-12", end: "2026-11-18" }
function paramsFor(patch) { return new URLSearchParams(Object.entries({ ...patch, ...(patch.debtMeasure ? { amount: patch.debtMeasure } : {}) }).filter(([, value]) => value != null && value !== "")) }
function render(extra = {}) {
  buttons = []; chartKeys = []
  const calls = []
  const html = renderToStaticMarkup(React.createElement(Dashboard, {
    ledger, state, parking: settings, filter, access: parking.demoAccess, cutoff: filter.end, actor: "Admin", exportFile() {},
    navigate(patch, screen, preserve) { calls.push({ patch, screen, preserve }) }, ...extra,
  }))
  return { html, calls }
}
function select(patch) {
  const scope = { ...filter, ...Object.fromEntries(["estate", "site", "vehicle", "start", "end"].filter((key) => key in patch).map((key) => [key, patch[key] || ""])) }
  return lookup.selectRevenueLookup(ledger, state, scope, parking.demoAccess, filter.end, paramsFor(patch))
}
const expectedScreen = (patch) =>
  patch.debtMeasure ? "revenue-debt" : patch.revView === "1" ? "parking-trips" : "revenue-close"
test("all six KPIs render exact amounts without trip drill-downs while keeping voucher-debt and subscription navigation", () => {
  popup = null
  const { html, calls } = render()
  assert.ok(!html.includes("Tra cứu lượt xe"))
  const kpis = buttons.filter((button) => button.className?.includes("summary-card"))
  assert.equal(kpis.length, 2, "only voucher-debt and subscription KPIs remain clickable")
  const selected = model.scopeRows(ledger, filter, parking.demoAccess)
  const totals = model.totals(selected)
  const expected = [totals.revenue, totals.paid, tables.balances(ledger, selected, state, filter.end).reduce((n, row) => n + row.remaining, 0),
    totals.lost, model.totals(selected, true).reduction, tables.subscriptionRow("", model.subscriptionRevenue("2026-11", filter, parking.demoAccess))["Doanh thu (₫)"]]
  for (const amount of expected) {
    assert.ok(html.includes(fmt(amount)), `KPI HTML includes ${fmt(amount)}`)
  }
  // KPI 0 clickable button is Còn nợ voucher -> revenue-debt
  kpis[0].onClick()
  const debtCall = calls.at(-1)
  assert.equal(debtCall.screen, "revenue-debt")
  assert.equal(debtCall.preserve, false)
  assert.equal(debtCall.patch.origin, window.location.search)
  const debtResult = select(debtCall.patch)
  assert.equal(debtResult.list.reduce((n, row) => n + debtResult.valueFor(row), 0), expected[2])

  // KPI 1 clickable button is Doanh thu thuê bao -> opens in-page popup 4 without navigating
  const before = calls.length
  kpis[1].onClick()
  assert.equal(calls.length, before, "Subscription KPI opens in-page detail popup instead of navigating")
  assert.equal(expected[5], tables.subscriptionRow("", model.subscriptionRevenue("2026-11", filter, parking.demoAccess))["Doanh thu (₫)"])
  assert.ok(calls.every((call) => call.screen !== "parking-trips"))
})
test("payment mix displays each method total and lets users toggle daily trend focus without trip drill-downs", () => {
  popup = null
  const sample = model.scopeRows(ledger, filter, parking.demoAccess)[0]
  const payment = { id: "VINCLUB", at: sample.at, method: "VinClub", amount: 123000, status: "Thành công" }
  const extra = { ...sample, id: "VINCLUB-ROW", source: "VL", voucher: undefined, price: payment.amount, discounts: [], payments: [payment],
    ...model.moneyLayers({ price: payment.amount, discounts: [], payments: [payment] }, 10) }
  const fixture = [...ledger, extra]
  const { html, calls } = render({ ledger: fixture })
  assert.equal(buttons.filter((button) => button.className === "revenue-mix-amount").length, 0, "mix amount buttons removed")
  assert.equal(buttons.filter((button) => button.className === "revenue-mix-name").length, model.methods.length + 1, "mix trend focus toggles kept")
  const all = model.scopeRows(fixture, filter, parking.demoAccess, false)
  const periodTotals = model.totals(all)
  for (const method of [...model.methods, "Voucher"]) {
    const displayLabel = method === "Voucher" ? "Voucher" : model.methodDisplayName(method)
    const expected = method === "Voucher" ? periodTotals.debt : periodTotals.moneyByMethod[model.methods.indexOf(method)]
    assert.ok(html.includes(displayLabel), displayLabel)
    assert.ok(html.includes(fmt(expected)), `${displayLabel}: ${fmt(expected)}`)
  }
  assert.equal(calls.length, 0)
})
test("chart labels, area/line daily trend, payment mix, PnL unit ranking, A2 debt donut, and B2 subscription dumbbell keep popups and debt navigation without parking-trips links", () => {
  popup = null
  const { html, calls } = render()
  assert.equal(buttons.filter((button) => button.className?.includes("parking-chart-footer")).length, 5)
  assert.ok(!html.includes("Thất thu theo lý do"), "rare loss-by-reason chart is removed from dashboard")
  assert.ok(html.includes("revenue-area-svg") && html.includes("revenue-mix-panel"), "daily chart renders Area/Line SVG + Payment Mix panel")
  assert.ok(html.includes("Tiền thu theo ngày và hình thức thanh toán"), "Chart 01 uses Hình thức thanh toán terminology")
  assert.ok(html.includes("Cơ cấu theo hình thức thanh toán"), "payment mix header uses Hình thức thanh toán terminology")
  assert.ok(html.includes("Không tiền mặt (Chuyển khoản, Payoo, Vpoint)"), "payment mix footer summarizes cashless share with aligned method labels")
  assert.ok(html.includes("revenue-unit-panel") && html.includes("Theo công ty") && html.includes("Theo nguồn thu"), "Chart 02 renders company unit ranking + source toggle without redundant bridge strip")
  assert.ok(html.includes("lượt tính phí") && html.includes("Tiền thừa phát sinh"), "uses lượt tính phí and Tiền thừa phát sinh terminology")
  assert.ok(!html.includes("Theo công ty PnL") && !html.includes("Thu thừa") && !html.includes("6 nguồn nghiệp vụ"), "removes legacy PnL / Thu thừa / hardcoded 6 nguồn labels")
  assert.ok(html.includes("revenue-debt-donut-block") && html.includes("revenue-top-debt"), "debt chart renders A2 Donut + 3 flat legend rows + Top 3 debtors")
  assert.ok(!html.includes("Quá hạn") && !html.includes("Trong hạn"), "debt chart omits payment-term overdue/in-term indicators")
  assert.ok(html.includes("Đã trả") && html.includes("Còn nợ"), "debt status line shows paid and remaining chips")
  assert.ok(html.includes("revenue-dumbbell") && html.includes("revenue-db-dot"), "subscription chart renders B2 Dumbbell dot-range chart")

  for (const removedBtnClass of ["revenue-daily-day", "revenue-bar-name", "revenue-bar-value", "revenue-top-site-name", "revenue-donut-row"]) {
    const items = buttons.filter((button) => button.className?.split(" ").includes(removedBtnClass))
    if (["revenue-bar-name", "revenue-bar-value"].includes(removedBtnClass)) {
      // Only subscription dumbbell (Chart 4) keeps clickable row names/values
      assert.ok(items.every((btn) => String(btn.className).includes("revenue-dumbbell-")), `${removedBtnClass} only kept on subscription dumbbell`)
    } else {
      assert.equal(items.length, 0, `${removedBtnClass} drill buttons removed`)
    }
  }
  for (const activeClass of ["revenue-debt-legend-row", "revenue-db-dot", "revenue-db-gap"]) {
    const items = buttons.filter((button) => button.className?.split(" ").includes(activeClass))
    assert.ok(items.length > 0, activeClass)
    for (const item of items) {
      item.onClick()
      const last = calls.at(-1)
      if (last) assert.equal(last.screen, expectedScreen(last.patch))
    }
  }
  assert.ok(calls.every((call) => call.screen !== "parking-trips"))
})
test("every popup continues to render and dispatch ordinary URL filters for numeric links", () => {
  // Server rendering portals needs a small DOM stub; inspect popup element trees through an Overlay substitute.
  const ui = load("ui"), original = ui.Overlay
  ui.Overlay = ({ children }) => React.createElement("div", null, children)
  try {
    for (popup = 0; popup < 5; popup++) {
      const { html, calls } = render()
      assert.ok(html.includes("parking-table"), `popup ${popup}`)
      if (popup === 0) {
        for (const col of ["Chuyển khoản (₫)", "Payoo (₫)", "Vpoint (₫)", "Tiền thừa phát sinh (₫)"]) {
          assert.ok(html.includes(col), `popup 0 renders aligned column ${col}`)
        }
      }
      if (popup === 1) {
        assert.ok(html.includes("Theo nguồn thu") && html.includes("Theo công ty"), "merged M1 popup offers both tabs")
        assert.ok(html.includes("Số lượt tính phí"), "popup 1 renders Số lượt tính phí")
      }
      const links = buttons.filter((button) => button.className === "parking-link")
      for (const link of links) link.onClick()
      if (popup === 4) {
        assert.ok(calls.every((call) => !call.patch.month && !call.patch.closeTab), "subscription popup has no dead links to removed non-trip tab")
        continue
      }
      assert.ok(calls.length > 0, `popup ${popup} has lookup links`)
      assert.ok(calls.every((call) => call.screen === expectedScreen(call.patch) && (call.screen === "revenue-close" || call.patch.drill === null)))
      assert.ok(calls.every((call) => !["gross", "net", "vat"].includes(call.patch.amount)), "PRD keeps price and VAT cells read-only in detail popups")
    }
  } finally { ui.Overlay = original; popup = null }
})

test("daily trend renders every day label and average reference line without trip drill-down buttons", () => {
  popup = null
  const { html, calls } = render()
  assert.ok(html.includes("revenue-avg-line"), "daily chart renders period daily average dashed line")
  assert.equal(buttons.filter((button) => button.className?.includes("revenue-daily-day")).length, 0)
  for (const day of model.daysFor(filter.start, filter.end)) {
    const label = day.slice(8) + "/" + day.slice(5, 7)
    assert.ok(html.includes(label), day)
  }
  assert.equal(calls.length, 0)
})

test("discount donut groups voucher codes by source, bounds long lists to Top 4 + Other, and renders non-drilling breakdown", () => {
  const { discountChartGroups, topDiscountGroups } = load("revenue-charts")
  const sample = model.scopeRows(ledger, filter, parking.demoAccess)[0]
  const row = (id, discounts) => ({ ...sample, id, source: "VL", voucher: undefined, price: 1000000, discounts, payments: [],
    ...model.moneyLayers({ price: 1000000, discounts, payments: [] }, 10) })
  const fixture = [row("TWO-CODES", [{ code: "GROUP-A1", amount: 20000 }, { code: "GROUP-A2", amount: 30000 }]),
    row("SAME-NAME-OTHER-SOURCE", [{ code: "GROUP-B", amount: 40000 }]),
    ...Array.from({ length: 8 }, (_, i) => row(`POLICY-${i}`, [{ code: `UNKNOWN-${i}`, amount: 1000 * (i + 1) }]))]
  const application = (code, sourceId) => ({ code, sourceId, purpose: "VCR_DISCOUNT", sourceName: "Cùng tên chương trình", recipient: { name: "Gian hàng A" } })
  const input = { ...state, voucherWorkspace: { ...state.voucherWorkspace, applications: [application("GROUP-A1", "A"), application("GROUP-A2", "A"), application("GROUP-B", "B")] } }
  const groups = discountChartGroups(fixture, input)
  assert.equal(groups.length, 10, "different source identities are never merged by display name")
  const combined = groups.find((group) => group.key === "voucher/A")
  assert.equal(combined.value, 50000)
  assert.equal(combined.count, 1, "a trip with two voucher codes counts once")
  assert.deepEqual([...combined.codes].sort(), ["GROUP-A1", "GROUP-A2"])
  const visible = topDiscountGroups(groups)
  assert.equal(visible.length, 5)
  const expectedTotal = model.totals(fixture, true).reduction
  assert.equal(visible.reduce((sum, item) => sum + item.value, 0), expectedTotal)
  assert.deepEqual(visible.flatMap((item) => item.codes).sort(), groups.flatMap((item) => item.codes).sort())
  popup = null
  const { html } = render({ ledger: fixture, state: input })
  assert.equal(buttons.filter((button) => button.className === "revenue-donut-row").length, 0)
  assert.equal(buttons.filter((button) => button.className === "revenue-donut-total").length, 0)
  assert.equal(chartKeys.length, 0)
  for (const group of visible) assert.ok(html.includes(group.label), group.label)
  buttons = []
  const changes = []
  const other = visible.at(-1).codes.join("|")
  const filterHtml = renderToStaticMarkup(React.createElement(Filters, { screen: "revenue-lookup", filter, cutoff: filter.end,
    access: parking.demoAccess, params: paramsFor({ ...filter, policy: other, amount: "reduction" }), state: input, ledger: fixture,
    update(value) { changes.push(value) } }))
  assert.ok(filterHtml.includes(`${visible.at(-1).codes.length} mã chính sách / voucher`))
  const chip = buttons.find((button) => button.title === visible.at(-1).codes.join(", "))
  assert.ok(chip, "the compact chip retains all code identities in its tooltip")
  chip.onClick()
  assert.equal(changes[0].policy, null)
  assert.equal(changes[0].amount, "reduction")
})

test("empty financial charts remain explicit and do not create actionable amounts", () => {
  const { html } = render({ ledger: [], filter: { ...filter, end: filter.start } })
  assert.ok(html.includes("Chưa phát sinh miễn / giảm"))
  assert.equal(buttons.filter((button) => button.className === "revenue-donut-total").length, 0)
  assert.equal(chartKeys.length, 0)
})
test("legacy drill links expose their actual site, vehicle override, day, and method as editable filters", () => {
  const params = paramsFor({ ...filter, drill: JSON.stringify({ label: "QR", site: "A:0", vehicle: "*", day: "2026-11-15", amount: "QR (₫)" }) })
  const result = lookup.selectRevenueLookup(ledger, state, filter, parking.demoAccess, filter.end, params)
  assert.equal(result.scope.site, "A:0")
  assert.equal(result.scope.vehicle, "")
  assert.equal(result.scope.start, "2026-11-15")
  assert.equal(result.scope.end, "2026-11-15")
  assert.equal(result.values.get("amount"), "QR (₫)")
})
test("policy-specific reductions, debt allocations, and subscription VAT reconcile independently", () => {
  const selected = model.scopeRows(ledger, filter, parking.demoAccess)
  const discounted = select({ ...filter, policy: "CS-01", amount: "reduction" })
  assert.equal(discounted.list.reduce((n, row) => n + discounted.valueFor(row), 0), selected.reduce((n, row) => n + row.discounts.filter((d) => d.code === "CS-01").reduce((sum, d) => sum + d.amount, 0), 0))
  const claim = selected.find((row) => row.debt > 0)
  const paidState = { ...state, payments: [{ id: "PAY", unit: claim.voucher.unit, amount: 100000, day: filter.end, document: "CT", month: "", note: "", actor: "BQL", at: claim.at }] }
  const result = lookup.selectRevenueLookup(ledger, paidState, filter, parking.demoAccess, filter.end, paramsFor({ ...filter, amount: "debtRemaining" }))
  assert.equal(result.list.reduce((n, row) => n + result.valueFor(row), 0), tables.balances(ledger, selected, paidState, filter.end).reduce((n, row) => n + row.remaining, 0))
  const subs = select({ ...filter, month: "2026-11", group: "Cư dân", amount: "vat" })
  assert.equal(subs.subscriptions.reduce((n, row) => n + subs.subscriptionValue(row), 0), tables.subscriptionRow("", subs.subscriptions)["VAT (₫)"])
})
test("lookup filters respect scope permissions, can be removed, and share card-management date controls", () => {
  const access = { ...parking.demoAccess, estate: "A" }
  const result = lookup.selectRevenueLookup(ledger, state, filter, access, filter.end, paramsFor({ amount: "lost" }))
  assert.ok(result.list.length > 0)
  assert.ok(result.list.every((row) => row.estate === "A"))
  const html = renderToStaticMarkup(React.createElement(Filters, { screen: "revenue-lookup", filter, cutoff: filter.end,
    access: parking.demoAccess, params: paramsFor({ ...filter, amount: "lost", reason: "Thu thiếu" }), state, ledger, update() {}, defaultOpen: true }))
  for (const label of ["Tất cả công ty PnL", "Tất cả bãi xe", "Phương tiện", "Chọn nhiều", "Áp dụng", "date-range", "Tháng này", "Tháng trước", "7 ngày trước", "Số liệu từ báo cáo: Thất thu", "Lý do thất thu: Thu thiếu", "Nguồn thu", "Tình trạng thu tiền"]) assert.ok(html.includes(label), label)
  assert.ok(!html.includes("Chỉ tiêu đối chiếu"))
  assert.ok(!html.includes("30 ngày trước"))
  const cleared = select({ ...filter })
  assert.ok(cleared.list.length > result.list.length)
})
test("payment-status filters separate fully collected, outstanding and free rows while preserving report measures", () => {
  const all = select({}).list
  for (const [status, matches] of [
    ["paid", (row) => row.revenue > 0 && row.paid >= row.revenue],
    ["unpaid", (row) => row.debt + row.lost > 0],
  ]) {
    const result = select({ balance: status })
    assert.ok(result.list.length > 0)
    assert.deepEqual(result.list.map((row) => row.id).sort(), all.filter(matches).map((row) => row.id).sort())
  }
  const result = select({ balance: "unpaid", amount: "lost" })
  assert.ok(result.list.length > 0)
  assert.ok(result.list.every((row) => row.lost > 0))
  assert.equal(result.list.reduce((sum, row) => sum + result.valueFor(row), 0), result.list.reduce((sum, row) => sum + row.lost, 0))
})
test("shift links make the underlying site and date visible, and clearing one chip removes only that condition", () => {
  const patch = lookup.revenueLookupPatch(filter, { label: "Ca 1", shift: "B:0/2026-11-15/Ca 1", day: "2026-11-15", amount: "paid" })
  assert.equal(patch.estate, "B")
  assert.equal(patch.site, "B:0")
  buttons = []
  const changes = []
  renderToStaticMarkup(React.createElement(Filters, { screen: "revenue-lookup", filter, cutoff: filter.end,
    access: parking.demoAccess, params: paramsFor({ ...filter, amount: "lost", reason: "Thu thiếu" }), state, ledger,
    update(value) { changes.push(value) } }))
  const chip = buttons.find((button) => String(button["aria-label"] || "").includes("Lý do thất thu"))
  assert.ok(chip)
  chip.onClick()
  assert.equal(changes[0].reason, null)
  assert.equal(changes[0].amount, "lost")
  assert.equal(changes[0].page, null)
})
test("paper imports filter by import time and vehicle; card receipts filter by site and vehicle", () => {
  const { RevenuePaper, RevenueReceipts } = load("RevenueInputs")
  const { seedOperations } = load("operations-model")
  const common = { ledger, parking: settings, trips: [], access: parking.demoAccess,
    filter: { ...filter, estate: "A", site: "A:0" }, cutoff: filter.end, actor: "Admin", params: new URLSearchParams(),
    update() {}, navigate() {}, exportFile() {}, save() {}, notify() {}, operations: seedOperations() }
  const at = parking.dayStart("2026-11-17") + 600
  const row = { site: "A:0", day: "2026-09-15", shift: "Ca 1", vehicle: "Ô tô", from: 1, to: 10, amount: 100000, method: "Tiền mặt" }
  const input = { ...state, papers: [{ id: "IMPORT-CAR", at, actor: "BPAN", rows: [row] },
    { id: "IMPORT-MOTOR", at, actor: "BPAN", rows: [{ ...row, vehicle: "Xe máy" }] }] }
  const paper = renderToStaticMarkup(React.createElement(RevenuePaper, { ...common, state: input }))
  assert.ok(paper.includes("IMPORT-CAR"), "late imports appear according to import time")
  assert.ok(!paper.includes("IMPORT-MOTOR"))
  const receipt = { id: "RECEIPT-CAR", at, site: "A:0", vehicle: "Ô tô", customer: "Khách A", plate: "30A-123.45", card: "THE", previous: "", kind: "Cấp lần đầu", reason: "", amount: 50000, method: "Tiền mặt", note: "" }
  const receipts = renderToStaticMarkup(React.createElement(RevenueReceipts, { ...common, state: { ...state, receipts: [receipt,
    { ...receipt, id: "RECEIPT-OTHER-SITE", site: "A:1" }, { ...receipt, id: "RECEIPT-MOTOR", vehicle: "Xe máy" }] } }))
  assert.ok(receipts.includes("RECEIPT-CAR"))
  assert.ok(!receipts.includes("RECEIPT-OTHER-SITE"))
  assert.ok(!receipts.includes("RECEIPT-MOTOR"))
})

test("RevenueFilters on revenue-report renders Vùng filter, active chip, clear/remove actions, and cascades Bãi xe", () => {
  buttons = []
  const updates = []
  const multi = load("RevenueMultiFilter")
  const originalMulti = multi.default
  const renderedMulti = []
  multi.default = (props) => {
    renderedMulti.push(props)
    return React.createElement(originalMulti, props)
  }
  let emptyRegionHtml = ""
  let html = ""
  try {
    emptyRegionHtml = renderToStaticMarkup(React.createElement(Filters, {
      screen: "revenue-report",
      filter: { ...filter, region: "" },
      cutoff: filter.end,
      access: parking.demoAccess,
      params: paramsFor({ ...filter }),
      state,
      ledger,
      update() {},
      defaultOpen: true,
    }))
    renderedMulti.length = 0
    buttons = []
    html = renderToStaticMarkup(React.createElement(Filters, {
      screen: "revenue-report",
      filter: { ...filter, region: "KEY-VMM-VCC", site: "B:1" },
      cutoff: filter.end,
      access: parking.demoAccess,
      params: paramsFor({ ...filter, region: "KEY-VMM-VCC", site: "B:1" }),
      state,
      ledger,
      update(patch) { updates.push(patch) },
      defaultOpen: true,
    }))
  } finally {
    multi.default = originalMulti
  }
  assert.ok(emptyRegionHtml.includes("Tất cả"), "renders Tất cả placeholder when unselected")
  assert.ok(html.includes("Vùng VMM/VCC trọng điểm"), "renders region options and chip value")
  assert.ok(html.includes("Vùng:"), "renders Vùng active filter chip")
  const estateField = renderedMulti.find((item) => item.label === "Công ty")
  const regionField = renderedMulti.find((item) => item.label === "Vùng")
  const siteField = renderedMulti.find((item) => item.label === "Bãi xe")
  assert.ok(estateField, "Công ty RevenueMultiFilter rendered")
  assert.ok(regionField, "Vùng RevenueMultiFilter rendered")
  assert.ok(siteField, "Bãi xe RevenueMultiFilter rendered")
  assert.deepEqual(siteField.options.map((o) => o.value), ["B:1"], "Bãi xe options narrow to sites in selected Vùng")

  // Locked single-company scope hides removable Công ty chip and shows locked badge
  const lockedHtml = renderToStaticMarkup(React.createElement(Filters, {
    screen: "revenue-report",
    filter: { ...filter, estate: "A", region: "V1", site: "" },
    cutoff: filter.end,
    access: { role: "manager", estate: "A" },
    params: paramsFor({ ...filter, estate: "A", region: "V1" }),
    state,
    ledger,
    update() {},
    defaultOpen: true,
  }))
  assert.ok(!lockedHtml.includes("Công ty:"), "Locked company does not render removable Công ty chip")
  assert.ok(lockedHtml.includes("revenue-summary-locked-badge") && lockedHtml.includes("Vinhomes"), "Locked company renders read-only badge")

  const removeRegionBtn = buttons.find((btn) => String(btn["aria-label"] || "").startsWith("Bỏ lọc Vùng:"))
  assert.ok(removeRegionBtn, "Vùng chip remove button exists")
  removeRegionBtn.onClick()
  assert.equal(updates[0].region, null)
  assert.equal(updates[0].shift, null)

  const clearAllBtn = buttons.find((btn) => btn.className?.includes("vp-active-clear-all"))
  assert.ok(clearAllBtn)
  clearAllBtn.onClick()
  assert.equal(updates[1].region, null, "Xóa tất cả clears region")
  assert.equal(updates[1].site, null)

  // Selecting a Vùng with parkingLots narrows Bãi xe options accordingly
  renderedMulti.length = 0
  multi.default = (props) => {
    renderedMulti.push(props)
    return React.createElement(originalMulti, props)
  }
  try {
    renderToStaticMarkup(React.createElement(Filters, {
      screen: "revenue-report",
      filter: { ...filter, region: "V1", site: "" },
      cutoff: filter.end,
      access: parking.demoAccess,
      params: paramsFor({ ...filter, region: "V1" }),
      state,
      ledger,
      parkingLots: [
        { id: "A:0", regionCode: "V1" },
        { id: "B:1", regionCode: "KEY-VMM-VCC" },
      ],
      update() {},
      defaultOpen: true,
    }))
    const customSiteField = renderedMulti.find((item) => item.label === "Bãi xe")
    assert.deepEqual(customSiteField.options.map((o) => o.value), ["A:0"])
  } finally {
    multi.default = originalMulti
  }
})

test("RevenueDashboard filters KPIs, subscriptions, exports, popups, and debt drill-downs by region and parkingLots", () => {
  popup = null
  const { withRevenueDemo } = load("revenue-demo")
  const demoState = withRevenueDemo(model.initialRevenueState(), parking.dayStart("2026-11-19") + 600, settings)
  const demoLedger = model.buildLedger(seedTrips("2026-11-19"), settings, demoState)
  const regionFilter = { ...filter, vehicle: "", region: "KEY-VMM-VCC" }
  const exported = []
  const { html, calls } = render({
    ledger: demoLedger,
    state: demoState,
    filter: regionFilter,
    exportAction: (action) => action,
    exportFile(name, make) { exported.push({ name, sheets: make() }) },
  })
  const expectedSelected = model.scopeRows(demoLedger, regionFilter, parking.demoAccess)
  assert.ok(expectedSelected.length > 0 && expectedSelected.every((row) => row.site === "B:1"), "KEY-VMM-VCC selects only B:1")
  const expectedTotals = model.totals(expectedSelected)
  const expectedDebt = tables.balances(demoLedger, expectedSelected, demoState, regionFilter.end).reduce((n, row) => n + row.remaining, 0)
  const expectedSubs = tables.subscriptionRow("", model.subscriptionRevenue("2026-11", regionFilter, parking.demoAccess))["Doanh thu (₫)"]
  const kpiExpected = [expectedTotals.revenue, expectedTotals.paid, expectedDebt, expectedTotals.lost, model.totals(expectedSelected, true).reduction, expectedSubs]
  for (const amount of kpiExpected) {
    assert.ok(html.includes(fmt(amount)), `region KPI includes ${fmt(amount)}`)
  }
  const kpis = buttons.filter((button) => button.className?.includes("summary-card"))
  assert.equal(kpis.length, 2, "only voucher-debt and subscription KPIs are clickable")

  kpis[0].onClick()
  const debtCall = calls.at(-1)
  assert.equal(debtCall.screen, "revenue-debt")
  assert.equal(debtCall.patch.region, "KEY-VMM-VCC", "revenue-debt drill preserves region")
  const debtResult = lookup.selectRevenueLookup(demoLedger, demoState, regionFilter, parking.demoAccess, regionFilter.end, paramsFor(debtCall.patch))
  assert.equal(debtResult.list.reduce((n, row) => n + debtResult.valueFor(row), 0), expectedDebt)

  const beforeSub = calls.length
  kpis[1].onClick()
  assert.equal(calls.length, beforeSub)

  // Export includes Vùng metadata
  const exportBtn = buttons.find((btn) => renderToStaticMarkup(React.createElement("span", null, btn.children)).includes("Xuất báo cáo"))
  assert.ok(exportBtn)
  exportBtn.onClick()
  assert.equal(exported[0].sheets["Thông tin"][0]["Vùng"], "Vùng VMM/VCC trọng điểm")

  // Popup 1 includes Vùng in subtitle without parking-trips links; Popup 3 links to revenue-debt preserving Vùng
  const ui = load("ui"), originalOverlay = ui.Overlay
  let overlaySubtitle = ""
  ui.Overlay = ({ subtitle, children }) => {
    overlaySubtitle = subtitle
    return React.createElement("div", null, children)
  }
  try {
    popup = 1
    const popup1Render = render({ ledger: demoLedger, state: demoState, filter: regionFilter })
    assert.ok(overlaySubtitle.includes("Vùng VMM/VCC trọng điểm"), "popup subtitle displays selected Vùng")
    for (const link of buttons.filter((btn) => btn.className === "parking-link")) link.onClick()
    assert.ok(popup1Render.calls.every((call) => call.screen !== "parking-trips"), "popup 1 has zero parking-trips links")

    popup = 3
    const popup3Render = render({ ledger: demoLedger, state: demoState, filter: regionFilter })
    assert.ok(overlaySubtitle.includes("Vùng VMM/VCC trọng điểm"))
    const debtLink = buttons.find((btn) => btn.className === "parking-link")
    if (debtLink) {
      debtLink.onClick()
      assert.equal(popup3Render.calls.at(-1).screen, "revenue-debt")
      assert.equal(popup3Render.calls.at(-1).patch.region, "KEY-VMM-VCC")
    }
  } finally {
    ui.Overlay = originalOverlay
    popup = null
  }

  // Custom parkingLots region reassignment overrides demo defaults
  const customLots = [{ id: "A:0", regionCode: "V1" }, { id: "B:1", regionCode: "" }]
  const customSelected = model.scopeRows(demoLedger, { ...filter, vehicle: "", region: "V1" }, parking.demoAccess, true, customLots)
  assert.ok(customSelected.length > 0 && customSelected.every((row) => row.site === "A:0"))
  const emptyRegionResult = lookup.selectRevenueLookup(demoLedger, demoState, { ...filter, vehicle: "", region: "V1" }, parking.demoAccess, filter.end, paramsFor({ region: "V1" }))
  assert.equal(emptyRegionResult.list.length, 0, "default demo lots have no V1 site")
})
