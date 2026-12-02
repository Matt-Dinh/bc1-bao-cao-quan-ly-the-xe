import type { StyledCell, StyledCellStyle, StyledCol, StyledRow, StyledSheet } from "./parking-ui"
import type { Zfi014MallEntry, Zfi014MallStatus } from "./zfi014-catalog"

export const ACCT_INT_FMT = '_(* #,##0_);_(* \\(#,##0\\);_(* "-"??_);_(@_)'
export const ACCT_DEC_FMT = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)'

export const ZFI014_SAP_HEADER_ROWS: readonly (readonly string[])[] = [
  (() => {
    const row = Array.from({ length: 65 }, () => "")
    row[0] = "DOCUMENT HEADER"
    row[14] = "DOCUMENT LINE ITEM"
    return row
  })(),
  (() => {
    const row = Array.from({ length: 65 }, () => "")
    row[14] = "ACCOUNT"
    row[19] = "DOCUMENT CURRENCY"
    row[23] = "LOCAL CURRENCY"
    row[26] = "PAYMENT/CASHFLOW"
    row[29] = "COPA OBJECTS"
    row[48] = "CO OBJECTS"
    row[53] = "REFERENCE/TEXT"
    row[60] = "ONE TIME INFORMATION"
    return row
  })(),
  [
    "DOCUMENT HEADER", "BUDAT", "BLART", "BUKRS", "WAERS", "BUPLA", "XBLNR", "BKTXT",
    "TTEXT", "TTEXT", "TTEXT", "TTEXT", "TTEXT", "TTEXT",
    "NEWBS", "NEWKO", "WW024_PA", "HKONT", "NEWUM",
    "WRBTR", "MWSKZ", "WMWST", "FWBAS",
    "DMBTR", "MWSTS", "HWBAS",
    "VALUT", "ZTERM", "ZFBDT",
    "VKORG", "SPART", "ARTNR", "KNDNR", "WERKS", "RKAUFNR", "MAKTL", "VTWEG", "PRCTR",
    "KUNRE", "LAND1", "MTART", "BZIRK", "KDGRP", "PAPH1", "PAPH2", "PAPH3", "PAPH4", "PAPH5",
    "PRCTR", "KOSTL", "AUFNR", "MENGE", "MEINS",
    "ZUONR", "SGTXT", "XREF1", "XREF2", "XREF3", "VERTN", "VERTT",
    "NAME1", "STRAS", "ORT01", "LAND1", "STCD1",
  ],
  [
    "DDMMYYYY", "DDMMYYYY", "C(2)", "C(4)", "C(5)", "C(6)", "C(16)", "C(25)",
    "(C30)", "(C30)", "(C30)", "(C30)", "(C30)", "(C10)",
    "C(2)", "C(017)", "C(6)", "C(010)", "C(1)",
    "DEC(13,2)\nXXXXXXXX.YY", "C(2)", "DEC(13,2)\nXXXXXXXX.YY", "DEC(13,2)\nXXXXXXXX.YY",
    "DEC(13,2)\nXXXXXXXX.YY", "DEC(13,2)\nXXXXXXXX.YY", "DEC(13,2)\nXXXXXXXX.YY",
    "DDMMYYYY", "C(4)", "DDMMYYYY",
    "C(4)", "C(2)", "C(8)", "C(18)", "C(4)", "", "C(9)", "C(2)", "",
    "", "", "", "", "", "", "", "", "", "",
    "C(10)", "C(10)", "C(10)", "C(13)", "C(03)",
    "C(18)", "C(50)", "C(12)", "C(12)", "C(20)", "C(13)", "C(1)",
    "C(35)", "C(35)", "C(35)", "C(2)", "C(16)",
  ],
  [
    "Document Date\nNgày chứng từ", "Posting Date\nNgày ghi sổ", "DocType\nLoại chứng từ",
    "Company Code\nMã công ty", "Currency\nTiền", "Business Place\nChi nhánh",
    "Reference\nSố hóa đơn", "Header Text\nDiễn giải đầu mục",
    "VAT Business partner name", "VAT Business partner address", "VAT Business partner VAT Reg.N",
    "Payer/Payee", "Payer/Payee address", "",
    "Posting Key", "Account\nTài khoản/ Mã đối tượng", "Trading Partner",
    "Alternative Reconciliatn A/C\nTài khoản thay thế", "Special G/L Ind.",
    "Amount\n(Doc Curr)\nSố tiền", "Tax Code", "Tax Amt\n(Doc Curr)", "Tax Base\n(Doc Curr)",
    "Amount\n(Local Curr)", "Tax Amt\n(Local Curr)", "Tax Base\n(Local Curr)",
    "Value Date", "Payment Term", "Baseline Date",
    "Sale. Org", "Division", "Product", "Customer", "Plant", "Order", "Material group", "Distribution channel", "Profit Center",
    "Bill-to party", "Sold to Country", "Material type", "Sales District", "Customer Group",
    "ProdHier01-1", "ProdHier01-2", "ProdHier01-3", "ProdHier01-4", "ProdHier01-5",
    "Profit Center", "Cost center", "Order", "Quantity", "Base Unit of Measure",
    "Assignment", "Text\nDiễn giải", "Reference Key 1", "Reference Key 2", "Reference Key 3",
    "Contract Number", "Contract Type",
    "Name", "Street", "City", "Country", "VAT Registration No.",
  ],
]

export interface Zfi014DocumentSpec {
  day: string
  formattedDate: string
  reference: number
  docType: "X1" | "X2"
  company: string
  branch: string
  mall: string
  assignment: string
  contract: string
  totalAmount: number
  netAmount: number
  vatAmount: number
  itemText: string
}

export interface ResolvedZfi014Entry extends Zfi014MallEntry {
  effectiveTotal: number
  net: number
  vatAmount: number
  assignmentFormatted: string
  contractFormatted: string
  complete: boolean
  willPost: boolean
  diffPct: number | null
  warnings: string[]
}

export interface Zfi014CompanySummary {
  company: string
  mallCount: number
  uploadedCount: number
  fallbackT2Count: number
  freeCount: number
  incompleteCount: number
  docCount: number
  lineCount: number
  totalCashQr: number
  totalNet: number
  totalVat: number
}

