import { z } from "zod";

/** Same bounds as the server (server/src/auth/create-better-auth.ts). */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Error messages are translation keys of the `auth.errors` namespace, translated when displayed.
 * This keeps the schemas free of any hard-coded text.
 */
export const credentialsSchema = z.object({
  name: z.string(),
  email: z.email({ error: "emailInvalid" }),
  password: z.string().min(1, { error: "passwordRequired" }),
});

export const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(1, { error: "nameRequired" }).max(100, { error: "nameTooLong" }),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, { error: "passwordTooShort" })
    .max(PASSWORD_MAX_LENGTH, { error: "passwordTooLong" }),
});

export type CredentialsValues = z.infer<typeof credentialsSchema>;

/** Where to go after signing in: only a path of this site, never another one. */
export function safeNextPath(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
    ? next
    : "/dashboard";
}
