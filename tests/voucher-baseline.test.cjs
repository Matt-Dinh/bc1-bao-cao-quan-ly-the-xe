const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

const loaded = new Map()
function load(name) {
  if (name.endsWith(".css")) return {}
  const filename = ["ts", "tsx"].map((ext) => path.resolve(__dirname, "../src", `${name}.${ext}`)).find(fs.existsSync)
  if (loaded.has(filename)) return loaded.get(filename).exports
  const compiled = new Module(filename, module)
  loaded.set(filename, compiled)
  compiled.filename = filename
  compiled.require = (id) => (id.startsWith("./") ? load(id.slice(2)) : require(id))
  compiled._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
    }).outputText,
    filename,
  )
  return compiled.exports
}

const model = load("voucher-baseline")
const parking = load("parking-model")
const access = { role: "admin", estate: "" }
const actor = "BQL"
const now = parking.dayStart("2026-11-25") + 600
function seed() {
  return model.initialVoucherBaseline(now)
}
function draft(state, extra = {}) {
  const merchant = state.merchants.find((row) => row.active)
  return {
    ...model.benefitDefaults,
    id: "",
    merchant: merchant.id,
    reference: "BILL-TEST",
    name: "Ưu đãi thử",
    sites: [...merchant.sites],
    paid: now - 5,
    bill: 150000,
    from: now,
    until: now + 1440,
    quota: 3,
    active: true,
    created: now,
    updated: now,
    kind: "DURATION",
    hours: 2,
    minutes: 0,
    ...extra,
  }
}

test("voucher baseline matches production domain enums, defaults, rich 35-day dataset and audits", () => {
  const state = seed()
  assert.deepEqual(Object.keys(model.voucherKinds), ["AMOUNT", "DURATION", "TIME_WINDOW"])
  assert.deepEqual(Object.keys(model.voucherCodeStatusLabels), ["NEW", "APPLIED", "ACTIVE", "USED", "CANCELLED", "EXPIRED"])
  assert.equal(state.merchants.length, 12)
  assert.ok(state.merchants.every((row) => model.CODE_PATTERN.test(row.code)))
  assert.ok(state.merchants.some((row) => !row.active) && state.merchants.some((row) => row.active))
  assert.ok(state.merchants[0].sites.length >= 2, "multi-lot merchant assignment")
  assert.ok(state.merchants.some((row) => row.sites.length >= 3), "3-lot merchant assignment")
  const estateSet = new Set(state.merchants.flatMap((row) => row.sites.map((s) => parking.siteById(s).estate)))
  assert.deepEqual([...estateSet].sort(), ["A", "B", "C"])
  assert.ok(state.templates.every((row) => row.name.length <= 20))
  assert.ok(state.templates.some((row) => !row.active), "includes inactive templates")
  assert.ok(state.sources.every((row) => row.name.length <= 20))
  assert.ok(state.sources.some((row) => row.quota > 24), "includes large bill > 24 codes for Step 3 pagination")
  assert.ok(state.sources.some((row) => row.bill === null), "includes optional null bill amount")
  assert.ok(state.sources.some((row) => parking.dayAt(row.created) <= parking.shiftDay("2026-11-25", -30)), "covers prior month (-30 days)")
  // Verify all 6 code statuses and 3 application statuses exist in default 7-day window.
  const sevenDayHistory = model.selectVoucherHistory(
    state,
    model.readVoucherScope(new URLSearchParams({ vbFrom: "2026-11-19T00:00", vbTo: "2026-11-25T23:59" }), "history", now),
    access,
    now,
  )
  const statusesIn7d = new Set(sevenDayHistory.map((row) => model.deriveCodeStatus(state, row.code, now)))
  for (const status of ["NEW", "APPLIED", "ACTIVE", "USED", "CANCELLED", "EXPIRED"]) {
    assert.ok(statusesIn7d.has(status), `missing code status ${status} in 7-day history`)
  }
  const appStatusesIn7d = new Set(sevenDayHistory.map((row) => row.use?.status).filter(Boolean))
  for (const appStatus of ["APPLIED", "USED", "REJECTED"]) {
    assert.ok(appStatusesIn7d.has(appStatus), `missing application status ${appStatus} in 7-day history`)
  }
  const stats7d = model.voucherStats(state, state.sources, "2026-11-19", "2026-11-25", now)
  assert.ok(stats7d.expired > 0, "7-day report shows non-zero expired unused count")
  const merchantsWithIssued7d = state.merchants.filter(
    (m) => model.voucherStats(state, state.sources.filter((s) => s.merchant === m.id), "2026-11-19", "2026-11-25", now).issued > 0,
  )
  assert.ok(merchantsWithIssued7d.length > 5, "7-day report has > 5 merchants so donut shows Top 5 + Khác")
  assert.ok(Array.isArray(state.audits) && state.audits.some((a) => a.action === "UPDATE") && state.audits.some((a) => a.action === "DEACTIVATE"))
  for (const row of [...state.sources, ...state.merchants]) {
    for (const field of ["purpose", "payer", "negative", "contract", "type"]) assert.ok(!(field in row), field)
  }
  assert.equal(model.benefitDefaults.kind, "AMOUNT")
  assert.equal(model.templateBenefitDefaults.kind, "DURATION")
  assert.ok(model.voucherStorageKey !== load("revenue-model").revenueStorageKey)
})

