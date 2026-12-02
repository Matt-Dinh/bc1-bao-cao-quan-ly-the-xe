import { useState } from "react"
import { Info } from "lucide-react"
import { Button, Field, Input, Overlay, Select, Textarea } from "./ui"
import { fmt } from "./data"
import { allowedSites, parkingVehicles, siteById, vnNow } from "./parking-model"
import type { ParkingAccess, Vehicle } from "./parking-model"
import { excessOrigins, inputTime, timeInput } from "./revenue-model"
import type { ExcessOrigin, ExcessRecord } from "./revenue-model"
import {
  ACCOUNTING_COLUMN_CODES,
  accountingServiceOptions,
  isAccountingSummaryLine,
} from "./revenue-accounting"
import type { AccountingFormLine } from "./revenue-accounting"
import { isPositiveMoney } from "./revenue-operations"
import { money } from "./revenue-tables"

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
                  <td
                    className={`parking-number${line.excess > 0 ? " revenue-accounting-excess" : ""}`}
                    title={
                      line.excess > 0
                        ? "Tiền thừa tiền mặt tại làn bàn thẻ (biên bản nhập CMS hoặc đồng bộ từ SOS App)"
                        : undefined
                    }
                  >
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
          Quy tắc đối chiếu: <strong>Doanh thu (B) = Tổng thanh toán (I) + Thất thu (K) − Tiền thừa (J)</strong>. Cột{" "}
          <strong>Tiền thừa (J)</strong> ghi nhận phần tiền mặt khách trả vượt phí tại làn bàn thẻ (bảo vệ lập biên bản
          nhập CMS hoặc đồng bộ từ SOS App); thanh toán QR luôn khớp số tiền cần thu.
        </span>
      </div>
    </>
  )
}

