import { LogoMark } from "@/components/layout/logo";
import { ServiceIcon } from "@/features/builder/lib/service-icons";
import { cn } from "@/lib/utils";

/** The colour of each service, as on the Figma badges (Gmail in orange instead of the old yellow). */
const SERVICE_FILL: Record<string, string> = {
  github: "bg-fun-blue",
  gmail: "bg-fun-orange",
  google_calendar: "bg-fun-green",
  discord: "bg-fun-pink",
};

/**
 * AREA wired to a service: a whole wire when connected, one pulled apart when not. Decorative.
 * The current crosses the gap when the service is connected, or on arrival if it was `justConnected`
 * on the provider's site.
 */
export function Plug({
  service,
  state,
  size = 96,
  justConnected = false,
  className,
}: {
  service: string;
  state: "on" | "off" | "unavailable";
  size?: number;
  justConnected?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn("flex items-center", className)}>
      <span
        style={{ width: size, height: size }}
        className="grid shrink-0 place-items-center rounded-[28%] bg-background text-foreground"
      >
        <LogoMark className="h-[24%]" />
      </span>
      <span className="relative flex h-2.5 flex-1">
        <span className="flex-1 rounded-r-full bg-puck-off" />
        <span className="w-10 shrink-0" />
        <span className="flex-1 rounded-l-full bg-puck-off" />
        <span
          className={cn(
            "absolute inset-0 bg-current transition-[clip-path] ease-in-out motion-reduce:transition-none",
            state === "on"
              ? "delay-150 duration-500 [clip-path:inset(0)]"
              : "duration-200 [clip-path:inset(0_100%_0_0)]",
            justConnected && "delay-300 starting:[clip-path:inset(0_100%_0_0)]",
          )}
        />
      </span>
      <span
        style={{ width: size, height: size }}
        className={cn(
          "grid shrink-0 place-items-center rounded-full",
          state === "unavailable"
            ? "bg-puck-off text-puck-off-ink"
            : cn("text-on-fun", SERVICE_FILL[service] ?? "bg-fun-green"),
        )}
      >
        <ServiceIcon service={service} className="size-[42%] stroke-[2.25]" />
      </span>
    </div>
  );
}
