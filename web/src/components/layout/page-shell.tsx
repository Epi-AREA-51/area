import type { ReactNode } from "react";

import { SiteHeader } from "./site-header";
import { MAIN_CONTENT_ID } from "./skip-link";

/** Public pages (home, sign-in, sign-up): a top header and a centred column. */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex flex-1 flex-col focus:outline-none">
        {children}
      </main>
    </>
  );
}
