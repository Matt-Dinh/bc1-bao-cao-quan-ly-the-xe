import { estates } from "./data"
import { cardRegionOptions } from "./card-regions"
import type { CardGeography } from "./card-regions"
import CardLookupMultiFilter from "./CardLookupMultiFilter"

type GeographySelection = { estate: string[]; regionCodes: string[]; park: string[] }

export default function CardGeographyFields({
  geography,
  value,
  onChange,
}: {
  geography: CardGeography
  value: GeographySelection
  onChange: (value: GeographySelection) => void
}) {
  const parksFor = (estate: string[], regionCodes: string[]) =>
    geography.parks.filter((park) =>
      (!estate.length || estate.includes(park.estate)) &&
      (!regionCodes.length || regionCodes.includes(park.region)),
    )
  const parks = parksFor(value.estate, value.regionCodes)
  const selectedParks = parks.filter((p) => value.park.includes(p.value) || value.park.includes(p.park))
    .map((p) => p.value)
  function changeScope(estate: string[], regionCodes: string[]) {
    const options = parksFor(estate, regionCodes)
    const park = selectedParks.filter((key) => options.some((p) => p.value === key))
    onChange({ estate, regionCodes, park })
  }
  return (
    <>
      <CardLookupMultiFilter
        label="Công ty PnL"
        value={value.estate}
        allLabel="Tất cả công ty PnL"
        options={estates.map(({ id, name }) => ({ value: id, label: name }))}
        onChange={(estate) => changeScope(estate, value.regionCodes)}
      />
      <CardLookupMultiFilter
        label="Vùng"
        value={value.regionCodes}
        allLabel="Tất cả vùng"
        options={cardRegionOptions}
        onChange={(regions) => changeScope(value.estate, regions)}
      />
      <CardLookupMultiFilter
        label="TTTM/Bãi xe"
        value={selectedParks}
        allLabel="Tất cả TTTM/bãi xe"
        searchPlaceholder="Tìm TTTM/bãi xe"
        emptyMessage="Không có TTTM/bãi xe trong phạm vi đã chọn."
        options={parks}
        onChange={(park) => onChange({ ...value, park })}
      />
    </>
  )
}
