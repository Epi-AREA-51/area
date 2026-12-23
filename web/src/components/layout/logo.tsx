import { cn } from "@/lib/utils";

/** The AREA mark: a trigger (circle) wired to a reaction (square). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 20" aria-hidden="true" className={cn("h-6 w-auto shrink-0", className)}>
      <rect x="14" y="8" width="16" height="4" className="fill-current" />
      <circle cx="10" cy="10" r="10" className="fill-kind-trigger" />
      <rect x="24" width="20" height="20" rx="5.6" className="fill-kind-reaction" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 type-h3 text-foreground", className)}>
      <LogoMark />
      AREA
    </span>
  );
}
