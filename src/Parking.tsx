import { useEffect, useMemo, useRef, useState } from "react"
import {
  Info,
  LoaderCircle,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react"
import { Button, Heading } from "./ui"
import { date, fmt } from "./data"
import {
  allowedSites,
  buildParkingReport,
  canExport,
  canOpen,
  dayMinutes,
  dayStart,
  defaultParkingFilters,
  goLive,
  inWindow,
  parkingMenus,
  parkingVehicles,
  periodError,
  shiftDay,
  siteById,
  touches,
  vnNow,
  vnToday,
} from "./parking-model"
import type {
  ParkingAccess,
  ParkingFilters,
  ParkingScreen,
  Trip,
} from "./parking-model"
import type { VehicleHistoryScreen } from "./vehicle-history-model"
import ParkingDashboard from "./ParkingDashboard"
import ParkingDeclarations from "./ParkingDeclarations"
import { ParkingAlerts } from "./ParkingTrips"
import {
  ExportButton,
  ParkingFiltersBar,
  ParkingHeading,
  periodText,
  TextLink,
} from "./parking-ui"
import type { ExportParking, UpdateParams } from "./parking-ui"
import { summaryWorkbook } from "./parking-export"
import type useParking from "./useParking"
import type { RevenueTripActions } from "./RevenueTripEditor"
import { tripRevenueAmounts } from "./revenue-model"
import type { OperationState } from "./operations-model"
import { tripLookupScope, tripLookupScopeDenied, tripMatchesScope } from "./parking-lookup"

type Navigate = (
  screen:
    | ParkingScreen
    | VehicleHistoryScreen
    | import("./revenue-model").RevenueScreen
    | import("./behavior-routes").BehaviorScreen
    | import("./infra-model").InfraScreen,
  patch?: Record<string, string | null>,
  preserve?: boolean,
) => void
interface Props {
  screen: ParkingScreen
  params: URLSearchParams
  access: ParkingAccess
  model: ReturnType<typeof useParking>
  update: UpdateParams
  navigate: Navigate
  home: () => void
  onDirty: (dirty: boolean) => void
  notify: (message: string) => void
  revenue?: RevenueTripActions
  operations?: OperationState
  tripUpdates?: Trip[]
  parkingLots?: readonly { id: string; name?: string; regionCode?: string }[]
}
export default function Parking({
  screen,
  params,
  access,
  model,
  update,
  navigate,
  home,
  onDirty,
  notify,
  revenue,
  operations,
  tripUpdates,
  parkingLots,
}: Props) {
  const { trips: baseTrips, settings, cutoff, actor, save } = model
  const trips = useMemo(() => {
    if (!baseTrips) return baseTrips
    const updates = revenue ? revenue.state.tripUpdates.map(({ trip }) => trip) : tripUpdates
    if (!updates?.length) return baseTrips.map((row) => tripRevenueAmounts(row))
    const byId = new Map(baseTrips.map((trip) => [trip.id, trip]))
    for (const trip of updates) byId.set(trip.id, trip)
    return [...byId.values()].map((row) => tripRevenueAmounts(row))
  }, [baseTrips, revenue?.state.tripUpdates, tripUpdates])
  const defaults = defaultParkingFilters(cutoff)
  const lookupScope = useMemo(() => screen === "parking-report" ? tripLookupScope(params) : undefined,
    [screen, JSON.stringify(params.getAll("estate")), JSON.stringify(params.getAll("region")), JSON.stringify(params.getAll("site")), JSON.stringify(params.getAll("vehicle"))])
  const filters = useMemo<ParkingFilters>(
    () => ({
      estate: lookupScope ? lookupScope.estates.length === 1 ? lookupScope.estates[0] : "" : params.get("estate") || "",
      region: lookupScope ? (lookupScope.regions?.length === 1 ? lookupScope.regions[0] : "") : params.get("region") || "",
      site: lookupScope ? lookupScope.sites.length === 1 ? lookupScope.sites[0] : "" : params.get("site") || "",
      vehicle:
        parkingVehicles.find((vehicle) => params.get("vehicle") === vehicle) ??
        defaults.vehicle,
      start: params.get("start") ?? defaults.start,
      end: params.get("end") ?? defaults.end,
    }),
    [
      params.get("estate"),
      params.get("region"),
      params.get("site"),
      params.get("vehicle"),
      params.get("start"),
      params.get("end"),
      defaults.start,
      defaults.end,
      lookupScope,
      screen,
    ],
  )
  const reportSelection = useMemo(
    () => screen === "parking-report" && lookupScope
      ? { estates: lookupScope.estates, regions: lookupScope.regions ?? [], sites: lookupScope.sites, vehicles: [filters.vehicle] }
      : lookupScope,
    [screen, lookupScope, filters.vehicle],
  )
  const menu = parkingMenus.find((menu) => menu.id === screen)
  const scope = useMemo(() => allowedSites(access), [access])
  useEffect(() => {
    if (screen === "parking-trips") {
      navigate("vehicle-histories", {
        parkingLotId: filters.site || null,
        keyword: params.get("q") || null,
      }, false)
    }
  }, [screen, filters.site])
  const effectiveCutoff = cutoff
  const denied =
    !menu ||
    !canOpen(access, screen) ||
    (lookupScope ? tripLookupScopeDenied(lookupScope, access) : (!!filters.estate &&
      !scope.some((site) => site.estate === filters.estate)) ||
    (!!filters.site &&
      !scope.some(
        (site) =>
          site.id === filters.site &&
          (!filters.estate || site.estate === filters.estate),
      ))) ||
    (!!params.get("configEstate") &&
      params
        .get("configEstate")!
        .split("|")
        .filter(Boolean)
        .some((estateId) => !scope.some((site) => site.estate === estateId)))
  const dateError = periodError(filters, effectiveCutoff)
  const error = dateError
  const configuration = screen === "parking-capacity"
  const [attempt, setAttempt] = useState(0)
  const [calculation, setCalculation] = useState<{
    key: string
    data: ReturnType<typeof buildParkingReport> | null
    error?: boolean
  } | null>(null)
  const parkingLotsKey = useMemo(
    () => parkingLots?.map((lot) => `${lot.id}:${lot.name ?? ""}:${lot.regionCode ?? ""}`).join("|") ?? "",
    [parkingLots],
  )
  const key = `${screen}/${access.role}/${access.estate}/${filters.estate}/${filters.region ?? ""}/${filters.site}/${filters.start}/${filters.end}/${filters.vehicle}/${JSON.stringify(lookupScope)}/${parkingLotsKey}/${attempt}`
  useEffect(() => {
    if (!trips || error || denied || configuration) return
    const timer = window.setTimeout(() => {
      try {
        setCalculation({
          key,
          data: buildParkingReport(trips, settings, filters, access, reportSelection, parkingLots),
        })
      } catch {
        setCalculation((current) => ({
          key,
          data: current?.data ?? null,
          error: true,
        }))
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [
    key,
    trips,
    settings.capacities,
    settings.schedules,
    settings.plans,
    settings.thresholds,
    settings.holidays,
    error,
    denied,
    configuration,
    filters,
    access,
    parkingLots,
  ])
  const data = calculation?.key === key ? calculation.data : null
  const loadError = calculation?.key === key && calculation.error
  const lastAudit = useRef("")
  const viewKey = `${key}/${params}`
  useEffect(() => {
    if (
      denied ||
      !menu ||
      (!configuration && (error || !data)) ||
      lastAudit.current === viewKey
    )
      return
    lastAudit.current = viewKey
    model.audit(
      "Xem dữ liệu",
      `${menu.title} · ${params.toString() || periodText(filters)}`,
      params.get("configEstate") || filters.estate || access.estate,
    )
  }, [viewKey, data, denied, configuration, error, menu])
  const exportFile: ExportParking = (name, make, count) => {
    if (!canExport(access)) return
    model.audit(
      "Xuất dữ liệu",
      `${name} · ${params.toString() || periodText(filters)}`,
      params.get("configEstate") || filters.estate || access.estate,
    )
    model.exportFile(name, make, count)
  }
  const changeFilters: UpdateParams = (patch) =>
    update({ ...patch, page: null, focus: null })
  const resetFilters = () =>
    changeFilters({
      estate: null,
      region: null,
      site: null,
      vehicle: null,
      start: null,
      end: null,
      q: null,
      drill: null,
    })
  const openTrip = (id: string) => {
    const matched = trips?.find((row) => row.id === id)
    navigate("vehicle-histories", {
      parkingLotId: matched?.site || filters.site || null,
      keyword: matched?.plate || matched?.ticket || id,
    })
    window.scrollTo(0, 0)
  }
  const showFlow = (site: string, day: string) => {
    if (!canOpen(access, "parking-report")) {
      navigate("vehicle-histories", {
        parkingLotId: site,
        fromDate: `${day}T00:00`,
        toDate: `${day}T23:59`,
      })
      return
    }
    navigate("parking-report", {
      estate: filters.estate,
      site: filters.site,
      vehicle: filters.vehicle,
      start: filters.start,
      end: filters.end,
      flowDay: day,
      flowSite: site,
      flow: "Giờ",
      focus: "flow",
    })
  }
  const changes = model.changes.filter(
    (row) =>
      scope.some((site) => site.id === row.trip.site) &&
      (lookupScope ? tripMatchesScope(row.trip, lookupScope, false, parkingLots) : row.trip.vehicle === filters.vehicle &&
      (!filters.estate || siteById(row.trip.site)?.estate === filters.estate) &&
      (!filters.site || row.trip.site === filters.site)) &&
      row.day >= filters.start &&
      row.day <= filters.end,
  )
  if (screen === "parking-trips" || !menu) return null
  if (denied)
    return (
      <div className="panel parking-forbidden">
        <ShieldAlert size={34} />
        <span>403</span>
        <Heading level={1}>Bạn không có quyền truy cập</Heading>
        <Button variant="primary" onClick={home}>
          Về trang chủ
        </Button>
      </div>
    )
  if (configuration)
    return (
      <ParkingDeclarations
        key={screen}
        configuration={false}
        settings={settings}
        params={params}
        update={update}
        access={access}
        actor={actor}
        cutoff={cutoff}
        save={save}
        exportFile={exportFile}
        onDirty={onDirty}
        notify={notify}
      />
    )
  const exportReport = () => {
    if (!trips || !data) return
    const start = dayStart(filters.start < goLive ? goLive : filters.start),
      end = dayStart(filters.end) + dayMinutes
    const scoped = new Set(data.bySite.map((site) => site.id))
    const count = trips.filter(
      (trip) => scoped.has(trip.site) && touches(trip, start, end),
    ).length
    exportFile(
      "BaoCaoChoDo",
      () =>
        summaryWorkbook(
          trips,
          settings,
          model.changes,
          filters,
          access,
          cutoff,
          actor,
          vnNow(),
          reportSelection,
          parkingLots,
        ),
      count,
    )
  }
  const latest = shiftDay(vnToday(), -1)
  const inconsistent = ({
    opening,
    incoming,
    outgoing,
    closing,
  }: {
    opening: number
    incoming: number
    outgoing: number
    closing: number
  }) => opening + incoming - outgoing !== closing
  const mismatches =
    data &&
    (inconsistent(data.total) ||
      data.bySite.some(
        (site) =>
          inconsistent(site.total) ||
          site.daily.some(
            (day) => inconsistent(day) || day.hours.some(inconsistent),
          ),
      ))
  const sourceErrors =
    trips?.filter(
      (trip) =>
        trip.exited !== null &&
        trip.exited < trip.entered &&
        (lookupScope ? tripMatchesScope(trip, lookupScope, false, parkingLots) : trip.vehicle === filters.vehicle) &&
        scope.some((site) => site.id === trip.site) &&
        inWindow(
          trip.exited,
          dayStart(filters.start),
          dayStart(filters.end) + dayMinutes,
        ),
    ).length ?? 0
  return (
    <div className="parking-module">
      <ParkingHeading
        title={menu.title}
        group={menu.group}
        cutoff={effectiveCutoff}
        actions={
          screen === "parking-report" &&
          data &&
          data.days.length > 0 &&
          canExport(access) ? (
            <ExportButton onClick={exportReport} />
          ) : undefined
        }
      />
      {cutoff < latest && (
        <div className="parking-banner warning">
          <Info size={16} />
          Đang dùng số liệu đến {date(cutoff)}. Số liệu ngày {date(latest)} đang
          được tổng hợp.
        </div>
      )}
      <ParkingFiltersBar
        key={screen}
        filters={filters}
        cutoff={effectiveCutoff}
        error={dateError}
        access={access}
        change={screen === "parking-report" ? (patch) => {
          changeFilters(patch)
          setAttempt((value) => value + 1)
        } : changeFilters}
        report={screen === "parking-report"}
        reportParams={screen === "parking-report" ? params : undefined}
        parkingLots={parkingLots}
        loading={!error && !data && !loadError}
      />
      {mismatches || sourceErrors > 0 ? (
        <div className="parking-banner error">
          <TriangleAlert size={17} />
          Số liệu đang được kiểm tra
          {sourceErrors > 0
            ? ` · ${fmt(sourceErrors)} lượt có giờ ra trước giờ vào`
            : ""}
        </div>
      ) : null}
      {!error && loadError && (
        <div className="parking-banner error">
          <TriangleAlert size={16} />
          Không tải được số liệu{" "}
          <TextLink onClick={() => setAttempt((value) => value + 1)}>
            Thử lại
          </TextLink>
        </div>
      )}
      {!error && !data && !loadError && (
        <div className="panel parking-empty" role="status">
          <LoaderCircle className="animate-spin" size={22} /> Đang tải số liệu…
        </div>
      )}
      {!error && data && (
        <>
          {screen === "parking-report" && (
            <ParkingDashboard
              data={data}
              settings={settings}
              filters={filters}
              cutoff={cutoff}
              access={access}
              params={params}
              update={update}
              exportFile={exportFile}
              resetFilters={resetFilters}
              showCapacity={(tab = "capacities") =>
                navigate(
                  "infra-parking-lots",
                  filters.site
                    ? { lotId: filters.site, lotSection: tab }
                    : undefined,
                )
              }
            />
          )}
          {screen === "parking-alerts" && (
            <ParkingAlerts
              data={data}
              settings={settings}
              filters={filters}
              access={access}
              params={params}
              update={update}
              exportFile={exportFile}
              changes={changes}
              openTrip={openTrip}
              showFlow={showFlow}
            />
          )}
        </>
      )}
      <footer className="page-footer">
        <span>VParking CMS · {menu.title}</span>
        <span>Dữ liệu minh họa · GMT+7</span>
      </footer>
    </div>
  )
}
