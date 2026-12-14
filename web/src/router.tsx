import { createBrowserRouter } from "react-router";

import { DashboardPage, ServicesPage, WorkflowsPage } from "@/routes/app-pages";
import { HomePage } from "@/routes/home-page";
import { AppLayout, AuthLayout } from "@/routes/layouts";
import { LocaleLayout, RedirectToLocale } from "@/routes/locale-layout";
import { NotFoundPage } from "@/routes/not-found-page";

// The builder (React Flow) and the auth forms (zod, react-hook-form) are the heaviest pages: they are
// downloaded only when opened.
export const router = createBrowserRouter([
  { path: "/", element: <RedirectToLocale /> },
  {
    path: ":locale",
    element: <LocaleLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        element: <AuthLayout />,
        children: [
          {
            path: "login",
            lazy: async () => ({ Component: (await import("@/routes/auth-pages")).LoginPage }),
          },
          {
            path: "register",
            lazy: async () => ({ Component: (await import("@/routes/auth-pages")).RegisterPage }),
          },
        ],
      },
      {
        element: <AppLayout />,
        children: [
          { path: "dashboard", element: <DashboardPage /> },
          { path: "services", element: <ServicesPage /> },
          { path: "workflows", element: <WorkflowsPage /> },
          {
            path: "workflows/:id/builder",
            lazy: async () => ({ Component: (await import("@/routes/builder-page")).BuilderPage }),
          },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
