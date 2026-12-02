import { useState } from "react"
import { DatabaseZap, Search } from "lucide-react"
import { Button, Field, Input, Overlay, Select } from "./ui"
import { customerAreas } from "./customer-location"
import {
  AC_KEYWORD_MAX,
  AC_KEYWORD_MIN,
  AC_PAGE_SIZE,
  searchAcResidents,
} from "./customer-ac"
import type { AcResidentRecord } from "./customer-ac"

interface Props {
  initialAreaId?: string
  initialKeyword?: string
  onSelect: (resident: AcResidentRecord) => void
  onClose: () => void
}

export default function CustomerAcLookupModal({
  initialAreaId,
  initialKeyword = "",
  onSelect,
  onClose,
}: Props) {
  const [areaId, setAreaId] = useState(initialAreaId || customerAreas[0]?.id || "")
  const [draftKeyword, setDraftKeyword] = useState(initialKeyword)
  const [query, setQuery] = useState(
    initialKeyword.trim().length >= AC_KEYWORD_MIN ? initialKeyword.trim() : "",
  )
  const [page, setPage] = useState(1)

  const trimmedDraft = draftKeyword.trim()
  const result = searchAcResidents(areaId, query, page, AC_PAGE_SIZE)

  function submitSearch() {
    setQuery(trimmedDraft)
    setPage(1)
  }

  return (
    <Overlay
      title="Lấy thông tin cư dân từ AC"
      subtitle="Tìm cư dân trên hệ thống kiểm soát ra vào (AC) theo Khu đô thị và mã căn hộ để điền sẵn tên, SĐT, email, CCCD, mô tả và ảnh chính diện. Khu đô thị, tòa, căn hộ, công ty và địa chỉ giữ theo thông tin bạn chọn trên form."
      onClose={onClose}
      footer={
        <Button onClick={onClose}>Đóng</Button>
      }
    >
      <div className="cm-ac-modal">
        <div className="cm-ac-search-row">
          <Field label="Khu đô thị" required>
            <Select
              aria-label="Khu đô thị tra cứu AC"
              value={areaId}
              onChange={(event) => {
                setAreaId(event.target.value)
                setPage(1)
              }}
              options={customerAreas.map((a) => ({
                value: a.id,
                label: `${a.name} (${a.code})`,
              }))}
            />
          </Field>
          <Field label="Mã căn hộ / từ khóa (tối thiểu 3 ký tự)">
            <div className="cm-ac-input-group">
              <Input
                type="search"
                aria-label="Tìm cư dân trên AC"
                maxLength={AC_KEYWORD_MAX}
                value={draftKeyword}
                placeholder="VD: S1.01-1205, SA5-1308, T1-1502…"
                onChange={(event) => setDraftKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                    submitSearch()
                  }
                }}
              />
              <Button variant="primary" onClick={submitSearch} disabled={!areaId || trimmedDraft.length < AC_KEYWORD_MIN}>
                <Search size={14} />
                Tìm trên AC
              </Button>
            </div>
          </Field>
        </div>

        <div className="cm-ac-quick-hints">
          <span>Gợi ý thử nhanh:</span>
          {(areaId === "AREA-SMC"
            ? ["SA5-1308", "GS1-0901", "S3.1"]
            : areaId === "AREA-TMC"
              ? ["T1-1502", "P1-0508"]
              : ["S1.01", "S1.01-1205", "S2.01-0806"]
          ).map((sample) => (
            <Button
              key={sample}
              variant="ghost"
              className="cm-ac-sample-btn"
              onClick={() => {
                setDraftKeyword(sample)
                setQuery(sample)
                setPage(1)
              }}
            >
              {sample}
            </Button>
          ))}
        </div>

        {!query || query.length < AC_KEYWORD_MIN ? (
          <div className="cm-ac-empty">
            <DatabaseZap size={22} />
            <span>Nhập mã căn hộ (tối thiểu 3 ký tự) rồi bấm “Tìm trên AC” để tra cứu cư dân.</span>
          </div>
        ) : !result.rows.length ? (
          <div className="cm-ac-empty">
            <Search size={22} />
            <span>Không tìm thấy cư dân phù hợp trên AC với từ khóa “{query}”.</span>
          </div>
        ) : (
          <>
            <ul className="cm-ac-list">
              {result.rows.map((resident, index) => (
                <li key={resident.userId || `no-id-${index}`}>
                  <div className="cm-ac-resident-info">
                    <strong>{resident.fullName}</strong>
                    <span>
                      Căn hộ: {resident.unitCode}
                      {resident.userId ? ` · Mã AC: ${resident.userId}` : " · Chưa có mã AC"}
                      {resident.phoneNumber ? ` · ${resident.phoneNumber}` : ""}
                      {resident.hasFace ? " · Có ảnh chính diện" : ""}
                    </span>
                  </div>
                  <Button
                    disabled={!resident.userId}
                    title={
                      resident.userId
                        ? "Chọn cư dân này để điền sẵn vào form"
                        : "AC chưa cấp mã cho cư dân này nên không lấy được thông tin chi tiết."
                    }
                    onClick={() => onSelect(resident)}
                  >
                    Chọn
                  </Button>
                </li>
              ))}
            </ul>
            <div className="cm-ac-pagination">
              <span>
                Trang {page} / {result.totalPages} ({result.total} cư dân)
              </span>
              <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Trang trước
              </Button>
              <Button disabled={page >= result.totalPages} onClick={() => setPage((p) => p + 1)}>
                Trang sau
              </Button>
            </div>
          </>
        )}
      </div>
    </Overlay>
  )
}
