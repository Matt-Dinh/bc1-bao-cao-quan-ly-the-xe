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

const { seedOperations, applyOperation } = load("operations-model")
const { addDemoScenarios } = load("demo-scenarios")
const S = load("subscription-model")
const T = load("subscription-transfer")
const SubscriberRegistration = load("SubscriberRegistration").default
const ManagementListTable = load("ManagementListTable").default

test("parseImportDate supports ISO and Vietnamese dd/mm/yyyy formats and rejects invalid dates", () => {
  assert.equal(T.parseImportDate("2026-10-29"), "2026-10-29")
  assert.equal(T.parseImportDate("29/10/2026"), "2026-10-29")
  assert.equal(T.parseImportDate("5-11-2026"), "2026-11-05")
  assert.equal(T.parseImportDate(""), "")
  assert.equal(T.parseImportDate("31/02/2026"), "__invalid__")
  assert.equal(T.parseImportDate("not-a-date"), "__invalid__")
})

test("export builds complete Vietnamese columns with members, audit info and formula sanitization", () => {
  let state = addDemoScenarios(seedOperations())
  const vipProfile = S.directoryOf(state).profiles.find((p) => p.members.length > 0)
  assert.ok(vipProfile)
  state = S.saveSubscriber(state, {
    ...S.subscriberInput(state, vipProfile.id),
    note: "=HYPERLINK(1)",
  })
  const rows = T.buildSubscriptionExportRows(state, [vipProfile.id])
  assert.equal(rows.length, 1)
  const row = rows[0]
  assert.equal(row["Mã thuê bao"], vipProfile.id)
  assert.equal(row["Loại thuê bao"], "VIP")
  assert.notEqual(row["Thành viên"], "—")
  assert.equal(row["Ghi chú"], "'=HYPERLINK(1)")
  assert.ok(row["Người tạo"] && row["Ngày tạo"] && row["Người cập nhật"] && row["Cập nhật cuối"])
})

test("import template and demo rows validate, create/update cleanly, reject duplicates and record history", () => {
  const state = addDemoScenarios(seedOperations())
  const templateRecords = T.buildSubscriptionImportTemplateRows(state, "A")
  const parsedTemplate = T.parseSubscriptionImportRecords(templateRecords)
  assert.equal(parsedTemplate.length, 2)
  const checkedTemplate = T.validateSubscriptionImportRows(state, "A", parsedTemplate)
  assert.equal(checkedTemplate[0].error, "", "first template row should be valid")

  const demoRows = T.buildSubscriptionImportDemoRows(state, "A")
  const result = T.applySubscriptionImportRows(state, "A", demoRows, "demo.xlsx")
  assert.ok(result.created >= 1)
  assert.ok(result.updated >= 1)
  assert.equal(result.skipped, 1)
  assert.equal(result.checked.at(-1).error.includes("KH-99999"), true)

  // Verify history logged as "Nhập từ tệp" for imported subscriptions
  const createdId = result.state.subscriptions.find(
    (s) => !state.subscriptions.some((old) => old.id === s.id),
  )?.id
  assert.ok(createdId)
  const hist = S.subscriberHistory(result.state, createdId)
  assert.ok(hist.some((entry) => entry.action === "Nhập từ tệp"))

  // Duplicate card in two rows within the same file is caught on the second row
  const dupRows = [demoRows[0], { ...demoRows[0], rowNumber: 3 }]
  const dupChecked = T.validateSubscriptionImportRows(state, "A", dupRows)
  assert.equal(dupChecked[0].error, "")
  assert.notEqual(dupChecked[1].error, "")
})

test("SubscriberRegistration renders members picker and independent per-lot active controls in shared mode", () => {
  const state = addDemoScenarios(seedOperations())
  const vipProfile = S.directoryOf(state).profiles.find(
    (p) => p.lots.length > 1 && p.members.length > 0,
  )
  assert.ok(vipProfile)
  const input = S.subscriberInput(state, vipProfile.id)
  const html = renderToStaticMarkup(
    React.createElement(SubscriberRegistration, {
      value: input,
      state,
      onChange: () => {},
      onCreateCustomer: () => {},
      onEditCustomer: () => {},
      onCreateVehicle: () => {},
      onCard: () => {},
    }),
  )
  assert.ok(html.includes("Thành viên sử dụng"))
  assert.ok(html.includes("Trạng thái áp dụng theo từng bãi"))
  assert.ok(html.includes("Đang áp dụng tại"))
  const memberName = S.directoryOf(state).customers.find(
    (c) => c.id === vipProfile.members[0],
  )?.name
  assert.ok(memberName && html.includes(memberName))
})

test("deleteSubscriber blocks circulating cards, allows clean delete after return and preserves history", () => {
  const state = addDemoScenarios(seedOperations())
  const activeWithCard = S.directoryOf(state).profiles.find(
    (p) => p.status === "Đang hoạt động" && !!S.assignedCard(state, p.id),
  )
  assert.ok(activeWithCard)
  const card = S.assignedCard(state, activeWithCard.id)
  assert.throws(() => S.deleteSubscriber(state, activeWithCard.id), new RegExp(card.id))
  const returned = applyOperation(state, {
    kind: "return",
    cardId: card.id,
    checked: true,
    result: "pass",
    reason: "Thu hồi kiểm tra",
  })
  const deleted = S.deleteSubscriber(returned, activeWithCard.id, "Xóa sau thu hồi")
  assert.equal(
    deleted.subscriptions.some((s) => s.id === activeWithCard.id),
    false,
  )
  assert.ok(
    S.subscriberHistory(deleted, activeWithCard.id).some(
      (entry) => entry.action === "Xóa thuê bao" && entry.reason === "Xóa sau thu hồi",
    ),
  )
})

test("subscription default columns match Quan ly thue bao coverage and order", () => {
  const state = addDemoScenarios(seedOperations())
  const directory = S.directoryOf(state)
  const id = state.subscriptions[0].id
  const before = global.localStorage
  global.localStorage = { getItem: () => null }
  try {
    const html = renderToStaticMarkup(
      React.createElement(ManagementListTable, {
        screen: "subscriptions",
        state,
        directory,
        ids: [id],
        showIndexColumn: true,
        startIndex: 0,
        sortableColumns: ["id", "createdAt", "updatedAt"],
        onSort: () => {},
        onDetail: () => {},
        onEdit: () => {},
        onIssue: () => {},
        onState: () => {},
        onDelete: () => {},
        onCopyService: () => {},
        onRelated: () => {},
        onCard: () => {},
      }),
    )
    const headers = [...html.matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map((m) =>
      m[1].replace(/<[^>]+>/g, "").trim(),
    )
    assert.deepEqual(headers, [
      "STT",
      "Mã thuê bao",
      "Biển số",
      "Công ty PnL",
      "Loại phương tiện",
      "Thời gian hiệu lực",
      "Chủ thuê bao",
      "Thành viên",
      "Mã thẻ",
      "Bãi xe",
      "Dịch vụ",
      "Trạng thái thuê bao",
      "Nguồn",
      "Mô tả xe",
      "Ngày tạo",
      "Cập nhật cuối",
      "Mô tả",
      "Loại thuê bao",
      "Cảnh báo",
      "Thao tác",
    ])
  } finally {
    global.localStorage = before
  }
})

