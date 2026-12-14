import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

import type { Workflow } from "./model";

type ErrorResponse = components["schemas"]["ErrorResponse"];
export type SavedWorkflow = components["schemas"]["Workflow"];
export type ServerIssue = components["schemas"]["Issue"];

/** An error answer of the server, with its status and its body (ErrorResponse in the contract). */
export class ApiError extends Error {
  readonly status: number;
  readonly body: ErrorResponse | undefined;

  constructor(status: number, body: ErrorResponse | undefined) {
    super(body?.message ?? `HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

/** The server gives workflow ids as UUIDs: anything else is not worth asking for. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isWorkflowId(id: string): boolean {
  return UUID.test(id);
}

/** GET /workflows/{id} */
export function useWorkflow(id: string) {
  return useQuery({
    queryKey: ["workflows", id],
    enabled: isWorkflowId(id),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 1,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/workflows/{id}", {
        params: { path: { id } },
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
  });
}

/** POST /workflows: saves a new workflow, disabled until the user enables it. */
export function useCreateWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (workflow: Workflow) => {
      const { data, error, response } = await apiClient.POST("/workflows", {
        body: { ...workflow, enabled: false },
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["workflows", saved.id], saved);
      void queryClient.invalidateQueries({ queryKey: ["workflows"], exact: true });
    },
  });
}

/**
 * The node an issue of the server points to. Its path is "nodes[2].params.content" or
 * "links[1].from": both are read in the workflow that was sent.
 */
export function issueNode(issue: ServerIssue, sent: Workflow): string | undefined {
  const match = /^(nodes|links)\[(\d+)\]/.exec(issue.path);
  if (!match) return undefined;
  const index = Number(match[2]);
  return match[1] === "nodes" ? sent.nodes[index]?.name : sent.links[index]?.from;
}

/** The parameter an issue of the server points to, when its path is "nodes[2].params.content". */
export function issueParam(issue: ServerIssue): string | undefined {
  return /^nodes\[\d+\]\.params\.(.+)$/.exec(issue.path)?.[1];
}
