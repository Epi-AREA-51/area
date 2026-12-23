import { LogoMark } from "@/components/layout/logo";
import { ServiceIcon } from "@/features/builder/lib/service-icons";
import { cn } from "@/lib/utils";

/** The colour of each service, as on the Figma badges (Gmail in orange instead of the old yellow). */
const SERVICE_FILL: Record<string, string> = {
  github: "bg-fun-blue",
  gmail: "bg-fun-orange",
  discord: "bg-fun-pink",
};

/** AREA wired to a service: a whole wire when connected, one pulled apart when not. Decorative. */
export function Plug({
  service,
  state,
  size = 96,
  className,
}: {
  service: string;
  state: "on" | "off" | "unavailable";
  size?: number;
  className?: string;
}) {
  const wire = cn("h-2.5 flex-1", state === "on" ? "bg-current" : "bg-puck-off");
  return (
    <div aria-hidden="true" className={cn("flex items-center", className)}>
      <span
        style={{ width: size, height: size }}
        className="grid shrink-0 place-items-center rounded-[28%] bg-background text-foreground"
      >
        <LogoMark className="h-[24%]" />
      </span>
      {state === "on" ? (
        <span className={wire} />
      ) : (
        <>
          <span className={cn(wire, "rounded-r-full")} />
          <span className="w-10 shrink-0" />
          <span className={cn(wire, "rounded-l-full")} />
        </>
      )}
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
