// Vitest configuration of the server.
// globalSetup runs once, before any test file: it migrates the test database a single time,
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./src/shared/database/migrate-test-database.testing.ts"],
  },
});
