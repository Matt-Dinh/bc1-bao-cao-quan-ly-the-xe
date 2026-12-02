export const energyKinds = [
  "Điện",
  "Xăng/dầu",
  "Không động cơ",
  "Chưa xác định",
] as const
export type EnergyKind = typeof energyKinds[number]
export const extraVehicleKinds = [
  "Hỗn hợp",
  "Không biển số",
  "Khác",
] as const
export type ExtraVehicleKind = typeof extraVehicleKinds[number]
export const isExtraVehicleKind = (vehicle: string): vehicle is ExtraVehicleKind =>
  (extraVehicleKinds as readonly string[]).includes(vehicle)
export const energyOptions = (vehicle: string) =>
  isExtraVehicleKind(vehicle)
    ? []
    : vehicle === "Xe đạp"
      ? ["Không động cơ", "Điện"]
      : ["Xăng/dầu", "Điện"]
/** Stocked card technologies. UHF tags are stuck on vehicles and declared as the vehicle's RFID code, never stocked. */
export const cardTechnologies = [
  "Thẻ Mifare",
  "Thẻ Proximity",
] as const
export const uhfTechnology = "Thẻ UHF"
export const unknownTechnology = "Chưa có thông tin"
export const energyMatches = (scope: string | undefined, energies: string[]) =>
  !scope ||
  (energies.length > 0 && energies.every((energy) => energy === scope))
export const vehicleVariantLabel = (
  vehicle: string,
  energy?: string,
  all = false,
) => {
  if (isExtraVehicleKind(vehicle)) return vehicle
  if (!energy && all) return `${vehicle} · tất cả`
  if (energy === "Điện") return `${vehicle} điện`
  if (energy === "Xăng/dầu") return `${vehicle} (xăng/dầu)`
  if (energy === "Không động cơ") return "Xe đạp thường"
  return `${vehicle} · chưa xác định`
}
export const vehicleVariantOptions = (vehicle: string, all = false) => [
  ...(all
    ? [
        {
          value: "",
          label: `Tất cả ${vehicle.toLocaleLowerCase("vi")} (gồm xe điện)`,
        },
      ]
    : []),
  ...energyOptions(vehicle).map((energy) => ({
    value: energy,
    label: vehicleVariantLabel(vehicle, energy),
  })),
]
export const vehicleChoiceOptions = (withGroups = false) =>
  ["Ô tô", "Xe máy", "Xe đạp"].flatMap(vehicle => [
    ...(withGroups ? [{value:`${vehicle}|`,label:`${vehicle} (${vehicle==="Xe đạp"?"thường và điện":"xăng/dầu và điện"})`}] : []),
    ...vehicleVariantOptions(vehicle).map(o=>({value:`${vehicle}|${o.value}`,label:o.label})),
  ])
/** All 9 Central Server vehicle types for the Vehicle List filter, form and Excel transfer. */
export const vehicleListTypeOptions = () => [
  ...vehicleChoiceOptions(),
  ...extraVehicleKinds.map((vehicle) => ({
    value: `${vehicle}|`,
    label: vehicle,
  })),
]
export const vehicleTypeSelectValue = (vehicle: string, energy?: string) =>
  isExtraVehicleKind(vehicle)
    ? `${vehicle}|`
    : energy && energy !== "Chưa xác định"
      ? `${vehicle}|${energy}`
      : ""
export const vehicleTypeCodeCatalog = [
  { code: "CAR", vehicle: "Ô tô", energy: "Xăng/dầu", label: "Ô tô (xăng/dầu)" },
  { code: "ELECTRIC_CAR", vehicle: "Ô tô", energy: "Điện", label: "Ô tô điện" },
  { code: "MOTORBIKE", vehicle: "Xe máy", energy: "Xăng/dầu", label: "Xe máy (xăng/dầu)" },
  { code: "ELECTRIC_MOTORBIKE", vehicle: "Xe máy", energy: "Điện", label: "Xe máy điện" },
  { code: "BICYCLE", vehicle: "Xe đạp", energy: "Không động cơ", label: "Xe đạp thường" },
  { code: "ELECTRIC_BICYCLE", vehicle: "Xe đạp", energy: "Điện", label: "Xe đạp điện" },
  { code: "MIXED", vehicle: "Hỗn hợp", energy: "", label: "Hỗn hợp" },
  { code: "NO_PLATE", vehicle: "Không biển số", energy: "", label: "Không biển số" },
  { code: "OTHER", vehicle: "Khác", energy: "", label: "Khác" },
] as const
export type CentralVehicleTypeCode = typeof vehicleTypeCodeCatalog[number]["code"]
export function vehicleTypeCodeOf(vehicle: string, energy?: string): CentralVehicleTypeCode | "" {
  const found = vehicleTypeCodeCatalog.find(
    (item) => item.vehicle === vehicle && (isExtraVehicleKind(vehicle) || item.energy === energy),
  )
  return found?.code ?? ""
}
export function parseVehicleTypeInput(
  raw: string,
): { vehicle: string; energy: string; code: CentralVehicleTypeCode; label: string } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const upper = trimmed.toUpperCase().replace(/\s+/g, "_")
  const byCode = vehicleTypeCodeCatalog.find((item) => item.code === upper)
  if (byCode) return byCode
  const key = trimmed
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
  const aliases: Record<string, CentralVehicleTypeCode> = {
    OTO: "CAR",
    OTOXANGDAU: "CAR",
    OTOTHUONG: "CAR",
    OTODIEN: "ELECTRIC_CAR",
    XEMAY: "MOTORBIKE",
    XEMAYXANGDAU: "MOTORBIKE",
    XEMAYTHUONG: "MOTORBIKE",
    XEMAYDIEN: "ELECTRIC_MOTORBIKE",
    XEDAP: "BICYCLE",
    XEDAPTHUONG: "BICYCLE",
    XEDAPKHONGDONGCO: "BICYCLE",
    XEDAPDIEN: "ELECTRIC_BICYCLE",
    HONHOP: "MIXED",
    KHONGBIENSO: "NO_PLATE",
    XEKHONGBIENSO: "NO_PLATE",
    KHAC: "OTHER",
  }
  const matched = aliases[key]
  return matched ? vehicleTypeCodeCatalog.find((item) => item.code === matched) ?? null : null
}
export function matchesVehicleChoice(vehicle: string, energy: string | undefined, choice: string, service = false) {
  if (!choice) return true
  if (choice === "Chưa xác định") return !isExtraVehicleKind(vehicle) && (!energy || energy === "Chưa xác định")
  const [group,variant] = choice.split("|")
  return group === vehicle && (!variant || variant === (energy || "Chưa xác định") || service && !energy)
}

/** OR between selected variants; shared services cover either variant in their group. */
export const matchesVehicleChoices = (vehicle: string, energy: string | undefined, choices: readonly string[], service = false) =>
  !choices.length || choices.some(choice => matchesVehicleChoice(vehicle, energy, choice, service))
