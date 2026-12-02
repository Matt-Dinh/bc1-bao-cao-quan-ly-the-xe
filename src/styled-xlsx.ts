import * as XLSX from "xlsx"
import type {
  ExportCell,
  ExportRow,
  RawSheet,
  StyledBorderSide,
  StyledCellStyle,
  StyledSheet,
  Workbook,
  WorkbookSheet,
} from "./parking-ui"

const encoder = new TextEncoder()

export function isStyledSheet(sheet: WorkbookSheet | undefined): sheet is StyledSheet {
  return Boolean(sheet && !Array.isArray(sheet) && "styled" in sheet && sheet.styled === true)
}

export function encodeColName(index: number): string {
  let n = index + 1
  let name = ""
  while (n > 0) {
    const rem = (n - 1) % 26
    name = String.fromCharCode(65 + rem) + name
    n = Math.floor((n - 1) / 26)
  }
  return name
}

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

function normalizeRgb(color?: string): string | undefined {
  if (!color) return undefined
  const clean = color.replace(/^#/, "").trim().toUpperCase()
  if (/^[0-9A-F]{6}$/.test(clean)) return `FF${clean}`
  if (/^[0-9A-F]{8}$/.test(clean)) return clean
  return undefined
}

function toExcelSerialDate(date: Date): number {
  return date.getTime() / 86_400_000 + 25569
}

const BUILTIN_NUM_FMTS: Record<string, number> = {
  "": 0,
  General: 0,
  "0": 1,
  "0.00": 2,
  "#,##0": 3,
  "#,##0.00": 4,
  "0%": 9,
  "0.00%": 10,
  "mm-dd-yy": 14,
  "@": 49,
}

class StyleRegistry {
  private numFmtMap = new Map<string, number>()
  private customNumFmts: Array<{ id: number; code: string }> = []
  private nextNumFmtId = 164

  private fontMap = new Map<string, number>()
  private fonts: string[] = [
    '<font><sz val="11"/><color rgb="FF000000"/><name val="Arial"/></font>',
  ]

  private fillMap = new Map<string, number>()
  private fills: string[] = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ]

  private borderMap = new Map<string, number>()
  private borders: string[] = [
    "<border><left/><right/><top/><bottom/><diagonal/></border>",
  ]

  private xfMap = new Map<string, number>()
  private xfs: string[] = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  ]

  private resolveNumFmt(code?: string): number {
    const key = code ?? ""
    if (key in BUILTIN_NUM_FMTS) return BUILTIN_NUM_FMTS[key]
    const existing = this.numFmtMap.get(key)
    if (existing !== undefined) return existing
    const id = this.nextNumFmtId++
    this.numFmtMap.set(key, id)
    this.customNumFmts.push({ id, code: key })
    return id
  }

  private resolveFont(font?: StyledCellStyle["font"]): number {
    if (!font) return 0
    const name = font.name ?? "Arial"
    const size = font.size ?? 11
    const bold = Boolean(font.bold)
    const italic = Boolean(font.italic)
    const rgb = normalizeRgb(font.color) ?? "FF000000"
    const key = `${name}|${size}|${bold ? 1 : 0}|${italic ? 1 : 0}|${rgb}`
    if (key === "Arial|11|0|0|FF000000") return 0
    const existing = this.fontMap.get(key)
    if (existing !== undefined) return existing
    const xml =
      "<font>" +
      (bold ? "<b/>" : "") +
      (italic ? "<i/>" : "") +
      `<sz val="${size}"/>` +
      `<color rgb="${rgb}"/>` +
      `<name val="${escapeXml(name)}"/>` +
      "</font>"
    const id = this.fonts.length
    this.fonts.push(xml)
    this.fontMap.set(key, id)
    return id
  }

  private resolveFill(fill?: string): number {
    const rgb = normalizeRgb(fill)
    if (!rgb) return 0
    const existing = this.fillMap.get(rgb)
    if (existing !== undefined) return existing
    const xml = `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`
    const id = this.fills.length
    this.fills.push(xml)
    this.fillMap.set(rgb, id)
    return id
  }

  private resolveBorder(border?: StyledCellStyle["border"]): number {
    if (!border) return 0
    const sides: { left?: StyledBorderSide; right?: StyledBorderSide; top?: StyledBorderSide; bottom?: StyledBorderSide } =
      typeof border === "string"
        ? { left: border, right: border, top: border, bottom: border }
        : border
    const key = `${sides.left ?? ""}|${sides.right ?? ""}|${sides.top ?? ""}|${sides.bottom ?? ""}`
    if (key === "|||") return 0
    const existing = this.borderMap.get(key)
    if (existing !== undefined) return existing
    const sideXml = (tag: string, style?: StyledBorderSide) =>
      style ? `<${tag} style="${style}"><color auto="1"/></${tag}>` : `<${tag}/>`
    const xml =
      "<border>" +
      sideXml("left", sides.left) +
      sideXml("right", sides.right) +
      sideXml("top", sides.top) +
      sideXml("bottom", sides.bottom) +
      "<diagonal/>" +
      "</border>"
    const id = this.borders.length
    this.borders.push(xml)
    this.borderMap.set(key, id)
    return id
  }

  register(style?: StyledCellStyle): number {
    if (!style) return 0
    const numFmtId = this.resolveNumFmt(style.numFmt)
    const fontId = this.resolveFont(style.font)
    const fillId = this.resolveFill(style.fill)
    const borderId = this.resolveBorder(style.border)
    const align = style.align
    const alignAttrs: string[] = []
    if (align?.h) alignAttrs.push(`horizontal="${align.h}"`)
    if (align?.v) alignAttrs.push(`vertical="${align.v}"`)
    if (align?.wrap) alignAttrs.push('wrapText="1"')
    const alignXml = alignAttrs.length ? `<alignment ${alignAttrs.join(" ")}/>` : ""

    const key = `${numFmtId}|${fontId}|${fillId}|${borderId}|${alignXml}`
    if (key === "0|0|0|0|") return 0
    const existing = this.xfMap.get(key)
    if (existing !== undefined) return existing

    const attrs = [
      `numFmtId="${numFmtId}"`,
      `fontId="${fontId}"`,
      `fillId="${fillId}"`,
      `borderId="${borderId}"`,
      'xfId="0"',
    ]
    if (numFmtId > 0) attrs.push('applyNumberFormat="1"')
    if (fontId > 0) attrs.push('applyFont="1"')
    if (fillId > 0) attrs.push('applyFill="1"')
    if (borderId > 0) attrs.push('applyBorder="1"')
    if (alignXml) attrs.push('applyAlignment="1"')

    const xml = alignXml ? `<xf ${attrs.join(" ")}>${alignXml}</xf>` : `<xf ${attrs.join(" ")}/>`
    const id = this.xfs.length
    this.xfs.push(xml)
    this.xfMap.set(key, id)
    return id
  }

  toXml(): string {
    const numFmtsXml = this.customNumFmts.length
      ? `<numFmts count="${this.customNumFmts.length}">${this.customNumFmts
          .map((item) => `<numFmt numFmtId="${item.id}" formatCode="${escapeXml(item.code)}"/>`)
          .join("")}</numFmts>`
      : ""
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      numFmtsXml +
      `<fonts count="${this.fonts.length}">${this.fonts.join("")}</fonts>` +
      `<fills count="${this.fills.length}">${this.fills.join("")}</fills>` +
      `<borders count="${this.borders.length}">${this.borders.join("")}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${this.xfs.join("")}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="0"/>' +
      '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
      "</styleSheet>"
    )
  }
}

class SharedStringTable {
  private indexMap = new Map<string, number>()
  private values: string[] = []
  private totalRefs = 0

  add(value: string): number {
    this.totalRefs += 1
    const existing = this.indexMap.get(value)
    if (existing !== undefined) return existing
    const idx = this.values.length
    this.values.push(value)
    this.indexMap.set(value, idx)
    return idx
  }

  toXml(): string {
    const items = this.values
      .map((str) => {
        const escaped = escapeXml(str)
        const preserve = /^\s|\s$|\n|\r/.test(str) ? ' xml:space="preserve"' : ""
        return `<si><t${preserve}>${escaped}</t></si>`
      })
      .join("")
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.totalRefs}" uniqueCount="${this.values.length}">` +
      items +
      "</sst>"
    )
  }
}

