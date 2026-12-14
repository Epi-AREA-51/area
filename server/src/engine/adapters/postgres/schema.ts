// Drizzle schema of the Engine tables. Lives only in the PostgreSQL adapter:
import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";

export const triggerEvents = pgTable(
  "trigger_events",
  {
    eventId: text("event_id").notNull(),
    workflowId: text("workflow_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.workflowId] })],
);
