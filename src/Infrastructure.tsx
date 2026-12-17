import "./infra.css"
import InfraLanes from "./InfraLanes"
import InfraLocations from "./InfraLocations"
import InfraParkingLots from "./InfraParkingLots"
import type { InfraScreen, InfraState } from "./infra-model"
import type { OperationState } from "./operations-model"
import type { ParkingAccess } from "./parking-model"
import type { UpdateParams } from "./parking-ui"
import type { SubscriptionFeeRule } from "./revenue-subscription-fees"
import type useParking from "./useParking"

export default function Infrastructure({
  screen,
  state,
  onChange,
  access,
  operations,
  parkingModel,
  params,
  update,
  onNavigateServices,
  subscriptionFees,
  onNavigateSubscriptionFees,
  notify,
  onDirty,
}: {
  screen: InfraScreen
  state: InfraState
  onChange: (next: InfraState) => void
  access: ParkingAccess
  operations: OperationState
  parkingModel?: ReturnType<typeof useParking>
  params?: URLSearchParams
  update?: UpdateParams
  onNavigateServices: (serviceId?: string) => void
  subscriptionFees?: readonly SubscriptionFeeRule[]
  onNavigateSubscriptionFees?: (lotId: string) => void
  notify: (message: string) => void
  onDirty: (dirty: boolean) => void
}) {
  if (screen === "infra-parking-lots") {
    return (
      <InfraParkingLots
        state={state}
        onChange={onChange}
        access={access}
        operations={operations}
        parkingModel={parkingModel}
        params={params}
        update={update}
        onNavigateServices={onNavigateServices}
        subscriptionFees={subscriptionFees}
        onNavigateSubscriptionFees={onNavigateSubscriptionFees}
        notify={notify}
        onDirty={onDirty}
      />
    )
  }
  if (screen === "infra-lanes") {
    return (
      <InfraLanes
        state={state}
        onChange={onChange}
        access={access}
        notify={notify}
        onDirty={onDirty}
      />
    )
  }
  return (
    <InfraLocations
      state={state}
      onChange={onChange}
      access={access}
      notify={notify}
      onDirty={onDirty}
    />
  )
}