test("bill validation retains invoice, quota, datetime, benefit and permission rules without guest count", () => {
  const state = seed()
  const saved = model.saveBill(state, draft(state), access, actor, now)
  const bill = saved.sources.at(-1)
  assert.equal(model.sourceCodes(saved, bill.id).length, 3)
  assert.ok(saved.audits.some((entry) => entry.entityType === "VOUCHER_SOURCE" && entry.entityId === bill.id && entry.action === "CREATE"))
  for (const extra of [
    { quota: 0 },
    { quota: 1000 },
    { paid: now + 1 },
    { from: now - 20 },
    { until: now - 1 },
    { name: "X".repeat(21) },
    { sites: [] },
    { kind: "AMOUNT", amount: 0 },
    { minutes: 60 },
  ]) {
    assert.throws(() => model.saveBill(state, draft(state, extra), access, actor, now), JSON.stringify(extra))
  }
  assert.throws(() => model.saveBill(saved, draft(saved), access, actor, now), /đã có hoá đơn/)
  assert.throws(() => model.saveBill(state, draft(state), { ...access, role: "finance" }, actor, now), /quyền/)
  assert.throws(() => model.saveBill(saved, { ...bill, merchant: state.merchants[1].id }, access, actor, now), /gian hàng|mã hoá đơn/)
})

test("changing a bill updates unused codes, preserves applied-code snapshots and refuses excess quota reductions", () => {
  let state = seed()
  state = model.saveBill(state, draft(state), access, actor, now)
  const bill = state.sources.at(-1)
  const [used] = model.sourceCodes(state, bill.id)
  state = { ...state, uses: [...state.uses, { id: "USE", code: used.id, site: used.sites[0], session: "LX", plate: "30A-123.45", at: now, status: "APPLIED" }] }
  assert.equal(model.deriveCodeStatus(state, used, now), "APPLIED")
  const snapshot = JSON.stringify(used)
  const saved = model.saveBill(state, { ...bill, quota: 2, hours: 3 }, access, actor, now)
  assert.equal(JSON.stringify(saved.codes.find((row) => row.id === used.id)), snapshot)
  assert.equal(model.sourceCodes(saved, bill.id).filter((row) => !row.canceled).length, 2)
  assert.ok(model.sourceCodes(saved, bill.id).some((row) => !row.canceled && row.id !== used.id && row.benefit.hours === 3))
  assert.throws(() => model.saveBill(state, { ...bill, kind: "AMOUNT", amount: 20000 }, access, actor, now), /không đổi loại/)
  const exhausted = {
    ...state,
    uses: [
      ...state.uses,
      ...model
        .sourceCodes(state, bill.id)
        .filter((row) => row.id !== used.id)
        .map((row) => ({ id: row.id, code: row.id, site: row.sites[0], session: "X", plate: "P", at: now, status: "USED", discount: 10000 })),
    ],
  }
  assert.throws(() => model.saveBill(exhausted, { ...bill, quota: 1 }, access, actor, now), /Không đủ voucher/)
})

