import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import type { components } from "@/lib/api/schema";

type Workflow = components["schemas"]["Workflow"];
type WorkflowPage = components["schemas"]["WorkflowPage"];

/** The list of the user's workflows. A single workflow is under ["workflows", id]. */
export const WORKFLOW_LIST_KEY = ["workflows", "list"] as const;

const PAGE_SIZE = 20;

/** GET /workflows, a page at a time: the server gives the cursor of the next page. */
export function useWorkflowList() {
  return useInfiniteQuery({
    queryKey: WORKFLOW_LIST_KEY,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: WorkflowPage) => last.nextCursor ?? undefined,
    queryFn: async ({ pageParam }) => {
      const { data, error, response } = await apiClient.GET("/workflows", {
        params: { query: { limit: PAGE_SIZE, ...(pageParam && { cursor: pageParam }) } },
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
  });
}

type ListData = InfiniteData<WorkflowPage, string | undefined>;

/** Applies a change to the cached list, page by page. */
function updateList(
  data: ListData | undefined,
  change: (items: Workflow[]) => Workflow[],
): ListData | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((page) => ({ ...page, items: change(page.items) })) };
}

/**
 * PATCH /workflows/{id}: turns a workflow on or off. The switch moves at once and goes back if the
 * server refuses.
 */
export function useSetWorkflowEnabled() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const { data, error, response } = await apiClient.PATCH("/workflows/{id}", {
        params: { path: { id } },
        body: { enabled },
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
    onMutate: async ({ id, enabled }) => {
      await queryClient.cancelQueries({ queryKey: WORKFLOW_LIST_KEY });
      const previous = queryClient.getQueryData<ListData>(WORKFLOW_LIST_KEY);
      queryClient.setQueryData<ListData>(WORKFLOW_LIST_KEY, (data) =>
        updateList(data, (items) =>
          items.map((item) => (item.id === id ? { ...item, enabled } : item)),
        ),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(WORKFLOW_LIST_KEY, context?.previous);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["workflows", saved.id], saved);
      queryClient.setQueryData<ListData>(WORKFLOW_LIST_KEY, (data) =>
        updateList(data, (items) => items.map((item) => (item.id === saved.id ? saved : item))),
      );
    },
  });
}

/** DELETE /workflows/{id}. A workflow the server no longer has is gone all the same. */
export function useDeleteWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error, response } = await apiClient.DELETE("/workflows/{id}", {
        params: { path: { id } },
      });
      if (!response.ok && response.status !== 404) throw new ApiError(response.status, error);
      return id;
    },
    onSuccess: (id) => {
      queryClient.removeQueries({ queryKey: ["workflows", id], exact: true });
      queryClient.setQueryData<ListData>(WORKFLOW_LIST_KEY, (data) =>
        updateList(data, (items) => items.filter((item) => item.id !== id)),
      );
    },
  });
}
