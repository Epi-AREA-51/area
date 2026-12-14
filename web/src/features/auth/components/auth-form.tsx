import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";

import {
  credentialsSchema,
  PASSWORD_MIN_LENGTH,
  registerSchema,
  type CredentialsValues,
} from "../schemas";

const ERROR_KEYS = ["emailInvalid", "passwordRequired", "passwordTooShort"] as const;

/** Zod error messages are keys of `auth.errors` (see schemas.ts). */
function isErrorKey(key: string | undefined): key is (typeof ERROR_KEYS)[number] {
  return (ERROR_KEYS as readonly (string | undefined)[]).includes(key);
}

type AuthFormProps = {
  mode: "login" | "register";
};

/** Demo form: validates on the client only, no request is sent to the server yet. */
export function AuthForm({ mode }: AuthFormProps) {
  const t = useTranslations("auth");
  const form = useForm<CredentialsValues>({
    resolver: zodResolver(mode === "login" ? credentialsSchema : registerSchema),
    defaultValues: { email: "", password: "" },
  });

  function onSubmit() {
    toast.success(t("demoSubmitted"));
  }

  function errorText(key: string | undefined) {
    if (!isErrorKey(key)) return null;
    return t(`errors.${key}`, { min: PASSWORD_MIN_LENGTH });
  }

  const otherHref = mode === "login" ? "/register" : "/login";

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl">{t(`${mode}.title`)}</h1>
        </CardTitle>
        <CardDescription>{t(`${mode}.description`)}</CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <CardContent className="space-y-4">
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
          </CardContent>
          <CardFooter className="mt-6 flex flex-col items-stretch gap-3">
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {t(`${mode}.submit`)}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {mode === "login" ? t("login.noAccount") : t("register.hasAccount")}{" "}
              <Link
                href={otherHref}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {mode === "login" ? t("login.registerLink") : t("register.loginLink")}
              </Link>
            </p>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