export interface Zfi014ReconciliationMeta {
  days: string[]
  modeLabel: string
  actor: string
  exportedAtText: string
  companies: Zfi014CompanySummary[]
  grand: Zfi014CompanySummary
}

const TEMP_DO_COLS: StyledCol[] = [
  { min: 1, max: 1, width: 13.5 },
  { min: 2, max: 2, width: 13.375 },
  { min: 3, max: 3, width: 9.5 },
  { min: 4, max: 4, width: 10 },
  { min: 5, max: 5, width: 9 },
  { min: 6, max: 6, width: 10 },
  { min: 7, max: 7, width: 10 },
  { min: 8, max: 8, width: 14.5 },
  { min: 9, max: 14, width: 10 },
  { min: 15, max: 15, width: 9 },
  { min: 16, max: 16, width: 13, bestFit: true },
  { min: 17, max: 17, width: 10 },
  { min: 18, max: 18, width: 14.5 },
  { min: 19, max: 19, width: 8.5 },
  { min: 20, max: 20, width: 15, bestFit: true },
  { min: 21, max: 22, width: 10 },
  { min: 23, max: 23, width: 15.5, bestFit: true },
  { min: 24, max: 26, width: 11 },
  { min: 27, max: 27, width: 15 },
  { min: 28, max: 28, width: 10 },
  { min: 29, max: 29, width: 14 },
  { min: 30, max: 37, width: 9.5 },
  { min: 38, max: 38, width: 11 },
  { min: 39, max: 48, width: 9.5 },
  { min: 49, max: 49, width: 11 },
  { min: 50, max: 53, width: 9.5 },
  { min: 54, max: 54, width: 16.5 },
  { min: 55, max: 55, width: 25 },
  { min: 56, max: 56, width: 10 },
  { min: 57, max: 57, width: 11 },
  { min: 58, max: 58, width: 10 },
  { min: 59, max: 59, width: 18.5, bestFit: true },
  { min: 60, max: 60, width: 10 },
  { min: 61, max: 65, width: 11 },
]

