import { estates, normalize } from "./data"
import type { Card } from "./data"
import { cardTechnologies } from "./vehicle-energy"

export interface ImportParkOption {
  key: string
  estate: string
  park: string
  estateShort: string
  estateName: string
  label: string
}

export const importParkOptions: ImportParkOption[] = estates.flatMap((estate) =>
  estate.parks.map((park, index) => ({
    key: `${estate.id}:${index}`,
    estate: estate.id,
    park,
    estateShort: estate.short,
    estateName: estate.name,
    label: `${park} · ${estate.short}`,
  })),
)

export const AMBIGUOUS_PARK_KEY = "__ambiguous__"
export const INVALID_PARK_KEY = "__invalid__"

export function findImportPark(key?: string): ImportParkOption | undefined {
  return key ? importParkOptions.find((option) => option.key === key) : undefined
}

const normalizeParkText = (value: string) =>
  normalize(value).replace(/[·–—\-,/.]+/g, "")

/** Resolve a park cell from Excel or manual entry into a canonical park key (`A:0`, etc.). */
export function resolveImportParkKey(raw: string): string {
  const value = raw.trim()
  if (!value) return ""
  const exactKey = importParkOptions.find((option) => option.key === value)
  if (exactKey) return exactKey.key
  const needle = normalizeParkText(value)
  const exactLabel = importParkOptions.filter(
    (option) =>
      normalizeParkText(option.label) === needle ||
      normalizeParkText(`${option.park} ${option.estateShort}`) === needle ||
      normalizeParkText(`${option.park} ${option.estateName}`) === needle ||
      normalizeParkText(`${option.estateShort} ${option.park}`) === needle ||
      normalizeParkText(`${option.estateName} ${option.park}`) === needle,
  )
  if (exactLabel.length === 1) return exactLabel[0].key
  const byParkOnly = importParkOptions.filter(
    (option) => normalizeParkText(option.park) === needle,
  )
  if (byParkOnly.length === 1) return byParkOnly[0].key
  if (byParkOnly.length > 1) return AMBIGUOUS_PARK_KEY
  return INVALID_PARK_KEY
}

export interface CardImportRow {
  id: string
  parkKey?: string
  frontCode?: string
  rearCode?: string
  technology?: string
  error: string
}

export const emptyImportRow = (): CardImportRow => ({
  id: "",
  parkKey: "",
  frontCode: "",
  rearCode: "",
  technology: "",
  error: "",
})

export function checkCardImportRows(
  rows: CardImportRow[],
  cards: Card[],
  defaultTechnology: string,
  defaultParkKey?: string,
): CardImportRow[] {
  const seen = new Set<string>()
  const existing = new Set(cards.map((card) => normalize(card.id)))
  return rows.map((row) => {
    const id = row.id.trim(),
      code = normalize(id)
    const technology = row.technology || defaultTechnology
    const resolvedPark = row.parkKey || defaultParkKey || ""
    const parkError =
      defaultParkKey === undefined
        ? ""
        : resolvedPark === AMBIGUOUS_PARK_KEY
          ? `Tên bãi trùng giữa các đơn vị — ghi rõ kèm đơn vị (vd: ${importParkOptions.find((p) => p.park === "Bãi ngoài trời")?.label || "Bãi ngoài trời · Vinhomes"})`
          : resolvedPark === INVALID_PARK_KEY
            ? "Kho bãi nhận không tồn tại trong hệ thống"
            : !findImportPark(resolvedPark)
              ? "Chọn kho bãi nhận cho dòng này hoặc chọn kho bãi mặc định"
              : ""
    const error = !id
      ? "Mã thẻ không được để trống"
      : id.length > 50 || /\s/.test(id)
        ? "Mã thẻ tối đa 50 ký tự, không có khoảng trắng"
        : existing.has(code)
          ? "Mã thẻ đã tồn tại trong hệ thống"
          : seen.has(code)
            ? "Trùng mã trong danh sách nhập"
            : parkError
              ? parkError
              : (row.frontCode || "").trim().length > 50 || (row.rearCode || "").trim().length > 50
                ? "Mã mặt trước / mặt sau tối đa 50 ký tự"
                : !cardTechnologies.includes(technology as typeof cardTechnologies[number])
                  ? "Chọn kiểu thẻ Mifare hoặc Proximity (thẻ UHF khai báo mã thẻ RFID trong hồ sơ xe, không nhập kho)"
                  : ""
    seen.add(code)
    return { ...row, id, error }
  })
}

export interface ImportParkGroup {
  park: ImportParkOption
  rows: CardImportRow[]
}

/** Group valid import rows by their resolved receiving parking warehouse, preserving encounter order. */
export function groupImportRowsByPark(
  rows: CardImportRow[],
  defaultParkKey: string,
): ImportParkGroup[] {
  const map = new Map<string, ImportParkGroup>()
  for (const row of rows) {
    if (row.error) continue
    const park = findImportPark(row.parkKey || defaultParkKey)
    if (!park) continue
    const existing = map.get(park.key)
    if (existing) existing.rows.push(row)
    else map.set(park.key, { park, rows: [row] })
  }
  return [...map.values()]
}
