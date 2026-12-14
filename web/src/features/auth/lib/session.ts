import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/**
 * Better Auth's routes on the server (server/src/auth/README.md). They are not in the OpenAPI
 * contract, so they are called with fetch; the session is an HTTP-only cookie the browser keeps.
 */
const AUTH = "/api/auth";

export const SESSION_KEY = ["session"] as const;

export type SessionUser = { readonly id: string; readonly name: string; readonly email: string };

/** A refusal of Better Auth: its code (INVALID_EMAIL_OR_PASSWORD…) and HTTP status. */
export class AuthError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function call(path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${AUTH}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data: unknown = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : null;
  if (!response.ok) {
    const code = isRecord(data) && typeof data["code"] === "string" ? data["code"] : "UNKNOWN";
    const message = isRecord(data) && typeof data["message"] === "string" ? data["message"] : "";
    throw new AuthError(response.status, code, message);
  }
  return data;
}

function userOf(data: unknown): SessionUser | null {
  const user = isRecord(data) ? data["user"] : undefined;
  if (!isRecord(user)) return null;
  const { id, name, email } = user;
  return typeof id === "string" && typeof name === "string" && typeof email === "string"
    ? { id, name, email }
    : null;
}

/** The signed-in user, or null. */
export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => userOf(await call("/get-session")),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export type SignInInput = { email: string; password: string };
export type SignUpInput = SignInInput & { name: string };

function useAuthMutation<T>(path: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => userOf(await call(path, input)),
    onSuccess: (user) => {
      // The workflows and connections of the previous user must not show.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] });
      queryClient.setQueryData(SESSION_KEY, user);
    },
  });
}

export function useSignIn() {
  return useAuthMutation<SignInInput>("/sign-in/email");
}

export function useSignUp() {
  return useAuthMutation<SignUpInput>("/sign-up/email");
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await call("/sign-out", {});
    },
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(SESSION_KEY, null);
    },
  });
}
