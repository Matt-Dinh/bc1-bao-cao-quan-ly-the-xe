import { useState } from "react"
import { fmt } from "./data"
import { money, percentage } from "./revenue-tables"

type Item = { id?: string; label: string; value: number; color: string; action?: () => void; detail?: string }
const compact = (value: number) => Math.abs(value) >= 1e6 ? `${(value / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr` : fmt(value)
const axisTick = (value: number) => {
  if (value === 0) return "0"
  if (Math.abs(value) >= 1e6) return `${(value / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`
  if (Math.abs(value) >= 1e3) return `${(value / 1e3).toLocaleString("vi-VN", { maximumFractionDigits: 0 })} k`
  return fmt(value)
}

function niceAxis(maxValue: number) {
  if (maxValue <= 0) return { yMax: 1, ticks: [0] }
  const rawStep = (maxValue * 1.16) / 4
  const exp = Math.floor(Math.log10(rawStep))
  const mag = Math.pow(10, exp)
  const norm = rawStep / mag
  const stepUnit = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n >= norm) ?? 10
  const step = stepUnit * mag
  return { yMax: step * 4, ticks: [0, step, step * 2, step * 3, step * 4] }
}

function monotonePath(points: { x: number; y: number }[], minY: number, maxY: number) {
  if (!points.length) return ""
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  const n = points.length
  const d: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x
    d.push(dx ? (points[i + 1].y - points[i].y) / dx : 0)
  }
  const m = new Array<number>(n).fill(0)
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) {
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
    } else {
      const a = m[i] / d[i]
      const b = m[i + 1] / d[i]
      const h = a * a + b * b
      if (h > 9) {
        const t = 3 / Math.sqrt(h)
        m[i] = t * a * d[i]
        m[i + 1] = t * b * d[i]
      }
    }
  }
  const clamp = (y: number) => Math.max(minY, Math.min(maxY, y))
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const dx = (points[i + 1].x - points[i].x) / 3
    const c1x = points[i].x + dx
    const c1y = clamp(points[i].y + m[i] * dx)
    const c2x = points[i + 1].x - dx
    const c2y = clamp(points[i + 1].y - m[i + 1] * dx)
    path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${points[i + 1].x.toFixed(1)} ${points[i + 1].y.toFixed(1)}`
  }
  return path
}

export type DailyTrendMethod = {
  key: string
  label: string
  color: string
  total: number
  cashless?: boolean
  onDrill?: () => void
}

export type DailyTrendPoint = {
  day: string
  label: string
  subLabel?: string
  weekend?: boolean
  total: number
  values: Record<string, number>
  onSelectDay?: (methodKey?: string) => void
}

export function RevenueDailyTrend({
  days,
  methods,
}: {
  days: DailyTrendPoint[]
  methods: DailyTrendMethod[]
}) {
  const [focus, setFocus] = useState<string | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  if (!days.length) return <div className="parking-empty">Chưa có dữ liệu</div>

  const activeMethod = focus ? methods.find((item) => item.key === focus) ?? null : null
  const seriesColor = activeMethod ? activeMethod.color : "var(--chart-1)"
  const values = days.map((item) => (activeMethod ? item.values[activeMethod.key] ?? 0 : item.total))
  const seriesSum = values.reduce((n, v) => n + v, 0)
  const activeAverage = days.length > 1 ? Math.round(seriesSum / days.length) : 0
  const maxVal = Math.max(0, ...values)
  const { yMax, ticks } = niceAxis(maxVal)

  const W = 740
  const H = 204
  const padL = 56
  const padR = 30
  const padT = 26
  const padB = 12
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const baseY = padT + plotH
  const yFor = (val: number) => baseY - (yMax > 0 ? (Math.max(0, val) / yMax) * plotH : 0)
  const xPad = days.length === 1 ? plotW / 2 : Math.min(34, plotW / (days.length * 2.2))
  const spanW = plotW - xPad * 2
  const xFor = (index: number) => (days.length === 1 ? padL + plotW / 2 : padL + xPad + (index / (days.length - 1)) * spanW)

  const points = days.map((item, index) => ({ x: xFor(index), y: yFor(values[index]), value: values[index], item }))
  const linePath = monotonePath(points, padT, baseY)
  const areaPath = points.length > 1
    ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`
    : ""
  const avgY = activeAverage > 0 ? yFor(activeAverage) : null
  const colStep = days.length > 1 ? spanW / (days.length - 1) : plotW
  const bandW = Math.min(62, Math.max(16, colStep * 0.66))
  const dense = days.length > 10
  const labelStep = days.length > 14 ? Math.ceil(days.length / 10) : 1
  const hasWeekend = days.some((item) => item.weekend)
  const gradId = `revenue-area-grad-${activeMethod ? activeMethod.key.replace(/[^a-zA-Z0-9]/g, "") : "total"}`

  const grandTotal = methods.reduce((n, item) => n + item.total, 0)
  const cashlessTotal = methods.filter((item) => item.cashless).reduce((n, item) => n + item.total, 0)
  const sortedMethods = [...methods].sort((a, b) => b.total - a.total)
  const hoveredPoint = hovered !== null ? points[hovered] : null

  return <div className="revenue-daily-layout">
    <div className="revenue-trend-panel">
      <div className="revenue-trend-head">
        <div className="revenue-trend-keys">
          <span className="revenue-trend-series">
            <i style={{ backgroundColor: seriesColor }} />
            {activeMethod ? `Xu hướng ngày · ${activeMethod.label}` : "Tổng tiền thu & voucher"}
          </span>
          {activeMethod && <button type="button" className="revenue-trend-reset" onClick={() => setFocus(null)}>× Xem tổng</button>}
          {activeAverage > 0 && <span className="revenue-trend-avg-key"><i />Trung bình ngày ({compact(activeAverage)})</span>}
        </div>
        {hasWeekend && <span className="revenue-trend-wknd-key"><i />Cuối tuần (T7/CN)</span>}
      </div>

      <div className="revenue-trend-stage" onMouseLeave={() => setHovered(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="revenue-area-svg" role="img"
          aria-label={`${activeMethod ? activeMethod.label : "Tổng tiền thu và voucher"} theo ngày · Tổng ${money(seriesSum)}`}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: seriesColor }} stopOpacity="0.22" />
              <stop offset="100%" style={{ stopColor: seriesColor }} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {points.map((pt) => pt.item.weekend && <rect key={`wk-${pt.item.day}`}
            x={Math.max(padL, pt.x - bandW / 2)} y={padT}
            width={Math.min(bandW, padL + plotW - Math.max(padL, pt.x - bandW / 2))} height={plotH}
            rx="3" fill="var(--brand-muted)" />)}

          {ticks.map((tick) => {
            const y = yFor(tick)
            const isZero = tick === 0
            return <g key={tick}>
              <line x1={padL} x2={padL + plotW} y1={y} y2={y}
                stroke={isZero ? "var(--input)" : "var(--border)"} strokeWidth="1" strokeDasharray={isZero ? undefined : "3 3"} />
              <text x={padL - 10} y={y + 3.5} textAnchor="end" className="revenue-axis-label">{axisTick(tick)}</text>
            </g>
          })}

          {areaPath && maxVal > 0 && <path d={areaPath} fill={`url(#${gradId})`} />}
          {points.length > 1 && <path d={linePath} fill="none" stroke={seriesColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}

          {avgY !== null && <g className="revenue-avg-line">
            <line x1={padL} x2={padL + plotW} y1={avgY} y2={avgY} stroke="var(--muted-foreground)" strokeWidth="1.25" strokeDasharray="5 4" />
            <text x={padL + plotW + 5} y={avgY + 3.5} className="revenue-avg-tag">TB</text>
          </g>}

          {hoveredPoint && <line x1={hoveredPoint.x} x2={hoveredPoint.x} y1={padT - 4} y2={baseY}
            stroke={seriesColor} strokeWidth="1" strokeOpacity="0.35" strokeDasharray="3 3" />}

          {points.map((pt, index) => {
            const isHovered = hovered === index
            const showValue = (!dense || isHovered) && pt.value > 0
            const hitX = days.length === 1 ? padL : Math.max(padL, pt.x - colStep / 2)
            const hitRight = days.length === 1 ? padL + plotW : Math.min(padL + plotW, pt.x + colStep / 2)
            return <g key={pt.item.day}>
              {showValue && <text x={pt.x} y={Math.max(13, pt.y - 10)} textAnchor="middle"
                className={`revenue-point-label${isHovered ? " is-active" : ""}`}>
                {compact(pt.value)}
              </text>}
              <circle cx={pt.x} cy={pt.y} r={isHovered ? 6 : dense ? 3.2 : 4.6}
                fill="var(--background)" stroke={seriesColor} strokeWidth={isHovered ? 2.8 : 2.2} />
              <rect x={hitX} y={padT - 6} width={Math.max(8, hitRight - hitX)} height={plotH + 10}
                fill="transparent" style={{ cursor: pt.item.onSelectDay && pt.value > 0 ? "pointer" : "default" }}
                onMouseEnter={() => setHovered(index)}
                onClick={pt.item.onSelectDay ? () => pt.value > 0 && pt.item.onSelectDay!(activeMethod?.key) : undefined} />
            </g>
          })}
        </svg>

        {hoveredPoint && <div className={`revenue-daily-tooltip${hoveredPoint.x > W * 0.62 ? " is-left" : ""}`}
          style={{ left: `${(hoveredPoint.x / W) * 100}%` }}>
          <div className="revenue-tooltip-head">
            <span>{hoveredPoint.item.label}{hoveredPoint.item.subLabel ? ` · ${hoveredPoint.item.subLabel}` : ""}</span>
            <strong>{money(hoveredPoint.item.total)}</strong>
          </div>
          <div className="revenue-tooltip-rows">
            {sortedMethods.map((method) => {
              const v = hoveredPoint.item.values[method.key] ?? 0
              return <div key={method.key} className={activeMethod?.key === method.key ? "is-active" : ""}>
                <span><i style={{ backgroundColor: method.color }} />{method.label}</span>
                <strong>{fmt(v)}</strong>
              </div>
            })}
          </div>
          {hoveredPoint.item.onSelectDay && hoveredPoint.value > 0 && <div className="revenue-tooltip-hint">Nhấn để tra cứu {activeMethod ? `${activeMethod.label} ` : ""}ngày {hoveredPoint.item.label}</div>}
        </div>}

        <div className="revenue-daily-xaxis">
          {points.map((pt, index) => {
            const visible = !dense || index === 0 || index === points.length - 1 || index % labelStep === 0 || hovered === index
            const cls = `revenue-daily-day${pt.item.weekend ? " is-weekend" : ""}${hovered === index ? " is-hovered" : ""}${!visible ? " is-subtle" : ""}`
            return pt.item.onSelectDay ? <button key={pt.item.day} type="button"
              className={cls}
              style={{ left: `${(pt.x / W) * 100}%` }}
              disabled={pt.value <= 0}
              aria-label={`${pt.item.label} · ${activeMethod ? activeMethod.label : "Tổng"} ${money(pt.value)}`}
              title={`${pt.item.label}${pt.item.subLabel ? ` (${pt.item.subLabel})` : ""} · ${money(pt.value)}`}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => pt.item.onSelectDay!(activeMethod?.key)}>
              <span>{pt.item.label}</span>
              {pt.item.subLabel && <small>{pt.item.subLabel}</small>}
            </button> : <div key={pt.item.day}
              className={cls}
              style={{ left: `${(pt.x / W) * 100}%` }}
              title={`${pt.item.label}${pt.item.subLabel ? ` (${pt.item.subLabel})` : ""} · ${money(pt.value)}`}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}>
              <span>{pt.item.label}</span>
              {pt.item.subLabel && <small>{pt.item.subLabel}</small>}
            </div>
          })}
        </div>
      </div>
    </div>

    <aside className="revenue-mix-panel" aria-label="Cơ cấu theo hình thức thanh toán trong kỳ">
      <div className="revenue-mix-head">
        <span>Cơ cấu theo hình thức thanh toán</span>
        <strong>{money(grandTotal)}</strong>
      </div>
      <div className="revenue-mix-list">
        {sortedMethods.map((method) => {
          const isActive = activeMethod?.key === method.key
          const sharePct = grandTotal > 0 ? (method.total / grandTotal) * 100 : 0
          return <div key={method.key} className={`revenue-mix-row${isActive ? " is-active" : ""}`}>
            <div className="revenue-mix-top">
              <button type="button" className="revenue-mix-name" aria-pressed={isActive}
                title={isActive ? `Bỏ lọc xu hướng ${method.label}` : `Xem xu hướng ngày của ${method.label}`}
                onClick={() => setFocus((prev) => (prev === method.key ? null : method.key))}>
                <i style={{ backgroundColor: method.color }} />
                <span>{method.label}</span>
                {isActive && <em>Đang xem</em>}
              </button>
              {method.onDrill ? <button type="button" className="revenue-mix-amount" disabled={method.total <= 0}
                aria-label={`Hình thức thanh toán · ${method.label} · ${money(method.total)}`}
                title={`Tra cứu ${method.label} trong kỳ · ${money(method.total)} (${percentage(method.total, grandTotal)})`}
                onClick={method.onDrill}>
                <strong>{fmt(method.total)}</strong>
                <small>{percentage(method.total, grandTotal)}</small>
              </button> : <span className="revenue-mix-amount">
                <strong>{fmt(method.total)}</strong>
                <small>{percentage(method.total, grandTotal)}</small>
              </span>}
            </div>
            <button type="button" className="revenue-mix-track" tabIndex={-1} aria-hidden="true"
              onClick={() => setFocus((prev) => (prev === method.key ? null : method.key))}>
              <span style={{ width: `${method.total > 0 ? Math.max(2, sharePct) : 0}%`, backgroundColor: method.color }} />
            </button>
          </div>
        })}
      </div>
      <div className="revenue-mix-foot">
        <span>Không tiền mặt (Chuyển khoản, Payoo, Vpoint)</span>
        <strong>{percentage(cashlessTotal, grandTotal)} · {compact(cashlessTotal)}</strong>
      </div>
    </aside>
  </div>
}

