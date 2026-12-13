import "reflect-metadata";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { renderOpenApiDocument } from "./openapi-document.ts";

const target = join(import.meta.dirname, "..", "openapi.json");
await writeFile(target, await renderOpenApiDocument());
console.log(`OpenAPI document written to ${target}`);
