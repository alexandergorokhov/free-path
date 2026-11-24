// Owns: Vitest config for the pure-TS core.  Talks to: tests/, Assets/Scripts/core/.  Must not: include anything Lens Studio compiles besides core.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
