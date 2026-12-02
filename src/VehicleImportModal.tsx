import { useMemo, useRef, useState } from "react"
import { Download, FileSpreadsheet, Upload } from "lucide-react"
import { Badge, Button, Field, Input, Overlay, Select } from "./ui"
import { estates, fmt } from "./data"
import type { OperationState } from "./operations-model"
import {
  VEHICLE_IMPORT_MAX_ROWS,
  applyVehicleImportRows,
  buildVehicleImportDemoRows,
  buildVehicleImportTemplateSheets,
  parseVehicleImportRecords,
  validateVehicleImportRows,
} from "./vehicle-transfer"
import type { VehicleImportRawRow } from "./vehicle-transfer"

const estateOptions = estates.map((e) => ({ value: e.id, label: e.name }))

export default function VehicleImportModal({
  state,
  initialEstate,
  onClose,
  onApplied,
}: {
  state: OperationState
  initialEstate: string
  onClose: () => void
  onApplied: (next: OperationState, summary: string) => void
}) {
  const [estateId, setEstateId] = useState(initialEstate || "")
  const [fileName, setFileName] = useState("")
  const [rawRows, setRawRows] = useState<VehicleImportRawRow[]>([])
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)

  const checked = useMemo(
    () =>
      estateId && rawRows.length
        ? validateVehicleImportRows(state, estateId, rawRows)
        : [],
    [state, estateId, rawRows],
  )
  const validRows = useMemo(() => checked.filter((row) => !row.error), [checked])
  const errorRows = useMemo(() => checked.filter((row) => !!row.error), [checked])
  const createCount = useMemo(
    () => validRows.filter((row) => row.resolvedMode === "Tạo mới").length,
    [validRows],
  )
  const updateCount = useMemo(
    () => validRows.filter((row) => row.resolvedMode === "Cập nhật").length,
    [validRows],
  )

  async function handleFileChange(file: File | null) {
    setFileError("")
    setRawRows([])
    setFileName(file?.name || "")
    if (!file) return
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setFileError("Chỉ hỗ trợ tệp định dạng .xlsx, .xls hoặc .csv.")
      return
    }
    setReading(true)
    try {
      const XLSX = await import("xlsx")
      const buffer = await file.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: "array" })
      const sheetName = workbook.SheetNames[0]
      if (!sheetName) {
        setFileError("Tệp không có trang dữ liệu nào.")
        return
      }
      const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[sheetName],
        { defval: "" },
      )
      const parsed = parseVehicleImportRecords(records)
      if (!parsed.length) {
        setFileError("Không tìm thấy dòng dữ liệu hợp lệ nào trong tệp.")
        return
      }
      if (parsed.length > VEHICLE_IMPORT_MAX_ROWS) {
        setFileError(
          `Tệp vượt quá giới hạn tối đa ${fmt(VEHICLE_IMPORT_MAX_ROWS)} dòng mỗi lần tải lên.`,
        )
        return
      }
      setRawRows(parsed)
    } catch {
      setFileError("Không thể đọc tệp Excel/CSV. Vui lòng kiểm tra lại định dạng tệp.")
    } finally {
      setReading(false)
    }
  }

  async function downloadTemplate() {
    const XLSX = await import("xlsx")
    const wb = XLSX.utils.book_new()
    const targetEstate = estateId || estates[0]?.id || "A"
    const sheets = buildVehicleImportTemplateSheets(state, targetEstate)
    for (const [name, rows] of Object.entries(sheets)) {
      const ws = XLSX.utils.json_to_sheet(rows)
      ws["!cols"] = Object.keys(rows[0] || {}).map(() => ({ wch: 24 }))
      XLSX.utils.book_append_sheet(wb, ws, name)
    }
    XLSX.writeFile(wb, "mau-tai-len-danh-sach-xe.xlsx")
  }

  async function downloadErrors() {
    if (!errorRows.length) return
    const XLSX = await import("xlsx")
    const wb = XLSX.utils.book_new()
    const rows = errorRows.map((row) => ({
      "Dòng trong tệp": row.rowNumber,
      "Thao tác": row.mode || row.resolvedMode,
      "Mã xe": row.code,
      "Biển số": row.plate,
      "Loại phương tiện": row.vehicleType,
      "Hãng xe": row.brand,
      "Màu xe": row.color,
      "Áp dụng voucher": row.useVoucher,
      "Mã thẻ RFID": row.rfid,
      "Ghi chú": row.note,
      "Lý do lỗi": row.error,
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    ws["!cols"] = Object.keys(rows[0] || {}).map(() => ({ wch: 24 }))
    XLSX.utils.book_append_sheet(wb, ws, "DongLoi")
    XLSX.writeFile(wb, "loi-tai-len-danh-sach-xe.xlsx")
  }

  function loadDemoBatch() {
    const targetEstate = estateId || estates[0]?.id || "A"
    if (!estateId) setEstateId(targetEstate)
    setFileError("")
    setFileName("du-lieu-mau-xe.xlsx")
    setRawRows(buildVehicleImportDemoRows(state, targetEstate))
  }

  function confirmImport() {
    if (!estateId || !validRows.length) return
    const result = applyVehicleImportRows(state, estateId, rawRows)
    const parts: string[] = []
    if (result.created) parts.push(`${result.created} thêm mới`)
    if (result.updated) parts.push(`${result.updated} cập nhật`)
    if (result.skipped) parts.push(`${result.skipped} dòng lỗi bỏ qua`)
    onApplied(
      result.state,
      `Đã tải lên ${result.imported}/${checked.length} xe (${parts.join(", ")}).`,
    )
  }

  return (
    <Overlay
      wide
      title="Tải lên danh sách xe"
      subtitle={`Nhập tệp .xlsx hoặc .csv (tối đa ${fmt(VEHICLE_IMPORT_MAX_ROWS)} dòng) theo công ty PnL. Hỗ trợ cả tạo mới (CREATE) và cập nhật theo mã xe (UPDATE).`}
      onClose={onClose}
      dismissOnBackdrop={false}
      footer={
        <>
          <Button onClick={onClose}>Hủy</Button>
          <Button
            variant="primary"
            disabled={!estateId || !validRows.length || reading}
            onClick={confirmImport}
          >
            <Upload size={14} />
            Xác nhận tải lên ({fmt(validRows.length)} xe hợp lệ)
          </Button>
        </>
      }
    >
      <div className="sm-form">
        <div className="sm-form-grid">
          <Field label="Công ty PnL" required hint="Mọi xe trong tệp sẽ thuộc công ty PnL đã chọn.">
            <Select
              aria-label="Công ty PnL tải lên danh sách xe"
              value={estateId}
              onChange={(event) => setEstateId(event.target.value)}
              options={[
                { value: "", label: "Chọn công ty PnL" },
                ...estateOptions,
              ]}
            />
          </Field>
          <Field
            label="Tệp dữ liệu (.xlsx, .csv)"
            required
            hint="Dòng đầu là tiêu đề cột. Các dòng lỗi sẽ không chặn các dòng hợp lệ."
          >
            <Input
              ref={fileInputRef}
              type="file"
              aria-label="Chọn tệp danh sách xe"
              accept=".xlsx,.xls,.csv"
              disabled={!estateId || reading}
              onChange={(event) => {
                void handleFileChange(event.target.files?.[0] ?? null)
              }}
            />
          </Field>
        </div>

        <div className="sm-import-actions">
          <Button onClick={() => void downloadTemplate()}>
            <Download size={14} />
            Tải file mẫu (.xlsx)
          </Button>
          <Button variant="ghost" onClick={loadDemoBatch}>
            <FileSpreadsheet size={14} />
            Nạp dữ liệu mẫu kiểm thử
          </Button>
          {fileName && (
            <span className="sm-import-filename">
              Đang chọn: <strong>{fileName}</strong>
            </span>
          )}
        </div>

        {fileError && (
          <p className="sm-error" role="alert">
            {fileError}
          </p>
        )}

        {checked.length > 0 && (
          <>
            <div className="sm-import-summary">
              <Badge tone="neutral">Tổng {fmt(checked.length)} dòng</Badge>
              <Badge tone="green">Hợp lệ {fmt(validRows.length)}</Badge>
              {createCount > 0 && (
                <Badge tone="green">Tạo mới {fmt(createCount)}</Badge>
              )}
              {updateCount > 0 && (
                <Badge tone="amber">Cập nhật {fmt(updateCount)}</Badge>
              )}
              {errorRows.length > 0 && (
                <Badge tone="red">Lỗi {fmt(errorRows.length)}</Badge>
              )}
              {errorRows.length > 0 && (
                <Button
                  variant="ghost"
                  className="sm-import-error-export"
                  onClick={() => void downloadErrors()}
                >
                  <Download size={13} />
                  Tải dòng lỗi (.xlsx)
                </Button>
              )}
            </div>

            <div className="table-scroll sm-import-preview">
              <table className="data-table sm-separated-table">
                <thead>
                  <tr>
                    <th scope="col">Dòng</th>
                    <th scope="col">Thao tác</th>
                    <th scope="col">Mã xe</th>
                    <th scope="col">Biển số</th>
                    <th scope="col">Loại phương tiện</th>
                    <th scope="col">Hãng xe</th>
                    <th scope="col">Mã thẻ RFID</th>
                    <th scope="col">Kết quả kiểm tra</th>
                  </tr>
                </thead>
                <tbody>
                  {checked.slice(0, 100).map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={row.error ? "sm-import-row-error" : undefined}
                    >
                      <td>{row.rowNumber}</td>
                      <td>{row.resolvedMode}</td>
                      <td>{row.code || "—"}</td>
                      <td>{row.plate || "—"}</td>
                      <td>{row.vehicleTypeLabel}</td>
                      <td>{row.brand || "—"}</td>
                      <td>{row.rfid || "—"}</td>
                      <td className="sm-cell-wrap">
                        {row.error ? (
                          <span className="sm-import-error-text">{row.error}</span>
                        ) : (
                          <Badge tone="green">Hợp lệ</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {checked.length > 100 && (
              <p className="sm-note">
                Đang hiển thị 100 dòng đầu tiên trên tổng số {fmt(checked.length)} dòng.
              </p>
            )}
          </>
        )}
      </div>
    </Overlay>
  )
}
