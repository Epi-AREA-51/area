import type { INestApplication } from "@nestjs/common";
import { serveOpenApi } from "./shared/contract/index.ts";

export function configureApp(app: INestApplication): INestApplication {
  serveOpenApi(app);
  return app;
}
