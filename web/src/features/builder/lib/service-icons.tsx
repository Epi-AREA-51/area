import {
  BlocksIcon,
  CalendarDaysIcon,
  CloudRainIcon,
  GitPullRequestIcon,
  MailIcon,
  MessageSquareIcon,
  SplitIcon,
  type LucideIcon,
} from "lucide-react";
import { createElement } from "react";

import type { NodeKind } from "./catalog";

/** Generic icons, not the services' logos (trademarks). */
export const SERVICE_ICONS = {
  github: GitPullRequestIcon,
  gmail: MailIcon,
  google_calendar: CalendarDaysIcon,
  discord: MessageSquareIcon,
  logic: SplitIcon,
  weather: CloudRainIcon,
} as const satisfies Record<string, LucideIcon>;

const ICONS: ReadonlyMap<string, LucideIcon> = new Map(Object.entries(SERVICE_ICONS));

/** The icon of a service, or a generic one for a service the server added since. Decorative. */
export function ServiceIcon({ service, className }: { service: string; className?: string }) {
  // createElement, not <Icon />: the icon is a module constant chosen by name, not a component
  // made during render, which the static-components lint rule cannot tell from a lookup.
  return createElement(ICONS.get(service) ?? BlocksIcon, { "aria-hidden": true, className });
}

/** Colour of each kind of step, from the --kind-* tokens of index.css. */
export const KIND_DOT: Record<NodeKind, string> = {
  trigger: "bg-kind-trigger",
  condition: "bg-kind-condition",
  reaction: "bg-kind-reaction",
};

export const KIND_BORDER: Record<NodeKind, string> = {
  trigger: "border-l-kind-trigger",
  condition: "border-l-kind-condition",
  reaction: "border-l-kind-reaction",
};
