import { randomUUID } from "node:crypto";
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser, SessionGuard } from "../../../auth/auth.guard.ts";
import { Contract, PageQuery, ValidationFailedException } from "../../../shared/contract/index.ts";
import type { Workflow } from "../../domain/workflow.ts";
import { NODE_EXECUTOR, WORKFLOW_REPOSITORY } from "../../engine.tokens.ts";
import { EnableWorkflow } from "../../inbound/enable-workflow.ts";
import { SaveWorkflow } from "../../inbound/save-workflow.ts";
import type { NodeExecutor } from "../../outbound/node-executor.ts";
import { InvalidCursorError } from "../../outbound/page.ts";
import type { WorkflowRepository } from "../../outbound/workflow-repository.ts";
import { toIssues } from "./issues.ts";
import {
  NewWorkflow,
  toView,
  WorkflowDefinition,
  WorkflowEnabled,
  WorkflowPage,
  WorkflowView,
} from "./workflow.schemas.ts";

const SERVICES_RULE =
  "A workflow is turned on only when its owner has connected every service its steps use: otherwise the answer is 400, " +
  "with one SERVICE_NOT_CONNECTED issue per service to connect. Its path is the first node that uses the service, " +
  "and its message names the service.";

const SAVE_DESCRIPTION = `A workflow saved with enabled: true follows the rule of PATCH /workflows/{id}. ${SERVICES_RULE}`;

const ENABLE_DESCRIPTION = `${SERVICES_RULE} Turning a workflow off is always accepted.`;

const REPLACE_DESCRIPTION =
  "Replaces the name, nodes and links of a workflow, with the same checks as POST /workflows. The workflow stays on or off: " +
  "PATCH /workflows/{id} changes that, and a body with enabled is refused. An enabled workflow stays enabled only if its " +
  `new steps keep the rule of PATCH /workflows/{id}: ${SERVICES_RULE} While the trigger keeps its type and parameters, ` +
  "the workflow keeps looking for events from when it was turned on; a new trigger looks for events from the edit on.";

// Each route acts for the signed-in user, on their own workflows only.
@Controller("workflows")
@UseGuards(SessionGuard)
export class WorkflowsController {
  private readonly saveWorkflow: SaveWorkflow;
  private readonly enableWorkflow: EnableWorkflow;
  private readonly repository: WorkflowRepository;
  private readonly executor: NodeExecutor;

  constructor(
    @Inject(SaveWorkflow) saveWorkflow: SaveWorkflow,
    @Inject(EnableWorkflow) enableWorkflow: EnableWorkflow,
    @Inject(WORKFLOW_REPOSITORY) repository: WorkflowRepository,
    @Inject(NODE_EXECUTOR) executor: NodeExecutor,
  ) {
    this.saveWorkflow = saveWorkflow;
    this.enableWorkflow = enableWorkflow;
    this.repository = repository;
    this.executor = executor;
  }

  @Post()
  @Contract({
    summary: "Save a new workflow",
    description: SAVE_DESCRIPTION,
    status: 201,
    response: WorkflowView,
    errors: [400, 401],
  })
  async create(
    @CurrentUser() userId: string,
    @Body({ schema: NewWorkflow }) input: NewWorkflow,
  ): Promise<WorkflowView> {
    const id = randomUUID();
    const result = await this.saveWorkflow.execute({ ...input, id, ownerId: userId });
    if (!result.ok) {
      throw new ValidationFailedException(toIssues(result.errors, input));
    }
    return this.view(await this.found(userId, id));
  }

  @Get()
  @Contract({ summary: "List workflows", status: 200, response: WorkflowPage, errors: [400, 401] })
  async list(@CurrentUser() userId: string, @Query({ schema: PageQuery }) query: PageQuery): Promise<WorkflowPage> {
    try {
      const page = await this.repository.list(userId, query);
      return { items: page.items.map((workflow) => this.view(workflow)), nextCursor: page.nextCursor };
    } catch (error) {
      if (error instanceof InvalidCursorError) {
        throw new ValidationFailedException([
          { path: "cursor", code: "INVALID_CURSOR", message: "This cursor was not returned by the server" },
        ]);
      }
      throw error;
    }
  }

  @Get(":id")
  @Contract({ summary: "Get a workflow", status: 200, response: WorkflowView, errors: [401, 404] })
  async get(@CurrentUser() userId: string, @Param("id") id: string): Promise<WorkflowView> {
    return this.view(await this.found(userId, id));
  }

  @Put(":id")
  @Contract({
    summary: "Edit a workflow",
    description: REPLACE_DESCRIPTION,
    status: 200,
    response: WorkflowView,
    errors: [400, 401, 404],
  })
  async replace(
    @CurrentUser() userId: string,
    @Param("id") id: string,
    @Body({ schema: WorkflowDefinition }) input: WorkflowDefinition,
  ): Promise<WorkflowView> {
    const result = await this.saveWorkflow.replace(userId, id, input);
    if (result.ok) {
      return this.view(result.workflow);
    }
    if (result.reason === "NOT_FOUND") {
      throw notFound(id);
    }
    throw new ValidationFailedException(toIssues(result.errors, input));
  }

  @Patch(":id")
  @Contract({
    summary: "Enable or disable a workflow",
    description: ENABLE_DESCRIPTION,
    status: 200,
    response: WorkflowView,
    errors: [400, 401, 404],
  })
  async setEnabled(
    @CurrentUser() userId: string,
    @Param("id") id: string,
    @Body({ schema: WorkflowEnabled }) input: WorkflowEnabled,
  ): Promise<WorkflowView> {
    const result = await this.enableWorkflow.execute(userId, id, input.enabled);
    if (result.ok) {
      return this.view(result.workflow);
    }
    if (result.reason === "NOT_FOUND") {
      throw notFound(id);
    }
    throw new ValidationFailedException(toIssues(result.errors, result.workflow));
  }

  @Delete(":id")
  @Contract({ summary: "Delete a workflow", status: 204, errors: [401, 404] })
  async delete(@CurrentUser() userId: string, @Param("id") id: string): Promise<void> {
    if (!(await this.repository.delete(userId, id))) {
      throw notFound(id);
    }
  }

  private view(workflow: Workflow): WorkflowView {
    return toView(workflow, (type, params) => this.executor.maskSecrets(type, params));
  }

  private async found(userId: string, id: string) {
    const workflow = await this.repository.get(userId, id);
    if (!workflow) {
      throw notFound(id);
    }
    return workflow;
  }
}

function notFound(id: string): NotFoundException {
  return new NotFoundException(`No workflow with id ${id}`);
}
