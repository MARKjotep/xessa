/**
 * Extension-host smoke test orchestrator.
 *
 * Runs `@vscode/test-electron` against a cached VS Code build when one exists
 * (or when `XESSA_EXTENSION_HOST_DOWNLOAD=1` allows a one-off download). When
 * neither is available the suite is skipped with the exact reason: the provider
 * unit tests (`provider*.test.ts`) remain the gate in that case, and this file
 * never fakes a pass.
 */

import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const REPO_ROOT = new URL("../../", import.meta.url).pathname;
const EXTENSION_ROOT = join(REPO_ROOT, "packages", "vscode");
// Kept under node_modules so Biome (a read-only root config for this task) does
// not scan the ~375 MB VS Code test build.
const CACHE_PATH = join(REPO_ROOT, "node_modules", ".vscode-test-xessa");
const MANIFEST = join(EXTENSION_ROOT, "package.json");

interface TestElectron {
  runTests(options: {
    readonly extensionDevelopmentPath: string;
    readonly extensionTestsPath: string;
    readonly launchArgs?: readonly string[];
    readonly vscodeExecutablePath?: string;
    readonly version?: string;
    readonly cachePath?: string;
  }): Promise<number>;
}

function loadTestElectron(): TestElectron | undefined {
  try {
    const requireFromExtension = createRequire(MANIFEST);
    return requireFromExtension("@vscode/test-electron") as TestElectron;
  } catch {
    return undefined;
  }
}

/** Launcher paths for a downloaded VS Code directory (1.147 renamed Electron → Code). */
function executableCandidates(directory: string): readonly string[] {
  return [
    join(directory, "Visual Studio Code.app", "Contents", "MacOS", "Electron"),
    join(directory, "Visual Studio Code.app", "Contents", "MacOS", "Code"),
    join(directory, "code"),
    join(directory, "Code.exe"),
    join(directory, "bin", "code-server"),
  ];
}

function cachedExecutable(
  testElectron: TestElectron,
): { executable: string; version: string } | undefined {
  if (!existsSync(CACHE_PATH)) return undefined;
  const pattern = /^vscode-(?<platform>[a-z0-9-]+)-(?<version>[0-9.]+)$/;
  for (const entry of readdirSync(CACHE_PATH)) {
    const match = pattern.exec(entry);
    if (match?.groups === undefined) continue;
    const directory = join(CACHE_PATH, entry);
    try {
      const executable = executableCandidates(directory).find((candidate) => existsSync(candidate));
      if (executable !== undefined) {
        return { executable, version: match.groups.version ?? "stable" };
      }
    } catch {
      // Ignore incomplete cache entries and keep looking.
    }
  }
  return undefined;
}

/** A cached app bundle may be present but unusable in a nested Electron host. */
function launcherProblem(executable: string): string | undefined {
  const env = { ...process.env };
  Reflect.deleteProperty(env, "ELECTRON_RUN_AS_NODE");
  Reflect.deleteProperty(env, "VSCODE_CWD");
  Reflect.deleteProperty(env, "VSCODE_IPC_HOOK_CLI");
  const result = spawnSync(
    executable,
    [
      // A normal profile lets a second Code process forward `--version` to an
      // already-running editor and exit successfully without printing anything.
      // Give the probe its own profile so it tests the cached bundle itself,
      // matching the isolated profile used by `runTests` below.
      "--version",
      `--user-data-dir=${join(CACHE_PATH, "launcher-probe-user-data")}`,
      `--extensions-dir=${join(CACHE_PATH, "launcher-probe-extensions")}`,
      "--disable-extensions",
      "--disable-updates",
    ],
    {
      encoding: "utf8",
      env,
      timeout: 2_000,
    },
  );
  if (result.signal === "SIGABRT") {
    return "cached VS Code launcher aborted with SIGABRT in this host environment";
  }
  if (result.error?.code === "ETIMEDOUT") return undefined;
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  if (result.status !== 0 || !/^\s*\d+\.\d+\.\d+/m.test(output)) {
    return `cached VS Code launcher did not report a VS Code version (exit ${result.status ?? "unknown"})`;
  }
  return undefined;
}

