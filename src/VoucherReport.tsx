import type { ReactNode } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, BadgeCheck, Clock, Download, HandCoins, Ticket, TimerOff, TrendingUp } from "lucide-react"
import { Button, Heading } from "./ui"
import { date, fmt } from "./data"
import { shiftDay, vnToday } from "./parking-model"
import type { ParkingAccess } from "./parking-model"
import { ParkingPagination, ParkingTable, ParkingTabs, pageNumber, pageSize } from "./parking-ui"
import type { ExportParking, ExportRow, UpdateParams } from "./parking-ui"
import {
  formatMinutes,
  selectVoucherSources,
  voucherKinds,
  voucherStats,
  voucherTypeDescription,
} from "./voucher-baseline"
import type { VoucherBaseline, VoucherKind, VoucherScope } from "./voucher-baseline"
import { VoucherFilters } from "./VoucherUI"

const palette = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-5)", "var(--chart-4)", "var(--muted-foreground)"]

const toRate = (used: number, issued: number) =>
  issued > 0 ? Math.round((used / issued) * 1000) / 10 : 0

const rate = (used: number, issued: number) =>
  `${toRate(used, issued).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`

function niceAxisMax(raw: number) {
  if (raw <= 0) return 4
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)))
  const residual = raw / magnitude
  const step = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10
  return Math.max(4, step * magnitude)
}

