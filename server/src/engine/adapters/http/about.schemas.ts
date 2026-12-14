// The discovery payload, about.json (#41): the services, actions and reactions this server knows,
// read from the plugins' registry, so there is no second catalogue to keep in step.
import { z } from "zod";
import type { NodeTypeInfo } from "../../outbound/node-type-catalog.ts";

export const AboutNodeType = z
  .object({
    name: z.string().meta({ description: "The node type's key, as saved in workflows", example: "discord.send_message" }),
    description: z.string().meta({ description: "In English", example: "Sends a message to a Discord channel" }),
    descriptions: z.object({ fr: z.string(), en: z.string() }),
    params: z
      .array(
        z.object({
          name: z.string().meta({ example: "content" }),
          secret: z.boolean().meta({ description: "Shown as *** in every answer of the server" }),
        }),
      )
      .meta({ description: "Every parameter a node of this type must give, in this order" }),
    publishes: z
      .array(z.string())
      .meta({ description: "Keys later nodes can use as {{ node.key }}", example: ["message_id"] }),
    credential: z
      .boolean()
      .meta({ description: "True when the node uses its owner's connection to the service (GET /connections)" }),
  })
  .meta({ id: "AboutNodeType" });
export type AboutNodeType = z.output<typeof AboutNodeType>;

export const AboutService = z
  .object({
    name: z.string().meta({ example: "discord" }),
    actions: z.array(AboutNodeType).meta({ description: "Triggers: what starts a workflow" }),
    reactions: z.array(AboutNodeType).meta({ description: "What a workflow does" }),
    conditions: z.array(AboutNodeType).meta({ description: "Checks that choose the true or the false branch" }),
  })
  .meta({ id: "AboutService" });
export type AboutService = z.output<typeof AboutService>;

export const About = z
  .object({
    client: z.object({ host: z.string().meta({ description: "The caller's address, as the server sees it" }) }),
    server: z.object({
      current_time: z.int().meta({ description: "Unix time, in seconds" }),
      services: z.array(AboutService),
    }),
  })
  .meta({ id: "About" });
export type About = z.output<typeof About>;

export function toAbout(host: string, now: Date, nodeTypes: readonly NodeTypeInfo[]): About {
  const services = new Map<string, AboutService>();
  for (const nodeType of nodeTypes) {
    const service = services.get(nodeType.service) ?? {
      name: nodeType.service,
      actions: [],
      reactions: [],
      conditions: [],
    };
    const entry: AboutNodeType = {
      name: nodeType.key,
      description: nodeType.description.en,
      descriptions: { ...nodeType.description },
      params: nodeType.params.map((param) => ({ ...param })),
      publishes: [...nodeType.publishes],
      credential: nodeType.credential,
    };
    if (nodeType.kind === "trigger") service.actions.push(entry);
    else if (nodeType.kind === "condition") service.conditions.push(entry);
    else service.reactions.push(entry);
    services.set(nodeType.service, service);
  }
  return {
    client: { host },
    server: {
      current_time: Math.floor(now.getTime() / 1000),
      services: [...services.values()].toSorted((a, b) => (a.name < b.name ? -1 : 1)),
    },
  };
}
