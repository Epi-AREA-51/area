import { useTranslations } from "use-intl";

import { PageTitle } from "@/components/layout/page-title";
import { AuthForm } from "@/features/auth/components/auth-form";

export function LoginPage() {
  const t = useTranslations("auth.login");
  return (
    <>
      <PageTitle title={t("title")} />
      <AuthForm mode="login" />
    </>
  );
}

export function RegisterPage() {
  const t = useTranslations("auth.register");
  return (
    <>
      <PageTitle title={t("title")} />
      <AuthForm mode="register" />
    </>
  );
}
