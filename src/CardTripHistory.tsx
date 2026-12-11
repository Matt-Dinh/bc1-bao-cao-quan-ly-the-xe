import { useMemo } from "react"
import { ArrowDownLeft, ArrowUpRight } from "lucide-react"
import { date } from "./data"
import type { Card } from "./data"
import { dayAt, displayTime, siteById } from "./parking-model"
import type { Trip } from "./parking-model"
import { recentTrips } from "./report-model"
import { Badge, Button } from "./ui"

export interface CardTripSource {
  trips: Trip[] | null
  updates?: Trip[]
  cutoff: string
  open?: (id: string, day: string) => void
}

export function useCardTripEvents(card: Card | null | undefined, cutoff: string, source?: CardTripSource, legacy = false) {
  const trips = source?.trips
  const updates = source?.updates
  return useMemo(() => {
    if (!card) return []
    if (!trips) {
      if (!legacy) return []
      return recentTrips(card).map((entry, index) => ({
        id: `${entry.day}/${entry.time}`, tripId: "", day: entry.day, when: `${date(entry.day)} ${entry.time}`,
        isIn: index % 2 === 1, location: `${card.park || "Hầm B1"} · Làn ${(index % 2) + 1}`,
        plate: card.alerts.includes(2) ? "30A-999.99" : card.plate,
      }))
    }
    const changed = new Map(updates?.map((trip) => [trip.id, trip]))
    return trips.flatMap((seed) => {
      const trip = changed.get(seed.id) ?? seed
      if (trip.ticket !== card.id) return []
      const event = (at: number, isIn: boolean) => ({
        id: `${trip.id}/${isIn}`, tripId: trip.id, at, day: dayAt(at), when: displayTime(at), isIn,
        location: `${siteById(trip.site)?.name ?? trip.site} · ${isIn ? trip.laneIn : trip.laneOut}`,
        plate: (isIn ? trip.cameraIn : trip.cameraOut) || trip.plate || "—",
      })
      return [event(trip.entered, true), ...(trip.exited === null ? [] : [event(trip.exited, false)])]
        .filter((row) => row.day <= cutoff)
    }).sort((first, second) => second.at - first.at).slice(0, 5)
  }, [card, cutoff, trips, updates, legacy])
}

export default function CardTripHistory({ events, cutoff, open }: {
  events: ReturnType<typeof useCardTripEvents>; cutoff: string; open?: CardTripSource["open"]
}) {
  return <div className="table-scroll">
    <table className="data-table">
      <thead><tr>{["Thời điểm", "Chiều", "Bãi xe / Làn", "Biển camera", "Kết quả"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>
        {events.map((event) => <tr key={event.id}>
          <td>{open && event.tripId
            ? <Button variant="link" onClick={() => open(event.tripId, event.day)}>{event.when}</Button>
            : event.when}</td>
          <td><span className="trip-direction">
            {event.isIn ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
            {event.isIn ? "Vào" : "Ra"}
          </span></td>
          <td>{event.location}</td>
          <td>{event.plate}</td>
          <td><Badge tone="green">Cho qua</Badge></td>
        </tr>)}
        {!events.length && <tr><td colSpan={5} className="muted">Chưa có dữ liệu lượt xe đến ngày {date(cutoff)}.</td></tr>}
      </tbody>
    </table>
  </div>
}
