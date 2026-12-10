import { CommandShell, Exceptions, FleetTotals, DecisionActions, type CommandCentreProps } from './CommandCentre'
export default function AdminDashboard(props: CommandCentreProps) {
  return (
    <CommandShell
      title="Owner command centre"
      partial={props.partial}
      retry={props.retry}
      availability={props.availability}
      restricted={props.restricted}
    >
      <Exceptions {...props} />
      <DecisionActions {...props} />
      <FleetTotals {...props} />
    </CommandShell>
  )
}
