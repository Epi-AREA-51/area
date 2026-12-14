import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import type { components } from "@/lib/api/schema";

export type ServiceConnection = components["schemas"]["ServiceConnection"];
export type ServiceId = ServiceConnection["service"];

export const CONNECTIONS_KEY = ["connections"] as const;

/** GET /connections: every service the server knows, and whether the user connected it. */
export function useConnections() {
  return useQuery({
    queryKey: CONNECTIONS_KEY,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/connections");
      if (!data) throw new ApiError(response.status, error);
      return data.items;
    },
  });
}

/**
 * POST /connections/{service}/authorize, then leaves for the provider. It sends the user back to
 * returnTo, a path of this site.
 */
export function useAuthorize() {
  return useMutation({
    mutationFn: async ({ service, returnTo }: { service: ServiceId; returnTo: string }) => {
      const { data, error, response } = await apiClient.POST("/connections/{service}/authorize", {
        params: { path: { service } },
        body: { returnTo },
      });
      if (!data) throw new ApiError(response.status, error);
      window.location.assign(data.url);
      return data.url;
    },
  });
}

function replaceConnection(list: ServiceConnection[] | undefined, next: ServiceConnection) {
  return list?.map((item) => (item.service === next.service ? next : item));
}

/** PUT /connections/{service}: a service connected with a webhook URL (Discord). */
export function useSaveWebhook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ service, webhookUrl }: { service: ServiceId; webhookUrl: string }) => {
      const { data, error, response } = await apiClient.PUT("/connections/{service}", {
        params: { path: { service } },
        body: { webhookUrl },
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<ServiceConnection[]>(CONNECTIONS_KEY, (list) =>
        replaceConnection(list, saved),
      );
    },
  });
}

/** DELETE /connections/{service}. A service already disconnected is disconnected all the same. */
export function useDisconnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (service: ServiceId) => {
      const { error, response } = await apiClient.DELETE("/connections/{service}", {
        params: { path: { service } },
      });
      if (!response.ok && response.status !== 404) throw new ApiError(response.status, error);
      return service;
    },
    onSuccess: (service) => {
      queryClient.setQueryData<ServiceConnection[]>(CONNECTIONS_KEY, (list) =>
        list?.map((item) =>
          item.service === service
            ? { service, method: item.method, available: item.available, connected: false }
            : item,
        ),
      );
    },
  });
}
