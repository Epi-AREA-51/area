import { z } from "zod";
import type { Connection } from "../../auth.ts";
import { SERVICE_IDS } from "../../services.ts";

export const ServiceConnection = z
  .object({
    service: z.enum(SERVICE_IDS),
    method: z.enum(["oauth", "webhook"]).meta({
      description: "oauth: POST /connections/{service}/authorize; webhook: PUT /connections/{service}",
    }),
    available: z.boolean().meta({ description: "False when the server has no OAuth client for this service" }),
    connected: z.boolean(),
    connectedAt: z.iso.datetime().optional(),
  })
  .meta({ id: "ServiceConnection" });
export type ServiceConnection = z.output<typeof ServiceConnection>;

export const ServiceConnectionList = z
  .object({ items: z.array(ServiceConnection) })
  .meta({ id: "ServiceConnectionList" });
export type ServiceConnectionList = z.output<typeof ServiceConnectionList>;

export const AuthorizationRequest = z
  .strictObject({
    returnTo: z.string().min(1).max(500).meta({
      description: "Path of the web client the provider sends the user back to",
      example: "/fr/services",
    }),
  })
  .meta({ id: "AuthorizationRequest" });
export type AuthorizationRequest = z.output<typeof AuthorizationRequest>;

export const AuthorizationUrl = z
  .object({ url: z.url().meta({ description: "Send the user to this URL of the provider" }) })
  .meta({ id: "AuthorizationUrl" });
export type AuthorizationUrl = z.output<typeof AuthorizationUrl>;

export const WebhookConnection = z
  .strictObject({
    webhookUrl: z.string().min(1).max(300).meta({ example: "https://discord.com/api/webhooks/123/abc" }),
  })
  .meta({ id: "WebhookConnection" });
export type WebhookConnection = z.output<typeof WebhookConnection>;

export function toConnectionView(connection: Connection): ServiceConnection {
  return {
    service: connection.service,
    method: connection.method,
    available: connection.available,
    connected: connection.connected,
    ...(connection.connectedAt && { connectedAt: connection.connectedAt.toISOString() }),
  };
}