export function RevenueDonut({ items, label, action }: { items: Item[]; label: string; action?: () => void }) {
  const total = items.reduce((sum, item) => sum + item.value, 0)
  const circumference = 2 * Math.PI * 58
  let offset = 0
  return <div className="revenue-donut-layout">
    <div className="revenue-donut-wrap">
      <svg viewBox="0 0 144 144" className="revenue-donut" role="group" aria-label={`${label}: ${money(total)}`}>
        <circle cx="72" cy="72" r="58" fill="none" stroke="var(--muted)" strokeWidth="17" />
        {items.map((item) => {
          const length = total ? item.value / total * circumference : 0
          const start = offset
          offset += length
          return length > 0 && <circle key={item.id ?? item.label} cx="72" cy="72" r="58" fill="none" stroke={item.color} strokeWidth="17"
            strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-start} transform="rotate(-90 72 72)"
            role={item.action ? "button" : undefined} tabIndex={item.action ? 0 : undefined}
            aria-label={item.action ? `${item.label} · ${money(item.value)} · ${percentage(item.value, total)}` : undefined}
            onClick={item.action} onKeyDown={item.action ? (event) => {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); item.action!() }
            } : undefined}><title>{`${item.label} · ${money(item.value)}`}</title></circle>
        })}
      </svg>
      {action ? <button type="button" className="revenue-donut-total" disabled={!total} onClick={action} title={money(total)} aria-label={`${label} · Tổng ${money(total)}`}>
        <strong>{compact(total)}</strong><span>{label} (₫)</span>
      </button> : <div className="revenue-donut-total" title={money(total)} aria-label={`${label} · Tổng ${money(total)}`}>
        <strong>{compact(total)}</strong><span>{label} (₫)</span>
      </div>}
    </div>
    <div className="revenue-donut-legend">{items.length ? items.map((item) => item.action ? <button type="button" key={item.id ?? item.label}
      className="revenue-donut-row" onClick={item.action} title={`${item.label} · ${money(item.value)} · ${percentage(item.value, total)}`}>
      <i style={{ backgroundColor: item.color }} />
      <span className="revenue-donut-label"><span>{item.label}</span>{item.detail && <small>{item.detail}</small>}</span>
      <span className="revenue-donut-amount"><strong>{fmt(item.value)}</strong><small>{percentage(item.value, total)}</small></span>
    </button> : <div key={item.id ?? item.label}
      className="revenue-donut-row" title={`${item.label} · ${money(item.value)} · ${percentage(item.value, total)}`}>
      <i style={{ backgroundColor: item.color }} />
      <span className="revenue-donut-label"><span>{item.label}</span>{item.detail && <small>{item.detail}</small>}</span>
      <span className="revenue-donut-amount"><strong>{fmt(item.value)}</strong><small>{percentage(item.value, total)}</small></span>
    </div>) : <p className="parking-empty">Chưa phát sinh miễn / giảm</p>}</div>
  </div>
}

