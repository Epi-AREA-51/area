import { LayoutDashboardIcon, MenuIcon, PlugIcon, WorkflowIcon } from "lucide-react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboardIcon },
  { href: "/workflows", key: "workflows", icon: WorkflowIcon },
  { href: "/services", key: "services", icon: PlugIcon },
] as const;

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/** Main navigation of the signed-in area, in the sidebar. */
export function AppNav() {
  const t = useTranslations("nav");
  const isActive = useActive();

  return (
    <nav aria-label={t("label")}>
      <ul className="flex flex-col gap-0.5">
        {LINKS.map(({ href, key, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
                  active && "bg-sidebar-accent text-sidebar-accent-foreground",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {t(key)}
                {active && (
                  <span
                    aria-hidden="true"
                    className="ml-auto size-1.5 rounded-full bg-sidebar-primary"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The same links on small screens, in a menu. */
export function MobileNav() {
  const t = useTranslations("nav");
  const isActive = useActive();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={t("menu")}>
          <MenuIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {LINKS.map(({ href, key, icon: Icon }) => (
          <DropdownMenuItem key={href} asChild>
            <Link href={href} aria-current={isActive(href) ? "page" : undefined}>
              <Icon aria-hidden="true" />
              {t(key)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
