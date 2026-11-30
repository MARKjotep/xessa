import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { useImportPathSuggestions } from "../../packages/vscode/src/import-path-completion.js";

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PROJECT_ROOT = join(REPO_ROOT, "examples", "package-consumer");
const ENTRY = join(PROJECT_ROOT, "src", "app.cssx");

describe("@use path completion", () => {
  test("suggests installed package roots and exported CSSX subpaths", () => {
    const labels = useImportPathSuggestions(ENTRY, "@acme/kit", PROJECT_ROOT).map(
      (item) => item.label,
    );
    expect(labels).toContain("@acme/kit");
    expect(labels).toContain("@acme/kit/button");
    expect(labels).not.toContain("@acme/kit/internal");
  });

  test("suggests existing files from wildcard tsconfig paths", () => {
    const labels = useImportPathSuggestions(ENTRY, "@/local", PROJECT_ROOT).map(
      (item) => item.label,
    );
    expect(labels).toEqual(["@/local-tokens.cssx"]);
  });

  test("filters package subpaths and aliases by the typed import prefix", () => {
    expect(
      useImportPathSuggestions(ENTRY, "@acme/kit/", PROJECT_ROOT).map((item) => item.label),
    ).toEqual(["@acme/kit/button"]);
    expect(useImportPathSuggestions(ENTRY, "@/", PROJECT_ROOT).map((item) => item.label)).toEqual([
      "@/local-tokens.cssx",
    ]);
  });
});
