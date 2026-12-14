// drizzle-kit configuration: generates the numbered SQL migrations from the Drizzle schema.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/engine/adapters/postgres/schema.ts", "./src/auth/adapters/postgres/schema.ts"],
  out: "./drizzle",
});