test("canceling codes or deactivating a merchant preserves issued history and enforces FMT-04 merchant code", () => {
  const state = seed()
  const merchant = state.merchants.find((row) => row.active)
  const original = JSON.stringify(state)
  assert.throws(() => model.saveMerchant(state, { ...merchant, id: "", code: "GH 01!" }, access, actor, now), /chỉ gồm chữ không dấu/)
  const code = state.codes.find((row) => model.codeUnused(state, row, now))
  assert.throws(() => model.cancelCode(state, code, "", access, actor, now), /lý do/)
  const canceled = model.cancelCode(state, code, "Khách trả hàng", access, actor, now)
  assert.equal(canceled.codes.length, state.codes.length)
  assert.throws(() => model.cancelCode(canceled, code, "Ghi đè", access, actor, now), /Chỉ hủy/)
  const applied = state.codes.find((row) => model.codeUses(state, row.id).length)
  assert.throws(() => model.cancelCode(state, applied, "Không được", access, actor, now), /Chỉ hủy/)
  const inactive = model.saveMerchant(state, { ...merchant, active: false }, access, actor, now)
  assert.equal(inactive.codes.length, state.codes.length)
  assert.ok(
    inactive.codes
      .filter((row) => row.source && state.sources.find((source) => source.id === row.source)?.merchant === merchant.id && model.codeUnused(state, row, now))
      .every((row) => row.canceled),
  )
  assert.deepEqual(inactive.uses, state.uses)
  // Templates can still be deleted when merchant is inactive (production behavior).
  const tpl = inactive.templates.find((row) => row.merchant === merchant.id)
  const removedTpl = model.removeTemplate(inactive, tpl, access, now, actor)
  assert.equal(removedTpl.templates.length, inactive.templates.length - 1)
  const reactivated = model.saveMerchant(inactive, merchant, access, actor, now + 1)
  assert.deepEqual(reactivated.codes, inactive.codes)
  assert.equal(JSON.stringify(state), original, "actions are immutable")
})

test("merchant templates keep defaults, local-time validity, multi-lot scope and independent lifecycle", () => {
  let state = seed()
  const merchant = state.merchants.find((row) => row.active)
  const template = state.templates.find((row) => row.merchant === merchant.id && row.kind === "AMOUNT")
  state = model.saveTemplate(state, { ...template, isDefault: true }, access, now)
  assert.equal(state.templates.filter((row) => row.merchant === merchant.id && row.isDefault).length, 1)
  assert.throws(() => model.saveTemplate(state, { ...template, active: false }, access, now), /mặc định/)
  const future = { ...template, start: "12:00", duration: 48 }
  const applied = model.applyTemplate(draft(state), future, now)
  assert.equal(applied.from, parking.dayStart("2026-11-25") + 720)
  assert.equal(applied.until - applied.from, 48 * 60)
  assert.deepEqual(applied.sites, template.sites)
  assert.equal(model.usageText("TIME_WINDOW"), "Nhiều lần")
  assert.equal(model.usageText("DURATION"), "Một lần")
  const sameCompanySites = model.saveMerchant(state, { ...merchant, sites: ["A:0", "A:1"] }, access, actor, now)
  assert.deepEqual(sameCompanySites.merchants.find((row) => row.id === merchant.id).sites, ["A:0", "A:1"])
  assert.throws(() => model.saveMerchant(state, { ...merchant, sites: ["A:0", "B:0"] }, access, actor, now), /cùng một công ty/)
})

