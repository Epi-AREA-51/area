import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import { configureApp } from "./configure-app.ts";
import { createOpenApiDocument } from "./shared/contract/index.ts";

export async function renderOpenApiDocument(): Promise<string> {
  const app = configureApp(await NestFactory.create(AppModule, { logger: ["error"] }));
  await app.init();
  const document = createOpenApiDocument(app);
  await app.close();
  return `${JSON.stringify(document, null, 2)}\n`;
}
