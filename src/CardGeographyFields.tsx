import { estates } from "./data"
import type { CardGeography } from "./card-geography"
import CardLookupMultiFilter from "./CardLookupMultiFilter"

type GeographySelection = { estate: string[]; park: string[] }

export default function CardGeographyFields({
  geography,
  value,
  onChange,
}: {
  geography: CardGeography
  value: GeographySelection
  onChange: (value: GeographySelection) => void
}) {
  const parksFor = (estate: string[]) =>
    geography.parks.filter((park) => !estate.length || estate.includes(park.estate))
  const parks = parksFor(value.estate)
  const selectedParks = parks
    .filter((p) => value.park.includes(p.value) || value.park.includes(p.park))
    .map((p) => p.value)
  function changeScope(estate: string[]) {
    const options = parksFor(estate)
    const park = selectedParks.filter((key) => options.some((p) => p.value === key))
    onChange({ estate, park })
  }
  return (
    <>
      <CardLookupMultiFilter
        label="Công ty PnL"
        value={value.estate}
        allLabel="Tất cả công ty PnL"
        options={estates.map(({ id, name }) => ({ value: id, label: name }))}
        onChange={changeScope}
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