export type UnitRevenueItem = {
  id: string
  label: string
  subLabel: string
  revenue: number
  paid: number
  debt: number
  lost: number
  onDrill?: (amount: "revenue" | "paid" | "debt" | "lost") => void
}

export type TopSiteItem = {
  id: string
  label: string
  parent: string
  revenue: number
  onDrill?: () => void
}

export function RevenueUnitRanking({
  items,
  totalRevenue,
  topSites,
}: {
  items: UnitRevenueItem[]
  totalRevenue: number
  topSites?: TopSiteItem[]
}) {
  if (!items.length || totalRevenue <= 0) return <div className="parking-empty">Chưa có dữ liệu doanh thu</div>
  const max = Math.max(1, ...items.map((item) => item.revenue))
  return <div className="revenue-unit-panel">
    <div className="revenue-unit-legend">
      <span><i style={{ backgroundColor: "var(--chart-1)" }} />Đã thu</span>
      <span><i style={{ backgroundColor: "var(--attention)" }} />Công nợ</span>
      <span><i style={{ backgroundColor: "var(--destructive)" }} />Thất thu</span>
    </div>
    <div className="revenue-unit-list">
      {items.map((item) => {
        const share = percentage(item.revenue, totalRevenue)
        const rowWidth = item.revenue > 0 ? Math.max(3, (item.revenue / max) * 100) : 0
        const denom = Math.max(1, item.paid + item.debt + item.lost)
        const segs = [
          { key: "paid" as const, label: "Đã thu", value: item.paid, color: "var(--chart-1)" },
          { key: "debt" as const, label: "Công nợ", value: item.debt, color: "var(--attention)" },
          { key: "lost" as const, label: "Thất thu", value: item.lost, color: "var(--destructive)" },
        ]
        const tooltip = `${item.label} · Doanh thu ${money(item.revenue)} (${share}) · Đã thu ${money(item.paid)} · Công nợ ${money(item.debt)} · Thất thu ${money(item.lost)}`
        return <div className="revenue-unit-row" key={item.id} title={tooltip}>
          <div className="revenue-unit-top">
            <div className="revenue-unit-name-wrap">
              {item.onDrill ? <button type="button" className="revenue-bar-name revenue-unit-name" disabled={!item.revenue}
                onClick={() => item.onDrill!("revenue")}>
                {item.label}
              </button> : <span className="revenue-bar-name revenue-unit-name">{item.label}</span>}
              <small className="muted">{item.subLabel}</small>
            </div>
            {item.onDrill ? <button type="button" className="revenue-bar-value revenue-unit-amount" disabled={!item.revenue}
              onClick={() => item.onDrill!("revenue")}
              aria-label={`${item.label} · Tổng ${money(item.revenue)}`}>
              <span>{fmt(item.revenue)}</span>
              <small>{share}</small>
            </button> : <span className="revenue-bar-value revenue-unit-amount"
              aria-label={`${item.label} · Tổng ${money(item.revenue)}`}>
              <span>{fmt(item.revenue)}</span>
              <small>{share}</small>
            </span>}
          </div>
          <div className="revenue-unit-track">
            <div className="revenue-unit-bar" style={{ width: `${rowWidth}%` }}>
              {segs.map((seg) => seg.value > 0 && (item.onDrill ? <button key={seg.key} type="button"
                style={{ width: `${Math.max(1.5, (seg.value / denom) * 100)}%`, backgroundColor: seg.color }}
                title={`${item.label} · ${seg.label} ${money(seg.value)} (${percentage(seg.value, item.revenue)})`}
                aria-label={`${item.label} · ${seg.label} · ${money(seg.value)}`}
                onClick={() => item.onDrill!(seg.key)} /> : <span key={seg.key}
                style={{ width: `${Math.max(1.5, (seg.value / denom) * 100)}%`, backgroundColor: seg.color }}
                title={`${item.label} · ${seg.label} ${money(seg.value)} (${percentage(seg.value, item.revenue)})`} />))}
            </div>
          </div>
        </div>
      })}
    </div>
    {topSites && topSites.length > 0 && <div className="revenue-top-debt revenue-top-sites">
      <div className="revenue-top-debt-head"><span>BÃI XE DOANH THU CAO NHẤT</span><span>DOANH THU / TỶ TRỌNG</span></div>
      {topSites.map((site) => <div key={site.id}>
        {site.onDrill ? <button type="button" className="revenue-top-site-name" onClick={site.onDrill} title={`${site.label} · ${site.parent}`}>
          <span>{site.label}</span>
          <small>{site.parent}</small>
        </button> : <div className="revenue-top-site-name" title={`${site.label} · ${site.parent}`}>
          <span>{site.label}</span>
          <small>{site.parent}</small>
        </div>}
        {site.onDrill ? <button type="button" className="revenue-bar-value revenue-top-site-amount" onClick={site.onDrill}
          aria-label={`${site.label} · Tổng ${money(site.revenue)}`}>
          <span>{fmt(site.revenue)} ₫</span>
          <small>{percentage(site.revenue, totalRevenue)}</small>
        </button> : <div className="revenue-bar-value revenue-top-site-amount"
          aria-label={`${site.label} · Tổng ${money(site.revenue)}`}>
          <span>{fmt(site.revenue)} ₫</span>
          <small>{percentage(site.revenue, totalRevenue)}</small>
        </div>}
      </div>)}
    </div>}
  </div>
}

