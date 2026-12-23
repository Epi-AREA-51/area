/**
 * Catalogue of node types, read from the server's discovery endpoint `GET /about.json` (#41): the
 * client keeps no list of its own, so a plugin added on the server shows up here with no change.
 *
 * `CatalogGate` (catalog-gate.tsx) loads it and calls `setCatalog` before rendering the builder or
 * the workflow list; the pure functions of model.ts then read it through `getNodeType`.
 */
import type { components } from "@/lib/api/schema";

export type About = components["schemas"]["About"];
type AboutNodeType = components["schemas"]["AboutNodeType"];

export type NodeKind = "trigger" | "reaction" | "condition";

export type ParamDef = {
  readonly name: string;
  /** The server requires every parameter a node type declares. */
  readonly required: boolean;
  /** Shown as *** by the server once saved: typed in a password field. */
  readonly secret: boolean;
  /** A fixed list of values, shown as a select instead of a text field. */
  readonly options?: readonly string[];
};

export type NodeTypeDef = {
  readonly type: string;
  readonly service: string;
  readonly kind: NodeKind;
  readonly params: readonly ParamDef[];
  /** Keys this node publishes, usable by the next nodes as {{name.key}}. */
  readonly publishes: readonly string[];
  /** True when the node uses its owner's connection to the service (Services page). */
  readonly credential: boolean;
  readonly descriptions: { readonly fr: string; readonly en: string };
};

export const CONDITION_OPERATORS = ["equals", "not_equals", "contains"] as const;

/** Every hour of the day, for a step that looks once a day. */
export const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);

export const FORECAST_DAYS = ["today", "tomorrow"] as const;

/**
 * Values the server accepts for some parameters. The plugin SDK only names a parameter, so
 * about.json cannot say them yet: this is the one thing still written here by hand.
 */
const PARAM_OPTIONS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  "logic.condition": { operator: CONDITION_OPERATORS },
  "weather.rain_tomorrow": { time: HOURS },
  "weather.get_forecast": { day: FORECAST_DAYS },
};

/** The node types of an about.json answer, triggers first, in the server's order. */
export function catalogFromAbout(about: About): NodeTypeDef[] {
  return about.server.services.flatMap((service) => [
    ...service.actions.map((entry) => toDef(service.name, "trigger", entry)),
    ...service.conditions.map((entry) => toDef(service.name, "condition", entry)),
    ...service.reactions.map((entry) => toDef(service.name, "reaction", entry)),
  ]);
}

function toDef(service: string, kind: NodeKind, entry: AboutNodeType): NodeTypeDef {
  const options = PARAM_OPTIONS[entry.name] ?? {};
  return {
    type: entry.name,
    service,
    kind,
    params: entry.params.map(({ name, secret }) => {
      const values = options[name];
      return values
        ? { name, required: true, secret, options: values }
        : { name, required: true, secret };
    }),
    publishes: entry.publishes,
    credential: entry.credential,
    descriptions: entry.descriptions,
  };
}

let current: readonly NodeTypeDef[] = [];
let byType = new Map<string, NodeTypeDef>();

/** Replaces the catalogue the builder reads; the same list again changes nothing. */
export function setCatalog(defs: readonly NodeTypeDef[]): void {
  if (defs === current) return;
  current = defs;
  byType = new Map(defs.map((def) => [def.type, def]));
}

export function getNodeType(type: string): NodeTypeDef | undefined {
  return byType.get(type);
}

export function nodeTypesOfKinds(kinds: readonly NodeKind[]): NodeTypeDef[] {
  return current.filter((def) => kinds.includes(def.kind));
}

/** The services of the catalogue, in the server's order. */
export function catalogServices(): string[] {
  return [...new Set(current.map((def) => def.service))];
}