function ensureBuild(): void {
  // Rebuild unconditionally: a stale `dist/extension.js` would let the host
  // suite pass against code that no longer exists in the working tree now that
  // the suite exercises formatting and save behaviour added after A20.
  // tsc is typecheck-only for the extension; the loadable bundle is produced by
  // Bun. Under `bun test`, process.execPath is the Bun binary.
  const build = spawnSync(
    process.execPath,
    [
      "build",
      "src/extension.ts",
      "--outdir",
      "dist",
      "--external",
      "vscode",
      "--format",
      "cjs",
      "--target",
      "node",
    ],
    { cwd: EXTENSION_ROOT, stdio: "inherit" },
  );
  expect(build.status).toBe(0);
  const entry = spawnSync(process.execPath, ["scripts/write-entry.mjs"], {
    cwd: EXTENSION_ROOT,
    stdio: "inherit",
  });
  expect(entry.status).toBe(0);
}

const testElectron = loadTestElectron();
const cached = testElectron === undefined ? undefined : cachedExecutable(testElectron);
const cachedProblem = cached === undefined ? undefined : launcherProblem(cached.executable);
const allowDownload = process.env.XESSA_EXTENSION_HOST_DOWNLOAD === "1";
const runnable =
  testElectron !== undefined &&
  ((cached !== undefined && cachedProblem === undefined) ||
    (cached === undefined && allowDownload));

const skipReason =
  testElectron === undefined
    ? "@vscode/test-electron is not installed (bun install did not provide it)"
    : cached === undefined
      ? `no cached VS Code test build in ${CACHE_PATH}; run "XESSA_EXTENSION_HOST_DOWNLOAD=1 bun test tests/extension/host.test.ts" once (network download, ~120 MB)`
      : (cachedProblem ?? "");

if (!runnable) {
  describe.skip(`extension host smoke (skipped: ${skipReason})`, () => {
    test("extension host", () => undefined);
  });
} else {
  test("extension host activates providers and commands", { timeout: 300_000 }, async () => {
    ensureBuild();
    const electron = testElectron as TestElectron;
    // Electron checks this variable by presence, not by its value. The IDE can
    // set it for its own Electron-hosted processes; remove it only while the
    // VS Code child starts, otherwise Electron treats the workspace path as a
    // Node entry point.
    const electronRunAsNode = process.env.ELECTRON_RUN_AS_NODE;
    Reflect.deleteProperty(process.env, "ELECTRON_RUN_AS_NODE");
    let code: number;
    try {
      code = await electron.runTests({
        extensionDevelopmentPath: EXTENSION_ROOT,
        extensionTestsPath: join(EXTENSION_ROOT, "test", "suite.js"),
        launchArgs: [
          join(EXTENSION_ROOT, "test", "fixtures"),
          "--disable-extensions",
          "--skip-welcome",
          "--skip-release-notes",
          // Keep profile state inside the ignored cache (not the repo root).
          `--user-data-dir=${join(CACHE_PATH, "user-data")}`,
          `--extensions-dir=${join(CACHE_PATH, "extensions")}`,
        ],
        ...(cached === undefined
          ? { version: "stable", cachePath: CACHE_PATH }
          : { vscodeExecutablePath: cached.executable }),
      });
    } finally {
      if (electronRunAsNode !== undefined) {
        process.env.ELECTRON_RUN_AS_NODE = electronRunAsNode;
      }
    }
    expect(code).toBe(0);
  });
}

// Surface the cache decision in the test output for the report.
test("host test environment summary", () => {
  console.log(
    `[xessa host] test-electron=${testElectron === undefined ? "missing" : "installed"} cached=${
      cached === undefined
        ? "none"
        : `${cached.version}${cachedProblem === undefined ? "" : " (unlaunchable)"}`
    } runnable=${runnable}`,
  );
  expect(true).toBe(true);
});