function normalizePlainCell(value: ExportCell): { v: string | number | boolean | null; date?: boolean } {
  if (value instanceof Date) return { v: toExcelSerialDate(value), date: true }
  if (value === undefined || value === null) return { v: null }
  return { v: value }
}

function plainSheetToStyled(sheet: ExportRow[] | RawSheet): StyledSheet {
  const styles: Record<string, StyledCellStyle> = {
    header: {
      font: { name: "Arial", size: 10, bold: true, color: "1F2937" },
      fill: "E2E8F0",
      border: "thin",
      align: { h: "left", v: "center", wrap: true },
    },
    cell: {
      font: { name: "Arial", size: 10 },
      border: "thin",
      align: { v: "center" },
    },
    date: {
      font: { name: "Arial", size: 10 },
      border: "thin",
      align: { v: "center" },
      numFmt: "dd/mm/yyyy hh:mm:ss",
    },
    num: {
      font: { name: "Arial", size: 10 },
      border: "thin",
      align: { h: "right", v: "center" },
      numFmt: "#,##0",
    },
  }

  if (Array.isArray(sheet)) {
    const headers = [...new Set(sheet.flatMap(Object.keys))]
    const rows: StyledSheet["rows"] = []
    if (headers.length) {
      const headerCells: StyledSheet["rows"][number]["cells"] = {}
      headers.forEach((key, colIdx) => {
        headerCells[colIdx] = { v: key, t: "s", s: "header" }
      })
      rows.push({ height: 22, cells: headerCells })
      for (const item of sheet) {
        const rowCells: StyledSheet["rows"][number]["cells"] = {}
        headers.forEach((key, colIdx) => {
          const norm = normalizePlainCell(item[key])
          rowCells[colIdx] = {
            v: norm.v,
            s: norm.date ? "date" : typeof norm.v === "number" ? "num" : "cell",
          }
        })
        rows.push({ height: 18, cells: rowCells })
      }
    }
    const cols = headers.map((key, idx) => ({
      min: idx + 1,
      max: idx + 1,
      width: Math.min(36, Math.max(12, key.length + 4)),
    }))
    return { styled: true, styles, rows, cols }
  }

  const rows: StyledSheet["rows"] = sheet.aoa.map((line) => {
    const cells: StyledSheet["rows"][number]["cells"] = {}
    line.forEach((value, colIdx) => {
      const norm = normalizePlainCell(value)
      cells[colIdx] = {
        v: norm.v,
        s: norm.date ? "date" : undefined,
      }
    })
    return { cells }
  })
  const cols = sheet.cols?.map((width, idx) => ({
    min: idx + 1,
    max: idx + 1,
    width,
  }))
  return { styled: true, styles, rows, cols }
}

