import { ArrowUpRight } from "lucide-react"
import { fmt } from "./data"
import { ACCOUNTING_COLUMN_CODES } from "./revenue-accounting"
import type { ConsolidatedRevenueMetrics, ConsolidatedRevenueRow } from "./revenue-consolidated"

const CONSOLIDATED_COLUMN_CODES = {
  revenue: "(B1)",
  lostCardFee: "(B2)",
  reservationFee: "(B3)",
  totalPaid: "(J) = (C + D + E + F + G + H + I + M + O)",
  arisingChange: "(K) = (J - B1 - B2 - B3 - H)",
} as const

function HeaderCell({ label, code }: { label: string; code?: string }) {
  return (
    <span className="revenue-accounting-th">
      <span>{label}</span>
      {code ? <span className="revenue-accounting-code">{code}</span> : null}
    </span>
  )
}

function formatZeroMuted(value: number) {
  if (value === 0) {
    return <span className="revenue-zero-cell">0</span>
  }
  return fmt(value)
}

function renderAccountingCells(metrics: ConsolidatedRevenueMetrics, strong = false) {
  const cls = strong ? "font-semibold" : undefined
  return (
    <>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.quantity)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.revenue)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.lostCardFee)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.reservationFee)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.cash)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.vpoint)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.payoo)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.bank)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.paymentCard)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.usedChange)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.vfDiscount)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.voucherDiscount)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.manualVoucherDiscount)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.manualVoucherAmount)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.totalPaid)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.arisingChange)}</span>
      </td>
      <td className="parking-number">
        <span className={cls}>{formatZeroMuted(metrics.accumulatedChange)}</span>
      </td>
    </>
  )
}

