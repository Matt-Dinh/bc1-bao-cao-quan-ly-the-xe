import { normalize } from "./data"

export interface CustomerAreaOption {
  id: string
  code: string
  name: string
  estate?: string
}

export interface CustomerBlockOption {
  id: string
  code: string
  name: string
  areaId: string
}

export interface CustomerUnitOption {
  id: string
  code: string
  name: string
  blockCode: string
  areaId: string
}

export const customerAreas: CustomerAreaOption[] = [
  { id: "AREA-OCP", code: "OCP", name: "Vinhomes Ocean Park", estate: "A" },
  { id: "AREA-SMC", code: "SMC", name: "Vinhomes Smart City", estate: "A" },
  { id: "AREA-TMC", code: "TMC", name: "Vinhomes Times City", estate: "B" },
]

export const customerBlocks: CustomerBlockOption[] = [
  // Vinhomes Ocean Park
  { id: "BLK-S1.01", code: "S1.01", name: "Tòa S1.01", areaId: "AREA-OCP" },
  { id: "BLK-S1.02", code: "S1.02", name: "Tòa S1.02", areaId: "AREA-OCP" },
  { id: "BLK-S1.03", code: "S1.03", name: "Tòa S1.03", areaId: "AREA-OCP" },
  { id: "BLK-S1.05", code: "S1.05", name: "Tòa S1.05", areaId: "AREA-OCP" },
  { id: "BLK-S1.06", code: "S1.06", name: "Tòa S1.06", areaId: "AREA-OCP" },
  { id: "BLK-S1.07", code: "S1.07", name: "Tòa S1.07", areaId: "AREA-OCP" },
  { id: "BLK-S1.08", code: "S1.08", name: "Tòa S1.08", areaId: "AREA-OCP" },
  { id: "BLK-S1.09", code: "S1.09", name: "Tòa S1.09", areaId: "AREA-OCP" },
  { id: "BLK-S1.1", code: "S1.1", name: "Tòa S1.1", areaId: "AREA-OCP" },
  { id: "BLK-S1.2", code: "S1.2", name: "Tòa S1.2", areaId: "AREA-OCP" },
  { id: "BLK-S1.3", code: "S1.3", name: "Tòa S1.3", areaId: "AREA-OCP" },
  { id: "BLK-S1.5", code: "S1.5", name: "Tòa S1.5", areaId: "AREA-OCP" },
  { id: "BLK-S2.01", code: "S2.01", name: "Tòa S2.01", areaId: "AREA-OCP" },
  { id: "BLK-S2.02", code: "S2.02", name: "Tòa S2.02", areaId: "AREA-OCP" },
  { id: "BLK-S2.03", code: "S2.03", name: "Tòa S2.03", areaId: "AREA-OCP" },
  { id: "BLK-S2.1", code: "S2.1", name: "Tòa S2.1", areaId: "AREA-OCP" },
  // Vinhomes Smart City
  { id: "BLK-SA5", code: "SA5", name: "Tòa SA5 (The Sakura)", areaId: "AREA-SMC" },
  { id: "BLK-GS1", code: "GS1", name: "Tòa GS1 (The Miami)", areaId: "AREA-SMC" },
  { id: "BLK-S3.1", code: "S3.1", name: "Tòa S3.1", areaId: "AREA-SMC" },
  { id: "BLK-S4.1", code: "S4.1", name: "Tòa S4.1", areaId: "AREA-SMC" },
  // Vinhomes Times City
  { id: "BLK-T1", code: "T1", name: "Tòa T1", areaId: "AREA-TMC" },
  { id: "BLK-T2", code: "T2", name: "Tòa T2", areaId: "AREA-TMC" },
  { id: "BLK-P1", code: "P1", name: "Tòa Park 1", areaId: "AREA-TMC" },
]

