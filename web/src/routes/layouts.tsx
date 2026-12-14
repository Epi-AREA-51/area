import { Outlet } from "react-router";

import { PageShell } from "@/components/layout/page-shell";

/** Pages of the signed-in area, with the main navigation. */
export function AppLayout() {
  return (
    <PageShell withNav>
      <Outlet />
    </PageShell>
  );
}

/** Login and sign-up pages: a narrow column. */
export function AuthLayout() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-sm py-8">
        <Outlet />
      </div>
    </PageShell>
  );
}
