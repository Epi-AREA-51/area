import { Outlet } from "react-router";
import { useTranslations } from "use-intl";

import { AppShell } from "@/components/layout/app-shell";
import { PageShell } from "@/components/layout/page-shell";
import { WorkflowPreview } from "@/components/workflow-preview";

/** Pages of the signed-in area, with the sidebar. */
export function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

/** Sign-in and sign-up: the form, and on large screens a navy panel showing what AREA does. */
export function AuthLayout() {
  const t = useTranslations("auth.aside");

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
