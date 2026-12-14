import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import {
  ArrowLeft,
  Ban,
  History,
  Info,
  ListFilter,
  Pencil,
  Plus,
  Search,
  TriangleAlert,
  Upload,
} from "lucide-react"
import CardLookupMultiFilter from "./CardLookupMultiFilter"
import {
  VPActiveFilters,
  VPChipMultiSelect,
  VPChipSingleSelect,
  VPFilterSheet,
  VPSearchInput,
  VPToolbar,
} from "./FilterUI"
import type { VPActiveFilterChip } from "./FilterUI"
import {
  Badge,
  Button,
  Field,
  Form,
  Heading,
  Input,
  Label,
  Overlay,
  Select,
  Textarea,
} from "./ui"
import { date, estates, fmt, normalize } from "./data"
import {
  allowedSites,
  canConfigure,
  canDeclare,
  canExport,
  declarationStatus,
  effectiveEnd,
  minuteIso,
  parkingVehicles,
  shiftDay,
  siteById,
  supportsCharging,
  vnNow,
  vnToday,
} from "./parking-model"
import type {
  Audit,
  Declaration,
  DeclarationKind,
  ParkingAccess,
  ParkingSettings,
} from "./parking-model"
import {
  canEditRecord,
  declarationLabels,
  declarationScope,
  editDraft,
  fromDraft,
  newDraft,
  planWarning,
  validateDeclaration,
} from "./parking-declarations"
import type { DeclarationDraft } from "./parking-declarations"
import {
  allOption,
  ExportButton,
  NoMatches,
  numberText,
  pageNumber,
  pageSize,
  ParkingHeading,
  ParkingPagination,
  ParkingTable,
  ParkingTabs,
  TextLink,
} from "./parking-ui"
import type {
  ExportParking,
  ExportRow,
  TableColumn,
  UpdateParams,
} from "./parking-ui"