export type SourceBarItem = {
  code: string; label: string; revenue: number; countText: string; color: string
  missing?: string; action?: () => void
}

export function RevenueSourceList({ items, totalRevenue }: { items: SourceBarItem[]; totalRevenue: number }) {
  const max = Math.max(1, ...items.map((item) => item.revenue))
  if (!items.length) return <div className="parking-empty">Chưa có dữ liệu</div>
  return <div className="revenue-source-list">
    {items.map((item) => {
      const share = percentage(item.revenue, totalRevenue)
      const pctWidth = item.revenue > 0 ? Math.max(2, item.revenue / max * 100) : 0
      return <div className="revenue-source-row" key={item.code} title={item.missing ? `${item.label} · ${item.missing}` : `${item.label} · ${money(item.revenue)} · ${share}`}>
        <div className="revenue-source-meta">
          {item.action ? <button type="button" className="revenue-bar-name" disabled={!!item.missing || !item.revenue} onClick={item.action}>{item.label}</button>
            : <span className="revenue-bar-name">{item.label}</span>}
          {item.missing ? <em className="muted">{item.missing}</em> : <small className="muted">{item.countText}</small>}
        </div>
        {item.missing ? <div className="revenue-source-missing">—</div> : <>
          <div className="revenue-source-track">
            {item.action ? <button type="button" disabled={!item.revenue} onClick={item.action}
              aria-label={`${item.label} · Doanh thu · ${money(item.revenue)}`}
              style={{ width: `${pctWidth}%`, backgroundColor: item.color }} />
              : <span style={{ width: `${pctWidth}%`, backgroundColor: item.color }} />}
          </div>
          {item.action ? <button type="button" className="revenue-bar-value revenue-source-amount" disabled={!item.revenue} onClick={item.action}
            aria-label={`${item.label} · Tổng ${money(item.revenue)}`}>
            <span>{fmt(item.revenue)}</span>
            <small>{share}</small>
          </button> : <span className="revenue-bar-value revenue-source-amount"
            aria-label={`${item.label} · Tổng ${money(item.revenue)}`}>
            <span>{fmt(item.revenue)}</span>
            <small>{share}</small>
          </span>}
        </>}
      </div>
    })}
  </div>
}

