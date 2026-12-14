import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { useLocale, useTranslations } from "use-intl";

import { AppShell } from "@/components/layout/app-shell";
import { PageShell } from "@/components/layout/page-shell";
import { WorkflowPreview } from "@/components/workflow-preview";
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
      <output className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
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

/** Sign-in and sign-up: the form, and on large screens a navy panel showing what AREA does. */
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
      <div className="grid flex-1 lg:grid-cols-2">
        <div className="flex items-center justify-center px-4 py-12 sm:px-6">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>
        <aside
          aria-label={t("label")}
          className="hidden flex-col justify-center gap-8 bg-sidebar px-12 py-12 text-sidebar-foreground lg:flex"
        >
          <div className="max-w-md space-y-3">
            <h2 className="text-2xl font-semibold">{t("title")}</h2>
            <p className="text-sidebar-foreground/80">{t("text")}</p>
          </div>
          <WorkflowPreview tone="sidebar" />
        </aside>
      </div>
    </PageShell>
  );
}
