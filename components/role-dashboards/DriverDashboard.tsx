import { CommandShell, Exceptions, MyStops, type CommandCentreProps } from './CommandCentre'
export default function DriverDashboard(props: CommandCentreProps) {
  return (
    <CommandShell
      title="Your day"
      partial={props.partial}
      retry={props.retry}
      availability={props.availability}
      restricted={props.restricted}
    >
      <MyStops deliveries={props.deliveries} availability={props.availability} today={props.today} />
      <Exceptions {...props} />
    </CommandShell>
  )
}
