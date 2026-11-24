// Owns: guard that Assets/Scripts/core stays plain TS.  Talks to: the core folder on disk.  Must not: import core modules (it only reads source text).
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CORE = join(process.cwd(), "Assets", "Scripts", "core");

// Lens runtime globals and Node APIs that must never appear in core.
const FORBIDDEN: Array<[string, RegExp]> = [
  ["Lens script global", /\bscript\s*\./],
  ["Lens global object", /\bglobal\s*\./],
  ["BaseScriptComponent", /\bBaseScriptComponent\b/],
  ["@component decorator", /@component\b/],
  ["SceneObject", /\bSceneObject\b/],
  ["Lens math types", /\b(vec2|vec3|vec4|quat|mat4)\b/],
  ["Lens time/print", /\b(getTime|getDeltaTime|print)\s*\(/],
  ["Node require", /\brequire\s*\(/],
  ["Node process", /\bprocess\s*\./],
  ["Node built-in import", /from\s+["'](node:|fs|path|os|child_process)/],
];

function coreFiles(): string[] {
  if (!existsSync(CORE)) return [];
  return (readdirSync(CORE, { recursive: true }) as string[])
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
    .map((f) => join(CORE, f));
}

describe("core is pure", () => {
  it("has no Lens or Node globals and only imports from inside core", () => {
    const problems: string[] = [];
    for (const file of coreFiles()) {
      const src = readFileSync(file, "utf8").replace(/\/\/.*$/gm, "");
      for (const [label, re] of FORBIDDEN) {
        if (re.test(src)) problems.push(`${file}: ${label}`);
      }
      for (const m of src.matchAll(/from\s+["']([^"']+)["']/g)) {
        if (!m[1].startsWith("./")) problems.push(`${file}: import outside core (${m[1]})`);
      }
    }
    expect(problems).toEqual([]);
  });
});
