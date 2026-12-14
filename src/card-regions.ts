import { estates } from "./data"

export const regionOptions = [
  { value: "KEY-VMM-VCC", label: "Vùng VMM/VCC trọng điểm" },
  { value: "KEY-VMM-VCC-VCP", label: "Vùng VMM/VCC/VCP trọng điểm" },
  { value: "V1", label: "Vùng 1" },
  { value: "V2", label: "Vùng 2" },
  { value: "V3", label: "Vùng 3" },
  { value: "V4", label: "Vùng 4" },
  { value: "V5", label: "Vùng 5" },
  { value: "V6", label: "Vùng 6" },
]

export const unclassifiedRegion = "UNCLASSIFIED"
export const cardRegionOptions = [
  ...regionOptions,
  { value: unclassifiedRegion, label: "Chưa phân loại" },
]
export const regionName = (code?: string) =>
  cardRegionOptions.find((region) => region.value === code)?.label ?? "Chưa phân loại"

// The prototype's existing VCR bãi have recognizable names for these two sites.
export const demoRegionCodes: Readonly<Record<string, string>> = {
  "B:0": "KEY-VMM-VCC-VCP",
  "B:1": "KEY-VMM-VCC",
}

export function siteRegionCode(
  siteId: string,
  parkingLots?: readonly { id: string; regionCode?: string }[],
): string {
  const lot = parkingLots?.find((item) => item.id === siteId)
  if (lot) return lot.regionCode || unclassifiedRegion
  return demoRegionCodes[siteId] ?? unclassifiedRegion
}

export const lookupParkKey = (estate: string, park: string) => `${estate}::${park}`

type Lot = { id: string; name: string; estateId: string; regionCode?: string }
const demoLots = estates.flatMap((estate) =>
  estate.parks.map((park, index) => ({ id: `${estate.id}:${index}`, park })),
)
const demoParkById = new Map(demoLots.map(({ id, park }) => [id, park]))

export function createCardGeography(lots: readonly Lot[], authorizedEstate = "") {
  const allParks = lots.map((lot) => {
    // Legacy card records point to the seed name even after the bãi is renamed.
    const park = demoParkById.get(lot.id) ?? lot.name
    const company = estates.find((estate) => estate.id === lot.estateId)
    return {
      value: lookupParkKey(lot.estateId, park),
      label: `${lot.name} · ${company?.name ?? lot.estateId}`,
      name: lot.name,
      park,
      estate: lot.estateId,
      region: lot.regionCode || unclassifiedRegion,
    }
  })
  const parksByKey = new Map(allParks.map((park) => [park.value, park]))
  const parks = allParks.filter((park) => !authorizedEstate || park.estate === authorizedEstate)
  const regionOf = (estate: string, park: string) =>
    parksByKey.get(lookupParkKey(estate, park))?.region ?? unclassifiedRegion
  return {
    parks,
    regionOf,
    matches(estate: string, park: string, regions: readonly string[]) {
      return (!authorizedEstate || estate === authorizedEstate) &&
        (!regions.length || regions.includes(regionOf(estate, park)))
    },
    isPartial(estates: readonly string[], regions: readonly string[], parks: readonly string[]) {
      return !!authorizedEstate && allParks.some((park) =>
        park.estate !== authorizedEstate &&
        (!estates.length || estates.includes(park.estate)) &&
        (!regions.length || regions.includes(park.region)) &&
        (!parks.length || parks.includes(park.value) || parks.includes(park.park)),
      )
    },
  }
}

export type CardGeography = ReturnType<typeof createCardGeography>

export const defaultCardGeography = createCardGeography(
  demoLots.map(({ id, park }) => ({
    id,
    name: park,
    estateId: id.split(":")[0],
    regionCode: demoRegionCodes[id],
  })),
)
