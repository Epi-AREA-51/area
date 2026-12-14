// PostgreSQL adapter of the WorkflowRepository port: one row per workflow, nodes and links in JSON.
import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Workflow } from "../../domain/workflow.ts";
import type { WorkflowListQuery, WorkflowPage, WorkflowRepository } from "../../outbound/workflow-repository.ts";
import { decodeCursor, encodeCursor } from "../position-cursor.ts";
import { workflows } from "./schema.ts";

type Row = typeof workflows.$inferSelect;

export class PostgresWorkflowRepository implements WorkflowRepository {
  readonly #db: NodePgDatabase;

  constructor(db: NodePgDatabase) {
    this.#db = db;
  }

  async save(workflow: Workflow): Promise<void> {
    if (workflow.ownerId === undefined) {
      throw new Error(`Workflow ${workflow.id} has no owner`);
    }
    const values = {
      name: workflow.name,
      enabled: workflow.enabled,
      enabledAt: workflow.enabledAt ?? null,
      nodes: [...workflow.nodes],
      links: [...workflow.links],
      updatedAt: workflow.updatedAt,
    };
    await this.#db
      .insert(workflows)
      .values({ ...values, id: workflow.id, ownerId: workflow.ownerId, createdAt: workflow.createdAt })
      .onConflictDoUpdate({ target: workflows.id, set: values, where: eq(workflows.ownerId, workflow.ownerId) });
  }

  async get(ownerId: string, id: string): Promise<Workflow | undefined> {
    const [row] = await this.#db.select().from(workflows).where(owned(ownerId, id));
    return row && toWorkflow(row);
  }

  async list(ownerId: string, query: WorkflowListQuery): Promise<WorkflowPage> {
    const after = query.cursor === undefined ? 0 : decodeCursor(query.cursor);
    const rows = await this.#db
      .select()
      .from(workflows)
      .where(and(eq(workflows.ownerId, ownerId), gt(workflows.position, after)))
      .orderBy(asc(workflows.position))
      .limit(query.limit + 1);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: page.map(toWorkflow),
      nextCursor: rows.length > page.length && last ? encodeCursor(last.position) : null,
    };
  }

  async setEnabled(ownerId: string, id: string, enabled: boolean): Promise<Workflow | undefined> {
    const at = new Date();
    const [row] = await this.#db
      .update(workflows)
      .set({ enabled, enabledAt: enabled ? sql`coalesce(${workflows.enabledAt}, ${at})` : null, updatedAt: at })
      .where(owned(ownerId, id))
      .returning();
    return row && toWorkflow(row);
  }

  async delete(ownerId: string, id: string): Promise<boolean> {
    const deleted = await this.#db.delete(workflows).where(owned(ownerId, id)).returning({ id: workflows.id });
    return deleted.length === 1;
  }

  async listEnabled(): Promise<readonly Workflow[]> {
    const rows = await this.#db.select().from(workflows).where(eq(workflows.enabled, true)).orderBy(asc(workflows.position));
    return rows.map(toWorkflow);
  }
}

function owned(ownerId: string, id: string) {
  return and(eq(workflows.id, id), eq(workflows.ownerId, ownerId));
}

function toWorkflow(row: Row): Workflow {
  return new Workflow({
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    enabled: row.enabled,
    ...(row.enabledAt === null ? {} : { enabledAt: row.enabledAt }),
    nodes: row.nodes,
    links: row.links,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}