const seededUnitSpecs: Record<string, string[]> = {
  "S1.01": ["S1.01-0802", "S1.01-1205", "S1.01-1809", "S1.01-2501"],
  "S1.02": ["S1.02-0504", "S1.02-1208", "S1.02-1802"],
  "S1.03": ["S1.03-0903", "S1.03-1604", "S1.03-2106"],
  "S1.05": ["S1.05-0101", "S1.05-0905", "S1.05-1402"],
  "S1.06": ["S1.06-0608", "S1.06-1206", "S1.06-1901"],
  "S1.07": ["S1.07-0707", "S1.07-1102"],
  "S1.08": ["S1.08-0803", "S1.08-1508"],
  "S1.09": ["S1.09-1204", "S1.09-2009"],
  "S1.1": ["S1.1-0804", "S1.1-1205", "S1.1-1508", "S1.1-2201"],
  "S1.2": ["S1.2-0605", "S1.2-1212", "S1.2-1903"],
  "S1.3": ["S1.3-0402", "S1.3-1103", "S1.3-1709"],
  "S1.5": ["S1.5-1002", "S1.5-2205", "S1.5-3001"],
  "S2.01": ["S2.01-0611", "S2.01-0806", "S2.01-1408"],
  "S2.02": ["S2.02-1012", "S2.02-1605"],
  "S2.03": ["S2.03-0313", "S2.03-0908"],
  "S2.1": ["S2.1-0501", "S2.1-1204", "S2.1-1807"],
  SA5: ["SA5-1308", "SA5-1502", "SA5-2209"],
  GS1: ["GS1-0901", "GS1-1406", "GS1-2012"],
  "S3.1": ["S3.1-0703", "S3.1-1405", "S3.1-2108"],
  "S4.1": ["S4.1-0409", "S4.1-1106"],
  T1: ["T1-0801", "T1-1502", "T1-2405"],
  T2: ["T2-0603", "T2-1207", "T2-1904"],
  P1: ["P1-0508", "P1-1602", "P1-2301"],
}

export const customerUnits: CustomerUnitOption[] = customerBlocks.flatMap((block) =>
  (seededUnitSpecs[block.code] ?? []).map((code) => ({
    id: `UNIT-${code}`,
    code,
    name: `Căn hộ ${code}`,
    blockCode: block.code,
    areaId: block.areaId,
  })),
)

export function findCustomerArea(areaId?: string) {
  return areaId ? customerAreas.find((a) => a.id === areaId || a.code === areaId) : undefined
}

export function findCustomerBlock(blockCode?: string) {
  if (!blockCode) return undefined
  const needle = normalize(blockCode)
  return customerBlocks.find((b) => normalize(b.code) === needle || normalize(b.id) === needle)
}

export function findCustomerUnit(unitCode?: string) {
  if (!unitCode) return undefined
  const needle = normalize(unitCode)
  return customerUnits.find((u) => normalize(u.code) === needle || normalize(u.id) === needle)
}

export function inferAreaIdFromBlock(blockCode?: string): string {
  return findCustomerBlock(blockCode)?.areaId ?? ""
}

export function blocksForArea(areaId?: string): CustomerBlockOption[] {
  if (!areaId) return []
  return customerBlocks.filter((b) => b.areaId === areaId)
}

export function unitsForBlock(
  blockCode?: string,
  extraApartments: string[] = [],
): CustomerUnitOption[] {
  if (!blockCode) return []
  const block = findCustomerBlock(blockCode)
  const base = customerUnits.filter((u) => normalize(u.blockCode) === normalize(blockCode))
  const known = new Set(base.map((u) => normalize(u.code)))
  const extras: CustomerUnitOption[] = []
  for (const raw of extraApartments) {
    const code = raw.trim()
    if (!code || known.has(normalize(code))) continue
    const prefix = code.split("-")[0]
    if (normalize(prefix) !== normalize(blockCode)) continue
    known.add(normalize(code))
    extras.push({
      id: `UNIT-${code}`,
      code,
      name: `Căn hộ ${code}`,
      blockCode: block?.code || blockCode,
      areaId: block?.areaId || "",
    })
  }
  return [...base, ...extras].sort((a, b) => a.code.localeCompare(b.code, "vi"))
}

/**
 * Location fields (Khu đô thị -> Tòa -> Căn hộ) belong to Resident customers ("Cư dân").
 * Non-resident records that already have legacy location values still display the block so
 * operators can inspect or clear them instead of silently losing saved data.
 */
export function shouldShowCustomerLocation(values: {
  group?: string
  areaId?: string
  block?: string
  apartment?: string
}): boolean {
  return (
    values.group === "Cư dân" ||
    Boolean(values.areaId?.trim() || values.block?.trim() || values.apartment?.trim())
  )
}