function buildWorksheetXml(
  sheet: StyledSheet,
  styles: StyleRegistry,
  sst: SharedStringTable,
  isActive: boolean,
): string {
  const styleIdCache = new Map<string, number>()
  for (const [key, def] of Object.entries(sheet.styles)) {
    styleIdCache.set(key, styles.register(def))
  }

  let maxCol = 0
  const maxRow = Math.max(1, sheet.rows.length)
  const rowXmls: string[] = []

  sheet.rows.forEach((row, rIdx) => {
    const rowNum = rIdx + 1
    const colIndices = Object.keys(row.cells)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 0)
      .sort((a, b) => a - b)

    if (colIndices.length) {
      maxCol = Math.max(maxCol, colIndices[colIndices.length - 1])
    }

    const cellXmls: string[] = []
    for (const cIdx of colIndices) {
      const cell = row.cells[cIdx]
      if (!cell) continue
      const ref = `${encodeColName(cIdx)}${rowNum}`
      const sIdx = cell.s ? (styleIdCache.get(cell.s) ?? 0) : 0
      const sAttr = sIdx > 0 ? ` s="${sIdx}"` : ""

      if (cell.f) {
        const formulaXml = `<f>${escapeXml(cell.f)}</f>`
        if (cell.v === null || cell.v === undefined) {
          cellXmls.push(`<c r="${ref}"${sAttr}>${formulaXml}</c>`)
        } else if (typeof cell.v === "string") {
          cellXmls.push(`<c r="${ref}"${sAttr} t="str">${formulaXml}<v>${escapeXml(cell.v)}</v></c>`)
        } else if (typeof cell.v === "boolean") {
          cellXmls.push(`<c r="${ref}"${sAttr} t="b">${formulaXml}<v>${cell.v ? 1 : 0}</v></c>`)
        } else if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
          cellXmls.push(`<c r="${ref}"${sAttr}>${formulaXml}<v>${cell.v}</v></c>`)
        } else {
          cellXmls.push(`<c r="${ref}"${sAttr}>${formulaXml}</c>`)
        }
        continue
      }

      if (cell.v === null || cell.v === undefined || cell.v === "") {
        if (sIdx > 0) {
          cellXmls.push(`<c r="${ref}"${sAttr}/>`)
        }
        continue
      }

      if (cell.t === "s" || typeof cell.v === "string") {
        const sstIdx = sst.add(String(cell.v))
        cellXmls.push(`<c r="${ref}"${sAttr} t="s"><v>${sstIdx}</v></c>`)
      } else if (cell.t === "b" || typeof cell.v === "boolean") {
        cellXmls.push(`<c r="${ref}"${sAttr} t="b"><v>${cell.v ? 1 : 0}</v></c>`)
      } else if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
        cellXmls.push(`<c r="${ref}"${sAttr}><v>${cell.v}</v></c>`)
      }
    }

    const rowAttrs = [`r="${rowNum}"`]
    if (row.height != null) {
      rowAttrs.push(`ht="${row.height}"`, 'customHeight="1"')
    }
    if (cellXmls.length || row.height != null) {
      rowXmls.push(`<row ${rowAttrs.join(" ")}>${cellXmls.join("")}</row>`)
    }
  })

  const tabRgb = normalizeRgb(sheet.tabColor)
  const sheetPrXml = tabRgb ? `<sheetPr><tabColor rgb="${tabRgb}"/></sheetPr>` : ""
  const dimensionRef = `A1:${encodeColName(maxCol)}${maxRow}`

  const viewAttrs: string[] = []
  if (isActive) viewAttrs.push('tabSelected="1"')
  if (sheet.zoomScale) viewAttrs.push(`zoomScale="${sheet.zoomScale}"`)
  viewAttrs.push('workbookViewId="0"')

  let paneXml = ""
  if (sheet.freezePane && (sheet.freezePane.xSplit || sheet.freezePane.ySplit)) {
    const x = sheet.freezePane.xSplit ?? 0
    const y = sheet.freezePane.ySplit ?? 0
    const topLeft = `${encodeColName(x)}${y + 1}`
    const activePane = x > 0 && y > 0 ? "bottomRight" : y > 0 ? "bottomLeft" : "topRight"
    const attrs = [
      ...(x > 0 ? [`xSplit="${x}"`] : []),
      ...(y > 0 ? [`ySplit="${y}"`] : []),
      `topLeftCell="${topLeft}"`,
      `activePane="${activePane}"`,
      'state="frozen"',
    ]
    paneXml = `<pane ${attrs.join(" ")}/>`
  }

  const formatPrAttrs = [`defaultRowHeight="${sheet.defaultRowHeight ?? 14.45}"`]
  if (sheet.defaultColWidth) formatPrAttrs.push(`defaultColWidth="${sheet.defaultColWidth}"`)

  const colsXml = sheet.cols?.length
    ? `<cols>${[...sheet.cols]
        .sort((a, b) => a.min - b.min)
        .map(
          (col) =>
            `<col min="${col.min}" max="${col.max}" width="${col.width}"${col.bestFit ? ' bestFit="1"' : ""} customWidth="1"/>`,
        )
        .join("")}</cols>`
    : ""

  const autoFilterXml = sheet.autoFilter ? `<autoFilter ref="${escapeXml(sheet.autoFilter)}"/>` : ""
  const mergesXml = sheet.merges?.length
    ? `<mergeCells count="${sheet.merges.length}">${sheet.merges
        .map((ref) => `<mergeCell ref="${escapeXml(ref)}"/>`)
        .join("")}</mergeCells>`
    : ""

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    sheetPrXml +
    `<dimension ref="${dimensionRef}"/>` +
    `<sheetViews><sheetView ${viewAttrs.join(" ")}>${paneXml}</sheetView></sheetViews>` +
    `<sheetFormatPr ${formatPrAttrs.join(" ")}/>` +
    colsXml +
    `<sheetData>${rowXmls.join("")}</sheetData>` +
    autoFilterXml +
    mergesXml +
    '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
    "</worksheet>"
  )
}