export default function VoucherReport({
  state,
  scope,
  access,
  params,
  update,
  exportFile,
  headerActions,
}: {
  state: VoucherBaseline
  scope: VoucherScope
  access: ParkingAccess
  params: URLSearchParams
  update: UpdateParams
  exportFile: ExportParking
  headerActions?: (actions: ReactNode) => ReactNode
}) {
  const tab = (["overview", "merchant", "type"].includes(params.get("vbReport") || "")
    ? params.get("vbReport")!
    : "overview") as "overview" | "merchant" | "type"

  const sources = selectVoucherSources(state, { ...scope, from: "", to: "", status: "", query: "" }, access)
  const stats = voucherStats(state, sources, scope.from, scope.to)

  const days: string[] = []
  if (scope.from && scope.to && scope.from <= scope.to) {
    for (let day = scope.from; day <= scope.to; day = shiftDay(day, 1)) days.push(day)
  }
  const daily = days.map((day) => ({ day, ...voucherStats(state, sources, day, day) }))
  const chartMax = niceAxisMax(Math.max(0, ...daily.flatMap((row) => [row.issued, row.used])))
  const showBarValues = daily.length <= 14

  const merchantRows = state.merchants
    .map((merchant) => ({
      merchant,
      ...voucherStats(
        state,
        sources.filter((row) => row.merchant === merchant.id),
        scope.from,
        scope.to,
      ),
    }))
    .filter((row) => row.issued || row.used)
    .sort((a, b) => b.issued - a.issued)

  const merchantSortKey = params.get("vbSort") || "issued"
  const merchantSortDesc = params.get("vbDir") !== "asc"
  const sortedMerchants = [...merchantRows].sort((a, b) => {
    const dir = merchantSortDesc ? -1 : 1
    switch (merchantSortKey) {
      case "groupName":
        return a.merchant.name.localeCompare(b.merchant.name, "vi") * dir
      case "sourceCount":
        return (a.sourceCount - b.sourceCount) * dir
      case "used":
        return (a.used - b.used) * dir
      case "benefitAmount":
        return (a.benefitAmount - b.benefitAmount) * dir
      case "benefitMinutes":
        return (a.benefitMinutes - b.benefitMinutes) * dir
      case "discount":
        return (a.discount - b.discount) * dir
      case "rate":
        return (toRate(a.used, a.issued) - toRate(b.used, b.issued)) * dir
      case "issued":
      default:
        return (a.issued - b.issued) * dir
    }
  })

  const mSize = pageSize(params.get("size"))
  const mPage = pageNumber(params.get("page"), sortedMerchants.length, mSize)
  const pagedMerchants = sortedMerchants.slice((mPage - 1) * mSize, mPage * mSize)

  const merchantExportData = (row: typeof merchantRows[number]): ExportRow => ({
    "Gian hàng": row.merchant.name,
    "Số bill": row.sourceCount,
    "Phát hành": row.issued,
    "Đã dùng": row.used,
    "Tổng ưu đãi · Tiền (₫)": row.benefitAmount,
    "Tổng ưu đãi · Thời gian": formatMinutes(row.benefitMinutes) || "—",
    "Khấu trừ (₫)": row.discount,
    "Tỷ lệ": rate(row.used, row.issued),
  })

  const selectedTypes = (scope.kind ? scope.kind.split("|").filter(Boolean) : Object.keys(voucherKinds)) as VoucherKind[]
  const typeRows = selectedTypes
    .map((kind) => {
      const ofTypeSources = sources.filter((row) => row.kind === kind)
      return {
        kind,
        label: voucherKinds[kind],
        description: voucherTypeDescription(kind, ofTypeSources),
        ...voucherStats(state, ofTypeSources, scope.from, scope.to),
      }
    })
    .sort((a, b) => b.issued - a.issued)

  const dailyTypeRows = daily.map((row) => {
    const duration = voucherStats(state, sources.filter((s) => s.kind === "DURATION"), row.day, row.day).issued
    const amount = voucherStats(state, sources.filter((s) => s.kind === "AMOUNT"), row.day, row.day).issued
    const window = voucherStats(state, sources.filter((s) => s.kind === "TIME_WINDOW"), row.day, row.day).issued
    return {
      key: row.day,
      isTotal: false,
      label: date(row.day),
      duration,
      amount,
      window,
      total: duration + amount + window,
    }
  })
  const totalTypeRow = {
    key: "total",
    isTotal: true,
    label: "Tổng cộng",
    duration: dailyTypeRows.reduce((s, r) => s + r.duration, 0),
    amount: dailyTypeRows.reduce((s, r) => s + r.amount, 0),
    window: dailyTypeRows.reduce((s, r) => s + r.window, 0),
    total: dailyTypeRows.reduce((s, r) => s + r.total, 0),
  }

  const topMerchants = merchantRows.slice(0, 5)
  const otherIssued = Math.max(0, stats.issued - topMerchants.reduce((sum, row) => sum + row.issued, 0))
  const donut = [
    ...topMerchants.map((row, idx) => ({ id: row.merchant.id, label: row.merchant.name, value: row.issued, color: palette[idx] })),
    ...(otherIssued > 0 ? [{ id: "other", label: "Khác", value: otherIssued, color: "var(--muted-foreground)" }] : []),
  ]
  let offset = 0
  const circumference = 2 * Math.PI * 57

  const labels = { overview: "Tổng quan", merchant: "Theo gian hàng", type: "Theo loại voucher" } as const
  const exportDisabled =
    tab === "overview" ||
    (tab === "merchant" && merchantRows.length === 0) ||
    (tab === "type" && totalTypeRow.total === 0)

  const exportBtn = (
    <Button
      disabled={exportDisabled}
      title={tab === "overview" ? "Tab Tổng quan chưa hỗ trợ tải báo cáo" : undefined}
      onClick={() =>
        exportFile("BaoCaoVoucher", () => ({
          [tab === "merchant" ? "Theo gian hàng" : "Theo loại voucher"]:
            tab === "merchant"
              ? sortedMerchants.map(merchantExportData)
              : [...dailyTypeRows, totalTypeRow].map((row) => ({
                  Ngày: row.label,
                  "Voucher theo giờ": row.duration,
                  "Voucher theo tiền": row.amount,
                  "Voucher theo khung giờ": row.window,
                  Tổng: row.total,
                })),
        }))
      }
    >
      <Download size={15} />Tải báo cáo
    </Button>
  )

  const sortHeader = (key: string, label: string, numeric = false) => {
    const active = merchantSortKey === key
    const direction = active ? (merchantSortDesc ? "descending" : "ascending") : "none"
    return (
      <Button
        variant="ghost"
        className={`parking-column-sort ${numeric ? "is-numeric" : ""}`}
        aria-label={`Sắp xếp theo ${label}: ${active && !merchantSortDesc ? "giảm dần" : "tăng dần"}`}
        onClick={() => update({ vbSort: key, vbDir: active && merchantSortDesc ? "asc" : "desc", page: null })}
      >
        {label}
        {direction === "ascending" ? <ArrowUp size={13} /> : direction === "descending" ? <ArrowDown size={13} /> : <ArrowUpDown size={13} />}
      </Button>
    )
  }

  const today = vnToday()
  const benefitHours = Math.floor(stats.benefitMinutes / 60)

  return (
    <div className="voucher-baseline-report">
      {headerActions ? headerActions(exportBtn) : <div className="op-heading-actions voucher-heading-actions">{exportBtn}</div>}

      <VoucherFilters
        state={state}
        page="report"
        access={access}
        params={params}
        update={update}
        leftToolbar={
          <div className="voucher-report-toolbar-left">
            <ParkingTabs
              options={Object.values(labels)}
              value={labels[tab]}
              change={(label) =>
                update({
                  vbReport: Object.keys(labels).find((key) => labels[key as keyof typeof labels] === label)!,
                  page: null,
                  vbSort: null,
                  vbDir: null,
                })
              }
            />
            <span className="voucher-period-label">Từ {date(scope.from)} đến {date(scope.to)}</span>
          </div>
        }
      />

      {tab === "overview" && (
        <>
          <div className="parking-kpis voucher-baseline-kpis" aria-label="Số liệu tổng quan">
            {[
              {
                label: "Tổng voucher phát hành",
                value: fmt(stats.issued),
                hint: scope.to === today ? `+${fmt(stats.today)} hôm nay` : `Từ ${fmt(stats.sourceCount)} hoá đơn`,
                icon: Ticket,
                attention: false,
              },
              {
                label: "Voucher đã sử dụng",
                value: fmt(stats.used),
                hint: `${rate(stats.used, stats.issued)} tỷ lệ`,
                icon: BadgeCheck,
                attention: false,
              },
              {
                label: "Tổng quyền ưu đãi",
                value: `${fmt(benefitHours)} giờ`,
                hint: `≈ ${fmt(stats.benefitMinutes)} phút · ưu đãi tiền ${fmt(stats.benefitAmount)} ₫`,
                icon: Clock,
                attention: false,
              },
              {
                label: "Tổng tiền khấu trừ",
                value: `${fmt(stats.discount)} ₫`,
                hint: "Trong khoảng đã lọc",
                icon: HandCoins,
                attention: false,
              },
              {
                label: "Hết hạn chưa dùng",
                value: fmt(stats.expired),
                hint: `${rate(stats.expired, stats.issued)} tổng phát hành`,
                icon: TimerOff,
                attention: true,
              },
            ].map((item) => {
              const Icon = item.icon
              return (
                <div className={`summary-card ${item.attention ? "voucher-kpi-attention" : ""}`} key={item.label}>
                  <div className="summary-top">
                    <span>{item.label}</span>
                    <Icon size={16} aria-hidden="true" />
                  </div>
                  <div className="summary-value">{item.value}</div>
                  <div className="summary-sub">{item.hint}</div>
                </div>
              )
            })}
          </div>

          <section className="panel parking-chart">
            <div className="parking-chart-header">
              <div>
                <Heading>Biến động voucher theo ngày</Heading>
                <p>Mã phát hành và lượt đã sử dụng mỗi ngày</p>
              </div>
              <TrendingUp size={18} />
            </div>
            <div className="parking-chart-body">
              <div className="parking-legend">
                <span><i style={{ background: palette[0] }} />Phát hành</span>
                <span><i style={{ background: palette[1] }} />Đã sử dụng</span>
              </div>
              <div className="voucher-bar-chart-scroll">
                <div className="voucher-bar-chart" style={{ minWidth: `${Math.max(420, daily.length * 42)}px` }}>
                  <div className="voucher-bar-yaxis" aria-hidden="true">
                    {[1, 0.75, 0.5, 0.25, 0].map((tick) => (
                      <span key={tick}>{fmt(Math.round(chartMax * tick))}</span>
                    ))}
                  </div>
                  <div className="voucher-bar-plot">
                    <div className="voucher-bar-grid" aria-hidden="true">
                      {[0, 1, 2, 3, 4].map((n) => (
                        <div key={n} className="voucher-bar-gridline" />
                      ))}
                    </div>
                    <ul className="voucher-bar-groups" aria-label="Biến động voucher theo ngày">
                      {daily.map((row) => {
                        const dayStr = date(row.day).slice(0, 5)
                        const summary = `${dayStr}: phát hành ${fmt(row.issued)}, đã sử dụng ${fmt(row.used)}`
                        return (
                          <li key={row.day} className="voucher-bar-group" title={summary} aria-label={summary}>
                            <div className="voucher-bar-pair">
                              <div className="voucher-bar-col">
                                {showBarValues && <span className="voucher-bar-val">{row.issued > 0 ? fmt(row.issued) : ""}</span>}
                                <div
                                  className="voucher-bar"
                                  style={{
                                    height: `${chartMax ? (row.issued / chartMax) * 100 : 0}%`,
                                    background: palette[0],
                                  }}
                                />
                              </div>
                              <div className="voucher-bar-col">
                                {showBarValues && <span className="voucher-bar-val">{row.used > 0 ? fmt(row.used) : ""}</span>}
                                <div
                                  className="voucher-bar"
                                  style={{
                                    height: `${chartMax ? (row.used / chartMax) * 100 : 0}%`,
                                    background: palette[1],
                                  }}
                                />
                              </div>
                            </div>
                            <span className="voucher-bar-xlabel">{dayStr}</span>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {tab === "merchant" && (
        <div className="voucher-merchant-report-grid">
          <section className="panel voucher-merchant-table-card">
            <div className="parking-chart-header">
              <Heading>Thống kê theo gian hàng</Heading>
            </div>
            {!sortedMerchants.length ? (
              <div className="parking-empty">Chưa có gian hàng phát hành voucher trong khoảng này</div>
            ) : (
              <>
                <div className="table-scroll parking-table-scroll">
                  <table className="data-table parking-table voucher-grouped-table">
                    <thead>
                      <tr>
                        <th rowSpan={2} className="parking-number">STT</th>
                        <th rowSpan={2}>{sortHeader("groupName", "Gian hàng")}</th>
                        <th rowSpan={2} className="parking-number">{sortHeader("sourceCount", "Số bill", true)}</th>
                        <th rowSpan={2} className="parking-number">{sortHeader("issued", "Phát hành", true)}</th>
                        <th rowSpan={2} className="parking-number">{sortHeader("used", "Đã dùng", true)}</th>
                        <th colSpan={2} className="voucher-grouped-th">Tổng ưu đãi</th>
                        <th rowSpan={2} className="parking-number">{sortHeader("discount", "Khấu trừ", true)}</th>
                        <th rowSpan={2} className="parking-number">{sortHeader("rate", "Tỷ lệ", true)}</th>
                      </tr>
                      <tr>
                        <th className="parking-number">{sortHeader("benefitAmount", "Tiền", true)}</th>
                        <th className="parking-number">{sortHeader("benefitMinutes", "Thời gian", true)}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedMerchants.map((row, idx) => (
                        <tr key={row.merchant.id}>
                          <td className="parking-number">{(mPage - 1) * mSize + idx + 1}</td>
                          <td><span className="revenue-cell" title={row.merchant.name}>{row.merchant.name}</span></td>
                          <td className="parking-number">{fmt(row.sourceCount)}</td>
                          <td className="parking-number"><strong>{fmt(row.issued)}</strong></td>
                          <td className="parking-number">{fmt(row.used)}</td>
                          <td className="parking-number">{row.benefitAmount > 0 ? `${fmt(row.benefitAmount)} ₫` : "—"}</td>
                          <td className="parking-number">{formatMinutes(row.benefitMinutes) || "—"}</td>
                          <td className="parking-number">{`${fmt(row.discount)} ₫`}</td>
                          <td className="parking-number">{rate(row.used, row.issued)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ParkingPagination
                  count={sortedMerchants.length}
                  page={mPage}
                  size={mSize}
                  change={(value) => update({ page: String(value) })}
                  changeSize={(value) => update({ size: String(value), page: null })}
                />
              </>
            )}
          </section>

          <section className="panel parking-chart voucher-merchant-donut-card">
            <div className="parking-chart-header">
              <div>
                <Heading>Phân bố theo gian hàng</Heading>
                <p>Tỷ trọng mã phát hành của 5 gian hàng nhiều nhất</p>
              </div>
            </div>
            <div className="parking-chart-body voucher-merchant-donut-vertical">
              <svg viewBox="0 0 144 144" role="img" aria-label="Phân bố theo gian hàng">
                <circle cx="72" cy="72" r="57" fill="none" stroke="var(--muted)" strokeWidth="17" />
                {donut.map((row) => {
                  const length = stats.issued ? (row.value / stats.issued) * circumference : 0
                  const start = offset
                  offset += length
                  return (
                    <circle
                      key={row.id}
                      cx="72"
                      cy="72"
                      r="57"
                      fill="none"
                      stroke={row.color}
                      strokeWidth="17"
                      transform="rotate(-90 72 72)"
                      strokeDasharray={`${length} ${circumference - length}`}
                      strokeDashoffset={-start}
                    >
                      <title>{`${row.label}: ${fmt(row.value)} (${rate(row.value, stats.issued)})`}</title>
                    </circle>
                  )
                })}
                <text x="72" y="70" textAnchor="middle" className="voucher-ring-total">{fmt(stats.issued)}</text>
                <text x="72" y="87" textAnchor="middle" className="voucher-ring-caption">voucher phát hành</text>
              </svg>
              {donut.length > 0 ? (
                <div className="voucher-merchant-legend">
                  {donut.map((row) => (
                    <div key={row.id}>
                      <i style={{ background: row.color }} />
                      <span title={row.label}>{row.label}</span>
                      <strong>{fmt(row.value)}</strong>
                      <small>{rate(row.value, stats.issued)}</small>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="parking-empty">Chưa có voucher phát hành</p>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === "type" && (
        <>
          <section className="panel parking-detail-panel">
            <Heading>Phân bố theo loại voucher</Heading>
            <p className="parking-chart-note">Số mã phát hành và tỷ trọng trên tổng phát hành</p>
            <ul className="voucher-type-cards">
              {typeRows.map((row, index) => (
                <li key={row.kind} className="voucher-type-card">
                  <div className="voucher-type-card-top">
                    <span className="voucher-type-card-label">
                      <i style={{ background: palette[index] }} />
                      {row.label}
                    </span>
                    <strong>{fmt(row.issued)}</strong>
                  </div>
                  <div className="voucher-type-card-mid">
                    <span>{row.description}</span>
                    <span>{rate(row.issued, stats.issued)}</span>
                  </div>
                  <div className="voucher-type-card-sub">
                    Đã dùng {fmt(row.used)} · tỷ lệ {rate(row.used, row.issued)}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            <div className="parking-chart-header">
              <div>
                <Heading>Báo cáo chi tiết theo ngày</Heading>
                <p>Số mã phát hành mỗi ngày theo loại voucher</p>
              </div>
            </div>
            <ParkingTable
              rows={dailyTypeRows.length ? [...dailyTypeRows, totalTypeRow] : []}
              rowKey={(row) => row.key}
              rowClass={(row) => (row.isTotal ? "voucher-total-row" : "")}
              empty="Chưa có dữ liệu"
              columns={[
                { label: "Ngày", cell: (row) => row.label },
                { label: "Voucher theo giờ", numeric: true, cell: (row) => fmt(row.duration) },
                { label: "Voucher theo tiền", numeric: true, cell: (row) => fmt(row.amount) },
                { label: "Voucher theo khung giờ", numeric: true, cell: (row) => fmt(row.window) },
                { label: "Tổng", numeric: true, cell: (row) => <strong>{fmt(row.total)}</strong> },
              ]}
            />
          </section>
        </>
      )}
    </div>
  )
}
