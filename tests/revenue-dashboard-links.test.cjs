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
test("all seven KPIs render exact amounts without Đã thu, revenue-debt, or trip drill-downs while keeping in-page subscription navigation", () => {
  popup = null
  const { html, calls } = render()
  assert.ok(!html.includes("Tra cứu lượt xe"))
  assert.ok(!html.includes("Thất thu"))
  assert.ok(!html.includes("Còn nợ voucher"))
  assert.ok(!html.includes("Công nợ voucher"))
  assert.ok(!html.includes("Đã thu (₫)"), "removes Đã thu KPI card from revenue dashboard")
  assert.ok(html.includes("Phí cấp phát thẻ (₫)") && html.includes("Đặt chỗ trước (₫)"), "renders Phí cấp phát thẻ and Đặt chỗ trước KPI cards")
  const kpis = buttons.filter((button) => button.className?.includes("summary-card"))
  assert.equal(kpis.length, 1, "only Doanh thu thuê bao KPI opens in-page detail popup; Voucher and Vé âm are display-only")
  const selected = model.scopeRows(ledger, filter, parking.demoAccess)
  const totals = model.totals(selected)
  const mtRev = model.totals(selected.filter((row) => row.source === "MT")).revenue
  const dcRev = model.totals(selected.filter((row) => row.source === "DC")).revenue
  const vb = tables.voucherBreakdown(selected)
  const expected = [totals.revenue, mtRev, dcRev, vb.voucher, vb.negativeVoucher,
    model.totals(selected, true).reduction, tables.subscriptionRow("", model.subscriptionRevenue("2026-11", filter, parking.demoAccess))["Doanh thu (₫)"]]
  for (const amount of expected) {
    assert.ok(html.includes(fmt(amount)), `KPI HTML includes ${fmt(amount)}`)
  }
  assert.ok(!html.includes("NaN"), "KPIs never render NaN")
  assert.ok(html.includes("revenue-kpi-delta") && html.includes("vs kỳ trước"), "KPI cards display prior-period delta comparison")
  // Only clickable KPI is Doanh thu thuê bao -> opens in-page popup 4 without navigating
  const before = calls.length
  kpis[0].onClick()
  assert.equal(calls.length, before, "Subscription KPI opens in-page detail popup instead of navigating")
  assert.equal(expected[6], tables.subscriptionRow("", model.subscriptionRevenue("2026-11", filter, parking.demoAccess))["Doanh thu (₫)"])
  assert.ok(calls.every((call) => call.screen !== "parking-trips" && call.screen !== "revenue-debt"))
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
  assert.equal(buttons.filter((button) => button.className === "revenue-mix-name").length, model.methods.length + 2, "mix trend focus toggles include methods + Voucher + Vé âm")
  const all = model.scopeRows(fixture, filter, parking.demoAccess, false)
  const periodTotals = model.totals(all)
  const periodVoucher = tables.voucherBreakdown(all)
  for (const method of [...model.methods, "Voucher", "VeAm"]) {
    const displayLabel = method === "Voucher" ? "Voucher" : method === "VeAm" ? "Vé âm" : model.methodDisplayName(method)
    const expected = method === "Voucher" ? periodVoucher.voucher : method === "VeAm" ? periodVoucher.negativeVoucher : periodTotals.moneyByMethod[model.methods.indexOf(method)]
    assert.ok(html.includes(displayLabel), displayLabel)
    assert.ok(html.includes(fmt(expected)), `${displayLabel}: ${fmt(expected)}`)
  }
  assert.equal(calls.length, 0)
})
test("chart labels, area/line daily trend, payment mix, unit ranking, vehicle/service ARPU, and subscription dumbbell render cleanly without parking-trips links", () => {
  popup = null
  const { html, calls } = render()
  assert.equal(buttons.filter((button) => button.className?.includes("parking-chart-footer")).length, 5)
  assert.ok(!html.includes("Thất thu") && !html.includes("Còn nợ voucher"), "removes Thất thu and Còn nợ voucher from dashboard")
  assert.ok(!html.includes("Vé giấy (SOS App)") && !html.includes("Cấp thẻ thuê bao") && !html.includes("SOS App (khi mất điện)") && !html.includes("Chưa có dữ liệu · dự kiến 03/2027"), "excludes VG, CT, and APP sources from dashboard")
  assert.ok(html.includes("Voucher") && html.includes("Vé âm"), "dashboard renders Voucher and Vé âm labels")
  assert.ok(html.includes("revenue-area-svg") && html.includes("revenue-mix-panel"), "daily chart renders Area/Line SVG + Payment Mix panel")
  assert.ok(!html.includes("So sánh kỳ trước") && !html.includes("revenue-compare-line"), "daily chart omits prior-period comparison toggle and dashed line")
  assert.ok(html.includes("Tiền thu theo ngày và hình thức thanh toán"), "Chart 01 uses Hình thức thanh toán terminology")
  assert.ok(html.includes("Cơ cấu theo hình thức thanh toán"), "payment mix header uses Hình thức thanh toán terminology")
  assert.ok(html.includes("Không tiền mặt (Chuyển khoản, Payoo, Vpoint)"), "payment mix footer summarizes cashless share with aligned method labels")
  assert.ok(html.includes("Doanh thu theo bãi xe") && !html.includes("Doanh thu theo đơn vị") && html.includes("revenue-unit-panel") && !html.includes("Theo nguồn thu"), "Chart 02 renders parking-lot ranking directly")
  assert.ok(html.includes("Hầm B1 – S1") && !html.includes("BÃI XE DOANH THU CAO NHẤT") && !html.includes("3 công ty"), "Chart 02 compares parking lots instead of companies")
  assert.ok(html.includes("Thanh toán trực tiếp") && !html.includes("· đã thu "), "Chart 02 uses Thanh toán trực tiếp without parking đã thu % split")
  assert.ok(html.includes("lượt tính phí") && html.includes("Tiền thừa phát sinh"), "uses lượt tính phí and Tiền thừa phát sinh terminology")
  assert.ok(!html.includes("Theo công ty PnL") && !html.includes("Thu thừa") && !html.includes("6 nguồn nghiệp vụ"), "removes legacy PnL / Thu thừa / hardcoded 6 nguồn labels")
  assert.ok(html.includes("Doanh thu theo loại xe &amp; gói dịch vụ") && html.includes("Theo loại xe") && html.includes("Theo gói dịch vụ"), "Chart 03 renders Vehicle/Service chart with mode toggle")
  assert.ok(html.includes("revenue-service-panel") && html.includes("Phí bình quân chung") && html.includes("₫/lượt"), "Chart 03 renders ARPU summary")
  assert.ok(html.includes("revenue-combo-svg") && html.includes("revenue-combo-bar") && html.includes("revenue-combo-dot") && html.includes("Phí TB/lượt"), "Chart 03 renders Combo grouped vertical bars + ARPU line")
  assert.ok(html.includes("revenue-axis-label") && !html.includes("revenue-area-axis"), "Combo chart uses existing revenue-axis-label SVG typography")
  assert.ok(!html.includes("Cơ cấu Voucher &amp; Vé âm") && !html.includes("revenue-debt-donut-block") && !html.includes("Voucher &amp; Vé âm theo loại đơn vị") && !html.includes("ĐƠN VỊ CÒN NỢ NHIỀU NHẤT"), "removes Cơ cấu Voucher & Vé âm chart and debt donut breakdown")
  assert.ok(html.includes("revenue-dumbbell") && html.includes("revenue-db-dot"), "subscription chart renders B2 Dumbbell dot-range chart")
  assert.ok(html.includes("Tính phí TGX → SAP") && html.includes("tính phí trên phần mềm TGX Parking và đồng bộ lên SAP sau đó"), "subscription chart clarifies TGX-to-SAP integration flow")
  assert.equal(html.includes("SAP → TGX"), false, "subscription chart no longer shows SAP → TGX direction")

  for (const removedBtnClass of ["revenue-daily-day", "revenue-bar-name", "revenue-bar-value", "revenue-top-site-name", "revenue-donut-row"]) {
    const items = buttons.filter((button) => button.className?.split(" ").includes(removedBtnClass))
    if (["revenue-bar-name", "revenue-bar-value"].includes(removedBtnClass)) {
      // Only subscription dumbbell (Chart 4) keeps clickable row names/values
      assert.ok(items.every((btn) => String(btn.className).includes("revenue-dumbbell-")), `${removedBtnClass} only kept on subscription dumbbell`)
    } else {
      assert.equal(items.length, 0, `${removedBtnClass} drill buttons removed`)
    }
  }
  for (const activeClass of ["revenue-db-dot", "revenue-db-gap"]) {
    const items = buttons.filter((button) => button.className?.split(" ").includes(activeClass))
    assert.ok(items.length > 0, activeClass)
    for (const item of items) {
      item.onClick()
      const last = calls.at(-1)
      if (last) assert.equal(last.screen, expectedScreen(last.patch))
    }
  }
  assert.ok(calls.every((call) => call.screen !== "parking-trips" && call.screen !== "revenue-debt"))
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
        assert.ok(!html.includes("Thất thu (₫)"), "popup 0 omits Thất thu")
        for (const col of ["Chuyển khoản (₫)", "Payoo (₫)", "Vpoint (₫)", "Voucher (₫)", "Vé âm (trừ phí) (₫)", "Tiền thừa phát sinh (₫)"]) {
          assert.ok(html.includes(col), `popup 0 renders aligned column ${col}`)
        }
      }
      if (popup === 1) {
        assert.ok(!html.includes("Theo nguồn thu"), "popup 1 omits redundant Theo nguồn thu tab")
        assert.ok(html.includes("Số lượt tính phí"), "popup 1 renders Số lượt tính phí")
        assert.ok(!html.includes("Đã thu (₫)") && !html.includes("Thất thu (₫)") && !html.includes("Còn phải thu (₫)"), "popup 1 omits Đã thu, Thất thu, and Còn phải thu")
        for (const col of ["Voucher (₫)", "Vé âm (trừ phí) (₫)", "Vé âm (mệnh giá) (₫)"]) {
          assert.ok(html.includes(col), `popup 1 renders aligned column ${col}`)
        }
      }
      if (popup === 2) {
        assert.ok(html.includes("Theo loại xe") && html.includes("Theo gói dịch vụ"), "popup 2 offers vehicle and service tabs")
        for (const col of ["Loại xe / Gói dịch vụ", "Tỷ trọng lượt", "Tỷ trọng doanh thu", "Phí bình quân / lượt (₫)", "Kỳ trước (₫)", "So với kỳ trước"]) {
          assert.ok(html.includes(col), `popup 2 renders column ${col}`)
        }
      }
      if (popup === 4) {
        assert.ok(html.includes("Nhóm thuê bao") || html.includes("Chưa có dữ liệu doanh thu thuê bao của tháng"), "popup 4 renders subscription detail")
        assert.ok(!html.includes("Tách theo công ty"), "popup 4 omits Tách theo công ty toggle")
        assert.ok(html.includes("tính phí trên phần mềm TGX Parking và đồng bộ lên SAP sau đó"), "popup 4 clarifies TGX-to-SAP integration flow")
        assert.equal(html.includes("không phải dữ liệu hiện có của TGX Parking"), false)
      }
      const links = buttons.filter((button) => button.className === "parking-link")
      for (const link of links) link.onClick()
      assert.equal(calls.length, 0, `popup ${popup} keeps rows read-only or collapsible without navigation links`)
      assert.ok(calls.every((call) => !call.patch.month && !call.patch.closeTab && call.screen !== "parking-trips" && call.screen !== "revenue-debt"))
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

test("RevenueFilters on revenue-report renders Công ty and Bãi xe without Vùng, supports chip clear/remove, and cascades Bãi xe", () => {
  buttons = []
  const updates = []
  const multi = load("RevenueMultiFilter")
  const originalMulti = multi.default
  const renderedMulti = []
  multi.default = (props) => {
    renderedMulti.push(props)
    return React.createElement(originalMulti, props)
  }
  let emptyHtml = ""
  let html = ""
  try {
    emptyHtml = renderToStaticMarkup(React.createElement(Filters, {
      screen: "revenue-report",
      filter: { ...filter },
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
      filter: { ...filter, estate: "B", site: "B:1" },
      cutoff: filter.end,
      access: parking.demoAccess,
      params: paramsFor({ ...filter, estate: "B", site: "B:1" }),
      state,
      ledger,
      update(patch) { updates.push(patch) },
      defaultOpen: true,
    }))
  } finally {
    multi.default = originalMulti
  }
  assert.ok(emptyHtml.includes("Tất cả"), "renders Tất cả placeholder when unselected")
  assert.equal(renderedMulti.some((item) => item.label === "Vùng"), false, "Vùng filter must not render")
  assert.ok(html.includes("Công ty:"), "renders Công ty active filter chip")
  assert.ok(html.includes("Bãi xe:"), "renders Bãi xe active filter chip")
  const estateField = renderedMulti.find((item) => item.label === "Công ty")
  const siteField = renderedMulti.find((item) => item.label === "Bãi xe")
  assert.ok(estateField, "Công ty RevenueMultiFilter rendered")
  assert.ok(siteField, "Bãi xe RevenueMultiFilter rendered")
  assert.deepEqual(siteField.options.map((o) => o.value), ["B:0", "B:1", "B:2"], "Bãi xe options narrow to sites in selected Công ty")

  // Locked single-company scope hides removable Công ty chip and shows locked badge
  const lockedHtml = renderToStaticMarkup(React.createElement(Filters, {
    screen: "revenue-report",
    filter: { ...filter, estate: "A", site: "" },
    cutoff: filter.end,
    access: { role: "manager", estate: "A" },
    params: paramsFor({ ...filter, estate: "A" }),
    state,
    ledger,
    update() {},
    defaultOpen: true,
  }))
  assert.ok(!lockedHtml.includes("Công ty:"), "Locked company does not render removable Công ty chip")
  assert.ok(lockedHtml.includes("revenue-summary-locked-badge") && lockedHtml.includes("Vinhomes"), "Locked company renders read-only badge")

  const removeEstateBtn = buttons.find((btn) => String(btn["aria-label"] || "").startsWith("Bỏ lọc Công ty:"))
  assert.ok(removeEstateBtn, "Công ty chip remove button exists")
  removeEstateBtn.onClick()
  assert.equal(updates[0].estate, null)
  assert.equal(updates[0].site, null)
  assert.equal(updates[0].shift, null)

  const clearAllBtn = buttons.find((btn) => btn.className?.includes("vp-active-clear-all"))
  assert.ok(clearAllBtn)
  clearAllBtn.onClick()
  assert.equal(updates[1].estate, null, "Xóa tất cả clears estate")
  assert.equal(updates[1].site, null)
})

test("RevenueDashboard filters KPIs, subscriptions, exports, and popups by company/site without Vùng", () => {
  popup = null
  const { withRevenueDemo } = load("revenue-demo")
  const demoState = withRevenueDemo(model.initialRevenueState(), parking.dayStart("2026-11-19") + 600, settings)
  const demoLedger = model.buildLedger(seedTrips("2026-11-19"), settings, demoState)
  const siteFilter = { ...filter, vehicle: "", site: "B:1" }
  const exported = []
  const { html, calls } = render({
    ledger: demoLedger,
    state: demoState,
    filter: siteFilter,
    exportAction: (action) => action,
    exportFile(name, make) { exported.push({ name, sheets: make() }) },
  })
  const rawSelected = model.scopeRows(demoLedger, siteFilter, parking.demoAccess)
  assert.ok(rawSelected.some((row) => row.source === "VG") && rawSelected.some((row) => row.source === "CT"), "demo dataset contains VG and CT rows before dashboard exclusion")
  const expectedSelected = rawSelected.filter((row) => !["VG", "CT", "APP"].includes(row.source))
  assert.ok(expectedSelected.length > 0 && expectedSelected.every((row) => row.site === "B:1"), "site filter selects only B:1")
  const expectedTotals = model.totals(expectedSelected)
  const expectedMt = model.totals(expectedSelected.filter((row) => row.source === "MT")).revenue
  const expectedDc = model.totals(expectedSelected.filter((row) => row.source === "DC")).revenue
  assert.ok(expectedMt > 0 && expectedDc > 0, "B:1 demo dataset includes MT and DC revenue")
  const expectedVoucher = tables.voucherBreakdown(expectedSelected)
  const expectedSubs = tables.subscriptionRow("", model.subscriptionRevenue("2026-11", siteFilter, parking.demoAccess))["Doanh thu (₫)"]
  const kpiExpected = [expectedTotals.revenue, expectedMt, expectedDc, expectedVoucher.voucher, expectedVoucher.negativeVoucher, model.totals(expectedSelected, true).reduction, expectedSubs]
  assert.ok(!html.includes("Đã thu (₫)"), "dashboard omits Đã thu KPI")
  for (const amount of kpiExpected) {
    assert.ok(html.includes(fmt(amount)), `KPI includes ${fmt(amount)}`)
  }
  const kpis = buttons.filter((button) => button.className?.includes("summary-card"))
  assert.equal(kpis.length, 1, "only Doanh thu thuê bao KPI is clickable")

  const beforeSub = calls.length
  kpis[0].onClick()
  assert.equal(calls.length, beforeSub)

  // Export omits Vùng metadata and includes 4-Voucher without 5-ThatThu
  const exportBtn = buttons.find((btn) => renderToStaticMarkup(React.createElement("span", null, btn.children)).includes("Xuất báo cáo"))
  assert.ok(exportBtn)
  exportBtn.onClick()
  assert.equal(exported[0].sheets["Thông tin"][0]["Vùng"], undefined)
  assert.ok(exported[0].sheets["1-TongHop"].every((row) => !/Vé giấy|Cấp thẻ thuê bao|SOS App \(khi mất điện\)/.test(String(row["Đơn vị / nguồn thu"] || ""))), "export 1-TongHop omits VG, CT, and APP")
  assert.ok(Array.isArray(exported[0].sheets["4-Voucher"]), "export includes 4-Voucher sheet")
  const voucherTotalRow = exported[0].sheets["4-Voucher"][0]
  assert.equal(voucherTotalRow["Voucher (₫)"], expectedVoucher.voucher)
  assert.equal(voucherTotalRow["Vé âm (trừ phí) (₫)"], expectedVoucher.negativeVoucher)
  assert.equal(voucherTotalRow["Loại đơn vị"], undefined)
  assert.equal(voucherTotalRow["Còn nợ (₫)"], undefined)
  assert.ok(Array.isArray(exported[0].sheets["5-LoaiXeDichVu"]), "export includes 5-LoaiXeDichVu sheet")
  const svcTotalRow = exported[0].sheets["5-LoaiXeDichVu"][0]
  assert.equal(svcTotalRow["Doanh thu (₫)"], expectedTotals.revenue - expectedMt - expectedDc)
  assert.ok(svcTotalRow["Phí bình quân / lượt (₫)"] > 0, "service export calculates ARPU")
  assert.equal(exported[0].sheets["5-ThatThu"], undefined, "export omits 5-ThatThu sheet")

  const ui = load("ui"), originalOverlay = ui.Overlay
  let overlaySubtitle = ""
  ui.Overlay = ({ subtitle, children }) => {
    overlaySubtitle = subtitle
    return React.createElement("div", null, children)
  }
  try {
    popup = 1
    const popup1Render = render({ ledger: demoLedger, state: demoState, filter: siteFilter })
    assert.equal(overlaySubtitle.includes("Vùng"), false)
    for (const link of buttons.filter((btn) => btn.className === "parking-link")) link.onClick()
    assert.ok(popup1Render.calls.every((call) => call.screen !== "parking-trips"), "popup 1 has zero parking-trips links")

    popup = 2
    const popup2Render = render({ ledger: demoLedger, state: demoState, filter: siteFilter })
    assert.ok(popup2Render.html.includes("Phí bình quân / lượt (₫)"))
    for (const link of buttons.filter((btn) => btn.className === "parking-link")) link.onClick()
    assert.equal(popup2Render.calls.length, 0, "popup 2 has zero navigation calls")

    popup = 4
    const popup4Render = render({ ledger: demoLedger, state: demoState, filter: siteFilter })
    for (const link of buttons.filter((btn) => btn.className === "parking-link")) link.onClick()
    assert.equal(popup4Render.calls.length, 0, "subscription popup 4 has zero navigation calls")
  } finally {
    ui.Overlay = originalOverlay
    popup = null
  }
})

test("previousPeriodRange, periodDelta, and serviceBreakdownRow compute consistent calendar/rolling comparisons and ARPU", () => {
  assert.equal(tables.previousMonth("2026-01"), "2025-12")
  assert.equal(tables.previousMonth("2026-11"), "2026-10")

  const weekPrev = tables.previousPeriodRange("2026-11-12", "2026-11-18")
  assert.equal(weekPrev.start, "2026-11-05")
  assert.equal(weekPrev.end, "2026-11-11")
  assert.equal(weekPrev.days.length, 7)

  const monthPrev = tables.previousPeriodRange("2026-11-01", "2026-11-30")
  assert.equal(monthPrev.start, "2026-10-01")
  assert.equal(monthPrev.end, "2026-10-31")
  assert.equal(monthPrev.days.length, 31)

  const up = tables.periodDelta(110, 100, "revenue")
  assert.equal(up.label, "+10%")
  assert.equal(up.direction, "up")
  assert.equal(up.tone, "up")

  const downNeutral = tables.periodDelta(80, 100, "neutral")
  assert.equal(downNeutral.label, "-20%")
  assert.equal(downNeutral.direction, "down")
  assert.equal(downNeutral.tone, "neutral")

  assert.equal(tables.periodDelta(50000, 0, "revenue").label, "Mới")
  assert.equal(tables.periodDelta(0, 0, "revenue").label, "0%")

  const rows = model.scopeRows(ledger, filter, parking.demoAccess).filter((r) => r.source !== "FREE" && r.source !== "SUB" && r.source !== "MT" && r.source !== "DC")
  const prevRows = model.scopeRows(ledger, { ...filter, start: weekPrev.start, end: weekPrev.end }, parking.demoAccess).filter((r) => r.source !== "FREE" && r.source !== "SUB" && r.source !== "MT" && r.source !== "DC")
  const totalSummary = model.totals(rows)
  const svcRow = tables.serviceBreakdownRow("Ô tô", rows, prevRows, totalSummary.revenue, totalSummary.count)
  assert.equal(svcRow["Doanh thu (₫)"], totalSummary.revenue)
  assert.equal(svcRow["Phí bình quân / lượt (₫)"], Math.round(totalSummary.revenue / totalSummary.count))
  assert.equal(svcRow["Tỷ trọng doanh thu"], "100%")
})

test("Doanh thu thuê bao on dashboard reads live subscription payments updated via setSubscriptionMonthPayment", () => {
  const { seedOperations } = load("operations-model")
  const { setSubscriptionMonthPayment } = load("subscription-model")
  const { seedSubscriptionFeeRules } = load("revenue-subscription-fees")
  const ops = seedOperations()
  const feeRules = seedSubscriptionFeeRules("2026-12-10")

  const rowsBefore = model.subscriptionRevenue("2026-11", filter, parking.demoAccess, ops, feeRules)
  assert.ok(rowsBefore.length > 0, "live subscription operations produce monthly revenue rows")
  const unpaid = rowsBefore.find((row) => !row.paid && row.gross > 0)
  assert.ok(unpaid, "seeded month includes at least one unpaid subscription")
  const totalBefore = tables.subscriptionRow("Tổng cộng", rowsBefore)

  const updatedOps = setSubscriptionMonthPayment(ops, {
    id: unpaid.id,
    month: "2026-11",
    paid: true,
    amount: unpaid.gross,
    vatRate: unpaid.vatRate,
    method: "Chuyển khoản",
    paidAt: "2026-11-18T10:00:00+07:00",
    reference: "PT-TEST-1101",
    actor: "Admin Local",
  })

  const rowsAfter = model.subscriptionRevenue("2026-11", filter, parking.demoAccess, updatedOps, feeRules)
  const totalAfter = tables.subscriptionRow("Tổng cộng", rowsAfter)
  assert.equal(totalAfter["Doanh thu (₫)"], totalBefore["Doanh thu (₫)"])
  assert.equal(totalAfter["Đã thu (₫)"], totalBefore["Đã thu (₫)"] + unpaid.gross)
  assert.equal(totalAfter["Chưa thu (₫)"], totalBefore["Chưa thu (₫)"] - unpaid.gross)

  popup = null
  const { html } = render({ operations: updatedOps })
  assert.ok(html.includes(fmt(totalAfter["Doanh thu (₫)"])), "Dashboard KPI renders live subscription total from operations")
})
