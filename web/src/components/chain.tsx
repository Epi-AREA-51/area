import { getNodeType, type NodeKind } from "@/features/builder/lib/catalog";
import { ServiceIcon } from "@/features/builder/lib/service-icons";
import type { components } from "@/lib/api/schema";
import { cn } from "@/lib/utils";

type Workflow = Pick<components["schemas"]["Workflow"], "nodes" | "links">;

export type ChainStep = { kind: NodeKind; service: string };
/** The steps in order, and what follows the condition: one line per branch. */
export type Chain = { steps: ChainStep[]; branches: ChainStep[][] };

const FILL: Record<NodeKind, string> = {
  trigger: "bg-kind-trigger",
  condition: "bg-kind-condition",
  reaction: "bg-kind-reaction",
};

/**
 * One step as a solid shape. The shape says the kind, the icon says the service: a round trigger, a
 * diamond condition, a square reaction, as in the AREA mark. `lit` is false for a paused workflow.
 */
export function Puck({
  kind,
  service,
  size,
  lit = true,
  className,
}: ChainStep & { size: number; lit?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn("relative grid shrink-0 place-items-center", className)}
    >
      <span
        className={cn(
          "absolute transition-colors duration-200 motion-reduce:transition-none",
          kind === "trigger" && "inset-0 rounded-full",
          kind === "condition" && "inset-[11%] rotate-45 rounded-[18%]",
          kind === "reaction" && "inset-0 rounded-[28%]",
          lit ? FILL[kind] : "bg-puck-off",
        )}
      />
      <ServiceIcon
        service={service}
        className={cn(
          "relative size-[42%] stroke-[2.25]",
          lit ? "text-on-fun" : "text-puck-off-ink",
        )}
      />
    </span>
  );
}

function Wire({ size, lit }: { size: number; lit: boolean }) {
  return (
    <span
      style={{ width: size * 0.4, height: wireWidth(size) }}
      className={cn("shrink-0", lit ? "bg-current" : "bg-puck-off")}
    />
  );
}

function wireWidth(size: number) {
  return Math.max(4, Math.round(size * 0.1));
}

/** The workflow drawn as its own wiring. Decorative: the text next to it says the same thing. */
export function ChainView({
  chain,
  size = 56,
  lit = true,
  className,
}: {
  chain: Chain;
  size?: number;
  lit?: boolean;
  className?: string;
}) {
  const small = Math.round(size * 0.82);
  const gap = Math.round(size * 0.22);
  const width = wireWidth(size);
  return (
    <div aria-hidden="true" className={cn("flex items-center", className)}>
      {chain.steps.map((step, index) => (
        <span key={index} className="flex items-center">
          {index > 0 && <Wire size={size} lit={lit} />}
          <Puck {...step} size={size} lit={lit} />
        </span>
      ))}
      {chain.branches.length === 1 && <Wire size={size} lit={lit} />}
      {chain.branches.length > 1 && (
        <>
          <Wire size={size * 0.55} lit={lit} />
          <span
            style={{
              width: size * 0.42,
              height: small + gap + width,
              borderWidth: width,
              borderRightWidth: 0,
              borderTopLeftRadius: size * 0.3,
              borderBottomLeftRadius: size * 0.3,
            }}
            className={cn("shrink-0 border-solid", lit ? "border-current" : "border-puck-off")}
          />
        </>
      )}
      <span className="flex flex-col" style={{ gap }}>
        {chain.branches.map((branch, line) => (
          <span key={line} className="flex items-center">
            {branch.map((step, index) => (
              <span key={index} className="flex items-center">
                {index > 0 && <Wire size={small} lit={lit} />}
                <Puck {...step} size={chain.branches.length > 1 ? small : size} lit={lit} />
              </span>
            ))}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Follows the links of a saved workflow from its trigger. */
export function chainOf({ nodes, links }: Workflow): Chain {
  const toStep = (name: string): ChainStep | null => {
    const node = nodes.find((other) => other.name === name);
    if (!node) return null;
    const def = getNodeType(node.type);
    return {
      kind: def?.kind ?? "reaction",
      service: def?.service ?? node.type.split(".")[0] ?? "",
    };
  };
  const walk = (start: string, seen: Set<string>): { steps: ChainStep[]; end: string | null } => {
    const steps: ChainStep[] = [];
    let name: string | undefined = start;
    while (name && !seen.has(name)) {
      seen.add(name);
      const step = toStep(name);
      if (!step) break;
      steps.push(step);
      if (step.kind === "condition") return { steps, end: name };
      name = links.find((link) => link.from === name)?.to;
    }
    return { steps, end: null };
  };

  const targets = new Set(links.map((link) => link.to));
  const root = nodes.find((node) => !targets.has(node.name));
  if (!root) return { steps: [], branches: [] };
  const seen = new Set<string>();
  const { steps, end } = walk(root.name, seen);
  const branches = links
    .filter((link) => link.from === end)
    .toSorted((a, b) => (a.branch === b.branch ? 0 : a.branch === "true" ? -1 : 1))
    .map((link) => walk(link.to, seen).steps);
  return { steps, branches };
}

export const EXAMPLE_CHAIN: Chain = {
  steps: [
    { kind: "trigger", service: "github" },
    { kind: "condition", service: "logic" },
  ],
  branches: [[{ kind: "reaction", service: "gmail" }], [{ kind: "reaction", service: "discord" }]],
};
