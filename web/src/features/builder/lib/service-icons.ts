import {
  GitPullRequestIcon,
  MailIcon,
  MessageSquareIcon,
  SplitIcon,
  type LucideIcon,
} from "lucide-react";

import type { NodeKind, ServiceId } from "./catalog";

/** Generic icons, not the services' logos (trademarks). */
export const SERVICE_ICONS: Record<ServiceId, LucideIcon> = {
  github: GitPullRequestIcon,
  gmail: MailIcon,
  discord: MessageSquareIcon,
  logic: SplitIcon,
};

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
