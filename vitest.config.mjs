// Owns: Vitest config for the pure-TS core, including the 100 % coverage gate.  Talks to: tests/, Assets/Scripts/core/.  Must not: include anything Lens Studio compiles besides core.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["Assets/Scripts/core/**/*.ts"],
      reporter: ["text-summary", "text"],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
