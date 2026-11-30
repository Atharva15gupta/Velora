import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    // Tests never touch real services; keep secrets deterministic.
    env: { WIDGET_SESSION_SECRET: "test-secret" },
  },
});
