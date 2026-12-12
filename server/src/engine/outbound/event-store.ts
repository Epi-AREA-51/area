// Outbound port EventStore (#28): records an event and says whether it is new,
// in one atomic operation, so two workers seeing the same event cannot both get "new".
// Key: eventId + workflowId (docs/data-model.md, "Decisions taken").
import type { TriggerEvent } from "../domain/trigger-event.ts";

export interface EventStore {
  // true: first time this event is seen for this workflow, the caller runs it.
  // false: already seen, the caller does nothing for this workflow.
  recordIfNew(event: TriggerEvent): Promise<boolean>;
}
