import {
  CommandShell,
  Exceptions,
  FleetTotals,
  DecisionActions,
  TodayPanel,
  workspaceTodayItems,
  type CommandCentreProps,
} from './CommandCentre'
export default function AdminDashboard(props: CommandCentreProps) {
  return (
    <CommandShell
      title="Your fleet today"
      partial={props.partial}
      retry={props.retry}
      availability={props.availability}
      restricted={props.restricted}
    >
      <TodayPanel items={workspaceTodayItems(props.today)} />
      <Exceptions {...props} />
      <DecisionActions {...props} />
      <FleetTotals {...props} />
    </CommandShell>
  )
}
