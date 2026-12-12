// In-memory adapter of the EventStore port, for tests.
// Keeps only the key of each event: eventId + workflowId.
import type { TriggerEvent } from "../../domain/trigger-event.ts";
import type { EventStore } from "../../outbound/event-store.ts";

export class InMemoryEventStore implements EventStore {
  private readonly seen = new Set<string>();

  // Atomic: no await between the check and the add, and JavaScript runs one thing
  // at a time, so no other call can slip in between. (The PostgreSQL adapter gets
  // the same guarantee from a primary key and INSERT ... ON CONFLICT DO NOTHING.)
  async recordIfNew(event: TriggerEvent): Promise<boolean> {
    // JSON keeps the two parts apart: ("a", "bc") and ("ab", "c") differ.
    const key = JSON.stringify([event.eventId, event.workflowId]);
    if (this.seen.has(key)) {
      return false;
    }
    this.seen.add(key);
    return true;
  }
}