export type DebtDonutItem = {
  label: string
  incurred: number
  paid: number
  remaining: number
  color: string
  onDrill: (measure: "debt" | "debtPaid" | "debtRemaining") => void
}

export function RevenueDebtDonut({
  items,
  totalPaid,
  totalRemaining,
  onSelectTotal,
}: {
  items: DebtDonutItem[]
  totalPaid: number
  totalRemaining: number
  onSelectTotal: (measure: "debt" | "debtPaid" | "debtRemaining") => void
}) {
  const total = items.reduce((sum, item) => sum + item.incurred, 0)
  if (!items.length || total <= 0) return <div className="parking-empty">Chưa phát sinh công nợ voucher</div>
  const circumference = 2 * Math.PI * 58
  let offset = 0
  return <div className="revenue-debt-donut-block">
    <div className="revenue-donut-layout revenue-debt-donut-layout">
      <div className="revenue-donut-wrap">
        <svg viewBox="0 0 144 144" className="revenue-donut" role="group" aria-label={`Công nợ phát sinh: ${money(total)}`}>
          <circle cx="72" cy="72" r="58" fill="none" stroke="var(--muted)" strokeWidth="17" />
          {items.map((item) => {
            const length = total ? (item.incurred / total) * circumference : 0
            const start = offset
            offset += length
            return length > 0 && <circle key={item.label} cx="72" cy="72" r="58" fill="none" stroke={item.color} strokeWidth="17"
              strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-start} transform="rotate(-90 72 72)"
              role="button" tabIndex={0} aria-label={`${item.label} · ${money(item.incurred)} · ${percentage(item.incurred, total)}`}
              onClick={() => item.onDrill("debt")} onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); item.onDrill("debt") }
              }}><title>{`${item.label} · Phát sinh ${money(item.incurred)} · Còn nợ ${money(item.remaining)}`}</title></circle>
          })}
        </svg>
        <button type="button" className="revenue-donut-total revenue-debt-donut-total" disabled={!total}
          onClick={() => onSelectTotal("debt")} title={`Phát sinh · ${money(total)}`} aria-label={`Công nợ phát sinh · Tổng ${money(total)}`}>
          <strong>{compact(total)}</strong><span>Phát sinh (₫)</span>
        </button>
      </div>
      <div className="revenue-donut-legend">
        {items.map((item) => {
          const detailParts = [
            item.remaining > 0 ? `Còn nợ ${compact(item.remaining)}` : "Đã trả đủ",
            item.paid > 0 && item.remaining > 0 ? `Đã trả ${compact(item.paid)}` : "",
          ].filter(Boolean).join(" · ")
          return <button type="button" key={item.label} className="revenue-debt-legend-row"
            onClick={() => item.onDrill("debt")}
            title={`${item.label} · Phát sinh ${money(item.incurred)} · ${detailParts}`}
            aria-label={`${item.label} · Tổng ${money(item.incurred)}`}>
            <i style={{ backgroundColor: item.color }} />
            <span className="revenue-donut-label"><span>{item.label}</span><small>{detailParts}</small></span>
            <span className="revenue-donut-amount"><strong>{fmt(item.incurred)}</strong><small>{percentage(item.incurred, total)}</small></span>
          </button>
        })}
      </div>
    </div>

    <div className="revenue-debt-status-line">
      <button type="button" className="revenue-bridge-chip" disabled={!totalPaid} onClick={() => onSelectTotal("debtPaid")}
        aria-label={`Đã trả · ${money(totalPaid)}`}>
        <i style={{ backgroundColor: "var(--chart-1)" }} /><span>Đã trả</span><strong>{compact(totalPaid)}</strong>
      </button>
      <button type="button" className="revenue-bridge-chip" disabled={!totalRemaining} onClick={() => onSelectTotal("debtRemaining")}
        aria-label={`Còn nợ · ${money(totalRemaining)}`}>
        <i style={{ backgroundColor: "var(--attention)" }} /><span>Còn nợ</span><strong>{compact(totalRemaining)}</strong>
      </button>
    </div>
  </div>
}

