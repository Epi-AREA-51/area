// In-memory adapter of the EventStore port, for tests.
// Keeps only the key of each event: eventId + workflowId.
import type { TriggerEvent } from "../../domain/trigger-event.ts";
import type { EventStore } from "../../outbound/event-store.ts";

export class InMemoryEventStore implements EventStore {
  private readonly seen = new Set<string>();

  async recordIfNew(event: TriggerEvent): Promise<boolean> {
    const key = JSON.stringify([event.eventId, event.workflowId]);
    if (this.seen.has(key)) {
      return false;
    }
    this.seen.add(key);
    return true;
  }
}
