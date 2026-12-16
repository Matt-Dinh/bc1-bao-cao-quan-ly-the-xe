import { estates } from "./data"

export const lookupParkKey = (estate: string, park: string) => `${estate}::${park}`

type Lot = { id: string; name: string; estateId: string }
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
    }
  })
  const parks = allParks.filter((park) => !authorizedEstate || park.estate === authorizedEstate)
  return {
    parks,
    matches(estate: string) {
      return !authorizedEstate || estate === authorizedEstate
    },
    isPartial(selectedEstates: readonly string[], selectedParks: readonly string[]) {
      return !!authorizedEstate && allParks.some((park) =>
        park.estate !== authorizedEstate &&
        (!selectedEstates.length || selectedEstates.includes(park.estate)) &&
        (!selectedParks.length || selectedParks.includes(park.value) || selectedParks.includes(park.park)),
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
  })),
)