const operationalTabs: DeclarationKind[] = ["capacities", "plans", "schedules"]
const configTabs: DeclarationKind[] = ["thresholds"]
const statuses = ["Đang áp dụng", "Sắp áp dụng", "Hết hiệu lực", "Đã hủy"]
const splitParam = (value: string) => value ? value.split("|").filter(Boolean) : []
const excelColumns: Record<"capacities" | "plans", string[]> = {
  capacities: [
    "Mã bãi",
    "Loại xe",
    "Ngày áp dụng",
    "Quy hoạch",
    "Kế hoạch",
    "Thực tế",
    "Chỗ sạc",
  ],
  plans: ["Mã bãi", "Loại xe", "Ngày áp dụng", "Tháng", "Giờ đỗ kế hoạch"],
}
type BatchRow = {
  index: number
  cells: ExportRow
  draft: DeclarationDraft
  status: "Hợp lệ" | "Lỗi dữ liệu" | "Trùng lặp"
  message: string
}
type Editing = {
  draft: DeclarationDraft
  original?: Declaration
  baseline: string
}
interface Props {
  configuration: boolean
  settings: ParkingSettings
  params: URLSearchParams
  update: UpdateParams
  access: ParkingAccess
  actor: string
  cutoff: string
  exportFile: ExportParking
  save: (change: (latest: ParkingSettings) => ParkingSettings) => boolean
  onDirty: (dirty: boolean) => void
  notify: (message: string) => void
}
export default function ParkingDeclarations({
  configuration,
  settings,
  params,
  update,
  access,
  actor,
  cutoff,
  exportFile,
  save,
  onDirty,
  notify,
}: Props) {
  const tabs = configuration ? configTabs : operationalTabs
  const kind = tabs.find((tab) => tab === params.get("configTab")) ?? tabs[0]
  const editable = configuration ? canConfigure(access) : canDeclare(access)
  const [editor, setEditor] = useState<Editing | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [cancel, setCancel] = useState<Declaration | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [upload, setUpload] = useState(false)
  const [batch, setBatch] = useState<BatchRow[]>([])
  const [uploadError, setUploadError] = useState("")
  const [reading, setReading] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [historyPage, setHistoryPage] = useState(1)
  const [historySize, setHistorySize] = useState(20)
  const today = vnToday()
  const tomorrow = shiftDay(today, 1)
  const estate = params.get("configEstate") || ""
  const site = params.get("configSite") || ""
  const search = params.get("q")?.slice(0, 100) || ""
  const status = params.get("configStatus") || ""
  const vehicle = params.get("configVehicle") || ""
  const [filterDraft, setFilterDraft] = useState({ estate, site, search, status, vehicle })
  const [filterOpen, setFilterOpen] = useState(false)
  useEffect(() => setFilterDraft({ estate, site, search, status, vehicle }), [estate, site, search, status, vehicle])
  const pendingFilters = Object.entries({ estate, site, search, status, vehicle }).some(([key, value]) => filterDraft[key as keyof typeof filterDraft] !== value)
  const setFilter = (key: keyof typeof filterDraft, value: string) => setFilterDraft((current) => ({
    ...current, [key]: value, ...(key === "estate" ? { site: "" } : {}),
  }))
  const title = configuration ? "Tham số chỗ đỗ" : "Sức chứa và kế hoạch bãi xe"
  const estateOptions = estates.filter(
    (row) => !access.estate || row.id === access.estate,
  )
  const sites = allowedSites(access)
  const dirty = !!editor && JSON.stringify(editor.draft) !== editor.baseline
  const uploadDirty = upload && !!selectedFile
  useEffect(() => {
    onDirty(dirty || uploadDirty)
    return () => onDirty(false)
  }, [dirty, uploadDirty, onDirty])
  const close = () => {
    if (dirty || uploadDirty) setDiscard(true)
    else {
      setEditor(null)
      setUpload(false)
    }
  }
  const start = (row?: Declaration) => {
    const draft = row
      ? editDraft(row)
      : newDraft(
          site || sites.filter((item) => !estate || item.estate === estate)[0]?.id,
          estate || access.estate,
        )
    setSubmitted(false)
    setEditor({ draft, original: row, baseline: JSON.stringify(draft) })
    if (kind === "schedules") window.scrollTo(0, 0)
  }
  const draft = editor?.draft
  const set = <K extends keyof DeclarationDraft,>(
    key: K,
    value: DeclarationDraft[K],
  ) =>
    setEditor(
      (current) =>
        current && { ...current, draft: { ...current.draft, [key]: value } },
    )
  const errors = draft
    ? validateDeclaration(
        kind,
        draft,
        settings,
        access,
        editor?.original?.id,
        today,
      )
    : {}
  const warning = kind === "plans" && draft ? planWarning(draft, settings) : ""
  const estateList = splitParam(estate)
  const statusList = splitParam(status)
  const scope = (row: Declaration) => {
    const id = declarationScope(row)
    return (
      (!id || !access.estate || id === access.estate) &&
      (!id || !estateList.length || estateList.includes(id)) &&
      (!site || !("site" in row && row.site) || row.site === site)
    )
  }
  const label = (row: Declaration) =>
    "site" in row && row.site
      ? (siteById(row.site)?.label ?? "—")
      : "estate" in row
        ? (estates.find((item) => item.id === row.estate)?.name ?? "—")
        : "name" in row
          ? row.name
          : "—"
  const searchTarget = (row: Declaration) =>
    "estate" in row
      ? `${label(row)} ${estates.find((item) => item.id === row.estate)?.code ?? ""} ${row.note}`
      : label(row)
  const collection: Declaration[] = settings[kind]
  const rows = collection
    .filter(
      (row) =>
        scope(row) &&
        (!statusList.length || statusList.includes(declarationStatus(row, collection, today))) &&
        (!vehicle || !("vehicle" in row) || row.vehicle === vehicle) &&
        (!search || normalize(searchTarget(row)).includes(normalize(search))),
    )
    .sort(
      (a, b) =>
        label(a).localeCompare(label(b), "vi") ||
        b.effective.localeCompare(a.effective),
    )
  const size = pageSize(params.get("size")),
    page = pageNumber(params.get("page"), rows.length, size)
  const changeEntry = (
    latest: ParkingSettings,
    next: Declaration,
    action: string,
    before?: Declaration,
  ) => {
    const history: Audit = {
      id: crypto.randomUUID(),
      at: next.updated,
      actor,
      action,
      scope: declarationScope(next),
      detail: label(next),
      kind,
      before,
      after: next,
    }
    return {
      ...latest,
      [kind]: [...latest[kind].filter((row) => row.id !== next.id), next],
      history: [history, ...latest.history],
    }
  }
  const ensureCurrent = (latest: ParkingSettings, row: Declaration) => {
    const previous = latest[kind].find((item) => item.id === row.id)
    if (
      JSON.stringify(previous) !== JSON.stringify(row) ||
      !canEditRecord(kind, row, latest, access)
    )
      throw new Error("Dữ liệu đã được người khác cập nhật, vui lòng tải lại.")
  }
  const saveEditor = () => {
    if (!editor) return
    setSubmitted(true)
    if (Object.keys(errors).length) return
    const success = save((latest) => {
      if (editor.original) ensureCurrent(latest, editor.original)
      const problems = validateDeclaration(
        kind,
        editor.draft,
        latest,
        access,
        editor.original?.id,
      )
      if (Object.keys(problems).length)
        throw new Error(
          "Dữ liệu đã được người khác cập nhật, vui lòng tải lại.",
        )
      const next = fromDraft(
        kind,
        editor.draft,
        actor,
        minuteIso(vnNow()),
        editor.original?.id ?? crypto.randomUUID(),
      )
      return changeEntry(
        latest,
        next,
        editor.original ? "Sửa khai báo" : "Thêm khai báo",
        editor.original,
      )
    })
    if (success) {
      setEditor(null)
      notify("Đã lưu khai báo.")
    }
  }
  const cancelRecord = () => {
    if (!cancel) return
    const success = save((latest) => {
      ensureCurrent(latest, cancel)
      return changeEntry(
        latest,
        { ...cancel, actor, updated: minuteIso(vnNow()), canceled: true },
        "Hủy khai báo",
        cancel,
      )
    })
    if (success) notify("Đã hủy khai báo.")
    setCancel(null)
  }
  const textField = (
    key: keyof DeclarationDraft,
    title: string,
    type = "text",
    maxLength?: number,
  ) =>
    draft && (
      <Field label={title} required error={submitted ? errors[key] : undefined}>
        <Input
          aria-label={title}
          type={type}
          value={String(draft[key])}
          min={
            type === "number"
              ? 0
              : key === "effective" && kind !== "holidays"
                ? tomorrow
                : undefined
          }
          step={type === "number" ? 1 : undefined}
          maxLength={maxLength}
          onChange={(e) => set(key, e.target.value)}
        />
      </Field>
    )
  const fields = draft && (
    <div className="parking-form-grid">
      {!configuration && (
        <Field
          label="Bãi xe"
          required
          error={submitted ? errors.site : undefined}
        >
          <Select
            value={draft.site}
            options={[
              allOption("Chọn bãi xe"),
              ...sites.map((site) => ({ value: site.id, label: site.label })),
            ]}
            onChange={(e) => set("site", e.target.value)}
          />
        </Field>
      )}
      {(kind === "capacities" || kind === "plans") && (
        <Field
          label="Loại xe"
          required
          error={submitted ? errors.vehicle : undefined}
        >
          <Select
            value={draft.vehicle}
            options={parkingVehicles.slice(0, 3)}
            onChange={(e) =>
              set("vehicle", e.target.value as DeclarationDraft["vehicle"])
            }
          />
        </Field>
      )}
      {kind === "thresholds" && (
        <Field
          label="Công ty PnL"
          required
          error={submitted ? errors.estate : undefined}
        >
          <Select
            value={draft.estate}
            options={[
              allOption("Chọn công ty PnL"),
              ...estateOptions.map((item) => ({
                value: item.id,
                label: item.name,
              })),
            ]}
            onChange={(e) => set("estate", e.target.value)}
          />
        </Field>
      )}
      {kind === "capacities" && (
        <>
          {textField("design", "Chỗ quy hoạch", "number")}
          {textField("planned", "Chỗ kế hoạch", "number")}
          {textField("actual", "Chỗ thực tế", "number")}
          {supportsCharging(draft.vehicle) &&
            textField("charging", "Trong đó chỗ sạc", "number")}
        </>
      )}
      {kind === "plans" && (
        <>
          <Field
            label="Tháng kế hoạch"
            required
            error={submitted ? errors.month : undefined}
          >
            <Input
              aria-label="Tháng kế hoạch"
              type="month"
              min={tomorrow.slice(0, 7)}
              value={draft.month}
              onChange={(e) => {
                const month = e.target.value
                const effective = `${month}-01`
                setEditor({
                  ...editor!,
                  draft: {
                    ...draft,
                    month,
                    effective: effective < tomorrow ? tomorrow : effective,
                  },
                })
              }}
            />
          </Field>
          {textField("hours", "Giờ đỗ kế hoạch", "number")}
        </>
      )}
      {kind === "schedules" && (
        <>
          {textField("from", "Bắt đầu khai thác", "time")}
          {textField("to", "Kết thúc khai thác", "time")}
        </>
      )}
      {kind === "thresholds" && (
        <>
          {textField("hours", "Ngưỡng tồn bất thường (giờ)", "number")}
        </>
      )}
      {kind === "holidays" && textField("name", "Tên ngày lễ tết", "text", 255)}
      {textField(
        "effective",
        kind === "holidays" ? "Ngày lễ" : "Áp dụng từ",
        "date",
      )}
      {kind === "holidays" && (
        <Label className="op-check">
          <Input
            type="checkbox"
            checked={draft.substitute}
            onChange={(e) => set("substitute", e.target.checked)}
          />
          Ngày nghỉ bù
        </Label>
      )}
      {kind === "thresholds" && (
        <div className="op-full">
          <Field label="Ghi chú" error={submitted ? errors.note : undefined}>
            <Textarea
              rows={3}
              maxLength={500}
              value={draft.note}
              onChange={(e) => set("note", e.target.value)}
            />
            <span className="character-count">{draft.note.length}/500</span>
          </Field>
        </div>
      )}
      {submitted && (errors.duplicate || errors.permission) && (
        <p className="field-message op-full" role="alert">
          {errors.duplicate || errors.permission}
        </p>
      )}
      {warning && (
        <p className="parking-banner warning op-full">
          <TriangleAlert size={16} />
          {warning}
        </p>
      )}
    </div>
  )
  const footer = (
    <>
      <Button onClick={close}>Hủy</Button>
      <Button variant="primary" onClick={saveEditor}>
        Lưu
      </Button>
    </>
  )
  const editorTitle = `${
    editor?.original ? "Sửa" : "Khai báo"
  } ${declarationLabels[kind].toLowerCase()}`
  const saveForm = (e: React.FormEvent) => {
    e.preventDefault()
    saveEditor()
  }
  if (editor && draft && kind === "schedules")
    return (
      <div>
        <ParkingHeading
          title={editorTitle}
          group="Quản lý chỗ đỗ / Sức chứa và kế hoạch bãi xe"
          cutoff={cutoff}
          actions={
            <Button onClick={close}>
              <ArrowLeft size={15} /> Quay lại
            </Button>
          }
        />
        <Form onSubmit={saveForm}>
          <section className="panel parking-detail-panel">
            <Heading>Giờ khai thác</Heading>
            {fields}
          </section>
          <section className="panel parking-detail-panel">
            <div className="parking-toolbar">
              <Heading>Ca trực</Heading>
              <Button
                disabled={draft.shifts.length >= 4}
                onClick={() =>
                  set("shifts", [
                    ...draft.shifts,
                    {
                      name: `Ca ${draft.shifts.length + 1}`,
                      from: draft.shifts[draft.shifts.length - 1].to,
                      to: "",
                    },
                  ])
                }
              >
                <Plus size={15} /> Thêm ca
              </Button>
            </div>
            <p className="muted">
              Khai báo 1–4 ca nối tiếp và phủ đủ 24 giờ. Ca qua nửa đêm thuộc
              ngày bắt đầu ca.
            </p>
            {draft.shifts.map((shift, index) => (
              <div className="parking-shift-fields" key={index}>
                {(["name", "from", "to"] as const).map((key, column) => (
                  <Field
                    label={["Tên ca", "Bắt đầu", "Kết thúc"][column]}
                    required
                    key={key}
                  >
                    <Input
                      type={key === "name" ? "text" : "time"}
                      maxLength={key === "name" ? 100 : undefined}
                      value={shift[key]}
                      onChange={(e) =>
                        set(
                          "shifts",
                          draft.shifts.map((item, row) =>
                            row === index
                              ? { ...item, [key]: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </Field>
                ))}
                <Button
                  disabled={draft.shifts.length <= 1}
                  onClick={() =>
                    set(
                      "shifts",
                      draft.shifts.filter((_, row) => row !== index),
                    )
                  }
                >
                  Bỏ ca
                </Button>
              </div>
            ))}
            {submitted && errors.shifts && (
              <p className="field-message" role="alert">
                {errors.shifts}
              </p>
            )}
          </section>
          <div className="parking-actions parking-form-footer">{footer}</div>
        </Form>
        {discard && (
          <Discard
            onStay={() => setDiscard(false)}
            onLeave={() => {
              setDiscard(false)
              setEditor(null)
            }}
          />
        )}
      </div>
    )

  const exportData = (row: Declaration): ExportRow => {
    const until = effectiveEnd(row, collection)
    const values =
      "design" in row
        ? {
            "Loại xe": row.vehicle,
            "Quy hoạch": row.design,
            "Kế hoạch": row.planned,
            "Thực tế": row.actual,
            "Chỗ sạc": row.charging,
          }
        : "month" in row
          ? {
              "Loại xe": row.vehicle,
              Tháng: row.month,
              "Giờ đỗ kế hoạch": row.hours,
            }
          : "shifts" in row
            ? {
                "Bắt đầu": row.from,
                "Kết thúc": row.to,
                "Ca trực": row.shifts
                  .map((shift) => `${shift.name} ${shift.from}–${shift.to}`)
                  .join("; "),
              }
            : "estate" in row
              ? {
                  "Ngưỡng (giờ)": row.hours,
                  "Ghi chú": row.note,
                }
              : {
                  "Tên ngày lễ": row.name,
                  "Nghỉ bù": row.substitute ? "Có" : "",
                }
    return {
      "Đơn vị": label(row),
      ...values,
      "Áp dụng từ": new Date(`${row.effective}T00:00:00Z`),
      Đến: until ? new Date(`${until}T00:00:00Z`) : null,
      "Trạng thái": declarationStatus(row, collection, today),
      "Người cập nhật": row.actor,
      "Ngày cập nhật": new Date(`${row.updated}Z`),
    }
  }
  const table: TableColumn<Declaration>[] = [
    {
      label:
        kind === "holidays"
          ? "Tên ngày lễ tết"
          : configuration
            ? "Công ty PnL"
            : "Bãi xe",
      cell: (row) => label(row),
    },
    ...(kind === "capacities" || kind === "plans"
      ? [
          {
            label: "Loại xe",
            cell: (row: Declaration) => ("vehicle" in row ? row.vehicle : "—"),
          },
        ]
      : []),
    ...(kind === "capacities"
      ? ([
          ["Quy hoạch", "design"],
          ["Kế hoạch", "planned"],
          ["Thực tế", "actual"],
          ["Trong đó chỗ sạc", "charging"],
        ] as const).map(([label, key]) => ({
          label,
          numeric: true,
          cell: (row: Declaration) =>
            "design" in row && (key !== "charging" || supportsCharging(row.vehicle))
              ? fmt(row[key])
              : "—",
        }))
      : []),
    ...(kind === "plans"
      ? [
          {
            label: "Tháng",
            cell: (row: Declaration) =>
              "month" in row ? row.month.split("-").reverse().join("/") : "—",
          },
          {
            label: "Giờ đỗ kế hoạch",
            numeric: true,
            cell: (row: Declaration) => ("month" in row ? fmt(row.hours) : "—"),
          },
        ]
      : []),
    ...(kind === "schedules"
      ? [
          {
            label: "Giờ khai thác",
            cell: (row: Declaration) =>
              "shifts" in row ? `${row.from} – ${row.to}` : "—",
          },
          {
            label: "Ca trực",
            cell: (row: Declaration) =>
              "shifts" in row
                ? row.shifts
                    .map((shift) => `${shift.name} ${shift.from}–${shift.to}`)
                    .join(" · ") || "Chưa khai báo"
                : "—",
          },
        ]
      : []),
    ...(kind === "thresholds"
      ? [
          {
            label: "Ngưỡng (giờ)",
            numeric: true,
            cell: (row: Declaration) =>
              "estate" in row ? fmt(row.hours) : "—",
          },
          {
            label: "Ghi chú",
            cell: (row: Declaration) =>
              "estate" in row ? (
                <span title={row.note} className="parking-truncate">
                  {row.note || "—"}
                </span>
              ) : (
                "—"
              ),
          },
        ]
      : []),
    ...(kind === "holidays"
      ? [
          {
            label: "Ngày nghỉ bù",
            cell: (row: Declaration) =>
              "substitute" in row && row.substitute ? "Có" : "—",
          },
        ]
      : []),
    {
      label: kind === "holidays" ? "Ngày lễ" : "Áp dụng từ",
      cell: (row) => date(row.effective),
    },
    ...(kind !== "holidays"
      ? [
          {
            label: "Đến",
            cell: (row: Declaration) => date(effectiveEnd(row, collection)),
          },
          {
            label: "Trạng thái",
            cell: (row: Declaration) => {
              const state = declarationStatus(row, collection, today)
              return (
                <Badge
                  tone={
                    state === statuses[0]
                      ? "green"
                      : state === statuses[1]
                        ? "amber"
                        : "neutral"
                  }
                >
                  {state}
                </Badge>
              )
            },
          },
        ]
      : []),
    { label: "Người cập nhật", cell: (row) => row.actor },
    { label: "Ngày cập nhật", cell: (row) => date(row.updated.slice(0, 10)) },
    ...(editable
      ? [
          {
            label: "Thao tác",
            cell: (row: Declaration) =>
              canEditRecord(kind, row, settings, access) ? (
                <div className="op-row-actions">
                  <Button
                    variant="ghost"
                    title="Sửa khai báo"
                    aria-label={`Sửa ${label(row)}`}
                    onClick={() => start(row)}
                  >
                    <Pencil size={14} />
                  </Button>
                  {kind !== "holidays" && (
                    <Button
                      variant="ghost"
                      title="Hủy khai báo"
                      aria-label={`Hủy ${label(row)}`}
                      onClick={() => setCancel(row)}
                    >
                      <Ban size={14} />
                    </Button>
                  )}
                </div>
              ) : (
                "—"
              ),
          },
        ]
      : []),
  ]
  const importKind = kind === "capacities" || kind === "plans" ? kind : null
  const checkFile = async () => {
    if (!selectedFile || !importKind) return
    setUploadError("")
    setBatch([])
    if (
      !/\.(xlsx|xls)$/i.test(selectedFile.name) ||
      selectedFile.size > 10 * 1024 * 1024
    ) {
      setUploadError("Chỉ nhận tệp XLSX hoặc XLS tối đa 10 MB.")
      return
    }
    setReading(true)
    try {
      const XLSX = await import("xlsx")
      const book = XLSX.read(await selectedFile.arrayBuffer(), {
        type: "array",
        cellDates: true,
      })
      const sheet = book.Sheets[book.SheetNames[0]]
      const header =
        XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 })[0] ?? []
      if (
        !excelColumns[importKind]
          .filter((column) => column !== "Chỗ sạc")
          .every((column) => header.includes(column))
      )
        throw new Error("Tiêu đề cột chưa đúng. Vui lòng sử dụng file mẫu.")
      const source = XLSX.utils.sheet_to_json<ExportRow>(sheet, { defval: "" })
      if (!source.length) throw new Error("File chưa có dòng dữ liệu.")
      let checked = settings
      const dateValue = (value: ExportRow[string]) => {
        if (value instanceof Date) return value.toISOString().slice(0, 10)
        if (typeof value === "number") {
          const result = XLSX.SSF.parse_date_code(value)
          if (result)
            return `${result.y}-${String(result.m).padStart(2, "0")}-${String(result.d).padStart(2, "0")}`
        }
        const text = String(value ?? "").trim()
        return /^\d{2}\/\d{2}\/\d{4}$/.test(text)
          ? text.split("/").reverse().join("-")
          : text
      }
      setBatch(
        source.map((cells, i): BatchRow => {
          const draft: DeclarationDraft = {
            ...newDraft(),
            site: String(cells["Mã bãi"]).trim(),
            vehicle: String(
              cells["Loại xe"],
            ).trim() as DeclarationDraft["vehicle"],
            effective: dateValue(cells["Ngày áp dụng"]),
            month: dateValue(cells["Tháng"]).slice(0, 7),
            design: String(cells["Quy hoạch"] ?? ""),
            planned: String(cells["Kế hoạch"] ?? ""),
            actual: String(cells["Thực tế"] ?? ""),
            charging: String(cells["Chỗ sạc"] || "0"),
            hours: String(cells["Giờ đỗ kế hoạch"] ?? ""),
          }
          const errors = validateDeclaration(importKind, draft, checked, access)
          const dataErrors = Object.entries(errors)
            .filter(([key]) => key !== "duplicate")
            .map(([, message]) => message)
          const status = dataErrors.length
            ? "Lỗi dữ liệu"
            : errors.duplicate
              ? "Trùng lặp"
              : "Hợp lệ"
          if (status === "Hợp lệ")
            checked = {
              ...checked,
              [importKind]: [
                ...checked[importKind],
                fromDraft(importKind, draft, actor, "", String(i)),
              ],
            }
          return {
            index: i + 2,
            cells,
            draft,
            status,
            message: dataErrors.join(" · ") || errors.duplicate || "",
          }
        }),
      )
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "Không thể đọc file.",
      )
    } finally {
      setReading(false)
    }
  }
  const accepted = batch.filter((row) => row.status === "Hợp lệ")
  const failed = batch.filter((row) => row.status !== "Hợp lệ")
  const saveBatch = () => {
    if (!importKind || !accepted.length) return
    const success = save((latest) => {
      let next = latest
      for (const { draft } of accepted) {
        if (
          Object.keys(validateDeclaration(importKind, draft, next, access))
            .length
        )
          throw new Error(
            "Dữ liệu đã được cập nhật. Vui lòng kiểm tra lại file.",
          )
        next = changeEntry(
          next,
          fromDraft(
            importKind,
            draft,
            actor,
            minuteIso(vnNow()),
            crypto.randomUUID(),
          ),
          "Tải lên khai báo",
        )
      }
      return next
    })
    if (success) {
      setUpload(false)
      setSelectedFile(null)
      notify(`Đã lưu ${fmt(accepted.length)} dòng hợp lệ.`)
    }
  }
  const history = settings.history.filter((item) => {
    const record = item.after ?? item.before
    return item.kind && tabs.includes(item.kind) &&
      (!item.scope || ((!access.estate || item.scope === access.estate) && (!estateList.length || estateList.includes(item.scope)))) &&
      (!site || (record && "site" in record && record.site === site)) &&
      (!vehicle || !record || !("vehicle" in record) || record.vehicle === vehicle)
  })
  const applyFilters = (next = filterDraft) =>
    update({
      configEstate: next.estate || null,
      configSite: next.site || null,
      configVehicle: next.vehicle || null,
      configStatus: next.status || null,
      q: next.search || null,
      page: null,
    })
  const clearFilters = () => {
    const cleared = { estate: "", site: "", search: "", status: "", vehicle: "" }
    setFilterDraft(cleared)
    applyFilters(cleared)
  }
  const headingActions = (
    <>
      {editable && importKind && (
        <Button
          onClick={() => {
            setBatch([])
            setUploadError("")
            setSelectedFile(null)
            setUpload(true)
          }}
        >
          <Upload size={15} /> Tải lên
        </Button>
      )}
      {canExport(access) && (
        <ExportButton
          onClick={() =>
            exportFile(
              configuration ? "ThamSoChoDo" : "SucChuaVaKeHoach",
              () => ({ [declarationLabels[kind]]: rows.map(exportData) }),
              rows.length,
            )
          }
        />
      )}
      {editable && (
        <Button variant="primary" onClick={() => start()}>
          <Plus size={15} /> Thêm mới
        </Button>
      )}
    </>
  )
  return (
    <div>
      <ParkingHeading
        title={title}
        group={configuration ? "Cấu hình" : "Quản lý chỗ đỗ"}
        cutoff={cutoff}
        description={
          configuration
            ? "Thiết lập ngưỡng cảnh báo xe đỗ quá thời gian quy định theo từng công ty PnL."
            : undefined
        }
        actions={headingActions}
      />
      {configuration && (
        <div className="settings-info">
          <Info size={16} />
          <span>
            Công ty PnL chưa khai báo ngưỡng riêng dùng mặc định <strong>72 giờ</strong>. Thay đổi chỉ áp dụng từ ngày hiệu lực. Lịch ngày lễ tết dùng chung cho báo cáo chỗ đỗ được quản lý tại <strong>Sự kiện và ngày lễ → Ngày lễ</strong>.
          </span>
        </div>
      )}
      <section className="panel">
        {tabs.length > 1 && (
          <ParkingTabs
            options={tabs.map((tab) => declarationLabels[tab])}
            value={declarationLabels[kind]}
            change={(value) =>
              update({
                configTab:
                  tabs.find((tab) => declarationLabels[tab] === value) ?? null,
                page: null,
              })
            }
          />
        )}
        {(() => {
          const declChips: VPActiveFilterChip[] = [
            ...(estate
              ? [
                  {
                    key: "configEstate",
                    label: "Công ty PnL",
                    values: splitParam(estate).map(
                      (id) =>
                        estateOptions.find((e) => e.id === id)?.name || id,
                    ),
                  },
                ]
              : []),
            ...(!configuration && site
              ? [
                  {
                    key: "configSite",
                    label: `Bãi xe: ${sites.find((s) => s.id === site)?.label || site}`,
                  },
                ]
              : []),
            ...(!configuration && importKind && vehicle
              ? [{ key: "configVehicle", label: `Phương tiện: ${vehicle}` }]
              : []),
            ...(status
              ? [
                  {
                    key: "configStatus",
                    label: "Trạng thái",
                    values: splitParam(status),
                  },
                ]
              : []),
          ]
          return (
            <>
              <VPToolbar
                left={
                  <VPSearchInput
                    value={search}
                    ariaLabel="Tìm khai báo"
                    placeholder={
                      configuration
                        ? "Tên công ty PnL, ghi chú…"
                        : "Tìm tên bãi xe…"
                    }
                    onSearch={(q) => update({ q: q || null, page: null })}
                  />
                }
                right={
                  <>
                    <Button
                      onClick={() => {
                        setHistoryPage(1)
                        setShowHistory(true)
                      }}
                    >
                      <History size={15} /> Lịch sử thay đổi
                      {history.length > 0 && (
                        <span className="tab-counter">{history.length}</span>
                      )}
                    </Button>
                    <VPFilterSheet
                      open={filterOpen}
                      onOpenChange={(next) => {
                        if (next)
                          setFilterDraft({
                            estate,
                            site,
                            search,
                            status,
                            vehicle,
                          })
                        setFilterOpen(next)
                      }}
                      activeCount={declChips.length}
                      onReset={() =>
                        setFilterDraft({
                          estate: "",
                          site: "",
                          search,
                          status: "",
                          vehicle: "",
                        })
                      }
                      onApply={() =>
                        update({
                          configEstate: filterDraft.estate || null,
                          configSite: filterDraft.site || null,
                          configStatus: filterDraft.status || null,
                          configVehicle: filterDraft.vehicle || null,
                          page: null,
                        })
                      }
                    >
                      {configuration ? (
                        <>
                          <CardLookupMultiFilter
                            label="Công ty PnL"
                            value={splitParam(filterDraft.estate)}
                            allLabel="Tất cả công ty PnL"
                            options={estateOptions.map((item) => ({
                              value: item.id,
                              label: item.name,
                            }))}
                            onChange={(values) =>
                              setFilter("estate", values.join("|"))
                            }
                          />
                          <VPChipMultiSelect
                            label="Trạng thái"
                            value={splitParam(filterDraft.status)}
                            options={statuses}
                            onChange={(values) =>
                              setFilter("status", values.join("|"))
                            }
                          />
                        </>
                      ) : (
                        <>
                          <Field label="Công ty PnL">
                            <Select
                              aria-label="Công ty PnL"
                              value={filterDraft.estate}
                              options={[
                                allOption("Tất cả công ty PnL"),
                                ...estateOptions.map((item) => ({
                                  value: item.id,
                                  label: item.name,
                                })),
                              ]}
                              onChange={(event) =>
                                setFilter("estate", event.target.value)
                              }
                            />
                          </Field>
                          <Field label="Bãi xe">
                            <Select
                              aria-label="Bãi xe"
                              value={filterDraft.site}
                              options={[
                                allOption("Tất cả bãi xe"),
                                ...sites
                                  .filter(
                                    (item) =>
                                      !filterDraft.estate ||
                                      item.estate === filterDraft.estate,
                                  )
                                  .map((item) => ({
                                    value: item.id,
                                    label: item.label,
                                  })),
                              ]}
                              onChange={(event) =>
                                setFilter("site", event.target.value)
                              }
                            />
                          </Field>
                          <VPChipSingleSelect
                            label="Phương tiện"
                            disabled={!importKind}
                            value={filterDraft.vehicle}
                            options={parkingVehicles}
                            note={
                              !importKind
                                ? "Áp dụng cho sức chứa và kế hoạch."
                                : undefined
                            }
                            onChange={(value) => setFilter("vehicle", value)}
                          />
                          <VPChipSingleSelect
                            label="Trạng thái"
                            value={filterDraft.status}
                            options={statuses}
                            onChange={(value) => setFilter("status", value)}
                          />
                        </>
                      )}
                    </VPFilterSheet>
                  </>
                }
              />
              <VPActiveFilters
                keyword={search}
                chips={declChips}
                onEditFilters={() => {
                  setFilterDraft({ estate, site, search, status, vehicle })
                  setFilterOpen(true)
                }}
                onRemove={(key) => {
                  if (key === "keyword") update({ q: null, page: null })
                  else if (key === "configEstate")
                    update({ configEstate: null, configSite: null, page: null })
                  else update({ [key]: null, page: null })
                }}
                onClearAll={clearFilters}
              />
            </>
          )
        })()}
        <ParkingTable
          columns={table}
          rows={rows.slice((page - 1) * size, page * size)}
          rowKey={(row) => row.id}
          empty={
            search || estate || site || status || vehicle ? (
              <NoMatches clear={clearFilters} />
            ) : (
              "Chưa có khai báo"
            )
          }
        />
        <ParkingPagination
          count={rows.length}
          page={page}
          size={size}
          change={(value) => update({ page: String(value) })}
          changeSize={(value) => update({ size: String(value), page: null })}
        />
      </section>
      {editor && (
        <Overlay title={editorTitle} onClose={close} footer={footer}>
          <Form onSubmit={saveForm}>{fields}</Form>
        </Overlay>
      )}
      {cancel && (
        <Overlay
          title="Hủy khai báo sắp áp dụng"
          onClose={() => setCancel(null)}
          footer={
            <>
              <Button autoFocus onClick={() => setCancel(null)}>
                Hủy
              </Button>
              <Button variant="primary" onClick={cancelRecord}>
                Xác nhận hủy khai báo
              </Button>
            </>
          }
        >
          Khai báo của <strong>{label(cancel)}</strong> từ{" "}
          {date(cancel.effective)} sẽ bị hủy. Khai báo có hiệu lực trước đó sẽ
          tiếp tục áp dụng.
        </Overlay>
      )}
      {showHistory && (
        <Overlay
          drawer
          title="Lịch sử thay đổi"
          subtitle={configuration ? "Các thay đổi ngưỡng cảnh báo trong phạm vi đang chọn." : "Theo công ty PnL, bãi xe và phương tiện đang chọn."}
          onClose={() => setShowHistory(false)}
          footer={<Button onClick={() => setShowHistory(false)}>Đóng</Button>}
        >
          {history
            .slice((historyPage - 1) * historySize, historyPage * historySize)
            .map((item) => (
              <div className="parking-history-entry" key={item.id}>
                <strong>
                  {item.action} · {item.detail}
                </strong>
                <span>
                  {item.actor} · {date(item.at.slice(0, 10))}{" "}
                  {item.at.slice(11, 16)}
                </span>
                {item.before && (
                  <div>
                    <span className="muted">Trước</span>{" "}
                    {historyValue(item.before)}
                  </div>
                )}
                {item.after && (
                  <div>
                    <span className="muted">Sau</span>{" "}
                    {historyValue(item.after)}
                  </div>
                )}
              </div>
            ))}
          {!history.length && (
            <div className="parking-empty">Chưa có thay đổi</div>
          )}
          <ParkingPagination
            count={history.length}
            page={historyPage}
            size={historySize}
            change={setHistoryPage}
            changeSize={(size) => {
              setHistorySize(size)
              setHistoryPage(1)
            }}
          />
        </Overlay>
      )}
      {upload && importKind && (
        <Overlay
          wide
          title={`Tải lên ${declarationLabels[importKind].toLowerCase()}`}
          onClose={close}
          footer={
            <>
              <Button onClick={close}>Hủy</Button>
              <Button disabled={!selectedFile || reading} onClick={checkFile}>
                {reading ? "Đang kiểm tra…" : "Kiểm tra file"}
              </Button>
              <Button
                variant="primary"
                disabled={!accepted.length || reading}
                onClick={saveBatch}
              >
                Xác nhận tải lên
              </Button>
            </>
          }
        >
          <div className="parking-inline parking-upload">
            <Field label="Tệp khai báo">
              <Input
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] ?? null)
                  setBatch([])
                  setUploadError("")
                }}
              />
            </Field>
            <TextLink
              onClick={() =>
                exportFile("MauKhaiBao", () => ({
                  Mẫu: [
                    Object.fromEntries(
                      excelColumns[importKind].map((label) => [label, ""]),
                    ),
                  ],
                  "Mã bãi": sites.map((site) => ({
                    "Mã bãi": site.id,
                    "Bãi xe": site.label,
                  })),
                }))
              }
            >
              Tải file mẫu
            </TextLink>
          </div>
          {uploadError && (
            <p className="field-message" role="alert">
              {uploadError}
            </p>
          )}
          {batch.length > 0 && (
            <>
              <div className="parking-toolbar">
                <div className="parking-inline">
                  <Badge tone="green">Hợp lệ {fmt(accepted.length)}</Badge>
                  <Badge tone="red">
                    Lỗi dữ liệu{" "}
                    {fmt(
                      batch.filter((row) => row.status === "Lỗi dữ liệu")
                        .length,
                    )}
                  </Badge>
                  <Badge tone="amber">
                    Trùng lặp{" "}
                    {fmt(
                      batch.filter((row) => row.status === "Trùng lặp").length,
                    )}
                  </Badge>
                </div>
                {failed.length > 0 && (
                  <TextLink
                    onClick={() =>
                      exportFile(
                        "LoiKhaiBao",
                        () => ({
                          "Dòng lỗi": failed.map((row) => ({
                            ...row.cells,
                            Dòng: row.index,
                            Lỗi: row.message,
                          })),
                        }),
                        failed.length,
                      )
                    }
                  >
                    Tải file lỗi
                  </TextLink>
                )}
              </div>
              <ParkingTable
                rows={batch}
                rowKey={(row) => String(row.index)}
                columns={[
                  { label: "Dòng", cell: (row) => row.index },
                  {
                    label: "Bãi xe",
                    cell: (row) =>
                      siteById(row.draft.site)?.label || row.draft.site || "—",
                  },
                  { label: "Loại xe", cell: (row) => row.draft.vehicle },
                  { label: "Kết quả", cell: (row) => row.status },
                  { label: "Diễn giải", cell: (row) => row.message || "—" },
                ]}
              />
            </>
          )}
        </Overlay>
      )}
      {discard && (
        <Discard
          onStay={() => setDiscard(false)}
          onLeave={() => {
            setDiscard(false)
            setEditor(null)
            setUpload(false)
            setSelectedFile(null)
          }}
        />
      )}
    </div>
  )
}
function historyValue(row: Declaration): ReactNode {
  if (row.canceled) return "Đã hủy"
  const effective = date(row.effective)
  if ("design" in row)
    return `${row.vehicle} · QH ${fmt(row.design)} · KH ${fmt(row.planned)} · TT ${fmt(row.actual)} · Sạc ${fmt(row.charging)} · ${effective}`
  if ("month" in row)
    return `${row.vehicle} · ${row.month} · ${numberText(row.hours)} giờ · ${effective}`
  if ("shifts" in row)
    return `${row.from}–${row.to} · ${row.shifts.map((shift) => `${shift.name} ${shift.from}–${shift.to}`).join(", ")} · ${effective}`
  if ("estate" in row)
    return `${row.hours} giờ · ${effective}${
      row.note ? ` · ${row.note}` : ""
    }`
  return `${row.name} · ${effective}${row.substitute ? " · Nghỉ bù" : ""}`
}
function Discard({
  onStay,
  onLeave,
}: {
  onStay: () => void
  onLeave: () => void
}) {
  return (
    <Overlay
      title="Bạn có thay đổi chưa lưu"
      dismissOnBackdrop={false}
      onClose={onStay}
      footer={
        <>
          <Button autoFocus onClick={onStay}>
            Ở lại
          </Button>
          <Button variant="primary" onClick={onLeave}>
            Bỏ thay đổi
          </Button>
        </>
      }
    >
      Rời đi sẽ mất các thay đổi này.
    </Overlay>
  )
}
