import { useEffect, useState } from "react"
import { Field, Input, Select } from "./ui"
import RevenueMultiFilter from "./RevenueMultiFilter"
import { revenueMatches, revenueValues, revenueSelectionLabel } from "./revenue-filter-values"
import { voucherPurposes } from "./revenue-vouchers"
import ReportPeriodFields from "./ReportPeriodFields"
import { date, estates } from "./data"
import { cardRegionOptions, regionName, siteRegionCode } from "./card-regions"
import { allowedSites, parkingVehicles } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { allOption } from "./parking-ui"
import type { UpdateParams } from "./parking-ui"
import { revenueUnits, lossReasons, revenuePeriodError, sources, subscriptionGroups, unitTypes } from "./revenue-model"
import type { LedgerRow, RevenueFilter, RevenueScreen, RevenueState } from "./revenue-model"
import { measureOptions, readRevenueLookup, revenueLookupKeys } from "./revenue-lookup"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPFilterSheet,
  VPQuickRangeTabs,
  VPSearchInput,
  VPToolbar,
  matchStandardPreset,
  standardPeriodPresets,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"

export default function RevenueFilters({
  screen,
  filter,
  cutoff,
  access,
  params,
  state,
  ledger,
  parkingLots,
  update,
  history = false,
  defaultOpen = false,
}: {
  screen: RevenueScreen
  filter: RevenueFilter
  cutoff: string
  access: ParkingAccess
  params: URLSearchParams
  state: RevenueState
  ledger: LedgerRow[]
  parkingLots?: readonly { id: string; regionCode?: string }[]
  update: UpdateParams
  history?: boolean
  defaultOpen?: boolean
}) {
  const lookup = screen === "revenue-lookup" && !history
  const applied = readRevenueLookup(params, filter)
  const [open, setOpen] = useState(defaultOpen)
  const [shiftSearch, setShiftSearch] = useState("")
  const [removedLotCount, setRemovedLotCount] = useState(0)
  const sites = allowedSites(access)
  const permitted = estates.filter((estate) => sites.some((site) => site.estate === estate.id))
  const activeRegion = filter.region || params.get("region") || ""
  const initial: Record<string, string> = {
    ...filter,
    ...(activeRegion ? { region: activeRegion } : {}),
    ...Object.fromEntries(applied),
    ...(history ? { changeDate: params.get("changeDate") || "recorded" } : {}),
  }
  const signature = JSON.stringify(initial)
  const [form, setForm] = useState<Record<string, string>>(initial)
  useEffect(() => {
    setForm(JSON.parse(signature))
    setRemovedLotCount(0)
  }, [signature])

  const scope: RevenueFilter = {
    estate: form.estate || "",
    region: form.region || "",
    site: form.site || "",
    vehicle: form.vehicle || "",
    start: form.start,
    end: form.end,
  }
  const sitesForScope = (nextEstate: string, nextRegion: string) =>
    sites.filter(
      (site) =>
        revenueMatches(site.estate, nextEstate) &&
        (!nextRegion || revenueMatches(siteRegionCode(site.id, parkingLots), nextRegion)),
    )
  const change: UpdateParams = (patch) =>
    setForm((old) => ({
      ...old,
      ...Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, value ?? ""])),
      drill: "",
      page: "",
    }))
  const selected = Object.fromEntries(revenueLookupKeys.map((key) => [key, form[key] || ""]))
  const units = revenueUnits(state).filter(
    (unit) => revenueMatches(unit.estate, scope.estate) && sites.some((site) => site.estate === unit.estate),
  )
  const multi = (
    label: string,
    key: string,
    allLabel: string,
    options: readonly (string | { value: string; label: string })[],
  ) => (
    <RevenueMultiFilter
      label={label}
      value={form[key] || ""}
      allLabel={allLabel}
      options={options}
      change={(value) => change({ [key]: value })}
    />
  )
  const fieldOptions = {
    source: [
      allOption("Tất cả nguồn thu"),
      { value: "included", label: "Tính vào doanh thu (trừ Miễn phí & Thuê bao)" },
      ...Object.entries(sources).map(([value, label]) => ({ value, label })),
    ],
    amount: [allOption("Tất cả chỉ tiêu"), ...measureOptions],
    balance: [
      allOption("Tất cả tình trạng"),
      { value: "paid", label: "Đã thu đủ" },
      { value: "unpaid", label: "Chưa thu đủ" },
      { value: "debt", label: "Có công nợ voucher" },
      { value: "lost", label: "Có thất thu" },
      { value: "excess", label: "Có tiền thừa phát sinh" },
      { value: "free", label: "Miễn phí toàn bộ" },
    ],
    policy: [
      allOption("Tất cả chính sách"),
      { value: "*", label: "Có áp dụng miễn / giảm" },
      ...state.policies.map((row) => ({ value: row.code, label: row.name })),
    ],
    review: [allOption("Tất cả lượt"), { value: "1", label: "Cần kiểm tra miễn / giảm" }],
    reason: [allOption("Tất cả lý do"), ...lossReasons.map((value) => ({ value, label: value }))],
    unitType: [allOption("Tất cả loại đơn vị"), ...unitTypes.map((value) => ({ value, label: value }))],
    unit: [allOption("Tất cả đơn vị"), ...units.map((unit) => ({ value: unit.id, label: unit.name }))],
    shift: [
      allOption("Tất cả ca"),
      ...[
        ...new Map(
          ledger
            .filter(
              (row) =>
                sites.some((site) => site.id === row.site) &&
                revenueMatches(row.estate, scope.estate) &&
                (!scope.region || revenueMatches(siteRegionCode(row.site, parkingLots), scope.region)) &&
                revenueMatches(row.site, scope.site) &&
                row.revenueDay >= scope.start &&
                row.revenueDay <= scope.end,
            )
            .map((row) => [
              row.shiftId,
              {
                value: row.shiftId,
                label: `${row.revenueDay.split("-").reverse().join("/")} · ${sites.find((site) => site.id === row.site)?.label} · ${row.shiftName}`,
              },
            ]),
        ).values(),
      ],
    ],
    group: [allOption("Tất cả nhóm thuê bao"), ...subscriptionGroups.map((value) => ({ value, label: value }))],
    countOnly: [allOption("Tất cả khoản thu"), { value: "1", label: "Chỉ lượt gửi xe" }],
    freeOnly: [allOption("Tất cả lượt"), { value: "1", label: "Chỉ lượt miễn toàn bộ" }],
    closeStatus: [
      allOption("Tất cả trạng thái"),
      { value: "open", label: "Tạm tính" },
      { value: "shift", label: "Đã chốt ca" },
      { value: "period", label: "Đã chốt kỳ" },
    ],
  }
  const labels = {
    source: "Nguồn thu",
    amount: "Số liệu từ báo cáo",
    balance: "Tình trạng thu tiền",
    policy: "Chính sách miễn / giảm",
    review: "Kiểm tra miễn / giảm",
    reason: "Lý do thất thu",
    unitType: "Loại đơn vị",
    unit: "Đơn vị nhận voucher",
    shift: "Ca trực",
    group: "Nhóm thuê bao",
    countOnly: "Phạm vi",
    freeOnly: "Miễn phí",
    closeStatus: "Trạng thái chốt",
  }
  const selectionText = (key: string, value: string, compact = false) =>
    key === "policy" && compact && revenueValues(value).length > 2
      ? `${revenueValues(value).length} mã chính sách / voucher`
      : revenueSelectionLabel(
          value,
          (item) => fieldOptions[key as keyof typeof fieldOptions]?.find((option) => option.value === item)?.label || item,
        )

  const debtHistory = screen === "revenue-debt" && params.get("tab") === "history"
  const voucherTab = params.get("voucherTab") || "sources"
  const configuration = screen === "revenue-policies"
  const isRevenueReport = screen === "revenue-report"
  const showRegion = isRevenueReport
  const lockedEstateName = access.estate
    ? permitted.find((item) => item.id === access.estate)?.name ?? access.estate
    : ""
  const showSite = (screen !== "revenue-voucher" || voucherTab !== "units") && !debtHistory
  const showVehicle = showSite && !history && !(screen === "revenue-voucher" && ["sources", "report"].includes(voucherTab))
  const showPeriod =
    !configuration &&
    (screen === "revenue-voucher" ? voucherTab !== "units" : screen !== "revenue-debt" || params.get("debtPeriod") === "1")
  const isReportBar = screen === "revenue-report" || (screen === "revenue-voucher" && voucherTab === "report")
  const showSearch = screen !== "revenue-report" && !(screen === "revenue-voucher" && voucherTab === "report")

  const resetKeys = [
    ...revenueLookupKeys,
    "estate",
    "region",
    "site",
    "vehicle",
    "q",
    "voucherPurpose",
    "voucherUnit",
    "voucherStatus",
    "voucherSource",
    "inputStatus",
    "policyStatus",
    "unitType",
    "condition",
    ...(lookup ? ["sort"] : []),
  ]
  const resetDraft = () => {
    setForm({
      ...initial,
      ...Object.fromEntries(resetKeys.map((key) => [key, ""])),
      q: initial.q || "",
      ...(history ? { changeDate: "recorded" } : {}),
    })
    setShiftSearch("")
    setRemovedLotCount(0)
  }
  const clearAll = () => {
    setRemovedLotCount(0)
    setForm({
      ...initial,
      ...Object.fromEntries(resetKeys.map((key) => [key, ""])),
      ...(history ? { changeDate: "recorded" } : {}),
    })
    update({
      ...Object.fromEntries(resetKeys.map((key) => [key, null])),
      ...(history ? { changeDate: null } : {}),
    })
  }
  const monthInvalid = Boolean(
    lookup && form.month && (!/^\d{4}-\d{2}$/.test(form.month) || form.month > cutoff.slice(0, 7)),
  )
  const error = showPeriod ? revenuePeriodError(scope, cutoff) : ""
  const apply = () => {
    if (error || monthInvalid) return
    update({
      ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value || null])),
      drill: null,
      page: null,
    })
  }

  const placeholder = history
    ? "Tìm mã lượt, mã chứng từ, lý do"
    : screen === "revenue-paper"
      ? "Tìm mã lần nhập"
      : screen === "revenue-receipt"
        ? "Tìm số phiếu, khách thuê bao, mã thẻ"
        : screen === "revenue-voucher"
          ? "Tìm mã voucher, nguồn phát hành, đơn vị"
          : screen === "revenue-debt"
            ? "Tìm đơn vị hoặc số chứng từ"
            : screen === "revenue-policies"
              ? "Tìm mã hoặc tên chính sách"
              : "Tìm mã lượt, biển số, thẻ, vé, giao dịch, voucher"

  const periodLabel =
    screen === "revenue-report"
      ? "Kỳ báo cáo"
      : screen === "revenue-receipt"
        ? "Ngày lập"
        : screen === "revenue-paper"
          ? "Thời điểm nhập"
          : screen === "revenue-debt"
            ? "Kỳ phát sinh"
            : screen === "revenue-voucher"
              ? voucherTab === "sources"
                ? "Ngày phát hành"
                : "Kỳ báo cáo sử dụng"
              : "Khoảng ngày tra cứu"

  const presets = standardPeriodPresets(cutoff)
  const chips: VPActiveFilterChip[] = [
    ...(filter.estate && (!isRevenueReport || !access.estate)
      ? [{
          key: "estate",
          label: isRevenueReport ? "Công ty" : "Công ty PnL",
          values: revenueValues(filter.estate).map((id) => permitted.find((e) => e.id === id)?.name || id),
        }]
      : []),
    ...(showRegion && activeRegion
      ? [{
          key: "region",
          label: "Vùng",
          values: revenueValues(activeRegion).map((code) => regionName(code)),
        }]
      : []),
    ...(showSite && filter.site
      ? [{
          key: "site",
          label: "Bãi xe",
          values: revenueValues(filter.site).map((id) => sites.find((s) => s.id === id)?.label || id),
        }]
      : []),
    ...(showVehicle && filter.vehicle
      ? [{ key: "vehicle", label: "Phương tiện", values: revenueValues(filter.vehicle) }]
      : []),
    ...(history && initial.changeDate && initial.changeDate !== "recorded"
      ? [{ key: "changeDate", label: "Tra cứu theo: Ngày doanh thu gốc" }]
      : []),
    ...(lookup
      ? revenueLookupKeys
          .filter((key) => Boolean(applied.get(key)))
          .map((key) => ({
            key,
            label:
              key === "month"
                ? `Tháng dịch vụ: ${applied.get(key)!.split("-").reverse().join("/")}`
                : `${labels[key]}: ${selectionText(key, applied.get(key)!, true)}`,
            tooltip: key === "policy" ? selectionText(key, applied.get(key)!) : undefined,
          }))
      : []),
    ...(lookup && initial.sort && initial.sort !== "new"
      ? [{
          key: "sort",
          label: `Sắp xếp: ${initial.sort === "old" ? "Giờ ra cũ nhất" : "Doanh thu cao nhất"}`,
        }]
      : []),
    ...(screen === "revenue-voucher" && params.get("voucherPurpose")
      ? [{
          key: "voucherPurpose",
          label: "Loại nghiệp vụ",
          values: revenueValues(params.get("voucherPurpose")!).map(
            (v) => voucherPurposes[v as keyof typeof voucherPurposes] || v,
          ),
        }]
      : []),
    ...(screen === "revenue-voucher" && params.get("voucherUnit")
      ? [{
          key: "voucherUnit",
          label: "Đơn vị nhận voucher",
          values: revenueValues(params.get("voucherUnit")!).map(
            (id) => units.find((u) => u.id === id)?.name || id,
          ),
        }]
      : []),
    ...(screen === "revenue-voucher" && params.get("voucherStatus")
      ? [{
          key: "voucherStatus",
          label: "Trạng thái voucher",
          values: revenueValues(params.get("voucherStatus")!),
        }]
      : []),
    ...(screen === "revenue-debt" && params.get("unitType")
      ? [{ key: "unitType", label: "Loại đơn vị", values: revenueValues(params.get("unitType")!) }]
      : []),
    ...(screen === "revenue-debt" && params.get("unit")
      ? [{
          key: "unit",
          label: "Đơn vị nhận voucher",
          values: revenueValues(params.get("unit")!).map(
            (id) => units.find((u) => u.id === id)?.name || id,
          ),
        }]
      : []),
    ...(screen === "revenue-debt" && !debtHistory && params.get("condition")
      ? [{ key: "condition", label: "Tình trạng công nợ", values: revenueValues(params.get("condition")!) }]
      : []),
    ...(screen === "revenue-paper" && params.get("inputStatus")
      ? [{ key: "inputStatus", label: "Trạng thái lần nhập", values: revenueValues(params.get("inputStatus")!) }]
      : []),
    ...(screen === "revenue-policies" && params.get("policyStatus")
      ? [{ key: "policyStatus", label: "Trạng thái chính sách", values: revenueValues(params.get("policyStatus")!) }]
      : []),
  ]

  return (
    <div className="revenue-filter-bar" aria-label="Bộ lọc doanh thu và voucher">
      <VPToolbar
        left={
          isReportBar ? (
            <>
              <VPQuickRangeTabs
                options={presets}
                value={matchStandardPreset(filter, cutoff)}
                onChange={(key) => {
                  const found = presets.find((p) => p.key === key)
                  if (found) update({ start: found.start, end: found.end, shift: null, page: null })
                }}
              />
              <span className="vp-period-text">
                {date(filter.start)} – {date(filter.end)}
              </span>
            </>
          ) : (
            <>
              {showSearch ? (
                <VPSearchInput
                  value={initial.q || ""}
                  ariaLabel="Tìm kiếm doanh thu"
                  placeholder={placeholder}
                  onSearch={(q) => update({ q: q || null, drill: null, page: null })}
                />
              ) : null}
              {showPeriod ? (
                <span className="vp-period-text">
                  {date(filter.start)} – {date(filter.end)}
                </span>
              ) : null}
            </>
          )
        }
        right={
          <VPFilterSheet
            open={open}
            onOpenChange={(next) => {
              if (next) {
                setForm(JSON.parse(signature))
                setShiftSearch("")
                setRemovedLotCount(0)
              }
              setOpen(next)
            }}
            activeCount={chips.length}
            disabled={!!error || monthInvalid}
            onReset={resetDraft}
            onApply={apply}
          >
            {showPeriod ? (
              <ReportPeriodFields
                period={scope}
                max={cutoff}
                error={error}
                label={periodLabel}
                onChange={(period) => change({ ...period, shift: null })}
              />
            ) : null}
            {isRevenueReport && access.estate ? (
              <Field label="Công ty">
                <span className="revenue-summary-locked-badge">{lockedEstateName}</span>
              </Field>
            ) : (
              <RevenueMultiFilter
                label={isRevenueReport ? "Công ty" : "Công ty PnL"}
                value={scope.estate}
                allLabel={isRevenueReport ? "Tất cả" : "Tất cả công ty PnL"}
                searchPlaceholder={isRevenueReport ? "Tìm công ty" : undefined}
                emptyMessage={isRevenueReport ? "Không tìm thấy công ty" : undefined}
                options={permitted.map((estate) => ({ value: estate.id, label: estate.name }))}
                change={(value) => {
                  const currentSites = revenueValues(scope.site)
                  const allowed = new Set(sitesForScope(value, scope.region || "").map((site) => site.id))
                  const kept = value || scope.region ? currentSites.filter((id) => allowed.has(id)) : currentSites
                  setRemovedLotCount(showRegion ? currentSites.length - kept.length : 0)
                  change({
                    estate: value,
                    site: kept.join("|"),
                    shift: null,
                    unit: null,
                    voucherUnit: null,
                    voucherSource: null,
                    voucherDetail: null,
                  })
                }}
              />
            )}
            {showRegion ? (
              <RevenueMultiFilter
                label="Vùng"
                value={scope.region || ""}
                allLabel="Tất cả"
                searchPlaceholder="Tìm vùng"
                emptyMessage="Không tìm thấy vùng"
                options={cardRegionOptions}
                change={(value) => {
                  const currentSites = revenueValues(scope.site)
                  const allowed = new Set(sitesForScope(scope.estate, value).map((site) => site.id))
                  const kept = scope.estate || value ? currentSites.filter((id) => allowed.has(id)) : currentSites
                  setRemovedLotCount(currentSites.length - kept.length)
                  change({
                    region: value,
                    site: kept.join("|"),
                    shift: null,
                  })
                }}
              />
            ) : null}
            {showSite ? (
              <>
                <RevenueMultiFilter
                  label="Bãi xe"
                  value={form.site || ""}
                  allLabel={isRevenueReport ? "Tất cả" : "Tất cả bãi xe"}
                  searchPlaceholder="Tìm bãi xe"
                  emptyMessage={isRevenueReport ? "Không tìm thấy bãi xe" : "Không có bãi xe trong phạm vi đã chọn"}
                  options={sitesForScope(scope.estate, scope.region || "").map((site) => ({
                    value: site.id,
                    label: site.label,
                  }))}
                  change={(value) => {
                    setRemovedLotCount(0)
                    change({ site: value })
                  }}
                />
                {showRegion && removedLotCount > 0 ? (
                  <p role="status" className="revenue-summary-removed-notice">
                    Đã bỏ {removedLotCount} bãi xe không thuộc phạm vi Công ty / Vùng đã chọn. Kiểm tra lại ô Bãi xe trước khi áp dụng.
                  </p>
                ) : null}
              </>
            ) : null}
            {showVehicle ? (
              <VPChipMultiSelect
                label="Phương tiện"
                value={revenueValues(form.vehicle || "")}
                options={parkingVehicles}
                onChange={(values) => change({ vehicle: values.join("|") })}
              />
            ) : null}
            {history ? (
              <Field label="Tra cứu theo">
                <Select
                  value={form.changeDate || "recorded"}
                  options={[
                    { value: "recorded", label: "Ngày ghi nhận" },
                    { value: "origin", label: "Ngày doanh thu gốc" },
                  ]}
                  onChange={(event) => change({ changeDate: event.target.value })}
                />
              </Field>
            ) : null}
            {lookup && !selected.month ? (
              <>
                {multi("Nguồn thu", "source", "Tất cả nguồn thu", fieldOptions.source.filter((option) => option.value))}
                <Field label="Tình trạng thu tiền">
                  <Select
                    value={form.balance || ""}
                    options={fieldOptions.balance}
                    onChange={(event) => change({ balance: event.target.value })}
                  />
                </Field>
              </>
            ) : null}
            {screen === "revenue-voucher" && voucherTab !== "units" ? (
              <>
                {multi(
                  "Loại nghiệp vụ voucher",
                  "voucherPurpose",
                  "Tất cả loại nghiệp vụ",
                  Object.entries(voucherPurposes).map(([value, label]) => ({ value, label })),
                )}
                {multi(
                  "Đơn vị nhận voucher",
                  "voucherUnit",
                  "Tất cả đơn vị nhận",
                  units.map((unit) => ({ value: unit.id, label: unit.name })),
                )}
                {["history", "sources"].includes(voucherTab)
                  ? multi(
                      "Trạng thái voucher",
                      "voucherStatus",
                      "Tất cả trạng thái",
                      voucherTab === "sources"
                        ? [
                            { value: "active", label: "Hoạt động" },
                            { value: "inactive", label: "Không hoạt động" },
                          ]
                        : [
                            { value: "APPLIED", label: "Đang áp dụng" },
                            { value: "USED", label: "Đã sử dụng" },
                            { value: "REJECTED", label: "Bị loại khi chốt" },
                          ],
                    )
                  : null}
              </>
            ) : null}
            {screen === "revenue-debt" ? (
              <>
                {multi("Loại đơn vị", "unitType", "Tất cả loại đơn vị", unitTypes)}
                {multi(
                  "Đơn vị nhận voucher",
                  "unit",
                  "Tất cả đơn vị nhận",
                  units.map((unit) => ({ value: unit.id, label: unit.name })),
                )}
                {!debtHistory ? (
                  <VPChipMultiSelect
                    label="Tình trạng công nợ"
                    value={revenueValues(form.condition || "")}
                    options={["Còn nợ", "Đã trả hết"]}
                    onChange={(values) => change({ condition: values.join("|") })}
                  />
                ) : null}
              </>
            ) : null}
            {screen === "revenue-paper" ? (
              <VPChipMultiSelect
                label="Trạng thái lần nhập"
                value={revenueValues(form.inputStatus || "")}
                options={["Đã nhập", "Đã hủy"]}
                onChange={(values) => change({ inputStatus: values.join("|") })}
              />
            ) : null}
            {screen === "revenue-policies" ? (
              <VPChipMultiSelect
                label="Trạng thái chính sách"
                value={revenueValues(form.policyStatus || "")}
                options={["Hoạt động", "Không hoạt động"]}
                onChange={(values) => change({ policyStatus: values.join("|") })}
              />
            ) : null}
            {lookup ? (
              <>
                <div className="vp-sheet-section-title">Bộ lọc nâng cao</div>
                <Field label="Dữ liệu tra cứu">
                  <Select
                    value={form.month ? "subscription" : "ledger"}
                    options={[
                      { value: "ledger", label: "Lượt xe và khoản thu" },
                      { value: "subscription", label: "Doanh thu thuê bao" },
                    ]}
                    onChange={(event) =>
                      change({
                        ...Object.fromEntries(revenueLookupKeys.map((key) => [key, null])),
                        month: event.target.value === "subscription" ? scope.end.slice(0, 7) : null,
                      })
                    }
                  />
                </Field>
                {form.month ? (
                  <Field label="Tháng dịch vụ" required>
                    <Input
                      type="month"
                      max={cutoff.slice(0, 7)}
                      value={form.month}
                      onChange={(event) => change({ month: event.target.value })}
                    />
                  </Field>
                ) : (
                  <Field label="Sắp xếp kết quả">
                    <Select
                      value={form.sort || "new"}
                      options={[
                        { value: "new", label: "Giờ ra mới nhất" },
                        { value: "old", label: "Giờ ra cũ nhất" },
                        { value: "amount", label: "Doanh thu cao nhất" },
                      ]}
                      onChange={(event) => change({ sort: event.target.value })}
                    />
                  </Field>
                )}
                {Object.entries(labels)
                  .filter(([key]) =>
                    form.month
                      ? key === "group"
                      : ["shift", "closeStatus", "policy", "unit", "reason", "review"].includes(key),
                  )
                  .map(([key, label]) => {
                    const choices = fieldOptions[key as keyof typeof fieldOptions]
                    const filtered =
                      key === "shift"
                        ? choices.filter(
                            (option) =>
                              !option.value ||
                              option.value === (form.shift || "") ||
                              option.label
                                .toLocaleLowerCase("vi-VN")
                                .includes(shiftSearch.trim().toLocaleLowerCase("vi-VN")),
                          )
                        : choices
                    const currentVal = form[key] || ""
                    const options = filtered.some((option) => option.value === currentVal)
                      ? filtered
                      : [...filtered, { value: currentVal, label: selectionText(key, currentVal, true) }]
                    return (
                      <div key={key}>
                        {key === "shift" && choices.length > 10 ? (
                          <Field label="Tìm ca doanh thu">
                            <Input
                              type="search"
                              value={shiftSearch}
                              placeholder="Ngày, bãi xe hoặc tên ca"
                              onChange={(event) => setShiftSearch(event.target.value)}
                            />
                          </Field>
                        ) : null}
                        <Field label={label}>
                          <Select
                            value={currentVal}
                            options={options}
                            onChange={(event) => change({ [key]: event.target.value })}
                          />
                        </Field>
                      </div>
                    )
                  })}
              </>
            ) : null}
          </VPFilterSheet>
        }
      />
      <VPActiveFilters
        keyword={showSearch ? initial.q : undefined}
        chips={chips}
        onEditFilters={() => {
          setForm(JSON.parse(signature))
          setShiftSearch("")
          setRemovedLotCount(0)
          setOpen(true)
        }}
        onRemove={(key) => {
          if (key === "keyword") {
            update({ q: null, page: null, drill: null })
          } else if (key === "estate") {
            update({ estate: null, site: null, shift: null, unit: null, voucherUnit: null, voucherSource: null, voucherDetail: null, page: null, drill: null })
          } else if (key === "region") {
            update({ region: null, shift: null, page: null, drill: null })
          } else if (key === "changeDate") {
            update({ changeDate: null, page: null })
          } else if (lookup && (revenueLookupKeys as readonly string[]).includes(key)) {
            update({
              ...Object.fromEntries(applied),
              [key]: null,
              ...(key === "month" ? { group: null, amount: null } : {}),
              page: null,
              drill: null,
            })
          } else {
            update({ [key]: null, page: null, drill: null })
          }
        }}
        onClearAll={clearAll}
      />
      {lookup && initial.month ? (
        <p className="parking-chart-note">
          Doanh thu thuê bao tính theo tháng dịch vụ {initial.month.split("-").reverse().join("/")}; khoảng ngày áp dụng cho lượt và khoản thu.
        </p>
      ) : null}
    </div>
  )
}