export function RevenueConsolidatedTable({
  rows,
  totals,
  onSelectSite,
}: {
  rows: readonly ConsolidatedRevenueRow[]
  totals: ConsolidatedRevenueMetrics
  onSelectSite: (siteId: string) => void
}) {
  if (!rows.length) {
    return <div className="parking-empty">Không có doanh thu trong khoảng thời gian đã chọn</div>
  }

  const regionCount = new Set(rows.map((row) => row.regionCode)).size

  return (
    <>
      <div className="table-scroll parking-table-scroll">
        <table className="data-table parking-table revenue-accounting-table revenue-consolidated-table">
          <thead>
            <tr>
              <th rowSpan={2} className="revenue-accounting-index is-sticky-col is-sticky-1" scope="col">
                STT
              </th>
              <th rowSpan={2} className="revenue-consolidated-region is-sticky-col is-sticky-2" scope="col">
                Vùng
              </th>
              <th rowSpan={2} className="revenue-consolidated-mall is-sticky-col is-sticky-3" scope="col">
                Mã TTTM/Bãi xe
              </th>
              <th rowSpan={2} className="revenue-consolidated-site is-sticky-col is-sticky-4" scope="col">
                Tên TTTM/Bãi xe
              </th>
              <th rowSpan={2} className="revenue-consolidated-date" scope="col">
                Ngày báo cáo
              </th>
              <th rowSpan={2} className="revenue-consolidated-contract" scope="col">
                Số HĐ
              </th>
              <th
                rowSpan={2}
                className="parking-number"
                scope="col"
                title="Tổng số lượt gửi xe tính phí, lượt cấp phát thẻ và lượt đặt chỗ trước trong kỳ"
              >
                <HeaderCell label="Số lượt tính phí" code={ACCOUNTING_COLUMN_CODES.quantity} />
              </th>
              <th colSpan={3} className="revenue-accounting-group" scope="colgroup">
                Doanh thu &amp; Khoản thu
              </th>
              <th colSpan={10} className="revenue-accounting-group" scope="colgroup">
                Hình thức thanh toán
              </th>
              <th colSpan={3} className="revenue-accounting-group" scope="colgroup">
                Tồn
              </th>
            </tr>
            <tr>
              <th
                className="parking-number"
                scope="col"
                title="Doanh thu gửi xe theo các gói dịch vụ (dòng Tổng dịch vụ)"
              >
                <HeaderCell label="Doanh thu dịch vụ" code={CONSOLIDATED_COLUMN_CODES.revenue} />
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Tổng tiền thu phí cấp phát thẻ (dòng Phí cấp phát thẻ)"
              >
                <HeaderCell label="Phí cấp phát thẻ" code={CONSOLIDATED_COLUMN_CODES.lostCardFee} />
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Tổng phí đặt chỗ trước khách thanh toán qua QR (dòng Đặt chỗ trước)"
              >
                <HeaderCell label="Đặt chỗ trước" code={CONSOLIDATED_COLUMN_CODES.reservationFee} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tiền mặt" code={ACCOUNTING_COLUMN_CODES.cash} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Vpoint" code={ACCOUNTING_COLUMN_CODES.vpoint} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Payoo" code={ACCOUNTING_COLUMN_CODES.payoo} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Chuyển khoản" code={ACCOUNTING_COLUMN_CODES.bank} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Thẻ thanh toán" code={ACCOUNTING_COLUMN_CODES.paymentCard} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tiền thừa sử dụng" code={ACCOUNTING_COLUMN_CODES.usedChange} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Miễn / giảm theo chính sách" code={ACCOUNTING_COLUMN_CODES.vfDiscount} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Giảm giá voucher" code={ACCOUNTING_COLUMN_CODES.voucherDiscount} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Vé âm (trừ phí)" code={ACCOUNTING_COLUMN_CODES.manualVoucherDiscount} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Vé âm (mệnh giá)" code={ACCOUNTING_COLUMN_CODES.manualVoucherAmount} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tổng tiền thanh toán" code={CONSOLIDATED_COLUMN_CODES.totalPaid} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tiền thừa phát sinh" code={CONSOLIDATED_COLUMN_CODES.arisingChange} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tiền thừa luỹ kế" code={ACCOUNTING_COLUMN_CODES.accumulatedChange} />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={row.siteId}>
                <td className="revenue-accounting-index is-sticky-col is-sticky-1">{idx + 1}</td>
                <td className="revenue-consolidated-region is-sticky-col is-sticky-2" title={row.regionName}>
                  {row.regionName}
                </td>
                <td className="revenue-consolidated-mall is-sticky-col is-sticky-3">{row.mallCode}</td>
                <td className="revenue-consolidated-site is-sticky-col is-sticky-4">
                  <button
                    type="button"
                    className="revenue-site-drill-btn"
                    onClick={() => onSelectSite(row.siteId)}
                    title={`Xem chi tiết theo từng gói dịch vụ · ${row.siteName}`}
                  >
                    <span className="revenue-site-drill-label">{row.siteName}</span>
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </button>
                  <span className="revenue-site-meta">{row.estateName}</span>
                </td>
                <td className="revenue-consolidated-date">{row.reportDateLabel}</td>
                <td className="revenue-consolidated-contract">{row.contractNumber}</td>
                {renderAccountingCells(row)}
              </tr>
            ))}
            <tr className="revenue-accounting-total">
              <td className="revenue-accounting-index is-sticky-col is-sticky-1" />
              <td className="revenue-consolidated-region is-sticky-col is-sticky-2" />
              <td className="revenue-consolidated-mall is-sticky-col is-sticky-3" />
              <td className="revenue-consolidated-site is-sticky-col is-sticky-4">
                <span className="font-semibold">Tổng cộng</span>
              </td>
              <td className="revenue-consolidated-date" />
              <td className="revenue-consolidated-contract" />
              {renderAccountingCells(totals, true)}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="revenue-consolidated-footer">
        <span>
          {fmt(regionCount)} vùng · {fmt(rows.length)} TTTM/bãi xe
        </span>
        <span>Bấm tên TTTM/bãi xe để xem chi tiết theo từng gói dịch vụ</span>
      </div>
    </>
  )
}
