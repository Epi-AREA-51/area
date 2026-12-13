import { cn } from "@/lib/utils";

/** The AREA mark: a trigger (circle) linked to a reaction (square). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="24" height="24" rx="6" className="fill-current" />
      <circle cx="7.5" cy="12" r="2.75" className="fill-background" />
      <path
        d="M10.5 12h3.5"
        strokeWidth="1.75"
        strokeLinecap="round"
        className="stroke-background"
      />
      <rect x="14" y="9" width="6" height="6" rx="1.5" className="fill-background" />
    </svg>
  );
}

export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn("flex items-center gap-2 text-lg font-semibold tracking-tight", className)}>
      <LogoMark className={markClassName} />
      AREA
    </span>
  );
}
