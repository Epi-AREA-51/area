import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";

export const API_VERSION = "0.1.0";

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle("AREA API")
    .setDescription("Contract between the AREA server and its web and mobile clients.")
    .setVersion(API_VERSION)
    .addServer("/api", "Through nginx, as the clients call it")
    .addServer("http://localhost:8080", "Direct access to the server")
    .build();
  return SwaggerModule.createDocument(app, config);
}

export function serveOpenApi(app: INestApplication): void {
  SwaggerModule.setup("docs", app, () => createOpenApiDocument(app), {
    jsonDocumentUrl: "openapi.json",
    raw: ["json"],
  });
}