test("history supports 6 statuses, 7-day datetime default and combines code/application filters", () => {
  const state = seed()
  const scope = model.readVoucherScope(new URLSearchParams({ vbFrom: "2026-11-19T00:00", vbTo: "2026-11-25T23:59" }), "history", now)
  const defaultScope = model.readVoucherScope(new URLSearchParams(), "history", now)
  assert.ok(defaultScope.from.includes("T") && defaultScope.to.includes("T"))
  const all = model.selectVoucherHistory(state, scope, access, now)
  assert.ok(all.some((row) => !row.use), "unused and canceled codes remain visible")
  const activeTimeWindow = model.selectVoucherHistory(state, { ...scope, status: "ACTIVE" }, access, now)
  assert.ok(activeTimeWindow.length > 0 && activeTimeWindow.every((row) => row.code.benefit.kind === "TIME_WINDOW"))
  const appliedSingle = model.selectVoucherHistory(state, { ...scope, status: "APPLIED" }, access, now)
  assert.ok(appliedSingle.every((row) => row.code.benefit.kind !== "TIME_WINDOW"))
  const sample = all.find((row) => row.use)
  assert.ok(model.selectVoucherHistory(state, { ...scope, session: sample.use.session }, access, now).every((row) => row.use?.session === sample.use.session))
})

test("report excludes cancelled codes from issued counts and reconciles merchant and type totals", () => {
  const state = seed()
  const scope = model.readVoucherScope(new URLSearchParams({ vbFrom: "2026-11-19", vbTo: "2026-11-25" }), "report", "2026-11-25")
  const sources = model.selectVoucherSources(state, { ...scope, from: "", to: "" }, access)
  const all = model.voucherStats(state, sources, scope.from, scope.to, now)
  assert.ok(all.issued > 0 && all.discount > 0)
  assert.equal(
    all.issued,
    state.codes.filter((row) => !row.canceled && parking.dayAt(row.created) >= scope.from && parking.dayAt(row.created) <= scope.to).length,
  )
  assert.equal(all.discount, all.uses.reduce((sum, row) => sum + row.discount, 0))
  const byMerchant = state.merchants.map((merchant) => model.voucherStats(state, sources.filter((row) => row.merchant === merchant.id), scope.from, scope.to, now))
  const byType = Object.keys(model.voucherKinds).map((kind) => model.voucherStats(state, sources.filter((row) => row.kind === kind), scope.from, scope.to, now))
  for (const key of ["issued", "used", "discount", "benefitAmount", "benefitMinutes"]) {
    assert.equal(byMerchant.reduce((sum, row) => sum + row[key], 0), all[key], key)
    assert.equal(byType.reduce((sum, row) => sum + row[key], 0), all[key], key)
  }
})

