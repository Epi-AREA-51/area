import type { ReactNode } from "react";

import { SiteHeader } from "./site-header";
import { MAIN_CONTENT_ID } from "./skip-link";

type PageShellProps = {
  children: ReactNode;
  /** Shows the main navigation of the signed-in area. */
  withNav?: boolean;
};

export function PageShell({ children, withNav = false }: PageShellProps) {
  return (
    <>
      <SiteHeader withNav={withNav} />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 focus:outline-none"
      >
        {children}
      </main>
    </>
  );
}
