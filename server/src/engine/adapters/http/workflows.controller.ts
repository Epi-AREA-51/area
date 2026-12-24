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
  Query,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser, SessionGuard } from "../../../auth/auth.guard.ts";
import { Contract, PageQuery, ValidationFailedException } from "../../../shared/contract/index.ts";
import type { Workflow } from "../../domain/workflow.ts";
import { NODE_EXECUTOR, WORKFLOW_REPOSITORY } from "../../engine.tokens.ts";
import { SaveWorkflow } from "../../inbound/save-workflow.ts";
import type { NodeExecutor } from "../../outbound/node-executor.ts";
import { InvalidCursorError } from "../../outbound/page.ts";
import type { WorkflowRepository } from "../../outbound/workflow-repository.ts";
import { toIssues } from "./issues.ts";
import { NewWorkflow, toView, WorkflowEnabled, WorkflowPage, WorkflowView } from "./workflow.schemas.ts";

// Each route acts for the signed-in user, on their own workflows only.
@Controller("workflows")
@UseGuards(SessionGuard)
export class WorkflowsController {
  private readonly saveWorkflow: SaveWorkflow;
  private readonly repository: WorkflowRepository;
  private readonly executor: NodeExecutor;

  constructor(
    @Inject(SaveWorkflow) saveWorkflow: SaveWorkflow,
    @Inject(WORKFLOW_REPOSITORY) repository: WorkflowRepository,
    @Inject(NODE_EXECUTOR) executor: NodeExecutor,
  ) {
    this.saveWorkflow = saveWorkflow;
    this.repository = repository;
    this.executor = executor;
  }

  @Post()
  @Contract({ summary: "Save a new workflow", status: 201, response: WorkflowView, errors: [400, 401] })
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

  @Patch(":id")
  @Contract({ summary: "Enable or disable a workflow", status: 200, response: WorkflowView, errors: [400, 401, 404] })
  async setEnabled(
    @CurrentUser() userId: string,
    @Param("id") id: string,
    @Body({ schema: WorkflowEnabled }) input: WorkflowEnabled,
  ): Promise<WorkflowView> {
    const workflow = await this.repository.setEnabled(userId, id, input.enabled);
    if (!workflow) {
      throw notFound(id);
    }
    return this.view(workflow);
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
