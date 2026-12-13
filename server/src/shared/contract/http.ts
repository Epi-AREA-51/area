export interface HttpRequest {
  readonly method: string;
  readonly path: string;
}

export interface HttpResponse {
  status(code: number): { json(body: unknown): unknown };
}

export function routeOf(request: HttpRequest): string {
  return `${request.method} ${request.path}`;
}
