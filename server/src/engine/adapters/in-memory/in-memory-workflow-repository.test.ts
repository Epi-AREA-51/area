// The in-memory adapter against the WorkflowRepository contract.
import { workflowRepositoryContract } from "../../outbound/workflow-repository.contract.ts";
import { InMemoryWorkflowRepository } from "./in-memory-workflow-repository.ts";

workflowRepositoryContract("InMemoryWorkflowRepository", () => new InMemoryWorkflowRepository());
