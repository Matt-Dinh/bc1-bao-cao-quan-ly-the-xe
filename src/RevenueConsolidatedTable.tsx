import { Fragment } from "react"
import { ArrowUpRight, ChevronDown, ChevronRight, Layers, MapPin } from "lucide-react"
import { fmt } from "./data"
import { money, percentage } from "./revenue-tables"
import type {
  ConsolidatedGroupBy,
  ConsolidatedRevenueGroup,
  ConsolidatedRevenueMetrics,
  ConsolidatedRevenueRow,
} from "./revenue-consolidated"

function formatMoneyDash(value: number) {
  if (value === 0) {
    return <span className="revenue-zero-cell">–</span>
  }
  return fmt(value)
}

function renderMetricCells(metrics: ConsolidatedRevenueMetrics, strong = false) {
  const cls = strong ? "font-semibold" : undefined
  return (
    <>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.transientRevenue)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.vinpearlDeduction)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.negativeTicket)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.excessCash)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.lostCardFee)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.kioskTopup)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.kioskRefund)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.cashTotal)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.qrTotal)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.cashAndQr)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.receivableExclNegative)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatMoneyDash(metrics.actualRevenueInclNegative)}</span>
      </td>
    </>
  )
}

export function RevenueConsolidatedSummaryCards({
  totals,
  rowCount,
  regionCount,
}: {
  totals: ConsolidatedRevenueMetrics
  rowCount: number
  regionCount: number
}) {
  const excessAndLost = totals.excessCash + totals.lostCardFee
  const cards = [
    {
      label: "Doanh thu thực tế (gồm Vé âm)",
      value: money(totals.actualRevenueInclNegative),
      hint: `${fmt(rowCount)} TTTM/bãi xe · ${fmt(regionCount)} vùng`,
    },
    {
      label: "Tiền mặt + QR (nộp SAP)",
      value: money(totals.cashAndQr),
      hint: `Tiền mặt ${money(totals.cashTotal)} · QR ${money(totals.qrTotal)}`,
    },
    {
      label: "Vé âm (công nợ)",
      value: money(totals.negativeTicket),
      hint: `${percentage(totals.negativeTicket, totals.actualRevenueInclNegative)} DT thực tế`,
    },
    {
      label: "Tiền thừa & Mất gãy",
      value: money(excessAndLost),
      hint: `Tiền thừa ${money(totals.excessCash)} · Mất gãy ${money(totals.lostCardFee)}`,
    },
  ]

  return (
    <div className="revenue-summary-kpis">
      {cards.map((card) => (
        <div key={card.label} className="panel summary-card revenue-kpi-card">
          <span className="summary-label">{card.label}</span>
          <strong className="summary-value">{card.value}</strong>
          <span className="summary-hint">{card.hint}</span>
        </div>
      ))}
    </div>
  )
}

