import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { useLocale, useTranslations } from "use-intl";

import { AppShell } from "@/components/layout/app-shell";
import { PageShell } from "@/components/layout/page-shell";
import { Puck } from "@/components/chain";
import { useSession } from "@/features/auth/lib/session";
import { safeNextPath } from "@/features/auth/schemas";
import { localizePath, stripLocale } from "@/i18n/routing";

/** Pages of the signed-in area, with the sidebar. Without a session, they send to the login page. */
export function AppLayout() {
  const t = useTranslations("auth");
  const session = useSession();
  const location = useLocation();
  const locale = useLocale();

  if (session.isPending) {
    return (
      <output className="flex flex-1 animate-late items-center justify-center text-sm text-muted-foreground">
        {t("checking")}
      </output>
    );
  }
  if (!session.data) {
    const next = stripLocale(location.pathname) + location.search;
    return (
      <Navigate replace to={`${localizePath("/login", locale)}?next=${encodeURIComponent(next)}`} />
    );
  }
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

/** Sign-in and sign-up: the form, and on large screens an ink panel with a workflow at full scale. */
export function AuthLayout() {
  const t = useTranslations("auth.aside");
  const session = useSession();
  const locale = useLocale();
  const [searchParams] = useSearchParams();

  // Signed in, by the form or earlier: go where the user was going.
  if (session.data) {
    return <Navigate replace to={localizePath(safeNextPath(searchParams.get("next")), locale)} />;
  }

  return (
    <PageShell>
      <div className="mx-auto grid w-full max-w-[1360px] flex-1 gap-8 px-4 pb-8 sm:px-8 lg:grid-cols-[1fr_1.15fr]">
        <div className="flex justify-center py-8 lg:items-center">
          <div className="w-full max-w-md">
            <Outlet />
          </div>
        </div>
        <aside
          aria-label={t("label")}
          className="relative hidden min-h-[44rem] flex-col justify-end overflow-hidden rounded-xl bg-panel p-10 text-panel-foreground lg:flex"
        >
          <div aria-hidden="true" className="absolute top-14 -left-24 flex items-center">
            <Puck kind="trigger" service="github" size={330} className="draw-step [--turn:0]" />
            <span className="h-8 w-16 draw-wire bg-current [--turn:1.5]" />
            <Puck kind="condition" service="logic" size={330} className="draw-step [--turn:2]" />
            <span className="h-8 w-16 draw-wire bg-current [--turn:3.5]" />
            <Puck kind="reaction" service="discord" size={330} className="draw-step [--turn:4]" />
          </div>
          <div className="relative max-w-lg space-y-4">
            <h2 className="type-h1">{t("title")}</h2>
            <p className="text-lg">{t("text")}</p>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
