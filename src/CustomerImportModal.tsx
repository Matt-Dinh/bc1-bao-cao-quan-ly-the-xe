import { useMemo, useRef, useState } from "react"
import { Download, FileSpreadsheet, Sparkles, Upload } from "lucide-react"
import { Badge, Button, Field, Overlay, Select } from "./ui"
import { estates } from "./data"
import type { OperationState } from "./operations-model"
import {
  CUSTOMER_IMPORT_MAX_ROWS,
  buildCustomerImportDemoRows,
  buildCustomerImportErrorRows,
  buildCustomerImportTemplateRows,
  parseCustomerImportRecords,
  validateCustomerImportRows,
} from "./customer-transfer"
import type { CustomerImportRawRow } from "./customer-transfer"

export async function triggerWorkbookDownload(
  sheets: Record<string, Record<string, string>[]>,
  fileName: string,
) {
  const { workbookBytes } = await import("./parking-workbook")
  const bytes = workbookBytes(sheets)
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

interface Props {
  state: OperationState
  defaultEstate?: string
  lockedEstate?: string
  actor: string
  onConfirm: (estateId: string, rows: CustomerImportRawRow[], fileName: string) => void
  onClose: () => void
}

export default function CustomerImportModal({
  state,
  defaultEstate = "",
  lockedEstate = "",
  actor,
  onConfirm,
  onClose,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [estateId, setEstateId] = useState(lockedEstate || defaultEstate || estates[0]?.id || "")
  const [fileName, setFileName] = useState("")
  const [rawRows, setRawRows] = useState<CustomerImportRawRow[]>([])
  const [parseError, setParseError] = useState("")

  const checked = useMemo(
    () => (rawRows.length ? validateCustomerImportRows(state, estateId, rawRows, actor) : []),
    [state, estateId, rawRows, actor],
  )
  const validCount = checked.filter((r) => !r.error).length
  const errorCount = checked.filter((r) => Boolean(r.error)).length

  async function handleFileChange(file?: File) {
    if (!file) return
    setParseError("")
    const lower = file.name.toLowerCase()
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
      setParseError("Chỉ hỗ trợ tệp định dạng .xlsx hoặc .csv.")
      setRawRows([])
      setFileName("")
      return
    }
    try {
      const XLSX = await import("xlsx")
      const buffer = await file.arrayBuffer()
      const book = XLSX.read(buffer, { type: "array" })
      const firstSheet = book.SheetNames[0]
      if (!firstSheet) {
        setParseError("Tệp không có trang dữ liệu.")
        return
      }
      const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[firstSheet], {
        defval: "",
        raw: false,
      })
      if (!records.length) {
        setParseError("Tệp không có dòng dữ liệu nào sau dòng tiêu đề.")
        setRawRows([])
        return
      }
      if (records.length > CUSTOMER_IMPORT_MAX_ROWS) {
        setParseError(`Tệp vượt quá giới hạn ${CUSTOMER_IMPORT_MAX_ROWS.toLocaleString("vi-VN")} dòng mỗi lần tải lên.`)
        setRawRows([])
        return
      }
      const parsed = parseCustomerImportRecords(records)
      if (!parsed.length) {
        setParseError("Không đọc được cột hợp lệ. Vui lòng dùng file mẫu chuẩn 13 cột.")
        setRawRows([])
        return
      }
      setFileName(file.name)
      setRawRows(parsed)
    } catch {
      setParseError("Không đọc được tệp. Tệp có thể bị hỏng hoặc sai định dạng.")
      setRawRows([])
    }
  }

  function downloadTemplate() {
    const targetEstate = estateId || estates[0]?.id || "A"
    const rows = buildCustomerImportTemplateRows(state, targetEstate)
    triggerWorkbookDownload({ "KhachHangMau": rows }, `mau-nhap-khach-hang-${targetEstate}.xlsx`)
  }

  function downloadErrors() {
    const rows = buildCustomerImportErrorRows(checked)
    if (!rows.length) return
    triggerWorkbookDownload({ "DongLoi": rows }, "khach-hang-dong-loi.xlsx")
  }

  function loadDemoRows() {
    const targetEstate = estateId || estates[0]?.id || "A"
    setParseError("")
    setFileName(`du-lieu-mau-khach-hang-${targetEstate}.xlsx`)
    setRawRows(buildCustomerImportDemoRows(state, targetEstate))
  }

  return (
    <Overlay
      wide
      title="Tải lên danh sách khách hàng"
      subtitle="Hỗ trợ file .xlsx hoặc .csv (tối đa 5.000 dòng). Tác vụ chạy nền theo Công ty PnL đã chọn; các dòng hợp lệ sẽ được tạo mới / cập nhật, dòng lỗi được bỏ qua."
      onClose={onClose}
      dismissOnBackdrop={false}
      footer={
        <>
          <Button onClick={onClose}>Hủy</Button>
          <Button
            variant="primary"
            disabled={!estateId || !validCount}
            onClick={() => onConfirm(estateId, rawRows, fileName)}
          >
            <Upload size={14} />
            Xác nhận tải lên ({validCount}/{checked.length} hợp lệ)
          </Button>
        </>
      }
    >
      <div className="cm-import-modal">
        <div className="cm-import-top">
          <Field label="Công ty PnL" required>
            <Select
              aria-label="Công ty PnL tải lên khách hàng"
              disabled={Boolean(lockedEstate)}
              value={estateId}
              onChange={(event) => setEstateId(event.target.value)}
              options={[
                { value: "", label: "Chọn công ty PnL" },
                ...estates.map((e) => ({ value: e.id, label: e.name })),
              ]}
            />
          </Field>
          <div className="cm-import-tools">
            <Button onClick={downloadTemplate} disabled={!estateId}>
              <Download size={14} />
              Tải file mẫu (.xlsx)
            </Button>
            <Button onClick={loadDemoRows} disabled={!estateId}>
              <Sparkles size={14} />
              Nạp dữ liệu mẫu thử
            </Button>
          </div>
        </div>

        <div className="cm-import-drop">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv"
            className="sm-face-file"
            aria-label="Chọn file Excel hoặc CSV khách hàng"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              void handleFileChange(file)
            }}
          />
          <FileSpreadsheet size={24} />
          <div>
            <strong>{fileName || "Chọn tệp .xlsx hoặc .csv danh sách khách hàng"}</strong>
            <span>
              Thứ tự 13 cột chuẩn BE: MODE (CREATE/UPDATE), CODE, NAME, IDENTITY_NUMBER, PHONE_NUMBER, EMAIL, ADDRESS, BLOCK_CODE, UNIT_CODE, DESCRIPTION, CUSTOMER_GROUP, CONTRACT_NUMBER, CONTRACT_EXPIRY.
            </span>
          </div>
          <Button onClick={() => fileRef.current?.click()}>
            <Upload size={14} />
            {fileName ? "Đổi tệp" : "Chọn tệp"}
          </Button>
        </div>

        {parseError && (
          <p className="sm-error" role="alert">
            {parseError}
          </p>
        )}

        {checked.length > 0 && (
          <>
            <div className="cm-import-summary">
              <span>
                Tổng số dòng: <strong>{checked.length}</strong>
              </span>
              <Badge tone="green">Hợp lệ: {validCount}</Badge>
              <Badge tone={errorCount ? "red" : "neutral"}>Lỗi: {errorCount}</Badge>
              {errorCount > 0 && (
                <Button variant="ghost" className="cm-import-err-btn" onClick={downloadErrors}>
                  <Download size={13} />
                  Tải danh sách dòng lỗi
                </Button>
              )}
            </div>
            <div className="table-scroll cm-import-preview">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Dòng</th>
                    <th scope="col">Chế độ</th>
                    <th scope="col">Mã KH</th>
                    <th scope="col">Tên khách hàng</th>
                    <th scope="col">SĐT</th>
                    <th scope="col">Nhóm</th>
                    <th scope="col">Căn hộ</th>
                    <th scope="col">Kiểm tra</th>
                  </tr>
                </thead>
                <tbody>
                  {checked.slice(0, 50).map((row) => (
                    <tr key={`${row.rowNumber}-${row.code}-${row.name}`}>
                      <td>{row.rowNumber}</td>
                      <td>
                        <Badge tone={row.resolvedMode === "Cập nhật" ? "blue" : "green"}>
                          {row.resolvedMode}
                        </Badge>
                      </td>
                      <td>{row.code || "Tự sinh"}</td>
                      <td>{row.name || "—"}</td>
                      <td>{row.phone || "—"}</td>
                      <td>{row.resolvedGroup}</td>
                      <td>{row.apartment || "—"}</td>
                      <td className="sm-cell-wrap">
                        {row.error ? (
                          <span className="cm-import-error-text">{row.error}</span>
                        ) : (
                          <Badge tone="green">Hợp lệ</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Overlay>
  )
}