export function RevenueConsolidatedTable({
  rows,
  groups,
  totals,
  groupBy,
  collapsedGroups,
  onToggleGroup,
  onSelectSite,
}: {
  rows: readonly ConsolidatedRevenueRow[]
  groups: readonly ConsolidatedRevenueGroup[]
  totals: ConsolidatedRevenueMetrics
  groupBy: ConsolidatedGroupBy
  collapsedGroups: ReadonlySet<string>
  onToggleGroup: (key: string) => void
  onSelectSite: (siteId: string) => void
}) {
  if (!rows.length) {
    return <div className="parking-empty">Không có doanh thu trong khoảng thời gian đã chọn</div>
  }

  const regionCount = new Set(rows.map((row) => row.regionCode)).size
  let rowIndex = 0

  const renderSiteRow = (row: ConsolidatedRevenueRow, grouped: boolean) => {
    rowIndex += 1
    return (
      <tr key={row.siteId}>
        <td className="revenue-accounting-index is-sticky-col is-sticky-1">{rowIndex}</td>
        <td className="revenue-consolidated-model is-sticky-col is-sticky-2">
          <span className="revenue-model-badge">{row.model}</span>
        </td>
        <td className="revenue-consolidated-mall is-sticky-col is-sticky-3">{row.mallCode}</td>
        <td className="revenue-consolidated-site is-sticky-col is-sticky-4">
          <button
            type="button"
            className="revenue-site-drill-btn"
            onClick={() => onSelectSite(row.siteId)}
            title={`Xem Phiếu kế toán chi tiết · ${row.siteName}`}
          >
            <span className="revenue-site-drill-label">{row.siteName}</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </button>
          <span className="revenue-site-meta">
            {grouped ? row.estateName : `${row.regionName} · ${row.estateName}`}
          </span>
        </td>
        <td className="revenue-consolidated-date">{row.reportDateLabel}</td>
        <td className="revenue-consolidated-contract">{row.contractNumber}</td>
        {renderMetricCells(row)}
      </tr>
    )
  }

  return (
    <>
      <div className="table-scroll parking-table-scroll">
        <table className="data-table parking-table revenue-accounting-table revenue-consolidated-table">
          <thead>
            <tr>
              <th rowSpan={2} className="revenue-accounting-index is-sticky-col is-sticky-1" scope="col">
                STT
              </th>
              <th rowSpan={2} className="revenue-consolidated-model is-sticky-col is-sticky-2" scope="col">
                Mô hình
              </th>
              <th rowSpan={2} className="revenue-consolidated-mall is-sticky-col is-sticky-3" scope="col">
                Mã TTTM
              </th>
              <th rowSpan={2} className="revenue-consolidated-site is-sticky-col is-sticky-4" scope="col">
                Tên TTTM / Bãi xe
              </th>
              <th rowSpan={2} className="revenue-consolidated-date" scope="col">
                Ngày báo cáo
              </th>
              <th rowSpan={2} className="revenue-consolidated-contract" scope="col">
                Số HĐ
              </th>
              <th colSpan={7} className="revenue-accounting-group" scope="colgroup">
                Doanh thu vãng lai &amp; Điều chỉnh
              </th>
              <th colSpan={3} className="revenue-accounting-group" scope="colgroup">
                Thanh toán
              </th>
              <th colSpan={2} className="revenue-accounting-group" scope="colgroup">
                Tổng hợp doanh thu
              </th>
            </tr>
            <tr>
              <th
                className="parking-number"
                scope="col"
                title="Tổng doanh thu (vãng lai) thẻ từ và vé giấy"
              >
                DT vãng lai (thẻ từ &amp; vé giấy)
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Số tiền giảm trừ do không thu được của khách hàng Vinpearl"
              >
                Giảm trừ Vinpearl
              </th>
              <th className="parking-number" scope="col">
                Vé âm
              </th>
              <th className="parking-number" scope="col">
                Tiền thừa
              </th>
              <th className="parking-number" scope="col">
                Mất gãy
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Số tiền nạp cây TGX thông minh RC"
              >
                Nạp cây TGX (RC)
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Số tiền cây trả lại trong ngày của xe thông minh (Áp dụng RC)"
              >
                Cây trả lại (RC)
              </th>
              <th className="parking-number" scope="col">
                Tổng tiền mặt
              </th>
              <th className="parking-number" scope="col">
                Tổng tiền QR code
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Tổng tiền mặt + Tổng QR Code"
              >
                Tiền mặt + QR
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Tổng tiền doanh thu phải thu không bao gồm Vé âm"
              >
                DT phải thu (không Vé âm)
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Doanh thu thực tế ghi nhận gồm cả Vé âm"
              >
                DT thực tế (gồm Vé âm)
              </th>
            </tr>
          </thead>
          <tbody>
            {groupBy === "flat"
              ? rows.map((row) => renderSiteRow(row, false))
              : groups.map((group) => {
                  const collapsed = collapsedGroups.has(group.key)
                  const GroupIcon = groupBy === "region" ? MapPin : Layers
                  return (
                    <Fragment key={group.key}>
                      <tr className="revenue-accounting-summary revenue-group-row">
                        <td className="revenue-accounting-index is-sticky-col is-sticky-1" />
                        <td
                          colSpan={3}
                          className="revenue-group-cell is-sticky-col is-sticky-span"
                        >
                          <button
                            type="button"
                            className="revenue-group-toggle"
                            aria-expanded={!collapsed}
                            onClick={() => onToggleGroup(group.key)}
                          >
                            {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                            <GroupIcon size={14} />
                            <span>{group.label}</span>
                            <span className="revenue-group-count">{group.rows.length} bãi</span>
                          </button>
                        </td>
                        <td className="revenue-consolidated-date" />
                        <td className="revenue-consolidated-contract" />
                        {renderMetricCells(group.totals, true)}
                      </tr>
                      {!collapsed ? group.rows.map((row) => renderSiteRow(row, true)) : null}
                    </Fragment>
                  )
                })}
            <tr className="revenue-accounting-total">
              <td className="revenue-accounting-index is-sticky-col is-sticky-1" />
              <td className="is-sticky-col is-sticky-2" />
              <td className="is-sticky-col is-sticky-3" />
              <td className="revenue-consolidated-site is-sticky-col is-sticky-4">
                <span className="font-semibold">Tổng cộng</span>
              </td>
              <td className="revenue-consolidated-date" />
              <td className="revenue-consolidated-contract" />
              {renderMetricCells(totals, true)}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="revenue-consolidated-footer">
        <span>
          {fmt(regionCount)} vùng · {fmt(rows.length)} TTTM/bãi xe
        </span>
        <span>Bấm tên TTTM / bãi xe để xem Phiếu kế toán chi tiết (17 cột)</span>
      </div>
    </>
  )
}
