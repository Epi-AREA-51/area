import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;

/**
 * Error messages are translation keys of the `auth.errors` namespace, translated when displayed.
 * This keeps the schemas free of any hard-coded text.
 */
export const credentialsSchema = z.object({
  email: z.email({ error: "emailInvalid" }),
  password: z.string().min(1, { error: "passwordRequired" }),
});

export const registerSchema = credentialsSchema.extend({
  password: z.string().min(PASSWORD_MIN_LENGTH, { error: "passwordTooShort" }),
});

export type CredentialsValues = z.infer<typeof credentialsSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
