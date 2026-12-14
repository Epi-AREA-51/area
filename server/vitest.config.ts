// Vitest configuration of the server.

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./src/shared/database/migrate-test-database.testing.ts"],
  },
});
