// Drizzle schema of the Engine tables. Lives only in the PostgreSQL adapter:
import { bigint, boolean, index, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import type { Link, Node } from "../../domain/types.ts";

export const triggerEvents = pgTable(
  "trigger_events",
  {
    eventId: text("event_id").notNull(),
    workflowId: text("workflow_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.workflowId] })],
);

// One row per workflow: its nodes and links are always loaded and saved with it (aggregate root),
// so they live in JSON columns. owner_id is the Auth user's id, without a foreign key: the Engine
// never reads the Auth tables (ADR 0004). position orders the list and makes its cursor.
export const workflows = pgTable(
  "workflows",
  {
    id: text("id").primaryKey(),
    position: bigint("position", { mode: "number" }).generatedAlwaysAsIdentity().notNull(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    enabled: boolean("enabled").notNull(),
    enabledAt: timestamp("enabled_at", { withTimezone: true }),
    nodes: jsonb("nodes").$type<Node[]>().notNull(),
    links: jsonb("links").$type<Link[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("workflows_owner_position_idx").on(table.ownerId, table.position)],
);