test("all five production Voucher screens render expected fields, columns, actions and permissions", () => {
  const state = seed()
  const stored = new Map([[model.voucherStorageKey, JSON.stringify(state)]])
  global.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }
  const Management = load("VoucherManagement").default
  const render = (params, role = "admin") =>
    renderToStaticMarkup(
      React.createElement(Management, {
        access: { ...access, role },
        params: new URLSearchParams({ vbFrom: "2026-11-19", vbTo: "2026-11-25", ...params }),
        update() {},
        exportFile() {},
        actor,
        notify() {},
        onDirty() {},
      }),
    )

  const sourcesList = render({ voucherTab: "sources" })
  assert.ok(sourcesList.includes("Thêm mới") && sourcesList.includes("Bill ID") && sourcesList.includes("Mã hợp lệ"))
  assert.ok(!sourcesList.includes("Công ty PnL"), "sources table has no PnL company column")
  assert.ok(!sourcesList.includes('role="switch"'), "sources table uses icon actions instead of inline switch")
  assert.ok(sourcesList.includes("+1"), "multi-lot badge shown for multi-lot merchant")

  const units = render({ voucherTab: "units" })
  for (const label of ["Mã gian hàng", "Tên gian hàng", "Bãi xe", "Trạng thái", "Ghi chú", "Thêm mới", "Tùy chỉnh cột"]) assert.ok(units.includes(label), label)
  assert.ok(!units.includes("Công ty PnL"))

  const create = render({ voucherEdit: "new" })
  for (const label of ["Mã hoá đơn", "Gian hàng", "Mẫu voucher", "Số lượng voucher phát hành", "Loại voucher", "Bãi xe áp dụng", "Chế độ xem trước", "Lịch sử phát hành", "Hoàn tác", "In voucher"]) {
    assert.ok(create.includes(label), label)
  }
  assert.ok(!create.includes("Số lượng khách"), "guest count removed in production")

  const billEdit = render({ voucherEdit: state.sources[0].id })
  assert.ok(billEdit.includes("Lịch sử thay đổi") && billEdit.includes("Sao chép mã voucher"))

  const merchant = render({ voucherTab: "units", merchantEdit: state.merchants[0].id })
  for (const label of ["Thông tin gian hàng", "Danh sách mẫu voucher", "Thêm mẫu voucher", "Chế độ sử dụng", "Lịch sử thay đổi"]) {
    assert.ok(merchant.includes(label), label)
  }

  const history = render({ voucherTab: "history" })
  for (const label of ["Thời gian", "Mã voucher", "Biển số", "ID lượt gửi", "Quyền ưu đãi", "Thời gian khung giờ", "Hiệu lực", "Khấu trừ"]) {
    assert.ok(history.includes(label), label)
  }
  const { VoucherFilters } = load("VoucherUI")
  const historySheet = renderToStaticMarkup(
    React.createElement(VoucherFilters, {
      state,
      page: "history",
      access: { ...access, role: "admin" },
      params: new URLSearchParams({ vbFrom: "2026-11-19T00:00", vbTo: "2026-11-25T23:59" }),
      update() {},
      defaultOpen: true,
    }),
  )
  for (const label of ["Công ty", "Bãi xe", "Trạng thái mã", "Trạng thái sử dụng", "Ngày phát hành từ", "Ngày phát hành đến", "Thời gian hiệu lực", "Bill ID"]) {
    assert.ok(historySheet.includes(label), label)
  }

  const overview = render({ voucherTab: "report" })
  for (const label of ["Tải báo cáo", "Tổng quan", "Theo gian hàng", "Theo loại voucher", "Tổng voucher phát hành", "Tổng quyền ưu đãi", "Hết hạn chưa dùng", "Biến động voucher theo ngày"]) {
    assert.ok(overview.includes(label), label)
  }
  const byMerchantReport = render({ voucherTab: "report", vbReport: "merchant" })
  assert.ok(byMerchantReport.includes("Phân bố theo gian hàng") && byMerchantReport.includes("Tổng ưu đãi") && byMerchantReport.includes("Thời gian"))
  const byTypeReport = render({ voucherTab: "report", vbReport: "type" })
  assert.ok(byTypeReport.includes("Báo cáo chi tiết theo ngày") && byTypeReport.includes("Tổng cộng"))

  assert.ok(!render({ voucherTab: "units" }, "finance").includes("Thêm mới"))
  assert.ok(!render({ voucherTab: "sources" }, "finance").includes("Thêm mới"))
  assert.ok(!render({ voucherEdit: "new" }, "finance").includes("Số lượng voucher phát hành"))
})

test("Voucher has five sidebar entries with Tạo voucher first; debt links stay separate", () => {
  const Navigation = load("VoucherNavigation").default
  const html = renderToStaticMarkup(
    React.createElement(Navigation, {
      active: true,
      canCreate: true,
      canBrowse: true,
      params: new URLSearchParams(),
      open() {},
      debt: { active: false, open() {} },
    }),
  )
  for (const label of ["Tạo voucher", "Quản lý voucher hoá đơn", "Quản lý gian hàng", "Lịch sử voucher", "Báo cáo voucher"]) {
    assert.ok(html.includes(label), label)
  }
  assert.ok(!html.includes("Công nợ voucher"))
  const module = fs.readFileSync(path.resolve(__dirname, "../src/Revenue.tsx"), "utf8")
  assert.ok(module.includes("<VoucherManagement access={access}"))
  assert.ok(module.includes('screen === "revenue-debt" && <RevenueDebt'))
})
