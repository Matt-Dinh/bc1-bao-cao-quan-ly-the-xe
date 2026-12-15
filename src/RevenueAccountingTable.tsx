import { fmt } from "./data"
import {
  ACCOUNTING_COLUMN_CODES,
  REVENUE_LINE_TYPE,
  isAccountingSummaryLine,
} from "./revenue-accounting"
import type { AccountingFormLine } from "./revenue-accounting"

function HeaderCell({ label, code }: { label: string; code: string }) {
  return (
    <span className="revenue-accounting-th">
      <span>{label}</span>
      <span className="revenue-accounting-code">{code}</span>
    </span>
  )
}

export function RevenueAccountingTable({ lines }: { lines: AccountingFormLine[] }) {
  if (!lines.length) {
    return <div className="parking-empty">Không có doanh thu trong khoảng thời gian đã chọn</div>
  }

  return (
    <div className="table-scroll parking-table-scroll">
      <table className="data-table parking-table revenue-accounting-table">
        <thead>
          <tr>
            <th rowSpan={2} className="revenue-accounting-index" scope="col">
              STT
            </th>
            <th rowSpan={2} className="revenue-accounting-service" scope="col">
              Dịch vụ
            </th>
            <th
              rowSpan={2}
              className="parking-number"
              scope="col"
              title="Số lượt gửi xe tính phí, lượt cấp phát thẻ hoặc lượt đặt chỗ trước trong kỳ"
            >
              <HeaderCell label="Số lượt tính phí" code={ACCOUNTING_COLUMN_CODES.quantity} />
            </th>
            <th rowSpan={2} className="parking-number" scope="col">
              <HeaderCell label="Doanh thu" code={ACCOUNTING_COLUMN_CODES.revenue} />
            </th>
            <th colSpan={10} className="revenue-accounting-group" scope="colgroup">
              Hình thức thanh toán
            </th>
            <th colSpan={3} className="revenue-accounting-group" scope="colgroup">
              Tồn
            </th>
          </tr>
          <tr>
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
              <HeaderCell label="Tổng tiền thanh toán" code={ACCOUNTING_COLUMN_CODES.totalPaid} />
            </th>
            <th className="parking-number" scope="col">
              <HeaderCell label="Tiền thừa phát sinh" code={ACCOUNTING_COLUMN_CODES.arisingChange} />
            </th>
            <th className="parking-number" scope="col">
              <HeaderCell label="Tiền thừa luỹ kế" code={ACCOUNTING_COLUMN_CODES.accumulatedChange} />
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => {
            const summary = isAccountingSummaryLine(line)
            const isGrandTotal = line.lineType === REVENUE_LINE_TYPE.TOTAL
            const key = line.serviceId ?? line.lineType
            const cellClass = summary ? "font-semibold" : undefined
            return (
              <tr
                key={key}
                className={
                  isGrandTotal
                    ? "revenue-accounting-total"
                    : summary
                      ? "revenue-accounting-summary"
                      : undefined
                }
              >
                <td className="revenue-accounting-index">{line.index > 0 ? line.index : ""}</td>
                <td className="revenue-accounting-service" title={line.serviceName}>
                  <span className={cellClass}>{line.serviceName}</span>
                </td>
                <td className="parking-number">
                  {isGrandTotal ? "" : <span className={cellClass}>{fmt(line.quantity)}</span>}
                </td>
                <td className="parking-number">
                  {isGrandTotal ? "" : <span className={cellClass}>{fmt(line.revenue)}</span>}
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.cash)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.vpoint)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.payoo)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.bank)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.paymentCard)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.usedChange)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.vfDiscount)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.voucherDiscount)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.manualVoucherDiscount)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.manualVoucherAmount)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.totalPaid)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.arisingChange)}</span>
                </td>
                <td className="parking-number">
                  <span className={cellClass}>{fmt(line.accumulatedChange)}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
