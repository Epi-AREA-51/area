import type { CSSProperties } from "react";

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

/** How long the current takes from one part of a drawing to the next, and at most from end to end. */
const TURN = 60;
const LONGEST = 420;

/**
 * One step as a solid shape. The shape says the kind, the icon says the service: a round trigger, a
 * diamond condition, a square reaction, as in the AREA mark. `lit` is false for a paused workflow.
 * `turn` is its place in the drawing, wires included; it lights up `delay` ms after the switch.
 */
export function Puck({
  kind,
  service,
  size,
  lit = true,
  turn = 0,
  delay = 0,
  className,
}: ChainStep & {
  size: number;
  lit?: boolean;
  turn?: number;
  delay?: number;
  className?: string;
}) {
  const transitionDelay = `${lit ? delay : 0}ms`;
  return (
    <span
      aria-hidden="true"
      data-signal={turn}
      style={{ width: size, height: size }}
      className={cn("relative grid shrink-0 place-items-center", className)}
    >
      <span
        style={{ transitionDelay }}
        className={cn(
          "absolute transition-colors duration-200 motion-reduce:delay-0!",
          kind === "trigger" && "inset-0 rounded-full",
          kind === "condition" && "inset-[11%] rotate-45 rounded-[18%]",
          kind === "reaction" && "inset-0 rounded-[28%]",
          lit ? FILL[kind] : "bg-puck-off",
        )}
      />
      <span
        style={{ transitionDelay }}
        className={cn(
          "relative size-[42%] transition-colors duration-200 motion-reduce:delay-0!",
          lit ? "text-on-fun" : "text-puck-off-ink",
        )}
      >
        <ServiceIcon service={service} className="size-full stroke-[2.25]" />
      </span>
    </span>
  );
}

/**
 * A wire, in three layers: grey, the current that fills it from the left when the workflow is
 * turned on, and the signal, hidden until runSignal() sweeps it.
 */
function Wire({
  lit,
  turn,
  delay,
  fork = false,
  className,
  style,
}: {
  lit: boolean;
  turn: number;
  delay: number;
  fork?: boolean;
  className?: string;
  style: CSSProperties;
}) {
  const { width, height, ...shape } = style;
  const layer = cn("absolute inset-0", className);
  return (
    <span style={{ width, height }} className="relative shrink-0">
      <span style={shape} className={cn(layer, "text-puck-off")} />
      <span
        style={{ ...shape, transitionDelay: `${lit ? delay : 0}ms` }}
        className={cn(
          layer,
          "transition-[clip-path] duration-150 ease-out motion-reduce:transition-none",
          // Cut from the left when it goes off: the current drains towards the end.
          lit ? "[clip-path:inset(0)]" : "[clip-path:inset(0_100%_0_0)]",
        )}
      />
      <span
        data-signal={turn}
        data-wire={fork ? "fork" : ""}
        style={shape}
        className={cn(layer, "text-kind-trigger [clip-path:inset(0_100%_0_0)]")}
      />
    </span>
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
  const split = chain.branches.length > 1;

  // Steps have the even turns and wires the odd ones; the fork takes the place of a wire.
  const start = chain.steps.length * 2;
  const last = start + Math.max(0, ...chain.branches.map((branch) => branch.length * 2 - 2));
  const pace = Math.min(TURN, LONGEST / Math.max(1, last));
  const at = (turn: number) => ({ lit, turn, delay: Math.round(turn * pace) });
  const line = (of: number) => ({ width: of * 0.4, height: wireWidth(of) });

  return (
    <div aria-hidden="true" className={cn("flex items-center", className)}>
      {chain.steps.map((step, index) => (
        <span key={index} className="flex items-center">
          {index > 0 && <Wire {...at(index * 2 - 1)} className="bg-current" style={line(size)} />}
          <Puck {...step} {...at(index * 2)} size={size} />
        </span>
      ))}
      {chain.branches.length === 1 && (
        <Wire {...at(start - 1)} className="bg-current" style={line(size)} />
      )}
      {split && (
        <>
          <Wire {...at(start - 1.4)} className="bg-current" style={line(size * 0.55)} />
          <Wire
            {...at(start - 1)}
            fork
            className="border-solid border-current"
            style={{
              width: size * 0.42,
              height: small + gap + width,
              borderWidth: width,
              borderRightWidth: 0,
              borderTopLeftRadius: size * 0.3,
              borderBottomLeftRadius: size * 0.3,
            }}
          />
        </>
      )}
      <span className="flex flex-col" style={{ gap }}>
        {chain.branches.map((branch, row) => (
          <span key={row} className="flex items-center">
            {branch.map((step, index) => (
              <span key={index} className="flex items-center">
                {index > 0 && (
                  <Wire {...at(start + index * 2 - 1)} className="bg-current" style={line(small)} />
                )}
                <Puck {...step} {...at(start + index * 2)} size={split ? small : size} />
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