export function ExcessRecordDialog({
  access,
  defaultSite,
  actor,
  onClose,
  onSubmit,
}: {
  access: ParkingAccess
  defaultSite?: string
  actor: string
  onClose: () => void
  onSubmit: (record: ExcessRecord) => void
}) {
  const sites = allowedSites(access)
  const initialSite = defaultSite && sites.some((s) => s.id === defaultSite) ? defaultSite : sites[0]?.id ?? ""
  const [site, setSite] = useState(initialSite)
  const [atText, setAtText] = useState(() => inputTime(Math.floor(vnNow())))
  const [origin, setOrigin] = useState<ExcessOrigin>("SOS App")
  const [vehicle, setVehicle] = useState<Vehicle>("Xe máy")
  const [serviceName, setServiceName] = useState<string>("Vãng lai xe máy")
  const [plate, setPlate] = useState("")
  const [feeText, setFeeText] = useState("10000")
  const [cashText, setCashText] = useState("20000")
  const [note, setNote] = useState("")
  const [error, setError] = useState("")

  const feeAmount = Number(feeText)
  const cashReceived = Number(cashText)
  const excessAmount =
    Number.isFinite(feeAmount) && Number.isFinite(cashReceived) ? Math.max(0, cashReceived - feeAmount) : 0

  const handleVehicleChange = (nextVehicle: Vehicle) => {
    setVehicle(nextVehicle)
    setServiceName(`Vãng lai ${nextVehicle.toLowerCase()}`)
  }

  const handleSubmit = () => {
    const minute = timeInput(atText)
    if (!site || !sites.some((item) => item.id === site)) {
      setError("Vui lòng chọn bãi xe trong phạm vi quyền.")
      return
    }
    if (!Number.isFinite(minute) || minute > Math.ceil(vnNow()) + 1) {
      setError("Thời điểm phát sinh không hợp lệ hoặc vượt quá hiện tại.")
      return
    }
    if (!Number.isSafeInteger(feeAmount) || feeAmount < 0) {
      setError("Phí cần thu phải là số nguyên không âm.")
      return
    }
    if (!isPositiveMoney(cashReceived) || cashReceived <= feeAmount) {
      setError("Số tiền mặt khách đưa phải lớn hơn phí cần thu để phát sinh tiền thừa.")
      return
    }
    const siteInfo = siteById(site)
    const id = `BBTT-${siteInfo?.estate ?? "VP"}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
    onSubmit({
      id,
      at: minute,
      site,
      vehicle,
      serviceName: serviceName || `Vãng lai ${vehicle.toLowerCase()}`,
      plate: plate.trim().toUpperCase(),
      feeAmount,
      cashReceived,
      excessAmount: cashReceived - feeAmount,
      origin,
      actor: origin === "SOS App" ? `${actor} · SOS App` : actor,
      note: note.trim(),
    })
  }

  return (
    <Overlay
      title="Ghi nhận biên bản tiền thừa"
      subtitle="Áp dụng khi khách trả tiền mặt vượt phí tại làn bàn thẻ (bảo vệ lập biên bản nhập CMS hoặc đồng bộ từ SOS App)."
      onClose={onClose}
      dismissOnBackdrop={false}
      footer={
        <>
          <Button onClick={onClose}>Hủy</Button>
          <Button variant="primary" onClick={handleSubmit}>
            Lưu biên bản tiền thừa
          </Button>
        </>
      }
    >
      <div className="parking-form-grid">
        <Field label="Bãi xe" required>
          <Select
            options={sites.map((item) => ({ value: item.id, label: item.label }))}
            value={site}
            onChange={(event) => setSite(event.target.value)}
          />
        </Field>
        <Field label="Thời điểm phát sinh (GMT+7)" required>
          <Input
            type="datetime-local"
            value={atText}
            onChange={(event) => setAtText(event.target.value)}
          />
        </Field>
        <Field label="Nguồn ghi nhận" required>
          <Select
            options={excessOrigins.map((item) => ({
              value: item,
              label: item === "SOS App" ? "SOS App (đồng bộ từ làn)" : "CMS (bảo vệ nhập biên bản)",
            }))}
            value={origin}
            onChange={(event) => setOrigin(event.target.value as ExcessOrigin)}
          />
        </Field>
        <Field label="Loại phương tiện" required>
          <Select
            options={parkingVehicles.map((item) => ({ value: item, label: item }))}
            value={vehicle}
            onChange={(event) => handleVehicleChange(event.target.value as Vehicle)}
          />
        </Field>
        <Field label="Gói dịch vụ" required>
          <Select
            options={accountingServiceOptions.map((item) => ({ value: item, label: item }))}
            value={serviceName}
            onChange={(event) => setServiceName(event.target.value)}
          />
        </Field>
        <Field label="Biển số xe" hint="Tùy chọn để đối chiếu lượt xe">
          <Input
            maxLength={30}
            placeholder="Ví dụ: 29E1-452.18"
            value={plate}
            onChange={(event) => setPlate(event.target.value)}
          />
        </Field>
        <Field label="Phí cần thanh toán (₫)" required>
          <Input
            type="number"
            min={0}
            step={1000}
            value={feeText}
            onChange={(event) => setFeeText(event.target.value)}
          />
        </Field>
        <Field
          label="Khách đưa tiền mặt (₫)"
          required
          error={error || undefined}
          hint={excessAmount > 0 ? `Tiền thừa ghi nhận: ${money(excessAmount)}` : "Phải lớn hơn phí cần thanh toán"}
        >
          <Input
            type="number"
            min={1000}
            step={1000}
            value={cashText}
            onChange={(event) => setCashText(event.target.value)}
          />
        </Field>
        <Field label="Ghi chú biên bản">
          <Textarea
            maxLength={500}
            placeholder="Ví dụ: Khách không có điện thoại quét QR, thanh toán tiền mặt tại làn bàn thẻ..."
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <span className="character-count">{note.length}/500</span>
        </Field>
      </div>
    </Overlay>
  )
}