export function RevenueShareSummary({
  title, parts, badge,
}: {
  title: string
  parts: { label: string; value: number; color: string; action?: () => void }[]
  badge?: string
}) {
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0)
  return <div className="revenue-share-box">
    <div className="revenue-share-head">
      <span>{title}</span>
      <strong>{money(total)}</strong>
    </div>
    <div className="revenue-share-track" role="group" aria-label={`${title} ${money(total)}`}>
      {total > 0 && parts.map((part) => part.value > 0 && (part.action
        ? <button key={part.label} type="button" onClick={part.action}
            style={{ width: `${Math.max(2, part.value / total * 100)}%`, backgroundColor: part.color }}
            title={`${part.label} · ${money(part.value)} · ${percentage(part.value, total)}`}
            aria-label={`${part.label} · ${money(part.value)}`} />
        : <span key={part.label} style={{ width: `${Math.max(2, part.value / total * 100)}%`, backgroundColor: part.color }}
            title={`${part.label} · ${money(part.value)} · ${percentage(part.value, total)}`} />))}
    </div>
    <div className="revenue-share-legend revenue-sub-summary-leg">
      <div className="revenue-sub-summary-items">
        {parts.map((part) => <span key={part.label}>
          <i style={{ backgroundColor: part.color }} />
          {part.label}: <strong>{compact(part.value)}</strong> <small>({percentage(part.value, total)})</small>
        </span>)}
      </div>
      {badge && <span className="revenue-sub-rate-pill">{badge}</span>}
    </div>
  </div>
}