function buildSapStyles(): Record<string, StyledCellStyle> {
  const bThin = "thin" as const
  return {
    // Row 1-2 Banner styles (matching official 3.TEMP DO exact ARGB & merged perimeter borders)
    b1_lt: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { left: bThin, top: bThin }, align: { h: "left", v: "center" }, numFmt: "@" },
    b1_t: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { top: bThin }, align: { h: "left", v: "center" }, numFmt: "@" },
    b1_rt: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { right: bThin, top: bThin }, align: { h: "left", v: "center" }, numFmt: "@" },
    b1_lb: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { left: bThin, bottom: bThin }, align: { h: "left", v: "center" }, numFmt: "@" },
    b1_b: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { bottom: bThin }, align: { h: "left", v: "center" }, numFmt: "@" },
    b1_rb: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { right: bThin, bottom: bThin }, align: { h: "left", v: "center" }, numFmt: "@" },
    b1_full: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: bThin, align: { h: "left", v: "center" }, numFmt: "@" },

    li_l: { font: { name: "Arial", size: 11, bold: true }, fill: "DBDBDB", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "left", v: "center" } },
    li_m: { font: { name: "Arial", size: 11, bold: true }, fill: "DBDBDB", border: { top: bThin, bottom: bThin }, align: { h: "left", v: "center" } },
    li_r: { font: { name: "Arial", size: 11, bold: true }, fill: "DBDBDB", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "left", v: "center" } },

    acc_l: { font: { name: "Arial", size: 11, bold: true }, fill: "FF0000", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" } },
    acc_m: { font: { name: "Arial", size: 11, bold: true }, fill: "FF0000", border: { top: bThin, bottom: bThin }, align: { h: "center", v: "center" } },
    acc_r: { font: { name: "Arial", size: 11, bold: true }, fill: "FF0000", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" } },

    dc_l: { font: { name: "Arial", size: 11, bold: true }, fill: "FFFF00", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: ACCT_DEC_FMT },
    dc_m: { font: { name: "Arial", size: 11, bold: true }, fill: "FFFF00", border: { top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: ACCT_DEC_FMT },
    dc_r: { font: { name: "Arial", size: 11, bold: true }, fill: "FFFF00", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: ACCT_DEC_FMT },

    lc_l: { font: { name: "Arial", size: 11, bold: true, color: "FF0000" }, fill: "FFC000", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "right", v: "center" }, numFmt: "#,##0" },
    lc_m: { font: { name: "Arial", size: 11, bold: true, color: "FF0000" }, fill: "FFC000", border: { top: bThin, bottom: bThin }, align: { h: "right", v: "center" }, numFmt: "#,##0" },
    lc_r: { font: { name: "Arial", size: 11, bold: true, color: "FF0000" }, fill: "FFC000", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "right", v: "center" }, numFmt: "#,##0" },

    pay_l: { font: { name: "Arial", size: 11, bold: true }, fill: "8FAADC", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },
    pay_m: { font: { name: "Arial", size: 11, bold: true }, fill: "8FAADC", border: { top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },
    pay_r: { font: { name: "Arial", size: 11, bold: true }, fill: "8FAADC", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },

    copa_l: { font: { name: "Arial", size: 11, bold: true }, fill: "FFFF00", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center", wrap: true }, numFmt: "@" },
    copa_m: { font: { name: "Arial", size: 11, bold: true }, fill: "FFFF00", border: { top: bThin, bottom: bThin }, align: { h: "center", v: "center", wrap: true }, numFmt: "@" },
    copa_r: { font: { name: "Arial", size: 11, bold: true }, fill: "FFFF00", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center", wrap: true }, numFmt: "@" },
    copa_full: { font: { name: "Arial", size: 11, bold: true }, fill: "FFFF00", border: bThin, align: { h: "center", v: "center", wrap: true }, numFmt: "@" },

    co_l: { font: { name: "Arial", size: 11, bold: true }, fill: "BFBFBF", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },
    co_m: { font: { name: "Arial", size: 11, bold: true }, fill: "BFBFBF", border: { top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },
    co_r: { font: { name: "Arial", size: 11, bold: true }, fill: "BFBFBF", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },
    co_full: { font: { name: "Arial", size: 11, bold: true }, fill: "BFBFBF", border: bThin, align: { h: "center", v: "center" }, numFmt: "@" },

    ref_l: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { left: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },
    ref_m: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },
    ref_r: { font: { name: "Arial", size: 11, bold: true }, fill: "BDD7EE", border: { right: bThin, top: bThin, bottom: bThin }, align: { h: "center", v: "center" }, numFmt: "@" },

    ot_full: { font: { name: "Arial", size: 11, bold: true }, fill: "FFE699", border: bThin, align: { v: "center" }, numFmt: "@" },

    // Row 3 technical field names
    r3_plain: { font: { name: "Arial", size: 11 }, border: bThin, align: { v: "center" }, numFmt: "@" },
    r3_yellow: { font: { name: "Arial", size: 11 }, fill: "FFFF00", border: bThin, align: { v: "center" }, numFmt: "@" },
    r3_orange: { font: { name: "Arial", size: 11 }, fill: "FFC000", border: bThin, align: { v: "center" } },
    r3_red_r: { font: { name: "Arial", size: 11, color: "FF0000" }, border: bThin, align: { h: "right", v: "center" }, numFmt: "#,##0" },
    r3_y_red_cour: { font: { name: "Courier New", size: 11, color: "FF0000" }, fill: "FFFF00", border: bThin, align: { v: "center" } },

    // Row 4 SAP data types (wrapText)
    r4_plain: { font: { name: "Arial", size: 11 }, border: bThin, align: { v: "center", wrap: true }, numFmt: "@" },
    r4_yellow: { font: { name: "Arial", size: 11 }, fill: "FFFF00", border: bThin, align: { v: "center", wrap: true }, numFmt: "@" },
    r4_orange: { font: { name: "Arial", size: 11 }, fill: "FFC000", border: bThin, align: { v: "center", wrap: true }, numFmt: "@" },
    r4_red_r: { font: { name: "Arial", size: 11, color: "FF0000" }, border: bThin, align: { h: "right", v: "center", wrap: true }, numFmt: "#,##0" },
    r4_y_red: { font: { name: "Arial", size: 11, color: "FF0000" }, fill: "FFFF00", border: bThin, align: { h: "left", v: "center", wrap: true }, numFmt: "@" },

    // Row 5 Human headers (wrapText, green/yellow/orange/red)
    r5_plain: { font: { name: "Arial", size: 11 }, border: bThin, align: { v: "center", wrap: true }, numFmt: "@" },
    r5_green: { font: { name: "Arial", size: 11 }, fill: "92D050", border: bThin, align: { v: "center", wrap: true }, numFmt: "@" },
    r5_green_red_r: { font: { name: "Arial", size: 11, color: "FF0000" }, fill: "92D050", border: bThin, align: { h: "right", v: "center", wrap: true }, numFmt: "#,##0" },
    r5_green_red: { font: { name: "Arial", size: 11, color: "FF0000" }, fill: "92D050", border: bThin, align: { v: "center", wrap: true } },
    r5_yellow: { font: { name: "Arial", size: 11 }, fill: "FFFF00", border: bThin, align: { v: "center", wrap: true }, numFmt: "@" },
    r5_yellow_red: { font: { name: "Arial", size: 11, color: "FF0000" }, fill: "FFFF00", border: bThin, align: { v: "center", wrap: true } },
    r5_orange: { font: { name: "Arial", size: 11 }, fill: "FFC000", border: bThin, align: { v: "center", wrap: true }, numFmt: "@" },
    r5_red_r: { font: { name: "Arial", size: 11, color: "FF0000" }, border: bThin, align: { h: "right", v: "center", wrap: true }, numFmt: "#,##0" },

    // Data rows (Row 6+ on 3.TEMP DO, Row 7+ on 2.data)
    d_plain: { font: { name: "Arial", size: 11 }, border: bThin },
    d_plain_text: { font: { name: "Arial", size: 11 }, border: bThin, numFmt: "@" },
    d_green: { font: { name: "Arial", size: 11 }, fill: "92D050", border: bThin },
    d_green_wrap: { font: { name: "Arial", size: 11 }, fill: "92D050", border: bThin, align: { wrap: true } },
    d_sage_b: { font: { name: "Courier New", size: 10, bold: true }, fill: "C5E0B4", border: bThin, align: { h: "left" }, numFmt: "@" },
    d_sage: { font: { name: "Courier New", size: 10 }, fill: "C5E0B4", border: bThin, align: { h: "left" }, numFmt: "@" },
    d_sage_valut: { font: { name: "Courier New", size: 10 }, fill: "C5E0B4", border: bThin, numFmt: "@" },
    d_yellow: { font: { name: "Arial", size: 11 }, fill: "FFFF00", border: bThin },
    d_yellow_text: { font: { name: "Arial", size: 11 }, fill: "FFFF00", border: bThin, numFmt: "@" },
    d_yellow_cour: { font: { name: "Courier New", size: 10 }, fill: "FFFF00", border: bThin, numFmt: "@" },
    d_yellow_amt: { font: { name: "Arial", size: 11 }, fill: "FFFF00", border: bThin, numFmt: ACCT_INT_FMT },
    d_white: { font: { name: "Arial", size: 11 }, fill: "FFFFFF", border: bThin },
    d_white_l: { font: { name: "Arial", size: 11 }, fill: "FFFFFF", border: bThin, align: { h: "left" } },
    d_white_cour: { font: { name: "Courier New", size: 10 }, fill: "FFFFFF", border: bThin, numFmt: "@" },
    d_white_cour_l: { font: { name: "Courier New", size: 10 }, fill: "FFFFFF", border: bThin, align: { h: "left" }, numFmt: "@" },
    d_white_amt: { font: { name: "Arial", size: 11 }, fill: "FFFFFF", border: bThin, numFmt: ACCT_INT_FMT },
    d_cour_plain: { font: { name: "Courier New", size: 10 }, border: bThin, numFmt: "@" },
    d_cour_plain_l: { font: { name: "Courier New", size: 10 }, border: bThin, align: { h: "left" }, numFmt: "@" },
    d_amt: { font: { name: "Arial", size: 10 }, border: bThin, numFmt: ACCT_INT_FMT },
    d_calibri: { font: { name: "Calibri", size: 11 }, border: bThin },

    // 2.data top info row (Row 1)
    meta_date: { font: { name: "Arial", size: 11, bold: true }, fill: "FFF2CC", border: bThin, align: { h: "center", v: "center" }, numFmt: "@" },
    meta_note: { font: { name: "Arial", size: 10, italic: true, color: "C00000" }, align: { h: "left", v: "center" } },
  }
}

function buildSapHeaderRows(): StyledRow[] {
  const [h0, h1, h2, h3, h4] = ZFI014_SAP_HEADER_ROWS

  // Row 1
  const r1: Record<number, StyledCell> = {}
  for (let c = 0; c <= 12; c++) {
    r1[c] = { v: c === 0 ? h0[0] : null, s: c === 0 ? "b1_lt" : c === 12 ? "b1_rt" : "b1_t" }
  }
  r1[13] = { v: null, s: "b1_full" }
  for (let c = 14; c <= 64; c++) {
    r1[c] = { v: c === 14 ? h0[14] : null, s: c === 14 ? "li_l" : c === 64 ? "li_r" : "li_m" }
  }

  // Row 2
  const r2: Record<number, StyledCell> = {}
  for (let c = 0; c <= 12; c++) {
    r2[c] = { v: null, s: c === 0 ? "b1_lb" : c === 12 ? "b1_rb" : "b1_b" }
  }
  r2[13] = { v: null, s: "b1_full" }
  const setBand = (from: number, to: number, prefix: string, label?: string) => {
    for (let c = from; c <= to; c++) {
      const s = from === to ? `${prefix}_full` : c === from ? `${prefix}_l` : c === to ? `${prefix}_r` : `${prefix}_m`
      r2[c] = { v: c === from ? (label ?? h1[c] ?? null) : null, s }
    }
  }
  setBand(14, 18, "acc", h1[14])
  setBand(19, 22, "dc", h1[19])
  setBand(23, 25, "lc", h1[23])
  setBand(26, 28, "pay", h1[26])
  setBand(29, 46, "copa", h1[29])
  r2[47] = { v: null, s: "copa_full" }
  setBand(48, 50, "co", h1[48])
  r2[51] = { v: null, s: "co_full" }
  r2[52] = { v: null, s: "co_full" }
  setBand(53, 59, "ref", h1[53])
  for (let c = 60; c <= 64; c++) {
    r2[c] = { v: c === 60 ? h1[60] : null, s: "ot_full" }
  }

  // Row 3
  const r3: Record<number, StyledCell> = {}
  for (let c = 0; c < 65; c++) {
    let s = "r3_plain"
    if ((c >= 8 && c <= 13) || (c >= 29 && c <= 36) || c === 53) s = "r3_yellow"
    else if (c >= 37 && c <= 47) s = "r3_orange"
    else if (c >= 23 && c <= 25) s = "r3_red_r"
    else if (c >= 58 && c <= 64) s = "r3_y_red_cour"
    r3[c] = { v: h2[c] || null, t: h2[c] ? "s" : undefined, s }
  }

  // Row 4
  const r4: Record<number, StyledCell> = {}
  for (let c = 0; c < 65; c++) {
    let s = "r4_plain"
    if ((c >= 29 && c <= 36) || c === 53) s = "r4_yellow"
    else if (c >= 37 && c <= 47) s = "r4_orange"
    else if (c >= 23 && c <= 25) s = "r4_red_r"
    else if (c >= 58 && c <= 64) s = "r4_y_red"
    r4[c] = { v: h3[c] || null, t: h3[c] ? "s" : undefined, s }
  }

  // Row 5
  const r5: Record<number, StyledCell> = {}
  const greenCols = new Set([0, 7, 19, 27, 48, 54, 56])
  const yellowCols = new Set([1, 2, 3, 4, 5, 6, 14, 15, 29, 30, 31, 32, 33, 34, 35, 36, 53])
  const orangeCols = new Set([17, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47])
  for (let c = 0; c < 65; c++) {
    let s = "r5_plain"
    if (c === 23) s = "r5_green_red_r"
    else if (c === 58) s = "r5_green_red"
    else if (c >= 59 && c <= 64) s = "r5_yellow_red"
    else if (c === 24 || c === 25) s = "r5_red_r"
    else if (greenCols.has(c)) s = "r5_green"
    else if (yellowCols.has(c)) s = "r5_yellow"
    else if (orangeCols.has(c)) s = "r5_orange"
    r5[c] = { v: h4[c] || null, t: h4[c] ? "s" : undefined, s }
  }

  return [
    { height: 15, cells: r1 },
    { height: 14.45, cells: r2 },
    { height: 14.45, cells: r3 },
    { height: 56.1, cells: r4 },
    { height: 72.6, cells: r5 },
  ]
}

function buildSapDocumentStyledRows(doc: Zfi014DocumentSpec): StyledRow[] {
  const isX2 = doc.docType === "X2"
  const customerKey = isX2 ? "11" : "01"
  const glKey = isX2 ? "40" : "50"
  const contractIsNumeric = /^\d+$/.test(doc.contract)
  const contractVal: string | number = contractIsNumeric ? Number(doc.contract) : doc.contract

  const makeRow = (lineKind: 0 | 1 | 2): StyledRow => {
    const isCust = lineKind === 0
    const isRev = lineKind === 1
    const isVat = lineKind === 2
    const cells: Record<number, StyledCell> = {}

    for (let c = 0; c < 65; c++) {
      if (isCust) {
        if (c === 13) cells[c] = { s: "d_plain" }
        else if (c === 61 || c === 62) cells[c] = { s: "d_white" }
        else if (c === 22) cells[c] = { s: "d_yellow_amt" }
        else if (c === 55 || c === 59) cells[c] = { s: "d_yellow_cour" }
        else cells[c] = { s: "d_yellow" }
      } else {
        if ((c >= 9 && c <= 13) || c === 18 || c === 60 || c === 63 || c === 64 || (isVat && (c === 8 || c === 57))) {
          cells[c] = { s: "d_plain" }
        } else if (c === 8 || c === 57) {
          cells[c] = { s: "d_yellow" }
        } else if (c === 22) {
          cells[c] = { s: "d_white_amt" }
        } else {
          cells[c] = { s: "d_white" }
        }
      }
    }

    // Common document header & item fields
    cells[0] = { v: doc.formattedDate, t: "s", s: "d_plain" }
    cells[1] = { v: doc.formattedDate, t: "s", s: "d_green_wrap" }
    cells[2] = { v: doc.docType, t: "s", s: "d_sage_b" }
    cells[3] = { v: doc.company, t: "s", s: "d_yellow" }
    cells[4] = { v: "VND", t: "s", s: isCust ? "d_sage" : "d_white_cour_l" }
    cells[5] = { v: doc.branch, t: "s", s: "d_yellow" }
    cells[6] = { v: doc.reference, t: "n", s: "d_yellow" }
    cells[7] = { v: "Doanh thu TGX", t: "s", s: "d_plain" }

    // Line-specific posting key, account, recon A/C, amount, tax code, tax base
    if (isCust) {
      cells[14] = { v: customerKey, t: "s", s: "d_cour_plain" }
      cells[15] = { v: "300001749", t: "s", s: "d_cour_plain_l" }
      cells[17] = { v: 1310900000, t: "n", s: "d_plain" }
      cells[19] = { v: doc.totalAmount, t: "n", s: "d_amt" }
    } else if (isRev) {
      cells[14] = { v: glKey, t: "s", s: "d_white_cour" }
      cells[15] = { v: 5117502702, t: "n", s: "d_white_l" }
      cells[19] = { v: doc.netAmount, t: "n", s: "d_amt" }
      cells[20] = { v: "O4", t: "s", s: "d_white_cour" }
    } else {
      cells[14] = { v: glKey, t: "s", s: "d_white_cour" }
      cells[15] = { v: 3331100000, t: "n", s: "d_white_l" }
      cells[19] = { v: doc.vatAmount, t: "n", s: "d_amt" }
      cells[20] = { v: "O4", t: "s", s: "d_white_cour" }
      cells[22] = { v: doc.netAmount, t: "n", s: "d_white_amt" }
    }

    // Dates, COPA / CO Profit Centers, Assignment, Text, Contract
    cells[26] = { v: doc.formattedDate, t: "s", s: "d_sage_valut" }
    cells[28] = { v: doc.formattedDate, t: "s", s: "d_yellow" }
    cells[37] = { v: doc.mall, t: "s", s: "d_yellow_text" }
    cells[48] = { v: doc.mall, t: "s", s: "d_yellow" }
    cells[53] = { v: doc.assignment, t: "s", s: "d_plain_text" }
    cells[54] = { v: doc.itemText, t: "s", s: "d_calibri" }
    cells[56] = { v: doc.mall, t: "s", s: "d_yellow" }
    cells[58] = {
      v: contractVal,
      t: contractIsNumeric ? "n" : "s",
      s: "d_green",
    }
    cells[59] = { v: "9", t: "s", s: "d_yellow_cour" }

    return { height: 14.45, cells }
  }

  return [makeRow(0), makeRow(1), makeRow(2)]
}

const TEMP_DO_MERGES = [
  "A1:M2",
  "O1:BM1",
  "O2:S2",
  "T2:W2",
  "X2:Z2",
  "AA2:AC2",
  "AD2:AU2",
  "AW2:AY2",
  "BB2:BH2",
]

const DATA2_MERGES = [
  "A2:M3",
  "O2:BM2",
  "O3:S3",
  "T3:W3",
  "X3:Z3",
  "AA3:AC3",
  "AD3:AU3",
  "AW3:AY3",
  "BB3:BH3",
]

export function buildZfi014TempDoSheet(
  docs: Zfi014DocumentSpec[],
  options: { active?: boolean; tabColor?: string } = {},
): StyledSheet {
  const rows: StyledRow[] = [...buildSapHeaderRows()]
  for (const doc of docs) {
    rows.push(...buildSapDocumentStyledRows(doc))
  }
  const lastRow = Math.max(5, rows.length)
  return {
    styled: true,
    styles: buildSapStyles(),
    rows,
    cols: TEMP_DO_COLS,
    merges: [...TEMP_DO_MERGES],
    autoFilter: `A5:BM${lastRow}`,
    zoomScale: 80,
    defaultRowHeight: 14.45,
    active: options.active,
    tabColor: options.tabColor,
  }
}

export function buildZfi014DataSheet(
  allDocs: Zfi014DocumentSpec[],
  formattedDate: string,
): StyledSheet {
  const metaRow: StyledRow = {
    height: 18,
    cells: {
      0: { v: formattedDate, t: "s", s: "meta_date" },
      2: { v: "X1 tương đương DR, X2 tương đương DG", t: "s", s: "meta_note" },
      19: { v: "Lọc bỏ dữ liệu = 0 rồi dán giá trị sang sheet 3.TEMP DO", t: "s", s: "meta_note" },
      54: { v: formattedDate, t: "s", s: "meta_date" },
    },
  }
  const rows: StyledRow[] = [metaRow, ...buildSapHeaderRows()]
  for (const doc of allDocs) {
    rows.push(...buildSapDocumentStyledRows(doc))
  }
  const lastRow = Math.max(6, rows.length)
  return {
    styled: true,
    styles: buildSapStyles(),
    rows,
    cols: TEMP_DO_COLS,
    merges: [...DATA2_MERGES],
    autoFilter: `A6:BM${lastRow}`,
    zoomScale: 80,
    defaultRowHeight: 14.45,
  }
}

const statusLabelMap: Record<Zfi014MallStatus, string> = {
  uploaded: "Có số T-1",
  missing_bcqt: "Chưa upload BCQT · tạm lấy T-2",
  free: "Đang miễn phí · 0 ₫ (không lập CT)",
}

export function buildZfi014SoLieuSheet(entries: ResolvedZfi014Entry[]): StyledSheet {
  const bThin = "thin" as const
  const styles: Record<string, StyledCellStyle> = {
    total_lbl: { font: { name: "Arial", size: 10, bold: true, color: "1E3A5F" }, fill: "D9E1F2", border: bThin, align: { h: "right", v: "center" } },
    total_num: { font: { name: "Arial", size: 10, bold: true, color: "1E3A5F" }, fill: "D9E1F2", border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
    total_t1: { font: { name: "Arial", size: 10, bold: true, color: "1E4620" }, fill: "E2EFDA", border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
    total_t2: { font: { name: "Arial", size: 10, bold: true, color: "7F6000" }, fill: "FFF2CC", border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
    hdr: { font: { name: "Arial", size: 10, bold: true, color: "FFFFFF" }, fill: "1F4E78", border: bThin, align: { h: "center", v: "center", wrap: true } },
    hdr_t1: { font: { name: "Arial", size: 10, bold: true, color: "1E4620" }, fill: "C6E0B4", border: bThin, align: { h: "center", v: "center", wrap: true } },
    hdr_t2: { font: { name: "Arial", size: 10, bold: true, color: "7F6000" }, fill: "FFE699", border: bThin, align: { h: "center", v: "center", wrap: true } },
    cell: { font: { name: "Arial", size: 10 }, border: bThin, align: { v: "center" } },
    cell_c: { font: { name: "Arial", size: 10 }, border: bThin, align: { h: "center", v: "center" }, numFmt: "@" },
    cell_num: { font: { name: "Arial", size: 10 }, border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
    cell_pct: { font: { name: "Arial", size: 10 }, border: bThin, align: { h: "right", v: "center" }, numFmt: "0.0%" },
    cell_t2_hi: { font: { name: "Arial", size: 10, bold: true, color: "7F6000" }, fill: "FFF2CC", border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
    cell_t2_txt: { font: { name: "Arial", size: 10, bold: true, color: "7F6000" }, fill: "FFF2CC", border: bThin, align: { v: "center" } },
    cell_free: { font: { name: "Arial", size: 10, italic: true, color: "475569" }, fill: "E2E8F0", border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
    cell_free_txt: { font: { name: "Arial", size: 10, italic: true, color: "475569" }, fill: "E2E8F0", border: bThin, align: { v: "center" } },
    cell_warn: { font: { name: "Arial", size: 10, color: "B91C1C" }, fill: "FEE2E2", border: bThin, align: { v: "center" } },
  }

  const lastRow = Math.max(3, entries.length + 2)
  const sumC = entries.reduce((s, r) => s + r.effectiveTotal, 0)
  const sumD = entries.reduce((s, r) => s + r.net, 0)
  const sumE = entries.reduce((s, r) => s + r.vatAmount, 0)
  const sumG = entries.reduce((s, r) => s + (r.status !== "missing_bcqt" ? (r.t1Amount ?? 0) : 0), 0)
  const sumI = entries.reduce((s, r) => s + r.t2Amount, 0)

  const row1: StyledRow = {
    height: 22,
    cells: {
      0: { v: "TỔNG", t: "s", s: "total_lbl" },
      1: { v: `${entries.length} TTTM`, t: "s", s: "total_lbl" },
      2: entries.length ? { f: `SUM(C3:C${lastRow})`, v: sumC, s: "total_num" } : { v: 0, s: "total_num" },
      3: entries.length ? { f: `SUM(D3:D${lastRow})`, v: sumD, s: "total_num" } : { v: 0, s: "total_num" },
      4: entries.length ? { f: `SUM(E3:E${lastRow})`, v: sumE, s: "total_num" } : { v: 0, s: "total_num" },
      5: { v: "TỔNG T-1", t: "s", s: "total_t1" },
      6: entries.length ? { f: `SUM(G3:G${lastRow})`, v: sumG, s: "total_t1" } : { v: 0, s: "total_t1" },
      7: { v: "TỔNG T-2", t: "s", s: "total_t2" },
      8: entries.length ? { f: `SUM(I3:I${lastRow})`, v: sumI, s: "total_t2" } : { v: 0, s: "total_t2" },
    },
  }

  const headers = [
    "STT",
    "Mã TTTM",
    "Tổng tiền mặt + Tổng QR Code",
    "Dthu chưa VAT\n=ROUNDUP(C/1,1)",
    "VAT\n=C - D",
    "Mã TTTM (T-1)",
    "Số ngày T-1 (F:G)",
    "Mã TTTM (T-2)",
    "Số ngày T-2 (H:I)",
    "Trạng thái BCQT",
    "Chênh lệch vs T-2",
    "Ghi chú / Cảnh báo",
    "Ngày doanh thu",
    "Mã công ty",
    "Chi nhánh",
    "Tên TTTM",
    "Assignment",
    "Contract Number",
  ]
  const row2: StyledRow = {
    height: 30,
    cells: Object.fromEntries(
      headers.map((text, idx) => [
        idx,
        {
          v: text,
          t: "s" as const,
          s: idx === 5 || idx === 6 ? "hdr_t1" : idx === 7 || idx === 8 ? "hdr_t2" : "hdr",
        },
      ]),
    ),
  }

  const singleDay = new Set(entries.map((entry) => entry.day)).size <= 1

  const dataRows: StyledRow[] = entries.map((entry, idx) => {
    const r = idx + 3
    const isFallback = entry.status === "missing_bcqt"
    const isFree = entry.status === "free"
    const divisor = Number((1 + (entry.vat || 10) / 100).toFixed(4))
    const numStyle = isFallback ? "cell_t2_hi" : isFree ? "cell_free" : "cell_num"
    const txtStyle = isFallback ? "cell_t2_txt" : isFree ? "cell_free_txt" : "cell"

    const totalCell: StyledCell = isFree
      ? { v: 0, t: "n", s: "cell_free" }
      : isFallback
        ? { f: `I${r}`, v: entry.effectiveTotal, s: "cell_t2_hi" }
        : {
            f: singleDay ? `IFERROR(VLOOKUP(B${r},F:G,2,0),0)` : `G${r}`,
            v: entry.effectiveTotal,
            s: "cell_num",
          }

    const contractIsNum = /^\d+$/.test(entry.contractFormatted)
    const hasBigDiff = entry.diffPct !== null && entry.diffPct > 30

    return {
      height: 19,
      cells: {
        0: { v: idx + 1, t: "n", s: "cell_c" },
        1: { v: entry.mall || "Chưa khai báo", t: "s", s: "cell_c" },
        2: totalCell,
        3: { f: `ROUNDUP(C${r}/${divisor},0)`, v: entry.net, s: numStyle },
        4: { f: `C${r}-D${r}`, v: entry.vatAmount, s: numStyle },
        5: isFallback ? { v: null, s: "cell_c" } : { v: entry.mall, t: "s", s: "cell_c" },
        6: isFallback ? { v: null, s: "cell_num" } : { v: entry.t1Amount ?? 0, t: "n", s: "cell_num" },
        7: { v: entry.mall, t: "s", s: "cell_c" },
        8: { v: entry.t2Amount, t: "n", s: "cell_num" },
        9: { v: statusLabelMap[entry.status], t: "s", s: txtStyle },
        10: entry.diffPct === null
          ? { v: "—", t: "s", s: "cell_c" }
          : { v: Number((entry.diffPct / 100).toFixed(4)), t: "n", s: hasBigDiff ? "cell_warn" : "cell_pct" },
        11: {
          v: entry.warnings.join(" · "),
          t: "s",
          s: !entry.complete || hasBigDiff ? "cell_warn" : txtStyle,
        },
        12: { v: entry.day, t: "s", s: "cell_c" },
        13: { v: entry.company || "Chưa khai báo", t: "s", s: "cell_c" },
        14: { v: entry.branch || "Chưa khai báo", t: "s", s: "cell_c" },
        15: { v: entry.name, t: "s", s: "cell" },
        16: { v: entry.assignmentFormatted || "Chưa khai báo", t: "s", s: "cell_c" },
        17: {
          v: contractIsNum ? Number(entry.contractFormatted) : (entry.contractFormatted || "Chưa khai báo"),
          t: contractIsNum ? "n" : "s",
          s: "cell_c",
        },
      },
    }
  })

  const cols: StyledCol[] = [
    { min: 1, max: 1, width: 6 },
    { min: 2, max: 2, width: 12 },
    { min: 3, max: 5, width: 18 },
    { min: 6, max: 6, width: 13 },
    { min: 7, max: 7, width: 17 },
    { min: 8, max: 8, width: 13 },
    { min: 9, max: 9, width: 17 },
    { min: 10, max: 10, width: 28 },
    { min: 11, max: 11, width: 14 },
    { min: 12, max: 12, width: 36 },
    { min: 13, max: 13, width: 13 },
    { min: 14, max: 15, width: 11 },
    { min: 16, max: 16, width: 36 },
    { min: 17, max: 18, width: 20 },
  ]

  return {
    styled: true,
    styles,
    rows: [row1, row2, ...dataRows],
    cols,
    autoFilter: `A2:R${lastRow}`,
    freezePane: { ySplit: 2 },
    defaultRowHeight: 19,
  }
}

export function buildZfi014AssignmentSheet(entries: ResolvedZfi014Entry[]): StyledSheet {
  const bThin = "thin" as const
  const styles: Record<string, StyledCellStyle> = {
    hdr: { font: { name: "Arial", size: 10, bold: true, color: "FFFFFF" }, fill: "1F4E78", border: bThin, align: { h: "center", v: "center", wrap: true } },
    cell: { font: { name: "Arial", size: 10 }, border: bThin, align: { v: "center" } },
    cell_c: { font: { name: "Arial", size: 10 }, border: bThin, align: { h: "center", v: "center" }, numFmt: "@" },
    ok: { font: { name: "Arial", size: 10, bold: true, color: "1E4620" }, fill: "E2EFDA", border: bThin, align: { h: "center", v: "center" } },
    warn: { font: { name: "Arial", size: 10, bold: true, color: "B91C1C" }, fill: "FEE2E2", border: bThin, align: { h: "center", v: "center" } },
  }

  // Deduplicate by Profit Center (when multiple days are exported)
  const seen = new Set<string>()
  const unique = entries.filter((entry) => {
    const key = `${entry.mall}|${entry.company}|${entry.name}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  const headers = [
    "STT",
    "Profit Center",
    "Assignment",
    "Contract Number",
    "Contract Type",
    "Company Code",
    "Business Place",
    "Tên TTTM",
    "Thuế suất VAT (%)",
    "Mã thuế",
    "Trạng thái SAP",
  ]
  const rows: StyledRow[] = [
    {
      height: 24,
      cells: Object.fromEntries(headers.map((h, i) => [i, { v: h, t: "s" as const, s: "hdr" }])),
    },
    ...unique.map((entry, idx) => {
      const contractIsNum = /^\d+$/.test(entry.contractFormatted)
      return {
        height: 19,
        cells: {
          0: { v: idx + 1, t: "n" as const, s: "cell_c" },
          1: { v: entry.mall || "Chưa khai báo", t: "s" as const, s: "cell_c" },
          2: { v: entry.assignmentFormatted || "Chưa khai báo", t: "s" as const, s: "cell_c" },
          3: {
            v: contractIsNum ? Number(entry.contractFormatted) : (entry.contractFormatted || "Chưa khai báo"),
            t: contractIsNum ? ("n" as const) : ("s" as const),
            s: "cell_c",
          },
          4: { v: "9", t: "s" as const, s: "cell_c" },
          5: { v: entry.company || "Chưa khai báo", t: "s" as const, s: "cell_c" },
          6: { v: entry.branch || "Chưa khai báo", t: "s" as const, s: "cell_c" },
          7: { v: entry.name, t: "s" as const, s: "cell" },
          8: { v: entry.vat, t: "n" as const, s: "cell_c" },
          9: { v: "O4", t: "s" as const, s: "cell_c" },
          10: { v: entry.complete ? "Đầy đủ" : "Thiếu thông tin", t: "s" as const, s: entry.complete ? "ok" : "warn" },
        },
      }
    }),
  ]

  const cols: StyledCol[] = [
    { min: 1, max: 1, width: 6 },
    { min: 2, max: 2, width: 15 },
    { min: 3, max: 4, width: 22 },
    { min: 5, max: 7, width: 14 },
    { min: 8, max: 8, width: 38 },
    { min: 9, max: 11, width: 16 },
  ]

  return {
    styled: true,
    styles,
    rows,
    cols,
    autoFilter: `A1:K${Math.max(1, rows.length)}`,
    freezePane: { ySplit: 1 },
    defaultRowHeight: 19,
  }
}

export function buildZfi014ReconciliationSheet(meta: Zfi014ReconciliationMeta): StyledSheet {
  const bThin = "thin" as const
  const styles: Record<string, StyledCellStyle> = {
    title: { font: { name: "Arial", size: 13, bold: true, color: "FFFFFF" }, fill: "1F4E78", align: { h: "left", v: "center" } },
    kv_k: { font: { name: "Arial", size: 10, bold: true }, fill: "F1F5F9", border: bThin, align: { v: "center" } },
    kv_v: { font: { name: "Arial", size: 10 }, border: bThin, align: { v: "center" } },
    hdr: { font: { name: "Arial", size: 10, bold: true, color: "FFFFFF" }, fill: "1F4E78", border: bThin, align: { h: "center", v: "center", wrap: true } },
    cell_c: { font: { name: "Arial", size: 10 }, border: bThin, align: { h: "center", v: "center" }, numFmt: "@" },
    cell_num: { font: { name: "Arial", size: 10 }, border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
    cell_ok: { font: { name: "Arial", size: 10, bold: true, color: "1E4620" }, fill: "E2EFDA", border: bThin, align: { h: "center", v: "center" } },
    cell_input: { font: { name: "Arial", size: 10 }, fill: "FFF2CC", border: bThin, align: { v: "center" } },
    tot_c: { font: { name: "Arial", size: 10, bold: true, color: "1E3A5F" }, fill: "D9E1F2", border: bThin, align: { h: "center", v: "center" } },
    tot_num: { font: { name: "Arial", size: 10, bold: true, color: "1E3A5F" }, fill: "D9E1F2", border: bThin, align: { h: "right", v: "center" }, numFmt: ACCT_INT_FMT },
  }

  const dayText = meta.days.length <= 1
    ? (meta.days[0] ?? "")
    : `${meta.days[0]} → ${meta.days[meta.days.length - 1]} (${meta.days.length} ngày)`

  const span = (from: number, to: number, s: string, firstVal?: string) => {
    const cells: Record<number, StyledCell> = {}
    for (let c = from; c <= to; c++) {
      cells[c] = c === from && firstVal !== undefined ? { v: firstVal, t: "s", s } : { s }
    }
    return cells
  }

  const rows: StyledRow[] = [
    { height: 26, cells: span(0, 12, "title", "BẢNG ĐỐI CHIẾU UPLOAD SAP ZFI014 (BƯỚC 5)") },
    {
      height: 19,
      cells: {
        0: { v: "Ngày chứng từ (T-1)", t: "s", s: "kv_k" },
        ...span(1, 2, "kv_v", dayText),
        3: { v: "Người xuất", t: "s", s: "kv_k" },
        ...span(4, 12, "kv_v", meta.actor),
      },
    },
    {
      height: 19,
      cells: {
        0: { v: "Phạm vi xuất", t: "s", s: "kv_k" },
        ...span(1, 2, "kv_v", meta.modeLabel),
        3: { v: "Thời điểm xuất", t: "s", s: "kv_k" },
        ...span(4, 12, "kv_v", meta.exportedAtText),
      },
    },
    {
      height: 19,
      cells: {
        0: { v: "Quy tắc tách VAT", t: "s", s: "kv_k" },
        ...span(1, 12, "kv_v", "Chưa VAT = ROUNDUP(Tổng / 1,1); VAT = Tổng − Chưa VAT; lọc bỏ dòng = 0 trên 3.TEMP DO"),
      },
    },
    { height: 10, cells: {} },
  ]

  const tblHeaders = [
    "Mã công ty",
    "Tổng TTTM",
    "Có số T-1",
    "Tạm lấy T-2\n(chưa up BCQT)",
    "Miễn phí / 0 ₫\n(bỏ qua)",
    "Số chứng từ X1\n(3.TEMP DO)",
    "Số dòng\n(3.TEMP DO)",
    "Tổng Nợ 1310900000\n(Tiền mặt + QR)",
    "Tổng Có 5117502702\n(Chưa VAT)",
    "Tổng Có 3331100000\n(VAT 10%)",
    "Cân đối\nNợ = Có",
    "Số chứng từ SAP\n(điền sau upload)",
    "Đối chiếu SAP\n(Khớp / Lệch)",
  ]
  rows.push({
    height: 30,
    cells: Object.fromEntries(tblHeaders.map((h, i) => [i, { v: h, t: "s" as const, s: "hdr" }])),
  })

  for (const co of meta.companies) {
    const balanced = co.totalCashQr === co.totalNet + co.totalVat
    rows.push({
      height: 20,
      cells: {
        0: { v: co.company, t: "s", s: "cell_c" },
        1: { v: co.mallCount, t: "n", s: "cell_c" },
        2: { v: co.uploadedCount, t: "n", s: "cell_c" },
        3: { v: co.fallbackT2Count, t: "n", s: "cell_c" },
        4: { v: co.freeCount, t: "n", s: "cell_c" },
        5: { v: co.docCount, t: "n", s: "cell_c" },
        6: { v: co.lineCount, t: "n", s: "cell_c" },
        7: { v: co.totalCashQr, t: "n", s: "cell_num" },
        8: { v: co.totalNet, t: "n", s: "cell_num" },
        9: { v: co.totalVat, t: "n", s: "cell_num" },
        10: { v: balanced ? "OK" : "LỆCH", t: "s", s: "cell_ok" },
        11: { v: "", s: "cell_input" },
        12: { v: "", s: "cell_input" },
      },
    })
  }

  const g = meta.grand
  rows.push({
    height: 22,
    cells: {
      0: { v: "TỔNG CỘNG", t: "s", s: "tot_c" },
      1: { v: g.mallCount, t: "n", s: "tot_c" },
      2: { v: g.uploadedCount, t: "n", s: "tot_c" },
      3: { v: g.fallbackT2Count, t: "n", s: "tot_c" },
      4: { v: g.freeCount, t: "n", s: "tot_c" },
      5: { v: g.docCount, t: "n", s: "tot_c" },
      6: { v: g.lineCount, t: "n", s: "tot_c" },
      7: { v: g.totalCashQr, t: "n", s: "tot_num" },
      8: { v: g.totalNet, t: "n", s: "tot_num" },
      9: { v: g.totalVat, t: "n", s: "tot_num" },
      10: { v: g.totalCashQr === g.totalNet + g.totalVat ? "OK" : "LỆCH", t: "s", s: "cell_ok" },
      11: { v: "", s: "cell_input" },
      12: { v: "", s: "cell_input" },
    },
  })

  const cols: StyledCol[] = [
    { min: 1, max: 1, width: 16 },
    { min: 2, max: 7, width: 15 },
    { min: 8, max: 10, width: 20 },
    { min: 11, max: 11, width: 12 },
    { min: 12, max: 13, width: 24 },
  ]

  return {
    styled: true,
    styles,
    rows,
    cols,
    merges: ["A1:M1", "B2:C2", "E2:M2", "B3:C3", "E3:M3", "B4:M4"],
    defaultRowHeight: 19,
  }
}
