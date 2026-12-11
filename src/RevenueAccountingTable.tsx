import { Info } from "lucide-react"
import { fmt } from "./data"
import {
  ACCOUNTING_COLUMN_CODES,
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
    <>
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
              <th rowSpan={2} className="parking-number" scope="col">
                <HeaderCell label="Số lượng" code={ACCOUNTING_COLUMN_CODES.quantity} />
              </th>
              <th rowSpan={2} className="parking-number" scope="col">
                <HeaderCell label="Doanh thu (₫)" code={ACCOUNTING_COLUMN_CODES.revenue} />
              </th>
              <th rowSpan={2} className="parking-number" scope="col">
                <HeaderCell label="Miễn / giảm (₫)" code={ACCOUNTING_COLUMN_CODES.reduction} />
              </th>
              <th colSpan={5} className="revenue-accounting-group" scope="colgroup">
                Hình thức thanh toán &amp; công nợ
              </th>
              <th colSpan={3} className="revenue-accounting-group" scope="colgroup">
                Tổng hợp &amp; đối soát
              </th>
            </tr>
            <tr>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tiền mặt (₫)" code={ACCOUNTING_COLUMN_CODES.cash} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="QR (₫)" code={ACCOUNTING_COLUMN_CODES.qr} />
              </th>
              <th
                className="parking-number"
                scope="col"
                title="Thanh toán qua ví VSmartPay (bao gồm đặt chỗ trước)"
              >
                <HeaderCell label="VSmartPay (₫)" code={ACCOUNTING_COLUMN_CODES.wallet} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="VinClub (₫)" code={ACCOUNTING_COLUMN_CODES.vinclub} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Voucher (₫)" code={ACCOUNTING_COLUMN_CODES.voucher} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tổng thanh toán (₫)" code={ACCOUNTING_COLUMN_CODES.totalPaid} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Tiền thừa (₫)" code={ACCOUNTING_COLUMN_CODES.excess} />
              </th>
              <th className="parking-number" scope="col">
                <HeaderCell label="Thất thu (₫)" code={ACCOUNTING_COLUMN_CODES.lost} />
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const summary = isAccountingSummaryLine(line)
              const isGrandTotal = line.lineType === "TOTAL"
              const key = line.lineType === "SERVICE" ? `service:${line.serviceName}` : line.lineType
              return (
                <tr
                  key={key}
                  className={
                    isGrandTotal
                      ? "revenue-accounting-total"
                      : summary
                        ? "revenue-accounting-summary"
                        : line.lineType === "RESERVATION" || line.lineType === "LOST_CARD"
                          ? "revenue-accounting-special"
                          : undefined
                  }
                >
                  <td className="revenue-accounting-index">{line.index > 0 ? line.index : ""}</td>
                  <td className="revenue-accounting-service">{line.serviceName}</td>
                  <td className="parking-number">{isGrandTotal ? "" : fmt(line.quantity)}</td>
                  <td className="parking-number">{fmt(line.revenue)}</td>
                  <td className="parking-number">{fmt(line.reduction)}</td>
                  <td className="parking-number">{fmt(line.cash)}</td>
                  <td className="parking-number">{fmt(line.qr)}</td>
                  <td className="parking-number">{fmt(line.wallet)}</td>
                  <td className="parking-number">{fmt(line.vinclub)}</td>
                  <td className="parking-number">{fmt(line.voucher)}</td>
                  <td className="parking-number">{fmt(line.totalPaid)}</td>
                  <td className={`parking-number${line.excess > 0 ? " revenue-accounting-excess" : ""}`}>
                    {fmt(line.excess)}
                  </td>
                  <td className={`parking-number${line.lost > 0 ? " revenue-accounting-lost" : ""}`}>
                    {fmt(line.lost)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="revenue-accounting-footnote">
        <Info size={14} />
        <span>
          Quy tắc đối chiếu: <strong>Tổng thanh toán (I) = D + E + F + G + H</strong> ·{" "}
          <strong>Doanh thu (B) = Tổng thanh toán (I) + Thất thu (K) − Tiền thừa (J)</strong>.
        </span>
      </div>
    </>
  )
}
