import { useState } from "react"
import { History } from "lucide-react"
import { Badge, Button, Field, Overlay, Select } from "./ui"
import type { CustomerChangeAction, CustomerChangeEntry } from "./subscription-model"

const actionTone = (action: CustomerChangeAction) =>
  action === "Tạo mới" || action === "Kích hoạt" || action === "Đồng bộ từ AC"
    ? "green"
    : action === "Ngừng hoạt động"
      ? "red"
      : action === "Nhập từ tệp" || action === "Chụp khuôn mặt"
        ? "blue"
        : "amber"

const formatAuditTime = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "—"

interface Props {
  customerName: string
  customerCode: string
  entries: CustomerChangeEntry[]
  onClose: () => void
}

export default function CustomerAuditDrawer({
  customerName,
  customerCode,
  entries,
  onClose,
}: Props) {
  const [filterAction, setFilterAction] = useState("")
  const actions = Array.from(new Set(entries.map((item) => item.action)))
  const visible = filterAction
    ? entries.filter((item) => item.action === filterAction)
    : entries

  return (
    <Overlay
      drawer
      title="Lịch sử thay đổi khách hàng"
      subtitle={`${customerName} (${customerCode}) · ${entries.length} bản ghi`}
      onClose={onClose}
      footer={<Button onClick={onClose}>Đóng</Button>}
    >
      <div className="cm-audit-drawer">
        <Field label="Lọc theo thao tác">
          <Select
            aria-label="Lọc thao tác lịch sử khách hàng"
            value={filterAction}
            onChange={(event) => setFilterAction(event.target.value)}
            options={[
              { value: "", label: `Tất cả thao tác (${entries.length})` },
              ...actions.map((action) => ({ value: action, label: action })),
            ]}
          />
        </Field>

        {!visible.length ? (
          <div className="sm-empty">
            <History size={22} />
            <strong>Chưa có lịch sử phù hợp</strong>
          </div>
        ) : (
          <ol className="cm-audit-timeline">
            {visible.map((entry) => (
              <li key={entry.id} className="cm-audit-item">
                <div className="cm-audit-item-head">
                  <Badge tone={actionTone(entry.action)}>{entry.action}</Badge>
                  <span className="cm-audit-meta">
                    <strong>{entry.actor}</strong> · {formatAuditTime(entry.at)}
                  </span>
                </div>
                {entry.reason && <p className="cm-audit-reason">{entry.reason}</p>}
                {entry.changes.length > 0 && (
                  <div className="cm-audit-diff-list">
                    {entry.changes.map((diff, idx) => (
                      <div key={`${entry.id}-${idx}`} className="cm-audit-diff-row">
                        <span className="cm-audit-field">{diff.field}</span>
                        <div className="cm-audit-values">
                          <span className="cm-audit-before">{diff.before}</span>
                          <span aria-hidden="true">→</span>
                          <strong className="cm-audit-after">{diff.after}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Overlay>
  )
}
