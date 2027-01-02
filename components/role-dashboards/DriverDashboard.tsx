import { MyStops, OverdueMaintenance, PartialNotice, type CommandCentreProps } from './CommandCentre'

export default function DriverDashboard(props: CommandCentreProps) {
  return (
    <div>
      <MyStops deliveries={props.deliveries} availability={props.availability} today={props.today} />
      {props.partial && (
        <PartialNotice availability={props.availability} restricted={props.restricted} retry={props.retry} />
      )}
      <OverdueMaintenance maintenance={props.maintenance} availability={props.availability} />
    </div>
  )
}