export type SubDumbbellItem = {
  group: string
  count: number
  gross: number
  paid: number
  unpaid: number
  onDrill: (amount?: string) => void
}

export function RevenueSubDumbbell({ items }: { items: SubDumbbellItem[] }) {
  const [hovered, setHovered] = useState<number | null>(null)
  if (!items.length) return <div className="parking-empty">Chưa có dữ liệu hợp đồng thuê bao từ SAP</div>

  const maxVal = Math.max(0, ...items.map((item) => item.gross))
  const { yMax: xMax, ticks } = niceAxis(maxVal)
  const pct = (val: number) => (xMax > 0 ? Math.min(100, Math.max(0, (val / xMax) * 100)) : 0)
  const hasFull = items.some((item) => item.gross > 0 && item.unpaid === 0)
  const activeItem = hovered !== null ? items[hovered] : null

  return <div className="revenue-dumbbell" onMouseLeave={() => setHovered(null)}>
    <div className="revenue-dumbbell-legend">
      <span><i className="is-dot-paid" />Đã thu</span>
      <span><i className="is-dot-total" />Doanh thu <small>(đoạn cam = chưa thu)</small></span>
      {hasFull && <span><i className="is-dot-full" />Thu đủ 100%</span>}
    </div>

    <div className="revenue-dumbbell-body">
      <div className="revenue-dumbbell-grid-layer" aria-hidden="true">
        <div />
        <div className="revenue-dumbbell-grid-cols">
          {ticks.map((tick) => <span key={tick} style={{ left: `${pct(tick)}%` }} className={tick === 0 ? "is-zero" : ""} />)}
        </div>
        <div />
      </div>

      <div className="revenue-dumbbell-rows">
        {items.map((item, index) => {
          const paidX = pct(item.paid)
          const grossX = pct(item.gross)
          const gapW = Math.max(0, grossX - paidX)
          const fullyPaid = item.gross > 0 && item.unpaid === 0
          const paidPctText = item.gross > 0 ? `${Math.round((item.paid / item.gross) * 100)}%` : "—"
          const isHover = hovered === index
          return <div key={item.group}
            className={`revenue-dumbbell-row${isHover ? " is-hovered" : ""}`}
            onMouseEnter={() => setHovered(index)}>
            <button type="button" className="revenue-bar-name revenue-dumbbell-name" disabled={!item.gross}
              onClick={() => item.onDrill()} title={`${item.group} · ${fmt(item.count)} hợp đồng`}>
              {item.group}
            </button>

            <div className="revenue-dumbbell-track" role="group"
              aria-label={`${item.group} · Doanh thu ${money(item.gross)} · Đã thu ${money(item.paid)} · Chưa thu ${money(item.unpaid)}`}>
              {item.paid > 0 && <span className={`revenue-db-stem${fullyPaid ? " is-full" : ""}`} style={{ width: `${paidX}%` }} />}
              {item.unpaid > 0 && <button type="button" className="revenue-db-gap"
                style={{ left: `${paidX}%`, width: `${Math.max(1.2, gapW)}%` }}
                title={`${item.group} · Chưa thu ${money(item.unpaid)} (${percentage(item.unpaid, item.gross)})`}
                aria-label={`${item.group} · Chưa thu · ${money(item.unpaid)}`}
                onClick={() => item.onDrill("subUnpaid")} />}
              {item.paid > 0 && <button type="button" className={`revenue-db-dot is-paid${fullyPaid ? " is-full" : ""}`}
                style={{ left: `${paidX}%` }}
                title={`${item.group} · Đã thu ${money(item.paid)} (${percentage(item.paid, item.gross)})`}
                aria-label={`${item.group} · Đã thu · ${money(item.paid)}`}
                onClick={() => item.onDrill("subPaid")} />}
              {item.unpaid > 0 && <button type="button" className="revenue-db-dot is-total"
                style={{ left: `${grossX}%` }}
                title={`${item.group} · Tổng doanh thu ${money(item.gross)}`}
                aria-label={`${item.group} · Doanh thu · ${money(item.gross)}`}
                onClick={() => item.onDrill()} />}
            </div>

            <button type="button" className="revenue-bar-value revenue-dumbbell-amount" disabled={!item.gross}
              onClick={() => item.onDrill()}
              aria-label={`${item.group} · Tổng ${money(item.gross)}`}>
              <span>{fmt(item.gross)}</span>
              <small className={fullyPaid ? "is-full" : ""}>{paidPctText}</small>
            </button>
          </div>
        })}
      </div>

      <div className="revenue-dumbbell-axis" aria-hidden="true">
        <div />
        <div className="revenue-dumbbell-ticks">
          {ticks.map((tick) => <span key={tick} style={{ left: `${pct(tick)}%` }}>{axisTick(tick)}</span>)}
        </div>
        <div />
      </div>

      {activeItem && <div className="revenue-dumbbell-tooltip"
        style={{ top: `${Math.min(Math.max(0, hovered! * 31 - 12), Math.max(0, items.length * 31 - 118))}px` }}>
        <div className="revenue-tooltip-head">
          <span>{activeItem.group}</span>
          <strong>{fmt(activeItem.count)} HĐ</strong>
        </div>
        <div className="revenue-tooltip-rows">
          <div><span><i style={{ backgroundColor: "var(--muted-foreground)" }} />Doanh thu</span><strong>{money(activeItem.gross)}</strong></div>
          <div><span><i style={{ backgroundColor: activeItem.unpaid === 0 ? "var(--positive)" : "var(--chart-1)" }} />Đã thu ({percentage(activeItem.paid, activeItem.gross)})</span><strong>{money(activeItem.paid)}</strong></div>
          <div><span><i style={{ backgroundColor: "var(--attention)" }} />Chưa thu ({percentage(activeItem.unpaid, activeItem.gross)})</span><strong>{money(activeItem.unpaid)}</strong></div>
        </div>
      </div>}
    </div>
  </div>
}
