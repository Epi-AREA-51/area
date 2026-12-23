import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router";
import { useTranslations } from "use-intl";

import { ChainView, type Chain } from "@/components/chain";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { useLastValue } from "@/lib/motion";

import { AuthError, useSignIn, useSignUp } from "../lib/session";
import {
  credentialsSchema,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  registerSchema,
  safeNextPath,
  type CredentialsValues,
} from "../schemas";

const ERROR_KEYS = [
  "nameRequired",
  "nameTooLong",
  "emailInvalid",
  "emailTaken",
  "passwordRequired",
  "passwordTooShort",
  "passwordTooLong",
] as const;

/** Zod error messages are keys of `auth.errors` (see schemas.ts). */
function isErrorKey(key: string | undefined): key is (typeof ERROR_KEYS)[number] {
  return (ERROR_KEYS as readonly (string | undefined)[]).includes(key);
}

/** On small screens, where the ink panel beside the form is hidden. */
const AUTH_CHAIN: Chain = {
  steps: [
    { kind: "trigger", service: "github" },
    { kind: "condition", service: "logic" },
    { kind: "reaction", service: "discord" },
  ],
  branches: [],
};

type FormError = "wrongCredentials" | "tooManyAttempts" | "unreachable";

type AuthFormProps = {
  mode: "login" | "register";
};

/** Sign-in and sign-up, on the server's Better Auth routes. */
export function AuthForm({ mode }: AuthFormProps) {
  const t = useTranslations("auth");
  const router = useRouter();
  const [searchParams] = useSearchParams();
  const signIn = useSignIn();
  const signUp = useSignUp();
  const form = useForm<CredentialsValues>({
    resolver: zodResolver(mode === "login" ? credentialsSchema : registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  async function onSubmit(values: CredentialsValues) {
    try {
      if (mode === "login")
        await signIn.mutateAsync({ email: values.email, password: values.password });
      else await signUp.mutateAsync(values);
      void router.replace(safeNextPath(searchParams.get("next")));
    } catch (error) {
      const code = error instanceof AuthError ? error.code : "";
      if (code.startsWith("USER_ALREADY_EXISTS")) {
        form.setError("email", { message: "emailTaken" }, { shouldFocus: true });
      } else if (code === "PASSWORD_TOO_SHORT") {
        form.setError("password", { message: "passwordTooShort" }, { shouldFocus: true });
      } else {
        form.setError("root", { message: formError(error) });
      }
    }
  }

  function errorText(key: string | undefined) {
    if (!isErrorKey(key)) return null;
    return t(`errors.${key}`, { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH });
  }

  const { isSubmitting, submitCount } = form.formState;
  const rootError = form.formState.errors.root?.message ?? null;
  const lastError = useLastValue(rootError);
  // Kept during the next attempt: without it, the form would jump under the pointer.
  const shownError = rootError ?? (isSubmitting ? lastError : null);
  // The other form keeps where the user was going.
  const next = searchParams.get("next");
  const otherHref = `${mode === "login" ? "/register" : "/login"}${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="space-y-8">
      <ChainView chain={AUTH_CHAIN} size={84} className="lg:hidden" />
      <div className="space-y-3">
        <h1 className="type-h1">{t(`${mode}.title`)}</h1>
        <p className="text-lg text-muted-foreground">{t(`${mode}.description`)}</p>
      </div>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <div className="space-y-5">
            {isFormError(shownError) && (
              // A new failure is a new alert, even with the same words.
              <p
                key={submitCount}
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-5 py-3 text-destructive transition-[opacity,translate] duration-200 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0"
              >
                {t(`errors.${shownError}`)}
              </p>
            )}
            {mode === "register" && (
              <FormField
                control={form.control}
                name="name"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel>{t("fields.name")}</FormLabel>
                    <FormControl>
                      <Input autoComplete="name" required {...field} />
                    </FormControl>
                    <FormMessage>{errorText(fieldState.error?.message)}</FormMessage>
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="email"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("fields.email")}</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="email" required {...field} />
                  </FormControl>
                  <FormMessage>{errorText(fieldState.error?.message)}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("fields.password")}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      required
                      {...field}
                    />
                  </FormControl>
                  <FormMessage>{errorText(fieldState.error?.message)}</FormMessage>
                </FormItem>
              )}
            />
          </div>
          <div className="mt-8 flex flex-col items-stretch gap-5">
            <Button type="submit" size="lg" disabled={isSubmitting}>
              {isSubmitting ? t("submitting") : t(`${mode}.submit`)}
            </Button>
            <p className="text-center text-muted-foreground">
              {mode === "login" ? t("login.noAccount") : t("register.hasAccount")}{" "}
              <Link
                href={otherHref}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {mode === "login" ? t("login.registerLink") : t("register.loginLink")}
              </Link>
            </p>
          </div>
        </form>
      </Form>
    </div>
  );
}

function formError(error: unknown): FormError {
  if (error instanceof AuthError) {
    if (error.status === 429) return "tooManyAttempts";
    if (error.code === "INVALID_EMAIL_OR_PASSWORD") return "wrongCredentials";
  }
  return "unreachable";
}

function isFormError(value: string | null): value is FormError {
  return value === "wrongCredentials" || value === "tooManyAttempts" || value === "unreachable";
}
