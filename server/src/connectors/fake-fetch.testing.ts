// Test helper shared by the connector tests: a fake fetch that stands for a third-party service.
// It records every call and answers with the given status and JSON body, so no test reaches the network.

export type Call = { readonly url: string; readonly init: RequestInit | undefined };

export function urlOf(input: string | URL | Request): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

export function fakeFetch(status: number, answer: unknown): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fake: typeof fetch = async (input, init) => {
    calls.push({ url: urlOf(input), init });
    return new Response(JSON.stringify(answer), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch: fake, calls };
}
