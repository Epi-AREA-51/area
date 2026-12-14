// PostgreSQL adapter of the EventStore port (#28, ADR-0005).

import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { TriggerEvent } from "../../domain/trigger-event.ts";
import type { EventStore } from "../../outbound/event-store.ts";
import { triggerEvents } from "./schema.ts";

export class PostgresEventStore implements EventStore {
  readonly #db: NodePgDatabase;

  constructor(db: NodePgDatabase) {
    this.#db = db;
  }

  async recordIfNew(event: TriggerEvent): Promise<boolean> {
    const inserted = await this.#db
      .insert(triggerEvents)
      .values({ eventId: event.eventId, workflowId: event.workflowId })
      .onConflictDoNothing()
      .returning();
    return inserted.length === 1;
  }
}
