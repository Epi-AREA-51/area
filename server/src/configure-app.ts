import type { INestApplication } from "@nestjs/common";
import { mountBetterAuth } from "./auth/mount-better-auth.ts";
import { serveOpenApi } from "./shared/contract/index.ts";

export function configureApp(app: INestApplication): INestApplication {
  mountBetterAuth(app);
  serveOpenApi(app);
  return app;
}
