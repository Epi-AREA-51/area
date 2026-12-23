import { HouseIcon, PlugIcon, WorkflowIcon } from "lucide-react";
import { useTranslations } from "use-intl";

import { ActivePill } from "@/components/active-pill";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", key: "home", icon: HouseIcon },
  { href: "/workflows", key: "workflows", icon: WorkflowIcon },
  { href: "/services", key: "services", icon: PlugIcon },
] as const;

/**
 * Main navigation of the signed-in area: a pill in the header, or a bar at the thumb on a phone.
 * Only one of the two is rendered visible, so assistive tech meets the links once.
 */
export function AppNav({ placement }: { placement: "header" | "bottom" }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const bottom = placement === "bottom";

  const current = LINKS.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  const row = cn("flex", bottom ? "justify-between gap-2" : "gap-1");
  const item = cn(
    "flex items-center justify-center rounded-full font-medium",
    bottom ? "h-14 flex-col gap-0.5 text-sm" : "h-11 gap-2 px-5 text-base",
  );

  return (
    <nav
      aria-label={t("label")}
      className={cn(
        bottom
          ? "fixed inset-x-0 bottom-0 z-20 border-t bg-background px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
          : "hidden md:block",
      )}
    >
      <div className="relative">
        <ul className={row}>
          {LINKS.map(({ href, key, icon: Icon }) => (
            <li key={href} className={cn(bottom && "flex-1")}>
              <Link
                href={href}
                aria-current={current?.href === href ? "page" : undefined}
                className={cn(
                  item,
                  "text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
                )}
              >
                <Icon aria-hidden="true" className="size-5" />
                {t(key)}
              </Link>
            </li>
          ))}
        </ul>
        <ActivePill active={current?.key ?? ""} className={cn(row, "bg-fun-pink text-on-fun")}>
          {LINKS.map(({ href, key, icon: Icon }) => (
            <span
              key={href}
              data-active={current?.href === href ? "" : undefined}
              className={cn(item, bottom && "flex-1")}
            >
              <Icon className="size-5" />
              {t(key)}
            </span>
          ))}
        </ActivePill>
      </div>
    </nav>
  );
}