export function buildStyledXlsxBytes(sheets: Workbook): ArrayBuffer {
  const entries = Object.entries(sheets).map(([rawTitle, rawSheet]) => ({
    title: rawTitle.replace(/[\\/?*\[\]:]/g, " ").slice(0, 31) || "Sheet",
    sheet: isStyledSheet(rawSheet) ? rawSheet : plainSheetToStyled(rawSheet),
  }))

  const activeIdx = Math.max(
    0,
    entries.findIndex((item) => item.sheet.active),
  )

  const styles = new StyleRegistry()
  const sst = new SharedStringTable()

  const worksheetXmls = entries.map((entry, idx) =>
    buildWorksheetXml(entry.sheet, styles, sst, idx === activeIdx),
  )

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    entries
      .map(
        (_, idx) =>
          `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
      )
      .join("") +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    "</Types>"

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    "</Relationships>"

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<bookViews><workbookView activeTab="${activeIdx}"/></bookViews>` +
    "<sheets>" +
    entries
      .map(
        (entry, idx) =>
          `<sheet name="${escapeXml(entry.title)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`,
      )
      .join("") +
    "</sheets>" +
    '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
    "</workbook>"

  const stylesRelId = entries.length + 1
  const sstRelId = entries.length + 2
  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    entries
      .map(
        (_, idx) =>
          `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`,
      )
      .join("") +
    `<Relationship Id="rId${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `<Relationship Id="rId${sstRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
    "</Relationships>"

  const cfb = XLSX.CFB.utils.cfb_new()
  XLSX.CFB.utils.cfb_add(cfb, "/[Content_Types].xml", encoder.encode(contentTypesXml))
  XLSX.CFB.utils.cfb_add(cfb, "/_rels/.rels", encoder.encode(rootRelsXml))
  XLSX.CFB.utils.cfb_add(cfb, "/xl/workbook.xml", encoder.encode(workbookXml))
  XLSX.CFB.utils.cfb_add(cfb, "/xl/_rels/workbook.xml.rels", encoder.encode(workbookRelsXml))
  XLSX.CFB.utils.cfb_add(cfb, "/xl/styles.xml", encoder.encode(styles.toXml()))
  XLSX.CFB.utils.cfb_add(cfb, "/xl/sharedStrings.xml", encoder.encode(sst.toXml()))
  worksheetXmls.forEach((xml, idx) => {
    XLSX.CFB.utils.cfb_add(cfb, `/xl/worksheets/sheet${idx + 1}.xml`, encoder.encode(xml))
  })

  const raw = XLSX.CFB.write(cfb, {
    type: "array",
    fileType: "zip",
    compression: true,
  }) as number[] | Uint8Array

  const copy = new Uint8Array(raw.length)
  copy.set(raw)
  return copy.buffer
}
