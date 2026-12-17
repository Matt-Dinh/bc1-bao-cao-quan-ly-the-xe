import { Component, useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import {
  ArrowDownToLine,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Clock3,
  Gauge,
  Layers3,
  LoaderCircle,
  Table2,
  TriangleAlert,
  TrendingUp,
} from "lucide-react"
import { Button, Field, Heading, Input, Overlay, Select } from "./ui"
import { date, estates, fmt } from "./data"
import { tripLookupScope } from "./parking-lookup"
import {
  aggregateDays,
  averageHourlyFlow,
  canDeclare,
  dayAt,
  dayStart,
  dayTypes,
  displayTime,
  durationStats,
  goLive,
  parkingGroups,
  peakOf,
  ratio,
  shiftDay,
  shiftIntervals,
  siteById,
  supportsCharging,
} from "./parking-model"
import type {
  ParkingAccess,
  ParkingFilters,
  ParkingReportData,
  ParkingSettings,
  SiteDay,
} from "./parking-model"
import {
  allOption,
  ExportButton,
  NoMatches,
  numberText,
  pageNumber,
  ParkingPagination,
  ParkingTable,
  pct,
  periodText,
  Segments,
  TextLink,
  undeclared,
} from "./parking-ui"
import type {
  ExportParking,
  ExportRow,
  TableColumn,
  UpdateParams,
} from "./parking-ui"
import {
  dayTypeExport,
  durationExport,
  flowExport,
  utilizationExport,
} from "./parking-export"
import { canExport } from "./parking-model"

type Popup = {
  kind: "use" | "day-type" | "daily" | "site-day" | "hours" | "duration" | "exceeded"
  ids?: string[]
  day?: string
  dayType?: string
  interval?: string
}
type Breakdown = {
  label: string
  key: string
  rows: SiteDay[]
  ids: string[]
  level: number
  expandable?: boolean
}
type ChartPoint = {
  id: string
  label: string
  detail?: string
  incoming?: number
  outgoing?: number
  line?: number
  limit?: number | null
  tint?: string
  warning?: boolean
  sub?: string
  value?: string
  emptyLabel?: string
  color?: string
  action?: () => void
}

function Chart({
  title,
  description,
  icon,
  details,
  className = "",
  headerExtra,
  children,
  note,
}: {
  title: string
  description: string
  icon: ReactNode
  details: () => void
  className?: string
  headerExtra?: ReactNode
  children: ReactNode
  note: string
}) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <section className={`panel parking-chart ${className}`}>
      <header className="parking-chart-header">
        <div>
          <Heading>{title}</Heading>
          <p>{description}</p>
        </div>
        <div className="parking-chart-header-tools">
          {headerExtra}
          <span className="report-chart-icon">{icon}</span>
        </div>
      </header>
      <div className="parking-chart-body">
        <ChartBoundary key={description}>
          {ready ? (
            children
          ) : (
            <div className="parking-empty" role="status">
              <LoaderCircle className="animate-spin" size={17} />
              Đang tải biểu đồ…
            </div>
          )}
        </ChartBoundary>
      </div>
      <p className="parking-chart-note">{note}</p>
      <Button
        className="parking-chart-footer"
        variant="ghost"
        onClick={details}
        disabled={!ready}
      >
        <Table2 size={15} /> Xem số liệu chi tiết <ArrowUpRight size={15} />
      </Button>
    </section>
  )
}
class ChartBoundary extends Component<{ children: ReactNode }, {
  error: boolean
}> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <div className="parking-empty" role="alert">
        <TriangleAlert size={17} />
        Không tải được biểu đồ
        <Button onClick={() => this.setState({ error: false })}>Thử lại</Button>
      </div>
    ) : (
      this.props.children
    )
  }
}
const chartColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-5)", "var(--chart-4)"]
function Legend({ entries }: { entries: [string, string][] }) {
  return (
    <div className="parking-legend">
      {entries.map(([label, color]) => (
        <span key={label}>
          <i style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  )
}
function Plot({
  points,
  format = fmt,
  minWidth,
  percentScale = false,
}: {
  points: ChartPoint[]
  format?: (value: number) => string
  minWidth?: number
  percentScale?: boolean
}) {
  const max = Math.max(
    percentScale ? 100 : 1,
    ...points.flatMap((point) => [
      point.incoming ?? 0,
      point.outgoing ?? 0,
      point.line ?? 0,
      point.limit ?? 0,
    ]),
  )
  const step = percentScale
    ? 25
    : Math.max(1, 10 ** Math.floor(Math.log10(max / 4)))
  const scale = Math.ceil(max / (step * 4)) * step * 4
  const viewHeight = 150
  const line = (key: "line" | "limit", color: string, dashed: boolean) =>
    points.slice(1).map((point, index) => {
      const before = points[index][key],
        after = point[key]
      if (before == null || after == null) return null
      const x1 = ((index + 0.5) / points.length) * 100
      const x2 = ((index + 1.5) / points.length) * 100
      return (
        <line
          key={point.id}
          x1={x1}
          x2={x2}
          y1={viewHeight * (1 - before / scale)}
          y2={viewHeight * (1 - after / scale)}
          stroke={color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeDasharray={dashed ? "5 4" : undefined}
        />
      )
    })
  if (!points.length)
    return <div className="parking-empty">Chưa có dữ liệu</div>
  return (
    <div className="parking-plot-scroll">
      <div className="parking-plot" style={{ minWidth }}>
        <div className="parking-axis" aria-hidden="true">
          {[1, 0.75, 0.5, 0.25, 0].map((mark) => (
            <span key={mark}>{format(scale * mark)}</span>
          ))}
        </div>
        <div className="parking-plot-content">
          <div className="parking-plot-grid" aria-hidden="true" />
          {points.some(
            (point) => point.line !== undefined || point.limit != null,
          ) && (
            <svg
              aria-hidden="true"
              className="parking-lines"
              viewBox={`0 0 100 ${viewHeight}`}
              preserveAspectRatio="none"
            >
              {line("limit", "var(--destructive)", true)}
              {line("line", "var(--attention)", false)}
              {points.map((point, index) =>
                point.line === undefined ? null : (
                  <line
                    key={point.id}
                    x1={((index + 0.5) / points.length) * 100}
                    x2={((index + 0.5) / points.length) * 100 + 0.01}
                    y1={viewHeight * (1 - point.line / scale)}
                    y2={viewHeight * (1 - point.line / scale)}
                    stroke={point.warning ? "var(--destructive)" : "var(--attention)"}
                    strokeWidth="5"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ),
              )}
            </svg>
          )}
          <div
            className="parking-columns"
            style={{
              gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))`,
            }}
          >
            {points.map((point) => {
              const title = [
                point.detail ?? point.label,
                point.value ??
                  (point.incoming === undefined
                    ? ""
                    : `Vào ${fmt(point.incoming)}`),
                point.outgoing === undefined ? "" : `Ra ${fmt(point.outgoing)}`,
                point.line === undefined ? "" : `Tồn ${fmt(point.line)}`,
                point.warning ? "Vượt sức chứa" : "",
              ]
                .filter(Boolean)
                .join(" · ")
              const pointLabel = <>{point.label}{point.warning && <strong className="text-red"> ▲</strong>}</>
              const content = (
                <>
                  <span className={`parking-column-track ${point.tint ?? ""}`}>
                    {point.emptyLabel && <span className="parking-column-empty">{point.emptyLabel}</span>}
                    {point.incoming !== undefined && (
                      <i style={{ height: `${(point.incoming / scale) * 100}%`, background: point.color ?? chartColors[0] }}>
                        {point.value && <b>{point.value}</b>}
                      </i>
                    )}
                    {point.outgoing !== undefined && (
                      <i style={{ height: `${(point.outgoing / scale) * 100}%`, background: chartColors[2] }} />
                    )}
                  </span>
                  <span className="parking-column-label">{pointLabel}</span>
                  {point.sub && <small>{point.sub}</small>}
                </>
              )
              return point.action ? (
                <button
                  type="button"
                  key={point.id}
                  title={title}
                  aria-label={title}
                  onClick={point.action}
                >
                  {content}
                </button>
              ) : (
                <div key={point.id} title={title}>
                  {content}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

interface Props {
  data: ParkingReportData
  settings: ParkingSettings
  filters: ParkingFilters
  cutoff: string
  access: ParkingAccess
  params: URLSearchParams
  update: UpdateParams
  exportFile: ExportParking
  showCapacity: (tab?: "capacities" | "plans" | "schedules") => void
  resetFilters: () => void
}
export default function ParkingDashboard({
  data,
  settings,
  filters,
  cutoff,
  access,
  params,
  update,
  exportFile,
  showCapacity,
  resetFilters,
}: Props) {
  const [popup, setPopup] = useState<Popup | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const [popupPage, setPopupPage] = useState(1)
  const [popupSize, setPopupSize] = useState(20)
  const [showRatios, setShowRatios] = useState(false)
  const [activeSlice, setActiveSlice] = useState("")
  const chartRef = useRef<HTMLDivElement>(null)
  const security = access.role === "security"
  const detailDayParam = params.get("flowDay")
  const detailDay =
    detailDayParam && data.days.includes(detailDayParam)
      ? detailDayParam
      : filters.end
  const selectedFlowSite =
    data.bySite.find((site) => site.id === params.get("flowSite")) ??
    (data.bySite.length === 1 ? data.bySite[0] : undefined)
  const detailSite =
    selectedFlowSite ??
    peakOf(
      data.bySite,
      (site) => site.daily.find((day) => day.day === detailDay)?.exceeded ?? 0,
    )
  const byShift = params.get("flow") === "Ca"
  const hourlySites = selectedFlowSite ? [selectedFlowSite] : data.bySite
  const hourlyScopeLabel = selectedFlowSite
    ? selectedFlowSite.label
    : data.bySite.length === 1
      ? data.bySite[0].label
      : `Tất cả bãi (${data.bySite.length} bãi)`
  const guest = parkingGroups.find((item) => item === params.get("guest")) ?? ""
  const utilizationMode =
    params.get("unit") || (data.bySite.length > 12 ? "Công ty PnL" : "Bãi")
  const allDuration = useMemo(
    () => durationStats(data.periodTrips, settings, filters, data.days),
    [data, settings, filters],
  )
  const duration = useMemo(
    () =>
      guest
        ? durationStats(data.periodTrips, settings, filters, data.days, guest)
        : allDuration,
    [data, settings, filters, guest, allDuration],
  )
  const flow =
    byShift
      ? detailSite
        ? shiftIntervals(
            detailSite.trips,
            settings,
            detailSite.id,
            filters.vehicle,
            detailDay,
            cutoff,
          )
        : []
      : averageHourlyFlow(hourlySites, data.days)
  const avgPeakIn = !byShift ? peakOf(flow, (row) => row.incoming) : undefined
  const avgPeakOut = !byShift ? peakOf(flow, (row) => row.outgoing) : undefined
  const total = data.total
  const hasHolidayDays = data.dayGroups.some((row) => row.label === dayTypes[2])
  const holidayOutsidePeriod = settings.holidays.filter((row) => !row.canceled &&
    row.effective >= goLive && row.effective <= cutoff &&
    (row.effective < filters.start || row.effective > filters.end))
    .sort((a, b) => Math.abs(dayStart(a.effective) - dayStart(filters.end)) -
      Math.abs(dayStart(b.effective) - dayStart(filters.end)))[0]
  const exceededDays = new Set(total.exceeded.map((row) => row.day)).size
  const period = periodText(filters)
  const activeScope = tripLookupScope(params)
  const selectedEstates = activeScope.estates.length ? activeScope.estates : filters.estate ? [filters.estate] : []
  const selectedSites = activeScope.sites.length ? activeScope.sites : filters.site ? [filters.site] : []
  const scopeParts = [
    selectedEstates.length
      ? selectedEstates.map((id) => estates.find((e) => e.id === id)?.name ?? id).join(", ")
      : "",
    selectedSites.length
      ? selectedSites.map((id) => siteById(id)?.label ?? id).join(", ")
      : "",
  ].filter(Boolean)
  const scope = scopeParts.length ? scopeParts.join(" · ") : "Tất cả bãi theo bộ lọc"
  const open = (value: Popup) => {
    setPopup(value)
    setExpanded(
      value.ids
        ? data.byEstate
            .filter((estate) =>
              estate.children.some((site) => value.ids?.includes(site.id)),
            )
            .map((estate) => estate.id)
        : [],
    )
    setPopupPage(1)
    setShowRatios(false)
  }
  const focusFlow = (site: string, day: string) => {
    setPopup(null)
    update({ flowDay: day, flowSite: site, flow: "Giờ", focus: "flow" })
  }
  useEffect(() => {
    if (params.get("focus") === "flow")
      chartRef.current?.scrollIntoView({ block: "start" })
  }, [params.get("focus"), detailDay, detailSite?.id])
  const counts = <T extends {
    opening: number
    incoming: number
    outgoing: number
    closing: number
  },>(): TableColumn<T>[] =>
    ([
      ["Tồn đầu", "opening"],
      ["Xe vào", "incoming"],
      ["Xe ra", "outgoing"],
      ["Tồn cuối", "closing"],
    ] as const).map(([label, key]) => ({
      label,
      numeric: true,
      cell: (row) =>
        "incomplete" in row && row.incomplete ? "—" : fmt(row[key]),
    }))
  const breakdown = (ids?: string[]): Breakdown[] => {
    const estates = data.byEstate.flatMap((estate) => {
      const sites = estate.children.filter(
        (site) => !ids || ids.includes(site.id),
      )
      if (!sites.length) return []
      return [{ estate, sites }]
    })
    return [
      {
        label: "Tổng cộng",
        key: "total",
        rows: estates.flatMap(({ sites }) =>
          sites.flatMap((site) => site.daily),
        ),
        ids: estates.flatMap(({ sites }) => sites.map((site) => site.id)),
        level: 0,
      },
      ...estates.flatMap(({ estate, sites }) => [
        {
          label: estate.name,
          key: estate.id,
          rows: sites.flatMap((site) => site.daily),
          ids: sites.map((site) => site.id),
          level: 0,
          expandable: true,
        },
        ...sites.map((site) => ({
          label: site.name,
          key: site.id,
          rows: site.daily,
          ids: [site.id],
          level: 1,
        })),
      ]),
    ]
  }
  const unitLabel = (unit: Breakdown) =>
    unit.expandable ? (
      <TextLink
        onClick={() =>
          setExpanded((old) =>
            old.includes(unit.key)
              ? old.filter((key) => key !== unit.key)
              : [...old, unit.key],
          )
        }
      >
        {expanded.includes(unit.key) ? "▾" : "▸"} {unit.label}{" "}
        <span className="muted">· {unit.ids.length} bãi</span>
      </TextLink>
    ) : (
      <span className={unit.level ? "parking-indent" : "font-semibold"}>
        {unit.label}
      </span>
    )
  const visibleBreakdown = <T extends Breakdown>(rows: T[]) =>
    rows.filter(
      (row) => !row.level || expanded.includes(siteById(row.key)?.estate ?? ""),
    )
  const popupTitles = {
    use: "Khai thác bãi xe",
    "day-type": "Lấp đầy theo loại ngày",
    daily: "Lưu lượng theo ngày",
    "site-day": `Lưu lượng ngày ${date(popup?.day ?? "")} theo bãi`,
    hours: byShift ? "Lưu lượng theo ca" : "Lưu lượng trung bình theo giờ",
    duration: "Thời gian đỗ",
    exceeded: "Vượt sức chứa theo bãi và ngày",
  }
  let popupTable: ReactNode
  let popupExport: () => ExportRow[] = () => []
  if (popup?.kind === "exceeded") {
    const rows = [...total.exceeded].sort((a, b) => b.day.localeCompare(a.day))
    const vehiclesOver = (row: SiteDay) => row.peak.closing - (row.capacity?.design ?? row.peak.closing)
    const page = pageNumber(String(popupPage), rows.length, popupSize)
    popupExport = () => rows.map((row) => ({
      "Ngày": new Date(dayStart(row.day) * 60000),
      "Bãi xe": siteById(row.site)?.label,
      "Chỗ quy hoạch": row.capacity?.design,
      "Tồn cao nhất": row.peak.closing,
      "Số xe vượt": vehiclesOver(row),
      "Số khung giờ vượt": row.exceeded,
    }))
    popupTable = (
      <>
        <ParkingTable
          rows={rows.slice((page - 1) * popupSize, page * popupSize)}
          rowKey={(row) => `${row.site}/${row.day}`}
          columns={[
            { label: "Ngày", cell: (row) => date(row.day) },
            { label: "Bãi xe", cell: (row) => <TextLink onClick={() => focusFlow(row.site, row.day)}>{siteById(row.site)?.label}</TextLink> },
            { label: "Chỗ quy hoạch", numeric: true, cell: (row) => numberText(row.capacity?.design) },
            { label: "Tồn cao nhất", numeric: true, cell: (row) => fmt(row.peak.closing) },
            { label: "Số xe vượt", numeric: true, cell: (row) => fmt(vehiclesOver(row)) },
            {
              label: "Số khung giờ vượt",
              numeric: true,
              cell: (row) => fmt(row.exceeded),
            },
          ]}
        />
        <ParkingPagination
          count={rows.length}
          page={page}
          size={popupSize}
          change={setPopupPage}
          changeSize={(size) => {
            setPopupSize(size)
            setPopupPage(1)
          }}
        />
      </>
    )
  }
  if (popup?.kind === "use") {
    const rows = breakdown(popup.ids).map((unit) => ({
      ...unit,
      total: aggregateDays(unit.rows),
    }))
    popupExport = () =>
      rows.map((row) =>
        utilizationExport(row.label, row.total, filters.vehicle),
      )
    popupTable = (
      <ParkingTable
        rows={visibleBreakdown(rows)}
        rowKey={(row) => row.key}
        rowClass={(row) =>
          row.total.opening + row.total.incoming - row.total.outgoing !==
          row.total.closing
            ? "mismatch-row"
            : row.key === "total"
              ? "parking-total"
              : ""
        }
        columns={[
          { label: "Đơn vị", cell: unitLabel },
          {
            label: "Quy hoạch",
            numeric: true,
            cell: (row) =>
              row.total.design === null ? undeclared : fmt(row.total.design),
          },
          {
            label: "Thực tế",
            numeric: true,
            cell: (row) => numberText(row.total.actual),
          },
          ...(supportsCharging(filters.vehicle)
            ? [
                {
                  label: "Chỗ sạc",
                  numeric: true,
                  cell: (row: typeof rows[number]) =>
                    numberText(row.total.charging),
                },
              ]
            : []),
          ...([
            ["Tồn đầu", "opening"],
            ["Xe vào", "incoming"],
            ["Xe ra", "outgoing"],
            ["Tồn cuối", "closing"],
          ] as const).map(
            ([label, metric]): TableColumn<typeof rows[number]> => ({
              label,
              numeric: true,
              cell: (row) => fmt(row.total[metric]),
            }),
          ),
          {
            label: "Tồn cao nhất",
            numeric: true,
            cell: (row) => {
              const value = `${
                row.total.exceeded.length ? "▲ " : ""
              }${fmt(row.total.peak)}`
              const at = row.total.peakAt
              if (row.ids.length === 1 && at)
                return (
                  <TextLink
                    onClick={() => focusFlow(row.ids[0], dayAt(at - 1))}
                  >
                    {value}
                  </TextLink>
                )
              return value
            },
          },
          {
            label: "Giờ đỗ tối đa",
            numeric: true,
            cell: (row) =>
              row.total.maxHours === null
                ? undeclared
                : fmt(row.total.maxHours),
          },
          {
            label: "Giờ đỗ thực tế",
            numeric: true,
            cell: (row) =>
              row.total.parkedHours === null
                ? "—"
                : numberText(row.total.parkedHours, 1),
          },
          {
            label: "Lấp đầy",
            numeric: true,
            cell: (row) => pct(row.total.occupancy),
          },
          {
            label: "Giờ đỗ kế hoạch",
            numeric: true,
            cell: (row) =>
              row.total.plannedHours === null
                ? undeclared
                : numberText(row.total.plannedHours, 1),
          },
          {
            label: "Đạt kế hoạch",
            numeric: true,
            cell: (row) => pct(row.total.attainment),
          },
        ]}
      />
    )
  }
  if (popup?.kind === "day-type") {
    const rows = data.dayGroups.filter(
      (row) =>
        !popup.dayType || row.label === popup.dayType || row.label === "Cả kỳ",
    )
    popupExport = () => rows.map(dayTypeExport)
    popupTable = (
      <ParkingTable
        rows={rows}
        rowKey={(row) => row.label}
        columns={[
          { label: "Loại ngày", cell: (row) => row.label },
          {
            label: "Số ngày",
            numeric: true,
            cell: (row) => fmt(row.days.length),
          },
          {
            label: "Xe vào TB / ngày",
            numeric: true,
            cell: (row) => numberText(row.incoming / row.days.length, 1),
          },
          {
            label: "Giờ đỗ thực tế TB / ngày",
            numeric: true,
            cell: (row) =>
              row.parkedHours === null
                ? undeclared
                : numberText(row.parkedHours / row.days.length, 1),
          },
          {
            label: "Lấp đầy",
            numeric: true,
            cell: (row) => pct(row.occupancy),
          },
        ]}
      />
    )
  }
  if (popup?.kind === "daily" || popup?.kind === "site-day") {
    const day = popup.day ?? detailDay
    const rows =
      popup.kind === "daily"
        ? data.daily.map((row) => ({
            ...row,
            id: row.day,
            label: date(row.day),
            ids: data.bySite.map((site) => site.id),
            peakIn: "",
            peakOut: "",
          }))
        : [
            {
              ...aggregateDays(
                data.bySite.flatMap((site) =>
                  site.daily.filter((row) => row.day === day),
                ),
              ),
              id: "total",
              label: "Tổng cộng",
              day,
              type: "",
              ids: data.bySite.map((site) => site.id),
              peakIn: "",
              peakOut: "",
            },
            ...data.byEstate.map((estate) => ({
              ...aggregateDays(
                estate.children.flatMap((site) =>
                  site.daily.filter((row) => row.day === day),
                ),
              ),
              id: estate.id,
              label: estate.name,
              day,
              type: "",
              ids: estate.children.map((site) => site.id),
              peakIn: "",
              peakOut: "",
            })),
            ...data.bySite.flatMap((site) =>
              site.daily
                .filter((row) => row.day === day)
                .map((row) => ({
                  ...aggregateDays([row]),
                  id: site.id,
                  label: site.label,
                  day,
                  type: "",
                  ids: [site.id],
                  peakIn: row.peakIn.label,
                  peakOut: row.peakOut.label,
                })),
            ),
          ]
    popupExport = () =>
      rows.map((row) => ({
        Ngày: new Date(dayStart(row.day) * 60000),
        "Đơn vị": row.label,
        "Loại ngày": row.type,
        "Tồn đầu": row.opening,
        "Xe vào": row.incoming,
        "Xe ra": row.outgoing,
        "Tồn cuối": row.closing,
        "Quy hoạch": row.design,
        "Tồn cao nhất": row.peak,
        "So với quy hoạch (%)": row.design
          ? (row.peak / row.design) * 100
          : null,
        "Giờ tồn cao nhất": row.peakAt ? new Date(row.peakAt * 60000) : null,
        "Số bãi vượt": row.exceeded.length,
        "Số khung vượt": row.exceeded.reduce(
          (total, site) => total + site.exceeded,
          0,
        ),
        "Cao điểm vào": row.peakIn,
        "Cao điểm ra": row.peakOut,
      }))
    const page = pageNumber(String(popupPage), rows.length, popupSize)
    popupTable = (
      <>
        <ParkingTable
          rows={rows.slice((page - 1) * popupSize, page * popupSize)}
          rowKey={(row) => row.id}
          rowClass={(row) => (row.exceeded.length ? "mismatch-row" : "")}
          columns={[
            {
              label: popup.kind === "daily" ? "Ngày" : "Đơn vị",
              cell: (row) =>
                popup.kind === "daily" ? (
                  <TextLink
                    onClick={() => open({ kind: "site-day", day: row.day })}
                  >
                    {row.label}
                  </TextLink>
                ) : row.id.includes(":") ? (
                  <TextLink onClick={() => focusFlow(row.id, day)}>
                    {row.label}
                  </TextLink>
                ) : (
                  row.label
                ),
            },
            ...(popup.kind === "daily"
              ? [
                  {
                    label: "Loại ngày",
                    cell: (row: typeof rows[number]) => row.type,
                  },
                ]
              : []),
            ...counts<typeof rows[number]>(),
            {
              label: "Chỗ quy hoạch",
              numeric: true,
              cell: (row) => numberText(row.design),
            },
            {
              label: "Tồn cao nhất",
              numeric: true,
              cell: (row) => (row.peakAt ? fmt(row.peak) : "—"),
            },
            ...(popup.kind === "daily"
              ? [
                  {
                    label: "So với quy hoạch",
                    numeric: true,
                    cell: (row: typeof rows[number]) =>
                      pct(ratio(row.peak, row.design)),
                  },
                ]
              : []),
            ...(popup.kind === "site-day"
              ? [
                  {
                    label: "Cao điểm vào",
                    cell: (row: typeof rows[number]) => row.peakIn || "—",
                  },
                  {
                    label: "Cao điểm ra",
                    cell: (row: typeof rows[number]) => row.peakOut || "—",
                  },
                ]
              : []),
            ...(popup.kind === "site-day"
              ? [
                  {
                    label: "Thời điểm tồn cao nhất",
                    cell: (row: typeof rows[number]) =>
                      row.id.includes(":") && row.peakAt
                        ? displayTime(row.peakAt)
                        : "—",
                  },
                ]
              : []),
            {
              label: "Vượt sức chứa",
              cell: (row) =>
                row.exceeded.length
                  ? `${row.exceeded.length} bãi · ${row.exceeded.reduce((total, item) => total + item.exceeded, 0)} khung`
                  : "—",
            },
          ]}
        />
        <ParkingPagination
          count={rows.length}
          page={page}
          size={popupSize}
          change={setPopupPage}
          changeSize={(size) => {
            setPopupSize(size)
            setPopupPage(1)
          }}
        />
      </>
    )
  }
  if (popup?.kind === "hours") {
    const allRows = byShift
      ? data.bySite.flatMap((site) => {
          const shifts = shiftIntervals(
            site.trips,
            settings,
            site.id,
            filters.vehicle,
            detailDay,
            cutoff,
          )
          const first = shifts[0],
            last = shifts[shifts.length - 1]
          return first
            ? [
                {
                  ...first,
                  id: `total/${site.id}`,
                  label: "Tổng ca",
                  end: last.end,
                  closing: last.closing,
                  incoming: shifts.reduce(
                    (total, row) => total + row.incoming,
                    0,
                  ),
                  outgoing: shifts.reduce(
                    (total, row) => total + row.outgoing,
                    0,
                  ),
                  incomplete: shifts.some((row) => row.incomplete),
                  exceeded: false,
                  site: site.id,
                  missing: false,
                  summary: true,
                },
                ...shifts.map((row) => ({
                  ...row,
                  site: site.id,
                  missing: false,
                  summary: false,
                })),
              ]
            : [
                {
                  id: site.id,
                  site: site.id,
                  label: "Chưa khai báo ca trực",
                  day: detailDay,
                  start: 0,
                  end: 0,
                  opening: 0,
                  incoming: 0,
                  outgoing: 0,
                  closing: 0,
                  design: null,
                  actual: null,
                  incomplete: true,
                  exceeded: false,
                  missing: true,
                  summary: true,
                },
              ]
        })
      : flow.map((row) => ({
          ...row,
          site: selectedFlowSite?.id ?? "",
          missing: false,
          summary: false,
        }))
    const focused = popup.interval
      ? allRows.find((row) => row.id === popup.interval)
      : undefined
    const rows = focused
      ? [focused]
      : allRows.filter(
          (row) => !byShift || row.summary || expanded.includes(row.site),
        )
    popupExport = () =>
      (focused ? [focused] : allRows).map((row) =>
        row.missing
          ? { "Bãi xe": siteById(row.site)?.label, "Ghi chú": row.label }
          : flowExport(
              byShift
                ? siteById(row.site)?.label ?? ""
                : hourlyScopeLabel,
              filters.vehicle,
              row,
            ),
      )
    popupTable = (
      <>
        <div className="parking-flow-filters">
          <Field label="Bãi hiển thị trên biểu đồ">
            <Select
              aria-label="Bãi hiển thị trên biểu đồ"
              value={byShift ? (detailSite?.id ?? "") : (selectedFlowSite?.id ?? "")}
              options={
                !byShift && data.bySite.length > 1
                  ? [
                      { value: "", label: `Tất cả bãi (${data.bySite.length} bãi)` },
                      ...data.bySite.map((site) => ({ value: site.id, label: site.label })),
                    ]
                  : data.bySite.map((site) => ({ value: site.id, label: site.label }))
              }
              onChange={(event) => {
                setPopup({ kind: "hours" })
                update({ flowSite: event.target.value || null, focus: null })
              }}
            />
          </Field>
          {byShift && (
            <Field label="Ngày lưu lượng">
              <Input type="date" aria-label="Ngày lưu lượng" min={data.days[0]} max={filters.end} value={detailDay}
                onChange={(event) => {
                  if (!data.days.includes(event.target.value)) return
                  setPopup({ kind: "hours" })
                  update({ flowDay: event.target.value, focus: null })
                }} />
            </Field>
          )}
        </div>
        <div className="parking-inline mb-3">
          <Segments
            options={["Giờ", "Ca"]}
            value={byShift ? "Ca" : "Giờ"}
            change={(value) => {
              setPopup({ kind: "hours" })
              update({ flow: value })
            }}
          />
          {focused && (
            <TextLink onClick={() => setPopup({ kind: "hours" })}>
              Xem tất cả {byShift ? "ca" : "khung giờ"}
            </TextLink>
          )}
        </div>
        <ParkingTable
          rows={rows}
          rowKey={(row) => row.id}
          rowClass={(row) => (row.exceeded ? "mismatch-row" : "")}
          columns={[
            ...(byShift
              ? [
                  {
                    label: "Bãi xe",
                    cell: (row: typeof rows[number]) =>
                      row.summary && !row.missing ? (
                        <TextLink
                          onClick={() =>
                            setExpanded((keys) =>
                              keys.includes(row.site)
                                ? keys.filter((id) => id !== row.site)
                                : [...keys, row.site],
                            )
                          }
                        >
                          {expanded.includes(row.site) ? "▾" : "▸"}{" "}
                          {siteById(row.site)?.label}
                        </TextLink>
                      ) : row.missing || focused ? (
                        siteById(row.site)?.label
                      ) : (
                        "—"
                      ),
                  },
                ]
              : []),
            {
              label: byShift ? "Ca trực" : "Khung giờ",
              cell: (row) => row.label,
            },
            ...counts<typeof rows[number]>(),
            ...(!byShift
              ? [
                  {
                    label: "Chỗ trống",
                    numeric: true,
                    cell: (row: typeof rows[number]) =>
                      row.actual === null
                        ? "—"
                        : fmt(Math.round((row.actual - row.closing) * 10) / 10),
                  },
                  {
                    label: "Tỷ lệ sử dụng",
                    numeric: true,
                    cell: (row: typeof rows[number]) =>
                      pct(ratio(row.closing, row.actual)),
                  },
                ]
              : []),
            {
              label: "Ghi chú",
              cell: (row) =>
                [
                  row.incomplete && !row.missing ? "Chưa đủ số liệu" : "",
                  row.exceeded ? "▲ Vượt sức chứa" : "",
                  !byShift && row.id === avgPeakIn?.id
                    ? "Cao điểm vào"
                    : "",
                  !byShift && row.id === avgPeakOut?.id
                    ? "Cao điểm ra"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "—",
            },
          ]}
        />
      </>
    )
  }
  if (popup?.kind === "duration") {
    const rows = breakdown().map((unit) => ({
      ...unit,
      stats:
        unit.key === "total"
          ? duration
          : durationStats(
              data.periodTrips.filter((trip) => unit.ids.includes(trip.site)),
              settings,
              filters,
              data.days,
              guest,
            ),
    }))
    popupExport = () =>
      rows.map((row) => durationExport(row.label, filters.vehicle, row.stats))
    popupTable = (
      <>
        <div className="parking-inline mb-3">
          <Select aria-label="Nhóm khách hàng" value={guest}
            options={[allOption("Tất cả nhóm khách hàng"), ...parkingGroups]}
            onChange={(event) => update({ guest: event.target.value })} />
          <Segments options={["Số lượt", "Tỷ lệ"]} value={showRatios ? "Tỷ lệ" : "Số lượt"}
            change={(value) => setShowRatios(value === "Tỷ lệ")} />
        </div>
        <ParkingTable
          rows={visibleBreakdown(rows)}
          rowKey={(row) => row.key}
          rowClass={(row) => (row.key === "total" ? "parking-total" : "")}
          columns={[
            { label: "Đơn vị", cell: unitLabel },
            ...duration.groups.map(
              ({ label }, index): TableColumn<typeof rows[number]> => ({
                label,
                numeric: true,
                cell: (row) =>
                  showRatios
                    ? pct(
                        ratio(
                          row.stats.groups[index].trips.length,
                          row.stats.departed.length,
                        ),
                      )
                    : fmt(row.stats.groups[index].trips.length),
              }),
            ),
            {
              label: "Tổng lượt ra",
              numeric: true,
              cell: (row) => fmt(row.stats.departed.length),
            },
            {
              label: "TG đỗ TB (giờ)",
              numeric: true,
              cell: (row) => numberText(row.stats.average, 2),
            },
            {
              label: "Lượt qua đêm",
              numeric: true,
              cell: (row) => fmt(row.stats.nightly.length),
            },
            {
              label: "Xe chưa ra",
              numeric: true,
              cell: (row) => fmt(row.stats.remaining.length),
            },
            {
              label: "Tồn bất thường",
              numeric: true,
              cell: (row) => fmt(row.stats.unusual.length),
            },
          ]}
        />
      </>
    )
  }

  if (!data.days.length)
    return (
      <div className="panel parking-empty">
        Chưa có dữ liệu trước ngày {date(goLive)}.
      </div>
    )
  if (!data.bySite.length)
    return (
      <div className="panel parking-empty">
        <NoMatches clear={resetFilters} />
      </div>
    )
  const chartUnits = [
    { id: "total", label: "Toàn bộ", total, ids: undefined },
    ...(utilizationMode === "Công ty PnL"
      ? data.byEstate.map((estate) => ({
          id: estate.id,
          label: estate.short,
          total: estate.total,
          ids: estate.children.map((site) => site.id),
        }))
      : data.bySite.map((site) => ({
          id: site.id,
          label: site.label,
          total: site.total,
          ids: [site.id],
        }))),
  ].map((unit) => {
    const occ = unit.total.occupancy
    const att = unit.total.attainment
    const target =
      unit.total.plannedHours === null || occ === null
        ? null
        : att !== null && att > 0
          ? occ / att
          : ratio(unit.total.plannedHours, unit.total.maxHours)
    return { ...unit, target }
  })
  const bulletScale = Math.max(
    1,
    ...chartUnits.flatMap(({ total: row, target }) => [
      row.occupancy ?? 0,
      target ?? 0,
    ]),
  )
  const durationColors = ["var(--chart-1)", "var(--chart-3)", "var(--chart-5)", "var(--chart-2)", "var(--chart-4)"]
  const donutRadius = 64
  const donutCircumference = 2 * Math.PI * donutRadius
  const donutSlices = (() => {
    let offset = 0
    const totalCount = duration.departed.length
    return duration.groups.map(({ label, trips }, index) => {
      const share = totalCount > 0 ? trips.length / totalCount : 0
      const length = share * donutCircumference
      const slice = {
        label,
        count: trips.length,
        share,
        color: durationColors[index % durationColors.length],
        length,
        offset,
        bucket: index + 1,
      }
      offset += length
      return slice
    })
  })()
  const dailyPoints = data.daily.map((row) => ({
    id: row.day,
    label: row.day.slice(8),
    detail: date(row.day),
    incoming: row.incoming,
    outgoing: row.outgoing,
    line: row.peak,
    limit: row.design,
    tint:
      row.type === "Lễ tết"
        ? "holiday"
        : row.type === "Cuối tuần"
          ? "weekend"
          : "",
    warning: row.exceeded.length > 0,
    action: () => open({ kind: "site-day", day: row.day }),
  }))
  const chartMetrics = [
    {
      label: "Lấp đầy",
      value: pct(total.occupancy),
      hint: "Giờ đỗ thực tế / tối đa",
      icon: <Gauge size={17} />,
    },
    {
      label: "Đạt kế hoạch",
      value: pct(total.attainment),
      hint: "Giờ đỗ thực tế / kế hoạch",
      icon: <Layers3 size={17} />,
    },
    {
      label: "Xe vào trong kỳ",
      value: fmt(total.incoming),
      hint: `TB ${numberText(total.incoming / data.days.length)} xe / ngày`,
      icon: <ArrowDownToLine size={17} />,
    },
    {
      label: "Tồn cao nhất",
      value: `${fmt(total.peak)} / ${numberText(total.design)}`,
      hint: total.peakAt ? date(dayAt(total.peakAt - 1)) : "—",
      icon: <TrendingUp size={17} />,
    },
    {
      label: "Thời gian đỗ trung bình",
      value:
        allDuration.average === null
          ? "—"
          : `${numberText(allDuration.average, 2)} giờ`,
      hint: `${fmt(allDuration.nightly.length)} lượt qua đêm`,
      icon: <Clock3 size={17} />,
    },
    {
      label: "Ngày có bãi vượt sức chứa",
      value: `${exceededDays} ngày`,
      hint: exceededDays > 0 && <TextLink onClick={() => open({ kind: "exceeded" })}>Xem số liệu theo bãi</TextLink>,
      icon: <TriangleAlert size={17} />,
      warning: exceededDays > 0,
    },
  ]
  return (
    <>
      {!security && (
        <div className="parking-kpis">
          {chartMetrics.map((metric) => (
            <div className={`summary-card ${metric.warning ? "parking-kpi-warning" : ""}`} key={metric.label}>
              <div className="summary-top">
                <span>{metric.label}</span>
                <span className="summary-icon">{metric.icon}</span>
              </div>
              <div className="summary-value">{metric.value}</div>
              <div className="summary-sub">{metric.hint}</div>
            </div>
          ))}
        </div>
      )}
      <div className="parking-chart-layout">
        {!security && (
          <>
            <Chart
              title="Lấp đầy và đạt kế hoạch"
              description={scope}
              icon={<BarChart3 size={18} />}
              note={hasHolidayDays
                ? "Chọn thanh để xem bảng số liệu. Vạch cam đánh dấu mốc kế hoạch; ngày lễ lấy theo Sự kiện và ngày lễ → Ngày lễ."
                : "Chọn thanh để xem bảng số liệu. Vạch cam đánh dấu mốc kế hoạch; kỳ đang xem không có ngày lễ."}
              details={() => open({ kind: "use" })}
            >
              <div className="parking-bullet-axis" aria-hidden="true">
                <span />
                <div className="parking-bullet-ticks">
                  {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
                    <span
                      key={tick}
                      style={{ left: `${(tick / bulletScale) * 100}%` }}
                    >
                      {Math.round(tick * 100)}%
                    </span>
                  ))}
                </div>
                <span />
              </div>
              <div className="parking-utilization">
                {chartUnits.map((unit) => {
                  const occ = unit.total.occupancy
                  const att = unit.total.attainment
                  const target = unit.target
                  const metPlan = att !== null && att >= 1
                  return (
                    <div
                      className={`parking-bullet-row${unit.id === "total" ? " is-total" : ""}`}
                      key={unit.id}
                    >
                      <strong title={unit.label}>{unit.label}</strong>
                      {occ === null ? (
                        <div className="parking-bullet-empty">Chưa khai báo</div>
                      ) : (
                        <button
                          type="button"
                          className="parking-bullet-track"
                          title={[
                            unit.label,
                            `Lấp đầy ${pct(occ)}`,
                            att !== null
                              ? `Đạt ${pct(att)} kế hoạch`
                              : unit.total.plannedHours === null
                                ? "Chưa khai báo kế hoạch"
                                : "",
                            "Bấm để xem bảng số liệu",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          aria-label={`${unit.label} · Lấp đầy ${pct(occ)} · Xem bảng số liệu`}
                          onClick={() => open({ kind: "use", ids: unit.ids })}
                        >
                          <span
                            className="parking-bullet-fill"
                            style={{
                              width: `${Math.min(100, (occ / bulletScale) * 100)}%`,
                            }}
                          />
                          {target !== null && (
                            <span
                              className="parking-bullet-target"
                              style={{
                                left: `${Math.min(100, (target / bulletScale) * 100)}%`,
                              }}
                            />
                          )}
                        </button>
                      )}
                      <div className="parking-bullet-values">
                        <span className="parking-bullet-occ">
                          {occ === null ? "—" : pct(occ)}
                        </span>
                        <span className="parking-bullet-sep" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`parking-bullet-plan${metPlan ? " is-met" : ""}`}
                        >
                          {att !== null ? (
                            `Đạt ${pct(att)} KH`
                          ) : unit.total.plannedHours === null ? (
                            <small>Chưa có KH</small>
                          ) : (
                            "—"
                          )}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
              <Legend
                entries={[
                  ["Lấp đầy thực tế", chartColors[0]],
                  ["Mốc kế hoạch", "var(--attention)"],
                  ["Công suất tối đa (100%)", "var(--muted)"],
                ]}
              />
              <div className="parking-daytype-strip">
                <div className="parking-daytype-head">
                  <span>
                    <CalendarDays size={13} />
                    <strong>Lấp đầy theo loại ngày</strong>
                    {total.occupancy !== null && (
                      <em className="parking-daytype-avg">
                        Cả kỳ {pct(total.occupancy)}
                      </em>
                    )}
                  </span>
                  <TextLink onClick={() => open({ kind: "day-type" })}>
                    Bảng loại ngày
                  </TextLink>
                </div>
                <div className="parking-daytype-grid">
                  {dayTypes.map((label, index) => {
                    const row = data.dayGroups.find(
                      (group) => group.label === label,
                    )
                    const delta =
                      row?.occupancy != null && total.occupancy != null
                        ? (row.occupancy - total.occupancy) * 100
                        : null
                    const content = (
                      <>
                        <div className="parking-daytype-top">
                          <span>
                            <i style={{ background: chartColors[index] }} />
                            {label}
                          </span>
                          <small>
                            {row ? `${row.days.length} ngày` : "0 ngày"}
                          </small>
                        </div>
                        <div className="parking-daytype-main">
                          <strong>{pct(row?.occupancy ?? null)}</strong>
                          {delta !== null && Math.abs(delta) >= 0.05 && (
                            <span
                              className={`parking-daytype-delta${delta > 0 ? " up" : " down"}`}
                            >
                              {delta > 0 ? "+" : ""}
                              {numberText(delta, 1)}%
                            </span>
                          )}
                        </div>
                        <div className="parking-daytype-sub">
                          {row
                            ? `${numberText(row.incoming / row.days.length)} xe vào/ngày`
                            : "Không có trong kỳ"}
                        </div>
                      </>
                    )
                    return row ? (
                      <button
                        type="button"
                        key={label}
                        className="parking-daytype-item is-clickable"
                        onClick={() => open({ kind: "day-type", dayType: label })}
                        title={`${label} · Lấp đầy ${pct(row.occupancy)} · Xem bảng số liệu`}
                      >
                        {content}
                      </button>
                    ) : (
                      <div key={label} className="parking-daytype-item is-empty">
                        {content}
                      </div>
                    )
                  })}
                </div>
                {!hasHolidayDays && holidayOutsidePeriod && (
                  <div className="parking-holiday-period">
                    <span>
                      Ngày lễ gần kỳ này nhất ·{" "}
                      {date(holidayOutsidePeriod.effective)}
                    </span>
                    <Button
                      variant="link"
                      onClick={() => {
                        const start = shiftDay(
                          holidayOutsidePeriod.effective,
                          -3,
                        )
                        const end = shiftDay(holidayOutsidePeriod.effective, 3)
                        update({
                          start: start < goLive ? goLive : start,
                          end: end > cutoff ? cutoff : end,
                        })
                      }}
                    >
                      Xem kỳ có ngày lễ
                      <ArrowUpRight size={13} />
                    </Button>
                  </div>
                )}
              </div>
            </Chart>
            <Chart
              title="Lượt xe theo thời gian đỗ"
              description={`${guest ? `${guest} · ` : ""}${fmt(duration.nightly.length)} lượt qua đêm · ${fmt(duration.unusual.length)} xe tồn bất thường`}
              icon={<Clock3 size={18} />}
              note="Chỉ tính lượt đã ra trong kỳ."
              details={() => open({ kind: "duration" })}
            >
              {duration.departed.length ? (
                <div className="parking-donut-wrap">
                  <div className="parking-donut-chart">
                    <svg
                      viewBox="0 0 180 180"
                      className="parking-donut-svg"
                      role="img"
                      aria-label={`Phân bố ${fmt(duration.departed.length)} lượt xe theo thời gian đỗ`}
                    >
                      <circle
                        cx="90"
                        cy="90"
                        r={donutRadius}
                        fill="none"
                        stroke="var(--muted)"
                        strokeWidth="26"
                      />
                      {donutSlices.map((slice) => {
                        if (slice.count === 0) return null
                        const isActive = activeSlice === slice.label
                        const isDimmed = activeSlice !== "" && !isActive
                        const gap = slice.length > 3 ? 1.5 : 0
                        const dash = `${Math.max(0, slice.length - gap)} ${donutCircumference}`
                        return (
                          <circle
                            key={slice.label}
                            cx="90"
                            cy="90"
                            r={donutRadius}
                            fill="none"
                            stroke={slice.color}
                            strokeWidth={isActive ? 30 : 26}
                            strokeDasharray={dash}
                            strokeDashoffset={-slice.offset}
                            transform="rotate(-90 90 90)"
                            className={`parking-donut-slice${isDimmed ? " is-dimmed" : ""}`}
                            onMouseEnter={() => setActiveSlice(slice.label)}
                            onMouseLeave={() => setActiveSlice("")}
                          >
                            <title>{`${slice.label} · ${fmt(slice.count)} lượt (${pct(slice.share)})`}</title>
                          </circle>
                        )
                      })}
                    </svg>
                    <div className="parking-donut-center">
                      <strong>{fmt(duration.departed.length)}</strong>
                      <span>lượt đã ra</span>
                      <em>TB {numberText(duration.average, 2)} giờ</em>
                    </div>
                  </div>
                  <div className="parking-donut-legend">
                    {donutSlices.map((slice) => {
                      const isActive = activeSlice === slice.label
                      const isDimmed = activeSlice !== "" && !isActive
                      const hasCount = slice.count > 0
                      return (
                        <div
                          key={slice.label}
                          className={`parking-donut-row${hasCount ? (isActive ? " is-active" : "") : " is-zero"}${isDimmed ? " is-dimmed" : ""}`}
                          onMouseEnter={hasCount ? () => setActiveSlice(slice.label) : undefined}
                          onMouseLeave={hasCount ? () => setActiveSlice("") : undefined}
                        >
                          <span className="parking-donut-label">
                            <i style={{ background: slice.color }} />
                            <span>{slice.label}</span>
                          </span>
                          <span className="parking-donut-stats">
                            <strong>{fmt(slice.count)}</strong>
                            <small>{pct(slice.share)}</small>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="parking-empty">
                  <NoMatches clear={() => update({ guest: null })} />
                </div>
              )}
            </Chart>
          </>
        )}
        <Chart
          className="parking-chart-full"
          title="Xe vào, xe ra và tồn cao nhất mỗi ngày"
          description={`${scope} · ${period}`}
          icon={<TrendingUp size={18} />}
          note="Chọn từng ngày trên biểu đồ để xem số liệu từng bãi. Ký hiệu ▲ đánh dấu ngày có bãi vượt sức chứa."
          details={() => open({ kind: "daily" })}
        >
          <Plot
            minWidth={Math.max(0, dailyPoints.length * 31 + 42)}
            points={dailyPoints}
          />
          <Legend
            entries={[
              ["Xe vào", chartColors[0]],
              ["Xe ra", chartColors[2]],
              ["Tồn cao nhất", chartColors[1]],
              ["Chỗ quy hoạch", "var(--destructive)"],
              ["Cuối tuần", "var(--muted)"],
              ["Lễ tết", "var(--attention-muted)"],
            ]}
          />
        </Chart>
        <div ref={chartRef} className="parking-chart-full">
          <Chart
            title={byShift ? "Lưu lượng theo ca" : "Lưu lượng trung bình theo giờ"}
            description={
              byShift
                ? `${detailSite?.label ?? "—"} · ${date(detailDay)}`
                : `${hourlyScopeLabel} · Trung bình ${data.days.length} ngày (${period})`
            }
            icon={<TrendingUp size={18} />}
            headerExtra={
              data.bySite.length > 0 ? (
                <Select
                  className="parking-chart-site-select"
                  aria-label="Chọn bãi xe cho biểu đồ lưu lượng"
                  value={byShift ? (detailSite?.id ?? "") : (selectedFlowSite?.id ?? "")}
                  options={
                    !byShift && data.bySite.length > 1
                      ? [
                          { value: "", label: `Tất cả bãi (${data.bySite.length} bãi)` },
                          ...data.bySite.map((site) => ({ value: site.id, label: site.label })),
                        ]
                      : data.bySite.map((site) => ({ value: site.id, label: site.label }))
                  }
                  onChange={(event) =>
                    update({ flowSite: event.target.value || null, focus: null })
                  }
                />
              ) : null
            }
            note={
              byShift
                ? "Ca qua nửa đêm được tính cho ngày bắt đầu ca."
                : "Giá trị trung bình mỗi khung giờ trên toàn kỳ báo cáo; số xe trong bãi tính tại cuối mỗi khung giờ."
            }
            details={() => open({ kind: "hours" })}
          >
            {flow.length ? (
              <>
                <Plot
                  minWidth={byShift ? undefined : 680}
                  points={flow.map((row) => ({
                    id: row.id,
                    detail: row.label,
                    label: byShift
                      ? row.label.split(" · ")[0]
                      : `${row.label.slice(0, 2)}h`,
                    incoming: row.incomplete ? undefined : row.incoming,
                    outgoing: row.incomplete ? undefined : row.outgoing,
                    line: row.incomplete ? undefined : row.closing,
                    limit: row.design,
                    tint: row.exceeded ? "over" : "",
                    warning: row.exceeded,
                    sub: row.incomplete ? "Chưa đủ số liệu" : undefined,
                    action: () => open({ kind: "hours", interval: row.id }),
                  }))}
                />
                <Legend
                  entries={[
                    ["Xe vào", chartColors[0]],
                    ["Xe ra", chartColors[2]],
                    ["Số xe trong bãi", chartColors[1]],
                    ["Chỗ quy hoạch", "var(--destructive)"],
                  ]}
                />
              </>
            ) : (
              <div className="parking-empty">
                {byShift ? "Chưa khai báo ca trực" : "Chưa có dữ liệu"}
                {!security && (
                  <TextLink
                    onClick={() => showCapacity(byShift ? "schedules" : "capacities")}
                  >
                    Cấu hình bãi xe
                  </TextLink>
                )}
              </div>
            )}
          </Chart>
        </div>
      </div>
      {popup && (
        <Overlay
          wide
          title={`${popupTitles[popup.kind]} · Số liệu chi tiết`}
          subtitle={`${scope} · ${period} · ${filters.vehicle}`}
          onClose={() => setPopup(null)}
          footer={
            <>
              {canExport(access) && (
                <ExportButton
                  onClick={() =>
                    exportFile("SoLieuChoDo", () => ({
                      "Số liệu": popupExport(),
                    }))
                  }
                />
              )}
              <Button onClick={() => setPopup(null)}>Đóng</Button>
            </>
          }
        >
          <div className="parking-chips">
            {popup.ids?.map((id) => (
              <span key={id}>{siteById(id)?.label}</span>
            ))}
            {popup.dayType && <span>{popup.dayType}</span>}
            {popup.kind === "hours" && (
              <span>
                {byShift
                  ? `${date(detailDay)}${detailSite ? ` · ${detailSite.label}` : ""}`
                  : `Trung bình ${data.days.length} ngày (${period}) · ${hourlyScopeLabel}`}
              </span>
            )}
            {popup.kind === "duration" && guest && <span>{guest}</span>}
          </div>
          {(popup.kind === "use" || popup.kind === "day-type") && (
            <div className="parking-inline mb-3">
              <Segments
                options={["Theo đơn vị", "Theo loại ngày"]}
                value={
                  popup.kind === "day-type" ? "Theo loại ngày" : "Theo đơn vị"
                }
                change={(value) =>
                  open({
                    kind: value === "Theo loại ngày" ? "day-type" : "use",
                  })
                }
              />
              {popup.kind === "use" && (
                <>
                  <span className="field-label">Nhóm trên biểu đồ</span>
                  <Segments
                    options={["Công ty PnL", "Bãi"]}
                    value={utilizationMode}
                    change={(value) => update({ unit: value })}
                  />
                </>
              )}
            </div>
          )}
          {popup.kind === "use" &&
            total.occupancy === null &&
            data.bySite.some((site) => site.total.maxHours === null) && (
              <div className="parking-banner">
                Một số bãi chưa khai báo sức chứa hoặc giờ khai thác.
                {canDeclare(access) && (
                  <TextLink
                    onClick={() => {
                      setPopup(null)
                      showCapacity("capacities")
                    }}
                  >
                    Xem khai báo bãi xe
                  </TextLink>
                )}
              </div>
            )}
          {popupTable}
        </Overlay>
      )}
    </>
  )
}
