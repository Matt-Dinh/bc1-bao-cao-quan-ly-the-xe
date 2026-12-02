import { useMemo, useState } from "react"
import { CheckCircle2, Download, FileSpreadsheet, RotateCcw, Search, TriangleAlert } from "lucide-react"
import { Badge, Button, Input, Overlay, Select } from "./ui"
import { date, fmt, normalize } from "./data"
import { money } from "./revenue-tables"
import {
  buildCmsZfi014Entries,
  buildVcr71Zfi014Entries,
  resolveZfi014Entry,
  sapDate,
  summarizeZfi014Entries,
} from "./revenue-zfi014"
import type {
  ResolvedZfi014Entry,
  Zfi014ExportMode,
  Zfi014MallEntry,
  Zfi014MallStatus,
} from "./revenue-zfi014"
import type { LedgerRow, RevenueState } from "./revenue-model"

type FilterTab = "all" | "missing_bcqt" | "free" | "diff30" | "1141" | "1142"

export interface Zfi014DialogResult {
  mode: Zfi014ExportMode
  days: string[]
  entries: Zfi014MallEntry[]
  docCount: number
  totalCashQr: number
}

export function RevenueZfi014Dialog({
  state,
  ledger,
  closedLedger,
  estates,
  closedDays,
  cutoff,
  onClose,
  onExport,
}: {
  state: RevenueState
  ledger: LedgerRow[]
  closedLedger: LedgerRow[]
  estates: string[]
  closedDays: string[]
  cutoff: string
  onClose: () => void
  onExport: (result: Zfi014DialogResult) => void
}) {
  const defaultDay = closedDays[closedDays.length - 1] ?? cutoff
  const [mode, setMode] = useState<Zfi014ExportMode>("vcr71")
  const [selectedDay, setSelectedDay] = useState(defaultDay)
  const [mergeCms, setMergeCms] = useState(true)
  const [tab, setTab] = useState<FilterTab>("all")
  const [query, setQuery] = useState("")
  const [statusOverrides, setStatusOverrides] = useState<Record<string, Zfi014MallStatus>>({})
  const [amountOverrides, setAmountOverrides] = useState<Record<string, number>>({})

  const cmsEntries = useMemo(
    () =>
      buildCmsZfi014Entries({
        state,
        ledger,
        scopedLedger: closedLedger,
        estates,
        days: mode === "cms" ? closedDays : [selectedDay],
      }),
    [state, ledger, closedLedger, estates, closedDays, mode, selectedDay],
  )

  const baseEntries = useMemo<Zfi014MallEntry[]>(() => {
    if (mode === "cms") return cmsEntries
    return buildVcr71Zfi014Entries({
      day: selectedDay,
      cmsEntries,
      mergeCms,
    })
  }, [mode, cmsEntries, selectedDay, mergeCms])

  const entryKey = (entry: Zfi014MallEntry) => `${entry.day}|${entry.mall || entry.estateId || entry.stt}`

  const editedEntries = useMemo<Zfi014MallEntry[]>(
    () =>
      baseEntries.map((entry) => {
        const key = entryKey(entry)
        const nextStatus = statusOverrides[key] ?? entry.status
        const hasAmountEdit = Object.prototype.hasOwnProperty.call(amountOverrides, key)
        const nextT1 = hasAmountEdit ? amountOverrides[key] : entry.t1Amount
        return {
          ...entry,
          status: nextStatus,
          t1Amount: nextStatus === "missing_bcqt" ? null : nextT1,
        }
      }),
    [baseEntries, statusOverrides, amountOverrides],
  )

  const resolved = useMemo<ResolvedZfi014Entry[]>(
    () => editedEntries.map(resolveZfi014Entry),
    [editedEntries],
  )

  const { companies, grand } = useMemo(() => summarizeZfi014Entries(resolved), [resolved])

  const counts = useMemo(
    () => ({
      all: resolved.length,
      missing_bcqt: resolved.filter((r) => r.status === "missing_bcqt").length,
      free: resolved.filter((r) => r.status === "free").length,
      diff30: resolved.filter((r) => r.diffPct !== null && r.diffPct > 30).length,
      c1141: resolved.filter((r) => r.company === "1141").length,
      c1142: resolved.filter((r) => r.company === "1142").length,
    }),
    [resolved],
  )

  const filteredRows = useMemo(() => {
    const q = normalize(query)
    return resolved.filter((row) => {
      if (tab === "missing_bcqt" && row.status !== "missing_bcqt") return false
      if (tab === "free" && row.status !== "free") return false
      if (tab === "diff30" && !(row.diffPct !== null && row.diffPct > 30)) return false
      if (tab === "1141" && row.company !== "1141") return false
      if (tab === "1142" && row.company !== "1142") return false
      if (!q) return true
      return [row.mall, row.name, row.assignmentFormatted, row.contractFormatted, row.company, row.branch]
        .some((field) => normalize(field).includes(q))
    })
  }, [resolved, tab, query])

  const hasOverrides = Object.keys(statusOverrides).length > 0 || Object.keys(amountOverrides).length > 0

  const handleStatusChange = (entry: ResolvedZfi014Entry, next: Zfi014MallStatus) => {
    const key = entryKey(entry)
    setStatusOverrides((prev) => ({ ...prev, [key]: next }))
    if (next === "uploaded" && entry.t1Amount === null) {
      setAmountOverrides((prev) => ({ ...prev, [key]: entry.t2Amount }))
    }
  }

  const handleAmountChange = (entry: ResolvedZfi014Entry, raw: string) => {
    const digits = raw.replace(/\D/g, "")
    const value = digits ? Number(digits) : 0
    const key = entryKey(entry)
    setAmountOverrides((prev) => ({ ...prev, [key]: value }))
    if (entry.status === "missing_bcqt") {
      setStatusOverrides((prev) => ({ ...prev, [key]: "uploaded" }))
    }
  }

  const handleReset = () => {
    setStatusOverrides({})
    setAmountOverrides({})
  }

  const handleDownload = () => {
    onExport({
      mode,
      days: mode === "cms" ? closedDays : [selectedDay],
      entries: editedEntries,
      docCount: grand.docCount,
      totalCashQr: grand.totalCashQr,
    })
  }

  const co1141 = companies.find((c) => c.company === "1141")
  const co1142 = companies.find((c) => c.company === "1142")

  return (
    <Overlay
      wide
      title="Xuất dữ liệu SAP · ZFI014"
      subtitle={`Quy trình 5 bước · Sheet 3.TEMP DO chuẩn định dạng & màu sắc SAP (một file gộp công ty 1141 & 1142) · Ngày chứng từ ${date(selectedDay)} (${sapDate(selectedDay)})`}
      onClose={onClose}
      dismissOnBackdrop={false}
      footer={
        <div className="zfi014-footer">
          <span className="zfi014-footer-note">
            <FileSpreadsheet size={14} />
            Gồm 5 sheet: <strong>3.TEMP DO</strong> (chuẩn SAP · lọc bỏ = 0), <strong>2.data</strong>, <strong>1.so lieu</strong> (F:G = T-1, H:I = T-2), <strong>DS assignment</strong>, <strong>DoiChieu_SAP</strong>
          </span>
          <div className="zfi014-footer-actions">
            <Button onClick={onClose}>Đóng</Button>
            <Button variant="primary" disabled={grand.docCount === 0} onClick={handleDownload}>
              <Download size={15} />
              Xuất dữ liệu SAP ({grand.docCount} chứng từ X1)
            </Button>
          </div>
        </div>
      }
    >
      <div className="zfi014-modal-body">
        <div className="zfi014-controls">
          <div className="revenue-mode-toggle" role="tablist" aria-label="Nguồn số liệu ZFI014">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "vcr71"}
              className={mode === "vcr71" ? "active" : ""}
              onClick={() => {
                setMode("vcr71")
                setTab("all")
              }}
            >
              Đủ 71 TTTM VCR (1141 + 1142)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "cms"}
              className={mode === "cms" ? "active" : ""}
              onClick={() => {
                setMode("cms")
                setTab("all")
              }}
            >
              Theo phạm vi CMS đang lọc ({estates.length} đơn vị)
            </button>
          </div>

          <div className="zfi014-controls-right">
            {mode === "vcr71" && (
              <>
                <label className="zfi014-date-field">
                  <span>Ngày chứng từ (T-1)</span>
                  <Input
                    type="date"
                    max={cutoff}
                    value={selectedDay}
                    onChange={(e) => e.target.value && setSelectedDay(e.target.value)}
                  />
                </label>
                <label className="revenue-toggle">
                  <input
                    type="checkbox"
                    checked={mergeCms}
                    onChange={(e) => setMergeCms(e.target.checked)}
                  />
                  <span>Lấy số T-1 / T-2 trực tiếp từ CMS cho TTTM khớp mã</span>
                </label>
              </>
            )}
            {hasOverrides && (
              <Button onClick={handleReset}>
                <RotateCcw size={14} /> Đặt lại chỉnh sửa
              </Button>
            )}
          </div>
        </div>

        <div className="zfi014-kpi-grid">
          <div className="zfi014-kpi">
            <span>Chứng từ X1 (3.TEMP DO)</span>
            <strong>{fmt(grand.docCount)} CT</strong>
            <small>
              {fmt(grand.lineCount)} dòng hạch toán · bỏ qua {fmt(grand.mallCount - grand.docCount)} TTTM (= 0)
            </small>
          </div>
          <div className="zfi014-kpi">
            <span>Tổng Nợ 1310900000 (TM + QR)</span>
            <strong>{money(grand.totalCashQr)}</strong>
            <small>
              Chưa VAT: {money(grand.totalNet)} · VAT: {money(grand.totalVat)}
            </small>
          </div>
          <div className="zfi014-kpi">
            <span>Công ty 1141</span>
            <strong>{co1141 ? `${fmt(co1141.docCount)} CT` : "0 CT"}</strong>
            <small>{co1141 ? money(co1141.totalCashQr) : "0 ₫"}</small>
          </div>
          <div className="zfi014-kpi">
            <span>Công ty 1142</span>
            <strong>{co1142 ? `${fmt(co1142.docCount)} CT` : "0 CT"}</strong>
            <small>{co1142 ? money(co1142.totalCashQr) : "0 ₫"}</small>
          </div>
        </div>

        <div className="zfi014-filter-bar">
          <div className="zfi014-chips" role="tablist" aria-label="Lọc danh sách TTTM ZFI014">
            <button type="button" className={tab === "all" ? "active" : ""} onClick={() => setTab("all")}>
              Tất cả ({counts.all})
            </button>
            <button type="button" className={tab === "missing_bcqt" ? "active" : ""} onClick={() => setTab("missing_bcqt")}>
              Chưa upload BCQT · lấy T-2 ({counts.missing_bcqt})
            </button>
            <button type="button" className={tab === "free" ? "active" : ""} onClick={() => setTab("free")}>
              Đang miễn phí ({counts.free})
            </button>
            <button type="button" className={tab === "diff30" ? "active" : ""} onClick={() => setTab("diff30")}>
              Lệch &gt; 30% ({counts.diff30})
            </button>
            {counts.c1141 > 0 && (
              <button type="button" className={tab === "1141" ? "active" : ""} onClick={() => setTab("1141")}>
                1141 ({counts.c1141})
              </button>
            )}
            {counts.c1142 > 0 && (
              <button type="button" className={tab === "1142" ? "active" : ""} onClick={() => setTab("1142")}>
                1142 ({counts.c1142})
              </button>
            )}
          </div>
          <div className="zfi014-search">
            <Search size={14} />
            <Input
              placeholder="Tìm mã TTTM, tên TTTM, Assignment..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="parking-table-scroll zfi014-table-wrap">
          <table className="data-table parking-table zfi014-table">
            <thead>
              <tr>
                <th>STT</th>
                <th>Mã TTTM / Tên TTTM</th>
                <th>Công ty / CN</th>
                <th className="num">T-1 (F:G)</th>
                <th className="num">T-2 (H:I)</th>
                <th>Trạng thái BCQT (Bước 3)</th>
                <th className="num">Tổng lập CT</th>
                <th className="num">Chưa VAT</th>
                <th className="num">VAT 10%</th>
                <th>Assignment / HĐ</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="zfi014-empty">
                    Không có TTTM nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const key = entryKey(row)
                  const isFallback = row.status === "missing_bcqt"
                  const isFree = row.status === "free"
                  const bigDiff = row.diffPct !== null && row.diffPct > 30
                  return (
                    <tr
                      key={key}
                      className={
                        isFree
                          ? "zfi014-row-free"
                          : isFallback
                            ? "zfi014-row-fallback"
                            : !row.complete
                              ? "zfi014-row-warn"
                              : ""
                      }
                    >
                      <td className="num">{row.stt}</td>
                      <td>
                        <div className="zfi014-mall-cell">
                          <strong>{row.mall || "Thiếu mã"}</strong>
                          {row.fromCms && <span className="zfi014-cms-tag">CMS</span>}
                          {bigDiff && (
                            <span className="zfi014-diff-tag" title="Chênh lệch > 30% so với T-2">
                              <TriangleAlert size={11} /> {row.diffPct?.toFixed(0)}%
                            </span>
                          )}
                        </div>
                        <div className="zfi014-mall-name">{row.name}</div>
                      </td>
                      <td>
                        <Badge tone={row.company === "1141" ? "blue" : "neutral"}>{row.company || "—"}</Badge>
                        <div className="zfi014-sub">{row.branch || "—"}</div>
                      </td>
                      <td className="num">
                        {isFallback ? (
                          <span className="zfi014-missing-t1">Chưa upload</span>
                        ) : (
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Số T-1 của ${row.mall}`}
                            className="zfi014-amount-input"
                            value={row.t1Amount ? fmt(row.t1Amount) : "0"}
                            onChange={(e) => handleAmountChange(row, e.target.value)}
                          />
                        )}
                      </td>
                      <td className="num">{money(row.t2Amount)}</td>
                      <td>
                        <Select
                          aria-label={`Trạng thái BCQT của ${row.mall}`}
                          className="zfi014-status-select"
                          value={row.status}
                          onChange={(e) => handleStatusChange(row, e.target.value as Zfi014MallStatus)}
                          options={[
                            { value: "uploaded", label: "Có số T-1" },
                            { value: "missing_bcqt", label: "Chưa upload BCQT → tạm lấy T-2" },
                            { value: "free", label: "Đang miễn phí → 0 ₫ (không lập CT)" },
                          ]}
                        />
                      </td>
                      <td className="num">
                        {row.willPost ? (
                          <strong>{money(row.effectiveTotal)}</strong>
                        ) : (
                          <span className="zfi014-skip">0 ₫ · bỏ qua</span>
                        )}
                      </td>
                      <td className="num">{row.willPost ? money(row.net) : "—"}</td>
                      <td className="num">{row.willPost ? money(row.vatAmount) : "—"}</td>
                      <td>
                        <div className="zfi014-assign">{row.assignmentFormatted || "Thiếu"}</div>
                        <div className="zfi014-sub">HĐ: {row.contractFormatted || "—"} · Loại 9</div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="zfi014-verify-bar">
          <CheckCircle2 size={15} />
          <span>
            Kiểm tra hạch toán cân đối: <strong>Key 01 Nợ KH 300001749 (TK 1310900000)</strong> = {money(grand.totalCashQr)}
            {" · "}
            <strong>Key 50 Có 5117502702 (O4)</strong> = {money(grand.totalNet)}
            {" · "}
            <strong>Key 50 Có 3331100000 (O4)</strong> = {money(grand.totalVat)}
            {" · "}
            Chênh lệch: <strong>{money(grand.totalCashQr - grand.totalNet - grand.totalVat)}</strong>
          </span>
        </div>
      </div>
    </Overlay>
  )
}
